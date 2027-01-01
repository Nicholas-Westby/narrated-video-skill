// Turns the times of spoken words into the times of everything on screen: when each scene starts, when each item
// appears, where the video needs a little more silence for the eye to catch up, and which words share a caption.
import { settleAir } from "./cinema.ts";
import { settleLater } from "./later.ts";
import { GOES, TURNS, changeInSilence, moversOf, whenChanged } from "./change.ts";
import { FLIES, choiceInSilence, whenChosen } from "./choose.ts";
import { cutsOf, tour } from "./camera.ts";
import { moment } from "./clips.ts";
import { setDial } from "./dial.ts";
import { lengthOf } from "./effects.ts";
import { longSaid } from "./day.ts";
import { besides, sentence } from "./edit.ts";
import { awaitParts, happen } from "./drawing.ts";
import { comesElsewhere, isBack, resume } from "./home.ts";
import { initials } from "./letter.ts";
import { answers, countSaid, ends, follow, listen, matchItems, nameOf, partsSaid, says, touched, wordOf, written } from "./match.ts";
import { answerInSilence, knowInSilence, knownBy, matchClues, settleKnown, whenKnown } from "./know.ts";
import { clock } from "./numbers.ts";
import type { Problems } from "./problems.ts";
import { announce, remember } from "./recall.ts";
import { endGestures } from "./recipes.ts";
import { LEAST, WORKS } from "./scenes/edit.ts";
import { placesOf, shining } from "./styles.ts";
import { lasts } from "./tv.ts";
import type { Caption, Clip, Edit, Item, Scene, Track, Video, Word } from "./types.ts";

/** Silence added to the recording: `add` seconds at `at` (recording time). */
export interface Cut { at: number; add: number }
export interface Plan { duration: number; cuts: Cut[]; words: Word[]; captions: Caption[] }

const LEAD_IN = 0.35; // picture before the first word
const TAIL = 1.3; // picture after the last word
const AHEAD = 0.14; // an item starts to appear this long before its word, and is there when the word is
export const SWITCH = 0.6; // the length of a scene change
const SILENT = 2.5; // a scene without narration
const REST = 0.3; // after a clip, before the voice goes on
const LATE = 0.3; // so much after its word a clip may go on, where the voice would else stop in the middle of a phrase
const GLANCE = 2.2; // the least that a photo gets of which nobody speaks
const RING = 4; // a sound that goes on after the last word holds the picture for so long at most

/** Seconds a viewer needs for an item: a moment to find it, then about four words a second. */
const reading = (item: Item) => 0.7 + 0.24 * written(item).split(/\s+/).length;

const TOKEN = /\{(\w+)(?::([^{}]*))?\}|(\n\n)|((?:\[[^\]]*\]\([^)]*\)|[^\s{])+)/g;

/** The pauses that a scene asks for: before its first word, after its last one, and around each mark, up to the word
 *  before and the word after it. A voice only knows when the next word comes. */
export function pauses(text: string): { lead: number; tail: number; marks: [before: number, after: number][] } {
  const marks: [number, number][] = [];
  let [gap, passed, lead]: [number, number, number | undefined] = [0, 0, undefined];
  for (const [, directive, value, , word] of text.matchAll(TOKEN)) {
    if (directive === "cue") marks.push([gap, 0]);
    else if (directive === "pause") gap += Number(value) || 0;
    else if (word) {
      for (; passed < marks.length; passed++) marks[passed][1] = gap - marks[passed][0];
      lead ??= gap;
      gap = 0;
    }
  }
  return { lead: lead ?? 0, tail: gap, marks };
}

/** Words a minute without the pauses, and the seconds of silence after a sentence and after a comma. */
export type Pace = readonly [wpm: number, sentence: number, comma: number];
/** The pace at which a word takes as long as `saying` has it. */
const MIDDLING = 205;
/** Whoever reads captions that nobody speaks. */
const READER: Pace = [190, 0.42, 0.2];
/** The silence before somebody goes on with a new paragraph. The voice is told so, too: by itself it would go by whatever else it says in one run. */
export const betweenParagraphs = ([, sentence]: Pace): number => Math.round(100 * Math.min(2, Math.max(0.7, 1.75 * sentence))) / 100;

/** The letters of a word when somebody says it: "16,400" is sixteen thousand four hundred. */
export function lettersSaid(word: string): number {
  if (!/\d/.test(word)) return word.length;
  let n = word.replace(/[\d.,:]+/g, "").length + (/%/.test(word) ? 6 : 0) + (/[$€£¥]/.test(word) ? 6 : 0);
  for (const [number] of word.matchAll(/\d[\d.,:]*/g)) {
    const [whole, part = ""] = number.replace(/,(?=\d{3})/g, "").replace(/[.,:]+$/, "").split(/[.,:]/);
    // 1960 is nineteen sixty
    for (const group of whole.length === 4 && !number.includes(",") ? [whole.slice(0, 2), whole.slice(2)] : [whole]) for (let i = 0; i < group.length; i++) {
      const place = (group.length - 1 - i) % 3;
      if (group[i] !== "0") n += [4, 5, 12][place];
      if (!place && i < group.length - 1) n += 8;
    }
    if (part) n += 5 + 4 * part.length;
  }
  return n;
}

