// One picture that shows the whole video: the moment each scene is complete, plus a few in between. It is taken
// from the finished file, so it proves what viewers get and not what the code meant to draw.
import { spawn } from "node:child_process";
import { statSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { type Picture, type Surface, createSurface, font, loadPicture, loadPictureFile } from "./canvas.ts";
import { busiest, probe } from "./clips.ts";
import { ffmpegPath } from "./ffmpeg.ts";
import { moments, same } from "./lint.ts";
import { clock } from "./numbers.ts";
import type { Rect, Video } from "./types.ts";
import { type Look, boxAt } from "./views.ts";

export interface Shown { t: number; label: string; /** Only this part of the picture, in shares of it. */ part?: Rect }

/** Up to twelve moments (or `most`), or twice as many of a long film: the end of each scene and the best picture of each recording first, then the busiest
 *  gaps between them. `only` names scenes. `looks` are parts of the picture that the page can show alone: each is seen once as viewers will. */
export function pick(video: Video, looks: Look[] = [], only?: number[], most?: number): Shown[] {
  const scenes = video.scenes.filter((s) => !only || only.includes(s.index));
  most ??= Math.max(12, Math.min(24, Math.round(scenes.reduce((sum, { start, end }) => sum + end - start, 0) / 8)));
  const label = (index: number, t: number) => `${index + 1} ${video.scenes[index].kind}  ${clock(t)}`;
  let shown = scenes.map((s) => ({ t: moments(s).at(-1) ?? s.end - 0.06, index: s.index }));
  if (shown.length > 24) shown = shown.filter((_, i) => i % Math.ceil(shown.length / 24) === 0 || i === shown.length - 1);
  // every photo is something else to see, and so is everything that is said in large type
  for (const s of scenes) if (s.kind === "photos" || s.kind === "words") for (const t of moments(s).slice(0, -1)) if (shown.length < 24) shown.push({ t, index: s.index });
  for (const { clip, index } of scenes) for (const part of clip?.parts ?? []) if (shown.length < 18) shown.push({ t: busiest(clip!, part), index });
  const between = scenes.flatMap((s) => moments(s).slice(0, -1).map((t) => ({ t, index: s.index })));
  while (shown.length < most && between.length) {
    const far = (t: number) => Math.min(...shown.map((x) => Math.abs(x.t - t)));
    const next = between.reduce((a, b) => (far(b.t) > far(a.t) ? b : a));
    if (far(next.t) < 1.6) break;
    between.splice(between.indexOf(next), 1);
    // the same picture again tells nothing new
    if (!shown.some((x) => x.index === next.index && same(video.scenes[next.index], x.t, next.t))) shown.push(next);
  }
  const alone = looks.filter(({ asked, from }) => asked && scenes.some(({ start, end }) => from >= start - 0.01 && from < end)).flatMap(({ from, to, views }): Shown[] => views.map(({ name, track }) => {
    const t = moments(video.scenes.findLast(({ start }) => start <= from + 0.01)!).at(-1) ?? to - 0.1;
    const [x, y, w, h] = boxAt(track, t);
    return { t, label: `on the page: ${name}`, part: { x, y, w, h } };
  }));
  return [...shown.sort((a, b) => a.t - b.t).map(({ t, index }) => ({ t, label: label(index, t) })), ...alone];
}

/** What to say when a sheet has no room for all photos. */
export function lacking(video: Video, sheet: Shown[]): string {
  const album = video.scenes.filter((s) => s.kind === "photos").flatMap((s) => moments(s));
  const missing = album.filter((t) => !sheet.some((x) => Math.abs(x.t - t) < 0.02));
  return missing.length ? `, without ${missing.length} of ${album.length} photos: nv at FILE ${missing.slice(0, 6).map((t) => t.toFixed(1)).join(" ")}${missing.length > 6 ? " ..." : ""}` : "";
}

/** The frame of a video file that is on screen at `t`. */
export function grab(file: string, t: number, width: number, fps: number): Promise<Picture> {
  // ffmpeg gives the first frame that starts after the time it is asked for, and none at all after the last one has started
  const seek = Math.max(0, (Math.floor(t * fps + 1e-3) - 0.5) / fps);
  const child = spawn(ffmpegPath(), ["-loglevel", "error", "-ss", seek.toFixed(4), "-i", file, "-frames:v", "1", "-vf", `scale=${width}:-2:flags=area`, "-c:v", "png", "-f", "image2pipe", "pipe:1"], { stdio: ["ignore", "pipe", "pipe"] });
  const chunks: Buffer[] = [];
  let said = "";
  child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
  child.stderr.on("data", (chunk) => (said += chunk));
  return new Promise((done, reject) => {
    child.once("error", reject);
    child.once("close", () => (chunks.length ? loadPicture(Buffer.concat(chunks)).then(done, reject) : reject(new Error(`no frame at ${t.toFixed(2)} s of ${file}: ${said.trim()}`))));
  });
}

/** When a photo was taken, as the camera wrote it down, or else when its file was written. Whoever edits a photo adds a
 *  later date to it, and often in front of the first one. */
export function taken(path: string, head: Buffer): string {
  const dates = [...head.toString("latin1").matchAll(/((?:19|20)\d\d):(0[1-9]|1[0-2]):([0-3]\d) ([0-2]\d:[0-5]\d):\d\d/g)].map(([, y, m, d, time]) => `${y}-${m}-${d} ${time}`).sort();
  if (dates.length) return dates[0];
  const { mtime } = statSync(path);
  return new Date(mtime.getTime() - mtime.getTimezoneOffset() * 60_000).toISOString().slice(0, 16).replace("T", " ");
}

/** Many photos on one picture, each with its name, so that one look is enough to write about all of them. */
export async function writeAlbum(files: { path: string; name: string }[], out: string): Promise<void> {
  const columns = files.length > 30 ? 8 : files.length > 12 ? 6 : 4;
  const [gap, strip] = [8, 22];
  const w = Math.floor((1560 - gap * (columns + 1)) / columns);
  const h = Math.round(w * 0.75);
  const sheet = createSurface(1560, Math.ceil(files.length / columns) * (h + strip + gap) + gap);
  const g = sheet.getContext("2d");
  g.fillStyle = "#1B1E24";
  g.fillRect(0, 0, sheet.width, sheet.height);
  g.imageSmoothingQuality = "high";
  for (const [i, { path, name }] of files.entries()) {
    const [x, y] = [gap + (i % columns) * (w + gap), gap + Math.floor(i / columns) * (h + strip + gap)];
    const media = /\.(mp4|mov|m4v|webm|mkv|avi)$/i.test(name) ? probe(path) : undefined;
    // one that cannot be read must not hide the others
    const picture = await (media ? grab(path, media.seconds * 0.4, w, 30) : loadPictureFile(path)).catch(() => undefined);
    const k = picture ? Math.min(w / picture.width, h / picture.height) : 0;
    if (picture) g.drawImage(picture, x + (w - picture.width * k) / 2, y + strip + (h - picture.height * k) / 2, picture.width * k, picture.height * k);
    g.font = font("Figtree", 15, 700);
    g.fillStyle = "#FFFFFF";
    const text = `${picture ? "" : "unreadable: "}${basename(name)}${media ? ` (${media.seconds.toFixed(0)} s)` : ""}`;
    g.save();
    g.beginPath();
    g.rect(x, y, w, strip);
    g.clip();
    g.fillText(text, x + 2, y + 16);
    g.restore();
  }
  writeFileSync(out, await sheet.encode("jpeg", 86));
}

/** Something that can show any moment: the composer of a video, or a recording. */
interface Shows { surface: Surface; show(t: number): Promise<void> }

type Shape = Pick<Video, "width" | "height"> & { settings: { fps: number } };

/** Pictures of one shape side by side, each with a line above it. */
class Grid {
  private gap = 8;
  private strip = 26;
  private w: number;
  private h: number;
  private sheet: Surface;
  private columns: number;
  used = 0;
  constructor({ width, height }: Shape, columns: number, rows: number) {
    this.columns = columns;
    this.w = Math.floor((1440 - this.gap * (columns + 1)) / columns);
    this.h = Math.round((this.w * height) / width);
    this.sheet = createSurface(1440, this.tall(rows));
    const g = this.sheet.getContext("2d");
    g.fillStyle = "#1B1E24";
    g.fillRect(0, 0, this.sheet.width, this.sheet.height);
  }
  private tall = (rows: number) => rows * (this.h + this.strip + this.gap) + this.gap;

  private put(picture: CanvasImageSource & { width: number; height: number }, { label, part }: Shown): void {
    const { gap, strip, w, h, columns } = this;
    const g = this.sheet.getContext("2d");
    const [x, y] = [gap + (this.used % columns) * (w + gap), gap + Math.floor(this.used / columns) * (h + strip + gap)];
    this.used++;
    g.imageSmoothingQuality = "high";
    if (part) {
      const k = Math.min(1 / part.w, 1 / part.h);
      g.drawImage(picture, part.x * picture.width, part.y * picture.height, part.w * picture.width, part.h * picture.height, x + (w * (1 - part.w * k)) / 2, y + strip + (h * (1 - part.h * k)) / 2, w * part.w * k, h * part.h * k);
    } else g.drawImage(picture, x, y + strip, w, h);
    g.font = font("Figtree", 17, 700);
    g.fillStyle = "#FFFFFF";
    g.fillText(label, x + 2, y + 19);
  }
  /** Moments of a film: of the finished file, which may start `skipped` seconds into it, or straight from the composer for a draft. */
  async add(source: string | Shows, video: Shape, shown: Shown[], skipped = 0): Promise<void> {
    if (typeof source !== "string") for (const one of shown) {
      await source.show(one.t);
      this.put(source.surface as unknown as HTMLCanvasElement, one);
    }
    // a few at a time: each one decodes on its own
    else for (let i = 0; i < shown.length; i += 4) {
      const some = shown.slice(i, i + 4);
      const pictures = await Promise.all(some.map(({ t, part }) => grab(source, t - skipped, part ? Math.min(video.width, Math.round(this.w / Math.max(part.w, part.h))) : this.w, video.settings.fps)));
      pictures.forEach((picture, j) => this.put(picture, some[j]));
    }
  }
  async write(out: string): Promise<void> {
    const rows = createSurface(1440, this.tall(Math.ceil(this.used / this.columns)));
    rows.getContext("2d").drawImage(this.sheet as unknown as CanvasImageSource, 0, 0);
    writeFileSync(out, await rows.encode("jpeg", 88));
  }
}

/** Writes the sheet of one film. */
export async function writeSheet(source: string | Shows, video: Shape, out: string, shown: Shown[], skipped = 0): Promise<void> {
  const columns = video.height > video.width ? 6 : shown.length > 12 ? 4 : 3;
  const grid = new Grid(video, columns, Math.ceil(shown.length / columns));
  await grid.add(source, video, shown, skipped);
  await grid.write(out);
}

/** Several films on as few sheets as possible: every scene of each is seen once, and at least three moments. */
export class Overview {
  private sheets: { shape: string; grid: Grid; room: number }[] = [];
  async add(name: string, source: string | Shows, video: Video): Promise<void> {
    const columns = video.height > video.width ? 6 : 3;
    const shown = pick(video, [], undefined, 3 * Math.min(4, Math.ceil(video.scenes.length / 3))).map((one) => ({ ...one, label: `${name}  ${one.label}` }));
    const shape = (video.width / video.height).toFixed(2);
    let sheet = this.sheets.findLast((x) => x.shape === shape && x.room >= shown.length);
    // an upright film may stand beside the one before it, others begin a row
    if (!sheet) {
      const rows = Math.max(Math.ceil(shown.length / columns), columns === 6 ? 3 : 5);
      this.sheets.push((sheet = { shape, grid: new Grid(video, columns, rows), room: rows * columns }));
    }
    const filled = Math.ceil(shown.length / 3) * 3;
    sheet.room -= filled;
    await sheet.grid.add(source, video, shown);
    sheet.grid.used += filled - shown.length;
  }
  /** Writes them all, and tells where. */
  async write(place: (n: string) => string): Promise<string[]> {
    const files = this.sheets.map((_, i) => place(this.sheets.length > 1 ? `-${i + 1}` : ""));
    await Promise.all(this.sheets.map(({ grid }, i) => grid.write(files[i])));
    return files;
  }
}
