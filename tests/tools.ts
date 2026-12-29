// What the tests share: scripts that are planned the way `nv check` does it, and `nv` itself.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after } from "node:test";
import { pathToFileURL } from "node:url";
import { Composer } from "../narrated-video/scripts/lib/compose.ts";
import { lintStory } from "../narrated-video/scripts/lib/lint.ts";
import { Log } from "../narrated-video/scripts/lib/log.ts";
import { Problems } from "../narrated-video/scripts/lib/problems.ts";
import { plan } from "../narrated-video/scripts/lib/render.ts";
import { parse } from "../narrated-video/scripts/lib/script.ts";
import { drop } from "../narrated-video/scripts/lib/temp.ts";
import { assemble } from "../narrated-video/scripts/lib/voice.ts";

export const ROOT = resolve(import.meta.dirname, "..");
export const SKILL = join(ROOT, "narrated-video");

const folders: string[] = [];
after(() => folders.forEach(drop));
/** A new empty folder. All of them have the same name, by which films choose their colours. */
export function temporary(name = "film"): string {
  // on a Mac the folder for temporary files has two names, and what runs in it hears the other one
  folders.push(realpathSync(mkdtempSync(join(tmpdir(), "nv-test-"))));
  const folder = join(folders.at(-1)!, name);
  mkdirSync(folder);
  return folder;
}

/** Everything that is known about a script before anything is spoken or drawn. `asked`: whether facts need a source, which small films made for a
 *  test have no use for unless they name one. */
export function planned(source: string, file = join(temporary(), "test.md"), asked = /\[\^|^facts:/m.test(source)) {
  const problems = new Problems();
  const { track } = assemble(parse(file, source, new Problems()), new Log(file), false);
  const { video, plan: made } = plan({ file, source, track }, problems);
  lintStory(video, made, problems);
  if (!asked) problems.list.splice(0, Infinity, ...problems.list.filter(({ code }) => code !== "source"));
  const codes = problems.list.map(({ code }) => code);
  /** What is on screen in a scene, in order, each with the word it comes with. */
  const shown = (scene: number) => video.scenes[scene].items.map((item) => `${item.label || `${item.from?.label} > ${item.to?.label}`}: ${item.said || "guessed"}`);
  return { video, plan: made, problems: problems.list, codes, shown };
}

/** A script, ready to be asked where a picture or a text is at a time: its middle and its size, or undefined. */
export async function staged(source: string, size = "1080p", top = "") {
  const { video, plan, codes } = planned(`---\nvoice: none\nsize: ${size}\n${top}---\n${source}`);
  const composer = await Composer.open(video, plan, Math.round(video.width / 3), Math.round(video.height / 3));
  const all = (text: string, t: number) => {
    composer.draw(t);
    return composer.pen.drawn.filter((d) => d.text === text && d.alpha > 0.05 && d.layer !== "caption").map((d) => ({ ...d, x: d.x + d.w / 2, y: d.y + d.h / 2, bottom: d.y + d.h }));
  };
  return { video, plan, scenes: video.scenes, codes, composer, all, where: (text: string, t: number) => all(text, t).at(-1) };
}

/** The errors in a script, as "code: message Fix: fix". */
export function errors(source: string, file = join(temporary(), "test.md")): string[] {
  const problems = new Problems();
  parse(file, source, problems);
  return problems.errors.map(({ code, message, fix }) => `${code}: ${message} Fix: ${fix}`);
}

/** Runs the command line of the skill in a folder of its own. */
export function commands(files: Record<string, string>) {
  const folder = temporary();
  for (const [name, text] of Object.entries(files)) writeFileSync(join(folder, name), text);
  const nv = (...args: string[]) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [join(SKILL, "scripts/nv.ts"), ...args], { cwd: folder, encoding: "utf8", windowsHide: true });
    return { status, out: `${stdout}${stderr}` };
  };
  /** The same, while this process goes on: for two at a time, or to serve what they ask for. */
  const start = (...args: string[]) => new Promise<{ status: number | null; out: string }>((done) => {
    const child = spawn(process.execPath, [join(SKILL, "scripts/nv.ts"), ...args], { cwd: folder, windowsHide: true });
    let out = "";
    for (const stream of [child.stdout, child.stderr]) stream.on("data", (text) => (out += text));
    child.on("close", (status) => done({ status, out }));
  });
  return { folder, nv, start, put: (name: string, text: string) => writeFileSync(join(folder, name), text) };
}

