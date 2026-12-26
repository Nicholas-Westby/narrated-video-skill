// Points that belong together: a list, steps, what there is to remember, and numbers. While the voice speaks about one of them it has the picture
// to itself; how they stand beside each other is the last thing that is seen.
import { inOutCubic, linear } from "../clock.ts";
import type { Pen } from "../pen.ts";
import { same, totalAt } from "../rate.ts";
import type { Item, Rect, Scene } from "../types.ts";
import { type View, badge, grid, halo, shownOf, signAt, spokenOf, sourceLine, together, upright, waiting, wide } from "./common.ts";
import { CORNER, running } from "./live.ts";
import { type Face, type Faces, type Part, gathering, montage, opening, pictured, said } from "./montage.ts";
import { drawSize, sizeOf } from "./size.ts";

/** What stands for a point, with its middle at (x, y). */
type Shape = (item: Item, i: number, x: number, y: number, size: number) => Part[];

/** One point as large as it gets: what it shows on one side, and beside or below it what it says. `art` draws into the room that it is given. */
function alone(pen: Pen, { label, detail }: Pick<Item, "label" | "detail">, r: Rect, art: (room: Rect) => Part[], share = 0.36): Face {
  const { look } = pen;
  const beside = wide(pen);
  const room = beside ? { x: r.x, y: r.y + r.h * 0.03, w: r.w * share, h: r.h * 0.94 } : { x: r.x, y: r.y, w: r.w, h: r.h * 0.5 };
  const words = beside ? { x: r.x + r.w * (share + 0.05), y: r.y, w: r.w * (0.95 - share), h: r.h } : { x: r.x, y: r.y + r.h * 0.54, w: r.w, h: r.h * 0.46 };
  const align = beside ? ("left" as const) : ("center" as const);
  const style = { size: beside ? 104 : 88, min: 44, weight: look.headWeight, family: look.head, lines: 4, lh: 1.08, align, balance: true };
  const more = { size: 54, min: 32, weight: 500, lines: 3, lh: 1.2, align, color: look.sub, balance: true };
  const [high, low] = detail ? [words.h * 0.62, words.h * 0.32] : [words.h * 0.94, 0];
  const [a, b] = [pen.fit(label, { w: words.w, h: high }, style).height, detail ? pen.fit(detail, { w: words.w, h: low }, more).height + 24 : 0];
  const top = beside ? words.y + (words.h - a - b) / 2 : words.y;
  return { parts: [...art(room), said(pen, "label", label, { ...words, y: top, h: high }, style), ...(detail ? [said(pen, "detail", detail, { ...words, y: top + a + 24, h: low }, more)] : [])] };
}

/** What a point shows: its icon, or else its number or a tick. `doing`: whoever follows along has done it when the next one comes. */
function marks(pen: Pen, scene: Scene, lead: "number" | "tick" | "", doing = false) {
  const { look } = pen;
  const spoken = spokenOf(scene);
  const number = (i: number, x: number, y: number, size: number, id = "lead"): Part => {
    const next = spoken[i + 1];
    const done = doing && next ? pen.p(next.cue - 0.25, 0.35, linear) : 0;
    return { id, x, y, size, same: true, draw: () => (done > 0.5 ? badge(pen, x, y, size, look.good, look.bg[0], "", (done - 0.5) * 2) : badge(pen, x, y, size, look.hi, look.hiInk, String(i + 1))) };
  };
  const ticked = (item: Item, x: number, y: number, size: number, id = "lead"): Part => ({ id, x, y, size, same: true, draw: () => badge(pen, x, y, size, look.good, look.bg[0], "", pen.p(spoken[scene.items.indexOf(item)].cue + 0.2, 0.4, linear)) });
  const sign: Shape = (item, i, x, y, size) => (item.icon ? [pictured(pen, item.icon, x, y, size)] : [lead === "tick" ? ticked(item, x, y, size) : number(i, x, y, size)]);
  const large = (item: Item, i: number, room: Rect): Part[] => {
    const [x, y, size] = [room.x + room.w / 2, room.y + room.h / 2, Math.min(room.w, room.h)];
    if (!item.icon) return sign(item, i, x, y, size * 0.74);
    const far = size * 0.36;
    return [behind(pen, x, y, size), pictured(pen, item.icon, x, y, size * (look.edge ? 0.62 : 0.72)), ...(lead === "number" ? [number(i, x - far, y - far, size * 0.2, "n")] : lead === "tick" ? [ticked(item, x + far, y + far, size * 0.2, "n")] : [])];
  };
  /** On the rail, over its stop. */
  const small: Shape = (item, i, x, y, size) => [...(item.icon && look.edge ? [behind(pen, x, y, size * 1.3)] : []), ...sign(item, i, x, y, size)];
  return { sign, large, small, number, ticked };
}

