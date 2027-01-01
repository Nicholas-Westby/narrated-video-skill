// Reads a video script (Markdown) into scenes. Every problem is collected with its line number, so one run
// reports all of them.
import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { countryCalled, disputed, flagOf, geoOf, partNames, takePoints } from "./atlas.ts";
import { actOn, isBoardDeed, readBoard } from "./board.ts";
import { fontFiles, isPicture } from "./canvas.ts";
import { probe } from "./clips.ts";
import { SOUND_NAMES } from "./effects.ts";
import { factsOf } from "./facts.ts";
import { ACTS, COMMON, KINDS, MOVES, SAME_SETTING, SAME_WORD, SETTINGS, SIZES, VALUES, VERBS, sizeOf } from "./kinds.ts";
import { ARROW, IDLE, annotationOf, codeLine, findIcon, finds, inOrder, isCalled, isDeed, leftover, lengthOf, listed, masked, readDeed, soundOf, splitMark, takeArrows, takeCommands, takeCount, takeFigure, takeHost, takeIcon, takeLegs, takePair, takePlace, takeSides, takeTime, takeTurn, takeValue, unquote } from "./loose.ts";
import { soundFile } from "./made.ts";
import { playIn } from "./tv.ts";
import { nameOf } from "./match.ts";
import { grouped, inOneUnit, numberIn, onOneScale } from "./numbers.ts";
import { lettered } from "./letter.ts";
import { absent, located, readJson } from "./paths.ts";
import { type Problems, nearest } from "./problems.ts";
import { Recipes, artIn, changeArt, changesArt, patterns, recipeOf, seenAs, shortArt } from "./recipes.ts";
import { isSaid, noSound, readSay } from "./say.ts";
import { wantedView } from "./scenes/atlas.ts";
import { MOST_DOTS, crowdOf } from "./scenes/dots.ts";
import { alive, isFace } from "./scenes/figure.ts";
import { thinkOf } from "./scenes/question.ts";
import { readChange } from "./change.ts";
import { readKnow } from "./know.ts";
import { readRate } from "./rate.ts";
import { readChoice, viewCalled } from "./choose.ts";
import { readEdit, sentence } from "./edit.ts";
import { layNote, onOneCard, readKept } from "./kept.ts";
import { WORKS } from "./scenes/edit.ts";
import { appointments, gapOf, longSaid, longShown, minutesIn, settleHours, takeHours } from "./day.ts";
import { checkDial, readDial, stopOf } from "./dial.ts";
import { askPart, readDrawing, takePart, timed } from "./drawing.ts";
import { gridOf, partsOf, readViews } from "./views.ts";
import { texOf } from "./scenes/formula.ts";
import { raceOf } from "./scenes/race.ts";
import { columnsOf } from "./scenes/table.ts";
import { cutIn } from "./camera.ts";
import { readDirection, shoot } from "./cinema.ts";
import { leadOn } from "./later.ts";
import { sendCard } from "./postcard.ts";
import { HOMES, comeBack, homeIn, homeOf, settleBack, visitBefore } from "./home.ts";
import { still } from "./patterns.ts";
import { type ShotInfo, findAll, findTarget, readInfo } from "./shotinfo.ts";
import { APPROACHES, BACKDROPS, FORMATS, LOOK_NAMES, TYPES, formatOf, freeVoices, placeOf, voiceBehind } from "./styles.ts";
import { termsIn } from "./tex.ts";
import { fileOf, moodLike, moodsOf, tuneFor } from "./tunes.ts";
import { ASIDES, newScene, nothing, readAside } from "./sections.ts";
import { Marks, SIGNS, lettersIn, readSource, settleSources } from "./sources.ts";
import type { Item, Mark, Scene, Source, Video } from "./types.ts";

