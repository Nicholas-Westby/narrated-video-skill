// A formula whose parts light up when the voice names them. What each part means is written below it, or above it where something
// is in the way, at the end of a line from the part; the places of these words are searched so that no line runs through a word.
import { font } from "../canvas.ts";
import type { Pen } from "../pen.ts";
import { type Formula, formulaOf } from "../tex.ts";
import type { Item, Rect, Scene } from "../types.ts";
import { focus, heading, upright } from "./common.ts";

/** What has to be set for a scene, and in which parts. */
export const texOf = (scene: Scene): { tex: string; terms: string[] } => ({ tex: scene.code.lines.join("\n").trim(), terms: scene.items.map(({ target }) => target ?? "") });

export interface Spot { row: number; /** The left end of the words. */ x: number }
/** Rows for words of these widths, below lines that come down at `xs`. The words begin, stand or end at their line. As few rows
 *  as possible; undefined if there is no way. */
export function rowsFor(xs: number[], widths: number[], left: number, right: number): Spot[] | undefined {
  const [n, gap] = [xs.length, 26];
  let best: Spot[] | undefined;
  let least = Infinity;
  const spots: Spot[] = [];
  const search = (i: number, cost: number) => {
    if (cost >= least) return;
    if (i === n) {
      [best, least] = [spots.map((spot) => ({ ...spot })), cost];
      return;
    }
    for (let row = 0; row < n; row++) for (const [k, x] of [xs[i] - widths[i] / 2, xs[i] - 12, xs[i] + 12 - widths[i]].entries()) {
      if (x < left || x + widths[i] > right) continue;
      const meets = spots.some((other, j) => {
        if (other.row === row) return x < other.x + widths[j] + gap && other.x < x + widths[i] + gap;
        // the line of the lower one passes the upper one
        const [upper, w, line] = other.row < row ? [other.x, widths[j], xs[i]] : [x, widths[i], xs[j]];
        return line > upper - 14 && line < upper + w + 14;
      });
      if (meets) continue;
      spots.push({ row, x });
      search(i + 1, cost + row + (k ? 0.2 : 0));
      spots.pop();
    }
  };
  search(0, 0);
  return best;
}

const MEANING = { size: 46, min: 32, weight: 650, lines: 3, lh: 1.14 } as const;
/** Between the formula and the first row of words. */
const GAP = 60;
interface Plan { k: number; x: number; y: number; /** For each part: from where its line starts, which way it goes, and where its words are. */ spots: { from: Rect; up: boolean; x: number; y: number; w: number; h: number }[] }

/** From which of its places a line can leave a part without running through another one: down, or else up. */
function wayOut({ terms, glyphs }: Formula, term: number): { from: Rect; up: boolean } {
  const places = terms[term];
  for (const up of [false, true]) for (const r of places) {
    const x = r.x + r.w / 2;
    if (!glyphs.some((other) => x > other.r.x - 60 && x < other.r.x + other.r.w + 60 && (up ? other.r.y + other.r.h < r.y + 1 : other.r.y > r.y + r.h - 1))) return { from: r, up };
  }
  return { from: places[0] ?? { x: 0, y: 0, w: 0, h: 0 }, up: false };
}
const plans = new WeakMap<Scene, Plan>();
function planOf(pen: Pen, scene: Scene, formula: Formula, box: Rect): Plan {
  const known = plans.get(scene);
  if (known) return known;
  const { w, up, down } = formula;
  const told = scene.items.map((item) => item.label || item.icon);
  const ways = scene.items.map((_, i) => wayOut(formula, i));
  const most = Math.min((box.w * 0.96) / w, (box.h * 0.8) / (up + down), upright(pen) ? 0.12 : 0.16);
  const search = (k: number, share: number): Plan | undefined => {
    const x = box.x + (box.w - w * k) / 2;
    const sizes = told.map((text) => pen.fit(text, { w: box.w * share, h: 170 }, MEANING)).map(({ width, height }, i) => ({ w: width + (scene.items[i].icon && scene.items[i].label ? 60 : 0), h: height }));
    const tall = Math.max(0, ...sizes.map(({ h }) => h)) + 24;
    const sides = [true, false].map((above) => {
      const own = ways.flatMap((way, i) => (way.up === above ? [i] : []));
      const rows = rowsFor(own.map((i) => x + (ways[i].from.x + ways[i].from.w / 2) * k), own.map((i) => sizes[i].w), box.x, box.x + box.w);
      return rows && { own, rows, room: rows.length ? GAP + tall * (1 + Math.max(...rows.map(({ row }) => row))) : 0 };
    });
    if (!sides[0] || !sides[1]) return undefined;
    const high = sides[0].room + (up + down) * k + sides[1].room;
    if (high > box.h) return undefined;
    const y = box.y + (box.h - high) * 0.45 + sides[0].room + up * k;
    const spots: Plan["spots"] = [];
    for (const [n, { own, rows }] of [sides[0], sides[1]].entries()) own.forEach((i, j) => {
      const { row, x: left } = rows[j];
      spots[i] = { ...ways[i], ...sizes[i], x: left, y: n ? y + down * k + GAP + row * tall : y - up * k - GAP - row * tall - sizes[i].h };
    });
    return { k, x, y, spots };
  };
  let plan: Plan | undefined;
  for (let k = most; !plan && k > most * 0.3; k *= 0.9) for (const share of [0.46, 0.36, 0.28, 0.22]) plan ??= search(k, share);
  // far too much for one picture: the lints will tell
  plan ??= { k: most * 0.3, x: box.x, y: box.y + up * most * 0.3, spots: ways.map((way, i) => ({ ...way, x: box.x, y: box.y + (up + down) * most * 0.3 + 40 + i * 60, w: box.w, h: 46 })) };
  plans.set(scene, plan);
  return plan;
}