const behind = (pen: Pen, x: number, y: number, size: number): Part => ({ id: "halo", x, y, size, same: Boolean(pen.look.edge), draw: () => halo(pen, x, y, size) });

/** Points as cards beside each other. */
function cards(pen: Pen, { items }: Scene, box: Rect, sign: Shape): Faces["whole"] {
  const { look } = pen;
  const columns = items.length <= 4 ? items.length : 3;
  const detailed = items.some((x) => x.detail);
  const cells = grid(box, items.length, columns, 40, items.length > 4 ? 340 : detailed ? 540 : 480).map((cell) => (columns < 3 ? { ...cell, x: cell.x + cell.w * 0.08, w: cell.w * 0.84 } : cell));
  // one size and one line for all: cards side by side are read as a row
  const [{ w, h }] = cells;
  const size = Math.min(h * (detailed ? 0.38 : 0.48), w * 0.54, 230);
  const label = { size: 50, min: 30, weight: 800, lines: 2, lh: 1.1, align: "center" as const };
  const names = { ...label, size: together(items.map((item) => pen.fit(item.label, { w: w - 56, h: 120 }, label).size)) };
  const text = Math.max(...items.map((item) => pen.fit(item.label, { w: w - 56, h: 120 }, names).height));
  const detail = { size: 36, min: 26, weight: 500, lines: 3, lh: 1.2, align: "center" as const, color: look.sub };
  const room = { w: w - 56, h: h - size - text - 90 };
  const small = detailed ? { ...detail, size: together(items.filter((item) => item.detail).map((item) => pen.fit(item.detail, room, detail).size)) } : detail;
  const more = detailed ? Math.max(...items.filter((item) => item.detail).map((item) => pen.fit(item.detail, room, small).height)) + 14 : 0;
  return (item, i) => {
    const r = cells[i];
    const top = r.y + (r.h - size - 26 - text - more) / 2;
    return { card: r, parts: [...sign(item, i, r.x + r.w / 2, top + size / 2, size), said(pen, "label", item.label, { x: r.x + 28, w: room.w, y: top + size + 26, h: 120 }, names), ...(item.detail ? [said(pen, "detail", item.detail, { x: r.x + 28, w: room.w, y: top + size + 26 + text + 14, h: room.h }, small)] : [])] };
  };
}

/** One point under the other, led by what stands for it, which is `broad` times as wide as it is high. */
function rows(pen: Pen, scene: Scene, box: Rect, sign: Shape, broad = (_: Item) => 1): Pick<Faces, "whole" | "waits"> {
  const { look } = pen;
  const { items } = scene;
  const gap = items.length > 4 ? 18 : 28;
  const tall = upright(pen);
  // a few points may be large, and many stand in two columns
  const few = items.length < 4;
  const deep = wide(pen) && items.length > 6 ? Math.ceil(items.length / 2) : items.length;
  const columns = grid(box, deep, 1, gap, tall ? (items.length > 4 ? 230 : 290) : few ? 220 : 176);
  const half = (box.w - 60) / 2;
  const cells = items.map((_, i) => (deep < items.length ? { ...columns[i % deep], x: box.x + (i < deep ? 0 : half + 60), w: half } : columns[i]));
  const size = Math.min(cells[0].h * 0.6, tall ? 160 : 100);
  const spot = (i: number) => ({ x: cells[i].x + 24 + size / 2, y: cells[i].y + cells[i].h / 2 });
  const texts = items.map((item, i) => {
    const r = cells[i];
    const left = r.x + size * broad(item) + 60;
    return { x: left, w: r.x + r.w - left - 24 };
  });
  const label = { size: tall || few ? 72 : 56, min: 34, weight: 700, lines: 2, lh: 1.12 };
  const high = cells[0].h;
  const named = (item: Item) => ({ h: high * (item.detail ? 0.6 : 0.95), lines: !tall && item.detail ? 1 : 2 });
  const sizes = items.map((item, i) => pen.fit(item.label, { w: texts[i].w, h: named(item).h }, { ...label, size: Math.min(label.size, high * (item.detail ? 0.36 : 0.55)), lines: named(item).lines }).size);
  const name = together(sizes);
  return {
    waits: (item, i) => {
      const { x, y } = spot(i);
      // later steps show their number only: how far there is to go, without giving it away
      const numbered = scene.kind === "steps";
      pen.put(x, y, { a: waiting(pen, scene, item.cue, numbered ? 0.35 : 0.28) }, () => badge(pen, x, y, numbered ? size : size * 0.6, look.sub, look.bg[0], numbered ? String(i + 1) : ""));
    },
    whole: (item, i) => {
      const { x, y } = spot(i);
      const { h, lines } = named(item);
      const own = { ...label, size: Math.min(name, sizes[i]), min: Math.min(label.min, sizes[i]), lines };
      const detail = { size: Math.min(tall ? 48 : 40, high * 0.27), min: 26, weight: 500, lines: 2, color: look.sub };
      const [a, b] = [pen.fit(item.label, { w: texts[i].w, h }, own).height, item.detail ? pen.fit(item.detail, { w: texts[i].w, h: high * 0.5 }, detail).height + 2 : 0];
      const top = y - (a + b) / 2;
      return { card: cells[i], quiet: true, parts: [...sign(item, i, x, y, size), said(pen, "label", item.label, { ...texts[i], y: top, h }, own), ...(item.detail ? [said(pen, "detail", item.detail, { ...texts[i], y: top + a + 2, h: high * 0.5 }, detail)] : [])] };
    },
  };
}

