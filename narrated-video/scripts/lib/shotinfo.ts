// What `nv shot` writes next to a picture: where every button, field, heading and word is. With it a script can say
// `click "Sign in"` and nobody has to look at the picture to guess pixels.
import { existsSync } from "node:fs";
import { readJson } from "./paths.ts";
import { nearest } from "./problems.ts";
import type { Rect } from "./types.ts";

export interface Element extends Rect {
  tag: string;
  id: string;
  classes: string[];
  text: string;
  mark: string;
  /** Under something else, such as the shade of a dialog: maybe still readable, but nothing to click. */
  behind?: boolean;
  /** A part of something larger: only its class names it. */
  inner?: boolean;
  /** A field in which nothing has been typed: what it shows only tells what belongs there. */
  empty?: boolean;
}
/** A word, and where it is. */
export type Read = [text: string, x: number, y: number, w: number, h: number];
/** One of several cards, rows or tiles that are built alike, and the places in it where something is written. Of the same `group` are those
 *  that lie side by side; the same `path` means the same field. */
export interface Card extends Rect { group: number; fields: (Rect & { path: string })[] }
/** Positions are in CSS pixels; the picture has `scale` image pixels for each. */
export interface ShotInfo {
  url: string;
  title: string;
  width: number;
  height: number;
  scale: number;
  elements: Element[];
  /** Every word that can be seen, in the order of the page. A field counts as one. */
  words?: Read[];
  /** Frames and drawings: they may show words that are not in the list. */
  unread?: Rect[];
  cards?: Card[];
  /** Recordings: when each step began, and where everything was once it was done. */
  steps?: { t: number; step: string }[];
  states?: { t: number; elements: Element[] }[];
}

/** Next to login.png lies login.json; next to login.mp4, which may show something else, login.mp4.json. */
export const infoPath = (file: string) => (/\.(png|jpe?g|webp)$/i.test(file) ? file.replace(/\.\w+$/, "") : file) + ".json";

export function readInfo(picture: string, width: number, height: number): ShotInfo {
  const info = existsSync(infoPath(picture)) ? readJson<Partial<ShotInfo>>(infoPath(picture)) : undefined;
  return Array.isArray(info?.elements) && info.width ? (info as ShotInfo) : { url: "", title: "", width, height, scale: 1, elements: [] };
}

/** Finds words however a page writes them: "Ana Lee" is also in ANA LEE, in ana.lee@example.com, and in two cells of a
 *  table that lie side by side. */
export const wherever = (words: string): string => words.trim().split(/\s+/).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[^\\p{L}\\p{N}]*");
/** The places of the words that a text is found in, one list for each time that it is there. */
function places(words: Read[], text: string, pattern = wherever(text)): Rect[][] {
  // what follows without a gap is the rest of the same word, such as "na" after a bold "A"
  const goesOn = ([, x, y, w, h]: Read, [, x2, y2]: Read) => Math.abs(y - y2) < h / 2 && Math.abs(x + w - x2) < h * 0.13;
  let all = "";
  const spans = words.map((word, i) => {
    const from = (all += i && !goesOn(words[i - 1], word) ? " " : "").length;
    return { from, to: (all += word[0]).length };
  });
  return [...all.matchAll(new RegExp(pattern, "giu"))].filter(([said]) => said).map(({ index, 0: said }) => words.filter((_, i) => spans[i].from < index + said.length && spans[i].to > index).map(([, x, y, w, h]) => ({ x, y, w, h })));
}
/** The words in a place, or those of them that say `text`. */
export function within({ words = [] }: ShotInfo, r: Rect, text?: string): Read[] {
  const inside = words.filter(([, x, y, w, h]) => x + w / 2 >= r.x && x + w / 2 <= r.x + r.w && y + h / 2 >= r.y && y + h / 2 <= r.y + r.h);
  if (text === undefined) return inside;
  const [said = []] = places(inside, text, `(?<![\\p{L}\\p{N}])${wherever(text)}(?![\\p{L}\\p{N}])`);
  return inside.filter(([, x, y]) => said.some((at) => at.x === x && at.y === y));
}
/** Every place where some words are said. */
export const everywhere = ({ words = [] }: ShotInfo, text: string): Rect[] => places(words, text, `(?<![\\p{L}\\p{N}])${wherever(text)}(?![\\p{L}\\p{N}])`).map(around);
const around = (parts: Rect[]): Rect => {
  const [x, y] = [Math.min(...parts.map((r) => r.x)), Math.min(...parts.map((r) => r.y))];
  return { x, y, w: Math.max(...parts.map((r) => r.x + r.w)) - x, h: Math.max(...parts.map((r) => r.y + r.h)) - y };
};

