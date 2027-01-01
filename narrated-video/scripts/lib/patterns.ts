// Each design fills a rectangle, from the face of a small object to an entire sky.
// Measures are fractions of its shorter side, so circles stay round in upright films too.
import { type Ctx, createSurface, mix } from "./canvas.ts";
import { lots } from "./scenes/common.ts";
import { ornaments } from "./ornaments.ts";
import type { Swatches } from "./swatches.ts";

export interface Frame extends Pick<Swatches, "dark" | "main" | "accent" | "light"> {
  g: Ctx; w: number; h: number; unit: number;
  seed: number; phase: number; detail: number; roll: () => number;
}

const { PI, cos, sin, sqrt, abs, floor, exp } = Math;
const turn = PI * 2;
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const solid = ({ g, w, h }: Frame, fill: string | CanvasGradient) => {
  g.fillStyle = fill;
  g.fillRect(0, 0, w, h);
};
const wash = (p: Frame, ...colors: string[]) => {
  const sky = p.g.createLinearGradient(0, 0, 0, p.h);
  colors.forEach((color, i) => sky.addColorStop(i / (colors.length - 1), color));
  solid(p, sky);
};
const dot = (g: Ctx, x: number, y: number, r: number, color: string | CanvasGradient) => {
  g.beginPath();
  g.arc(x, y, r, 0, turn);
  g.fillStyle = color;
  g.fill();
};
const glow = (g: Ctx, x: number, y: number, r: number, color: string) => {
  const halo = g.createRadialGradient(x, y, 0, x, y, r);
  halo.addColorStop(0, color);
  halo.addColorStop(1, color + "00");
  dot(g, x, y, r, halo);
};

/** A field of smoothly varying numbers, 0 to 1, down to the finest scale wanted here. */
function breeze({ seed, detail }: Frame) {
  const roll = lots(seed);
  const values = Float32Array.from({ length: 65536 }, roll);
  return (x: number, y: number, octaves = 4 + detail) => {
    let sum = 0;
    for (let k = 0, a = 0.5; k < octaves; k++, x *= 2.07, y *= 2.07, a /= 2) {
      const [i, j] = [floor(x), floor(y)];
      const [dx, dy] = [x - i, y - j];
      const u = dx * dx * (3 - 2 * dx);
      const v = dy * dy * (3 - 2 * dy);
      const at = i + j * 257;
      const top = lerp(values[at & 65535], values[(at + 1) & 65535], u);
      const foot = lerp(values[(at + 257) & 65535], values[(at + 258) & 65535], u);
      sum += (lerp(top, foot, v) - 0.5) * a;
    }
    return sum + 0.5;
  };
}

/** Sample a scalar field into a fixed colour ramp. Bound the work even for very large frames.
 *  putImageData ignores transforms and clips, so do it on a surface of its own. */
function field({ g, w, h, detail, unit }: Frame, colors: string[], value: (x: number, y: number) => number): void {
  const ramp = new Uint8ClampedArray(3 * 256);
  for (let i = 0; i < 256; i++) {
    const at = (i / 255) * (colors.length - 1);
    const j = Math.min(colors.length - 2, floor(at));
    const color = mix(colors[j], colors[j + 1], at - j);
    for (let k = 0; k < 3; k++) ramp[3 * i + k] = parseInt(color.slice(1 + 2 * k, 3 + 2 * k), 16);
  }
  const ratio = Math.min(1, (930 + 380 * detail) / sqrt(w * h));
  const [W, H] = [Math.ceil(w * ratio), Math.ceil(h * ratio)];
  const texture = createSurface(W, H);
  const tile = texture.getContext("2d");
  const pixels = tile.createImageData(W, H);
  const data = pixels.data;
  for (let j = 0, at = 0; j < H; j++) {
    const y = ((j + 0.5) / H - 0.5) * h / unit;
    for (let i = 0; i < W; i++) {
      const x = ((i + 0.5) / W - 0.5) * w / unit;
      const index = 3 * Math.round(255 * clamp(value(x, y)));
      data[at++] = ramp[index];
      data[at++] = ramp[index + 1];
      data[at++] = ramp[index + 2];
      data[at++] = 255;
    }
  }
  tile.putImageData(pixels, 0, 0);
  g.drawImage(texture as unknown as CanvasImageSource, 0, 0, w, h);
}

function stars({ g, w, h, unit, roll, light, accent, detail }: Frame, density: number): void {
  const count = Math.min(8000, density * (w * h / unit ** 2) * (1 + detail / 2));
  for (let i = 0; i < count; i++) {
    const [x, y] = [roll() * w, roll() * h];
    const r = (0.0004 + 0.0028 * roll() ** 5) * unit;
    if (r > unit * 0.0027) glow(g, x, y, r * 4, accent);
    dot(g, x, y, r, light);
  }
}

function nebula(p: Frame): void {
  const { dark, main, accent, light, phase } = p;
  const n = breeze(p);
  field(p, [dark, dark, main, accent, light], (x, y) => {
    const cloud = n(6 * x + cos(phase), 6 * y + sin(phase), 6);
    const distance = abs(y + 0.42 * x + 0.65 * (cloud - 0.5));
    return (0.21 + 0.74 * cloud + 0.28 * n(23 * x, 23 * y)) * exp(-4.1 * distance);
  });
  stars(p, 620);
}

function aurora(p: Frame): void {
  const { dark, main, accent, light, phase, unit, h } = p;
  const n = breeze(p);
  const colors = [dark, mix(dark, main, 0.5), main, accent, light];
  field(p, colors, (x, y) => {
    const u = x + 0.18 * y;
    const edge = 0.14 * sin(7 * u + phase) + 0.22 * (n(u * 7, 2) - 0.5) + 0.03 * sin(19 * u);
    const v = y - edge;
    const curtain = exp(-abs(v) * (v > 0 ? 32 : 5)) * (0.28 + n(u * 91, u * 3, 3));
    return 0.16 + y * 0.18 * unit / h + curtain + 0.24 * exp(-abs(v - 0.14 * sin(11 * u)) * 30);
  });
  stars(p, 225);
}

