// Films a web page while the steps are carried out, with the sound that it plays. The browser hands picture and sound of
// one of its tabs to another one, which sends them here piece by piece. So nothing opens on the screen, nothing is
// heard, nobody is asked for permission, and what else the computer shows or plays is never in the film.
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { Browser, type Size, type Tab, sleep } from "./browser.ts";
import { type CaptureOptions, type Clean, type Film, type Tell, Visit, first, urlOf } from "./capture.ts";
import { soundsIn } from "./clips.ts";
import { ask, peak, run } from "./ffmpeg.ts";
import { UserError, moveFile } from "./paths.ts";
import { captureMayGo } from "./keep.ts";
import { type ShotInfo, infoPath } from "./shotinfo.ts";
import { drop, tempFolder } from "./temp.ts";

const TITLE = "nv: the page that is filmed";
export const FPS = 30;
/** The sound of a tab arrives this much later than its picture: measured with flashes and beeps, and with a video in a
 *  page. What remains is less than one picture. */
const LATE = 0.06;
export const SOUND_ONLY = /\.(wav|mp3|m4a|ogg)$/i;
export const isRecording = (name: string) => /\.(mp4|wav|mp3|m4a|ogg)$/i.test(name) && !/^\w+=/.test(name);

type Kept = { nv: { stream: MediaStream; recorder?: MediaRecorder; sent: Promise<unknown>[] } };

/** Runs in the second tab: asks for the first one. */
async function listen(width: number, height: number): Promise<void> {
  const wanted = {
    video: { frameRate: { ideal: 30, max: 30 }, width: { ideal: width }, height: { ideal: height } },
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: true },
    selfBrowserSurface: "exclude",
    surfaceSwitching: "exclude",
  };
  (window as unknown as Kept).nv = { stream: await navigator.mediaDevices.getDisplayMedia(wanted as DisplayMediaStreamOptions), sent: [] };
}

/** The room that a window needs for a page, which stands in its first corner: what is filmed is the window as it is, whatever size and sharpness the
 *  page is told to have. No window is narrower than 500, and pictures of an odd width or height would be made a little smaller, which leaves a
 *  black strip beside them. Eights are even at every usual scale. */
const roomFor = ({ width, height, scale }: Size): number[] => {
  const step = [8, 16, 32].find((n) => (n * scale) % 2 === 0) ?? 8;
  return [Math.max(width, 500), height].map((side) => Math.ceil(side / step) * step);
};
/** Gives the window that room. What the browser takes of it for itself is known only once it is filming, because then a bar slides in that says so. */
async function makeRoom(tab: Tab, size: Size): Promise<void> {
  await tab.screen();
  const { windowId } = await tab.send<{ windowId: number }>("Browser.getWindowForTarget");
  const [wide, high] = roomFor(size);
  for (let [tries, calm] = [0, 0]; tries < 80 && calm < 5; tries++) {
    // two pictures later, what has just changed is in its place
    const [width, height, across, down] = await tab.run<number[]>(`new Promise((done) => {
      const look = () => done([innerWidth, innerHeight, outerWidth, outerHeight]);
      requestAnimationFrame(() => requestAnimationFrame(look));
      setTimeout(look, 500);
    })`);
    const [wider, higher] = [wide - width, high - height];
    calm = wider || higher ? 0 : calm + 1;
    if (!calm) await tab.send("Browser.setWindowBounds", { windowId, bounds: { width: across + wider, height: down + higher } });
    await sleep(30);
  }
  await tab.screen(size);
}

/** Runs in the second tab: starts to send what it gets. */
async function begin(): Promise<void> {
  const kept = (window as unknown as Kept).nv;
  // H.264 costs the computer least; browsers without it can do VP8
  const type = ["video/webm;codecs=h264,opus", "video/webm;codecs=vp8,opus", "video/webm"].find((name) => MediaRecorder.isTypeSupported(name));
  const recorder = (kept.recorder = new MediaRecorder(kept.stream, { mimeType: type, videoBitsPerSecond: 16e6, audioBitsPerSecond: 192e3 }));
  recorder.ondataavailable = ({ data }) => {
    kept.sent.push(new Promise<void>((done) => {
      const reader = new FileReader();
      reader.onload = () => {
        // "data:video/webm;codecs=h264,opus;base64,...": the first comma is not the one
        (window as unknown as { nvSend(text: string): void }).nvSend((reader.result as string).split(";base64,")[1] ?? "");
        done();
      };
      reader.readAsDataURL(data);
    }));
  };
  const started = new Promise((done) => (recorder.onstart = done));
  recorder.start(500);
  await started;
}

