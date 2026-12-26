// A question with its possible answers, some seconds to think, and then the right one. Who has made a guess watches the
// answer with other eyes. On the page made by `nv page` the film really waits, and the answers can be clicked.
import { linear, outBack } from "../clock.ts";
import type { Pen } from "../pen.ts";
import type { Rect, Scene } from "../types.ts";
import { cornerOf, grid, heads, inkOn, tick, together, upright, wide } from "./common.ts";

/** Seconds to think, if the script names none. */
export const THINK = 3;
export const thinkOf = (scene: Scene): number => {
  const asked = Number.parseFloat(scene.opts.think ?? "");
  return asked >= 0 ? asked : THINK;
};
const LETTERS = "ABCDEF";

export function question(pen: Pen, scene: Scene, area: Rect): void {
  const { look } = pen;
  const { items } = scene;
  const down = !wide(pen);
  const text = look.caps ? scene.title.toUpperCase() : scene.title;
  const big = { size: down ? 88 : 84, min: 48, weight: look.headWeight, family: look.head, lines: down ? 4 : 2, lh: 1.1, align: "center" as const };
  const sign = cornerOf(scene);
  const asked = pen.fit(text, { w: area.w - sign * 2, h: area.h * 0.36 }, big);
  const more = scene.sub ? 60 : 0;
  const foot = 118;
  const label = { size: 46, min: 28, weight: 700, lines: 2, lh: 1.12 } as const;

  // short answers stand beside each other as cards, long ones below each other as lines
  const gap = down ? 24 : 36;
  const w = (area.w - gap * (items.length - 1)) / items.length;
  const across = !down && items.every((item) => pen.fit(item.label, { w: w - 56, h: 130 }, label).size >= 38);
  const room = area.h - asked.height - more - foot - 60;
  const tall = across ? Math.min(330, room) : Math.min(down ? 170 : 128, (room - gap * 0.6 * (items.length - 1)) / items.length);
  const block = across ? tall : tall * items.length + gap * 0.6 * (items.length - 1);
  const top = area.y + Math.max(0, area.h - asked.height - more - block - foot - 60) * 0.45;
  pen.layer = "heading";
  pen.put(area.x + area.w / 2, top, heads(pen, scene), () => {
    pen.block(text, { x: area.x + sign, y: top, w: area.w - sign * 2, h: asked.height + 4 }, { ...big, size: asked.size });
    if (more) pen.block(scene.sub, { x: area.x, y: top + asked.height + 8, w: area.w, h: more }, { size: 36, min: 28, weight: 500, color: look.sub, lines: 1, align: "center" });
  });
  const box = { x: area.x, y: top + asked.height + more + 44, w: area.w, h: block };
  const cards = grid(box, items.length, across ? items.length : 1, across ? gap : gap * 0.6, tall, 0);
  const answer = scene.answer ?? Infinity;
  const told = pen.p(answer, 0.35);
  const size = together(items.map((item, i) => pen.fit(item.label, { w: cards[i].w - (across ? 56 : 190 + (item.icon ? tall : 0)), h: across ? 130 : tall - 16 }, label).size));
  items.forEach((item, i) => {
    const r = cards[i];
    const [x, y] = [r.x + r.w / 2, r.y + r.h / 2];
    const come = scene.start + (scene.index ? 0.35 : 0.05) + i * 0.13;
    const enter = pen.enter(come);
    const right = item.correct;
    // the one that the voice speaks of
    const now = Number.isFinite(item.heard) && item.heard < answer - 0.2 ? pen.p(item.heard, 0.25) * (1 - pen.p(Math.min(answer - thinkOf(scene), ...items.map((other) => other.heard).filter((t) => t > item.heard + 0.05)), 0.3)) : 0;
    pen.layer = `option ${i + 1}`;
    pen.put(x, y, { ...enter, a: enter.a * (right ? 1 : 1 - 0.62 * told), k: enter.k * (right ? 1 + 0.04 * pen.p(answer, 0.5, outBack) : 1) }, () => {
      pen.card(r, { active: now });
      const face = (ink: string, plate: string, letter: string) => {
        const badge = across ? 62 : Math.min(66, r.h * 0.56);
        const art = item.icon ? (across ? Math.min(128, r.h * 0.4) : Math.min(84, r.h * 0.7)) : 0;
        if (across) {
          const words = pen.fit(item.label, { w: r.w - 56, h: 130 }, { ...label, size });
          const all = (art || badge) + 24 + words.height;
          const from = r.y + (r.h - all) / 2;
          if (art) pen.icon(item.icon, x, from + art / 2, art);
          const [bx, by] = art ? [r.x + 48, r.y + 48] : [x, from + badge / 2];
          pen.disc(bx, by, (art ? 50 : badge) / 2, { fill: plate });
          pen.text(LETTERS[i], bx, by, { size: art ? 30 : 36, weight: 800, align: "center", color: letter });
          pen.block(item.label, { x: r.x + 28, y: from + (art || badge) + 24, w: r.w - 56, h: words.height + 2 }, { ...label, size, align: "center", color: ink });
          return;
        }
        pen.disc(r.x + 30 + badge / 2, y, badge / 2, { fill: plate });
        pen.text(LETTERS[i], r.x + 30 + badge / 2, y, { size: badge * 0.55, weight: 800, align: "center", color: letter });
        const left = r.x + 30 + badge + 28;
        if (art) pen.icon(item.icon, left + art / 2, y, art);
        pen.block(item.label, { x: left + (art ? art + 22 : 0), y: r.y + 8, w: r.w - (left - r.x) - (art ? art + 22 : 0) - 90, h: r.h - 16 }, { ...label, size, valign: "middle", color: ink });
      };
      if (!(right && told >= 1)) face(look.ink, look.hi, look.hiInk);
      if (!right || !told) return;
      pen.put(x, y, { a: told }, () => {
        pen.box(r, look.radius, look.good);
        const ink = inkOn(look.good);
        face(ink, ink, look.good);
        const mark = across ? 58 : 54;
        tick(pen, r.x + r.w - 26 - mark / 2, across ? r.y + 50 : y, mark, ink, pen.p(answer + 0.1, 0.35, linear));
      });
    });
  });

  // the time to think, and in its place the reason
  const think = thinkOf(scene);
  const [cx, cy] = [area.x + area.w / 2, box.y + block + 62];
  const left = 1 - pen.p(answer - think, think, linear);
  const waits = think >= 1 ? pen.p(answer - think + 0.15, 0.25) * (1 - pen.p(answer - 0.1, 0.2)) : 0;
  if (waits) pen.put(cx, cy, { a: waits }, () => {
    pen.layer = "scenery";
    pen.disc(cx, cy, 38, { stroke: look.line, width: 9 });
    pen.disc(cx, cy, 38, { stroke: look.mark, width: 9, to: left });
    pen.text(String(Math.max(1, Math.ceil(left * think - 1e-6))), cx, cy, { size: 38, weight: 800, align: "center" });
  });
  const reason = items.find((item) => item.correct && item.detail)?.detail;
  if (reason) {
    pen.layer = "reason";
    pen.put(cx, cy, pen.enter(answer + 0.5), () => pen.block(reason, { x: area.x, y: cy - 48, w: area.w, h: upright(pen) ? 150 : 100 }, { size: 42, min: 28, weight: 600, lines: 2, align: "center", valign: "middle" }));
  }
}
