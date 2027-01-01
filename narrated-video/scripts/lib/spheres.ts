// A few round subjects can use a more detailed surface than paths alone give. Orthographic
// projection, with one soft key light from upper left. These are illustrations, not maps.
import { createSurface, type Ctx, type Picture } from "./canvas.ts";

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const lerp = (x: number, y: number, a: number) => x + (y - x) * a;
const smooth = (x: number) => x * x * (3 - 2 * x);

function grain(x: number, y: number) {
  let v = Math.imul(15731, x) ^ Math.imul(24917, y);
  v = Math.imul(v ^ (v >>> 16), 0x7feb352d);
  v = Math.imul(v ^ (v >>> 15), 0x846ca68b);
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
}
function noise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y);
  const u = smooth(x - i), v = smooth(y - j);
  return lerp(lerp(grain(i, j), grain(i + 1, j), u), lerp(grain(i, j + 1), grain(i + 1, j + 1), u), v);
}

type Kind = "moon" | "orange" | "sphere" | "planet";

export function shadedBall(g: Ctx, kind: Kind, base: string, cx: number, cy: number, r: number) {
  const { a, b } = g.getTransform();
  const n = Math.min(768, Math.max(64, Math.ceil(Math.hypot(a, b) * 2 * r)));
  const canvas = createSurface(n, n);
  const ctx = canvas.getContext("2d");
  const pixels = ctx.createImageData(n, n);
  const rgb = [1, 3, 5].map((at) => parseInt(base.slice(at, at + 2), 16));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (2 * i + 1) / n - 1, y = (2 * j + 1) / n - 1;
    const radius = Math.sqrt(x * x + y * y);
    if (radius > 1 + 1 / n) continue;
    const z = Math.sqrt(Math.max(0, 1 - radius * radius));
    const diffuse = clamp(-0.64 * x - 0.45 * y + 0.62 * z);
    const specular = clamp(-0.356 * x - 0.25 * y + 0.900 * z);
    const u = Math.atan2(x, z), v = Math.asin(y);
    let tint = 1, white = 0;
    if (kind === "planet") {
      // Long, broken bands of clouds. Distort them around an oval storm.
      const warp = 0.1 * noise(6 * u, 8 * v) + 0.04 * noise(16 * u, 27 * v) + 0.02 * noise(29 * u, 63 * v);
      const d = Math.hypot((u - 0.19) * 4.6, (v - 0.28) * 9) + warp;
      const t = v + warp * 0.36 - (d < 1.6 ? (1.6 - d) * 0.17 : 0);
      tint = 0.67 + 0.28 * noise(3 * u, t * 33) + 0.12 * noise(21 * u, t * 144);
      white = 0.37 * noise(u + 5, 12 * t) + 0.37 * noise(u + 10, 23 * t) ** 4;
      if (d < 1.28) white = d < 1 ? 0.06 * noise(34 * d, u) : 0.42 + 0.05 * Math.sin(92 * d);
    } else if (kind === "moon") {
      // Broad basalt plains, rough highlands and numerous little raised rims.
      const plain = noise(2.5 * u + 14, 2.5 * v) + 0.45 * noise(10 * u, 9 * v) + 0.2 * noise(31 * u, 32 * v);
      tint = 0.64 + 0.41 * smooth(clamp((plain - 0.55) * 3)) + 0.13 * noise(110 * u, 120 * v) + 0.14 * (grain(i, j) - 0.5);
      for (const size of [4, 11, 32]) {
        const left = Math.floor(size * u), top = Math.floor(size * v);
        const dx = size * u - left - 0.35 - grain(left, top) * 0.3;
        const dy = size * v - top - 0.35 - grain(top, left) * 0.3;
        const d = Math.sqrt(dx * dx + dy * dy) / (0.05 + grain(left + 5, top) * 0.22);
        if (d < 1.15) tint += (dx + dy) * (d < 0.93 ? 1 : -1) + (d < 0.93 ? -0.07 : 0.12);
      }
    } else if (kind === "orange") {
      const peel = noise(155 * u, 155 * v);
      tint = 0.82 + 0.22 * peel + 0.10 * noise(30 * u, 30 * v);
      white = (0.12 + 0.66 * peel ** 3) * specular ** 19 + 0.1 * peel ** 4;
    } else {
      white = 0.4 * specular ** 42 + 0.35 * specular ** 240;
    }
    const rim = (1 - z) ** 3;
    const light = (kind === "moon" ? 0.08 + diffuse : 0.25 + 0.85 * diffuse) * tint;
    const offset = 4 * (j * n + i);
    for (let k = 0; k < 3; k++) pixels.data[offset + k] = lerp(rgb[k], 255, white) * light + (16 + 14 * k) * rim;
    pixels.data[offset + 3] = 255 * clamp((1 - radius) * n / 2 + 0.5);
  }
  ctx.putImageData(pixels, 0, 0);
  g.drawImage(canvas as unknown as Picture, cx - r, cy - r, 2 * r, 2 * r);
}

