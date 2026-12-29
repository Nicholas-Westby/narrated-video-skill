// What every kind of scene shares: where content may go, the heading, and which item has the viewer's attention.
import { type Picture, type Surface, brightness } from "../canvas.ts";
import { linear } from "../clock.ts";
import type { Drawn, Pen } from "../pen.ts";
import type { Reel } from "../clips.ts";
import { UserError } from "../paths.ts";
import type { Element, ShotInfo } from "../shotinfo.ts";
import type { Album } from "./photos.ts";
import type { Look } from "../styles.ts";
import type { Plan } from "../timeline.ts";
import type { Echo, Item, Rect, Scene, Video } from "../types.ts";

export type DrawCustom = (pen: Pen, scene: Scene, area: Rect, view: View) => void;
/** Numbers from 0 to 1 by lot, but the same ones every time: `const lot = lots(5)`, then `lot()`. */
export function lots(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let x = Math.imul(state ^ (state >>> 15), 1 | state);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 2 ** 32;
  };
}
/** 47176870 as "47,176,870". */
export const digits = (value: number): string => Math.round(value).toLocaleString("en-US");
/** What a file with a drawing may export besides the drawing. */
export interface CustomModule {
  /** Called before every frame that shows one of its scenes, to load what the drawing needs. `scale` is output pixels per unit. */
  prepare?: (view: View, t: number, scale: number) => Promise<void>;
  /** Its scenes are one picture that goes on: nothing fades between them, and each may show what the ones before have left. */
  seamless?: boolean;
}

/** What a `shot` or `clip` scene shows, and where its targets are: found once, before the first frame. */
export interface Screen {
  picture: Picture;
  info: ShotInfo;
  places: Map<Item, { at: Rect | string; elements: Element[]; /** When it is elsewhere, in seconds of the video. */ until: number }>;
  /** Recordings: where something is done, one after the other; nowhere means that the whole of it matters. */
  path: { t: number; at?: Rect }[];
}

export interface View {
  video: Video;
  plan: Plan;
  /** Images by the path written in the script. */
  pictures: Map<string, Picture>;
  screens: Map<Scene, Screen>;
  clips: Map<Scene, Reel>;
  /** The photos that are on screen. */
  album: Album;
  custom: Map<Scene, CustomModule & { draw: DrawCustom; path: string }>;
  /** A moment of the film as a picture, `share` as large as the one being drawn, and without its title, captions and signs. What comes to it
   *  only now, second by second, `runs`. */
  still: (echo: Echo, t: number, share: number, runs?: boolean) => { picture: Surface; drawn: Drawn[] };
}

/** The colour of a speaker's name and words. The narrator has the look's own; if there is none, the first speaker does. */
export function hueOf(video: Video, plan: Plan, look: Look, who = ""): string {
  const speakers = [...(plan.words.some((word) => !word.who) ? [""] : []), ...video.cast.map(({ name }) => name)];
  return [look.hi, look.alt, "#6F4DF0", "#0FA3B8", "#C77700"][Math.max(0, speakers.indexOf(who)) % 5];
}

/** Black or white, whichever is easier to read on `hex`. */
export const inkOn = (hex: string): string => (brightness(hex) > 0.19 ? "#15181F" : "#FFFFFF");

export const upright = (sheet: Pick<Pen, "W" | "H">) => sheet.H > sheet.W;
export const wide = (pen: Pen) => pen.W > pen.H * 1.2;

/** The colour behind a big statement: another one each time. */
export const fieldOf = (video: Video, look: Look, scene: Scene): string => look.field[video.scenes.filter((s) => /^(title|words|edit)$/.test(s.kind) && s.index < scene.index).length % look.field.length];

/** The part of the picture that content may use: inside the margins and above the captions. */
export function safeArea(pen: Pen, captions: boolean): Rect {
  // apps for phones lay their own names and buttons over the first 14% and at least the last 20% of a tall video
  const top = pen.H > pen.W * 1.6 ? Math.round(pen.H * 0.14) : 110;
  if (upright(pen)) return { x: 64, y: top, w: pen.W - 128, h: pen.H * (captions ? 0.745 : 0.8) - top };
  const side = wide(pen) ? 110 : 60;
  return { x: side, y: 76, w: pen.W - side * 2, h: pen.H - 76 - (captions ? 178 : 84) };
}

/** The middle of the caption line. */
export const captionY = (sheet: Pick<Pen, "W" | "H">): number => (upright(sheet) ? sheet.H * 0.8 : sheet.H - 92);
/** Where the captions begin. */
export const floorOf = (sheet: Pick<Pen, "W" | "H">): number => captionY(sheet) - (sheet.H > sheet.W ? 60 : 46);

/** What a scene shows between the place of its title and that of its captions. */
export function shownOf(pen: Pen): Rect {
  const y = safeArea(pen, true).y - 26;
  return { x: 0, y, w: pen.W, h: floorOf(pen) - 6 - y };
}

/** Another scene of the film in a box of this one, by its title or by its number on the sheet, as it is at second `t` of the film: while `t` goes on, it does,
 *  too. Its title and captions are left out. Returns where its things are now, by their label or emoji. */
