// The kind `words`: the narration itself is the picture, set as large as it fits, each word when it is said. A verse is a block of rows
// that are all equally wide, so what stands in a short row is large. Nobody has to choose a size or a line break.
import { linear, outBack } from "../clock.ts";
import type { Pen } from "../pen.ts";
import type { Item, Rect, Scene, Verse } from "../types.ts";
import { type View, fieldOf, inkOn, upright } from "./common.ts";

/** Words after which a row does not end. */
const LEADS = /^(?:an?|the|of|to|at|in|on|for|and|or|but|with|by|from|as|its?|his|her|their|your|our|my|this|that|is|are|was|not|no|than|if)$/i;
/** How far apart rows stand, as a share of their size. A marker needs some air, or it would cover the tail of a "y" above it. */
const pitch = (verse: Verse, from: number, to: number): number => (verse.words.slice(from, to).some(({ strong }) => strong) ? 1.36 : 1.06);

interface Row { from: number; to: number; size: number; y: number; x: number }
interface Block { rows: Row[]; widths: number[]; space: number }
const set = new WeakMap<Verse, Block>();

/** The best of all ways to break a verse into rows. */
function blockOf(pen: Pen, verse: Verse, texts: string[], box: Rect): Block {
  let block = set.get(verse);
  if (block) return block;
  const style = { size: 100, weight: pen.look.headWeight, family: pen.look.head };
  const widths = texts.map((text) => pen.width(text, style) / 100);
  const space = pen.width(" ", style) / 100 + 0.06;
  const [most, tallest] = upright(pen) ? [6, 300] : [4, 330];
  const n = texts.length;
  let best = { score: -Infinity, rows: [] as Row[] };
  for (let cuts = 0; cuts < 2 ** Math.min(12, n - 1); cuts++) {
    const ends = [...Array.from({ length: n - 1 }, (_, i) => i + 1).filter((i) => (cuts >> (i - 1)) & 1), n];
    if (ends.length > most) continue;
    const rows = ends.map((to, i) => ({ from: i ? ends[i - 1] : 0, to }));
    const wide = rows.map(({ from, to }) => widths.slice(from, to).reduce((a, b) => a + b, 0) + space * (to - from - 1));
    const sizes = wide.map((w) => Math.min(tallest, box.w / (w + 0.2)));
    const high = sizes.map((size, i) => size * pitch(verse, rows[i].from, rows[i].to));
    const k = Math.min(1, box.h / high.reduce((a, b) => a + b, 0));
    const [large, small] = [Math.max(...sizes), Math.min(...sizes)];
    const strong = (i: number) => Boolean(verse.words[i]?.strong);
    // a row that ends in "the", and marked words that are torn apart or share their row
    const flaws = rows.reduce((sum, { from, to }) => sum + (to < n && LEADS.test(texts[to - 1]) ? 0.07 : 0) + (to < n && strong(to - 1) && strong(to) ? 0.05 : 0) + (verse.words.slice(from, to).some(({ strong }) => strong !== verse.words[from].strong) ? 0.03 : 0), 0);
    const score = wide.reduce((sum, w, i) => sum + w * (sizes[i] * k) ** 2, 0) / (box.w * box.h) - Math.max(0, large / small - 2) * 0.2 - flaws;
    if (score <= best.score) continue;
    let y = box.y + (box.h - k * high.reduce((a, b) => a + b, 0)) / 2;
    best = { score, rows: rows.map((row, i) => {
      const size = sizes[i] * k;
      y += high[i] * k;
      return { ...row, size, y: y - (high[i] * k) / 2, x: box.x + (box.w - wide[i] * size) / 2 };
    }) };
  }
  // rows of about the same width begin at the same edge
  const left = Math.min(...best.rows.map(({ x }) => x));
  for (const row of best.rows) if (row.x - left < box.w * 0.06) row.x = left;
  block = { rows: best.rows, widths, space };
  set.set(verse, block);
  return block;
}

/** With which verse each picture comes. */
export const picturesOf = (scene: Scene, verse: Verse): Item[] => scene.items.filter((item) => item.icon && (scene.verses!.findLast(({ t }) => t - 0.2 <= item.cue) ?? scene.verses![0]) === verse);

