// Installs what the skill needs into folders of the user's own: no admin rights, nothing global, nothing in the
// skill folder. Safe to run again: what is there already is skipped.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, statfsSync, writeFileSync } from "node:fs";
import { availableParallelism, totalmem } from "node:os";
import { dirname, join } from "node:path";
import { createSurface } from "./canvas.ts";
import { findBrowser } from "./browser.ts";
import { findFfmpeg } from "./ffmpeg.ts";
import { complete, lacking } from "./libraries.ts";
import { freeMemory } from "./memory.ts";
import { HOME, UserError, depFile, moveFolder, nvCommand, readJson } from "./paths.ts";
import { drop } from "./temp.ts";
import { fetchTts, findTts, isBundled, runTts } from "./voice.ts";
import { unzip } from "./zip.ts";

/** Exact versions, so that a video looks the same on every machine. */
export const PACKAGES: Record<string, string> = {
  "@napi-rs/canvas": "1.2.1",
  "@iconify-json/fluent-emoji-flat": "1.2.6",
  "@iconify-json/lucide": "1.2.169",
  "@iconify-json/circle-flags": "1.2.15",
  "world-atlas": "2.0.2",
  mathjax: "3.2.2",
  "@fontsource-variable/figtree": "5.3.1",
  "@fontsource-variable/fredoka": "5.3.1",
  "@fontsource-variable/fraunces": "5.3.2",
  "@fontsource-variable/oswald": "5.3.1",
  "@fontsource-variable/jetbrains-mono": "5.3.1",
};
const BROWSERS = "https://googlechromelabs.github.io/chrome-for-testing/last-known-good-versions-with-downloads.json";
const FFMPEG: Record<string, string> = { "ffmpeg-static": "5.3.0" };
const FFMPEG_FROM_NPM: Record<string, string> = { "@ffmpeg-installer/ffmpeg": "1.1.0" };

const has = (name: string, version: string) => readJson<{ version: string }>(depFile(`${name}/package.json`))?.version === version;

/** npm as a script for this very Node, because a Node unpacked from an archive is often not on the PATH. */
function npm(args: string[]): { ok: boolean; out: string } {
  const root = dirname(process.execPath);
  const cli = [join(root, "node_modules", "npm", "bin", "npm-cli.js"), join(root, "..", "lib", "node_modules", "npm", "bin", "npm-cli.js")].find(existsSync);
  const options = { cwd: HOME, encoding: "utf8" as const, env: { ...process.env, PATH: `${root}${process.platform === "win32" ? ";" : ":"}${process.env.PATH ?? ""}` } };
  const run = cli ? spawnSync(process.execPath, [cli, ...args], options) : spawnSync("npm", args, { ...options, shell: process.platform === "win32" });
  return { ok: run.status === 0, out: `${run.stdout ?? ""}${run.stderr ?? ""}${run.error ? run.error.message : ""}`.trim() };
}

function install(packages: Record<string, string>): string {
  if (Object.entries(packages).every(([name, version]) => has(name, version))) return "";
  mkdirSync(HOME, { recursive: true });
  if (!existsSync(join(HOME, "package.json"))) writeFileSync(join(HOME, "package.json"), JSON.stringify({ name: "narrated-video-home", private: true }));
  const { ok, out } = npm(["install", "--no-audit", "--no-fund", "--loglevel=error", "--save-exact", ...Object.entries(packages).map(([name, version]) => `${name}@${version}`)]);
  return ok ? "" : out.split("\n").slice(-6).join("\n");
}

/** Asks for the setup when something that every video needs is not there, or is from another version of the skill. */
export function needSetup(): void {
  const drawing = Object.entries(PACKAGES).every(([name, version]) => has(name, version));
  const missing = [...(drawing ? [] : ["drawing"]), ...(findTts().length ? [] : ["voice"])];
  if (missing.length) throw new UserError(`this computer is not set up for narrated videos yet (missing: ${missing.join(", ")}). Run once, with a 10 minute timeout: ${nvCommand} setup`, 3);
}

/** A Chrome without windows, from the list that its makers keep for tests. */
async function fetchBrowser(): Promise<void> {
  const { platform, arch } = process;
  const wanted = platform === "win32" ? "win64" : `${platform === "darwin" ? "mac-" : "linux"}${arch === "arm64" ? (platform === "darwin" ? "arm64" : "-arm64") : platform === "darwin" ? "x64" : "64"}`;
  const get = async (url: string) => {
    const answer = await fetch(url, { signal: AbortSignal.timeout(600_000) });
    if (!answer.ok) throw new Error(`HTTP ${answer.status} from ${url}`);
    return answer;
  };
  const { channels } = (await (await get(BROWSERS)).json()) as { channels: { Stable: { downloads: Record<string, { platform: string; url: string }[]> } } };
  const found = channels.Stable.downloads.chrome.find((download) => download.platform === wanted);
  if (!found) throw new Error(`there is none for ${wanted}`);
  // one that was cut off while it was unpacked must not pass for a browser
  const fresh = join(HOME, "browser.new");
  drop(fresh);
  unzip(Buffer.from(await (await get(found.url)).arrayBuffer()), fresh);
  moveFolder(fresh, join(HOME, "browser"));
}

