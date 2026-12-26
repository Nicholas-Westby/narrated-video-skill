// Numbers and dates: chart and timeline. One series, one colour: the mark being spoken about takes the accent and
// the others step back. Text keeps the text colours, bars stay thin, and every value is written at its mark.
import { inOutCubic } from "../clock.ts";
import { counting } from "../numbers.ts";
import type { Pen } from "../pen.ts";
import { nearest } from "../problems.ts";
import type { Item, Rect, Scene } from "../types.ts";
import { early, focus, heading, together, upright, wide, sourceLine } from "./common.ts";

/** How strongly a mark is lit: while it is spoken about, or for good when the script names it in `highlight`. */
function lit(pen: Pen, scene: Scene, i: number): number {
  const wanted = scene.opts.highlight;
  if (wanted) return nearest(wanted, scene.items.map((x) => x.label)) === scene.items[i].label ? pen.p(scene.items[i].cue, 0.4) : 0;
  return focus(pen, scene.items, i);
}

export function chart(pen: Pen, scene: Scene, area: Rect): void {
  const { look, g } = pen;
  const { items } = scene;
  let box = heading(pen, scene, area);
  if (scene.opts.source) box = { ...box, h: box.h - 50 };
  const type = scene.opts.type ?? "bars";
  const unit = scene.opts.unit ?? "";
  const value = (item: Item, p = 1) => `${counting(item.written!, p)}${unit && !item.written!.includes(unit) ? (/^[%°]/.test(unit) ? unit : ` ${unit}`) : ""}`;
  const top = Math.max(...items.map((x) => x.value!), 0) || 1;
  const low = Math.min(0, ...items.map((x) => x.value!));
  const quiet = look.sub;
  const pictured = items.some((item) => item.icon);
  if (type !== "bars") {
    const line = type === "line";
    const foot = pictured ? 76 : 0;
    const plot = { x: box.x + 20, y: box.y + 80, w: box.w - 40, h: box.h - 160 - foot };
    const step = plot.w / items.length;
    const x = (i: number) => plot.x + step * (i + 0.5);
    // a line may start above zero, because it shows change; a column may not, because it shows size
    const floor = line && low === 0 ? Math.min(...items.map((item) => item.value!)) - (top - Math.min(...items.map((item) => item.value!))) * 0.35 : low;
    const y = (v: number) => plot.y + plot.h - ((v - floor) / (top - floor || 1)) * plot.h;
    g.fillStyle = look.line;
    g.fillRect(plot.x, y(line ? floor : 0), plot.w * pen.p(scene.start + 0.2, 0.5), 3);
    if (line) {
      items.forEach((item, i) => {
        if (!i) return;
        const p = pen.p(item.cue - 0.3, 0.5, inOutCubic);
        if (!p) return;
        g.strokeStyle = look.mark;
        g.lineWidth = 7;
        g.lineCap = "round";
        g.beginPath();
        g.moveTo(x(i - 1), y(items[i - 1].value!));
        g.lineTo(x(i - 1) + step * p, y(items[i - 1].value!) + (y(item.value!) - y(items[i - 1].value!)) * p);
        g.stroke();
      });
    }
    // the names are there from the start: a chart is read before it is filled
    items.forEach((item, i) => {
      pen.layer = `mark ${i + 1}`;
      pen.put(x(i), plot.y + plot.h, { a: early(pen, scene, item.cue) }, () => {
        if (item.icon) pen.icon(item.icon, x(i), plot.y + plot.h + 14 + foot / 2, foot - 8);
        pen.block(item.label, { x: x(i) - step / 2 + 6, y: plot.y + plot.h + 16 + foot, w: step - 12, h: 84 }, { size: 34, min: 26, weight: 600, align: "center", lines: 2, color: lit(pen, scene, i) > 0.5 ? look.ink : look.sub });
      });
    });
    items.forEach((item, i) => {
      const now = lit(pen, scene, i);
      const a = pen.p(item.cue, 0.4);
      const grown = pen.p(item.cue, 0.8);
      const tip = y(item.value! * (line ? 1 : grown));
      if (!line && a) {
        const w = Math.min(84, step * 0.5);
        pen.bar(x(i), y(0), y(0) - tip, w, quiet, "up");
        pen.put(0, 0, { a: now }, () => pen.bar(x(i), y(0), y(0) - tip, w, look.mark, "up"));
      }
      pen.layer = `mark ${i + 1}`;
      pen.put(x(i), tip, { a }, () => {
        if (line) for (const [r, color] of [[15, look.bg[0]], [10 + 3 * now, look.mark]] as const) {
          g.beginPath();
          g.arc(x(i), tip, r, 0, 7);
          g.fillStyle = color;
          g.fill();
        }
        pen.block(value(item, line ? 1 : grown), { x: x(i) - step / 2 + 4, y: tip - 74, w: step - 8, h: 56 }, { size: 40 + 6 * now, min: 26, weight: 800, align: "center", lines: 1, valign: "bottom" });
      });
    });
    return sourceLine(pen, scene, area);
  }
  // bars that lie down: the label has a whole line to itself, however long it is
  const row = Math.min(170, box.h / items.length);
  const y0 = box.y + (box.h - row * items.length) / 2;
  const art = pictured ? Math.min(84, row * (wide(pen) ? 0.6 : 0.34)) : 0;
  const beside = art && art + 20;
  const label = wide(pen) ? Math.min(box.w * 0.34, Math.max(...items.map((x) => pen.width(x.label, { size: 42, weight: 700 }))) + 40) + beside : 0;
  const room = box.w - label - Math.max(...items.map((x) => pen.width(value(x), { size: 48, weight: 800 }))) - 40;
  const zero = box.x + label + (low < 0 ? (-low / (top - low)) * room : 0);
  g.fillStyle = look.line;
  g.fillRect(zero - 3, y0 + 6, 3, (row * items.length - 12) * pen.p(scene.start + 0.2, 0.5));
  items.forEach((item, i) => {
    const now = lit(pen, scene, i);
    const thick = Math.min(56, row * 0.42);
    const middle = y0 + row * (i + (wide(pen) ? 0.5 : 0.68));
    const grown = pen.p(item.cue, 0.9);
    const length = (Math.abs(item.value!) / (top - low)) * room * grown;
    const left = item.value! < 0 ? zero - length : zero;
    pen.layer = `mark ${i + 1}`;
    pen.put(zero, middle, { a: early(pen, scene, item.cue) }, () => {
      const style = { size: 42, min: 28, weight: 700, lines: 2, lh: 1.08, color: now > 0.5 ? look.ink : look.sub };
      if (item.icon) pen.icon(item.icon, box.x + art / 2, label ? middle : middle - thick / 2 - 32, art);
      if (label) pen.block(item.label, { x: box.x + beside, y: middle - row / 2 + 4, w: label - beside - 32, h: row - 8 }, { ...style, valign: "middle" });
      else pen.block(item.label, { x: box.x + beside, y: middle - thick / 2 - 58, w: box.w - beside, h: 52 }, { ...style, lines: 1, valign: "bottom" });
    });
    pen.put(zero, middle, { a: pen.p(item.cue, 0.3) }, () => {
      const bar = (color: string) => pen.bar(zero, middle, length, thick, color, item.value! < 0 ? "left" : "right");
      bar(quiet);
      pen.put(0, 0, { a: now }, () => bar(look.mark));
      pen.text(value(item, grown), left + length + 22, middle, { size: 42 + 6 * now, weight: 800 });
    });
  });
  sourceLine(pen, scene, area);
}

