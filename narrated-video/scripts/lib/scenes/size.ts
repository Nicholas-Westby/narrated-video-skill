// How much a number is, drawn to scale out of the words beside it: "down from 9 h" is two bars, "4.4 / 5" are stars, and of "17% fewer" a piece
// of a bar is gone. One number alone says how many; it takes something beside it to say whether that is a lot.
import { inOutCubic } from "../clock.ts";
import { inOneUnit, numberIn } from "../numbers.ts";
import type { Pen, Point } from "../pen.ts";
import type { Rect } from "../types.ts";

export interface Size {
  /** What it was and what it is; a part of a whole; by how much the whole got smaller or larger; as many times as one. */
  form: "bars" | "part" | "less" | "more" | "times";
  /** On one scale. A part counts from 0 to 1. */
  value: number;
  was?: number;
  /** As it is written: "9 h". */
  before?: string;
  /** Of how many a part is: five stars, ten people. */
  of?: number;
  stars?: boolean;
  /** "down from 9 h" is not true of 12 h. */
  wrong?: string;
}

const AMOUNT = String.raw`([$€£¥]?\s?\d[\d.,]*\d|[$€£¥]?\s?\d)(\s?%|\s?(?:[a-zµ]+)\b)?(\s\d+\s?(?:min|m|sec|s)\b)?`;
const MOVED = "down|up|fell|fallen|falls|rose|risen|rises|grew|grown|dropped|cut|reduced|improved|increased|decreased|went|changed|shrunk|shrank|climbed";
/** "down from 9 h", "was 9 h", "instead of 9", "9 h before" */
const WAS = [
  new RegExp(String.raw`\b(${MOVED})\b(?:\s+\w+){0,2}?\s+from\s+(?:about\s+|around\s+|nearly\s+|almost\s+|over\s+)?${AMOUNT}(?!\s*(?:to|until|till|-|–)\s*\d)`, "i"),
  new RegExp(String.raw`\b(was|were|previously|formerly|instead of|vs\.?|versus|compared (?:to|with)|used to be|before:)\s+(?:about\s+|around\s+|nearly\s+|almost\s+|over\s+)?${AMOUNT}`, "i"),
  new RegExp(String.raw`(?:^|[,;(])\s*(from)\s+${AMOUNT}(?!\s*(?:to|until|till|-|–)\s*\d)`, "i"),
];
const LESS = /^(?:\w+\s){0,2}?(?:fewer|less|lower|down|drop|fall|decline|decrease|reduction|cheaper|smaller|shorter|lighter|saved|savings?|off)\b/i;
const MORE = /^(?:\w+\s){0,2}?(?:more|up|growth|increase|higher|rise|larger|bigger|longer|extra|gain)\b/i;

const known = new Map<string, Size | null>();
/** What is known about the size of a number from the words beside it; undefined if they say nothing. */
export function sizeOf(written: string, label: string): Size | undefined {
  const key = `${written}|${label}`;
  if (!known.has(key)) known.set(key, find(written, label) ?? null);
  return known.get(key) ?? undefined;
}

function find(written: string, label: string): Size | undefined {
  const found = WAS.map((like) => like.exec(label)).find(Boolean);
  const before = found ? found.slice(2, 5).join("").trim() : undefined;
  const down = found && /^(?:down|fell|fall|drop|cut|reduc|decreas|shr[ua]nk)/i.test(found[1]);
  const up = found && /^(?:up|rose|ris|gr[eo]w|increas|climb)/i.test(found[1]);
  const wrong = (from: number, to: number) => (found && ((down && to >= from) || (up && to <= from)) ? `${written} is not ${found[1].toLowerCase()} from ${before}` : undefined);
  const [, part, whole] = /^\s*(\d[\d.,]*)\s*(?:\/|(?:out\s+)?of)\s*(\d[\d.,]*)(?:\s+\S.*)?$/i.exec(written) ?? [];
  if (part) {
    const [a, b, old] = [numberIn(part), numberIn(whole), before ? numberIn(before) : NaN];
    if (!(b > 0 && a >= 0 && a <= b)) return undefined;
    const was = old >= 0 && old <= b ? old / b : undefined;
    return { form: "part", value: a / b, of: Number.isInteger(b) && b >= 2 && b <= 20 ? b : undefined, stars: b <= 10 && /\b(?:rat(?:ed|ing)s?|stars?|reviews?|scores?)\b/i.test(`${written} ${label}`), ...(was !== undefined && { was, before, wrong: wrong(old, a) }) };
  }
  const [, often] = /^\s*(\d+(?:\.\d+)?)\s*(?:x|×|times)(?:\s|$)/i.exec(written) ?? [];
  if (often) return +often > 1 && +often <= 24 ? { form: "times", value: +often } : undefined;
  const value = numberIn(written);
  if (!(Math.abs(value) >= 0)) return undefined;
  const share = /%/.test(written);
  if (share && !before) {
    const by = Math.abs(value) / 100;
    if (/^\s*of\b/i.test(label)) return by <= 1 ? { form: "part", value: by } : undefined;
    if ((/^\s*[-−–]/.test(written) || LESS.test(label)) && by > 0 && by <= 1) return { form: "less", value: by };
    if ((/^\s*\+/.test(written) || MORE.test(label)) && by > 0 && by <= 9) return { form: "more", value: by };
    return value >= 0 && by <= 1 ? { form: "part", value: by } : undefined;
  }
  if (!before) return undefined;
  // "from 12 countries" is not what it was before
  const unit = (text: string) => /[$€£¥%]|[a-zµ]+/i.exec(text)?.[0].toLowerCase() ?? "";
  if (found![1].toLowerCase() === "from" && (!unit(written) || unit(before) !== unit(written))) return undefined;
  const both = inOneUnit([written, before]);
  if ("wrong" in both || !both.every((x) => x >= 0) || both[0] === both[1] || !Math.max(...both)) return undefined;
  if (share && both.every((x) => x <= 100)) return { form: "part", value: both[0] / 100, was: both[1] / 100, before, wrong: wrong(both[1], both[0]) };
  return { form: "bars", value: both[0], was: both[1], before, wrong: wrong(both[1], both[0]) };
}