/** Short brush strokes trace a curling current. In the night sky the same motion circles the stars. */
function paint(p: Frame, sky: boolean): void {
  const { g, w, h, dark, main, accent, light, phase, unit, detail, roll } = p;
  wash(p, dark, main, sky ? dark : accent);
  const size = Math.min(unit, 1.5 * Math.min(w, h));
  const count = Math.min(24000, (w * h / size ** 2) * (sky ? 4700 : 1450) * (1 + detail / 2));
  const colors = [dark, mix(dark, main, 0.58), main, mix(main, light, 0.38), sky ? light : accent];
  const cx = (0.44 + 0.13 * sin(phase)) * w;
  const cy = (0.43 + 0.07 * cos(phase)) * h;
  for (let i = 0; i < count; i++) {
    const x = roll() * w;
    const y = roll() * h;
    const [dx, dy] = [(x - cx) / size, (y - cy) / size];
    const r = sqrt(dx * dx + dy * dy);
    const a = Math.atan2(dy, dx);
    const spiral = r + a / (5 * turn);
    const curl = clamp((0.43 - r) * 7);
    const flow = 0.51 * sin(11 * dx + phase) + 0.26 * sin(9 * dy);
    // Ellipses look the same after half a turn. Take the short way round when the wind changes.
    const angle = flow + Math.atan(Math.tan(a + PI / 2 + 0.13 - flow)) * curl + (roll() - 0.5) * 0.27;
    const tone = lerp(sin(27 * dy + 1.7 * cos(11 * dx + phase)), cos(spiral * turn * 5 + phase), curl);
    const thick = size * (0.002 + 0.009 * roll()) * (sky ? 1 : 3);
    const long = size * (0.012 + 0.067 * roll()) * (sky ? 1 : 2.8);
    g.globalAlpha = 0.42 + 0.46 * roll();
    g.fillStyle = colors[Math.round(4 * clamp(0.41 + tone * 0.25 + (roll() - 0.5) * 0.52))];
    g.beginPath();
    g.ellipse(x, y, long / 2, thick / 2, angle, 0, turn);
    g.fill();
  }
  g.globalAlpha = 1;
  if (!sky) return;
  stars(p, 83);
  // Staggered rows keep the bright stars apart.
  const step = 0.33 * size;
  for (let j = 0; j < h / step; j++) for (let i = 0; i < w / step; i++) {
    const x = (i + 0.2 + (j % 2) * 0.36 + roll() * 0.3) * step;
    const y = (j + 0.25 + roll() * 0.45) * step;
    if (Math.hypot(x - cx, y - cy) < 0.21 * size) continue;
    const r = (0.007 + 0.023 * roll()) * size;
    glow(g, x, y, r * 3.3, accent);
    for (let k = 0; k < 22; k++) {
      const a = k * turn / 11 + phase;
      g.beginPath();
      g.arc(x, y, r * (1.4 + floor(k / 11) * 0.76), a, a + 0.2 + roll() * 0.34);
      g.lineWidth = r * 0.17;
      g.strokeStyle = k % 3 ? accent : light;
      g.stroke();
    }
    dot(g, x, y, r, accent);
    dot(g, x, y, r * 0.65, light);
  }
}

function hills(p: Frame, mist: boolean): void {
  const { g, w, h, main, dark, accent, light, unit, phase, detail } = p;
  const n = breeze(p);
  wash(p, main, mist ? light : accent, light);
  const x = w * (0.7 + 0.08 * sin(phase));
  const y = h * (0.46 - 0.1 * cos(phase));
  const r = Math.min(0.12 * unit, h * 0.21);
  glow(g, x, y, r * 2.5, light);
  dot(g, x, y, r, light);
  const layers = 6 + detail;
  for (let i = 0; i < layers; i++) {
    const t = i / (layers - 1);
    const level = h * lerp(0.45, 0.93, t);
    const color = mix(mist ? accent : main, dark, t);
    const line = g.createLinearGradient(0, level - h * 0.07, 0, level + h * 0.19);
    line.addColorStop(0, color);
    line.addColorStop(1, mix(color, light, (mist ? 0.92 : 0.28) * (1 - t)));
    g.fillStyle = line;
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= 640; x++) {
      const height = n(24 + (x / 640) * w * 4 / unit, 7 * i + 3.4, 7);
      g.lineTo(w * x / 640, level + h * (height - 0.5) * (mist ? 0.84 : 0.48));
    }
    g.lineTo(w, h);
    g.fill();
  }
}

function paper(p: Frame, cloth: boolean): void {
  const { g, dark, main, light, unit, roll, phase, w, h, detail } = p;
  const n = breeze(p);
  field(p, [dark, main, light], (x, y) => {
    const grain = roll() - 0.5;
    const yarn = cos(x * turn * 71 + phase) * cos(y * turn * 69);
    return 0.66 + 0.22 * grain + 0.48 * (n(10 * x, 10 * y) - 0.5) + (cloth ? 0.28 * yarn : 0);
  });
  // Strands and occasional darker fibres embedded in the pulp.
  g.globalAlpha = 0.25;
  for (const color of [dark, light]) {
    g.strokeStyle = color;
    g.lineWidth = unit * 0.0012;
    g.beginPath();
    for (let i = 0; i < 760 + detail * 340; i++) {
      const [x, y] = [roll() * w, roll() * h];
      const a = cloth ? (i % 2) * PI / 2 : turn * roll();
      const length = unit * (0.002 + roll() ** 3 * 0.032);
      g.moveTo(x, y);
      g.lineTo(x + cos(a) * length, y + sin(a) * length);
    }
    g.stroke();
  }
}

function wood(p: Frame): void {
  const { dark, main, accent, light, phase, roll } = p;
  const n = breeze(p);
  field(p, [dark, main, accent, light], (x, y) => {
    const bent = y + 0.28 * n(x * 2, y * 3) + 0.1 * n(x * 6, y * 18);
    const knot = sqrt(0.15 * (x - 0.24) ** 2 + 4 * bent ** 2);
    const stripe = cos(knot * 52 + phase);
    return 0.45 + 0.23 * stripe + 0.1 * cos(knot * 238) + 0.16 * roll() - 0.5 * exp(-9 * knot);
  });
}

function marble(p: Frame): void {
  const { dark, main, accent, light, phase } = p;
  const n = breeze(p);
  field(p, [dark, main, accent, light], (x, y) => {
    // All octaves of the noise meet at its origin, and draw a cross there. So stay away from it.
    const fold = n(4 * x + 9, 4 * y + 5, 7) + 0.2 * n(21 * y + 40, 21 * x + 60);
    const vein = sin(5 * x - 3 * y + 12 * fold + phase);
    return 0.72 + vein * 0.24 - 0.65 * exp(-abs(vein) * 9);
  });
}

function silk(p: Frame): void {
  const { dark, main, accent, light, phase, roll } = p;
  field(p, [dark, main, accent, light], (x, y) => {
    const fold = x + y * 0.56 + 0.16 * cos(4 * y + x + phase) + 0.06 * sin(7 * x - 2 * y);
    const slope = sin(fold * 34 + 2 * cos(8 * x)) + 0.32 * sin(fold * 71 + phase);
    const light = exp(-7 * (slope - 0.52) ** 2);
    return 0.31 + 0.2 * slope + 0.53 * light + 0.044 * (roll() - 0.5);
  });
}

