// Two things beside each other: a comparison, and the bridge from a metaphor to what it stands for. Both sides keep their places and their names.
// The question changes, and both answers with it; in the end all rows can be read together.
import { inOutCubic, linear, outBack } from "../clock.ts";
import { takeIcon } from "../loose.ts";
import { inOneUnit } from "../numbers.ts";
import type { BlockStyle, Pen } from "../pen.ts";
import type { Item, Rect, Scene } from "../types.ts";
import { type View, badge, early, focus, ghost, grid, halo, heading, inkOn, shownOf, spokenOf, together, upright, wide } from "./common.ts";
import { gathering } from "./montage.ts";

type Side = { icon: string; label: string };
type Letters = BlockStyle & { size: number; lh: number };

/** Icon and label side by side in the middle of `r`. */
const NAME: Letters = { size: 40, min: 28, weight: 700, lh: 1.12 };
const HALF: Letters = { ...NAME, size: 46 };
const linesIn = (h: number) => (h > 190 ? 4 : h > 150 ? 3 : 2);
const halfSize = (pen: Pen, cell: Side, r: { w: number; h: number }, letters = HALF): number => {
  const size = cell.icon ? Math.min(letters.size * 2, r.h * 0.72) : 0;
  return pen.fit(cell.label, { w: r.w - 56 - (size ? size + 24 : 0), h: r.h - 16 }, { ...letters, lines: linesIn(r.h) }).size;
};

function half(pen: Pen, cell: Side, r: Rect, color: string, letters = HALF): void {
  const size = cell.icon ? Math.min(letters.size * 2, r.h * 0.72) : 0;
  const style = { ...letters, color, lines: linesIn(r.h), balance: !size };
  const text = pen.fit(cell.label, { w: r.w - 56 - (size ? size + 24 : 0), h: r.h - 16 }, style);
  const left = r.x + (r.w - text.width - (size ? size + 24 : 0)) / 2;
  if (size) pen.icon(cell.icon, left + size / 2, r.y + r.h / 2, size);
  pen.block(cell.label, { x: left + (size ? size + 24 : 0), y: r.y + 8, w: text.width + 2, h: r.h - 16 }, { ...style, size: text.size, align: size ? "left" : "center", valign: "middle" });
}

/** "🧱 Before" as a plate over a column. */
function header(pen: Pen, text: string, r: Rect, fill: string, ink: string): void {
  const [icon, label] = takeIcon(text);
  pen.box(r, pen.look.radius, fill, pen.look.edge ? pen.look.line : undefined, pen.look.edge);
  const style = { size: 42, min: 28, weight: 800, color: ink, align: "center" as const, lines: 1 };
  const mark = icon ? 66 : 0;
  const w = pen.fit(label, { w: r.w - 48 - mark, h: r.h }, style);
  const left = r.x + (r.w - w.width - mark) / 2;
  if (icon) pen.icon(icon, left + 26, r.y + r.h / 2, 56);
  pen.block(label, { x: left + mark, y: r.y, w: w.width + 2, h: r.h }, { ...style, align: "left", valign: "middle" });
}

/** When the two sides of a row come: each with its word, if the voice says it. */
const sidesOf = ({ cue, sides }: Item, apart: number): [number, number] => sides ?? [cue, cue + apart];

/** One row after the other as large as it gets, and then all of them. How far the rows are there, from 0 to 1. */
function closeUps(pen: Pen, scene: Scene, r: Rect, sides: number[], w: number, draw: (item: Item, i: number) => void): number {
  const all = gathering(scene);
  if (all === undefined) return 1;
  const { items } = scene;
  // the two places wait for whoever comes first
  for (const x of sides) ghost(pen, scene, { x, y: r.y, w, h: r.h }, items[0].cue);
  const gone = pen.p(all, 0.35, linear);
  items.forEach((item, i) => {
    const next = items[i + 1];
    const left = next ? pen.p(next.cue - 0.28, 0.28, linear) : gone;
    if (!pen.clock.past(item.cue - 0.02) || left === 1) return;
    pen.put(pen.W / 2, 0, { a: 1 - left, dy: next && pen.motion !== "calm" ? -24 * left : 0 }, () => draw(item, i));
  });
  return pen.p(all + 0.2, 0.45, linear);
}