const GOLD = "#F4B223";
/** Draws it in `r`. `p`: how far the number has come. */
export function drawSize(pen: Pen, size: Size, r: Rect, p: number, icon = ""): void {
  const { look, g } = pen;
  const { form, value, was } = size;
  const quiet = look.line;
  const now = was === undefined ? value * p : was + (value - was) * p;
  const middle = r.y + r.h / 2;
  const block = (x: number, y: number, w: number, h: number, color: string) => {
    if (w <= 0) return;
    g.beginPath();
    g.roundRect(x, y, w, h, Math.min(look.radius ? 8 : 0, w / 2));
    g.fillStyle = color;
    g.fill();
  };
  if (form === "part" && size.of) {
    const { of } = size;
    const step = Math.min(r.h * 1.25, r.w / of);
    const [s, left] = [step * 0.8, r.x + (r.w - step * of) / 2];
    const draw = (x: number, on: boolean) => {
      if (size.stars) return star(pen, x, middle, s * 0.56, on ? GOLD : quiet);
      if (icon) return void pen.put(0, 0, { a: on ? 1 : 0.2 }, () => pen.icon(icon, x, middle, s * 1.1, true));
      pen.disc(x, middle, s * 0.42, { fill: on ? look.mark : quiet });
    };
    for (let i = 0; i < of; i++) {
      const x = left + step * (i + 0.5);
      const full = Math.max(0, Math.min(1, now * of - i));
      if (full < 1) draw(x, false);
      if (!full) continue;
      if (full === 1) draw(x, true);
      else quietClip(pen, { x: x - s * 0.56, y: r.y - 20, w: s * 1.12 * full, h: r.h + 40 }, () => draw(x, true));
    }
    return;
  }
  if (form === "times") {
    const [h, gap] = [r.h * 0.42, Math.min(12, r.w / value / 8)];
    const one = Math.min(r.h * 1.6, r.w / Math.ceil(value));
    const left = r.x + (r.w - one * value) / 2;
    block(left, r.y, one - gap, h, look.sub);
    for (let i = 0; i < value; i++) {
      const share = Math.min(1, value - i);
      const come = Math.max(0, Math.min(1, p * value - i));
      block(left + one * i, r.y + r.h - h, (one * share - gap) * come, h, look.mark);
    }
    return;
  }
  if (form === "bars") {
    const [h, large] = [r.h * 0.42, Math.max(value, was!)];
    const text = { size: Math.max(26, Math.min(48, h * 0.8)), weight: 700, color: look.sub };
    const room = pen.width(size.before!, text) + 18;
    // the name of the old one stands behind it, also when that is the longer one
    const long = Math.min(r.w - room, r.w * 0.86);
    const at = (x: number) => (x / large) * long;
    const left = r.x + (r.w - long - room) / 2;
    block(left, r.y, Math.max(4, at(was!)), h, look.sub);
    pen.text(size.before!, left + at(was!) + 18, r.y + h / 2, text);
    block(left, r.y + r.h - h, Math.max(4, at(now)), h, look.mark);
    return;
  }
  const h = Math.min(r.h, 86) * 0.72;
  const y = middle - h / 2;
  if (form === "part") {
    block(r.x, y, r.w, h, quiet);
    block(r.x, y, Math.max(h * 0.2, r.w * now), h, look.mark);
    if (was !== undefined) block(r.x + r.w * was - 3, y - 12, 6, h + 24, look.ink);
    return;
  }
  // the whole, and the piece that is gone or has come
  const whole = form === "less" ? r.w : r.w / (1 + value);
  if (form === "less") {
    const cut = r.x + whole * (1 - value);
    block(r.x, y, whole * (1 - value) - 5, h, look.sub);
    const gone = inOutCubic(Math.max(0, Math.min(1, (p - 0.35) / 0.65)));
    pen.put(0, 0, { a: 1 - 0.82 * gone, dx: 14 * gone, dy: 12 * gone }, () => block(cut, y, whole * value, h, look.mark));
    const edge: Point[] = [[cut + 3, y + 3], [r.x + whole - 3, y + 3], [r.x + whole - 3, y + h - 3], [cut + 3, y + h - 3], [cut + 3, y + 3]];
    if (gone) pen.put(0, 0, { a: gone }, () => pen.line(edge, { color: look.mark, width: 5, dash: [14, 12] }));
  } else {
    block(r.x, y, whole - 5, h, look.sub);
    block(r.x + whole, y, whole * value * p, h, look.mark);
  }
}

/** Like `clip`, for shapes that are not noted anyway. */
function quietClip(pen: Pen, r: Rect, draw: () => void): void {
  const { g } = pen;
  g.save();
  g.beginPath();
  g.rect(r.x, r.y, r.w, r.h);
  g.clip();
  draw();
  g.restore();
}

function star(pen: Pen, x: number, y: number, r: number, color: string): void {
  pen.shape(Array.from({ length: 10 }, (_, i): Point => {
    const [far, turn] = [i % 2 ? r * 0.44 : r, (Math.PI * i) / 5 - Math.PI / 2];
    return [x + Math.cos(turn) * far, y + Math.sin(turn) * far];
  }), color);
}
