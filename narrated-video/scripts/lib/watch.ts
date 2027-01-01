// Looks over the shoulder of whoever draws. Every line, shape and word that reaches the canvas is noted with its place, also in a drawing that
// was written by hand, so that `lint.ts` can tell when a line runs through a word or a word stands out of its box. A frame can be drawn
// once more without one of them, or without all words: that shows what is behind it, and whether anybody sees it at all.
import type { Ctx } from "./canvas.ts";
import type { Drawn, Pen, Point } from "./pen.ts";
import type { Rect } from "./types.ts";

export interface Mark {
  fill: boolean;
  /** A picture: only its box is known, not what of it can be seen through. */
  image?: boolean;
  /** Filled so that a shape in it is a hole. */
  holes?: boolean;
  /** Its lines, in units of the picture. */
  paths: Point[][];
  /** The middle of a box that is so thin that it is a line. */
  thin?: [Point, Point];
  wide: number;
  alpha: number;
  layer: string;
  box: Rect;
  /** The part of the picture in which it can be seen, unless that is all of it. */
  window?: Rect;
}

/** Something drawn. A word between wide gaps also knows the whole `line`, to which a marker or a line that strikes it out may belong. */
export interface Seen extends Drawn { line?: Drawn }

/** All that moves or turns what is drawn next. */
const MOVES = /^(translate|rotate|scale|transform|setTransform|resetTransform|save|restore)$/;
const THIN = 14;
const TURN = Math.PI * 2;

/** The smallest upright box around some points. */
function around(paths: Point[][]): Rect {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const path of paths) for (const [x, y] of path) [left, top, right, bottom] = [Math.min(left, x), Math.min(top, y), Math.max(right, x), Math.max(bottom, y)];
  return { x: left, y: top, w: right - left, h: bottom - top };
}

export class Watch {
  g: Ctx;
  /** What has been drawn so far, in this order. */
  marks: Mark[] = [];
  /** What is left out of the picture: some of the marks, by their number, or all words. */
  without: (number | "words")[] = [];
  /** The part of the picture in which anything can be seen now, unless it is all of it. */
  window?: Rect;
  /** Where the words of a line with wide gaps begin and end, as parts of its length, by the number of the line in `pen.drawn`. */
  private lines = new Map<number, { text: string; words: [from: number, to: number][] }>();
  private real: Ctx;
  private pen: Pen;

