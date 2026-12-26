// Formulas. MathJax sets the TeX once, before anything is drawn. What it returns is SVG made of a handful of tags, and a small
// reader turns that into paths on a plane where 1000 is the size of the letters: so every symbol can be lit up on its own.
import { shapeOf } from "./canvas.ts";
import { dep } from "./paths.ts";
import type { Rect } from "./types.ts";

type Matrix = [a: number, b: number, c: number, d: number, e: number, f: number];
/** One shape of a formula, where it stands, and the term that it belongs to (-1: none). */
export interface Glyph { at: Matrix; path?: Path2D; box?: Rect; line?: [number, number, number, number]; text?: string; size: number; term: number; color?: string; stroke?: number; /** The room it takes. */ r: Rect }
/** A formula, seen from the left end of its baseline: it goes `up` above and `down` below it. */
export interface Formula { w: number; up: number; down: number; glyphs: Glyph[]; /** Each of the places of each term. */ terms: Rect[][]; wrong?: string }

const GREEK = new Map("α alpha β beta γ gamma δ delta ε epsilon ζ zeta η eta θ theta ι iota κ kappa λ lambda μ mu ν nu ξ xi π pi ρ rho σ sigma τ tau υ upsilon φ phi χ chi ψ psi ω omega Γ Gamma Δ Delta Θ Theta Λ Lambda Ξ Xi Π Pi Σ Sigma Υ Upsilon Φ Phi Ψ Psi Ω Omega".match(/\S+ \S+/g)!.map((pair) => [pair[0], `\\${pair.slice(2)}`]));
/** One name for all that looks the same. */
const plain = (text: string) => (/^\\(?:mid|[lr]?vert)$/.test(text) ? "|" : /^\\(?:cdot|times|ast)$|^[·×]$/.test(text) ? "*" : (GREEK.get(text) ?? text.replace(/^\\var(?=[a-z])/, "\\")));
const [SPACE, SIZE] = [/^(?:\\(?:[,;:! >]|quad|qquad|limits|displaystyle)|~)$/, /^\\(?:left|right|middle|[bB]igg?[lrm]?)$/];
interface Token { text: string; from: number; to: number; /** Part of a name or a text. */ wordy?: boolean }
/** What TeX reads as one: a command, or a letter, a digit, a sign. A list may name a part as people write it: "P(A | B)" is
 *  "P(A \mid B)", "\hat x" is "\hat{x}", and "σ" is "\sigma". */
function read(tex: string): Token[] {
  const raw = [...tex.matchAll(/\\[a-zA-Z]+|\\[\s\S]|\S/g)].map((found): Token => ({ text: plain(found[0]), from: found.index, to: found.index + found[0].length }));
  raw.forEach(({ text }, i) => {
    if (!WORDS.test(text) || raw[i + 1]?.text !== "{") return;
    for (let [j, deep] = [i + 1, 0]; j < raw.length; j++) {
      deep += raw[j].text === "{" ? 1 : raw[j].text === "}" ? -1 : 0;
      raw[j].wordy = true;
      if (!deep) break;
    }
  });
  const all: Token[] = [];
  for (const token of raw) {
    const [open, last] = all.slice(-2);
    if (SPACE.test(token.text)) continue;
    // the size of a bracket is nothing of its own, and {2} is 2
    if (all.length && SIZE.test(all.at(-1)!.text)) Object.assign(all.at(-1)!, { text: token.text, to: token.to });
    else if (token.text === "}" && !token.wordy && open?.text === "{" && !/^[{}]$/.test(last.text)) all.splice(-2, 2, { ...last, from: open.from, to: token.to });
    else all.push(token);
  }
  return all;
}
const WORDS = /^\\(?:text\w*|math(?:rm|sf|tt)|operatorname|mbox|begin|end|class|color|ce|hspace|tag|label)$/;

/** What people say for a part that is a single sign: "K", "sigma", "x hat". Empty if it is more than that, or an ordinary word. */
export function calledAs(term: string): string {
  const [head, next, more] = read(term).map(({ text }) => text);
  const hat = /^\\(hat|bar|tilde|vec|dot)$/.exec(head ?? "")?.[1] ?? "";
  const sign = /^\\?(\p{L}|(?<=\\)[a-z]+)$/iu.exec((hat ? next : head) ?? "")?.[1] ?? "";
  return !sign || (hat ? more : next) !== undefined || (!hat && /^[ai]$/i.test(sign)) ? "" : `${sign} ${hat === "vec" ? "" : hat}`.trim();
}

/** What has the next thing for itself: in \hat{x}_2 the 2 does not belong to the x alone. */
const TAKES = /^(?:[\^_]|\\(?:hat|widehat|bar|overline|underline|tilde|widetilde|vec|dot|ddot|sqrt|[dt]?frac|math\w+|boldsymbol|(?:over|under)brace))$/;

