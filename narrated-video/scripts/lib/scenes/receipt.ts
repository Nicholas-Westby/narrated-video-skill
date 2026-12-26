// What was counted comes out of a printer, one mark for each: the paper rises as high as the count. Where nothing was counted it rises as high
// and is empty, and it stays empty until the voice says so. After a film by Codex.
import { contrast, mix } from "../canvas.ts";
import { type Ease, inOutCubic, linear, outCubic } from "../clock.ts";
import type { Pen, Point } from "../pen.ts";
import type { Item, Rect, Scene } from "../types.ts";
import { heading, wide } from "./common.ts";

const [PAPER, INK, PALE] = ["#FFFCF0", "#161C20", "#59646A"];
/** Falls faster and faster. */
const falls: Ease = (x) => x ** 3;
/** The height of a printer, and how far below its upper edge the paper comes out. */
const [HOUSE, SLOT] = [92, 22];

/** The pieces of paper, without what is printed on them line by line. */
export const slipsOf = (scene: Scene): Item[] => scene.items.filter(({ slip }) => !slip);
/** How many printers there are. When there is more paper than that, the next piece comes where the first one is torn off. */
export const printers = (scene: Scene, across: boolean): number => {
  const count = slipsOf(scene).length;
  return across && (count === 3 || count > 4) ? 3 : Math.min(2, count);
};
/** How the marks stand, and how many things each of them is. That is the same for all counts of a scene, so the highest paper is the
 *  largest number. */
export function marksOf(scene: Scene): { unit: number; cols: number } {
  const most = Math.max(1, ...slipsOf(scene).map(({ value = 0 }) => value));
  const unit = 10 ** Math.max(0, Math.ceil(Math.log10(most / 1200)));
  return { unit, cols: Math.max(5, Math.ceil(Math.sqrt(most / unit / 0.9))) };
}
export const rowsOf = (scene: Scene, { value = 0 }: Item): number => Math.ceil(value / marksOf(scene).unit / marksOf(scene).cols);
/** From when to when the marks come out: the last one just before the voice says how many they are. */
export function printing({ cue, counted = cue + 2 }: Item): [from: number, seconds: number] {
  const from = Math.max(cue + 0.4, counted - 3.4);
  return [from, Math.max(0.4, counted - 0.12 - from)];
}

/** A part of the paper, from when on and for how long it comes out of the printer. */
interface Part { high: number; out: number; draw?: (y: number) => void; /** Its last bit is empty. */ foot?: number }

