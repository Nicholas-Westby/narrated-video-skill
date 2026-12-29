// The name of a place across the whole picture, as television writes it over the first look at it: its letters close up while they come.
import { linear } from "../clock.ts";
import type { BlockStyle, Pen } from "../pen.ts";
import { placesOf } from "../styles.ts";
import type { Scene } from "../types.ts";
import { upright } from "./common.ts";

/** From where to where there is room for the name, above and below everybody who is on the postcard. */
export interface Free { above: [top: number, bottom: number]; below: [top: number, bottom: number] }

/** The name of the place in the letters of a postcard, as large as they fit into a height. */
function set(pen: Pen, scene: Scene, h: number) {
  const { W, look } = pen;
  const long = scene.title.length > 26;
  const tall = upright(pen);
  const style: BlockStyle = { size: tall ? 150 : 176, min: 44, lines: tall ? 3 : long ? 2 : 1, lh: 1.1, weight: Math.max(700, look.headWeight), family: look.head, color: "#FFFFFF", align: "center", apart: long ? 0.02 : 0.1 };
  return { style, tall, ...pen.fit(long ? scene.title : scene.title.toUpperCase(), { w: W * 0.88, h }, style) };
}

/** What makes a place dark enough for white letters, as red, green and blue: by day the sky's own colour, only deeper. */
function shadeOf({ opts, light }: Scene): string {
  const sky = light ? undefined : placesOf(opts.bg)[0]?.sky[0];
  if (!sky) return "6,10,20";
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(sky.slice(i, i + 2), 16) / 255);
  const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)];
  const [strong, middle] = [Math.min(0.62, 0.15 + (most - least) / Math.max(0.05, 1 - Math.abs(most + least - 1))), 0.24];
  // the same hue at another strength
  return [r, g, b].map((x) => Math.round(255 * (middle + (((x - least) / (most - least || 1)) * 2 - 1) * strong * middle))).join();
}

/** `free`: left out where nobody is on it. */
export function lettering(pen: Pen, scene: Scene, free?: Free): void {
  const { g, W, H } = pen;
  if (!scene.title) return;
  const own = scene.sub ? (upright(pen) ? 104 : 84) : 0;
  const tries = free && (["below", "above"] as const).map((where) => ({ where, y: free[where][0], room: free[where][1] - free[where][0], ...set(pen, scene, Math.max(60, free[where][1] - free[where][0] - own)) }));
  // on the ground, as long as that is large enough to be the name of a place
  const best = tries && (tries[0].size >= 84 && !tries[0].cut ? tries[0] : tries.reduce((a, b) => (b.size > a.size ? b : a)));
  const { style, tall, lines, size, height, cut } = best ?? set(pen, scene, upright(pen) ? 480 : 380);
  const top = best ? best.y + Math.max(0, best.room - height - own) / 2 : H * (tall ? 0.7 : scene.sub ? 0.77 : 0.82) - height;
  const bottom = top + height;
  const [near, a, then] = [pen.p(scene.start + 0.15, 1.5), pen.p(scene.start + 0.15, 0.6, linear), pen.p(scene.start + 0.7, 0.6)];
  // words are read on any place: a sky stays dark until below them
  const high = best?.where === "above";
  const [from, to] = high ? [0, (bottom + own) / 0.75] : [top - size * 0.9, H];
  const shade = high ? shadeOf(scene) : "6,10,20";
  const [dark, clear] = [`rgba(${shade},${(!high ? 0.62 : scene.light ? 0.42 : 0.8) * a})`, `rgba(${shade},0)`];
  g.save();
  g.fillStyle = pen.fade([0, from], [0, to], high ? [dark, dark, dark, dark, clear] : [clear, dark]);
  g.fillRect(0, from, W, to - from);
  [g.shadowColor, g.shadowBlur] = ["rgba(0,0,0,0.45)", 26 * pen.S];
  pen.layer = "title";
  pen.put(0, 0, { a }, () => {
    for (const [i, line] of lines.entries()) {
      const room = (W * 0.97 - pen.width(line, { ...style, size, apart: 0 })) / size / Math.max(1, [...line].length - 1);
      pen.text(line, W / 2, top + (i + 0.5) * size * 1.1, { ...style, size, apart: Math.min(room, style.apart! + 0.2 * (1 - near)) }, cut);
    }
  });
  g.restore();
  if (!scene.sub) return;
  const half = W * 0.09 * then;
  pen.box({ x: W / 2 - half, y: bottom + 6, w: half * 2, h: 4 }, 0, "rgba(255,255,255,0.85)");
  pen.put(0, 0, { a: then }, () => pen.block(scene.sub, { x: W * 0.08, y: bottom + 24, w: W * 0.84, h: own - 24 }, { size: tall ? 56 : 50, min: 30, weight: 600, lines: tall && own > 130 ? 2 : 1, align: "center", color: "#FFFFFF" }));
}
