// `change`: a rule that becomes another one, told by a few cases that stay as they are. Where the rule is a limit, it is worked out here who
// is on which side of it, before and after.
import { timeOf } from "./day.ts";
import { ARROW, findIcon, takeIcon } from "./loose.ts";
import { mentions, nameOf, reading, sentencesOf, wordOf } from "./match.ts";
import { inOneUnit, onOneScale } from "./numbers.ts";
import { type Problems, nearest } from "./problems.ts";
import type { Change, Item, Scene, Word } from "./types.ts";

const CLOCK = String.raw`\d{1,2}[:h]\d{2}(?:\s?[ap]\.?m\b\.?)?|\d{1,2}\s?[ap]\.?m\b\.?|noon|midday|midnight`;
/** A number with what belongs to it: "€50", "10 GB", "3.5 %", but not the "and" of "16 and over". */
const NUMBER = String.raw`[-−]?[$€£¥]?\s?\d(?:[\d.,]*\d)?(?:\s?(?:%|[$€£¥]|°[CF]?|(?!(?:and|or|to|of|for|if|in|on|at|per|by|from|is|are|the|an?|each)\b)\p{L}+))?`;
export const AMOUNT = new RegExp(`(?<![\\p{L}\\d.,])(?:${CLOCK}|${NUMBER})`, "iu");
const amountIn = (text: string): string => AMOUNT.exec(text)?.[0].trim() ?? "";
const HOP = new RegExp(`^(.*?)\\s*(?:${ARROW})\\s*(.*)$`, "u");
const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** On which side of a limit a rule holds, and whether it holds at the limit itself. The first that fits counts: "16 or over" is not "over 16". */
const WAYS: [way: RegExp, up: boolean, itself: boolean][] = [
  [/\b(?:no (?:more|later|older|longer) than|up to|at most|max(?:imum)?|by|until|till|within|or (?:less|fewer|earlier|younger|under|below))\b|≤|<=/i, false, true],
  [/\b(?:no (?:less|fewer|earlier|younger) than|at least|min(?:imum)?|from|since|starting|(?:or|and) (?:more|over|older|later|above|up))\b|≥|>=|\+/i, true, true],
  [/\b(?:under|below|before|(?:less|fewer|younger|earlier|shorter|cheaper) than)\b|</i, false, false],
  [/\b(?:over|above|after|beyond|past|(?:more|older|later|longer) than)\b|>/i, true, false],
];

const RULE = "write it as it was and as it is: rule: Staff only -> Staff and contractors, or with a limit that moves, rule: posted by 17:00 -> 16:55";

/** "posted by 17:00 -> 16:55" as the rule before and after: what the second half leaves out is as it was. */
function ruleOf({ rule = "", from, to }: Record<string, string>): [string, string] | undefined {
  const inner = /^(.*)\[([^[\]]*)\](.*)$/.exec(rule);
  const [, a = from, b = to] = HOP.exec(inner?.[2] ?? rule) ?? [];
  if (!a?.trim() || !b?.trim()) return undefined;
  if (inner) return [a, b].map((part) => `${inner[1]}${part}${inner[3]}`.replace(/\s+/g, " ").trim()) as [string, string];
  const [was, is] = [amountIn(a), amountIn(b)];
  if (!was || is !== b.trim()) return [a.trim(), b.trim()];
  // "from €50 -> 40" means € as well
  return [a.trim(), a.replace(was, /^[\d.,:]+$/.test(is) ? was.replace(/\d(?:[\d.,:]*\d)?/, is) : is).trim()];
}

/** "Friday | Monday", each with the icon that it may have. */
export const sidesIn = (text: string): { icon: string; label: string }[] => (text.includes("|") ? text.split("|") : text.split(/,\s+/)).map((part) => part.trim()).filter(Boolean).map((part) => {
  const [icon, label] = findIcon(part);
  return { icon, label };
});

/** Minutes after midnight, or undefined if these are not all times of a day. */
function clocks(texts: string[]): number[] | undefined {
  const times = texts.map((text) => (new RegExp(`^(?:${CLOCK})$`, "i").test(text) ? timeOf(text) : undefined));
  if (times.some((time) => !time)) return undefined;
  // "11:30, 12:15, 1:00" goes on after noon
  const plain = !times.some((time) => time!.half || (time!.sure && time!.at !== 720)) && times.some((time) => time!.at >= 480);
  return times.map((time) => time!.at + (plain && time!.at < 480 ? 720 : 0));
}
const apartInTime = (minutes: number): string => [minutes >= 60 ? `${Math.floor(minutes / 60)} h` : "", minutes % 60 ? `${minutes % 60} min` : ""].filter(Boolean).join(" ");

