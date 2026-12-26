// The note beside a window. What is entered in a form lifts off the picture of the form and lands on it, stays there when the form is gone, and is
// ticked off where the page shows it again. After a film by Codex.
import { type Picture, createSurface } from "../canvas.ts";
import { inOutCubic, linear, outBack } from "../clock.ts";
import type { Pen } from "../pen.ts";
import type { Item, Kept, Rect, Scene } from "../types.ts";
import { type View, wide } from "./common.ts";

const [PAPER, PALE, BLANK, DOTS, GREEN] = ["#FFFBEB", "#4F5A60", "#F1E9CE", "#C9BD95", "#13805A"];
/** How long a slip is on its way, and how long after its mark it leaves when the voice does not say what is on it. */
const [FLIES, WAITS] = [0.75, 0.55];
export const leaves = (item: Item) => Math.max(item.cue + WAITS, item.noted ?? 0);

/** How high a line of the note is, and what is above them all. */
const rowOf = (count: number, icon: string) => (count > 4 ? 112 : icon ? 142 : Math.min(190, 570 / count));
const headOf = (count: number, icon: string) => (icon ? Math.max(136, Math.min(330, 664 - count * rowOf(count, icon))) : 64);

/** Where the note lies, and what it leaves for the window. It never moves from scene to scene. */
export function noteArea(pen: Pen, scene: Scene, box: Rect): [note: Rect, rest: Rect] {
  const { rows, icon } = scene.note!;
  if (wide(pen)) {
    const [w, h] = [356, Math.min(box.h, headOf(rows.length, icon) + rows.length * rowOf(rows.length, icon) + 26)];
    return [{ x: box.x, y: box.y + box.h - h, w, h }, { ...box, x: box.x + w + 40, w: box.w - w - 40 }];
  }
  const h = 44 + Math.ceil(rows.length / 3) * 150;
  return [{ x: box.x, y: box.y + box.h - h, w: box.w, h }, { ...box, h: box.h - h - 34 }];
}

interface Ink { at: Rect; paper: string }
const inks = new WeakMap<Picture, Map<Kept, Ink>>();
/** What is written in a place of a picture, and on which colour. Most of a field is empty, and at the end of a list stands an arrow. */
function inkOf(picture: Picture, kept: Kept): Ink {
  const known = inks.get(picture) ?? new Map<Kept, Ink>();
  inks.set(picture, known);
  if (known.has(kept)) return known.get(kept)!;
  // the line around a field is not a part of what it says
  const edge = kept.field ? Math.min(kept.at.w, kept.at.h) * 0.14 : 0;
  const [x, y, w, h] = [kept.at.x + edge, kept.at.y + edge, kept.at.w - 2 * edge, kept.at.h - 2 * edge].map((n) => Math.max(1, Math.round(n * kept.scale)));
  const g = createSurface(w, h).getContext("2d");
  g.drawImage(picture, -x, -y);
  const { data } = g.getImageData(0, 0, w, h);
  const counts = new Map<number, number>();
  const key = (i: number) => ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3);
  for (let i = 0; i < data.length; i += 4) counts.set(key(i), (counts.get(key(i)) ?? 0) + 1);
  const [most] = [...counts].reduce((a, b) => (b[1] > a[1] ? b : a));
  let first = 0;
  while (key(first) !== most) first += 4;
  const own = [data[first], data[first + 1], data[first + 2]];
  const dark = (px: number, py: number) => {
    const i = (py * w + px) * 4;
    return Math.abs(data[i] - own[0]) + Math.abs(data[i + 1] - own[1]) + Math.abs(data[i + 2] - own[2]) > 90;
  };
  const range = (n: number) => Array.from({ length: n }, (_, i) => i);
  const columns = range(w).filter((px) => range(h).some((py) => dark(px, py)));
  // the first words, up to a gap that is wider than any between words
  const end = columns.findIndex((px, i) => i > 0 && px - columns[i - 1] > h * (kept.field ? 0.62 : 3));
  const [from, to] = columns.length ? [columns[0], columns[(end < 0 ? columns.length : end) - 1]] : [0, w - 1];
  const lines = range(h).filter((py) => range(to - from + 1).some((i) => dark(from + i, py)));
  const [top, bottom] = lines.length ? [lines[0], lines.at(-1)!] : [0, h - 1];
  const ink = { at: { x: x + from, y: y + top, w: to - from + 1, h: bottom - top + 1 }, paper: `rgb(${own.join()})` };
  known.set(kept, ink);
  return ink;
}