export function compare(pen: Pen, scene: Scene, area: Rect): void {
  const { look } = pen;
  const { items, opts } = scene;
  let box = heading(pen, scene, area);
  // the names of the rows stand between the columns, or above the row where there is no room for that
  const named = items.filter((item) => item.left);
  const between = named.length > 0 && wide(pen);
  const headed = opts.left || opts.right;
  const top = headed ? 96 : 0;
  // of many rows below a long title, each is so low that its name may only have half of it
  const low = Math.max(0, (box.h - top + 22) / items.length - 22);
  const above = named.length > 0 && !between ? Math.min(low * 0.5, Math.max(48, Math.min(66, 0.42 * low))) : 0;
  const gap = between ? 56 + Math.max(...named.map((item) => pen.fit(item.label, { w: 280, h: 150 }, { ...NAME, lines: 2 }).width + (item.icon ? NAME.size * 2 + 24 : 0))) : wide(pen) ? 48 : 24;
  const w = (box.w - gap) / 2;
  const sides = [box.x, box.x + w + gap];
  // an upright picture has room for taller rows, in its middle rather than under the heading
  const [tallest, letters] = upright(pen) ? [(items.length < 4 ? 270 : 230) + above, { ...HALF, size: 54 }] : items.length < 4 ? [210 + above, { ...HALF, size: 52 }] : [170 + above, HALF];
  if (upright(pen)) box = { ...box, y: box.y + Math.max(0, box.h - top - items.length * (tallest + 22)) * 0.4 };
  const won = { left: 0, right: 1 }[opts.win];
  // two things of equal weight get two colours; otherwise the better one stands out, or the right one, to which most lead
  const equal = opts.win === "none";
  const lit = won ?? 1;
  if (headed) [opts.left ?? "", opts.right ?? ""].forEach((text, side) => {
    pen.layer = `head ${side + 1}`;
    pen.put(sides[side] + w / 2, box.y, pen.enter(scene.start + 0.2 + side * 0.12), () => header(pen, text, { x: sides[side], y: box.y, w, h: 80 }, side === lit ? look.hi : equal ? look.alt : look.card, side === lit ? look.hiInk : equal ? inkOn(look.alt) : look.ink));
  });
  const field = { x: box.x, y: box.y + top, w: box.w, h: Math.min(area.y + area.h - box.y - top, upright(pen) ? 760 : Infinity) };
  const there = closeUps(pen, scene, field, sides, w, (item, i) => duel(pen, item, i, field, sides, w, (side) => (equal || side === lit ? look.mark : look.sub), (side) => won === undefined || won === side));
  const cells = grid({ x: box.x, y: box.y + top, w: box.w, h: box.h - top }, items.length, 1, 22, tallest, upright(pen) ? 0 : headed ? 0.12 : 0.5);
  const all = items.flatMap((item) => [item.left ?? item, item.right!]);
  const one = { ...letters, size: together(all.map((cell) => halfSize(pen, cell, { w, h: cells[0].h - above }, letters))) };
  const spoken = spokenOf(scene);
  pen.put(0, 0, { a: there }, () => items.forEach((item, i) => {
    const now = focus(pen, spoken, i);
    const name = between ? { x: box.x + w, y: cells[i].y, w: gap, h: cells[i].h } : { x: box.x, y: cells[i].y, w: box.w, h: above };
    pen.layer = `row ${i + 1} name`;
    if (item.left) pen.put(name.x + name.w / 2, name.y + name.h / 2, { a: early(pen, scene, item.cue) }, () => half(pen, item, name, look.ink, NAME));
    [item.left ?? item, item.right!].forEach((cell, side) => {
      const r = { x: sides[side], y: cells[i].y + above, w, h: cells[i].h - above };
      const cue = sidesOf(item, 0.22)[side];
      ghost(pen, scene, r, cue);
      pen.layer = `row ${i + 1} side ${side + 1}`;
      pen.put(r.x + w / 2, r.y + r.h / 2, pen.enter(cue), () => {
        pen.card(r, { active: equal || side === lit ? now : 0 });
        half(pen, cell, r, won === undefined || won === side ? look.ink : look.sub, one);
      });
    });
  }));
  if (won !== undefined && items.length) {
    const last = Math.max(...items.map((item) => Math.max(item.cue, ...sidesOf(item, 0.22)))) + 0.7;
    const [x, y] = [sides[won] + w - 20, box.y + 10];
    pen.layer = "won";
    pen.put(x, y, { a: pen.p(last, 0.2, linear), k: 0.5 + 0.5 * pen.p(last, 0.45, outBack) }, () => badge(pen, x, y, 66, look.good, look.bg[0], "", pen.p(last + 0.15, 0.35, linear)));
  }
}