/** Two to six points: side by side when each has an icon, otherwise one under the other. */
export function list(pen: Pen, scene: Scene, area: Rect): void {
  const box = opening(pen, scene, area);
  const { items, opts } = scene;
  const { sign, large, small } = marks(pen, scene, "");
  const beside = items.every((x) => x.icon) && opts.style !== "rows" && wide(pen);
  // where each point only comes to its place, a number would promise an order
  const plain: Shape = (item, i, x, y, size) => (item.icon || gathering(scene) !== undefined ? sign(item, i, x, y, size) : [{ id: "lead", x, y, size, same: true, draw: () => pen.box({ x: x - 11, y: y - 11, w: 22, h: 22 }, 6, pen.look.hi) }]);
  montage(pen, scene, box, {
    large: (item, i, r) => alone(pen, item, r, (room) => large(item, i, room)),
    small: (item, i, x, y) => ({ parts: small(item, i, x, y - 62, 76) }),
    ...(beside ? { whole: cards(pen, scene, box, plain) } : rows(pen, scene, box, plain)),
  });
}

/** One after the other, on a line with a stop for each. */
export function steps(pen: Pen, scene: Scene, area: Rect, view: View): void {
  const box = opening(pen, scene, area);
  const { look } = pen;
  // in a tutorial the viewer follows along, so a step is ticked off when the next one comes. What happens, or is planned, is not
  const { sign, large, small, number } = marks(pen, scene, "number", view.video.settings.type === "tutorial");
  const both: Shape = (item, i, x, y, size) => (item.icon ? [number(i, x, y, size, "n"), pictured(pen, item.icon, x + size * 1.15, y, size)] : sign(item, i, x, y, size));
  montage(pen, scene, box, {
    large: (item, i, r) => alone(pen, item, r, (room) => large(item, i, room)),
    // its number becomes the stop
    small: (item, i, x, y) => ({ parts: [number(i, x, y + 24, 54, item.icon ? "n" : "lead"), ...(item.icon ? small(item, i, x, y - 64, 72) : [])] }),
    stop: (i, x, y, p) => {
      pen.disc(x, y, 25, { fill: look.card });
      pen.disc(x, y, 25, { stroke: p ? look.mark : look.sub, width: 4 + 2 * p });
      pen.text(String(i + 1), x, y, { size: 27, weight: 800, color: p ? look.mark : look.sub, align: "center" });
    },
    ...rows(pen, scene, box, both, ({ icon }) => (icon ? 2.15 : 1)),
  });
}

