// What scenes draw with. Coordinates are logical (1920 x 1080, or 1080 x 1920 when vertical) whatever the output
// size. Every text and picture is also noted in `drawn`, which is how `lint.ts` finds overlaps, tiny letters and
// text that did not fit without anybody looking at a frame.
import { HANDS, type Hand } from "./art.ts";
import { type Ctx, type Picture, type Surface, createSurface, font } from "./canvas.ts";
import { type Clock, type Ease, type EaseName, inOutCubic, linear, outBack, outCubic } from "./clock.ts";
import { moveTo } from "./dial.ts";
import { EMOJI, icon, iconOn, windows } from "./icons.ts";
import { UserError } from "./paths.ts";
import type { Look } from "./styles.ts";
import type { Dial, Item, Rect } from "./types.ts";
import type { Watch } from "./watch.ts";

export interface Drawn extends Rect {
  kind: "text" | "icon" | "box";
  text: string;
  size: number;
  alpha: number;
  cut: boolean;
  layer: string;
  color?: string;
  /** Where the box really is when it is turned: top left, top right, and on around. */
  corners: Point[];
  /** How much of its colour is seen. */
  shown: number;
  /** Written on the canvas itself. */
  plain?: boolean;
  /** How many lines and shapes there were before it, and the part of the picture in which it can be seen, if somebody watches. */
  after: number;
  window?: Rect;
}
/** `apart`: how much farther its letters stand from each other, in shares of the size. */
export interface TextStyle { size: number; weight?: number; family?: string; color?: string; align?: "left" | "center" | "right"; alpha?: number; apart?: number; /** Only an edge around the letters, this wide. */ edge?: number }
export type Point = [x: number, y: number];
export type Fill = string | CanvasGradient;
export type Spot = [x: number, y: number, z: number];
export interface Cell extends Rect { cx: number; cy: number; col: number; row: number }
/** A moment: a second of the video, an item of the scene, or the name of one, which is when it is spoken of. "start" and "end" are those of
 *  the scene, and "Wheel + 0.5" is half a second after the word. */
export type When = number | string | Item;
export interface BlockStyle extends TextStyle { min?: number; lines?: number; lh?: number; valign?: "top" | "middle" | "bottom"; balance?: boolean }
/** Where a bubble stands, seen from whoever speaks. */
export type Side = "above" | "left" | "right";
interface Fitted { size: number; lines: string[]; width: number; height: number; lh: number; cut: boolean }

/** Words that belong to what follows them, so a line should not end with one. */
const LEADS = /^(?:an?|the|of|to|in|on|at|by|for|and|or|with|your|my|our|is|are|from)$/i;
/** Computed pictures that were drawn lately. */
const computed = new Map<string, Surface>();
const fits = new Map<string, Fitted>();
const widths = new Map<string, number>();
/** Where far too much was asked for, a box may be left with less than nothing. The lints tell the author. */
const something = (r: Rect): Rect => ({ ...r, w: Math.max(0, r.w), h: Math.max(0, r.h) });

export class Pen {
  g: Ctx;
  clock: Clock;
  look: Look;
  W: number;
  H: number;
  /** Output pixels per logical unit. */
  S: number;
  motion: string;
  /** How frames, rules and arrows are drawn, in a look that has its own manner. */
  hand?: Hand;
  drawn: Drawn[] = [];
  /** Where larger parts of the picture are that have no text of their own, by their layer. */
  areas = new Map<string, Rect>();
  /** What the heading does right now: the old one is gone before the new one comes, and one that is the same in both
   *  scenes stays where it is. */
  headed: "comes" | "stays" | "goes" | "gone" = "comes";
  /** A picture that lies behind words has none of its own. */
  wordless = false;
  /** Somebody else writes who is who, as below the parts of a split screen. */
  nameless = false;
  /** Somebody is cut out of a scene: nothing but this item is drawn, and what it wears. */
  only?: object;
  /** How much light there is behind the windows of a house, as at night. */
  lamps = 0;
  /** How near the camera is, 0 to 1. */
  near = 0;
  /** How much larger all of it will be seen than it is drawn: pictures are as sharp as that. */
  zoom = 1;
  /** When the items come whose names a custom drawing may use: those of its scene and of all others that it draws. */
  cues = new Map<string, number>();
  /** The stops of the scene's `dial:`. */
  stops: Dial["stops"] = [];
  /** What comes until then has been behind the title before, and is simply there. */
  there = -1;
  /** Names the part of the picture being drawn, for the lints. */
  layer = "";
  /** Whoever notes every line and shape, for the lints. */
  watch?: Watch;
  /** As long as the pen writes, it notes its words itself. */
  writes = false;
  private alpha = 1;

  constructor(g: Ctx, clock: Clock, look: Look, width: number, height: number, motion: string) {
    [this.g, this.clock, this.look, this.motion] = [g, clock, look, motion];
    this.hand = look.art && HANDS[look.art];
    this.S = Math.min(width, height) / 1080;
    [this.W, this.H] = [width / this.S, height / this.S];
  }

  /** Ready for a new frame. The time comes from the clock, which several pens may share. */
  begin(): void {
    this.drawn = [];
    if (this.watch) this.watch.marks = [];
    this.areas.clear();
    this.alpha = 1;
    this.g.setTransform(this.S, 0, 0, this.S, 0, 0);
    this.g.globalAlpha = 1;
  }

