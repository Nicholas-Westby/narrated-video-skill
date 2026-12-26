// Takes the desktop itself, or one window, with the grabbers that ffmpeg brings along. No window opens and the system
// asks for nothing, so it is up to whoever calls this to ask the user first.
import { spawnSync } from "node:child_process";
import { mkdirSync, renameSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { type ask, ffmpegPath, peak, run } from "./ffmpeg.ts";
import { captureMayGo } from "./keep.ts";
import { UserError } from "./paths.ts";
import { FPS, SOUND_ONLY } from "./record.ts";

/** Inputs that carry what the computer plays rather than what a microphone hears. Few computers have one. */
const LOOPBACK = /stereo ?mix|what u hear|wave out mix|loopback|blackhole|soundflower|vb-?(audio|cable)|cable output|\.monitor$/i;

/** The names of the sound inputs of this computer. */
export function soundInputs(platform: NodeJS.Platform, said: typeof ask): string[] {
  if (platform === "win32") return [...said(["-list_devices", "true", "-f", "dshow", "-i", "dummy"]).matchAll(/"([^"]+)" \(audio\)/g)].map(([, name]) => name);
  if (platform === "darwin") return [...(said(["-f", "avfoundation", "-list_devices", "true", "-i", ""]).split(/audio devices:/i)[1] ?? "").matchAll(/\] \[\d+\] (.+)$/gm)].map(([, name]) => name.trim());
  const { stdout } = spawnSync("pactl", ["list", "short", "sources"], { encoding: "utf8" });
  return [...(stdout ?? "").matchAll(/^\d+\t(\S+)/gm)].map(([, name]) => name);
}
/** The one among them that has the computer's own sound. */
export const loopback = (inputs: string[]) => inputs.find((name) => LOOPBACK.test(name));

/** ffmpeg's inputs for the picture of the screen, or of the window with that title, and for the sound. */
export function grabber(platform: NodeJS.Platform, { window, sound, fps = FPS }: { window?: string; sound?: string; fps?: number }): string[] {
  const queue = ["-thread_queue_size", "1024"];
  if (platform === "win32") return [...queue, "-f", "gdigrab", "-framerate", String(fps), "-i", window ? `title=${window}` : "desktop", ...(sound ? [...queue, "-f", "dshow", "-i", `audio=${sound}`] : [])];
  if (window) throw new UserError("--window works on Windows only. Take the whole screen, and show a part of it: crop: x,y,w,h in a clip scene");
  if (platform === "darwin") return [...queue, "-f", "avfoundation", "-framerate", String(fps), "-capture_cursor", "1", "-i", `Capture screen 0:${sound ?? "none"}`];
  if (platform === "linux") return [...queue, "-f", "x11grab", "-framerate", String(fps), "-i", process.env.DISPLAY ?? ":0", ...(sound ? [...queue, "-f", "pulse", "-i", sound] : [])];
  throw new UserError(`no way to take the screen on ${platform}`);
}

const HELP: Partial<Record<NodeJS.Platform, string>> = {
  win32: "the title has to be the whole title of an open window",
  darwin: "allow the terminal to record the screen in System Settings, Privacy & Security, and start it again",
  linux: "a Wayland desktop does not let programs take the screen: let the user record it with the recorder of the desktop",
};
const explain = (error: string) => new UserError(`could not take the screen: ${error.split("\n")[0].slice(0, 300)}${HELP[process.platform] ? `\n  ${HELP[process.platform]}` : ""}`);

/** One picture. */
export function captureScreen(out: string, window?: string): string {
  captureMayGo(out);
  mkdirSync(dirname(resolve(out)), { recursive: true });
  const { status, stderr, error } = spawnSync(ffmpegPath(), ["-y", "-loglevel", "error", ...grabber(process.platform, { window, fps: 5 }), "-frames:v", "1", out], { encoding: "utf8", timeout: 20_000, windowsHide: true });
  if (status !== 0) throw explain((stderr || String(error ?? "")).trim());
  return `${out}  (no element list: annotate it with x,y,w,h in its pixels)`;
}

/** Films what ffmpeg's `inputs` deliver for some seconds, from now on. */
export async function recordScreen(out: string, inputs: string[], seconds: number, tell: (line: string) => void): Promise<void> {
  captureMayGo(out);
  mkdirSync(dirname(resolve(out)), { recursive: true });
  const withSound = inputs.filter((x) => x === "-i").length > 1 || (inputs.includes("avfoundation") && !inputs.at(-1)!.endsWith(":none"));
  if (SOUND_ONLY.test(out) && !withSound) throw new UserError("this computer has no input with the sound that it plays, so there is nothing to record. See references/clips.md");
  const part = out.replace(/(\.\w+)$/, ".part$1");
  const picture = ["-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2:out_color_matrix=bt709,format=yuv420p", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "16", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-movflags", "+faststart"];
  try {
    await run([...inputs, "-t", String(seconds), ...(SOUND_ONLY.test(out) ? ["-vn"] : picture), ...(withSound ? ["-af", "aresample=async=1", "-ar", "48000"] : []), part]);
  } catch (error) {
    rmSync(part, { force: true });
    throw explain((error as Error).message);
  }
  renameSync(part, out);
  const loudest = withSound ? peak(out) : NaN;
  tell(`${out}  ${seconds} s  ${loudest > -60 ? `with sound (peak ${Math.round(loudest)} dB)` : withSound ? "silent: nothing was played, or it went to another device" : "without sound: this computer has no input that carries it. See references/clips.md"}`);
}
