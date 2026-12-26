// `choose`: some offers, of which one has to be taken before anybody knows which of a few cases it will be. The question is not which one is
// the best, but which mistake would cost least: how much more each offer costs than the best one would have, in every case.
import { AMOUNT, ASKS, sidesIn } from "./change.ts";
import { numbersIn, stands } from "./facts.ts";
import { mentions, sentencesOf } from "./match.ts";
import { numberIn, onOneScale } from "./numbers.ts";
import type { Problems } from "./problems.ts";
import type { Item, Scene, Word } from "./types.ts";

const EXAMPLE = "- Club | 18 | 42 with one total for each case, or - Club | 12 + 3 each with cases: Rain, 2 films | Sun, 10 films";
const amount = AMOUNT.source;
/** "12 + 3 each", "€6 per film", "36" */
const PLAN = new RegExp(`^(?:(${amount})\\s*\\+\\s*)?(${amount})\\s*(each|(?:per|an?|every)\\s+\\S.*|/\\s*\\p{L}.*|[x×]\\s*\\p{L}+)?$`, "iu");

/** The word for a case, without its number: "Rain, 2 films". */
export const shortly = (label: string): string => label.split(/\s*[,:(]\s*|\s+[–—-]\s+/)[0] || label;

/** Works out what each offer costs in each case and how much too much that would be. Fills `scene.choice`. */
export function readChoice(scene: Scene, problems: Problems): void {
  const { opts, items, line } = scene;
  const wrong = (message: string, fix: string, at = line) => void problems.error("choose", at, message, fix);
  const cases = sidesIn(opts.cases ?? "");
  const written = items.map((item) => {
    const parts = (item.behind ?? []).map((part) => part.trim());
    delete item.behind;
    // "- Club: 18, 42"
    const listed = parts.length === 1 && cases.length > 1 ? parts[0].split(/,\s+/) : [];
    return listed.length === cases.length ? listed : parts;
  });
  if (cases.length < 2 || cases.length > 4) return wrong(cases.length ? `${cases.length > 1 ? `${cases.length} cases are too many to compare` : "with one case, the best is simply the best"}` : "nothing says what may happen", "name two or three: cases: Rain, 2 films | Sun, 10 films");
  if (items.length < 2) return void (items.length && wrong("there is only one offer", "a choice needs two to four"));
  const unit = opts.unit ?? "";
  const money = /^[$€£¥]$/.test(unit);
  const counts = cases.map(({ label }) => numberIn(label));
  const texts: string[] = [];
  /** Offers with a price of two parts: what is paid once and what is paid each time. */
  const plans: { once: number; each: number }[] = [];
  for (const [i, parts] of written.entries()) {
    const item = items[i];
    if (parts.length >= cases.length) {
      const totals = parts.slice(0, cases.length);
      texts.push(...totals);
      item.detail = parts.slice(cases.length).join(", ");
      const odd = totals.find((part) => Number.isNaN(numberIn(part)));
      if (odd !== undefined) return wrong(`"${odd}" is no number`, EXAMPLE, item.line);
      continue;
    }
    const [, once, more, times] = PLAN.exec(parts[0] ?? "") ?? [];
    if (!more || parts.length !== 1) return wrong(parts.length ? `"${parts.join(" | ")}" is neither a total for each of the ${cases.length} cases nor a price` : `"${item.label}" has no price`, EXAMPLE, item.line);
    if (times && counts.some(Number.isNaN)) return wrong(`"${cases[counts.findIndex(Number.isNaN)].label}" does not say how many it is, so nobody can work out "${parts[0]}"`, "put the number into the name of the case: cases: Rain, 2 films | Sun, 10 films", item.line);
    plans[i] = { once: once || !times ? 1 : 0, each: times ? 1 : 0 };
    texts.push(...(once && times ? [once, more] : [once ? `${numberIn(once) + numberIn(more)}` : more]));
    item.detail = money && !parts[0].includes(unit) ? parts[0].replace(/\d[\d.,]*/g, (digits) => unit + digits) : parts[0];
  }
  const scale = onOneScale(texts.map((text) => (money && !text.includes(unit) ? unit + text : text)), money ? "" : unit);
  if ("wrong" in scale) return wrong(scale.wrong, scale.fix);
  const left = [...scale.values];
  const most = opts.best === "high";
  // 0.1 + 0.2 is 0.3 here
  const round = (x: number) => +x.toPrecision(12);
  for (const [i, item] of items.entries()) {
    const plan = plans[i];
    const own = left.splice(0, plan ? plan.once + plan.each : cases.length);
    item.totals = cases.map((_, k) => round(plan ? (plan.once ? own[0] : 0) + (plan.each ? own.at(-1)! * counts[k] : 0) : own[k]));
  }
  const best = cases.map((_, k) => Math[most ? "max" : "min"](...items.map(({ totals }) => totals![k])));
  for (const item of items) {
    item.extra = item.totals!.map((total, k) => round(Math.abs(total - best[k])));
    item.worst = Math.max(...item.extra);
  }
  const least = Math.min(...items.map(({ worst }) => worst!));
  const winners = items.filter(({ worst }) => worst === least);
  const word = most ? "best" : scale.time ? "fastest" : money || /[$€£¥]/.test(texts.join("")) || /^(?:usd|eur|gbp|dollars?|euros?|pounds?)$/i.test(unit) ? "cheapest" : "best";
  scene.choice = { cases, say: (value) => scale.say(round(value)), word, most, winners, views: [], named: [], picked: NaN };
  if (least === 0) problems.warn("choose", line, `${winners.map(({ label }) => `"${label}"`).join(" and ")} ${winners.length > 1 ? "are" : "is"} the ${word} in every case, so there is nothing to choose`, "add the case in which something else is better, or show it as a chart or a compare");
  const name = ({ label }: Item) => label.replaceAll(",", "");
  if (opts.bet !== undefined && ASKS.test(opts.bet)) opts.bet = `${opts.bet.includes("?") ? opts.bet.trim() : "Which one limits the loss?"} ${items.slice(0, 5).map(name).join(", ")}${winners.length === 1 ? ` | ${name(winners[0])}` : ""}`;
  // on the page, the cases can be compared
  if (opts.dial === undefined) scene.dial = { name: "Compare", stops: [...cases.map(({ label }) => label), "Worst case"].map((says, value) => ({ says, value, mark: "", t: NaN })) };
}

/** Which view a mark means: a case by its name, or "worst". */
export function viewCalled(scene: Scene, mark: string): number | undefined {
  const { cases } = scene.choice!;
  if (/^(?:the\s+)?worst(?:\s+case)?$/i.test(mark)) return cases.length;
  const at = cases.findIndex(({ label }) => [label, shortly(label)].some((name) => name.toLowerCase() === mark.toLowerCase()));
  return at < 0 ? undefined : at;
}

/** How long the offers take from one view to the next. */
export const FLIES = 1.1;

/** Seconds from the start of a scene in which nobody speaks. */
export function choiceInSilence({ items, choice }: Scene): { at: number[]; views: number[]; picked: number; seconds: number } {
  const at = items.map((_, i) => 0.6 + i * 0.7);
  const first = at.at(-1)! + 2;
  const views = [...choice!.cases, null].map((_, i) => first + i * 3.6);
  return { at, views, picked: views.at(-1)! + 2.2, seconds: views.at(-1)! + 5.4 };
}

/** What people say when they come to the worst that can happen. */
const WORST = /^(?:worst|wrong|regret|mistake|either|whichever|whatever|both|anyway|limits?|caps?)$/i;

/** When each case is shown, when the worst of them, and when the voice names the winner. In seconds of the recording. */
export function whenChosen(scene: Scene, words: Word[], a: number, b: number, problems: Problems): void {
  const { items, line, bet } = scene;
  const choice = scene.choice!;
  const { cases, views } = choice;
  const [first, end] = [scene.spoken[0], scene.spoken[1]];
  const worst = cases.length;
  const has = (at: number) => views.some((view) => view.at === at);
  if (!words[a].w) {
    const plan = choiceInSilence(scene);
    items.forEach((item, i) => (item.cue = Number.isFinite(item.cue) && item.marked ? item.cue : first + plan.at[i]));
    plan.views.forEach((t, at) => has(at) || views.push({ t: first + t, at }));
    choice.picked = Math.max(...views.map(({ t }) => t)) + 2.2;
  } else {
    const names = cases.map(({ label }) => shortly(label));
    const labels = items.map(({ label }) => label);
    const said = mentions(names, words, first, end + 1e-3, labels).filter(({ which }) => !has(which));
    if (!has(worst)) {
      const known = [...views, ...cases.flatMap((_, k) => said.find(({ which }) => which === k) ?? [])].map(({ t }) => t);
      const last = Math.max(first, ...known);
      const after = sentencesOf(words, a, b).filter(({ s }) => s > last);
      // whoever is asked wants to answer before it is shown
      const asked = bet && bet.stop > last ? bet.stop : after.findLast(({ asks }) => asks)?.t;
      const signal = after.find((sentence) => sentence.words.some(({ w }) => WORST.test(w.replace(/[^\p{L}]/gu, ""))))?.s;
      const t = asked === undefined ? signal : (after.find(({ s }) => s >= asked - 0.01)?.s ?? asked + 0.3);
      if (t === undefined) problems.warn("unsaid", line, "nothing says when the worst that can happen is shown", "put {worst} before the sentence that says how much each offer costs too much at most");
      views.push({ t: t ?? Math.max(last + 1.5, after.at(-1)?.s ?? end), at: worst });
    }
    const until = views.find(({ at }) => at === worst)!.t;
    views.push(...said.filter(({ t }) => t < until - 0.5).map(({ t, which: at }) => ({ t, at })));
    const lost = cases.findIndex((_, k) => !has(k));
    if (lost >= 0) {
      problems.warn("unsaid", line, `the voice does not say "${names[lost]}"`, `say it, or put {${names[lost]}} before the word that means it`);
      cases.forEach((_, k) => has(k) || views.push({ t: first + ((until - first) * (k + 1)) / (worst + 1), at: k }));
    }
    choice.named = mentions(labels, words, first, end + 1e-3, names).map(({ t, which: at }) => ({ t, at }));
    items.forEach((item, i) => {
      if (!item.marked) item.cue = Math.min(choice.named.find(({ at }) => at === i)?.t ?? Infinity, Number.isNaN(item.cue) ? Infinity : item.cue);
    });
    const told = bet?.told !== undefined && bet.told > until - 0.5 ? bet.told : undefined;
    choice.picked = Math.max(until + FLIES, told ?? choice.named.find(({ t, at }) => t > until - 0.05 && choice.winners.includes(items[at]))?.t ?? until + FLIES + 0.6);
  }
  views.sort((x, y) => x.t - y.t);
  // the offers are there before the first case comes
  items.forEach((item, i) => (item.cue = Math.min(Number.isNaN(item.cue) ? Infinity : item.cue, views[0].t - 0.5 + i * 0.01)));
}

const NOT = /\b(?:not|never|no longer|almost|nearly|second|\p{L}+n['’]t)\b/iu;
const MONEY = /^(?:dollars?|euros?|pounds?|bucks?|yen|cents?)$/i;
/** "three tenths of a second" */
const PARTS: Record<string, number> = { third: 1 / 3, quarter: 0.25, fifth: 0.2, tenth: 0.1, hundredth: 0.01, thousandth: 0.001 };

/** Where the voice has worked out something else than the picture shows: the wrong one wins, or it costs another amount at worst. */
export function misjudged({ items, choice, opts }: Scene, words: Word[]): { said: string; shown: string } | undefined {
  const { cases, views, say, most, word } = choice!;
  const unit = (opts.unit ?? "").toLowerCase();
  const wins = most ? /\b(?:wins?|won|(?:the|is) best|the most)\b/i : /\b(?:wins?|won|cheapest|fastest|(?:the|is) best|the least)\b/i;
  let subject: Item | undefined;
  for (const { s, words: sentence } of words.length ? sentencesOf(words, 0, words.length - 1) : []) {
    const text = sentence.map(({ w }) => w).join(" ");
    const called = [...new Set(mentions(items.map(({ label }) => label), sentence, 0, Infinity, cases.map(({ label }) => shortly(label))).map(({ which }) => items[which]))];
    const last = sentence.at(-1)!.s;
    const view = views.findLast(({ t }) => t <= last)?.at;
    if (called.length) subject = called.length === 1 ? called[0] : undefined;
    else if (/\b(?:either|both|each|any|all|every|whichever|whatever|others?|rest|winners?)\b/i.test(text)) subject = undefined;
    if (view === undefined) continue;
    if (view < cases.length && called.length === 1 && wins.test(text) && !NOT.test(text) && called[0].extra![view]) return { said: text, shown: `in the case "${shortly(cases[view].label)}", ${items.filter(({ extra }) => !extra![view]).map(({ label }) => label).join(" and ")} is the ${word}` };
    if (view < cases.length || !subject || s < views.at(-1)!.t - 0.5) continue;
    // what can be said about it: its worst, else also what it costs in each case and what it is made of; and how many there are of something else
    const { worst, extra, totals, detail } = subject;
    const values = (texts: string[]) => texts.flatMap(numbersIn).flatMap(({ values }) => values);
    const own = /\b(?:worst|at most|(?:no|never) more)\b/i.test(text) ? [worst!, Math[most ? "min" : "max"](...totals!)] : [worst!, ...extra!, ...totals!, ...values([detail])];
    const counts = [...values([...cases, ...items].map(({ label }) => label)), items.length, cases.length, 1];
    const odd = numbersIn(text).find(({ at, said, values: whole }) => {
      const behind = text.slice(at + said.length);
      const part = PARTS[/^[\s-]+(\p{L}+?)s?\b/u.exec(behind)?.[1].toLowerCase() ?? ""];
      const values = part ? whole.map((x) => x * part) : whole;
      const next = (part ? /^[\s-]+\p{L}+(?:\s+of(?:\s+(?:an?|one|the))?)?\s+(\p{L}+)/u : /^[^\p{L}]*(\p{L}+)/u).exec(behind)?.[1].toLowerCase() ?? "";
      const amount = MONEY.test(next) || (unit && next.startsWith(unit)) || /[$€£¥]/.test(text.slice(Math.max(0, at - 1), at + said.length + 1));
      return values.length && !values.some((x) => [...own, ...(amount ? [] : counts)].some((y) => stands(+x.toPrecision(9), y) || Math.abs(x - y) <= Math.abs(y) * 0.02));
    });
    if (odd) return { said: `${odd.said} (${subject.label})`, shown: `at worst it is ${say(worst!)} ${most ? "less" : "more"} than the ${word} one` };
  }
  return undefined;
}
