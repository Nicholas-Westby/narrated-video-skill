// Nothing that somebody else made is overwritten, and no video replaces a recording that it is made of: that could be
// the only copy. A file makes way for a new one only if it carries a sign that it is from here.
import { existsSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { ask } from "./ffmpeg.ts";
import { UserError, readJson } from "./paths.ts";
import { infoPath } from "./shotinfo.ts";

/** The comment in every video that is built. */
export const MADE = "narrated-video";

function same(a: string, b: string): boolean {
  const [x, y] = [a, b].map((path) => statSync(path, { bigint: true, throwIfNoEntry: false }));
  return Boolean(x && y && x.ino === y.ino && x.dev === y.dev);
}
const other = (path: string) => basename(path).replace(/(\.\w+)$/, "-clip$1");
const stays = (path: string, how: string) => new UserError(`${path.replaceAll("\\", "/")} is already there and was not made by nv, so it stays as it is. ${how}`);

/** A JPEG with that comment, too. It stands behind the first block, which every reader wants to be the first. */
export function signed(jpeg: Buffer): Buffer {
  const at = jpeg.readUInt16BE(2) === 0xffe0 ? 4 + jpeg.readUInt16BE(4) : 2;
  return Buffer.concat([jpeg.subarray(0, at), Buffer.from([0xff, 0xfe, 0, MADE.length + 2]), Buffer.from(MADE), jpeg.subarray(at)]);
}
const isOurs = (path: string) => (/\.jpg$/i.test(path) ? readFileSync(path).subarray(0, 64).includes(MADE) : new RegExp(`comment\\s*:\\s*${MADE}`).test(ask(["-i", path])));

/** Stops when the video may not be written to `out`. */
export function videoMayGo(out: string, parts: string[]): void {
  if (!existsSync(out)) return;
  if (parts.some((path) => same(path, out))) throw new UserError(`the finished video would overwrite ${basename(out)}, which it is made of. Rename that file to ${other(out)} (and its .json, if there is one) and change the script, or name the video with --out`);
  if (!isOurs(out)) throw stays(out, "Name the video with --out OTHER.mp4, or rename that file");
}

/** Stops when a picture or a recording may not be written to `out`. What nv takes has a description next to it. */
export function captureMayGo(out: string): void {
  const script = out.replace(/\.\w+$/, ".md");
  if (/\.mp4$/i.test(out) && existsSync(script)) throw new UserError(`${basename(script)} makes a video that is called ${basename(out)}. Give the recording another name, such as ${other(out)}`);
  const info = infoPath(out);
  const described = existsSync(info);
  if (described && !Array.isArray(readJson<{ elements?: unknown }>(info)?.elements)) throw stays(info, `The description of ${basename(out)} would go there, so choose another name for that`);
  if (existsSync(out) && !described) throw stays(out, "Choose another name");
}

/** Stops when one of the files with captions is there and is not what the last build wrote, which left a copy. Somebody may
 *  have corrected it by hand. */
export function captionsMayGo(files: { path: string; copy: string }[]): void {
  for (const { path, copy } of files) if (existsSync(path) && !(existsSync(copy) && readFileSync(copy).equals(readFileSync(path)))) throw stays(path, "Rename it, or name the video with --out OTHER.mp4");
}

/** Stops when there is a web page of somebody else, or a file that does not belong to the page that is there. */
export function pageMayGo(folder: string, files: string[]): void {
  const index = join(folder, "index.html");
  const page = existsSync(index) ? readFileSync(index, "utf8") : "";
  if (page && !page.includes('class="nv-')) throw stays(index, "Choose another folder with --out");
  for (const path of files) if (existsSync(path) && !isOurs(path) && ![`"${basename(path)}"`, `'${basename(path)}'`].some((name) => page.includes(name))) throw stays(path, "Choose another folder with --out");
}
