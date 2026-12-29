// Recordings that play inside a video: what a file holds, its pictures one after the other, and its sound.
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { statSync } from "node:fs";
import type { Readable } from "node:stream";
import { type Picture, type Surface, createSurface } from "./canvas.ts";
import { ask, ffmpegPath } from "./ffmpeg.ts";
import { UserError } from "./paths.ts";
import type { Clip, Rect, Video } from "./types.ts";

export interface Media { seconds: number; width: number; height: number; /** Whether there is something to see, and to hear. */ picture: boolean; sound: boolean }

const known = new Map<string, Media | undefined>();
/** What is in a recording, read from what ffmpeg says when it opens one. */
export function probe(path: string): Media | undefined {
  const { size, mtimeMs } = statSync(path);
  const key = `${path}|${size}|${mtimeMs}`;
  if (known.has(key)) return known.get(key);
  const said = ask(["-i", path]);
  // the cover of a song is no moving picture
  const [, w, h, dw, dh] = said.split("\n").filter((line) => / Video: /.test(line) && !/attached pic/.test(line)).map((line) => /, (\d{2,5})x(\d{2,5})(?:.*? DAR (\d+):(\d+))?/.exec(line)).find(Boolean) ?? [];
  const turned = Math.abs(Number(/rotation of (-?[\d.]+) degrees/.exec(said)?.[1] ?? 0)) % 180 > 45;
  const wide = w ? Math.round(dw ? (+h * +dw) / +dh : +w) : 0;
  const time = (text: string) => [...text.matchAll(/(?:Duration: |time=)(\d+):(\d+):([\d.]+)/g)].map(([, hours, minutes, seconds]) => +hours * 3600 + +minutes * 60 + +seconds).at(-1) ?? 0;
  const sound = / Audio: /.test(said);
  // what a browser records does not say how long it is
  const seconds = time(said) || (w || sound ? time(ask(["-i", path, "-map", "0", "-c", "copy", "-f", "null", "-"])) : 0);
  const media = seconds > 0 ? { seconds, width: turned ? +h : wide, height: turned ? wide : +(h ?? 0), picture: Boolean(w), sound } : undefined;
  known.set(key, media);
  return media;
}

const listened = new Map<string, [from: number, to: number][]>();
/** When there is something to hear in a recording. */
export function heardIn(path: string, seconds: number): [from: number, to: number][] {
  const key = `${path}|${statSync(path).mtimeMs}`;
  if (!listened.has(key)) {
    const said = ask(["-i", path, "-map", "0:a:0", "-af", "silencedetect=noise=-42dB:d=0.35", "-f", "null", "-"]);
    const silent = [...said.matchAll(/silence_start: (-?[\d.]+)|silence_end: ([\d.]+)/g)].map(([, start, end]) => Number(start ?? end));
    const edges = [0, ...silent.map((t) => Math.max(0, t)), ...(silent.length % 2 ? [] : [seconds])];
    listened.set(key, Array.from({ length: Math.floor(edges.length / 2) }, (_, i): [number, number] => [edges[i * 2], edges[i * 2 + 1]]).filter(([a, b]) => b - a > 0.05 && a < seconds - 0.2));
  }
  return listened.get(key)!;
}
/** The same in words: "1.2-3.4, 5.0-6.1", or "" when there never is. */
export function soundsIn(path: string, seconds: number, from = 0, to = seconds): string {
  const parts = heardIn(path, seconds).filter(([a, b]) => b > from && a < to);
  return parts.slice(0, 24).map((part) => part.map((t) => t.toFixed(1)).join("-")).join(", ") + (parts.length > 24 ? ", ..." : "");
}