  constructor(pen: Pen) {
    [this.pen, this.real] = [pen, pen.g];
    const { real } = this;
    let matrix: DOMMatrix | undefined;
    let paths: Point[][] = [];
    let thin: [Point, Point] | undefined;
    const windows: (Rect | undefined)[] = [];
    const now = () => (matrix ??= real.getTransform());
    const at = (x: number, y: number): Point => {
      const { a, b, c, d, e, f } = now();
      return [(a * x + c * y + e) / pen.S, (b * x + d * y + f) / pen.S];
    };
    const scale = () => Math.hypot(now().a, now().b) / pen.S;
    const go = (...points: Point[]) => void (paths.length ? paths.at(-1)!.push(...points) : paths.push(points));
    const curve = (...hold: Point[]) => {
      const from = paths.at(-1)?.at(-1) ?? hold[0];
      const all = [from, ...hold];
      const steps = 14;
      // de Casteljau: halfway between the points, and again, until one is left
      go(...Array.from({ length: steps }, (_, i) => {
        const k = (i + 1) / steps;
        let list = all;
        while (list.length > 1) list = list.slice(1).map(([x, y], j): Point => [list[j][0] + (x - list[j][0]) * k, list[j][1] + (y - list[j][1]) * k]);
        return list[0];
      }));
    };
    const oval = (x: number, y: number, rx: number, ry: number, turn: number, from: number, to: number, back = false) => {
      let sweep = to - from;
      if (Math.abs(sweep) >= TURN) sweep = back ? -TURN : TURN;
      else if (back !== sweep < 0) sweep += back ? -TURN : TURN;
      const steps = Math.max(2, Math.ceil((Math.abs(sweep) / TURN) * (Math.max(rx, ry) * scale() < 8 ? 8 : 36)));
      go(...Array.from({ length: steps + 1 }, (_, i) => {
        const angle = from + (sweep * i) / steps;
        const [u, v] = [Math.cos(angle) * rx, Math.sin(angle) * ry];
        return at(x + u * Math.cos(turn) - v * Math.sin(turn), y + u * Math.sin(turn) + v * Math.cos(turn));
      }));
    };
    const box = (x: number, y: number, w: number, h: number) => {
      const [short, long] = [Math.min(Math.abs(w), Math.abs(h)), Math.max(Math.abs(w), Math.abs(h))];
      thin = short * scale() <= THIN && long > short * 6 ? (Math.abs(w) > Math.abs(h) ? [at(x, y + h / 2), at(x + w, y + h / 2)] : [at(x + w / 2, y), at(x + w / 2, y + h)]) : undefined;
      return [at(x, y), at(x + w, y), at(x + w, y + h), at(x, y + h), at(x, y)];
    };
    /** Notes it, and says whether it is to be drawn. */
    const mark = (fill: boolean, lines: Point[][], line?: [Point, Point], holes = false): boolean => {
      const last = this.window;
      const r = around(lines);
      const wide = fill ? 0 : real.lineWidth * scale();
      const seen = lines.some((path) => path.length > 1) && (!last || (r.x < last.x + last.w && r.x + r.w > last.x && r.y < last.y + last.h && r.y + r.h > last.y));
      this.marks.push({ fill, holes, paths: seen ? lines : [], thin: line, wide, alpha: real.globalAlpha * strength(fill ? real.fillStyle : real.strokeStyle), layer: pen.layer, box: r, window: last });
      return !this.without.includes(this.marks.length - 1);
    };
    const own: Record<string, (...args: any[]) => unknown> = {
      beginPath: () => (paths = [], thin = undefined, real.beginPath()),
      closePath: () => (paths.at(-1)?.length && (paths.at(-1)!.push(paths.at(-1)![0]), paths.push([paths.at(-1)![0]])), real.closePath()),
      moveTo: (x, y) => (paths.push([at(x, y)]), real.moveTo(x, y)),
      lineTo: (x, y) => (go(at(x, y)), real.lineTo(x, y)),
      quadraticCurveTo: (a, b, x, y) => (curve(at(a, b), at(x, y)), real.quadraticCurveTo(a, b, x, y)),
      bezierCurveTo: (a, b, c, d, x, y) => (curve(at(a, b), at(c, d), at(x, y)), real.bezierCurveTo(a, b, c, d, x, y)),
      arcTo: (a, b, x, y, r) => (go(at(a, b)), real.arcTo(a, b, x, y, r)),
      arc: (x, y, r, from, to, back) => (oval(x, y, r, r, 0, from, to, back), real.arc(x, y, r, from, to, back)),
      ellipse: (x, y, rx, ry, turn, from, to, back) => (oval(x, y, rx, ry, turn, from, to, back), real.ellipse(x, y, rx, ry, turn, from, to, back)),
      rect: (x, y, w, h) => (paths.push(box(x, y, w, h)), real.rect(x, y, w, h)),
      roundRect: (x, y, w, h, r) => {
        const all = box(x, y, w, h);
        const round = Math.min(Number([r].flat()[0]) || 0, Math.abs(w) / 2, Math.abs(h) / 2);
        // a corner that is cut off by a third of its radius is where the round one is
        paths.push(round * scale() < 6 ? all : [[x + round, y], [x + w - round, y], [x + w - round * 0.29, y + round * 0.29], [x + w, y + round], [x + w, y + h - round], [x + w - round * 0.29, y + h - round * 0.29], [x + w - round, y + h], [x + round, y + h], [x + round * 0.29, y + h - round * 0.29], [x, y + h - round], [x, y + round], [x + round * 0.29, y + round * 0.29], [x + round, y]].map(([u, v]) => at(u, v)));
        real.roundRect(x, y, w, h, r);
      },
      stroke: (...path) => void (mark(false, path.length ? tracks(path[0], at) : paths) && (real.stroke as (...path: unknown[]) => void)(...path)),
      fill: (...path) => void (mark(true, typeof path[0] === "object" ? tracks(path[0], at) : paths, thin, path.includes("evenodd")) && (real.fill as (...path: unknown[]) => void)(...path)),
      fillRect: (x, y, w, h) => {
        const before = thin;
        const lines = [box(x, y, w, h)];
        if (mark(true, lines, thin)) real.fillRect(x, y, w, h);
        thin = before;
      },
      strokeRect: (x, y, w, h) => void (mark(false, [box(x, y, w, h)]) && real.strokeRect(x, y, w, h)),
      drawImage: (picture, ...to) => {
        const [x, y, w = picture.width, h = picture.height] = to.length > 4 ? to.slice(4) : to;
        const drawn = mark(true, [box(x, y, w, h)]);
        thin = undefined;
        this.marks.at(-1)!.image = true;
        if (drawn) (real.drawImage as (...all: unknown[]) => void)(picture, ...to);
      },
      clip: (...path) => {
        const [last, next] = [this.window, around(typeof path[0] === "object" ? tracks(path[0], at) : paths)];
        const [left, top] = last ? [Math.max(last.x, next.x), Math.max(last.y, next.y)] : [next.x, next.y];
        this.window = { x: left, y: top, w: Math.min(next.x + next.w, last ? last.x + last.w : Infinity) - left, h: Math.min(next.y + next.h, last ? last.y + last.h : Infinity) - top };
        (real.clip as (...path: unknown[]) => void)(...path);
      },
      fillText: (text, x, y, ...rest) => {
        this.gaps(String(text));
        if (!pen.writes) this.plain(text, x, y, rest[0]);
        if (!this.without.includes("words")) real.fillText(text, x, y, ...rest);
      },
      strokeText: (text, x, y, ...rest) => void (!this.without.includes("words") && real.strokeText(text, x, y, ...rest)),
    };
    const known = new Map<PropertyKey, unknown>();
    this.g = new Proxy(real, {
      get: (_, key) => {
        if (known.has(key)) return known.get(key);
        const value = Reflect.get(real, key, real);
        if (typeof value !== "function") return value;
        const method = own[key as string] ?? value.bind(real);
        const moves = MOVES.test(key as string);
        const call = !moves ? method : (...args: unknown[]) => {
          matrix = undefined;
          if (key === "save") windows.push(this.window);
          else if (key === "restore" && windows.length) this.window = windows.pop();
          return method(...args);
        };
        known.set(key, call);
        return call;
      },
      set: (_, key, value) => Reflect.set(real, key, value, real),
    });
    pen.g = this.g;
    pen.watch = this;
  }

