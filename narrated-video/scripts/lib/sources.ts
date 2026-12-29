// Where the facts of a film come from. `[^report]` behind a sentence names a source, a line `[^report]: report.txt | Support report` says what that
// is, and `[^?]` marks what nobody has written down: it was worked out, so the voice has to say "probably". None of this is ever spoken.
import { existsSync, readFileSync, statSync } from "node:fs";
import { basename, resolve } from "node:path";
import { numbersIn, stands } from "./facts.ts";
import { absent } from "./paths.ts";
import type { Place } from "./parts.ts";
import type { Problems } from "./problems.ts";
import type { Cite, Scene, Source, Video } from "./types.ts";

/** A mark, with the space that may stand before it. */
const MARK = /\s*\[\^(\?|[\w-][\w.-]*)\]/g;
/** What a mark is until its place among the words is known: one sign each, which is no letter to any rule. */
export const SIGNS = "\\ue100-\\uf8ff";
const SIGN = new RegExp(`[${SIGNS}]`, "g");

/** Takes the marks out of a script, line by line, and gives them to the scenes. */
export class Marks {
  private all: { id: string; line: number }[] = [];

  hide(text: string, line: number): string {
    return text.replace(MARK, (_, id: string) => String.fromCharCode(0xe100 + this.all.push({ id, line }) - 1));
  }

  /** The text without them. `before`: how many letters of the narration there are before this text, or -1 for what is not narration. */
  give(scene: Scene, text: string, before = -1): string {
    let at = 0;
    return text.replace(SIGN, (sign, i: number) => {
      at = before < 0 ? -1 : before + lettersIn(text.slice(0, i));
      const { id, line } = this.all[sign.charCodeAt(0) - 0xe100];
      if (!scene.cites.some((x) => x.id === id && x.after === at)) scene.cites.push({ id, line, after: at });
      return "";
    });
  }
}

/** Narration without its marks and the addresses in it. */
export const unmarked = (text: string) => text.replace(/\{[^{}]*\}/g, " ").replace(/\[([^\]]*)\]\((?:[^()]|\([^()]*\))*\)/g, "$1");
/** How many letters and digits are spoken. However a voice counts its words, there are as many of these. */
export const lettersIn = (text: string): number => unmarked(text).replace(/[^\p{L}\p{N}]+/gu, "").length;

