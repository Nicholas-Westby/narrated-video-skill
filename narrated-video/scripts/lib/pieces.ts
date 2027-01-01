// Every scene is encoded into a piece of video of its own, named after all that can change a pixel of it. A build
// draws only the pieces that are not there yet, so a small edit costs one or two scenes and not the whole video.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { fontFiles } from "./canvas.ts";
import { blurs, groundOf, iconsIn, lookOf, picturesIn as picturesOf } from "./compose.ts";
import { pointedAt, totalAt } from "./rate.ts";
import { findFfmpeg } from "./ffmpeg.ts";
import type { Log } from "./log.ts";
import { content } from "./made.ts";
import { readJson } from "./paths.ts";
import { EMOJI } from "./icons.ts";
import { ownPicture } from "./own.ts";
import { recipeOf, sourceOf, stockOf } from "./recipes.ts";
import { drop, running } from "./temp.ts";
import { hueOf } from "./scenes/common.ts";
import { standOf } from "./scenes/title.ts";
import { infoPath } from "./shotinfo.ts";
import type { Plan } from "./timeline.ts";
import type { Item, Scene, Video } from "./types.ts";

export interface Piece {
  index: number;
  /** Frames [from, to) of the whole video. */
  from: number;
  to: number;
  file: string;
  /** What this scene alone shows; `file` also depends on the scene before, which is still leaving. */
  own: string;
  ready: boolean;
}

const hash = (...parts: unknown[]) => createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 16);

/** The code that a picture goes through once every time and place is known. What finds those is not here: its results
 *  are in the key of each scene. */
const DRAWS = /^(scenes[\\/]\w+|air|arrange|art|artwork|atlas|camera|change|characters|choose|clips|compose|canvas|clock|cuts|day|dial|drawing|faces|finishes|forms|heads|icons|know|machines|myth|numbers|objects|ornaments|overlay|patterns|pen|postcard|props|rate|recipes|render|roles|shotinfo|spheres|own|split|styles|subjects|surfaces|svg|swatches|tex|timeline|tv)\.ts$/;
let engine = "";
/** Changes with a version of the skill that draws differently. */
export function engineKey(): string {
  if (!engine) {
    const files = (readdirSync(import.meta.dirname, { recursive: true }) as string[]).filter((name) => DRAWS.test(name)).sort();
    engine = hash(files.map((name) => readFileSync(join(import.meta.dirname, name), "utf8")), findFfmpeg()?.version);
  }
  return engine;
}

/** What does not change the picture, or is in the key in a form of its own. */
const APART = new Set(["index", "line", "drawing", "n", "prose", "who", "links", "cites", "sounds", "poster", "rests", "dial", "views", "clip", "earlier", "behind", "echo", "leads"]);
/** Seconds of the video. They count from the start of the scene: one that only comes later stays as it is. */
const TIMES = new Set(["t", "start", "end", "spoken", "turns", "cue", "heard", "noted", "counted", "until", "limit", "answer", "read", "told", "shown", "lit", "picked", "asked", "replay", "cover", "open", "come", "sides", "after", "since"]);

/** All that decides what a scene looks like. Whatever a kind of scene keeps about itself counts without being named here:
 *  what is forgotten in a key shows an old picture. */
function ownKey(video: Video, plan: Plan, scene: Scene): string {
  const from = (t: number) => (Number.isFinite(t) ? Math.round((t - scene.start) * 1e4) / 1e4 : String(t));
  const known = (value: unknown, name = ""): unknown => {
    if (typeof value === "number") return TIMES.has(name) || !Number.isFinite(value) ? from(value) : value;
    if (Array.isArray(value)) return value.map((x) => known(x, name));
    if (!value || typeof value !== "object") return value;
    // items that name each other do so by their place
    const place = name === "items" ? -1 : scene.items.indexOf(value as Item);
    if (place >= 0) return `#${place}`;
    if (name === "was") return true;
    return Object.entries(value).filter(([key, x]) => x !== undefined && !APART.has(key)).map(([key, x]) => [key, known(x, key)]);
  };
  const { image, bg, module, file } = scene.opts;
  const { clip } = scene;
  // who speaks shows in the captions, and on a stage
  const voices = [...new Set(plan.words.filter((word) => word.who && word.s >= scene.start - 1e-3 && word.s < scene.end).map((word) => word.who!))];
  // and what lies on the note beside a screenshot comes from other pictures
  const photos = scene.kind === "photos" ? scene.items.map((item) => item.target!) : [...new Set((scene.note?.rows ?? []).map((row) => row.image))];
  // what comes from another scene, and what a drawing in code asks for
  const more = [scene.runs?.icon, scene.note?.icon, ...(scene.calls ?? []).map(({ icon }) => icon), ...(module ? (readFileSync(resolve(video.dir, module.split("#")[0]), "utf8").match(EMOJI) ?? []) : [])];
  const own = [...iconsIn(scene).map(({ name }) => name), ...more].flatMap((name = "") => {
    const recipe = recipeOf(name);
    if (recipe?.o.file) photos.push(recipe.o.file);
    if (recipe && !recipe.o.file && sourceOf(recipe)) return [sourceOf(recipe)];
    const found = ownPicture(video, recipe ? stockOf(recipe) : name);
    return found && "part" in found ? [found.file ?? "", ...picturesOf(found.part)] : [];
  });
  const files = [image, image && infoPath(image), clip ? file! : "", clip ? infoPath(file!) : "", scene.drawing && file ? file : "", ...(scene.drawing ? picturesOf(scene.drawing.root) : []), ...own, bg && /\.\w+$/.test(bg) ? bg : "", module?.split("#")[0], ...photos, ...photos.map(infoPath)].filter(Boolean);
  return hash(
    scene.index === 0, known(scene), groundOf(video, lookOf(video), scene).replace(/^behind \d+/, "behind"),
    // the news run on from scene to scene
    video.settings.ticker ? [video.settings.ticker, scene.start] : "",
    // what runs at its true speed counts from the beginning of the film, on a plate that is wide enough for its end
    scene.runs || scene.items.some(({ rate }) => rate) ? [scene.start, scene.runs ? totalAt(scene.runs.rate, plan.duration).length : 0, pointedAt(scene, plan.words).map(from)] : "",
    scene.kind === "atlas" ? scene.earlier?.map(({ label, geo }) => [label, geo]) : "",
    clip ? [clip.range, clip.speed, clip.crop, clip.parts.map((part) => [from(part.start), part.from, part.to])] : "",
    // somebody's own drawing sees the words even without captions, and the titles of all scenes
    module ? [video.scenes.map((s) => [s.kind, s.title, s.sub]), scene.dial?.stops.map(({ value, t }) => [value, from(t)]), known(scene.sounds)] : "",
    video.settings.captions === "on" || module ? plan.captions.filter((c) => c.start >= scene.start - 1e-3 && c.start < scene.end).map((c) => [from(c.start), from(c.end), c.words.map((w) => [w.w, from(w.s), from(w.e)])]) : "",
    voices.map((who) => [who, hueOf(video, plan, lookOf(video), who), plan.words.filter((word) => word.who === who && word.s >= scene.start - 1e-3 && word.s < scene.end).map((word) => from(word.s))]),
    files.map((name) => content(resolve(video.dir, name))),
    [image, bg, file, ...photos].flatMap((name) => (name ? blurs(video, name) : [])),
  );
}

