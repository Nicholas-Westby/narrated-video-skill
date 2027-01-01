// A repeat printed once on a small square, even when it fills a wall of tiny tiles.
// Coordinates run from -50 to +50. A motif at a corner meets its other three quarters next door.
import { type Ctx, createSurface, mix, shapeOf } from "./canvas.ts";
import type { Frame } from "./patterns.ts";

const { PI, cos, sin } = Math;
const turn = 2 * PI;
const corners = [[-50, -50], [-50, 50], [50, 50], [50, -50]];
type Tile = Pick<Frame, "g" | "main" | "dark" | "light" | "accent" | "roll">;

function around(g: Ctx, n: number, draw: (i: number) => void): void {
  g.save();
  for (let i = 0; i < n; i++) {
    draw(i);
    g.rotate(turn / n);
  }
  g.restore();
}

function path(g: Ctx, d: string, color: string, stroke?: string, width = 1): void {
  const shape = shapeOf(d);
  g.fillStyle = color;
  g.fill(shape);
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = width;
    g.stroke(shape);
  }
}

function disc(g: Ctx, x: number, y: number, r: number, color: string, edge?: string, width = 1): void {
  g.beginPath();
  g.arc(x, y, r, 0, turn);
  g.fillStyle = color;
  g.fill();
  if (edge) {
    g.lineWidth = width;
    g.strokeStyle = edge;
    g.stroke();
  }
}

function deco({ g, dark, main, accent, light }: Tile): void {
  const gold = mix(light, accent, 0.3);
  for (const [x, y] of [...corners, [0, 0]]) {
    g.save();
    g.translate(x, y);
    path(g, "M0 -48L45 -3 0 46 -45 -3Z", dark, accent, 1.4);
    for (const side of [1, -1]) {
      g.scale(side, 1);
      path(g, "M0 44L9 -35 20 -24 31 -13 42 -2Z", main, gold, 1.2);
      path(g, "M0 44L14 -30 20 -24ZM0 44L27 -17 33 -11Z", accent);
      path(g, "M0 36L0 -41 6 -35Z", light);
    }
    path(g, "M0 41L-4 19 0 8 4 19Z", dark, gold);
    g.restore();
  }
}

function batik({ g, dark, main, accent, light, roll }: Tile): void {
  for (const [x, y] of [...corners, [0, 0]]) {
    g.save();
    g.translate(x, y);
    around(g, 6, (i) => {
      const tint = i % 2 ? main : accent;
      path(g, "M0 -3C-20 -20 -5 -25 0 -34C4 -23 20 -17 0 -3", tint, light, 1.3);
      path(g, "M0 -8Q-9 -18 0 -23Q9 -17 0 -8", dark);
      for (const side of [-1, 1]) for (let j = 0; j < 5; j++) disc(g, side * (1 + 6 * sin(j * 0.7)), -9 - j * 4, 1 + 0.45 * roll(), light);
      disc(g, 0, -17, 1.7, light);
      g.rotate(PI / 6);
      for (let j = 0; j < 7; j++) disc(g, 0, -12 - 4.4 * j, j === 6 ? 2.6 : 1.5, j % 2 ? accent : light);
      g.rotate(-PI / 6);
    });
    disc(g, 0, 0, 6, accent, light, 1.4);
    disc(g, 0, 0, 2, dark);
    g.restore();
  }
}

function rosettes({ g, dark, main, accent, light }: Tile): void {
  around(g, 4, () => {
    path(g, "M0 0L20.71 -50 50 -50 50 -20.71Z", main, light, 1.4);
    path(g, "M25 -25L35.35 -50 50 -35.35Z", dark, light, 1.4);
    path(g, "M0 -21L-14.65 -35.35 0 -50 14.65 -35.35Z", accent, light, 1.4);
  });
  for (const [x, y] of [...corners, [0, 0]]) {
    g.save();
    g.translate(x, y);
    around(g, 8, (i) => {
      path(g, "M0 0L-10 -24 0 -34 10 -24Z", i % 2 ? main : dark, light, 1.3);
      path(g, "M0 -5L-5 -19 0 -26 5 -19Z", light);
    });
    disc(g, 0, 0, 7, accent, light, 1.5);
    g.restore();
  }
}

function glass({ g, dark, main, accent, light }: Tile): void {
  const tint = mix(main, light, 0.46);
  for (const [x, y] of corners) {
    disc(g, x, y, 36, main, dark, 2);
    disc(g, x, y, 27, tint, dark, 2);
    disc(g, x, y, 18, accent, dark, 2);
    disc(g, x, y, 10, light, dark, 2);
  }
  disc(g, 0, 0, 49, accent, dark, 2);
  disc(g, 0, 0, 45, main, dark, 2);
  around(g, 12, (i) => {
    path(g, "M0 -4Q-20 -29 0 -45Q20 -29 0 -4", i % 2 ? tint : light, dark, 1.8);
    disc(g, 0, -31, 5.8, i % 2 ? light : accent, dark, 1.3);
    path(g, "M0 -13L-4 -19 0 -24 4 -19Z", main, dark);
  });
  disc(g, 0, 0, 12, accent, dark, 2);
  disc(g, 0, 0, 7.5, light, dark, 2);
}

