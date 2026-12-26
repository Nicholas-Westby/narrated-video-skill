// A list is no page. Each of its points has the picture to itself while the voice speaks about it. Then it goes to its stop on a rail, and at the
// end all of them stand together. Where there is no time for that, each comes to the place where it stays.
import { inOutCubic, linear, outBack } from "../clock.ts";
import type { BlockStyle, Pen } from "../pen.ts";
import type { Item, Rect, Scene } from "../types.ts";
import { focus, ghost, heading, quietly, spokenOf, waiting, wide } from "./common.ts";

/** Something that a point is made of, with its middle at (x, y). In another arrangement the same `id` is somewhere else, and larger or smaller. */
export interface Part { id: string; x: number; y: number; size: number; draw: () => void; /** A picture, which only gets larger. Words are set anew. */ same?: boolean }
export interface Face { card?: Rect; /** Its card is only seen while it is spoken about, or where cards have an edge. */ quiet?: boolean; parts: Part[] }
export interface Faces {
  /** Alone in `r`, */
  large: (item: Item, i: number, r: Rect) => Face;
  /** on the rail, with its foot at (x, y) and not wider than `w`, */
  small: (item: Item, i: number, x: number, y: number, w: number) => Face;
  /** and with all the others. */
  whole: (item: Item, i: number) => Face;
  /** Where it comes from, if it is on screen already. */
  from?: (item: Item, i: number) => Face | undefined;
  /** Draws the place where it is going to be, if that has no card. */
  waits?: (item: Item, i: number) => void;
  /** Draws the stop itself, instead of a point. `p`: how far it has been reached. */
  stop?: (i: number, x: number, y: number, p: number) => void;
}

const [GOES, GATHERS, LEAST] = [0.5, 0.7, 1.05];
/** How much room the rail takes. */
const RAIL = 150;

/** When all points come together; undefined if they have no time to come alone. */
export function gathering({ items, opts, end, after }: Scene): number | undefined {
  if (items.length < 2 || items.length > 6 || opts.show) return undefined;
  const cues = items.map(({ cue }) => cue);
  if (!cues.every(Number.isFinite) || cues.some((cue, i) => i > 0 && cue < cues[i - 1] + LEAST)) return undefined;
  const last = cues.at(-1)!;
  const together = Math.min(3, 1 + 0.35 * items.length);
  // what is said after the last point is about all of them
  if (after !== undefined && after > last + 1.1 && after < end - 1.2) return Math.min(after, last + 7);
  return end - last > together + 1.4 ? Math.min(end - together, last + 4.5) : last + (end - last) * 0.45;
}

/** Words in a box, as a part. */
export function said(pen: Pen, id: string, text: string, r: Rect, style: BlockStyle): Part {
  const { size, width, height } = pen.fit(text, r, style);
  const { align = "left", valign = "top" } = style;
  const x = align === "center" ? r.x + r.w / 2 : align === "right" ? r.x + r.w - width / 2 : r.x + width / 2;
  const top = valign === "top" ? r.y : valign === "middle" ? r.y + (r.h - height) / 2 : r.y + r.h - height;
  return { id, x, y: top + height / 2, size, draw: () => void pen.block(text, r, style) };
}
export const pictured = (pen: Pen, name: string, x: number, y: number, size: number, id = "lead"): Part => ({ id, x, y, size, same: true, draw: () => pen.icon(name, x, y, size) });

const lerp = (a: number, b: number, p: number): number => a + (b - a) * p;
const mean = (a: Rect, b: Rect, p: number): Rect => ({ x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), w: lerp(a.w, b.w, p), h: lerp(a.h, b.h, p) });