/** A hot disc, with a thin arc over the shadow and a broad band in front of it. The arcs
 *  and their asymmetry suggest lensing. This isn't a numerical simulation of an orbit. */
export function blackHole(g: Ctx, fire: string, glow: string) {
  const { a, b } = g.getTransform();
  const n = Math.min(768, Math.max(64, Math.ceil(Math.hypot(a, b) * 100)));
  const canvas = createSurface(n, n);
  const ctx = canvas.getContext("2d");
  const pixels = ctx.createImageData(n, n);
  const warm = [1, 3, 5].map((at) => parseInt(fire.slice(at, at + 2), 16));
  const hot = [1, 3, 5].map((at) => parseInt(glow.slice(at, at + 2), 16));
  const tilt = -0.24, cos = Math.cos(tilt), sin = Math.sin(tilt);
  const mottled = (u: number, v: number) => 0.43 + 0.55 * noise(u, v) + 0.52 * noise(3 * u, 3 * v);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const px = (i + 0.5) * 100 / n - 50, py = (j + 0.5) * 100 / n - 50;
    const x = px * cos + py * sin, y = py * cos - px * sin;
    const r = Math.sqrt(x * x + y * y);
    if (r > 49) continue;
    const side = clamp(0.65 - x / 58);
    const halo = Math.exp(-Math.abs(r - 23) / 8);
    const rim = Math.exp(-Math.abs(r - 21) * 1.75);
    // Streamlines wrap around the sphere and run along the tilted foreground ridge.
    const arc = Math.max(0, r - 21) / (1 - 0.44 * smooth(clamp(y / 22)));
    const ring = r < 21 ? 0 : Math.exp(-arc / 4.3) * mottled(x / 6, arc * 1.15);
    const edge = Math.max(0, 1 - x * x / 2304);
    const channel = (y - 9.3 * edge) / (0.21 + edge);
    const belt = Math.exp(-Math.abs(channel) * 0.44) * mottled(x / 6, channel * 1.36);
    const energy = 0.18 * halo + rim * 1.5 + (belt * 2.7 + ring * 1.63) * (0.35 + side);
    const offset = 4 * (j * n + i);
    for (let k = 0; k < 3; k++) {
      const flame = lerp(warm[k], hot[k], clamp(energy - 0.2));
      const color = lerp(flame, 255, clamp(energy - 1.1));
      pixels.data[offset + k] = lerp(6 + 3 * k, color, clamp(energy * 1.9));
    }
    pixels.data[offset + 3] = 255 * clamp(r < 21 ? 1 : 1.85 * energy + 0.9 * halo) * smooth(clamp((49 - r) / 8));
  }
  ctx.putImageData(pixels, 0, 0);
  g.drawImage(canvas as unknown as Picture, 0, 0, 100, 100);
}