function sand(p: Frame): void {
  const { dark, main, accent, light, phase, roll } = p;
  const n = breeze(p);
  field(p, [dark, main, accent, light], (x, y) => {
    const dune = n(x * 4, y * 5);
    const crest = cos(79 * y + 23 * x + 15 * dune + phase);
    return 0.46 + 0.5 * (dune - 0.5) + 0.11 * crest + 0.18 * crest ** 8 + 0.37 * (roll() - 0.5);
  });
}

function water(p: Frame): void {
  const { dark, main, accent, light, phase } = p;
  const n = breeze(p);
  field(p, [dark, main, accent, light], (x, y) => {
    // Intersecting crests concentrate the light into bright, broken lines.
    const warp = n(5 * x + cos(phase), 7 * y + sin(phase));
    const a = 36 * x + 9 * warp + 1.5 * sin(38 * y + phase);
    const b = 42 * y - 14 * warp + 0.9 * cos(22 * x);
    const crest = cos(a) + sin(b) + 0.46 * cos(1.6 * a - 0.7 * b);
    return 0.36 + 0.81 * (warp - 0.5) + 0.47 * exp(-abs(crest) * 4.4) + 0.06 * crest;
  });
}

function terrazzo(p: Frame): void {
  const { g, w, h, dark, main, accent, light, unit, detail, roll } = p;
  solid(p, light);
  const step = unit / (19 + detail * 5);
  const colors = [dark, mix(light, dark, 0.25), accent, main, mix(main, light, 0.53)];
  // A chipped stone offset within each cell.
  for (let i = 0; i < w / step + 1; i++) for (let j = 0; j < h / step + 1; j++) {
    const x = (i + roll() * 0.55) * step;
    const y = (j + roll() * 0.55) * step;
    const r = step * (0.06 + roll() ** 2 * 0.35);
    const sides = 3 + floor(5 * roll());
    const angle = turn * roll();
    g.fillStyle = colors[floor(roll() * colors.length)];
    g.beginPath();
    for (let k = 0; k < sides; k++) {
      const a = k * turn / sides + angle;
      const d = r * (0.5 + roll() * 0.5);
      g.lineTo(x + d * cos(a), y + d * sin(a));
    }
    g.fill();
  }
}

/** Tiles run through the centre; a turn of the repeat leaves no gaps at the corners. */
function repeat(p: Frame, wide: number, high: number, tile: (x: number, y: number, i: number, j: number) => void): void {
  const { g, w, h, unit, phase, detail } = p;
  const step = unit / (7 + detail * 2);
  const across = Math.ceil((abs(w * cos(phase)) + abs(h * sin(phase))) / (2 * wide * step)) + 1;
  const down = Math.ceil((abs(w * sin(phase)) + abs(h * cos(phase))) / (2 * high * step)) + 1;
  g.translate(w / 2, h / 2);
  g.rotate(phase);
  g.scale(step, step);
  for (let j = -down; j <= down; j++) for (let i = -across; i <= across; i++) tile(i * wide, j * high, i, j);
}

function checks(p: Frame, plaid: boolean): void {
  const { g, main, accent, dark, light } = p;
  solid(p, plaid ? main : light);
  repeat(p, 2, 2, (x, y) => {
    g.fillStyle = plaid ? dark : main;
    g.globalAlpha = plaid ? 0.54 : 1;
    g.fillRect(x, y, 1, plaid ? 2.02 : 1);
    if (!plaid) {
      g.fillRect(x + 1, y + 1, 1, 1);
      return;
    }
    g.fillRect(x, y, 2.02, 1);
    for (const [d, color] of [[0.23, main], [0.77, main], [1.4, accent], [1.6, light]] as const) {
      g.fillStyle = color;
      g.fillRect(x + d, y, 0.07, 2.02);
      g.fillRect(x, y + d, 2.02, 0.07);
    }
  });
}

function fans(p: Frame): void {
  const { g, main, accent, light, dark } = p;
  solid(p, dark);
  repeat(p, 1.6, 0.55, (x, y, i, j) => {
    x += (j & 1) * 0.8;
    for (let k = 0; k < 8; k++) {
      const ink = (i + 2 * j) % 5 === 0 ? accent : main;
      dot(g, x, y, 0.8 - 0.1 * k, k % 2 === 0 ? (k === 0 ? light : dark) : ink);
    }
  });
}

function cubes(p: Frame): void {
  const { g, dark, main, light } = p;
  const half = sqrt(3) / 2;
  solid(p, dark);
  repeat(p, 2 * half, 1.5, (x, y, _, j) => {
    x += (j & 1) * half;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x - half, y - 0.5);
    g.lineTo(x, y - 1);
    g.lineTo(x + half, y - 0.5);
    g.fillStyle = light;
    g.fill();
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + half, y - 0.5);
    g.lineTo(x + half, y + 0.5);
    g.lineTo(x, y + 1);
    g.fillStyle = main;
    g.fill();
  });
}

function weave(p: Frame): void {
  const { g, dark, main, accent, light } = p;
  solid(p, dark);
  repeat(p, 1, 1, (x, y, i, j) => {
    const over = (i + j) & 1;
    g.fillStyle = over ? main : accent;
    g.fillRect(x - (over ? 0 : 0.41), y - (over ? 0.41 : 0), over ? 1 : 1.82, over ? 1.82 : 1);
    g.fillStyle = light;
    g.fillRect(x + (over ? 0.22 : -0.41), y + (over ? -0.41 : 0.22), over ? 0.1 : 1.82, over ? 1.82 : 0.1);
  });
}

function tiles(p: Frame): void {
  const { g, dark, main, accent, light, roll } = p;
  solid(p, dark);
  repeat(p, 1, 1, (x, y, i, j) => {
    g.fillStyle = (i + j) & 1 ? dark : main;
    g.fillRect(x, y, 1, 1);
    const mirror = roll() < 0.5;
    g.beginPath();
    for (const k of [0, 1]) {
      const a = (k + (mirror ? 0.5 : 0)) * PI;
      const [cx, cy] = [x + (mirror ? 1 - k : k), y + k];
      g.moveTo(cx + 0.5 * cos(a), cy + 0.5 * sin(a));
      g.arc(cx, cy, 0.5, a, a + PI / 2);
    }
    for (const [color, width] of [[light, 0.29], [accent, 0.13]] as const) {
      g.lineWidth = width;
      g.strokeStyle = color;
      g.stroke();
    }
  });
}

