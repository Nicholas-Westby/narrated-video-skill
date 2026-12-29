// What television lays over a picture. `overlay: rec`, cctv, vhs or night vision make it one that a camera has taken, and through binoculars, a
// telescope or a keyhole one sees only a part of it; `overlay: live` and `ticker:` belong to the channel and stay while the scenes change.
// And what is written on it at a word: {name: Ana Lee | Night cook}, {place: Harbour | 6:42 am}, {message: Ben | Where are you?}, {timer 30},
// {score: Ana 2, Ben 1}.
import { type Surface, createSurface } from "./canvas.ts";
import { inOutCubic, inOutSine, linear, outBack } from "./clock.ts";
import type { Pen, TextStyle } from "./pen.ts";
import { minutes } from "./numbers.ts";
import { captionY, floorOf, lots, safeArea, upright } from "./scenes/common.ts";
import { TYPED } from "./tv.ts";
import type { Direction, Rect } from "./types.ts";

const MONO = "JetBrains Mono";
const RED = "#D7263D";
/** How high the line of news is, in a wide picture. */
export const TICKER = 56;
/** Tapes and old cameras do not flicker with every picture of the film. */
const FLICKER = 12;
const seen = (picture: Surface) => picture as unknown as CanvasImageSource;
/** 75: 0:01:15 */
const elapsed = (seconds: number): string => {
  const all = Math.max(0, Math.floor(seconds + 1e-6));
  return `${Math.floor(all / 3600)}:${String(Math.floor(all / 60) % 60).padStart(2, "0")}:${String(all % 60).padStart(2, "0")}`;
};
/** For how long a slip about something later is there: to be read, and to be clicked. */
export const stays = ({ says = [] }: Pick<Direction, "says">): number => Math.max(5, Math.min(8, 2.4 + says.join(" ").length * 0.08));

export class Overlays {
  private kept = new Map<string, Surface>();

  /** Something as large as the picture that is painted only once. */
  private sheet({ W, H, S }: Pen, name: string, paint: (g: Pen["g"]) => void): Surface {
    const key = `${name} ${W} ${H} ${S}`;
    let sheet = this.kept.get(key);
    if (!sheet) {
      sheet = createSurface(Math.round(W * S), Math.round(H * S));
      const g = sheet.getContext("2d");
      g.scale(S, S);
      paint(g);
      this.kept.set(key, sheet);
    }
    return sheet;
  }

  /** The lines of an old screen. */
  private lines(pen: Pen, a: number): void {
    const { g, W, H } = pen;
    const sheet = this.sheet(pen, "lines", (g) => {
      g.fillStyle = "#000000";
      for (let y = 0; y < H; y += 5) g.fillRect(0, y, W, 2);
    });
    g.globalAlpha = a;
    g.drawImage(seen(sheet), 0, 0, W, H);
    g.globalAlpha = 1;
  }

  /** Grain that is another one with every step of the camera. */
  private grain(pen: Pen, step: number, a: number): void {
    const { g, W, H } = pen;
    const sheet = this.sheet(pen, "grain", (g) => {
      const lot = lots(11);
      for (let k = 0; k < 9000; k++) {
        g.fillStyle = lot() < 0.5 ? "#FFFFFF" : "#000000";
        g.fillRect(lot() * W, lot() * H, 3 + lot() * 5, 3);
      }
    });
    const lot = lots(step * 7 + 3);
    g.globalAlpha = a;
    const [x, y] = [lot() * W, lot() * H];
    for (const [dx, dy] of [[0, 0], [-W, 0], [0, -H], [-W, -H]]) g.drawImage(seen(sheet), x + dx, y + dy, W, H);
    g.globalAlpha = 1;
  }

  private shade({ g, W, H }: Pen, from: number, a: number): void {
    const far = Math.hypot(W, H) / 2;
    const fill = g.createRadialGradient(W / 2, H / 2, far * from, W / 2, H / 2, far);
    fill.addColorStop(0, "rgba(0,0,0,0)");
    fill.addColorStop(1, `rgba(0,0,0,${a})`);
    g.fillStyle = fill;
    g.fillRect(0, 0, W, H);
  }

  /** Letters as in the finder of a camera: they can be read on anything. */
  private write(pen: Pen, text: string, x: number, y: number, style: TextStyle): number {
    const { g } = pen;
    g.save();
    [g.shadowColor, g.shadowBlur, g.shadowOffsetY] = ["rgba(0,0,0,0.95)", 6 * pen.S, 1.5 * pen.S];
    const w = pen.text(text, x, y, { color: "#FFFFFF", ...style });
    g.restore();
    return w;
  }

