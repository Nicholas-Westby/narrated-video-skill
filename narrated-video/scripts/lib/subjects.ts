// Six original transparent cutouts per sheet. The gutters differ a little from a square grid.
import { join } from "node:path";
import { type Ctx, type Picture } from "./canvas.ts";
import { SKILL } from "./paths.ts";

export const subjectGroups: Record<string, string[]> = {
  actors: ["film-spy", "film-detective", "film-star", "film-professor", "film-astronaut", "film-sailor"],
  specimens: ["photo-apple", "photo-shell", "photo-clock", "photo-butterfly", "photo-lotus", "photo-fox"],
  painted: ["painted-wind", "painted-poet", "painted-wolf", "painted-tree", "painted-dancer", "painted-boat"],
  fantastic: ["film-airship", "film-aeronaut", "film-elephant", "film-pegasus", "film-griffin", "film-dragon"],
};

const regions: Record<string, number[][]> = {
  actors: [[0, 512, 1024, 1536], [0, 512, 1024, 1536], [510, 510, 510]],
  specimens: [[0, 512, 1024, 1536], [0, 506, 1024, 1536], [504, 504, 504]],
  painted: [[0, 512, 1024, 1536], [0, 498, 1000, 1536], [507, 507, 507]],
  fantastic: [[0, 536, 996, 1536], [0, 514, 1030, 1536], [474, 518, 474]],
};
/** Where an added face goes, in hundredths, and how wide it is: over the eyes that are there, or on the largest calm surface. */
const faces: Record<string, [x: number, y: number, width: number]> = {
  "film-spy": [41, 36, 44], "film-detective": [51, 39, 44], "film-star": [51, 32, 46], "film-professor": [57, 34, 44], "film-astronaut": [55, 29, 46], "film-sailor": [64, 32, 40],
  "photo-apple": [49, 58, 50], "photo-shell": [65, 70, 32], "photo-clock": [50, 55, 44], "photo-butterfly": [50, 46, 40], "photo-lotus": [52, 60, 36], "photo-fox": [66, 24, 24],
  "painted-wind": [51, 7, 11], "painted-poet": [51, 16, 20], "painted-wolf": [75, 14, 14], "painted-tree": [48, 20, 32], "painted-dancer": [48, 14, 13], "painted-boat": [48, 62, 24],
  "film-airship": [46, 37, 32], "film-aeronaut": [52, 12, 11], "film-elephant": [24, 36, 20], "film-pegasus": [68, 26, 13], "film-griffin": [21, 18, 17], "film-dragon": [33, 24, 18],
};
const tiles = new Map(Object.entries(subjectGroups).flatMap(([group, names]) =>
  names.map((name, i) => [name, { group, file: join(SKILL, "subjects", group + ".webp"), col: i % 3, row: Math.floor(i / 3) }] as const)));

export const atlasOf = (name: string) => tiles.get(name)?.file;
/** Where a hat on somebody who is cut out ends, above the eyes, and how wide it is. */
export function headIn(name: string): [x: number, y: number, wide: number] {
  const [x, y, width] = faces[name];
  return [x, y - width * 0.34, width * 1.2];
}

/** Draws a cutout, and returns the place for a face on it. */
export function drawSubject(g: Ctx, name: string, sheet: Picture): [x: number, y: number, width: number] {
  const { group, row, col } = tiles.get(name)!;
  const edges = regions[group];
  const x = edges[row][col], y = row ? edges[2][col] : 0;
  const w = edges[row][col + 1] - x, h = (row ? 1024 : edges[2][col]) - y;
  const k = 100 / Math.max(w, h);
  g.save();
  if (group === "actors") {
    // a portrait ends in a round edge, not in the straight one that it has on its sheet
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(100, 0);
    g.lineTo(100, 62);
    g.bezierCurveTo(98, 88, 78, 97.5, 50, 97.5);
    g.bezierCurveTo(22, 97.5, 2, 88, 0, 62);
    g.closePath();
    g.clip();
  }
  g.drawImage(sheet, x, y, w, h, (100 - w * k) / 2, (100 - h * k) / 2, w * k, h * k);
  g.restore();
  return faces[name];
}
