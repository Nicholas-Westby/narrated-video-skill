// `live:` in a `stat`: what goes on all the time, counted at its true speed since the film began. "44 per second" is 880 when the film is 20
// seconds old: nobody has to imagine how much that is.
import { sentencesOf } from "./match.ts";
import { isUnit, numberIn } from "./numbers.ts";
import { numbersIn, stands } from "./facts.ts";
import type { Item, Rate, Scene, Word } from "./types.ts";

const LONG: Record<string, number> = { s: 1, sec: 1, second: 1, min: 60, minute: 60, h: 3600, hr: 3600, hour: 3600, day: 86400, week: 604800, month: 2629746, year: 31556952 };
/** "per second", "/s", "a minute", "every 7 minutes", "twice a day" */
const TIME = new RegExp(`\\s*(?:/\\s*|\\b(?:(once|one|twice)\\s+)?(?:in\\s+)?(?:per|each|every|an?)\\s+)(\\d+(?:\\.\\d+)?\\s+)?(${Object.keys(LONG).join("|")})s?\\b(?!['’]s|\\s+(?:ago|old|later))`, "i");
const MONEY = /[$€£¥]/;

/** Reads a rate from a number and the words beside it: "44 per second | lightning flashes", "44 | lightning flashes per second". Undefined if
 *  nothing says how long it takes. */
export function readRate(written: string, label: string): { rate: Rate; label: string } | undefined {
  const own = TIME.exec(written);
  const found = own ?? TIME.exec(label);
  if (!found) return undefined;
  const [phrase, often = "", many, name] = found;
  const amount = (own ? written.replace(phrase, " ") : written).trim();
  const [digits = ""] = /(?:\d[\d,]*)?\.?\d+/.exec(amount) ?? [];
  const [head, behind = ""] = digits ? [amount.slice(0, amount.indexOf(digits)), amount.slice(amount.indexOf(digits) + digits.length)] : [""];
  const tail = behind.trim();
  const value = digits ? numberIn(digits) : /twice/i.test(often) ? 2 : 1;
  const per = value / (Number(many ?? 1) * LONG[name.toLowerCase()]);
  // of things there is a whole number, and an amount moves in steps that the eye can follow
  const thing = !MONEY.test(head) && !isUnit(tail.split(/\s/)[0]);
  const places = thing || per >= 10 ? 0 : MONEY.test(head) ? 2 : per >= 0.1 ? 1 : 2;
  const words = own ? label : label.replace(phrase, " ").replace(/\s{2,}/g, " ").trim();
  return { rate: { per, head, tail: `${tail && /^\s/.test(behind) ? " " : ""}${tail}`, places, written: (own ? written : `${written} ${phrase.trim()}`).trim() }, label: words };
}

/** How much it has come to at `t`, as it is written: "$1,240", "312 km". */
export function totalAt({ per, head, tail, places }: Rate, t: number): string {
  const [whole, part] = (Math.floor(Math.max(0, per * t) * 10 ** places + 1e-6) / 10 ** places).toFixed(places).split(".");
  return `${head}${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${part ? `.${part}` : ""}${tail}`;
}

/** What a unit is called when somebody says it. */
const SAID: Record<string, RegExp> = { km: /^kilomet/i, m: /^met(?:er|re)/i, mi: /^mile/i, kg: /^kilo/i, t: /^ton/i, l: /^lit/i, gb: /^gigab/i, mb: /^megab/i, tb: /^terab/i, "$": /^dollar/i, "€": /^euro/i, "£": /^pound/i };
/** A number that the voice says about something that runs, although it is another one at that moment. */
export function miscounted(scene: Scene, words: Word[]): { said: string; t: number; there: string } | undefined {
  const all = [...scene.items.flatMap(({ rate, label }) => (rate ? [{ rate, label }] : [])), ...(scene.runs ? [scene.runs] : [])];
  const mine = words.filter(({ s }) => s >= scene.start && s < scene.end);
  if (!all.length || !mine.length) return undefined;
  for (const { words: sentence } of sentencesOf(mine, 0, mine.length - 1)) {
    const text = sentence.map(({ w }) => w).join(" ");
    for (const { at, said, values } of numbersIn(text)) {
      if (!values.length) continue;
      const before = text.slice(0, at).split(" ").length - 1;
      const { s: t } = sentence[Math.min(before, sentence.length - 1)];
      const next = /^[^\p{L}]*(\p{L}+)/u.exec(text.slice(at + said.length))?.[1] ?? "";
      const about = all.filter(({ rate, label }) => {
        const unit = (rate.tail.trim().split(/\s/)[0] || rate.head).toLowerCase();
        return SAID[unit]?.test(next) || (unit && next.toLowerCase().startsWith(unit)) || label.toLowerCase().split(/\s+/).some((word) => word.length > 3 && word.slice(0, 5) === next.toLowerCase().slice(0, 5));
      });
      // the rate itself, or as many as there are now, is right
      const right = ({ rate }: (typeof all)[number]) => values.some((x) => stands(x, numberIn(rate.written)) || Math.abs(x - rate.per * t) <= Math.max(1, rate.per * t * 0.08));
      if (about.length && !about.some(right)) return { said: `${said} ${next}`, t, there: totalAt(about[0].rate, t) };
    }
  }
  return undefined;
}

/** When the voice points at the number in the corner: "that number up there", "in the corner". */
export const pointedAt = (scene: Scene, words: Word[]): number[] => {
  const mine = words.filter(({ s, w }) => w && s >= scene.start && s < scene.end);
  return mine.filter(({ w }, i) => /^corner\b/i.test(w) || (/^there\b/i.test(w) && /^up$/i.test(mine[i - 1]?.w ?? "")) || (/^(?:number|counter)\b/i.test(w) && /^(?:that|this)$/i.test(mine[i - 1]?.w ?? "") && !/^(?:up|in)$/i.test(mine[i + 1]?.w ?? ""))).map(({ s }) => s - 0.1);
};
/** Whether an item is what runs in the corner. */
export const same = (item: Item, scene: Scene): boolean => item.rate !== undefined && item.rate.per === scene.runs?.rate.per;

/** When what runs in the corner comes to the amounts in a text that are in its unit, such as "878 km", in seconds since the film began. */
export function timesFor({ runs }: Scene, text: string): number[] {
  if (!runs) return [];
  const { per, head, tail } = runs.rate;
  const unit = (tail.trim().split(/\s/)[0] || head).toLowerCase();
  return numbersIn(text).flatMap(({ at, said, values: [x] }) => (x && unit && [text.slice(at + said.length).trim(), text.slice(0, at).trim().slice(-1)].some((beside) => beside.toLowerCase().startsWith(unit)) ? [x / per] : []));
}

/** How far the number in the corner is during a scene, and when it comes to the amounts that this one shows in the same unit. */
export function meanwhile(scene: Scene, clock: (t: number) => string): string {
  const at = (t: number) => `${totalAt(scene.runs!.rate, t)} at ${clock(t)}`;
  const amounts = scene.items.flatMap(({ written = "", label, detail }) => [written, label, detail].flatMap((text) => timesFor(scene, text)));
  return [at(scene.start), at(scene.end), ...amounts.map((t) => `it comes to ${at(t + 1e-6)}`)].join(", ");
}

/** What runs in a scene, for its author: how far it is when it comes, and at the end. */
export const reached = (items: Item[], end: number, clock: (t: number) => string): string => items.filter(({ rate }) => rate).map(({ rate, cue, label }) => `${label}: ${totalAt(rate!, cue)} at ${clock(cue)}, ${totalAt(rate!, end)} at ${clock(end)}`).join("; ");