  /** The second at which something comes. */
  when(x: When): number {
    if (typeof x === "number") return x;
    if (typeof x !== "string") return x.cue;
    const later = /^(.*\S)\s*([+-])\s*(\d+(?:\.\d+)?)$/.exec(x);
    const found = this.cues.get(x.toLowerCase()) ?? (later && this.cues.has(later[1].toLowerCase()) ? this.when(later[1]) + Number(later[2] + later[3]) : undefined);
    if (found === undefined) throw new UserError(`the drawing asks for "${x}", and no item has this name. There ${this.cues.size === 1 ? "is" : "are"}: ${[...this.cues.keys()].join(", ") || "none"}`);
    return found;
  }

  /** Progress 0 to 1 of something that starts at `start` and takes `dur` seconds. */
  p(start: When, dur?: number, ease?: Ease | EaseName): number {
    return this.clock.p(this.when(start), dur, ease);
  }

  /** Whether that moment has come. */
  past(x: When): boolean {
    return this.clock.past(this.when(x));
  }

  /** Progress, 0 to 1, from the word of one item to the word of another. It is even, so that all that is drawn with the same two
   *  keeps step. */
  between(from: When, to: When, ease: Ease | EaseName = linear): number {
    const [a, b] = [this.when(from), this.when(to)];
    return this.clock.p(a, Math.max(0, b - a), ease);
  }

  /** A value that keeps step with the voice: at each word it has reached the number given for it, and moves evenly in between. With
   *  `in: 0.8` it rests, sets out at the word and arrives 0.8 seconds later. `log`: for what grows by factors. */
  through<T extends number | number[]>(stops: Record<string, T>, how: { in?: number; log?: boolean; ease?: Ease | EaseName } = {}): T {
    const list = Object.entries(stops).map(([name, value]) => ({ t: this.when(name), value: [value].flat() as number[] })).sort((a, b) => a.t - b.t);
    const come = list.map(({ t }, i) => (!i ? 1 : how.in === undefined ? this.clock.p(list[i - 1].t, t - list[i - 1].t, how.ease ?? linear) : this.clock.p(t, how.in, how.ease ?? inOutCubic)));
    const [there, back] = how.log ? [Math.log, Math.exp] : [(x: number) => x, (x: number) => x];
    const now = list[0].value.map((first, i) => {
      // what has been reached is reached exactly
      const last = come.findLastIndex((p) => p === 1);
      return come.slice(last + 1).every((p) => !p) ? list[last].value[i] : back(list.reduce((sum, { value }, k) => sum + (k ? (there(value[i]) - there(list[k - 1].value[i])) * come[k] : 0), there(first)));
    });
    return (typeof Object.values(stops)[0] === "number" ? now[0] : now) as T;
  }

  /** How many of `count` things have happened, one every `every` seconds from a word on: 2.4 is the third one, on its way. */
  steps(from: When, count: number, every: number, move = Math.min(0.35, every)): number {
    const start = this.when(from);
    return Array.from({ length: count }, (_, i) => this.clock.p(start + i * every, move, inOutCubic)).reduce((a, b) => a + b, 0);
  }

  /** The value of the scene's `dial:` at this moment. It gets to each stop within half a second, and rests there. */
  dial(): number {
    const { stops } = this;
    if (!stops.length) throw new UserError("the drawing asks for pen.dial(), and its scene has no line like: dial: Speed: 10, 20 {faster}");
    return stops.reduce((value, stop, i) => (i ? value + (stop.value - stops[i - 1].value) * this.p(stop.t, moveTo(stops, i), inOutCubic) : value), stops[0].value);
  }

  /** Runs `draw` moved, scaled, turned and faded around (x, y). */
  put(x: number, y: number, how: { dx?: number; dy?: number; k?: number; rot?: number; a?: number }, draw: () => void): void {
    const a = how.a ?? 1;
    if (a <= 0.004) return;
    const { g } = this;
    const before = this.alpha;
    g.save();
    g.translate(x + (how.dx ?? 0), y + (how.dy ?? 0));
    if (how.rot) g.rotate(how.rot);
    if (how.k !== undefined && how.k !== 1) g.scale(how.k, how.k);
    g.translate(-x, -y);
    this.alpha = before * a;
    g.globalAlpha = this.alpha;
    draw();
    g.restore();
    this.alpha = before;
  }

  /** How something arrives at `cue`, as liveliness allows. Give the result to `put`. */
  enter(start: When): { dy: number; k: number; a: number } {
    const cue = this.when(start);
    // what is there when the film opens is simply there: a chat or a file browser shows its very first frame
    if (cue < 0.06 || cue <= this.there) return { dy: 0, k: 1, a: 1 };
    if (this.motion === "bouncy") return { dy: 0, k: 0.6 + 0.4 * this.p(cue, 0.45, outBack), a: this.p(cue, 0.15, linear) };
    if (this.motion === "lively") return { dy: 34 * (1 - this.p(cue, 0.5)), k: 0.96 + 0.04 * this.p(cue, 0.5), a: this.p(cue, 0.35) };
    return { dy: 14 * (1 - this.p(cue, 0.5)), k: 1, a: this.p(cue, 0.45) };
  }

  /** Draws something of your own that stands around (0, 0), such as a wheel, at (x, y): larger, turned (in radians), fainter. Write it once, and it can be a part,
   *  one in a row, a moment gone by, or a detail. */
  place(x: number, y: number, draw: () => void, how: { scale?: number; angle?: number; alpha?: number } = {}): void {
    const { scale = 1, angle = 0, alpha = 1 } = how;
    if (scale > 0) this.put(0, 0, { dx: x, dy: y, k: scale, rot: angle, a: Math.min(1, alpha) }, draw);
  }