export function words(pen: Pen, scene: Scene, area: Rect, view: View): void {
  const { look } = pen;
  const { verses = [] } = scene;
  const calm = pen.motion === "calm";
  // marked words are turned around: the colour of the ground on the colour of the letters. That can be read in every look
  const field = fieldOf(view.video, look, scene);
  const ground = scene.opts.bg ? inkOn(look.fieldInk) : field;
  const tall = upright(pen);
  for (const [i, verse] of verses.entries()) {
    if (i && !pen.clock.past(verse.t)) break;
    const next = verses[i + 1]?.t ?? Infinity;
    const gone = next < Infinity ? pen.p(next - 0.16, 0.26) : 0;
    if (gone >= 1) continue;
    const pictures = picturesOf(scene, verse);
    const box: Rect = !pictures.length ? { x: area.x + area.w * 0.03, y: area.y + area.h * 0.04, w: area.w * 0.94, h: area.h * 0.92 } : tall ? { x: area.x, y: area.y + area.h * 0.4, w: area.w, h: area.h * 0.6 } : { x: area.x, y: area.y + area.h * 0.06, w: area.w * 0.6, h: area.h * 0.88 };
    const texts = verse.words.map(({ w }) => (look.caps ? w.toUpperCase() : w));
    const { rows, widths, space } = blockOf(pen, verse, texts, box);
    // the very first frame is what a chat or a file browser shows, so the opening verse is there and lights up
    const opening = !scene.index && !i;
    pen.put(area.x + area.w / 2, area.y + area.h / 2, { a: 1 - gone, dy: calm ? 0 : -gone * area.h * 0.1 }, () => {
      pen.layer = `verse ${i + 1}`;
      for (const { from, to, size, x, y } of rows) {
        let left = x;
        const places = widths.slice(from, to).map((w, n) => ({ word: verse.words[from + n], text: texts[from + n], x: left, w: w * size, next: (left += (w + space) * size) }));
        for (const [n, { word, x }] of places.entries()) if (word.strong && !places[n - 1]?.word.strong && pen.clock.past(word.t - 0.08)) {
          // one marker goes along with the voice, from the first marked word to the last
          const end = places.findIndex(({ word }, i) => i > n && !word.strong);
          const run = places.slice(n, end < 0 ? undefined : end);
          const pad = size * 0.09;
          const long = run.reduce((sum, { word, w, next, x }, i) => sum + (i < run.length - 1 ? next - x : w + 2 * pad) * pen.p(word.t - 0.08, 0.16, linear), 0);
          pen.box({ x: x - pad, y: y - size * 0.5, w: long, h: size * (look.caps ? 1 : 1.13) }, pen.hand ? 0 : size * 0.1, look.fieldInk);
        }
        for (const { word, text, x, w } of places) {
          const at = word.t - 0.08;
          const p = pen.p(at, calm ? 0.25 : 0.14, linear);
          const a = opening ? 0.34 + 0.66 * p : p;
          if (!a) continue;
          const k = calm || opening ? 1 : pen.motion === "bouncy" ? 0.55 + 0.45 * pen.p(at, 0.34, outBack) : 0.88 + 0.12 * pen.p(at, 0.24);
          pen.put(x + w / 2, y, { a, k }, () => pen.text(text, x, y, { size, weight: look.headWeight, family: look.head, color: word.strong && p ? ground : look.fieldInk }));
        }
      }
      const room: Rect = tall ? { x: area.x, y: area.y, w: area.w, h: area.h * 0.36 } : { x: area.x + area.w * 0.65, y: area.y + area.h * 0.06, w: area.w * 0.35, h: area.h * 0.88 };
      const [cols, lines] = tall ? [pictures.length, 1] : [1, pictures.length];
      pen.cells(room, cols, lines, 24).forEach(({ cx, cy, w, h }, n) => {
        const { icon, cue } = pictures[n];
        const size = Math.min(w, h, tall ? 460 : 520) * 0.7;
        pen.layer = `picture ${n + 1}`;
        pen.put(cx, cy, pen.enter(cue), () => {
          pen.disc(cx, cy, size * 0.71, { fill: "rgba(255,255,255,0.13)" });
          pen.icon(icon, cx, cy, size * 0.92);
        });
      });
    });
  }
}