  /** All that the pen has noted. A line with wide gaps is there once for each of its words: what stands in a gap troubles nobody. */
  get drawn(): Seen[] {
    return this.pen.drawn.flatMap((d, i) => {
      const line = this.lines.get(i);
      if (d.kind !== "text" || d.text !== line?.text) return [d];
      return line.words.map(([from, to]) => {
        const corners = [place(d, from, 0), place(d, to, 0), place(d, to, 1), place(d, from, 1)];
        return { ...d, ...around([corners]), corners, line: d };
      });
    });
  }

  /** Looks for wide gaps in a text that is noted right after this: between two words, as in the columns of a terminal, or at one of its ends. */
  private gaps(text: string): void {
    const { real, pen, lines } = this;
    lines.delete(pen.drawn.length);
    if (!/^\s|\s\s|\s$/.test(text)) return;
    const { width } = real.measureText(text);
    const part = (end: number) => real.measureText(text.slice(0, end)).width / width;
    if (width) lines.set(pen.drawn.length, { text, words: [...text.matchAll(/\S+(?:\s\S+)*/g)].map(({ 0: words, index }) => [part(index), part(index + words.length)]) });
  }

  /** Words that did not come from the pen. They are noted like all others. */
  private plain(text: string, x: number, y: number, most = Infinity): void {
    const { real, pen } = this;
    const { width, actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = real.measureText(text);
    const size = Number(/([\d.]+)px/.exec(real.font)?.[1] ?? 10);
    const wide = Math.min(most, width);
    const left = /^(center)$/.test(real.textAlign) ? x - wide / 2 : /^(right|end)$/.test(real.textAlign) ? x - wide : x;
    // the middle of capitals is the middle of the line
    const middle = up + down ? y - up + Math.min(up, size * 0.72) / 2 : y;
    pen.words(String(text), { x: left, y: middle - size / 2, w: wide, h: size }, size, typeof real.fillStyle === "string" ? real.fillStyle : undefined, real.globalAlpha);
  }

  /** Lets the pen draw as before. */
  end(): void {
    this.pen.g = this.real;
    this.pen.watch = undefined;
  }
}

/** How much of what is behind it a colour hides. */
function strength(style: unknown): number {
  const [, share] = (typeof style === "string" && /^rgba\(.*,\s*([\d.]+)\)$/.exec(style)) || [];
  return share === undefined ? 1 : Number(share);
}

/** The box of a path that was made elsewhere. */
function tracks(path: unknown, at: (x: number, y: number) => Point): Point[][] {
  const [left, top, right, bottom] = (path as { getBounds?(): number[] }).getBounds?.() ?? [];
  return bottom === undefined ? [] : [[at(left, top), at(right, top), at(right, bottom), at(left, bottom), at(left, top)]];
}

/** Whether a point lies in a shape: how often its outline goes around it. */
export function within([x, y]: Point, { paths, holes }: Mark): boolean {
  let turns = 0;
  for (const path of paths) for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
    const [[xi, yi], [xj, yj]] = [path[i], path[j]];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) turns += yi > y ? 1 : -1;
  }
  return holes ? turns % 2 !== 0 : turns !== 0;
}