/** Runs in the second tab. */
async function finish(): Promise<void> {
  const { recorder, stream, sent } = (window as unknown as Kept).nv;
  const stopped = new Promise((done) => (recorder!.onstop = done));
  recorder!.stop();
  await stopped;
  await Promise.all(sent);
  for (const track of stream.getTracks()) track.stop();
}

/** Runs in every page that is filmed: a dot that nobody can see keeps changing, because a browser only hands on a picture
 *  when something has changed, and a page at rest would have no beginning. It is in the first corner, which is in the picture
 *  even when a page is wider than its phone. */
function pulse(): void {
  const start = () => {
    const dot = document.createElement("nv-pulse");
    Object.assign(dot.style, { position: "fixed", left: "0", top: "0", width: "2px", height: "2px", background: "#888", pointerEvents: "none", zIndex: "2147483647" });
    document.documentElement.append(dot);
    dot.animate([{ opacity: 0.01 }, { opacity: 0.03 }], { duration: 700, iterations: Infinity, direction: "alternate" });
  };
  if (document.documentElement && document.readyState !== "loading") start();
  else addEventListener("DOMContentLoaded", start, { once: true });
}

/** Whether a browser gave as many pixels as it should: those of its whole window, or only those that were asked for. Half a pixel may go either way. */
export const fits = (given: number[], ...sizes: number[][]): boolean => sizes.some((size) => size.every((side, i) => Math.abs(side - given[i]) <= 1));

export interface RecordOptions extends CaptureOptions { /** At least this long. */ seconds?: number }

/** Films the steps into `out`, which is a video, or a sound file for the sound alone. Returns the steps that typed into a
 *  password field. */
