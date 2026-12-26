// Three or more things side by side, row by row. While a row is spoken about, the column whose name the voice says lights up
// in it, so that nobody has to look for the cell that is meant.
import { linear, outBack } from "../clock.ts";
import { takeIcon } from "../loose.ts";
import { mentions } from "../match.ts";
import type { Pen } from "../pen.ts";
import type { Item, Rect, Scene } from "../types.ts";
import { type View, early, focus, heading, tick, together, upright, waiting, sourceLine } from "./common.ts";

type Cell = { icon: string; label: string };
/** What stands above the columns; `scene.corner` stands above the names of the rows. */
export const columnsOf = (scene: Scene): Cell[] => (scene.opts.columns ?? "").split("\n").filter(Boolean).map((text) => {
  const [icon, label] = takeIcon(text);
  return { icon, label };
});

const [YES, NO] = [/^(?:✓|✔️?|✅|☑️?)$/u, /^(?:✗|✘|❌|✖️?|❎)$/u];
/** A cell that holds only a tick or a cross, which are drawn and not written. */
const signOf = ({ icon, label }: Cell) => (YES.test(icon + label) ? "yes" : NO.test(icon + label) ? "no" : "");

/** Words in the middle of a cell, with their icon in front of them. */
function fill(pen: Pen, cell: Cell, r: Rect, style: { size: number; weight: number; color: string; lines: number }, p = 1): void {
  const [x, y] = [r.x + r.w / 2, r.y + r.h / 2];
  const sign = signOf(cell);
  if (sign) {
    const size = Math.min(58, r.h * 0.5);
    if (sign === "yes") return tick(pen, x, y, size, pen.look.good, p);
    const k = size * 0.24;
    pen.line([[x - k, y - k], [x + k, y + k]], { p: p * 2, color: pen.look.bad, width: size * 0.15 });
    return void pen.line([[x + k, y - k], [x - k, y + k]], { p: p * 2 - 1, color: pen.look.bad, width: size * 0.15 });
  }
  const mark = cell.icon ? style.size * 1.5 : 0;
  const text = { ...style, min: 24, lh: 1.12 };
  const { width, size } = pen.fit(cell.label, { w: r.w - 24 - mark, h: r.h - 8 }, text);
  const left = x - (width + mark) / 2;
  if (mark) pen.icon(cell.icon, cell.label ? left + mark * 0.42 : x, y, mark * 0.9);
  if (cell.label) pen.block(cell.label, { x: left + mark, y: r.y + 4, w: width + 2, h: r.h - 8 }, { ...text, size, align: mark ? "left" : "center", valign: "middle" });
}