/** The note, and what is on its way to it. `onto` tells where something of the page is on screen right now. */
export function drawNote(pen: Pen, scene: Scene, at: Rect, view: View, onto: (r: Rect) => Rect): void {
  const { g, look } = pen;
  const { rows, done, icon } = scene.note!;
  const by = (kept: Kept, verb: string) => scene.items.find((item) => item.verb === verb && item.kept === kept);
  const big = wide(pen);
  const before = view.video.scenes[scene.index - 1];
  const head = big ? Math.min(headOf(rows.length, icon), at.h - 26 - rows.length * 100) : 0;
  const left = !big && icon ? 170 : 0;
  const cells = pen.cells({ x: at.x + 28 + left, y: at.y + (big ? head : 22), w: at.w - 56 - left, h: at.h - (big ? head + 26 : 44) }, big ? 1 : Math.min(3, rows.length), big ? rows.length : Math.ceil(rows.length / 3), big ? 14 : 22);
  const flights = rows.map((row, i) => (done[i] ? 1 : ((item) => (item ? pen.p(leaves(item), FLIES, inOutCubic) : 0))(by(row, "keep"))));
  const ticks = rows.map((row, i) => (done[i] > 1 ? 1 : ((item) => (item ? pen.p(item.cue + 0.45, 0.35, linear) : 0))(by(row, "check"))));
  pen.put(at.x + at.w / 2, at.y + at.h / 2, scene.index && !before?.note ? pen.enter(scene.start + 0.2) : {}, () => {
    pen.layer = "note";
    pen.box({ ...at, x: at.x + 7, y: at.y + 10 }, 14, "rgba(10,14,20,0.22)");
    pen.box(at, 14, PAPER, "#DDD4B6", 2);
    if (icon) {
      // it grows with everything that is on the note, and hops when all of it has been found again
      const share = flights.reduce((a, b) => a + b, 0) / rows.length;
      const last = scene.items.findLast((item) => item.verb === "check" && item.kept);
      const hop = last && ticks.every((p) => p > 0) && done.some((x) => x < 2) ? Math.sin(Math.PI * pen.p(last.cue + 0.7, 0.5, linear)) : 0;
      const full = big ? Math.min(250, head - 36) : 118;
      const size = full * (0.5 + 0.5 * share);
      const [x, y] = big ? [at.x + at.w / 2, at.y + head - 14 - size / 2] : [at.x + 104, at.y + at.h / 2 + (full - size) / 2];
      pen.icon(icon, x, y - 26 * hop, size, true, false);
    } else if (big) for (const x of [0.36, 0.64]) pen.disc(at.x + at.w * x, at.y + 30, 11, { fill: "#D8D0B4" });
    rows.forEach((row, i) => {
      const cell = cells[i];
      pen.layer = `line ${i + 1}`;
      if (row.label) pen.label(row.label, cell.x + 4, cell.y + 17, 32, { align: "left", weight: 700, color: PALE, fit: cell.w - 8 });
      const blank = lineOf(row, cell);
      if (flights[i] === 1) return;
      pen.box(blank, 10, BLANK);
      for (let x = blank.x + 24; x < blank.x + blank.w - 16; x += 17) pen.disc(x, blank.y + blank.h * 0.68, 2.6, { fill: DOTS });
    });
  });
  rows.forEach((row, i) => {
    const p = flights[i];
    const picture = view.pictures.get(row.image);
    if (!p || !picture) return;
    const { scale } = row;
    const ink = inkOf(picture, row);
    const ends = lineOf(row, cells[i]);
    const css = { x: ink.at.x / scale, y: ink.at.y / scale, w: ink.at.w / scale, h: ink.at.h / scale };
    const starts = p < 1 ? onto(css) : ends;
    const wideAs = (r: Rect) => (p < 1 ? { x: r.x - 16, y: r.y - 12, w: r.w + 32, h: r.h + 24 } : r);
    const [a, b] = [wideAs(starts), ends];
    const r = { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p, w: a.w + (b.w - a.w) * p, h: a.h + (b.h - a.h) * p };
    const up = Math.sin(Math.PI * p);
    pen.layer = `slip ${i + 1}`;
    pen.place(r.x + r.w / 2, r.y + r.h / 2 - 46 * up, () => {
      const k = Math.min((r.w - 32 - 12 * p) / ink.at.w, (r.h - 24 - 6 * p) / ink.at.h, Math.max(starts.w / ink.at.w, 2.8 / scale));
      if (p < 1) pen.box({ x: -r.w / 2 + 5 * up, y: -r.h / 2 + 12 * up, w: r.w, h: r.h }, 10, `rgba(10,14,20,${0.26 * up})`);
      pen.box({ x: -r.w / 2, y: -r.h / 2, w: r.w, h: r.h }, 10, ink.paper, ticks[i] ? GREEN : look.hi, 5);
      g.imageSmoothingQuality = "high";
      g.drawImage(picture, ink.at.x, ink.at.y, ink.at.w, ink.at.h, (-ink.at.w * k) / 2, (-ink.at.h * k) / 2, ink.at.w * k, ink.at.h * k);
    }, { angle: -0.05 * up });
    if (!ticks[i]) return;
    pen.layer = `tick ${i + 1}`;
    pen.place(ends.x + ends.w - 6, ends.y + ends.h - 8, () => {
      pen.disc(0, 0, 27, { fill: GREEN, stroke: "#FFFFFF", width: 5 });
      pen.line([[-11, 1], [-3, 10], [13, -9]], { p: Math.min(1, ticks[i] * 1.4), color: "#FFFFFF", width: 7 });
    }, { scale: outBack(Math.min(1, ticks[i] * 1.3)) });
  });
}

/** The place for one value: below its name, if it has one. */
const lineOf = (row: Kept, cell: Rect): Rect => (row.label ? { x: cell.x, y: cell.y + 40, w: cell.w, h: cell.h - 42 } : { ...cell, y: cell.y + 4, h: cell.h - 8 });