function lines(p: Frame, kind: string): void {
  const { g, w, h, unit, phase, detail, main, accent, light } = p;
  solid(p, light);
  if (kind === "stripes" || kind === "grid") {
    const step = unit / (7 + detail * 2);
    const r = Math.hypot(w, h) / 2;
    g.translate(w / 2, h / 2);
    g.rotate(phase);
    g.fillStyle = main;
    for (let i = -Math.ceil(r / step); i <= r / step; i++) {
      g.fillRect(-r, i * step, r * 2, step * (kind === "grid" ? 0.04 : 0.5));
      if (kind === "grid") g.fillRect(i * step, -r, step * 0.04, r * 2);
    }
    return;
  }
  repeat(p, 1, 1, (x, y, i, j) => {
    if (kind === "dots") dot(g, x + (j & 1) * 0.5, y, 0.23, (i + j) % 4 ? main : accent);
    else {
      g.fillStyle = j % 3 ? main : accent;
      g.beginPath();
      for (const [dx, dy] of [[-0.02, 0], [0.5, 0.4], [1.02, 0], [1.02, 0.54], [0.5, 0.94], [-0.02, 0.54]]) g.lineTo(x + dx, y + dy);
      g.fill();
    }
  });
}

function burst(p: Frame): void {
  const { g, w, h, main, light, accent, phase, detail } = p;
  solid(p, light);
  g.translate(w / 2, h / 2);
  g.rotate(phase);
  const n = 24 + 8 * detail;
  const r = Math.hypot(w, h);
  for (let i = 0; i < n; i++) {
    const a = turn * i / n;
    const b = a + PI / n;
    g.fillStyle = i % 4 === 0 ? accent : main;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(r * cos(a), r * sin(a));
    g.lineTo(r * cos(b), r * sin(b));
    g.fill();
  }
}

function contours(p: Frame): void {
  const { dark, main, light, accent, phase } = p;
  const n = breeze(p);
  field(p, [dark, main, accent, light], (x, y) => {
    const h = n(2.4 * x + cos(phase), 2.4 * y + sin(phase));
    const line = abs(sin(h * 21 * PI));
    return 0.61 * exp(-20 * line * line) + 0.58 * h;
  });
}

function moire(p: Frame): void {
  const { dark, main, light, phase, detail } = p;
  const d = 0.12 * cos(phase);
  const b = 0.12 * sin(phase);
  const frequency = turn * (30 + detail * 10);
  field(p, [dark, main, light], (x, y) => {
    const left = sin(frequency * sqrt((x - d) ** 2 + (y - b) ** 2));
    const right = sin(frequency * sqrt((x + d) ** 2 + (y + b) ** 2));
    return 0.5 + 0.47 * left * right;
  });
}

function kaleidoscope(p: Frame): void {
  const { main, accent, light, dark, phase, detail, seed } = p;
  const petals = 6 + abs(seed) % 5;
  field(p, [dark, main, accent, light, main, dark], (x, y) => {
    const a = Math.atan2(y, x) * petals;
    const r = turn * sqrt(x * x + y * y) * (5 + detail);
    const ray = cos(a + phase);
    return 0.5 + 0.23 * sin(r - phase + 3 * ray) + 0.27 * cos(r * ray);
  });
}

/** Nodes of two standing waves on a square plate. For a non-square frame the mode repeats
 *  on the same scale in x and y. Sand collects where the two displacements cancel. */
function chladni(p: Frame): void {
  const { dark, main, accent, light, seed, phase, roll, detail } = p;
  const m = 1 + abs(seed) % 4;
  const n = m + 2 + floor(abs(seed) / 4) % 5;
  const a = cos(phase + PI / 4);
  const b = sin(phase + PI / 4);
  const spread = 0.08 - detail * 0.02;
  field(p, [dark, mix(dark, main, 0.7), main, accent, light], (x, y) => {
    const u = PI * (x + 0.5);
    const v = PI * (y + 0.5);
    const height = a * cos(m * u) * cos(n * v) - b * cos(n * u) * cos(m * v);
    return 0.08 * roll() + exp(-abs(height) / spread) * (0.65 + 0.68 * roll());
  });
}

function spirograph(p: Frame): void {
  const { g, w, h, unit, dark, main, accent, light, phase, seed, detail } = p;
  solid(p, dark);
  g.translate(w / 2, h / 2);
  const count = 15 + detail * 8;
  const k = 13 + 2 * (abs(seed) % 11);
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    g.strokeStyle = t < 0.6 ? mix(main, accent, t / 0.6) : mix(accent, light, (t - 0.6) / 0.4);
    g.lineWidth = unit * 0.0024;
    g.beginPath();
    const r = 0.11 + 0.095 * t;
    for (let j = 0; j <= 2100; j++) {
      const a = turn * j / 2100;
      const b = k * a + phase + 0.94 * t;
      g.lineTo(unit * (0.27 * cos(a) + r * cos(b)), unit * (0.27 * sin(a) - r * sin(b)));
    }
    g.stroke();
  }
}

/** Escape time under z ↦ z² + c. For Julia each point is z; for Mandelbrot each point is c. */
function orbit(p: Frame, julia: boolean): void {
  const { dark, main, accent, light, phase, detail } = p;
  const cx = -0.745 - 0.056 * cos(phase);
  const cy = 0.17 + 0.08 * sin(phase);
  const [u, v] = [3.32 * cos(phase), 3.32 * sin(phase)];
  const end = 72 + detail * 32;
  field(p, [dark, main, accent, light, main, dark], (x, y) => {
    const a = julia ? cx : u * x + v * y - 0.58;
    const b = julia ? cy : v * x - u * y;
    let re = julia ? x * 3.32 : 0;
    let im = julia ? -y * 3.32 : 0;
    for (let i = 0; i < end; i++) {
      const r = re * re;
      const s = im * im;
      if (r + s > 16) {
        const steps = i + 1 - Math.log2(0.5 * Math.log(r + s));
        return 1 - exp(-steps / 10);
      }
      im = 2 * re * im + b;
      re = r - s + a;
    }
    return 0;
  });
}

