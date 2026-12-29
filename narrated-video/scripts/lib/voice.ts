// The only file that knows the local-tts skill. It uses the skill if it is installed, else a copy fetched from
// GitHub, else the one bundled here, and relies on nothing but its documented command line and JSON. When a newer
// version answers differently, the bundled one takes over.
//
// Every scene is kept as a clip of its own, named after what it says and how. Changing one sentence therefore
// costs the time to speak one scene, and changing only pictures costs none.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism, homedir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { type Sound, quietest, readWav, saidBy, splice, writeWav } from "./audio.ts";
import { initials, spellLetters } from "./letter.ts";
import type { Log } from "./log.ts";
import { freeMemory } from "./memory.ts";
import { HOME, SKILL, UserError, moveFolder, nvCommand, readJson, writeWhole } from "./paths.ts";
import { type Rare, correct, rareIn, respell } from "./say.ts";
import { readOut } from "./sections.ts";
import { APPROACHES, voiceBehind } from "./styles.ts";
import { untar } from "./tar.ts";
import { type Pace, betweenParagraphs, estimate, pauses, silently } from "./timeline.ts";
import type { Scene, Track, Video } from "./types.ts";

const GITHUB = "https://codeload.github.com/Nicholas-Westby/local-tts-skill/tar.gz/HEAD";
const COPY = join(HOME, "local-tts");
const BACKUP = join(SKILL, "backup", "local-tts.tgz");
const UNPACKED = join(HOME, "local-tts-backup");
const SKILL_FILES = /^[^/]+\/local-tts\/(.+)$/;

export interface Tts { dir: string; from: string }

/** Whether the folder holds a local-tts whose command line has what is used here. */
function fits(dir: string): boolean {
  const say = join(dir, "scripts", "say.ts");
  if (!existsSync(say)) return false;
  const source = readFileSync(say, "utf8");
  return ["--script", "--cast", "--paragraph-gap", "--lexicon", "--speed", "--threads", "--out", "--phonemes"].every((option) => source.includes(option));
}

/** Every usable local-tts, best first. */
export function findTts(): Tts[] {
  const above: string[] = [];
  for (let dir = process.cwd(); ; dir = dirname(dir)) {
    above.push(join(dir, ".claude", "skills", "local-tts"));
    if (dirname(dir) === dir) break;
  }
  const places: Tts[] = [
    ...(process.env.NV_TTS ? [{ dir: resolve(process.env.NV_TTS), from: "NV_TTS" }] : []),
    ...[resolve(SKILL, "..", "local-tts"), ...above, join(homedir(), ".claude", "skills", "local-tts")].map((dir) => ({ dir, from: "installed skill" })),
    { dir: COPY, from: readJson<{ from: string }>(`${COPY}.json`)?.from ?? "copy" },
    { dir: UNPACKED, from: "bundled copy" },
  ];
  return places.filter((place, i) => fits(place.dir) && places.findIndex((x) => x.dir === place.dir) === i);
}

/** Unpacks an archive of the skill to `dir`, replacing it only once the new one is complete. */
function unpack(archive: Buffer, dir: string, from: string): Tts {
  const next = `${dir}.new`;
  rmSync(next, { recursive: true, force: true });
  mkdirSync(next, { recursive: true });
  const { commit } = untar(archive, next, SKILL_FILES);
  if (!fits(next)) {
    rmSync(next, { recursive: true, force: true });
    throw new Error("it lacks options that this skill uses");
  }
  moveFolder(next, dir);
  const made = { dir, from: `${from}${commit ? ` ${commit.slice(0, 7)}` : ""}` };
  writeFileSync(`${dir}.json`, JSON.stringify({ from: made.from, commit }));
  return made;
}

/** The copy that comes with this skill, unpacked on first use. */
function bundled(): Tts {
  return fits(UNPACKED) ? { dir: UNPACKED, from: "bundled copy" } : unpack(readFileSync(BACKUP), UNPACKED, "bundled copy");
}
export const isBundled = (tts: Tts): boolean => tts.dir === UNPACKED;

/** Gets local-tts when it is not there. `offline` (or NV_OFFLINE=1) never contacts GitHub. */
export async function fetchTts(offline = Boolean(process.env.NV_OFFLINE)): Promise<Tts & { note: string }> {
  let note = "";
  if (!offline) {
    try {
      const answer = await fetch(GITHUB, { signal: AbortSignal.timeout(30_000) });
      if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
      return { ...unpack(Buffer.from(await answer.arrayBuffer()), COPY, "GitHub"), note };
    } catch (error) {
      note = `GitHub copy not usable (${(error as Error).message}), so the bundled one is used`;
    }
  }
  return { ...bundled(), note };
}

/** Runs one of its scripts, with this Node and with npm next to it on the PATH. The speech libraries sometimes
 *  never let go of a process that has said and written everything; `finished` recognises its last words, and
 *  three seconds later it is ended. After `limit` seconds it is ended in any case, and when `stop` says so. */