const NAME = { size: 46, min: 26, weight: 700, lines: 3, lh: 1.1, align: "center" } as const;
/** Events on a rail that fills up to the one being spoken about. */
export function timeline(pen: Pen, scene: Scene, area: Rect): void {
  const { look, g } = pen;
  const { items } = scene;
  const box = heading(pen, scene, area);
  const n = items.length;
  const down = upright(pen) || !wide(pen);
  const step = (down ? box.h : box.w) / n;
  const rail = down ? box.x + 190 : box.y + Math.min(130, box.h * 0.24);
  const at = (i: number) => (down ? box.y : box.x) + step * (i + 0.5);
  const drawn = pen.p(scene.start + 0.15, 0.7, inOutCubic);
  const segment = (from: number, to: number, color: string, width: number) => {
    g.fillStyle = color;
    if (down) g.fillRect(rail - width / 2, from, width, to - from);
    else g.fillRect(from, rail - width / 2, to - from, width);
  };
  segment(at(0), at(0) + (at(n - 1) - at(0)) * drawn, look.line, 8);
  let reached = at(0);
  items.forEach((item, i) => {
    if (i) reached += (at(i) - at(i - 1)) * pen.p(item.cue - 0.25, 0.6, inOutCubic);
  });
  if (pen.p(items[0].cue, 0.01)) segment(at(0), reached, look.mark, 8);
  items.forEach((item, i) => {
    const now = focus(pen, items, i);
    const [x, y] = down ? [rail, at(i)] : [at(i), rail];
    const seen = pen.p(item.cue, 0.35);
    // every stop is on the rail from the start, so the shape of the day is clear before the details are
    const early = pen.p(scene.start + 0.25 + i * 0.06, 0.4);
    pen.layer = `time ${i + 1}`;
    pen.put(x, y, { a: early * (0.55 + 0.45 * seen) }, () => {
      const r = 15 + 9 * now;
      for (const [radius, color] of [[r + 7, look.bg[0]], [r, seen > 0.5 ? look.mark : look.line]] as const) {
        g.beginPath();
        g.arc(x, y, radius, 0, 7);
        g.fillStyle = look.cycle && color === look.bg[0] ? look.card : color;
        g.fill();
      }
      if (down) pen.block(item.when!, { x: box.x, y: y - 40, w: 150, h: 80 }, { size: 40, min: 26, weight: 800, align: "right", valign: "middle", lines: 2 });
      else pen.block(item.when!, { x: x - step / 2 + 6, y: y - 100, w: step - 12, h: 66 }, { size: 44, min: 28, weight: 800, align: "center", valign: "bottom", lines: 1 });
    });
    const r: Rect = down ? { x: rail + 60, y: y - Math.min(100, step * 0.44), w: box.x + box.w - rail - 60, h: Math.min(200, step * 0.88) } : { x: x - step / 2 + 14, y: rail + 56, w: step - 28, h: Math.min(items.some((x) => x.detail) ? 440 : 380, box.y + box.h - rail - 70) };
    pen.layer = `item ${i + 1}`;
    pen.put(r.x + r.w / 2, down ? y : r.y, pen.enter(item.cue), () => {
      pen.card(r, { active: now });
      const size = item.icon ? Math.min(down ? 130 : 180, down ? r.h * 0.62 : r.w * 0.5, r.h * (down ? 0.62 : 0.42)) : 0;
      if (down) {
        const text = { x: r.x + (size ? size + 48 : 28), w: r.w - (size ? size + 72 : 56) };
        if (size) pen.icon(item.icon, r.x + 26 + size / 2, y, size);
        const a = pen.fit(item.label, { w: text.w, h: r.h * 0.6 }, { size: 42, min: 28, weight: 700, lines: 2, lh: 1.1 }).height;
        const b = item.detail ? pen.fit(item.detail, { w: text.w, h: r.h * 0.38 }, { size: 34, min: 26, weight: 500, lines: 2 }).height : 0;
        pen.block(item.label, { ...text, y: y - (a + b) / 2, h: r.h * 0.6 }, { size: 42, min: 28, weight: 700, lines: 2, lh: 1.1 });
        if (b) pen.block(item.detail, { ...text, y: y - (a + b) / 2 + a, h: r.h * 0.38 }, { size: 34, min: 26, weight: 500, lines: 2, color: look.sub });
        return;
      }
      const w = r.w - 32;
      const name = { size: together(items.map((x) => pen.fit(x.label, { w, h: 160 }, NAME).size)), min: 26, weight: 700, lines: 3, lh: 1.1, align: "center" as const };
      const more = { size: 34, min: 26, weight: 500, lines: 3, lh: 1.18, align: "center" as const, color: look.sub };
      // the names of all events begin on one line, and so do the pictures
      const a = Math.max(...items.map((x) => pen.fit(x.label, { w, h: 160 }, name).height));
      const b = Math.max(...items.map((x) => (x.detail ? pen.fit(x.detail, { w, h: Math.max(40, r.h - size - a - 70) }, more).height + 10 : 0)));
      const top = r.y + (r.h - size - (size ? 18 : 0) - a - b) / 2;
      if (size) pen.icon(item.icon, x, top + size / 2, size);
      pen.block(item.label, { x: r.x + 16, y: top + size + (size ? 18 : 0), w, h: 160 }, name);
      if (item.detail) pen.block(item.detail, { x: r.x + 16, y: top + size + (size ? 18 : 0) + a + 10, w, h: Math.max(40, r.h - size - a - 70) }, more);
    });
  });
}
