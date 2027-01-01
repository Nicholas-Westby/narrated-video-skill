// The same subject on different surfaces. These passes run once per requested size, never per frame.
// All distances below are fractions of the shorter side and all the noise is repeatable.
import { type Ctx, type Picture, type Surface, createSurface, shapeOf } from "./canvas.ts";
import type { Swatches } from "./swatches.ts";
import { lots } from "./scenes/common.ts";
import { surfaceGroups, surfaceStyle } from "./surfaces.ts";

export const styleGroups = {
  drawing: ["cartoon", "anime", "realistic", "rubber-hose", "chibi", "fashion"],
  studio: ["silhouette", "stencil", "engraving", "aged", "painting", "expressionist", "paper-cutout", "sand", "water", "motion-blur", "neon"],
  screen: ["pixel", "halftone", "pin-art", "led", "cross-stitch", "knit", "mosaic", "low-poly"],
  ...surfaceGroups,
};
export const styles = Object.values(styleGroups).flat();
const surfaces = Object.values(surfaceGroups).flat();
const image = (s: Surface) => s as unknown as Picture;

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const tone = (d: Uint8ClampedArray, i: number) => 0.25 * d[i] + 0.65 * d[i + 1] + 0.1 * d[i + 2];

/** Resample on a fixed lattice, with space for light or a polished bevel between neighbouring studs. */
function screen(g: Ctx, src: Surface, style: string, c: Swatches, n: number) {
  const { width: w, height: h } = src;
  const size = Math.min(w, h) / n;
  const [nx, ny] = [Math.ceil(w / size), Math.ceil(h / size)];
  const small = createSurface(nx, ny).getContext("2d");
  small.imageSmoothingQuality = "high";
  small.drawImage(image(src), 0, 0, nx, ny);
  const d = small.getImageData(0, 0, nx, ny).data;
  const dot = (x: number, y: number, r: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  };
  g.scale(w / nx, h / ny);
  g.lineCap = "round";
  const thread = (path: Path2D, hue: string, weight: number) => {
    g.lineWidth = weight;
    g.strokeStyle = hue;
    g.stroke(path);
  };
  const yarn = shapeOf(style === "knit" ? "M.13-.1Q.21.42.52.88Q.83.46.86-.08" : "M.11.05L.91.89M.91.05L.11.89");
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const i = (y * nx + x) * 4;
    if (d[i + 3] < 40) continue;
    g.globalAlpha = d[i + 3] / 255;
    const color = `rgb(${d[i]},${d[i + 1]},${d[i + 2]})`;
    const [a, b] = [x + 0.5, y + 0.5];
    if (style === "pixel") {
      g.fillStyle = color;
      g.fillRect(x, y, 1.03, 1.03);
    } else if (style === "cross-stitch" || style === "knit") {
      g.save();
      g.translate(x, y);
      thread(yarn, "#251937", 0.49);
      thread(yarn, color, 0.4);
      g.translate(-0.05, -0.08);
      thread(yarn, "rgba(255,255,255,0.39)", 0.105);
      g.restore();
    } else if (style === "mosaic") {
      g.fillStyle = c.dark;
      g.fillRect(x, y, 1.05, 1.05);
      g.save();
      g.translate(a, b);
      g.rotate(0.1 * Math.sin(31 * a + b * 9));
      g.fillStyle = color;
      g.fillRect(-0.435, -0.435, 0.87, 0.87);
      g.fillStyle = "rgba(255,255,255,0.52)";
      g.fillRect(-0.41, -0.41, 0.82, 0.09);
      g.restore();
    } else if (style === "low-poly") {
      const next = x < nx - 1 && d[i + 7] > 40 ? i + 4 : i;
      g.fillStyle = color;
      g.fillRect(x, y, 1.02, 1.02);
      g.beginPath();
      g.moveTo(x, y + (x % 2));
      g.lineTo(x + 1, y);
      g.lineTo(x + 1, y + 1);
      g.fillStyle = `rgb(${Math.round(d[next] * 0.87)},${Math.round(d[next + 1] * 0.87)},${Math.round(d[next + 2] * 0.87)})`;
      g.fill();
    } else if (style === "halftone") {
      dot(a, b, 0.09 + 0.54 * Math.sqrt(1 - tone(d, i) / 255), c.dark);
    } else if (style === "led") {
      g.fillStyle = "#0B1026";
      g.fillRect(x, y, 1.05, 1.05);
      dot(a, b, 0.41, color);
      dot(a, b, 0.27, "rgba(255,255,240,0.22)");
      dot(a - 0.08, b - 0.08, 0.11, "rgba(255,255,240,0.42)");
    } else {
      dot(a + 0.09, b + 0.12, 0.49, "#222433");
      dot(a, b, 0.46, "#9494A3");
      dot(a, b, 0.4, color);
      dot(a - 0.13, b - 0.18, 0.15, "#F6FEFF");
    }
  }
}

