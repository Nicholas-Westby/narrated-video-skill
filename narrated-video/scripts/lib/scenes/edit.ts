// A sentence that people believe, what speaks against it, and a pencil that puts it right: it crosses out the wrong words where they stand, turns
// around and writes the right ones above them. Then the sentence closes up, and all that was right in it has never moved. After two films by Codex.
import { contrast, mix } from "../canvas.ts";
import { inOutCubic, inOutSine, linear, outCubic } from "../clock.ts";
import type { Pen, Point, TextStyle } from "../pen.ts";
import type { Edit, Rect, Scene } from "../types.ts";
import { wide } from "./common.ts";

const [PAPER, INK, PALE] = ["#FFFBEB", "#161C20", "#59646A"];
/** What the pencil does, in seconds after {edit}: it crosses out, turns around and writes. */
const [CROSSED, TURNED, WRITTEN] = [0.6, 0.95, 1.7];
/** How long all of that takes, and how much of it is needed when the voice does not leave as much. */
export const [WORKS, LEAST] = [WRITTEN + 0.05, 0.55];
/** The height of a line of the sentence, for one of its letters: an editor needs room between the lines. How far above the line the new words are written,
 *  and how large. */
const [PITCH, ABOVE, SMALL] = [1.62, 0.86, 0.62];

interface Bit { text: string; line: number; /** Where it stands in the draft, */ from: number; /** and in the corrected sentence. */ to: number }
interface Set { bits: Bit[]; /** Where the change is. */ at: { x: number; line: number }; lines: number; widest: number }

/** Sets the sentence in lines that break at the same places before and after the change, whichever is longer. */
export function typeset({ before, old, now, tail }: Edit, room: number, width: (text: string) => number): Set {
  const [lead, rest] = [before, tail].map((text) => text.split(/\s+/).filter(Boolean));
  // "can[not -> ]" and "[called off -> on].": what has no space between stays together
  const [stuck, hangs] = [/\S$/.test(before), /^\S/.test(tail)];
  const gap = width("a b") - width("a") - width("b");
  const [a, b] = [old, now].map((text) => (text ? width(text) : hangs || stuck ? 0 : -gap));
  const whole = Math.max(a, b) + (hangs ? width(rest[0]) : 0);
  const bits: Bit[] = [];
  let [x, line, widest] = [0, 0, 0];
  const next = () => {
    [x, line] = [0, line + 1];
  };
  lead.forEach((text, i) => {
    const last = stuck && i === lead.length - 1;
    const own = width(text);
    if (x && x + own + (last ? whole : 0) > room) next();
    bits.push({ text, line, from: x, to: x });
    x += own;
    widest = Math.max(widest, x);
    if (!last) x += gap;
  });
  if (!stuck && x && x + whole > room) next();
  const at = { x, line };
  widest = Math.max(widest, x + whole);
  let [from, to] = [x + a, x + b];
  x += Math.max(a, b);
  rest.forEach((text, i) => {
    const own = width(text);
    if (i || !hangs) {
      [from, to, x] = [from + gap, to + gap, x + gap];
      if (x + own > room) {
        next();
        [from, to] = [0, 0];
      }
    }
    bits.push({ text, line, from, to });
    [from, to, x] = [from + own, to + own, x + own];
    widest = Math.max(widest, x);
  });
  return { bits, at, lines: line + 1, widest };
}

/** Red at one end and green at the other, as editors have them, around its middle. */
const LONG = 280;
function pencil(pen: Pen, red: string, green: string): void {
  for (const [color, way] of [[red, -1], [green, 1]] as const) {
    const [tip, wood] = [(way * LONG) / 2, way * (LONG / 2 - 44)];
    pen.shape([[tip, 0], [wood, -19], [wood, 19]], "#E9BE8A");
    pen.shape([[tip, 0], [tip - way * 16, -7], [tip - way * 16, 7]], color);
    const side = (y: number, h: number, fill: string) => pen.box({ x: Math.min(0, wood), y, w: Math.abs(wood), h }, 0, fill);
    side(-19, 38, color);
    side(-19, 11, mix(color, "#FFFFFF", 0.3));
    side(9, 10, mix(color, "#000000", 0.25));
  }
  pen.box({ x: -7, y: -19.5, w: 14, h: 39 }, 0, "#F6E6BE");
}