export function replay(pen: Pen, view: View, which: string | number, t: number, box: Rect): (name: string) => Rect | undefined {
  const { scenes } = view.video;
  const scene = typeof which === "number" ? scenes[which - 1] : scenes.find(({ title }) => title.toLowerCase() === which.toLowerCase());
  if (!scene) throw new UserError(`replay: the film has no scene ${typeof which === "number" ? which : `"${which}"`}; its titles: ${scenes.map(({ title, kind }, i) => `${i + 1} ${title || kind}`).join(", ")}`);
  const shown = shownOf(pen);
  const k = Math.min(box.w / shown.w, box.h / shown.h);
  const r = { x: box.x + (box.w - shown.w * k) / 2, y: box.y + (box.h - shown.h * k) / 2, w: shown.w * k, h: shown.h * k };
  const at = Math.max(scene.start, Math.min(scene.end - 0.05, t));
  const { picture, drawn } = view.still({ of: scene.index, from: scene.start, t: at }, at, k > 0.6 ? 1 : 0.5, at === t);
  const s = picture.width / pen.W;
  pen.g.save();
  pen.g.imageSmoothingQuality = "high";
  pen.g.drawImage(picture as unknown as CanvasImageSource, shown.x * s, shown.y * s, shown.w * s, shown.h * s, r.x, r.y, r.w, r.h);
  pen.g.restore();
  return (name) => {
    const found = drawn.find(({ text, alpha }) => text === name && alpha > 0.05);
    return found && { x: r.x + (found.x - shown.x) * k, y: r.y + (found.y - shown.y) * k, w: found.w * k, h: found.h * k };
  };
}

/** The right end and the middle of the sign that says "metaphor" or "for real": in the line of the scene's title. */
export const signAt = (pen: Pen) => (upright(pen) ? { right: pen.W - 64, y: safeArea(pen, true).y + 38 } : { right: pen.W - 56, y: 84 });

/** How the scene's title appears and leaves, for `put`. */
export function heads(pen: Pen, scene: Scene): { dy?: number; k?: number; a?: number } {
  // it makes room when the camera comes near
  const a = 1 - pen.near;
  if (pen.headed === "gone" || !a) return { a: 0 };
  if (pen.headed === "goes") return { a: a * (1 - pen.p(scene.end, 0.16, linear)) };
  if (pen.headed === "stays" || !scene.index) return { a };
  const come = pen.enter(scene.start + 0.14);
  return { ...come, a: come.a * a };
}

/** How wide what stands in the upper right corner of a scene is: the sign that says "metaphor" or "for real", or a running number. */
export const cornerOf = ({ opts, runs }: Scene): number => (runs ? 390 : opts.world && opts.world !== "none" ? 290 : 0);

/** Draws the scene's title and subtitle, and returns the space left under them. */
export function heading(pen: Pen, scene: Scene, area: Rect): Rect {
  if (!scene.title) return area;
  const full = area;
  const { look } = pen;
  // what stands in the corner is in the same line
  area = { ...area, w: area.w - cornerOf(scene) };
  pen.layer = "heading";
  const size = upright(pen) ? 70 : 62;
  // the note beside a window has it already
  const mark = scene.opts.icon && scene.opts.icon !== scene.note?.icon ? size * 1.5 : 0;
  const { hand } = pen;
  const centred = Boolean(hand?.centred) && !mark;
  const align = centred ? ("center" as const) : ("left" as const);
  const words = look.caps ? scene.title.toUpperCase() : scene.title;
  const style = { size, min: 44, weight: look.headWeight, family: look.head, lines: upright(pen) ? 3 : 2, lh: 1.12, align, balance: centred };
  const more = { size: 36, min: 28, weight: 500, color: look.sub, lines: 2, align };
  const room = { x: area.x + mark, y: area.y, w: area.w - mark, h: size * 2.4 };
  // the layout must not depend on how far the heading has come in
  const title = pen.fit(words, room, style);
  const below = { x: area.x, y: area.y + title.height + 8, w: area.w, h: 90 };
  const end = area.y + title.height + (scene.sub ? pen.fit(scene.sub, below, more).height + 8 : 0);
  pen.put(area.x, area.y, heads(pen, scene), () => {
    pen.block(words, room, style);
    if (mark) pen.icon(scene.opts.icon, area.x + size * 0.6, area.y + size * 0.56, size * 1.2);
    if (scene.sub) pen.block(scene.sub, below, more);
    hand?.rule(pen, area.x, end, area.w, { ...room, w: title.width, h: title.height });
  });
  const bottom = end + (hand ? 54 : 40);
  return { ...full, y: bottom, h: area.y + area.h - bottom };
}

/** Measures without drawing: the clip is empty and nothing is noted. */
export function quietly<T>(pen: Pen, measure: () => T): T {
  const { g, clock } = pen;
  const [count, next] = [pen.drawn.length, clock.next];
  g.save();
  g.beginPath();
  g.clip();
  const result = measure();
  g.restore();
  pen.drawn.length = count;
  clock.next = next;
  return result;
}

