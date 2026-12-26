// Finds an ffmpeg that can write H.264 and runs it. Tried in order: NV_FFMPEG, the PATH, then the two npm packages
// that `nv setup` can install (one downloads from GitHub, the other comes from the npm registry alone).
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { delimiter, join } from "node:path";
import { UserError, dep, nvCommand } from "./paths.ts";

const exe = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
const quietly = <T>(find: () => T): T | undefined => {
  try {
    return find();
  } catch {
    return undefined;
  }
};

export interface Encoder { path: string; from: string; version: string }
let found: Encoder | undefined;

export function findFfmpeg(): Encoder | undefined {
  if (found) return found;
  const places: [from: string, path: string | undefined][] = [
    ["NV_FFMPEG", process.env.NV_FFMPEG],
    ...(process.env.PATH ?? "").split(delimiter).map((dir): [string, string] => ["PATH", join(dir, exe)]),
    ["ffmpeg-static", quietly(() => dep<string>("ffmpeg-static"))],
    ["@ffmpeg-installer", quietly(() => dep<{ path: string }>("@ffmpeg-installer/ffmpeg").path)],
  ];
  for (const [from, path] of places) {
    if (!path || !existsSync(path)) continue;
    const { stdout = "" } = spawnSync(path, ["-hide_banner", "-h", "encoder=libx264"], { encoding: "utf8", timeout: 15_000 });
    if (!/^Encoder libx264/m.test(stdout)) continue; // some Linux builds leave H.264 out
    const version = /version (\S+)/.exec(spawnSync(path, ["-version"], { encoding: "utf8", timeout: 15_000 }).stdout ?? "")?.[1] ?? "?";
    return (found = { path, from, version });
  }
  return undefined;
}

export function ffmpegPath(): string {
  const encoder = findFfmpeg();
  if (!encoder) throw new UserError(`no ffmpeg with H.264 found. Run once: ${nvCommand} setup  (or set NV_FFMPEG)`, 3);
  return encoder.path;
}

/** Starts ffmpeg; `done` settles when it ends, and carries its last words if it failed. */
export function start(args: string[], input: "pipe" | "ignore" = "ignore"): { child: ChildProcess; done: Promise<void> } {
  const child = spawn(ffmpegPath(), ["-hide_banner", "-loglevel", "error", "-y", ...args], { stdio: [input, "ignore", "pipe"] });
  let said = "";
  child.stderr!.on("data", (chunk) => (said = (said + chunk).slice(-3000)));
  const done = new Promise<void>((finish, reject) => {
    child.once("error", reject);
    child.once("close", (code) => (code === 0 ? finish() : reject(new Error(`ffmpeg ended with code ${code}: ${said.trim().split("\n").slice(-4).join(" | ") || "(it said nothing)"}\n  args: ${args.join(" ")}`))));
  });
  return { child, done };
}

export const run = (args: string[]): Promise<void> => start(args).done;

/** What ffmpeg says about something. It calls it an error when there is nothing to write, so its verdict is ignored. */
export function ask(args: string[]): string {
  const { stderr, error } = spawnSync(ffmpegPath(), ["-hide_banner", "-nostdin", ...args], { encoding: "utf8", maxBuffer: 2 ** 26, windowsHide: true });
  if (error) throw error;
  return stderr;
}
/** The loudest moment of a file in decibels, or NaN when it has no sound. */
export const peak = (file: string): number => Number(/max_volume: (-?[\d.]+) dB/.exec(ask(["-i", file, "-map", "0:a:0?", "-af", "volumedetect", "-f", "null", "-"]))?.[1] ?? NaN);
