// Looks that are more than colours: each of these has its own hand for everything that frames, points and underlines, while
// words, pictures and places stay the same. Print is a poster with printer's marks, brass an old instrument with engraved
// rules, scope a screen for measuring. Designed by Codex for this skill.
import type { Pen, Point } from "./pen.ts";
import type { Rect } from "./types.ts";

export type Art = "print" | "brass" | "scope";
export interface Hand {
  /** Behind everything: the frame of the page. `color` is that of the lines, which on a colour field is the one of its text. */
  ground(pen: Pen, color: string, field: boolean): void;
  /** Where the floor of a stage begins. */
  floor(pen: Pen, y: number, color: string): void;
  /** How far the colours of a backdrop go over to those of the look. */
  tint: number;
  /** Round the picture of a title. `push` goes up for a moment with each sentence. */
  hero(pen: Pen, push: number): void;
  /** What holds a thing together. `now` is 1 while it is spoken about. */
  card(pen: Pen, r: Rect, now: number): void;
  /** The empty place of something that is still to come. */
  ghost(pen: Pen, r: Rect): void;
  /** Below a heading; `title` is the room of its words. */
  rule(pen: Pen, x: number, y: number, w: number, title: Rect): void;
  /** The heading stands in the middle. */
  centred?: boolean;
  /** Behind the title of a stage. */
  plate(pen: Pen, r: Rect): void;
  chip(pen: Pen, r: Rect, fill: string): void;
  bubble(pen: Pen, r: Rect, tail: Point[], line: string): void;
  /** Behind the captions, from one side of the picture to the other. */
  strip(pen: Pen, y: number, h: number): void;
  /** Under the word that is spoken. */
  word?(pen: Pen, r: Rect): void;
  /** A bar in its own coordinates: it begins at 0, ends at `long`, and is `thick` wide around the axis. */
  bar(pen: Pen, long: number, thick: number, color: string): void;
  /** The line of an arrow, up to `p`. */
  shaft?(pen: Pen, path: (color: string, width: number) => void, color: string, width: number): void;
  /** The head of an arrow that points to the right and ends at 0. */
  head(pen: Pen, size: number, color: string, width: number): void;
}

const rect = (pen: Pen, x: number, y: number, w: number, h: number, color: string): void => {
  pen.g.fillStyle = color;
  pen.g.fillRect(x, y, w, h);
};
const faint = (pen: Pen, a: number, draw: () => void): void => pen.put(0, 0, { a }, draw);
/** A slanted stripe with its upper left corner at (x, y). */
const slash = (pen: Pen, x: number, y: number, w: number, h: number, color: string, lean = h * 0.85): void => pen.shape([[x, y], [x + w, y], [x + w - lean, y + h], [x - lean, y + h]], color);
/** The small diamond of an engraver. */
const pin = (pen: Pen, x: number, y: number, r: number, color: string): void => pen.shape([[x, y - r], [x + r * 0.7, y], [x, y + r], [x - r * 0.7, y]], color);
const cross = (pen: Pen, x: number, y: number, r: number, color: string): void => {
  pen.line([[x - r, y], [x + r, y]], { color, width: 3 });
  pen.line([[x, y - r], [x, y + r]], { color, width: 3 });
};
/** A scale along a line, with every fifth stroke longer. */
const scale = (pen: Pen, x: number, y: number, w: number, color: string, up: number): void => {
  const n = Math.max(2, Math.floor(w / 19));
  for (let i = 0; i <= n; i++) pen.line([[x + (w * i) / n, y], [x + (w * i) / n, y - up * (i % 5 ? 7 : 15)]], { color, width: i % 5 ? 2 : 3 });
};
const both = [-1, 1] as const;