/** Words that nobody stresses: they are said in a third of the time. */
const LITTLE = new Set("the a an of to in on at is are it its it's and or as for from with that was were be been by so if but than then there they he she we you your our his her my me us him them do does did has have had can will would could i i'm you're we're they're there's that's he's she's this these which who not no into".split(" "));
/** Seconds that a word takes at a middling pace. The last one before a stop is drawn out, and so is a number. Measured on 1,700 words. */
function saying(word: string): number {
  const letters = lettersSaid(word.replace(/[^\p{L}\p{N}'’%$€£¥.,:]|[.,:](?!\d)/gu, ""));
  if (/\d/.test(word)) return 0.19 + 0.06 * letters;
  if (LITTLE.has(word.toLowerCase().replaceAll("’", "'").replace(/[^\p{L}']/gu, ""))) return 0.045 + 0.0254 * letters;
  return /[.!?,;:–—]["”’)]*$/.test(word) ? 0.19 + 0.049 * letters : 0.115 + 0.0448 * letters;
}

/** Times for a scene that nobody has read aloud yet, from its first word on: good enough to judge pictures and length. Every paragraph has the
 *  pace of its speaker; without any, the words are read and not said.
 *  A scene without words lasts as long as its pauses ask, or without any `least` seconds. */
export function estimate(text: string, paces: Pace[], speed = 1, least = 0): Track {
  const words: Word[] = [];
  const cues: Track["cues"] = {};
  const waiting: string[] = [];
  const seen: Track["cues"] = {};
  let t = 0;
  let [natural, asked] = [0, 0]; // the silence since the last word: what it is anyway, and what the script wants instead
  const aloud = paces.length > 0;
  let part = 0;
  for (const [, directive, value, breakAfter, word] of text.matchAll(TOKEN)) {
    if (directive === "cue") {
      waiting.push(value);
      seen[value] = { t: natural + asked, word: 0 };
    }
    else if (directive === "pause") asked += Number(value) || 0;
    else if (breakAfter) {
      const [now, next] = [paces[part], paces[++part]];
      // whoever goes on begins something new; somebody else answers at once
      natural = !aloud ? natural + 0.55 : now === next ? betweenParagraphs(now) : 0.33;
    }
    else if (word) {
      if (words.length) t += asked || natural;
      asked = 0;
      const shown = word.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
      for (const name of waiting.splice(0)) cues[name] = { t, word: words.length };
      const [wpm, sentence, comma] = paces[part] ?? paces[0] ?? READER;
      const length = aloud ? (saying(shown) * MIDDLING) / (wpm * speed) : ((0.1 + 0.047 * shown.length) * 176) / (wpm * speed);
      words.push({ w: shown, s: t, e: t + length });
      t += length;
      natural = /[.!?]["”’)]*$/.test(shown) ? sentence : /[,;:–—]$/.test(shown) ? comma : aloud ? 0.055 : 0.03;
    }
  }
  // nobody says a word: the pauses alone tell when something happens. One word without letters stands for all of it
  if (!words.length) {
    const duration = asked ? natural + asked + 1 : Math.max(natural + 1, least);
    return { words: [{ w: "", s: 0, e: duration }], cues: seen, duration };
  }
  for (const name of waiting) cues[name] = { t, word: words.length - 1 };
  return { words, cues, duration: words.at(-1)?.e ?? 0 };
}

/** Scenes whose items are all there from the start. */
const standing = (scene: Scene) => /^(stage|board|question)$/.test(scene.kind);

/** When the items of a scene come in which nobody speaks, counted from its start, and how long it lasts: one thing is read
 *  after the other. On a stage everything is there at once. */
export function silently(scene: Scene): { at: number[]; seconds: number } {
  const count = `${scene.title} ${scene.sub}`.split(/\s+/).filter(Boolean).length;
  let t = scene.kind === "title" ? 0.26 * count : Math.min(1.2, 0.3 + 0.15 * count);
  if (scene.change || scene.choice || scene.know) {
    const { at, seconds } = scene.change ? changeInSilence(scene) : scene.choice ? choiceInSilence(scene) : knowInSilence(scene);
    return { at, seconds: Math.max(Number(scene.opts.hold) || 0, seconds) };
  }
  if (scene.kind === "photos") {
    // every photo gets the same time, and all of it is what the scene asks for
    const seconds = Number(scene.opts.hold) || scene.items.reduce((sum, item) => sum + Math.max(3.4, reading(item) + 1), 0);
    return { at: scene.items.map((_, i) => (seconds * i) / scene.items.length), seconds };
  }
  const at = scene.items.map((item) => {
    const from = standing(scene) ? 0 : t;
    // what was there the last time need not be read again
    if (!isBack(scene, item)) t += reading(item) * 0.75;
    return from;
  });
  return { at, seconds: Math.max(Number(scene.opts.hold) || SILENT, t + (scene.edit ? WORKS + 3.4 : 1)) };
}

/** The photos after the last one that a word or a mark brings in. They share what is left of the scene. */
const rest = (scene: Scene): Item[] => (scene.kind === "photos" ? scene.items.slice(scene.items.findLastIndex((item, i) => !i || item.marked || Number.isFinite(item.heard)) + 1) : []);
/** When the photo before those comes. */
const sinceWhen = (scene: Scene, start: number): number => Math.max(start, ...scene.items.slice(0, scene.items.length - rest(scene).length).map((item) => item.cue));

/** Places every scene and item in time. Changes the scenes; returns what the audio and the captions need. */
export function schedule(video: Video, track: Track, problems: Problems): Plan {
  const { scenes, marks, settings } = video;
  const { words } = track;
  announce(video);
  const unheard = settings.voice === "none";
  const first = (s: Scene) => track.cues[`s${s.index}`]?.word;
  const talking = scenes.filter((s) => s.prose.length && first(s) !== undefined && first(s)! < words.length);
  const range = new Map(talking.map((s, i) => [s, [first(s)!, (i + 1 < talking.length ? first(talking[i + 1])! : words.length) - 1] as const]));

  // 1. in recording time: explicit marks, then items matched to the words that name them
  const fixed = new Map<Item, number>();
  const turns = new Map<number, string>(); // the first words of those who are not the narrator, and of the narrator after them
  const stops = new Map<Scene, (Track["cues"][string] & { line: number })[]>(); // where the parts of a clip play
  const strong = new Set<number>(); // words that are marked in large type
  const named = new Map<Scene, { item: Item; t: number }[]>(); // whom the marks name in a change, before and after it
  let since = 0;
  marks.forEach((mark, i) => {
    const cue = track.cues[`m${i}`];
    const scene = scenes[mark.scene];
    // on a board the order of two marks at the same word matters: clear the memory, then copy something into it
    const n = scene.kind === "board" ? i - marks.findIndex((x) => x.scene === mark.scene) : undefined;
    if (!cue) return;
    const word = words[Math.min(cue.word, words.length - 1)]?.w ?? "";
    let item = mark.item;
    // the first photo is there already, unless nothing has happened yet
    const there = scene.kind === "photos" && cue.t > (track.cues[`s${mark.scene}`]?.t ?? 0) + 0.05 ? scene.items[0] : undefined;
    if (mark.verb === "next") item = scene.items.find((x) => !x.marked && !x.was && x !== there) ?? null;
    // whoever is there already comes back rather than for the first time
    const back = item && isBack(scene, item);
    if (scene.kind === "day" && (mark.verb === "all" || (item && /^(cue|show)$/.test(mark.verb)))) (scene.focus ??= []).push({ item: item ?? undefined, t: cue.t, sure: true });
    if (mark.verb === "all") return;
    if (scene.change && item) return void named.set(scene, [...(named.get(scene) ?? []), { item, t: cue.t }]);
    if (mark.verb === "speaks") turns.set(cue.word, mark.arg);
    else if (mark.verb === "strong" && mark.arg) since = cue.word;
    else if (mark.verb === "strong") {
      // after the last word there is no next one, so the mark is at the last one itself
      const end = cue.word < words.length && cue.t >= words[cue.word].e - 0.02 ? cue.word + 1 : cue.word;
      for (let n = since; n < end; n++) strong.add(n);
    }
    else if (mark.verb === "sound") {
      const [name, seconds, db] = JSON.parse(mark.arg) as [string, number | null, number];
      scene.sounds.push({ name, seconds: seconds ?? undefined, db, t: cue.t });
    }
    else if (mark.verb === "play") stops.set(scene, [...(stops.get(scene) ?? []), { ...cue, line: mark.line }]);
    else if (mark.verb === "link") scene.links.push({ url: mark.arg.split(" ")[0], label: mark.arg.replace(/^\S+ /, ""), t: cue.t, word: cue.word });
    else if (mark.verb === "zoom") scene.camera.push({ item, t: cue.t, ...(mark.arg && { view: mark.arg }), ...(mark.also && { also: mark.also }), ...(mark.how && { how: mark.how }) });
    else if (mark.direction) {
      scene.directions.push({ ...mark.direction, t: cue.t });
      // a star is looked at closely, until somebody else is
      const { verb, items, grade } = mark.direction;
      if (verb === "glamour" && (items.length || (grade === "own" && scene.directions.some((one) => one.verb === "glamour" && one.items.length)))) scene.camera.push({ item: items[0] ?? null, t: cue.t, ...(items[0] && { star: true as const }) });
    }
    else if (mark.verb === "answer") scene.answer = cue.t;
    else if (mark.verb === "edit") scene.edit!.t = cue.t;
    else if (mark.verb === "read") scene.edit!.read = cue.t;
    else if (mark.verb === "old") scene.change!.told = cue.t;
    else if (mark.verb === "new") scene.change!.t = cue.t;
    else if (mark.verb === "view") scene.choice!.views.push({ t: cue.t, at: Number(mark.arg) });
    else if (scene.know && (mark.verb === "replay" || mark.verb === "cover" || mark.verb === "open")) scene.know[mark.verb] = cue.t;
    else if (mark.verb === "turn" && !item) (scene.yours ??= []).push({ t: cue.t, end: NaN, label: mark.arg });
    else if (mark.verb === "poster") scene.poster = cue.t;
    else if (mark.verb === "clock") scene.pins.push({ value: Number(mark.arg), t: cue.t });
    else if (mark.verb === "phase") (scene.phases ??= []).push({ verb: mark.verb, arg: mark.arg, t: cue.t, line: mark.line, long: mark.long });
    else if (mark.verb === "limit") scene.limit = cue.t;
    else if (mark.verb === "dial") scene.dial!.stops[Number(mark.arg)].t = cue.t;
    else if (!item) problems.warn("mark", mark.line, "{next} has no item left to show");
    else if ((mark.verb === "cue" || mark.verb === "next" || (mark.verb === "show" && scene.kind !== "drawing")) && !back && !item.acts.some((act) => act.verb === "hide" || act.inside)) {
      Object.assign(item, { cue: item.marked ? Math.min(item.cue, cue.t) : cue.t, said: word, marked: true, n: item.n ?? n });
      fixed.set(item, Math.min(cue.word, fixed.get(item) ?? Infinity));
    }
    else happen(scene, item, { verb: /^(cue|next)$/.test(mark.verb) ? "show" : mark.verb, arg: mark.arg, t: cue.t, line: mark.line, inside: mark.inside, side: mark.side, n, ...(mark.long && { long: mark.long }), ...(mark.pairs && { pairs: mark.pairs, brief: mark.brief }) });
  });
  awaitParts(scenes);
  for (const scene of talking) {
    const [a, b] = range.get(scene)!;
    // with the pauses that it begins and ends with
    const [start, end] = [track.cues[`s${scene.index}`]!.t, track.cues[`e${scene.index}`]?.t ?? words[b].e];
    scene.spoken = [start, end];
    for (const item of scene.items) if (isBack(scene, item)) item.hidden = false;
    // what goes with a second of a clip needs no word
    const items = scene.items.filter((item) => !item.span);
    const open = items.filter((item) => !item.marked);
    const told = scene.kind === "day" ? follow(items.filter(({ gap }) => !gap), words, a, b) : [];
    const beside: { from: number; to: number; items: Item[] }[] = [];
    for (const look of scene.focus ?? []) if (look.item?.gap) {
      // the minutes run while the sentence leads up to their number, and when it has been said, all of them are there
      const at = Math.max(a, words.findLastIndex(({ s }) => s <= look.t + 1e-3));
      const since = words.findLastIndex((_, i) => i <= at && (i === a || (i > a && ends(words[i - 1], words[i]))));
      const { gap } = look.item;
      const before = told.findLast(({ word }) => word < at);
      // "After standup you have 75 minutes" is about these minutes from its first word on
      const after = before && before.word >= since && before.item === gap.from && words[at].s - words[before.word].s < 2.4;
      look.item.noted = words[at].s;
      look.item.heard = words[Math.min(b, at + longSaid(gap.minutes).split(" ").length - 2)].e;
      look.t = look.item.cue = Math.min(look.t, after ? words[Math.max(since, before.word - 1)].s : Math.max(words[since].s, before ? words[before.word].s + 0.9 : 0));
      // a sentence that begins with the number leaves no time for it but the breath before
      if (at === since && at > a) look.t = look.item.cue = Math.max(words[at - 1].e, look.t - 0.45);
      const last = words.findIndex((_, i) => i >= at && (i >= b || ends(words[i], words[i + 1])));
      beside.push({ from: after ? before.word : at, to: last, items: [gap.from, gap.to] });
      // what this time is for, if the voice says so now or in the next sentence
      const then = words.findIndex((_, i) => i > last && i <= b && (i === b || ends(words[i], words[i + 1])));
      const goes = touched(items.filter(({ gate }) => gate), words, at + 1, Math.max(last, then), (word) => told.some((x) => !x.item.gate && word >= x.word && word <= x.end));
      if (goes) gap.goes = { item: goes.item, t: words[goes.word].s };
    }
    // the whole day stays in view until the sentence is over
    for (const { item, t } of scene.focus ?? []) if (!item) {
      const at = Math.max(a, words.findLastIndex(({ s }) => s <= t + 1e-3));
      beside.push({ from: at, to: words.findIndex((_, i) => i >= at && (i >= b || ends(words[i], words[i + 1]))), items });
    }
    for (const { word, item, detail, over } of told) {
      if (detail) item.noted ??= words[word].s;
      // "75 minutes before the design review" is still about the 75 minutes
      if (!beside.some(({ from, to, items }) => word >= from && word <= to && items.includes(item))) (scene.focus ??= []).push({ item, t: words[word].s, over });
    }
    const { at: found, crossed } = scene.kind === "day" ? { at: new Map(open.map((item) => [item, told.find((x) => x.item === item)?.word])), crossed: new Map<Item, number>() } : scene.know ? matchClues(scene, words, a, b, new Map(items.flatMap((item) => (item.marked ? [[item, fixed.get(item)!]] : [])))) : (scene.kind === "receipt" ? matchSlips : matchItems)(items, scene.edit ? besides(scene.edit, words) : words, a, b, scene.code.lines, new Map(items.flatMap((item) => (item.marked ? [[item, fixed.get(item)!]] : []))));
    if (crossed.size && /^(list|recap|stat)$/.test(scene.kind) && !scene.items.some((item) => item.marked)) {
      // these are shown in the order in which they are said, whatever the order in the script
      for (const [item, word] of crossed) found.set(item, word);
      const place = (item: Item) => found.get(item) ?? found.get(open.slice(0, open.indexOf(item)).findLast((x) => found.get(x) !== undefined)!) ?? a;
      scene.items.sort((x, y) => place(x) - place(y) || open.indexOf(x) - open.indexOf(y));
    } else if (crossed.size && !scene.change && !scene.choice) {
      const [item] = crossed.keys();
      problems.warn("order", item.line, `"${nameOf(item)}" is said out of turn`, "list the items in the order in which you say them");
    }
    const atOnce = scene.opts.show === "all" || standing(scene);
    // where nobody says a word, one thing is read after the other
    const read = words[a].w || items.some((item) => item.marked) ? undefined : silently(scene).at;
    if (scene.kind === "drawing") {
      const parts = items.filter(({ verb }) => verb === "part");
      for (const [i, word] of partsSaid(parts.map(({ label }) => label), words, a, b).entries()) if (open.includes(parts[i])) found.set(parts[i], word);
    }
    for (const item of open) {
      const word = found.get(item);
      // the first photo is there when its scene begins
      const early = isBack(scene, item) || item.verb === "blur" || item.verb === "part" || (!item.from && atOnce) || (scene.kind === "day" && item.clock && word === undefined) || (scene.kind === "photos" && item === scene.items[0]) || (word === undefined && scene.earlier?.some(({ label }) => label === item.label));
      if (word !== undefined) item.heard = words[word].s;
      // a hidden actor who is told to do something has to be there for it
      if (item.hidden) item.cue = item.acts.length ? Math.min(...item.acts.map((act) => act.t)) : Infinity;
      else if (early) Object.assign(item, { cue: -Infinity, said: "-" });
      else if (word !== undefined) Object.assign(item, { cue: words[word].s, said: words[word].w });
      else item.cue = read ? start + read[scene.items.indexOf(item)] : NaN;
    }
    for (const arrow of scene.items) {
      // an arrow never points at nothing: its boxes come with it if they are not there yet
      if (!arrow.from || !arrow.to || Number.isNaN(arrow.cue)) continue;
      for (const [node, by] of [[arrow.from, arrow.cue - 0.3], [arrow.to, arrow.cue]] as const) if (!node.marked && !(node.cue <= by)) Object.assign(node, { cue: by, said: node.said || arrow.said });
    }
    for (const item of scene.items) if (item.on && item.cue < item.near!.cue) {
      if (item.near!.marked && !item.marked && Number.isFinite(item.heard) && item.near!.cue - item.heard > 1.5) problems.warn("order", item.line, `the voice speaks of ${nameOf(item)} at ${clock(item.heard)}, but ${nameOf(item.near!)} only brings it at ${clock(item.near!.cue)}`, `put {${nameOf(item.near!)}} before that word`);
      item.cue = item.near!.cue;
    }
    // "- 🌙 at 60,10 hidden" empties the sky of a place
    const empties = ({ label, icon }: Item) => scene.kind === "stage" && !label && shining(icon) && placesOf(scene.opts.bg).length > 0;
    for (const item of scene.items) if (item.cue === Infinity && !empties(item) && !comesElsewhere(item, scene, scenes)) problems.warn("unsaid", item.line, `"${nameOf(item)}" is hidden and never shown`, `put {${nameOf(item)}: show} before the word that brings it in`);
    // what is kept leaves the page when it is said, which may be after its name
    if (scene.note) for (const item of scene.items) if (item.verb === "keep" && item.kept?.value && Number.isFinite(item.cue)) {
      const next = Math.min(...scene.items.map(({ cue }) => cue).filter((cue) => cue > item.cue));
      const [from, to] = [item.cue, next].map((t) => words.findLastIndex(({ s }) => s <= t + 1e-3));
      const said = wordOf(item.kept.value, words, Math.max(a, from), next < Infinity ? to - 1 : b);
      if (said !== undefined) item.noted = words[said].s;
    }
    if (scene.edit) whenCorrected(scene, scene.edit, words, a, b, problems);
    if (scene.change) whenChanged(scene, words, a, b, named.get(scene) ?? [], problems);
    if (scene.choice) whenChosen(scene, words, a, b, problems);
    const slips = scene.kind === "receipt" ? scene.items.filter(({ slip }) => !slip) : [];
    const wordAt = (t: number) => Math.max(a, words.findLastIndex(({ s }) => s <= t + 1e-3));
    slips.forEach((slip, i) => {
      // what is printed on it brings the paper along
      const first = Math.min(...scene.items.filter((item) => item.slip === slip && !Number.isNaN(item.cue)).map(({ cue }) => cue));
      if (slip.value === undefined) return void (!(slip.cue <= first - 0.4) && Number.isFinite(first) && (slip.cue = Math.max(start, first - 0.45)));
      if (Number.isNaN(slip.cue)) return;
      const name = wordAt(slip.cue);
      const next = slips.slice(i + 1).map(({ cue }) => cue).find((cue) => !Number.isNaN(cue));
      const since = words.findLastIndex((_, k) => k <= name && (k === a || ends(words[k - 1], words[k])));
      const said = countSaid(slip.value, words, since, next === undefined ? b : wordAt(next) - 1, name);
      if (said === undefined) {
        // perhaps it is said, but the next paper was taken to be meant before
        const early = next !== undefined && countSaid(slip.value, words, since, b, name) !== undefined ? slips.slice(i + 1).find(({ cue }) => cue === next) : undefined;
        problems.warn("unsaid", slip.line, `the voice does not say ${slip.value ? `that there were ${slip.written}` : `that there were no "${slip.label}"`}${early ? ` before "${nameOf(early)}" comes, at the word "${words[wordAt(next!)].w}"` : ""}`, early ? `put {${nameOf(early)}} before the word that brings it` : slip.value ? "say the number: the marks come out until then" : "let the paper stay empty for a moment, then say it: {pause 1} None.");
        slip.counted = slip.cue + 2;
      } else if (said < name) [slip.cue, slip.counted] = [Math.min(slip.cue, words[said].s), Math.max(words[name].e, words[said].s + 1.3)];
      else slip.counted = Math.max(words[said].s, slip.cue + 0.9);
    });
    const lost = scene.items.filter((item) => Number.isNaN(item.cue));
    // a step that nobody speaks of comes with the others
    for (const step of lost.filter(({ gate }) => gate)) step.cue = Math.min(...scene.items.filter(({ gate, cue }) => gate === step.gate && !Number.isNaN(cue)).map(({ cue }) => cue), Math.max(start, step.gate!.cue));
    if (scene.kind === "terminal") {
      // "run this" is how people talk about a command, so one that is never spelled out simply comes in turn
      if (lost[0] && lost[0] === scene.items[0]) lost[0].cue = start;
      lost.length = 0;
      // typing takes a while, so it starts with the sentence that speaks of it
      for (const item of scene.items) if (!item.marked && !Number.isNaN(item.cue)) item.cue = Math.max(start, ...words.slice(a, b + 1).filter((w, i, all) => w.s <= item.cue && (i === 0 || ends(all[i - 1], w))).map((w) => w.s));
    }
    spread(items, start, start + (end - start) * 0.85);
    if (/^(?:compare|map)$/.test(scene.kind)) bothSides(scene, words, a, b);
    if (scene.know) whenKnown(scene, words, a, b);
    // without a voice and captions the words are only a clock, and where there are none nothing can be missed
    const silent = (unheard && settings.captions === "off") || !words[b].w ? [] : lost.filter((item) => !crossed.has(item));
    // a photo speaks for itself
    if (scene.kind === "photos" || scene.kind === "question") silent.length = 0;
    const free = /^(flow|stage|shot|clip|code)$/.test(scene.kind);
    const lines = (x: Item) => (x.lines && !x.label ? [...new Set(x.lines)].join("-") : "");
    // "Zoom" and "Sound: on" would be marks of their own
    const mark = silent.length && (lines(silent[0]) || nameOf(silent[0]));
    if (silent.length) problems.warn("unsaid", silent[0].line, `the ${unheard ? "captions say" : "voice says"} nothing about ${silent.map((x) => `"${lines(x) ? `line ${lines(x)}` : nameOf(x)}"`).join(", ")}`, free ? `speak of it in its words${/^(?:zoom|sound)\b/i.test(mark || "") ? "" : `, or put {${mark}} into the narration, before the word it belongs to`}` : `give ${silent.length > 1 ? "each a sentence, in this order," : "it a sentence"} or delete ${silent.length > 1 ? "them" : "it"}`);
  }

  // 2. silence to add: around scenes nobody speaks in, and where the last item needs longer to be read. It all goes
  // right before the next scene takes over, so that a scene only ever stretches itself
  const cuts: Cut[] = [{ at: 0, add: LEAD_IN }];
  const begin = new Map<Scene, number>(); // recording time at which each scene takes over
  const stretched = new Map<Scene, number>(); // what is added after the last word of each
  const starts = new Map<Scene, { t: number; lead: number }[]>(); // when the parts of its clip start, in recording time
  /** Before which word the voice may stop when a clip is not ready for `last`, the later the better: where the scene (with its word `a`) or a
   *  sentence begins or the script has a pause, else after a comma. Looks back as far as `first`, the word of what still plays. Without such
   *  a place it is in the middle of a phrase. `most` is how long that sounds right, `late` how much the clip may come after its word instead. */
  const resting = (a: number, first: number, last: number): { word: number; most: number; late: number } => {
    const where = (fits: (word: number) => boolean) => {
      for (let word = last; word >= first; word--) if (fits(word)) return word;
      return undefined;
    };
    const comma = (n: number) => /[,;:–—]["'”’)\]]*$/.test(words[n - 1].w);
    // slow voices rest up to 0.7 s at a comma without being asked
    const sentence = where((n) => n === a || ends(words[n - 1], words[n]) || (!words[n - 1].initial && words[n].s - words[n - 1].e >= (comma(n) ? 0.75 : 0.3)));
    if (sentence !== undefined) return { word: sentence, most: 1.5, late: 0 };
    const breath = where(comma);
    return breath !== undefined ? { word: breath, most: 0.5, late: 0 } : { word: last, most: 0.15, late: LATE };
  };
  /** Makes the voice wait for a clip that is heard, and a clip that is not wait for its word. `ready` is when the
   *  picture is there, `end` when the scene would end. Returns how much longer it has to last. */
  const run = (scene: Scene, clip: Clip, ready: number, end: number): number => {
    const [a, b] = range.get(scene)!;
    const last = { t: scene.spoken[1], word: b, line: scene.line };
    /** The middle of the silence before a word, or before a mark in that silence. */
    const before = (word: number, t = words[word].s) => Math.min(t - 1e-3, word > a ? (words[word - 1].e + t) / 2 : t - 0.03);
    const begun: { t: number; lead: number }[] = [];
    /** How long the voice waits before a word, for one part or for more of them, and the word that the first of these belongs to. */
    const waits = new Map<number, { all: number; most: number; word: number; line: number }>();
    let [delay, free, playing] = [0, -Infinity, a];
    clip.parts.forEach((part, i) => {
      const { t, word, line } = stops.get(scene)?.[i] ?? (clip.sound === "on" ? last : { t: ready, word: a, line: scene.line });
      const long = (part.to - part.from) / clip.speed;
      const over = t >= words[b].e - 1e-3; // nobody says anything after it
      if (clip.sound === "on") {
        const pause = (over ? t + 0.04 : before(word, t)) + i * 1e-5;
        const lead = Math.max(0.15, ready - pause);
        cuts.push({ at: pause, add: lead + long + REST });
        begun.push({ t: pause, lead });
        return;
      }
      const start = Math.max(t, ready);
      const { word: at, most, late } = resting(a, playing, word);
      const wait = free - start - delay - late; // the word comes so much too early for a clip that is still busy
      if (wait > 0.04 && !over) {
        const pause = before(at, at === word ? t : undefined);
        cuts.push({ at: pause, add: wait });
        // the clip plays on while the voice waits, so what follows the pause comes that much later than its picture
        for (const own of begun) if (own.t > pause) own.lead -= wait;
        delay += wait;
        const others = waits.get(at);
        waits.set(at, { all: (others?.all ?? 0) + wait, most, word: others?.word ?? word, line: others?.line ?? line });
      }
      free = Math.max(free, start + delay) + long;
      playing = word;
      begun.push({ t: start, lead: 0 });
    });
    starts.set(scene, begun);
    for (const [at, { all, most, word, line }] of waits) {
      // where there are only marks and pauses, nobody hears it
      if (all <= most || !words[at].w) continue;
      const [stop, next] = [at, word].map((n) => `"${words[n].w}"`);
      if (most > 1) problems.warn("clip", line, `the voice waits ${all.toFixed(1)} s for the clip before ${stop}`, `say more before ${next}, play less, or add speed: 2`);
      else problems.warn("clip", line, `the voice stops for ${all.toFixed(1)} s in the middle of a sentence, before ${stop}, until the clip is ready`, `move the {play} from before ${next} to where a sentence begins, say more before it, or play less`);
    }
    const more = clip.sound === "on" ? 0 : free - delay + 0.4 - end;
    if (more > 4) problems.warn("clip", scene.line, `the clip goes on for ${more.toFixed(0)} s after the last word`, "say more, end it with to:, or add speed: 2");
    return more;
  };
  /** How long a scene lasts in which nobody speaks: as long as it asks, and as long as reading it takes. */
  const quiet = (scene: Scene) => (scene.clip ? (scene.index ? SWITCH : LEAD_IN) + scene.clip.parts.reduce((n, part) => n + (part.to - part.from) / scene.clip!.speed, 0) + REST + (Number(scene.opts.hold) || 0) : silently(scene).seconds);
  const turn = (end: number, next?: Scene) => (next ? Math.max(end + 0.05, next.spoken[0] - Math.min(0.4, Math.max(0.12, (next.spoken[0] - end) * 0.6))) : end + 0.05);
  let previousEnd = 0;
  scenes.forEach((scene, i) => {
    const next = talking.find((s) => s.index > i);
    const spoken = range.has(scene);
    const after = spoken ? scene.spoken[1] : previousEnd;
    const at = turn(after, next) - 1e-4;
    begin.set(scene, spoken && i > 0 ? turn(previousEnd, scene) : at);
    const hold = Number(scene.opts.hold) || 0;
    // it is what comes after the last word, and all of the time where there is none
    const wanted = spoken && !words[range.get(scene)![0]].w ? hold - (scene.spoken[1] - scene.spoken[0]) : hold;
    if (scene.opts.hold && !(hold >= 0 && hold <= 30)) problems.error("option", scene.line, `hold: ${scene.opts.hold} is not a number of seconds from 0 to 30`);
    if (!spoken) cuts.push({ at: i === 0 ? 0 : at, add: quiet(scene) });
    else {
      const last = scene.items.filter((x) => Number.isFinite(x.cue)).reduce<Item | undefined>((x, y) => (!x || y.cue >= x.cue ? y : x), undefined);
      const short = last ? last.cue + reading(last) - (next ? at : after + TAIL) : 0;
      const clip = scene.clip ? run(scene, scene.clip, i ? begin.get(scene)! + SWITCH : 0, next ? at : after + TAIL) : 0;
      const photos = rest(scene).length ? sinceWhen(scene, begin.get(scene)!) + (rest(scene).length + 1) * GLANCE - (next ? at : after + TAIL) : 0;
      // the whole day at once is a list to be read
      const whole = scene.focus?.findLast(({ item }) => !item)?.t;
      const glance = whole === undefined ? 0 : whole + Math.min(5, 1.2 + 0.4 * scene.items.length) - (next ? at : after + TAIL);
      // whoever has just gone elsewhere has to be seen there
      const gone = Math.max(...moversOf(scene).map(({ move }) => move!.t + GOES + 1.4), scene.choice ? Math.max(scene.choice.picked, scene.choice.views.at(-1)!.t + FLIES) + 1.4 : 0, knownBy(scene)) - (next ? at : after + TAIL);
      // and what is written over the picture, or shown once more
      const written = Math.max(0, ...scene.directions.map((one) => one.t + lasts(one, i ? begin.get(scene)! : 0))) - (next ? at : after + TAIL);
      const add = Math.max(wanted, clip, photos, glance, gone, written, Math.min(2.5, short));
      if (add > 0.05) cuts.push({ at, add });
      stretched.set(scene, cuts.reduce((sum, cut) => sum + (cut.at > after ? cut.add : 0), 0));
      previousEnd = scene.spoken[1];
    }
  });
  const map = (t: number) => cuts.reduce((sum, cut) => sum + (cut.at < t || cut.at === 0 ? cut.add : 0), t);
  // every scene starts exactly on a frame. Its frames are then the same wherever it is in the video, which is what
  // lets `pieces.ts` use them again
  const { fps } = video.settings;
  const frame = (t: number) => Math.ceil(t * fps - 1e-4) / fps;
  scenes.forEach((scene, i) => {
    const t = map(begin.get(scene)!);
    if (i && range.has(scene) && frame(t) > t) cuts.push({ at: begin.get(scene)! - 1e-6, add: frame(t) - t });
  });
  cuts.sort((a, b) => a.at - b.at);

  // 3. in video time
  const begins = new Set([...range.values()].map(([a]) => a));
  let who = "";
  const moved = words.map((w, i): Word => {
    // every scene begins with the narrator, unless it says otherwise
    who = turns.get(i) ?? (begins.has(i) ? "" : who);
    return { ...w, s: map(w.s), e: map(w.e), ...(who && { who }) };
  });
  let silentAt = 0;
  scenes.forEach((scene, i) => {
    if (range.has(scene)) {
      scene.start = i === 0 ? 0 : map(begin.get(scene)!);
      scene.spoken = [map(scene.spoken[0]), map(scene.spoken[1])];
    } else {
      scene.start = i === 0 ? 0 : frame(Math.max(silentAt, scenes[i - 1].start + 0.5));
      scene.spoken = [scene.start, scene.start];
    }
    silentAt = range.has(scene) ? scene.spoken[1] + stretched.get(scene)! + 0.35 : scene.start + quiet(scene);
    if (!scene.clip) return;
    let free = scene.start + (i ? SWITCH : LEAD_IN);
    scene.clip.parts.forEach((part, k) => {
      const own = starts.get(scene)?.[k];
      part.start = frame(Math.max(free, own ? map(own.t) + own.lead : 0));
      free = part.start + (part.to - part.from) / scene.clip!.speed;
    });
  });
  const over = silentAt - 0.35 + TAIL;
  // nor does the film end in the middle of a sound
  const rings = scenes.flatMap(({ sounds }) => sounds.map((sound) => map(sound.t) + lengthOf(sound) + 0.25));
  const duration = frame(Math.max(over, Math.min(over + RING, Math.max(0, ...rings))));
  scenes.forEach((scene, i) => {
    scene.end = scenes[i + 1]?.start ?? duration;
    const floor = scene.start + (scene.there ? 0 : i ? 0.25 : 0.05);
    // a new board has to be seen before anything on it moves
    const seen = scene.kind === "board" && !scene.items.some((item) => item.was) ? scene.start + 0.9 : floor;
    for (const item of scene.items) {
      const quiet = !range.has(scene);
      if (item.span) {
        [item.cue, item.until] = [moment(scene.clip!, item.span[0]), item.span[1] === undefined ? undefined : moment(scene.clip!, item.span[1])];
        if (Number.isNaN(item.cue)) problems.error("item", item.line, `the clip does not play second ${item.span[0]}`, `it plays ${scene.clip!.parts.map(({ from, to }) => `${+from.toFixed(1)}-${+to.toFixed(1)}`).join(", ")}`);
      } else if (quiet && !item.hidden) item.cue = floor + (scene.clip ? (scene.items.indexOf(item) / scene.items.length) * (scene.end - scene.start) * 0.5 : silently(scene).at[scene.items.indexOf(item)]);
      else if (item.cue === -Infinity) item.cue = floor;
      else if (item.cue !== Infinity) item.cue = Math.max(item.n === undefined ? floor : seen, map(item.cue) - AHEAD * (item.n === undefined ? 1 : 0.5)) + (item.n ?? 0) * 2e-4;
      item.heard = map(item.heard);
      item.sides = item.sides && !quiet ? (item.sides.map((t) => Math.max(item.cue, map(t) - AHEAD)) as [number, number]) : undefined;
      if (item.counted !== undefined) item.counted = Math.max(item.cue + 0.8, map(item.counted) - AHEAD);
      // what a board brings along has happened long ago
      for (const act of item.acts) if (act.t > -Infinity) act.t = Math.max(seen, map(act.t) - AHEAD / 2) + (act.n ?? 0) * 2e-4;
    }
    for (const item of scene.items) if (item.deed && Number.isFinite(item.cue)) happen(scene, item, { ...item.deed, t: item.cue, line: item.line });
    for (const { acts } of scene.items) acts.sort((x, y) => x.t - y.t);
    for (const look of [...scene.camera, ...scene.directions]) look.t = Math.max(floor, map(look.t) - AHEAD);
    // {Cook: hop} {freeze Cook}: she hangs in the air
    for (const one of scene.directions) if (one.verb === "freeze" && one.seconds !== 0) one.t = scene.items.flatMap(({ acts }) => acts).findLast(({ t }) => Math.abs(t - one.t) < 0.2)?.t ?? one.t;
    for (const one of scene.directions) if (one.verb === "freeze" && scene.items.some(({ acts }) => acts.some(({ t }) => t === one.t))) one.t += 0.3;
    // where the script says itself what to look at, that is enough
    if (scene.drift?.way === "follow" && !scene.drift.on && !scene.camera.length) scene.camera = tour(scene);
    resume(scene, scenes);
    for (const item of scene.items) endGestures(item, video.dir);
    const last = range.has(scene) ? rest(scene) : [];
    const since = sinceWhen(scene, scene.start);
    last.forEach((item, k) => (item.cue = since + ((scene.end - since) * (k + 1)) / (last.length + 1)));
    if (scene.opts.limit && scene.kind === "stage") {
      // with the sentence that says it, or else when everybody is what they stand for
      const since = Math.max(floor, ...scene.items.flatMap(({ acts }) => acts.filter(({ verb }) => verb === "becomes").map(({ t }) => t)));
      const later = moved.filter(({ w, s }) => w && s > since && s < scene.end);
      const from = later.filter((_, n) => !n || ends(later[n - 1], later[n]));
      const told = from.find((word, n) => says(later.slice(later.indexOf(word), from[n + 1] ? later.indexOf(from[n + 1]) : undefined).map(({ w }) => w).join(" "), scene.opts.limit, 0.3));
      scene.limit = scene.limit !== undefined ? map(scene.limit) - AHEAD : told ? told.s - AHEAD : Math.min(since + 1.6, scene.end - 1.5);
    }
    for (const item of scene.items) if (item.noted !== undefined) item.noted = Math.max(floor, map(item.noted) - AHEAD);
    if (scene.kind === "day") {
      for (const { gap } of scene.items) if (gap?.goes) gap.goes.t = Math.max(floor, map(gap.goes.t) - AHEAD);
      const all = (scene.focus ?? []).map((look) => ({ ...look, t: Math.max(floor, map(look.t) - AHEAD) })).sort((a, b) => a.t - b.t);
      if (!all.length) all.push(...scene.items.filter(({ cue }) => Number.isFinite(cue)).sort((a, b) => a.cue - b.cue).map((item) => ({ item, t: item.cue })));
      // what is only touched on the way to something else does not move the hand
      scene.focus = all.filter(({ t, item, sure }, n) => sure || !all[n + 1] || all[n + 1].item === item || all[n + 1].t - t > 0.45).filter(({ item, over }, n, rest) => !n || rest[n - 1].item !== item || (over && !rest[n - 1].over));
    }
    if (scene.edit) {
      const { edit } = scene;
      const known = range.has(scene) && Number.isFinite(edit.t);
      edit.t = known ? Math.max(floor, map(edit.t) - AHEAD) : Math.max(floor, scene.end - WORKS - 3);
      edit.read = Math.max(edit.t + WORKS * LEAST, known ? map(edit.read) - AHEAD : edit.t + WORKS);
    }
    if (scene.change) {
      const { change } = scene;
      const plan = changeInSilence(scene);
      const at = (t: number, silent: number) => (range.has(scene) ? Math.max(floor, map(t) - AHEAD) : scene.start + silent);
      [change.told, change.t] = [at(change.told, plan.told), Math.max(floor + 0.8, at(change.t, plan.t))];
      change.heard = change.heard?.map((t) => map(t) - AHEAD);
      moversOf(scene).forEach(({ move }, n) => ([move!.lit, move!.t] = [move!.lit, move!.t].map((t) => at(t, plan.goes + n * 0.6))));
      for (const { move } of scene.items) if (move!.from === move!.to) move!.lit = range.has(scene) ? map(move!.lit) - AHEAD : NaN;
      change.shown = Math.min(...moversOf(scene).map(({ move }) => move!.t), scene.end - 0.5);
    }
    if (scene.choice) {
      const { choice } = scene;
      const plan = choiceInSilence(scene);
      if (!range.has(scene)) choice.views = plan.views.map((t, at) => ({ t, at }));
      const at = (t: number) => (range.has(scene) ? Math.max(floor + 0.4, map(t) - AHEAD) : scene.start + t);
      for (const look of [...choice.views, ...choice.named]) look.t = at(look.t);
      choice.picked = at(range.has(scene) ? choice.picked : plan.picked);
    }
    if (scene.know) {
      if (!range.has(scene)) answerInSilence(scene, scene.start + knowInSilence(scene).asked);
      settleKnown(scene, (t) => (range.has(scene) && !Number.isNaN(t) ? Math.max(floor, map(t) - AHEAD) : t));
    }
    if (scene.kind === "question") scene.answer = scene.answer === undefined ? Math.max(scene.start + 1, scene.end - 1.8) : map(scene.answer) - AHEAD;
    for (const pin of [...scene.pins, ...(scene.dial?.stops ?? [])]) pin.t = Math.max(floor, map(pin.t) - AHEAD);
    // what can be compared on the page: when it has come to rest
    const { change: rule, choice: offers } = scene;
    const still = rule ? [rule.t - 0.65, Math.max(rule.t + TURNS, ...moversOf(scene).map(({ move }) => move!.t + GOES)) + 0.3] : (offers?.cases.concat({ icon: "", label: "" }).map((_, k) => offers.views.find(({ at }) => at === k)!.t + FLIES - 0.4) ?? []);
    if (scene.dial?.stops.length === still.length) for (const [k, stop] of scene.dial.stops.entries()) if (Number.isNaN(stop.t)) stop.t = still[k];
    setDial(scene, floor);
    for (const link of scene.links) link.t = link.t < 0 ? scene.start : map(link.t);
    // the picture as it is there: nothing that comes with the next word has begun
    if (scene.poster !== undefined) scene.poster = Math.max(scene.index || scene.entry ? scene.start + SWITCH : 0, Math.min(map(scene.poster) - AHEAD - 0.05, scene.end - 0.1));
    for (const sound of scene.sounds) sound.t = sound.t === -Infinity ? scene.start : map(sound.t);
    for (const one of scene.yours ?? []) {
      const t = map(one.t);
      const [before, next] = [moved.findLast(({ w, s }) => w && s < t - 0.01 && s >= scene.start), moved.find(({ w, s }) => w && s > t + 0.05 && s < scene.end)];
      one.end = (next?.s ?? scene.end + 0.1) - 0.15;
      // it begins where the script has it, even if something else goes on in the same silence before
      one.t = Math.max((before?.e ?? scene.start + SWITCH) + 0.3, Math.min(t, one.end - 2));
    }
    // where the script asks for a silence, there is something to look at or to listen to
    const heard = range.has(scene) ? moved.filter(({ w, s }) => w && s >= scene.start && s < scene.end) : [];
    const gaps = heard.map(({ e }, n) => [e, heard[n + 1]?.s ?? scene.spoken[1]]);
    if (heard.length) gaps.unshift([scene.spoken[0], heard[0].s]);
    scene.rests = gaps.flatMap(([from, to]) => (to - from > 1 ? [{ t: from, long: to - from }] : []));
    const turn = moved.filter(({ who, s }, n) => who !== moved[n - 1]?.who && s >= scene.start && s < scene.end);
    scene.turns = turn.map(({ s }) => s);
    if (scene.drift?.way === "cuts") {
      const face = (who?: string) => scene.items.find(({ label }) => who && label.toLowerCase() === who.toLowerCase());
      scene.camera = cutsOf(scene, turn.flatMap(({ who, s }) => (face(who) ? [{ item: face(who)!, t: s }] : [])));
    }
  });
  for (const scene of scenes) scene.after = /^(?:list|steps|recap|stat|compare|map)$/.test(scene.kind) && range.has(scene) ? afterAll(scene, moved) : undefined;
  settleAir(scenes);
  settleLater(scenes, moved.filter(({ w }) => w));
  remember(video, moved.filter(({ w }) => w), AHEAD);
  const chars = video.width >= video.height ? (video.width === video.height ? 32 : 44) : 24;
  const said = captions(moved, new Set([...begins, ...turns.keys()]), chars);
  for (const scene of scenes) if (scene.kind === "words" && range.has(scene)) {
    const [a, b] = range.get(scene)!;
    // a number is worth a mark of its own where the script marks nothing
    const none = !words.slice(a, b + 1).some((_, n) => strong.has(a + n));
    const own = moved.slice(a, b + 1);
    const breaks = own.flatMap(({ w, e }, n) => (/[:;—–]["”’)]*$/.test(w) || own[n + 1]?.s - e > 0.55 ? [n + 1] : []));
    const verses = captions(own, new Set([...breaks, ...[...turns.keys()].map((n) => n - a)]), video.width > video.height ? 34 : 26, (n) => strong.has(a + n) && strong.has(a + n + 1));
    scene.verses = verses.map((verse, n) => ({ t: n ? verse.start : scene.start, words: verse.words.map((word) => ({ w: word.w, t: word.s, strong: none ? /\d/.test(word.w) : strong.has(moved.indexOf(word)) })) }));
  }
  for (const { clip, lettered } of scenes) if (clip) said.push(...quoted(clip, chars, problems, lettered));
  for (const { links } of scenes) for (const link of links) if (link.word !== undefined) link.word -= moved.slice(0, link.word).filter(({ w }) => !w).length;
  return { duration, cuts, words: moved.filter(({ w }) => w), captions: said.sort((a, b) => a.start - b.start) };
}

/** Captions for what is said in a clip. Nobody knows when each word is said, so none is highlighted. */
function quoted(clip: Clip, chars: number, problems: Problems, names?: string): Caption[] {
  return clip.quotes.flatMap(({ from, to, text, line }) => {
    const [start, end] = [moment(clip, from), moment(clip, to)];
    if (!(end > start)) {
      problems.error("item", line, `the clip does not play seconds ${from} to ${to}`, `it plays ${clip.parts.map((part) => `${+part.from.toFixed(1)}-${+part.to.toFixed(1)}`).join(", ")}`);
      return [];
    }
    let at = start;
    const pace = (end - start) / (text.length + 1);
    const lines = captions(initials(text.split(/\s+/).map((w) => ({ w, s: at, e: (at += pace * (w.length + 1)) })), names), new Set([0]), chars);
    return lines.map(({ words }, i) => ({ words: words.map(({ w }) => ({ w, s: Infinity, e: Infinity })), start: words[0].s, end: lines[i + 1]?.words[0].s ?? end }));
  });
}

/** Gives items without a time (NaN) an even share of the time between their neighbours. */
function spread(items: Item[], start: number, end: number): void {
  for (let i = 0; i < items.length; i++) {
    if (!Number.isNaN(items[i].cue)) continue;
    let j = i;
    while (j < items.length && Number.isNaN(items[j].cue)) j++;
    const before = items.slice(0, i).map((x) => x.cue).filter(Number.isFinite);
    const from = before.length ? Math.max(...before) : start - (end - start) * 0.05;
    const to = j < items.length && Number.isFinite(items[j].cue) ? items[j].cue : end;
    for (let k = i; k < j; k++) items[k].cue = from + ((Math.max(to, from) - from) * (k - i + 1)) / (j - i + 1);
    i = j;
  }
}

/** When the sentence begins that follows the last point. */
function afterAll({ items, end }: Scene, words: Word[]): number | undefined {
  const last = Math.max(...items.flatMap(({ cue, sides }) => [cue, ...(sides ?? [])]).filter(Number.isFinite)) + AHEAD;
  const later = words.filter(({ w, s }) => w && s >= last - 1e-3 && s < end);
  const next = later.find((_, n) => n > 0 && ends(later[n - 1], later[n]));
  return next && next.s - AHEAD;
}

/** In a row of two sides, each comes with its own words; the other way round, too: "1.2 seconds, where it was 3". */
function bothSides({ items, kind }: Scene, words: Word[], a: number, b: number): void {
  const apart = kind === "map" ? 0.5 : 0.22;
  items.forEach((item, i) => {
    const next = items.slice(i + 1).find(({ cue }) => cue > item.cue);
    const cue = words.findLastIndex(({ s }) => s <= item.cue + 1e-3);
    // a row that nobody speaks of may come a moment before the first word
    const from = Math.max(a, words.findLastIndex((_, k) => k > a && k <= cue && ends(words[k - 1], words[k])));
    const to = next ? words.findLastIndex(({ s }) => s < next.cue - 1e-3) : b;
    if (cue < 0 || to < from || !words[a].w) return;
    const heard = listen(words, from, to);
    const texts = [item.left?.label ?? item.label, item.right?.label ?? ""];
    const [one, other] = texts.map((text, side) => {
      const found = answers(text, heard, texts[1 - side]).reduce<{ word: number; score: number } | undefined>((x, y) => (!x || y.score > x.score + 0.01 ? y : x), undefined);
      return found && found.score >= 0.5 ? words[found.word].s : NaN;
    });
    const first = Number.isNaN(one) ? (Number.isNaN(other) || other > item.cue + 0.6 ? item.cue : other + apart) : one;
    item.sides = [first, Number.isNaN(other) ? Math.max(item.cue, first) + apart : Math.abs(other - first) < apart ? first + apart : other];
  });
}

/** When the pencil comes and when the sentence is read again, where no mark says so: after the evidence, and with the sentence as it is right. */
function whenCorrected({ items, line }: Scene, edit: Edit, words: Word[], a: number, b: number, problems: Problems): void {
  const last = Math.max(words[a].s, ...items.map(({ cue }) => cue).filter(Number.isFinite));
  const starts = words.flatMap((_, i) => (i >= a && i <= b && (i === a || ends(words[i - 1], words[i])) ? [i] : []));
  // the sentence in which the last of the evidence comes is over
  const over = starts.find((i) => words[i].s > last + 0.01) ?? b + 1;
  const free = words[over - 1].e;
  if (Number.isNaN(edit.read)) {
    const said = starts.find((i, n) => i >= over && words[i].s > (edit.t || 0) && says(words.slice(i, starts[n + 1] ?? b + 1).map(({ w }) => w).join(" "), `${edit.before} ${edit.now} ${edit.tail}`, 0.75));
    if (said === undefined) problems.warn("unsaid", line, `the voice never says how it is right: "${sentence(edit, true)}"`, "end the narration with {edit} {corrected}");
    else edit.read = words[said].s;
  }
  if (Number.isNaN(edit.t)) edit.t = Number.isNaN(edit.read) ? free : Math.max(free, edit.read - WORKS);
  if (Number.isNaN(edit.read)) edit.read = edit.t + WORKS;
  if (edit.t < last - 0.05) problems.warn("order", line, `the pencil corrects the sentence at ${clock(edit.t)}, and "${items.reduce((x, y) => (y.cue > x.cue ? y : x)).label}" is only there at ${clock(last)}`, "tell what speaks against it first, then {edit}");
}

/** The papers of a receipt come one after the other: whatever sounds like the next one is not meant before the voice has said how many there
 *  were on this one. "The replies at closing time. None. At closing, ..." */
function matchSlips(items: Item[], words: Word[], from: number, to: number, code: string[], fixed: Map<Item, number>): ReturnType<typeof matchItems> {
  const { at, crossed } = matchItems(items, words, from, to, code, fixed);
  let since = from;
  for (const [i, slip] of items.entries()) if (!slip.slip) {
    const rest = items.slice(i);
    if (since > from && !fixed.has(slip)) {
      const later = matchItems(rest, words, since, to, code, new Map([...fixed].filter(([item, word]) => rest.includes(item) && word >= since))).at;
      const mine = rest.filter((item) => item === slip || item.slip === slip);
      // what is only said before stays where it was
      if (mine.some((item) => later.get(item) !== undefined)) for (const item of mine) if (!fixed.has(item)) at.set(item, later.get(item));
    }
    const name = fixed.get(slip) ?? at.get(slip);
    if (slip.value === undefined || name === undefined) continue;
    const begins = words.findLastIndex((_, k) => k <= name && (k === from || (k > from && ends(words[k - 1], words[k]))));
    const said = countSaid(slip.value, words, Math.max(since, begins), to, name);
    if (said !== undefined) since = Math.min(to, Math.max(since, name + 1, said + 1));
  }
  return { at, crossed };
}

/** Words that lead on: a caption does not end with one. */
const LEADS = new Set("a an the of to at in on for and or but with by from as into its his her their your our my this that these those is are was were be has have had will can could would should may might must not no who which when where while if because so than".split(" "));
/** A caption likes to start with one of these. */
const STARTS = new Set("and or but so because if when where while which who that to at in on for with by from into before after until".split(" "));

/** Splits the words into caption lines of at most `chars` letters, at sentences first, then at phrases; if possible not after a word
 *  that is a `whole` with the next one. */
export function captions(words: Word[], starts: Set<number>, chars: number, whole = (_n: number): boolean => false): Caption[] {
  const sentences: Word[][] = [];
  words.forEach((word, i) => {
    if (!word.w) return;
    const last = sentences.at(-1);
    if (!last || starts.has(i) || ends(words[i - 1], words[i]) || word.s - words[i - 1].e > 0.9) sentences.push([word]);
    else last.push(word);
  });
  const size = (line: Word[]) => line.reduce((n, w) => n + w.w.length + 1, -1);
  // "Why?" alone would only flash by
  const merged: Word[][] = [];
  for (const sentence of sentences) {
    const last = merged.at(-1);
    if (last && !starts.has(words.indexOf(sentence[0])) && Math.min(size(last), size(sentence)) <= 13 && size(last) + size(sentence) < chars && sentence[0].s - last.at(-1)!.e < 0.7) last.push(...sentence);
    else merged.push([...sentence]);
  }
  const lines = merged.flatMap((sentence) => {
    const n = sentence.length;
    const count = Math.ceil(size(sentence) / chars);
    if (count <= 1) return [sentence];
    const ideal = size(sentence) / count;
    const best = [0, ...Array<number>(n).fill(Infinity)];
    const from = Array<number>(n + 1).fill(0);
    for (let j = 1; j <= n; j++) {
      for (let i = j - 1; i >= 0; i--) {
        const length = size(sentence.slice(i, j));
        if (length > chars && j - i > 1) break;
        const [last, next] = [sentence[j - 1].w.toLowerCase(), sentence[j]?.w.toLowerCase() ?? ""];
        // "Cape Kennedy" and "July 24" stay together
        const name = /^\p{Lu}[\p{L}\p{M}.'’-]*$/u.test(sentence[j - 1].w) && /^[\p{Lu}\d]/u.test(sentence[j]?.w ?? "");
        const turn = j === n ? 0 : (name || whole(words.indexOf(sentence[j - 1])) ? 200 : 0) + (/[,;:–—]$/.test(last) ? -140 : STARTS.has(next) ? -50 : 0) + (LEADS.has(last) ? 220 : 0) + (/^\d/.test(last) ? 90 : 0);
        const cost = best[i] + (length - ideal) ** 2 + 60 + turn;
        if (cost < best[j]) [best[j], from[j]] = [cost, i];
      }
    }
    const parts: Word[][] = [];
    for (let j = n; j > 0; j = from[j]) parts.unshift(sentence.slice(from[j], j));
    return parts;
  });
  return lines.map((line, i) => {
    const next = lines[i + 1]?.[0].s ?? Infinity;
    const end = line.at(-1)!.e;
    // a short gap keeps the line, so that captions change instead of blinking
    return { words: line, start: line[0].s - 0.06, end: next - end < 0.75 ? next - 0.06 : end + 0.35 };
  });
}