/** From one arrangement to another. */
function turn(pen: Pen, from: Face, to: Face, p: number, active = 0): void {
  const card = from.card && to.card ? mean(from.card, to.card, p) : p < 1 ? from.card : to.card;
  const there = to.card && !from.card ? Math.max(0, p * 2 - 1) : from.card && !to.card ? 1 - p : 1;
  const shown = there * (to.quiet && !pen.look.edge && !pen.hand ? active : 1);
  if (card && shown) pen.put(card.x + card.w / 2, card.y + card.h / 2, { a: shown, k: 0.94 + 0.06 * there }, () => pen.card(card, { active }));
  if (p <= 0) return from.parts.forEach(({ draw }) => draw());
  if (p >= 1) return to.parts.forEach(({ draw }) => draw());
  const on = (part: Part, other: Part | undefined, way: number, a: number) =>
    pen.put(part.x, part.y, other ? { dx: (other.x - part.x) * way, dy: (other.y - part.y) * way, k: (other.size / part.size) ** way, a } : { a }, part.draw);
  // the words are gone before the picture sets out, and there again when it has arrived
  const [out, into] = [Math.max(0, 1 - p * 4), Math.max(0, p * 3 - 2)];
  for (const part of from.parts) {
    const other = to.parts.find(({ id }) => id === part.id);
    // the larger one of two pictures is the sharper one
    if (!part.same || !other || part.size >= other.size) on(part, part.same ? other : undefined, p, part.same && other ? 1 : out);
  }
  for (const part of to.parts) {
    const other = from.parts.find(({ id }) => id === part.id);
    if (!part.same || !other || part.size > other.size) on(part, part.same ? other : undefined, 1 - p, part.same && other ? 1 : into);
  }
}

/** The title of such a scene. As long as nothing else is there, it has the picture to itself. */
export function opening(pen: Pen, scene: Scene, area: Rect): Rect {
  const first = Math.min(...scene.items.map(({ cue }) => cue));
  if (!scene.title || pen.headed !== "comes" || gathering(scene) === undefined || !(first - scene.start > 1.5)) return heading(pen, scene, area);
  const p = pen.p(first - 0.5, 0.5, inOutCubic);
  const box = quietly(pen, () => heading(pen, scene, area));
  if (p < 1) {
    const { look } = pen;
    const words = look.caps ? scene.title.toUpperCase() : scene.title;
    const style = { size: 128, min: 60, weight: look.headWeight, family: look.head, lines: wide(pen) ? 3 : 5, lh: 1.08, align: "center" as const, balance: true };
    const more = { size: 52, min: 32, weight: 500, color: look.sub, lines: 2, align: "center" as const, balance: true };
    const room = { x: area.x + area.w * 0.05, y: area.y, w: area.w * 0.9, h: area.h * 0.6 };
    const art = scene.opts.icon ? 190 : 0;
    const [a, b] = [pen.fit(words, room, style), scene.sub ? pen.fit(scene.sub, room, more).height + 28 : 0];
    const top = area.y + (area.h - RAIL - art - a.height - b) / 2;
    pen.layer = "heading";
    pen.put(area.x + area.w / 2, top + a.height / 2, { ...pen.enter(scene.start + 0.1), ...(p && { a: Math.max(0, 1 - p * 2.2), dy: -50 * p, k: 1 - 0.12 * p }) }, () => {
      if (art) pen.icon(scene.opts.icon, area.x + area.w / 2, top + art * 0.42, art * 0.84);
      pen.block(words, { ...room, y: top + art }, { ...style, size: a.size });
      if (scene.sub) pen.block(scene.sub, { ...room, y: top + art + a.height + 28 }, more);
    });
  }
  if (p > 0.45) pen.put(area.x, area.y, { a: (p - 0.45) / 0.55, dy: 30 * (1 - p) }, () => heading(pen, scene, area));
  return box;
}