const print: Hand = {
  tint: 0.48,
  ground(pen, color, field) {
    const { W, H, look } = pen;
    const hot = field ? "#F9C854" : look.alt;
    for (const [y, x] of [[0, 0], [H - 13, W * 0.65]]) {
      rect(pen, 0, y, W, 13, field ? color : look.ink);
      rect(pen, x, y, W * 0.35, 13, hot);
      for (let i = 0; i < 5; i++) slash(pen, x + W * 0.35 - 12 - i * 23, y, 10, 13, field ? color : look.ink);
    }
    for (const x of [31, W - 31]) {
      for (const y of [32, H - 30]) cross(pen, x, y, 11, field ? color : look.ink);
      faint(pen, 0.26, () => {
        for (let y = 72; y < H - 66; y += 13) for (const i of [-1, 0, 1]) rect(pen, x + 10 * i - 1, y + (i ? 6 : 0), 3, 3, color);
      });
    }
  },
  floor(pen, y, color) {
    rect(pen, 0, y, pen.W, pen.H - y, "rgba(24,49,92,0.06)");
    pen.line([[0, y], [pen.W, y]], { color, width: 4 });
    for (let x = 0; x < pen.W + 30; x += 38) pen.line([[x, y], [x - 21, y + 18]], { color, width: 3 });
  },
  hero(pen, push) {
    const color = pen.look.trim!;
    pen.put(0, 0, { rot: -0.16, a: 0.22 }, () => {
      for (const i of [-1, 0, 1]) rect(pen, -81 + 10 * i - push * 7, 23 * i - 9, 162 + 14 * push, 18, color);
    });
    for (const a of both) for (const b of both) {
      rect(pen, 73 * a - 4, 73 * b - 0.8, 8, 1.6, color);
      rect(pen, 73 * a - 0.8, 73 * b - 4, 1.6, 8, color);
    }
  },
  card(pen, { x, y, w, h }, now) {
    const { look } = pen;
    rect(pen, x, y - 2, w, 4, look.ink);
    rect(pen, x, y + h - 1, w, 2, look.line);
    if (now) faint(pen, now, () => {
      rect(pen, x, y - 2, w, 10, look.mark);
      rect(pen, x, y, 6, Math.min(62, h), look.mark);
      for (let i = 0; i < 3; i++) slash(pen, x + w - 16 - i * 21, y - 3, 11, 14, look.alt, 9);
    });
  },
  ghost: (pen, { x, y, w }) => rect(pen, x, y, w, 3, pen.look.sub),
  rule(pen, x, y, w) {
    rect(pen, x, y + 14, w, 4, pen.look.ink);
    rect(pen, x, y + 11, Math.min(w * 0.29, 260), 10, pen.look.alt);
  },
  plate(pen, r) {
    rect(pen, r.x, r.y, r.w, r.h, pen.look.bg[0]);
    rect(pen, r.x, r.y, r.w, 6, pen.look.alt);
  },
  chip(pen, { x, y, w, h }, fill) {
    const lean = Math.min(10, h * 0.14);
    pen.shape([[x + lean, y], [x + w, y], [x + w - lean, y + h], [x, y + h]], fill);
  },
  bubble(pen, r, tail, line) {
    rect(pen, r.x + 6, r.y + 7, r.w, r.h, pen.look.ink);
    balloon(pen, r, 0, "#FFFCF1", line, tail);
  },
  strip(pen, y, h) {
    rect(pen, 0, y, pen.W, h, "#08141E");
    rect(pen, 0, y, pen.W, 5, "#FBF1D7");
    for (let i = 0; i < 3; i++) slash(pen, 26 + i * 21, y + 15, 11, h - 25, "#E9814F", 16);
  },
  bar(pen, long, thick, color) {
    rect(pen, 0, -thick / 2, long, thick, color);
    if (long > 54) for (const i of [0, 1]) slash(pen, long - 13 - i * 15, -thick / 2, 6, thick, "rgba(255,252,237,0.63)", 14);
  },
  shaft: (_, path, color, width) => path(color, width * 1.3),
  head: (pen, size, color) => pen.shape([[0, 0], [-size, -size * 0.6], [-size, size * 0.6]], color),
};