/** A place in a text, from its left (0) to its right (1) and from the top of its line to its foot, in the picture. */
export function place({ corners: [a, b, , d] }: Drawn, u: number, v: number): Point {
  return [a[0] + (b[0] - a[0]) * u + (d[0] - a[0]) * v, a[1] + (b[1] - a[1]) * u + (d[1] - a[1]) * v];
}

/** Where a point is as seen from a text: how far along its line and how far down, in units of the picture. */
function seenFrom({ corners: [a, b, , d] }: Drawn): { w: number; h: number; to(p: Point): Point } {
  const [w, h] = [Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, Math.hypot(d[0] - a[0], d[1] - a[1]) || 1];
  return { w, h, to: ([x, y]) => [((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / w, ((x - a[0]) * (d[0] - a[0]) + (y - a[1]) * (d[1] - a[1])) / h] };
}

/** How long a line runs through the letters of a text, as a share of their size. An underline, a line that strikes them out, and one that is
 *  as short as they are, belong to them, and so does a level one that goes along a whole line of columns. */
export function crossing(text: Seen, mark: Mark): number {
  const { box } = mark;
  if (box.x > text.x + text.w || box.x + box.w < text.x || box.y > text.y + text.h || box.y + box.h < text.y) return 0;
  const { w, h, to } = seenFrom(text);
  const whole = seenFrom(text.line ?? text);
  const close = (points: Point[], wide: number, top: number, foot: number) => points.every(([x, y]) => x > -h * 0.9 && x < wide + h * 0.9 && y > h * top && y < h * foot);
  const [left, right, top, bottom] = [h * 0.12, w - h * 0.12, h * 0.28, h * 0.8];
  let sum = 0;
  for (const path of mark.fill ? (mark.thin ? [mark.thin] : []) : mark.paths) {
    const points = path.map(to);
    if (close(points, w, -0.7, 1.7) || (text.line && close(path.map(whole.to), whole.w, 0.2, 0.9))) continue;
    for (let i = 1; i < points.length; i++) {
      // the part of it that lies in the letters (Liang and Barsky)
      const [[x, y], [x1, y1]] = [points[i - 1], points[i]];
      const [dx, dy] = [x1 - x, y1 - y];
      let [from, until] = [0, 1];
      for (const [p, q] of [[-dx, x - left], [dx, right - x], [-dy, y - top], [dy, bottom - y]]) {
        if (!p) {
          if (q < 0) until = -1;
        } else if (p < 0) from = Math.max(from, q / p);
        else until = Math.min(until, q / p);
      }
      if (until > from) sum += (until - from) * Math.hypot(dx, dy);
    }
  }
  return sum / h;
}

/** The share of a text that lies outside of a shape. */
export function outside(text: Drawn, mark: Mark): number {
  const [cols, rows] = [15, 3];
  const edge = Math.min(0.2, (text.h * 0.06) / (text.w || 1));
  let out = 0;
  for (let i = 0; i < cols; i++) for (let k = 0; k < rows; k++) if (!within(place(text, edge + ((1 - 2 * edge) * i) / (cols - 1), 0.24 + 0.26 * k), mark)) out++;
  return out / (cols * rows);
}
