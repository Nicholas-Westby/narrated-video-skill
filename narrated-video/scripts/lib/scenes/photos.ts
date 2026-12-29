// Photos. Each one fills the picture and moves a little while it is there; the next one comes when its words are said.
// A photo that would lose too much that way is shown whole, over a blurred copy of itself. `style: prints` lays paper
// prints on a table instead, one after the other.
import { type Picture, type Surface, createSurface } from "../canvas.ts";
import { comesWhole } from "../cinema.ts";
import { inOutSine, linear, outCubic } from "../clock.ts";
import type { Pen } from "../pen.ts";
import type { Item, Rect, Scene } from "../types.ts";
import { type View, upright } from "./common.ts";

const FADE = 0.6;
/** Filling the picture may cut off this much of a photo. */
const LOSS = 0.38;
/** Where a print lies, in parts of the table, and how it is turned. */
const PLACES = [[0.27, 0.44, -0.055], [0.7, 0.5, 0.045], [0.48, 0.46, -0.02], [0.24, 0.54, 0.06], [0.74, 0.44, -0.05], [0.5, 0.54, 0.03]];
const TALL = [[0.42, 0.26, -0.05], [0.58, 0.68, 0.045], [0.46, 0.47, -0.02], [0.6, 0.28, 0.05], [0.4, 0.7, -0.045], [0.52, 0.5, 0.03]];

/** What is written on the paper under a print. */
const NAME = { size: 36, min: 28, weight: 600, lines: 2, align: "center", color: "#23262E" } as const;
const MORE = { size: 28, min: 24, weight: 500, lines: 2, align: "center", color: "#5A6070" } as const;

interface Held { picture: Surface; /** Blurred, dark, and as large as the frame. */ behind: () => Surface }

/** The photos that are on screen. One from a phone takes 50 MB when it is open, so each is made smaller at once, and
 *  let go when it has been shown. */
export class Album {
  private held = new Map<string, Held>();