/** Draws all points of a scene. */
export function montage(pen: Pen, scene: Scene, box: Rect, faces: Faces): void {
  const { items } = scene;
  const all = gathering(scene);
  if (all === undefined) {
    items.forEach((item, i) => {
      const face = faces.whole(item, i);
      if (faces.waits) faces.waits(item, i);
      else if (face.card) ghost(pen, scene, face.card, item.cue);
      pen.layer = `item ${i + 1}`;
      const { x, y } = face.card ? { x: face.card.x + face.card.w / 2, y: face.card.y + face.card.h / 2 } : face.parts[0];
      const from = faces.from?.(item, i);
      const way = from ? pen.p(item.cue - 0.1, 0.75, inOutCubic) : 1;
      if (from && way < 1) return way && turn(pen, from, face, way);
      pen.put(x, y, from ? {} : pen.enter(item.cue), () => turn(pen, face, face, 1, focus(pen, spokenOf(scene), i)));
    });
    return;
  }
  const { look } = pen;
  const n = items.length;
  const y = box.y + box.h - 20;
  const step = box.w / n;
  const stop = (i: number) => box.x + step * (i + 0.5);
  const large = { ...box, h: box.h - RAIL };
  const gone = pen.p(all, 0.3, linear);
  if (gone < 1) {
    pen.layer = "rail";
    pen.put(0, 0, { a: (1 - gone) * waiting(pen, scene, Infinity, 1) }, () => {
      pen.line([[stop(0), y], [stop(n - 1), y]], { color: look.line, width: 5 });
      const reached = items.reduce((x, item, i) => (i ? x + step * pen.p(item.cue - 0.25, 0.5, inOutCubic) : x), stop(0));
      if (pen.clock.past(items[0].cue)) pen.line([[stop(0), y], [reached, y]], { color: look.mark, width: 7 });
      items.forEach((item, i) => {
        const p = pen.p(item.cue - 0.05, 0.25);
        // where a point has gone to its stop, it covers it
        if (faces.stop) return items[i + 1] && pen.p(items[i + 1].cue - 0.35, GOES) === 1 ? undefined : faces.stop(i, stop(i), y, p);
        pen.disc(stop(i), y, 10, { fill: p ? look.mark : look.line });
        const now = p * (items[i + 1] ? 1 - pen.p(items[i + 1].cue - 0.25, 0.3) : 1);
        if (now) pen.disc(stop(i), y, 10 + 7 * now, { stroke: look.mark, width: 5 });
      });
    });
  }
  items.forEach((item, i) => {
    const from = faces.from?.(item, i);
    const way = from ? pen.p(item.cue - 0.1, 0.75, inOutCubic) : 1;
    if (from && way < 1) return way && turn(pen, from, faces.large(item, i, large), way);
    if (!pen.clock.past(item.cue)) return;
    const next = items[i + 1];
    const small = () => faces.small(item, i, stop(i), y - 24, Math.min(step - 30, 260));
    if (pen.clock.past(all)) {
      // the last one finds its place first, then the others rise to theirs
      const p = pen.p(all + (next ? 0.2 + i * 0.05 : 0), GATHERS - 0.1, inOutCubic);
      pen.layer = p < 1 ? "moving" : `item ${i + 1}`;
      return turn(pen, next ? small() : faces.large(item, i, large), faces.whole(item, i), p);
    }
    const left = next ? pen.p(next.cue - 0.35, GOES, inOutCubic) : 0;
    pen.layer = left > 0 && left < 1 ? "moving" : `item ${i + 1}`;
    if (left === 1) return turn(pen, small(), small(), 1);
    // a slow push keeps it alive for as long as it is there
    const until = next?.cue ?? all;
    const push = 1 + (pen.motion === "calm" ? 0.015 : 0.035) * pen.p(item.cue, Math.max(0.5, until - item.cue), linear) * (1 - left);
    const come = from ? {} : pen.motion === "calm" ? pen.enter(item.cue) : { a: pen.p(item.cue, 0.18, linear), k: 0.84 + 0.16 * pen.p(item.cue, 0.45, outBack) };
    pen.put(large.x + large.w / 2, large.y + large.h / 2, { ...come, k: (come.k ?? 1) * push }, () => turn(pen, faces.large(item, i, large), left ? small() : { parts: [] }, left));
  });
}