export async function record(address: string, steps: string[], out: string, options: RecordOptions, tell: Tell): Promise<Clean> {
  const { width, height, scale } = options;
  captureMayGo(out);
  if (steps.some((step) => /\.png$/i.test(step) && !step.includes("="))) throw new UserError("a recording has one file; take pictures with nv shot");
  const folder = tempFolder("film");
  const raw = join(folder, "raw.webm");
  const pixels = [width, height].map((side) => Math.round(side * scale) & ~1);
  /** What the browser films. If that is more than the page, the rest is cut off. */
  const filmed = roomFor(options).map((side) => Math.round(side * scale));
  try {
    writeFileSync(raw, "");
    const browser = await Browser.start(["--autoplay-policy=no-user-gesture-required", `--auto-select-tab-capture-source-by-title=${TITLE}`, "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", `--force-device-scale-factor=${scale}`], options.signedIn);
    const film: Film = { t: () => 0, steps: [], states: [] };
    let visit: Visit | undefined;
    let seconds = 0;
    let info: ShotInfo;
    try {
      const tab = await browser.tab(options);
      await tab.run(`document.title = ${JSON.stringify(TITLE)}`);
      const other = await browser.tab();
      other.received = (payload) => appendFileSync(raw, Buffer.from(payload, "base64"));
      await other.send("Runtime.addBinding", { name: "nvSend" });
      const empty = join(folder, "recorder.html");
      writeFileSync(empty, "<!DOCTYPE html><title>nv: recorder</title>");
      await other.goto(pathToFileURL(empty).href);
      await other.settle();
      await other.run(`(${listen})(${filmed.join()})`, true).catch((error: Error) => {
        throw new UserError(`this browser cannot film its pages (${error.message.replace(/^in the page: /, "")}). Edge, Chrome and Chromium can: install one for yourself, or set NV_BROWSER`);
      });
      await makeRoom(tab, options);
      await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: `(${pulse})()` });
      visit = new Visit(tab, options, tell);
      for (const step of steps.filter(first)) await visit.take(step);
      await tab.goto(urlOf(address));
      await tab.settle();
      // where the words are is not kept: they move
      const { words: _, unread: __, ...rest } = await visit.look();
      info = rest;
      await other.run(`(${begin})()`);
      const began = performance.now();
      film.t = () => +((performance.now() - began) / 1000).toFixed(2);
      film.states.push({ t: 0, elements: info.elements });
      await sleep(300);
      visit.film = film;
      for (const step of steps.filter((step) => !first(step))) await visit.take(step);
      await sleep(Math.max(400, (options.seconds ?? 0) * 1000 - film.t() * 1000));
      seconds = film.t();
      await other.run(`(${finish})()`);
      visit.end();
    } catch (error) {
      // a browser that cannot draw that many falls silent
      if (pixels[0] * pixels[1] > 9e6 && /did not answer/.test((error as Error).message)) throw new UserError(`this browser cannot film ${pixels.join("x")} pixels: take a smaller --size or --scale`);
      throw visit?.cleaned(error) ?? error;
    } finally {
      await browser.close();
    }
    const loudest = peak(raw);
    const silent = !(loudest > -60);
    if (silent && SOUND_ONLY.test(out)) throw new UserError("the page played no sound");
    const told = ask(["-i", raw, "-map", "0:v", "-c", "copy", "-f", "framecrc", "pipe:2"]);
    const frames = told.match(/^0, /gm)?.length ?? 0;
    const given = /Video: .*?\b(\d{2,5})x(\d{2,5})\b/.exec(told)?.slice(1).map(Number) ?? filmed;
    mkdirSync(dirname(resolve(out)), { recursive: true });
    const sound = ["-af", `atrim=${LATE},asetpts=PTS-STARTPTS,aresample=async=1:first_pts=0`, "-ar", "48000"];
    const whole = filmed.join() === pixels.join() ? "" : `crop=min(iw\\,${pixels[0]}):min(ih\\,${pixels[1]}):0:0,`;
    const picture = ["-vf", `fps=${FPS}:start_time=0,${whole}scale=${pixels.join(":")}:force_original_aspect_ratio=decrease,pad=${pixels.join(":")}:-1:-1,format=yuv420p`, "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-movflags", "+faststart"];
    // a name of its own until it is complete, with the ending that tells ffmpeg the format
    const part = out.replace(/(\.\w+)$/, ".part$1");
    await run(["-i", raw, ...(SOUND_ONLY.test(out) ? ["-vn", ...sound] : [...picture, ...(silent ? ["-an"] : [...sound, "-c:a", "aac", "-b:a", "192k"])]), part]);
    moveFile(part, out);
    const { clean } = visit;
    writeFileSync(infoPath(out), JSON.stringify({ ...info, steps: film.steps.map(({ t, step }) => ({ t, step: clean(step) })), states: film.states }));
    tell(`${out}  ${seconds.toFixed(1)} s${SOUND_ONLY.test(out) ? "" : `  ${pixels.join("x")}`}  ${silent ? "silent" : `with sound (peak ${Math.round(loudest)} dB)`}`);
    if (!silent) tell(`  sound from ${soundsIn(resolve(out), seconds)}`);
    if (film.steps.length) tell(`  in it: ${film.steps.map(({ t, step }) => `${t.toFixed(1)} ${clean(step)}`).join(", ")}, ${seconds.toFixed(1)} end`);
    tell(`  ${clean(visit.names(info, infoPath(out)))}`);
    if (!SOUND_ONLY.test(out) && frames < seconds * FPS * 0.5) tell(`W slow: only ${Math.round(frames / seconds)} pictures a second: too much for this computer. Fix: --scale 1, or a smaller --size`);
    if (!SOUND_ONLY.test(out) && !fits(given, filmed, pixels)) tell(`W size: the browser gave pictures of ${given.join("x")} and not ${filmed.join("x")}, so the film is blurred or has edges. Fix: another --size or --scale, or another browser: NV_BROWSER=/path`);
    return clean;
  } finally {
    drop(folder);
  }
}