/** Barnsley's fern. Four affine transformations, chosen with probabilities 1, 85, 7 and 7 percent. */
function fern(p: Frame): void {
  const { g, w, h, main, dark, accent, light, phase, unit, roll, detail } = p;
  wash(p, dark, mix(dark, main, 0.21));
  g.translate(w / 2, h / 2);
  g.rotate(phase);
  const colors = Array.from({ length: 11 }, (_, i) => i < 8 ? mix(main, accent, i / 8) : mix(accent, light, (i - 8) / 2));
  // Only one dot per visible cell. Repeated ink at the fern's tip would hide all its leaflets.
  const rows = Math.min(Math.ceil(unit), 620 + detail * 200);
  const cols = Math.ceil(rows / 2);
  const leaves = new Uint8Array(rows * cols);
  let [x, y] = [0, 0];
  for (let i = 0; i < rows * (200 + detail * 100); i++) {
    const t = roll();
    if (t < 0.01) [x, y] = [0, 0.16 * y];
    else if (t < 0.86) [x, y] = [0.85 * x + 0.04 * y, -0.04 * x + 0.85 * y + 1.6];
    else if (t < 0.93) [x, y] = [0.2 * x - 0.26 * y, 0.23 * x + 0.22 * y + 1.6];
    else [x, y] = [-0.15 * x + 0.28 * y, 0.26 * x + 0.24 * y + 0.44];
    leaves[floor((10 - y) * 0.1 * rows) * cols + floor((x + 2.25) * 0.1 * rows)] = 1;
  }
  const size = unit * 0.95 / rows;
  for (let j = 0; j < rows; j++) {
    g.fillStyle = colors[Math.round((1 - j / rows) * 10)];
    for (let i = 0; i < cols; i++) {
      if (!leaves[j * cols + i]) continue;
      const start = i;
      while (i < cols && leaves[j * cols + i]) i++;
      g.fillRect((start - cols / 2) * size, (j - rows / 2) * size, size * (i - start), size);
    }
  }
}

function branches(p: Frame): void {
  const { g, w, h, main, dark, accent, light, phase, unit, roll, detail } = p;
  wash(p, dark, mix(main, dark, 0.53));
  const split = 0.53 + 0.26 * sin(phase);
  const count = 10 + detail;
  const colors = Array.from({ length: count + 1 }, (_, i) => mix(main, light, 1 - i / count));
  g.lineCap = "round";
  function branch(x: number, y: number, a: number, length: number, n: number): void {
    const [u, v] = [x + length * sin(a), y - length * cos(a)];
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(u, v);
    g.lineWidth = unit * 0.026 * 0.73 ** (count - n);
    g.strokeStyle = colors[n];
    g.stroke();
    if (!n) {
      dot(g, u, v, unit * (0.002 + roll() * 0.006), roll() < 0.23 ? light : accent);
      return;
    }
    for (const side of [-1, 1]) branch(u, v, a + split * side + 0.18 * (roll() - 0.5), length * (0.68 + 0.11 * roll()), n - 1);
  }
  branch(w / 2, h, 0, 0.19 * unit, count);
}

function sierpinski(p: Frame): void {
  const { g, w, h, main, dark, accent, light, phase, unit, detail } = p;
  solid(p, dark);
  g.translate(w / 2, h / 2);
  g.rotate(phase);
  function triangle(x: number, y: number, r: number, depth: number): void {
    if (depth) {
      triangle(x, y - r, r / 2, depth - 1);
      for (const side of [-1, 1]) triangle(x + side * sqrt(3) * r / 2, y + r / 2, r / 2, depth - 1);
      return;
    }
    g.beginPath();
    g.moveTo(x, y - 2 * r);
    g.lineTo(x + sqrt(3) * r, y + r);
    g.lineTo(x - sqrt(3) * r, y + r);
    g.fillStyle = y < 0 ? light : x < 0 ? accent : main;
    g.fill();
  }
  triangle(0, unit * 0.13, unit * 0.27, 6 + detail);
}

function spiral(p: Frame): void {
  const { g, w, h, main, dark, accent, light, phase, unit, detail } = p;
  solid(p, dark);
  g.translate(w / 2, h / 2);
  const n = 60 + detail * 24;
  for (let i = 0; i <= n; i++) {
    const r = 0.49 * unit * exp(-i * 4 / n);
    const a = i * (8 + 2 * sin(phase)) / n + phase;
    g.beginPath();
    for (let j = 0; j < 5; j++) g.lineTo(cos(a + j * turn / 5) * r, sin(a + j * turn / 5) * r);
    g.closePath();
    g.fillStyle = i % 2 ? dark : mix(main, accent, i / n);
    g.fill();
    g.lineWidth = r / 120;
    g.strokeStyle = light;
    g.stroke();
  }
}

function synthwave(p: Frame): void {
  const { g, w, h, dark, main, accent, light, unit, phase, roll, detail } = p;
  const horizon = h * 0.66;
  const cx = w * (0.5 + 0.16 * sin(phase));
  const cy = h * 0.41;
  const r = Math.min(unit * 0.25, h * 0.36);
  wash(p, dark, main, accent, dark);
  stars(p, 120);
  glow(g, cx, cy, 1.7 * r, accent);
  const sun = g.createLinearGradient(0, cy - r, 0, cy + r);
  sun.addColorStop(0, light);
  sun.addColorStop(1, accent);
  g.save();
  g.beginPath();
  g.rect(cx - r, cy - r, 2 * r, r);
  for (let i = 0; i < 8; i++) g.rect(cx - r, cy + r * i / 8, 2 * r, r * (0.117 - i * 0.011));
  g.clip();
  dot(g, cx, cy, r, sun);
  g.restore();
  for (let j = 0; j < 2; j++) {
    g.fillStyle = j ? dark : mix(main, dark, 0.53);
    g.beginPath();
    g.moveTo(0, horizon);
    for (let i = 0; i <= 48; i++) {
      const x = w * i / 48;
      const height = clamp(abs(x - cx) * 2.7 / w) * (0.25 + 0.16 * sin(i * 0.5) + roll() * 0.2);
      g.lineTo(x, horizon - h * (0.06 + height) * (j ? 0.42 : 0.71));
    }
    g.lineTo(w, horizon);
    g.fill();
  }
  g.fillStyle = dark;
  g.fillRect(0, horizon, w, h - horizon);
  g.beginPath();
  for (let i = -46; i <= 46; i++) {
    g.moveTo(cx, horizon);
    g.lineTo(cx + i * unit * 0.18, h);
  }
  const n = 10 + detail * 2;
  for (let i = 0; i <= n; i++) {
    const y = horizon + (h - horizon) * (i / n) ** 2.2;
    g.moveTo(0, y);
    g.lineTo(w, y);
  }
  for (const [color, thickness] of [[main, 0.012], [accent, 0.0032]] as const) {
    g.strokeStyle = color;
    g.lineWidth = thickness * Math.min(w, h);
    g.stroke();
  }
}