  /** A box in equal parts, row by row, with `gap` between them, and the middle of each. */
  cells(box: Rect, cols: number, rows = 1, gap = 0): Cell[] {
    const [w, h] = [(box.w - (cols - 1) * gap) / cols, (box.h - (rows - 1) * gap) / rows];
    return Array.from({ length: cols * rows }, (_, i) => {
      const [col, row] = [i % cols, Math.floor(i / cols)];
      const [x, y] = [box.x + col * (w + gap), box.y + row * (h + gap)];
      return { x, y, w, h, cx: x + w / 2, cy: y + h / 2, col, row };
    });
  }

  /** Where a box is in the frame, also when it is turned: then the upright box around it. */
  private framed({ x, y, w, h }: Rect): Rect {
    const { a, b, c, d, e, f } = this.g.getTransform();
    const [mx, my] = [x + w / 2, y + h / 2];
    const [wide, high] = [(Math.abs(a) * w + Math.abs(c) * h) / this.S, (Math.abs(b) * w + Math.abs(d) * h) / this.S];
    return { x: (a * mx + c * my + e) / this.S - wide / 2, y: (b * mx + d * my + f) / this.S - high / 2, w: wide, h: high };
  }

  private note(kind: Drawn["kind"], text: string, box: Rect, size: number, cut = false, color?: string, alpha = 1, plain = false): void {
    const { a, b, c, d, e, f } = this.g.getTransform();
    const corners = [[box.x, box.y], [box.x + box.w, box.y], [box.x + box.w, box.y + box.h], [box.x, box.y + box.h]].map(([x, y]): Point => [(a * x + c * y + e) / this.S, (b * x + d * y + f) / this.S]);
    this.drawn.push({ kind, text, ...this.framed(box), size: (size * Math.hypot(a, b)) / this.S, alpha: plain ? alpha : this.alpha, cut, layer: this.layer, color, corners, plain, shown: plain ? alpha : this.alpha * alpha, after: this.watch?.marks.length ?? 0, window: this.watch?.window });
  }

  /** Notes words that the pen has not written itself: those of a formula, or (`plain`) of a drawing that writes on the canvas. */
  words(text: string, box: Rect, size: number, color?: string, plain?: number): void {
    if (text.trim()) this.note("text", text, box, size, false, color, plain, plain !== undefined);
  }

  /** Remembers where something is, so that viewers can look at it alone: `views: Meter | Machine`. */
  area(name: string, r: Rect): void {
    this.areas.set(name, this.framed(r));
  }

  width(text: string, style: TextStyle): number {
    const css = font(style.family ?? this.look.body, 100, style.weight ?? 600);
    const key = `${css}|${text}`;
    let width = widths.get(key);
    if (width === undefined) {
      this.g.font = css;
      width = this.g.measureText(text).width / 100;
      widths.set(key, width);
    }
    return (width + (style.apart ? style.apart * ([...text].length - 1) : 0)) * style.size;
  }

  /** One line. `y` is the middle of the letters. Returns the width. */
  text(text: string, x: number, y: number, style: TextStyle, cut = false): number {
    const { g } = this;
    const { size, align = "left", weight = 600, alpha = 1 } = style;
    const width = this.width(text, style);
    const left = align === "left" ? x : align === "center" ? x - width / 2 : x - width;
    // to measure a letter is to choose a font, so all of that comes first
    const letters = style.apart ? [...text].map((letter) => ({ letter, w: this.width(letter, { ...style, apart: 0 }) + style.apart! * size })) : [];
    g.font = font(style.family ?? this.look.body, size, weight);
    g.fillStyle = style.color ?? this.look.ink;
    g.textBaseline = "alphabetic";
    g.globalAlpha = this.alpha * alpha;
    this.writes = true;
    if (style.edge) {
      [g.strokeStyle, g.lineWidth, g.lineJoin] = [style.color ?? this.look.mark, style.edge, "round"];
      g.strokeText(text, left, y + size * 0.35);
      [this.writes, g.globalAlpha] = [false, this.alpha];
      return width;
    }
    if (!style.apart) g.fillText(text, left, y + size * 0.35);
    let at = left;
    for (const { letter, w } of letters) {
      g.fillText(letter, at, y + size * 0.35);
      at += w;
    }
    this.writes = false;
    g.globalAlpha = this.alpha;
    if (text.trim()) this.note("text", text, { x: left, y: y - size * 0.5, w: width, h: size }, size, cut, style.color ?? this.look.ink, alpha);
    return width;
  }

  /** One bold line with its middle at (x, y), and no wider than `fit`. */
  label(text: string, x: number, y: number, size: number, how: Omit<TextStyle, "size"> & { fit?: number } = {}): number {
    const { fit = Infinity, ...rest } = how;
    const style = { size, weight: 700, align: "center" as const, ...rest };
    return this.text(text, x, y, { ...style, size: size * Math.min(1, fit / Math.max(1, this.width(text, style))) });
  }

  private wrap(text: string, w: number, style: TextStyle): string[] {
    const lines: string[] = [];
    for (const part of text.split("\n")) {
      let line = "";
      for (const word of part.split(" ")) {
        const longer = line ? `${line} ${word}` : word;
        if (line && this.width(longer, style) > w) {
          lines.push(line);
          line = word;
        } else line = longer;
      }
      lines.push(line);
    }
    return lines;
  }

