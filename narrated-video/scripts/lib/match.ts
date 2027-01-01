// Finds the spoken word at which each item should appear: the moment its label is said. This is what lets a
// script go without timing marks.
import { numbersIn } from "./facts.ts";
import { articles } from "./letter.ts";
import { calledAs } from "./tex.ts";
import type { Item, Word } from "./types.ts";

const NUMBERS = "zero one two three four five six seven eight nine ten eleven twelve".split(" ");

/** Whether a token is a number: "#4200", "#t790", "two". */
const figure = (token: string) => /^(?:#t?)?\d/.test(token) || NUMBERS.includes(token);

/** Words as they are compared: no case, no punctuation, no plural or verb ending, "9" as "nine". */
function stem(word: string): string {
  let w = word.toLowerCase().replace(/['’]s$/, "").replace(/[^\p{L}\p{N}]+/gu, "");
  if (/^\d+$/.test(w) && +w < NUMBERS.length) return NUMBERS[+w];
  if (w === "not") return "no"; // the arrow says "no", the voice says "if not"
  if (w === "without") return "#less"; // like no other word, above all not like "with"
  for (const end of ["ing", "ed", "es", "s"]) {
    if (w.endsWith(end) && w.length - end.length >= 3) {
      w = w.slice(0, -end.length);
      break;
    }
  }
  return w.length > 3 ? w.replace(/e$/, "") : w;
}
/** How much two words are the same. "resolv" and "resolver" are for this purpose, though "resolver" itself would be better;
 *  "car" and "cart" are not. Of numbers, one meaning has to be the same. */
function alike(a: string, b: string): number {
  if (a === b) return 1;
  if (a[0] === "#" || b[0] === "#") return a[0] === b[0] && a.slice(1).split("|").some((x) => b.slice(1).split("|").includes(x)) ? 1 : 0;
  return Math.min(a.length, b.length) >= 4 && Math.abs(a.length - b.length) <= 3 && (a.startsWith(b) || b.startsWith(a)) ? 0.85 : 0;
}
/** Words that say little about what is meant. */
const STOP = new Set("a an the of to in on at by for from with and or but as is are was be it its this that your you my our their his her we they i so then than into out up get got make do does did have has had go can will".split(" ").map(stem));
/** How people tell that something comes back. */
const REPLY = new Set("back answer return reply replies response respond".split(" ").map(stem));
const split = (text: string) => text.replace(/([a-z])([A-Z])/g, "$1 $2").split(/[\s\-–—/_:.,()]+/).map(stem).filter(Boolean);
/** Numbers as they are compared: "4,200" and "four thousand two hundred" are "#4200", 13:10 and 1:10 pm are "#t790". Who says
 *  "at nine" may mean 9:00. */
const amounts = (text: string) => numbersIn(text).map(({ said, at, values, times }) => {
  const hours = values.length ? [] : times.filter((time) => time % 60 === 0).map((time) => time / 60);
  return { at, end: at + said.length, token: `#${[...values, ...times.map((time) => `t${time}`), ...hours.flatMap((hour) => [hour, hour % 12 || 12])].join("|")}` };
});
/** Every word and every number of a label. */
const tokens = (text: string): string[] => {
  let from = 0;
  return [...amounts(text), { at: text.length, end: 0, token: "" }].flatMap(({ at, end, token }) => {
    const before = split(text.slice(from, at));
    from = end;
    return token ? [...before, token] : before;
  });
};
/** What to listen for: the telling words of a label, or all of them when it has no others. */
const telling = (text: string) => {
  const all = tokens(text);
  const kept = all.filter((w) => !STOP.has(w));
  return kept.length ? kept : all;
};

/** `unit` counts the words, but a number of several words as one. */
export interface Heard { token: string; word: number; sentence: number; unit: number }
export interface Candidate { word: number; score: number; /** The last word that belongs to it. */ end?: number }

export const listen = (words: Word[], from: number, to: number): Heard[] => {
  const heard: Heard[] = [];
  let [sentence, unit, at] = [0, 0, 0];
  const all = words.slice(from, to + 1).map(({ w }) => w).join(" ");
  const [numbers, unnamed] = [amounts(all), articles(all)];
  for (let i = from; i <= to; i++) {
    const end = at + words[i].w.length;
    const number = numbers.find((x) => x.at < end && x.end > at);
    if (number && number.at >= at) heard.push({ token: number.token, word: i, sentence, unit: ++unit });
    // "a server" does not speak of client A
    const article = unnamed.some((x) => x >= at && x < end);
    for (const token of split(words[i].w)) if (!article || token !== "a") heard.push({ token, word: i, sentence, unit: number ? unit : ++unit });
    at = end + 1;
    if (/[.!?]["”’)]*$/.test(words[i].w)) sentence++;
  }
  return heard;
};

/** Every place where part of `text` is said, scored by how much of it is. Of a long text, four telling words are enough.
 *  What only comes in the next sentence counts less: "thirsty again. It is never" does not say "never thirsty". So does a word
 *  that the labels `beside` it have, too: of "major middle" and "minor middle", the first word tells which one is meant, and
 *  of "with the skill" and "without the skill" one that is not telling anywhere else. */
export function places(text: string, heard: Heard[], weight = 1, beside: string[] = []): Candidate[] {
  const common = (w: string) => beside.some((other) => alike(w, other));
  const wanted = telling(text).every(common) ? tokens(text) : telling(text);
  if (!wanted.length) return [];
  // several numbers beside a name count like one word: who says "Lotus" means "Lotus 1-2-3, 1983"
  const figures = wanted.filter(figure).length;
  const worth = wanted.map((w) => (common(w) ? 0.35 : figures > 1 && figures < wanted.length && figure(w) ? 1 / figures : 1));
  const enough = Math.min(4, worth.reduce((a, b) => a + b, 0));
  const found: Candidate[] = [];
  heard.forEach(({ token, word, sentence, unit }, i) => {
    if (!wanted.some((w) => alike(w, token))) return;
    const near = heard.slice(i).filter((h) => h.unit < unit + wanted.length * 2 + 2);
    const later = common(token) ? 0.25 : 0.5;
    const said = wanted.reduce((sum, w, k) => sum + worth[k] * near.reduce((most, h) => Math.max(most, alike(w, h.token) * (h.sentence === sentence ? 1 : later)), 0), 0);
    const end = Math.max(word, ...wanted.map((w) => near.find((h) => h.sentence === sentence && alike(w, h.token))?.word ?? word));
    found.push({ word, score: weight * Math.min(1, said / enough), end });
  });
  return found;
}

/** Where one of two answers is said. What the `other` one has, too, tells little, and "eight minutes" is not "2 minutes". */
export function answers(text: string, heard: Heard[], other: string): Candidate[] {
  const figures = telling(text).filter(figure);
  return places(text, heard, 1, telling(other)).filter(({ word, end }) => !figures.length || heard.some((h) => h.word >= word && h.word <= (end ?? word) && figures.some((w) => alike(w, h.token))));
}

/** Whether `prose` says a good part of `text`: at least `share` of its telling words, one after the other or not. */
export function says(prose: string, text: string, share: number): boolean {
  const [heard, wanted] = [tokens(prose), [...new Set(telling(text))]];
  return wanted.filter((w) => heard.some((h) => alike(w, h))).length >= wanted.length * share;
}

/** How much each of these texts has to do with `text`, from 0 to 1. A word that comes in all of them says little. */
export function kinship(text: string, others: string[]): number[] {
  const heard = others.map(tokens);
  const wanted = [...new Set(telling(text))].map((w) => {
    const found = heard.map((tokens) => Math.max(0, ...tokens.map((token) => alike(w, token))));
    return { found, worth: Math.log(1 + others.length / (0.5 + found.filter(Boolean).length)) };
  });
  const all = wanted.reduce((sum, { worth }) => sum + worth, 0) || 1;
  return others.map((_, i) => wanted.reduce((sum, { found, worth }) => sum + found[i] * worth, 0) / all);
}

/** The word at which the voice begins to say all of this. */
export const wordOf = (text: string, words: Word[], from: number, to: number): number | undefined => places(text, listen(words, from, to)).find(({ score }) => score >= 0.75)?.word;

/** When one of these names is said, from `from` to `to`: at each word that tells it from the others and from what is `beside`
 *  them. */
export function mentions(names: string[], words: Word[], from: number, to: number, beside: string[] = []): { t: number; which: number }[] {
  const all = [...names, ...beside].map(telling);
  const own = all.slice(0, names.length).map((tokens, i) => tokens.filter((w) => !all.some((other, j) => j !== i && other.some((x) => alike(w, x)))));
  const found: { t: number; which: number }[] = [];
  const [first, last] = [words.findIndex(({ s }) => s >= from), words.findLastIndex(({ s }) => s < to)];
  for (const { token, word } of first < 0 ? [] : listen(words, first, last)) {
    const which = own.findIndex((tokens) => tokens.some((x) => alike(x, token)));
    if (which >= 0 && found.at(-1)?.which !== which) found.push({ t: words[word].s, which });
  }
  return found;
}

/** The word at which the voice first speaks of each part of a drawing: by all of its name, or by a word of it that no other part has. "The gate" is
 *  neither of two gates, and a "gate keeper" is no keeper. */
export function partsSaid(names: string[], words: Word[], from: number, to: number): (number | undefined)[] {
  const all = names.map(telling);
  const heard = listen(words, from, to);
  const whole = (i: number, at: number) => all[i].every((w, n) => heard[at + n] && alike(w, heard[at + n].token));
  return all.map((name, i) => {
    const own = name.filter((w) => !all.some((other, j) => j !== i && other.some((x) => alike(x, w))));
    // where the longer name of another part is said, this one is not
    const longer = (at: number) => all.some((other, j) => j !== i && other.length > name.length && other.some((_, n) => at >= n && whole(j, at - n)));
    const at = heard.findIndex(({ token }, at) => own.some((w) => alike(w, token)) || (whole(i, at) && !longer(at)));
    return heard[at]?.word;
  });
}

/** The word at which the voice says how many there were: the number, or where there was nothing "none", "zero", "not one". Rather in the sentence
 *  that names them than later, and there rather after the name than before it. */
export function countSaid(value: number, words: Word[], from: number, to: number, name: number): number | undefined {
  const over = words.findIndex(({ w }, i) => i >= name && /[.!?…]["”’)]*$/.test(w));
  const first = (all: number[]) => all.find((word) => word >= name && word <= over) ?? all.findLast((word) => word < name) ?? all[0];
  if (value) return first(listen(words, from, to).filter(({ token }) => token[0] === "#" && token.slice(1).split("|").includes(String(value))).map(({ word }) => word));
  const all = Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
  const like = (what: RegExp) => first(all.filter((word) => what.test(words[word].w.replace(/[^\p{L}\d]/gu, ""))));
  return like(/^(?:none|zero|nothing|nobody|nil|0)$/i) ?? like(/^(?:no|not|never)$/i);
}

/** "at two" means a time, "two things" does not. */
const BY = /^(?:at|by|until|till|from|before|after|around|since)$/i;
/** What the voice speaks of, from its first word to its last one. */
interface Told { item: Item; word: number; end: number; score: number; /** The words are those of its detail. */ detail?: boolean; /** It is about when it ends. */ over?: boolean }
/** What the voice speaks of, one after the other: everything that it calls by its label, an appointment also by its time, and either by its
 *  detail. */
export function follow(items: Item[], words: Word[], from: number, to: number): Told[] {
  const heard = listen(words, from, to);
  const labels = items.map(({ label }) => tokens(label));
  const timed = (text: string, weight: number) => places(text, heard, weight).filter(({ word }) => BY.test(words[word - 1]?.w ?? "") || /^(?:noon|midday|midnight)\b/i.test(words[word].w));
  const found = items.flatMap((item, i) => {
    const beside = labels.filter((_, j) => j !== i).flat();
    // "one thing" is not the 1:1 with the manager: a number alone names nothing
    const named = telling(item.label).filter((w) => !figure(w));
    const called = ({ word, end }: Candidate) => !named.length || heard.some((h) => h.word >= word && h.word <= end! && named.some((w) => alike(w, h.token)));
    return [
      ...[...places(`${item.when ?? ""} ${item.label}`, heard, 1, beside), ...places(item.label, heard, 1, beside)].filter(called),
      ...(item.when ? timed(item.when, 0.7) : []),
      ...(item.clock?.written ? timed(item.clock.written, 0.6).map((place) => ({ ...place, over: true })) : []),
      ...(item.detail ? places(item.detail, heard, 0.9).map((place) => ({ ...place, detail: true })) : []),
    ].filter(({ score }) => score >= 0.5).map((place) => ({ ...place, end: place.end!, item }));
  });
  // of several that a word may belong to, the best is meant, and of those the longest name
  const told: Told[] = [];
  for (const one of found.sort((a, b) => Math.round((b.score - a.score) * 50) || b.end - b.word - (a.end - a.word) || a.word - b.word)) if (!told.some(({ word, end }) => one.word <= end && one.end >= word)) told.push(one);
  return told.sort((a, b) => a.word - b.word);
}

/** The first of these items that the voice at least touches upon: "start the fix there" is about "Merge the login fix". */
export function touched(items: Item[], words: Word[], from: number, to: number, apart: (word: number) => boolean): { item: Item; word: number } | undefined {
  for (const { token, word } of listen(words, from, to)) {
    const item = token[0] === "#" || apart(word) ? undefined : items.find(({ label }) => telling(label).some((w) => alike(w, token)));
    if (item) return { item, word };
  }
  return undefined;
}

/** Whether a sentence stops between two words. "e.g." and "Dr." end in a full stop and do not end a sentence, nor does "No. 5" or an initial. */
export const ends = ({ w, initial }: Word, next: Word): boolean => /[.!?…]["'”’)\]]*$/.test(w) && !initial && !/^(?:mr|mrs|ms|dr|st|vs|etc|e\.g|i\.e)\.$/i.test(w) && !(/^no\.$/i.test(w) && /^\d/.test(next.w)) && !/^\p{Ll}/u.test(next.w);

/** The sentences that are said: when each begins and ends, when the next one begins, and whether it asks something. "The club?" only calls a name. */
export function sentencesOf(words: Word[], a: number, b: number): { s: number; t: number; next: number; asks: boolean; words: Word[] }[] {
  const found: ReturnType<typeof sentencesOf> = [];
  let from = a;
  for (let i = a; i <= b; i++) if (i === b || ends(words[i], words[i + 1])) {
    found.push({ s: words[from].s, t: words[i].e, next: i < b ? words[i + 1].s : Infinity, asks: i - from >= 2 && /\?["”’)]*$/.test(words[i].w), words: words.slice(from, i + 1) });
    from = i + 1;
  }
  return found;
}

/** When each of some words is said while somebody reads them out, more or less as they are written; NaN for those that are not. */
export function reading(parts: string[], words: Word[], from: number, to: number): number[] {
  const heard = listen(words, from, to);
  let at = 0;
  return parts.map((part) => {
    const wanted = tokens(part).filter((token) => !STOP.has(token));
    // the next words, and not the same word in another sentence later on
    const hit = heard.findIndex(({ token }, i) => i >= at && i < at + 24 && wanted.some((x) => alike(x, token)));
    if (hit < 0) return NaN;
    at = hit + 1;
    return words[heard[hit].word].s;
  });
}

/** What messages call an item. */
export const nameOf = (item: Item): string => item.label || item.art || item.icon || item.target || (item.from && item.to ? `${nameOf(item.from)} -> ${nameOf(item.to)}` : "item");

/** All that somebody can read on an item. */
export const written = (item: Item): string => [item.label, item.detail, item.left?.label, item.right?.label, ...(item.cells ?? []).map(({ label }) => label)].filter(Boolean).join(" ");

/** Where a whole item is said: by its label, else by its other texts. `beside` it are the labels of the others. */
function sayings(item: Item, heard: Heard[], code: string[], others: Item[]): Candidate[] {
  const beside = others.filter((other) => other !== item).flatMap((other) => [other.label, other.left?.label ?? "", other.right?.label ?? ""]).flatMap(tokens);
  const quoted = /^["“](.*)["”]$/.exec(item.target ?? "")?.[1] ?? "";
  // a number and what it counts belong together, and so do a time and what happens then: whichever is said first brings both
  // a photo without a label may be known by the name of its file, unless a camera gave it
  const file = /\.\w+$/.test(item.target ?? "") && !item.label ? item.target!.replace(/^.*[\\/]|\.\w+$/g, "").replace(/\b(?:img|dsc\w?|pxl|dji|mvimg|image|photo|picture|screenshot)\b|[\d_]+/gi, " ").trim() : "";
  // what two of them are called says nothing about which one is meant: "nine positive" and "fifty positive"
  const twin = item.written !== undefined && others.some((other) => other !== item && other.label.toLowerCase() === item.label.toLowerCase());
  const rank: [string, number][] = [[file, 0.9], [item.written || item.when ? `${item.written || item.when} ${item.label}` : "", 1.05], [item.label, twin ? 0.5 : 1], [item.verb === "term" ? calledAs(item.target!) : "", 0.8], [quoted, 1], [item.left?.label ?? "", 0.8], [item.right?.label ?? "", 0.8], [item.written ?? "", 0.7], [item.when?.split(":")[0] ?? "", 0.6], [item.detail, 0.45], ...(item.cells ?? []).map(({ label }): [string, number] => [label, 0.5]), [item.label || !item.lines ? "" : code.slice(item.lines[0] - 1, item.lines[1]).join(" "), 0.4]];
  return rank.flatMap(([text, weight]) => (text ? places(text, heard, weight, beside) : []));
}

/** Items in the order they are listed, each at a later word than the one before, with the best total score. */
export function inOrder(all: Candidate[][]): (Candidate | undefined)[] {
  type State = { score: number; word: number; picks: (Candidate | undefined)[] };
  let states: State[] = [{ score: 0, word: -1, picks: [] }];
  for (const candidates of all) {
    const next: State[] = states.map((s) => ({ ...s, picks: [...s.picks, undefined] }));
    for (const c of candidates) {
      if (c.score < 0.3) continue;
      const before = states.filter((s) => s.word < c.word).reduce<State | undefined>((a, b) => (!a || b.score > a.score ? b : a), undefined);
      // of two equal matches the earlier one wins
      if (before) next.push({ score: before.score + c.score - c.word * 1e-4, word: c.word, picks: [...before.picks, c] });
    }
    // keep, for each word, only the best way to get there
    const best = new Map<number, State>();
    for (const s of next) if ((best.get(s.word)?.score ?? -1) < s.score) best.set(s.word, s);
    states = [...best.values()];
  }
  return states.reduce((a, b) => (b.score > a.score ? b : a)).picks;
}

const ORDER = [["first", "one", "firstly"], ["second", "two", "secondly"], ["third", "three", "thirdly"], ["fourth", "four"], ["fifth", "five"], ["sixth", "six"]];

/** An item that is never named gets the sentence that is about it: the one that begins with its number ("Second, ..."),
 *  or shares a telling word with it. `picks` holds the items that are named, and gets the others. */
function bySentence(items: Item[], picks: (number | undefined)[], words: Word[], from: number, to: number): void {
  const starts = words.flatMap((_, i) => (i >= from && i <= to && (i === from || /[.!?:]["”’)]*$/.test(words[i - 1].w)) ? [i] : []));
  const tokens = starts.map((start, s) => listen(words, start, (starts[s + 1] ?? to + 1) - 1).map((h) => h.token));
  const free = new Set(starts.map((_, s) => s));
  for (const word of picks) if (word !== undefined) free.delete(starts.findLastIndex((start) => start <= word));
  items.forEach((item, i) => {
    if (picks[i] !== undefined) return;
    const low = picks.slice(0, i).findLast((word) => word !== undefined) ?? from - 1;
    const high = picks.slice(i + 1).find((word) => word !== undefined) ?? to + 1;
    const open = [...free].filter((s) => starts[s] > low && starts[s] < high);
    const numbered = (s: number) => {
      const [a, b] = tokens[s].filter((token) => token[0] !== "#");
      const word = a === "step" ? b : a;
      return ORDER[i]?.some((x) => stem(x) === word) || (i > 0 && /^(then|next|after|final|finally|last|lastly)$/.test(word));
    };
    const about = telling(written(item));
    const s = open.find(numbered) ?? open.find((s) => tokens[s].some((token) => !STOP.has(token) && about.some((w) => alike(w, token))));
    if (s === undefined) return;
    picks[i] = starts[s];
    free.delete(s);
  });
}

/** The word index at which each item is first said, or undefined. `fixed` are the words of the items that a mark has placed
 *  already: what is listed between two of them is looked for between them. `crossed` are items that are said clearly, but
 *  earlier or later than their place in the list. */
export function matchItems(items: Item[], words: Word[], from: number, to: number, code: string[], fixed = new Map<Item, number>()): { at: Map<Item, number | undefined>; crossed: Map<Item, number> } {
  const heard = listen(words, from, to);
  const result = new Map<Item, number | undefined>();
  const crossed = new Map<Item, number>();
  const arrows = items.filter((item) => item.from && item.to);
  const rest = items.filter((item) => !(item.from && item.to));
  const free = arrows.length > 0 || items.some((item) => item.at || item.near || item.was || item.legs || item.geo || /^(?:term|part|name)$/.test(item.verb ?? ""));
  if (free) {
    // boxes of a diagram and parts of a drawing may be said in any order
    for (const item of rest) {
      if (fixed.has(item)) continue;
      const best = sayings(item, heard, code, rest).filter((c) => c.score >= 0.4).reduce<Candidate | undefined>((a, b) => (!a || b.score > a.score + 0.01 ? b : a), undefined);
      result.set(item, best?.word);
    }
    const mentions = (item: Item) => places(item.label, heard).filter((c) => c.score >= 0.5).map((c) => c.word);
    inOrder(arrows.map((arrow, i) => {
      if (fixed.has(arrow)) return [{ word: fixed.get(arrow)!, score: 3 }];
      const replies = arrows.slice(0, i).some((other) => other.from === arrow.to && other.to === arrow.from) ? heard.filter(({ token }) => REPLY.has(token)).map(({ word }) => ({ word, score: 0.5 })) : [];
      const label = arrow.label ? places(arrow.label, heard) : [];
      const [starts, ends] = [mentions(arrow.from!), mentions(arrow.to!)];
      // between its two ends, and near the second: "the browser *asks* the resolver"
      const pairs = starts.flatMap((a) => ends.filter((b) => Math.abs(b - a) <= 14 && a !== b).map((b) => ({ word: Math.max(Math.min(a, b) + 1, Math.max(a, b) - 2), score: b > a ? 0.8 : 0.45 })));
      return [...label, ...pairs, ...replies, ...ends.map((word) => ({ word, score: 0.35 }))];
    })).forEach((pick, i) => result.set(arrows[i], pick?.word));
  } else {
    const said = rest.map((item) => (fixed.has(item) ? [{ word: fixed.get(item)!, score: 3 }] : sayings(item, heard, code, rest)));
    const picks = inOrder(said).map((pick, i) => pick?.word ?? fixed.get(rest[i]));
    said.forEach((candidates, i) => {
      if (picks[i] !== undefined) return;
      const best = candidates.reduce<Candidate | undefined>((a, b) => (!a || b.score > a.score + 0.01 ? b : a), undefined);
      if (best && best.score >= 0.7 && !picks.includes(best.word)) crossed.set(rest[i], best.word);
    });
    bySentence(rest, picks, words, from, to);
    picks.forEach((word, i) => result.set(rest[i], word));
  }
  for (const item of fixed.keys()) result.delete(item);
  return { at: result, crossed };
}
