// Code that lights up line by line, and a terminal that types as the commands are spoken.
import { inOutCubic, linear } from "../clock.ts";
import { PICTURES, icon } from "../icons.ts";
import type { Pen, TextStyle } from "../pen.ts";
import { CODE } from "../styles.ts";
import type { Rect, Scene } from "../types.ts";
import { focus, heading, upright, wide } from "./common.ts";

const KEYWORDS = new Set("abstract as async await break case catch class const continue def default defer del do elif else enum except export extends false finally fn for from func function go if impl implements import in interface is lambda let loop match mod mut new nil none not null of or and package pass pub public private protected raise return select self static struct super switch then this throw trait true try type typeof union unsafe use using var void where while with yield end begin create table insert into values update set delete join on group by order limit".split(" "));
const TOKEN = /(\/\/.*|#(?!\w+["'])\s.*|--\s.*|\/\*.*?\*\/)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|\b(0x[\da-f]+|\d[\d_.]*)\b|([A-Za-z_$][\w$]*)(?=(\()?)|(\s+|.)/giu;

/** A line of code as coloured pieces. It knows no language in particular, which is enough for a few lines. */
function colours(line: string, lang: string): [text: string, color: string][] {
  if (lang === "text" || lang === "txt") return [[line, CODE.ink]];
  const pieces: [string, string][] = [];
  for (const [text, note, string, number, word, call] of line.matchAll(TOKEN)) {
    const color = note ? CODE.note : string ? CODE.str : number ? CODE.num : word && KEYWORDS.has(lang === "sql" ? word.toLowerCase() : word) ? CODE.key : call ? CODE.call : CODE.ink;
    if (pieces.at(-1)?.[1] === color) pieces.at(-1)![0] += text;
    else pieces.push([text, color]);
  }
  return pieces;
}

/** How many letters wide a text is. Fonts for code have no emoji, so each is drawn as a picture, two letters wide. */
const columns = (text: string) => [...text.replace(PICTURES, "00")].length;
const signs = (text: string) => text.match(new RegExp(`${PICTURES.source}|[^]`, "gu")) ?? [];

/** Writes letters with the font and emoji as pictures. Returns where the next piece begins. */
function write(pen: Pen, text: string, x: number, y: number, letter: number, style: TextStyle): number {
  for (const part of text.split(new RegExp(`(${PICTURES.source})`, "gu"))) {
    if (icon(part, 40)) pen.put(0, 0, { a: style.alpha ?? 1 }, () => pen.icon(part, x + letter, y, letter * 1.9, true));
    // signs one by one: the font would turn >= into one that nobody can type
    else if (part.trim()) part.split(/(?<=[^\p{L}\d\s])(?=[^\p{L}\d\s])/u).reduce((at, piece) => (pen.text(piece, at, y, style), at + columns(piece) * letter), x);
    x += columns(part) * letter;
  }
  return x;
}

function panel(pen: Pen, r: Rect, title: string): Rect {
  pen.box(r, 20, CODE.bg, pen.look.edge ? pen.look.line : "rgba(255,255,255,0.14)", pen.look.edge || 2);
  ["#FF5F57", "#FEBC2E", "#28C840"].forEach((color, i) => {
    pen.g.beginPath();
    pen.g.arc(r.x + 36 + i * 32, r.y + 32, 9, 0, 7);
    pen.g.fillStyle = color;
    pen.g.fill();
  });
  if (title) pen.text(title, r.x + r.w / 2, r.y + 32, { size: 26, weight: 500, color: CODE.dim, align: "center", family: "JetBrains Mono" });
  return { x: r.x + 34, y: r.y + 72, w: r.w - 68, h: r.h - 98 };
}

/** The letter size at which `lines` fit, and the width of one letter at that size. */
function letters(pen: Pen, lines: string[], box: Rect, gutter: number, largest = 44): { size: number; letter: number; row: number } {
  const style = { size: 1, family: "JetBrains Mono", weight: 500 };
  const each = pen.width("0".repeat(20), style) / 20;
  const longest = Math.max(10, ...lines.map(columns));
  const size = Math.min(largest, (box.w - gutter) / (longest * each), box.h / (lines.length * 1.5));
  return { size, letter: each * size, row: size * 1.5 };
}

const NOTE = { size: 52, min: 30, weight: 700, lh: 1.16, balance: true };

/** The room for the code and for its notes: next to each other or one below the other, as lets the code be larger. */
function share(pen: Pen, box: Rect, lines: string[], notes: string[], gutter: number): { frame: Rect; note?: Rect } {
  if (!notes.length) return { frame: box };
  const options: { frame: Rect; note: Rect; least: number }[] = [];
  for (const part of wide(pen) ? [0.34, 0.27, 0.21] : []) {
    const w = box.w * part - 44;
    if (part < 0.34 && notes.some((note) => pen.fit(note, { w, h: 300 }, { ...NOTE, lines: 4 }).size < 46)) break;
    options.push({ frame: { ...box, w: box.w * (1 - part) }, note: { ...box, x: box.x + box.w - w, w }, least: 1.03 });
  }
  const h = Math.max(...notes.map((note) => pen.fit(note, { w: box.w, h: 180 }, { ...NOTE, lines: 3 }).height)) + 10;
  options.push({ frame: { ...box, h: box.h - h - 30 }, note: { ...box, y: box.y + box.h - h, h }, least: 1.12 });
  const size = ({ frame }: { frame: Rect }) => letters(pen, lines, { ...frame, w: frame.w - 68, h: frame.h - 98 }, gutter).size;
  return options.reduce((a, b) => (size(b) > size(a) * b.least ? b : a));
}

export function code(pen: Pen, scene: Scene, area: Rect): void {
  const { look, g } = pen;
  const box = heading(pen, scene, area);
  const { lines, lang } = scene.code;
  const gutter = 70;
  const { frame, note } = share(pen, box, lines, scene.items.map((x) => x.label).filter(Boolean), gutter);
  const below = note && note.y > box.y;
  const probe = letters(pen, lines, { x: 0, y: 0, w: frame.w - 68, h: frame.h - 98 }, gutter);
  const r = { ...frame, h: Math.min(frame.h, lines.length * probe.row + 110) };
  r.y += (frame.h - r.h) / 2;
  pen.layer = "code";
  pen.put(r.x + r.w / 2, r.y + r.h / 2, scene.index ? pen.enter(scene.start + 0.1) : {}, () => {
    const inner = panel(pen, r, scene.opts.file ?? "");
    const { size, letter, row } = letters(pen, lines, inner, gutter);
    const y = (line: number) => inner.y + (line - 0.5) * row;
    // the light glides from one group of lines to the next instead of jumping
    const lights = scene.items.map((item) => ({ item, p: pen.p(item.cue, 0.45, inOutCubic) })).filter((x) => x.p > 0);
    let band: [number, number] | undefined;
    for (const { item, p } of lights) band = band ? [band[0] + (item.lines![0] - band[0]) * p, band[1] + (item.lines![1] - band[1]) * p] : item.lines;
    const on = lights.length ? lights[0].p : 0;
    if (band) {
      pen.put(0, 0, { a: on }, () => {
        pen.box({ x: r.x + 12, y: y(band[0]) - row / 2, w: r.w - 24, h: (band[1] - band[0] + 1) * row }, 10, "rgba(124,199,255,0.17)");
        g.fillStyle = CODE.call;
        g.fillRect(r.x + 12, y(band[0]) - row / 2, 6, (band[1] - band[0] + 1) * row);
      });
    }
    lines.forEach((line, i) => {
      const lit = band ? Math.max(0, Math.min(1, i + 1 - band[0] + 1, band[1] - i)) : 1;
      pen.put(0, 0, { a: 1 - 0.52 * on * (1 - lit) }, () => {
        pen.text(String(i + 1), inner.x + 34, y(i + 1), { size: size * 0.72, weight: 500, color: CODE.dim, align: "right", family: "JetBrains Mono" });
        let x = inner.x + gutter;
        for (const [text, color] of colours(line, lang)) x = write(pen, text, x, y(i + 1), letter, { size, weight: 500, color, family: "JetBrains Mono" });
      });
    });
  });
  scene.items.forEach((item, i) => {
    if (!item.label || !note) return;
    const a = focus(pen, scene.items, i);
    if (!a) return;
    const at = below ? { ...note, y: r.y + r.h + 30 } : { ...note, y: r.y, h: r.h };
    pen.layer = `note ${i + 1}`;
    pen.put(at.x, at.y + at.h / 2, { a, dy: 14 * (1 - pen.p(item.cue, 0.4)) }, () => pen.block(item.label, at, { ...NOTE, lines: below ? 3 : 7, valign: "middle", color: look.ink }));
  });
}

export function terminal(pen: Pen, scene: Scene, area: Rect): void {
  const box = heading(pen, scene, area);
  const { lines } = scene.code;
  const probe = letters(pen, lines, { x: 0, y: 0, w: box.w - 68, h: box.h - 98 }, 0, upright(pen) ? 40 : 42);
  const r = { ...box, h: Math.min(box.h, lines.length * probe.row + 120) };
  r.y += (box.h - r.h) / 2;
  pen.layer = "terminal";
  pen.put(r.x + r.w / 2, r.y + r.h / 2, scene.index ? pen.enter(scene.start + 0.1) : {}, () => {
    const inner = panel(pen, r, "");
    const { size, letter, row } = letters(pen, lines, inner, 0, upright(pen) ? 40 : 42);
    const mono = { size, weight: 500, family: "JetBrains Mono" };
    // a command is typed at a brisk human speed, or faster when the next one is close behind
    const typing = scene.items.map((item, i) => Math.max(0.15, Math.min(1.6, 0.2 + item.label.length * 0.035, ((scene.items[i + 1]?.cue ?? Infinity) - item.cue) * 0.75)));
    scene.items.forEach((item, i) => {
      const [first, last] = item.lines!;
      const y = (line: number) => inner.y + (line - 0.5) * row;
      const text = item.label;
      const p = pen.p(item.cue, typing[i], linear);
      const before = scene.items[i - 1];
      const ready = before ? pen.p(Math.min(item.cue, before.cue + typing[i - 1] + 0.3), 0.1) : 1;
      const prompt = item.prompt ?? "$";
      const from = columns(prompt) + 1;
      if (ready) pen.text(prompt, inner.x, y(first), { ...mono, color: CODE.str, weight: 700 });
      const shown = signs(text).slice(0, Math.round(p * signs(text).length)).join("");
      write(pen, shown, inner.x + letter * from, y(first), letter, { ...mono, color: CODE.ink, weight: 700 });
      if (ready && (p < 1 || i === scene.items.length - 1)) {
        pen.g.fillStyle = CODE.ink;
        pen.g.fillRect(inner.x + letter * (from + 0.15 + columns(shown)), y(first) - size * 0.55, letter * 0.85, size * 1.1);
      }
      for (let line = first + 1; line <= last; line++) {
        const a = pen.p(item.cue + typing[i] + 0.2 + (line - first) * 0.07, 0.15);
        const output = lines[line - 1];
        if (a) write(pen, output, inner.x, y(line), letter, { ...mono, alpha: a, color: /\b(fail|error|denied|fatal)/i.test(output) ? "#FF8A80" : /✓|✔|\b(pass|ok|done|success)/i.test(output) ? CODE.str : "#C3CADB" });
      }
    });
  });
}