  /** As many lines as `wrap` needs, but about equally long. */
  private even(text: string, w: number, style: TextStyle): string[] {
    return text.split("\n").flatMap((part) => {
      const words = part.split(" ");
      const cost = (i: number, j: number) => {
        const free = 1 - this.width(words.slice(i, j).join(" "), style) / w;
        return free < 0 ? Infinity : free ** 2 + (j < words.length && LEADS.test(words[j - 1]) ? 0.04 : 0);
      };
      // the best way to set the words from the i-th on in one line, then in two, and so on
      let best = words.map((_, i) => ({ cost: cost(i, words.length), lines: [words.slice(i).join(" ")] }));
      for (let n = this.wrap(part, w, style).length; n > 1; n--) {
        const fewer = best;
        best = words.map((_, i) => {
          let found = { cost: Infinity, lines: [words.slice(i).join(" ")] };
          for (let j = i + 1; j < words.length; j++) {
            const sum = cost(i, j) + fewer[j].cost;
            if (sum < found.cost) found = { cost: sum, lines: [words.slice(i, j).join(" "), ...fewer[j].lines] };
          }
          return found;
        });
      }
      return best[0].lines;
    });
  }

  /** The largest size, from `size` down to `min`, at which the text fits the box. */
  fit(text: string, box: { w: number; h: number }, style: BlockStyle): Fitted {
    const { size: largest, min = Math.min(style.size, 26), lines: most = 99, lh = 1.18, balance = style.align === "center" } = style;
    const key = [text, box.w, box.h, largest, min, most, lh, style.weight, style.family ?? this.look.body, balance, style.apart].join("|");
    const known = fits.get(key);
    if (known) return known;
    let size = largest;
    let lines: string[];
    let good: boolean;
    for (;;) {
      const at = { ...style, size };
      lines = this.wrap(text, box.w, at);
      good = lines.length <= most && lines.length * size * lh <= box.h + 1 && lines.every((line) => this.width(line, at) <= box.w + 1);
      if (good || size <= min) break;
      size = Math.max(min, size * 0.94);
    }
    const at = { ...style, size };
    // a single short word on the last line looks forgotten, also in a text that begins at the left
    const lonely = lines.length > 1 && lines.length < 4 && this.width(lines.at(-1)!, at) < box.w * 0.4;
    if (good && lines.length > 1 && (balance || lonely)) lines = this.even(text, box.w + 1, at);
    if (!good) {
      const room = Math.max(1, Math.min(most, Math.floor(box.h / (size * lh))));
      if (lines.length > room) lines = [...lines.slice(0, room - 1), `${lines[room - 1].replace(/\W+$/, "")}…`];
      while (lines.some((line) => line.length > 4 && this.width(line, at) > box.w)) lines = lines.map((line) => (this.width(line, at) > box.w ? `${line.replace(/…$/, "").slice(0, -1)}…` : line));
    }
    const fitted = { size, lines, width: Math.max(...lines.map((line) => this.width(line, at))), height: lines.length * size * lh, lh, cut: !good };
    fits.set(key, fitted);
    return fitted;
  }

  /** Text in a box: wrapped, and made smaller until it fits. Returns the space it took. */
  block(text: string, box: Rect, style: BlockStyle): Rect {
    if (!text) return { x: box.x, y: box.y, w: 0, h: 0 };
    const fitted = this.fit(text, box, style);
    const { align = "left", valign = "top" } = style;
    const top = valign === "top" ? box.y : valign === "middle" ? box.y + (box.h - fitted.height) / 2 : box.y + box.h - fitted.height;
    const x = align === "left" ? box.x : align === "center" ? box.x + box.w / 2 : box.x + box.w;
    fitted.lines.forEach((line, i) => this.text(line, x, top + (i + 0.5) * fitted.size * fitted.lh, { ...style, size: fitted.size }, fitted.cut));
    return { x: align === "left" ? x : align === "center" ? x - fitted.width / 2 : x - fitted.width, y: top, w: fitted.width, h: fitted.height };
  }

  /** A fill that goes from one colour to the next between two points. */
  fade([x0, y0]: Point, [x1, y1]: Point, colors: string[]): CanvasGradient {
    const fill = this.g.createLinearGradient(x0, y0, x1, y1);
    colors.forEach((color, i) => fill.addColorStop(i / Math.max(1, colors.length - 1), color));
    return fill as unknown as CanvasGradient;
  }

  box(place: Rect, radius: number, fill?: Fill, stroke?: string, line = 0): void {
    const { g } = this;
    const r = something(place);
    g.beginPath();
    g.roundRect(r.x, r.y, r.w, r.h, Math.min(radius, r.w / 2, r.h / 2));
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
    if (stroke && line) {
      g.strokeStyle = stroke;
      g.lineWidth = line;
      g.stroke();
    }
  }

  /** A panel in the style of the look. `active` (0 to 1) rings it in the accent colour. */
  card(place: Rect, how: { fill?: string; active?: number; radius?: number } = {}): void {
    const { g, look } = this;
    const r = something(place);
    const radius = how.radius ?? look.radius;
    if (this.hand) {
      if (how.fill) this.box(r, radius, how.fill);
      this.hand.card(this, r, Math.max(0, Math.min(1, how.active ?? 0)));
      return this.note("box", "", r, 0);
    }
    if (look.shadow === "solid") {
      g.save();
      if (this.alpha < 0.995) {
        // as long as a card is not quite there, its shadow would show through it
        g.beginPath();
        g.rect(r.x - 20, r.y - 20, r.w + 60, r.h + 60);
        g.roundRect(r.x, r.y, r.w, r.h, Math.min(radius, r.w / 2, r.h / 2));
        g.clip("evenodd");
      }
      this.box({ ...r, x: r.x + 9, y: r.y + 9 }, radius, look.line);
      g.restore();
    }
    if (look.shadow === "soft") {
      // five faint outlines pass for a blur at a hundredth of its cost
      for (let i = 1; i <= 5; i++) this.box({ x: r.x - i * 3, y: r.y - i * 3 + 10, w: r.w + i * 6, h: r.h + i * 6 }, radius + i * 3, "rgba(0,0,0,0.045)");
    }
    this.box(r, radius, how.fill ?? look.card, look.edge ? look.line : undefined, look.edge);
    this.note("box", "", r, 0);
    if (how.active) {
      const before = this.alpha;
      g.globalAlpha = before * how.active;
      this.box({ x: r.x - 3, y: r.y - 3, w: r.w + 6, h: r.h + 6 }, radius + 3, undefined, look.mark, 7);
      g.globalAlpha = before;
    }
  }

