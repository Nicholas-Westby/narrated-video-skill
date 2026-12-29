// Draws the frames and feeds them to ffmpeg, scene by scene, in as many processes as the free memory and the
// processor allow. The pieces are then joined without encoding again, and the sound is laid under them.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, writeSync } from "node:fs";
import { availableParallelism } from "node:os";
import { basename, dirname } from "node:path";
import { nameTracks } from "./boxes.ts";
import { SAME, blend, heard, loud } from "./clips.ts";
import { Composer } from "./compose.ts";
import { type Layer, effectsOf } from "./effects.ts";
import { run, start } from "./ffmpeg.ts";
import { MADE } from "./keep.ts";
import type { Log } from "./log.ts";
import { freeMemory } from "./memory.ts";
import { inputs, mixes, pausesOf, stretches, tracksOf } from "./music.ts";
import { NV, UserError, moveFile } from "./paths.ts";
import type { Piece } from "./pieces.ts";
import { Problems } from "./problems.ts";
import { parse } from "./script.ts";
import { type Plan, schedule } from "./timeline.ts";
import type { Track, Video, Word } from "./types.ts";

/** Everything another process needs to arrive at the same frames. */
export interface Job { file: string; source: string; size?: string; fps?: number; track: Track }

/** The script with all its times. The same job gives the same result in every process. */
export function plan(job: Job, problems = new Problems()): { video: Video; plan: Plan } {
  const video = parse(job.file, job.source, problems, job);
  return { video, plan: schedule(video, job.track, problems) };
}

/** Seconds without a new picture after which a process counts as stuck. */
const PATIENCE = Number(process.env.NV_PATIENCE) || 120;

/** How many processes: each needs about 400 MB at 1080p and one or two cores. */
function jobsFor(frames: number, pieces: number, height: number): number {
  const wanted = Number(process.env.NV_JOBS);
  const most = wanted >= 1 ? Math.floor(wanted) : Math.min(Math.ceil(availableParallelism() / 2), Math.floor((freeMemory() - 500e6) / (height > 800 ? 420e6 : 280e6)), Math.ceil(frames / 150));
  return Math.max(1, Math.min(pieces, most));
}

/** What the computer has room for, shared by films that are made at the same time: each gets as many processes as are free, and waits while none is. */
export class Room {
  readonly size = Math.max(1, Math.floor(Number(process.env.NV_JOBS)) || Math.ceil(availableParallelism() / 2));
  private free = this.size;
  private waiting: (() => void)[] = [];
  async take(most: number): Promise<number> {
    while (this.free < 1) await new Promise<void>((go) => this.waiting.push(go));
    const some = Math.min(this.free, most);
    this.free -= some;
    return some;
  }
  give(some: number): void {
    this.free += some;
    for (const go of this.waiting.splice(0)) go();
  }
}

/** Draws pieces one after the other; this is what each process runs. Returns the number of frames that differed
 *  from the one before, which is what the time goes into. */