/** One question, and both answers. If those are amounts, they are drawn to one scale. */
function duel(pen: Pen, item: Item, i: number, r: Rect, sides: number[], w: number, hue: (side: number) => string, good: (side: number) => boolean): void {
  const { look } = pen;
  const cues = sidesOf(item, 0.22);
  const cells = [item.left ?? item, item.right!];
  const above = item.left ? (wide(pen) ? 104 : 124) : 0;
  if (item.left) {
    pen.layer = `row ${i + 1} name`;
    pen.put(r.x + r.w / 2, r.y + above / 2, pen.enter(item.cue), () => half(pen, item, { x: r.x, y: r.y, w: r.w, h: above }, look.ink, { ...NAME, size: 60, weight: look.headWeight, family: look.head }));
  }
  const field = { y: r.y + above, h: r.h - above };
  const amounts = cells.every(({ label }) => /\d/.test(label)) ? inOneUnit(cells.map(({ label }) => label)) : undefined;
  const scale = Array.isArray(amounts) && amounts.every((x) => x >= 0) && Math.max(...amounts) > 0 && amounts[0] !== amounts[1] ? amounts : undefined;
  const thick = scale ? Math.min(64, field.h * 0.13) : 0;
  // one length alone says nothing. Both come with the second amount and grow together, so that the smaller one is never the longer one
  const both = Math.max(...cues);
  const grown = scale ? pen.p(both + 0.15, 0.8, inOutCubic) : 0;
  const room = { w: w - 80, h: field.h - 60 - (scale ? thick + 40 : 0) };
  const art = cells.some(({ icon }) => icon) ? Math.min(room.h * 0.5, room.w * 0.6, 300) : 0;
  const style = { size: art ? 76 : 104, min: 40, weight: look.headWeight, family: look.head, lines: 5, lh: 1.08, align: "center" as const, balance: true };
  const size = together(cells.map(({ label }) => pen.fit(label, { w: room.w, h: room.h - (art ? art + 24 : 0) }, style).size));
  cells.forEach((cell, side) => {
    const card = { x: sides[side], y: field.y, w, h: field.h };
    const x = card.x + w / 2;
    if (!pen.clock.past(cues[side])) return pen.hand ? pen.hand.ghost(pen, card) : pen.put(0, 0, { a: 0.42 * pen.p(item.cue, 0.3) }, () => pen.box(card, look.radius, look.card, look.line, 3));
    pen.layer = `row ${i + 1} side ${side + 1}`;
    pen.put(x, card.y + card.h / 2, pen.enter(cues[side]), () => {
      pen.card(card);
      const text = pen.fit(cell.label, { w: room.w, h: room.h - (art ? art + 24 : 0) }, { ...style, size }).height;
      const top = card.y + 30 + (room.h - text - (art ? art + 24 : 0)) / 2;
      if (cell.icon) pen.icon(cell.icon, x, top + art / 2, art);
      pen.block(cell.label, { x: card.x + 40, y: top + (art ? art + 24 : 0), w: room.w, h: room.h - (art ? art + 24 : 0) }, { ...style, size, color: good(side) ? look.ink : look.sub });
      if (!scale || !pen.clock.past(both)) return;
      const bar = { x: card.x + 40, y: card.y + card.h - 40 - thick, w: room.w, h: thick };
      pen.put(0, 0, { a: pen.p(both, 0.25, linear) }, () => {
        pen.box(bar, look.radius && 8, look.line);
        const w = room.w * (scale[side] / Math.max(...scale)) * grown;
        if (w >= 1) pen.box({ ...bar, w }, look.radius && 8, hue(side));
      });
    });
  });
}