/** Where each term stands in the formula. The longer one wins: with x and x_p in the list, x is not lit up inside of x_p. */
export function termsIn(tex: string, terms: string[]): { from: number; to: number; term: number }[] {
  const all = read(tex);
  const taken = new Set<number>();
  const found: { from: number; to: number; term: number }[] = [];
  const parts = terms.map((term, i) => ({ term: i, parts: read(term.replace(/[²³]/g, (power) => (power === "²" ? "^2" : "^3")).replace(/[₀-₉]/g, (index) => `_${index.codePointAt(0)! - 0x2080}`)).map(({ text }) => text) }));
  for (const { term, parts: wanted } of parts.toSorted((a, b) => b.parts.length - a.parts.length)) {
    const places = all.flatMap((_, i) => (wanted.length && !all[i].wordy && !(wanted.length > 1 && TAKES.test(all[i - 1]?.text ?? "")) && wanted.every((text, k) => all[i + k]?.text === text && !taken.has(i + k)) ? [i] : []))
      // the 1 in 10 is no 1
      .filter((i) => !(/\d/.test(wanted[0]) && /[\d.]/.test(all[i - 1]?.text ?? "")) && !(/\d/.test(wanted.at(-1)!) && /[\d.]/.test(all[i + wanted.length]?.text ?? "")));
    const alone = places.filter((i) => all[i + wanted.length]?.text !== "_");
    let free = -1;
    for (const i of alone.length ? alone : places) {
      if (i < free) continue;
      free = i + wanted.length;
      for (let k = i; k < free; k++) taken.add(k);
      found.push({ from: all[i].from, to: all[free - 1].to, term });
    }
  }
  return found.sort((a, b) => a.from - b.from);
}