export async function drawPieces(job: Job, pieces: Piece[], threads: number): Promise<number> {
  const made = plan(job);
  const { width, height, settings: { fps } } = made.video;
  const composer = await Composer.open(made.video, made.plan);
  let drawn = 0;
  let told = 0;
  for (const { index, from, to, file } of pieces) {
    // a name of its own: two builds in one folder may draw the same scene at the same time
    const part = `${file}.${process.pid}.part.mp4`;
    const { child, done } = start(["-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${width}x${height}`, "-r", String(fps), "-i", "pipe:0", "-an", "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-threads", String(threads), "-g", String(fps * 5), "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-video_track_timescale", "90000", part], "pipe");
    // ffmpeg may die in the middle; `done` says why, and this keeps the broken pipe from hiding it
    child.stdin!.on("error", () => {});
    let failed = false;
    done.catch(() => (failed = true));
    // a sign of life, with the place, for whoever waits for this process; written at once, because the next picture may hang
    const tell = (frame: number) => {
      told = performance.now();
      writeSync(1, `scene ${index + 1} at ${(frame / fps).toFixed(1)} s\n`);
    };
    for (let frame = from; frame < to && !failed; ) {
      tell(frame);
      await composer.show(frame / fps);
      drawn++;
      const picture = composer.surface.data();
      // nothing changes before `next`, so the same picture goes out again until then
      const until = Math.min(to, Math.max(frame + 1, Math.ceil(composer.clock.next * fps - 1e-6)));
      for (; frame < until && !failed; frame++) {
        if (performance.now() - told > 1000) tell(frame);
        if (!child.stdin!.write(picture)) await Promise.race([new Promise((ready) => child.stdin!.once("drain", ready)), done.catch(() => {})]);
      }
    }
    child.stdin!.end();
    await done;
    try {
      moveFile(part, file);
    } catch (error) {
      if (!existsSync(file)) throw error;
      rmSync(part, { force: true });
    }
  }
  composer.close();
  return drawn;
}

/** What is heard: what is said, with all sounds that belong to it; what the film can be heard without, in files of its own; and the words. */
export interface Heard { wav: string; others: Partial<Record<Layer, string>>; words: Word[] }

/** Draws the pieces that are missing and joins all of them to `out`, with their sound. */
export async function render(job: Job, video: Video, pieces: Piece[], { wav, others, words }: Heard, out: string, log: Log, room?: Room): Promise<{ frames: number; drawn: number; jobs: number }> {
  const { title, fps, voice } = video.settings;
  const missing = pieces.filter((piece) => !piece.ready);
  const frames = missing.reduce((n, piece) => n + piece.to - piece.from, 0);
  const most = missing.length ? jobsFor(frames, missing.length, Math.min(video.width, video.height)) : 0;
  const jobs = room && most ? await room.take(most) : most;
  let drawn = 0;
  if (jobs) {
    mkdirSync(log.shared("_pieces"), { recursive: true });
    const state = log.work("job.json");
    writeFileSync(state, JSON.stringify({ job, pieces }));
    const lanes = Array.from({ length: jobs }, () => ({ list: [] as number[], frames: 0 }));
    for (const piece of [...missing].sort((a, b) => b.to - b.from - (a.to - a.from))) {
      const lane = lanes.reduce((a, b) => (b.frames < a.frames ? b : a));
      lane.list.push(piece.index);
      lane.frames += piece.to - piece.from;
    }
    const threads = Math.max(1, Math.floor(availableParallelism() / Math.max(jobs, room?.size ?? 0)));
    const counts = await Promise.all(lanes.map(async ({ list }) => {
      const child = spawn(process.execPath, [NV, "_draw", state, list.join(), String(threads)], { stdio: ["ignore", "pipe", "pipe"] });
      let [said, errors, silent] = ["", "", 0];
      child.stdout.on("data", (chunk) => [said, silent] = [(said + chunk).slice(-200), 0]);
      const last = () => said.trim().split("\n").at(-1)!;
      child.stderr.on("data", (chunk) => (errors += chunk));
      // counted in ticks and not by the clock, because a computer that slept has not been waiting
      const watch = setInterval(() => {
        if (log.outdated()) child.kill("SIGKILL");
        if (++silent < PATIENCE) return;
        errors = `no picture for ${PATIENCE} s after ${last() || "the start"}. In a custom scene that is a loop without an end; otherwise build again, and tell the user if it stays`;
        child.kill("SIGKILL");
      }, 1000);
      const code = await new Promise<number | null>((done, reject) => child.once("error", reject).once("close", done)).finally(() => clearInterval(watch));
      log.event("drew", { scenes: list.map((i) => i + 1), code, last: last(), errors });
      log.goOn();
      if (code !== 0) throw new UserError(`drawing scene ${list.map((i) => i + 1).join(", ")} failed: ${errors.trim().replace(/^E /, "").split("\n").slice(0, 6).join("\n")}`, 1);
      return Number(last());
    })).finally(() => room?.give(jobs));
    drawn = counts.reduce((a, b) => a + b, 0);
  }
  const list = log.work("pieces.txt");
  writeFileSync(list, pieces.map(({ file }) => `file '${file.replaceAll("\\", "/").replaceAll("'", "'\\''")}'`).join("\n"));
  const [from, length] = [pieces[0].from / fps, (pieces.at(-1)!.to - pieces[0].from) / fps];
  const clips = heard(video).filter(({ start }) => start >= from && start < from + length);
  const music = stretches(video, from, length);
  const level = loud(wav);
  // what is said comes first, then what a film can be heard without
  const layers = Object.keys(others) as Layer[];
  const before = 2 + layers.length;
  const extra = [...layers.flatMap((what) => ["-ss", from.toFixed(4), "-i", others[what]!]), ...inputs(music), ...clips.flatMap((clip) => ["-ss", clip.from.toFixed(4), "-t", clip.seconds.toFixed(4), "-i", clip.path])];
  const effects = effectsOf(video);
  const tracks = tracksOf(video, effects);
  const pauses = pausesOf(video, words, effects).map(([a, b]): [number, number] => [a - from, b - from]);
  const filters = [
    ...(clips.length ? [blend(clips, level, before + music.length, from)] : tracks.length > 1 ? [`[1:a]${SAME}[talk]`] : []),
    ...(tracks.length > 1 ? [mixes(tracks, Object.fromEntries(layers.map((what, i) => [what, 2 + i])), music, pauses, voice === "none" && !clips.length ? undefined : level > -50 ? level : -18, before, length)] : []),
  ];
  const mix = [...(filters.length ? ["-filter_complex", filters.join(";")] : []), "-map", "0:v", ...(tracks.length > 1 ? tracks.flatMap((_, i) => ["-map", `[a${i}]`]) : ["-map", clips.length ? "[talk]" : "1:a"])];
  const named = tracks.flatMap(({ name }, i) => [`-metadata:s:a:${i}`, `handler_name=${name}`, `-metadata:s:a:${i}`, `title=${name}`, `-metadata:s:a:${i}`, "language=eng", `-disposition:a:${i}`, i ? "0" : "default", `-b:a:${i}`, i ? "96k" : "128k"]);
  await run(["-f", "concat", "-safe", "0", "-i", list, "-ss", from.toFixed(4), "-i", wav, ...extra, ...mix, "-c:v", "copy", "-c:a", "aac", ...named, "-ar", "48000", "-ac", "2", "-t", String(length), "-metadata", `title=${title}`, "-metadata", `comment=${MADE}`, "-movflags", "+faststart", log.work("film.mp4")]);
  if (tracks.length > 1) nameTracks(log.work("film.mp4"), tracks.map(({ name }) => name));
  log.goOn();
  mkdirSync(dirname(out), { recursive: true });
  try {
    moveFile(log.work("film.mp4"), out);
  } catch (error) {
    throw new UserError(`${basename(out)} cannot be replaced (${(error as NodeJS.ErrnoException).code}): it is probably open in a player. Close it and build again; nothing has to be drawn anew`, 1);
  }
  return { frames, drawn, jobs };
}

export const readJob = (path: string): { job: Job; pieces: Piece[] } => JSON.parse(readFileSync(path, "utf8")) as { job: Job; pieces: Piece[] };