  /** Loads what is needed for a picture of this many pixels, and forgets the rest. */
  async need(items: Item[], load: (file: string) => Promise<Picture>, width: number, height: number): Promise<void> {
    for (const key of this.held.keys()) if (!items.some((item) => keyOf(item) === key)) this.held.delete(key);
    for (const item of items) {
      if (this.held.has(keyOf(item))) continue;
      const photo = await load(item.target!);
      const k = Math.min(1, Math.max(width / photo.width, height / photo.height) * Math.max(1.2, item.size));
      const copy = (source: CanvasImageSource, w: number, h: number) => {
        const surface = createSurface(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
        const g = surface.getContext("2d");
        g.imageSmoothingQuality = "high";
        g.drawImage(source, 0, 0, surface.width, surface.height);
        return surface;
      };
      const picture = copy(photo, photo.width * k, photo.height * k);
      let behind: Surface | undefined;
      this.held.set(keyOf(item), { picture, behind: () => {
        if (behind) return behind;
        const soft = copy(picture as unknown as CanvasImageSource, 16, (16 * photo.height) / photo.width);
        behind = createSurface(width, height);
        const g = behind.getContext("2d");
        const k = Math.max(width / soft.width, height / soft.height) * 1.15;
        g.imageSmoothingQuality = "high";
        g.drawImage(soft as unknown as CanvasImageSource, (width - soft.width * k) / 2, (height - soft.height * k) / 2, soft.width * k, soft.height * k);
        g.fillStyle = "rgba(8,10,16,0.5)";
        g.fillRect(0, 0, width, height);
        return behind;
      } });
    }
  }

  get(item: Item): Held | undefined {
    return this.held.get(keyOf(item));
  }
}
/** The same photo from nearer needs more of its pixels. */
const keyOf = ({ target, size }: Item) => `${size} ${target}`;

/** When each photo of a scene comes and goes. The first one is there from the start. */
function times(scene: Scene): { item: Item; from: number; to: number }[] {
  const items = scene.items.toSorted((a, b) => a.cue - b.cue);
  return items.map((item, i) => ({ item, from: i ? item.cue : scene.start, to: items[i + 1]?.cue ?? scene.end }));
}

/** The photos that a scene shows at `t`. */
export const photosAt = (scene: Scene, t: number): Item[] => times(scene).filter(({ from, to }) => from <= t && (scene.opts.style === "prints" || t < to + FADE)).map(({ item }) => item);

export function photos(pen: Pen, scene: Scene, area: Rect, view: View): void {
  if (scene.opts.style === "prints") return prints(pen, scene, area, view);
  const { g, W, H, clock } = pen;
  const all = times(scene);
  all.forEach(({ item, from, to }, i) => {
    if (!clock.past(from) || clock.past(to + (i + 1 < all.length ? FADE : 1e9))) return;
    // the first photo of the film is there; every other one dissolves over what was there before it
    const a = i || (scene.index && !scene.there && !comesWhole(scene)) ? pen.p(from, FADE, inOutSine) : 1;
    pen.layer = `photo ${i + 1}`;
    pen.put(W / 2, H / 2, { a }, () => {
      const held = view.album.get(item);
      if (held) fill(pen, item, i, held, from, to + FADE, Boolean(scene.title || all.some(({ item }) => item.label)));
      else {
        g.fillStyle = "#3A4150";
        g.fillRect(0, 0, W, H);
      }
    });
    if (item.label) pen.put(area.x, area.y + area.h, { ...pen.enter(from + 0.3), ...(i + 1 < all.length && { a: pen.p(from + 0.3, 0.3) * (1 - pen.p(to, 0.3)) }) }, () => name(pen, item, area));
  });
  if (!scene.title) return;
  const first = view.album.get(all[0].item);
  // the title lies over the first photo, and goes with it
  const gone = all.length > 1 ? pen.p(all[1].from - 0.1, 0.4) : 0;
  const a = (scene.index ? pen.p(scene.start + 0.4, 0.45) : 1) * (1 - gone);
  pen.layer = "heading";
  pen.put(area.x, area.y, { a }, () => {
    const shade = g.createLinearGradient(0, 0, 0, H * 0.46);
    shade.addColorStop(0, "rgba(8,10,16,0.72)");
    shade.addColorStop(1, "rgba(8,10,16,0)");
    g.fillStyle = shade;
    g.fillRect(0, 0, W, H * 0.46);
    const { look } = pen;
    const size = upright(pen) ? 92 : 88;
    // beside a photo that stands on the right
    const w = first && aside(pen, first) ? Math.max(W * 0.3, W - first.picture.width * (H / first.picture.height) - area.x - 70) : area.w * 0.8;
    const lines = w < area.w * 0.5 ? 4 : 2;
    const title = pen.block(look.caps ? scene.title.toUpperCase() : scene.title, { x: area.x, y: area.y, w, h: size * 1.2 * lines }, { size, min: 48, weight: look.headWeight, family: look.head, lines, lh: 1.08, color: "#FFFFFF" });
    if (scene.sub) pen.block(scene.sub, { x: area.x, y: title.y + title.h + 10, w, h: 60 * lines }, { size: 42, min: 30, weight: 600, lines, color: "#E6EAF2" });
  });
}

/** Whether a photo is so narrow that words beside it have a place of their own, when it moves to the right. */
const aside = ({ W, H }: Pen, { picture }: Held): boolean => W > H && picture.width * (H / picture.height) < W * 0.7;

/** One photo over the whole picture, on its slow way from one frame to another. `words`: there is something to read, too. */
function fill(pen: Pen, item: Item, i: number, { picture, behind }: Held, from: number, to: number, words: boolean): void {
  const { g, W, H, motion } = pen;
  const [w, h] = [picture.width, picture.height];
  const cover = Math.max(W / w, H / h);
  const pans = /^(left|right|up|down)$/.test(item.verb!);
  const whole = !pans && item.at === undefined && item.size === 1 && 1 - (W * H) / (cover * w * cover * h) > LOSS;
  const move = item.verb === "photo" ? item.size > 1 ? "in" : ["in", whole ? "out" : "right", "out", whole ? "in" : "left"][i % 4] : item.verb!;
  const p = move === "still" ? 0.5 : pen.p(from, to - from, linear);
  const more = move === "still" ? 0 : { calm: 0.055, lively: 0.08, bouncy: 0.1 }[motion] ?? 0.07;
  if (whole) {
    g.drawImage(behind() as unknown as CanvasImageSource, 0, 0, W, H);
    g.imageSmoothingQuality = "high";
    // never larger than the picture: heads often touch the edge of a photo
    const fit = Math.min(W / w, H / h) * (1 - more * (move === "out" ? p : 1 - p));
    g.drawImage(picture as unknown as CanvasImageSource, (W - w * fit) * (words && aside(pen, { picture, behind }) ? 0.94 : 0.5), (H - h * fit) / 2, w * fit, h * fit);
    return;
  }
  const zooms = move === "in" || move === "out";
  // on its way to a detail it stands still at both ends, and comes nearer at an even pace
  const near = inOutSine(Math.min(1, Math.max(0, move === "out" ? 1 - p * 1.3 : p * 1.3)));
  const k = cover * (item.size > 1 ? item.size ** (zooms ? near : 1) : zooms ? 1 + more * (move === "out" ? 1 - p : p) : move === "still" ? 1 : 1 + more);
  const [fx, fy] = [(item.at?.[0] ?? 50) / 100, (item.at?.[1] ?? 42) / 100];
  // as near to the middle as the edges of the photo allow
  const [spareX, spareY] = [w * k - W, h * k - H];
  const place = (spare: number, focus: number, size: number, length: number) => Math.min(spare, Math.max(0, focus * size - length / 2));
  let [x, y] = [place(spareX, fx, w * k, W), place(spareY, fy, h * k, H)];
  const way = (spare: number, length: number) => Math.min(spare, length * 0.075 * (to - from));
  const slide = (at: number, spare: number, length: number, forward: boolean) => {
    const long = way(spare, length);
    const first = Math.min(spare - long, Math.max(0, at - long / 2));
    return first + long * (forward ? p : 1 - p);
  };
  if (move === "left" || move === "right") x = slide(x, spareX, W, move === "right");
  if (move === "up" || move === "down") y = slide(y, spareY, H, move === "down");
  g.imageSmoothingQuality = "high";
  g.drawImage(picture as unknown as CanvasImageSource, -x, -y, w * k, h * k);
}

/** What a photo shows, on a plate in the lower left corner. */
function name(pen: Pen, item: Item, area: Rect): void {
  const size = upright(pen) ? 44 : 38;
  const style = { size, min: 28, weight: 700, lines: 2, color: "#FFFFFF", balance: false };
  const small = { size: size * 0.74, min: 24, weight: 500, lines: 2, color: "#CDD5E2", balance: false };
  const room = area.w * 0.7;
  const [a, b] = [pen.fit(item.label, { w: room, h: size * 2.4 }, style), item.detail ? pen.fit(item.detail, { w: room, h: size * 2 }, small) : undefined];
  const [w, h] = [Math.max(a.width, b?.width ?? 0) + 52, a.height + (b ? b.height + 4 : 0) + 28];
  const y = area.y + area.h - h - 12;
  pen.box({ x: area.x, y, w, h }, 14, "rgba(10,12,18,0.78)");
  pen.block(item.label, { x: area.x + 26, y: y + 14, w: room, h: size * 2.4 }, style);
  if (b) pen.block(item.detail, { x: area.x + 26, y: y + 18 + a.height, w: room, h: size * 2 }, small);
}

/** Paper prints: every new one lands on the table, the others stay where they are. */
function prints(pen: Pen, scene: Scene, area: Rect, view: View): void {
  const { g, clock, look } = pen;
  const all = times(scene);
  const top = scene.title ? (scene.sub ? 168 : 120) : 0;
  const table = { x: area.x, y: area.y + top, w: area.w, h: area.h - top };
  const places = upright(pen) ? TALL : PLACES;
  const newest = all.findLastIndex(({ from }) => from <= clock.t);
  all.forEach(({ item, from }, i) => {
    const first = i === 0 && (!scene.index || scene.there);
    const p = first ? 1 : pen.p(i ? from : scene.start + 0.3, 0.42, outCubic);
    if (p <= 0) return;
    const held = view.album.get(item);
    const ratio = held ? held.picture.width / held.picture.height : 1.4;
    // one alone is large, many leave room for each other
    const [mw, mh] = [table.w * (upright(pen) ? 0.78 : all.length < 3 ? 0.46 : 0.4), table.h * (upright(pen) ? (all.length < 2 ? 0.8 : 0.58) : 0.86)];
    const edge = 20;
    const high = (foot: number) => Math.min(mh - edge - foot, (mw - edge * 2) / ratio);
    // the less wide a print is, the more lines its name takes, and those make it less wide again
    let [foot, line] = [item.label ? 78 : edge, 0];
    for (let n = 0; n < 2 && item.label; n++) {
      const w = high(foot) * ratio;
      line = pen.fit(item.label, { w, h: 96 }, { ...NAME, family: look.head }).height;
      foot = 30 + line + (item.detail ? pen.fit(item.detail, { w, h: 72 }, MORE).height + 2 : 0);
    }
    const h = high(foot);
    const w = h * ratio;
    const [px, py, turn] = all.length === 1 ? [0.5, 0.5, -0.02] : places[i % places.length];
    const within = (at: number, size: number, room: number) => Math.min(Math.max(at, size / 2), Math.max(size / 2, room - size / 2));
    const [x, y] = [table.x + table.w * px, table.y + within(table.h * py, h + edge + foot, table.h)];
    const r = { x: x - w / 2 - edge, y: y - (h + edge + foot) / 2, w: w + edge * 2, h: h + edge + foot };
    // what lies under a newer print is no longer meant to be read
    pen.layer = i === newest ? `photo ${i + 1}` : "scenery";
    pen.put(x, y, { a: Math.min(1, p * 1.6), k: 1.3 - 0.3 * p, rot: turn * (2.4 - 1.4 * p) }, () => {
      g.save();
      [g.shadowColor, g.shadowBlur, g.shadowOffsetY] = ["rgba(0,0,0,0.38)", 34 * pen.S, 12 * pen.S];
      g.fillStyle = "#FBFAF6";
      g.fillRect(r.x, r.y, r.w, r.h);
      g.restore();
      if (held) {
        g.imageSmoothingQuality = "high";
        g.drawImage(held.picture as unknown as CanvasImageSource, r.x + edge, r.y + edge, w, h);
      }
      const y = r.y + edge + h + 14;
      if (item.label) pen.block(item.label, { x: r.x + edge, y, w, h: line }, { ...NAME, family: look.head });
      if (item.detail) pen.block(item.detail, { x: r.x + edge, y: y + line + 2, w, h: foot - 30 - line - 2 }, MORE);
    });
  });
  if (!scene.title) return;
  pen.layer = "heading";
  pen.put(area.x, area.y, scene.index ? pen.enter(scene.start + 0.14) : {}, () => {
    pen.block(look.caps ? scene.title.toUpperCase() : scene.title, { x: area.x, y: area.y, w: area.w, h: 90 }, { size: upright(pen) ? 70 : 62, min: 40, weight: look.headWeight, family: look.head, lines: 1 });
    if (scene.sub) pen.block(scene.sub, { x: area.x, y: area.y + 86, w: area.w, h: 52 }, { size: 36, min: 28, weight: 500, color: look.sub, lines: 1 });
  });
}