const times = ([a, b, c, d, e, f]: Matrix, [A, B, C, D, E, F]: Matrix): Matrix => [a * A + c * B, b * A + d * B, a * C + c * D, b * C + d * D, a * E + c * F + e, b * E + d * F + f];
function matrixOf(text = ""): Matrix {
  let m: Matrix = [1, 0, 0, 1, 0, 0];
  for (const [, what, numbers] of text.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const [x, y] = numbers.split(/[\s,]+/).map(Number);
    if (what === "translate") m = times(m, [1, 0, 0, 1, x, y || 0]);
    if (what === "scale") m = times(m, [x, 0, 0, y ?? x, 0, 0]);
  }
  return m;
}
const unescaped = (text: string) => text.replace(/&(?:#(\d+)|#x([\da-f]+)|(amp|lt|gt|quot|nbsp));/gi, (_, number: string, hex: string, name: string) => (name ? ({ amp: "&", lt: "<", gt: ">", quot: '"', nbsp: "\u00A0" } as Record<string, string>)[name] : String.fromCodePoint(number ? Number(number) : parseInt(hex, 16))));

function shapes(svg: string, terms: number): Formula {
  const formula: Formula = { w: 0, up: 0, down: 0, glyphs: [], terms: Array.from({ length: terms }, () => []) };
  interface State { m: Matrix; term: number; /** Its place among those of the term. */ nth: number; color?: string; tag: string }
  const stack: State[] = [{ m: [1, 0, 0, 1, 0, 0], term: -1, nth: 0, tag: "" }];
  /** Notes where a shape is, once it is on the plane. */
  const add = (glyph: Omit<Glyph, "r">, r: Rect, nth: number) => {
    const [xs, ys] = [[r.x, r.x + r.w], [r.y, r.y + r.h]];
    const corners = xs.flatMap((x) => ys.map((y) => [glyph.at[0] * x + glyph.at[2] * y + glyph.at[4], glyph.at[1] * x + glyph.at[3] * y + glyph.at[5]]));
    const around = (points: number[][]): Rect => {
      const [x, y] = [0, 1].map((i) => Math.min(...points.map((point) => point[i])));
      return { x, y, w: Math.max(...points.map(([x]) => x)) - x, h: Math.max(...points.map(([, y]) => y)) - y };
    };
    formula.glyphs.push({ ...glyph, r: around(corners) });
    if (glyph.term < 0) return;
    const old = formula.terms[glyph.term][nth] as Rect | undefined;
    formula.terms[glyph.term][nth] = around([...corners, ...(old ? [[old.x, old.y], [old.x + old.w, old.y + old.h]] : [])]);
  };
  let hidden = 0;
  for (const [, close, tag, text = "", self, words] of svg.matchAll(/<(\/?)(\w+)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>|([^<]+)/g)) {
    const now = stack.at(-1)!;
    if (words !== undefined) {
      if (now.tag !== "text" || hidden) continue;
      const said = unescaped(words);
      const size = 884;
      add({ at: now.m, text: said, size, term: now.term, color: now.color }, { x: 0, y: -size * 0.75, w: said.length * size * 0.5, h: size }, now.nth);
      continue;
    }
    if (close) {
      if (tag === "title") hidden--;
      else stack.pop();
      continue;
    }
    const attributes = Object.fromEntries([...text.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
    const number = (key: string) => Number(attributes[key] ?? 0);
    if (tag === "title") {
      hidden++;
      continue;
    }
    let m = times(now.m, matrixOf(attributes.transform));
    if (tag === "svg") {
      const [x, y, w, h] = attributes.viewBox.split(/\s+/).map(Number);
      if (stack.length === 1) Object.assign(formula, { w, up: -y, down: h + y });
      // a part of a large bracket: a piece of the stroke, seen through a window
      else m = times(times(m, [1, 0, 0, 1, number("x"), number("y")]), [number("width") / w, 0, 0, number("height") / h, (-x * number("width")) / w, (-y * number("height")) / h]);
    }
    const term = /(?:^|\s)nv(\d+)(?:\s|$)/.exec(attributes.class ?? "")?.[1];
    const color = attributes.fill && !/^(?:currentColor|none)$/.test(attributes.fill) ? attributes.fill : now.color;
    const state: State = { m, term: term ? Number(term) : now.term, nth: term ? formula.terms[Number(term)].length : now.nth, color, tag };
    if (attributes["data-mjx-error"]) formula.wrong = unescaped(attributes["data-mjx-error"]);
    const width = attributes["stroke-width"] ? Number(attributes["stroke-width"]) : 0;
    const own = { at: m, size: 0, term: state.term, color, ...(width && { stroke: width }) };
    if (tag === "path") {
      const path = shapeOf(attributes.d ?? "");
      add({ ...own, path }, boundsOf(attributes.d ?? ""), state.nth);
    } else if (tag === "rect") {
      const box = { x: number("x"), y: number("y"), w: number("width"), h: number("height") };
      if (attributes["data-background"] === undefined) add({ ...own, box }, box, state.nth);
    } else if (tag === "line") {
      const line: Glyph["line"] = [number("x1"), number("y1"), number("x2"), number("y2")];
      add({ ...own, line }, { x: Math.min(line[0], line[2]), y: Math.min(line[1], line[3]), w: Math.abs(line[2] - line[0]), h: Math.abs(line[3] - line[1]) }, state.nth);
    }
    if (!self) stack.push(state);
  }
  return formula;
}

/** The box around a path of MathJax, whose numbers are all places: M, L, Q and T with x and y, H with x, V with y. */
function boundsOf(d: string): Rect {
  const [xs, ys] = [[] as number[], [] as number[]];
  for (const [, command, numbers] of d.matchAll(/([A-Z])([^A-Z]*)/g)) {
    const values = (numbers.match(/-?\d*\.?\d+/g) ?? []).map(Number);
    if (command === "H") xs.push(...values);
    else if (command === "V") ys.push(...values);
    else values.forEach((value, i) => (i % 2 ? ys : xs).push(value));
  }
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return xs.length && ys.length ? { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y } : { x: 0, y: 0, w: 0, h: 0 };
}

interface MathJax { tex2svgPromise(tex: string, how: { display: boolean }): Promise<unknown>; startup: { adaptor: { innerHTML(node: unknown): string } } }
let engine: Promise<MathJax> | undefined;
const known = new Map<string, Formula>();
const keyOf = (tex: string, terms: string[]) => [tex, ...terms].join("\u0000");

/** Sets formulas, so that `formulaOf` has them. */
export async function loadFormulas(all: { tex: string; terms: string[] }[]): Promise<void> {
  const fresh = all.filter(({ tex, terms }) => !known.has(keyOf(tex, terms)));
  if (!fresh.length) return;
  engine ??= dep<{ init(how: object): Promise<MathJax> }>("mathjax").init({ loader: { load: ["input/tex-full", "output/svg"] }, startup: { typeset: false }, svg: { fontCache: "none" } });
  const { tex2svgPromise, startup } = await engine;
  for (const { tex, terms } of fresh) {
    let marked = tex;
    // in braces, because a power is one thing only
    for (const { from, to, term } of termsIn(tex, terms).reverse()) marked = `${marked.slice(0, from)}{\\class{nv${term}}{${marked.slice(from, to)}}}${marked.slice(to)}`;
    // several lines need no frame around them
    const lines = /\\\\|&/.test(marked) && !/\\begin/.test(marked) ? `\\begin{aligned}${marked}\\end{aligned}` : marked;
    known.set(keyOf(tex, terms), shapes(startup.adaptor.innerHTML(await tex2svgPromise(lines, { display: true })), terms.length));
  }
}
export const formulaOf = (tex: string, terms: string[]): Formula | undefined => known.get(keyOf(tex, terms));
