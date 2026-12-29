// A split screen, as in {split Cook, Guest}: some of those who are in a scene beside each other, each seen by a camera of its own.
import { type Aim, held } from "./camera.ts";
import type { Pen, Point } from "./pen.ts";
import { floorOf } from "./scenes/common.ts";
import type { Rect } from "./types.ts";

/** The parts of the picture for two to four of them: side by side, and in an upright film one above the other. */
export function panelsOf({ W, H }: Pick<Pen, "W" | "H">, count: number): Rect[] {
  const [columns, rows] = count === 4 ? [2, 2] : W >= H ? [count, 1] : [1, count];
  return Array.from({ length: count }, (_, i) => ({ x: ((i % columns) * W) / columns, y: (Math.floor(i / columns) * H) / rows, w: W / columns, h: H / rows }));
}

/** What is free of captions in a part. */
export const freeIn = (pen: Pick<Pen, "W" | "H">, r: Rect): Rect => ({ ...r, h: Math.min(r.y + r.h, Math.max(r.y + r.h * 0.6, floorOf(pen) - 20)) - r.y });

/** How the camera of a part sees `box`: large, in the middle, and without anything from beyond the edge of the place. */
export function panelAim(pen: Pick<Pen, "W" | "H">, box: Rect, r: Rect): Aim {
  const free = freeIn(pen, r);
  const k = Math.max(1, r.w / pen.W, r.h / pen.H, Math.min(3, (free.w * 0.72) / box.w, (free.h * 0.7) / box.h));
  const s: Point = [free.x + free.w / 2, free.y + free.h * 0.47];
  return held({ c: [box.x + box.w / 2, box.y + box.h / 2], s, k }, pen, undefined, r);
}
