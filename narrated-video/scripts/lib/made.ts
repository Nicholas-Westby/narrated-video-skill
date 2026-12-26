// A sound that the script's own code computes: `sound: bells.ts#ring` or `{sound: bells.ts#ring}`. The code says what the air does at each
// moment, just as a drawing says what is seen, so both can come from the same numbers and never drift apart.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join, relative, resolve } from "node:path";
import { type Sound, writeWav } from "./audio.ts";
import { UserError, located } from "./paths.ts";

/** What such a file exports. `wave` is -1 to 1 at `t` seconds; how loud it is does not matter, only its course. */
export type Made = { seconds: number; wave: (t: number) => number } | { rate: number; samples: ArrayLike<number> };

const digest = (...parts: string[]) => createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 16);
/** Whether a file is one of the skill's own: those of them that draw are in the engine's key. */
const ours = (path: string) => !/^(\.\.|\/|\w:)/.test(relative(import.meta.dirname, path));

/** What stands for the content of a file. That of a module depends on all the files next to it whose names it contains: what it imports,
 *  and what it reads. */
export function content(path: string, seen = new Set<string>()): string {
  if (seen.has(path) || ours(path) || !existsSync(path)) return "";
  seen.add(path);
  const { size, mtimeMs } = statSync(path);
  // a long recording is known by its size and age
  if (size > 5e7) return digest(`${size}`, `${mtimeMs}`);
  const data = readFileSync(path);
  const others = path.endsWith(".ts") ? [...data.toString("utf8").matchAll(/(["'`])([^"'`\n]+\.\w+)\1/g)].map(([, , name]) => content(resolve(dirname(path), name), seen)) : [];
  return digest(createHash("sha256").update(data).digest("hex"), ...others);
}

/** Whether a script means a sound of its own code. */
export const isMade = (what: string): boolean => /\.ts(#\w+)?$/.test(what);

/** The file that a script means by a sound: what it names itself, or what its code computes. That is done once, and again after a change. */
export function soundFile(dir: string, what: string): string {
  if (!isMade(what)) return resolve(dir, located(dir, what));
  const [file, name = "sound"] = what.split("#");
  const path = resolve(dir, located(dir, file));
  const out = join(dir, ".nv", "_sounds", `${basename(file, ".ts")}-${name}-${content(path)}.wav`);
  if (!existsSync(path) || existsSync(out)) return existsSync(path) ? out : path;
  let made: Made | undefined;
  try {
    made = (createRequire(import.meta.url)(path) as Record<string, Made>)[name];
  } catch (error) {
    throw new UserError(`${file} cannot be loaded: ${(error as Error).message.split("\n")[0]}`);
  }
  const good = made && ("samples" in made ? made.samples.length > 0 && made.rate >= 8000 : made.seconds > 0 && made.seconds <= 600 && typeof made.wave === "function");
  if (!good) throw new UserError(`${file} exports no sound "${name}". Write: export const ${name} = { seconds: 2, wave: (t: number) => Math.sin(2 * Math.PI * 440 * t) * Math.exp(-3 * t) }`);
  writeWav(out, level(what, made!));
  return out;
}

/** As samples of the same height, which begin and end without a crack. */
function level(what: string, made: Made): Sound {
  const rate = "samples" in made ? made.rate : 24_000;
  const samples = "samples" in made ? Float32Array.from(made.samples) : Float32Array.from({ length: Math.round(made.seconds * rate) }, (_, i) => made.wave(i / rate));
  const wrong = samples.findIndex((x) => !Number.isFinite(x));
  if (wrong >= 0) throw new UserError(`${what} is no number at ${(wrong / rate).toFixed(3)} s`);
  const top = samples.reduce((most, x) => Math.max(most, Math.abs(x)), 0) || 1;
  const [comes, goes] = [rate * 0.002, rate * 0.02];
  return { rate, samples: samples.map((x, i) => (x / top) * 0.8 * Math.min(1, (i + 1) / comes, (samples.length - i) / goes)) };
}