  /** `as`: what it is called in `drawn`. `turn`: how wide it is, -1 is mirrored. */
  icon(name: string, x: number, y: number, size: number, quiet = false, rim = true, as = name, turn = 1): void {
    if (turn !== 1) {
      const { g } = this;
      g.save();
      g.translate(x, 0);
      g.scale(Math.abs(turn) < 0.05 ? 0.05 : turn, 1);
      this.icon(name, 0, y, size, true, rim);
      g.restore();
      if (name && !quiet) this.note("icon", as, { x: x - size * 0.42, y: y - size * 0.42, w: size * 0.84, h: size * 0.84 }, size);
      return;
    }
    // a few sizes are enough, so that a slow zoom does not ask for a new one in every frame
    const px = size * this.S * (this.zoom > 1.01 ? 1.3 ** Math.ceil(Math.log(this.zoom) / Math.log(1.3) - 0.01) : 1);
    const picture = rim ? iconOn(this.look, name, px) : icon(name, px);
    if (picture) {
      this.g.drawImage(picture, x - size / 2, y - size / 2, size, size);
      const rooms = this.lamps > 0.01 ? windows(name) : undefined;
      if (rooms) {
        this.g.globalAlpha = this.alpha * this.lamps;
        this.g.drawImage(rooms as unknown as CanvasImageSource, x - size / 2, y - size / 2, size, size);
        this.g.globalAlpha = this.alpha;
      }
    } else if (name) {
      this.g.font = `${size * 0.8}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
      this.g.textAlign = "center";
      this.writes = true;
      this.g.fillText(name.replaceAll(":", ""), x, y + size * 0.28);
      this.writes = false;
      this.g.textAlign = "left";
    }
    if (name && !quiet) this.note("icon", as, { x: x - size * 0.42, y: y - size * 0.42, w: size * 0.84, h: size * 0.84 }, size);
  }

  picture(picture: Picture, r: Rect, radius = 0): void {
    const { g } = this;
    g.save();
    if (radius) {
      g.beginPath();
      g.roundRect(r.x, r.y, r.w, r.h, radius);
      g.clip();
    }
    g.drawImage(picture, r.x, r.y, r.w, r.h);
    g.restore();
  }

  /** A label on a small plate. `x` is its middle, its left or its right edge. Returns the plate. */
  chip(text: string, x: number, y: number, how: { size?: number; fill?: string; ink?: string; icon?: string; align?: "left" | "center" | "right"; weight?: number }): Rect {
    const size = how.size ?? 30;
    const style = { size, weight: how.weight ?? 700, color: how.ink ?? this.look.hiInk };
    const [pad, mark] = [size * 0.6, how.icon ? size * 1.45 : 0];
    const w = this.width(text, style) + pad * 2 + mark;
    const h = size * 1.7;
    const left = how.align === "left" ? x : how.align === "right" ? x - w : x - w / 2;
    const r = { x: left, y: y - h / 2, w, h };
    if (this.hand) this.hand.chip(this, r, how.fill ?? this.look.hi);
    else this.box(r, h / 2, how.fill ?? this.look.hi);
    if (how.icon) this.icon(how.icon, left + pad + size * 0.5, y, size * 1.2, true);
    this.text(text, left + pad + mark, y, style);
    return r;
  }

  /** A line through some points, up to the share `p` of its length: it draws itself, and what it has drawn stays. Returns where
   *  it ends, for whatever leads it. */
  line(points: Point[], how: { p?: number; color?: string; width?: number; dash?: number[] } = {}): Point {
    const { p = 1, color = this.look.ink, width = 6, dash = [] } = how;
    const long = points.slice(1).map(([x, y], i) => Math.hypot(x - points[i][0], y - points[i][1]));
    let left = Math.max(0, Math.min(1, p)) * long.reduce((a, b) => a + b, 0);
    const { g } = this;
    g.beginPath();
    g.moveTo(...points[0]);
    let tip = points[0];
    for (const [i, length] of long.entries()) {
      if (left <= 0) break;
      const k = Math.min(1, left / (length || 1));
      tip = [points[i][0] + (points[i + 1][0] - points[i][0]) * k, points[i][1] + (points[i + 1][1] - points[i][1]) * k];
      g.lineTo(...tip);
      left -= length;
    }
    if (p > 0) {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.lineCap = g.lineJoin = "round";
      g.setLineDash(dash);
      g.stroke();
      g.setLineDash([]);
    }
    return tip;
  }

  /** A filled shape through some points. */
  shape(points: Point[], fill: Fill): void {
    const { g } = this;
    g.beginPath();
    for (const point of points) g.lineTo(...point);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  }

  /** A disc, or with `stroke` a ring, or a part of one: `from` 0 is the top, 0.25 the right, 1 the top again. Returns the point
   *  where it ends. */
  disc(x: number, y: number, r: number, how: { fill?: Fill; stroke?: string; width?: number; from?: number; to?: number } = {}): Point {
    const { g } = this;
    const { from = 0, to = 1, stroke, width = 6, fill = stroke ? undefined : this.look.mark } = how;
    const [a, b] = [from, to].map((turn) => (turn - 0.25) * Math.PI * 2);
    if (to > from) {
      g.beginPath();
      g.arc(x, y, Math.max(0, r), a, b);
      if (fill) {
        if (to - from < 1) g.lineTo(x, y);
        g.fillStyle = fill;
        g.fill();
      }
      if (stroke) {
        g.strokeStyle = stroke;
        g.lineWidth = width;
        g.lineCap = "round";
        g.stroke();
      }
    }
    return [x + Math.cos(b) * r, y + Math.sin(b) * r];
  }

  /** A bar from (x, y), `thick` around that line. */
  bar(x: number, y: number, long: number, thick: number, color: string, way: "right" | "left" | "up" = "right"): void {
    this.put(0, 0, { dx: x, dy: y, rot: { right: 0, left: Math.PI, up: -Math.PI / 2 }[way] }, () => {
      if (this.hand) return long > 1 ? this.hand.bar(this, long, thick, color) : undefined;
      const { g } = this;
      g.beginPath();
      g.roundRect(0, -thick / 2, Math.max(3, long), thick, [0, 8, 8, 0]);
      g.fillStyle = color;
      g.fill();
    });
  }

  /** The curve of `f` over 0 to 1, drawn from left to right up to `p`, on a fine grid. What has been measured stays. `low` and
   *  `high` are the values at the lower and the upper edge. Returns the point where it is now. */
  plot(r: Rect, f: (x: number) => number, how: { p?: number; low?: number; high?: number; color?: string; width?: number; grid?: [across: number, up: number] } = {}): Point {
    const { p = 1, low = 0, high = 1, color = this.look.mark, width = 8, grid: [across, up] = [8, 4] } = how;
    const rule = (from: Point, to: Point) => this.line([from, to], { color: this.look.line, width: 2 });
    this.put(0, 0, { a: 0.6 }, () => {
      for (let i = 0; i <= across; i++) rule([r.x + (r.w * i) / across, r.y], [r.x + (r.w * i) / across, r.y + r.h]);
      for (let i = 0; i <= up; i++) rule([r.x, r.y + (r.h * i) / up], [r.x + r.w, r.y + (r.h * i) / up]);
    });
    const at = (x: number): Point => [r.x + r.w * x, r.y + r.h * (1 - (f(x) - low) / (high - low || 1))];
    const now = Math.max(0, Math.min(1, p));
    const steps = Math.max(1, Math.ceil((r.w * now) / 4));
    if (now) this.line(Array.from({ length: steps + 1 }, (_, i) => at((now * i) / steps)), { color, width });
    const tip = at(now);
    this.disc(...tip, width * 1.9, { fill: this.look.bg[0] });
    this.disc(...tip, width * 1.3, { fill: color });
    return tip;
  }

  /** A distance as on a plan: a line with a point at each end, and its name in the middle. */
  measure(from: Point, to: Point, name: string, how: { color?: string; size?: number; family?: string; width?: number } = {}): void {
    const { color = this.look.ink, size = 44, family = this.look.head, width = 4 } = how;
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    const [dx, dy] = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
    const style = { size, weight: 700, family, color, align: "center" as const };
    const half = Math.min(long / 2, (Math.abs(dx) * this.width(name, style)) / 2 + Math.abs(dy) * size * 0.62 + 12);
    const middle: Point = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    for (const [end, way] of [[from, -1], [to, 1]] as const) this.arrow([middle[0] + dx * half * way, middle[1] + dy * half * way], end, { color, width });
    this.text(name, ...middle, style);
  }

  /** Runs `draw`, of which only what lies in `r` can be seen: a print that grows, a picture behind a window. */
  clip(r: Rect, draw: () => void): void {
    const { g } = this;
    const before = this.drawn;
    this.drawn = [];
    g.save();
    g.beginPath();
    g.rect(r.x, r.y, Math.max(0, r.w), Math.max(0, r.h));
    g.clip();
    draw();
    g.restore();
    // what lies outside cannot be seen, and is nobody's trouble
    const { a, b, c, d, e, f } = g.getTransform();
    const corners = [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]].map(([x, y]) => [(a * x + c * y + e) / this.S, (b * x + d * y + f) / this.S]);
    const [[left, right], [top, bottom]] = [0, 1].map((i) => [Math.min(...corners.map((at) => at[i])), Math.max(...corners.map((at) => at[i]))]);
    this.drawn = before.concat(this.drawn.filter((x) => x.x < right && x.x + x.w > left && x.y < bottom && x.y + x.h > top));
  }

  /** A window: `draw` runs so that the box `from` of what it draws is seen as large as it can be in the box `to`. For a detail, two pictures on one clock, or with a
   *  box that changes, a journey. Returns where a point of the drawing is on the sheet, for an arrow to it. */
  frame(from: Rect, to: Rect, draw: () => void): (x: number, y: number) => Point {
    const k = Math.min(to.w / from.w, to.h / from.h);
    const [x, y] = [to.x + to.w / 2 - (from.x + from.w / 2) * k, to.y + to.h / 2 - (from.y + from.h / 2) * k];
    this.clip(to, () => this.place(x, y, draw, { scale: k }));
    return (u, v) => [x + u * k, y + v * k];
  }

  /** Travels over a drawing that may be much larger than the picture. For each word a view: the middle of what is seen from then on, and how
   *  wide that is. Returns what `frame` does. */
  camera(area: Rect, views: Record<string, [x: number, y: number, wide: number]>, draw: () => void, move = 1.2): (x: number, y: number) => Point {
    const [x, y, log] = this.through(Object.fromEntries(Object.entries(views).map(([name, [x, y, wide]]) => [name, [x, y, Math.log(wide)]])), { in: move });
    const w = Math.exp(log);
    const h = (w * area.h) / area.w;
    return this.frame({ x: x - w / 2, y: y - h / 2, w, h }, area, draw);
  }

  /** A round window at `to` with the radius `r`, in which the surroundings of `at` are drawn `zoom` times as large. `draw` draws them again
   *  and is told the zoom, to divide its line widths by. */
  lens(at: Point, to: Point, r: number, zoom: number, draw: (zoom: number) => void, p = 1): void {
    if (p <= 0) return;
    const { g, look, layer } = this;
    // what is seen twice is read once
    this.layer = "scenery";
    this.disc(...at, r / zoom, { stroke: look.sub, width: 3 });
    const way = Math.atan2(to[1] - at[1], to[0] - at[0]);
    for (const side of [-1, 1]) {
      const rim = ([x, y]: Point, far: number): Point => [x + Math.cos(way + (side * Math.PI) / 2) * far, y + Math.sin(way + (side * Math.PI) / 2) * far];
      this.line([rim(at, r / zoom), rim(to, r)], { p, color: look.sub, width: 2 });
    }
    this.put(...to, { k: p, a: Math.min(1, p) }, () => {
      this.disc(...to, r, { fill: look.card });
      g.save();
      g.beginPath();
      g.arc(...to, r, 0, Math.PI * 2);
      g.clip();
      this.put(...at, { dx: to[0] - at[0], dy: to[1] - at[1], k: zoom }, () => draw(zoom));
      g.restore();
      this.disc(...to, r, { stroke: look.mark, width: 8 });
    });
    this.layer = layer;
  }

  /** What moves, with its afterglow: `draw` is called for some places behind `now`, down to `now - span` and not below 0, the faintest first, and then for `now` itself.
   *  So motion can be seen in a still picture, too. `now` is a progress, an angle, a time: whatever `draw` makes a picture of. */
  trail(now: number, span: number, draw: (at: number) => void, count = 8): void {
    for (let i = count; i > 0; i--) if (now - (i * span) / count >= 0) this.put(0, 0, { a: 0.6 * (1 - i / (count + 1)) ** 1.6 }, () => draw(now - (i * span) / count));
    draw(now);
  }

  /** Points in space (y goes up, z towards the viewer) as they are seen: turned around the upright axis by `spin`, where 1 is once around, and tilted. `near` is 1 for
   *  the closest of them and 0 for the farthest: draw those fainter. */
  space(points: Spot[], how: { at: Point; size: number; spin?: number; tilt?: number }): { x: number; y: number; near: number }[] {
    const [spin, tilt] = [(how.spin ?? 0) * Math.PI * 2, (how.tilt ?? 0.06) * Math.PI * 2];
    const far = Math.max(...points.map((point) => Math.hypot(...point))) || 1;
    return points.map(([x, y, z]) => {
      const [a, b] = [x * Math.cos(spin) + z * Math.sin(spin), z * Math.cos(spin) - x * Math.sin(spin)];
      const [up, deep] = [y * Math.cos(tilt) - b * Math.sin(tilt), b * Math.cos(tilt) + y * Math.sin(tilt)];
      const k = how.size / (1 - (deep / far) * 0.14);
      return { x: how.at[0] + a * k, y: how.at[1] - up * k, near: (deep / far + 1) / 2 };
    });
  }

  /** A picture of `across` x `down` dots that are computed: `share` says how much `color` each of them has, 0 to 1. With a `key` it is computed
   *  only once for each. */
  pixels(r: Rect, across: number, down: number, share: (x: number, y: number) => number, how: { color?: string; key?: string; crisp?: boolean } = {}): void {
    const { color = this.look.mark } = how;
    const key = `${how.key} ${across} ${down} ${color}`;
    let surface = how.key === undefined ? undefined : computed.get(key);
    if (!surface) {
      surface = createSurface(across, down);
      const to = surface.getContext("2d");
      const image = to.createImageData(across, down);
      const { data } = image;
      const [red, green, blue] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
      for (let i = 0; i < across * down; i++) {
        const a = share(i % across, Math.floor(i / across));
        if (a > 0) [data[i * 4], data[i * 4 + 1], data[i * 4 + 2], data[i * 4 + 3]] = [red, green, blue, 255 * Math.min(1, a)];
      }
      to.putImageData(image, 0, 0);
      if (how.key !== undefined) computed.set(key, surface);
      if (computed.size > 12) computed.delete(computed.keys().next().value!);
    }
    const { g } = this;
    const smooth = g.imageSmoothingEnabled;
    g.imageSmoothingEnabled = !how.crisp;
    this.picture(surface as unknown as Picture, r);
    g.imageSmoothingEnabled = smooth;
  }

  /** A curved arrow that is drawn from start to end as `p` goes from 0 to 1. `bend` pushes its middle sideways. */
  arrow(from: [number, number], to: [number, number], how: { p?: number; bend?: number; color?: string; width?: number; both?: boolean; head?: boolean }): { at(k: number): [number, number] } {
    const { g, hand } = this;
    const { p = 1, bend = 0, color = this.look.ink, width = 6 } = how;
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dy) || 1;
    const middle = [(from[0] + to[0]) / 2 + (dy / length) * bend * 2, (from[1] + to[1]) / 2 - (dx / length) * bend * 2];
    const at = (k: number): [number, number] => [0, 1].map((i) => (1 - k) ** 2 * from[i] + 2 * (1 - k) * k * middle[i] + k * k * to[i]) as [number, number];
    if (p > 0) {
      const steps = bend ? 28 : 2;
      const head = hand ? Math.min(width * 3.5, length * (how.both ? 0.28 : 0.45)) : width * 3.4;
      // the line ends inside the head, or it would show in front of its point
      const along = [Math.max(0, 1 - (head * 0.8) / length), (head * 0.8) / length];
      const end = how.head === false ? p : p * along[0];
      const start = how.both ? along[1] : 0;
      const shaft = (color: string, width: number) => {
        g.strokeStyle = g.fillStyle = color;
        g.lineWidth = width;
        g.lineCap = hand ? "butt" : "round";
        g.lineJoin = "round";
        g.beginPath();
        for (let i = 0; i <= steps; i++) {
          const [x, y] = at(start + ((end - start) * i) / steps);
          if (i) g.lineTo(x, y);
          else g.moveTo(x, y);
        }
        g.stroke();
      };
      if (hand?.shaft) hand.shaft(this, shaft, color, width);
      else shaft(color, width);
      const tip = (k: number, back: number) => {
        const [x, y] = at(k);
        const [bx, by] = at(back);
        const turn = Math.atan2(y - by, x - bx);
        if (hand) return this.put(0, 0, { dx: x, dy: y, rot: turn }, () => hand.head(this, head, color, width));
        g.beginPath();
        for (const [r, a] of [[0, 0], [head, 2.68], [head * 0.72, Math.PI], [head, -2.68]]) g.lineTo(x + Math.cos(turn + a) * r, y + Math.sin(turn + a) * r);
        g.closePath();
        g.fill();
      };
      if (how.head !== false) tip(p, Math.max(0, p - 0.06));
      if (how.both && p > 0.3) tip(0, 0.06);
    }
    return { at };
  }

  /** What is in a bubble, and the room that it takes when its tail points at (x, y). */
  private balloon(said: string, x: number, y: number, side: Side) {
    const style = { size: 36, min: 26, weight: 700, color: "#15181F", align: "center" as const, lines: 3 };
    // a feeling is a picture: 😱 alone fills the bubble, and after words it stands beside them
    const faces = said.match(EMOJI) ?? [];
    const text = said.replace(EMOJI, " ").replace(/\s+/g, " ").trim();
    const face = text ? 52 : 96;
    const strip = faces.length * (face + 8) + (text && faces.length ? 6 : 0);
    const fitted = text ? this.fit(text, { w: 420, h: 150 }, style) : { width: -8, height: face, size: 36 };
    const [w, h] = [fitted.width + strip + (text ? 56 : 40), Math.max(fitted.height, faces.length ? face : 0) + (text ? 40 : 28)];
    const left = side === "above" ? Math.min(this.W - w - 40, Math.max(40, x - w / 2)) : side === "right" ? x + 26 : x - 26 - w;
    return { style, faces, text, face, fitted, left, top: Math.max(40, side === "above" ? y - h - 26 : y - h * 0.6), w, h };
  }

  /** The room that a bubble takes. */
  bubbleRect(said: string, x: number, y: number, side: Side = "above"): Rect {
    const { left, top, w, h } = this.balloon(said, x, y, side);
    return { x: left, y: top, w, h };
  }

  /** What somebody says, in a bubble above (x, y) or beside it, kept inside the picture. */
  bubble(said: string, x: number, y: number, how: { dy?: number; k?: number; a?: number; side?: Side }): void {
    const { side = "above", ...move } = how;
    const { style, faces, text, face, fitted, left, top, w, h } = this.balloon(said, x, y, side);
    this.put(x, y, move, () => {
      const { g } = this;
      const foot = Math.min(left + w - 50, Math.max(left + 50, x));
      const level = Math.min(top + h - 34, Math.max(top + 34, y));
      const [edge, tip] = side === "right" ? [left + 3, left - 22] : [left + w - 3, left + w + 22];
      const tail: Point[] = side === "above" ? [[foot - 16, top + h - 3], [foot, top + h + 22], [foot + 16, top + h - 3]] : [[edge, level - 16], [tip, level], [edge, level + 16]];
      if (this.hand) this.hand.bubble(this, { x: left, y: top, w, h }, tail, "#15181F");
      else {
        this.box({ x: left, y: top, w, h }, 24, "#FFFFFF", "#15181F", 4);
        g.beginPath();
        for (const [px, py] of tail) g.lineTo(px, py);
        g.fillStyle = "#FFFFFF";
        g.fill();
        g.strokeStyle = "#15181F";
        g.lineWidth = 4;
        g.stroke();
      }
      if (text) this.block(text, { x: left + 28, y: top + 20, w: fitted.width + 4, h: h - 40 }, { ...style, size: fitted.size, valign: "middle" });
      faces.forEach((name, i) => this.icon(name, left + w - (text ? 28 : 20) - face / 2 - (faces.length - 1 - i) * (face + 8), top + h / 2, face, true));
    });
  }
}

export { inOutCubic, linear, outBack, outCubic };