export function runTts(dir: string, script: string, args: string[], { show = false, limit = Infinity, finished = (_out: string): boolean => false, stop = (): boolean => false } = {}): Promise<{ code: number; out: string; ended?: string }> {
  const env = { ...process.env, NODE_NO_WARNINGS: "1", PATH: `${dirname(process.execPath)}${delimiter}${process.env.PATH ?? ""}` };
  if (process.platform === "win32") delete (env as Record<string, string | undefined>).Path;
  const child = spawn(process.execPath, [join(dir, "scripts", script), ...args], { env, stdio: show ? "inherit" : ["ignore", "pipe", "pipe"] });
  let out = "";
  child.stdout?.on("data", (chunk) => (out += chunk));
  child.stderr?.on("data", (chunk) => (out += chunk));
  return new Promise((done, reject) => {
    const from = performance.now();
    let [calm, ended] = [0, ""];
    const watch = setInterval(() => {
      calm = finished(out) ? calm + 1 : 0;
      ended = stop() ? "nobody needs it any more" : calm > 3 ? "it was done but did not exit" : performance.now() - from > limit * 1000 ? `no end after ${limit} s` : "";
      if (ended) {
        clearInterval(watch);
        child.kill("SIGKILL");
      }
    }, 1000);
    child.once("error", (error) => {
      clearInterval(watch);
      reject(error);
    });
    child.once("close", (code) => {
      clearInterval(watch);
      done({ code: ended ? (calm > 3 ? 0 : 1) : (code ?? 1), out, ...(ended ? { ended } : {}) });
    });
  });
}

/** One scene's narration. Times count from its first word; the sound starts `before` seconds earlier. */
interface Clip { from: string; track: Track; before: number; notes: string[] }