function brocade({ g, dark, main, accent, light }: Tile): void {
  for (const [x, y] of [...corners, [0, 0]]) {
    g.save();
    g.translate(x, y);
    for (const side of [1, -1]) {
      g.scale(side, 1);
      path(g, "M0 -48C9 -31 31 -24 30 -6C28 20 9 18 0 47C1 20 22 10 19 -3C19 -18 7 -21 0 -48", main, accent, 1.3);
      path(g, "M0 23C18 5 20 -8 8 -14C1 -13 6 7 12 -2C13 8 4 10 0 23", accent, light, 0.7);
      path(g, "M0 46C13 15 24 27 21 12Q27 15 24 21Q35 17 41 5C39 25 15 23 0 46", accent);
      path(g, "M0 -23C11 -8 0 -4 0 8", light);
      for (let j = 0; j < 8; j++) disc(g, 22 * sin(j * PI / 10), -35 + j * 5.7, 1.1, light);
    }
    path(g, "M0 -23Q8 -11 0 -3Q-8 -11 0 -23", dark, accent);
    g.restore();
  }
}

function waves({ g, dark, main, light, accent }: Tile): void {
  // Each wave begins where the last one breaks, and its water goes down to behind the next row: there is sea everywhere.
  for (let j = -2; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    g.save();
    g.translate(i * 100 + (j & 1) * 50, j * 50);
    path(g, "M-96 45C-50 62 -24 -38 27 -32C45 -28 45 -9 29 -7C38 -28 -16 -4 5 45V100H-96Z", j % 2 ? mix(dark, main, 0.4) : main);
    g.strokeStyle = light;
    g.lineWidth = 1.6;
    g.stroke(shapeOf("M-95 45C-50 62 -24 -38 27 -32C45 -28 45 -9 29 -7"));
    for (let k = 0; k < 5; k++) {
      g.strokeStyle = k % 2 ? accent : light;
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(-58 + k * 7.5, 40 - k * 1.5); // behind the crest in front
      g.bezierCurveTo(-38 + k * 5.5, 20 - k * 1.5, -20 + k * 1.5, -26 + k * 4, 17, -27 + k * 3);
      g.stroke();
    }
    path(g, "M-4 -18Q11 -43 32 -34Q45 -28 41 -16Q39 -23 34 -22Q36 -16 29 -13Q32 -21 25 -23Q26 -14 19 -13C24 -28 8 -24 -4 -18", light);
    for (const [x, y, r] of [[1, -32, 2.3], [6, -36, 1.4], [28, -6, 2.1], [35, -9, 1.4]]) disc(g, x, y, r, light);
    g.restore();
  }
}

function scales({ g, dark, main, accent, light }: Tile): void {
  for (let j = -1; j <= 4; j++) for (let i = -2; i < 2; i++) {
    g.save();
    g.translate(i * 50 + (j & 1) * 25, 25 - j * 25);
    const grad = g.createLinearGradient(0, -12, 0, 30);
    grad.addColorStop(0, dark);
    grad.addColorStop(0.68, main);
    grad.addColorStop(1, accent);
    g.fillStyle = grad;
    const shell = shapeOf("M-25 0Q-25 25 0 34Q25 25 25 0V-25H-25Z");
    g.fill(shell);
    g.strokeStyle = dark;
    g.lineWidth = 1.6;
    g.stroke(shell);
    path(g, "M-20 6Q-16 24 0 29Q-12 20 -20 6", light);
    disc(g, 0, 22, 1.8, light);
    g.restore();
  }
}

function trellis({ g, dark, main, light, accent }: Tile): void {
  for (const [x, y] of [...corners, [0, 0]]) {
    g.save();
    g.translate(x, y);
    around(g, 4, () => {
      path(g, "M0 0L47 -47C18 -53 23 -22 0 0", main, dark);
      path(g, "M0 0L47 -47C53 -18 22 -23 0 0", accent, dark);
      path(g, "M0 0L0 -48Q-14 -29 0 0Q14 -29 0 -48", main, dark);
      g.strokeStyle = light;
      g.lineWidth = 1;
      g.stroke(shapeOf("M0 -41V0L42 -42"));
    });
    disc(g, 0, 0, 6, light, dark);
    g.restore();
  }
}

function print(tile: (t: Tile) => void): (p: Frame) => void {
  return (p) => {
    const { g, w, h, dark, phase, unit, detail } = p;
    const width = unit / (2.8 + 0.8 * detail);
    const n = Math.min(768, Math.max(64, Math.ceil(width)));
    const paper = createSurface(n, n);
    const t = paper.getContext("2d");
    t.fillStyle = dark;
    t.fillRect(0, 0, n, n);
    t.translate(n / 2, n / 2);
    t.scale(n / 100, n / 100);
    tile({ ...p, g: t });
    g.translate(w / 2, h / 2);
    g.rotate(phase);
    const cols = Math.ceil((absSize(w, h, phase) / width + 1) / 2);
    const rows = Math.ceil((absSize(h, w, phase) / width + 1) / 2);
    g.fillStyle = dark;
    g.fillRect(-cols * width, -rows * width, 2 * cols * width, 2 * rows * width);
    for (let j = -rows; j <= rows; j++) for (let i = -cols; i <= cols; i++) {
      g.drawImage(paper as unknown as CanvasImageSource, (i - 0.5) * width, (j - 0.5) * width, width + 0.6, width + 0.6);
    }
  };
}

const absSize = (w: number, h: number, a: number) => Math.abs(w * cos(a)) + Math.abs(h * sin(a));

export const ornaments = {
  deco: print(deco), batik: print(batik), rosettes: print(rosettes), "stained-glass": print(glass),
  brocade: print(brocade), waves: print(waves), scales: print(scales), trellis: print(trellis),
};