/** Splits TARGET=TEXT, what `type=` is given. A target may hold a "=" itself: [name=q]. */
export const TYPED = /^(#[^=]+|"[^"]+"|\[[^\]]+\]|[^=]+)=(.*)$/s;
/** What a step of a recording is aimed at; "" when it is at nothing. */
export function aim(step: string): string {
  const [, verb = "", value = ""] = /^(\w+)=(.*)$/s.exec(step) ?? [];
  if (/^(type|fill|select)$/.test(verb)) return TYPED.exec(value)?.[1] ?? "";
  return /^(click|hover|scroll)$/.test(verb) && !/^-?\d+$/.test(value) ? value : "";
}

/** Where a target is while a recording is at `second`, what else is there, and from which second on it is elsewhere. */
export function follow(info: ShotInfo, target: string, second: number): { at: Rect | string; elements: Element[]; until: number } {
  const { states = [], steps = [] } = info;
  const shown = (i: number) => states[i]?.elements ?? info.elements;
  const find = (i: number) => findTarget({ ...info, elements: shown(i) }, target);
  let now = Math.max(0, states.findLastIndex(({ t }) => t <= second + 0.05));
  // a mark may come a moment before the page has what it points at
  if (typeof find(now) === "string" && states[now + 1]?.t < second + 1.5 && typeof find(now + 1) !== "string") now++;
  const at = find(now);
  let until = Infinity;
  for (let i = now + 1; typeof at !== "string" && i < states.length && until === Infinity; i++) {
    const later = find(i);
    // the page moves all through a scroll, but only at the end of a click
    if (typeof later === "string" || Math.abs(later.x - at.x) + Math.abs(later.y - at.y) > 6) until = /^(scroll|goto)/.test(steps[i - 1]?.step) ? steps[i - 1].t : states[i].t - 0.2;
  }
  return { at, elements: shown(now), until };
}

const INTERACTIVE = new Set(["button", "a", "input", "select", "textarea", "summary", "label"]);

const quote = (target: string) => /^["“](.*)["”]$/.exec(target)?.[1];

/** The rectangle a target means, in CSS pixels: "text", #id, .class, tag, or x,y,w,h (pixels or %). `all`: also what lies
 *  behind a dialog, for whoever wants to hide it. */
export function findTarget({ elements, words = [], ...info }: ShotInfo, target: string, all = false): Rect | string {
  const numbers = /^(\d+(?:\.\d+)?%?)\s*,\s*(\d+(?:\.\d+)?%?)(?:\s*,\s*(\d+(?:\.\d+)?%?))?(?:\s*,\s*(\d+(?:\.\d+)?%?))?$/.exec(target);
  if (numbers) {
    // plain numbers are pixels of the picture as it is seen when it is opened
    const [x, y, w = 60, h = 60] = numbers.slice(1).map((n, i) => (n === undefined ? undefined : n.endsWith("%") ? (parseFloat(n) / 100) * (i % 2 ? info.height : info.width) : parseFloat(n) / info.scale));
    // two numbers are a point: a mark around it
    return numbers[3] ? { x: x!, y: y!, w, h } : { x: x! - 30, y: y! - 30, w: 60, h: 60 };
  }
  const smallest = (list: Element[]) => list.sort((a, b) => Number(INTERACTIVE.has(b.tag)) - Number(INTERACTIVE.has(a.tag)) || a.w * a.h - b.w * b.h)[0] as Element | undefined;
  const quoted = quote(target);
  const wanted = (quoted ?? target).toLowerCase().trim();
  const open = elements.filter((e) => (all || !e.behind) && (!e.inner || target.startsWith(".")));
  const by = (test: (e: Element) => boolean) => smallest(open.filter(test));
  const found = by((e) => e.mark === target) ??
    (quoted === undefined && target.startsWith("#") ? by((e) => `#${e.id}` === target) : undefined) ??
    (quoted === undefined && target.startsWith(".") ? by((e) => e.classes.includes(target.slice(1))) : undefined) ??
    by((e) => e.text.toLowerCase() === wanted) ?? by((e) => e.text.toLowerCase().startsWith(wanted)) ?? by((e) => e.text.toLowerCase().includes(wanted)) ??
    (quoted === undefined ? by((e) => e.tag === wanted) : undefined);
  if (found) return found;
  // some words that are no button, no heading and no cell, but there. Others stand close to them
  const [said] = wanted ? places(words, wanted, `(?<![\\p{L}\\p{N}])${wherever(wanted)}(?![\\p{L}\\p{N}])`) : [];
  if (said) return { ...around(said), tight: true } as Rect;
  if (!elements.length) return "the picture has no element list (it was not taken with nv shot), so give x,y,w,h in its pixels";
  const names = open.flatMap((e) => [e.id && `#${e.id}`, e.text && `"${e.text.slice(0, 40)}"`]).filter(Boolean);
  const close = nearest(target.replace(/["“”]/g, ""), names.map((n) => n.replace(/"/g, "")));
  return `no element matches${close ? `; closest: ${close}` : ""}. Known: ${names.slice(0, 14).join(", ")}`;
}

/** Every place that a target names, for whoever wants to cover it: all that has this class, or all words that say it, and
 *  the fields and pictures that are called so. */
export function findAll(info: ShotInfo, target: string): Rect[] | string {
  const one = findTarget(info, target, true);
  if (typeof one !== "string" && /^[\d.]+%?\s*,/.test(target)) return [one];
  const text = quote(target);
  const named = text === undefined ? info.elements.filter((e) => e.mark === target || `#${e.id}` === target || (target.startsWith(".") && e.classes.includes(target.slice(1)))) : [];
  if (named.length) return named;
  const holds = (a: Rect, b: Rect) => a.x <= b.x + b.w / 2 && a.x + a.w >= b.x + b.w / 2 && a.y <= b.y + b.h / 2 && a.y + a.h >= b.y + b.h / 2;
  const said = places(info.words ?? [], text ?? target).flat();
  const called = info.elements.filter((e) => new RegExp(wherever(text ?? target), "iu").test(e.text) && !said.some((r) => holds(e, r)));
  // of a card and the picture in it, both called so, the picture is meant
  const all = [...said, ...called.filter((e) => !called.some((other) => other.w * other.h < e.w * e.h && holds(e, other)))];
  if (all.length) return all;
  return typeof one === "string" ? one : info.elements.filter((e) => e.tag === target.toLowerCase());
}