const NOTES = [["#FFEFB8", -0.012], ["#DCECFA", 0.009], ["#E3F2DC", -0.008], ["#FBE4DA", 0.011]] as const;

export function edit(pen: Pen, scene: Scene, area: Rect): void {
  const { look } = pen;
  const change = scene.edit!;
  const { t, read } = change;
  const [across, icon] = [wide(pen), scene.opts.icon];
  // the colours of a dark look are too pale for paper, and darker they would be brown
  const [red, green] = [[look.bad, "#C3271D"], [look.good, "#08734F"]].map(([own, ink]) => (contrast(own, PAPER) >= 4 ? own : ink));
  const strong = { family: look.head, weight: look.headWeight } as const;
  const caps = (text: string) => (look.caps ? text.toUpperCase() : text);
  const page: Rect = { x: area.x - 34, y: area.y - 28, w: area.w + 68, h: area.h + 36 };
  const inside: Rect = { x: page.x + 84, y: page.y + 118, w: page.w - 140, h: page.h - 150 };

  // the sentence as large as it can be, with room for what is written above it and for what is shown below it
  const [before, old, now, tail] = [change.before, change.old, change.now, change.tail].map(caps);
  const most = inside.h * (across ? 0.46 : 0.5);
  const sizes = Array.from({ length: 19 }, (_, i) => 124 - i * 4);
  const style = (size: number): TextStyle => ({ ...strong, size, color: INK });
  const setIn = (size: number) => typeset({ ...change, before, old, now, tail }, inside.w, (text) => pen.width(text, style(size)));
  const high = (size: number, lines: number) => size * (ABOVE + 0.42 + (lines - 1) * PITCH + 0.72);
  const size = sizes.find((size) => ((set) => set.widest <= inside.w && high(size, set.lines) <= most)(setIn(size))) ?? sizes.at(-1)!;
  const { bits, at, lines, widest } = setIn(size);
  const lineY = (line: number) => inside.y + size * (ABOVE + 0.42) + line * PITCH * size;
  const [X, Y] = [inside.x + at.x, lineY(at.line)];
  const [wideOld, wideNow] = [old, now].map((text) => (text ? pen.width(text, style(size)) : 0));

  const pace = Math.min(1, Math.max(LEAST, (read - t) / WORKS));
  const crossed = old ? pen.p(t, CROSSED * pace, inOutSine) : 0;
  const turned = pen.p(t + (old ? CROSSED : 0) * pace, (TURNED - CROSSED) * pace, inOutSine);
  const written = now ? pen.p(t + (old ? TURNED : TURNED - CROSSED) * pace, (WRITTEN - TURNED) * pace, linear) : 0;
  const done = t + (now ? WRITTEN - (old ? 0 : CROSSED) : CROSSED + 0.1) * pace;
  const gone = pen.p(read, 0.3, linear);
  const closed = pen.p(read + 0.12, 0.6, inOutCubic);

  pen.put(page.x + page.w / 2, page.y + page.h / 2, scene.index ? pen.enter(scene.start + 0.1) : {}, () => {
    pen.layer = "paper";
    pen.box({ ...page, x: page.x + 12, y: page.y + 14 }, 8, "rgba(8,12,16,0.24)");
    pen.box(page, 8, pen.fade([page.x, page.y], [page.x + page.w, page.y + page.h], ["#FFFEF7", PAPER]), "#DDD6BF", 2);
    pen.line([[page.x + 58, page.y + 1], [page.x + 58, page.y + page.h - 1]], { color: "#EFC9BD", width: 3 });
    for (let y = page.y + 40; y < page.y + page.h - 20; y += 58) pen.disc(page.x + 28, y, 8, { fill: "#CFC9B6" });

    const tag = { x: inside.x, y: page.y + 28, w: 268, h: 66 };
    const right = pen.p(read + 0.5, 0.25, outCubic);
    pen.layer = "tag";
    for (const [text, color, a] of [["DRAFT", red, 1 - right], ["CORRECTED", green, right]] as const) if (a > 0) pen.place(tag.x + tag.w / 2, tag.y + tag.h / 2, () => {
      pen.box({ x: -tag.w / 2, y: -tag.h / 2, w: tag.w, h: tag.h }, 6, color);
      pen.label(text, 0, 1, 36, { color: "#FFFFFF", fit: tag.w - 30, ...strong });
    }, { alpha: a, scale: text === "DRAFT" ? 1 : 1.25 - 0.25 * a });
    if (scene.sub) pen.label(scene.sub, tag.x + tag.w + 28, tag.y + tag.h / 2 + 1, 38, { align: "left", weight: 600, color: PALE, fit: page.x + page.w - tag.x - tag.w - LONG - 120 });
    pen.line([[inside.x, page.y + 116], [inside.x + inside.w, page.y + 116]], { color: "#D3CCB4", width: 3 });

    pen.layer = "sentence";
    const cut = widest > inside.w + 1 || high(size, lines) > most + 1;
    for (const { text, line, from, to } of bits) pen.text(text, inside.x + from + (to - from) * closed, lineY(line), style(size), cut);
    /** The tip of the pencil. */
    let tip: Point = [X, Y];
    const waves = Array.from({ length: 25 }, (_, i): Point => [X - 10 + ((wideOld + 20) * i) / 24, Y + size * 0.05 - (size * 0.09 * i) / 24 + Math.sin(i * 1.5) * 2]);
    if (old && gone < 1) pen.place(0, 0, () => {
      pen.text(old, X, Y, style(size));
      if (crossed) tip = pen.line(waves, { p: crossed, color: red, width: Math.max(6, size * 0.085) });
    }, { alpha: 1 - gone });
    const over = Y - size * ABOVE;
    if (now && written) {
      const k = SMALL + (1 - SMALL) * closed;
      const y = over + (Y - over) * closed;
      const show = () => pen.place(X, y, () => pen.text(now, 0, 0, { ...style(size), color: green }), { scale: k });
      if (written < 1) pen.clip({ x: X - 10, y: y - size * 0.6, w: written * (wideNow * SMALL + 14) + 4, h: size * 1.2 }, show);
      else show();
      if (closed < 1) pen.place(0, 0, () => pen.line([[X - 24, over + size * 0.4], [X - 12, over + size * 0.16], [X, over + size * 0.4]], { p: Math.min(1, written * 5), color: green, width: 5 }), { alpha: 1 - closed });
      const lined = pen.p(read + 0.6, 0.45, inOutSine);
      if (lined) pen.line([[X, Y + size * 0.62], [X + wideNow, Y + size * 0.62]], { p: lined, color: green, width: 7 });
    }

    proof(high(size, lines));

    // it lies there, comes, crosses out, turns around on its way up, writes, and goes back
    const lies: Point = [page.x + page.w - 60 - LONG, tag.y + tag.h / 2];
    const begins: Point = old ? waves[0] : [X, over];
    const writes: Point = [X + written * wideNow * SMALL, over + Math.sin(written * 46) * size * 0.12];
    const comes = pen.p(t - 0.45, 0.45, inOutCubic);
    const leaves = pen.p(done + 0.1, 0.5, inOutCubic);
    const way = ([x0, y0]: Point, [x1, y1]: Point, p: number, up: number): Point => [x0 + (x1 - x0) * p, y0 + (y1 - y0) * p - Math.sin(Math.PI * p) * up];
    if (!crossed) tip = way(lies, begins, comes, 30);
    if (turned && old && now) tip = way(waves.at(-1)!, [X, over], turned, 50);
    if (written) tip = writes;
    if (leaves) tip = way(now ? [X + wideNow * SMALL, over] : waves.at(-1)!, lies, leaves, 40);
    const angle = -0.62 * comes * (1 - leaves);
    pen.layer = "pencil";
    pen.place(tip[0] + (Math.cos(angle) * LONG) / 2, tip[1] + (Math.sin(angle) * LONG) / 2, () => pencil(pen, red, green), { angle: angle + (now ? Math.PI * (old ? turned : comes) : 0) });
  });

  /** What speaks against the sentence, one note for each: they have their places from the beginning. */
  function proof(used: number): void {
    const below: Rect = { x: inside.x, y: inside.y + used + 26, w: inside.w, h: inside.h - used - 26 };
    const first = Math.min(...scene.items.map(({ cue }) => cue));
    const shown = pen.p(first, 0.5, inOutCubic);
    pen.layer = "lines";
    pen.line([[below.x, below.y - 18], [below.x + below.w, below.y - 18]], { color: "#D3CCB4", width: 3 });
    // paper that waits
    if (shown < 1) pen.place(0, 0, () => {
      for (let y = below.y + 50; y < below.y + below.h; y += 62) pen.line([[below.x, y], [below.x + below.w, y]], { color: "#EBE5D0", width: 3 });
    }, { alpha: 1 - shown });
    const art = icon ? Math.min(280, below.h * (across ? 0.86 : 0.3)) : 0;
    if (icon) {
      const [cx, cy] = [below.x + below.w / 2, below.y + below.h / 2];
      const [x, y] = across ? [below.x + 20 + art / 2, cy] : [cx, below.y + art / 2];
      pen.icon(icon, cx + (x - cx) * shown, cy + (y - cy) * shown, art);
    }
    const count = scene.items.length;
    const cols = across ? (count === 4 ? 2 : count) : 1;
    const free: Rect = across ? { ...below, x: below.x + (art && art + 70), w: below.w - (art && art + 70) } : { ...below, y: below.y + (art && art + 30), h: below.h - (art && art + 30) };
    pen.cells(free, cols, Math.ceil(count / cols), 34).forEach((cell, i) => {
      const item = scene.items[i];
      if (!item || !pen.past(item.cue)) return;
      const [w, h] = [Math.min(cell.w, count > 1 ? 800 : 1120), Math.min(cell.h, across ? 330 : 360)];
      const [color, angle] = NOTES[i % NOTES.length];
      pen.layer = `note ${i + 1}`;
      const how = pen.enter(item.cue);
      pen.place(cell.cx, cell.cy + how.dy, () => {
        pen.box({ x: -w / 2 + 8, y: -h / 2 + 10, w, h }, 6, "rgba(8,12,16,0.16)");
        pen.box({ x: -w / 2, y: -h / 2, w, h }, 6, color);
        const side = item.icon ? 132 : 0;
        const from = item.detail ? 62 : 0;
        const text = { x: -w / 2 + 36 + side, y: -h / 2 + 22, w: w - 72 - side, h: h - 44 - from };
        if (item.icon) pen.icon(item.icon, -w / 2 + 88, -from / 2, 104);
        pen.block(item.label, text, { size: count > 2 && across ? 50 : count > 1 ? 60 : 70, min: 34, lines: 5, lh: 1.14, weight: 700, color: INK, align: side ? "left" : "center", valign: "middle" });
        if (item.detail) pen.label(item.detail, 0, h / 2 - 46, 36, { weight: 600, color: mix(PALE, "#000000", 0.2), fit: w - 60 });
      }, { angle: angle + (1 - how.a) * 0.05, scale: how.k, alpha: how.a });
    });
  }
}