function woodblock(p: Frame): void {
  const { g, w, h, dark, main, accent, light, phase, roll, detail } = p;
  const unit = Math.min(p.unit, w * 1.12, h * 1.5);
  wash(p, mix(main, light, 0.24), light, light);
  const x = w * (0.58 + 0.13 * sin(phase));
  const y = h * 0.28;
  const height = 0.54 * h;
  dot(g, x - 0.29 * unit, h * 0.27, unit * 0.16, accent);
  for (let i = 0; i < 17; i++) {
    g.fillStyle = light;
    g.fillRect(w * (roll() - 0.1), h * (0.06 + 0.68 * roll()), unit * (0.03 + 0.42 * roll()), h * 0.006);
  }
  for (const side of [-1, 1]) {
    const edge = side > 0 ? w : 0;
    const peak = x + side * unit * 0.07;
    g.beginPath();
    g.moveTo(x - side, y);
    g.lineTo(peak, y);
    g.bezierCurveTo(peak + side * unit * 0.24, y + height * 0.56, peak + side * unit * 0.42, y + height * 0.82, edge, y + height);
    g.lineTo(x - side, y + height);
    g.fillStyle = side > 0 ? dark : main;
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = light;
    g.beginPath();
    g.moveTo(x - 2 * side, y);
    for (let i = 0; i < 15; i++) g.lineTo(x - 2 * side + side * unit * i / 49, y + height * (0.12 + 0.26 * roll()));
    g.lineTo(x + side * unit * 0.34, y);
    g.fill();
    g.strokeStyle = side > 0 ? main : dark;
    for (let i = 0; i < 40; i++) {
      const t = roll();
      g.beginPath();
      g.moveTo(x + side * t * unit * 0.2, y + height * (0.19 + 0.48 * roll()));
      g.lineTo(x + side * t * unit * 0.57, y + height);
      g.lineWidth = unit * (0.001 + 0.007 * roll());
      g.stroke();
    }
    g.restore();
  }
  const base = y + height - 1;
  g.fillStyle = main;
  g.fillRect(0, base, w, h - base);
  for (let i = 0; i < 156 + 64 * detail; i++) {
    g.fillStyle = i % 3 ? dark : light;
    g.fillRect((roll() - 0.1) * w, lerp(base, h, roll()), unit * (0.008 + 0.15 * roll()), h * 0.004);
  }
}

function clouds(p: Frame): void {
  const { dark, main, accent, light, phase } = p;
  const n = breeze(p);
  const a = 2.6 + 0.36 * cos(phase);
  field(p, [dark, main, main, accent, light, light], (x, y) => {
    // away from the origin, as in the marble
    const u = a * x - 0.5 * sin(phase) + 12;
    const v = a * y + 3.66;
    const density = n(u, 1.5 * v, 7);
    const shade = density - n(u + 0.095, 1.5 * v + 0.085, 6);
    const vapour = clamp(13 * (density - 0.45));
    return lerp(0.35 + 0.19 * y, 0.76 + 1.82 * shade, vapour);
  });
}

function bokeh(p: Frame): void {
  const { g, w, h, dark, main, light, accent, unit, phase, roll, detail } = p;
  wash(p, mix(dark, main, 0.38), dark, mix(dark, accent, 0.33));
  g.globalCompositeOperation = "screen";
  const n = Math.min(1200, (w * h / unit ** 2) * (87 + detail * 32));
  for (let i = 0; i < n; i++) {
    const a = roll() * turn;
    const x = roll() * w;
    const y = h * (0.51 + 0.25 * cos(phase + 4 * x / w) + 0.45 * sin(a));
    const r = unit * (0.004 + 0.12 * roll() ** 3);
    const tint = i % 3 ? i % 2 ? accent : main : light;
    const lens = g.createRadialGradient(x, y, 0, x, y, r);
    lens.addColorStop(0, tint + "48");
    lens.addColorStop(0.84, tint + "34");
    lens.addColorStop(0.93, tint + "68");
    lens.addColorStop(1, tint + "00");
    dot(g, x, y, r, lens);
  }
}

function collage(p: Frame): void {
  const { g, w, h, light, dark, accent, main, unit, phase, roll, detail } = p;
  solid(p, light);
  const paper = [dark, main, mix(light, accent, 0.4), accent, mix(main, light, 0.52)];
  // Uneven edges with a thin fringe of white pulp. Reuse the same outline for each layer.
  for (let i = 0; i < 10 + detail * 3; i++) {
    const w2 = (0.09 + roll() * 0.27) * unit;
    const h2 = (0.07 + roll() * 0.23) * unit;
    g.save();
    g.translate(roll() * w, roll() * h);
    g.rotate(phase + (roll() - 0.5) * 1.8);
    g.beginPath();
    g.moveTo(-w2, h2);
    for (let j = 0; j <= 60; j++) g.lineTo(-w2 + 2 * w2 * j / 60, -h2 + (roll() - 0.5) * unit * 0.027);
    g.lineTo(w2, h2);
    g.closePath();
    g.strokeStyle = light;
    g.lineWidth = 0.013 * unit;
    g.stroke();
    g.fillStyle = paper[i % 5];
    g.fill();
    if (i % 3 === 0) dot(g, 0, 0, 0.79 * Math.min(w2, h2), paper[(i + 2) % 5]);
    if (i % 3 === 1) {
      g.fillStyle = light + "99";
      g.fillRect(-w2 * 0.4, -h2 - unit * 0.02, w2 * 0.8, unit * 0.055);
    }
    if (i % 3 === 2) {
      g.fillStyle = dark + "88";
      for (let j = 0; j < 11; j++) g.fillRect(-0.85 * w2, h2 * (j / 7 - 0.75), w2 * (0.8 + 0.88 * roll()), h2 * 0.048);
    }
    g.restore();
  }
}

function chalkboard(p: Frame): void {
  const { g, w, h, unit, roll, main, dark, light, accent, detail } = p;
  const n = breeze(p);
  field(p, [dark, main, mix(light, main, 0.39)], (x, y) => {
    const dust = n(6 * x, 24 * y);
    return 0.21 + 0.36 * dust + 0.34 * (roll() - 0.5) + 0.23 * sin(3 * x - 5 * y);
  });
  g.lineCap = "round";
  for (let i = 0; i < 630 + 220 * detail; i++) {
    const [x, y] = [roll() * w, roll() * h];
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + unit * (0.003 + 0.11 * roll() ** 6), y + unit * (roll() - 0.5) * 0.009);
    g.strokeStyle = (i % 3 ? light : accent) + "30";
    g.lineWidth = unit * 0.0013;
    g.stroke();
  }
}