/** The bridge from metaphor to reality: each thing next to what it stands for, and where the likeness ends. */
export function map(pen: Pen, scene: Scene, area: Rect, view: View): void {
  const { look } = pen;
  const { items } = scene;
  let box = heading(pen, scene, area);
  const { limit } = scene.opts;
  const foot = limit ? 118 : 0;
  // heads, rows and the limit stay together, wherever there is more room than they need
  const [tallest, letters] = upright(pen) ? [210, { ...HALF, size: 52 }] : items.length < 4 ? [190, { ...HALF, size: 52 }] : [150, HALF];
  const free = Math.max(0, box.h - 98 - items.length * (tallest + 20) - foot);
  box = { ...box, y: box.y + free * (upright(pen) ? 0.4 : 0.2), h: box.h - free };
  const gap = wide(pen) ? 190 : 90;
  const w = (box.w - gap) / 2;
  const sides = [box.x, box.x + w + gap];
  [scene.opts.left ?? "🎭 In the story", scene.opts.right ?? "🔎 For real"].forEach((text, side) => {
    pen.layer = `head ${side + 1}`;
    pen.put(sides[side] + w / 2, box.y, pen.enter(scene.start + 0.15 + side * 0.15), () => header(pen, text, { x: sides[side], y: box.y, w, h: 76 }, side ? look.hi : look.alt, side ? look.hiInk : inkOn(look.alt)));
  });
  const field = { x: box.x, y: box.y + 98, w: box.w, h: Math.min(area.y + area.h - box.y - 98, upright(pen) ? 820 : Infinity) };
  const there = closeUps(pen, scene, field, sides, w, (item, i) => bridge(pen, item, i, field, sides, w, view));
  const cells = grid({ x: box.x, y: box.y + 98, w: box.w, h: box.h - 98 - foot }, items.length, 1, 20, tallest, 0);
  const one = { ...letters, size: together(items.flatMap((item) => [item, item.right!]).map((cell) => halfSize(pen, cell, { w, h: cells[0].h }, letters))) };
  pen.put(0, 0, { a: there }, () => items.forEach((item, i) => {
    const y = cells[i].y + cells[i].h / 2;
    const now = focus(pen, spokenOf(scene), i);
    const link = sidesOf(item, 0.5)[1];
    // whoever was in the story is there from the start, and waits to be explained
    pen.layer = `row ${i + 1} side 1`;
    const r = { x: sides[0], y: cells[i].y, w, h: cells[i].h };
    ghost(pen, scene, r, item.cue);
    pen.put(r.x + w / 2, y, { a: pen.p(item.cue, 0.3) }, () => pen.card(r));
    pen.put(r.x + w / 2, y, { a: early(pen, scene, item.cue) }, () => half(pen, item, r, look.ink, one));
    ghost(pen, scene, { x: sides[1], y: cells[i].y, w, h: cells[i].h }, link);
    pen.arrow([sides[0] + w + 20, y], [sides[1] - 20, y], { p: pen.p(link - 0.2, 0.35, inOutCubic), color: now > 0.5 ? look.mark : look.sub, width: 7 });
    pen.layer = `row ${i + 1} side 2`;
    pen.put(sides[1] + w / 2, y, pen.enter(link), () => {
      pen.card({ x: sides[1], y: cells[i].y, w, h: cells[i].h }, { active: now });
      half(pen, item.right!, { x: sides[1], y: cells[i].y, w, h: cells[i].h }, look.ink, one);
    });
  }));
  if (limit) {
    const r = { x: box.x, y: box.y + box.h - 92, w: box.w, h: 92 };
    const from = Math.max(scene.start + 0.6, (gathering(scene) ?? 0) + 0.7, ...items.map((x) => x.cue + 1.1));
    pen.layer = "limit";
    pen.put(r.x + r.w / 2, r.y + r.h / 2, pen.enter(from), () => {
      pen.box(r, look.radius, undefined, look.alt, 5);
      pen.icon("⚠️", r.x + 56, r.y + r.h / 2, 54);
      pen.block(`Where it breaks: ${limit}`, { x: r.x + 104, y: r.y + 6, w: r.w - 130, h: r.h - 12 }, { size: 36, min: 26, weight: 600, lines: 2, valign: "middle", lh: 1.12 });
    });
  }
}