/** How more than one of a letter sounds, where it is not the letter and an s: a voice takes "two Ms" for a lady. */
const LETTERS: Record<string, string> = {
  A: "/ˈAz/", B: "=bees", C: "=seas", D: "=dees", E: "=ease", F: "=effs", G: "=gees", H: "=aitches", I: "=eyes", J: "=jays", K: "=kays", L: "=ells", M: "=ems", N: "=ens", O: "=owes", P: "=peas",
  Q: "=cues", R: "=ars", S: "/ˈɛsɪz/", T: "=teas", U: "=yews", V: "=vees", W: "=double yews", X: "=exes", Y: "=wise", Z: "=zees",
};
const COUNT = `(?:${"two three four five six seven eight nine ten eleven twelve both these those".replace(/\b([a-z])/g, (a) => `[${a.toUpperCase()}${a}]`).replaceAll(" ", "|")}|\\d+)`;
const PLURAL = "(?:\\{[^{}]*\\} ?)*[A-Z]['’]?s\\b(?!\\.? \\p{Lu}\\p{Ll}+)";
const SEVERAL = new RegExp(`\\b(?:${COUNT}|[Tt]he|[Aa]ll) ${PLURAL}(?:,? (?:(?:and|or) )?(?:${COUNT} )?${PLURAL})*|\\b${PLURAL} (?:and|or) ${PLURAL}`, "gu");
export const spellPlurals = (text: string): string => text.replace(SEVERAL, (some) => some.replace(/(?<![\p{L}{:])([A-Z])['’]?s\b/gu, (word, letter) =>
  // "The Us", "All Is Well": without a number these are words
  (/^(?:the|all) /i.test(some) && /[AIU]/.test(letter) ? word : `[${word}](${LETTERS[letter]})`)))
  // "straight As"; at the beginning of a sentence, or in "Do As I Say", it is a word
  .replace(/(?<=[\p{L}\p{N},] (?:\{[^{}]*\} ?)*)As\b(?!['’\]]| \p{Lu})/gu, `[As](${LETTERS.A})`);

const lexiconPath = (video: Video) => (video.settings.lexicon ? resolve(video.dir, video.settings.lexicon) : "");

/** The voice of somebody in the cast, or of the narrator. */
const voiceOf = ({ settings, cast }: Video, who: string): string => cast.find(({ name }) => name === who)?.voice ?? settings.voice;
/** Whether a voice speaks as in Britain. With sliders, or as a mixture, it does so as the one that it sounds like. */
const isBritish = (voice: string) => /^b[fm]_/.test(/timbre=\s*(\w+)/.exec(voiceBehind(voice))?.[1] ?? voiceBehind(voice));

/** What a scene says: `said` is for the voice, and in `text` its marks are numbered from 0. The voice knows nothing of marks, so whoever adds
 *  or moves one keeps what was spoken, to the hundredth of a second. */
function textOf(video: Video, scene: Scene): { text: string; said: string; marks: number[] } {
  const marks: number[] = [];
  const own = readJson<Record<string, string>>(lexiconPath(video)) ?? {};
  const prose = scene.prose.map((words, i) => spellLetters(correct(respell(words, video.say), isBritish(voiceOf(video, scene.who[i])), own), scene.lettered ?? ""));
  const text = spellPlurals(prose.join("\n\n")).replace(/\{cue:m(\d+)\}/g, (_, n) => `{cue:m${marks.push(Number(n)) - 1}}`);
  return { text, said: unmarked(text), marks };
}

/** A text without its marks. Words that only a mark kept apart stay apart. */
export const unmarked = (text: string): string => text.replace(/(?<=[^\s{}([])(?:\{cue:\w+\})+(?=[\p{L}\p{N}[])/gu, " ").replace(/\{cue:\w+\}/g, "").replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n").trim();

/** Where the marks of a text are among its spoken words. What is written before a mark tells that, however a voice counts its words. */
export function placed(text: string, { words, duration }: Track): Track["cues"] {
  const size = (part: string) => part.replace(/\{[^{}]*\}/g, "").replace(/\]\([^)]*\)/g, "").replace(/[\s[\]]/g, "").length;
  let sum = 0;
  const starts = words.map(({ w }) => (sum += size(w)) - size(w));
  return Object.fromEntries([...text.matchAll(/\{cue:(m\d+)\}/g)].map(({ 1: name, index }) => {
    const before = size(text.slice(0, index));
    const word = starts.findIndex((n) => n >= before);
    return [name, word < 0 ? { t: duration, word: words.length } : { t: words[word].s, word }];
  }));
}

/** What was spoken for a scene before. It counts only when both of its files are there. */
function clipOf(file: string): Clip | undefined {
  const clip = existsSync(`${file}.wav`) ? readJson<Clip>(`${file}.json`) : undefined;
  return clip?.track?.words ? clip : undefined;
}

/** Nobody speaks, though things happen: there are only marks and pauses. */
const acted = (scene: Scene) => !/[\p{L}\p{N}]/u.test(scene.prose.join(" ").replace(/\{[^{}]*\}/g, ""));

/** Changes when, and only when, the scene would sound different. */
function keyOf(video: Video, scene: Scene): string {
  const { voice, speed } = video.settings;
  const lexicon = lexiconPath(video);
  const others = scene.who.some(Boolean) ? [scene.who.map((who) => video.cast.find(({ name }) => name === who)?.voice ?? "")] : [];
  return createHash("sha256").update(JSON.stringify([textOf(video, scene).said, voice, speed, lexicon && existsSync(lexicon) ? readFileSync(lexicon, "utf8") : "", ...others])).digest("hex").slice(0, 16);
}

/** Whether a voice is given by its name or by sliders, and not as a persona. */
const isVoice = (voice: string) => /^[a-z]{2}_|[=*+]/.test(voice);

/** What a lane says, as local-tts reads it: every paragraph begins with the name of who says it. The model takes what one speaker says without a break
 *  in one call, and the longer that is, the faster it speaks: by up to a third. So everybody has two names that take turns from scene to scene. Then a
 *  scene sounds the same whatever else its lane says: on every computer, and when it is the only one that was changed. */
function linesOf(video: Video, scenes: Scene[]): { text: string; cast: Record<string, { voice: string } | { persona: string }> } {
  const taken = new Set(video.cast.map(({ name }) => name.toLowerCase()));
  const free = (name: string, more: string): string => (taken.has(name.toLowerCase()) ? free(name + more, more) : name);
  const narrator = free("Narrator", "'");
  const again = new Map([narrator, ...video.cast.map(({ name }) => name)].map((name) => [name, free(`${name} again`, "'")]));
  const text = scenes.flatMap((scene, turn) => {
    const paragraphs = textOf(video, scene).said.split("\n\n").map((words, i) => ({ words, who: scene.who[i] || narrator })).filter(({ words }) => words);
    return paragraphs.map(({ words, who }, i) => `${turn % 2 ? again.get(who) : who}: ${i ? "" : `{cue:s${scene.index}}`}${words}`);
  }).join("\n\n");
  const sounds = [[narrator, video.settings.voice], ...video.cast.map(({ name, voice }) => [name, voice])];
  return { text, cast: Object.fromEntries(sounds.flatMap(([name, voice]) => [name, again.get(name)!].map((x) => [x, isVoice(voice) ? { voice } : { persona: voice }]))) };
}

/** How the voices speak when nobody asks them to hurry, for drafts that nobody has read aloud. Measured on 370 scenes of up to 70 words, each
 *  spoken by itself; longer ones are said up to a tenth faster. A film then takes as long as was guessed, give or take 5%. */
const PACE: Record<string, Pace> = {
  "patient-teacher": [217, 0.68, 0.34], "curious-host": [202, 0.4, 0.32], "documentary-guide": [238, 0.64, 0.17], "confident-presenter": [250, 0.39, 0.15],
  "confident-presenter-sarah": [260, 0.44, 0.15], "excited-explainer": [230, 0.3, 0.08], "excited-explainer-michael": [238, 0.31, 0.07], "calm-narrator": [205, 1.02, 0.3],
  "warm-storyteller": [210, 0.87, 0.38], "warm-storyteller-kore": [183, 0.77, 0.2], "brisk-announcer": [298, 0.34, 0.11],
  af_heart: [256, 0.45, 0.19], af_bella: [253, 0.46, 0.15], af_sarah: [276, 0.44, 0.12], af_kore: [238, 0.3, 0.08], af_nova: [285, 0.31, 0.07], bf_emma: [282, 0.38, 0.06], bf_isabella: [271, 0.38, 0.1],
  am_michael: [221, 0.45, 0.15], am_fenrir: [238, 0.31, 0.08], am_puck: [259, 0.3, 0.09], am_onyx: [273, 0.32, 0.09], bm_george: [237, 0.38, 0.19], bm_fable: [293, 0.32, 0.14],
};
const OTHERS: Pace = [260, 0.36, 0.11];
const paceOf = (voice: string): Pace => PACE[voice] ?? PACE[/timbre=(\w+)/.exec(voice)?.[1] ?? ""] ?? OTHERS;
/** The pace of each paragraph, by who speaks in it. */
const pacesOf = (video: Video, scene: Scene): Pace[] => scene.who.map((who) => paceOf(voiceOf(video, who)));

/** `notes` are about the scenes in `fresh` only: what was said before has been reported before. */
export interface Narration { track: Track; notes: string[]; from: string; /** Scenes whose times are only estimated. */ guessed: number; files: string[]; sound?: Sound }

/** The least silence between two sentences, in seconds. */
const BREATH = 0.3;
/** A point at the end of these ends no sentence. */
const SHORT = /^["“‘(]*(?:mr|mrs|ms|dr|st|prof|no|vs|e\.g|i\.e|approx|jr|sr|inc|ltd|co|fig|[ap]\.m|u\.s)\.$/iu;
/** Lively voices run one sentence into the next: where there is hardly any silence between two, some is added. Tells where. */
export function breathe(track: Track): { track: Track; gaps: { from: number; to: number; add: number }[] } {
  const gaps = track.words.flatMap(({ w, e, initial }, i) => {
    const next = track.words[i + 1];
    if (!next || !/[.!?…]["”’)]*$/.test(w) || initial || SHORT.test(w) || !/^["“‘(]*[\p{Lu}\d]/u.test(next.w)) return [];
    const add = BREATH - (next.s - e);
    return add > 0.02 ? [{ from: e, to: next.s, add, before: i + 1 }] : [];
  });
  const shift = (word: number) => gaps.reduce((sum, { add, before }) => sum + (word >= before || word < 0 ? add : 0), 0);
  return { gaps, track: {
    words: track.words.map((word, i) => ({ ...word, s: word.s + shift(i), e: word.e + shift(i) })),
    cues: Object.fromEntries(Object.entries(track.cues).map(([name, cue]) => [name, { ...cue, t: cue.t + shift(cue.word) }])),
    duration: track.duration + shift(Infinity),
  } };
}

/** The words of a clip with breaths between its sentences, and the marks of the text among them. */
function heard(spoken: Track, text: string, names?: string): ReturnType<typeof breathe> {
  const { track, gaps } = breathe({ ...spoken, words: initials(spoken.words.map(({ w, s, e }) => ({ w, s, e })), names) });
  return { gaps, track: { ...track, cues: placed(text, track) } };
}

/** The narration of the whole video from its clips. Scenes that have none yet get estimated times. */
export function assemble(video: Video, log: Log, withSound: boolean, fresh = new Set<string>()): Narration {
  const { voice, speed, approach } = video.settings;
  const gap = APPROACHES[approach]?.gap ?? 0.65;
  const all: Narration = { track: { words: [], cues: {}, duration: 0 }, notes: [], from: "", guessed: 0, files: [] };
  const misheard: string[] = [];
  const pieces: { sound: Sound; at: number }[] = [];
  let at = 0.12;
  for (const scene of video.scenes) {
    if (!scene.prose.length) continue;
    const { text, marks } = textOf(video, scene);
    const key = keyOf(video, scene);
    const file = log.shared(`_voice/${key}`);
    const clip = voice === "none" ? undefined : clipOf(file);
    const { track, gaps } = clip ? heard(clip.track, text, scene.lettered) : { gaps: [], track: estimate(text, voice === "none" ? [] : pacesOf(video, scene), speed, acted(scene) ? silently(scene).seconds - gap : 0) };
    const first = all.track.words.length;
    const { lead, tail, marks: around } = acted(scene) ? { lead: 0, tail: 0, marks: [] } : pauses(text);
    const start = at + lead;
    if (!clip) all.guessed += +!acted(scene);
    else {
      all.from ||= clip.from;
      all.files.push(`${file}.json`, `${file}.wav`);
      misheard.push(...clip.notes);
      if (fresh.has(key)) for (const note of clip.notes) if (!all.notes.includes(note)) all.notes.push(note);
      if (withSound) {
        const sound = readWav(`${file}.wav`);
        // the last sound of a word may go on a little after its end
        const cuts = gaps.map(({ from, to, add }) => ({ at: quietest(sound, clip.before + from - 0.01, clip.before + to + 0.01), add }));
        pieces.push({ sound: cuts.length ? splice(sound, cuts, sound.samples.length / sound.rate + cuts.reduce((sum, { add }) => sum + add, 0)) : sound, at: start - clip.before });
      }
    }
    all.track.cues[`s${scene.index}`] = { t: at, word: first };
    marks.forEach((n, i) => {
      const cue = track.cues[`m${i}`];
      // a mark after the last word belongs to the end of this scene
      const last = cue && (cue.t >= track.duration || cue.word >= track.words.length);
      const [before, after] = around[i] ?? [0, 0];
      if (last) all.track.cues[`m${n}`] = { t: start + track.duration + before, word: first + track.words.length - 1 };
      // what stands before a pause happens before it
      else if (cue) all.track.cues[`m${n}`] = { t: start + (after ? Math.max(track.words[cue.word - 1]?.e ?? -lead, cue.t - after) : cue.t), word: first + cue.word };
    });
    for (const word of initials(track.words, scene.lettered)) all.track.words.push({ ...word, s: start + word.s, e: start + word.e });
    all.track.duration = start + track.duration + tail;
    all.track.cues[`e${scene.index}`] = { t: all.track.duration, word: all.track.words.length - 1 };
    at = all.track.duration + gap;
  }
  all.track.duration += 0.3;
  const rare = [...Object.keys(namesOf(log).sounds), ...video.say.map(([word]) => word)];
  all.notes = all.notes.filter((note) => !understood(note, misheard, all.track.words.map(({ w }) => w), rare));
  if (withSound) {
    const rate = pieces[0]?.sound.rate ?? 24_000;
    const samples = new Float32Array(Math.ceil(all.track.duration * rate));
    for (const { sound, at } of pieces) samples.set(sound.samples.subarray(0, samples.length - Math.round(at * rate)), Math.round(at * rate));
    all.sound = { rate, samples };
  }
  return all;
}

interface Sidecar { words?: { w: string; s: number; e: number }[]; cues?: { name: string; t: number; word: number }[]; duration_s?: number }

/** The films of one folder that have the same voices, as if they were one: the voice is then loaded once for all of them. */
export function asOne(videos: Video[]): Video[] {
  const alike = Map.groupBy(videos.filter(({ settings }) => settings.voice !== "none"), (video) => JSON.stringify([video.dir, video.settings.voice, video.settings.speed, lexiconPath(video), video.cast.map(({ name, voice }) => [name, voice])]));
  return [...alike.values()].map((some) => ({
    ...some[0], say: [],
    // each film has its own way to say some words, so that is settled here
    scenes: some.flatMap(({ scenes, say }) => scenes.filter(({ prose }) => prose.length).map((scene) => ({ ...scene, prose: respell(scene.prose.join("\n\n"), say).split("\n\n") }))).map((scene, index) => ({ ...scene, index })),
  }));
}

/** Characters that one process speaks at most: about five minutes. What it has said is kept once it is done. */
const TAKE = 6000;

/** Speaks the scenes that have no clip yet, in as many processes as the machine has room for. A speech recogniser
 *  then listens to what was made: at once where there is memory for that and for drawing, else when the function
 *  returned here is called. That function always waits for its verdict. */
export async function speak(video: Video, log: Log, fresh = false): Promise<{ spoken: Set<string>; listen: () => Promise<void> }> {
  mkdirSync(log.shared("_voice"), { recursive: true });
  const wanted = new Map<string, Scene>();
  for (const scene of video.scenes) {
    const key = keyOf(video, scene);
    if (scene.prose.length && !acted(scene) && (fresh || !clipOf(log.shared(`_voice/${key}`)))) wanted.set(key, scene);
  }
  const spoken = new Set(wanted.keys());
  if (!wanted.size) return { spoken, listen: async () => {} };
  const length = (scene: Scene) => scene.prose.join(" ").length;
  const cores = availableParallelism();
  const total = [...wanted.values()].reduce((n, s) => n + length(s), 0);
  // each process holds the voice model and grows to 1.3 GB. A short text is spoken faster than a second one would start
  const count = Math.max(1, Math.min(3, wanted.size, Math.floor(cores / 2), Math.floor((freeMemory() - 0.8e9) / 1.4e9), Math.ceil(total / 180)));
  const lanes = Array.from({ length: Math.max(count, Math.min(wanted.size, Math.ceil(total / TAKE))) }, (_, i) => ({ name: `lane${i}`, scenes: [] as [string, Scene][], size: 0 }));
  for (const entry of [...wanted].sort((a, b) => length(b[1]) - length(a[1]))) {
    const lane = lanes.reduce((a, b) => (b.size < a.size ? b : a));
    lane.scenes.push(entry);
    lane.size += length(entry[1]);
  }
  const known = findTts()[0] ?? (await fetchTts());
  const roomy = freeMemory() > 5e9;
  const verdicts: Promise<void>[] = [];
  const later: (() => Promise<void>)[] = [];
  await Promise.all(Array.from({ length: count }, async () => {
    for (let lane = lanes.shift(); lane; lane = lanes.shift()) {
      const hear = await speakLane(video, log, lane, known, Math.min(4, Math.max(1, Math.floor(cores / count))));
      if (!roomy) {
        later.push(hear);
        continue;
      }
      const verdict = hear();
      verdict.catch(() => {}); // reported by whoever waits for it
      verdicts.push(verdict);
    }
  }));
  return {
    spoken,
    listen: async () => {
      await Promise.all(verdicts);
      for (const hear of later) await hear();
    },
  };
}

/** Writes down what some scenes say, and returns how `say.ts` is told to say it. */
function lines(video: Video, log: Log, name: string, scenes: Scene[]): string[] {
  const script = log.work(`${name}.txt`);
  const { text, cast } = linesOf(video, scenes);
  writeFileSync(script, text);
  const speakers = log.work(`${name}.cast.json`);
  writeFileSync(speakers, JSON.stringify(cast));
  return ["--script", script, "--cast", speakers, "--paragraph-gap", String(betweenParagraphs(paceOf(video.settings.voice))), ...(lexiconPath(video) ? ["--lexicon", lexiconPath(video)] : [])];
}

/** What is known of names and rare words: how each one is said, and which text was looked through last. */
interface Names { last: string; sounds: Record<string, string> }
const namesOf = (log: Log): Names => readJson<Names>(log.shared("_voice/names.json")) ?? { last: "", sounds: {} };

/** How the names and rare words of scenes that nobody has spoken yet will sound, without what was told before; and what
 *  the voice does not understand. Takes a second, or no time if the words are the same as the last time. */
export async function names(video: Video, log: Log): Promise<{ told: string; wrong: string }> {
  const nothing = { told: "", wrong: "" };
  // its page reads its sections aloud as well, paragraph by paragraph
  const all = [...video.scenes, ...readOut(video)].map((scene, index) => ({ ...scene, index }));
  const scenes = video.settings.voice === "none" ? [] : all.filter((scene) => scene.prose.length && !acted(scene) && !clipOf(log.shared(`_voice/${keyOf(video, scene)}`)));
  const tts = scenes.length ? findTts()[0] : undefined;
  if (!tts) return nothing;
  mkdirSync(log.shared("_voice"), { recursive: true });
  const known = namesOf(log);
  const last = scenes.map((scene) => keyOf(video, scene)).join();
  if (known.last === last) return nothing;
  const { code, out } = await runTts(tts.dir, "say.ts", [...lines(video, log, "names", scenes), "--phonemes"], { limit: 60 });
  log.event("say.ts --phonemes", { code, out });
  if (code) return /setup\.ts|limit|[Oo]ption/.test(out) || !out.trim() ? nothing : { told: "", wrong: out.trim().split("\n").at(-1)! };
  const links = scenes.flatMap((scene) => scene.prose.join(" ").match(/\[[^\]]+\](?=\([=/])/g) ?? []);
  const rare = rareIn(out, (word) => links.includes(`[${word}]`) || respell(word, video.say) !== word);
  const fresh = rare.filter(({ word, sound }) => known.sounds[word] !== sound);
  writeWhole(log.shared("_voice/names.json"), JSON.stringify({ last, sounds: { ...known.sounds, ...Object.fromEntries(rare.map(({ word, sound }) => [word, sound])) } }));
  const list = (from: Rare["from"], about: string) => {
    const some = fresh.filter((x) => x.from === from);
    return some.length ? [`${about} ${some.slice(0, 12).map(({ word, sound }) => `${word} /${sound}/`).join(", ")}${some.length > 12 ? ` and ${some.length - 12} more in .nv/_voice/names.json` : ""}`] : [];
  };
  return { wrong: "", told: [...list("guess", "guessed"), ...list("list", "probably"), ...list("script", "as you say")].join("; ") };
}

async function speakLane(video: Video, log: Log, lane: { name: string; scenes: [string, Scene][] }, known: Tts, threads: number): Promise<() => Promise<void>> {
  const wav = log.work(`${lane.name}.wav`);
  lane.scenes.sort((a, b) => a[1].index - b[1].index);
  const args = [...lines(video, log, lane.name, lane.scenes.map(([, scene]) => scene)), "--speed", String(video.settings.speed), "--threads", String(threads), "--out", wav];
  const failures: string[] = [];
  const sidecar = wav.replace(/\.wav$/, ".json");
  const limit = 180 + lane.scenes.reduce((n, [, scene]) => n + scene.prose.join(" ").length, 0);
  for (const get of isBundled(known) ? [bundled] : [() => known, bundled]) {
    const { dir, from } = get();
    rmSync(sidecar, { force: true });
    const { code, out, ended } = await runTts(dir, "say.ts", args, { limit, finished: () => existsSync(sidecar), stop: log.outdated });
    log.event("say.ts", { lane: lane.name, dir, from, code, out, ended });
    log.goOn();
    if (/setup\.ts/.test(out) && code !== 0) throw new UserError(`the voice is not installed yet. Run once: ${nvCommand} setup`, 3);
    try {
      if (code !== 0) throw new Error(ended || out.trim().split("\n").filter(Boolean).slice(-2).join(" "));
      const starts = cut(log, lane.scenes, wav, from, [...failures, ...pronunciation(out)]);
      return () => listen(log, dir, wav, starts);
    } catch (error) {
      failures.push(`${from}: ${(error as Error).message}`);
    }
  }
  throw new UserError(`the narration failed. ${[...new Set(failures)].join(" | ")}\n  whole output: ${log.path("events.jsonl")}`);
}

/** Cuts a recording into one clip per scene. Returns when each scene starts in the recording. */
function cut(log: Log, scenes: [string, Scene][], wav: string, from: string, notes: string[]): { t: number; key: string }[] {
  const { words, cues, duration_s: duration } = JSON.parse(readFileSync(wav.replace(/\.wav$/, ".json"), "utf8")) as Sidecar;
  if (!words?.length || !words.every((x) => typeof x.w === "string" && x.s <= x.e) || !Array.isArray(cues) || !duration) throw new Error("its JSON has no words, cues or duration");
  const at = (name: string) => cues.find((cue) => cue.name === name);
  const firsts = scenes.map(([, scene]) => at(`s${scene.index}`)?.word ?? -1);
  if (firsts.some((word, i) => word < 0 || word <= (firsts[i - 1] ?? -1))) throw new Error("its cues do not follow the script");
  const recording = readWav(wav);
  const { rate, samples } = recording;
  return scenes.map(([key, scene], i) => {
    const [a, b] = [firsts[i], (firsts[i + 1] ?? words.length) - 1];
    const start = words[a].s;
    words[b].e = saidBy(recording, start, words[b].e, words[b + 1]?.s ?? duration);
    // the clip takes half of the silence around it, but no more than sounds natural
    const before = Math.min(0.12, a ? (start - words[a - 1].e) / 2 : start);
    const after = Math.min(0.3, (b + 1 < words.length ? words[b + 1].s - words[b].e : duration - words[b].e) / 2);
    const part = samples.slice(Math.round((start - before) * rate), Math.round((words[b].e + after) * rate));
    const fade = Math.round(rate * 0.02);
    for (let n = 0; n < fade && n < part.length; n++) {
      part[n] *= n / fade;
      part[part.length - 1 - n] *= n / fade;
    }
    const own = scene.prose.join(" ").toLowerCase();
    const clip: Clip = {
      from, before,
      track: { words: words.slice(a, b + 1).map(({ w, s, e }) => ({ w, s: s - start, e: e - start })), cues: {}, duration: words[b].e - start },
      // a note goes with the scenes that hold the word it is about
      notes: notes.filter((note) => [...note.matchAll(/«(.*?)»/g)].some(([, word]) => own.includes(word.toLowerCase())) || (!note.includes("«") && i === 0)).map((note) => note.replace(/[«»]/g, '"')),
    };
    const file = log.shared(`_voice/${key}`);
    writeWav(`${file}.wav`, { rate, samples: part });
    writeWhole(`${file}.json`, JSON.stringify(clip));
    return { t: start - before, key };
  });
}

/** Words with two readings, and which one say.ts has chosen. «» mark the word in question. */
const pronunciation = (out: string): string[] => [...out.matchAll(/^ {4}(\S+)\s+(.+?) \/([^/]+)\/ in "([^"]*)".*?for the other reading \((.*?)\) write (\[.*\))\s*$/gm)].map(([, word, is, , , , write]) => `«${word}» as ${is} (else ${write})`);

/** The consonants of some words, spelled as they sound. */
const sound = (text: string) => [[/[^a-z]/g, ""], [/ph/g, "f"], [/tch|ch|sh/g, "j"], [/gh|(?<=^)[wk](?=[rn])/g, ""], [/c(?=[eiy])|z/g, "s"], [/ck|c|qu?/g, "k"], [/x/g, "ks"], [/[aeiouyhw]/g, ""], [/(.)\1+/g, "$1"]].reduce((word, [from, to]) => word.replace(from as RegExp, to as string), text.toLowerCase());

/** How many letters have to change to get from one word to the other. */
function changes(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) row = row.reduce<number[]>((next, up, j) => [...next, j ? Math.min(up + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) : i], []);
  return row[b.length];
}

/** Whether a difference may mean a wrong sound. Little words do not, nor what is only spelled in another way: 17% for
 *  seventeen percent, "retry is" for "retries". */
export function telling(difference: string): boolean {
  const [, expected = "", heard = ""] = /^(?:missing |extra )?"([^"]*)"(?: heard as "+([^"]*)")?/.exec(difference) ?? [];
  if (expected.replace(/\W/g, "").length <= 3 || /\d/.test(heard + expected) || /^(percent|dollars?|euros?|pounds?|cents?|degrees|hundred|thousand|million|billion|o.?clock)\W*$/i.test(expected)) return false;
  const [a, b] = [sound(expected), sound(heard)];
  return !heard || a.length < 3 ? a !== b : changes(a, b) > Math.max(1, Math.floor(a.length / 4));
}

/** Whether the recogniser misheard only what it understood at least as often elsewhere in the video. The voice says a word
 *  in the same way every time, so then it sounds right. `misheard` holds the notes of all scenes. Names in `rare` say
 *  nothing: nobody has taught it any, and how they sound has been told. */
export function understood(note: string, misheard: string[], words: string[], rare: string[] = []): boolean {
  const bare = (word: string) => word.toLowerCase().replaceAll("’", "'").replace(/[^\p{L}']/gu, "").replace(/'s$/, "");
  const about = (text: string) => (/^(?:missing )?"([^"]*)".* by the recogniser$/.exec(text)?.[1] ?? "").split(/\s+/).map(bare).filter((word) => word.length > 3);
  const count = (list: string[], word: string) => list.filter((x) => x === word).length;
  const [own, wrong, said] = [about(note), misheard.flatMap(about), words.map(bare)];
  const names = new Set(rare.flatMap((name) => name.split(/\s+/)).map(bare));
  return own.length > 0 && own.every((word) => names.has(word) || count(said, word) >= count(wrong, word) * 2);
}

/** Whether words that the recogniser did not hear are there all the same. After a long pause it stops now and then, and
 *  calls the rest missing; the sound shows that somebody speaks where these words should be. */
export function spoken(wav: string, difference: string): boolean {
  const [, missing = "", from] = /^missing "([^"]*)" at ([\d.]+) s/.exec(difference) ?? [];
  const count = missing.split(/\s+/).filter(Boolean).length;
  if (count < 5) return false;
  const { words: all = [] } = JSON.parse(readFileSync(wav.replace(/\.wav$/, ".json"), "utf8")) as Sidecar;
  const words = all.filter(({ s }) => s >= Number(from) - 0.3).slice(0, count);
  const { rate, samples } = readWav(wav);
  const heard = words.filter(({ s, e }) => {
    const part = samples.subarray(Math.round(s * rate), Math.round(e * rate));
    return Math.sqrt(part.reduce((sum, x) => sum + x * x, 0) / Math.max(1, part.length)) > 0.01;
  });
  return heard.length >= count * 0.9;
}

/** Lets a speech recogniser hear a recording, and adds what it misheard to the notes of the scene it is in. */
async function listen(log: Log, dir: string, wav: string, starts: { t: number; key: string }[]): Promise<void> {
  if (!existsSync(join(dir, "scripts", "check.ts"))) return;
  const { code, out, ended } = await runTts(dir, "check.ts", [wav], { limit: 240, finished: (said) => /\b(PASS|WARN|FAIL)\b/.test(said), stop: log.outdated });
  log.event("check.ts", { wav, code, out, ended });
  for (const line of out.split("\n")) {
    const [, level, name, detail] = /^\s*(WARN|FAIL)\s+(\S+(?: \S+)*?)\s{2,}(.*)$/.exec(line) ?? [];
    // two of three words that begin a little late say nothing about the times; two of thirty would
    if (!level || (name === "word times" && Number(/of (\d+)/.exec(detail)?.[1]) < 10)) continue;
    // the name in front of a word tells who says it, and here that may be the second name of somebody
    const differences = detail.replace(/^\d+ differences? in \d+ words: /, "").split("; ").map((part) => part.replace(/^[^"]+: (?=(?:missing |extra )?")/, ""));
    for (const part of name === "words" ? differences.filter((part) => telling(part) && !spoken(wav, part)) : [detail]) {
      const t = Number(/at ([\d.]+) s/.exec(part)?.[1] ?? 0);
      const { key } = starts.findLast((x) => x.t <= t) ?? starts[0];
      const file = log.shared(`_voice/${key}`);
      const clip = clipOf(file);
      const note = name === "words" ? `${part.replace(/ at [\d.]+ s.*/, "")} by the recogniser` : `voice ${name}: ${part}`;
      if (clip && !clip.notes.includes(note)) writeWhole(`${file}.json`, JSON.stringify({ ...clip, notes: [...clip.notes, note] }));
    }
  }
}