export function table(pen: Pen, scene: Scene, area: Rect, view: View): void {
  const { look } = pen;
  let box = heading(pen, scene, area);
  if (scene.opts.source) box = { ...box, h: box.h - 50 };
  const [columns, rows] = [columnsOf(scene), scene.items];
  const name = { size: 40, min: 26, weight: 700, lines: 2, lh: 1.1 } as const;
  const corner = scene.corner ?? "";
  const widest = Math.max(pen.width(corner, { ...name, weight: 800 }), ...rows.map(({ label, icon }) => pen.width(label, name) + (icon ? 64 : 0)));
  const first = Math.max(box.w * 0.14, Math.min(box.w * (upright(pen) ? 0.26 : 0.28), widest + 36));
  const w = (box.w - first) / columns.length;
  const head = corner || columns.some(({ label }) => label) ? 100 : 0;
  const h = Math.min(upright(pen) ? 170 : 140, (box.h - head) / rows.length);
  const top = box.y + Math.max(0, box.h - head - h * rows.length) * 0.35;
  const at = (row: number, column: number): Rect => ({ x: box.x + first + w * column, y: top + head + h * row, w, h });
  const sizeOf = (cell: Cell, r: Rect, size: number) => (signOf(cell) || !cell.label ? size : pen.fit(cell.label, { w: r.w - 24 - (cell.icon ? size * 1.5 : 0), h: r.h - 8 }, { size, min: 24, weight: 700, lines: 2, lh: 1.12 }).size);
  const size = together(rows.flatMap((row, i) => row.cells!.map((cell, k) => sizeOf(cell, at(i, k), 42))));
  const title = together(columns.map((cell) => sizeOf(cell, { x: 0, y: 0, w, h: head }, 42)));
  const opened = scene.index ? pen.p(scene.start + 0.15, 0.5) : 1;
  const wins = ({ label }: { label: string }) => label.toLowerCase() === scene.opts.win?.toLowerCase();
  const [won, best] = [columns.findIndex(wins), rows.findIndex(wins)];
  const said = mentions(columns.map(({ label }) => label), view.plan.words, scene.start, scene.end, rows.map(({ label }) => label));

  if (head) columns.forEach((cell, k) => {
    pen.layer = `column ${k + 1}`;
    pen.put(0, 0, { a: opened }, () => fill(pen, cell, { x: box.x + first + w * k, y: top, w, h: head - 12 }, { size: title, weight: 800, color: look.ink, lines: 2 }));
  });
  if (corner) {
    pen.layer = "corner";
    pen.put(0, 0, { a: opened }, () => pen.block(corner, { x: box.x, y: top, w: first - 24, h: head - 12 }, { size: title, min: 24, weight: 800, lines: 2, lh: 1.12, valign: "middle", color: look.sub }));
  }
  pen.layer = "lines";
  pen.put(0, 0, { a: opened }, () => {
    if (head) pen.line([[box.x, top + head], [box.x + box.w, top + head]], { color: look.ink, width: 4 });
    for (let i = 1; i <= rows.length; i++) pen.line([[box.x, top + head + h * i], [box.x + box.w, top + head + h * i]], { color: look.line, width: 2 });
  });
  rows.forEach((row: Item, i) => {
    const now = focus(pen, rows, i);
    const next = rows.map(({ cue }) => cue).filter((cue) => cue > row.cue + 0.01);
    const until = next.length ? Math.min(...next) : Infinity;
    // which columns the voice names while it speaks about this row
    const named = said.filter(({ t }) => t >= row.cue - 0.6 && t < until - 0.05);
    pen.layer = `row ${i + 1}`;
    pen.put(0, 0, { a: now }, () => pen.box({ x: box.x - 16, y: top + head + h * i + 5, w: box.w + 32, h: h - 10 }, Math.min(look.radius, 16), look.card));
    pen.put(0, 0, { a: early(pen, scene, row.cue) }, () => {
      const y = top + head + h * (i + 0.5);
      if (row.icon) pen.icon(row.icon, box.x + 24, y, 50);
      pen.block(row.label, { x: box.x + (row.icon ? 64 : 0), y: y - h / 2 + 4, w: first - 24 - (row.icon ? 64 : 0), h: h - 8 }, { ...name, valign: "middle", color: now > 0.5 ? look.ink : look.sub });
    });
    row.cells!.forEach((cell, k) => {
      const r = at(i, k);
      const lit = Math.max(0, ...named.map(({ t, which }, j) => (which === k ? pen.p(t - 0.1, 0.25) * (1 - pen.p(Math.min(named[j + 1]?.t ?? Infinity, until) - 0.05, 0.25)) : 0)));
      const come = row.cue + 0.1 + k * 0.12;
      pen.layer = `cell ${i + 1} ${k + 1}`;
      // where something will stand
      if (cell.label || cell.icon) pen.put(0, 0, { a: waiting(pen, scene, come, 0.5) }, () => pen.box({ x: r.x + r.w / 2 - 18, y: r.y + r.h / 2 - 4, w: 36, h: 8 }, 4, look.line));
      pen.put(r.x + r.w / 2, r.y + r.h / 2, pen.enter(come), () => {
        const style = { size, weight: 600, color: look.ink, lines: h > 120 ? 3 : 2 };
        const plate = { x: r.x + 8, y: r.y + 11, w: r.w - 16, h: r.h - 22 };
        if (lit < 1) fill(pen, cell, r, style, pen.p(come, 0.4, linear));
        if (!lit) return;
        pen.put(0, 0, { a: lit }, () => {
          pen.box(plate, Math.min(look.radius, 16), signOf(cell) ? look.card : look.hi, look.mark, signOf(cell) ? 5 : 0);
          fill(pen, cell, r, { ...style, weight: 700, color: look.hiInk });
        });
      });
    });
  });
  if (won >= 0 || best >= 0) {
    const last = Math.max(...rows.map(({ cue }) => cue)) + 1.2;
    const r = won >= 0 ? { x: box.x + first + w * won + 2, y: top - 14, w: w - 4, h: head + h * rows.length + 24 } : { x: box.x - 18, y: top + head + h * best + 1, w: box.w + 36, h: h - 2 };
    const p = pen.p(last, 0.5);
    pen.layer = "winner";
    pen.put(r.x + r.w / 2, r.y + r.h / 2, { a: p, k: 1.03 - 0.03 * p }, () => pen.box(r, look.radius, undefined, look.good, 7));
    pen.put(r.x + r.w - 26, r.y, { a: pen.p(last + 0.2, 0.2, linear), k: 0.5 + 0.5 * pen.p(last + 0.2, 0.45, outBack) }, () => {
      pen.disc(r.x + r.w - 26, r.y, 32, { fill: look.good });
      tick(pen, r.x + r.w - 26, r.y, 40, look.bg[0], pen.p(last + 0.35, 0.35, linear));
    });
  }
  sourceLine(pen, scene, area);
}