function circuits(p: Frame): void {
  const { g, w, h, dark, main, accent, light, unit, roll, detail, phase } = p;
  solid(p, dark);
  const step = unit / (23 + detail * 5);
  const width = (w * abs(cos(phase)) + h * abs(sin(phase))) / step;
  const height = (h * abs(cos(phase)) + w * abs(sin(phase))) / step;
  g.translate(w / 2, h / 2);
  g.rotate(phase);
  g.scale(step, step);
  // Parallel traces bend together through 45° elbows.
  for (let y = -height / 2 - 7.5; y < height / 2; y += 7.5) {
    const stagger = 6 * roll();
    const traces = Array.from({ length: Math.ceil(width / 13) + 2 }, (_, i) => [i * 13 - width / 2 - 9 + stagger, roll() < 0.5 ? 1.7 : -1.7]);
    for (let row = 0; row < 5; row++) {
      const ink = row === 2 ? accent : main;
      const v = y + 2.1 + row * 0.73;
      for (const [x, offset] of traces) {
        const left = x + (offset > 0 ? 3 - row * 0.66 : row * 0.66);
        const right = 6.8 + 2 * x - left;
        g.beginPath();
        g.moveTo(left - 1, v);
        g.lineTo(left, v);
        g.lineTo(left + 1.7, v + offset);
        g.lineTo(right + 1.7, v + offset);
        g.lineTo(right + 3.4, v);
        g.lineTo(right + 4.2, v);
        g.lineWidth = 0.106;
        g.strokeStyle = ink;
        g.stroke();
        for (const pad of [left - 1, right + 4.2]) {
          dot(g, pad, v, 0.23, ink);
          dot(g, pad, v, 0.1, light);
        }
      }
    }
  }
}

function cells(p: Frame): void {
  const { roll, phase, dark, main, light, accent, detail } = p;
  const points = Float32Array.from({ length: 1024 }, roll);
  const size = 7 + 2 * detail;
  field(p, [dark, main, mix(main, accent, 0.45), accent, light], (x, y) => {
    const u = size * x + 0.5 * sin(phase);
    const v = size * y + 0.5 * cos(phase);
    const row = floor(v);
    const col = floor(u);
    let nearest = 10, next = 10;
    for (let i = col - 1; i <= col + 1; i++) for (let j = row - 1; j <= row + 1; j++) {
      const at = i * 2 + j * 59;
      const dx = u - i - 0.15 - 0.7 * points[at & 1023];
      const dy = v - j - 0.15 - 0.7 * points[(at + 1) & 1023];
      const d = dx * dx + dy * dy;
      if (d < nearest) {
        next = nearest;
        nearest = d;
      } else if (d < next) next = d;
    }
    const wall = exp(-16 * (next - nearest));
    const nucleus = exp(-35 * nearest);
    return 0.31 + 0.3 * nearest + 0.52 * wall - 0.32 * nucleus + 0.09 * roll();
  });
}

function opArt(p: Frame): void {
  const { dark, light, phase, detail } = p;
  const count = PI * (15 + 4 * detail);
  field(p, [dark, light], (x, y) => {
    const r = x * x + y * y;
    const k = 1 - 0.64 * exp(-11 * r);
    const a = phase + 0.29 * exp(-10 * r);
    const u = count * k * (x * cos(a) + y * sin(a));
    const v = count * k * (y * cos(a) - x * sin(a));
    return 0.5 + 18 * sin(u) * sin(v);
  });
}

function halftone(p: Frame): void {
  const { g, light, main, dark, accent, phase } = p;
  solid(p, light);
  repeat(p, 0.34, 0.34, (x, y, _, j) => {
    const u = x + (j & 1) * 0.17;
    const hue = sin(1.3 * u + 0.65 * y + phase) + cos(0.27 * u - 1.5 * y);
    const r = 0.034 + 0.132 * (0.5 + 0.25 * hue);
    dot(g, u + 0.043, y + 0.025, r, accent);
    dot(g, u, y, r, hue > 1 ? dark : main);
  });
}

function bauhaus(p: Frame): void {
  const { g, dark, main, light, accent, roll } = p;
  solid(p, light);
  const inks = [dark, main, accent, light];
  repeat(p, 1.72, 1.72, (x, y) => {
    const n = floor(4 * roll());
    const color = inks[(n + 1 + floor(roll() * 3)) % 4];
    const shape = floor(5 * roll());
    g.save();
    g.translate(x, y);
    g.rotate(PI / 2 * floor(4 * roll()));
    g.fillStyle = inks[n];
    g.fillRect(-0.864, -0.864, 1.728, 1.728);
    g.fillStyle = color;
    if (shape === 0) dot(g, 0, 0, 0.86, color);
    else if (shape === 1) {
      for (let k = 0; k < 5; k++) g.fillRect(-0.86 + 0.344 * k, -0.86, 0.172, 1.72);
    } else {
      g.beginPath();
      g.moveTo(-0.86, -0.86);
      if (shape === 2) g.lineTo(0.86, -0.86);
      else g.arc(-0.86, -0.86, 1.72, 0, PI / 2);
      g.lineTo(-0.86, 0.86);
      g.fill();
    }
    g.restore();
  });
}

function blueprint(p: Frame): void {
  const { g, dark, main, light, accent } = p;
  wash(p, main, dark);
  repeat(p, 3, 3, (x, y) => {
    g.beginPath();
    for (let j = 0; j < 12; j++) {
      g.moveTo(x, y + j / 4);
      g.lineTo(x + 3, y + j / 4);
      g.moveTo(x + j / 4, y);
      g.lineTo(x + j / 4, y + 3);
    }
    g.strokeStyle = light + "36";
    g.lineWidth = 0.012;
    g.stroke();
    g.save();
    g.translate(x, y);
    g.strokeStyle = light;
    g.lineWidth = 0.024;
    g.beginPath();
    for (const r of [0.21, 0.34, 0.91, 1.15, 1.25]) {
      g.moveTo(r, 0);
      g.arc(0, 0, r, 0, turn);
    }
    for (let j = 0; j < 24; j++) {
      const a = j * turn / 24;
      g.moveTo(cos(a) * 1.25, sin(a) * 1.25);
      g.lineTo(cos(a) * (j % 3 ? 1.16 : 0.91), sin(a) * (j % 3 ? 1.16 : 0.91));
      if (j % 3 === 0) {
        g.moveTo(cos(a) * 0.66 + 0.094, sin(a) * 0.66);
        g.arc(cos(a) * 0.66, sin(a) * 0.66, 0.094, 0, turn);
      }
    }
    g.stroke();
    g.fillStyle = accent;
    g.fillRect(-1.46, -0.008, 2.92, 0.016);
    g.fillRect(-0.008, -1.46, 0.016, 2.92);
    g.restore();
  });
}