/** Draws a formula with the left end of its baseline at (x, y). `k` is the size of a thousandth of a letter. */
export function setFormula(pen: Pen, formula: Formula, x: number, y: number, k: number, colorOf: (term: number) => string): void {
  const { g, look } = pen;
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  for (const { at, path, box, line, text, size, term, color, stroke } of formula.glyphs) {
    g.save();
    g.transform(...at);
    g.fillStyle = g.strokeStyle = color ?? colorOf(term);
    if (stroke) g.lineWidth = stroke;
    if (path) g.fill(path);
    if (box) stroke ? g.strokeRect(box.x, box.y, box.w, box.h) : g.fillRect(box.x, box.y, box.w, box.h);
    if (line) {
      g.beginPath();
      g.moveTo(line[0], line[1]);
      g.lineTo(line[2], line[3]);
      g.stroke();
    }
    if (text) {
      g.font = font(look.body, size, 500);
      g.fillText(text, 0, 0);
    }
    g.restore();
  }
  g.restore();
}

export function formula(pen: Pen, scene: Scene, area: Rect): void {
  const { look } = pen;
  const box = heading(pen, scene, area);
  const { tex, terms } = texOf(scene);
  const set = formulaOf(tex, terms);
  if (!set || set.wrong) return;
  const { k, x, y, spots } = planOf(pen, scene, set, box);
  const now = scene.items.map((_, i) => focus(pen, scene.items, i));
  const known = scene.items.map(({ cue }) => pen.p(cue, 0.3));
  const place = (r: Rect): Rect => ({ x: x + r.x * k, y: y + r.y * k, w: r.w * k, h: r.h * k });
  pen.layer = "formula";
  pen.put(x, y, scene.index ? pen.enter(scene.start + 0.15) : {}, () => {
    scene.items.forEach((_, i) => {
      for (const r of set.terms[i].map(place)) pen.put(0, 0, { a: now[i] }, () => pen.box({ x: r.x - 12, y: r.y - 14, w: r.w + 24, h: r.h + 28 }, 12, look.hi));
    });
    setFormula(pen, set, x, y, k, (term) => (term < 0 ? look.ink : now[term] > 0.5 ? look.hiInk : known[term] > 0.5 ? look.mark : look.ink));
    // for the lints: its small letters are half as large
    pen.drawn.push({ kind: "text", text: tex, x, y: y - set.up * k, w: set.w * k, h: (set.up + set.down) * k, size: k * 700, alpha: 1, cut: false, layer: pen.layer });
  });
  scene.items.forEach((item: Item, i) => {
    const { from, up, x: left, y: top, w, h } = spots[i];
    const r = place(from);
    const middle = r.x + r.w / 2;
    pen.layer = `meaning ${i + 1}`;
    pen.line(up ? [[middle, r.y - 18], [middle, top + h + 8]] : [[middle, r.y + r.h + 18], [middle, top - 8]], { p: pen.p(item.cue, 0.35), color: now[i] > 0.5 ? look.mark : look.line, width: 4 });
    pen.put(left + w / 2, top, pen.enter(item.cue + 0.12), () => {
      const art = item.icon && item.label ? 60 : 0;
      if (art) pen.icon(item.icon, left + 24, top + h / 2, 48);
      pen.block(item.label || item.icon, { x: left + art, y: top, w: w - art + 2, h: h + 2 }, { ...MEANING, color: now[i] > 0.5 ? look.ink : look.sub });
    });
  });
}
