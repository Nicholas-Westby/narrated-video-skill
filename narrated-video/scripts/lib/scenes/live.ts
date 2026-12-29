// Numbers that run at their true speed: large, as on a mechanical counter, and small in the corner of the picture.
import { font } from "../canvas.ts";
import { inOutCubic } from "../clock.ts";
import type { Pen, TextStyle } from "../pen.ts";
import { totalAt } from "../rate.ts";
import type { Rate } from "../types.ts";

/** How long a digit takes to turn, in seconds. */
const ROLL = 0.18;
/** Changes in a second from which on nobody can read a digit. */
const FAST = 9;

/** The digits of a running number at a moment, from the left: each is on its `way` from `digit` to the next one, and `there` as far as it is
 *  needed by then. */
export function digitsAt({ per, places }: Rate, t: number, until: number): { k: number; often: number; digit: number; way: number; there: number }[] {
  return Array.from({ length: String(Math.floor(per * until)).length + places }, (_, i) => {
    const k = i - places;
    const often = per / 10 ** k;
    const now = often * t + 1e-6;
    // the part of its time in which it is on its way
    const share = often > FAST ? 0 : Math.min(0.6, ROLL * often);
    const [before, after] = [(now % 1) - 1 + share / 2, now < 1 ? share : (now % 1) + share / 2];
    const way = before > 0 ? inOutCubic(before / share) : after < share ? inOutCubic(after / share) : 0;
    const digit = Math.floor(now) - (way && before <= 0 ? 1 : 0);
    return { k, often, digit, way, there: k <= 0 || digit ? 1 : way };
  }).reverse();
}

/** A running number around (x, y). A digit turns when those behind it are full, half of its way before that moment and half after it: in no frame
 *  does it stand at a wrong one. A digit that turns too fast to be read is paler, so that it does not flicker, and one that is needed for the
 *  first time makes room for itself while it comes. `until` tells how many there will be. */
export function running(pen: Pen, rate: Rate, until: number, x: number, y: number, style: TextStyle): void {
  const { g, look } = pen;
  const t = Math.max(0, pen.clock.live());
  const { head, places } = rate;
  const tail = rate.tail.trim();
  const { size } = style;
  const cell = Math.max(...Array.from("0123456789", (digit) => pen.width(digit, style)));
  const [comma, point] = [",", "."].map((sign) => pen.width(sign, style));
  const small = { ...style, size: size * 0.45 };
  const digits = digitsAt(rate, t, until);
  const width = pen.width(head, style) + digits.reduce((sum, { k, there }) => sum + there * (cell + (k > 0 && k % 3 === 0 ? comma : 0)), places ? point : 0) + (tail ? size * 0.14 + pen.width(tail, small) : 0);
  let at = x - width / 2;
  // for the checks it is one number; what is seen is drawn below, digit by digit
  pen.text(totalAt(rate, t), x, y, { ...style, align: "center", alpha: 0 });
  const seen = g.globalAlpha;
  const put = (text: string, left: number, middle: number, alpha = 1, how = style) => {
    g.globalAlpha = seen * alpha;
    g.font = font(how.family ?? look.body, how.size, how.weight ?? 600);
    g.fillStyle = style.color ?? look.ink;
    g.textBaseline = "alphabetic";
    pen.writes = true;
    g.fillText(text, left, middle + size * 0.35);
    pen.writes = false;
  };
  const high = size * 1.06;
  g.save();
  g.beginPath();
  g.rect(at - 4, y - high / 2, width + 8, high);
  g.clip();
  put(head, at, y);
  at += pen.width(head, style);
  for (const { k, often, digit, way, there } of digits) {
    if (!there) continue;
    const fast = often > FAST;
    if (fast) put("8", at + (cell - pen.width("8", style)) / 2, y, 0.2);
    for (const [n, off] of [[digit, -way], [digit + 1, 1 - way]]) if (Math.abs(off) < 1 && (n > 0 || k <= 0)) put(String(n % 10), at + (cell - pen.width(String(n % 10), style)) / 2, y + off * high, fast ? 0.62 : 1);
    at += cell * there;
    if (k > 0 && k % 3 === 0) {
      put(",", at, y, there);
      at += comma * there;
    }
    if (k === 0 && places) {
      put(".", at, y);
      at += point;
    }
  }
  if (tail) put(tail, at + size * 0.14, y, 1, small);
  g.restore();
  g.globalAlpha = seen;
}

/** The size of the letters in the corner. */
export const CORNER = 44;
/** The running number on its plate in the corner, `right` being its right end: with its icon, and without a word about what it is. It moves ten
 *  times a second. When the voice points at it, it answers. After `gone`, only the plate is left, and fades. */
export function plate(pen: Pen, { icon, rate }: { icon: string; rate: Rate }, until: number, right: number, y: number, called: number[], gone = Infinity): void {
  const { clock } = pen;
  const tick = Math.floor(clock.t * 10 + 1e-6);
  clock.past((tick + 1) / 10);
  const style = { size: CORNER, weight: 750, color: "#FFFFFF" };
  const cell = Math.max(...Array.from("0123456789", (digit) => pen.width(digit, style)));
  const wideOf = (text: string) => Array.from(text, (sign) => (/\d/.test(sign) ? cell : pen.width(sign, style))).reduce((a, b) => a + b, 0);
  const mark = icon ? CORNER * 1.5 : 0;
  const w = wideOf(totalAt(rate, until)) + mark + CORNER * 1.3;
  const answer = called.reduce((most, t) => Math.max(most, Math.sin(Math.PI * pen.p(t, 0.9, "linear"))), 0);
  const left = clock.past(gone);
  pen.put(right - w / 2, y, { a: left ? 1 - pen.p(gone, 0.25) : 1, k: 1 + 0.22 * answer, dx: -0.11 * w * answer, dy: 6 * answer }, () => {
    const r = { x: right - w, y: y - CORNER * 0.88, w, h: CORNER * 1.76 };
    pen.box(r, r.h / 2, "#15181F", answer ? pen.look.mark : undefined, 6 * answer);
    if (left) return;
    if (icon) pen.icon(icon, r.x + CORNER * 1.15, y, CORNER * 1.25, true);
    const text = totalAt(rate, tick / 10);
    let at = right - CORNER * 0.65 - wideOf(text);
    for (const sign of text) {
      const own = /\d/.test(sign) ? cell : pen.width(sign, style);
      if (sign.trim()) pen.text(sign, at + own / 2, y, { ...style, align: "center" });
      at += own;
    }
  });
}