const brass: Hand = {
  tint: 0.88,
  centred: true,
  ground(pen, color) {
    const { W, H } = pen;
    // the dial of something large, more felt than seen
    faint(pen, 0.085, () => {
      const [x, y, far] = [W / 2, H / 2, Math.hypot(W, H) / 2];
      for (const k of [0.72, 0.735, 0.75, 0.88, 0.89]) pen.disc(x, y, far * k, { stroke: color, width: 2 });
      for (let i = 0; i < 180; i++) {
        const [dx, dy] = [Math.cos((Math.PI * i) / 90), Math.sin((Math.PI * i) / 90)];
        const [a, b] = [far * 0.75, far * 0.75 + (i % 5 ? 9 : 24)];
        pen.line([[x + a * dx, y + a * dy], [x + b * dx, y + b * dy]], { color, width: 2 });
      }
    });
    for (const x of [32, W - 32]) {
      faint(pen, 0.4, () => rect(pen, x - 1, 68, 2, H - 136, color));
      for (const y of [37, H - 30]) pin(pen, x, y, 13, color);
    }
    for (const y of [37, H - 30]) {
      faint(pen, 0.6, () => {
        rect(pen, 56, y - 1, W * 0.43 - 56, 2, color);
        rect(pen, W * 0.57, y - 1, W * 0.43 - 56, 2, color);
      });
      for (const i of [-1, 0, 1]) pin(pen, W / 2 + i * 26, y, i ? 6 : 12, color);
    }
  },
  floor(pen, y, color) {
    rect(pen, 0, y, pen.W, pen.H - y, "rgba(0,0,0,0.15)");
    rect(pen, 0, y - 2, pen.W, 4, color);
    rect(pen, 0, y + 9, pen.W, 2, color);
  },
  hero(pen, push) {
    const color = pen.look.trim!;
    faint(pen, 0.72, () => {
      for (const r of [76, 88]) pen.disc(0, 0, r, { stroke: color, width: 0.7 });
    });
    for (let i = 0; i < 80; i++) {
      const [dx, dy] = [Math.cos((i * Math.PI) / 40), Math.sin((i * Math.PI) / 40)];
      const inner = 79 - (i % 5 ? 0 : 4) - 3 * push;
      pen.line([[inner * dx, inner * dy], [85 * dx, 85 * dy]], { color, width: i % 5 ? 0.7 : 1.4 });
    }
    for (const side of both) pin(pen, 0, 94 * side, 4, pen.look.fieldInk);
  },
  card(pen, { x, y, w, h }, now) {
    const { look } = pen;
    const [middle, foot] = [x + w / 2, y + h - 2];
    const line = (color: string) => {
      for (const side of both) {
        rect(pen, side < 0 ? x + 11 : middle + 16, foot - 1, w / 2 - 27, 2, color);
        pin(pen, middle + side * (w / 2 - 11), foot, 5, color);
      }
      pin(pen, middle, foot, 7 + 5 * now, color);
    };
    line(look.line);
    if (now) faint(pen, now, () => {
      line(look.mark);
      const reach = Math.min(85, w * 0.22);
      for (const side of both) rect(pen, side < 0 ? middle - reach : middle + 18, y - 1, reach - 18, 3, look.mark);
      pin(pen, middle, y, 10, look.mark);
    });
  },
  ghost: (pen, { x, y, w, h }) => pin(pen, x + w / 2, y + h - 2, 8, pen.look.sub),
  rule(pen, x, y, w) {
    const [middle, reach] = [x + w / 2, Math.min(w * 0.34, 465)];
    for (const side of both) rect(pen, side < 0 ? middle - reach : middle + 20, y + 17, reach - 20, 2, pen.look.mark);
    pin(pen, middle, y + 18, 11, pen.look.mark);
  },
  plate(pen, r) {
    rect(pen, r.x, r.y, r.w, r.h, pen.look.bg[0]);
    rect(pen, r.x + 8, r.y + r.h - 7, r.w - 16, 3, pen.look.mark);
  },
  chip(pen, { x, y, w, h }, fill) {
    const cut = Math.min(10, h * 0.14);
    pen.shape([[x + cut, y], [x + w - cut, y], [x + w, y + cut], [x + w, y + h - cut], [x + w - cut, y + h], [x + cut, y + h], [x, y + h - cut], [x, y + cut]], fill);
  },
  bubble(pen, r, tail, line) {
    balloon(pen, r, 10, "#FFF0CA", line, tail);
    for (const x of [r.x + 13, r.x + r.w - 13]) pin(pen, x, r.y + 14, 5, "#7B551D");
  },
  strip(pen, y, h) {
    const { W, look } = pen;
    rect(pen, 0, y, W, h, "#08141E");
    for (const line of [y + 1, y + h - 3]) rect(pen, 33, line, W - 66, 2, look.mark);
    for (const x of [37, W - 37]) pin(pen, x, y + h / 2, 11, look.mark);
  },
  bar(pen, long, thick, color) {
    rect(pen, 0, -thick / 2, long, thick, color);
    rect(pen, 0, -thick / 2 + 4, long, 3, "rgba(255,240,196,0.52)");
    rect(pen, 0, thick / 2 - 8, long, 5, "rgba(7,22,29,0.4)");
    if (long > 30) for (const [x, w] of [[16, 3], [9, 2]]) rect(pen, long - x, -thick / 2, w, thick, "rgba(20,34,43,0.53)");
  },
  // hollow, like a pointer
  shaft(pen, path, color, width) {
    path(color, width);
    if (width >= 5) path(pen.look.bg[0], width * 0.32);
  },
  head: (pen, size, color) => pen.shape([[0, 0], [-size * 0.8, -size * 0.45], [-size * 1.25, 0], [-size * 0.8, size * 0.45]], color),
};