/** Stands still if the test has put a file with its name there, until it is ended. The next one goes on at once. */
const HOLD = `import { renameSync } from "node:fs";
import { basename } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
const hold = \`\${basename(import.meta.filename, ".ts")}.hold\`;
try {
  renameSync(new URL(hold, import.meta.url), new URL(hold.replace("hold", "held"), import.meta.url));
  await sleep(120_000);
} catch {}
`;
/** Hums instead of speaking, but tells when it would say each word, and writes down who has said what. */
const HUM = `import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { writeWav } from ${JSON.stringify(pathToFileURL(join(SKILL, "scripts/lib/audio.ts")).href)};
// it knows --cast --paragraph-gap --lexicon --speed --threads
const given = (name: string) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : "");
const cast: Record<string, { voice?: string; persona?: string }> = JSON.parse(readFileSync(given("--cast"), "utf8"));
const nameOf = (paragraph: string) => Object.keys(cast).find((x) => paragraph.startsWith(\`\${x}: \`));
const paragraphs = readFileSync(given("--script"), "utf8").split("\\n\\n").map((paragraph) => {
  const name = nameOf(paragraph);
  if (!name) throw new Error(\`nobody says: \${paragraph}\`);
  return { name, voice: cast[name].voice ?? cast[name].persona, text: paragraph.slice(name.length + 2) };
});
if (process.argv.includes("--phonemes")) {
  // a name that begins with Z is in no dictionary, one with N in the careless one, and nothing is guessed where the script has signs
  for (const [, linked, as, word] of paragraphs.map(({ text }) => text).join("\\n\\n").replace(/\\{[^}]*\\}/g, " ").replace(/\\[[^\\]]+\\]\\(\\/[^)]+\\)/g, " ").matchAll(/\\[([^\\]]+)\\]\\(=([^)]+)\\)|([\\p{L}'’]+)/gu)) console.log(\`\${linked ?? word}   /\${(linked ? as : word).toLowerCase()}/\${linked ? \`   read as: \${as}\` : word[0] === "Z" ? "   guessed: not in the dictionary" : word[0] === "N" ? "   second dictionary: check a name that matters" : ""}\`);
  process.exit();
}
${HOLD}const [words, cues]: [{ w: string; s: number; e: number }[], object[]] = [[], []];
let t = 0.1;
const sizeOf = ({ text }: { text: string }) => text.replace(/\\{[^}]*\\}/g, " ").trim().split(/\\s+/).length;
for (const [i, { name, voice, text }] of paragraphs.entries()) {
  // as the real one: what one person says without a break is one call, and the more that is, the faster it is said
  let [from, to] = [i, i + 1];
  while (from > 0 && paragraphs[from - 1].name === name) from--;
  while (to < paragraphs.length && paragraphs[to].name === name) to++;
  const pace = 0.42 - 0.12 * Math.min(1, paragraphs.slice(from, to).reduce((sum, x) => sum + sizeOf(x), 0) / 90);
  appendFileSync(new URL("said.txt", import.meta.url), \`\${voice}: \${text.replace(/\\{[^}]*\\}\\s*/g, "")}\\n\`);
  for (const [, cue, pause, w] of text.matchAll(/\\{cue:(\\w+)\\}|\\{pause:([\\d.]+)\\}|\\{[^}]*\\}|([^\\s{}]+)/g)) {
    if (cue) cues.push({ name: cue, t, word: words.length });
    else if (pause) t += Number(pause);
    else if (w) {
      words.push({ w, s: t, e: t + 0.75 * pace });
      t += pace;
    }
  }
}
const duration = t + 0.2;
const samples = new Float32Array(Math.ceil(duration * 8000));
for (const { s, e } of words) for (let i = Math.round(s * 8000); i < e * 8000; i++) samples[i] = 0.2 * Math.sin((2 * Math.PI * 220 * i) / 8000);
writeWav(given("--out"), { rate: 8000, samples });
writeFileSync(given("--out").replace(".wav", ".json"), JSON.stringify({ words, cues, duration_s: duration }));
`;
/** Puts that voice into a folder, for NV_TTS. */
export function humming(folder: string): string {
  const dir = join(folder, "voice");
  mkdirSync(join(dir, "scripts"), { recursive: true });
  writeFileSync(join(dir, "scripts/say.ts"), HUM);
  writeFileSync(join(dir, "scripts/check.ts"), `${HOLD}console.log("PASS");\n`);
  return dir;
}

/** Whether videos can be made here. Tests that need that say so when they are skipped. */
export const ready = spawnSync(process.execPath, [join(SKILL, "scripts/nv.ts"), "doctor"], { encoding: "utf8", windowsHide: true }).status === 0;
export const drawing = ready ? {} : { skip: "needs: node narrated-video/scripts/nv.ts setup" };