export async function setup(how: { browser?: boolean; offline?: boolean }): Promise<void> {
  const say = (line: string) => console.log(line);
  const failed = install(PACKAGES);
  if (failed) throw new UserError(`npm could not install the drawing packages:\n${failed}`, 3);
  say(`ok  drawing: canvas, fonts, icons in ${HOME}`);
  if (!findFfmpeg()) {
    const first = install(FFMPEG);
    if (!findFfmpeg()) {
      // GitHub may be blocked where the npm registry is not
      const second = install(FFMPEG_FROM_NPM);
      if (!findFfmpeg()) throw new UserError(`no ffmpeg could be installed. Put one anywhere and set NV_FFMPEG to its path.\n${first}\n${second}`, 3);
    }
  }
  const encoder = findFfmpeg()!;
  say(`ok  ffmpeg ${encoder.version} from ${encoder.from}`);
  let tts = findTts()[0];
  // the bundled copy makes way for a newer one as soon as GitHub can be reached
  if (!tts || isBundled(tts)) {
    const got = await fetchTts(how.offline);
    if (got.note) say(`    ${got.note}`);
    tts = got;
  }
  say(`ok  local-tts: ${tts.from}, ${tts.dir}`);
  say("    its own setup follows (0.45 GB of voice models, once)");
  const { code } = await runTts(tts.dir, "setup.ts", [], { show: true });
  if (code !== 0) throw new UserError(`the setup of local-tts failed; run it again, finished downloads are kept: ${nvCommand} setup`, 3);
  if (how.browser && !findBrowser()) {
    say("downloading a browser (210 MB)");
    await fetchBrowser().catch((error: Error) => say(`!!  no browser: ${error.message}`));
  }
  const browser = how.browser && findBrowser();
  if (browser && lacking(browser).length) {
    say("fetching the libraries that the browser needs and this Linux does not have");
    complete(browser);
  }
  doctor();
}

/** One line for each thing the skill relies on. Returns whether all that is required is there. */
export function doctor(): boolean {
  let fine = true;
  const line = (ok: boolean, text: string, required = true) => {
    if (!ok && required) fine = false;
    console.log(`${ok ? "ok" : required ? "NO" : "--"}  ${text}`);
  };
  line(true, `node ${process.versions.node} ${process.platform}-${process.arch}, ${availableParallelism()} cores, ${(freeMemory() / 1e9).toFixed(1)} of ${(totalmem() / 1e9).toFixed(1)} GB memory free`);
  const missing = Object.entries(PACKAGES).filter(([name]) => !existsSync(depFile(`${name}/package.json`))).map(([name]) => name);
  let canvas = "";
  try {
    if (!missing.length) createSurface(8, 8).getContext("2d");
  } catch (error) {
    canvas = (error as Error).message.split("\n")[0];
  }
  line(!missing.length && !canvas, missing.length ? `packages missing: ${missing.join(", ")}` : canvas ? `canvas does not load: ${canvas}` : `packages in ${HOME}`);
  const encoder = findFfmpeg();
  line(Boolean(encoder), encoder ? `ffmpeg ${encoder.version} (${encoder.from}) ${encoder.path}` : "no ffmpeg with H.264");
  const tts = findTts()[0];
  const models = join(process.env.LOCAL_TTS_HOME ?? join(process.env.HOME ?? process.env.USERPROFILE ?? "", ".cache", "local-tts"), "models");
  line(Boolean(tts), tts ? `local-tts (${tts.from}) ${tts.dir}` : "no local-tts");
  if (tts) line(existsSync(models), existsSync(models) ? `voice models in ${models}` : `no voice models in ${models}`);
  const browser = findBrowser();
  const lacks = browser ? lacking(browser) : [];
  line(Boolean(browser) && !lacks.length, lacks.length ? `browser ${browser} cannot start without ${lacks.join(", ")}: ${nvCommand} setup --browser, or ask an administrator for these libraries` : browser ? `browser ${browser}` : `no browser: "nv shot" and "nv record" need one (${nvCommand} setup --browser); everything else works`, false);
  if (existsSync(HOME)) {
    const { bavail, bsize } = statfsSync(HOME);
    line(bavail * bsize > 1e9, `${((bavail * bsize) / 1e9).toFixed(0)} GB of disk free`, false);
  }
  if (!fine) console.log(`fix: ${nvCommand} setup`);
  return fine;
}