const scope: Hand = {
  tint: 0.88,
  ground(pen, color) {
    const { W, H } = pen;
    const pitch = Math.min(W, H) / 16;
    faint(pen, 0.072, () => {
      for (let x = (W / 2) % pitch; x < W; x += pitch) rect(pen, x - 0.8, 0, 1.6, H, color);
      for (let y = (H / 2) % pitch; y < H; y += pitch) rect(pen, 0, y - 0.8, W, 1.6, color);
    });
    for (const side of both) {
      const x = side < 0 ? 31 : W - 31;
      for (const y of [32, H - 28]) cross(pen, x, y, 11, color);
      faint(pen, 0.6, () => {
        for (let i = 1; i < 40; i++) rect(pen, side < 0 ? x : x - (i % 5 ? 6 : 16), 53 + ((H - 106) * i) / 40, i % 5 ? 6 : 16, 2, color);
      });
    }
    faint(pen, 0.5, () => scale(pen, 85, H - 16, W - 170, color, 1));
  },
  floor(pen, y, color) {
    rect(pen, 0, y, pen.W, pen.H - y, "rgba(0,0,0,0.15)");
    rect(pen, 0, y - 2, pen.W, 4, color);
    scale(pen, 0, y, pen.W, color, -1);
  },
  hero(pen, push) {
    const color = pen.look.trim!;
    const far = 74 + 4 * push;
    for (const a of both) {
      for (const b of both) pen.line([[(far - 20) * a, far * b], [far * a, far * b], [far * a, (far - 20) * b]], { color, width: 1.5 });
      rect(pen, a < 0 ? -89 : 81, -1, 8, 2, pen.look.alt);
      rect(pen, -1, a < 0 ? -89 : 81, 2, 8, pen.look.alt);
    }
  },
  card(pen, { x, y, w, h }, now) {
    const { look } = pen;
    const corners = (color: string, width: number, size: number) => {
      for (const [cx, a] of [[x, 1], [x + w, -1]]) for (const [cy, b] of [[y, 1], [y + h, -1]]) pen.line([[cx + a * size, cy], [cx, cy], [cx, cy + b * size]], { color, width });
    };
    corners(look.line, 3, Math.min(w / 6, h / 5, 12));
    if (now) faint(pen, now, () => {
      corners(look.mark, 5, Math.min(w / 6, h / 5, 12 + 16 * now));
      rect(pen, x + w / 2 - 24, y + h - 3, 48, 6, look.alt);
    });
  },
  ghost: (pen, { x, y, w, h }) => cross(pen, x + w / 2, y + h / 2, 11, pen.look.sub),
  rule(pen, x, y, w, title) {
    const { look } = pen;
    const from = x + w - 92;
    rect(pen, x, y + 15, w, 2, look.line);
    // one beat on the line
    pen.line([[from - 22, y + 16], [from, y + 16], [from + 10, y + 1], [from + 24, y + 30], [from + 34, y + 16], [x + w, y + 16]], { color: look.alt, width: 4 });
    rect(pen, x - 17, title.y + 7, 6, title.h - 10, look.mark);
  },
  plate(pen, r) {
    rect(pen, r.x, r.y, r.w, r.h, pen.look.bg[0]);
    rect(pen, r.x + 5, r.y + 6, 6, r.h - 12, pen.look.mark);
  },
  chip(pen, { x, y, w, h }, fill) {
    rect(pen, x, y, w, h, fill);
    rect(pen, x + 4, y + 5, 3, h - 10, "rgba(0,0,0,0.33)");
  },
  bubble(pen, r, tail, line) {
    balloon(pen, r, 0, "#E9FCFF", line, tail);
    rect(pen, r.x + 9, r.y + 11, 4, r.h - 22, "#06798B");
  },
  strip(pen, y, h) {
    const { W, look } = pen;
    rect(pen, 0, y, W, h, "#08141E");
    rect(pen, 33, y + 1, W - 66, 2, look.line);
    for (const x of [33, W - 33]) cross(pen, x, y + h / 2, 10, look.mark);
  },
  word: (pen, { x, y, w, h }) => rect(pen, x, y + h + 4, w, 3, pen.look.alt),
  // a cursor on a measured line
  bar(pen, long, thick, color) {
    rect(pen, 0, -3, long, 6, color);
    rect(pen, long - Math.min(12, long), -thick / 2, Math.min(12, long), thick, color);
    for (let x = 30; x < long - 12; x += 30) rect(pen, x, -8, 3, 16, color);
  },
  head: (pen, size, color, width) => void pen.line([[-size, -size * 0.54], [0, 0], [-size, size * 0.54]], { color, width }),
};

function balloon(pen: Pen, r: Rect, radius: number, fill: string, line: string, tail: Point[]): void {
  pen.box(r, radius, fill, line, 4);
  pen.shape(tail, fill);
  pen.line(tail, { color: line, width: 4 });
}

export const HANDS: Record<Art, Hand> = { print, brass, scope };
