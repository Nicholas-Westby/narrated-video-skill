// Where viewers would ask or object now, and the film gets to it later: {later: SQL Server | moving from CSV to SQL Server} writes at that word, on a
// slip at the upper edge, when that will be. {aside: Excel can read it, too} is a slip without a time, for what a few words settle at once. This file
// reads such marks and finds what they lead to; overlay.ts draws the slip, and on the page it can be clicked.
import { finds } from "./loose.ts";
import { ends, touched } from "./match.ts";
import { minutes } from "./numbers.ts";
import type { Problems } from "./problems.ts";
import type { Plan } from "./timeline.ts";
import type { Direction, Item, Mark, Scene, Video, Word } from "./types.ts";

/** Seconds: an answer that comes sooner needs no slip, two slips are never closer together, and a shorter film needs none at all. */
const [SOON, APART, SHORT] = [20, 40, 70];
/** What can be read while somebody speaks. */
const LETTERS = 52;

/** The letters and digits of a text, word by word. */
const plain = (text: string): string[] => text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
/** Where these words follow each other in a text; -1 if they do not. */
const placeOf = (part: string[], all: string[]): number => (part.length ? all.findIndex((_, i) => part.every((word, n) => all[i + n] === word)) : -1);
/** What is said in a scene, without its marks. */
const saidIn = ({ prose }: Scene) => plain(prose.join(" ").replace(/\{[^{}]*\}/g, " ").replace(/\]\([^)]*\)/g, " "));

/** Reads such a mark. */
export function slipIn(mark: string): Omit<Direction, "t"> | { wrong: string; fix: string } | undefined {
  const [, ahead, , what] = finds(/^(?:(later|(?:answer(?:ed)?|comes?|coming|see|more)\s+(?:later|up)|ahead|anticipat(?:e|ion)|spoiler)|(aside|by the way|btw|fyi))\b\s*:?\s*(.*)$/i, mark);
  if (what === undefined) return undefined;
  const [first = "", ...more] = what.split(/\s*\|\s*/).map((part) => part.trim());
  if (!ahead) return first ? { verb: "later", items: [], says: [[first, ...more].filter(Boolean).join(": "), ""], leads: {} } : { wrong: "what does it say?", fix: "{aside: Excel can read it, too}: up to 8 words that settle it" };
  return first ? { verb: "later", items: [], says: [more.join(" "), ""], leads: { to: first } } : { wrong: "what comes later?", fix: "{later: TITLE OF A LATER SCENE | what one learns there}" };
}

/** Finds the scene that each slip leads to: one that is called so, or else one that says it. */
export function leadOn(scenes: Scene[], marks: Mark[], problems: Problems): void {
  for (const { scene: index, direction, line } of marks) if (direction?.leads) {
    const { leads, says } = direction;
    leads.line = line;
    if (!leads.to) continue;
    const asked = plain(leads.to);
    const called = ({ title, sub }: Scene) => placeOf(asked, plain(`${title} ${sub}`)) >= 0;
    const find = (among: Scene[]) => among.find(({ title }) => plain(title).join(" ") === asked.join(" ")) ?? among.find(called) ?? among.find((scene) => placeOf(asked, saidIn(scene)) >= 0);
    const scene = find(scenes.slice(index + 1));
    if (scene) {
      [leads.scene, leads.said] = [scene.index, !called(scene)];
      says![0] ||= leads.said ? leads.to : scene.title;
      continue;
    }
    const names = [...new Set(scenes.slice(index + 1).map(({ title }) => title).filter(Boolean))].slice(0, 8).map((title) => `"${title}"`);
    problems.error("mark", line, `{later: ${leads.to}}: ${find(scenes.slice(0, index + 1)) ? "that comes before this, or in this scene" : "no later scene is called that, and none says it"}`, names.length ? `a title, or words that are said there: ${names.join(", ")}` : "take it out: this is the last scene");
  }
}

/** When each of them comes, once all times are known: with its scene, or with the sentence that says it. */
export function settleLater(scenes: Scene[], words: Word[]): void {
  for (const { directions } of scenes) for (const { leads, says } of directions) if (leads?.scene !== undefined) {
    const { start, end } = scenes[leads.scene];
    const own = leads.said ? words.filter(({ s }) => s >= start - 1e-3 && s < end) : [];
    const heard = own.flatMap(({ w }, n) => plain(w).map((word) => ({ word, n })));
    const at = heard[placeOf(plain(leads.to!), heard.map(({ word }) => word))]?.n ?? 0;
    const first = own.findLastIndex((_, n) => n <= at && (!n || ends(own[n - 1], own[n])));
    leads.t = first > 0 ? Math.max(start, own[first].s - 0.3) : start;
    says![1] = minutes(leads.t);
  }
}

/** All slips of a film, in the order in which they come. */
export const slipsOf = ({ scenes }: Pick<Video, "scenes">): (Direction & { scene: Scene; leads: NonNullable<Direction["leads"]> })[] => scenes.flatMap((scene) => scene.directions.flatMap((one) => (one.leads ? [{ ...one, leads: one.leads, scene }] : [])));

/** Only what somebody would wait for is worth a look away from the film, and only now and then. */
export function lintLater(video: Video, problems: Problems, leeway = 1): void {
  let before = -Infinity;
  for (const { t, says, leads } of slipsOf(video)) {
    const warn = (message: string, fix: string) => problems.warn("later", leads.line!, message, fix);
    const wait = (leads.t ?? Infinity) - t;
    if (wait * leeway < SOON) warn(`"${says![0]}" comes ${Math.round(wait)} s later anyway`, "take the slip out: it is for those who would wait longer");
    else if ((t - before) * leeway < APART) warn(`a slip ${Math.round(t - before)} s after the one before: they take the eyes from the film`, "keep the one that more viewers would ask for; one in a minute is plenty");
    else if (says![0].length > LETTERS) warn(`"${says![0].slice(0, 30)}..." is too long to be read in passing`, "up to 8 words: what one learns there");
    before = t;
  }
}

/** Words of a title that say nothing about its subject. */
const ASKS = /\b(?:who|whose|whom|what|when|where|why|how|which|does|there|here|about|more|most|just|only|really|every|each|both|next|first|last|one|two|three|things?|same|other|play|try|left|right|times?|ways?|parts?|says?|keeps?|makes?|made|new|old|good|better|best|uses?|done|starts?|ends?|works?|numbers?|places?)\b/gi;
/** For the writer of a longer film that announces nothing: what might be asked for before it comes, and where its name is heard first. */
export function mightAsk(video: Video, { words, duration }: Plan): string {
  if (duration < SHORT || slipsOf(video).length) return "";
  const { scenes } = video;
  const late = scenes.filter(({ title, start, kind }, i) => title && start > APART && kind !== "recap" && scenes.findIndex((other) => other.title === title) === i).map(({ title, start }) => {
    const label = title.replace(ASKS, " ").trim();
    const early = label && touched([{ label } as Item], words, 0, words.findLastIndex(({ s }) => s < start - SOON * 1.5), () => false);
    return { title, start, early: early ? words[early.word].s : undefined };
  });
  const named = late.filter(({ early }) => early !== undefined);
  const all = (named.length ? named : late).slice(0, 3).map(({ title, start, early }) => `"${title}" (${minutes(start)}${early === undefined ? "" : `, named at ${minutes(early)}`})`);
  return all.length ? `later  somebody may ask for this before it comes: ${all.join(", ")}. {later: ${(named[0] ?? late[0]).title}} at that word tells them when (nv help later)` : "";
}
