// Repeat one cached motif. A phase samples the same arrangement at any instant, including in reverse.
import type { Ctx, Picture } from "./canvas.ts";
import { lots } from "./scenes/common.ts";

export const arrangements = ["ring", "mandala", "spiral", "sunflower", "wave", "flock", "scatter", "wallpaper", "branches", "tunnel", "kaleidoscope", "echo"];

export function arrange(g: Ctx, pic: Picture, w: number, h: number, o: Record<string, string>): void {
  const small = Math.min(w, h);
  const count = Math.min(144, Math.max(1, Math.floor(Number(o.copies) || 12)));
  const scale = Math.min(4, Math.max(0.25, Number(o.scale) || 1));
  const phase = Number(o.phase || 0) * Math.PI / 180;
  const rand = lots(Number(o.seed ?? 1));
  const tau = Math.PI * 2;
  const stamp = (x: number, y: number, size: number, angle = 0, mirror = false, alpha = 1) => {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    if (mirror) g.scale(-1, 1);
    g.globalAlpha *= alpha;
    const s = size * scale;
    g.drawImage(pic, -s / 2, -s / 2, s, s);
    g.restore();
  };
  g.save();
  g.translate(w / 2, h / 2);
  const columns = Math.min(count, Math.ceil(Math.sqrt(count * w / h)));
  const rows = Math.ceil(count / columns);
  const cell = Math.min(w / columns, h / rows);
  // These two cover the whole frame, so that the last row gets what it lacks: an empty corner would look like a fault.
  const total = o.arrange === "wallpaper" || o.arrange === "scatter" ? columns * rows : count;
  for (let i = 0; i < total; i++) {
    const q = i / count;
    const t = (i + 0.5) / count;
    const angle = phase + q * tau;
    const ring = Math.min(small * 0.27, 2.34 * small / count);
    switch (o.arrange) {
      case "ring":
      case "mandala":
        stamp(Math.sin(angle) * small * 0.36, -Math.cos(angle) * small * 0.36, o.arrange === "ring" ? ring : small * 0.29, o.arrange === "ring" ? 0 : angle);
        break;
      case "spiral":
      case "sunflower": {
        const a = phase + (o.arrange === "spiral" ? t * tau * 2.4 : i * Math.PI * (3 - Math.sqrt(5)));
        // The outermost copy of a spiral is the largest. It stays inside, too.
        const r = small * (o.arrange === "spiral" ? 0.485 - Math.min(0.2, 0.55 / Math.sqrt(count)) : 0.415) * Math.sqrt(t);
        stamp(Math.cos(a) * r, Math.sin(a) * r, small * (o.arrange === "spiral" ? 1.1 * t : 0.72) / Math.sqrt(count), a);
        break;
      }
      case "wave":
      case "flock": {
        const y = o.arrange === "wave" ? 0.28 * Math.sin(angle) : Math.abs(t - 0.5) * 0.93 - 0.24 + Math.sin(2 * angle) * 0.038;
        stamp((t - 0.5) * w * 0.91, h * y, Math.min(w / count, small * 0.3), Math.cos(angle) * 0.4, o.arrange === "flock" && t < 0.5);
        break;
      }
      case "wallpaper":
      case "scatter": {
        const loose = o.arrange === "scatter";
        const x = ((i % columns) + 0.5 + (loose ? (rand() - 0.5) * 0.6 : 0)) * w / columns;
        const y = (Math.floor(i / columns) + 0.5 + (loose ? (rand() - 0.5) * 0.6 : 0)) * h / rows;
        stamp(x - w / 2, y - h / 2, cell * (loose ? 0.45 + 0.54 * rand() : 0.88), phase + (loose ? tau * rand() : 0), !loose && i % 2 === 1);
        break;
      }
      case "branches": {
        // Follow the bits of a node's index back to the trunk. No recursive explosion at large counts.
        let x = 0, y = small * 0.48, a = 0, length = small * 0.3;
        const path = (i + 1).toString(2).slice(1);
        for (const bit of path) {
          x += Math.sin(a) * length;
          y -= Math.cos(a) * length;
          length *= 0.66;
          a += (bit === "1" ? 1 : -1) * (0.58 + Math.sin(phase) * 0.31);
        }
        stamp(x + Math.sin(a) * length / 2, y - Math.cos(a) * length / 2, length * 1.2, a, i % 2 === 1);
        break;
      }
      case "tunnel":
        stamp(0, 0, small * (1 - q) ** 1.5, phase * (1 + q) + q * Math.PI, false, 0.8);
        break;
      case "kaleidoscope": {
        const a = tau / count;
        const r = Math.hypot(w, h) / 2;
        g.save();
        g.rotate(i * a);
        g.beginPath();
        g.moveTo(0, 0);
        g.arc(0, 0, r, -a / 2 - 0.001, a / 2 + 0.001);
        g.closePath();
        g.clip();
        stamp(small * 0.23, 0, small * 0.56, i % 2 ? Math.PI - phase : phase, i % 2 === 1);
        g.restore();
        break;
      }
      case "echo":
        stamp((q - 0.5) * w * 0.62, Math.sin(angle) * h * 0.16, small * (0.13 + q * 0.31), 0, false, 0.08 + q * 0.92);
        break;
    }
  }
  g.restore();
}