/** `https://... | Title | "what it says"`, with a file or with words in place of the address, or [Title](https://...). */
export function readSource(id: string, text: string, line: number, dir: string, problems: Problems): Source {
  const linked = /^\[([^\]]+)\]\((\S+)\)\s*(?:\|(.*))?$/.exec(text);
  const [from = "", title = "", ...rest] = linked ? [linked[2], linked[1], linked[3] ?? ""].map((x) => x.trim()) : text.split(/\s*\|\s*/).map((x) => x.trim());
  const to = SITE.test(from) && !existsSync(resolve(dir, from)) ? `https://${from}` : from;
  const kind = kindOf(to, dir);
  // what is quoted may stand at the second place, too
  const quoted = /^["“](.*)["”]$/;
  const quote = [title, ...rest].map((x) => quoted.exec(x)?.[1]).find(Boolean) ?? "";
  if (kind === "words" && /^https?:/i.test(to)) problems.error("source", line, `[^${id}]: ${to} is no web address`, "copy it from the browser, whole and without spaces");
  if (kind === "file" && !existsSync(resolve(dir, pathOf(to)))) problems.error("source", line, `[^${id}]: ${absent(dir, pathOf(to))}`, "give a file next to the script, an address, or words such as: Ana Meyer, 12 May 2026");
  return { id, kind, to, title: (quoted.test(title) ? "" : title) || (kind === "web" ? to.replace(/^https?:\/\/(?:www\.)?/, "").replace(/[?#].*$/, "").replace(/\/$/, "") : kind === "file" ? basename(pathOf(to)) : to), quote, line };
}
const pathOf = (to: string) => to.replace(/:\d+(?:-\d+)?$/, "");
/** The beginning of a web address that somebody has typed without https. */
const SITE = /^(?:www\.[^\s|/]+|[^\s|/]+\.(?:com|org|net|gov|edu|info|io|dev))(?:\/[^\s|]*)?$/i;
/** Files that a fact may be from. Others have to be there, or to name a line: "Node.js" is no file. */
const FILE = /^[^\s|]+\.(?:md|txt|csv|tsv|jsonl?|ya?ml|toml|xml|html?|pdf|log|sql|docx?|xlsx?|pptx?|srt|vtt|tsx?|py|rs|java|cs|rb|php|sh|cpp|swift|kt)$|^[^\s|]*\/[^\s|]*\.\w{1,5}$|^[^\s|]+\.\w{1,5}:\d+(?:-\d+)?$/i;
function kindOf(to: string, dir: string): Source["kind"] {
  if (/^https?:/i.test(to)) return URL.canParse(to) ? "web" : "words";
  return FILE.test(to) || statSync(resolve(dir, pathOf(to)), { throwIfNoEntry: false })?.isFile() ? "file" : "words";
}

/** Finds the source of every mark, and that of `source:` lines and of `facts:`. */
export function settleSources(scenes: Scene[], sources: Source[], facts: string[], problems: Problems): void {
  for (const [i, { id, line }] of sources.entries()) if (sources.findIndex((x) => x.id === id) < i) problems.error("source", line, `[^${id}] is there twice`, "give one of them another name");
  for (const name of facts) if (!sources.some(({ to }) => pathOf(to) === name)) sources.push({ id: name, kind: "file", to: name, title: basename(name), quote: "", line: 1 });
  for (const scene of scenes) {
    const { source } = scene.opts;
    if (source) {
      const named = source.split(/\s*,\s*/).map((name) => sources.find(({ id }) => id === name.replace(/^\[\^(.*)\]$/, "$1")));
      const all = named.every((x) => x) ? (named as Source[]) : [sources.find(({ title }) => title === source) ?? { id: source, kind: /^https?:/i.test(source) && URL.canParse(source) ? "web" : "words", to: source, title: source, quote: "", line: scene.line } as Source];
      for (const one of all) {
        if (!sources.includes(one)) sources.push(one);
        scene.cites.push({ id: one.id, line: scene.line, after: -1 });
      }
      scene.opts.source = all.map(({ title }) => title).join("; ");
    }
    for (const { id, line } of scene.cites) if (id !== "?" && !sources.some((x) => x.id === id)) {
      problems.error("source", line, `[^${id}] is explained nowhere`, `on a line of its own, at the end: [^${id}]: https://... | Its title. Or a file, or words: who said it, and when`);
      sources.push({ id, kind: "words", to: id, title: id, quote: "", line });
    }
  }
}

const CODE = /\.(?:[cm]?[jt]sx?|py|rb|go|rs|java|kt|swift|c|cc|cpp|h|cs|php|sh|ps1|sql|r|ipynb)$/i;
/** What a source says, as far as anybody here can read it. */
export function textOf({ kind, to, quote }: Source, dir: string): string {
  // what a program finds out does not stand in it
  if (kind !== "file" || CODE.test(pathOf(to))) return quote;
  try {
    const text = readFileSync(resolve(dir, pathOf(to)), "utf8");
    return text.includes("\0") || text.startsWith("%PDF-") ? quote : text;
  } catch {
    return quote;
  }
}

export interface Sentence { text: string; from: number; to: number }
/** The sentences of a scene, each with the letters before it and up to its end. */
export function sentencesOf(scene: Scene): Sentence[] {
  let at = 0;
  return scene.prose.flatMap((text) => unmarked(text).replace(/\s+/g, " ").trim().split(/(?<=[.!?…]["”’)]*) (?=["“‘(]*[\p{Lu}\p{N}])/u)).filter((text) => /[\p{L}\p{N}]/u.test(text)).map((text) => ({ text, from: at, to: (at += lettersIn(text)) }));
}
/** What is named behind a sentence or in it, and what covers the whole scene. */
export const citesOf = ({ cites }: Scene, { from, to }: Sentence): Cite[] => cites.filter(({ after }) => after < 0 || (after > from && after <= to));

/** Words that say: nobody has told us, but it looks like it. */
const GUESS = /\b(?:probably|likely|presumably|perhaps|maybe|possibly|apparently|seem(?:s|ed)?|appears? to|suggests?|might|may|could|must have|(?:my|our|a good|the best) guess|(?:I|we) (?:think|guess|suspect|believe|assume|expect)|as far as (?:I|we) (?:know|can tell)|looks? (?:like|as if)|chances are)\b/i;
/** A month is no doubt. */
const guessed = (text: string) => GUESS.test(text.replace(/\bMay\b/g, ""));
/** Words that make a sentence something that one could look up. */
const CLAIM = /%|\bper ?cent\b|\b(?:twice|half|double|triple) (?:as|the|of)\b|\btimes (?:as|more|less|\p{L}+er)\b|\bthe (?:\w+ )?(?:most|least|first|only|(?!rest|best|test|west|nest|guest|interest|request)\w{3,}est) \w+ (?:\w+ )?(?:in|of|ever|since|that|to)\b|\b(?:most|the majority of) (?!of (?:it|this|that|us|you)\b)\w+|\b(?:stud(?:y|ies)|researchers?|scientists?|experts?|surveys?|according to|on average|invented|discovered|founded)\b/iu;
/** What is made up, asked for or pointed at is no claim. */
const NO_CLAIM = /\?["”’)]*$|^["“‘(]*(?:imagine|suppose|say|let|let's|picture|think|take|try|look|watch|see|open|click|press|type|write|choose|here|now|meet|if)\b/i;
const large = ({ values, times, spelled }: ReturnType<typeof numbersIn>[number]) => times.length > 0 || (spelled ? values[0] > 12 : values[0] > 3);

/** Whether a sentence states something that somebody could look up. "Sixty each." belongs to the one before it. `given`: numbers whose source is known. */
export const claims = (text: string, given: number[] = []): boolean => text.split(/\s+/).length > 3 && !NO_CLAIM.test(text) && (CLAIM.test(text) || numbersIn(text).some((x) => large(x) && !x.values.some((value) => given.some((y) => stands(value, y)))));

const short = (text: string) => `"${text.length > 60 ? `${text.slice(0, 58).replace(/\s\S*$/, "")}…` : text.replace(/[.!]+$/, "")}"`;

/** Asks where facts come from: once for the whole film, for each question costs the author a line. */
export function lintSources({ scenes: film, sources, settings, aside }: Video, problems: Problems): void {
  const scenes = [...film, ...aside.sections.map(({ scene }) => scene)];
  const open: { text: string; line: number }[] = [];
  // what has a source once need not name it each time
  const given = scenes.flatMap((scene) => {
    const all = scene.cites.some(({ id, after }) => id !== "?" && after < 0);
    return [...(all ? scene.items.flatMap(({ label, detail }) => [label, detail]) : []), ...sentencesOf(scene).filter((sentence) => citesOf(scene, sentence).some(({ id }) => id !== "?")).map(({ text }) => text)];
  }).flatMap((text) => numbersIn(text).flatMap(({ values }) => values));
  let story = false;
  for (const scene of scenes) {
    const made = /^(?:metaphor|none)$/.test(scene.opts.world ?? "") || /\b(?:example|made[- ]up|invented)\b/i.test(`${scene.title} ${scene.sub}`);
    for (const sentence of sentencesOf(scene)) {
      const { text } = sentence;
      const cites = citesOf(scene, sentence);
      if (cites.some(({ id, after }) => id === "?" && after >= 0) && !guessed(text)) problems.warn("hedge", cites.find(({ id }) => id === "?")!.line, `${short(text)} was worked out, and is said as if it were known`, 'say so: "probably", "it seems", "may"; or name a source');
      // what follows on "imagine" belongs to it, up to the end of its scene
      story = /^["“]*(?:imagine|suppose|picture|say)\b/i.test(text) || (story && sentence.from > 0);
      if (!made && !story && !cites.length && !guessed(text) && claims(text, given)) open.push({ text, line: scene.line });
    }
  }
  // the one that there is may stand for everything
  if (open.length && sources.length !== 1 && settings.type !== "tutorial") problems.warn("source", open[0].line, `${open.length} ${open.length > 1 ? "facts have" : "fact has"} no source: ${open.slice(0, 3).map(({ text, line }, i) => `${short(text)}${i && line !== open[0].line ? ` (line ${line})` : ""}`).join(", ")}${open.length > 3 ? ", ..." : ""}`, sources.length ? '[^name] behind the sentence, or source: name under the title of its scene. Only your conclusion? Then the voice says "probably"' : 'at the end, a line for what they are from: [^name]: https://... | Title (or a file, or words: "Invented for this film"). With several, [^name] behind each sentence, too. Only your conclusion? Then the voice says "probably"');
  const used = new Set(scenes.flatMap(({ cites }) => cites.map(({ id }) => id)));
  if (sources.length > 1) for (const { id, line, to } of sources) if (!used.has(id) && !settings.facts.includes(to)) problems.warn("source", line, `nothing is from [^${id}]`, `put [^${id}] behind the sentences that are, or take the line out`);
}

/** The line of a file that a sentence is from: most of its numbers and of its longer words are there. 0 if none stands out. */
export function lineOf(text: string, sentence: string): number {
  const numbers = numbersIn(sentence).flatMap(({ values }) => values);
  const words = [...new Set(sentence.toLowerCase().match(/\p{L}{5,}/gu))];
  const scores = text.split(/\r?\n/).map((line) => {
    const there = numbersIn(line).flatMap(({ values }) => values);
    const low = line.toLowerCase();
    return numbers.filter((x) => there.some((y) => stands(x, y))).length * 2 + words.filter((word) => low.includes(word.slice(0, 6))).length;
  });
  const best = Math.max(0, ...scores);
  return best >= 3 || (best === 2 && scores.filter((x) => x === best).length === 1) ? scores.indexOf(best) + 1 : 0;
}

export interface Listed { n: number; source: Source; quotes: string[]; /** Lines of the file. */ lines: number[]; uses: Place[] }
/** The sources of all films of a page and of what stands beside them, by number, in the order in which they are needed; and what has been worked out.
 *  `place`: where a letter of a scene or of a section is. */
export function listSources(videos: Video[], place: (film: number, scene: Scene, letter: number) => Place): { list: Listed[]; guesses: { text: string; place: Place }[] } {
  const list: Listed[] = [];
  const guesses: { text: string; place: Place }[] = [];
  const same = (a: Place, b: Place) => ("section" in a ? "section" in b && a.section === b.section : !("section" in b) && a.film === b.film && Math.abs(a.t - b.t) < 1);
  for (const [film, video] of videos.entries()) {
    const add = (source: Source, at?: Place) => {
      const known = list.find(({ source: { to } }) => (source.kind === "file" ? pathOf(to) === pathOf(source.to) : to === source.to));
      const one = known ?? { n: list.length + 1, source, quotes: [], lines: [], uses: [] };
      if (!known) list.push(one);
      if (source.quote && !one.quotes.includes(source.quote)) one.quotes.push(source.quote);
      const [, line] = /:(\d+)(?:-\d+)?$/.exec(source.kind === "file" ? source.to : "") ?? [];
      if (line && !one.lines.includes(+line)) one.lines.push(+line);
      if (at && !one.uses.some((use) => same(use, at))) one.uses.push(at);
      return one;
    };
    const { sections } = video.aside;
    for (const scene of [...sections.filter(({ above }) => above).map(({ scene }) => scene), ...video.scenes, ...sections.filter(({ above }) => !above).map(({ scene }) => scene)]) {
      const sentences = sentencesOf(scene);
      for (const { id, after } of [...scene.cites].sort((a, b) => a.after - b.after)) {
        const at = place(film, scene, Math.max(0, after - 1));
        const here = sentences.filter(({ from, to }) => after < 0 || (after > from && after <= to));
        if (id !== "?") find(add(video.sources.find((x) => x.id === id)!, at), here, video.dir);
        else if (here[0] && after >= 0) guesses.push({ text: here[0].text, place: at });
      }
      // one source alone needs no marks
      if (video.sources.length === 1 && !scene.cites.length) for (const sentence of sentences) if (claims(sentence.text)) find(add(video.sources[0], place(film, scene, sentence.to - 1)), [sentence], video.dir);
    }
    for (const source of video.sources) add(source);
  }
  return { list, guesses };
}
function find(one: Listed, sentences: Sentence[], dir: string): void {
  if (one.source.kind !== "file" || /:\d+(?:-\d+)?$/.test(one.source.to)) return;
  const text = textOf(one.source, dir);
  for (const line of sentences.map((sentence) => lineOf(text, sentence.text))) if (line && !one.lines.includes(line)) one.lines.push(line);
}
/** Its number, for the mark behind a word. */
export const numberOf = (list: Listed[], source: Source): number => list.find(({ source: { to } }) => (source.kind === "file" ? pathOf(to) === pathOf(source.to) : to === source.to))?.n ?? 0;

/** Which marks stand behind which words of a scene: for each word the names, in the order of the script. */
export function marksBehind(scene: Scene, words: string[]): string[][] {
  let before = 0;
  return words.map((word, i) => {
    const from = i ? before : -1;
    before += lettersIn(word);
    const to = i === words.length - 1 ? Infinity : before;
    return scene.cites.filter(({ after }) => after >= 0 && after > from && after <= to).map(({ id }) => id);
  });
}