/** What the film was about, once more: each point with the moment in which it could be seen. */
export function recap(pen: Pen, scene: Scene, area: Rect, view: View): void {
  const box = opening(pen, { ...scene, title: scene.title || "To remember" }, area);
  const { items } = scene;
  const { sign, large, small, ticked } = marks(pen, scene, "tick");
  if (gathering(scene) === undefined || !items.some(({ echo }) => echo)) {
    return montage(pen, scene, box, {
      large: (item, i, r) => alone(pen, item, r, (room) => large(item, i, room)),
      small: (item, i, x, y) => ({ parts: small(item, i, x, y - 62, 76) }),
      ...rows(pen, scene, box, sign),
    });
  }
  const { look } = pen;
  // of the old picture, neither the place of its title nor that of its captions
  const shown = shownOf(pen);
  const ratio = pen.W / shown.h;
  const share = wide(pen) ? 0.52 : 0.86;
  /** The moment itself, or what stands for the point, on a print that is `w` wide. */
  const print = (item: Item, i: number, x: number, y: number, w: number): Part[] => {
    const [h, edge] = [w / ratio, w * 0.014];
    const r = { x: x - w / 2, y: y - h / 2, w, h };
    const { echo } = item;
    return [{ id: "lead", x, y, size: w, same: true, draw: () => {
      pen.card({ x: r.x - edge, y: r.y - edge, w: w + edge * 2, h: h + edge * 2 }, { radius: Math.min(look.radius, w * 0.03) });
      if (!echo) return sign(item, i, x, y, h * 0.6).forEach(({ draw }) => draw());
      const long = echo.t - echo.from;
      const t = echo.from + long * pen.p(item.cue, long, linear);
      const { picture } = view.still(echo, t, share, t < echo.t);
      const k = picture.width / pen.W;
      pen.g.save();
      pen.g.imageSmoothingQuality = "high";
      pen.g.drawImage(picture as unknown as CanvasImageSource, 0, shown.y * k, picture.width, shown.h * k, r.x, r.y, w, h);
      pen.g.restore();
    } }];
  };
  const columns = wide(pen) ? (items.length > 4 ? 3 : items.length === 4 ? 2 : items.length) : upright(pen) || items.length < 3 ? 1 : 2;
  const cells = grid(box, items.length, columns, 36);
  const [{ w, h }] = cells;
  // upright, and with four of them, the picture stands beside its words
  const beside = columns === 1 || (wide(pen) && items.length === 4);
  const width = beside ? Math.min(w * (columns === 1 ? 0.42 : 0.54), (h - 20) * ratio) : Math.min(w - 20, (h - 130) * ratio, 640);
  const label = { size: 46, min: 28, weight: 700, lines: beside ? 4 : 3, lh: 1.12, align: beside ? ("left" as const) : ("center" as const), balance: true };
  const room = beside ? { w: w - width - 60, h: h - 20 } : { w: w - 20, h: Math.min(170, h - width / ratio - 40) };
  const one = { ...label, size: together(items.map((item) => pen.fit(item.label, room, label).size)) };
  montage(pen, scene, box, {
    large: (item, i, r) => alone(pen, item, r, (room) => {
      const wideness = Math.min(room.w * 0.96, room.h * 0.96 * ratio);
      const [x, y] = [room.x + room.w / 2, room.y + room.h / 2];
      return [...print(item, i, x, y, wideness), ticked(item, x + wideness / 2 - 6, y + wideness / ratio / 2 - 6, 84, "n")];
    }, share),
    small: (item, i, x, y, w) => ({ parts: print(item, i, x, y - 14 - Math.min(w, 96 * ratio) / ratio / 2, Math.min(w, 96 * ratio)) }),
    whole: (item, i) => {
      const r = cells[i];
      const high = width / ratio;
      const text = pen.fit(item.label, room, one).height;
      const all = beside ? high : high + 34 + text;
      const [x, y] = beside ? [r.x + 10 + width / 2, r.y + r.h / 2] : [r.x + r.w / 2, r.y + (r.h - all) / 2 + high / 2];
      const words = beside ? { x: r.x + width + 60, y: r.y + 10, ...room } : { x: r.x + 10, y: y + high / 2 + 34, ...room };
      return { parts: [...print(item, i, x, y, width), ticked(item, x + width / 2 - 4, y + high / 2 - 4, 56, "n"), said(pen, "label", item.label, words, { ...one, valign: beside ? "middle" : "top" })] };
    },
  });
}