/** Pigment follows the local contours. Short strokes preserve faces and thin lines. */
function paint(g: Ctx, src: Surface, bold: boolean, rand: () => number, n: number) {
  const { width: w, height: h } = src;
  const d = src.getContext("2d").getImageData(0, 0, w, h).data;
  g.drawImage(image(src), 0, 0);
  g.lineCap = "round";
  const count = Math.round(n * n * 2.4 * Math.max(w, h) / Math.min(w, h));
  for (let k = 0; k < count; k++) {
    const [x, y] = [Math.floor(w * rand()), Math.floor(h * rand())];
    const i = 4 * (y * w + x);
    if (d[i + 3] < 135) continue;
    const r = (Math.min(w, h) / n) * (0.42 + rand() * 0.95);
    const gap = Math.ceil(r);
    const dx = x >= gap && x < w - gap ? tone(d, i + gap * 4) - tone(d, i - gap * 4) : 0;
    const dy = y >= gap && y < h - gap ? tone(d, i + gap * w * 4) - tone(d, i - gap * w * 4) : 0;
    const across = Math.abs(dx) + Math.abs(dy) < 16;
    const angle = (across ? Math.sin(9 * y / h + 5 * x / w) - 0.6 : Math.atan2(dx, -dy)) + rand() * 0.48;
    const long = r * (across ? 1.5 : 0.68);
    const [a, b] = [Math.cos(angle) * long, Math.sin(angle) * long];
    const tint = (rand() - 0.45) * (bold ? 84 : 36);
    const light = tone(d, i);
    const part = (k: number) => Math.max(0, Math.min(255, Math.round(light + (d[i + k] - light) * (bold ? 1.55 : 1.04) + tint)));
    g.strokeStyle = `rgba(${part(0)},${part(1)},${part(2)},0.67)`;
    g.lineWidth = r * (bold ? 0.66 : 0.43);
    g.beginPath();
    g.moveTo(x - a, y - b);
    g.quadraticCurveTo(x - b * 0.36, y + a * 0.36, x + a, y + b);
    g.stroke();
  }
}

/** A plate made by cutting, staining, refracting or scattering the original pixels. */
function plate(src: Surface, o: Record<string, string>, c: Swatches, rand: () => number) {
  const { width: w, height: h } = src;
  const original = src.getContext("2d").getImageData(0, 0, w, h);
  const d = original.data;
  const { style } = o;
  const size = Math.min(w, h);
  const dark = rgb(o.color || c.dark);
  const glow = rgb(c.main);
  const gap = Math.max(1, Math.round(size / 230));
  const raw = ["water", "sand", "neon", "stencil", "paper-cutout"].includes(style) ? d.slice() : d;
  const at = (x: number, y: number) => 4 * (Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x)));
  const edge = (i: number, j: number) => Math.abs(raw[i + 3] - raw[j + 3]) + Math.abs(tone(raw, i) - tone(raw, j));
  const phase = Number(o.phase || 0) * Math.PI / 180;
  // closer than this the lines of an engraving run together to a grey in an icon
  const strokes = Math.min(82, size / 5);
  for (let y = 0; y < h; y++) {
    const v = y / size;
    const wave = Math.sin(146 * v + phase) + 0.65 * Math.sin(79 * v - phase);
    for (let x = 0; x < w; x++) {
      const i = 4 * (y * w + x);
      const u = x / size;
      const light = tone(raw, i);
      const gray = (a: number, b: number, c: number) => {
        d[i] = a;
        d[i + 1] = b;
        d[i + 2] = c;
      };
      if (style === "aged") {
        const faded = light * 0.77 + 36 + (rand() - 0.5) * 36 - 89 * ((x / w - 0.5) ** 2 + (y / h - 0.5) ** 2);
        gray(faded * 1.07 + 8, faded * 0.96, faded * 0.76);
      } else if (style === "paper-cutout") {
        // A narrow cast shadow at every cut, including where one piece sits on another.
        const j = at(x - gap, y - 2 * gap);
        const shadow = raw[j + 3] > 90 && edge(i, j) > 42 ? -39 : 0;
        const tooth = (rand() - 0.5) * 24 + 4 * Math.sin((u + v) * 870) + shadow;
        for (let k = 0; k < 3; k++) d[i + k] = Math.round(d[i + k] / 24) * 21 + 23 + tooth;
      } else if (style === "water" || style === "sand") {
        const sand = style === "sand";
        const dx = sand ? (rand() - 0.5) * 0.014 : 0.006 * (wave + Math.sin(36 * u + 57 * v + phase));
        const dy = sand ? (rand() - 0.5) * 0.014 : 0.004 * Math.cos(59 * u - 24 * v + phase);
        const j = at(x + Math.round(dx * size), y + Math.round(dy * size));
        const sparkle = sand ? (rand() - 0.48) * 121 : Math.max(0, (Math.cos(151 * v + 5 * Math.sin(u * 19 + v * 6) + phase) + wave * 0.17)) ** 8 * 43;
        gray(raw[j] * 0.8 + (sand ? 49 : 0) + sparkle, raw[j + 1] * 0.81 + (sand ? 29 : 31) + sparkle, raw[j + 2] * 0.8 + (sand ? 11 : 49) + sparkle);
        d[i + 3] = raw[j + 3];
      } else if (style === "engraving") {
        const cut = (a: number) => Math.abs(a - Math.round(a));
        const ink = cut((u + v) * strokes) < (1 - light / 255) * 0.45 || cut((u - v) * strokes) < 0.34 - light / 380;
        if (!ink) d[i + 3] = 0;
        else gray(dark[0], dark[1], dark[2]);
      } else {
        const line = Math.max(edge(i, at(x - gap, y)), edge(i, at(x, y - gap)), edge(i, at(x + gap, y)), edge(i, at(x, y + gap)));
        if (style === "neon") {
          const k = Math.min(1, line / 100);
          gray(glow[0] * k + 34 * k, glow[1] * k + 57 * k, glow[2] * k + 65 * k);
          d[i + 3] = Math.max(raw[i + 3] * 0.72, 255 * k);
        } else {
          if ((light > 139 && line < 78) || Math.abs((u + 0.18 * v) % 0.22 - 0.11) < 0.006) d[i + 3] = 0;
          gray(dark[0], dark[1], dark[2]);
        }
      }
    }
  }
  const result = createSurface(w, h);
  const g = result.getContext("2d");
  g.putImageData(original, 0, 0);
  if (style === "aged") {
    g.globalCompositeOperation = "source-atop";
    for (let i = 0; i < 16; i++) {
      g.fillStyle = `rgba(255,240,209,${0.08 + rand() * 0.18})`;
      g.fillRect(rand() * w, rand() * h, size * 0.0016, rand() * h);
    }
    for (let i = 0; i < 430; i++) g.fillRect(rand() * w, rand() * h, size * 0.002, size * 0.002);
  }
  return result;
}

