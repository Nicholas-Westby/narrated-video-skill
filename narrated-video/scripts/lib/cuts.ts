// From one scene to the next, as two whole pictures: `enter: dissolve`, black, wipe, slide, iris, whip, star, clock, ripple, static.
import { type Surface, createSurface } from "./canvas.ts";
import { inOutCubic, inOutSine } from "./clock.ts";
import type { Pen, Point } from "./pen.ts";
import { lots } from "./scenes/common.ts";
import { SWITCH } from "./timeline.ts";
import type { Scene, Turn } from "./types.ts";

/** How long a scene takes to come. A memory needs its time. */
export const comesIn = ({ entry }: Scene): number => (entry?.way === "ripple" ? 1.4 : SWITCH);

const DIRECTION = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] } as const;
const seen = (picture: Surface) => picture as unknown as CanvasImageSource;

/** The new picture (`fresh`, what `pen` draws on) is there already, and `old`, which nobody needs any more, goes `p` of its way.
 *  `at`: what a circle opens on, or a zoom goes into. */
export function turn(pen: Pen, fresh: Surface, old: Surface, { way, side = "left" }: Turn, p: number, at: Point = [pen.W / 2, pen.H / 2]): void {
  const { g, W, H } = pen;
  const [dx, dy] = DIRECTION[side];
  /** Takes away what is gone of the old picture, with a soft edge. */
  const rub = (gone: (g: Pen["g"]) => CanvasGradient) => {
    const g = old.getContext("2d");
    g.save();
    g.setTransform(old.width / W, 0, 0, old.height / H, 0, 0);
    g.globalCompositeOperation = "destination-out";
    g.globalAlpha = 1;
    g.fillStyle = gone(g);
    g.fillRect(0, 0, W, H);
    g.restore();
  };
  g.save();
  g.imageSmoothingQuality = "low";
  if (way === "dissolve") {
    g.globalAlpha = 1 - inOutSine(p);
    g.drawImage(seen(old), 0, 0, W, H);
  } else if (way === "black") {
    // for half of the time the old one goes, and then the new one comes
    if (p < 0.45) g.drawImage(seen(old), 0, 0, W, H);
    g.globalAlpha = p < 0.45 ? inOutSine(p / 0.45) : 1 - inOutSine((p - 0.45) / 0.55);
    g.fillStyle = "#000000";
    g.fillRect(0, 0, W, H);
  } else if (way === "zoom") {
    const k = 1 + 1.9 * inOutCubic(Math.min(1, p / 0.8));
    g.globalAlpha = 1 - inOutSine(Math.max(0, Math.min(1, (p - 0.2) / 0.6)));
    g.translate(...at);
    g.scale(k, k);
    g.translate(-at[0], -at[1]);
    g.drawImage(seen(old), 0, 0, W, H);
  } else if (way === "wipe") {
    const [long, soft] = [dx ? W : H, 130];
    const edge = inOutSine(p) * (long + soft);
    // measured from the side that the edge comes from
    const from = (x: number): [number, number] => (dx ? [dx > 0 ? x : W - x, 0] : [0, dy > 0 ? x : H - x]);
    rub((g) => {
      const fill = g.createLinearGradient(...from(edge - soft), ...from(edge));
      fill.addColorStop(0, "#000000");
      fill.addColorStop(1, "rgba(0,0,0,0)");
      return fill;
    });
    g.drawImage(seen(old), 0, 0, W, H);
  } else if (way === "iris") {
    const far = Math.hypot(Math.max(at[0], W - at[0]), Math.max(at[1], H - at[1]));
    const r = Math.max(1, (far + 30) * inOutSine(p));
    rub((g) => {
      const fill = g.createRadialGradient(...at, 0, ...at, r);
      fill.addColorStop(0, "#000000");
      fill.addColorStop(Math.max(0, 1 - 26 / r), "#000000");
      fill.addColorStop(1, "rgba(0,0,0,0)");
      return fill;
    });
    g.drawImage(seen(old), 0, 0, W, H);
  } else if (way === "star" || way === "clock") {
    // what is left of the old picture lies around the hole
    const far = Math.hypot(Math.max(at[0], W - at[0]), Math.max(at[1], H - at[1]));
    const hole = () => {
      if (way === "clock") {
        g.moveTo(W / 2, H / 2);
        g.arc(W / 2, H / 2, Math.hypot(W, H), -Math.PI / 2, -Math.PI / 2 + inOutSine(p) * 2 * Math.PI);
        return void g.closePath();
      }
      // the waist of a star is narrow, and has to get past the corners, too
      const r = inOutSine(p) * far * 2.05;
      for (let n = 0; n < 10; n++) {
        const [a, long] = [(n * Math.PI) / 5 + (1 - p) * 0.9, n % 2 ? r * 0.52 : r];
        g.lineTo(at[0] + Math.sin(a) * long, at[1] - Math.cos(a) * long);
      }
      g.closePath();
    };
    g.save();
    g.beginPath();
    g.rect(0, 0, W, H);
    hole();
    g.clip("evenodd");
    g.drawImage(seen(old), 0, 0, W, H);
    g.restore();
    g.beginPath();
    hole();
    [g.strokeStyle, g.lineWidth, g.lineJoin] = [way === "star" ? pen.look.hi : "#FFFFFF", way === "star" ? 22 : 9, "round"];
    if (p < 0.98) g.stroke();
  } else if (way === "ripple") {
    // both swim, and in between one becomes the other
    const now = small(fresh, fresh.width, fresh.height);
    const [deep, soft] = [Math.sin(Math.PI * p) * W * 0.026, inOutSine(Math.max(0, Math.min(1, (p - 0.25) / 0.5)))];
    for (const [picture, a] of [[now, 1], [old, 1 - soft]] as const) if (a > 0.004) {
      const [k, high] = [picture.height / H, 5];
      g.globalAlpha = a;
      for (let y = 0; y < H; y += high) {
        const dx = Math.sin(y / 46 + p * 15) * deep + Math.sin(y / 17 - p * 11) * deep * 0.22;
        // beyond its edge it is the edge that one sees
        g.drawImage(seen(picture), 0, y * k, picture.width, high * k, dx - deep * 1.3, y, W + deep * 2.6, high + 0.6);
      }
    }
    g.globalAlpha = 1;
    const light = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) / 2);
    light.addColorStop(0, "rgba(255,255,255,0)");
    light.addColorStop(1, `rgba(255,255,255,${0.75 * Math.sin(Math.PI * p)})`);
    g.fillStyle = light;
    g.fillRect(0, 0, W, H);
  } else if (way === "static") {
    // nothing for a moment, as between two channels
    const step = Math.floor(p * 14);
    const lot = lots(step + 40);
    if (p < 0.4) g.drawImage(seen(old), 0, 0, W, H);
    const picture = p < 0.4 ? old : small(fresh, fresh.width, fresh.height);
    const [k, rough] = [picture.height / H, Math.min(1, 2.6 * Math.min(p, 1 - p))];
    for (let n = 0; n < 9; n++) {
      const [y, high] = [lot() * H, 20 + lot() * 90];
      g.drawImage(seen(picture), 0, y * k, picture.width, high * k, (lot() - 0.5) * W * 0.3 * rough, y, W, high);
    }
    const snow = createSurface(Math.ceil(W / 7), Math.ceil(H / 7));
    const s = snow.getContext("2d");
    for (let y = 0; y < snow.height; y++) for (let x = 0; x < snow.width; x += 1 + Math.floor(lot() * 3)) {
      const grey = Math.floor(lot() * 256);
      s.fillStyle = `rgb(${grey},${grey},${grey})`;
      s.fillRect(x, y, 3, 1);
    }
    g.globalAlpha = Math.min(1, rough * 1.25);
    g.imageSmoothingEnabled = false;
    g.drawImage(seen(snow), 0, 0, W, H);
  } else {
    // both move, the new one right behind the old one
    const long = dx ? W : H;
    const shift = inOutCubic(p) * long;
    const now = small(fresh, fresh.width, fresh.height);
    g.drawImage(seen(old), dx * shift, dy * shift, W, H);
    g.drawImage(seen(now), dx * (shift - W), dy * (shift - H), W, H);
    if (way === "whip") smear(pen, fresh, Boolean(dx), 12 * Math.min(p, 1 - p) ** 2);
  }
  g.restore();
}

/** A camera that is thrown around smears what it sees along its way: a blur of a squeezed picture, drawn wide again. */
export function smear({ g, W, H }: Pen, picture: Surface, sideways: boolean, fast: number): void {
  const few = 126 / fast;
  if (fast > 0.2) g.drawImage(seen(small(picture, sideways ? few : picture.width / 2, sideways ? picture.height / 2 : few, 1.3)), 0, 0, W, H);
}

/** A copy of a picture, of that size. */
function small(picture: Surface, width: number, height: number, blur = 0): Surface {
  const surface = createSurface(Math.ceil(width), Math.ceil(height));
  const g = surface.getContext("2d");
  g.imageSmoothingQuality = "high";
  if (blur) g.filter = `blur(${blur}px)`;
  g.drawImage(seen(picture), 0, 0, surface.width, surface.height);
  return surface;
}
