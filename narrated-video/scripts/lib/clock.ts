// Animation time. Everything that moves asks the clock how far along it is, and the clock remembers the
// earliest moment at which any answer can change. Until then the picture is identical, so the renderer sends
// the last frame again instead of drawing it: most of a narrated video is still, and this is what makes it cheap.

export type Ease = (x: number) => number;
export const linear: Ease = (x) => x;
export const outCubic: Ease = (x) => 1 - (1 - x) ** 3;
/** The gentlest way to change something large, such as a background: no moment of it is fast. */
export const inOutSine: Ease = (x) => (1 - Math.cos(Math.PI * x)) / 2;
export const inOutCubic: Ease = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
/** Overshoots by about 5% and settles. */
export const outBack: Ease = (x) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2;
/** By name, so that a drawing of somebody's own need not import them. */
const EASES = { linear, outCubic, inOutSine, inOutCubic, outBack };
export type EaseName = keyof typeof EASES;

export class Clock {
  t = 0;
  /** The earliest time at which the picture may differ from the one at `t`. */
  next = Infinity;

  set(t: number): void {
    this.t = t;
    this.next = Infinity;
  }

  /** Runs `draw` at another moment. `seen` says when a later one of that is seen in the film, if ever. */
  at(t: number, draw: () => void, seen: (t: number) => number): void {
    const { t: now, next } = this;
    this.set(t);
    draw();
    const then = this.next;
    this.set(now);
    this.next = Math.min(next, Math.max(now, seen(then)));
  }

  /** Progress, 0 to 1, of something that starts at `start` and takes `dur` seconds. */
  p(start: number, dur = 0.4, ease: Ease | EaseName = outCubic): number {
    const curve = typeof ease === "string" ? EASES[ease] : ease;
    if (!curve) throw new Error(`pen.p: there is no "${ease}"; use ${Object.keys(EASES).join(", ")}`);
    if (this.t < start) {
      if (start < this.next) this.next = start;
      return 0;
    }
    if (this.t >= start + dur) return 1;
    this.next = this.t;
    return curve((this.t - start) / dur);
  }

  /** Whether `start` has passed. */
  past(start: number): boolean {
    return this.p(start, 0) === 1;
  }

  /** Whether `t` lies in [start, end). */
  within(start: number, end: number): boolean {
    return this.past(start) && !this.past(end);
  }

  /** For motion that never settles, such as an idle bob: every frame is drawn. */
  live(): number {
    this.next = this.t;
    return this.t;
  }
}