const designs: Record<string, Record<string, (p: Frame) => void>> = {
  skies: { "starry-night": (p) => paint(p, true), aurora, nebula, sunset: (p) => hills(p, false), mist: (p) => hills(p, true) },
  textures: { paper: (p) => paper(p, false), linen: (p) => paper(p, true), wood, marble, silk, water, sand, terrazzo },
  repeats: {
    dots: (p) => lines(p, "dots"), grid: (p) => lines(p, "grid"), stripes: (p) => lines(p, "stripes"),
    checkers: (p) => checks(p, false), plaid: (p) => checks(p, true), chevron: (p) => lines(p, "chevron"), fans, cubes, tiles, weave,
  },
  abstract: { burst, contours, moire, kaleidoscope, brushwork: (p) => paint(p, false), chladni, spirograph },
  fractals: { julia: (p) => orbit(p, true), mandelbrot: (p) => orbit(p, false), fern, branches, sierpinski, spiral },
  ornaments,
  scenes: { synthwave, woodblock, clouds, bokeh, collage, chalkboard },
  modern: { circuits, cells, "op-art": opArt, halftone, bauhaus, blueprint },
};

export const patternGroups: Record<string, string[]> = Object.fromEntries(Object.entries(designs).map(([name, group]) => [name, Object.keys(group)]));
const patterns = new Map(Object.values(designs).flatMap((group) => Object.entries(group)));
/** In these, nothing moves with the phase. */
export const still = ["paper", "terrazzo", "chalkboard"];

// Defaults, from darkest to lightest. A script can give everything in the film the same colours.
const natural: Record<string, [string, string, string, string]> = {
  "starry-night": ["#0F1741", "#2469AF", "#FFCB52", "#FFFBCE"],
  aurora: ["#080E27", "#254077", "#3AD7AC", "#F6E8FF"],
  nebula: ["#0B0824", "#324E91", "#BC76D4", "#FFE4CB"],
  sunset: ["#271935", "#A24672", "#FC8A53", "#FFF6AB"],
  mist: ["#0B323B", "#90B7B9", "#ADC2BC", "#FEF1D0"],
  paper: ["#AE9E87", "#F1E4C9", "#EFDBB0", "#FFFCF6"],
  linen: ["#805D53", "#BD9078", "#EAC197", "#F5E3C6"],
  wood: ["#52251B", "#AB5E35", "#D68C46", "#FDC57A"],
  marble: ["#173E48", "#70A2AC", "#E4DECA", "#FFFCF0"],
  silk: ["#2E0F32", "#9D2446", "#F6785C", "#FFE6B7"],
  water: ["#053E73", "#007FAD", "#45D4CB", "#EBFFFF"],
  sand: ["#835339", "#CA8B53", "#EDC98B", "#FFF2D2"],
  terrazzo: ["#0A3744", "#409C87", "#DF6736", "#FAE9CE"],
  plaid: ["#151632", "#336656", "#DE493D", "#FAD885"],
  fans: ["#133951", "#157E95", "#C15847", "#F4D69B"],
  contours: ["#071F26", "#155A64", "#A1D9C0", "#FFF6DB"],
  chladni: ["#131422", "#654736", "#EFB258", "#FFF2BE"],
  brushwork: ["#322975", "#DF3D45", "#FFC650", "#FFF1C6"],
  fern: ["#08181C", "#1C8A6B", "#A6D751", "#FFF3BF"],
  branches: ["#11132D", "#8C5268", "#FD9870", "#FFEBC8"],
  deco: ["#071C28", "#1C5052", "#CB9340", "#FFE6AA"],
  batik: ["#242644", "#416985", "#C75837", "#FFE6B7"],
  rosettes: ["#16334F", "#16A898", "#F39735", "#FFF1D4"],
  "stained-glass": ["#10142F", "#086FC0", "#E63251", "#FFCE58"],
  brocade: ["#571A35", "#8C2142", "#E6AF5F", "#FCEDAA"],
  waves: ["#163458", "#1E71A0", "#6EB4D0", "#F7EAD6"],
  scales: ["#0C2C48", "#158B96", "#B4F5B6", "#FEFFCA"],
  trellis: ["#172A2A", "#438667", "#A6A846", "#FFF9C8"],
  synthwave: ["#100A2D", "#6C238E", "#FE3793", "#FFF481"],
  woodblock: ["#12385E", "#337091", "#D54B35", "#FBE7BF"],
  clouds: ["#20518B", "#68ACE7", "#B7CEE9", "#FFFFF3"],
  bokeh: ["#16132E", "#1D85A0", "#F88452", "#FFE295"],
  collage: ["#1D252E", "#438A96", "#F86748", "#FBF1D1"],
  chalkboard: ["#102326", "#214941", "#F5DD96", "#EFFFE7"],
  circuits: ["#073732", "#249C80", "#F9B84F", "#FDFFE9"],
  cells: ["#071E3A", "#237296", "#49DBBD", "#E8F8CF"],
  "op-art": ["#111118", "#204263", "#E14922", "#F7F6E9"],
  halftone: ["#311D4F", "#2268BC", "#FF465C", "#FFF5D4"],
  bauhaus: ["#232728", "#044E95", "#DF4923", "#FFD158"],
  blueprint: ["#0C3066", "#0C5799", "#8AD6FE", "#EAF8FF"],
};

export function drawPattern(g: Ctx, name: string, w: number, h: number, o: Record<string, string>, c: Swatches): void {
  const draw = patterns.get(name);
  if (!draw || w <= 0 || h <= 0) return;
  const [dark, main, accent, light] = o.palette || o.color || o.accent || o.light || o.dark ? [c.dark, c.main, c.accent, c.light] :
    natural[name] ?? ["#15223F", "#167C9E", "#FA9651", "#FFEFCA"];
  const seed = Number(o.seed ?? 1);
  const unit = Math.min(w, h) * Math.min(4, Math.max(0.25, Number(o.scale) || 1));
  const phase = (Number(o.phase ?? 0) % 360) * PI / 180;
  const detail = o.detail === "high" ? 1 : o.detail === "low" ? -1 : 0;
  g.save();
  g.beginPath();
  g.rect(0, 0, w, h);
  g.clip();
  draw({ g, w, h, unit, seed, phase, detail, roll: lots(seed), dark, main, accent, light });
  g.restore();
}
