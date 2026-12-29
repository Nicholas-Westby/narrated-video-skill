// Pictures of the script's own that stand wherever an emoji can: ":pump:" is pump.svg beside the script, ":pump#fan:" the part "fan" of it, and
// ":home#fan:" a part of the scene that the film comes back to. So what was drawn once can walk over a stage or stand in a list.
import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { type Drawing, type Part, type Slip, readSvg } from "./svg.ts";
import type { Video } from "./types.ts";

export interface Own { drawing: Drawing; part: Part; /** Where it is, unless it stands in the script itself. */ file?: string }

const files = new Map<string, { at: number; drawing?: Drawing; slips: Slip[] }>();
/** A drawing in a file, read once for as long as the file stays the same. */
export function drawingIn(path: string): { drawing?: Drawing; slips: Slip[] } {
  const at = statSync(path).mtimeMs;
  const known = files.get(path);
  if (known?.at === at) return known;
  const slips: Slip[] = [];
  const read = { at, drawing: readSvg(readFileSync(path, "utf8"), 1, slips), slips };
  files.set(path, read);
  return read;
}

/** What `name` means, if it is a picture of the script's own; `missing` if its file has no such part. */
export function ownPicture(video: Pick<Video, "dir" | "scenes">, name: string): Own | { file: string; missing: string; parts: string[] } | undefined {
  const [, called, id = ""] = /^:([a-z0-9-]+)(?:#([\w-]+))?:$/.exec(name) ?? [];
  if (!called) return undefined;
  const file = `${called}.svg`;
  const home = called === "home" ? video.scenes.find(({ home, drawing }) => home && drawing)?.drawing : undefined;
  if (!home && !existsSync(resolve(video.dir, file))) return undefined;
  const drawing = home ?? drawingIn(resolve(video.dir, file)).drawing;
  const part = id ? drawing?.named.get(id) : drawing?.root;
  if (!drawing || !part) return { file: home ? "home" : file, missing: id, parts: [...(drawing?.named.keys() ?? [])] };
  return { drawing, part, ...(!home && { file }) };
}
