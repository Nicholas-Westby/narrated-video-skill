// The small variations between fibres, printed impressions and reflections are fixed in object space.
import { type Surface, createSurface } from "./canvas.ts";
import { lots } from "./scenes/common.ts";
import type { Swatches } from "./swatches.ts";

export const surfaceGroups = {
  relief: ["clay", "chrome", "gold", "porcelain", "emboss", "felt"],
  print: ["woodcut", "sketch", "chalk", "blueprint", "comic", "risograph", "duotone", "cyanotype", "noir"],
  electronic: ["thermal", "vhs", "glitch", "hologram", "vaporwave"],
};
const colors = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const luminance = (d: Uint8ClampedArray, i: number) => (d[i] * 0.25 + d[i + 1] * 0.65 + d[i + 2] * 0.1) / 255;

/** A rolling box average, once across and once down, with constant extensions at either end. */
function soften(field: Float32Array, w: number, h: number, r: number) {
  const temp = new Float32Array(field.length);
  const pass = (a: Float32Array, b: Float32Array, count: number, n: number, stride: number, step: number) => {
    for (let row = 0; row < count; row++) {
      const first = row * step;
      let sum = a[first] * (r + 1);
      for (let i = 1; i <= r; i++) sum += a[first + Math.min(i, n - 1) * stride];
      for (let i = 0; i < n; i++) {
        b[first + i * stride] = sum / (r * 2 + 1);
        sum += a[first + Math.min(i + r + 1, n - 1) * stride] - a[first + Math.max(i - r, 0) * stride];
      }
    }
  };
  pass(field, temp, h, w, 1, w);
  pass(temp, field, w, h, w, 1);
}

/** Raise the silhouette and its internal colours, then light the normals of the resulting relief. */
function relief(src: Surface, style: string, c: Swatches, rand: () => number) {
  const { width: w, height: h } = src;
  const image = src.getContext("2d").getImageData(0, 0, w, h);
  const d = image.data;
  const height = new Float32Array(w * h);
  for (let i = 0; i < height.length; i++) height[i] = (0.5 + 0.5 * luminance(d, i * 4)) * d[i * 4 + 3] / 255;
  const metal = style === "chrome" || style === "gold";
  const r = Math.max(1, Math.round(Math.min(w, h) / (style === "emboss" ? 180 : metal ? 80 : 54)));
  soften(height, w, h, r);
  soften(height, w, h, r);
  const paper = colors(c.light);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = y * w + x;
    const i = p * 4;
    if (!d[i + 3]) continue;
    const fibre = style === "felt" ? rand() - 0.5 : 0;
    const dx = (height[p - +(x > 0)] - height[p + +(x + 1 < w)]) * r * 3 + fibre * 0.39;
    const dy = (height[p - w * +(y > 0)] - height[p + w * +(y + 1 < h)]) * r * 3 + fibre * 0.58;
    const z = 1 / Math.sqrt(1 + dx * dx + dy * dy);
    const light = z * (0.69 - 0.41 * dx - 0.59 * dy);
    const shine = Math.max(0, z * (0.919 - 0.21 * dx - 0.33 * dy));
    const tone = luminance(d, i);
    if (metal) {
      // Two large light cards and a dark horizon, reflected in a polished surface.
      const k = 2 * dy * z * z + 0.45 * (y / h - 0.5) + 0.12 * Math.sin(13 * x / w) + 0.35 * (tone - 0.5);
      const band = 0.24 + 0.53 * Math.exp(-120 * (k + 0.19) ** 2) + 0.38 * Math.exp(-45 * (k - 0.42) ** 2) - 0.19 * Math.exp(-260 * (k - 0.04) ** 2);
      const l = 255 * clamp(band + 0.35 * (tone - 0.25) + 0.76 * shine ** 40);
      if (style === "gold") {
        d[i] = l * 1.33 + 15;
        d[i + 1] = l * 0.99;
        d[i + 2] = l * 0.35 + Math.max(0, l - 175) * 1.9;
      } else {
        d[i] = l * 0.92;
        d[i + 1] = l;
        d[i + 2] = l * 1.05 + 13;
      }
    } else for (let channel = 0; channel < 3; channel++) {
      const j = i + channel;
      if (style === "porcelain") d[j] = (paper[channel] * 0.67 + d[j] * 0.33) * (0.53 + 0.5 * light) + 175 * shine ** 34;
      else if (style === "emboss") d[j] = paper[channel] * (0.5 + light * 0.46 + 0.15 * tone);
      else d[j] = (d[j] + 8) * (0.48 + 0.72 * light) + (style === "felt" ? 14 + fibre * 55 : 51 * shine ** 11);
    }
  }
  const out = createSurface(w, h);
  out.getContext("2d").putImageData(image, 0, 0);
  return out;
}