  /** The four corners of what a camera takes, but none through a word that stands there. */
  private corners({ g, drawn }: Pen, { x, y, w, h }: Rect, long: number, line: number): void {
    const free = (left: number, top: number) => !drawn.some((one) => one.kind === "text" && one.alpha > 0.3 && one.x < left + long + 12 && one.x + one.w > left - 12 && one.y < top + long + 12 && one.y + one.h > top - 12);
    g.save();
    [g.strokeStyle, g.lineWidth, g.shadowColor, g.shadowBlur] = ["rgba(255,255,255,0.9)", line, "rgba(0,0,0,0.6)", 6];
    g.beginPath();
    for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) if (free(Math.min(cx, cx + dx * long), Math.min(cy, cy + dy * long))) {
      g.moveTo(cx + dx * long, cy);
      g.lineTo(cx, cy);
      g.lineTo(cx, cy + dy * long);
    }
    g.stroke();
    g.restore();
  }

  /** All that is not seen through a hole. */
  private hole(pen: Pen, name: string, open: (g: Pen["g"]) => void): void {
    const { g, W, H } = pen;
    const sheet = this.sheet(pen, name, (g) => {
      g.fillStyle = "#000000";
      g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = "destination-out";
      // the edge is as soft as anything that is too near to the eye
      for (const [width, a] of [[26, 0.25], [14, 0.4], [5, 0.7]]) {
        [g.strokeStyle, g.lineWidth, g.lineJoin] = [`rgba(0,0,0,${a})`, width, "round"];
        g.beginPath();
        open(g);
        g.stroke();
      }
      g.beginPath();
      open(g);
      g.fill();
    });
    g.drawImage(seen(sheet), 0, 0, W, H);
  }

  /** Makes a picture that is there already one that this camera has taken, `since` when. `low`: how much of it something else covers below. */
  over(pen: Pen, picture: Surface, { what, text = "" }: { what: string; text?: string }, since: number, low = 0): void {
    const { g, W, H, clock } = pen;
    const now = Math.max(0, clock.t - since);
    const itself = (filter: string) => {
      g.save();
      g.filter = filter;
      g.drawImage(seen(picture), 0, 0, W, H);
      g.restore();
    };
    const tint = (how: GlobalCompositeOperation, color: string) => {
      g.save();
      g.globalCompositeOperation = how;
      g.fillStyle = color;
      g.fillRect(0, 0, W, H);
      g.restore();
    };
    const step = Math.floor(now * FLICKER + 1e-6);
    const flickers = () => void clock.past(since + (step + 1) / FLICKER);
    pen.layer = "overlay";
    const tall = upright(pen);
    const frame = tall ? { x: 44, y: H * 0.075, w: W - 88, h: H * 0.66 } : { x: 38, y: 38, w: W - 76, h: H - 76 - low };
    const [right, top] = [frame.x + frame.w - 40, frame.y + 50];
    /** A time that runs, and below it what else the camera knows. */
    const counts = (size: number, head: string, below = "") => {
      clock.past(since + Math.floor(now + 1e-6) + 1);
      this.write(pen, head, right, top, { size: size * 1.15, weight: 800, align: "right", family: MONO });
      this.write(pen, elapsed(now), right, top + size * 1.55, { size, weight: 700, align: "right", family: MONO });
      if (below) this.write(pen, below, right, top + size * 3, { size, weight: 700, align: "right", family: MONO });
    };
    if (what === "rec") {
      this.corners(pen, frame, 74, 5);
      const on = Math.floor(now * 2 + 1e-6) % 2 === 0;
      clock.past(since + (Math.floor(now * 2 + 1e-6) + 1) / 2);
      counts(30, "REC", text);
      if (on) pen.disc(right - pen.width("REC", { size: 34.5, weight: 800, family: MONO }) - 26, top, 12, { fill: "#FF3B30" });
      // how much is left of its battery
      const [x, y] = [frame.x + frame.w - 104, frame.y + frame.h - 44];
      g.save();
      [g.strokeStyle, g.lineWidth, g.fillStyle, g.shadowColor, g.shadowBlur] = ["#FFFFFF", 4, "#FFFFFF", "rgba(0,0,0,0.6)", 6];
      g.strokeRect(x, y, 58, 28);
      g.fillRect(x + 61, y + 8, 6, 12);
      for (const k of [0, 1]) g.fillRect(x + 6 + k * 16, y + 6, 12, 16);
      g.restore();
    } else if (what === "cctv") {
      itself("grayscale(0.9) contrast(1.12) brightness(0.92)");
      tint("multiply", "#DCF3E4");
      this.lines(pen, 0.17);
      this.grain(pen, step, 0.07);
      this.shade(pen, 0.5, 0.55);
      flickers();
      counts(30, text || "CAM 1");
    } else if (what === "vhs") {
      this.tape(pen, picture, step);
      flickers();
      this.lines(pen, 0.07);
      counts(36, "PLAY", text);
      const w = pen.width("PLAY", { size: 41.4, weight: 800, family: MONO });
      pen.shape([[right - w - 50, top - 16], [right - w - 50, top + 16], [right - w - 22, top]], "#FFFFFF");
    } else if (what === "nightvision") {
      itself("grayscale(1) brightness(1.35) contrast(1.15)");
      tint("multiply", "#63F58A");
      this.grain(pen, step, 0.13);
      this.lines(pen, 0.1);
      this.shade(pen, 0.42, 0.85);
      flickers();
      if (text) this.write(pen, text, right, top, { size: 32, weight: 700, align: "right", family: MONO, color: "#C9FFD6" });
    } else if (what === "viewfinder") {
      this.corners(pen, frame, 48, 3);
      g.save();
      [g.strokeStyle, g.lineWidth, g.shadowColor, g.shadowBlur] = ["rgba(255,255,255,0.55)", 2, "rgba(0,0,0,0.45)", 4];
      g.beginPath();
      for (const k of [1, 2]) {
        g.moveTo(frame.x + (frame.w * k) / 3, frame.y);
        g.lineTo(frame.x + (frame.w * k) / 3, frame.y + frame.h);
        g.moveTo(frame.x, frame.y + (frame.h * k) / 3);
        g.lineTo(frame.x + frame.w, frame.y + (frame.h * k) / 3);
      }
      g.stroke();
      g.restore();
      this.write(pen, text || "1/125  f/2.8", right, top, { size: 30, weight: 700, align: "right", family: MONO });
    } else if (what === "binoculars") {
      const r = tall ? W * 0.3 : H * 0.47;
      const [x, y, off] = [W / 2, tall ? H * 0.4 : H * 0.5, r * 0.8];
      this.hole(pen, what, (g) => {
        g.arc(x - off, y, r, 0, 2 * Math.PI);
        g.moveTo(x + off + r, y);
        g.arc(x + off, y, r, 0, 2 * Math.PI);
      });
    } else if (what === "telescope") {
      this.hole(pen, what, (g) => g.arc(W / 2, tall ? H * 0.4 : H * 0.48, tall ? W * 0.48 : H * 0.46, 0, 2 * Math.PI));
    } else if (what === "keyhole") {
      const k = tall ? W / 700 : H / 1080;
      const [x, y] = [W / 2, tall ? H * 0.36 : H * 0.36];
      this.hole(pen, what, (g) => {
        g.arc(x, y, 330 * k, Math.PI * 0.68, Math.PI * 0.32);
        g.lineTo(x + 330 * k, y + 640 * k);
        g.lineTo(x - 330 * k, y + 640 * k);
        g.closePath();
      });
    }
  }

  /** A tape: its colours do not lie where they belong, and something rolls through the picture. */
  private tape(pen: Pen, picture: Surface, step: number): void {
    const { g, W, H } = pen;
    const small = createSurface(Math.ceil(picture.width / 2), Math.ceil(picture.height / 2));
    const s = small.getContext("2d");
    g.save();
    g.filter = "saturate(1.35) contrast(0.93) brightness(1.03)";
    g.drawImage(seen(picture), 0, 0, W, H);
    g.filter = "none";
    for (const [color, dx] of [["#FF2030", 9], ["#1838FF", -9]] as const) {
      s.globalCompositeOperation = "source-over";
      s.drawImage(seen(picture), 0, 0, small.width, small.height);
      s.globalCompositeOperation = "multiply";
      s.fillStyle = color;
      s.fillRect(0, 0, small.width, small.height);
      g.globalCompositeOperation = "lighten";
      g.globalAlpha = 0.75;
      g.drawImage(seen(small), dx, 0, W, H);
    }
    [g.globalCompositeOperation, g.globalAlpha] = ["source-over", 1];
    const lot = lots(step + 5);
    const strip = (y: number, h: number, dx: number) => {
      const k = picture.height / H;
      g.drawImage(seen(picture), 0, Math.max(0, y) * k, picture.width, h * k, dx, Math.max(0, y), W, h);
      for (let n = 0; n < h * 0.9; n++) {
        g.fillStyle = `rgba(255,255,255,${0.25 + lot() * 0.55})`;
        g.fillRect(lot() * W, y + lot() * h, 12 + lot() * 90, 2.5);
      }
    };
    // where two turns of the head meet, and the last lines, which no tape has ever got right
    const roll = 1.2 - ((step / FLICKER) * 0.17) % 1.5;
    if (roll < 1) strip(roll * H, 42, 16 + lot() * 16);
    strip(H - 15, 15, 34 + lot() * 24);
    g.restore();
  }

  /** The sign of a channel: it is on the air right now, and from where. `low`: something else is in the corner. */
  live(pen: Pen, text: string, low: boolean): void {
    const { clock } = pen;
    pen.layer = "overlay";
    const y = (upright(pen) ? safeArea(pen, true).y - 58 : 70) + (low ? 86 : 0);
    const right = pen.W - (upright(pen) ? 64 : 56);
    const style = { size: 30, weight: 700 };
    const w = pen.width("LIVE", { size: 32, weight: 800 }) + 74;
    const more = text ? Math.min(pen.W * 0.36, pen.width(text, style) + 44) : 0;
    if (more) {
      pen.box({ x: right - more, y: y - 28, w: more, h: 56 }, 0, "rgba(12,15,22,0.88)");
      pen.block(text, { x: right - more + 20, y: y - 26, w: more - 40, h: 52 }, { ...style, min: 18, lines: 1, color: "#FFFFFF", valign: "middle" });
    }
    pen.box({ x: right - more - w, y: y - 28, w, h: 56 }, 0, RED);
    pen.text("LIVE", right - more - 20, y, { size: 32, weight: 800, color: "#FFFFFF", align: "right" });
    clock.past(Math.floor(clock.t + 1e-6) + 1);
    pen.disc(right - more - w + 30, y, 9, { fill: Math.floor(clock.t + 1e-6) % 2 ? "rgba(255,255,255,0.45)" : "#FFFFFF" });
  }

  /** The news that run along the lower edge all the time. */
  ticker(pen: Pen, all: string[]): void {
    const { W, H, look } = pen;
    pen.layer = "overlay";
    const tall = upright(pen);
    const r = { x: 0, y: tall ? captionY(pen) + 78 : H - TICKER, w: W, h: tall ? 72 : TICKER };
    const size = tall ? 36 : 30;
    pen.box(r, 0, "#0C0F16");
    pen.box({ ...r, h: 4 }, 0, look.hi);
    const label = pen.width("NEWS", { size, weight: 800 }) + 48;
    const gap = size * 2.6;
    const style = { size, weight: 600, color: "#FFFFFF" };
    const wide = all.map((text) => pen.width(text, style) + gap);
    const whole = wide.reduce((a, b) => a + b, 0);
    pen.clip({ x: label, y: r.y, w: W - label, h: r.h }, () => {
      let x = W - ((pen.clock.live() * 150 + W * 0.7) % whole) - whole * Math.ceil(W / whole);
      for (let i = 0; x < W; i = (i + 1) % all.length) {
        if (x + wide[i] > label) {
          pen.text(all[i], x, r.y + r.h / 2 + 2, style);
          pen.disc(x + wide[i] - gap / 2, r.y + r.h / 2 + 2, 5, { fill: look.hi });
        }
        x += wide[i];
      }
    });
    pen.box({ x: 0, y: r.y, w: label, h: r.h }, 0, RED);
    pen.text("NEWS", label / 2, r.y + r.h / 2 + 2, { size, weight: 800, color: "#FFFFFF", align: "center" });
  }

  /** Who somebody is, on a plate that comes in from the left. Returns how high it is. `beside`: in a picture that has stopped, large, next to
   *  whoever that is there. */
  name(pen: Pen, [name, role]: string[], from: number, until: number, bottom: number, beside?: Rect | true): number {
    const { look } = pen;
    const p = pen.p(from, 0.4, inOutCubic) * (1 - pen.p(until - 0.3, 0.3, inOutCubic));
    const [size, small] = beside ? [84, 46] : [46, 32];
    const edge = upright(pen) ? 64 : 84;
    const free = typeof beside === "object" && !upright(pen) ? Math.max(beside.x - 60, pen.W - beside.x - beside.w - 60) - edge : 0;
    const most = (free > 500 ? free : pen.W - edge * 2) - 60;
    const head = pen.fit(name, { w: most, h: size * 1.4 }, { size, weight: 800, min: 26, lines: 1 });
    const below = role ? pen.fit(role, { w: most, h: small * 1.4 }, { size: small, weight: 600, min: 20, lines: 1 }) : undefined;
    const [a, b] = [{ w: head.width + size, h: size * 1.62 }, below && { w: below.width + size * 0.9, h: small * 1.62 }];
    const high = a.h + (b?.h ?? 0);
    if (p <= 0) return high;
    pen.layer = "overlay";
    const wide = Math.max(a.w, b?.w ?? 0);
    const right = typeof beside === "object" ? beside.x + beside.w + 60 : 0;
    const x = free <= 500 ? edge : pen.W - edge - right >= free - 1 ? right : (beside as Rect).x - 60 - wide;
    const y = free > 500 ? Math.min(bottom - high, (beside as Rect).y + (beside as Rect).h * 0.5) : bottom - high;
    pen.clip({ x, y: y - 4, w: (wide + 14) * p, h: high + 8 }, () => {
      const dx = (p - 1) * 60;
      pen.box({ x: x + dx, y, w: a.w, h: a.h }, 0, look.hi);
      pen.text(head.lines[0], x + dx + size * 0.5, y + a.h / 2, { size: head.size, weight: 800, color: look.hiInk });
      if (!b || !below) return;
      pen.box({ x: x + dx, y: y + a.h, w: b.w, h: b.h }, 0, "#10141C");
      pen.text(below.lines[0], x + dx + size * 0.45, y + a.h + b.h / 2, { size: below.size, weight: 600, color: "#FFFFFF" });
    });
    return high;
  }

  /** Where a slip is: it hangs from the upper edge, above all that a scene may use. `plate`: that of a title, which reaches up there; `corner`: the
   *  room of what else stands in the line of the title. */
  private slipAt(pen: Pen, [text, time]: string[], plate: Rect | undefined, corner: number) {
    const tall = upright(pen);
    const { x, y } = safeArea(pen, true);
    const lay = (h: number, size: number) => {
      const when = time ? `at ${time}` : "";
      const left = h * 0.5 + size * 0.9 + (when ? pen.width(when, { size, weight: 800 }) + 20 : size * 0.12);
      const after = when ? size * 1.5 : 22;
      const what = pen.fit(text, { w: pen.W * (tall ? 0.86 : 0.7) - left - 22 - after, h }, { size, weight: 600, min: 26, lines: 1 });
      return { r: { x, y: tall ? y - h - 14 : 0, w: left + 22 + what.width + after, h }, left, when, what, size };
    };
    const usual = lay(tall ? 70 : 60, tall ? 38 : 32);
    if (tall || !plate?.w) return usual;
    const beside = plate.x + plate.w + 28;
    // next to it, or else over nothing but its upper rim
    return beside + usual.r.w < pen.W - corner - 76 ? { ...usual, r: { ...usual.r, x: beside } } : lay(Math.min(60, plate.y + 8), 30);
  }

  /** When an answer comes, for those who would ask for it now. */
  slip(pen: Pen, says: string[], from: number, until: number, plate: Rect | undefined, corner: number): void {
    const { g, look } = pen;
    const { r, left, when, what, size } = this.slipAt(pen, says, plate, corner);
    const p = pen.p(from, 0.35, inOutCubic) * (1 - pen.p(until - 0.3, 0.3, inOutCubic));
    if (p <= 0) return;
    pen.layer = "slip";
    const tall = upright(pen);
    pen.put(0, (p - 1) * (tall ? 30 : r.h), tall ? { a: p } : {}, () => {
      // at the edge, its upper corners are out of the picture
      const all = tall ? r : { ...r, y: r.y - 30, h: r.h + 30 };
      pen.box(all, 16, "#10141C");
      pen.clip({ ...all, w: left }, () => pen.box(all, 16, look.hi));
      const [cx, cy, d] = [r.x + r.h * 0.5, r.y + r.h / 2, size * 0.5];
      pen.disc(cx, cy, d, { fill: look.hiInk });
      [g.strokeStyle, g.lineWidth, g.lineCap] = [look.hi, d * 0.26, "round"];
      g.beginPath();
      g.moveTo(cx, cy - d * 0.06);
      g.lineTo(cx, cy + d * 0.48);
      g.moveTo(cx, cy - d * 0.48);
      g.lineTo(cx, cy - d * 0.47);
      g.stroke();
      if (when) pen.text(when, cx + size * 0.9, cy + 1, { size, weight: 800, color: look.hiInk });
      pen.text(what.lines[0], r.x + left + 22, cy + 1, { size: what.size, weight: 600, color: "#FFFFFF" });
      if (!when) return;
      const [tip, high] = [r.x + r.w - size * 0.55, size * 0.24];
      [g.strokeStyle, g.lineWidth, g.lineJoin] = ["#FFFFFF", size * 0.12, "round"];
      g.beginPath();
      for (const [x, y] of [[tip - high, cy - high], [tip, cy], [tip - high, cy + high]]) g.lineTo(x, y);
      g.stroke();
    });
  }

  /** Where and when, letter by letter. */
  place(pen: Pen, all: string[], from: number, until: number, bottom: number): number {
    const { clock } = pen;
    const size = upright(pen) ? 46 : 44;
    const x = upright(pen) ? 64 : 84;
    const high = all.length * size * 1.6;
    const gone = pen.p(until - 0.25, 0.25, linear);
    if (!clock.past(from) || gone >= 1) return high;
    pen.layer = "overlay";
    let left = Math.floor((clock.t - from) * TYPED + 1e-6);
    const letters = all.join("").length;
    if (left < letters) clock.past(from + (left + 1) / TYPED);
    // the mark at which it is written blinks for as long as it is there
    const blinks = Math.floor((clock.t - from) * 2.5);
    clock.past(from + (blinks + 1) / 2.5);
    pen.put(0, 0, { a: 1 - gone }, () => {
      for (const [i, line] of all.entries()) {
        const shown = line.slice(0, Math.max(0, left));
        const last = left <= line.length || i === all.length - 1;
        if (left < 0 || (i && !left)) break;
        left -= line.length;
        const style = { size: i ? size * 0.82 : size, weight: 700, family: MONO, color: "#FFFFFF" };
        const y = bottom - high + (i + 0.5) * size * 1.6;
        const fit = Math.min(1, (pen.W - x * 2 - 50) / pen.width(line, style));
        const w = pen.width(shown, style) * fit;
        pen.box({ x, y: y - size * 0.78, w: w + 28 + size * 0.7, h: size * 1.5 }, 0, "rgba(8,10,16,0.86)");
        if (shown) pen.text(shown, x + 16, y, { ...style, size: style.size * fit });
        if (last && blinks % 2 === 0) pen.box({ x: x + 20 + w, y: y - size * 0.4, w: size * 0.42, h: size * 0.82 }, 0, "#FFFFFF");
        if (last) break;
      }
    });
    return high;
  }

  /** Messages on a telephone, the newest at the bottom: those of others on the left of their column, mine on the right. */
  messages(pen: Pen, all: { who: string; text: string; t: number }[], side: "left" | "right", top: number): void {
    const { clock } = pen;
    const tall = upright(pen);
    const [most, edge] = [tall ? pen.W * 0.74 : Math.min(700, pen.W * 0.38), tall ? 64 : 84];
    const right = side === "right" ? pen.W - edge : edge + most;
    const style = { size: tall ? 42 : 36, weight: 600, min: 26, lines: 4 };
    let bottom = floorOf(pen) - 44;
    pen.layer = "overlay";
    for (let i = all.length - 1; i >= 0 && bottom > (side === "right" ? top : safeArea(pen, true).y) + 90; i--) {
      const { who, text, t } = all[i];
      if (!clock.past(t)) continue;
      const mine = /^(?:me|i|you|us)$/i.test(who);
      const fitted = pen.fit(text, { w: most * 0.86 - 60, h: 260 }, style);
      const named = !mine && who && all[i - 1]?.who !== who ? 36 : 0;
      const [w, h] = [Math.max(fitted.width, named && pen.width(who, { size: 27, weight: 800 })) + 60, fitted.height + 34 + named];
      const p = pen.p(t, 0.32, outBack);
      const x = mine ? right - w : right - most;
      // the ones before it make room
      const y = bottom - h * Math.min(1, pen.p(t, 0.25));
      pen.put(mine ? right : right - most, y + h, { k: 0.6 + 0.4 * p, a: pen.p(t, 0.15) }, () => {
        pen.box({ x, y, w, h }, 30, mine ? "#2F7DE1" : "#ECEEF3");
        pen.shape(mine ? [[right - 34, y + h - 4], [right + 10, y + h + 12], [right - 8, y + h - 34]] : [[x + 34, y + h - 4], [x - 10, y + h + 12], [x + 8, y + h - 34]], mine ? "#2F7DE1" : "#ECEEF3");
        if (named) pen.text(who, x + 30, y + 34, { size: 27, weight: 800, color: "#1D5FB8" });
        fitted.lines.forEach((line, n) => pen.text(line, x + 30, y + 17 + named + (n + 0.5) * fitted.size * fitted.lh, { size: fitted.size, weight: 600, color: mine ? "#FFFFFF" : "#14171F" }));
      });
      bottom = y - 16;
    }
  }

  /** What is left of a time, in the corner. Returns how far down it reaches. */
  timer(pen: Pen, seconds: number, from: number, top: number): number {
    const { clock } = pen;
    const left = Math.max(0, Math.ceil(seconds - (clock.t - from) - 1e-6));
    if (left) clock.past(from + seconds - left + 1);
    const hot = left <= 5;
    // each of the last seconds is felt
    const beat = hot && left ? 1 + 0.12 * (1 - pen.p(from + seconds - left, 0.35)) : 1;
    pen.layer = "overlay";
    const style = { size: 66, weight: 800, family: MONO };
    const w = pen.width(minutes(seconds), style) + 52;
    const right = pen.W - (upright(pen) ? 64 : 56);
    const r = { x: right - w, y: top, w, h: 98 };
    pen.put(r.x + w / 2, r.y + 49, { ...pen.enter(from), k: beat }, () => {
      pen.box(r, 16, hot ? RED : "#10141C");
      pen.text(minutes(left), r.x + w / 2, r.y + 50, { ...style, color: "#FFFFFF", align: "center" });
    });
    return r.y + r.h + 18;
  }

  /** Who has how many points. What has changed is seen to change. */
  score(pen: Pen, all: { rows: [string, string][]; t: number }[], top: number): number {
    const now = all.findLast(({ t }) => pen.clock.past(t));
    if (!now) return top;
    const before = all[all.indexOf(now) - 1]?.rows ?? [];
    const style = { size: 36, weight: 700 };
    const most = pen.W * 0.3;
    const [names, points] = [0, 1].map((i) => Math.min(most, Math.max(...now.rows.map((row) => pen.width(row[i], { size: i ? 40 : 36, weight: i ? 800 : 700 })))));
    const w = names + Math.max(70, points + 40) + 44;
    const right = pen.W - (upright(pen) ? 64 : 56);
    pen.layer = "overlay";
    pen.put(right, top, all.indexOf(now) ? {} : pen.enter(now.t), () => now.rows.forEach(([name, n], i) => {
      const r = { x: right - w, y: top + i * 66, w, h: 62 };
      pen.box(r, 0, "#10141C");
      pen.block(name, { x: r.x + 22, y: r.y, w: names + 4, h: r.h }, { ...style, min: 20, lines: 1, color: "#FFFFFF", valign: "middle" });
      const cell = { x: r.x + names + 44, y: r.y, w: w - names - 44, h: r.h };
      const old = before.find(([who]) => who === name)?.[1];
      const pop = old !== undefined && old !== n ? 1 + 0.45 * (1 - pen.p(now.t, 0.5, inOutSine)) : 1;
      pen.box(cell, 0, pen.look.hi);
      pen.put(cell.x + cell.w / 2, cell.y + cell.h / 2, { k: pop }, () => pen.text(n, cell.x + cell.w / 2, cell.y + cell.h / 2, { size: 40, weight: 800, color: pen.look.hiInk, align: "center" }));
    }));
    return top + now.rows.length * 66 + 18;
  }

  /** Takes the colour out of a picture that has stopped, `p` of it, and leaves one of those who are in it as they are. `cut`: `only` shows nobody
   *  else; if not, it is all of the picture, of which the part around `r` keeps its colour. */
  star(pen: Pen, picture: Surface, only: Surface, r: Rect, cut: boolean, p: number, up: number): void {
    const { g, W, H, S } = pen;
    g.save();
    g.filter = `grayscale(${p}) brightness(${1 - 0.12 * p}) contrast(${1 + 0.08 * p})`;
    g.drawImage(seen(picture), 0, 0, W, H);
    g.filter = "none";
    // whoever it is comes a little nearer
    const [x, y, k] = [r.x + r.w / 2, r.y + r.h, 1 + 0.05 * up];
    g.translate(x, y);
    g.scale(k, k);
    g.translate(-x, -y);
    if (cut) {
      const edge = this.sheet(pen, "edge", () => {});
      const on = edge.getContext("2d");
      on.save();
      on.globalCompositeOperation = "source-over";
      on.clearRect(0, 0, W, H);
      on.drawImage(seen(only), 0, 0, W, H);
      on.globalCompositeOperation = "source-in";
      on.fillStyle = "#FFFFFF";
      on.fillRect(0, 0, W, H);
      on.restore();
      g.globalAlpha = p;
      for (let i = 0; i < 16; i++) g.drawImage(seen(edge), Math.cos((i * Math.PI) / 8) * 9, Math.sin((i * Math.PI) / 8) * 9, W, H);
      g.globalAlpha = 1;
    } else {
      const m = 18;
      const box = { x: r.x - m, y: r.y - m, w: r.w + 2 * m, h: r.h + 2 * m };
      g.beginPath();
      g.roundRect(box.x, box.y, box.w, box.h, 26);
      [g.strokeStyle, g.lineWidth, g.globalAlpha] = ["#FFFFFF", 14, p];
      g.stroke();
      g.globalAlpha = 1;
      g.clip();
    }
    g.drawImage(seen(only), 0, 0, only.width, only.height, 0, 0, only.width / S, only.height / S);
    g.restore();
  }

  /** What twinkles on a star, or anywhere in a picture that is one. */
  sparkles(pen: Pen, r: Rect | undefined, since: number): void {
    const { g, W, H, clock } = pen;
    const step = Math.floor((clock.t - since) * 15 + 1e-6);
    clock.past(since + (step + 1) / 15);
    const now = step / 15;
    const lot = lots(23);
    const box = r ? { x: r.x - r.w * 0.25, y: r.y - r.h * 0.12, w: r.w * 1.5, h: r.h * 0.9 } : { x: W * 0.05, y: H * 0.08, w: W * 0.9, h: H * 0.6 };
    g.save();
    [g.fillStyle, g.shadowColor, g.shadowBlur] = ["#FFFFFF", "rgba(255,240,200,0.9)", 14 * pen.S];
    for (let i = 0; i < 16; i++) {
      const [x, y, size, phase, pace] = [lot(), lot(), 16 + lot() * 30, lot() * 6.3, 1.6 + lot() * 1.8];
      const k = Math.max(0, Math.sin(now * pace + phase)) ** 6;
      if (k < 0.05) continue;
      const [cx, cy, far] = [box.x + x * box.w, box.y + y * box.h, size * k * 1.4];
      g.beginPath();
      for (let n = 0; n < 8; n++) {
        const a = (n * Math.PI) / 4;
        const reach = n % 2 ? far * 0.13 : far;
        g.lineTo(cx + Math.sin(a) * reach, cy - Math.cos(a) * reach);
      }
      g.fill();
    }
    g.restore();
  }

  /** The light of a photographer. */
  flash({ g, W, H, clock }: Pen, t: number): void {
    const p = clock.p(t, 0.5, linear);
    if (p <= 0 || p >= 1) return;
    g.fillStyle = `rgba(255,255,255,${(1 - p) ** 2})`;
    g.fillRect(0, 0, W, H);
  }

  /** A band in the colour of the film that crosses the picture, and for a moment hides all of it: `p` of its way. */
  band({ g, W, H, look }: Pen, p: number, back: boolean): void {
    if (p <= 0 || p >= 1) return;
    const lean = H * 0.3;
    const long = W * 1.35 + lean;
    const x = (back ? 1 - p : p) * (W + long) - long;
    for (const [at, wide, color] of [[0, long, look.hi], [long * 0.07, long * 0.86, "#10141C"]] as const) {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(x + at + lean, 0);
      g.lineTo(x + at + wide, 0);
      g.lineTo(x + at + wide - lean, H);
      g.lineTo(x + at, H);
      g.fill();
    }
  }

  /** What is seen again. */
  again(pen: Pen, top: number): void {
    pen.layer = "overlay";
    const right = pen.W - (upright(pen) ? 64 : 56);
    const w = pen.width("REPLAY", { size: 38, weight: 800 }) + 96;
    pen.box({ x: right - w, y: top, w, h: 66 }, 0, pen.look.hi);
    pen.text("REPLAY", right - 24, top + 34, { size: 38, weight: 800, color: pen.look.hiInk, align: "right" });
    const [x, y] = [right - w + 22, top + 33];
    for (const dx of [0, 20]) pen.shape([[x + dx + 18, y - 13], [x + dx, y], [x + dx + 18, y + 13]], pen.look.hiInk);
  }
}