const length = ({ speed }: Clip, part: { from: number; to: number }) => (part.to - part.from) / speed;
/** When a second of the file is on screen; NaN when it is not played. */
export function moment(clip: Clip, second: number): number {
  const part = clip.parts.find(({ from, to }) => second >= from - 0.02 && second <= to + 0.02);
  return part ? part.start + Math.max(0, second - part.from) / clip.speed : NaN;
}
/** What is on screen at `t`: which part, how far into it in seconds of the video, and whether it is moving. */
export function playing(clip: Clip, t: number): { part: number; into: number; moves: boolean } {
  const part = Math.max(0, clip.parts.findLastIndex(({ start }) => t >= start - 1e-6));
  const [into, all] = [t - clip.parts[part].start, length(clip, clip.parts[part])];
  return { part, into: Math.max(0, Math.min(into, all)), moves: into >= -1e-6 && into < all };
}
/** The second of the file that is on screen at `t`. */
export function second(clip: Clip, t: number): number {
  const { part, into } = playing(clip, t);
  return clip.parts[part].from + into * clip.speed;
}

/** When a part of a recording shows the most: where it differs most from how it ends, or else its middle. */
export function busiest(clip: Clip, part: Clip["parts"][number]): number {
  const [w, h, long] = [64, 36, part.to - part.from];
  const middle = part.start + long / clip.speed / 2;
  if (!clip.picture) return middle;
  const rate = Math.min(5, 60 / long);
  const { stdout } = spawnSync(ffmpegPath(), ["-v", "error", "-nostdin", "-ss", part.from.toFixed(3), "-t", long.toFixed(3), "-i", clip.path, "-an", "-sn", "-vf", `fps=${rate},scale=${w}:${h},format=gray`, "-f", "rawvideo", "-"], { maxBuffer: 2 ** 22, windowsHide: true });
  const pictures = Array.from({ length: Math.floor((stdout?.length ?? 0) / (w * h)) }, (_, i) => stdout.subarray(i * w * h, (i + 1) * w * h));
  const changes = pictures.map((picture) => picture.reduce((sum, x, i) => sum + Math.abs(x - pictures.at(-1)![i]), 0) / (w * h));
  const most = Math.max(0, ...changes);
  return most < 0.5 ? middle : part.start + (changes.indexOf(most) + 0.5) / rate / clip.speed;
}

/** The pictures of a clip, in the order in which they are shown. Going on is cheap; a jump starts ffmpeg anew. */
export class Reel {
  /** The picture that was shown last; blank before the first. */
  picture: Surface;
  /** A sound without a picture: how loud it is along the file, 0 to 1. */
  wave: number[] = [];
  private clip: Clip;
  private fps: number;
  private hide: Rect[];
  private pixels: ImageData;
  private child?: ChildProcess;
  /** The part that is being read, and the number of the picture that comes next in it. */
  private part = -1;
  private next = 0;
  private wake = () => {};

  /** `width`: how many pixels it will be wide at most. `hide`: what nobody may read, in pixels of the clip. */
  constructor(clip: Clip, fps: number, width: number, hide: Rect[] = []) {
    [this.clip, this.fps] = [clip, fps];
    const k = Math.min(1, width / (clip.width || 1));
    this.picture = createSurface(Math.max(1, Math.round(clip.width * k)), Math.max(1, Math.round(clip.height * k)));
    this.pixels = this.picture.getContext("2d").createImageData(this.picture.width, this.picture.height);
    this.hide = hide.map((r) => ({ x: r.x * k, y: r.y * k, w: r.w * k, h: r.h * k }));
    if (!clip.picture) this.wave = loudness(clip.path, clip.seconds);
  }

  /** Reads on until `picture` is the one for `t`. */
  async show(t: number): Promise<void> {
    if (!this.clip.picture) return;
    const { part, into } = playing(this.clip, t);
    const last = Math.max(0, Math.round(length(this.clip, this.clip.parts[part]) * this.fps) - 1);
    const wanted = Math.min(last, Math.floor(into * this.fps + 1e-3));
    if (part !== this.part || wanted < this.next - 1 || wanted > this.next + this.fps * 2) this.open(part, wanted);
    let read = false;
    while (this.child && this.next <= wanted && (await this.read())) {
      read = true;
      this.next++;
    }
    if (!read) return;
    const g = this.picture.getContext("2d");
    g.putImageData(this.pixels, 0, 0);
    pixelate(g, this.picture as unknown as Picture, this.hide, this.picture.width / 90);
    if (this.next > last) this.close();
  }

