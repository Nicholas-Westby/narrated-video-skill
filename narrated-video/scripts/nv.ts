// nv: makes a narrated video from one Markdown script. Run `node nv.ts help`.
import { closeSync, existsSync, globSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { createHash } from "node:crypto";
import { constants, setPriority, tmpdir } from "node:os";
import { parseArgs } from "node:util";
import { splice, writeWav } from "./lib/audio.ts";
import { effectsOf, layer, mix } from "./lib/effects.ts";
import { signIn } from "./lib/browser.ts";
import { capture } from "./lib/capture.ts";
import { isPicture } from "./lib/canvas.ts";
import { Reel, decode, probe, soundsIn } from "./lib/clips.ts";
import { Composer } from "./lib/compose.ts";
import { lookUp } from "./lib/facts.ts";
import { mightAsk } from "./lib/later.ts";
import { ask } from "./lib/ffmpeg.ts";
import { infoPath, readInfo } from "./lib/shotinfo.ts";
import { gallery } from "./lib/gallery.ts";
import { help } from "./lib/help.ts";
import { captionsMayGo, videoMayGo } from "./lib/keep.ts";
import { KINDS } from "./lib/kinds.ts";
import { lintPicture, lintStory, understood } from "./lib/lint.ts";
import { Log } from "./lib/log.ts";
import { tracksIn } from "./lib/music.ts";
import { clock } from "./lib/numbers.ts";
import { freeMemory } from "./lib/memory.ts";
import { UserError, inTurn, readJson, writeWhole } from "./lib/paths.ts";
import type { Drawn } from "./lib/pen.ts";
import { type Problem, Problems } from "./lib/problems.ts";
import { type Piece, engineKey, piecesOf, prune } from "./lib/pieces.ts";
import { type Made, artifactOf, givenTo, titleOf, writePage } from "./lib/page.ts";
import type { Given } from "./lib/parts.ts";
import { shortArt } from "./lib/recipes.ts";
import { recite } from "./lib/recite.ts";
import { isRecording, record } from "./lib/record.ts";
import { type Job, Room, drawPieces, plan, readJob, render } from "./lib/render.ts";
import { captureScreen, grabber, loopback, recordScreen, soundInputs } from "./lib/screen.ts";
import { parse } from "./lib/script.ts";
import { lintAsides } from "./lib/sections.ts";
import { doctor, needSetup, setup } from "./lib/setup.ts";
import { Overview, lacking, pick, taken, writeAlbum, writeSheet } from "./lib/sheet.ts";
import { partOf, toSrt, toVtt } from "./lib/subtitles.ts";
import { fetchTunes, missingTunes } from "./lib/tunes.ts";
import type { Video, Word } from "./lib/types.ts";
import { looksOf } from "./lib/views.ts";
import { type Narration, asOne, assemble, names, speak } from "./lib/voice.ts";

/** Whether two files are the same, byte for byte. */
const holdSame = (a: string, b: string) => existsSync(a) && existsSync(b) && statSync(a).size === statSync(b).size && readFileSync(a).equals(readFileSync(b));

const shown = (path: string) => {
  const short = relative(process.cwd(), path);
  return (short.startsWith("..") ? path : short).replaceAll("\\", "/");
};

interface Options { size?: string; fps?: string; out?: string; only?: string; fresh?: boolean; sheet?: boolean }

/** All that can be heard. Another voice clip may be as long as the last one, and then nothing in the pictures tells of it. */
const soundsOf = (video: Video, said: Narration) => JSON.stringify([effectsOf(video), video.tunes, said.files.map((path) => basename(path))]);

/** What a build leaves for the next one, and for `nv page`. */
interface Report { script: string; source: string; out: string; own: string[]; /** Which version of the skill drew it. */ engine?: string; /** Its voice, its effects and its music. */ sounds: string; size?: string; fps?: number; /** How large the file was. */ bytes?: number;
  /** What it was put together from: the scenes one after the other, then the voice. */ files?: string[] }
function lastBuild(path: string): Report | undefined {
  const report = readJson<Partial<Report>>(path);
  // a report by another version of the skill counts as no report
  return report?.script && report.own && report.source !== undefined && report.out && report.sounds ? (report as Report) : undefined;
}
/** The videos that were made from a script: first the one with its name, then the others, the latest first. */
function builds(log: Log, file: string): Report[] {
  const paths = readdirSync(log.root).map((name) => join(log.root, name, "report.json")).filter((path) => existsSync(path));
  const age = (path: string) => (path === log.path("report.json") ? 0 : 1 / statSync(path).mtimeMs);
  return paths.sort((a, b) => age(a) - age(b)).map(lastBuild).filter((report) => report?.script === basename(file)) as Report[];
}

/** The finished film of a script, unless something has changed since it was built. */
function finished(file: string, source: string, first: Video, log: Log, said: Narration): Made | undefined {
  if (first.settings.voice !== "none" && said.guessed) return undefined;
  for (const { out, size, fps, own, sounds } of builds(log, file)) {
    if (!existsSync(out)) continue;
    const { video, plan: times } = plan({ file: resolve(file), source, size, fps, track: said.track });
    const pieces = piecesOf(video, times, log);
    if (sounds === soundsOf(video, said) && own.join() === pieces.map((piece) => piece.own).join()) return { video, plan: times, file: out, own };
  }
  return undefined;
}

/** How loud a film is, step by step: for what has to be heard at a certain moment, by those who cannot listen. */
function levels(film: string, from: number, to: number): string {
  const rate = 16_000;
  const step = Math.max(1, Math.ceil((to - from) / 3)) / 10;
  const sound = decode(film, rate, to).subarray(Math.round(from * rate));
  const parts = Array.from({ length: Math.max(1, Math.round(sound.length / rate / step)) }, (_, i) => sound.subarray(Math.round(i * step * rate), Math.round((i + 1) * step * rate)));
  const loud = parts.map((part) => Math.max(-90, Math.round(10 * Math.log10(part.reduce((sum, x) => sum + x * x, 0) / part.length + 1e-12))));
  return loud.every((dB) => dB === -90) ? "sound: silence" : `sound, dB every ${step} s: ${loud.join(" ")}`;
}

/** Every script that became a video is kept, so that "the version before" is one copy and a few seconds away. */
function keep(log: Log, source: string): void {
  const folder = log.path("history");
  mkdirSync(folder, { recursive: true });
  const all = readdirSync(folder).filter((name) => /^\d+\.md$/.test(name)).sort();
  const last = all.at(-1);
  if (last && readFileSync(join(folder, last), "utf8") === source) return;
  writeFileSync(join(folder, `${String(Number(last?.slice(0, -3) ?? 0) + 1).padStart(3, "0")}.md`), source);
}

interface Script { file: string; source: string; video: Video; problems: Problems }
function read(file: string, options: Options): Script {
  if (!existsSync(file)) throw new UserError(`no file ${file}`);
  const source = readFileSync(file, "utf8");
  const problems = new Problems();
  return { file, source, video: parse(file, source, problems, options), problems };
}

/** Reads the script and stops with every problem in it, unless it has none. */
function open(file: string, options: Options): Script {
  const script = read(file, options);
  if (!script.problems.errors.length) return script;
  console.log(script.problems.print(basename(file)));
  process.exit(2);
}

/** What to do with one film among others: its lines are told together, once it is done. */
interface Among { tell(line: string): void; room?: Room; spoken: Set<string>; seen(from: string | Composer, video: Video): Promise<void> }

/** Does the same with many scripts. What is wrong with one of them does not stop the others. */
async function each(files: string[], options: Options, sheet: "draft" | "sheet" | "", work: (script: Script, among: Among) => Promise<void>, speaks: boolean): Promise<void> {
  if (options.out || options.only) throw new UserError(`--${options.out ? "out" : "only"} is for one film, and here are ${files.length}`);
  const begun = performance.now();
  const all = files.map((file) => read(file, options));
  const bad = all.filter(({ problems }) => problems.errors.length);
  for (const { file, problems } of bad) console.log(problems.print(shown(file)));
  const good = all.filter((script) => !bad.includes(script));
  if (!good.length) return void (process.exitCode = 2);
  const logs = new Map([...new Set(good.map(({ video }) => video.dir))].map((dir) => [dir, new Log(join(dir, "_films.md"))]));
  const log = logs.get(good[0].video.dir)!;
  // the same films once more take the place of a run that still goes on, others do not
  const id = createHash("sha256").update(good.map(({ file }) => resolve(file)).join()).digest("hex").slice(0, 8);
  const spoken = new Set<string>();
  const overview = new Overview();
  const failed: string[] = [];
  const told: string[] = [];
  let fresh = 0;
  if (speaks) for (const [dir, log] of logs) log.begin(join(dir, `_films-${id}`));
  try {
    for (const some of asOne(good.map(({ video }) => video))) {
      const log = logs.get(some.dir)!;
      const { told: sounds, wrong } = await names(some, log);
      if (sounds) told.push(sounds);
      if (wrong) console.log(`W voice ${wrong}`);
      if (!speaks) continue;
      const said = await log.step("voice", () => speak(some, log, options.fresh));
      said.spoken.forEach((key) => spoken.add(key));
      // until each film has a report that names its clips, this keeps them
      log.claim(good.filter(({ video }) => video.dir === some.dir).flatMap(({ video }) => assemble(video, log, false).files));
      await log.step("voice check", said.listen).catch((error: Error) => console.log(`W voice the voice check did not run: ${error.message}`));
    }
    const room = speaks ? new Room() : undefined;
    const looks = new Map<string, Parameters<Overview["add"]>[1]>();
    const queue = [...good];
    const next = async () => {
      for (let script = queue.shift(); script; script = queue.shift()) {
        const { file } = script;
        const lines: string[] = [];
        try {
          await work(script, { tell: (line) => lines.push(line), room, spoken, seen: async (from, video) => {
            fresh++;
            if (typeof from === "string") looks.set(file, from);
            else if (sheet) await overview.add(video.name, from, video);
          } });
        } catch (error) {
          if (!(error instanceof UserError)) throw error;
          failed.push(file);
          lines.push(`E ${shown(file)}: ${error.message}`);
        }
        if (lines.length) console.log(lines.join("\n"));
      }
    };
    // while the pictures of one are joined and looked at, those of the next are drawn already
    await Promise.all(Array.from({ length: room && room.size > 1 ? 2 : 1 }, next));
    for (const { file, video, source } of good) if (looks.has(file)) {
      const { track } = assemble(video, new Log(file), false);
      await overview.add(video.name, looks.get(file)!, plan({ file: resolve(file), source, size: options.size, fps: options.fps ? Number(options.fps) : undefined, track }).video);
    }
  } finally {
    if (speaks) for (const log of logs.values()) log.end();
  }
  if (told.length) console.log(`N names sound like this: ${told.join("; ")}. ${SAY}`);
  const lost = bad.length + failed.length;
  const same = good.length - failed.length - fresh;
  const seconds = Math.round((performance.now() - begun) / 1000);
  const took = seconds < 100 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
  console.log(`${lost ? `${files.length - lost} of ${files.length}` : files.length} films${speaks ? ` in ${took}${same ? `, ${same} look like the last time` : ""}` : " checked"}`);
  const sheets = await overview.write((n) => log.path(`${sheet || "sheet"}${n}.jpg`));
  if (sheets.length) console.log(`look once: ${sheets.map(shown).join(" ")}${speaks ? "  (each film has its own: .nv/NAME/sheet.jpg)" : ""}`);
  if (lost) process.exitCode = failed.length ? 1 : 2;
}

/** Where the video goes, unless something is there that must not be lost. */
function goal(file: string, video: Video, options: Options, log: Log): string {
  const out = resolve(options.out ?? (options.only ? log.path(`scene-${options.only}.mp4`) : join(dirname(file), `${video.name}.mp4`)));
  videoMayGo(out, [...video.scenes.flatMap((s) => s.clip?.path ?? []), ...video.tunes.map(({ path }) => path)]);
  if (video.settings.captions === "file") captionsMayGo(captionFiles(out, log));
  return out;
}
const captionFiles = (out: string, log: Log) => ["srt", "vtt"].map((extension) => ({ path: out.replace(/\.\w+$/, `.${extension}`), copy: log.shared(`_captions/${relative(log.root, out).replace(/[\\/:.]+/g, "_")}.${extension}`) }));

/** The scenes with their times: what the video will do, in a few lines. */
function outline(video: Video): object[] {
  return video.scenes.map((s) => ({
    scene: s.index + 1, line: s.line, kind: s.kind, title: s.title, start: +s.start.toFixed(2), end: +s.end.toFixed(2),
    ...(s.clip ? { clip: s.clip.parts.map(({ start, from, to }) => `${+from.toFixed(2)}-${+to.toFixed(2)} @${start.toFixed(2)}`), sound: s.clip.sound } : {}),
    items: s.items.map((x) => ({ show: x.label || x.target || `${x.from?.label} -> ${x.to?.label}`, at: Number.isFinite(x.cue) ? +x.cue.toFixed(2) : null, word: x.said, ...(x.acts.length ? { acts: x.acts.map((act) => `${act.verb} ${act.arg} @${act.t.toFixed(2)}`) } : {}) })),
  }));
}

/** What to do about a name that sounds wrong. */
const SAY = "One is wrong? Put it right at the top, in English syllables: say: NAME = ta-weel, NAME = key-poo";

/** Without a voice and without a video: times are estimated, everything else is checked. */
async function check({ file, source, video: first }: Script, options: Options, among?: Among): Promise<void> {
  const tell = among?.tell ?? ((line: string) => console.log(line));
  const log = new Log(file);
  goal(file, first, options, log);
  // another process looks up how names are said, while this one draws
  const rare = among ? { told: "", wrong: "" } : names(first, log);
  const said = assemble(first, log, false);
  const job: Job = { file, source, size: options.size, fps: options.fps ? Number(options.fps) : undefined, track: said.track };
  const problems = new Problems();
  const { video, plan: made } = plan(job, problems);
  // a length that is only guessed may be off by as much
  lintStory(video, made, problems, said.guessed ? 1.05 : 1);
  const composer = await Composer.open(video, made, Math.round(video.width * 0.45), Math.round(video.height * 0.45));
  lintPicture(composer, problems);
  const sheet = log.path("draft.jpg");
  if (among) await among.seen(composer, video);
  else if (options.sheet) await writeSheet(composer, video, sheet, pick(video, await looksOf(video, made)));
  composer.close();
  const earlier = readJson<{ asked?: string }>(log.path("draft.json"))?.asked;
  const asked = mightAsk(video, made);
  const { told, wrong } = await rare;
  if (wrong) problems.warn("voice", 1, wrong);
  writeFileSync(log.path("draft.json"), JSON.stringify({ source, duration: made.duration, scenes: outline(video), problems: problems.list, asked }, null, 1));
  report(file, problems, { tell });
  if (told) tell(`N names sound like this: ${told}. ${SAY}`);
  const facts = lookUp(video, source);
  if (facts) tell(facts);
  // once is enough: whoever has read it and changed nothing has decided
  if (asked && !earlier) tell(asked);
  tell(`${problems.warnings.length ? "" : "ok  "}${among ? `${shown(file)}  ` : ""}${video.scenes.length} scenes, ${made.words.length} words, ${said.guessed ? "about " : ""}${made.duration.toFixed(1)} s${options.sheet && !among ? `, draft sheet ${shown(sheet)}${lacking(video, pick(video))}` : ""}`);
  if (options.sheet && !among) for (const line of video.scenes.map((scene) => understood(scene, made.words)).filter(Boolean)) tell(`  ${line}`);
  // here nothing but the words on screen decides how long it gets
  if (video.settings.voice === "none" && !made.words.length) tell(`  scene by scene ${video.scenes.map((scene) => (scene.end - scene.start).toFixed(1)).join(" + ")} s: the time to read it. Fewer words make it shorter, hold: 5 makes a scene last 5 s`);
}

/** Prints the problems. Those that `nv check` has already told about the same script are only named. */
function report(file: string, problems: Problems, { source, log, tell }: { source?: string; log?: Log; tell(line: string): void }): void {
  const draft = log && readJson<{ source?: string; problems: Problem[] }>(log.shared(`${basename(file).replace(/\.\w+$/, "")}/draft.json`));
  const told = draft && draft.source === source ? draft.problems : [];
  const old = problems.warnings.filter((x) => told.some((y) => x.code === y.code && x.line === y.line));
  const fresh = new Problems();
  fresh.list = problems.list.filter((x) => !old.includes(x));
  if (fresh.list.length) tell(fresh.print(basename(file)));
  if (old.length) tell(`W as in the check: ${[...new Set(old.map((x) => `${x.code}:${x.line}`))].join(", ")}`);
}

async function build(script: Script, options: Options, among?: Among): Promise<void> {
  // the computer stays usable meanwhile: whatever is started from here is as modest
  try {
    setPriority(constants.priority.PRIORITY_BELOW_NORMAL);
  } catch {}
  const log = new Log(script.file, options.only ? undefined : options.out);
  try {
    await make(script, options, log, among);
  } finally {
    log.end();
  }
}

async function make({ file, source, video: first }: Script, options: Options, log: Log, among?: Among): Promise<void> {
  const tell = among?.tell ?? ((line: string) => console.log(line));
  const before = lastBuild(log.path("report.json"));
  const [, a, b = a] = /^(\d+)(?:-(\d+))?$/.exec(options.only ?? "") ?? [];
  if (options.only && !(+a >= 1 && +b >= +a && +b <= first.scenes.length)) throw new UserError(`--only takes scene numbers from 1 to ${first.scenes.length}, such as 3 or 3-4`);
  const out = goal(file, first, options, log);
  log.begin(out);
  log.event("build", { file: resolve(file), out, node: process.version, platform: process.platform, freeMB: Math.round(freeMemory() / 1e6) });
  if (missingTunes(first.tunes).length) await log.step("music", () => fetchTunes(first.tunes, tell));
  // told by the check already, unless nobody has made one
  const { told } = among ? { told: "" } : await names(first, log);
  const { spoken, listen } = among || first.settings.voice === "none" ? { spoken: among?.spoken ?? new Set<string>(), listen: async () => {} } : await log.step("voice", () => speak(first, log, options.fresh));
  let said = assemble(first, log, true);
  const job: Job = { file: resolve(file), source, size: options.size, fps: options.fps ? Number(options.fps) : undefined, track: said.track };
  const problems = new Problems();
  const { video, plan: made } = plan(job, problems);
  const pieces = piecesOf(video, made, log);
  // one of many that is finished: nothing to do, and nothing new to tell
  const whole = () => existsSync(out) && statSync(out).size === before!.bytes && (video.settings.captions !== "file" || captionFiles(out, log).every(({ path }) => existsSync(path)));
  if (among && !options.fresh && before?.out === out && before.size === job.size && before.fps === job.fps && before.sounds === soundsOf(video, said) && before.own.join() === pieces.map(({ own }) => own).join() && pieces.every(({ ready }) => ready) && whole()) return;
  lintStory(video, made, problems, 1.12);
  const wav = log.work("track.wav");
  const voice = splice(said.sound!, made.cuts, made.duration);
  const effects = effectsOf(video);
  writeWav(wav, mix(voice, layer(effects)));
  // laughs and music in files of their own: a film can be heard without them
  const apart = Object.fromEntries((["laughs", "music"] as const).map((what) => [what, layer(effects, what)] as const).filter(([, all]) => all.length).map(([what, all]) => {
    writeWav(log.work(`${what}.wav`), mix({ rate: voice.rate, samples: new Float32Array(voice.samples.length) }, all));
    return [what, log.work(`${what}.wav`)];
  }));
  const check = () => log.step("voice check", listen).catch((error: Error) => problems.warn("voice", 1, `the voice check did not run: ${error.message}`));
  const wanted = options.only ? pieces.slice(+a - 1, +b) : pieces;
  log.claim([...pieces.map((piece) => piece.file), ...said.files]);
  if (options.fresh) for (const piece of wanted) piece.ready = false;
  const drawn = await log.step("render", () => render(job, video, wanted, { wav, others: apart, words: made.words }, out, log, among?.room));
  await check();
  log.goOn();
  said = assemble(first, log, false, spoken);
  await log.step("lint", async () => {
    const composer = await Composer.open(video, made, Math.round(video.width / 4), Math.round(video.height / 4));
    try {
      lintPicture(composer, problems);
    } finally {
      composer.close();
    }
  });
  // after an edit, only what looks different is worth looking at again; after an update of the skill, everything is. The drawing of a home is in
  // many scenes, and an edit of it can often be seen in one of them only
  const last = before?.engine === engineKey() ? before : undefined;
  const asBefore = ({ own, index, file }: Piece) => last!.own[index] === own || (index < last!.own.length && holdSame(log.shared(`_pieces/${last!.files?.[index]}`), file));
  const changed = last ? wanted.filter((piece) => !last.own.includes(piece.own) && !asBefore(piece)) : wanted;
  const same = !changed.length && (options.only || (last!.own.length === pieces.length && pieces.every(asBefore)));
  const sheet = log.path(options.only ? `scene-${options.only}.jpg` : "sheet.jpg");
  const some = log.path("changed.jpg");
  const looks = await looksOf(video, made);
  const lay = (path: string, scenes: typeof pieces) => writeSheet(out, video, path, pick(video, looks, scenes.map((piece) => piece.index)), wanted[0].from / video.settings.fps);
  if (!same || !existsSync(sheet)) await log.step("sheet", async () => {
    await lay(sheet, wanted);
    if (changed.length && changed.length < wanted.length) await lay(some, changed);
  });
  log.goOn();
  // of some scenes only, the file tells no more than the film does
  const part = partOf(made, wanted[0].from / video.settings.fps, wanted.at(-1)!.to / video.settings.fps);
  if (video.settings.captions === "file") captionFiles(out, log).forEach(({ path, copy }, i) => [path, copy].forEach((name) => writeWhole(name, [toSrt, toVtt][i](part))));
  const size = readFileSync(out).length;
  if (!options.only) log.save({ script: basename(file), source, out, size: job.size, fps: job.fps, engine: engineKey(), own: pieces.map((piece) => piece.own), sounds: soundsOf(video, said), files: [...pieces.map((piece) => piece.file), ...said.files].map((path) => basename(path)), seconds: made.duration, bytes: size, settings: video.settings, voice: { from: said.from, notes: said.notes }, frames: drawn, took: log.took, problems: problems.list, scenes: outline(video), captions: made.captions.map((c) => ({ at: +c.start.toFixed(2), text: c.words.map((w) => w.w).join(" ") })) });
  report(file, problems, { source, log, tell });
  if (told) tell(`N names sound like this: ${told}. ${SAY}`);
  // which reading was chosen is right nearly always, so the other one stays in the report
  const OF_IT = / by the recogniser$/;
  const [words, misheard, others] = [(note: string) => !note.startsWith("voice ") && !OF_IT.test(note), (note: string) => OF_IT.test(note), (note: string) => note.startsWith("voice ")].map((of) => said.notes.filter(of));
  const list = (notes: string[]) => `${notes.slice(0, 10).map((note) => note.replace(/ \(else .*\)$/, "").replace(OF_IT, "")).join("; ")}${notes.length > 10 ? `; ${notes.length - 10} more in report.json` : ""}`;
  if (words.length) tell(`N voice: ${list(words)}. Wrong? Write [word](=as it sounds)`);
  if (misheard.length) tell(`N voice: a speech recogniser has listened: ${list(misheard)}. Everyday words are nearly always said right all the same: go on. A name: [name](=as it sounds)`);
  for (const note of others.slice(0, 3)) tell(`N ${note}`);
  keep(log, source);
  prune(log);
  const took = Object.values(log.took).reduce((a, b) => a + b, 0);
  const again = pieces.length - wanted.filter((piece) => !piece.ready).length;
  tell(`ok  ${shown(out)}  ${clock((wanted.at(-1)!.to - wanted[0].from) / video.settings.fps)}  ${video.width}x${video.height}  ${(size / 1e6).toFixed(1)} MB  (${Math.round(took)} s${before && again ? `, ${again < pieces.length ? `${pieces.length - again} of ${pieces.length} scenes drawn` : "no scene drawn"} again` : ""})`);
  const all = `all scenes: ${shown(sheet)}`;
  if (among) return same ? undefined : among.seen(out, video);
  if (same) console.log(`nothing looks different from the last build; ${all}`);
  else if (!changed.length) console.log(`nothing new to look at: the same scenes as before, but fewer or in another order; ${all}`);
  else if (changed.length < wanted.length) console.log(`look once: ${shown(some)}  (what looks different: scene ${changed.map((piece) => piece.index + 1).join(", ")}; ${all})`);
  else console.log(`look once: ${shown(sheet)}`);
}

const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").trim().split(/\s+/).filter(Boolean);

/** When the words of a quote are spoken: a comment on the transcript leads to its place in the script with this. */
function find(quote: string, words: Word[]): number[] {
  const wanted = plain(quote);
  const said = words.map((word) => plain(word.w).join(""));
  const starts = said.flatMap((_, i) => (wanted.length && wanted.every((word, j) => said[i + j] === word) ? [i] : []));
  return starts.map((i) => words[Math.min(i + wanted.length - 1, words.length - 1)].e - 0.02);
}

/** A folder with a web page around finished videos, and what to publish it with. */
async function page(files: string[], options: Options & Given): Promise<void> {
  const made: Made[] = [];
  for (const file of files) {
    const { source, video: first } = open(file, options);
    const log = new Log(file);
    const said = assemble(first, log, false);
    const film = finished(file, source, first, log, said);
    const [latest] = builds(log, file);
    const why = !latest ? "has no video yet" : latest.source === source && latest.engine !== engineKey() ? "has a video by another version of the skill" : "has changed since its video was made";
    if (!film) throw new UserError(`${shown(file)} ${why}. Run first: nv build ${shown(file)}`);
    made.push(film);
  }
  const { name, dir } = made[0].video;
  const folder = resolve(options.out ?? join(dir, `${name}-page`));
  const before = givenTo(folder);
  const kept = (["title", "note", "credits", "scripts"] as const).filter((what) => options[what] === undefined && before[what]);
  const given = { ...before, ...Object.fromEntries((["title", "note", "credits", "scripts"] as const).flatMap((what) => (options[what] === undefined ? [] : [[what, options[what]]]))) };
  const title = given.title || titleOf(made[0].video);
  const { files: written, bytes, version, about, open: changed } = await writePage(made, folder, title, { given, read: (texts, out) => recite(texts, out, new Log(files[0], out)) });
  const large = written.filter((path) => statSync(path).size > 32 * 2 ** 20);
  if (large.length) console.log(`W size ${large.map((path) => basename(path)).join(", ")}: an artifact takes at most 32 MB per file. Fix: nv build --size 720p`);
  console.log(`ok  ${shown(folder)}  ${written.length} files, ${(bytes / 1e6).toFixed(1)} MB. To look at it: ${shown(written[0])}`);
  for (const { code, message, fix } of lintAsides(made.map(({ video }) => video))) console.log(`W ${code} ${message} Fix: ${fix}`);
  if (kept.length) console.log(`as before: ${kept.map((what) => (what === "scripts" ? "--scripts" : `--${what} ${JSON.stringify(before[what])}`)).join(" ")}`);
  const known = artifactOf(made[0].video);
  const address = /^https?:/.test(known ?? "");
  if (known && changed.length) console.log(`W version the page has changed (${changed.slice(0, 4).join(", ")}${changed.length > 4 ? ", ..." : ""}) and is still version ${version} Fix: if version ${version} is published, add a line under ## versions: - ${version + 1} | what has changed`);
  console.log(`${known ? `update the artifact (${address ? `slug and base_version from get_artifact ${JSON.stringify({ slug: known })}` : "base_version from get_artifact"})` : "publish"} with publish_files ${JSON.stringify({ ...(known ? { slug: address ? "..." : known, base_version: "..." } : { title, icon: "video" }), ...(version > 1 && { label: `Version ${version}${about && `: ${about}`}`.slice(0, 100) }), files: written.map((path) => ({ as: basename(path), path: path.replaceAll("\\", "/") })) })}`);
}

/** Single frames, with what is on them and where. */
async function at(file: string, times: string[], options: Options): Promise<void> {
  const { source, video: first } = open(file, options);
  const log = new Log(file);
  const said = assemble(first, log, false);
  const { video, plan: made } = plan({ file, source, size: options.size, track: said.track });
  const composer = await Composer.open(video, made);
  const seconds = (time: string) => {
    const parts = time.split(":").map(Number);
    const t = Math.min(made.duration - 0.01, parts.length > 1 ? parts[0] * 60 + parts[1] : parts[0]);
    if (!Number.isFinite(t) || !time) throw new UserError(`"${time}" is not a time: write 12.4 or 1:05, or 12-13.5 for twelve frames between the two`);
    return t;
  };
  const wanted = times.flatMap((time) => {
    if (/^[\d.:-]+$/.test(time)) return [time];
    const found = find(time, made.words);
    if (!found.length) throw new UserError(`nobody says "${time}" in ${shown(file)}`);
    return found.slice(0, 5).map((t) => t.toFixed(2));
  });
  if (!wanted.length) throw new UserError(`write: nv at ${shown(file)} 12.4   or 20-21 for a strip, or "some words" for the moment they are said`);
  const film = wanted.some((time) => time.includes("-")) ? finished(file, source, first, log, said)?.file : undefined;
  for (const time of wanted) {
    const [from, to] = time.split("-");
    if (to !== undefined) {
      const [a, b] = [seconds(from), seconds(to)].sort((x, y) => x - y);
      if (b - a < 0.05) throw new UserError(`${time} is no stretch of this video, which lasts ${made.duration.toFixed(1)} s`);
      const strip = log.path(`at-${a.toFixed(1)}-${b.toFixed(1)}.jpg`);
      await writeSheet(composer, video, strip, Array.from({ length: 12 }, (_, i) => a + ((b - a) * i) / 11).map((t) => ({ t, label: t.toFixed(2) })));
      console.log(`${clock(a)} to ${clock(b)}  ${shown(strip)}${film ? `\n  ${levels(film, a, b)}` : ""}`);
      continue;
    }
    const t = seconds(from);
    await composer.show(t);
    const out = log.path(`at-${t.toFixed(1)}.png`);
    writeFileSync(out, await composer.surface.encode("png"));
    const scene = video.scenes.findLast((s) => s.start <= t)!;
    const word = made.words.findLast((w) => w.s <= t);
    console.log(`${clock(t)}  scene ${scene.index + 1} ${scene.kind} (line ${scene.line})  word "${word?.w ?? ""}"  ${shown(out)}`);
    const seen: Drawn[] = [];
    for (const d of composer.pen.drawn.filter((d) => d.text && d.layer !== "caption" && d.alpha > 0.1)) {
      // the coloured pieces of a line of code are one text
      const last = seen.at(-1);
      if (last?.kind === "text" && d.kind === "text" && last.layer === d.layer && Math.abs(last.y - d.y) < 2 && Math.abs(last.x + last.w - d.x) < 3) Object.assign(last, { text: last.text + d.text, w: d.x + d.w - last.x });
      else seen.push({ ...d });
    }
    console.log(`  ${seen.slice(0, 30).map((d) => `${shortArt(d.text.trim())}@${Math.round(d.x)},${Math.round(d.y)}+${Math.round(d.w)}x${Math.round(d.h)}`).join("  ")}`);
  }
  composer.close();
}

const PHOTO = /\.(jpe?g|png|webp|gif|avif|bmp|tiff?|hei[cf]|mp4|mov|m4v|webm)$/i;

/** The photos and films of a folder on one sheet, in the order in which they were taken. */
async function album(names: string[]): Promise<void> {
  const files = names.flatMap((name) => {
    if (!existsSync(name)) throw new UserError(`no file or folder ${name}`);
    return statSync(name).isDirectory() ? readdirSync(name).filter((file) => PHOTO.test(file)).map((file) => join(name, file)) : [name];
  });
  if (!files.length) throw new UserError(`no photos in ${names.join(", ")}`);
  const all = files.map((name) => {
    // the date stands in the first part of the file
    const head = Buffer.alloc(65536);
    const file = openSync(name, "r");
    readSync(file, head, 0, head.length, 0);
    closeSync(file);
    return { name, path: resolve(name), at: taken(name, head) };
  }).sort((a, b) => a.at.localeCompare(b.at) || a.name.localeCompare(b.name, "en", { numeric: true }));
  const bad = all.filter(({ name, path }) => !/\.(mp4|mov|m4v|webm|mkv|avi)$/i.test(name) && !isPicture(path));
  if (bad.length) console.log(`W left out, cannot be read: ${bad.slice(0, 6).map(({ name }) => basename(name)).join(", ")}${bad.length > 6 ? ` and ${bad.length - 6} more` : ""}. Save as JPEG first (macOS: sips -s format jpeg *.heic --out .)`);
  const readable = all.filter((file) => !bad.includes(file));
  mkdirSync(resolve(".nv"), { recursive: true });
  for (let i = 0; i < readable.length; i += 48) {
    const [page, sheet] = [readable.slice(i, i + 48), join(resolve(".nv"), `album${readable.length > 48 ? `-${i / 48 + 1}` : ""}.jpg`)];
    await writeAlbum(page, sheet);
    console.log(`look once: ${shown(sheet)}  (${page.length} in the order they were taken, ${page[0].at} to ${page.at(-1)!.at})`);
  }
  console.log("  Names of people and places come from the user, a text or the file names. Never guess them from a picture: write what is seen, or ask.");
}

/** What is in a recording that nobody has described: how long it is, where there is sound, and twelve pictures. */
async function look(files: string[]): Promise<void> {
  const [file = "", part = ""] = files;
  // several files, a folder, or a single photo
  if (existsSync(part) || (existsSync(file) && statSync(file).isDirectory()) || /\.(jpe?g|png|webp|avif|bmp|tiff?|hei[cf])$/i.test(file)) return album(files);
  const path = resolve(file);
  const media = existsSync(path) ? probe(path) : undefined;
  if (!media) throw new UserError(existsSync(path) ? `${file} is neither a video nor a sound` : `no file ${file}`);
  const [, a = "0", b = String(media.seconds)] = /^([\d.]+)-([\d.]+)$/.exec(part) ?? [];
  const [from, to] = [+a, Math.min(+b, media.seconds)];
  if (part && !(to > from)) throw new UserError(`write: nv look ${file} 3-9.5   for the seconds between; it has ${media.seconds.toFixed(1)}`);
  console.log(`${file}  ${media.seconds.toFixed(1)} s${media.picture ? `  ${media.width}x${media.height}` : ""}  ${media.sound ? "with sound" : "without sound"}`);
  const sounds = media.sound && soundsIn(path, media.seconds, from, to);
  if (media.sound) console.log(sounds ? `  sound from ${sounds}` : `  nothing to hear${part ? ` between ${from} and ${to}` : " in it"}`);
  const tracks = media.sound ? tracksIn(path) : [];
  if (tracks.length > 1) console.log(`  ${tracks.length} sound tracks: ${tracks.map((name) => name || "without a name").join("; ")}`);
  const { steps = [] } = existsSync(infoPath(path)) ? readInfo(path, media.width, media.height) : {};
  if (steps.length) console.log(`  in it: ${steps.map(({ t, step }) => `${t.toFixed(1)} ${step}`).join(", ")}`);
  if (!media.picture) return;
  const reel = new Reel({ path, ...media, sound: "off", speed: 1, range: [from, to], parts: [{ start: 0, from, to }], quotes: [] }, 30, 480);
  const sheet = join(resolve(".nv"), `look-${basename(file).replace(/\W+/g, "-")}.jpg`);
  mkdirSync(dirname(sheet), { recursive: true });
  const times = Array.from({ length: 12 }, (_, i) => ((to - from) * (i + 0.5)) / 12);
  await writeSheet({ surface: reel.picture, show: (t) => reel.show(t) }, { width: media.width, height: media.height, settings: { fps: 30 } }, sheet, times.map((t) => ({ t, label: `${(from + t).toFixed(1)} s` })));
  reel.close();
  console.log(`  look once: ${shown(sheet)}`);
}

interface Taken { url: string; steps: string[]; size: string; scale: number; signedIn?: boolean; seconds?: number }
interface TakeOptions { size?: string; scale?: string; window?: string; seconds?: string; login?: boolean; "signed-in"?: boolean }

/** Pictures of a page, or a film of it. How each one was taken is kept, so that `nv shot again` can take them anew when
 *  the page has changed. Words that were hidden, passwords and what was typed into a covered field are not kept. */
async function shot(args: string[], options: TakeOptions, film = false): Promise<void> {
  if (!args.length) throw new UserError(film ? "write: nv record URL [click=TARGET wait=5000 ...] OUT.mp4   or: nv record screen OUT.mp4 --seconds 10" : "write: nv shot URL OUT.png [click=TARGET type=TARGET=TEXT wait=800 OUT2.png ...]");
  const seconds = options.seconds === undefined ? undefined : Number(options.seconds);
  if (seconds !== undefined && !(seconds > 0 && seconds <= 600)) throw new UserError("--seconds is a number up to 600");
  // whoever does not want this at all can switch it off
  if ((args[0] === "screen" || options.login) && process.env.NV_SCREEN === "off") throw new UserError("the desktop is off limits here (NV_SCREEN=off): no recording of the screen and no window. Ask the user for a file");
  if (args[0] === "screen" && film) {
    if (!seconds || !args[1] || !isRecording(args[1])) throw new UserError("write: nv record screen OUT.mp4 --seconds 10   (OUT.wav for the sound alone)");
    return recordScreen(args[1], grabber(process.platform, { window: options.window, sound: loopback(soundInputs(process.platform, ask)) }), seconds, (line) => console.log(line));
  }
  if (args[0] === "screen") return console.log(captureScreen(args[1] ?? "screen.png", options.window));
  if (options.login) {
    console.log("a browser window opens: sign in there, then close the browser");
    await signIn(args[0]);
    return console.log("done. Add --signed-in to the commands that need it");
  }
  const store = resolve(".nv", "_shots.json");
  const known = readJson<Record<string, Taken>>(store) ?? {};
  const taken: typeof known = {};
  const results = (steps: string[]) => steps.filter((step) => /\.png$/i.test(step) && !/^\w+=/.test(step) || isRecording(step));
  const take = async ({ url, steps, size, scale, signedIn, seconds }: Taken) => {
    const [width, height] = size.split("x").map(Number);
    if (!(width > 100 && height > 100)) throw new UserError("--size is WIDTHxHEIGHT, such as 1280x720 or 390x780");
    const tell = (line: string) => console.log(line);
    const file = steps.find(isRecording);
    const clean = file ? await record(url, steps.filter((step) => step !== file), file, { width, height, scale, signedIn, seconds }, tell) : await capture(url, steps, { width, height, scale, signedIn }, tell);
    taken[results(steps).join(" ") || "shot.png"] = { url: clean(url), steps: steps.map(clean), size, scale, signedIn, seconds };
  };
  if (args[0] === "again") {
    const wanted = Object.values(known).filter(({ steps }) => args.length === 1 ? steps.some(isRecording) === film : results(steps).some((name) => args.slice(1).some((x) => basename(x) === basename(name))));
    if (!wanted.length) throw new UserError(`nothing like that was taken in this folder. Known: ${Object.keys(known).join(", ") || "none"}`);
    for (const each of wanted) {
      if ([each.url, ...each.steps].some((text) => text.includes("***"))) console.log(`!!  not taken again: what *** stands for is secret and was not kept. Fill it in: nv ${film ? "record" : "shot"} ${each.url} ${each.steps.map((step) => (/\s/.test(step) ? `"${step}"` : step)).join(" ")}`);
      else await take(each);
    }
  } else {
    const steps = args.slice(1);
    if (steps.some(isRecording) !== film) throw new UserError(film ? "a recording needs a file to go to: OUT.mp4, or OUT.wav for the sound alone" : "for a film or a sound use: nv record");
    await take({ url: args[0], steps, size: options.size ?? "1280x720", scale: Number(options.scale ?? (film ? 1.5 : 2)), signedIn: options["signed-in"], seconds });
  }
  mkdirSync(dirname(store), { recursive: true });
  if (!existsSync(join(dirname(store), ".gitignore"))) writeFileSync(join(dirname(store), ".gitignore"), "*\n");
  // another nv may have written there meanwhile, or is about to
  inTurn(store, () => writeWhole(store, JSON.stringify({ ...readJson<typeof known>(store), ...taken }, null, 1)));
}

const OPTIONS = {
  allowPositionals: true,
  allowNegative: true,
  options: {
    out: { type: "string", short: "o" }, title: { type: "string" }, note: { type: "string" }, credits: { type: "string" }, scripts: { type: "boolean" }, size: { type: "string" }, only: { type: "string" }, fps: { type: "string" }, fresh: { type: "boolean" }, sheet: { type: "boolean" },
    login: { type: "boolean" }, "signed-in": { type: "boolean" }, browser: { type: "boolean" }, offline: { type: "boolean" }, scale: { type: "string" }, seconds: { type: "string" }, window: { type: "string" }, help: { type: "boolean", short: "h" },
  },
} as const;
const { values, positionals: [command = "help", ...rest] } = (() => {
  try {
    return parseArgs(OPTIONS);
  } catch (error) {
    console.error(`E ${(error as Error).message.split(". ")[0]}. See: nv help`);
    process.exit(2);
  }
})();

const COMMANDS: Record<string, () => unknown> = {
  build: () => many() ? each(scripts(), values, "sheet", (script, among) => build(script, values, among), true) : build(open(scripts()[0], values), values),
  check: () => many() ? each(scripts(), values, values.sheet ? "draft" : "", (script, among) => check(script, values, among), false) : check(open(scripts()[0], values), values),
  at: () => at(script(), rest.slice(1), values),
  page: () => page(scripts(), values),
  look: () => look(rest),
  gallery: async () => {
    const result = await gallery(rest, values.out);
    console.log(rest.length ? shown(result) : result);
  },
  shot: () => shot(rest, values),
  record: () => shot(rest, values, true),
  setup: () => setup(values),
  doctor: () => process.exitCode = doctor() ? 0 : 3,
  help: () => console.log(help(rest.join(" "))),
  _draw: async () => {
    const { job, pieces } = readJob(rest[0]);
    console.log(await drawPieces(job, rest[1].split(",").map((i) => pieces.find((piece) => piece.index === Number(i))!), Number(rest[2])));
  },
};
const script = () => {
  if (!rest[0]) throw new UserError(`write: nv ${command} SCRIPT.md`);
  needSetup();
  return rest[0];
};
const SCENE = new RegExp(`^## *(?:${Object.keys(KINDS).join("|")}) *(?::|$)`, "m");
/** The scripts that are meant: files, and patterns such as "clips/*.md", which stand for the files that hold scenes. No shell of Windows knows such patterns. */
const scripts = () => [...new Set([script(), ...rest.slice(1)].flatMap((name) => {
  if (existsSync(name) || !/[*?{]/.test(name)) return [name];
  const found = globSync(name.replaceAll("\\", "/")).filter((file) => /\.md$/i.test(file) && SCENE.test(readFileSync(file, "utf8"))).sort();
  if (!found.length) throw new UserError(`${name}: no script is called like that`);
  return found;
}))];
const many = () => scripts().length > 1;

try {
  if (values.help) console.log(help(command === "help" ? "" : command));
  else if (!Object.hasOwn(COMMANDS, command)) throw new UserError(`no command "${command}": ${Object.keys(COMMANDS).filter((name) => !name.startsWith("_")).join(", ")}`);
  else await COMMANDS[command]();
} catch (error) {
  const { message, stack = "", code } = error as UserError;
  if (error instanceof UserError) console.error(`E ${message}`);
  else {
    // a fault of the skill or of a custom scene: its place is enough to go on, the rest is in a file
    const trace = join(tmpdir(), "nv-error.txt");
    writeFileSync(trace, stack);
    const place = stack.split("\n").find((line) => /\.ts:\d+/.test(line))?.replace(/^\s*at |file:\/\/\/?/g, "") ?? "";
    console.error(`E ${message}  at ${place}  (all of it: ${trace.replaceAll("\\", "/")})`);
  }
  process.exitCode = error instanceof UserError ? code : 1;
}
// whatever a mistake may have left open does not keep this from ending
process.exit();