/** 0 to 1: how much item `i` is the one being spoken about. */
export function focus(pen: Pen, items: Pick<Item, "cue">[], i: number): number {
  const later = items.map((x) => x.cue).filter((t) => t > items[i].cue + 0.01);
  return pen.p(items[i].cue, 0.3) * (1 - pen.p(later.length ? Math.min(...later) : Infinity, 0.35));
}

/** The items of a scene, each with the time at which the voice comes to it, also if it has been there from the start. */
export const spokenOf = ({ items, opts }: Scene): Item[] => (opts.show === "all" ? items.map((item) => ({ ...item, cue: Number.isFinite(item.heard) ? item.heard : Infinity })) : items);

const opened = (pen: Pen, scene: Scene) => (scene.index ? pen.p(scene.start + 0.15, 0.5) : 1);
/** How faintly the place of something is there from the start, until the thing itself comes. So nothing jumps, and no page
 *  looks as if something were missing. */
export const waiting = (pen: Pen, scene: Scene, cue: number, a = 0.28): number => a * opened(pen, scene) * (1 - pen.p(cue, 0.3));
/** The empty place of a card. */
export const ghost = (pen: Pen, scene: Scene, r: Rect, cue: number): void => pen.put(r.x, r.y, { a: waiting(pen, scene, cue, 0.42) }, () => (pen.hand ? pen.hand.ghost(pen, r) : pen.box(r, pen.look.radius, pen.look.card, pen.look.line, 3)));
/** How strongly something shows that may be read before it is spoken of, such as the names in a chart. */
export const early = (pen: Pen, scene: Scene, cue: number): number => opened(pen, scene) * (0.5 + 0.5 * pen.p(cue, 0.3));

/** The size in which all of these fit. If one is so long that it would make the others tiny, it alone is smaller. */
export const together = (sizes: number[]): number => Math.max(Math.min(...sizes), Math.max(...sizes) * 0.75);

/** Splits `area` into a grid and returns the cells, the last row centred. `from` 0 starts at the top, 0.5 centres. */
export function grid(area: Rect, count: number, columns: number, gap: number, tallest = Infinity, from = 0.5): Rect[] {
  const rows = Math.ceil(count / columns);
  const w = (area.w - gap * (columns - 1)) / columns;
  const h = Math.min(tallest, (area.h - gap * (rows - 1)) / rows);
  const top = area.y + (area.h - rows * h - (rows - 1) * gap) * from;
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / columns);
    const inRow = Math.min(columns, count - row * columns);
    const left = area.x + (area.w - inRow * w - (inRow - 1) * gap) / 2;
    return { x: left + (i % columns) * (w + gap), y: top + row * (h + gap), w, h };
  });
}

/** A tick, drawn as if by hand. */
export function tick(pen: Pen, x: number, y: number, size: number, color: string, p: number): void {
  if (p <= 0) return;
  const { g } = pen;
  const points = [[-0.34, 0.02], [-0.08, 0.28], [0.36, -0.26]].map(([a, b]) => [x + a * size, y + b * size]);
  g.strokeStyle = color;
  g.lineWidth = size * 0.16;
  g.lineCap = g.lineJoin = "round";
  g.beginPath();
  g.moveTo(points[0][0], points[0][1]);
  const [one, two] = [Math.min(1, p / 0.4), Math.max(0, (p - 0.4) / 0.6)];
  g.lineTo(points[0][0] + (points[1][0] - points[0][0]) * one, points[0][1] + (points[1][1] - points[0][1]) * one);
  if (two) g.lineTo(points[1][0] + (points[2][0] - points[1][0]) * two, points[1][1] + (points[2][1] - points[1][1]) * two);
  g.stroke();
}

/** What lies behind an icon that stands alone: a glow, or a sticker where everything has an edge, as its ground may have the colour of the icon. */
export function halo(pen: Pen, x: number, y: number, size: number, color = pen.look.hi): void {
  const { look } = pen;
  if (pen.hand) return;
  if (look.edge) pen.disc(x, y, size / 2, { fill: look.card, stroke: look.line, width: Math.min(look.edge, size * 0.04) });
  else pen.put(0, 0, { a: 0.13 }, () => pen.disc(x, y, size / 2, { fill: color }));
}

/** Where the numbers of a scene come from. */
export function sourceLine(pen: Pen, scene: Scene, area: Rect): void {
  if (!scene.opts.source) return;
  pen.layer = "source";
  pen.put(0, 0, { a: pen.p(scene.start + 0.6, 0.4) }, () => pen.block(`Source: ${scene.opts.source}`, { x: area.x, y: area.y + area.h - 36, w: area.w, h: 42 }, { size: 28, min: 26, weight: 500, color: pen.look.sub, lines: 1 }));
}

/** A disc with a few letters or a tick on it. */
export function badge(pen: Pen, x: number, y: number, size: number, fill: string, ink: string, text = "", ticked = 0): void {
  pen.disc(x, y, size / 2, { fill });
  if (text) pen.text(text, x, y, { size: size * 0.5, weight: 800, color: ink, align: "center" });
  tick(pen, x, y, size * 0.62, ink, ticked);
}