  private open(part: number, from: number): void {
    this.close();
    const { path, speed, parts, crop } = this.clip;
    [this.part, this.next] = [part, from];
    // The pictures lie on a grid that begins where the part begins, so a jump shows the same ones as playing. ffmpeg
    // starts at the last complete picture before the place: some films change only every few seconds. The first picture
    // that is wanted gets the time 0, or ffmpeg would fill the time before it with copies; and `fps` comes last of all that
    // changes times, because newer versions forget the rate after a setpts.
    const seek = Math.max(0, parts[part].from + (from * speed) / this.fps - 0.02);
    const filters = [`setpts=(PTS+${(seek - parts[part].from).toFixed(5)}/TB)/${speed}-${from}/${this.fps}/TB`, `fps=${this.fps}:start_time=0`, ...(crop ? [`crop=${[crop.w, crop.h, crop.x, crop.y].join(":")}`] : []), `scale=${this.picture.width}:${this.picture.height}:flags=bicubic`];
    const child = spawn(ffmpegPath(), ["-loglevel", "error", "-nostdin", "-noaccurate_seek", "-ss", seek.toFixed(5), "-i", path, "-an", "-sn", "-vf", filters.join(), "-f", "rawvideo", "-pix_fmt", "rgba", "pipe:1"], { stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
    const wake = () => this.wake();
    child.stdout!.on("readable", wake).on("end", wake).on("close", wake);
    child.once("error", wake);
    this.child = child;
  }

  /** The next picture; false when there is none, and then the last one stays. */
  private async read(): Promise<boolean> {
    const from = this.child!.stdout as Readable;
    const { buffer, byteOffset, byteLength } = this.pixels.data;
    const into = Buffer.from(buffer, byteOffset, byteLength);
    for (let at = 0; at < into.length; ) {
      const chunk = from.read(Math.min(into.length - at, from.readableLength)) as Buffer | null;
      if (chunk?.length) at += chunk.copy(into, at);
      else if (from.readableEnded || from.destroyed) return false;
      else await new Promise<void>((done) => (this.wake = done));
    }
    return true;
  }

  close(): void {
    // a polite request would make ffmpeg finish its writing first, into a pipe that nobody empties any more
    this.child?.stdout?.destroy();
    this.child?.kill("SIGKILL");
    this.child = undefined;
  }
}

/** Makes areas of a picture unreadable: few large squares, taken from the picture itself. */
export function pixelate(g: CanvasRenderingContext2D, picture: Picture, areas: Rect[], square: number): void {
  for (const { x, y, w, h } of areas) {
    const [columns, lines] = [Math.max(2, Math.round(w / square)), Math.max(1, Math.round(h / square))];
    const tiny = createSurface(columns, lines);
    tiny.getContext("2d").drawImage(picture, x, y, w, h, 0, 0, columns, lines);
    g.imageSmoothingEnabled = false;
    g.drawImage(tiny as unknown as CanvasImageSource, x, y, w, h);
    g.imageSmoothingEnabled = true;
  }
}

/** How loud a file is along its length, in tenths of a second; 1 is its loudest moment. */
function loudness(path: string, seconds: number): number[] {
  const { stdout } = spawnSync(ffmpegPath(), ["-loglevel", "error", "-nostdin", "-i", path, "-vn", "-ac", "1", "-ar", "8000", "-f", "s16le", "pipe:1"], { maxBuffer: 2 ** 30, windowsHide: true });
  const levels = Array.from({ length: Math.max(1, Math.ceil(seconds * 10)) }, (_, i) => {
    let sum = 0;
    const [from, to] = [i * 1600, Math.min(stdout.length - 1, (i + 1) * 1600)];
    for (let at = from; at < to; at += 2) sum += (stdout.readInt16LE(at) / 32768) ** 2;
    return to > from ? Math.sqrt(sum / ((to - from) / 2)) : 0;
  });
  const most = Math.max(...levels) || 1;
  return levels.map((level) => level / most);
}

/** How loud something is for the ear, in LUFS, silence left out; -70 is silence. `first` are filters that it goes through before. */
export function loud(path: string, from = 0, seconds = 1e5, first = ""): number {
  return Number([...ask(["-ss", String(from), "-t", String(seconds), "-i", path, "-vn", "-af", `${first}ebur128=framelog=verbose`, "-f", "null", "-"]).matchAll(/\bI:\s+(-?[\d.]+) LUFS/g)].at(-1)?.[1] ?? -70);
}

/** The sound of a file as plain numbers, one channel, `seconds` of it at most. */
export function decode(path: string, rate: number, seconds: number): Float32Array {
  const { stdout, stderr } = spawnSync(ffmpegPath(), ["-v", "error", "-nostdin", "-i", path, "-t", String(seconds), "-vn", "-ac", "1", "-ar", String(rate), "-f", "f32le", "-"], { maxBuffer: 2 ** 28, windowsHide: true });
  if (!stdout?.length) throw new UserError(`no sound can be read from ${path}. ${String(stderr).trim().split("\n").at(-1)}`);
  return new Float32Array(stdout.buffer.slice(stdout.byteOffset, stdout.byteOffset + (stdout.length & ~3)));
}

/** One format for everything that is mixed: old versions of ffmpeg do not see to it themselves. */
export const SAME = "aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo";
/** Adds sounds up. amix alone would make each one quieter, and the rest louder again when one ends: so none of them
 *  may end before the first, and the loss is made good. Versions before 4.4 know no other way. */
export const together = (count: number) => `amix=inputs=${count}:duration=first,volume=${count}`;

/** One stretch of sound from a clip, and where it goes. */
export interface Piece { path: string; from: number; seconds: number; speed: number; start: number; low: boolean }
export const heard = (video: Video): Piece[] => video.scenes.flatMap(({ clip }) => (clip && clip.sound !== "off" ? clip.parts.map((part) => ({ path: clip.path, from: part.from, seconds: part.to - part.from, speed: clip.speed, start: part.start, low: clip.sound === "low" })) : []));

/** ffmpeg's filters that lay the clips under the voice: each as loud as the voice, or far below it. The clips are the
 *  inputs from number `first` on; the voice is `[1:a]`. The video that is made starts at `from`. Peaks stop 2 dB below
 *  the top: AAC and the music still add to them, and some players distort above -1. */
export function blend(pieces: Piece[], voice: number, first: number, from: number): string {
  const level = voice > -50 ? voice : -18; // nobody speaks
  const parts = pieces.map(({ path, speed, start, low, ...piece }, i) => {
    const own = loud(path, piece.from, piece.seconds);
    const gain = own < -60 ? 0 : Math.max(-30, Math.min(24, level - own - (low ? 14 : 0)));
    const long = piece.seconds / speed;
    // one step of tempo goes from half to double
    const steps = Math.ceil(Math.abs(Math.log2(speed)) - 1e-6);
    const tempo = Array.from({ length: steps }, () => `atempo=${(speed ** (1 / steps)).toFixed(6)},`).join("");
    return `[${first + i}:a]${tempo}${SAME},volume=${gain.toFixed(1)}dB,afade=t=in:d=0.08,afade=t=out:st=${Math.max(0, long - 0.15).toFixed(3)}:d=0.15,adelay=${Math.round((start - from) * 48_000)}S|${Math.round((start - from) * 48_000)}S,apad[c${i}]`;
  });
  return `${parts.join(";")};[1:a]${SAME}[v];[v]${pieces.map((_, i) => `[c${i}]`).join("")}${together(pieces.length + 1)},alimiter=limit=0.8:level=false,${SAME}[talk]`;
}
