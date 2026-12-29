// What lies over a whole picture, whatever is in it: light, weather and colour. A place gets darker than those who stand in it, so that night is
// night and their names can still be read.
import { type Surface, createSurface, mix } from "./canvas.ts";
import type { Pen } from "./pen.ts";
import { lots } from "./scenes/common.ts";
import type { Light, Rect } from "./types.ts";

/** What each time of day leaves of the sky, of what is far away, of whoever is near, and of a drawing or a photo that is all of these at once. */
const TONES: Record<Light["tone"], { sky: string; far: string; near: string; all: string }> = {
  day: { sky: "#FFFFFF", far: "#FFFFFF", near: "#FFFFFF", all: "#FFFFFF" },
  dawn: { sky: "#B9AEE6", far: "#FFC49C", near: "#FFE9DE", all: "#FFD8C4" },
  dusk: { sky: "#62519E", far: "#FF935C", near: "#F4C9BC", all: "#DB9CA0" },
  night: { sky: "#131A44", far: "#2C3977", near: "#ABB8EC", all: "#6374BC" },
  dark: { sky: "#080A11", far: "#141722", near: "#5B6176", all: "#2E3342" },
};
/** A share of a light: while it changes there are two. */
export interface Lit { light: Light; share: number }
/** Something that is lit, or gives light. */
export interface Spot { r: Rect; lamp: boolean; a: number }
/** What kind of ground a scene has: a place with a horizon, one picture, or paper. */
export type Ground = { horizon: number } | "picture" | "paper";

const blend = (lit: Lit[], part: "sky" | "far" | "near" | "all"): string => {
  let [color, sum] = ["#FFFFFF", 0];
  for (const { light, share } of lit) {
    sum += share;
    if (sum > 0) color = mix(color, TONES[light.tone][part], share / sum);
  }
  return color;
};
export const isDay = (lit: Lit[], spots: Spot[]): boolean => !spots.length && lit.every(({ light, share }) => light.tone === "day" || share < 0.004);
/** How much of its light a place has left, 0 to 1. */
export const isDim = (lit: Lit[]): boolean => lit.reduce((sum, { light, share }) => sum + (/^(?:night|dark)$/.test(light.tone) ? share : 0), 0) > 0.5;

/** Soft things need few pixels: one for so many units of the picture, whatever its size. */
const FEW = 4;

/** Paints over the pictures of one film. */
export class Air {
  private small?: Surface;
  private map(pen: Pen): Surface {
    const [w, h] = [pen.W, pen.H].map((x) => Math.ceil(x / FEW));
    if (this.small?.width !== w || this.small.height !== h) this.small = createSurface(w, h);
    const g = this.small.getContext("2d");
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;
    g.filter = "none";
    g.imageSmoothingQuality = "medium";
    g.clearRect(0, 0, w, h);
    return this.small;
  }
  private over({ g, W, H }: Pen, map: Surface, how: GlobalCompositeOperation, a = 1): void {
    g.save();
    g.globalCompositeOperation = how;
    g.globalAlpha = a;
    g.imageSmoothingQuality = "low";
    g.drawImage(map as unknown as CanvasImageSource, 0, 0, W, H);
    g.restore();
  }