/** Marks that belong to the voice and pass through to it. */
const VOICE_MARK = /^(?:break|emph|speed|voice)\b/;
/** {your turn 8}, {your turn 8: fold it once} */
const TURN = /^(?:(?:it['’]s\s+)?your\s+turn|now\s+you|you\s+try|try\s+it)\b\s*[:,]?\s*(.*)$/i;
/** Options of earlier versions, which would now be read aloud. */
const GONE: Record<string, [why: string, fix: string]> = {
  bet: ["a film no longer stops to ask", "take the line out; let the voice ask, {pause 1.5}, and answer"],
  if: ["everybody sees the same film", "take the line out, or the scene"],
};
const PAUSE = /^(?:pause|wait|beat|silence)\b\s*[:=]?\s*(?:for\s+)?(.*)$/i;

export const blank = (line: number): Item => ({ line, icon: "", label: "", detail: "", size: 1, count: 1, hidden: false, nth: -1, cue: 0, said: "", heard: NaN, marked: false, acts: [] });
/** Markdown that a writer adds by habit and nobody should see on screen. __init__ is no Markdown to those who write it. */
export const clean = (text: string) => text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/(^|\s)([*_])(?![*_\s])((?:.*?[^\s*_])?)\2(?=\s|$)/g, "$1$3").replace(/`([^`]+)`/g, "$1").trim();
/** An address as people read it. */
export const shorten = (url: string) => url.replace(/^https?:\/\/(www\.)?|[?#].*$|\/$/g, "").replace(/\/$/, "");
/** A line that may be the turn of somebody without a voice. */
const SPEAKER = /^(?:\{[^{}]*\}\s*)*[^\p{L}\d{]{0,8}(\p{Lu}[\p{L}\p{M}\d ._'’&+/,-]{0,40}?)[*_\]"”]{0,3}(?:\s*\([^)]*\))?\s*:(?=[\s*_]|$)/u;
/** Words that people put before a colon without meaning a speaker. */
const NO_SPEAKER = new RegExp(`^(?:${[
  "narrator|note|remember|reminder|(?:for )?example|tips?|hint|warning|caution|important|attention|bonus|spoiler|in short|summary|conclusion|verdict|takeaway|bottom line|moral|lesson|rule|quote|source|credits|thanks",
  "(?:question|answer|part|chapter|day|week|round|option|plan|version|number|level|phase|case|act|scene|step)(?: .*)?|quiz|challenge|correct|incorrect|right|wrong|true|false|yes|no|fact|myth|problem|solution|result|goal|idea|reason|cause|effect|risk|cost|benefit|input|output",
  "pros?|cons?|(?:dis)?advantages?|upside|downside|good(?: news)?|bad(?: news)?|better|best|worst|before|after|today|tomorrow|morning|noon|evening|(?:mon|tues|wednes|thurs|fri|satur|sun)day|first|second|third|next|last|finally|now|then|also|but|and|so|why|how|what|when|where|who|the \\w+|\\d.*",
].join("|")})$`, "i");

/** `voices: Ana = curious-host, Ben = timbre=am_michael;pitch=-1` */
function readCast(text: string, problems: Problems): Video["cast"] {
  const cast: Video["cast"] = [];
  for (const part of text.split(/\s*,\s*/).filter(Boolean)) {
    const [, name = "", voice = ""] = /^([\p{L}\d][\p{L}\p{M}\d ._'’-]*?)\s*[=:]\s*(.+)$/u.exec(takeIcon(part)[1]) ?? [];
    // a persona, a voice, a blend of voices, or sliders on one
    if (!/^(?:[\w-]+|[\w.*+]+|(?:\w+=[\w.*+-]+(?:;\s*|$))+)$/.test(voice)) problems.error("setting", 1, `voices: "${part}" is not a speaker with a voice`, "write: voices: Ana = curious-host, Ben = am_fenrir   (nv help voices)");
    else if (cast.some((x) => x.name.toLowerCase() === name.toLowerCase())) problems.error("setting", 1, `voices: ${name} has two voices`);
    else cast.push({ name, voice: voice.replace(/\s+/g, "") });
  }
  return cast;
}

/** "7.5" or "1:05.2" in seconds; NaN for anything else. */
const seconds = (text: string) => (/^\d+(:\d+)*(\.\d+)?s?$/.test(text.trim()) ? text.replace("s", "").split(":").reduce((sum, part) => sum * 60 + Number(part), 0) : NaN);
/** Splits at the first `|` outside quotes. */
const pipes = (text: string) => text.split(/\s*\|\s*(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((part) => part.trim());

/** `given` is what the command line says; it replaces what the script says. */
export function parse(file: string, source: string, problems: Problems, given: { size?: string; fps?: string | number } = {}): Video {
  const lines = source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
  const settings: Record<string, string> = { ...SETTINGS };
  const dir = dirname(resolve(file));
  const art = new Recipes(dir, problems);
  /** Links of the whole film: they belong to its end. */
  const further: { text: string; line: number }[] = [];
  let at = 0;
  while (lines[at]?.trim() === "") at++;
  if (lines[at]?.trim() === "---") {
    for (at++; at < lines.length && lines[at].trim() !== "---"; at++) {
      const text = lines[at].replace(/\s+#\s.*$/, "").trim();
      if (!text) continue;
      const recipe = /^art\s+([\w-]+)\s*:\s*(.*)$/.exec(text);
      if (recipe) {
        art.define(recipe[1], recipe[2], at + 1);
        continue;
      }
      const pair = /^([\w-]+)\s*:\s*(.*)$/.exec(text);
      const called = pair?.[1].toLowerCase() ?? "";
      const key = Object.hasOwn(SAME_SETTING, called) ? SAME_SETTING[called] : called;
      if (/^links?$/.test(key)) further.push({ text: pair![2], line: at + 1 });
      else if (!pair || !(key in SETTINGS)) problems.error("setting", at + 1, `unknown setting "${pair?.[1] ?? text}"`, `use ${nearest(key, Object.keys(SETTINGS)) || Object.keys(SETTINGS).join(", ")}`);
      else settings[key] = unquote(pair[2].trim());
    }
    at++;
  }
  if (given.size) settings.size = given.size;
  if (given.fps) settings.fps = String(given.fps);
  const everybody = readCast(settings.voices, problems);
  const cast = everybody.filter(({ name }) => !/^(?:the )?narrator$/i.test(name));
  settings.voice = everybody.find((x) => !cast.includes(x))?.voice ?? settings.voice;
  // a longer name first: "Ana Maria" is not Ana
  const names = cast.length ? [...cast.map(({ name }) => name), "The narrator", "Narrator"].sort((a, b) => b.length - a.length) : [];
  const scenes: Scene[] = [];
  /** Where `## home:` is. */
  let home = homeOf(settings.home);
  if (settings.home && !home && !/^(?:none|no)$/i.test(settings.home)) problems.error("setting", 1, `home: "${settings.home}" is no scene that a film can come back to`, `a drawing of your own (kitchen.svg), a picture (app.png), code (kitchen.ts), or one of ${HOMES.filter((kind) => !/^(?:drawing|shot|custom)$/.test(kind)).join(", ")}`);
  const marks: Mark[] = [];
  const sources: Source[] = [];
  const cited = new Marks();
  const aside = nothing();
  /** What is being read for the page: it goes up to the next heading. */
  let beside: { kind: "page" | "terms" | "versions"; title: string; line: number; lines: { text: string; line: number }[]; above: boolean } | undefined;
  const settle = () => {
    if (beside) readAside(aside, beside.kind, beside.title, beside.line, beside.lines, beside.above, dir, problems);
    beside = undefined;
  };
  const raw: { scene: Scene; text: string; line: number; who: string }[] = [];
  /** Names before a colon that have no voice. */
  const strangers = new Map<string, { lines: number[]; sure: boolean }>();
  let scene: Scene | undefined;
  let paragraph: { text: string; line: number; who: string } | undefined;
  /** "Ana:" on a line of its own: the next words are hers. */
  let waiting: { who: string; line: number } | undefined;
  const close = () => {
    if (paragraph) waiting = paragraph.text.trim() ? undefined : paragraph;
    if (scene && paragraph?.text.trim()) raw.push({ scene, ...paragraph });
    paragraph = undefined;
  };
  const silent = () => {
    if (waiting) problems.warn("speaker", waiting.line, `${waiting.who || "the narrator"} has a turn and says nothing`, "write the words behind the name, or in the next line");
    waiting = undefined;
  };
  let hidden = false;
  for (; at < lines.length; at++) {
    const n = at + 1;
    // <!-- comments --> may stand in a line, or go over several; an opening without an end is no comment
    let text = lines[at];
    if (hidden) {
      const end = text.indexOf("-->");
      if (end < 0) continue;
      [text, hidden] = [text.slice(end + 3), false];
    }
    text = text.replace(/\s*<!--.*?-->\s*/g, " ");
    if (text.includes("<!--") && lines.slice(at + 1).some((line) => line.includes("-->"))) [text, hidden] = [text.slice(0, text.indexOf("<!--")), true];
    text = text.trim();
    if (!text && lines[at].trim()) continue;
    const source = /^\[\^([\w.-]+)\]:\s*(.*)$/.exec(text);
    if (source) {
      close();
      sources.push(readSource(source[1], source[2], n, dir, problems));
      continue;
    }
    if (beside && !/^##\s/.test(text)) {
      const art = artIn(text);
      if (art) problems.error("art", n, `a page cannot draw ${shortArt(art)}`, "it shows files: ![What it shows](heads.jpg), and nv gallery heads --out heads.jpg makes one. In backticks the recipe stays as it is");
      beside.lines.push({ text: lines[at], line: n });
      // what looks like a heading in a listing is none
      const [, mark] = /^(`{3,}|~{3,})/.exec(text) ?? [];
      if (mark) do beside.lines.push({ text: lines[++at] ?? mark, line: at + 1 }); while (at < lines.length && !lines[at].trim().startsWith(mark));
      continue;
    }
    settle();
    // a terminal shows what somebody has typed
    if (scene?.kind !== "terminal" || /^##\s/.test(text)) text = art.expand(text, n);
    const [, called, headed = ""] = /^##\s+([\w-]+)\s*(?::\s*(.*))?$/.exec(text) ?? [];
    if (called && Object.hasOwn(ASIDES, called.toLowerCase())) {
      close();
      silent();
      beside = { kind: ASIDES[called.toLowerCase()], title: clean(headed), line: n, lines: [], above: !scenes.length };
      continue;
    }
    // what a terminal or a program shows may look like one
    if (!scene || !/^(?:terminal|code|formula)$/.test(scene.kind) || !/^[-*•|$]/.test(text)) text = cited.hide(text, n);
    const heading = /^##+\s+(.*)$/.exec(text);
    if (heading) {
      close();
      silent();
      const [, word, rest] = /^([\w-]+)\s*(?::\s*(.*))?$/s.exec(heading[1]) ?? [];
      const back = word?.toLowerCase() === "home" && (home ??= homeIn(lines.slice(at + 1)));
      const kind = back ? back.kind : (word?.toLowerCase() ?? "");
      if (!Object.hasOwn(KINDS, kind)) problems.error("kind", n, `"${heading[1]}" does not start with a kind of scene`, `write "## ${nearest(kind, Object.keys(KINDS)) || "title"}: ${rest ?? heading[1]}"; kinds: ${Object.keys(KINDS).join(" ")}. A text for the page alone: "## page: ${rest ?? heading[1]}"`);
      const [title = "", sub = ""] = pipes(rest ?? "").map(clean);
      scene = newScene(scenes.length, n, Object.hasOwn(KINDS, kind) ? kind : "title", title, sub);
      [scene.title, scene.sub] = [cited.give(scene, title), cited.give(scene, sub)];
      if (kind === "postcard") [scene.kind, scene.postcard] = ["stage", true];
      if (back) {
        [scene.home, scene.opts] = [true, { ...back.opts }];
        const last = visitBefore(scene, scenes);
        if (last) comeBack(scene, last);
      }
      scenes.push(scene);
      continue;
    }
    if (/^#\s+/.test(text)) {
      close();
      settings.title ||= clean(text.slice(2));
      continue;
    }
    if (!text || /^-{3,}$/.test(text)) {
      close();
      continue;
    }
    if (/^[-*•|]|^\d{1,2}[.)]\s/.test(text) && scene) text = cited.give(scene, text);
    if (!scene) {
      problems.error("orphan", n, "text before the first scene", 'start a scene with "## title: ..."');
      break;
    }
    const kind = KINDS[scene.kind];
    const fence = /^(`{3,}|~{3,})\s*([\w+#-]*)/.exec(text);
    if (fence) {
      close();
      const body: string[] = [];
      for (at++; at < lines.length && !lines[at].trim().startsWith(fence[1]); at++) {
        const row = codeLine(lines[at]);
        body.push(scene.kind === "drawing" ? art.expand(row, at + 1) : row);
      }
      if (!kind.fence) problems.error("fence", n, `a ${scene.kind} scene takes no code block`, "use ## code or ## terminal");
      scene.code = { lang: fence[2].toLowerCase(), lines: body, line: n };
      continue;
    }
    // $$ ... $$ is how formulas stand in other texts
    const tex = scene.kind === "formula" && /^(?:\$\$|\\\[)\s*(.*)$/.exec(text)?.[1];
    if (tex !== false && tex !== undefined) {
      close();
      const body = [tex];
      while (!/(?:\$\$|\\\])\s*$/.test(body.at(-1)!) && at + 1 < lines.length) body.push(lines[++at].trim());
      scene.code = { lang: "tex", lines: body.map((line) => line.replace(/\s*(?:\$\$|\\\])\s*$/, "")).filter(Boolean) };
      continue;
    }
    const bullet = /^(?:[-*•]|\d{1,2}[.)])\s+(.*)$/.exec(text);
    if (bullet) {
      close();
      readItem(scene, bullet[1].replace(/^\[([ xX])\]\s+/, (_, done: string) => (kind.items === "choice" && done !== " " ? "✓ " : "")), n, problems, scenes);
      continue;
    }
    // "before Code freeze: this > that" needs no dash to be read
    if (kind.items === "clock" && /^before\s.+?:\s+\S/i.test(text) && !raw.some((r) => r.scene === scene)) {
      close();
      readItem(scene, text, n, problems, scenes);
      continue;
    }
    // the rows of a table are items, too; above a line of dashes stand the names of its columns
    const row = kind.items !== "none" && /^\|(.+)\|$/.exec(text)?.[1];
    if (row) {
      close();
      if (/^\|[\s:|-]+\|$/.test(lines[at + 1]?.trim() ?? "")) {
        if (kind.opts.includes("left")) [scene.opts.left, scene.opts.right] = pipes(row).slice(-2).map(clean);
        else if (kind.items === "cells") readItem(scene, row.trim(), n, problems, scenes);
      } else if (!/^[\s:|-]+$/.test(row)) readItem(scene, row.trim(), n, problems, scenes);
      continue;
    }
    const option = /^([a-z]+)\s*:\s*(.*)$/.exec(text);
    // options may also follow the narration; in the middle of a sentence the same words are speech
    const between = !paragraph || new RegExp(`[.!?:]["”’)${SIGNS}]*(?:\\s*\\{[^}]*\\})*$`).test(paragraph.text);
    if (option?.[1] === "link" && (between || /https?:\/\//.test(option[2]))) {
      close();
      addLink(scene, option[2], n, problems);
      continue;
    }
    if (option && between) {
      if (scene.kind === "clip" && /^(video|audio|clip|src|source)$/.test(option[1])) option[1] = "file";
      if (Object.hasOwn(GONE, option[1])) {
        close();
        problems.error("option", n, `${option[1]}: is gone: ${GONE[option[1]][0]}`, GONE[option[1]][1]);
        continue;
      }
      const known = [...COMMON, ...kind.opts];
      if (known.includes(option[1])) {
        close();
        scene.opts[option[1]] = unquote(option[2].trim());
        continue;
      }
      // "Remember: ..." is speech; a lower-case word and a short value is an option that this kind lacks
      const early = !paragraph && !raw.some((r) => r.scene === scene);
      // what somebody draws themselves may have options of its own, and any text in them
      if (early && scene.kind === "custom") {
        scene.opts[option[1]] = unquote(option[2].trim());
        continue;
      }
      if (early && option[2].length < 40 && !/[.!?]$/.test(option[2])) {
        problems.error("option", n, `a ${scene.kind} scene has no option "${option[1]}"`, `options: ${known.join(", ")}`);
        continue;
      }
    }
    const line = text.replace(/^>\s?/, "");
    // "Ana: ..." is her turn, wherever a line begins with it
    // a second one may begin behind a sentence: "Ana: Look! Ben: Where?"
    const parts = names.length ? line.split(new RegExp(`(?<=[.!?…]["”’)*_${SIGNS}]*\\s+)(?=[*_[]*(?:${names.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})[*_\\]]*(?:\\s*\\([^)]*\\))?[*_]*:[\\s*_])`, "iu")) : [line];
    const turns = parts.map((part) => takeTurn(part, names));
    if (turns.some(Boolean)) {
      if (!turns[0]) {
        paragraph = paragraph ? { ...paragraph, text: `${paragraph.text} ${parts[0]}` } : { text: parts[0], line: n, who: waiting?.who ?? "" };
        waiting = undefined;
      }
      for (const turn of turns) if (turn) {
        close();
        silent();
        paragraph = { text: turn.text, line: n, who: cast.find((x) => x.name === turn.name)?.name ?? "" };
      }
      continue;
    }
    // "[Ana] Hi!" is a turn, so "[Anna] Hi!" may have been meant as one
    const name = SPEAKER.exec(line)?.[1] ?? (cast.length ? /^\[(\p{Lu}[^\]]{0,30})\](?=\s)/u.exec(line)?.[1] : undefined) ?? "";
    const own = cast.some((x) => new RegExp(`(?<!\\p{L})${x.name.replace(/\./g, "\\.")}(?!\\p{L})`, "iu").test(name));
    if (own) problems.warn("speaker", n, `"${name}:" is read aloud like any other word`, "a turn begins with one name and a colon; what two say together, let one of them say");
    // "Old man:" may be somebody, "Remember this:" is not
    else if (/^[^\s,&+/]+(?: [^\s,&+/]+)?$/.test(name) && !NO_SPEAKER.test(name)) strangers.set(name, { lines: [...(strangers.get(name)?.lines ?? []), n], sure: !/\s\p{Ll}/u.test(name) });
    // "Ana — Hi!", but not "Ana — my sister — was there"
    const dash = cast.find((x) => line.toLowerCase().startsWith(x.name.toLowerCase()) && /^\s*(?:[–—]\s[^–—]*|-\s.*)$/.test(line.slice(x.name.length)));
    if (dash) problems.warn("speaker", n, `"${dash.name} —" is read aloud like any other word`, `if it is their turn, write "${dash.name}: ..."`);
    if (paragraph) paragraph.text += ` ${line}`;
    else paragraph = { text: line, line: n, who: waiting?.who ?? "" };
    waiting = undefined;
  }
  close();
  silent();
  settle();
  if (!scenes.length) problems.error("empty", 1, "no scenes", 'start one with "## title: ..."');
  else for (const { text, line } of further) addLink(scenes.at(-1)!, text, line, problems);
  // the places of [^marks] are counted in letters, so that adding one leaves every word where it was, and its voice as it is
  const before = new Map<Scene, number>();
  for (const one of raw) {
    const from = before.get(one.scene) ?? 0;
    one.text = cited.give(one.scene, one.text, from);
    before.set(one.scene, from + lettersIn(one.text));
  }
  for (const s of scenes) {
    art.name(s);
    finish(s, problems, dir, scenes);
    // the ends of an arrow, and what is on a board
    art.name(s);
    for (const { text, line, who } of raw.filter((r) => r.scene === s)) {
      // from here on it is somebody else's voice
      const turn = who === (s.who.at(-1) ?? "") ? "" : `{cue:m${marks.push({ scene: s.index, item: null, verb: "speaks", arg: who, line }) - 1}}`;
      s.who.push(who);
      s.prose.push(turn + readMarks(s, text, line, marks, problems, dir));
    }
    // the voice comes in when the music has been heard
    const sting = s.prose.length && s.opts.sting ? playIn(`sting: ${s.opts.sting}`) : undefined;
    if (sting && "wait" in sting) s.prose[0] = `{pause:${sting.wait}} ${s.prose[0]}`;
    checkDial(s, raw.filter((r) => r.scene === s).map(({ text }) => text).join(" "), problems);
    if (s.kind === "question" && s.prose.length) toThink(s, marks);
    if (s.edit) toCorrect(s, marks);
  }
  layNote(scenes, problems);
  // two people who talk by turns, or one more where others have a voice
  const unknown = [...strangers.keys()].filter((name) => strangers.get(name)!.sure || strangers.get(name)!.lines.length > 1);
  const more = unknown.some((name) => strangers.get(name)!.lines.length > 1);
  const kept = check(settings, problems);
  const free = freeVoices([kept.voice, ...cast.map((x) => x.voice)]);
  // "Anna:", and there is an Ana
  const slip = unknown.map((name) => [name, cast.find((x) => nearest(name, [x.name]))?.name ?? ""]).find(([, meant]) => meant);
  if (slip) problems.warn("speaker", strangers.get(slip[0])!.lines[0], `"${slip[0]}" is read aloud like any other word, for nobody of that name has a voice`, `if it is ${slip[1]}'s turn, write "${slip[1]}: ..."`);
  else if (unknown.length && (cast.length || (unknown.length > 1 && more))) problems.warn("speaker", strangers.get(unknown[0])!.lines[0], `${unknown.slice(0, 3).map((name) => `"${name}:"`).join(" and ")} ${unknown.length > 1 ? "are" : "is"} read aloud like any other word`, `right, if ${unknown.length > 1 ? "these are no people" : "this is no person"}; a person needs a voice at the top: voices: ${[...cast.map((x) => `${x.name} = ${x.voice}`), ...unknown.slice(0, 3).map((name, i) => `${name} = ${free[i % free.length]}`)].join(", ")}`);
  for (const { name } of cast) if (!raw.some(({ who }) => who === name)) problems.warn("speaker", 1, `${name} has a voice and never speaks`, `begin a paragraph with "${name}: ", or take the name out of voices:`);
  if (kept.voice === "none" && cast.length) problems.warn("speaker", 1, `voice: none silences ${cast.map(({ name }) => name).join(" and ")}, too`, "to hear them, take it away: without a paragraph of their own, the narrator says nothing");
  // a paragraph of marks alone is nobody's
  const heard = [...new Set(raw.filter(({ text }) => /[\p{L}\p{N}]/u.test(text.replace(/\{[^{}]*\}/g, ""))).map(({ who }) => who))].map((who) => [who || "the narrator", voiceBehind(cast.find(({ name }) => name === who)?.voice ?? kept.voice)]);
  const twins = heard.find(([who, voice]) => heard.some(([other, same]) => other !== who && same === voice));
  if (twins && kept.voice !== "none") problems.warn("speaker", 1, `${heard.filter(([, voice]) => voice === twins[1]).map(([who]) => who).join(" and ")} have the same voice`, `give one of them another, such as ${free.slice(0, 3).join(", ")}${twins[0] === "the narrator" || heard.some(([who, voice]) => who === "the narrator" && voice === twins[1]) ? " (voice: is the narrator's)" : ""}`);
  for (const key of ["facts", "font", "lexicon"] as const) if (kept[key]) kept[key] = kept[key].split(",").map((name) => located(dir, name.trim())).join(", ");
  // a printer is heard in any film, unless that is not wanted
  if (kept.sounds === "off" && settings.sounds !== "off" && scenes.some(({ kind }) => kind === "receipt")) kept.sounds = "printer";
  const { say, wrong: unclear } = readSay(kept.say);
  if (unclear) problems.error("setting", 1, `say: ${unclear}`, "write it like: say: Tawil = ta-weel, khipu = key-poo");
  const speech = raw.map(({ text }) => text).join("\n");
  for (const [word] of say) if (!isSaid(word, speech)) {
    const meant = nearest(word, (speech.match(/[\p{L}\p{M}\p{N}'’-]+/gu) ?? []).filter((x) => x.length > 2 && Math.abs(x.length - word.length) <= word.length / 4 + 1));
    problems.warn("say", 1, `nobody says "${word}", so say: does nothing for it`, meant ? `write it as in the narration: ${meant}` : "take it out, or write it as in the narration");
  }
  // a picture shows where an icon goes, and in marks
  const written = [...raw.map(({ text, line }) => ({ text: text.replace(/\{[^{}]*\}/g, ""), line })), ...scenes.flatMap(({ kind, title, sub, line, items }) => (kind === "terminal" ? [] : [{ text: `${title} ${sub}`, line }, ...items.map((item) => ({ text: [item.label, item.written, kind === "board" ? "" : item.detail, item.left?.label, item.right?.label, ...(item.cells ?? []).map(({ label }) => label)].join(" "), line: item.line }))])), { text: kept.title, line: 1 }];
  for (const { text, line } of written) {
    const name = artIn(text);
    if (name) problems.error("art", line, `${shortArt(name)} stands among words, where nothing can draw it`, "give it a line of its own, - :art/sam: Sam, or leave it out");
  }
  const letters = lettered([speech, ...scenes.flatMap(({ title, sub, items }) => [title, sub, ...items.map(({ label }) => label)])]);
  if (letters) for (const s of scenes) s.lettered = letters;
  settleSources([...scenes, ...aside.sections.map(({ scene }) => scene)], sources, kept.facts.split(",").map((name) => name.trim()).filter(Boolean), problems);
  const { wrong } = factsOf(kept.facts, dir);
  if (wrong) problems.error("file", 1, `facts: ${wrong}`, "give a text file next to the script; save the text of a PDF or a page as .txt first");
  for (const name of fontFiles(kept.font)) if (!existsSync(resolve(dir, name))) problems.error("file", 1, `font: ${absent(dir, name)}`, "give a .ttf, .otf or .woff2 file, or one of Figtree, Fredoka, Fraunces, Oswald, JetBrains Mono");
  const lexicon = kept.lexicon && resolve(dir, kept.lexicon);
  if (lexicon && !readJson(lexicon)) problems.error("file", 1, `lexicon: ${existsSync(lexicon) ? `${kept.lexicon} is no JSON` : absent(dir, kept.lexicon)}`, 'write such a file like this: {"Novalume": "Nova Loom", "Kalman": "/kˈælmən/"}');
  const tunes = readMusic(kept.music, scenes, dir, basename(file).replace(/\.\w+$/, ""), problems);
  // whoever comes back wears what they wore before
  const people = new Map<string, number>();
  for (const s of scenes) for (const item of s.kind === "stage" ? s.items : []) if (alive(item.icon)) {
    const name = item.label.toLowerCase() || item.icon;
    if (!people.has(name)) people.set(name, people.size);
    item.nth = people.get(name)!;
  }
  // with a metaphor, every scene says which world it is in
  const bridge = scenes.findIndex((s) => s.kind === "map" || marks.some(({ scene, verb }) => scene === s.index && verb === "becomes"));
  if (kept.metaphor) for (const s of scenes) s.opts.world ??= s.kind === "stage" && !(bridge >= 0 && s.index > bridge && scenes[bridge].kind === "stage") ? "metaphor" : bridge >= 0 && s.index > bridge && !["title", "recap", "list"].includes(s.kind) ? "real" : "none";
  // what runs in the corner makes room for the sign that says which world this is
  const [running] = scenes.filter(({ opts }) => opts.live === "early").flatMap(({ items }) => items.filter(({ rate }) => rate));
  if (running) for (const s of scenes) if (!s.opts.world || s.opts.world === "none") s.runs = { icon: running.icon, label: running.label, rate: running.rate! };
  for (const s of scenes) if (s.postcard) sendCard(s, (item) => readItem(s, item, s.line, problems, scenes));
  shoot(scenes, kept, findItem, problems);
  leadOn(scenes, marks, problems);
  const [width, height] = sizeOf(kept.size) ?? SIZES["1080p"];
  for (const s of scenes) {
    readViews(s, problems);
    const grid = s.kind === "custom" ? gridOf(s, height > width) : undefined;
    if (!grid) continue;
    s.parts = partsOf(grid, width, height, kept.captions === "on");
    s.views!.forEach((view, i) => (view.place = { x: (i % grid[0]) / grid[0], y: Math.floor(i / grid[0]) / grid[1], w: 1 / grid[0], h: 1 / grid[1] }));
  }
  return { file: resolve(file), dir, name: basename(file).replace(/\.\w+$/, ""), settings: kept, cast, say, tunes, scenes, marks, sources, aside, width, height };
}

export function load(file: string, problems: Problems): Video {
  return parse(file, readFileSync(file, "utf8"), problems);
}

/** "-16" of "-16dB": how much louder or softer than the voice. */
function levelOf(text: string | undefined, line: number, problems: Problems): number {
  const db = Number((text ?? "0").replace("−", "-"));
  if (db < -50 || db > 6) problems.error("sound", line, `${text}dB: ${db > 0 ? "nobody would hear the voice" : "nobody would hear that"}`, "from -50dB to 6dB; 0 is as loud as the voice, -12dB is well behind it");
  return db;
}

/** The file of a sound, which the script's own code may have to compute first. */
function soundAt(dir: string, what: string, line: number, problems: Problems): string | undefined {
  try {
    return soundFile(dir, what);
  } catch (error) {
    problems.error("sound", line, (error as Error).message);
    return undefined;
  }
}

/** `music: song.mp3 from 0:49, -6dB, in pauses`, or the name or the mood of a piece that the skill knows; for the whole video or from a scene
 *  on. `music: off` ends it. */
function readMusic(whole: string, scenes: Scene[], dir: string, film: string, problems: Problems): Video["tunes"] {
  const tunes: Video["tunes"] = [];
  const read = (text: string, line: number) => {
    let [name, from, softer, pauses] = [text.trim(), undefined as string | undefined, undefined as string | undefined, false];
    for (let more; (more = /^(.*?)[\s,]+(?:(?:from|at)\s+([\d:.]+s?)|([-−+]?\d+(?:\.\d+)?) ?dB|(?:only )?(in (?:the )?pauses))$/i.exec(name)); ) {
      name = more[1];
      from ??= more[2];
      softer ??= more[3];
      pauses ||= Boolean(more[4]);
    }
    if (!name || /^(off|none|no|stop|silence)$/i.test(name)) return undefined;
    let path = resolve(dir, located(dir, name));
    const known = existsSync(path) ? undefined : tuneFor(name, film);
    if (!known && !existsSync(path)) return void problems.error("file", line, /\.\w+$/.test(name) ? absent(dir, name) : `music: there is no piece and no mood called ${name}, and no such file`, /\.\w+$/.test(name) ? "" : `${moodLike(name) ? `music: ${moodLike(name)}? ` : ""}Moods: ${moodsOf().join(", ")}; or a file next to the script. All pieces: nv help music`);
    if (known) path = fileOf(known.name, known.tune);
    const at = from === undefined ? (known?.tune.from ?? 0) : seconds(from);
    // a piece that has not been fetched yet is known to have a sound
    const media = known && !existsSync(path) ? undefined : probe(path);
    if (!known && !media?.sound) return void problems.error("file", line, `${name} has no sound`);
    if (media && at >= media.seconds) return void problems.error("option", line, `music: ${name} has no second ${from}`, `it is ${media.seconds.toFixed(0)} s long`);
    return { path, at, jump: from !== undefined, db: levelOf(softer, line, problems), pauses, tune: known?.name };
  };
  let now = whole ? read(whole, 1) : undefined;
  let fresh = true;
  for (const scene of scenes) {
    const { music } = scene.opts;
    // it changes nothing that can be seen
    delete scene.opts.music;
    if (music !== undefined) {
      const next = read(music, scene.line);
      // the same piece goes on, unless it is told to jump
      fresh = !next || next.path !== now?.path || next.jump || next.db !== now.db || next.pauses !== now.pauses;
      if (fresh) now = next;
    }
    if (now && fresh) tunes.push({ path: now.path, at: now.at, first: scene.index, last: scene.index, db: now.db, pauses: now.pauses, tune: now.tune });
    else if (now) tunes.at(-1)!.last = scene.index;
    fresh = false;
  }
  return tunes;
}

/** `link: https://example.com/guide | The guide` */
function addLink(scene: Scene, text: string, line: number, problems: Problems): void {
  const url = /https?:\/\/\S+/.exec(text)?.[0];
  if (!url) problems.error("link", line, `no web address in "${text}"`, "write: link: https://example.com/guide | The guide");
  else scene.links.push({ url, label: clean(text.replace(url, "").replace(/^\s*\||\|\s*$/g, "")) || shorten(url), t: -1, word: -1 });
}

/** One "- " line, read the way its kind of scene reads them. */
function readItem(scene: Scene, text: string, line: number, problems: Problems, all: Scene[]): void {
  const kind = KINDS[scene.kind];
  const item = blank(line);
  const bad = (what: string) => problems.error("item", line, `${what} in a ${scene.kind} scene: "${text}"`, kind.instead ?? `write it like: ${kind.example.split("\n").filter((l) => l.startsWith("- ")).join("  or  ")}`);
  if (kind.items === "none") return bad("a list item");
  // on a board: all that was there before
  if (kind.items === "board" && /^(\.{2,}|…)$/.test(text)) return void (scene.opts["..."] = "yes");
  if (kind.items === "term") {
    // a formula has bars of its own: P(A | B) | how likely A is
    const cut = Math.max(text.lastIndexOf(" | "), /^\|/.test(text) ? -1 : text.lastIndexOf("$: ") + (text.includes("$: ") ? 1 : 0));
    const [icon, label] = takeIcon(clean(cut > 0 ? text.slice(cut + 2).trim() : ""));
    const target = (cut > 0 ? text.slice(0, cut) : text).trim().replace(/^(?:\$+|\\\(|`)\s*|\s*(?:\$+|\\\)|`)$/g, "");
    if (!label && !icon) return bad("a part without its meaning");
    scene.items.push(Object.assign(item, { verb: "term", target, icon, label }));
    return;
  }
  const mark = /\{[^{}]*\}/.exec(text);
  if (mark) return problems.error("mark", line, `${mark[0]} is in a "- " line`, "marks go into the narration, right before the word they belong to");
  if (kind.items === "target") {
    // in a clip, a time comes first: when it shows, or when something is said
    const [, from, to] = (scene.kind === "clip" && /^([\d:.]+)s?(?:\s*[-–]\s*([\d:.]+)s?)?\s+/.exec(text)) || [];
    if (from) {
      item.span = [seconds(from), to ? seconds(to) : undefined];
      if (item.span.some(Number.isNaN)) return bad("no such time");
      text = text.replace(/^[\d:.\s–s-]+(?=["“\p{L}])/u, "");
      if (/^["“].*["”]$/.test(text)) {
        if (!to) return bad("a caption with one time instead of two");
        scene.items.push(Object.assign(item, { verb: "quote", label: clean(text.slice(1, -1)) }));
        return;
      }
    }
    const found = /^(\w+)\s+(?:("[^"]*"|“[^”]*”)\s*(?:[|:–—-]\s*(.*))?|([^|]*?)\s*(?:\|\s*(.*))?)$/.exec(text);
    const verb = annotationOf(found?.[1] ?? "");
    if (!found || !VERBS.includes(verb)) return bad(`"${verb || text}" is no annotation (${VERBS.join(", ")})`);
    Object.assign(item, { verb, target: (found[2] ?? found[4]).trim(), label: clean(found[3] ?? found[5] ?? "") });
    if (verb === "zoom" && /^out$/i.test(item.target!)) item.target = "";
    else if (!item.target) return bad("an annotation without a target");
    scene.items.push(item);
    return;
  }
  if (kind.items === "part") {
    const { target, side, deed, label, detail } = takePart(pipes(text));
    if (!target) return bad("no part");
    scene.items.push(Object.assign(item, { verb: "name", target, place: side, label: clean(label), detail: clean(detail), ...(deed && { behind: [deed] }) }));
    return;
  }
  if (kind.items === "photo") {
    const [about, label = "", detail = ""] = pipes(text);
    const found = /^["“]?(.+?\.(?:jpe?g|png|webp|gif|avif|bmp|tiff?|hei[cf]))["”]?((?:\s+\S+)*)$/i.exec(about);
    if (!found) return bad("no photo");
    Object.assign(item, { target: found[1], verb: "photo", label: clean(label), detail: clean(detail) });
    for (const word of found[2].trim().split(/\s+/).filter(Boolean)) {
      const [, x, y] = /^(\d+(?:\.\d+)?)%?,(\d+(?:\.\d+)?)%?$/.exec(word) ?? [];
      const near = Number(/^x(\d+(?:\.\d+)?)$/i.exec(word)?.[1]);
      if (x) item.at = [+x, +y];
      else if (near >= 1 && near <= 8) item.size = near;
      else if (MOVES.includes(word.toLowerCase())) item.verb = word.toLowerCase();
      else return bad(`"${word}" is none of ${MOVES.join(", ")}, no x,y in % and no x2 to x8`);
    }
    scene.items.push(item);
    return;
  }
  if (kind.items === "crowd") {
    const [icon, rest] = takeIcon(clean(text));
    const same = (name: string) => scene.items.findLast((x) => !x.of && x.label.toLowerCase() === name.toLowerCase()) ?? findItem(scene, name, scene.items.filter((x) => !x.of)) ?? findItem(scene, name);
    const found = takeCount(rest, same);
    if (!found) return bad("no number of dots");
    if (found.lost) return bad(`no line above counts "${found.lost}"`);
    const [mark, label] = takeIcon(found.label);
    Object.assign(item, { icon: icon || mark, label, count: found.count, of: found.of, written: found.percent ? `${found.count}%` : grouped(String(found.count), 4) });
    if (!label || !item.count) return bad(label ? "nobody" : "a number of nothing");
    scene.items.push(item);
    return;
  }
  if (kind.items === "choice") {
    const [front, ...rest] = pipes(clean(text));
    const sign = /^(?:✓|✔️?|✅|☑️?)\s*|\s*(?:✓|✔️?|✅|☑️?)$|\s*\((?:right|correct|answer|true)\)$/iu;
    const said = rest.findIndex((part) => /^(?:right|correct|answer|true|✓|✔️?|✅)$/iu.test(part));
    const [icon, label] = takeIcon(front.replace(sign, "").replace(/^[A-Fa-f][.)]\s+/, ""));
    if (!label && !icon) return bad("nothing to choose");
    scene.items.push(Object.assign(item, { icon, label, detail: rest.filter((_, i) => i !== said).join(" "), correct: sign.test(front) || said >= 0 }));
    return;
  }
  if (kind.items === "cells") {
    const cells = pipes(text).map(clean);
    if (cells.length < 2) return bad('no "|" between the cells');
    // the first line of a table names its columns, unless an option does
    if (scene.opts.columns === undefined && !scene.items.length) return void ([scene.corner, scene.opts.columns] = [cells[0], cells.slice(1).join("\n")]);
    const [icon, label] = findIcon(cells[0]);
    scene.items.push(Object.assign(item, { icon, label, cells: cells.slice(1).map((cell) => {
      const [icon, label] = findIcon(cell);
      return { icon, label };
    }) }));
    return;
  }
  if (kind.items === "lane") {
    const [icon, rest] = takeIcon(clean(text));
    const found = takeLegs(rest);
    if (!found) return bad("no amount");
    Object.assign(item, { icon, label: found.label, legs: found.legs.map((leg) => ({ ...leg, value: 0, idle: /^(?:waits?|waiting|idle|gap|pause|break|nothing)$/i.test(leg.label) })) });
    scene.items.push(item);
    return;
  }
  if (kind.items === "lines") {
    const found = /^L?(\d+)(?:\s*[-–]\s*L?(\d+))?\s*(?:[|:]\s*(.*))?$/.exec(text);
    if (!found) return bad("no line number");
    item.lines = [+found[1], +(found[2] ?? found[1])];
    item.label = clean(found[3] ?? "");
    scene.items.push(item);
    return;
  }
  if (kind.items === "diagram" || kind.items === "geo") {
    // "A -- asks --> B", "A -asks-> B" and "A -->|asks| B" have the words in the middle
    const { pairs, said } = masked(text, (text) => {
      const [, a, words, b] = /^(.+?)(?:\s+-(?=[^\s>-])|\s*--+\s*|\s*==+\s*)([^-=>|<:]+?)\s*[-=]+>\s*(.+)$/.exec(text) ?? /^(.+?)\s*[-=]+>\s*\|([^|]+)\|\s*(.+)$/.exec(text) ?? [];
      const arrow = new RegExp(`^(.+?\\s*(?:${ARROW})\\s*.+?)(?:\\s*[:|]\\s*(.*))?$`, "u").exec(words ? `${a} -> ${b}: ${words}` : text);
      return { pairs: takeArrows(arrow?.[1] ?? ""), said: arrow?.[2] ?? "" };
    });
    // the ends are looked up once every item of the scene is known; "A -> B -> C" is two arrows, and the words are the last one's
    for (const [i, { from, to, both }] of pairs.entries()) scene.items.push(Object.assign(blank(line), { verb: "arrow", label: i === pairs.length - 1 ? clean(said) : "", both, target: [from, to].join("\u0000") }));
    if (pairs.length) return;
  }
  let parts = pipes(text);
  if (kind.items === "geo") {
    scene.earlier ??= mapped(all);
    const wrong = locate(item, clean(parts[0]), clean(parts[1] ?? ""), scene.earlier);
    return wrong ? problems.error("item", line, wrong.wrong, wrong.fix) : void scene.items.push(item);
  }
  // "**Private**: stays here" has its detail behind the bold words
  const [, icons, head, tail] = (kind.items === "plain" && parts.length < 2 && /^([^*]*)\*\*(.+?)(?::\*\*|\*\*\s*[:–—-])\s+(\S.*)$/.exec(text)) || [];
  if (head) parts = [`${icons}${head}`, tail];
  if (kind.items === "equals" || kind.items === "pair") {
    const sides = kind.items === "equals" ? (parts.length > 1 && takeSides(parts[0]).length > 1 ? [...takeSides(parts[0]), ...parts.slice(1)] : takeSides(text)) : takePair(parts);
    if (sides.length < 2) return bad(`no "${kind.items === "equals" ? "=" : "|"}" between left and right`);
    const cell = (text: string) => {
      const [icon, label] = findIcon(clean(text));
      return { icon, label };
    };
    // of three cells, the first is the name of the row
    if (sides.length > (kind.items === "pair" ? 3 : 2)) return bad("too many parts");
    if (sides.length > 2) item.left = cell(sides[1]);
    item.right = cell(sides.at(-1)!);
    parts = [sides[0], ""];
  }
  if (kind.items === "event") {
    // the emoji may stand in front of the time
    const [icon, rest] = takeIcon(clean(parts[0]));
    const [when, event] = takeTime(rest) ?? (parts.length > 2 ? [rest, ""] : []);
    if (!when || !(event || parts[1])) return bad("no time before the event");
    // "9:00 | Standup | 15 min", and with three parts the first is the time in any case
    const [name, detail = ""] = event && parts.length < 3 ? [event, parts[1]] : parts.slice(1);
    item.when = parts.length > 2 ? rest : when;
    parts = [`${icon} ${name}`, detail];
  }
  if (kind.items === "case") {
    // "- Ana: Out -> In" and "- Ana | Out -> In"
    const [front, ...more] = parts.map(clean);
    const [name, own] = masked(front, (text) => /^(.*?\S):\s+(\S.*)$/.exec(text)?.slice(1) ?? [text]);
    const [icon, label] = findIcon(name);
    if (!label && !icon) return bad("nothing to show");
    scene.items.push(Object.assign(item, { icon, label, behind: [...(own ? [own] : []), ...more] }));
    return;
  }
  if (kind.items === "clue") {
    const [front, ...more] = parts.map(clean);
    if (!front) return bad("nothing to find out");
    scene.items.push(Object.assign(item, { label: front, behind: more }));
    return;
  }
  if (kind.items === "clock") {
    const [gate, list = ""] = masked(clean(text), (text) => /^(?:before|until|by)\s+(.+?)\s*:\s+(\S.*)$/i.exec(text)?.slice(1) ?? []);
    if (gate) {
      // the first of them has to be done first
      const steps = /[>→⇒;]/u.test(list) ? list.split(/\s*(?:[-=]?>|→|⇒|;)\s*/u) : list.split(/\s*,\s+(?:and\s+|then\s+)*/i);
      for (const step of steps.filter(Boolean)) {
        const [icon, label] = findIcon(step);
        scene.items.push(Object.assign(blank(line), { verb: "step", target: gate, icon, label }));
      }
      return;
    }
    const [front, ...more] = parts.map(clean);
    const [icon, rest] = takeIcon(front);
    const free = /^(?:free\s*:\s*(\S.*)|(\S.*?)\s*:\s*free|(\S.*\sfree))$/i.exec(rest);
    const found = takeHours(rest);
    if (!found && free) return void (scene.opts.free = free[1] ?? free[2] ?? free[3]);
    if (!found) return bad("no time in front");
    const [, short, inside] = /^(.*\S)\s*\(([^()]*)\)$/.exec(found.rest || more[0] || "") ?? [];
    const named = found.rest || (more.shift() ?? "");
    // "15 min" behind it says how long it takes
    const long = minutesIn(inside ?? "") > 0 ? inside : more.find((part) => minutesIn(part) > 0);
    if (long && !found.hours.to) found.hours.long ??= minutesIn(long);
    const [mark, label] = findIcon(long === inside && short ? short : named);
    if (!label && !mark) return bad("a time without a name");
    scene.items.push(Object.assign(item, { icon: icon || mark, label, detail: more.filter((part) => part !== long).join(", "), hours: found.hours }));
    return;
  }
  if (kind.items === "slip") {
    const [front, ...more] = parts.map(clean);
    const [icon, rest] = takeIcon(front);
    const [, none] = /^(?:no|zero|none|nothing)\s+(\S.*)$/i.exec(rest) ?? [];
    const steps = rest.split(/\s*(?:[-=]?>|→|⇒)\s*/u).filter(Boolean);
    const found = steps.length > 1 || /^\d{1,2}[:.]\d\d\b/.test(rest) ? undefined : none ? { count: 0, percent: false, label: none } : takeCount(rest, () => undefined);
    if (found?.percent) return problems.error("item", line, `a printer prints whole things, not a share: "${text}"`, "- 1200 Failed orders; for a share: a stat, or a crowd of dots");
    if (found) {
      const [mark, label] = findIcon(found.label);
      if (!label) return bad("a number without a name");
      return void scene.items.push(Object.assign(item, { verb: "slip", icon: icon || mark, label, detail: more.join(", "), value: found.count, written: found.count.toLocaleString("en-US") }));
    }
    const [, time, after] = /^(\d{1,2}[:.]\d\d(?:\s?[ap]\.?m\b\.?)?|noon|midnight)\s*[:,–—-]?\s+(.+)$/i.exec(steps[0]) ?? [];
    const [, word, then] = time ? [] : (/^([^:]{1,28}):\s+(.+)$/.exec(steps[0]) ?? []);
    if (!time && !word && steps.length < 2 && !more.length) return bad("no number, and no lines");
    const slip = Object.assign(item, { verb: "slip", icon, label: time ?? word ?? "" });
    scene.items.push(slip, ...[after ?? then ?? steps[0], ...steps.slice(1)].map((step) => {
      const [icon, label] = findIcon(step);
      return Object.assign(blank(line), { verb: "line", icon, label, slip });
    }), ...more.filter(Boolean).map((label) => Object.assign(blank(line), { verb: "seal", label, slip })));
    return;
  }
  if (kind.items === "value") {
    const found = takeValue(parts);
    if (!found) return bad("no number");
    const [label, written, more] = found;
    if (more) problems.warn("item", line, `"${more}" is not shown: a bar has a name and a number`, `say it, or write "- ${label}, ${more}: ${written}"`);
    Object.assign(item, { value: numberIn(written), written: grouped(written, 4) });
    parts = [label, ""];
  }
  if (kind.items === "stat") {
    const [icon, rest] = takeIcon(clean(parts[0]));
    const found = parts.length > 1 ? [rest, ...parts.slice(1)] : takeFigure(rest);
    // "every minute | a child is born"
    if (!found || (Number.isNaN(numberIn(found[0])) && !readRate(found[0], ""))) return bad("no number, or no words after |");
    // four digits may be a year
    Object.assign(item, { value: numberIn(found[0]), written: grouped(found[0], 5) });
    parts = [`${icon} ${found[1]}`, found[2] ?? ""];
  }
  let name = clean(parts[0]);
  if (kind.items === "diagram") {
    // "at 30,60" (or "at 30": on the ground, "at -10": outside), "size 2", "x5" and "hidden" may follow the name in any
    // order, and also stand in a part of their own; what a time in a flow says is for finish() to find out
    const stage = scene.kind === "stage";
    const [rest, place] = takePlace(name, stage);
    const more = parts.slice(1).map((part) => takePlace(` ${part}`, stage));
    parts = [rest, ...parts.slice(1).filter((_, i) => more[i][0].trim())];
    name = rest;
    Object.assign(item, ...more.filter(([rest]) => !rest.trim()).map(([, place]) => place), place);
  }
  if (kind.items === "board" && /\s+hidden$/i.test(name)) [name, item.hidden] = [name.replace(/\s+hidden$/i, ""), true];
  const [icon, label] = kind.items === "board" ? takeIcon(name) : findIcon(name);
  Object.assign(item, { icon, label, detail: clean(parts[1] ?? "") });
  if (!item.label && !item.icon) return bad("nothing to show");
  scene.items.push(item);
}

/** What the maps before have shown. */
const mapped = (scenes: Scene[]): Item[] => scenes.flatMap(({ kind, items }) => (kind === "atlas" ? items : [])).filter(({ geo }) => geo).reverse();

/** Fills an item of a map with what a line says about it. */
function locate(item: Item, text: string, detail = "", earlier: Item[] = []): { wrong: string; fix: string } | undefined {
  const [icon, rest] = takeIcon(text);
  // what has been on a map once is known by its name
  const known = earlier.find(({ label, geo }) => /^(?:place|area|line)$/.test(geo!.kind) && label.toLowerCase() === rest.replace(/^(?:area|region|line|route)\s+/i, "").toLowerCase());
  if (known) return void Object.assign(item, { icon: icon || known.icon, label: known.label, detail, geo: known.geo });
  const flag = /^[\u{1F1E6}-\u{1F1FF}]{2}$/u.test(icon) ? countryCalled(icon) : undefined;
  // a flag alone is a country, too
  const found = geoOf(rest || (flag ? new Intl.DisplayNames(["en"], { type: "region" }).of(flag.code)! : icon));
  if ("wrong" in found) return found;
  const { geo } = found;
  const code = geo.kind === "country" ? countryCalled(geo.names![0])?.code ?? "" : "";
  Object.assign(item, { icon: icon || flagOf(code), label: found.label, detail: detail || (found.detail ?? ""), geo });
}

/** What a photo is called by its file: "photos/old_bridge.jpg", "old_bridge.jpg" and "old bridge". */
function fileNames(path: string): string[] {
  const file = path.replace(/^.*[\\/]/, "");
  return [path, file, file.replace(/\.\w+$/, "").replace(/[_-]+/g, " ")];
}

/** Whether this is somebody without a name tag, whose picture is called so: "the red fox" is "- :art/red-fox: at 30". */
const isDrawnAs = ({ label, art }: Item, name: string) => !label && Boolean(art) && art === name.toLowerCase().trim().replace(/^(?:the|an?)\s+/, "").replace(/\s+/g, "-");

/** All that a name can mean: those with this very label, or else with one that shares its words. More than one only if it
 *  fits them equally well, "Disk" for example "Disk space" and "Disk speed". */
export function itemsCalled(scene: Scene, name: string, among = scene.items): Item[] {
  // K and k are two things
  const term = scene.kind === "formula" && among.find(({ target }) => target === name.trim());
  if (term) return [term];
  const bare = (text: string) => takeIcon(text)[1].toLowerCase().trim();
  const plain = (text: string) => bare(text).replace(/[^\p{L}\p{N} ]/gu, "").replace(/\s+/g, " ").trim();
  // without the s of a plural
  const wordsOf = (text: string) => text.split(" ").map((word) => word.replace(/(?<=..)s$/, ""));
  /** Whether `part` stands in `words`; of its last word, the first letters are enough. */
  const has = (words: string[], part: string[], whole = false) => words.some((_, at) => part.every((word, i) => words[at + i] === word || (!whole && i === part.length - 1 && word.length > 1 && words[at + i]?.startsWith(word))));
  // {3-5} in a code scene means the lines, not the third item
  const span = scene.kind === "code" && /^L?(\d+)(?:\s*[-–]\s*L?(\d+))?$/i.exec(name.trim());
  const lit = span && among.find((item) => item.lines?.[0] === +span[1] && item.lines[1] === +(span[2] ?? span[1]));
  if (lit) return [lit];
  // "9 of ill: positive" goes by {9 of ill}, {ill positive} and {positive of ill}, and "10 ill" by {10 ill}
  const counted = ({ count, label, of }: Item) => (scene.kind !== "dots" ? [] : of ? [`${count} of ${of.label}`, `${count} of ${of.label} ${label}`, `${count} of the ${of.label}`, `${count} ${of.label} ${label}`, `${of.label} ${label}`, `${label} of ${of.label}`, `${count} ${label}`] : [`${count} ${label}`]);
  const labels = among.map((item) => [item.label, ...(item.also ?? []), ...counted(item), item.left?.label, item.right?.label, ...(item.target?.includes("\u0000") ? [] : scene.kind === "photos" ? fileNames(item.target!) : [item.target])].filter(Boolean) as string[]);
  const pick = (test: (label: string) => boolean) => among.filter((_, i) => labels[i].some((label) => test(label)));
  const same = pick((label) => bare(label) === bare(name));
  if (same.length && bare(name)) return same.slice(0, 1);
  if (/^#?\d+$/.test(name.trim())) return among.slice(Number(name.replace("#", "")) - 1).slice(0, 1);
  const wanted = plain(name);
  if (wanted) {
    const words = wordsOf(wanted);
    // "the big Cache" is the cache, but "API" is not "A"
    const within = (label: string) => plain(label).length > 1 && has(words, wordsOf(plain(label)), true);
    for (const test of [(l: string) => plain(l) === wanted, (l: string) => wordsOf(plain(l)).join(" ") === words.join(" "), (l: string) => has(wordsOf(plain(l)).slice(0, words.length), words), (l: string) => has(wordsOf(plain(l)), words), within]) {
      let found = pick(test);
      if (test === within && found.length > 1) {
        const long = (item: Item) => Math.max(...labels[among.indexOf(item)].filter(within).map((label) => plain(label).length));
        found = found.filter((item) => long(item) === Math.max(...found.map(long)));
      }
      if (found.length) return found.filter((item, i) => found.findIndex((other) => plain(other.label) === plain(item.label)) === i);
    }
  }
  // "to the 🌙". Somebody else with the same picture is not the one who is meant: "🧑 Ben" is not "🧑 Ana", and "🌙, 🦊" are two
  const [icon, rest] = takeIcon(name.replace(/^(?:(?:in|on)?to|on|in|at)\s+/i, "").replace(/^(?:the|an?)\s+/i, ""));
  if (icon) return /^(?:[,&+|]|->|and\b)/i.test(rest) ? [] : among.filter((item) => item.icon === icon && !(rest && item.label)).slice(0, 1);
  const drawn = among.filter((item) => isDrawnAs(item, rest));
  return drawn.filter((item, i) => drawn.findIndex((other) => other.icon === item.icon) === i);
}
/** Whether a mark begins with the name of something in the scene. That of a mere picture does not count if it may be a word for films: {rain} is rain,
 *  whatever else is there, but {split-face: hop} splits nothing. */
const beginsWithName = (scene: Scene, mark: string) => itemsCalled(scene, mark.split(/[\s:]/)[0]).some(({ label, target, art }) => label || target || art?.includes("-"));
/** The item that `name` means, if there is just one. */
export function findItem(scene: Scene, name: string, among = scene.items): Item | undefined {
  const found = itemsCalled(scene, name, among);
  return found.length === 1 ? found[0] : undefined;
}

/** Finds out who stands beside whom and who holds what, once everybody on the stage is known. */
function settle(scene: Scene, nodes: Item[], problems: Problems): void {
  for (let again = true; again; ) {
    again = false;
    for (const item of nodes) {
      if (item.near || item.was) continue;
      const found = takeHost(item.label, (name) => {
        const [icon, label] = takeIcon(name);
        return nodes.find((x) => x !== item && (label ? isCalled(x.label, label) || isDrawnAs(x, label) : Boolean(icon) && x.icon === icon));
      }, Boolean(item.at));
      if (!found) continue;
      const hosts = [found.near];
      while (hosts.at(-1)!.near) hosts.push(hosts.at(-1)!.near!);
      if (hosts.includes(item)) {
        problems.error("place", item.line, `"${item.label}" and "${found.near.label}" wait for each other`, "give one of them a place: at 30");
        return;
      }
      // "Copied key hidden near Thief"
      const [label, more] = takePlace(found.label, false);
      Object.assign(item, found, more, { label });
      again = true;
      // whoever holds something is drawn before it
      const [at, host] = [scene.items.indexOf(item), scene.items.indexOf(found.near)];
      if (host > at) scene.items.splice(host, 0, ...scene.items.splice(at, 1));
    }
  }
  for (const item of nodes) {
    const words = !item.at && !item.near && !item.was && leftover(item.label, nodes.filter((x) => x !== item).map((x) => x.label));
    if (words) problems.warn("place", item.line, `"${words}" is read as a part of the name`, "a place is: at 25 (on the ground), at 25,40 (in the air), at NAME (beside it) or on NAME (held or worn); then size 2, x5, hidden");
  }
}

/** Joins the arrows to their ends. */
function connect(scene: Scene, nodes: Item[], problems: Problems): void {
  // a scene of nothing but arrows names its boxes in them
  const bare = !nodes.length;
  const same = (text: string) => takeIcon(clean(text))[1].toLowerCase();
  for (const arrow of scene.items.filter((item) => item.verb === "arrow" && !item.was)) {
    const ends = arrow.target!.split("\u0000").map((name) => {
      const known = nodes.find((x) => same(x.label) === same(name) && same(name)) ?? (bare ? undefined : findItem(scene, name, nodes));
      const [icon, label] = findIcon(clean(name));
      if (known) {
        // "Resolver (asks)" and "Resolver asks" have words that belong to the arrow
        const more = same(name).startsWith(`${same(known.label)} `) && label.slice(known.label.length).trim();
        const inside = more && /^\((.+)\)$/.exec(more)?.[1];
        if (inside && !arrow.label) arrow.label = inside;
        else if (more) problems.warn("arrow", arrow.line, `"${name}" is taken for "${known.label}", and "${more}" is not shown`, "words for the arrow come after a colon: - A -> B: asks");
        return known;
      }
      const several = bare ? [] : itemsCalled(scene, name, nodes);
      if (several.length > 1) return void problems.error("arrow", arrow.line, `"${name}" can be ${several.map((x) => x.label).join(" or ")}`, "write the whole name");
      if (!bare && !icon) return void problems.error("arrow", arrow.line, `no item is called "${name}"`, `add "- ${name}" above, or use one of: ${nodes.map((x) => x.label).join(", ")}`);
      const made = Object.assign(blank(arrow.line), { icon, label });
      nodes.push(made);
      scene.items.splice(scene.items.indexOf(arrow), 0, made);
      return made;
    });
    Object.assign(arrow, { from: ends[0], to: ends[1], target: undefined });
  }
}

/** Checks what only a whole scene can show. */
function finish(scene: Scene, problems: Problems, dir: string, all: Scene[]): void {
  const kind = KINDS[scene.kind];
  if (scene.kind === "words") for (const { icon, label, detail, line } of scene.items) {
    if (!icon) problems.error("item", line, `"${label || detail}" is only read, and nothing is drawn for it`, "the narration is the picture here. A line with a dash brings a picture to some of its words: - ⏱️ four minutes");
    else if (detail) problems.warn("item", line, `"${detail}" is not shown: in large type, a picture has no text of its own`, "say it, or leave it out");
  }
  if (scene.kind === "edit") {
    const change = readEdit(scene.title);
    if ("wrong" in change) problems.error("edit", scene.line, change.wrong, change.fix);
    else {
      scene.edit = change;
      scene.title = sentence(change, false);
    }
    if (!scene.items.length) problems.error("edit", scene.line, "nothing shows that the sentence is wrong", "add what does, and who says so: - We've moved the picnic into the greenhouse. | the organiser");
  }
  if (scene.kind === "change") readChange(scene, problems);
  if (scene.kind === "choose") readChoice(scene, problems);
  if (scene.kind === "know") readKnow(scene, problems);
  if (scene.kind === "stat" && /^(?:on|early)$/.test(scene.opts.live ?? "")) {
    for (const item of scene.items) {
      const found = readRate(item.written!, item.label);
      if (!found) problems.error("item", item.line, `"${item.written} | ${item.label}" does not say how long that takes, and live: counts it`, "- 44 per second | lightning flashes, or - $5,600 a minute | spent on pets");
      else if (!found.label && !item.icon) problems.error("item", item.line, `nobody learns what happens ${item.written}`, "- 44 per second | lightning flashes");
      else Object.assign(item, found);
    }
    scene.sub ||= "Since this film began";
  }
  const last = visitBefore(scene, all);
  if (scene.kind === "drawing") {
    readDrawing(scene, dir, problems, last);
    if (last) settleBack(scene, last, problems);
    for (const item of scene.items) if (item.behind && scene.drawing) {
      const deed = askPart(scene, item, item.behind[0], (name) => findItem(scene, name));
      if ("wrong" in deed) problems.error("item", item.line, `${item.target}: ${deed.wrong}`, deed.fix);
      else item.deed = deed;
    }
  }
  else if (last) settleBack(scene, last, problems);
  readDial(scene, problems);
  if (scene.opts.sting) {
    const sting = playIn(`sting: ${scene.opts.sting}`)!;
    if ("wrong" in sting) problems.error("option", scene.line, sting.wrong, sting.fix);
    else scene.sounds.push({ name: sting.name, db: 0, t: -Infinity });
  }
  if (scene.opts.sound && scene.kind !== "clip") {
    // from the first picture of the scene on, all of it
    const [, name, long, softer] = /^(.*?)(?:\s+([\d.]+)\s*s?)?(?:\s+([-+−]?\d+(?:\.\d+)?)\s*dB)?$/i.exec(scene.opts.sound)!;
    const path = soundAt(dir, name, scene.line, problems);
    const media = path && existsSync(path) ? probe(path) : undefined;
    if (path && media?.sound) scene.sounds.push({ name: path, seconds: Math.min(media.seconds, Number(long) || Infinity), db: levelOf(softer, scene.line, problems), t: -Infinity });
    else if (path) problems.error("file", scene.line, media ? `sound: ${name} has no sound` : `sound: ${absent(dir, name)}`, "a file that begins with this scene; at a word of the narration, and for the sounds that are built in, use {sound: NAME}");
    delete scene.opts.sound;
  }
  if (kind.items === "board") readBoard(scene, all.slice(0, scene.index).filter(({ home }) => home || !scene.home), problems);
  // "- 1 📤 Send it", "- Step 1: Send it", "- 1 | Send it": the picture numbers the steps itself
  const numbers = /^(steps|list|recap)$/.test(scene.kind) ? scene.items.map((item) => /^(?:step\s+)?(\d+)(?:\s*[.):]\s*|\s+|$)/i.exec(item.label)) : [];
  if (numbers.length > 1 && numbers.every((found, i) => Number(found?.[1]) === i + 1)) scene.items.forEach((item, i) => {
    const rest = item.label.slice(numbers[i]![0].length);
    const [icon, label] = takeIcon(rest || item.detail);
    if (label && (!rest || icon || scene.kind === "steps")) Object.assign(item, { icon: item.icon || icon, label, detail: rest ? item.detail : "" });
  });
  if (scene.kind === "formula") {
    if (scene.opts.tex) scene.code = { lang: "tex", lines: [scene.opts.tex.replace(/^\$+|\$+$/g, "")] };
    const { tex, terms } = texOf(scene);
    if (!tex) problems.error("item", scene.line, "a formula scene without its formula", "put the TeX between ```tex and ```, or between $$ and $$");
    else for (const [i, item] of scene.items.entries()) if (!termsIn(tex, terms).some(({ term }) => term === i)) problems.error("item", item.line, `"${item.target}" is not in the formula`, `write it exactly as in: ${tex.length > 90 ? `${tex.slice(0, 88)}…` : tex}`);
  }
  if (scene.kind === "day") {
    const events = scene.items.filter(({ hours }) => hours);
    settleHours(events);
    for (const step of scene.items.filter(({ verb }) => verb === "step")) {
      const name = step.target!;
      step.gate = findItem(scene, name, events) ?? events.find(({ when, clock }) => name === when || (/^(?:noon|midday)$/i.test(name) && clock!.at === 720));
      step.target = undefined;
      if (!step.gate) problems.error("item", step.line, `before "${name}": no appointment is called that`, `use one of: ${events.map(({ label }) => label).join(", ") || "- 12:00 Code freeze"}`);
    }
    if (scene.opts.free) scene.items.push({ ...blank(scene.line), verb: "free", label: /\bfree\b/i.test(scene.opts.free) ? scene.opts.free : `${scene.opts.free} free` });
    delete scene.opts.free;
    if (!events.length && scene.items.length) problems.error("item", scene.line, "a day without a time", "add appointments: - 9:00 Standup");
  }
  const nodes = scene.items.filter((item) => !item.slip && (item.verb !== "arrow" || kind.items === "target"));
  if (kind.items === "diagram") {
    if (scene.kind === "stage") settle(scene, nodes, problems);
    else {
      // "Standup at 9" is a name. "at 20,30" is a place, and so is "at 80" if each of them has one; they have no use here
      const places = nodes.map((item) => takePlace(item.label));
      const all = nodes.length > 1 && places.every(([, { at }]) => at) && places.some(([, { at }]) => at![0] > 24);
      const placed = nodes.filter((_, i) => places[i][1].at && (all || !Number.isNaN(places[i][1].at![1])));
      for (const item of placed) item.label = places[nodes.indexOf(item)][0];
      if (placed.length) problems.warn("place", placed[0].line, "a flow finds its places itself", "take them away; layout: row, column, circle or hub; or make it a stage");
    }
    connect(scene, nodes, problems);
  }
  if (scene.kind === "atlas") {
    // an arrow may name a country that has no line of its own, or say where its ends are
    for (const arrow of scene.items.filter((item) => item.verb === "arrow" && !item.was)) {
      [arrow.icon, arrow.label] = takeIcon(arrow.label);
      arrow.target = arrow.target!.split("\u0000").map((name) => {
        const made = blank(arrow.line);
        // "Spain 37.2,-6.9 -> ..." begins at that harbour, and Spain is on the map already
        const [bare, [point]] = takePoints(clean(name));
        const listed = point && findItem(scene, bare, nodes);
        arrow.ends = [...(arrow.ends ?? []), listed ? point : undefined];
        if (listed) return listed.label;
        if (findItem(scene, name, nodes) || locate(made, clean(name), "", scene.earlier)) return name;
        if (!nodes.some((item) => item.label === made.label)) {
          nodes.push(made);
          scene.items.splice(scene.items.indexOf(arrow), 0, made);
        }
        return made.label;
      }).join("\u0000");
    }
    connect(scene, nodes, problems);
    const lost = wantedView(scene, scene.opts.view);
    if (typeof lost === "string") problems.error("option", scene.line, `view: "${lost}" is no item here, no country and no part of the world`, `names of countries, ${partNames().slice(0, 9).join(", ")}, world, globe, or a place and how much around it: 22,33.5 600 km`);
    const lit = nodes.flatMap(({ geo }) => (geo?.names ?? []).map((name) => countryCalled(name)?.code ?? ""));
    const doubts = scene.opts.source || last ? [] : disputed(lit);
    if (doubts.length) problems.warn("borders", scene.line, `not everybody agrees with these borders: ${doubts.join("; ")}`, "the map shows who is in control; tell the viewers so: source: Natural Earth, borders as controlled");
  }
  if (scene.kind === "chart") {
    const values = inOneUnit(scene.items.map((item) => item.written!), scene.opts.unit);
    if ("wrong" in values) problems.warn("units", scene.line, values.wrong, values.fix);
    else scene.items.forEach((item, i) => (item.value = values[i]));
  }
  if (scene.kind === "question" && scene.items.length) {
    const named = scene.opts.answer && (/^[a-f]$/i.test(scene.opts.answer) ? scene.items[scene.opts.answer.toLowerCase().charCodeAt(0) - 97] : findItem(scene, scene.opts.answer));
    if (named) named.correct = true;
    if (!scene.title) problems.error("question", scene.line, "the question is missing", "it is the title: ## question: Which one is longer?");
    if (scene.items.length < 2) problems.error("question", scene.line, "one answer is no choice", "give two to four");
    if (!scene.items.some(({ correct }) => correct)) problems.error("question", scene.line, scene.opts.answer ? `answer: ${scene.opts.answer} is none of the answers` : "no answer is marked as the right one", `write it like: - [x] ${scene.items[0].label}`);
    if (scene.opts.think && !(Number.parseFloat(scene.opts.think) >= 0 && Number.parseFloat(scene.opts.think) <= 20)) problems.error("option", scene.line, `think: ${scene.opts.think} is not a number of seconds from 0 to 20`);
  }
  if (scene.kind === "table") {
    // as an option they stand in one line
    if (scene.opts.columns && !scene.opts.columns.includes("\n")) {
      const names = scene.opts.columns.split(/\s*[|,]\s*/);
      // whoever counts the names of the rows as a column, too, gives it a name
      if (names.length > 1 && scene.items.length && Math.max(...scene.items.map(({ cells }) => cells!.length)) === names.length - 1) scene.corner = names.shift();
      scene.opts.columns = names.join("\n");
    }
    const columns = columnsOf(scene);
    for (const { cells, line, label } of scene.items) {
      if (cells!.length > columns.length) problems.error("item", line, `"${label}" has ${cells!.length} cells, and the table has ${columns.length} column${columns.length === 1 ? "" : "s"}`, "the first line names the columns: | | One | Two |");
      while (cells!.length < columns.length) cells!.push({ icon: "", label: "" });
    }
    const empty = columns.find((_, i) => scene.items.length && scene.items.every(({ cells }) => !cells![i]?.label && !cells![i]?.icon));
    if (empty) problems.warn("item", scene.line, `nothing stands in the column "${empty.label || empty.icon}"`, "after its name, each row has one cell for each column");
    if (columns.length > 5) problems.warn("dense", scene.line, `${columns.length} columns; more than 5 are hard to read`, "take the ones that matter, or split the scene");
    const names = [...columns, ...scene.items].map(({ label }) => label).filter(Boolean);
    const win = scene.opts.win && nearest(scene.opts.win, names);
    if (scene.opts.win && !win) problems.error("option", scene.line, `win: ${scene.opts.win} is neither a column nor a row`, `use one of: ${names.join(", ")}`);
    else if (win) scene.opts.win = win;
  }
  if (scene.kind === "race" && scene.items.length) {
    const names = scene.items.map(({ label }) => label);
    const win = scene.opts.win && (/^(none|nobody|no)$/i.test(scene.opts.win) ? "none" : nearest(scene.opts.win, names));
    if (scene.opts.win && !win) problems.error("option", scene.line, `win: ${scene.opts.win} is no lane`, `use one of: ${names.join(", ")}, none`);
    else if (win) scene.opts.win = win;
    const race = raceOf(scene);
    if ("wrong" in race) problems.error("units", scene.line, race.wrong, race.fix);
    else if (scene.items.some(({ legs }) => legs!.some(({ value }) => !(value > 0)))) problems.error("item", scene.items.find(({ legs }) => legs!.some(({ value }) => !(value > 0)))!.line, "something in this lane takes no time", "give every part an amount above 0");
    else if (scene.opts.follow && race.followed.some((leg) => leg < 0)) problems.warn("race", scene.line, `follow: ${scene.opts.follow} is not in every lane`, `use a name that is: ${scene.items[0].legs!.map(({ label }) => label).filter(Boolean).join(", ") || `- ${scene.items[0].label}: ${scene.opts.follow} ${scene.items[0].legs![0].written}`}`);
  }
  if (scene.kind === "dots" && scene.items.length) {
    const [first, ...others] = scene.items.filter((item) => !item.of);
    const inFirst = scene.items.filter((item) => item.of === first);
    const sum = [...others, ...inFirst].reduce((all, { count }) => all + count, 0);
    // "40 of the people are ill" is a group like any other, if somebody else is a part of it or stands beside it
    if (sum <= first.count && (others.length || inFirst.some((part) => scene.items.some((item) => item.of === part)))) for (const item of inFirst) item.of = undefined;
    else if (inFirst.length && others.length && others.reduce((all, { count }) => all + count, 0) <= first.count) problems.error("dots", inFirst[0].line, `${sum} are more than ${first.count} ${first.label}`, `say to which of the groups they belong: - ${Math.min(others[0].count, inFirst[0].count)} of ${others[0].label}: ${inFirst[0].label}`);
    const deep = scene.items.find((item) => item.of?.of);
    if (deep) problems.error("dots", deep.line, `${deep.of!.label} has a ring already, and there is no ring in a ring`, `count ${deep.of!.label} on its own line, without "of"`);
    const { groups, total, whole } = crowdOf(scene);
    if (total > MOST_DOTS) problems.error("dots", scene.line, `nobody can tell ${total} dots apart`, `up to ${MOST_DOTS}: tell it per 100 or per 1000`);
    for (const { count, parts, item } of groups) {
      const sum = parts.reduce((all, part) => all + part.count, 0);
      if (sum > count) problems.error("dots", parts.at(-1)!.line, `${parts.map((part) => part.written).join(" and ")} are more than ${count} ${item?.label ?? whole?.label ?? ""}`, "each dot has a place in one of them only");
    }
    const [, , where = ""] = /^(.+?)\s+(?:in|of)\s+(.+)$/i.exec(scene.opts.follow ?? "") ?? [];
    if (scene.opts.follow && !scene.items.some(({ label }) => where.toLowerCase().includes(label.toLowerCase()))) problems.warn("dots", scene.line, `follow: ${scene.opts.follow} does not say where`, `write it like: follow: You in ${groups[0].item?.label ?? "healthy"}${groups[0].parts[0] ? ` ${groups[0].parts[0].label}` : ""}`);
  }
  // a drawing without a name in it is there all the same
  if (kind.items !== "none" && !scene.items.length && !scene.postcard && !scene.drawing?.root.parts.length && !["shot", "clip", "code", "custom", "board", "formula", "edit", "words"].includes(scene.kind)) problems.error("item", scene.line, `this ${scene.kind} scene shows nothing`, `add lines such as: ${kind.example.split("\n").at(-1)}`);
  // a drawing has as many parts as it needs: only those with a name in the picture are to be followed
  const followed = nodes.filter(({ verb }) => verb !== "part").length;
  if (followed > kind.max && kind.max) problems.warn("dense", scene.line, `${followed} items; more than ${kind.max} are hard to follow`, "split the scene");
  // each file as it is found from here
  for (const item of scene.kind === "photos" ? scene.items : []) item.target = located(dir, item.target!);
  for (const key of ["image", "module", "file"]) if (scene.opts[key]) scene.opts[key] = scene.opts[key].replace(/^[^#]+/, (name) => located(dir, name));
  if (/\.\w+$/.test(scene.opts.bg ?? "")) scene.opts.bg = located(dir, scene.opts.bg);
  if (kind.fence && !scene.code.lines.length) {
    if (scene.opts.file && existsSync(join(dir, scene.opts.file))) scene.code = { lang: scene.opts.file.split(".").at(-1)!, lines: readFileSync(join(dir, scene.opts.file), "utf8").replace(/\r/g, "").trimEnd().split("\n").map(codeLine) };
    else problems.error("fence", scene.line, scene.opts.file ? absent(dir, scene.opts.file) : `a ${scene.kind} scene needs a \`\`\` block`, `like: ${kind.example.split("\n").slice(0, 3).join("⏎")}`);
  }
  for (const [key, value] of Object.entries(scene.opts)) {
    const words = VALUES[`${scene.kind} ${key}`];
    if (!words) continue;
    const plain = value.toLowerCase();
    // "win: After" means the column with that heading
    const column = key === "win" && ["left", "right"].find((side) => scene.opts[side] && takeIcon(scene.opts[side])[1].toLowerCase() === takeIcon(value)[1].toLowerCase());
    const word = column || [plain, SAME_WORD[plain]].find((x) => words.includes(x));
    if (word) scene.opts[key] = word;
    else problems.error("option", scene.line, `${key}: ${value} is unknown`, `use ${words.join(", ")}`);
  }
  if (scene.kind === "terminal") {
    // every command is an item, so that it is typed when the narration gets to it; what follows is its output
    const commands = takeCommands(scene.code.lines);
    scene.items.push(...commands.map(({ at, prompt, command }, i) => ({ ...blank(scene.line), label: command, prompt, lines: [at + 1, commands[i + 1]?.at ?? scene.code.lines.length] as [number, number] })));
    if (scene.code.lines.length && !scene.items.length) problems.error("terminal", scene.line, "no command in the block", 'start each command with "$ ", or with its prompt: "mysql> "; other lines are its output');
  }
  for (const item of scene.items) if (item.lines && item.lines[1] > scene.code.lines.length) problems.error("lines", item.line, `the code has ${scene.code.lines.length} lines, not ${item.lines[1]}`);
  for (const { target, line } of scene.kind === "photos" ? scene.items : []) {
    if (!existsSync(resolve(dir, target!))) problems.error("file", line, absent(dir, target!));
    else if (/\.(?:hei[cf]|tiff?)$/i.test(target!)) problems.error("file", line, `${target}: photos in this format cannot be read`, "save it as JPEG. macOS: sips -s format jpeg *.heic --out . Windows: open it in Photos, Save as");
  }
  for (const [name, line] of [...(scene.kind === "photos" ? scene.items.map((item) => [item.target!, item.line] as const) : []), ...[scene.opts.image, /\.\w+$/.test(scene.opts.bg ?? "") ? scene.opts.bg : ""].map((name) => [name, scene.line] as const)]) {
    if (name && existsSync(resolve(dir, name)) && !/\.(?:hei[cf]|tiff?)$/i.test(name) && !isPicture(resolve(dir, name))) problems.error("file", line, `${name} is no picture that can be read`, "open it in another program: it may be broken, or in a format that its name does not say; save it as JPEG or PNG");
  }
  for (const key of ["image", "module", ...(scene.kind === "clip" ? ["file"] : [])]) {
    // drift.ts#second is a function in drift.ts
    const named = key === "module" ? scene.opts.module?.split("#")[0] : scene.opts[key];
    if (kind.opts.includes(key) && scene.kind !== "title" && !scene.opts[key]) problems.error("option", scene.line, `a ${scene.kind} scene needs "${key}: FILE"`);
    else if (named && !existsSync(resolve(dir, named))) problems.error("file", scene.line, absent(dir, named), key === "image" ? "take it with: nv shot URL FILE.png" : key === "file" ? "record it with: nv record URL FILE.mp4" : "");
  }
  if (/^(?:none|no|off|plain|empty)$/i.test(scene.opts.bg ?? "")) {
    delete scene.opts.bg;
    scene.plain = true;
  }
  const { bg } = scene.opts;
  // two places at once, for those who are on the phone
  const both = bg?.includes("|") && scene.kind === "stage" ? bg.split(/\s*\|\s*/).filter(Boolean) : [];
  const nowhere = both.find((name) => !placeOf(name));
  if (both.length === 2 && !nowhere) scene.opts.bg = both.map((name) => placeOf(name)!).join(" | ");
  else if (both.length) problems.error("option", scene.line, nowhere ? `bg: ${nowhere} is no place` : `bg: ${bg} is more than two places`, `two of: ${Object.keys(BACKDROPS).join(", ")}`);
  else if (bg?.startsWith(":art/")) {
    const recipe = recipeOf(bg);
    if (!recipe || (!patterns.includes(recipe.subject) && !recipe.o.arrange)) problems.error("art", scene.line, "a backdrop needs a pattern or arrangement", "bg: :art/starry-night:   (nv help patterns)");
  }
  else if (bg && placeOf(bg)) scene.opts.bg = placeOf(bg)!;
  else if (bg && !/^#[\da-f]{6}$/i.test(bg) && !existsSync(resolve(dir, bg))) problems.error("option", scene.line, `bg: ${bg} is no place, #RRGGBB colour or image file`, `use one of: ${Object.keys(BACKDROPS).join(", ")}`);
  if (scene.kind === "clip" && scene.opts.file && existsSync(resolve(dir, scene.opts.file))) readClip(scene, resolve(dir, scene.opts.file), all, problems);
  const picture = scene.kind === "shot" && scene.opts.image ? resolve(dir, scene.opts.image) : "";
  const info = picture && existsSync(picture) && readInfo(picture, 0, 0);
  if (info) for (const item of scene.items) {
    if (!item.target) continue;
    // a `blur` that finds nothing would leave a secret readable, so this is an error and not a warning
    const found = item.verb === "blur" ? findAll(info, item.target) : findTarget(info, item.target);
    if (typeof found === "string") problems.error("target", item.line, `${item.verb} ${item.target}: ${found}`);
    else if (/^(?:keep|check)$/.test(item.verb!)) readKept(item, info, found as Exclude<typeof found, unknown[]>, scene, all, dir, problems);
    else if (item.verb === "blur" && !/^[\d.]+%?\s*,/.test(item.target) && info.unread?.length) problems.warn("blur", item.line, `${scene.opts.image} has ${info.unread.length > 1 ? "frames or drawings" : "a frame or a drawing"} at ${info.unread.slice(0, 3).map((r) => [r.x, r.y, r.w, r.h].map((n) => n * info.scale).join()).join(" and ")} whose words nobody could read, so ${item.target} may still be there`, "look at it. blur x,y,w,h covers an area; nv shot with hide= covers words in frames, too");
  }
  if (info && scene.items.some(({ verb }) => verb === "check")) onOneCard(scene, all, info, dir, problems);
  if (scene.opts.module && !scene.opts.module.split("#")[0].endsWith(".ts")) problems.error("module", scene.line, "a custom scene is a .ts file");
}

/** What a `clip` scene plays, and how. */
function readClip(scene: Scene, path: string, all: Scene[], problems: Problems): void {
  const { opts, line } = scene;
  const media = probe(path);
  if (!media || !(media.picture || media.sound)) return problems.error("file", line, `${opts.file} is neither a video nor a sound`);
  const number = (key: "from" | "to" | "speed", usual: number, low: number, high: number) => {
    const value = opts[key] === undefined ? usual : seconds(opts[key].replace(/x$/, ""));
    if (value >= low && value <= high + 0.1) return Math.min(value, high);
    problems.error("option", line, `${key}: ${opts[key]} is not a number from ${+low.toFixed(2)} to ${+high.toFixed(2)}`, key === "speed" ? "" : `${opts.file} is ${media.seconds.toFixed(1)} s long`);
    return usual;
  };
  // the same recording goes on where the scene before stopped it
  const before = all.slice(0, scene.index).findLast((s) => s.clip?.path === path)?.clip?.parts.at(-1)!.to ?? 0;
  const from = number("from", before < media.seconds - 0.2 ? before : 0, 0, media.seconds - 0.1);
  const to = number("to", media.seconds, from + 0.1, media.seconds);
  const speed = number("speed", 1, 0.25, 16);
  if (!media.sound && (opts.sound ?? "off") !== "off") problems.warn("clip", line, `${opts.file} has no sound`, "record it again with sound, or take sound: away");
  // a voice at another pace is hard to understand, so that has to be asked for
  const sound = media.sound ? ((opts.sound as "on") ?? (speed === 1 || !media.picture ? "on" : "off")) : "off";
  const [x, y, w, h] = opts.crop ? opts.crop.split(/\s*,\s*/).map((n, i) => Math.round(n.endsWith("%") ? (parseFloat(n) / 100) * (i % 2 ? media.height : media.width) : Number(n)) & ~1) : [0, 0, media.width & ~1, media.height & ~1];
  if (media.picture && !(x >= 0 && y >= 0 && w >= 16 && h >= 16 && x + w <= media.width + 1 && y + h <= media.height + 1)) return problems.error("option", line, `crop: ${opts.crop} does not lie in the picture`, `write crop: x,y,w,h in its ${media.width}x${media.height} pixels, or in %`);
  const quotes = scene.items.filter((item) => item.verb === "quote");
  scene.items = scene.items.filter((item) => item.verb !== "quote");
  scene.clip = {
    path, seconds: media.seconds, width: w, height: h, picture: media.picture, crop: opts.crop ? { x, y, w, h } : undefined, sound, speed, range: [from, to], parts: [{ start: NaN, from, to }],
    quotes: quotes.map(({ span, label, line }) => ({ from: span![0], to: span![1]!, text: label, line })),
  };
  const info: ShotInfo = readInfo(path, media.width, media.height);
  const states = [info.elements, ...(info.states ?? []).map(({ elements }) => elements)];
  for (const item of scene.items) {
    if (!item.target) continue;
    if (/^(?:keep|check)$/.test(item.verb!)) problems.error("item", item.line, `${item.verb} ${item.target}: this works on a screenshot, not in a recording`, "take a picture of that moment with nv shot, and show it in a shot scene");
    else if (!media.picture) problems.error("item", item.line, `${item.verb} ${item.target}: a sound has nothing to point at`, "only captions go with it: - 1-3.5 \"words\"");
    else if (item.verb === "blur" && !/^[\d.]+%?(\s*,\s*[\d.]+%?){3}$/.test(item.target)) problems.error("target", item.line, `blur ${item.target}: things move in a recording, so this could miss it`, "blur a fixed area: blur x,y,w,h. A page hides it best while it is recorded: nv record URL hide=TARGET OUT.mp4");
    else {
      const found = states.map((elements) => findTarget({ ...info, elements }, item.target!));
      if (found.every((at) => typeof at === "string")) problems.error("target", item.line, `${item.verb} ${item.target}: ${found.at(-1) as string}`);
    }
  }
}

/** In what is said: a {mark}, `[words](https://…)` or `[words](https://… "Title")`, or an address on its own, which may have
 *  brackets in it. */
const LINKS = /\{[^{}]*\}|\[([^\]]+)\]\(\s*<?(https?:\/\/(?:[^\s()<>]|\([^\s()]*\))+)>?(?:\s+["'“](.*?)["'”])?\s*\)|<?(https?:\/\/(?:[^\s()<>{}"]|\([^\s()]*\))*(?:[\w/]|\([^\s()]*\)))>?/g;

/** The turn that somebody means by "90", "-90°" or "by 90 degrees", and the angle by "to 90". */
function degrees(text: string, word: "by" | "to"): string | undefined {
  const [, said, angle] = /^(?:(by|to)\s+)?([+-]?\d+(?:\.\d+)?)\s*(?:°|deg(?:rees?)?)?$/i.exec(text) ?? [];
  return angle && (!said || said.toLowerCase() === word) && Math.abs(+angle) <= 3600 ? String(+angle) : undefined;
}

/** What a mark like {Key: rotate 90 in 1 s} asks for. A duration is optional, and written as for parts of a drawing. */
function movement(action: string, seconds: number): { arg: string; long: number } | undefined {
  const { rest: arg, long = seconds } = timed(action.replace(/^\S+\s*/, ""));
  return long >= 0.05 && long <= 60 ? { arg, long } : undefined;
}

/** Turns {marks} into cues for the voice, and remembers what each one is for. */
function readMarks(scene: Scene, text: string, line: number, marks: Mark[], problems: Problems, dir: string): string {
  // in large type, **these words** are marked; anywhere else the stars mean nothing
  const strong = (on: string) => `{cue:m${marks.push({ scene: scene.index, item: null, verb: "strong", arg: on, line }) - 1}}`;
  const starred = scene.kind === "words" ? text.replace(/(\*\*|__|\*)(?=[^\s*])(.+?)(?<=[^\s*])\1([.,!?;:…”"’')]*)/g, (_, _stars, inner: string, after: string) => `${strong("on")}${inner}${after}${strong("")}`) : text;
  // {\hat{x}}: braces inside of a mark belong to the TeX in it
  const nested = starred.replace(/\{((?:[^{}]|\{[^{}]*\})*)\}/g, (_, inner: string) => `{${inner.replaceAll("{", "\uE000").replaceAll("}", "\uE001")}}`);
  // [the guide](https://...) is spoken as "the guide", and the page made by `nv page` links it at that word
  const linked = nested.replace(LINKS, (all: string, words?: string, to?: string, title?: string, alone?: string) => {
    const [url, label] = alone ? [alone, shorten(alone)] : [to, words];
    return url && label ? `{cue:m${marks.push({ scene: scene.index, item: null, verb: "link", arg: `${url} ${clean(title || label)}`, line }) - 1}}${label}` : all;
  });
  for (const [, word, sound] of linked.matchAll(/\[([^\]]*)\]\((\/[^)]*\/)\)/g)) if (noSound(sound)) problems.error("mark", line, `[${word}](${sound}) has a sign that stands for no sound: ${noSound(sound)}`, `or write it in English syllables: [${word}](=ta-weel)`);
  const spoken = linked.replace(/\{(?!cue:m\d+\})([^{}]*)\}/g, (_, inner: string, place: number) => {
    const mark = inner.trim().replaceAll("\uE000", "{").replaceAll("\uE001", "}");
    const called = scene.items.some((item) => item.label.toLowerCase().startsWith(mark.toLowerCase()));
    const yours = called ? undefined : finds(TURN, mark)[1];
    if (yours !== undefined) {
      const [, digits, label = ""] = /^(\d*\.?\d+)\s*(?:s|secs?|seconds?)?\s*(?:$|[:|,]\s*(.*)$)/i.exec(yours) ?? ["", "6", yours];
      const long = Number(digits);
      if (long < 2 || long > 30) problems.error("mark", line, `{${mark}}: ${long} seconds are ${long < 2 ? "too few to do anything" : "too long for a film that nobody can hurry"}`, "from 2 to 30: {your turn 8}. On the page, viewers can take as long as they want");
      return `{cue:m${marks.push({ scene: scene.index, item: null, verb: "turn", arg: clean(label), line }) - 1}}{pause:${Math.min(30, long)}}`;
    }
    const rest = called ? undefined : PAUSE.exec(mark)?.[1];
    if (rest !== undefined) {
      const [, digits, unit] = /^(\d*\.?\d+)\s*(ms|s|secs?|seconds?)?$/i.exec(rest || "0.6") ?? [];
      const long = Number(digits) / (/^ms$/i.test(unit ?? "") ? 1000 : 1);
      if (long <= 30) return `{pause:${long}}`;
      problems.error("mark", line, `{${mark}}: ${long ? `a pause of ${long} seconds` : "for how long"}?`, "write the seconds: {pause 1.5}");
      return "";
    }
    if (VOICE_MARK.test(mark)) return `{${mark.replace(/^(speed|voice)\s*[ :=]\s*/, "$1:")}}`;
    const diagram = KINDS[scene.kind].items === "diagram";
    let [name, action] = splitMark(mark, scene.items);
    if (diagram || scene.kind === "board") [name, action] = inOrder(name, action, scene.items, diagram ? (word) => Object.hasOwn(ACTS, word) || isDeed(word) : isBoardDeed);
    const add = (item: Item | null, verb: string, arg: string, more?: Partial<Pick<Mark, "inside" | "side" | "also" | "how" | "direction" | "long" | "pairs" | "brief">>) => `{cue:m${marks.push({ scene: scene.index, item, verb, arg, line, ...more }) - 1}}`;
    const [, swing] = (!called && /^phase(?:\s*[:=]\s*|\s+)(.*)$/i.exec(mark)) || [];
    if (swing !== undefined) {
      const phase = movement(`phase ${swing}`, 2);
      const angle = phase && degrees(phase.arg, "to");
      const bg = recipeOf(scene.opts.bg ?? "");
      if (bg && angle) {
        // the finish called water has waves, too
        if (!bg.o.arrange && !bg.o.style?.split("+").includes("water") && ![bg.subject, bg.o.texture].some((name) => patterns.includes(name) && !still.includes(name))) problems.warn("mark", line, `{${mark}}: nothing in :art/${bg.subject}: moves with the phase`, "take another pattern, such as aurora or water, or repeat a picture: :art/leaf,arrange=ring:");
        return add(null, "phase", angle, { long: phase.long });
      }
      // {Phase 2: glow} is for a step of a plan that is called so
      if (!scene.drawing && !scene.items.some(({ label }) => /^phase\b/i.test(label))) {
        problems.error("mark", line, `{${mark}} needs a pattern backdrop, an angle, and 0.05 to 60 seconds`, "bg: :art/julia:   then {phase 90 in 3 s}");
        return "";
      }
    }
    // without its file the scene has an error already
    if (scene.kind === "clip" && !scene.clip && /^play\b/i.test(mark)) return "";
    const play = scene.clip && /^play\b\s*:?\s*(?:(?:from\s+)?([\d:.]+))?\s*(?:(?:-|–|to)\s*([\d:.]+))?$/i.exec(mark);
    if (play) {
      const { parts, range } = scene.clip!;
      const first = !marks.some((m) => m.scene === scene.index && m.verb === "play");
      const from = play[1] ? seconds(play[1]) : first ? range[0] : parts.at(-1)!.to;
      const to = play[2] ? seconds(play[2]) : range[1];
      if (!(from >= 0 && to > from + 0.05 && to <= scene.clip!.seconds + 0.1)) problems.error("mark", line, `{${mark}}: there is nothing from second ${+from.toFixed(2)} to ${+to.toFixed(2)}`, `${scene.opts.file} has ${scene.clip!.seconds.toFixed(1)} s`);
      else {
        if (first) parts.length = 0;
        parts.push({ start: NaN, from, to: Math.min(to, scene.clip!.seconds) });
        return add(null, "play", "");
      }
      return "";
    }
    if (!called && /^(?:poster|thumbnail)$/i.test(mark)) return add(null, "poster", "");
    const played = called || beginsWithName(scene, mark) ? undefined : playIn(mark);
    if (played && "wrong" in played) {
      problems.error("mark", line, `{${mark}}: ${played.wrong}`, played.fix);
      return "";
    }
    // while the audience laughs, nobody goes on
    if (played) return `${add(null, "sound", JSON.stringify([played.name, null, 0]))} {pause:${played.wait}}`;
    // a stop of the dial
    if (stopOf(scene, mark) >= 0) return add(null, "dial", String(stopOf(scene, mark)));
    const shot = called ? undefined : masked(mark, cutIn);
    const zoom = shot?.whom ?? finds(/^zoom\b\s*:?\s*(.*)$/i, mark)[1] ?? (/^zoom(?:\s+(?:in|on|to))?$/i.test(action) ? name : undefined);
    if ((scene.kind === "question" || scene.choice) && /^(?:the\s+)?(?:answer|solution|reveal)\b/i.test(mark)) return add(null, "answer", "");
    if (scene.edit) {
      if (/^(?:edit|correct|correction|fix|strike|pen|pencil)$/i.test(mark)) return add(null, "edit", "");
      if (/^read$/i.test(mark)) return add(null, "read", "");
      const [, was, now] = /^(?:(claim|draft|before|old|wrong)|(corrected|after|new|now|right|sentence))$/i.exec(mark) ?? [];
      if (was || now) {
        const text = sentence(scene.edit, Boolean(now));
        // the writer has written it down, too
        const twice = clean(linked.slice(place + inner.length + 2)).toLowerCase().startsWith(text.slice(0, -1).toLowerCase());
        return `${now ? add(null, "read", "") : ""}${twice ? "" : text}`;
      }
    }
    if (scene.change) {
      const [, before] = /^(?:the\s+)?(?:(old|before|was)|new|now|after|change|changes)(?:\s+rule)?$/i.exec(mark) ?? [mark, undefined];
      if (before || /^(?:the\s+)?(?:new|now|after|changes?)(?:\s+rule)?$/i.test(mark)) return add(null, before ? "old" : "new", "");
    }
    const view = scene.choice && viewCalled(scene, mark);
    if (view !== undefined) return add(null, "view", String(view));
    if (scene.know) {
      const [, other, cover] = /^(?:(replay|rewind|again|what if|other)|(cover|curtain|close)|open|uncover)$/i.exec(mark) ?? [];
      if (other || cover || /^(?:open|uncover)$/i.test(mark)) return add(null, other ? "replay" : cover ? "cover" : "open", "");
    }
    const old = called ? undefined : /^bet$/i.test(mark) ? [": is gone: a film no longer stops to ask", "take it out; {pause 1.5} leaves time to think"] : /^(?:the\s+)?answer$/i.test(mark) ? [" belongs to a question scene, or to a choose", "take it out; what comes at a word needs the {Name} of an item"] : undefined;
    if (old) {
      problems.error("mark", line, `{${mark}}${old[0]}`, old[1]);
      return "";
    }
    // of a race: when the clock starts, and what it shows
    const [, go, shows] = (scene.kind === "race" && /^(?:(go|start)|(?:clock|time|at)\b\s*:?\s*(\d.*))$/i.exec(mark)) || [];
    if (go || shows) {
      const race = shows ? onOneScale([...scene.items.flatMap(({ legs }) => legs!.map(({ written }) => written)), shows], scene.opts.unit) : undefined;
      if (race && "wrong" in race) problems.error("mark", line, `{${mark}}: ${race.wrong}`, race.fix);
      return add(null, "clock", String(race && "values" in race ? race.values.at(-1) : 0));
    }
    // of a crowd: only some of them, or all again
    const [, only, all] = (scene.kind === "dots" && /^(?:(?:only|just)\b\s*:?\s*(?:the\s+)?(\S.*)|(all|everybody|everyone)\b.*)$/i.exec(mark)) || [];
    if (only || all) {
      const item = only ? findItem(scene, only) : null;
      if (item === undefined) problems.error("mark", line, `{${mark}}: nobody is called "${only}"`, `groups here: ${[...new Set(scene.items.map(({ label }) => label))].join(", ")}`);
      return add(item ?? null, "zoom", "");
    }
    const known = () => `items here: ${scene.items.map((x) => (x.verb === "term" ? x.target : x.label || x.target) || nameOf(x)).join(", ") || "none"}`;
    /** What is wrong with a name that means no item. */
    const doubt = (name: string) => {
      const several = itemsCalled(scene, name);
      // two pictures may have the same name, but never the same number
      return several.length > 1 ? `{${mark}} can mean ${several.map((item) => (item.art && !item.label ? `#${scene.items.indexOf(item) + 1}` : nameOf(item))).join(" or ")}` : `{${mark}} names no item`;
    };
    if (zoom !== undefined) {
      // {zoom Browser, Cache}: both of them, unless that is the name of one
      const named = scene.items.some(({ label }) => label.toLowerCase() === zoom.trim().toLowerCase());
      const all = named ? [] : listed(zoom, /\s*(?:,|&|\+|->|\band\b)\s*/i).map((one) => findItem(scene, one));
      const item = /^(out)?$/i.test(zoom) ? null : findItem(scene, zoom);
      const how = shot && { how: shot.how };
      if (all.length > 1 && !all.includes(undefined)) return add(all[0]!, "zoom", "", { also: all.slice(1) as Item[], ...how });
      if (item === undefined && scene.kind === "atlas" && typeof wantedView(scene, zoom) !== "string") return add(null, "zoom", zoom);
      if (item === undefined) problems.error("mark", line, doubt(zoom), known());
      return add(item ?? null, "zoom", "", how);
    }
    if (/^next$/i.test(mark)) return add(null, "next", "");
    // whatever has the name of an item means that
    const direction = called || beginsWithName(scene, mark) ? undefined : readDirection(scene, mark, findItem);
    if (direction && "wrong" in direction) {
      problems.error("mark", line, `{${mark}}: ${direction.wrong}`, direction.fix);
      return "";
    }
    if (direction) return add(null, direction.verb, "", { direction });
    if (scene.kind === "day" && /^(?:all|everything|(?:the\s+)?(?:whole\s+)?day)$/i.test(mark)) return add(null, "all", "");
    const free = scene.kind === "day" && /^(?:the\s+)?(?:gap|free time|time left)\b\s*:?\s*(?:(after|before)\s+(.+))?$/i.exec(mark);
    if (free) {
      const named = free[2] ? findItem(scene, free[2], appointments(scene)) : undefined;
      const gap = free[2] && !named ? { wrong: "no such appointment", fix: known() } : gapOf(scene, free[1]?.toLowerCase() ?? "", named, linked.slice(0, place), linked.slice(place));
      if ("wrong" in gap) {
        problems.error("mark", line, `{${mark}}: ${gap.wrong}`, gap.fix);
        return "";
      }
      const item = Object.assign(blank(line), { verb: "gap", label: longShown(gap.minutes), gap });
      scene.items.push(item);
      return `${add(item, "cue", "")}${longSaid(gap.minutes)}`;
    }
    if (/^(?:the\s+)?limit$/i.test(mark) && scene.opts.limit && scene.kind === "stage") return add(null, "limit", "");
    // "Sound" may be the name of an item, too
    const [, word = "", colon, what = "", long] = /^(sound(?: effect)?|sfx|fx|audio|play)\b\s*(:?)\s*(\S.*?)(?:\s+([\d.]+)\s*s?)?$/i.exec(mark.replace(/\s[-+−]?[\d.]+\s*dB$/i, "")) ?? [];
    const [, softer] = /\s([-+−]?\d+(?:\.\d+)?)\s*dB$/i.exec(mark) ?? [];
    if (word && !scene.items.some((item) => item.label.toLowerCase().startsWith(word.toLowerCase()) && (!colon || Object.hasOwn(ACTS, what.split(" ")[0])))) {
      const known = SOUND_NAMES.find((x) => x === soundOf(what));
      const path = known ?? soundAt(dir, what, line, problems);
      if (!path) return "";
      if (!known && !existsSync(path)) problems.error("mark", line, `{${mark}}: ${/\.\w+(#\w+)?$/.test(what) ? absent(dir, what) : `no sound "${what}"`}`, `use a file, or ${SOUND_NAMES.join(" ")}`);
      else if (!known && !probe(path)?.sound) problems.error("mark", line, `{${mark}}: ${what} has no sound`);
      return add(null, "sound", JSON.stringify([path, Number(long) || null, levelOf(softer, line, problems)]));
    }
    if (/^music\b/i.test(mark) && !findItem(scene, "music")) {
      problems.error("mark", line, `{${mark}}: music belongs to a whole scene`, "put it on a line of its own under the heading: music: off");
      return "";
    }
    const [pair] = scene.items.some((x) => x.label && x.label === name) ? [] : takeArrows(name);
    if (scene.kind === "board") {
      const done = pair && !action ? actOn(scene, pair.from, `to ${pair.to}`, line) : actOn(scene, name, action, line, (now) => changeArt(now, action, line, problems, dir));
      if ("item" in done) {
        const { rest, long } = timed(action);
        if (long !== undefined && done.verb === "to") problems.warn("mark", line, `{${mark}}: "${action.slice(rest.length).trim()}" changes nothing`, "on a board, everything takes the time that one needs to see it");
        return add(done.item, done.verb, done.arg, { pairs: done.pairs, brief: done.brief });
      }
      problems.error("mark", line, `{${mark}}: ${done.wrong}`, done.fix);
      return "";
    }
    if (scene.kind === "drawing" && scene.drawing) {
      // {fan, coil: glow}: the same for several of them
      const several = name.split(/\s*(?:,|\+|&|\band\b)\s*/i).filter(Boolean).map((one) => findItem(scene, one));
      const parts = several.length > 1 && !several.includes(undefined) ? several : [findItem(scene, name)];
      if (!parts.length || parts.includes(undefined)) {
        problems.error("mark", line, `{${mark}}: the drawing has no part "${name}"`, known());
        return "";
      }
      return (parts as Item[]).map((part) => {
        if (!action) return part.verb === "name" ? add(part, "cue", "") : add(part, "glow", "once");
        const deed = askPart(scene, part, action, (name) => findItem(scene, name));
        if (!("wrong" in deed)) return add(part, deed.verb, deed.arg, deed.long ? { long: deed.long } : undefined);
        problems.error("mark", line, `{${mark}}: ${deed.wrong}`, deed.fix);
        return "";
      }).join("");
    }
    const ends = pair && [pair.from, pair.to].map((name) => findItem(scene, name));
    const between = (a?: Item, b?: Item) => scene.items.find((x) => x.from && x.from === a && x.to === b);
    let item = ends ? (between(ends[0], ends[1]) ?? [between(ends[1], ends[0])].find((x) => x?.both || pair.both)) : findItem(scene, name);
    // two groups may be called "positive": the second {positive} is the other one
    if (item?.of && !action && name.trim().toLowerCase() === item.label.toLowerCase()) item = scene.items.find((other) => other.of && other.label === item!.label && !marks.some((mark) => mark.item === other)) ?? item;
    // without an arrow between them it is a way to go
    if (!item && scene.kind === "stage" && !action && ends?.every(Boolean)) [item, action] = [ends[0], `to ${pair!.to}`];
    if (!item) {
      problems.error("mark", line, ends ? `{${mark}} names no arrow` : doubt(name), ends?.every(Boolean) ? `add the arrow: - ${pair!.from} -> ${pair!.to}` : known());
      return "";
    }
    let [, verb = "", arg = ""] = /^(\S+)\s*(.*)$/s.exec(action) ?? [];
    let inside: boolean | undefined;
    let side: Item["side"];
    let lasts: number | undefined;
    const changed = diagram && !item.from ? changeArt(seenAs(item, marks), action, line, problems, dir) : undefined;
    if (changed) return add(item, "swap", changed.arg, changed);
    if (changesArt(action)) {
      problems.error("mark", line, diagram ? `{${mark}}: ${nameOf(item)} is no drawn picture` : `{${mark}}: only what is on a stage, a flow or a board changes`, diagram ? `- :art/person: ${nameOf(item)}   (nv help art); a smiley changes with {${nameOf(item)}: swap 😱}` : `write {${name}} to show it at this word`);
      return "";
    }
    if (diagram && action) {
      if (/^(?:flip|orbit)$/i.test(verb) || (/^(?:rotate|turn)$/i.test(verb) && /\d/.test(arg))) {
        verb = verb.toLowerCase().replace("turn", "rotate");
        const move = movement(action, verb === "orbit" ? 3 : 0.7);
        const pivot = verb === "orbit" && move?.arg ? findItem(scene, move.arg.replace(/^(?:around|round)\s+/i, "")) : undefined;
        const how = item.from || !move ? undefined
          : verb === "orbit" ? scene.kind === "stage" && pivot && pivot !== item && !pivot.from ? nameOf(pivot) : undefined
          : verb === "rotate" ? degrees(move.arg, "by") : /^(horizontal|vertical)(?:ly)?$/i.exec(move.arg || "horizontal")?.[1].toLowerCase();
        if (!how) {
          problems.error("mark", line, `{${mark}} is no valid move`, `${ACTS[verb]}   orbit another actor on stage, durations from 0.05 to 60 seconds`);
          return "";
        }
        return add(item, verb, how, { long: move!.long });
      }
      const went = marks.findLast((mark) => mark.item === item && mark.verb === "to")?.arg ?? "";
      const host = went ? findItem(scene, went) : item.near;
      const read = (text: string) => readDeed(item!, text, (name) => findItem(scene, name), /^-?[\d.]/.test(went) ? Number.parseFloat(went) : (host?.at ?? item!.at ?? [50])[0]);
      // "to Door in 3 s", "walks slowly to 60": a way takes as long as that
      const time = timed(action.replace(/^(.*?)\bslowly\s+(?=\S)(.*)$/is, "$1$2 slowly"));
      const way = time.long === undefined ? undefined : read(time.rest);
      if (way?.verb === "to" && !(time.long! >= 0.05 && time.long! <= 60)) {
        problems.error("mark", line, `{${mark}} is no valid move`, "durations from 0.05 to 60 seconds");
        return "";
      }
      if (way?.verb === "to") lasts = time.long;
      ({ item, verb, arg, inside, side } = lasts ? way! : read(action));
    }
    const acts = `actions: ${[...Object.keys(ACTS), ...(diagram && !item.from && recipeOf(seenAs(item, marks)) ? ["face sad", "art hat=cap"] : [])].join(" ")}`;
    // only a smiley can put on another face; on a raccoon it is a feeling, which belongs into a bubble
    if (verb === "swap" && isFace(arg) && alive(item.icon) && !isFace(item.icon)) verb = "say";
    if (verb && !Object.hasOwn(ACTS, verb)) problems.error("mark", line, `{${mark}}: no action "${verb}"`, acts);
    else if (verb && !diagram) problems.error("mark", line, `{${mark}}: only flow and stage items act`, `write {${name}} to show it at this word`);
    else if (verb === "to" && !/^-?\d+(\.\d+)?(\s*[, ]\s*\d+(\.\d+)?)?$/.test(arg) && !findItem(scene, arg)) problems.error("mark", line, `{${mark}}: "${arg}" is neither an item nor a place like 60 or 60,40`, known());
    else if (verb === "becomes" && !takeIcon(arg)[0]) problems.error("mark", line, `{${mark}}: what does it look like?`, `with an emoji: {${nameOf(item)}: becomes 🗄️ ${arg}}`);
    else if (verb === "swap" && !takeIcon(arg)[0]) problems.error("mark", line, `{${mark}}: "${arg}" is no emoji`, `like {${nameOf(item)}: swap 😱}`);
    else if (verb === "say" && !arg) problems.error("mark", line, `{${mark}}: what do they say?`, `like {${nameOf(item)}: say "Hi!"}`);
    else if (diagram && verb && !ACTS[verb] && arg && !IDLE.test(arg) && !/^[\d.]+$/.test(arg)) {
      // {Ana: hide Ben} would hide her
      const other = findItem(scene, arg.replace(/^(?:at|to|with|for|by)\s+/i, ""));
      if (other && other !== item) problems.error("mark", line, `{${mark}} is about "${nameOf(item)}": "${verb}" takes nobody else`, `write {${nameOf(other)}: ${verb}}, or a mark for each`);
      else problems.warn("mark", line, `{${mark}}: "${arg}" changes nothing`, `"${verb}" takes nothing after it; ${acts}`);
    } else if (!verb && diagram) {
      const [said, label] = [name, item.label].map((text) => takeIcon(text)[1].toLowerCase().replace(/^(?:the|an?)\s+/, ""));
      if (label && said.startsWith(`${label} `)) problems.warn("mark", line, `{${mark}} only means "${item.label}": nobody knows "${said.slice(label.length + 1)}"`, acts);
    }
    // from here on it can be called by both names
    if (verb === "becomes") (item.also ??= []).push(takeIcon(arg)[1]);
    // whoever has a body is met, not entered
    return add(item, verb || "cue", unquote(arg), { inside: inside && !alive(findItem(scene, arg)?.icon ?? ""), side, long: lasts });
  });
  return spoken.replace(/\*\*(\S.*?)\*\*/g, "$1").replace(/(^|\s)\*(\S.*?)\*(?=[\s.,;:!?]|$)/g, "$1$2").replace(/`([^`]+)`/g, "$1").replace(/\s+/g, " ").trim();
}

/** Lets the voice wait before the answer. If no mark says where that is, it comes after the last question that is asked. */
function toThink(scene: Scene, marks: Mark[]): void {
  const wait = thinkOf(scene) ? `{pause:${thinkOf(scene)}}` : "";
  const known = marks.findIndex((mark) => mark.scene === scene.index && mark.verb === "answer");
  if (known >= 0) {
    // a pause of the writer's own is long enough
    scene.prose = scene.prose.map((text) => text.replace(new RegExp(`(\\{pause:[\\d.]+\\}\\s*)?\\{cue:m${known}\\}`), (all, own?: string) => (own ? all : `${wait}${all}`)));
    return;
  }
  const cue = `${wait}{cue:m${marks.push({ scene: scene.index, item: null, verb: "answer", arg: "", line: scene.line }) - 1}}`;
  for (let i = scene.prose.length - 1; i >= 0; i--) {
    const text = scene.prose[i];
    const end = text.lastIndexOf("?") + 1;
    const later = /[\p{L}\p{N}]/u.test(text.slice(end).replace(/\{[^{}]*\}/g, ""));
    if (!end || !(later || i < scene.prose.length - 1)) continue;
    if (later) scene.prose[i] = `${text.slice(0, end)} ${cue} ${text.slice(end).trim()}`;
    else scene.prose[i + 1] = `${cue} ${scene.prose[i + 1]}`;
    return;
  }
  scene.prose[scene.prose.length - 1] += ` ${cue} {pause:1.6}`;
}

/** Leaves the pencil its time between {edit} and the corrected sentence. Without {edit}, it works in the silence before that sentence. */
function toCorrect(scene: Scene, marks: Mark[]): void {
  const [pencil, read] = ["edit", "read"].map((verb) => marks.findIndex((mark) => mark.scene === scene.index && mark.verb === verb));
  if (read < 0) return;
  const wait = (before: string) => (scene.prose = scene.prose.map((text) => text.replace(`{cue:m${read}}`, `${before}{cue:m${read}}`)));
  if (pencil < 0) return void wait(`{cue:m${marks.push({ scene: scene.index, item: null, verb: "edit", arg: "", line: scene.line }) - 1}}{pause:${WORKS}} `);
  const all = scene.prose.join(" ");
  const between = all.slice(all.indexOf(`{cue:m${pencil}}`), all.indexOf(`{cue:m${read}}`));
  const pauses = [...between.matchAll(/\{pause:([\d.]+)\}/g)].reduce((sum, [, long]) => sum + Number(long), 0);
  // about three words in a second
  const long = pauses + between.replace(/\{[^{}]*\}/g, " ").split(/\s+/).filter(Boolean).length * 0.33;
  if (long < WORKS - 0.1) wait(`{pause:${(WORKS - long).toFixed(2)}} `);
}

/** Settings with their defaults from `type` and `approach`; numbers as numbers. */
function check(given: Record<string, string>, problems: Problems): Video["settings"] {
  const choose = (key: string, options: string[]) => {
    if (!options.includes(given[key]) && options.includes(given[key].toLowerCase())) given[key] = given[key].toLowerCase();
    if (given[key] && !options.includes(given[key])) {
      problems.error("setting", 1, `${key}: ${given[key]} is unknown`, `use ${nearest(given[key], options) ? `${nearest(given[key], options)}; all: ` : ""}${options.join(", ")}`);
      given[key] = "";
    }
  };
  choose("type", Object.keys(TYPES));
  choose("approach", Object.keys(APPROACHES));
  choose("look", LOOK_NAMES);
  choose("motion", ["calm", "lively", "bouncy"]);
  if (!given.size || !sizeOf(given.size)) choose("size", [...Object.keys(SIZES), "or WIDTHxHEIGHT like 1080x1350 (sides of 320 to 3840)"]);
  choose("captions", ["on", "off", "file"]);
  choose("sounds", ["on", "off"]);
  choose("laughs", ["on", "off"]);
  if (given.length && !lengthOf(given.length)) problems.error("setting", 1, `length: ${given.length} is no length`, "write it like 90 s, 2 min, 1-2 min or under 2 min");
  const type = TYPES[given.type];
  const approach = APPROACHES[given.approach || type?.approach || "engaging"];
  const number = (key: string, low: number, high: number) => {
    const value = Number(given[key]);
    if (Number.isFinite(value) && value >= low && value <= high) return value;
    problems.error("setting", 1, `${key}: ${given[key]} is not a number from ${low} to ${high}`);
    return Number(SETTINGS[key]) || 1;
  };
  const show = FORMATS[formatOf(given.format) ?? ""]?.tv;
  return {
    ...(given as unknown as Video["settings"]),
    ...(show && Object.fromEntries(Object.entries(show).map(([key, value]) => [key, given[key] || value]))),
    approach: given.approach || type?.approach || "engaging",
    look: given.look || approach.look,
    voice: given.voice || (given.approach ? approach.voice : (type?.voice ?? approach.voice)),
    motion: given.motion || approach.motion,
    size: given.size || "1080p",
    captions: given.captions || "on",
    sounds: given.sounds || (approach.sounds ? "on" : "off"),
    speed: given.speed ? number("speed", 0.6, 1.5) : (!given.voice && approach.speed) || 1,
    fps: number("fps", 10, 60),
  };
}