/** Numbers: how much, and beside what. */
export function stat(pen: Pen, scene: Scene, area: Rect): void {
  const { look } = pen;
  const { items, opts } = scene;
  const all = opening(pen, scene, area);
  const box = { ...all, h: all.h - (opts.source ? 50 : 0) };
  const across = wide(pen);
  const n = items.length;
  const letters = { weight: look.headWeight, family: look.head, lines: 1, lh: 1.05, min: 40, color: look.mark, align: "center" as const };
  // what runs needs room for all that it comes to in this scene
  const figure = ({ rate, written }: Item) => (rate ? totalAt(rate, scene.end) : written!);
  const number = (item: Item, x: number, y: number, size: number): Part => ({ id: "lead", x, y, size, same: true, draw: () => (item.rate ? running(pen, item.rate, scene.end, x, y, { ...letters, size }) : void pen.text(item.written!, x, y, { ...letters, size })) });
  const sizes = new Map(items.map((item) => [item, item.rate ? undefined : sizeOf(item.written!, item.label)]));
  const strip = (item: Item, r: Rect): Part[] => {
    const size = sizes.get(item);
    return size ? [{ id: "size", x: r.x + r.w / 2, y: r.y + r.h / 2, size: r.w, same: true, draw: () => drawSize(pen, size, r, pen.p(item.cue + 0.3, 1.1, inOutCubic), item.icon) }] : [];
  };
  const rate = (item: Item, x: number, y: number, w: number): Part[] => (item.rate ? [{ id: "rate", x, y, size: 36, draw: () => void pen.label(item.rate!.written, x, y, 36, { weight: 600, color: look.sub, fit: w }) }] : []);

  const cells = grid(box, n, across ? n : 1, 40, 560);
  const [{ w, h }] = cells;
  const art = items.some(({ icon }) => icon) ? Math.min(150, h * 0.26) : 0;
  const scaled = [...sizes.values()].some(Boolean) ? Math.min(92, h * 0.2) : 0;
  const rated = items.some(({ rate }) => rate) ? 58 : 0;
  // numbers beside each other have one size, or the shortest would look like the most important, and stand on one line
  const most = Math.min(300, h * (art || scaled ? 0.36 : n > 1 ? 0.44 : 0.54), w * (n > 1 ? 0.36 : 0.3));
  const size = Math.min(...items.map((item) => pen.fit(figure(item), { w: w * 0.84, h: most * 1.1 }, { ...letters, size: most }).size));
  const label = { size: n > 1 ? 42 : 56, min: 30, weight: 600, lines: 3, align: "center" as const, color: look.sub };
  const below = { w: w * 0.84, h: Math.max(60, Math.min(h * 0.4, h - art - scaled - size * 1.1 - 60 - rated)) };
  const tallest = Math.max(...items.map((item) => pen.fit(item.label, below, label).height));
  const whole = (item: Item, i: number): Face => {
    const r = cells[i];
    const x = r.x + r.w / 2;
    const top = r.y + (r.h - art - size * 1.05 - (scaled ? scaled + 30 : 0) - tallest - rated - 16) / 2 + art;
    const under = top + size * 1.05 + 16;
    return { card: n > 1 ? r : undefined, parts: [
      ...(item.icon ? [pictured(pen, item.icon, x, top - art / 2, art, "icon")] : []), number(item, x, top + size * 0.525, size),
      ...(scaled ? strip(item, { x: r.x + r.w * 0.1, y: under + 6, w: r.w * 0.8, h: scaled }) : []),
      said(pen, "label", item.label, { x: r.x + r.w * 0.08, y: under + (scaled ? scaled + 30 : 0), ...below }, label), ...rate(item, x, under + (scaled ? scaled + 30 : 0) + tallest + 32, below.w),
    ] };
  };
  const large = (item: Item, _: number, r: Rect): Face => {
    // the numbers on the rail are close enough to be taken for a part of it
    const [low, away] = sizes.get(item) ? [Math.min(140, r.h * 0.24), 48] : [0, 0];
    const upper = { ...r, h: r.h - (low ? low + away + 30 : 0) };
    const face = alone(pen, { label: item.label, detail: "" }, upper, (room) => {
      const sign = item.icon ? Math.min(150, room.h * 0.3) : 0;
      const own = pen.fit(figure(item), { w: room.w, h: room.h - sign - (item.rate ? 60 : 0) }, { ...letters, size: 330 });
      const top = room.y + (room.h - sign - own.height - (item.rate ? 60 : 0)) / 2;
      const x = room.x + room.w / 2;
      return [...(sign ? [pictured(pen, item.icon, x, top + sign * 0.45, sign * 0.9, "icon")] : []), number(item, x, top + sign + own.height / 2, own.size), ...rate(item, x, top + sign + own.height + 24, room.w)];
    }, 0.5);
    return { parts: [...face.parts, ...(low ? strip(item, { x: r.x + r.w * 0.05, y: r.y + r.h - low - away, w: r.w * 0.9, h: low }) : [])] };
  };
  montage(pen, scene, box, {
    large, whole,
    small: (item, _, x, y, w) => ({ parts: [number(item, x, y - 50, Math.min(58, (58 * w) / Math.max(1, pen.width(figure(item), { ...letters, size: 58 }))))] }),
    // what has run in the corner until now comes from there
    from: (item) => {
      const { right, y } = signAt(pen);
      return same(item, scene) ? { parts: [number(item, right - 110, y, CORNER), ...(item.icon ? [pictured(pen, item.icon, right - 250, y, CORNER * 1.25, "icon")] : [])] } : undefined;
    },
  });
  sourceLine(pen, scene, area);
}