export function surfaceStyle(src: Surface, o: Record<string, string>, c: Swatches) {
  const { style } = o;
  const rand = lots(Number(o.seed ?? 1));
  if (surfaceGroups.relief.includes(style)) return relief(src, style, c, rand);
  const { width: w, height: h } = src;
  const image = src.getContext("2d").getImageData(0, 0, w, h);
  const d = image.data;
  const raw = d.slice();
  const size = Math.min(w, h);
  const gap = Math.max(1, Math.round(size / (o.detail === "low" ? 100 : o.detail === "high" ? 320 : 190)));
  const at = (x: number, y: number) => (Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))) * 4;
  const [ink, paper, red, blue] = [c.dark, c.light, c.accent, c.main].map(colors);
  const gradient = (style === "thermal" ? ["#180E3C", "#63359E", "#E63276", "#FF772D", "#FFDE5B", "#F9FFFF"] :
    style === "vaporwave" ? ["#211353", "#7031B4", "#FC68B4", "#68E9FE", "#FFFFB9"] :
    style === "cyanotype" ? ["#021336", "#105590", "#4F9BC2", "#F2F1DB"] : [c.dark, c.main, c.light]).map(colors);
  const inkEdge = (j: number, k: number) => Math.max(Math.abs(raw[j + 3] - raw[k + 3]) / 255, Math.abs(luminance(raw, j) - luminance(raw, k)));
  const scan = Math.max(2, Math.round(size / 85));
  for (let y = 0; y < h; y++) {
    const v = y / size;
    const stripe = y % scan === 0;
    const offset = style === "glitch" ? Math.round(gap * (Math.sin(Math.floor(31 * v) * 17) ** 13 * 14 + (rand() - 0.5) * 1.7)) : 0;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const u = x / size;
      const grain = rand() - 0.5;
      let light = luminance(raw, i);
      if (style === "vhs" || style === "glitch") {
        const jump = style === "vhs" ? Math.round(1.4 * gap * Math.sin(27 * v)) : offset;
        const spread = (style === "vhs" ? 1 : 3) * gap;
        const j = at(x + jump, y), a = at(x + jump - spread, y), b = at(x + jump + spread, y);
        const strength = (stripe ? 0.69 : 1) * (style === "vhs" ? 0.86 : 1.15);
        const staticLight = style === "vhs" ? 19 + grain * 38 : 0;
        d[i] = raw[a] * strength + staticLight;
        d[i + 1] = raw[j + 1] * strength + staticLight;
        d[i + 2] = raw[b + 2] * strength + staticLight;
        d[i + 3] = Math.max(raw[j + 3], raw[a + 3] * 0.7, raw[b + 3] * 0.7);
        continue;
      }
      if (!raw[i + 3]) continue;
      const line = clamp(3.6 * Math.max(inkEdge(i, at(x - gap, y)), inkEdge(i, at(x, y - gap)), inkEdge(i, at(x + gap, y)), inkEdge(i, at(x, y + gap))));
      if (style === "noir") {
        const l = 255 * clamp((light - 0.46) * 1.82 + 0.42) + grain * 22;
        d[i] = l;
        d[i + 1] = l;
        d[i + 2] = l * 1.03 + 5;
      } else if (style === "hologram") {
        const shine = (stripe ? 0.57 : 1) * (0.5 + light * 0.48 + line * 0.66 + 0.23 * Math.cos(39 * v));
        d[i] = 32 * shine + 83 * line;
        d[i + 1] = 212 * shine;
        d[i + 2] = 255 * shine;
        d[i + 3] *= stripe ? 0.6 : 0.89;
      } else if (style === "risograph") {
        // The second plate is a little out of register.
        const j = at(x - gap * 2, y + gap);
        const cool = clamp((1 - light) * 1.4 + grain * 0.31);
        const warm = clamp((1 - luminance(raw, j)) * 1.4 + (raw[j] - raw[j + 2]) / 195 + grain * 0.35) * raw[j + 3] / 255;
        for (let k = 0; k < 3; k++) d[i + k] = paper[k] * (1 - cool * (1 - blue[k] / 255)) * (1 - warm * (1 - red[k] / 255)) + grain * 36;
      } else if (style === "comic") {
        const dots = Math.sin(230 * (u + v)) * Math.cos(230 * (u - v)) > light - 0.12;
        for (let k = 0; k < 3; k++) d[i + k] = (line > 0.65 ? ink[k] : Math.round(raw[i + k] / 63) * 68) * (dots ? 0.63 : 1);
      } else if (style === "sketch" || style === "woodcut" || style === "chalk" || style === "blueprint") {
        const cut = Math.sin((u * 0.44 + v + 0.017 * Math.sin(25 * u + v * 7)) * size / gap * 1.7 + grain * 0.9);
        const hatch = cut * 0.47 + 0.48 > light;
        const grid = x % (gap * 10) === 0 || y % (gap * 10) === 0;
        const amount = style === "sketch" ? clamp(line * (1 + grain) + (hatch ? 0.45 : 0.18) * (1 - light) + grain * 0.18) :
          style === "woodcut" ? (line > 0.49 || hatch ? 1 : 0) :
          style === "chalk" ? clamp(line + 0.36 * light + grain * 0.49) : clamp(line + (grid ? 0.27 : light * 0.09));
        for (let k = 0; k < 3; k++) {
          const base = style === "chalk" ? [28, 45, 48][k] : style === "blueprint" ? [14, 55, 124][k] : paper[k];
          const stroke = style === "chalk" || style === "blueprint" ? 255 : ink[k];
          d[i + k] = base + (stroke - base) * amount;
        }
      } else {
        if (style === "cyanotype") light += grain * 0.08;
        const l = clamp(light) * (gradient.length - 1);
        const n = Math.min(gradient.length - 2, Math.floor(l));
        for (let k = 0; k < 3; k++) d[i + k] = gradient[n][k] + (gradient[n + 1][k] - gradient[n][k]) * (l - n);
      }
    }
  }
  const out = createSurface(w, h);
  out.getContext("2d").putImageData(image, 0, 0);
  return out;
}