export function receipt(pen: Pen, scene: Scene, area: Rect): void {
  const { look } = pen;
  const box = heading(pen, scene, area);
  const slips = slipsOf(scene);
  const across = printers(scene, wide(pen));
  const gap = 36;
  const W = Math.min(640, (box.w - gap * (across - 1)) / across);
  const [paper, w] = [W - 64, W - 124];
  const { unit, cols } = marksOf(scene);
  const cell = w / cols;
  /** A colour of the look as an ink that can be read on paper: less light, but as much colour. */
  const tint = (color: string) => [0, 0.15, 0.25, 0.35, 0.45, 0.55, 0.65].map((share) => mix(color, "#000000", share)).find((c) => contrast(c, PAPER) >= 3.6) ?? INK;
  const strong = { family: look.head, weight: look.headWeight } as const;
  const title = { size: 56, min: 34, lines: 2, lh: 1.08, align: "center", color: INK, ...strong } as const;
  const plain = { size: 44, min: 30, lines: 2, lh: 1.12, weight: 700, color: INK } as const;
  const dashes = (y: number) => pen.line([[-w / 2, y], [w / 2, y]], { color: "#A9AC9C", width: 3, dash: [13, 11] });
  const tallest = Math.max(...slips.map((slip) => rowsOf(scene, slip) * (cell / 1.5)), 0) || w * 0.42;
  // the film opens with paper in the printer
  const comes = (item: Item, t: number, seconds: number) => (item === scene.items[0] && !scene.index && t === item.cue ? 1 : pen.p(t, seconds, inOutCubic));

  const partsOf = (slip: Item): Part[] => {
    const [caps, late] = [look.caps ? slip.label.toUpperCase() : slip.label, slip.counted ?? slip.cue + 2];
    if (slip.value !== undefined) {
      const name = pen.fit(caps, { w, h: 130 }, title);
      const note = [slip.detail, unit > 1 && slip.value ? `one mark is ${unit.toLocaleString("en-US")}` : ""].filter(Boolean).join(", ");
      const art = slip.icon ? 96 : 0;
      const rows = rowsOf(scene, slip);
      const color = tint(look.mark);
      const [from, seconds] = printing(slip);
      const k = pen.p(from, slip.value ? seconds : 0.9, slip.value ? linear : inOutCubic) * rows || 0;
      return [
        { high: 34 + art + name.height + (note ? 48 : 0) + 24, out: comes(slip, slip.cue, 0.4), draw: (y) => {
          if (art) pen.icon(slip.icon, 0, y + 34 + 40, 84);
          pen.block(caps, { x: -w / 2, y: y + 34 + art, w, h: name.height + 1 }, title);
          if (note) pen.label(note, 0, y + 34 + art + name.height + 26, 32, { weight: 600, color: PALE, fit: w });
          dashes(y + 34 + art + name.height + (note ? 48 : 0) + 20);
        } },
        // a row jumps up as soon as it is printed
        slip.value ? { high: rows * (cell / 1.5) + 34, out: Math.min(1, (Math.floor(k + 1e-6) + Math.min(1, (k - Math.floor(k + 1e-6)) * 2.5)) / rows), draw: (y) => {
          const { g } = pen;
          const count = slip.value! / unit;
          g.fillStyle = color;
          g.beginPath();
          for (let i = 0; i < count; i++) {
            // of the last mark, only as much as there is
            const [x, wide] = [-w / 2 + (i % cols) * cell, cell * 0.8 * Math.min(1, count - i)];
            g.roundRect(x + cell * 0.1, y + 18 + Math.floor(i / cols) * (cell / 1.5), wide, (cell / 1.5) * 0.72, Math.min(6, cell * 0.08));
          }
          g.fill();
        } } : { high: tallest + 34, out: pen.p(slip.cue + 0.4, 0.9, inOutCubic), draw: (y) => {
          // paper that waits
          for (let i = 1; i * 34 < tallest; i++) pen.line([[-w / 2, y + 12 + i * 34], [w / 2, y + 12 + i * 34]], { color: "#EBE6D2", width: 2 });
        } },
        { high: 158, out: pen.p(late, 0.22, outCubic), draw: (y) => {
          dashes(y + 6);
          pen.label(slip.written!, 0, y + 80, 124, { ...strong, color: slip.value ? color : INK, fit: w });
        } },
      ];
    }
    const color = tint(/^(?:now|since|after|today|new|next|from now on|fixed)\b/i.test(slip.label) ? look.good : look.mark);
    const lines = scene.items.filter((item) => item.slip === slip);
    const parts: Part[] = !slip.label ? [{ high: 26, out: comes(slip, slip.cue, 0.3) }] : [{ high: 158, out: comes(slip, slip.cue, 0.4), draw: (y) => {
      pen.label(caps, 0, y + 76, 88, { ...strong, color, fit: w });
      dashes(y + 140);
    } }];
    for (const [i, line] of lines.entries()) {
      if (line.verb === "seal") {
        const down = pen.p(line.cue, 0.2, falls);
        parts.push({ high: 172, out: pen.p(line.cue - 0.35, 0.3, outCubic), draw: (y) => {
          if (down) pen.place(0, y + 82, () => {
            const long = Math.min(w - 56, pen.width(line.label, { size: 66, ...strong }));
            pen.box({ x: -long / 2 - 26, y: -54, w: long + 52, h: 108 }, 12, undefined, color, 6);
            pen.label(line.label, 0, 1, 66, { ...strong, color, fit: w - 56 });
          }, { scale: 1.5 - 0.5 * down, angle: -0.035, alpha: down });
        } });
        continue;
      }
      const side = (i ? 58 : 0) + (line.icon ? 62 : 0);
      const style = { ...plain, size: i ? 40 : 50, align: i || line.icon ? "left" : "center" } as const;
      const high = pen.fit(line.label, { w: w - side, h: 120 }, style).height;
      parts.push({ high: high + 34, out: comes(line, line.cue, 0.35), draw: (y) => {
        const middle = y + 16 + high / 2;
        if (i) pen.arrow([-w / 2, middle], [-w / 2 + 42, middle], { color, width: 6 });
        if (line.icon) pen.icon(line.icon, -w / 2 + side - 34, middle, 50);
        pen.block(line.label, { x: -w / 2 + side, y: y + 16, w: w - side, h: high + 1 }, style);
      } });
    }
    return parts;
  };

  const all = slips.map(partsOf);
  const high = (parts: Part[]) => parts.reduce((sum, part) => sum + part.high, 0) + 12;
  const most = box.h - HOUSE + SLOT - 8;
  const k = Math.min(1, most / Math.max(...all.map(high)));
  // paper and printers stand in the middle together
  const slot = box.y + 8 + (most + Math.max(...all.map(high)) * k) / 2;
  const left = box.x + (box.w - across * W - gap * (across - 1)) / 2 + W / 2;
  for (let place = 0; place < across; place++) {
    const x = left + place * (W + gap);
    const here = slips.filter((_, i) => i % across === place);
    const busy = here.some((slip) => partsOf(slip).some(({ out }) => out > 0.001 && out < 0.999));
    pen.layer = `printer ${place + 1}`;
    pen.put(x, slot, scene.index ? pen.enter(scene.start + 0.1 + place * 0.12) : {}, () => {
      const y = slot - SLOT;
      pen.box({ x: x - W / 2 + 8, y: y + 14, w: W, h: HOUSE }, 26, "rgba(8,12,16,0.28)");
      pen.box({ x: x - W / 2, y, w: W, h: HOUSE }, 24, pen.fade([0, y], [0, y + HOUSE], ["#56636A", "#2B353B", "#1C2429"]), "#0F1518", 4);
      pen.box({ x: x - W / 2 + 22, y: y + 11, w: W - 44, h: 21 }, 10, "#0A0E11");
      for (let i = 0; i < 7; i++) pen.box({ x: x - W / 2 + 40 + i * 19, y: y + 52, w: 8, h: 20 }, 4, "#12181C");
      pen.disc(x + W / 2 - 46, y + 62, 10, { fill: busy ? look.mark : "#0F1518", stroke: "#7D8A90", width: 3 });
    });
    here.forEach((slip, i) => {
      const parts = all[slips.indexOf(slip)];
      const fed = parts.reduce((sum, part) => sum + part.high * part.out, 0);
      const next = here[i + 1];
      const torn = next ? pen.p(next.cue - 0.42, 0.42, falls) : 0;
      if (fed < 1 || torn >= 1) return;
      pen.layer = `slip ${slips.indexOf(slip) + 1}`;
      const whole = () => pen.place(x, slot - 170 * torn, () => {
        const teeth = Math.round(paper / 18);
        const edge = (y: number, up: number): Point[] => Array.from({ length: teeth * 2 + 1 }, (_, n) => [-paper / 2 + (n * paper) / teeth / 2, y - (n % 2 ? up : 0)]);
        const shape = [...edge(-fed, 11), ...edge(10, 9).reverse()];
        pen.shape(shape.map(([px, py]) => [px + 9, py + 10]), "rgba(8,12,16,0.2)");
        pen.shape(shape, pen.fade([0, -fed], [0, 0], [PAPER, PAPER, "#F1ECD9"]));
        pen.line([[-paper / 2, -fed], [-paper / 2, 10]], { color: "#D8D3BF", width: 2 });
        pen.line([[paper / 2, -fed], [paper / 2, 10]], { color: "#D8D3BF", width: 2 });
        let y = -fed;
        for (const { high, draw } of parts) {
          // what is still inside the printer cannot be read
          if (draw && y < 0) y + high * 0.8 > 2 ? hidden(() => draw(y)) : draw(y);
          y += high;
        }
      }, { scale: k, angle: 0.05 * torn, alpha: 1 - torn });
      if (torn) whole();
      else pen.clip({ x: x - W / 2, y: box.y - 60, w: W, h: slot - box.y + 60 }, whole);
    });
  }

  /** Draws something that does not count as being on screen yet. */
  function hidden(draw: () => void): void {
    const count = pen.drawn.length;
    draw();
    pen.drawn.length = count;
  }
}