export function finish(src: Surface, o: Record<string, string>, c: Swatches): Surface {
  const { style } = o;
  if (!style || styleGroups.drawing.includes(style)) return src;
  if (surfaces.includes(style)) return surfaceStyle(src, o, c);
  const { width: w, height: h } = src;
  const out = createSurface(w, h);
  const g = out.getContext("2d");
  const n = o.detail === "low" ? 34 : o.detail === "high" ? 106 : 66;
  const rand = lots(Number(o.seed || 1));
  if (styleGroups.screen.includes(style)) screen(g, src, style, c, style === "low-poly" ? Math.round(n * 0.48) : n);
  else if (style === "painting" || style === "expressionist") paint(g, src, style === "expressionist", rand, style === "painting" ? 1.55 * n : n);
  else if (style === "motion-blur") {
    for (let i = 24; i >= 0; i--) {
      g.globalAlpha = i ? 0.14 * (1 - i / 25) : 0.69;
      g.drawImage(image(src), -w * i / 165, 0);
    }
  } else if (style === "silhouette") {
    g.drawImage(image(src), 0, 0);
    g.globalCompositeOperation = "source-in";
    g.fillStyle = o.color || c.dark;
    g.fillRect(0, 0, w, h);
  } else {
    const made = plate(src, o, c, rand);
    if (style !== "paper-cutout" && style !== "neon") return made;
    const size = Math.min(w, h);
    if (style === "paper-cutout") {
      const rim = createSurface(w, h);
      const r = rim.getContext("2d");
      for (let i = 0; i < 12; i++) r.drawImage(image(made), Math.cos(i * Math.PI / 6) * size / 88, Math.sin(i * Math.PI / 6) * size / 88);
      r.globalCompositeOperation = "source-in";
      r.fillStyle = "#FFFAE6";
      r.fillRect(0, 0, w, h);
      g.shadowColor = "#18112A80";
      g.shadowOffsetX = size / 115;
      g.shadowOffsetY = size / 70;
      g.shadowBlur = size / 80;
      g.drawImage(image(rim), 0, 0);
      g.shadowColor = "transparent";
    } else {
      g.shadowBlur = size / 56;
      g.shadowColor = c.main;
    }
    g.drawImage(image(made), 0, 0);
  }
  return out;
}