/** The number behind a name or in front of it, and the name without it: "Lamp €44", "€44 lamp", "Ana, 17". */
function takeAmount(label: string): [name: string, amount: string] {
  const found = [...label.matchAll(new RegExp(AMOUNT.source, "giu"))].at(-1);
  if (!found) return [label, ""];
  const name = `${label.slice(0, found.index)} ${label.slice(found.index + found[0].length)}`.replace(/\s+/g, " ").replace(/^[\s:,;(–—-]+|[\s:,;()–—-]+$/g, "");
  return [name, found[0].trim()];
}

/** Whom the new rule moves. Fills `scene.change`, and says of every case where it was and where it is. */
export function readChange(scene: Scene, problems: Problems): void {
  const { opts, items, line } = scene;
  const wrong = (message: string, fix: string, at = line) => void problems.error("change", at, message, fix);
  const behind = items.map((item) => {
    const parts = item.behind ?? [];
    delete item.behind;
    return parts;
  });
  const rule = ruleOf(opts);
  if (!rule) return wrong("there is no rule that changes", RULE);
  const [old, now] = rule;
  if (same(old, now)) return wrong(`"${old}" is the same before and after`, RULE);
  if (!items.length) return;
  const listed = sidesIn(opts.outcomes ?? "");
  // behind a name stands where it ends up, the value that the rule asks for, or a note
  const found = items.map((item, i) => {
    const parts = behind[i];
    const at = parts.findIndex((part) => HOP.test(part));
    const known = at >= 0 ? at : parts.findIndex((part) => listed.some(({ label }) => same(label, takeIcon(part)[1])));
    const sent = at >= 0 ? HOP.exec(parts[at])!.slice(1, 3) : known >= 0 ? [parts[known], parts[known]] : undefined;
    return { item, sent, rest: parts.filter((_, i) => i !== known) };
  });
  const limits = [amountIn(old), amountIn(now)] as [string, string];
  const limited = limits.every(Boolean) && !found.some(({ sent }) => sent);
  const times = { told: NaN, t: NaN, shown: NaN };
  if (limited) {
    const way = WAYS.find(([way]) => way.test(old));
    if (!way) return wrong(`"${old}" does not say on which side of ${limits[0]} it holds`, `write "by ${limits[0]}", "before ${limits[0]}", "from ${limits[0]}" or "over ${limits[0]}"`);
    if (listed.length !== 2) return wrong("nobody learns what follows from the rule", "say what happens to those who meet it, and to the others: outcomes: Friday | Monday");
    // "Lamp €44 | €4.90 saved": what looks like the limits is what they ask for
    const unit = (text: string) => text.replace(/[-−\d.,:\s]+/g, " ").trim().toLowerCase();
    const alike = (text: string) => limits.some((limit) => unit(limit) === unit(text));
    for (const { item, rest } of found) {
      const whole = rest.map((part) => amountIn(part) === part.trim());
      const own = takeAmount(item.label);
      const first = rest.findIndex((part, i) => whole[i] && alike(part));
      const at = first < 0 && !(own[1] && unit(own[1]) && alike(own[1])) ? whole.indexOf(true) : first;
      const [name, amount] = at < 0 ? own : [item.label, rest[at].trim()];
      if (!amount) return wrong(`"${item.label}" has nothing that could be on one side of ${limits[0]} or the other`, `write it behind the name: - ${item.label} | ${limits[0]}`, item.line);
      Object.assign(item, { label: name || amount, written: amount, detail: rest.filter((_, i) => i !== at).join(", ") });
    }
    const texts = [...limits, ...items.map(({ written }) => written!)];
    const hours = clocks(texts);
    const numbers = hours ?? inOneUnit(texts, /^[-−\d.,\s]*(\D*)$/.exec(limits[0])?.[1].trim() ?? "");
    if ("wrong" in numbers) return wrong(numbers.wrong, numbers.fix);
    const [was, is, ...values] = numbers;
    const [, up, itself] = way;
    const holds = (value: number, limit: number) => (value === limit ? itself : up === value > limit);
    items.forEach((item, i) => Object.assign(item, { value: values[i], move: { from: +!holds(values[i], was), to: +!holds(values[i], is), lit: NaN, t: NaN } }));
    items.sort((a, b) => a.value! - b.value!);
    const scale = onOneScale(limits);
    const apart = hours ? apartInTime(Math.abs(was - is)) : "wrong" in scale ? "" : scale.say(+Math.abs(scale.values[0] - scale.values[1]).toPrecision(12));
    scene.change = { old, now, sides: listed, ...times, limit: { written: limits, left: [was, is].map((limit) => values.filter((value) => holds(value, limit) !== up).length) as [number, number], apart: /^[\d.,\s]*$/.test(apart) ? "" : apart, up } };
  } else {
    for (const one of found) if (!one.sent && one.rest.length && !listed.length) one.sent = Array<string>(2).fill(one.rest.shift()!);
    const lost = found.find(({ sent }) => !sent);
    if (lost) return wrong(lost.rest.length ? `"${lost.rest[0]}" is none of the outcomes` : `nothing says what becomes of "${lost.item.label}"`, listed.length ? `outcomes here: ${listed.map(({ label }) => label).join(", ")}` : `write "- ${lost.item.label} | Out -> In", or "- ${lost.item.label} | Out" if nothing changes there`, lost.item.line);
    const sides = listed.length ? listed : found.flatMap(({ sent }) => sent!).map((text) => sidesIn(text)[0]).filter((side, i, all) => side && all.findIndex((x) => x && same(x.label, side.label)) === i);
    if (sides.length < 2) return wrong("everybody ends up in the same place, before and after", "a change shows where it makes a difference: - Bo | Out -> In");
    if (sides.length > 3) return wrong(`${sides.length} outcomes are too many to follow`, "two or three; a table has room for more");
    for (const { item, sent, rest } of found) {
      const [from, to] = sent!.map((text) => sides.findIndex(({ label }) => same(label, findIcon(text)[1])));
      const missing = [from, to].indexOf(-1);
      if (missing >= 0) {
        const near = nearest(sent![missing], sides.map(({ label }) => label));
        return wrong(`"${sent![missing]}" is none of the outcomes`, `${near ? `${near}? ` : ""}outcomes here: ${sides.map(({ label }) => label).join(", ")}`, item.line);
      }
      Object.assign(item, { detail: rest.join(", "), move: { from, to, lit: NaN, t: NaN } });
    }
    scene.change = { old, now, sides, ...times };
  }
  const movers = moversOf(scene);
  if (!movers.length) problems.warn("change", line, "the new rule moves nobody here", limited ? `add a case between ${limits[0]} and ${limits[1]}, or say that nothing changes for these examples` : "show somebody for whom it makes a difference: - Bo | Out -> In");
  else if (movers.length === items.length) problems.warn("change", line, "the new rule moves everybody here", "add a case for which nothing changes: only beside it can be seen whom the rule concerns");
  // with one who moves, the question has its answers already
  const name = ({ label }: Item) => label.replaceAll(",", "");
  if (opts.bet !== undefined && ASKS.test(opts.bet) && movers.length === 1 && items.length > 1) opts.bet = `${opts.bet.includes("?") ? opts.bet.trim() : "Whose outcome changes?"} ${items.slice(0, 5).map(name).join(", ")} | ${name(movers[0])}`;
  // on the page, the two rules can be compared
  if (opts.dial === undefined) scene.dial = { name: "Rule", stops: [old, now].map((says, value) => ({ says, value, mark: "", t: NaN })) };
}
/** A `bet:` that leaves the answers to be filled in. */
export const ASKS = /\?\s*$|^(?:yes|on|true)?$/i;

export const moversOf = ({ items }: Scene): Item[] => items.filter(({ move }) => move && move.from !== move.to);

/** How long the rule takes to become the new one, and how long somebody is on the way. */
export const [TURNS, GOES] = [0.9, 0.9];

/** Seconds from the start of a scene in which nobody speaks: one thing is read after the other. */
export function changeInSilence(scene: Scene): { told: number; at: number[]; t: number; goes: number; seconds: number } {
  const count = scene.items.length;
  const at = scene.items.map((_, i) => 1.4 + i * 0.35);
  const t = at.at(-1)! + 1.4 + count * 0.4;
  const goes = t + 2.2;
  return { told: 0.6, at, t, goes, seconds: goes + Math.max(0, moversOf(scene).length - 1) * 0.6 + 3.4 };
}

/** Where the voice puts somebody into a place in which the rule does not put them, neither before nor after. */
export function misplaced({ items, change }: Scene, words: Word[]): { said: string; shown: string } | undefined {
  const { sides, t } = change!;
  // "in" and "out" are said of everything
  const places = sides.map(({ label }) => (/^\p{L}{1,3}$/u.test(label) ? "" : label));
  for (const { words: sentence } of words.length ? sentencesOf(words, 0, words.length - 1) : []) {
    const text = sentence.map(({ w }) => w).join(" ");
    const names = items.map((item) => [nameOf(item), item.written !== item.label && item.written].filter(Boolean).join(" "));
    const [who, where] = [mentions(names, sentence, 0, Infinity, sides.map(({ label }) => label)), mentions(places, sentence, 0, Infinity, names)].map((all) => [...new Set(all.map(({ which }) => which))]);
    if (who.length !== 1 || where.length !== 1 || /\?$|\b(?:not|never|no longer|instead of|if|would|could|\p{L}+n['’]t)\b/iu.test(text)) continue;
    const { from, to } = items[who[0]].move!;
    const may = sentence.at(-1)!.s < t ? [from] : [from, to];
    if (!may.includes(where[0])) return { said: text, shown: `the rule puts "${nameOf(items[who[0]])}" into "${sides[may.at(-1)!].label}"` };
  }
  return undefined;
}

/** The words of the new rule that the old one does not have. */
export const freshIn = ({ old, now }: Change): boolean[] => {
  const bare = (word: string) => word.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  const known = new Set(old.split(/\s+/).map(bare));
  return now.split(/\s+/).map((word) => !known.has(bare(word)));
};

/** When each new word of the rule is said. Those between two of them come with the next one. If the voice says it in other words, all of them stand
 *  out at once. */
function readOut(change: Change, words: Word[], a: number, b: number): number[] | undefined {
  const fresh = freshIn(change);
  const said = reading(change.now.split(/\s+/).map((word, i) => (fresh[i] ? word : "")), words, Math.max(a, words.findLastIndex(({ s }) => s <= change.t + 1e-3)), b);
  const [count, found] = [fresh.filter(Boolean).length, said.filter((t) => !Number.isNaN(t)).length];
  if (found < 2 || found < count * 0.4) return undefined;
  return said.map((t, i) => (fresh[i] ? ([t, ...said.slice(i + 1), ...said.slice(0, i).reverse()].find((x) => !Number.isNaN(x)) ?? change.t) : NaN));
}

const NEW = /^(?:now|new|newly|instead|becomes?|became|changes|changed|moves|moved|earlier|later|sooner|tomorrow|onwards?)$/i;

/** When the rule becomes the new one, when each case falls into its place before, and when those go whom it moves. In seconds of the recording;
 *  `named` are the marks that name a case. */
export function whenChanged(scene: Scene, words: Word[], a: number, b: number, named: { item: Item; t: number }[], problems: Problems): void {
  const { items, line, bet } = scene;
  const change = scene.change!;
  const [first, end] = [scene.spoken[0], scene.spoken[1]];
  const movers = moversOf(scene);
  if (!words[a].w) {
    const { told, at, t, goes } = changeInSilence(scene);
    change.told ||= first + told;
    change.t ||= first + t;
    items.forEach((item, i) => (item.cue = named.find((x) => x.item === item && x.t < change.t)?.t ?? Math.max(first + at[i], change.told + 0.4)));
    movers.forEach((item, i) => (item.move!.t = item.move!.lit = named.find((x) => x.item === item && x.t > change.t)?.t ?? Math.max(first + goes, change.t + 1.6) + i * 0.6));
    change.shown = Math.min(...movers.map(({ move }) => move!.t), change.t + 2);
    return;
  }
  const names = items.map((item) => [nameOf(item), item.written !== item.label && item.written].filter(Boolean).join(" "));
  const sides = change.sides.map(({ label }) => label);
  const rules = mentions([change.old, change.now], words, first, end + 1e-3, [...names, ...sides]);
  change.told = Number.isNaN(change.told) ? (rules.find(({ which }) => !which)?.t ?? first) : change.told;
  if (Number.isNaN(change.t)) {
    const later = words.slice(a, b + 1).filter(({ s }) => s > change.told + 0.3);
    // a case may stand at the very limit: "sixteen will do", and Mia is 16
    const shared = mentions([change.old, change.now], words, first, end + 1e-3, sides).find(({ which, t }) => which && t > change.told)?.t;
    const known = rules.find(({ which, t }) => which && t > change.told)?.t ?? [shared, later.find(({ w }) => NEW.test(w.replace(/[^\p{L}]/gu, "")))?.s].filter((t) => t !== undefined).sort((x, y) => x - y)[0];
    if (known === undefined) problems.warn("unsaid", line, `nothing says when the new rule comes: "${change.now}"`, "put {new} before the word that brings it");
    change.t = known ?? (change.told + end) / 2;
  }
  if (!change.limit) change.heard = readOut(change, words, a, b);
  // before that word, the old rule puts everybody in their place
  const all = [...named.map(({ item, t }) => ({ t, which: items.indexOf(item) })), ...mentions(names, words, first, end + 1e-3, [change.old, change.now, ...sides])].sort((x, y) => x.t - y.t);
  const room = Math.max(0.3, change.t - change.told - 0.9);
  let turn = 0;
  items.forEach((item, i) => {
    const own = all.find(({ t, which }) => which === i && t >= change.told && t < change.t - 0.2)?.t;
    item.cue = own ?? change.told + Math.min(0.6, room / 2) + Math.min(0.22, room / 2 / items.length) * turn++;
    // it has been there before
    item.said = "-";
  });
  // whoever is asked wants to answer before anybody goes
  let from = Math.max(change.t + 0.01, bet && bet.stop > change.t ? bet.stop : 0);
  for (const { t, asks, next } of sentencesOf(words, a, b)) if (asks && next > change.t) from = Math.max(from, (next === Infinity ? t : next) - 0.01);
  const sentences = sentencesOf(words, a, b);
  const places = mentions(sides, words, from, end + 1e-3, names);
  for (const [i, item] of items.entries()) {
    const own = all.find(({ t, which }) => which === i && t >= from)?.t;
    if (own !== undefined) item.move!.lit = own;
  }
  // "Only the one at 16:58. It waits until Monday." It goes at the word that says where to
  for (const { move } of movers) if (!Number.isNaN(move!.lit)) {
    // a mark says exactly when
    if (named.some(({ item, t }) => item.move === move && t === move!.lit)) {
      move!.t = Math.max(change.t + TURNS, move!.lit);
      continue;
    }
    const [mine, then] = sentences.filter(({ t }) => t > move!.lit);
    const other = all.find(({ t, which }) => t > move!.lit && items[which].move !== move)?.t ?? Infinity;
    const place = places.find(({ t, which }) => which === move!.to && t > move!.lit && t < Math.min(other, (then ?? mine)?.t ?? end, move!.lit + 5));
    move!.t = Math.max(change.t + TURNS, place?.t ?? move!.lit + 0.35);
  }
  const silent = movers.filter(({ move }) => Number.isNaN(move!.t));
  const told = bet?.told !== undefined && bet.told > from ? bet.told : undefined;
  silent.forEach((item, i) => {
    const place = places.find(({ which }) => which === item.move!.to)?.t;
    const others = movers.filter((x) => !silent.includes(x)).map(({ move }) => move!.t);
    item.move!.t = Math.max(change.t + TURNS, place ?? told ?? (others.length ? Math.max(...others) : from + 0.4)) + 0.25 * i;
    if (place === undefined && told === undefined) problems.warn("unsaid", item.line, `"${nameOf(item)}" goes from ${sides[item.move!.from]} to ${sides[item.move!.to]}, and the voice does not say so`, `name it after the new rule, or put {${nameOf(item)}} before the word at which it goes`);
  });
  change.shown = Math.min(...movers.map(({ move }) => move!.t), end);
  for (const item of items) if (item.detail) {
    const since = item.move!.from === item.move!.to ? item.move!.lit : item.move!.t;
    const at = Number.isNaN(since) ? undefined : wordOf(item.detail, words, Math.max(a, words.findLastIndex(({ s }) => s <= since + 1e-3)), b);
    if (at !== undefined) item.noted = words[at].s;
  }
}