  /** The light on the ground alone, before anybody stands on it (`under`), or on all that is there. */
  light(pen: Pen, lit: Lit[], spots: Spot[], ground: Ground, under: boolean): void {
    if (isDay(lit, spots)) return;
    const place = typeof ground === "object";
    // words on paper have to be read by the same light as the paper
    if (under && !place) return;
    const map = this.map(pen);
    const g = map.getContext("2d");
    const { W, H } = pen;
    g.scale(map.width / W, map.height / H);
    if (under && place) {
      const [sky, far] = [blend(lit, "sky"), blend(lit, "far")];
      const fill = g.createLinearGradient(0, 0, 0, H);
      const horizon = Math.max(0.05, Math.min(0.95, ground.horizon / H));
      fill.addColorStop(0, sky);
      fill.addColorStop(horizon, far);
      fill.addColorStop(Math.min(1, horizon + 0.01), mix(far, sky, 0.4));
      fill.addColorStop(1, mix(far, sky, 0.75));
      g.fillStyle = fill;
    } else g.fillStyle = blend(lit, place ? "near" : ground === "picture" ? "all" : "near");
    g.fillRect(0, 0, W, H);
    for (const { r, lamp, a } of spots) {
      const [x, y] = [r.x + r.w / 2, r.y + r.h / 2];
      if (!lamp && under) this.beam(g, r, `rgba(255,252,240,${0.62 * a})`, 20);
      const wide = lamp ? Math.max(r.w, r.h) * 0.5 + (under ? 520 : 400) : Math.max(r.w, 200) * 0.62 + 70;
      const high = lamp ? wide : r.h * 0.62 + 70;
      const color = lamp ? "255,224,170" : "255,251,240";
      const strong = a * (under ? 0.75 : 1);
      g.save();
      g.translate(x, y);
      g.scale(1, high / wide);
      const glow = g.createRadialGradient(0, 0, 0, 0, 0, wide);
      glow.addColorStop(0, `rgba(${color},${strong})`);
      glow.addColorStop(lamp ? 0.2 : 0.62, `rgba(${color},${strong * (lamp ? 0.85 : 0.95)})`);
      glow.addColorStop(1, `rgba(${color},0)`);
      g.fillStyle = glow;
      g.beginPath();
      g.arc(0, 0, wide, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    this.over(pen, map, "multiply");
    if (under || !spots.length) return;
    // light that is in the air itself
    const glow = this.map(pen);
    const air = glow.getContext("2d");
    air.scale(glow.width / W, glow.height / H);
    for (const { r, lamp, a } of spots) {
      if (!lamp) {
        this.beam(air, r, `rgba(255,248,225,${0.17 * a})`, 26);
        continue;
      }
      const [x, y, far] = [r.x + r.w / 2, r.y + r.h * 0.42, Math.max(r.w, r.h) * 0.4 + 190];
      const shine = air.createRadialGradient(x, y, 0, x, y, far);
      shine.addColorStop(0, `rgba(255,196,104,${0.5 * a})`);
      shine.addColorStop(0.35, `rgba(255,176,84,${0.2 * a})`);
      shine.addColorStop(1, "rgba(255,160,70,0)");
      air.fillStyle = shine;
      air.fillRect(x - far, y - far, far * 2, far * 2);
    }
    this.over(pen, glow, "screen");
  }

  /** From somewhere above the picture down to the feet of `r`, and a pool of light around them. */
  private beam(g: Pen["g"], r: Rect, color: string, soft: number): void {
    const [x, foot, wide] = [r.x + r.w / 2, r.y + r.h - 24, Math.max(r.w, 190) * 0.62 + 40];
    g.save();
    g.filter = `blur(${Math.max(1, soft / FEW)}px)`;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(x - 46, -60);
    g.lineTo(x + 46, -60);
    g.lineTo(x + wide, foot);
    g.ellipse(x, foot, wide, wide * 0.2, 0, 0, Math.PI);
    g.lineTo(x - 46, -60);
    g.fill();
    g.restore();
  }

  /** Everything but `there` is out of focus and a little darker. */
  focus(pen: Pen, picture: Surface, there: Rect[], a: number): void {
    if (a <= 0.004) return;
    const map = this.map(pen);
    const g = map.getContext("2d");
    const { W, H } = pen;
    g.filter = `blur(${10 / FEW}px)`;
    // beyond the edge there is nothing, and a blur would let that in
    g.drawImage(picture as unknown as CanvasImageSource, -2, -2, map.width + 4, map.height + 4);
    g.filter = "none";
    g.fillStyle = "rgba(12,14,24,0.26)";
    g.fillRect(0, 0, map.width, map.height);
    g.scale(map.width / W, map.height / H);
    g.globalCompositeOperation = "destination-out";
    g.filter = `blur(${30 / FEW}px)`;
    g.fillStyle = "#000000";
    for (const r of there) {
      g.beginPath();
      g.roundRect(r.x - 44, r.y - 44, r.w + 88, r.h + 88, Math.min(r.w, r.h) * 0.3 + 44);
      g.fill();
    }
    this.over(pen, map, "source-over", a);
  }

  /** A colour that lies over all of the picture. */
  grade(pen: Pen, picture: Surface, grade: string): void {
    const { g, W, H } = pen;
    const itself = (filter: string) => {
      g.save();
      g.filter = filter;
      g.drawImage(picture as unknown as CanvasImageSource, 0, 0, W, H);
      g.restore();
    };
    const tint = (how: GlobalCompositeOperation, color: string) => {
      g.save();
      g.globalCompositeOperation = how;
      g.fillStyle = color;
      g.fillRect(0, 0, W, H);
      g.restore();
    };
    const edge = (color: string, a: number) => {
      const far = Math.hypot(W, H) / 2;
      const fill = g.createRadialGradient(W / 2, H / 2, far * 0.45, W / 2, H / 2, far);
      fill.addColorStop(0, `rgba(${color},0)`);
      fill.addColorStop(1, `rgba(${color},${a})`);
      g.fillStyle = fill;
      g.fillRect(0, 0, W, H);
    };
    if (grade === "noir") {
      itself("grayscale(1) contrast(1.18)");
      edge("0,0,0", 0.55);
    } else if (grade === "faded") {
      itself("sepia(0.5) contrast(0.9)");
      tint("lighten", "#2E2419");
      edge("60,34,10", 0.3);
    } else if (grade === "warm") {
      tint("soft-light", "rgba(255,140,40,0.42)");
      tint("multiply", "#FFF3DF");
      edge("90,40,0", 0.16);
    } else if (grade === "cold") {
      // a face keeps some of its red: without it, yellow would be olive
      itself("saturate(0.9)");
      tint("multiply", "#CDE2FF");
      tint("soft-light", "rgba(128,165,255,0.4)");
      edge("0,30,90", 0.3);
    } else if (grade === "dream") {
      const map = this.map(pen);
      const soft = map.getContext("2d");
      soft.filter = `blur(${22 / FEW}px)`;
      soft.drawImage(picture as unknown as CanvasImageSource, 0, 0, map.width, map.height);
      this.over(pen, map, "screen", 0.42);
      edge("255,255,255", 0.5);
    } else if (grade === "glamour") {
      // a stocking over the lens, and a lamp that likes everybody
      const map = this.map(pen);
      const soft = map.getContext("2d");
      soft.filter = `blur(${16 / FEW}px)`;
      soft.drawImage(picture as unknown as CanvasImageSource, 0, 0, map.width, map.height);
      this.over(pen, map, "screen", 0.2);
      itself("saturate(1.18) contrast(1.06)");
      tint("soft-light", "rgba(255,150,150,0.34)");
      edge("70,8,40", 0.26);
    }
  }
}

interface Fleck { x: number; y: number; /** How near it is. */ z: number; v: number; s: number; n: number }
const COUNT: Record<string, number> = { rain: 190, storm: 300, snow: 150, fog: 14, dust: 70, leaves: 24, sparks: 60, stars: 130, bubbles: 40, confetti: 110 };
const known = new Map<string, Fleck[]>();
/** The same ones in every process that draws a part of the film. */
function flecks(what: string): Fleck[] {
  let all = known.get(what);
  if (!all) {
    const next = lots(what.length * 97 + what.charCodeAt(1));
    all = Array.from({ length: COUNT[what] ?? 0 }, () => ({ x: next(), y: next(), z: next(), v: next(), s: next(), n: next() }));
    known.set(what, all);
  }
  return all;
}
/** From 0 to `long`, over and over. */
const round = (x: number, long: number) => ((x % long) + long) % long;

/** What falls, drifts or rises: what is far away behind everybody, and the rest in front (`near`). `t`: seconds since the scene began. */
export function weather(pen: Pen, what: string, t: number, a: number, near: boolean, dark: boolean): void {
  if (a <= 0.004) return;
  const { g, W, H, look } = pen;
  const all = flecks(what).filter(({ z }) => (what === "stars" ? !near : z > 0.45 === near));
  g.save();
  const levels = near ? [0.55, 0.75, 0.92] : [0.12, 0.35];
  const at = ({ z }: Fleck) => levels.reduce((best, level) => (Math.abs(level - z) < Math.abs(best - z) ? level : best));
  if (what === "rain" || what === "storm") {
    const wind = what === "storm" ? 0.36 : 0.14;
    g.strokeStyle = dark ? "#CFE0FF" : "#5F7FAA";
    g.lineCap = "round";
    for (const level of levels) {
      const [fast, long] = [1500 + 1100 * level, 30 + 62 * level];
      g.globalAlpha = a * (0.16 + 0.34 * level);
      g.lineWidth = 1.4 + 2 * level;
      g.beginPath();
      for (const fleck of all) if (at(fleck) === level) {
        const y = round(fleck.y * (H + 240) + t * fast * (0.9 + 0.2 * fleck.v), H + 240) - 120;
        const x = round(fleck.x * (W + 500) - y * wind, W + 500) - 250;
        g.moveTo(x, y);
        g.lineTo(x + long * wind, y - long);
      }
      g.stroke();
    }
    // lightning far away, and never fast enough to hurt anybody's eyes
    const since = round(t - 1.4, 7.3);
    if (what === "storm" && !near && t > 1.4 && since < 0.5) {
      g.globalAlpha = a * 0.55 * (1 - since / 0.5) ** 2;
      g.fillStyle = "#F2F6FF";
      g.fillRect(0, 0, W, H);
    }
  } else if (what === "snow") {
    g.fillStyle = dark ? "#FFFFFF" : "#FFFFFF";
    g.strokeStyle = "#9DB1CB";
    for (const level of levels) {
      g.globalAlpha = a * (0.55 + 0.4 * level);
      g.lineWidth = 1.2;
      g.beginPath();
      for (const fleck of all) if (at(fleck) === level) {
        const y = round(fleck.y * (H + 40) + t * (50 + 95 * level) * (0.8 + 0.4 * fleck.v), H + 40) - 20;
        const x = round(fleck.x * (W + 80) + 30 * Math.sin(t * (0.5 + fleck.s) + fleck.n * 20), W + 80) - 40;
        const r = 2 + 5.5 * level * (0.7 + 0.6 * fleck.n);
        g.moveTo(x + r, y);
        g.arc(x, y, r, 0, Math.PI * 2);
      }
      g.fill();
      if (!dark) g.stroke();
    }
  } else if (what === "fog") {
    // a veil, thickest where the ground ends far away, and banks that drift through it
    const [mist, thick] = [dark ? "104,118,156" : "228,234,242", a * (near ? 0.16 : 0.62)];
    const veil = g.createLinearGradient(0, 0, 0, H);
    for (const [at, share] of [[0, 0.8], [0.62, 1], [1, near ? 1 : 0.55]]) veil.addColorStop(at, `rgba(${mist},${thick * share})`);
    g.fillStyle = veil;
    g.fillRect(0, 0, W, H);
    for (const { x, y, z, v, s } of all) {
      const wide = 620 + 520 * s;
      const cx = round(x * (W + wide * 2) + t * (12 + 26 * v), W + wide * 2) - wide;
      const cy = H * (near ? 0.72 + 0.26 * y : 0.4 + 0.4 * y);
      g.save();
      g.translate(cx, cy);
      g.scale(1, 0.3);
      const fill = g.createRadialGradient(0, 0, 0, 0, 0, wide);
      const [color, strong] = [dark ? "150,162,196" : "246,249,252", a * (dark ? 0.4 : 0.8) * (near ? 0.6 : 1) * (0.6 + 0.4 * z)];
      fill.addColorStop(0, `rgba(${color},${strong})`);
      fill.addColorStop(1, `rgba(${color},0)`);
      g.fillStyle = fill;
      g.fillRect(-wide, -wide, wide * 2, wide * 2);
      g.restore();
    }
  } else if (what === "stars") {
    g.fillStyle = dark ? "#FFFFFF" : "#8C7A3C";
    for (const { x, y, z, v, n } of all) {
      g.globalAlpha = a * (0.3 + 0.6 * Math.abs(Math.sin(t * (0.35 + 0.8 * v) + n * 20)));
      g.beginPath();
      g.arc(x * W, y * H * 0.62, 1 + 2.4 * z ** 3, 0, Math.PI * 2);
      g.fill();
    }
  } else for (const { x, y, z, v, s, n } of all) {
    if (what === "dust") {
      g.globalAlpha = a * (0.15 + 0.55 * Math.abs(Math.sin(t * (0.4 + 0.5 * v) + n * 20)));
      g.fillStyle = dark ? "#FFEFC4" : "#A07A38";
      g.beginPath();
      g.arc(x * W + 46 * Math.sin(t * 0.23 + s * 20), round(y * H - t * (6 + 12 * v), H), 1.4 + 2.8 * z, 0, Math.PI * 2);
      g.fill();
    } else if (what === "sparks") {
      const life = round(t / (2.4 + 2.4 * v) + s, 1);
      const [px, py, r] = [x * W + 50 * Math.sin(life * 7 + n * 20), H * (1.02 - life * (0.4 + 0.6 * z)), (1.8 + 3.4 * z) * (1 - life * 0.7)];
      for (const [wide, strong] of [[3.4, 0.2], [1, 1]]) {
        g.globalAlpha = a * strong * (1 - life);
        g.fillStyle = strong < 1 ? "#FF7A2A" : dark ? "#FFC266" : "#F07A1E";
        g.beginPath();
        g.arc(px, py, r * wide, 0, Math.PI * 2);
        g.fill();
      }
    } else if (what === "bubbles") {
      const r = 6 + 22 * z * (0.6 + 0.6 * n);
      const [px, py] = [x * W + 22 * Math.sin(t * (0.6 + v) + s * 20), round(y * (H + 120) - t * (46 + 80 * z), H + 120) - 60];
      g.globalAlpha = a * (0.3 + 0.35 * z);
      g.lineWidth = 2.4;
      g.strokeStyle = dark ? "#D8F0FF" : "#4E8DB8";
      g.beginPath();
      g.arc(px, py, r, 0, Math.PI * 2);
      g.moveTo(px - r * 0.62 * Math.cos(0.4), py - r * 0.62 * Math.sin(0.4));
      g.arc(px, py, r * 0.62, Math.PI + 0.4, Math.PI * 1.5);
      g.stroke();
    } else {
      // leaves sail from side to side, and paper turns as it falls
      const leaf = what === "leaves";
      const size = leaf ? 13 + 17 * z : 8 + 7 * z;
      const py = round(y * (H + 80) + t * (leaf ? 62 + 70 * z : 130 + 120 * z), H + 80) - 40;
      const px = round(x * (W + 200) + (leaf ? 95 : 34) * Math.sin(t * (0.7 + v) + s * 20) - (leaf ? t * 34 : 0), W + 200) - 100;
      const turn = t * (0.8 + 2.2 * v) * (n > 0.5 ? 1 : -1) + s * 20;
      g.save();
      g.globalAlpha = a * 0.92;
      g.translate(px, py);
      g.rotate(turn);
      g.scale(1, leaf ? 0.55 + 0.45 * Math.sin(t * 1.3 + n * 20) : Math.cos(t * (3 + 3 * v) + n * 20));
      const colors = leaf ? ["#D9772B", "#B8462C", "#E0A63A", "#8C5A2B"] : [look.hi, look.alt, look.good, "#F2B632", "#E4572E"];
      g.fillStyle = colors[Math.floor(n * colors.length * 7) % colors.length];
      g.beginPath();
      if (leaf) {
        g.moveTo(-size, 0);
        g.quadraticCurveTo(0, -size * 0.95, size, 0);
        g.quadraticCurveTo(0, size * 0.95, -size, 0);
      } else g.rect(-size, -size * 0.55, size * 2, size * 1.1);
      g.fill();
      g.restore();
    }
  }
  g.restore();
}