export function piecesOf(video: Video, plan: Plan, log: Log): Piece[] {
  const { type, look, motion, captions, accent, font, fps } = video.settings;
  const same = [type, look, motion, captions, accent, lookOf(video).hi, lookOf(video).field[0], standOf(video), ...(font ? [font, ...fontFiles(font).map((file) => content(resolve(video.dir, file)))] : []), fps, video.width, video.height];
  const own: string[] = [];
  const shows: boolean[] = [];
  for (const scene of video.scenes) {
    // a drawing that goes on from scene to scene may show anything that happened before
    const module = scene.opts.module?.split("#")[0];
    const source = module ? readFileSync(resolve(video.dir, module), "utf8") : "";
    const goesOn = /^export const seamless\s*(?::\s*\w+\s*)?=\s*true/m.test(source);
    shows.push(/\breplay\(|\.still\(/.test(source));
    const past = goesOn ? video.scenes.slice(0, scene.index).map((s, i) => [s.end - s.start, s.opts.module?.split("#")[0] === module && own[i]]) : [];
    own.push(hash(same, ownKey(video, plan, scene), ...past));
  }
  // what a scene shows of others changes with them
  const { scenes } = video;
  const alone = [...own];
  for (const [i, { behind, items }] of scenes.entries()) {
    const again = [behind, ...items.map(({ echo }) => echo)].filter((echo) => echo !== undefined);
    if (again.length) own[i] = hash(own[i], again.map(({ of, from, t }) => [alone[of], ...[from, t].map((t) => (t - scenes[of].start).toFixed(4))]));
    // and a drawing may show any of them
    if (shows[i]) own[i] = hash(own[i], scenes.map(({ start }, n) => [alone[n], (start - scenes[i].start).toFixed(4)]));
  }
  return video.scenes.map((scene, i) => {
    const before = video.scenes[i - 1];
    // a scene that is over before it has settled lets the one before it show through
    const file = log.shared(`_pieces/${hash(engineKey(), own[i], own[i - 1] ?? "", before && before.end - before.start < 1.6 ? (own[i - 2] ?? "") : "")}.mp4`);
    return { index: i, from: Math.round(scene.start * fps), to: Math.round(scene.end * fps), file, own: own[i], ready: existsSync(file) };
  });
}

/** Keeps the clips and pieces of every video in the folder, and the most recent others, so that going back to an
 *  earlier wording is quick too. */
export function prune(log: Log): void {
  const used = new Set<string>(log.claims());
  for (const name of readdirSync(log.root)) {
    // what builds left that were stopped from outside
    if (statSync(log.shared(name)).isDirectory()) for (const desk of readdirSync(log.shared(name))) if (/^work-\d+$/.test(desk) && !running(Number(desk.slice(5)))) drop(join(log.root, name, desk));
    for (const kept of ["report.json", "page.json"]) for (const file of readJson<{ files?: string[] }>(join(log.root, name, kept))?.files ?? []) used.add(file);
  }
  for (const [folder, extra] of [["_pieces", 40], ["_voice", 80], ["_sounds", 40]] as const) {
    if (!existsSync(log.shared(folder))) continue;
    const others = readdirSync(log.shared(folder)).filter((name) => !used.has(name)).map((name) => join(log.shared(folder), name)).map((path) => ({ path, at: statSync(path, { throwIfNoEntry: false })?.mtimeMs ?? 0 }));
    // half a piece is being drawn right now, by the process in its name, or a build was cut off
    const [half, whole] = [true, false].map((part) => others.filter(({ path }) => path.includes(".part.") === part));
    const dead = ({ path, at }: { path: string; at: number }) => at < Date.now() - 3600e3 || !running(Number(/\.(\d+)\.part\./.exec(path)?.[1] ?? 0));
    for (const { path } of [...half.filter(dead), ...whole.sort((a, b) => b.at - a.at).slice(extra)]) rmSync(path, { force: true });
  }
}
