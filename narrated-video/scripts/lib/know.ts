// `know`: what can still be true for somebody. Each of them has a lamp for every possibility, and one only goes out when they have seen or heard
// themselves what rules it out. What they can tell from that is worked out: all the ways in which it could have happened are gone through, and
// two of them are the same for somebody who has seen and heard the same in both. After a film by Codex.
import { sidesIn } from "./change.ts";
import { findIcon, takeArrows, unquote } from "./loose.ts";
import { type Candidate, inOrder, listen, places, says, sentencesOf, wordOf } from "./match.ts";
import type { Problems } from "./problems.ts";
import type { Clue, Item, Knowing, Scene, Word } from "./types.ts";

// ---- what the script says

const LOST = /^(?:(?:it|this|which|that|but)\s+)*(?:(?:gets?|is|was|goes|got)\s+)?(?:lost|missing|dropped|never arrives?|never arrived|does(?:n['’]t| not) arrive|fails?|failed|times? out|timeout|✗|❌)\.?$/iu;
const SEES = /^(?:only\s+)?(.+?)\s*:?\s+(?:alone\s+)?(?:sees?|knows?|learns?|reads?|looks?|finds?(?: out)?|checks?|is told|are told)\b\s*:?\s*(.*)$/iu;
const SENDS = /^(.+?)\s+(?:tells?|asks?|answers?|calls?|radios?|(?:writes?|says?|sends?|replies|speaks?)(?:\s+(?:back\s+)?to)?)\s+([^:|]+?)(?:\s*:\s+(.+))?$/iu;
const RULES = /^(?:(.+?)\s*:\s+)?(?:(not|no|never|isn['’]t|is not|can['’]t be|cannot be|neither|✗|❌|🚫)|(only|is|it['’]s|it is|must be|one of|✓|✅))\s+(.+)$/iu;
const ALL = /^(?:all|both|everybody|everyone|all of them)$/i;
const RANGE = /^(\d+)\s*(?:to|-|–|\.\.\.?|…)\s*(\d+)$/i;
const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();
const parted = (text: string): string[] => text.split(/\s*(?:,|\/|&|\bor\b|\band\b|\bnor\b)\s*/i).map((part) => part.trim()).filter(Boolean);

/** Which of the possibilities a text names: "Network, Disk", "9 to 16". What is none of them comes back as text. */
function factsIn(text: string, facts: Knowing["facts"]): (number | string)[] {
  const called = (name: string): number => {
    const [, bare] = findIcon(name);
    const tests = [(label: string) => same(label, bare || name), (label: string) => says(bare, label, 1), (label: string) => says(label, bare, 1)];
    return (bare ? tests : tests.slice(0, 1)).map((test) => facts.flatMap(({ label }, i) => (test(label) ? [i] : []))).find((found) => found.length === 1)?.[0] ?? -1;
  };
  const whole = called(text);
  if (whole >= 0) return [whole];
  return parted(text).flatMap((part) => {
    const [, from, to] = RANGE.exec(part) ?? [];
    if (from) return facts.flatMap(({ label }, i) => (+label >= +from && +label <= +to ? [i] : []));
    const at = called(part);
    return [at >= 0 ? at : part];
  });
}
const only = (found: (number | string)[]): number[] => found.filter((x) => typeof x === "number");

/** Whom a question is about: "Does June know that Kit knows?" is June, and then Kit. */
export function chainIn(text: string, people: Knowing["people"]): number[] | undefined {
  if (!/\b(?:know|knows|knew|tell|sure|certain)\b/i.test(text)) return undefined;
  const chain: number[] = [];
  const names = people.map(({ label }) => label.toLowerCase());
  const first = names.map((name) => name.split(/\s+/)[0]);
  for (const { 0: word, index } of text.matchAll(/[\p{L}\p{N}]+/gu)) {
    const [short, rest] = [word.toLowerCase(), text.slice(index).toLowerCase()];
    const long = names.findIndex((name) => rest.startsWith(name) && !/^[\p{L}\p{N}]/u.test(rest.slice(name.length)));
    const who = long >= 0 ? long : first.indexOf(short) === first.lastIndexOf(short) ? first.indexOf(short) : -1;
    if (who >= 0 && chain.at(-1) !== who) chain.push(who);
    // "that he knows": somebody else than the one before
    else if (who < 0 && chain.length && /^(?:he|she|they)$/.test(short)) chain.push(chain.length > 1 ? chain.at(-2)! : people.length === 2 ? 1 - chain[0] : chain[0]);
  }
  return chain.length ? chain : undefined;
}

type Line = { item: Item } & ({ kind: "tells"; from: string; to: string; text: string; lost: boolean; more: string } | { kind: "rules"; who?: string; not: boolean; text: string; why: string } | { kind: "sees"; who: string; text: string } | { kind: "is"; who: string; text: string });

function lineOf(item: Item, facts: Knowing["facts"]): Line {
  const rest = (item.behind ?? []).map((part) => part.trim()).filter(Boolean);
  delete item.behind;
  const at = rest.findIndex((part) => LOST.test(part));
  if (at >= 0) rest.splice(at, 1);
  const lost = at >= 0;
  const text = item.label;
  const why = rest.join(", ");
  const [icon, bare] = findIcon(text);
  const struck = /^~~(.+)~~$/.exec(bare);
  const rule = struck ? [text, undefined, "not", undefined, struck[1]] : RULES.exec(bare);
  // "Only June knows it" is about her
  const person = rule?.[3] && SEES.test(bare) && !only(factsIn(rule[4]!, facts)).length;
  if (rule && !person && !takeArrows(text).length) {
    item.icon = rule[1] ? "" : icon;
    return { item, kind: "rules", who: rule[1] && icon ? `${icon} ${rule[1]}` : rule[1], not: Boolean(rule[2]), text: rule[4]!, why };
  }
  const [, before, said] = /^(.*?(?:->|→|=>|⇒).*?)\s*:\s+(.+)$/u.exec(text) ?? ["", text, ""];
  const [pair] = takeArrows(before);
  if (pair) {
    // "no fever -> not Flu"
    const [, who, no, what] = /^(?:(.+?)\s*:\s+)?(not|no|only)\s+(.+)$/i.exec(said ? "" : pair.to) ?? [];
    if (what && only(factsIn(what, facts)).length) {
      const [, person, reason] = /^(.+?)\s*:\s+(.+)$/.exec(pair.from) ?? ["", who, pair.from];
      return { item, kind: "rules", who: person, not: !/^only$/i.test(no), text: what, why: reason };
    }
    return { item, kind: "tells", from: pair.from, to: pair.to, text: unquote(said || rest[0] || ""), lost, more: rest.slice(said ? 0 : 1).join(", ") };
  }
  const [, sender, receiver, words] = SENDS.exec(text) ?? [];
  if (sender) return { item, kind: "tells", from: sender, to: receiver, text: unquote(words ?? rest[0] ?? ""), lost, more: rest.slice(words ? 0 : 1).join(", ") };
  // "June: Pier 2"
  const [, owner, fact = ""] = /^(.+?)\s*:\s+(.+)$/.exec(text) ?? [];
  if (owner && only(factsIn(fact, facts)).length === factsIn(fact, facts).length) return { item, kind: "rules", who: owner, not: false, text: fact, why };
  const [, who, what = ""] = SEES.exec(text) ?? [];
  return who ? { item, kind: "sees", who, text: what || why } : { item, kind: "is", who: text, text: why };
}

/** Reads what can be true, who there is, and what each step tells whom. Fills `scene.know` and gives each item its `clue`. */
export function readKnow(scene: Scene, problems: Problems): void {
  const { opts, items, line } = scene;
  const wrong = (message: string, fix: string, at = line) => void problems.error("know", at, message, fix);
  const what = (opts.what ?? "").trim();
  const [, low, high] = RANGE.exec(what) ?? [];
  const listed = low ? Array.from({ length: Math.max(0, Math.min(65, +high - +low + 1)) }, (_, i) => ({ icon: "", label: String(+low + i) })) : sidesIn(/[|,]/.test(what) ? what : what.replace(/\s+or\s+|\s*\/\s*/g, " | "));
  const facts = listed.map(({ icon, label }) => (label ? { icon, label } : { icon: "", label: icon }));
  if (facts.length < 2) return wrong(facts.length ? "only one thing can be true, so there is nothing to find out" : "nothing says what can be true", "list all of it: what: Pier 1 | Pier 2, or what: 1 to 16");
  if (facts.length > 64) return wrong("more than 64 possibilities are too many to follow", "what: 1 to 64, or fewer");
  const names = facts.length > 8 ? `${facts[0].label} to ${facts.at(-1)!.label}` : facts.map(({ label }) => `"${label}"`).join(", ");
  const known = (text: string, at: number): number[] | undefined => {
    const found = factsIn(text, facts);
    const odd = found.find((x) => typeof x === "string");
    if (odd !== undefined || !found.length) return wrong(`"${odd ?? text}" is nothing that can be true here`, `one of ${names}; the reason comes behind it: - not ${facts[0].label} | why it cannot be`, at);
    return only(found);
  };

  const people: Knowing["people"] = [];
  const person = (name: string, detail = ""): number => {
    const [icon, label] = findIcon(unquote(name.trim()));
    let at = people.findIndex((one) => same(one.label, label || icon));
    if (at < 0) at = people.push({ icon: label ? icon : "", label: label || icon, detail: "" }) - 1;
    people[at].icon ||= label ? icon : "";
    people[at].detail ||= detail;
    return at;
  };
  for (const { icon, label } of sidesIn(opts.who ?? "")) person(`${icon} ${label}`);
  const lines = items.map((item) => lineOf(item, facts));
  // first who there is, for "both", and for a message to somebody who comes later
  for (const one of lines) {
    if (one.kind === "tells") [one.from, ...parted(one.to)].forEach((name) => ALL.test(name) || person(name));
    else if (one.kind !== "is") (one.who ? parted(one.who) : []).forEach((name) => ALL.test(name) || person(name));
    else if (only(factsIn(one.who, facts)).length === 1) return wrong(`"${one.who}" can be true, and nothing says whether it is ruled out`, `- not ${one.who} | ${one.text || "why it cannot be"}, or - only ${one.who} | why it must be`, one.item.line);
    else person(one.who, one.text);
  }
  if (people.length > 3) return wrong(`${people.length} people are too many to follow: ${people.map(({ label }) => label).join(", ")}`, "two or three");
  if (people.length && facts.length > 8) return wrong(`${facts.length} possibilities are too many for the board of each person`, "2 to 8, or name nobody: - not 9 to 16 | it is no larger than 8");
  const everybody = people.length ? people.map((_, i) => i) : [0];
  const whom = (text: string): number[] => [...new Set(ALL.test(text) ? everybody : parted(text).flatMap((name) => (ALL.test(name) ? everybody : [person(name)])))];

  let truth = NaN;
  if (opts.truth) {
    const found = known(opts.truth, line);
    if (!found) return;
    if (found.length > 1) return wrong(`truth: ${opts.truth} names several`, "only one of them is true");
    [truth] = found;
  }
  /** Whether it can be that somebody sees or says this. */
  const holds = (found: number, item: Item, who: string): boolean => {
    if (Number.isNaN(truth)) truth = found;
    if (truth !== found) wrong(`${who} "${facts[found].label}", but "${facts[truth].label}" is true, and nobody is mistaken here`, "change one of them", item.line);
    return truth === found;
  };
  const kept: Item[] = [];
  for (const one of lines) {
    const { item } = one;
    if (one.kind === "is") continue;
    const clue: Clue = { to: [], out: [], tells: false, lost: false, text: "", come: NaN };
    if (one.kind === "tells") {
      const [from] = whom(one.from);
      Object.assign(clue, { from, to: whom(one.to).filter((who) => who !== from), text: one.text, lost: one.lost });
      if (!clue.to.length) return wrong(`${people[from].label} tells nobody but themselves`, "- June -> Kit | Pier 2", item.line);
      const [, not = ""] = /^(?:not|no|never)\s+(.+)$/i.exec(one.text) ?? [];
      clue.out = only(factsIn(not, facts));
      const named = clue.out.length ? [] : facts.flatMap(({ label }, i) => (says(one.text, label, 1) ? [i] : []));
      if (one.more) problems.warn("item", item.line, `"${one.more}" is neither the words of a message nor what happens to it`, "- June -> Kit | the words | lost");
      // "Pier 3", where there are only two
      if (!named.length && !clue.out.length && /\d/.test(one.text) && facts.some(({ label }) => /\d/.test(label) && says(one.text, label, 0.5))) return void known(one.text, item.line);
      if (named.length === 1) {
        if (!holds(named[0], item, `${people[from].label} says`)) return;
        clue.tells = true;
      }
      item.label = one.text || [from, ...clue.to].map((who) => people[who].label).join(" ");
    } else if (one.kind === "sees") {
      clue.to = whom(one.who);
      const found = only(factsIn(one.text, facts));
      if (found.length === 1 && !holds(found[0], item, `${one.who} sees`)) return;
      if (!found.length && facts.some(({ label }) => says(one.text, label, 0.3))) return void known(one.text, item.line);
      clue.tells = true;
      item.label = `${clue.to.map((who) => people[who].label).join(" ")} sees`;
    } else {
      clue.to = one.who ? whom(one.who) : everybody;
      const found = known(one.text, item.line);
      if (!found) return;
      clue.out = one.not ? found : facts.flatMap((_, i) => (found.includes(i) ? [] : [i]));
      clue.text = one.why;
      item.label = facts.length > 8 ? one.text : found.map((i) => facts[i].label).join(" ");
      item.detail = one.why;
    }
    item.clue = clue;
    kept.push(item);
  }
  scene.items = kept;
  const clues = kept.map(({ clue }) => clue!);
  // where the evidence leaves one of them, that is the one
  const left = facts.flatMap((_, i) => (clues.some(({ from, out }) => from === undefined && out.includes(i)) ? [] : [i]));
  if (Number.isNaN(truth) && left.length === 1) [truth] = left;
  const against = kept.find(({ clue }) => clue!.out.includes(truth));
  if (!left.length || against) return wrong(against ? `"${facts[truth].label}" is ruled out here, but it is true` : "everything is ruled out, so nothing can be true", "one of them has to be left", (against ?? kept.at(-1))!.line);
  if (Number.isNaN(truth) && clues.some(({ tells }) => tells)) return wrong("nothing says what is true", `truth: ${facts[0].label}`);
  const gone = kept.find(({ clue }) => clue!.lost);
  if (gone && opts.loss === "none") return wrong("a message is lost, but loss: none says that none can be", "leave out one of them", gone.line);
  const know: Knowing = { facts, truth, people, lossy: opts.loss === "possible" || Boolean(gone), named: [], asked: NaN, told: NaN, replay: NaN, cover: NaN, open: NaN };
  scene.know = know;
  // nobody tells what they do not know, or answers what they have not heard
  const { sent, still, real } = modelOf(scene);
  for (const [i, { from, tells, out }] of clues.entries()) if (from !== undefined) {
    const open = still(i - 1, real, from);
    const { label } = people[from];
    const cannot = (how: string, fix: string) => wrong(`${label} does not know yet that ${how}`, `before it, ${label} has to find out: ${fix}`, kept[i].line);
    if (tells && open.length > 1) return cannot(`it is "${facts[truth].label}"`, `- ${label} sees ${facts[truth].label}`);
    const early = out.find((x) => open.includes(x));
    if (early !== undefined) return cannot(`it is not "${facts[early].label}"`, `- ${label}: not ${facts[early].label} | why`);
    if (!sent[i][real]) return wrong(`${label} answers a message that never came`, "leave the answer out, or let the message arrive", kept[i].line);
  }
  if (opts.bet !== undefined && /\?\s*$/.test(opts.bet)) {
    if (chainIn(opts.bet, people)) opts.bet += " Yes, No";
    else if (facts.length <= 5) opts.bet += ` ${facts.map(({ label }) => label.replaceAll(",", "")).join(", ")}${Number.isNaN(truth) ? "" : ` | ${facts[truth].label.replaceAll(",", "")}`}`;
  }
}

// ---- who can know what

/** One way in which it could have been: what is true, and which of the messages got lost. */
export interface World { truth: number; lost: boolean[] }
interface Model {
  worlds: World[];
  /** Which of them it is. */
  real: number;
  /** For each step and each world: whether this message is sent there, and whether it arrives. */
  sent: boolean[][];
  came: boolean[][];
  /** What can still be true for somebody after a step, in one of the worlds. */
  still(step: number, world: number, who: number): number[];
  /** The worlds that somebody cannot tell from this one after a step. */
  alike(step: number, world: number, who: number): number[];
}
const models = new WeakMap<Knowing, Model>();

/** Goes through all the ways in which it could have been. Everybody notes what they see and hear, answers what has arrived, repeats what has not
 *  been answered, and says what they know. */
export function modelOf({ know, items }: Scene): Model {
  const known = models.get(know!);
  if (known) return known;
  const { facts, truth, people, lossy } = know!;
  const clues = items.map(({ clue }) => clue!);
  const calls = clues.flatMap(({ from }, i) => (from === undefined ? [] : [i])).slice(0, 8);
  const ways = lossy ? 2 ** calls.length : 1;
  const worlds = facts.flatMap((_, truth) => Array.from({ length: ways }, (_, n): World => ({ truth, lost: clues.map((_, i) => lossy && calls.includes(i) && Boolean((n >> calls.indexOf(i)) & 1)) })));
  // where nothing says what is true, any of those that are left will do
  const so = Number.isNaN(truth) ? facts.findIndex((_, i) => !clues.some(({ out }) => out.includes(i))) : truth;
  const real = Math.max(0, worlds.findIndex((world) => world.truth === so && world.lost.every((lost, i) => lost === (lossy && clues[i].lost))));
  let notes = worlds.map(() => Array.from({ length: Math.max(1, people.length) }, () => ""));
  const pages = [notes];
  const [sent, came]: boolean[][][] = [[], []];
  const groups = new Map<string, Map<string, { worlds: number[]; truths: number[] }>>();
  /** The worlds in which somebody has the same notes. */
  const group = (step: number, world: number, who: number) => {
    const page = pages[step + 1];
    let all = groups.get(`${step} ${who}`);
    if (!all) {
      all = new Map();
      for (const [i, own] of page.entries()) {
        const found = all.get(own[who]) ?? { worlds: [], truths: [] };
        found.worlds.push(i);
        if (!found.truths.includes(worlds[i].truth)) found.truths.push(worlds[i].truth);
        all.set(own[who], found);
      }
      groups.set(`${step} ${who}`, all);
    }
    return all.get(page[world][who])!;
  };
  for (const [i, { from, to: who, out, tells, text }] of clues.entries()) {
    const heard = from === undefined ? [] : clues.flatMap(({ from: other, to }, k) => (k < i && other !== undefined && to.includes(from) ? [k] : []));
    // it goes back to somebody who has sent something, or passes on what somebody else has
    const back = heard.findLast((k) => who.includes(clues[k].from!));
    const asked = back ?? heard.at(-1);
    const answers = asked !== undefined && came[asked][real];
    // "Pier 2", once more: only because no answer has come
    const repeats = !answers && back !== undefined && clues.slice(0, i).some((other) => other.from === from && other.text === text && other.tells === tells);
    const most = from === undefined ? 0 : group(i - 1, real, from).truths.length;
    notes = notes.map((own) => [...own]);
    sent.push([]);
    came.push([]);
    for (const [w, { truth, lost }] of worlds.entries()) {
      const write = (whom: number, words: string) => (notes[w][whom] += `${i}${words};`);
      if (from === undefined) {
        for (const one of who) write(one, tells ? `=${truth}` : `!${out.includes(truth)}`);
        sent[i][w] = came[i][w] = true;
        continue;
      }
      const knows = group(i - 1, w, from).truths;
      sent[i][w] = (answers ? came[asked][w] : repeats ? !came[back!][w] : back === undefined) && (tells ? knows.length <= most : !out.some((x) => knows.includes(x)));
      came[i][w] = sent[i][w] && !lost[i];
      const words = tells ? knows.join() : out.length ? `!${out.join()}` : "";
      if (sent[i][w]) write(from, `>${words}`);
      if (came[i][w]) for (const one of who) write(one, `<${words}`);
    }
    pages.push(notes);
  }
  const model: Model = { worlds, real, sent, came, still: (...at) => group(...at).truths, alike: (...at) => group(...at).worlds };
  models.set(know!, model);
  return model;
}

/** Whether the first of them knows that the next one knows, and so on, that it is this and nothing else. */
export function certain(model: Model, chain: number[], step: number, world: number): boolean {
  const [who, ...rest] = chain;
  return rest.length ? model.alike(step, world, who).every((other) => certain(model, rest, step, other)) : model.still(step, world, who).length === 1;
}

/** The nearest other way it could have been that looks the same to the first of them, although the answer would be another one. */
export function counterexample(model: Model, chain: number[], step: number): number | undefined {
  const { worlds, real } = model;
  const apart = (w: number) => (worlds[w].truth === worlds[real].truth ? 0 : 100) + worlds[w].lost.reduce((sum, lost, i) => sum + (lost === worlds[real].lost[i] ? 0 : 1 + i / 100), 0);
  return chain.length < 2 ? undefined : model.alike(step, real, chain[0]).filter((w) => !certain(model, chain.slice(1), step, w)).sort((a, b) => apart(a) - apart(b))[0];
}

/** What somebody has seen, said and heard by a step, in short words. */
export function logOf(scene: Scene, step: number, world: number, who: number): string[] {
  const { sent, came } = modelOf(scene);
  const quote = (text: string) => (text ? ` “${text}”` : " it");
  return scene.items.slice(0, step + 1).flatMap(({ clue }, i) => {
    const { from, to: whom, text, tells } = clue!;
    if (from === undefined) return whom.includes(who) ? [text || (tells ? "saw it" : "found out")] : [];
    if (from === who) return sent[i][world] ? [`said${quote(text)}`] : [];
    if (!whom.includes(who)) return [];
    if (came[i][world]) return [`heard${quote(text)}`];
    // whoever has said something waits for an answer
    return scene.items.slice(0, i).some(({ clue: before }, k) => before!.from === who && before!.to.includes(from) && sent[k][world]) ? ["no answer"] : [];
  });
}

/** In which way the other world is another one: "June’s “Pier 2” had got lost". */
export function otherwise(scene: Scene): string {
  const { worlds, real, sent, came } = modelOf(scene);
  const { other, facts, people } = scene.know!;
  const i = scene.items.findIndex((_, i) => came[i][real] !== came[i][other!] || sent[i][real] !== sent[i][other!]);
  if (i < 0) return `it were “${facts[worlds[other!].truth].label}”`;
  const { text, from, to } = scene.items[i].clue!;
  return `${people[from!].label}’s ${text ? `“${text}”` : `message to ${to.map((x) => people[x].label).join(" and ")}`} had ${came[i][other!] ? "arrived" : "got lost"}`;
}

// ---- when it happens

/** Seconds that a message is on its way, until one is lost, and that it takes to see something. */
const [TRAVELS, BREAKS, SEEN] = [1.1, 0.75, 0.6];
/** How long the other way it could have been takes to come. */
const UNROLLS = 1;

const TELL = /^(?:tell|told|say|said|radio|call|send|sent|message|write|wrote|repl(?:y|ie)|answer|report|ask|warn|confirm|acknowledge|text|email|mail|ping|phone|shout|whisper|pass|forward|relay|repeat|retr(?:y|ie)|resend|resent|request|respond|signal|announce|order|promise|insist|mention|add)(?:s|es|d|ed)?$/i;
const LOOK = /^(?:see|saw|seen|read|look|learn|learnt|know|knew|find|found|check|spot|watch|notice|discover|open)(?:s|es|d|ed)?$/i;
const PRONOUN = /^(?:she|he|they|it|i|we)$/i;
/** People speak like this about what did not happen. */
const UNREAL = /\b(?:if|would|could|might|suppose|imagine|unless)\b/i;

/** The word at which each step is told: "June *radios* Kit: pier two." Better a verb beside the right names than the name of the pier alone, which
 *  may be said at any time. */
export function matchClues({ items, know, bet }: Scene, words: Word[], from: number, to: number, fixed: Map<Item, number>): { at: Map<Item, number | undefined>; crossed: Map<Item, number> } {
  const { people, facts, truth } = know!;
  const heard = listen(words, from, to);
  const names = new Map<number, number>();
  for (const [who, { label }] of people.entries()) for (const { word, score } of places(label, heard)) if (score >= 0.75) names.set(word, who);
  let next = from;
  const sentences = sentencesOf(words, from, to).map(({ words: said, asks }) => {
    const [a, b] = [next, (next += said.length) - 1];
    const text = said.map(({ w }) => w).join(" ");
    const chain = asks && Boolean(chainIn(text, people));
    const puzzle = chain || (asks && bet !== undefined && says(text, bet.asks, 0.6));
    return { a, b, asks, puzzle, chain, worth: asks || UNREAL.test(text) ? 0.4 : 1 };
  });
  // behind the question what somebody knows comes the answer, and nothing new
  const last = sentences.findLast(({ chain }) => chain);
  const plain = (i: number) => words[i].w.replace(/^[^\p{L}\p{N}]+|(?:['’]s)?[^\p{L}\p{N}]*$/gu, "");
  const range = (a: number, b: number) => Array.from({ length: Math.max(0, b - a + 1) }, (_, k) => a + k);
  const candidates = items.map((item): Candidate[] => {
    if (fixed.has(item)) return [{ word: fixed.get(item)!, score: 3 }];
    const { from: teller, to: who, text, tells, out } = item.clue!;
    const own = teller === undefined ? who : [teller];
    const repeats = teller !== undefined && items.slice(0, items.indexOf(item)).some(({ clue }) => clue!.from === teller && clue!.text === text);
    return sentences.flatMap(({ a, b, asks, puzzle, worth }) => {
      const late = last && a > last.b ? 0.5 : 1;
      const weigh = worth * late;
      const near = (word: number) => {
        const name = range(a, word - 1).findLast((i) => names.has(i));
        return name !== undefined ? (own.includes(names.get(name)!) ? 0.3 : -0.35) : range(a, word - 1).some((i) => PRONOUN.test(plain(i))) ? 0.15 : 0;
      };
      const inside = heard.filter(({ word }) => word >= a && word <= b);
      const said = (label: string): Candidate[] => (label ? places(label, inside).filter(({ score }) => score >= 0.5) : []);
      const quoted = said(text);
      const verbs = (verb: RegExp) => range(a, b).filter((i) => verb.test(plain(i)));
      const at = (word: number, score: number): Candidate => ({ word, score: score * weigh });
      if (teller !== undefined) {
        const goes = verbs(TELL).map((i) => at(i, 0.5 + near(i) + (range(i + 1, b).some((k) => who.includes(names.get(k) ?? -1)) ? 0.2 : 0) + (quoted.length ? 0.2 : 0) + (repeats && range(a, b).some((k) => /^(?:again|once|repeat\w*|retr\w+|resen\w+)$/i.test(plain(k))) ? 0.3 : 0)));
        const between = range(a, b).flatMap((i) => (names.get(i) === teller ? range(i + 1, Math.min(b, i + 6)).filter((k) => who.includes(names.get(k) ?? -1)).map((k) => at(Math.max(i + 1, k - 1), 0.5)) : []));
        return [...goes, ...between, ...quoted.map(({ word, score }) => at(word, score * (tells ? 0.45 : 0.8)))];
      }
      if (tells) {
        const it = said(facts[truth].label);
        return [...verbs(LOOK).map((i) => at(i, 0.5 + near(i) + (it.length ? 0.2 : 0))), ...it.map(({ word, score }) => at(word, score * 0.5))];
      }
      const by = (word: number) => (people.length ? Math.min(0.2, near(word)) : 0);
      // "Is it bigger than eight? No." is known with the answer
      if (asks && !puzzle && b < to) return quoted.map(({ score }) => ({ word: b + 1, score: (score * 0.75 + by(b)) * late }));
      // "sixteen" is not yet "9 to 16"
      const labels = facts.length > 8 ? said(item.label).filter(({ score }) => score > 0.9) : [item.label, ...out.map((i) => facts[i].label)].flatMap(said);
      return [...labels.map(({ word, score }) => at(word, score * 0.8 + by(word))), ...quoted.map(({ word, score }) => at(word, score * 0.7 + by(word)))];
    });
  });
  const picks = inOrder(candidates);
  return { at: new Map(items.flatMap((item, i) => (fixed.has(item) ? [] : [[item, picks[i]?.word]]))), crossed: new Map() };
}

/** The other way it could have been, step by step: when each message goes and when it comes. What was the same before is there already. */
export function replayed(scene: Scene): { sent: number; come: number }[] {
  const { replay, other, step } = scene.know!;
  if (other === undefined) return [];
  const { worlds, real, sent, came } = modelOf(scene);
  let clock = replay + UNROLLS + 0.25;
  let differs = worlds[other].truth !== worlds[real].truth;
  return scene.items.slice(0, step! + 1).map(({ clue }, i) => {
    differs ||= sent[i][real] !== sent[i][other] || came[i][real] !== came[i][other];
    if (!differs) return { sent: -Infinity, come: -Infinity };
    const from = clock;
    const come = from + (!sent[i][other] ? 0.35 : came[i][other] ? (clue!.from === undefined ? SEEN : TRAVELS) : BREAKS);
    clock = come + 0.25;
    return { sent: sent[i][other] ? from : NaN, come };
  });
}
/** When all of that has been seen. */
const shownBy = (scene: Scene): number => Math.max(scene.know!.replay + UNROLLS, ...replayed(scene).map(({ come }) => come)) + 0.75;

/** Seconds from the start of a scene in which nobody speaks. */
export function knowInSilence({ items, know, bet }: Scene): { at: number[]; asked: number; seconds: number } {
  const at = items.map((_, i) => 1 + i * 2);
  const asked = (at.at(-1) ?? 0) + 2.4;
  return { at, asked, seconds: bet && chainIn(bet.asks, know!.people) ? asked + 11 : asked };
}

/** What is asked about whom, the answer, and the other way it could have been. */
function answerIt(scene: Scene, chain: number[], asked: number): void {
  const model = modelOf(scene);
  const step = scene.items.findLastIndex(({ cue }) => cue <= asked);
  const yes = certain(model, chain, step, model.real);
  Object.assign(scene.know!, { chain, asked, step, yes, other: yes ? undefined : counterexample(model, chain, step) });
  const { bet } = scene;
  if (bet?.answers.length === 2 && bet.answers.every((answer) => /^(?:yes|no)$/i.test(answer))) bet.right ??= bet.answers.find((answer) => /^yes$/i.test(answer) === yes)!;
}
/** What can be asked is asked at `asked`, and all the rest follows. */
export function answerInSilence(scene: Scene, asked: number): void {
  const know = scene.know!;
  const chain = scene.bet && chainIn(scene.bet.asks, know.people);
  if (!chain) return;
  if (Number.isNaN(scene.bet!.stop)) scene.bet!.stop = asked;
  answerIt(scene, chain, asked);
  Object.assign(know, { told: asked + 1.4, replay: asked + 1.4, cover: asked + 5.6, open: asked + 7.8 });
}

/** People say this when they come to the other way it could have been, and when it looks the same. */
const REWINDS = /\b(?:if|had|suppose|imagine|instead|other(?:wise)?|another|again|rewind|replay)\b/i;
const SAME = /\b(?:hears?|heard|sees?|saw|looks?|same|identical|exactly|silence|(?:from|on) (?:\p{L}+['’]s|his|her|their) (?:side|desk|end|screen))\b/iu;

/** Which question the voice asks, what the answer is, and when the other way it could have been is shown. In seconds of the recording. */
export function whenKnown(scene: Scene, words: Word[], a: number, b: number): void {
  const know = scene.know!;
  const { bet } = scene;
  const [start] = scene.spoken;
  const chosen = bet && Number.isFinite(bet.stop) ? bet.stop : undefined;
  if (!words[a].w) return answerInSilence(scene, chosen ?? start + knowInSilence(scene).asked);
  const sentences = sentencesOf(words, a, b).map((sentence) => ({ ...sentence, text: sentence.words.map(({ w }) => w).join(" ") }));
  if (!know.people.length) {
    // the last lamp is not named before the question is over
    const only = Math.max(...scene.items.map(({ cue }) => cue));
    const asked = chosen ?? sentences.findLast(({ asks, t, text }) => asks && t > only && /\b(?:which|what|who|whom|where|when|so)\b/i.test(text))?.t;
    if (asked === undefined || Number.isNaN(know.truth)) return;
    const from = words.findIndex(({ s }) => s >= asked - 0.01);
    if (from < 0 || from > b) return;
    const word = wordOf(know.facts[know.truth].label, words, from, b);
    know.told = word === undefined ? words[from].s + 0.4 : words[word].s;
    return;
  }
  const said = sentences.findLast(({ asks, text }) => asks && chainIn(text, know.people));
  // "The patient doesn't know. Neither does the doctor."
  const over = chosen ?? said?.s ?? Infinity;
  let told = false;
  for (const { asks, s, text, words: all } of sentences) {
    const speaks = /\b(?:know|knows|knew|sure|certain|idea|clue|guess|wonders?|tell (?:which|whether|if|what))\b/i.test(text) && !/\b(?:know|knows|knew|sure|certain|wonders?) (?:that|whether|if)\b/i.test(text);
    if (!asks && s < over && !UNREAL.test(text) && (speaks || (told && /\b(?:neither|nor|either|too|does|same)\b/i.test(text)))) for (const [at, { label }] of know.people.entries()) {
      const word = wordOf(label, all, 0, all.length - 1);
      if (word !== undefined) know.named.push({ t: all[word].s, at });
    }
    told = speaks;
  }
  const chain = (bet && chainIn(bet.asks, know.people)) || (said && chainIn(said.text, know.people));
  if (!chain) return;
  const asked = chosen ?? said?.t ?? scene.spoken[1];
  answerIt(scene, chain, asked);
  if (chain.length < 2) know.named.push({ t: asked, at: chain[0] });
  const after = sentences.filter(({ s }) => s >= asked - 0.01);
  if (after.length) know.told = Math.max(asked + 0.3, (after.find(({ text }) => /\b(?:yes|no|not|cannot|does|can|knows?|\p{L}+n['’]t)\b/iu.test(text)) ?? after[0]).s + 0.4);
  if (chain.length < 2) know.named.at(-1)!.t = Number.isNaN(know.told) ? asked + 1 : know.told;
  if (bet && after.length) bet.told ??= know.told;
  if (know.other === undefined) return;
  if (Number.isNaN(know.replay)) know.replay = (after.find(({ text }) => REWINDS.test(text)) ?? after[0])?.s ?? asked + 1.2;
  if (Number.isNaN(know.cover)) know.cover = after.find(({ s, text }) => s > know.replay + 0.5 && SAME.test(text))?.s ?? NaN;
  if (Number.isFinite(know.cover) && Number.isNaN(know.open)) know.open = after.find(({ s }) => s > know.cover + 1)?.s ?? know.cover + 2.4;
}

/** When everything has been shown and seen, in the same seconds as the rest. */
export function knownBy(scene: Scene): number {
  const { know, items } = scene;
  if (!know) return -Infinity;
  const last = Math.max(-Infinity, ...items.map(({ cue }) => cue + 2.2));
  if (know.other === undefined) return last;
  return Math.max(last, Number.isNaN(know.cover) ? shownBy(scene) + 1.4 : Math.max(know.open, Math.max(know.cover, shownBy(scene) - 0.3) + 1.6) + 1.8);
}

/** Puts every step where it can happen, in seconds of the video: nobody answers before the message is there. `at` turns a second of the recording
 *  into one of the video. */
export function settleKnown(scene: Scene, at: (t: number) => number): void {
  const know = scene.know!;
  let last = -Infinity;
  scene.items.forEach((item, i) => {
    const { from, lost } = item.clue!;
    const heard = scene.items.slice(0, i).filter(({ clue }) => from !== undefined && clue!.to.includes(from)).map(({ clue }) => clue!.come + 0.15);
    item.cue = Math.max(item.cue, last + 0.05, ...heard);
    last = item.cue;
    item.clue!.come = item.cue + (from === undefined ? SEEN : lost ? BREAKS : TRAVELS);
  });
  for (const name of know.named) {
    // "The pharmacist knows what is in it": they find out while it is said
    const t = at(name.t);
    name.t = scene.items.find(({ cue, clue }) => clue!.to.includes(name.at) && cue > t - 0.3 && cue < t + 1.6)?.clue!.come ?? t;
  }
  know.told = at(know.told);
  if (!know.chain) return;
  know.asked = at(know.asked);
  if (know.other === undefined) return;
  know.replay = Math.max(at(know.replay), know.asked + 0.1, ...scene.items.slice(0, know.step! + 1).map(({ clue }) => clue!.come + 0.7));
  if (Number.isNaN(know.cover)) return;
  know.cover = Math.max(at(know.cover), shownBy(scene) - 0.3);
  know.open = Math.max(at(know.open), know.cover + 1.6);
}

// ---- whether the voice says the same

const label = ({ know }: Scene, i: number): string => `"${know!.facts[i].label}"`;
const wild = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Where the voice says something else about who knows what than what follows from what they have seen and heard. */
export function misinformed(scene: Scene, words: Word[]): { said: string; shown: string } | undefined {
  const { people, chain, asked, yes, replay, other, step } = scene.know!;
  const { still, real } = modelOf(scene);
  const sentences = words.length ? sentencesOf(words, 0, words.length - 1).map((sentence) => ({ ...sentence, text: sentence.words.map(({ w }) => w).join(" ") })) : [];
  const [, answer] = /^(yes|no)\b/i.exec((chain && sentences.find(({ s }) => s >= asked - 0.05)?.text) || "") ?? [];
  if (answer && /^yes$/i.test(answer) !== yes) {
    const [first, ...rest] = chain!.map((who) => people[who].label);
    const that = rest.length ? ` that ${rest.join(" knows that ")} knows` : " which one it is";
    return { said: answer, shown: yes ? `${first} knows${that}` : `${first} cannot know${that}: ${other === undefined ? `${still(step!, real, chain![0]).map((i) => label(scene, i)).join(" or ")} can be true` : `it would look the same to ${first} if ${otherwise(scene)}`}` };
  }
  for (const { text, words: said, asks } of sentences) {
    if (asks || UNREAL.test(text) || /\bthinks?\b/i.test(text) || said[0].s > replay - 0.1) continue;
    for (const [who, { label: name }] of people.entries()) {
      const found = new RegExp(`(?<![\\p{L}\\p{N}])${wild(name)}\\s+(?:(?:now|still|already|also|finally|really|just|too)\\s+)*(knows|does(?:n['’]t| not) know|has no idea|cannot know|can['’]t know)\\b(?!\\s+(?:that|if|whether|nothing|little|how|why|what|who|where|when|about)\\b)`, "iu").exec(text);
      if (!found) continue;
      // what comes while the sentence is said is what it is about
      const by = scene.items.findLastIndex(({ cue }) => cue < said.at(-1)!.e + 0.8);
      const open = still(by, real, who);
      if ((open.length === 1) !== /^knows$/i.test(found[1])) return { said: found[0], shown: `${name} ${open.length === 1 ? `knows by then that it is ${label(scene, open[0])}` : `cannot tell ${open.map((i) => label(scene, i)).join(" from ")} by then`}` };
    }
  }
  return undefined;
}

/** What has been worked out, for the author. */
export function whatIsKnown(scene: Scene, said: (t: number) => string): string {
  const { people, facts, chain, yes, other, replay, cover, open } = scene.know!;
  const { still, real } = modelOf(scene);
  const each = (people.length ? people : [{ label: "" }]).map(({ label: name }, who) => {
    const at = scene.items.findIndex((_, i) => still(i, real, who).length === 1);
    const left = still(scene.items.length - 1, real, who);
    return `${name && `${name}: `}${at < 0 ? `${left.length === facts.length ? "all of it" : left.map((i) => label(scene, i)).join(", ")} can be true to the end` : `only ${label(scene, still(at, real, who)[0])} from ${said(scene.items[at].cue)}`}`;
  });
  if (!chain) return each.join("; ");
  const names = chain.map((who) => people[who].label);
  return [...each, `does ${names.join(" know that ")} know? ${yes ? "yes" : other === undefined ? "no" : `no, it would look the same to ${names[0]} if ${otherwise(scene)}: that comes at ${said(replay)}${Number.isNaN(cover) ? "" : `, only what ${names[0]} sees at ${said(cover)}, all of it at ${said(open)}`}`}`].join("; ");
}