/** Somebody from the story where they were last seen, with a ring round them, and beside them what they are for real. */
function bridge(pen: Pen, item: Item, i: number, r: Rect, sides: number[], w: number, view: View): void {
  const { look } = pen;
  const link = sidesOf(item, 0.5)[1];
  const name = { size: 62, min: 36, weight: look.headWeight, family: look.head, lines: wide(pen) ? 2 : 3, lh: 1.08, align: "center" as const, balance: true };
  const words = wide(pen) ? 150 : 210;
  const high = r.h - words - 24;
  const label = (text: string, side: number) => pen.block(text, { x: sides[side], y: r.y + high + 34, w, h: words - 10 }, name);
  const sign = ({ icon }: Side, side: number) => {
    const [x, y, size] = [sides[side] + w / 2, r.y + high / 2 + 10, Math.min(high, w) * 0.94];
    halo(pen, x, y, size, side ? look.hi : look.alt);
    if (icon) pen.icon(icon, x, y, size * (look.edge ? 0.62 : 0.72));
  };
  pen.layer = `row ${i + 1} side 1`;
  pen.put(sides[0] + w / 2, r.y + r.h / 2, pen.enter(item.cue), () => {
    if (item.echo) scene(pen, item, { x: sides[0], y: r.y + 10, w, h: high }, view);
    else sign(item, 0);
    label(item.label, 0);
  });
  const y = r.y + 10 + high / 2;
  pen.arrow([sides[0] + w + 16, y], [sides[1] - 16, y], { p: pen.p(link - 0.3, 0.4, inOutCubic), color: look.mark, width: 10 });
  if (!pen.clock.past(link)) return;
  pen.layer = `row ${i + 1} side 2`;
  const real = item.right!;
  pen.put(sides[1] + w / 2, r.y + r.h / 2, pen.enter(link), () => {
    if (real.icon) {
      sign(real, 1);
      label(real.label, 1);
    } else pen.block(real.label, { x: sides[1], y: r.y, w, h: r.h }, { ...name, size: 84, lines: 5, valign: "middle" });
  });
}

/** The old picture, which comes nearer to the one who is meant. */
function scene(pen: Pen, { cue, echo }: Item, room: Rect, view: View): void {
  const { look, g } = pen;
  const { picture, drawn } = view.still(echo!, echo!.t, wide(pen) ? 0.5 : 0.7);
  const full = shownOf(pen);
  const k = Math.min(room.w / full.w, room.h / full.h);
  const [w, h] = [full.w * k, full.h * k];
  const r = { x: room.x + (room.w - w) / 2, y: room.y + (room.h - h) / 2, w, h };
  const known = drawn.find(({ text, kind }) => kind === "text" && text.toLowerCase() === echo!.name?.toLowerCase());
  const parts = known ? drawn.filter(({ layer, kind }) => layer === known.layer && kind !== "box") : [];
  const icon = parts.filter(({ kind, text }) => kind === "icon" && text === echo!.icon);
  const all = icon.length ? icon : parts;
  const at = all.length ? { x0: Math.min(...all.map(({ x }) => x)), y0: Math.min(...all.map(({ y }) => y)), x1: Math.max(...all.map(({ x, w }) => x + w)), y1: Math.max(...all.map(({ y, h }) => y + h)) } : undefined;
  const p = at ? pen.p(cue + 0.1, 0.9, inOutCubic) : 0;
  const near = 1 + (pen.motion === "calm" ? 0.25 : 0.6) * p;
  const [cx, cy, far] = at ? [(at.x0 + at.x1) / 2, (at.y0 + at.y1) / 2, Math.max(at.x1 - at.x0, at.y1 - at.y0) * 0.6] : [pen.W / 2, full.y + full.h / 2, 0];
  // what is seen of it, never beyond its edge
  const seen = { w: full.w / near, h: full.h / near };
  const left = Math.min(Math.max(full.x, cx - seen.w / 2), full.x + full.w - seen.w);
  const up = Math.min(Math.max(full.y, cy - seen.h / 2), full.y + full.h - seen.h);
  const scale = picture.width / pen.W;
  pen.card({ x: r.x - 9, y: r.y - 9, w: r.w + 18, h: r.h + 18 }, { radius: Math.min(look.radius, 14) });
  g.save();
  g.imageSmoothingQuality = "high";
  g.drawImage(picture as unknown as CanvasImageSource, left * scale, up * scale, seen.w * scale, seen.h * scale, r.x, r.y, r.w, r.h);
  g.beginPath();
  g.rect(r.x, r.y, r.w, r.h);
  g.clip();
  const to = r.w / seen.w;
  for (const [stroke, width] of [["#15181F", 13], [look.hi, 8]] as const) pen.disc(r.x + (cx - left) * to, r.y + (cy - up) * to, far * to, { stroke, width, to: p });
  g.restore();
}
