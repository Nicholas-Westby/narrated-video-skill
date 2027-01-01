// Puts a frame together: background, the scene before on its way out, the scene now, and the caption. The
// background never blinks: it stays when two scenes share it and dissolves when they do not.
import { existsSync, readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { type Picture, type Surface, brightness, contrast, createSurface, familyOf, loadPictureFile, mix, useFonts } from "./canvas.ts";
import { Air, type Ground, type Lit, type Spot, isDim, weather } from "./air.ts";
import { type Aim, QUICK, type Stop, TRAVEL, aimAt, closeUp, driftAt, behind as further, held, jolt, mostOf, nearTo, over, seenBy, thrown, whole } from "./camera.ts";
import { Reel, moment, pixelate, probe, second } from "./clips.ts";
import { Clock, inOutCubic, inOutSine, linear, outBack } from "./clock.ts";
import { EMOJI, PICTURES, icon, loadIcons, prepareIcon, putIcon, windows } from "./icons.ts";
import { illustrate } from "./artwork.ts";
import { type Recipe, artName, recipeOf, sourceOf, stockOf } from "./recipes.ts";
import { comesWhole, huesOf, sameAir } from "./cinema.ts";
import { comesIn, smear, turn } from "./cuts.ts";
import { Overlays, TICKER, stays } from "./overlay.ts";
import { freeIn, panelAim, panelsOf } from "./split.ts";
import { placeOf, visitBefore } from "./home.ts";
import { takeIcon } from "./loose.ts";
import { ownPicture } from "./own.ts";
import { loadFormulas } from "./tex.ts";
import { alive, faceOf } from "./scenes/figure.ts";
import { UserError, sameFile } from "./paths.ts";
import { SLOW, TYPED, rerun } from "./tv.ts";
import { Pen } from "./pen.ts";
import { atlas } from "./scenes/atlas.ts";
import { board } from "./scenes/board.ts";
import { chart, timeline } from "./scenes/data.ts";
import { code, terminal } from "./scenes/code.ts";
import { type CustomModule, type DrawCustom, type Screen, type View, captionY, cornerOf, fieldOf, floorOf, hueOf, inkOn, lots, safeArea, signAt, upright, wide } from "./scenes/common.ts";
import { titlePlate } from "./scenes/stage.ts";
import { day } from "./scenes/day.ts";
import { type Free, lettering } from "./scenes/postcard.ts";
import { diagram, handedOver, present } from "./scenes/diagram.ts";
import { drawing, partAt, thrownAt, portrait } from "./scenes/drawing.ts";
import { dots } from "./scenes/dots.ts";
import { bottomOf } from "./scenes/figure.ts";
import { Album, photos, photosAt } from "./scenes/photos.ts";
import { question } from "./scenes/question.ts";
import { formula, texOf } from "./scenes/formula.ts";
import { race } from "./scenes/race.ts";
import { placeOf as placeOfKept } from "./kept.ts";
import { change } from "./scenes/change.ts";
import { choose } from "./scenes/choose.ts";
import { know } from "./scenes/know.ts";
import { edit } from "./scenes/edit.ts";
import { receipt } from "./scenes/receipt.ts";
import { shot } from "./scenes/shot.ts";
import { columnsOf, table } from "./scenes/table.ts";
import { pointedAt, same } from "./rate.ts";
import { plate } from "./scenes/live.ts";
import { list, recap, stat, steps } from "./scenes/points.ts";
import { title } from "./scenes/title.ts";
import { compare, map } from "./scenes/twins.ts";
import { words } from "./scenes/words.ts";
import { type ShotInfo, aim, findAll, findTarget, follow, readInfo } from "./shotinfo.ts";
import { BACKDROPS, CAPTION, LOOKS, type Look, MOODS, chosenFor, outside, placesOf, shining } from "./styles.ts";
import { type Plan, SWITCH } from "./timeline.ts";
import type { Part } from "./svg.ts";
import type { Direction, Echo, Item, Light, Overlay, Rect, Scene, Turn, Video } from "./types.ts";

const DRAW: Record<string, (pen: Pen, scene: Scene, area: Rect, view: View, leaving?: Set<Item>) => void> = { atlas, board, change, choose, know, day, drawing, edit, receipt, title, list, steps, recap, compare, map, formula, question, table, stat, chart, dots, race, timeline, code, terminal, shot, clip: shot, photos, words, flow: diagram, stage: diagram };
/** Scenes that replace what a window shows: they change in place instead of leaving and arriving. */
const IN_PLACE: Record<string, string> = { shot: "screen", clip: "screen", code: "code", terminal: "terminal" };

/** The colours that a film has within its look. Whoever draws a scene of their own does it with those of the look as it is. */
const moodOf = (video: Video) => {
  const moods = MOODS[video.settings.look] ?? [{}];
  return moods[video.scenes.some(({ kind }) => kind === "custom") ? 0 : chosenFor(video, "colours", moods.length)];
};

/** The look with the script's own accent colour, if it names one: exactly this on fields and plates, a shade of it where
 *  it would hardly show, and no other colour for the fields that come later. */
export function lookOf(video: Video): Look {
  const { accent, font } = video.settings;
  const family = font && familyOf(font);
  const look = { ...(LOOKS[video.settings.look] ?? LOOKS.daylight), ...moodOf(video), ...(family && { head: family, body: family }) };
  if (!/^#[\da-f]{6}$/i.test(accent)) return { ...look, mark: look.hi };
  const ink = inkOn(accent);
  const grounds = [...look.bg, ...(look.cycle ?? []), look.card];
  const away = brightness(grounds[0]) > 0.3 ? "#000000" : "#FFFFFF";
  const shades = Array.from({ length: 19 }, (_, i) => mix(accent, away, i * 0.05));
  const mark = shades.find((shade) => grounds.every((ground) => contrast(shade, ground) >= 4.5)) ?? shades.at(-1)!;
  const deep = ink === "#FFFFFF" ? "#000000" : "#FFFFFF";
  return { ...look, ...(look.art && { trim: ink }), hi: accent, hiInk: ink, mark, field: [accent, mix(accent, deep, 0.3), mix(accent, deep, 0.5)], fieldInk: ink };
}

/** Which background a scene has, as a name that is equal when the pictures are: what is special about it, and after a line break the place, the file or
 *  the colour. No file has a line break in its name, but one may well be called "dim room.jpg". */
export function groundOf(video: Video, look: Look, scene: Scene, clock?: Clock): string {
  let { bg } = scene.opts;
  if (clock && scene.phases) {
    const recipe = recipeOf(bg);
    if (recipe) {
      let angle = Number(recipe.o.phase || 0);
      for (const { t, arg, long } of scene.phases) angle += (Number(arg) - angle) * clock.p(t, long, inOutSine);
      recipe.o.phase = String(+angle.toFixed(4));
      bg = artName(recipe);
    }
  }
  // the sky is empty for the sun or the moon of the script
  const clear = scene.kind === "stage" && placesOf(bg).length && scene.items.some((item) => formsOf(item, Infinity).some(({ icon }) => shining(icon)));
  if (bg) return `${/^(?:stage|drawing)$/.test(scene.kind) ? "" : "dim "}${scene.kind === "stage" && scene.title && !scene.postcard ? "titled " : ""}${clear ? "clear " : ""}\n${bg}`;
  // people stand on something, also where the script names no place
  const floor = scene.kind === "stage" && scene.items.some((item) => !item.near && !(item.at && Number.isFinite(item.at[1]))) ? "floor \n" : "";
  if (scene.behind) return `behind ${scene.index} ${fieldOf(video, look, scene)}`;
  // paper lies on something of another colour
  if (/^(title|words|edit)$/.test(scene.kind)) return fieldOf(video, look, scene);
  return floor + (look.cycle ? look.cycle[placeOf(scene, video.scenes) % look.cycle.length] : "look");
}

/** Whether a scene has captions in the picture: where the narration is the picture, nobody needs them twice. */
export const captioned = ({ settings }: Video, scene?: Scene): boolean => settings.captions === "on" && scene?.kind !== "words" && (!scene?.postcard || scene.prose.some((text) => text.trim()));

/** What is blurred in a picture or a recording: in every scene that shows it, whichever of them says so. */
export function blurs(video: Video, file: string): string[] {
  const shows = (name?: string) => Boolean(name) && sameFile(resolve(video.dir, name!), resolve(video.dir, file));
  return video.scenes.filter(({ opts }) => shows(opts.image) || shows(opts.file)).flatMap(({ items }) => items.filter(({ verb }) => verb === "blur").map(({ target }) => target!));
}

/** `blur` works on the picture itself, before the first frame, so no frame can show what it hides. */
function redacted(video: Video, file: string, picture: Picture, info: ShotInfo): Picture {
  // a target that is nowhere has stopped the script before
  const areas = blurs(video, file).map((target) => findAll(info, target)).filter((found) => typeof found !== "string").flat();
  if (!areas.length) return picture;
  const { scale } = info;
  const copy = createSurface(picture.width, picture.height);
  const g = copy.getContext("2d");
  g.drawImage(picture, 0, 0);
  for (const r of areas) {
    // large letters could be guessed from small squares
    const letters = Math.max(0, ...(info.words ?? []).filter(([, x, y, w, h]) => x < r.x + r.w && x + w > r.x && y < r.y + r.h && y + h > r.y).map(([, , , , h]) => h));
    pixelate(g, picture, [{ x: (r.x - 4) * scale, y: (r.y - 4) * scale, w: (r.w + 8) * scale, h: (r.h + 8) * scale }], Math.max(picture.width / 90, letters * 0.55 * scale));
  }
  return copy as unknown as Picture;
}

/** A photo, without what another scene hides in it. */
async function photo(video: Video, file: string): Promise<Picture> {
  const path = resolve(video.dir, file);
  const picture = await loadPictureFile(path);
  return blurs(video, file).length ? redacted(video, file, picture, readInfo(path, picture.width, picture.height)) : picture;
}

/** A recording as a screen: its pictures, and where its targets are at the time of their marks. */
function clipped(video: Video, scene: Scene, width: number): { screen: Screen; reel: Reel } {
  const clip = scene.clip!;
  const media = probe(clip.path)!;
  const info = readInfo(clip.path, media.width, media.height);
  const { scale } = info;
  const [left, top] = [(clip.crop?.x ?? 0) / scale, (clip.crop?.y ?? 0) / scale];
  // targets are given in pixels of the whole recording
  const moved = <T extends Rect>(r: T): T => ({ ...r, x: r.x - left, y: r.y - top });
  const places: Screen["places"] = new Map(scene.items.map((item) => {
    if (!item.target || !Number.isFinite(item.cue)) return [item, { at: "", elements: [], until: Infinity }];
    const found = follow(info, item.target, item.span?.[0] ?? second(clip, item.cue));
    const until = moment(clip, found.until);
    return [item, { at: typeof found.at === "string" ? found.at : moved(found.at), elements: found.elements.map(moved), until: Number.isNaN(until) ? Infinity : until }];
  }));
  const hide = blurs(video, clip.path).map((target) => findTarget(info, target)).filter((r) => typeof r !== "string").map(moved);
  // the camera goes along with clicks and typing, and steps back when there is something to watch or all is done
  const { steps = [], states = [] } = info;
  const path = steps.flatMap(({ t, step }): Screen["path"] => {
    const target = aim(step);
    const at = target && follow(info, target, t).at;
    return at && typeof at !== "string" ? [{ t: moment(clip, t), at: moved(at) }] : target || /^(goto=|scroll=|wait=\d{4})/.test(step) ? [{ t: moment(clip, t) }] : [];
  }).concat(steps.some(({ step }) => aim(step)) ? [{ t: moment(clip, states.at(-1)!.t) }] : []).filter(({ t }) => Number.isFinite(t))
    // no trip for a moment only: whoever watches the button misses what it does
    .filter(({ t, at }, i, all) => !at || !all.slice(i + 1).some((next) => !next.at && next.t < t + 1.7));
  const zooms = path.length || scene.opts.zoom === "on" || scene.camera.length || scene.items.some((item) => item.verb === "zoom");
  const reel = new Reel(clip, video.settings.fps, width * (zooms ? 1.6 : 1), hide.map((r) => ({ x: r.x * scale, y: r.y * scale, w: r.w * scale, h: r.h * scale })));
  return { screen: { picture: reel.picture as unknown as Picture, info: { ...info, width: clip.width / scale, height: clip.height / scale }, places, path }, reel };
}

const DAY: Light = { tone: "day", on: [], lamps: [] };
/** Kinds of scene that go to things in a way of their own, and those whose pictures move anyway. */
const OWN_CAMERA = /^(?:drawing|shot|clip|atlas|dots|photos|custom)$/;
/** The box around several others. */
function around(all: (Rect | undefined)[]): Rect | undefined {
  const there = all.filter((r) => r !== undefined);
  if (!there.length) return undefined;
  const [x, y] = [Math.min(...there.map((r) => r.x)), Math.min(...there.map((r) => r.y))];
  return { x, y, w: Math.max(...there.map((r) => r.x + r.w)) - x, h: Math.max(...there.map((r) => r.y + r.h)) - y };
}
const spoken = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim();
/** Where an item can be seen: its name, with all that belongs to it in the same part of the picture. */
function shownAt({ drawn, areas }: Pen, { label, icon, detail }: Item): Rect | undefined {
  const parts = Map.groupBy(drawn.filter(({ alpha, layer }) => alpha > 0.05 && layer !== "heading"), ({ layer }) => layer);
  const name = spoken(label);
  const found = [...parts].flatMap(([layer, list]) => {
    const words = list.filter(({ kind }) => kind === "text");
    const all = spoken(words.map(({ text }) => text).join(" "));
    if (name ? !all.includes(name) : !list.some(({ text }) => text === icon)) return [];
    // in a part with much more in it, only the lines with the name count
    const own = all.length <= name.length * 3 + spoken(detail).length + 24 ? list : list.filter(({ kind, text }) => (kind === "text" ? name.includes(spoken(text)) || spoken(text).includes(name) : text === icon));
    return own.length ? [{ all: [...own, own === list ? areas.get(layer) : undefined], more: all.length }] : [];
  }).sort((a, b) => a.more - b.more)[0];
  return found && around(found.all);
}
/** What something looks like and is called at a moment, and before that, the latest first: whoever becomes something else has another name from
 *  then on. */
const formsOf = (item: Item, t: number): Item[] => [item, ...item.acts.filter((act) => /^(?:becomes|swap)$/.test(act.verb) && act.t <= t).map(({ arg }) => {
  const [icon, label] = takeIcon(arg);
  return { ...item, icon: icon || item.icon, label: label || item.label };
})].reverse();
/** Where the upper left and the lower right end of a ground are. */
const ends = ({ c, s, k }: Aim, { W, H }: Pen): number[] => [s[0] - c[0] * k, s[1] - c[1] * k, s[0] + (W - c[0]) * k, s[1] + (H - c[1]) * k];

/** When the last actor of a stage has begun to become what it stands for; Infinity if nobody does. */
const turnsAt = ({ items, opts }: Scene): number => {
  const all = opts.world === "metaphor" ? items.flatMap(({ acts }) => acts.filter(({ verb }) => verb === "becomes").map(({ t }) => t)) : [];
  return all.length ? Math.max(...all) : Infinity;
};
/** Every icon that a scene shows, and the line of the script that asks for it. */
export const iconsIn = (scene: Scene): { name: string; line: number }[] => {
  const { opts, line, items, choice, change, know } = scene;
  const others = [...(choice?.cases ?? []), ...(change?.sides ?? []), ...(know ? [...know.facts, ...know.people] : [])];
  const texts = [...others.map(({ icon }) => ({ text: icon as string | undefined, line })), ...(scene.drawing ? lettersIn(scene.drawing.root).map((text) => ({ text, line })) : []), ...[opts.icon, opts.left, opts.right, opts.follow, ...columnsOf(scene).map(({ icon }) => icon)].map((text) => ({ text, line })), ...items.flatMap((x) => [x.icon, x.left?.icon, x.right?.icon, ...(x.cells ?? []).map(({ icon }) => icon), ...(scene.kind === "board" ? [x.detail] : []), ...x.acts.filter((act) => /^(swap|becomes|say|set)$/.test(act.verb)).map((act) => act.arg)].map((text) => ({ text, line: x.line })))];
  if (opts.bg?.startsWith(":art/") && opts.bg.includes(",arrange=")) texts.push({ text: opts.bg, line });
  return texts.flatMap(({ text, line }) => (text?.match(EMOJI) ?? []).map((name) => ({ name, line })));
};

/** What is written in a drawing. */
const lettersIn = ({ lines, parts }: Part): string[] => [...lines.map(({ text }) => text), ...parts.flatMap(lettersIn)];
/** The pictures that a drawing shows. */
export const picturesIn = ({ file, parts }: Part): string[] => [...(file ? [file] : []), ...parts.flatMap(picturesIn)];

export class Composer {
  view: View;
  pen: Pen;
  clock = new Clock();
  surface: Surface;
  /** Leaves the captions out, for a cover or a thumbnail. Everything else stays where it is. */
  bare = false;
  /** Everything as it stands, as if there were no camera: what the checks look at. */
  plain = false;
  /** How many pictures have been drawn for the camera to move over. */
  plates = 0;
  private colours: Look;
  private leaving?: { surface: Surface; pen: Pen };
  private painted = new Map<string, Surface>();
  private motifs = new Map<string, Picture>();
  private releases: (() => void)[] = [];
  private cues = new Map<Scene, Map<string, number>>();
  private stills = new Map<string, { surface: Surface; pen: Pen; clock: Clock; t: number }>();
  /** For each pen the picture that a slow move goes over. Its clock says how long it stays as it is. */
  private over = new Map<Pen, { surface: Surface; pen: Pen; key: string; t: number }>();
  private scouts = new Map<Scene, { pen: Pen; t: number }>();
  private air = new Air();
  private overlays = new Overlays();
  private paths = new Map<Scene, Stop[]>();
  /** The clock of what is being drawn. */
  private running = this.clock;

  private constructor(view: View, width: number, height: number) {
    this.view = view;
    view.still = (...how) => this.still(...how);
    this.colours = lookOf(view.video);
    this.surface = createSurface(width, height);
    this.pen = new Pen(this.surface.getContext("2d"), this.clock, this.colours, width, height, view.video.settings.motion);
  }

  /** Loads what the scenes need. `width` and `height` may be smaller than the video's, for a quick look. */
  static async open(video: Video, plan: Plan, width = video.width, height = video.height): Promise<Composer> {
    const view: View = { video, plan, pictures: new Map(), screens: new Map(), clips: new Map(), album: new Album(), custom: new Map(), still: () => ({ picture: createSurface(1, 1), drawn: [] }) };
    const shots = new Map<string, ShotInfo>();
    const icons = new Set(["⚠️", "🎭", "🔎"]);
    const files = new Set<string>();
    for (const scene of video.scenes) {
      const { opts } = scene;
      for (const { name } of iconsIn(scene)) icons.add(name);
      for (const line of scene.code.lines) for (const found of line.match(PICTURES) ?? []) icons.add(found);
      for (const [name] of placesOf(opts.bg).flatMap(({ props }) => props)) icons.add(name);
      if (scene.light || scene.directions.some(({ light }) => light)) icons.add("🌕");
      if (opts.image) files.add(opts.image);
      if (scene.drawing) for (const file of picturesIn(scene.drawing.root)) files.add(file);
      if (/\.(png|jpe?g|webp)$/i.test(opts.bg ?? "")) files.add(opts.bg);
      if (opts.module) {
        const [file, name = "draw"] = opts.module.split("#");
        const path = resolve(video.dir, file);
        for (const found of readFileSync(path, "utf8").match(EMOJI) ?? []) icons.add(found);
        const module = (await import(pathToFileURL(path).href).catch((error: Error & { code?: string }) => {
          // its own line of code, if Node tells
          const place = new RegExp(`${basename(path).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}:(\\d+)`).exec(error.stack ?? "")?.[1];
          throw new UserError(`${file}${place ? `:${place}` : ""} cannot be loaded: ${error.message.split("\n")[0]}${error.code === "ERR_UNSUPPORTED_ESM_URL_SCHEME" ? ' Fix: import "file:///C:/..." instead of "C:/..." (import type may have either)' : ""}`);
        })) as Record<string, DrawCustom> & CustomModule;
        if (typeof module[name] !== "function") throw new UserError(`${opts.module}: no function "${name}" is exported. Write: export function ${name}(pen, scene, area, view) { ... }`);
        view.custom.set(scene, { draw: module[name], path, prepare: module.prepare, seamless: module.seamless });
      }
    }
    useFonts(video.settings.font, video.dir);
    await loadFormulas(video.scenes.filter(({ kind, code }) => kind === "formula" && code.lines.length).map(texOf));
    const art = new Map<string, Recipe>();
    for (const name of icons) {
      const recipe = recipeOf(name);
      if (!recipe) continue;
      art.set(name, recipe);
      icons.delete(name);
      const stock = stockOf(recipe);
      if (stock) icons.add(stock);
      const file = sourceOf(recipe);
      if (file) files.add(file);
    }
    const look = lookOf(video);
    await loadIcons([...icons, ...[...icons].map(faceOf)], look.hi);
    const own = [...icons].flatMap((name) => {
      const found = ownPicture(video, name);
      return found && "part" in found ? [{ name, found }] : [];
    });
    for (const { found } of own) for (const file of picturesIn(found.part)) files.add(file);
    for (const file of files) {
      const path = resolve(video.dir, file);
      if (!existsSync(path)) continue;
      const picture = await loadPictureFile(path);
      view.pictures.set(file, picture);
      shots.set(file, readInfo(path, picture.width, picture.height));
    }
    for (const [file, info] of shots) view.pictures.set(file, redacted(video, file, view.pictures.get(file)!, info));
    const composer = new Composer(view, width, height);
    for (const [name, recipe] of art) {
      const photo = view.pictures.get(sourceOf(recipe));
      const stock = stockOf(recipe);
      const kind = recipe.subject === "person" ? "person" : photo ? "photo" : "thing";
      composer.releases.push(prepareIcon(name, (px) => illustrate(recipe, px, px, look, photo ?? (stock ? icon(stock, px) : undefined)), kind));
    }
    for (const { name, found } of own) putIcon(name, (px) => portrait(found, look, px, view.pictures));
    for (const scene of video.scenes) {
      const { image } = scene.opts;
      const info = shots.get(image);
      if (scene.clip) {
        const { screen, reel } = clipped(video, scene, width);
        view.screens.set(scene, screen);
        view.clips.set(scene, reel);
      } else if (info) view.screens.set(scene, { picture: view.pictures.get(image)!, info, places: new Map(scene.items.map((item) => {
        const at = item.target && item.verb !== "blur" ? findTarget(info, item.target) : "";
        return [item, { at: item.spot ?? (typeof at === "string" ? at : placeOfKept(info, at, item)), elements: info.elements, until: Infinity }];
      })), path: [] });
    }
    return composer;
  }

  /** End recordings and release the local files and sprites held by this film's icon recipes. */
  close(): void {
    for (const release of this.releases.splice(0)) release();
    for (const reel of this.view.clips.values()) reel.close();
  }

  private paint(name: string): Surface {
    const known = this.painted.get(name);
    if (known) return known;
    const surface = createSurface(this.surface.width, this.surface.height);
    const pen = new Pen(surface.getContext("2d"), this.clock, this.colours, surface.width, surface.height, "calm");
    const { g, W, H } = pen;
    pen.begin();
    const [, over, hue] = /^behind (\d+) (\S+)$/.exec(name) ?? [];
    if (over) {
      const scene = this.view.video.scenes[Number(over)];
      g.fillStyle = hue;
      g.fillRect(0, 0, W, H);
      this.dimly(g, scene.behind!, W, H);
      if (this.loaded(scene.behind!.of, scene.behind!.t)) this.painted.set(name, surface);
      return surface;
    }
    // what shines at night, to lie over the place when that has got dark
    const [bg, flags = ""] = name.split("\n").reverse();
    const [shines] = /^(?:rooms|stars)/.exec(flags) ?? [];
    const [dim, titled, floor, clear] = ["dim", "titled", "floor", "clear"].map((flag) => flags.split(" ").includes(flag));
    const places = bg.split(" | ");
    if (places.length === 2) {
      // each shows its side of the picture, and both have the floor of the first one
      const [at, own] = placesOf(bg).map(({ horizon }) => horizon / 100);
      places.forEach((half, i) => {
        const picture = this.paint(name.replace(bg, half));
        const k = i ? Math.max(at / own, (1 - at) / (1 - own)) : 1;
        g.save();
        g.beginPath();
        g.rect((i * W) / 2, 0, W / 2, H);
        g.clip();
        g.drawImage(picture as unknown as CanvasImageSource, i * W * (1 - k), i * H * (at - own * k), W * k, H * k);
        g.restore();
      });
      g.fillStyle = "#FFFFFF";
      if (!shines) g.fillRect(W / 2 - 6, 0, 12, H);
      this.painted.set(name, surface);
      return surface;
    }
    const pattern = recipeOf(bg);
    const source = pattern && (this.view.pictures.get(sourceOf(pattern)) ?? icon(stockOf(pattern), 480));
    const picture = pattern ? illustrate(pattern, surface.width, surface.height, this.colours, source, true, this.motifs) : this.view.pictures.get(bg);
    const place = BACKDROPS[bg];
    const { hand } = pen;
    const field = bg.startsWith("#");
    const line = field ? this.colours.fieldInk : this.colours.mark;
    if (picture) {
      const k = Math.max(W / picture.width, H / picture.height);
      g.drawImage(picture, (W - picture.width * k) / 2, (H - picture.height * k) / 2, picture.width * k, picture.height * k);
    } else if (place) {
      const horizon = (H * place.horizon) / 100;
      const props = place.props.filter(([name]) => !clear || !shining(name)).flatMap(([name, x, y, size]) => {
        const px = 170 * size * (wide(pen) ? 1 : 0.8);
        // what is near the ground stands on it, and nothing hangs where the title goes
        const at = y > 45 && y < place.horizon ? horizon + 8 - (bottomOf(name) - 0.5) * px : (H * y) / 100;
        return titled && x <= 42 && y <= 30 ? [] : { name, x: (W * x) / 100, y: at, px };
      });
      if (shines) {
        if (shines === "rooms") for (const { name, x, y, px } of props) {
          const rooms = windows(name);
          if (rooms) g.drawImage(rooms as unknown as CanvasImageSource, x - px / 2, y - px / 2, px, px);
        } else if (outside(place)) this.sky(pen, horizon, !clear, props.find(({ name }) => name === "☀️"));
        this.painted.set(name, surface);
        return surface;
      }
      const sky = g.createLinearGradient(0, 0, 0, horizon);
      const tone = (color: string) => (hand ? mix(color, this.colours.bg[0], hand.tint) : color);
      sky.addColorStop(0, tone(place.sky[0]));
      sky.addColorStop(1, tone(place.sky[1]));
      g.fillStyle = sky;
      g.fillRect(0, 0, W, H);
      g.fillStyle = tone(place.ground);
      g.fillRect(0, horizon, W, H - horizon);
      if (hand) {
        if (!dim) hand.ground(pen, line, false);
        hand.floor(pen, horizon, line);
      } else {
        g.fillStyle = "rgba(255,255,255,0.16)";
        g.fillRect(0, horizon, W, 10);
      }
      for (const { name, x, y, px } of props) pen.put(x, y, { a: 0.8 }, () => pen.icon(name, x, y, px, true, false));
    } else {
      const flat = /^#[\da-f]{6}$/i.test(bg) ? [bg] : this.colours.bg;
      const fill = g.createLinearGradient(0, 0, W * 0.4, H);
      flat.forEach((color, i) => fill.addColorStop(flat.length > 1 ? i / (flat.length - 1) : 0, color));
      g.fillStyle = flat.length > 1 ? fill : flat[0];
      g.fillRect(0, 0, W, H);
      hand?.ground(pen, line, field);
      if (floor && hand) hand.floor(pen, H * 0.7, line);
      else if (floor) {
        const horizon = H * 0.7;
        g.fillStyle = mix(flat.at(-1)!, this.colours.ink, 0.13);
        g.fillRect(0, horizon, W, H - horizon);
        g.fillStyle = mix(flat.at(-1)!, this.colours.ink, 0.24);
        g.fillRect(0, horizon, W, 6);
      }
      if (this.colours.grid) {
        g.strokeStyle = this.colours.grid;
        g.lineWidth = 2;
        g.beginPath();
        for (let x = 60; x < W; x += 60) {
          g.moveTo(x, 0);
          g.lineTo(x, H);
        }
        for (let y = 60; y < H; y += 60) {
          g.moveTo(0, y);
          g.lineTo(W, y);
        }
        g.stroke();
      }
    }
    if (dim && (picture || place)) {
      g.fillStyle = this.colours.bg[0];
      g.globalAlpha = 0.84;
      g.fillRect(0, 0, W, H);
      g.globalAlpha = 1;
      hand?.ground(pen, line, false);
    }
    if (this.painted.size > 5) this.painted.delete(this.painted.keys().next().value!);
    this.painted.set(name, surface);
    return surface;
  }

  /** The stars, and perhaps a moon, where the sun has been. */
  private sky(pen: Pen, horizon: number, moon: boolean, sun?: { x: number; y: number; px: number }): void {
    const { g, W, H } = pen;
    const lot = lots(7);
    for (let i = 0; i < 90; i++) {
      const [x, y, r, a] = [lot() * W, lot() ** 1.3 * horizon * 0.86, 1 + lot() ** 3 * 2.6, 0.25 + lot() * 0.65];
      g.fillStyle = `rgba(226,234,255,${a})`;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    if (!moon) return;
    const [x, y, px] = [sun?.x ?? W * 0.86, sun?.y ?? H * 0.15, (sun?.px ?? 130) * 1.12];
    const shine = g.createRadialGradient(x, y, 0, x, y, px * 2.2);
    shine.addColorStop(0, "rgba(255,238,196,0.42)");
    shine.addColorStop(1, "rgba(255,238,196,0)");
    g.fillStyle = shine;
    g.fillRect(x - px * 2.2, y - px * 2.2, px * 4.4, px * 4.4);
    pen.icon("🌕", x, y, px, true, false);
    pen.disc(x, y, px * 0.47, { fill: "rgba(246,248,255,0.55)" });
  }

  private lay(pen: Pen, name: string, a: number, { c, s, k }: Aim = whole(pen)): void {
    const { g, W, H } = pen;
    g.globalAlpha = a;
    g.drawImage(this.paint(name) as unknown as CanvasImageSource, s[0] - c[0] * k, s[1] - c[1] * k, W * k, H * k);
    g.globalAlpha = 1;
  }

  /** Another moment of the film, in shades of what is there already and out of focus: words can be read on it. */
  private dimly(g: Pen["g"], echo: Echo, W: number, H: number): void {
    const { picture } = this.still(echo, echo.t, 0.5, false, true);
    g.save();
    g.globalCompositeOperation = "multiply";
    g.globalAlpha = 0.62;
    g.filter = `grayscale(1) blur(${Math.round(5 * this.pen.S * 10) / 10}px)`;
    g.drawImage(picture as unknown as CanvasImageSource, 0, 0, W, H);
    g.restore();
  }

  /** Whether the photos that a scene shows at `t` can be drawn. */
  private loaded(index: number, t: number): boolean {
    const scene = this.view.video.scenes[index];
    return scene.kind !== "photos" || photosAt(scene, t).every((item) => this.view.album.get(item));
  }

  private still({ of, from }: Echo, t: number, share: number, runs = false, wordless = false): { picture: Surface; drawn: Pen["drawn"] } {
    const { video } = this.view;
    const scene = video.scenes[of];
    const [width, height] = [this.surface.width, this.surface.height].map((x) => Math.max(2, Math.round(x * share)));
    const key = `${of} ${from} ${width} ${wordless}`;
    let kept = this.stills.get(key);
    if (!kept) {
      const [surface, clock] = [createSurface(width, height), new Clock()];
      kept = { surface, clock, pen: new Pen(surface.getContext("2d"), clock, this.colours, width, height, this.pen.motion), t: NaN };
      if (this.stills.size > 7) this.stills.delete(this.stills.keys().next().value!);
      this.stills.set(key, kept);
    }
    const { surface, pen, clock } = kept;
    if (t !== kept.t && !(t > kept.t && t < clock.next)) {
      clock.set(t);
      pen.begin();
      [pen.headed, pen.wordless] = ["gone", wordless];
      pen.g.drawImage(this.paint(groundOf(video, this.colours, scene, clock)) as unknown as CanvasImageSource, 0, 0, pen.W, pen.H);
      this.things(pen, scene);
      kept.t = this.loaded(of, t) ? t : NaN;
    }
    if (runs) this.running.next = Math.min(this.running.next, this.running.t + Math.max(0, clock.next - t));
    return { picture: surface, drawn: pen.drawn };
  }

  /** What is in a scene, as the camera sees it. */
  private content(pen: Pen, scene: Scene, leaving?: Set<Item>): void {
    const { aim, slow, most } = this.look(scene);
    const draw = (to: Pen) => {
      to.g.save();
      to.g.transform(aim.k, 0, 0, aim.k, aim.s[0] - aim.c[0] * aim.k, aim.s[1] - aim.c[1] * aim.k);
      [to.near, to.zoom] = [aim.near, aim.k * most];
      this.things(to, scene, leaving);
      [to.near, to.zoom] = [0, 1];
      to.g.restore();
    };
    // whatever falls all the time falls in front of a picture that need not be drawn again
    if (slow || (!this.plain && !this.panel && this.falls(scene).length)) this.pass(pen, slow ?? whole(pen), most, JSON.stringify([scene.index, aim, pen.headed]), draw);
    else draw(pen);
    this.world(pen, scene);
  }

  /** A slow move goes over a picture. Written anew each time, every line of text would jump from pixel to pixel, each at a moment of its own;
   *  and what stands still needs to be drawn only once. */
  private pass(pen: Pen, slow: Aim, most: number, key: string, draw: (pen: Pen) => void): void {
    const { clock } = this;
    // half as large again as it is shown, it loses nothing on the way, even by the quickest way to scale it. Twice as large, it would take long
    const S = pen.S * (slow.k === 1 && most === 1 ? 1 : Math.max(1.45, Math.min(1.9, most * 1.15)));
    let plate = this.over.get(pen);
    if (!plate || plate.pen.S !== S) {
      const [width, height] = [pen.W, pen.H].map((x) => Math.ceil(x * S));
      const surface = createSurface(width, height);
      plate = { surface, pen: Object.assign(new Pen(surface.getContext("2d"), new Clock(), this.colours, width, height, pen.motion), { W: pen.W, H: pen.H, S }), key: "", t: NaN };
      this.over.set(pen, plate);
    }
    const { pen: on, surface } = plate;
    if (plate.key !== key || !(clock.t >= plate.t && clock.t < on.clock.next)) {
      on.clock.set(clock.t);
      on.g.setTransform(1, 0, 0, 1, 0, 0);
      on.g.clearRect(0, 0, surface.width, surface.height);
      on.begin();
      on.headed = pen.headed;
      this.running = on.clock;
      draw(on);
      this.running = clock;
      Object.assign(plate, { key, t: clock.t });
      this.plates++;
    }
    clock.next = Math.min(clock.next, on.clock.next);
    const { g } = pen;
    g.save();
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "low";
    g.translate(slow.s[0] - slow.c[0] * slow.k, slow.s[1] - slow.c[1] * slow.k);
    g.scale(slow.k, slow.k);
    g.drawImage(surface as unknown as CanvasImageSource, 0, 0, surface.width / on.S, surface.height / on.S);
    g.restore();
    for (const d of on.drawn) pen.drawn.push({ ...d, ...seenBy(slow, d), size: d.size * slow.k, corners: d.corners.map(([x, y]) => [slow.s[0] + (x - slow.c[0]) * slow.k, slow.s[1] + (y - slow.c[1]) * slow.k]) });
    for (const [name, r] of on.areas) pen.areas.set(name, seenBy(slow, r));
  }

  /** What the camera sees of a scene right now. A slow move is apart from it, because it has a picture to go over; `most`: how much larger that
   *  makes things. */
  private look(scene: Scene): { aim: Aim & { near: number }; slow?: Aim; most: number } {
    const { pen, clock } = this;
    if (this.plain) return { aim: { ...whole(pen), near: 0 }, most: 1 };
    if (this.panel) return { aim: { ...this.panel, near: 1 }, most: 1 };
    const stops = this.stops(scene);
    let aim = aimAt(pen, stops);
    for (const { verb, t } of scene.directions) if (verb === "shake") {
      const blow = jolt(pen, t);
      if (blow) aim = { ...over(blow, aim), near: aim.near };
    }
    const { drift, start, end } = scene;
    if (!drift || drift.way === "cuts" || (drift.way === "follow" && (!drift.on || OWN_CAMERA.test(scene.kind)))) return { aim, most: 1 };
    if (drift.way === "follow") {
      const at = this.where(scene, drift.on!, clock.t);
      clock.next = Math.min(clock.next, this.scouts.get(scene)?.pen.clock.next ?? Infinity);
      const to = at && held(closeUp(pen, at, 1.45), pen);
      return { aim: to ? aimAt(pen, [{ t: -Infinity, aim, near: false }, { t: start + 0.9, aim: to, near: true }]) : aim, most: 1 };
    }
    const long = end - start + SWITCH;
    const p = clock.p(start, long, linear);
    const at = drift.on && this.where(scene, drift.on, Math.max(start + 1, end - 0.1));
    const seen = at && seenBy(stops.at(-1)!.aim, at);
    const on = seen && nearTo(seen);
    const most = this.keeps(scene, on ?? [pen.W / 2, floorOf(pen) * 0.8], mostOf(drift.way, seen));
    // the title is read first, or comes when all of it is seen
    const near = !on ? 0 : drift.way === "push" ? clock.p(start + 1.8, 0.6, linear) : 1 - clock.p(start + long * 0.66, 0.6, linear);
    return { aim: { ...aim, near: Math.max(aim.near, near) }, slow: driftAt(pen, drift.way, p, on, most), most };
  }

  private bubbles = new WeakMap<Scene, { item: Item; t: number; r: Rect }[]>();
  /** Where the bubbles of a scene are, and whose they are. */
  private told(scene: Scene): { item: Item; t: number; r: Rect }[] {
    let known = this.bubbles.get(scene);
    if (!known) {
      const acts = scene.items.flatMap((item) => item.acts.filter(({ verb }) => verb === "say").map(({ t }) => ({ item, t }))).sort((a, b) => a.t - b.t);
      known = acts.flatMap(({ item, t }) => {
        this.where(scene, item, Math.min(t + 0.4, scene.end - 0.05));
        const r = around(this.scouts.get(scene)!.pen.drawn.filter(({ layer }) => layer.startsWith("bubble ")).map(({ x, y, w, h }) => ({ x: x - 34, y: y - 30, w: w + 68, h: h + 60 })));
        return r ? [{ item, t, r }] : [];
      });
      this.bubbles.set(scene, known);
    }
    return known;
  }
  /** How much nearer a slow move may go, `most` at most, so that nobody's words leave the picture. */
  private keeps(scene: Scene, [x, y]: [number, number], most: number): number {
    const { W } = this.pen;
    return Math.max(1, Math.min(most, ...this.told(scene).flatMap(({ r }) => [r.y < y ? y / (y - r.y) : most, r.x < x ? x / (x - r.x) : most, r.x + r.w > x ? (W - x) / (r.x + r.w - x) : most])));
  }

  /** Where the camera rests in a scene, one place after the other. */
  private stops(scene: Scene): Stop[] {
    let known = this.paths.get(scene);
    if (known) return known;
    const { pen } = this;
    const { video } = this.view;
    const all = whole(pen);
    known = [{ t: -Infinity, aim: all, near: false }];
    this.paths.set(scene, known);
    if (OWN_CAMERA.test(scene.kind)) return known;
    // a scene that goes on with what is there begins where the camera is, and then sees all of it
    const before = video.scenes[scene.index - 1];
    /** Where it is, whoever has the moon. */
    const place = (one: Scene) => groundOf(video, this.colours, one).replace(/clear (?=.*\n)/, "");
    const same = visitBefore(scene, video.scenes) ?? (before && before.kind === scene.kind && !comesWhole(scene) && place(before) === place(scene) && scene.items.some(({ label }) => label && before.items.some((old) => old.label === label)) ? before : undefined);
    const left = same && this.stops(same).at(-1)!;
    if (left?.near) {
      known[0] = { ...left, t: -Infinity };
      if (!scene.camera.some(({ t }) => t < scene.start + 1.2)) known.push({ t: scene.start + 0.25, aim: all, near: false });
    }
    scene.camera.forEach(({ item, t, also = [], how, star }, i) => {
      if (!item) return void known.push({ t, aim: all, near: false, how });
      const items = [item, ...also];
      const settled = Math.max(t + (how ? QUICK[how] : TRAVEL), ...items.map(({ cue }) => cue + 0.6).filter(Number.isFinite));
      const box = around(items.map((one) => this.where(scene, one, Math.min(settled, (scene.camera[i + 1]?.t ?? Infinity) - 0.02, scene.end - 0.05))));
      if (!box) return;
      // another camera shows the face and the hands of somebody, not the shoes
      const face = (how || star) && !also.length && scene.kind === "stage" && alive(item.icon);
      // and what is said meanwhile belongs to it
      const said = this.told(scene).filter(({ item, t: at }) => items.includes(item) && at > t - 0.5 && at < (scene.camera[i + 1]?.t ?? Infinity)).map(({ r }) => r);
      const view = around([face ? { ...box, h: box.h * 0.5 } : box, ...said])!;
      const aim = face ? closeUp(pen, view, 3, said.length ? 0.96 : 0.74) : closeUp(pen, view, 2.2, said.length ? 0.96 : undefined);
      known.push({ t, aim: scene.kind === "stage" ? held(aim, pen) : aim, near: aim.k > 1, how });
    });
    return known;
  }

  /** Where something of a scene is at a moment, while the camera sees all of it. */
  where(scene: Scene, item: Item, t: number): Rect | undefined {
    let scout = this.scouts.get(scene);
    if (!scout) {
      const [width, height] = [this.surface.width, this.surface.height].map((x) => Math.max(2, Math.round(x / 8)));
      const { W, H } = this.pen;
      scout = { pen: Object.assign(new Pen(createSurface(width, height).getContext("2d"), new Clock(), this.colours, width, height, this.pen.motion), { W, H, S: width / W }), t: NaN };
      if (this.scouts.size > 5) this.scouts.delete(this.scouts.keys().next().value!);
      this.scouts.set(scene, scout);
    }
    const { pen } = scout;
    if (!(t >= scout.t && t < pen.clock.next)) {
      pen.clock.set(t);
      pen.begin();
      pen.headed = "gone";
      const { running } = this;
      this.running = pen.clock;
      this.things(pen, scene);
      this.running = running;
      scout.t = t;
    }
    if (scene.kind === "drawing") return partAt(pen, scene, safeArea(pen, captioned(this.view.video, scene) || Boolean(scene.yours)), item);
    return around((item.from && item.to ? [item.from, item.to] : [item]).map((one) => {
      let r: Rect | undefined;
      // nobody has a name on a postcard
      formsOf(one, t).some((form) => (r = shownAt(pen, scene.postcard ? { ...form, label: "" } : form)));
      return r;
    }));
  }

  /** Where it is then for whoever watches. */
  seen(scene: Scene, item: Item, t: number): Rect | undefined {
    const r = this.where(scene, item, t);
    // these have looked for themselves
    if (!r || OWN_CAMERA.test(scene.kind)) return r;
    this.clock.set(t);
    return seenBy(this.look(scene).aim, r);
  }

  private things(pen: Pen, scene: Scene, leaving?: Set<Item>): void {
    const area = safeArea(pen, captioned(this.view.video, scene) || Boolean(scene.yours));
    const custom = this.view.custom.get(scene);
    // after a cut, whoever is there from the start is there already
    pen.there = comesWhole(scene) ? scene.start + 0.3 : scene.there ? scene.start : -1;
    pen.layer = scene.kind;
    if (custom) {
      pen.cues = this.names(scene, custom.path);
      pen.stops = scene.dial?.stops ?? [];
      pen.g.save();
      custom.draw(pen, scene, area, this.view);
      pen.g.restore();
    } else DRAW[scene.kind](pen, scene, area, this.view, leaving);
  }

  /** The moments that a drawing may ask for by name. */
  private names(scene: Scene, path: string): Map<string, number> {
    let known = this.cues.get(scene);
    if (!known) {
      const others = [...this.view.custom].filter(([other, custom]) => other !== scene && custom.path === path).map(([other]) => other);
      // also the words at which a dial gets to its stops
      const own = ({ items, dial }: Scene): [string, number][] => [...(dial?.stops ?? []).flatMap(({ mark, item, t }): [string, number][] => (mark && !item ? [[mark.toLowerCase(), t]] : [])), ...items.map((item): [string, number] => [(item.label || item.icon).toLowerCase(), item.cue])];
      known = new Map([["start", scene.start], ["end", scene.end], ...[...others, scene].flatMap(own)]);
      this.cues.set(scene, known);
    }
    return known;
  }

  /** What runs in the corner until it is explained, and afterwards again. */
  private corner(scene: Scene, before: Scene | undefined): void {
    const { pen, clock } = this;
    const { runs } = scene;
    const own = scene.items.find((item) => same(item, scene));
    // from there on it is large
    const gone = own && own.cue - 0.1;
    if (gone !== undefined && clock.past(gone + 0.25)) return;
    const was = before ? before.runs && !before.items.some((item) => same(item, before)) : runs;
    const last = runs ?? (was && before ? before.runs : undefined);
    if (!last) return;
    const { right, y } = signAt(pen);
    pen.layer = "corner";
    pen.put(right - 100, y, !runs ? { a: 1 - clock.p(scene.start, 0.3, linear) } : was ? {} : pen.enter(scene.start + 0.2), () => plate(pen, last, this.view.plan.duration, right, y, runs ? pointedAt(scene, this.view.plan.words) : [], gone));
  }

  /** In a video with a metaphor, a small sign says which world this is. */
  private world(pen: Pen, scene: Scene): void {
    const signs: Record<string, [icon: string, text: string]> = { metaphor: ["🎭", "Metaphor"], real: ["🔎", "For real"] };
    if (!Object.hasOwn(signs, scene.opts.world ?? "")) return;
    pen.layer = "world";
    /** The world in which a scene ends: that of a metaphor whose actors have become what they stand for is the real one. */
    const ends = (scene: Scene) => (turnsAt(scene) < Infinity ? "real" : scene.opts.world);
    const before = scene.index ? ends(this.view.video.scenes[scene.index - 1]) : scene.opts.world;
    const { y, right } = signAt(pen);
    const show = (world: string, how: { a?: number; k?: number; dy?: number }) => pen.put(right - 100, y, how, () => pen.chip(signs[world][1], right, y, { size: 28, icon: signs[world][0], align: "right", fill: "#15181F", ink: "#FFFFFF" }));
    const turned = pen.p(turnsAt(scene) + 0.6, 0.35);
    if (turned < 1) show(scene.opts.world, before === scene.opts.world ? { a: 1 - turned } : pen.enter(scene.start + 0.2));
    if (turned) show("real", { a: turned, k: 1 + 0.18 * Math.sin(Math.PI * turned) });
  }

  /** What the captions stand on in a look with its own manner. Something so large must not flicker: it stays through every
   *  short silence. */
  private strip(): void {
    const { hand, H } = this.pen;
    if (!hand) return;
    const { video } = this.view;
    const { captions, duration } = this.view.plan;
    const runs: [number, number][] = [];
    for (const { start, end } of [...captions, ...video.scenes.flatMap(({ yours = [] }) => yours.map(({ t, end }) => ({ start: t, end })))].sort((a, b) => a.start - b.start)) {
      if (runs.length && start - runs.at(-1)![1] < 3) runs.at(-1)![1] = end;
      else runs.push([start, end]);
    }
    const h = (upright(this.pen) ? 58 : 46) * 1.72 + 12;
    const a = runs.map(([from, to]) => (from < 3 ? 1 : this.clock.p(from - 0.3, 0.3)) * (duration - to < 3 ? 1 : 1 - this.clock.p(to, 0.3)));
    // it makes room for large type, which has no captions
    const scene = video.scenes.findLast(({ start }) => this.clock.past(start)) ?? video.scenes[0];
    const [now, last] = [scene, video.scenes[scene.index - 1] ?? scene].map((one) => +captioned(video, one));
    const there = last + (now - last) * this.clock.p(scene.start, 0.3, linear);
    this.pen.put(0, H, { a: Math.max(0, ...a) * there }, () => hand.strip(this.pen, captionY(this.pen) - h / 2, h));
  }

  private caption(): void {
    const { pen } = this;
    this.strip();
    const line = this.view.plan.captions.find((c) => this.clock.t < c.end);
    if (!line || !captioned(this.view.video, this.view.video.scenes.findLast(({ start }) => start <= line.words[0].s + 1e-6))) return;
    if (!this.clock.past(line.start)) return;
    this.clock.past(line.end);
    const style = { size: upright(pen) ? 58 : 46, weight: 700 };
    const space = pen.width(" ", style) * 1.6;
    const widths = line.words.map((word) => pen.width(word.w, style));
    const total = widths.reduce((a, b) => a + b, 0) + space * (widths.length - 1);
    const k = Math.min(1, (pen.W * 0.92 - 60) / total);
    const [size, y] = [style.size * k, captionY(pen)];
    pen.layer = "caption";
    const { who } = line.words[0];
    const hue = hueOf(this.view.video, this.view.plan, this.colours, who);
    const ink = hue === this.colours.hi ? this.colours.hiInk : inkOn(hue);
    const left = pen.W / 2 - (total * k) / 2 - 30;
    if (!pen.hand) pen.box({ x: left, y: y - size * 0.86, w: total * k + 60, h: size * 1.72 }, 20, CAPTION.bg);
    // whoever is not the narrator has a name, unless it lights up under them on the stage. It is a tag at the corner of the
    // line: in the middle it would look like the label of whatever stands there
    const there = pen.drawn.some(({ kind, text, alpha, x, w, layer }) => kind === "text" && text.toLowerCase() === who?.toLowerCase() && layer !== "caption" && alpha > 0.5 && x > 0 && x + w < pen.W);
    if (who && !there) pen.chip(who, left + 14, y - style.size * 1.17, { size: style.size * 0.56, fill: hue, ink, align: "left" });
    let x = pen.W / 2 - (total * k) / 2;
    line.words.forEach((word, i) => {
      const next = line.words[i + 1]?.s ?? line.end;
      const now = this.clock.past(word.s - 0.04) && !this.clock.past(Math.min(next - 0.04, word.e + 0.6));
      const under = { x: x - 8, y: y - size * 0.64, w: widths[i] * k + 16, h: size * 1.28 };
      if (now) pen.box(under, pen.hand ? 0 : 12, hue);
      if (now) pen.hand?.word?.(pen, under);
      pen.text(word.w, x, y, { ...style, size, color: now ? ink : CAPTION.ink });
      x += (widths[i] + space) * k;
    });
  }

  /** Below the picture: what is being said, or, in a silence that belongs to the viewers, how much is left of it. */
  private below(scene: Scene): void {
    if (this.bare) return;
    const { pen, clock } = this;
    if (!this.plain) this.written(scene);
    if (this.view.video.settings.captions === "on") this.caption();
    for (const { t, end, label } of scene.yours ?? []) {
      const from = Math.max(t, this.view.plan.captions.findLast(({ start }) => start < t)?.end ?? 0);
      if (!clock.past(from) || clock.past(end)) continue;
      pen.layer = "caption";
      const style = { size: upright(pen) ? 54 : 42, weight: 700 };
      const text = label ? `Your turn: ${label}` : "Your turn";
      const [w, h, y] = [Math.min(pen.W * 0.92, Math.max(300, pen.width(text, style) + 76)), style.size * 1.95, captionY(pen)];
      const r = { x: (pen.W - w) / 2, y: y - h / 2, w, h };
      const left = 1 - clock.p(from, end - from, linear);
      pen.put(pen.W / 2, y, { ...pen.enter(from), a: pen.p(from, 0.25) * (1 - pen.p(end - 0.2, 0.2)) }, () => {
        pen.box(r, pen.hand ? 0 : 20, this.colours.hi);
        pen.block(text, { x: r.x + 30, y: r.y + 6, w: w - 60, h: h - 24 }, { ...style, min: 26, lines: 1, color: this.colours.hiInk, align: "center", valign: "middle" });
        const track = { x: r.x + 30, y: r.y + h - 17, w: w - 60, h: 7 };
        pen.box(track, 3.5, `${this.colours.hiInk}33`);
        if (left > 0.01) pen.box({ ...track, w: track.w * left }, 3.5, this.colours.hiInk);
      });
    }
  }

  /** What television writes over a picture: its own sign, the news, and what the script asks for at a word. */
  private written(scene: Scene): void {
    const { ticker } = this.view.video.settings;
    const lies = this.lies(scene);
    if (lies?.what === "live") this.overlays.live(this.pen, lies.text ?? "", Boolean(scene.runs || (scene.opts.world && scene.opts.world !== "none")));
    if (ticker) this.overlays.ticker(this.pen, ticker.split(/\s*\|\s*/).filter(Boolean));
    const { pen, clock, overlays } = this;
    const { directions } = scene;
    if (!directions.length) return;
    // the last picture of a film stays on the screen, with all that is on it
    const end = scene === this.view.video.scenes.at(-1) ? Infinity : scene.end;
    const of = (verb: Direction["verb"]) => directions.filter((one) => one.verb === verb);
    /** The last of them that has come, unless it is the end. */
    const last = (verb: Direction["verb"]) => {
      const now = of(verb).findLast(({ t }) => clock.past(t));
      return now?.seconds === 0 ? undefined : now;
    };
    const goes = { a: 1 - clock.p(end - 0.25, 0.25, linear) };
    // below: who and where, one above the other
    let bottom = floorOf(pen) - 34;
    const name = last("name");
    if (name) {
      const until = Math.min(name.t + 4, of("name").find(({ t }) => t > name.t)?.t ?? Infinity, end);
      if (!clock.past(until)) bottom -= overlays.name(pen, name.says!, name.t, until, bottom) + 18;
    }
    const place = last("place");
    if (place) {
      const until = Math.min(place.t + place.says!.join("").length / TYPED + 2.6, of("place").find(({ t }) => t > place.t)?.t ?? Infinity, end);
      if (!clock.past(until)) overlays.place(pen, place.says!, place.t, until, bottom);
    }
    const frozen = last("freeze");
    if (frozen?.says?.length) {
      const [whom] = /^(?:stage|drawing)$/.test(scene.kind) ? frozen.items : [];
      overlays.name(pen, frozen.says, frozen.t + 0.2, of("freeze").find(({ t }) => t > frozen.t)?.t ?? end, floorOf(pen) - 40, (whom && this.scene(frozen.t, () => this.at(scene, whom))) ?? true);
    }
    const slip = last("later");
    if (slip) {
      const until = Math.min(slip.t + stays(slip), of("later").find(({ t }) => t > slip.t)?.t ?? Infinity, end);
      if (!clock.past(until)) overlays.slip(pen, slip.says!, slip.t, until, scene.title && !scene.postcard && /^(?:stage|drawing|atlas)$/.test(scene.kind) ? titlePlate(pen, scene).r : undefined, cornerOf(scene));
    }
    // in the corner: what runs, one below the other
    const corner = signAt(pen).y;
    let top = lies ? (lies.what === "live" ? corner + 50 : corner + 104) : scene.runs || (scene.opts.world && scene.opts.world !== "none") ? corner + 50 : corner - 40;
    const again = this.moment(scene)?.again;
    if (again) {
      overlays.again(pen, top);
      top += 84;
    }
    const [score, timer] = [last("score"), last("timer")];
    pen.put(0, 0, goes, () => {
      if (score) top = overlays.score(pen, directions.filter(({ verb, t }) => verb === "score" && t <= score.t).map(({ says, t }) => ({ t, rows: (says ?? []).flatMap((who, i, all) => (i % 2 ? [] : [[who, all[i + 1]] as [string, string]])) })), top);
      if (timer) top = overlays.timer(pen, timer.seconds!, timer.t, top);
      const messages = of("message");
      const since = messages.findLastIndex(({ seconds, t }) => seconds === 0 && clock.past(t));
      const all = messages.slice(since + 1);
      if (all.length) overlays.messages(pen, all.map(({ says: [who, text] = [], t }) => ({ who, text, t })), this.beside(scene, all[0]), top);
    });
    for (const { t } of of("flash")) overlays.flash(pen, t);
    for (const one of of("replay")) if (one.seconds) for (const at of [one.t, one.t + rerun(one, scene.start)]) overlays.band(pen, clock.p(at - 0.32, 0.64, inOutSine), at !== one.t);
  }

  /** On which side of the picture there is more room for a message. */
  private sides = new Map<Direction, "left" | "right">();
  private beside(scene: Scene, first: Direction): "left" | "right" {
    let side = this.sides.get(first);
    if (!side) {
      const { W } = this.pen;
      const all = scene.kind === "stage" ? this.scene(first.t, () => scene.items.flatMap((item) => (present(item, first.t) && this.at(scene, item)) || [])) : [];
      const over = (from: number, to: number) => all.reduce((sum, { x, w, h }) => sum + Math.max(0, Math.min(x + w, to) - Math.max(x, from)) * h, 0);
      this.sides.set(first, (side = over(0, W * 0.4) < over(W * 0.6, W) - 1 ? "left" : "right"));
    }
    return side;
  }

  /** Draws the frame at `t`, with the pictures of the recordings that are on it. */
  async show(t: number): Promise<void> {
    const { scenes } = this.view.video;
    const { index, start } = scenes.findLast((s) => s.start <= t + 1e-6) ?? scenes[0];
    // the scene before is still leaving
    const there = t < start + comesIn(scenes[index]) ? scenes.slice(Math.max(0, index - 1), index + 1) : [scenes[index]];
    for (const scene of there) await this.view.clips.get(scene)?.show(t);
    const prepare = new Set(there.map((scene) => this.view.custom.get(scene)?.prepare));
    for (const ready of prepare) await ready?.(this.view, t, this.pen.S);
    // and so are the moments that are shown again
    const again = there.flatMap(({ behind, items }) => [behind, ...items.map(({ echo }) => echo)]).filter((echo) => echo !== undefined).flatMap(({ of, from, t }) => [from, t].map((t) => ({ scene: scenes[of], t })));
    await this.view.album.need([...there.map((scene) => ({ scene, t })), ...again].filter(({ scene }) => scene.kind === "photos").flatMap(({ scene, t }) => photosAt(scene, t)), (file) => photo(this.view.video, file), this.surface.width, this.surface.height);
    this.draw(t);
  }

  /** Draws the frame at `t` seconds; recordings stay at the picture that they are at, which is enough to check where
   *  everything is. Until `clock.next` every later frame looks the same. */
  draw(t: number): void {
    const { video } = this.view;
    const { pen, clock } = this;
    const scene = video.scenes.findLast((s) => s.start <= t + 1e-6) ?? video.scenes[0];
    const before = video.scenes[scene.index - 1];
    clock.set(t);
    pen.begin();
    clock.past(video.scenes[scene.index + 1]?.start ?? Infinity);
    const [own, last] = [this.view.custom.get(scene), before && this.view.custom.get(before)];
    const goesOn = own?.seamless && own.path === last?.path;
    const switching = (before || scene.entry) && !goesOn && scene.entry?.way !== "cut" && t < scene.start + comesIn(scene);
    const stays = Boolean(before && scene.title) && before.kind !== "title" && scene.kind !== "title" && before.title === scene.title && before.sub === scene.sub && (before.kind === "stage") === (scene.kind === "stage") && (before.kind !== "stage" || before.index > 0);
    pen.headed = stays ? "stays" : "comes";
    const [old, now] = [before && switching ? groundOf(video, this.colours, before, clock) : "", groundOf(video, this.colours, scene, clock)];
    // two whole pictures, if the script says how one follows the other, or if each has a light of its own
    const by = switching ? this.turnTo(before, scene) : undefined;
    if (by) {
      this.film(pen, scene);
      const { surface, pen: leaving } = this.other();
      leaving.headed = "stays";
      if (before) this.film(leaving, before);
      else leaving.box({ x: 0, y: 0, w: pen.W, h: pen.H }, 0, "#000000");
      turn(pen, this.surface, surface, by, clock.p(scene.start, comesIn(scene), linear), /^(?:iris|zoom|star)$/.test(by.way) ? this.goal(by, before, scene) : undefined);
      this.corner(scene, before);
      this.below(scene);
      return;
    }
    if (switching && before && scene.there) {
      // it gets its colours, while the words go
      this.film(pen, scene);
      this.lay(pen, old, 1 - clock.p(scene.start, SWITCH, inOutSine));
      this.leave(before, clock.p(scene.start, 0.3, linear));
      this.corner(scene, before);
      this.below(scene);
      return;
    }
    if (switching && before) {
      const [far, close] = [this.ground(before), this.ground(scene)];
      // the same ground stays, unless the camera sees another part of it
      const other = old !== now || Math.hypot(...ends(far, pen).map((x, i) => x - ends(close, pen)[i])) > 1;
      const inPlace = IN_PLACE[scene.kind] && IN_PLACE[scene.kind] === IN_PLACE[before.kind];
      // a photo dissolves over the whole old picture
      const covered = (scene.kind === "photos" && scene.opts.style !== "prints") || scene.kind === "atlas";
      const gone = inPlace || covered ? +(clock.p(scene.start, covered ? SWITCH : 0.45, linear) >= 1) : clock.p(scene.start, 0.3, linear);
      this.film(pen, scene, () => {
        if (other) this.lay(pen, old, 1, far);
        this.lay(pen, now, other ? clock.p(scene.start, SWITCH, inOutSine) : 1, close);
      }, () => {
        if (gone < 1) this.leave(before, gone);
        this.content(pen, scene);
      });
    } else this.film(pen, scene);
    this.corner(scene, before);
    this.below(scene);
  }

  /** Where the ground of a scene is. The picture behind a title comes to rest where it goes on, and any other ground follows the camera from
   *  afar. */
  private ground(scene: Scene): Aim {
    const { pen, clock } = this;
    const { behind, start, end } = scene;
    if (behind) return { ...whole(pen), k: 1 + (pen.motion === "calm" ? 0.025 : 0.06) * (1 - clock.p(start, end - start, inOutSine)) };
    const { aim, slow } = this.look(scene);
    return further(pen, slow ? over(slow, aim) : aim, scene.kind === "stage" ? 0.6 : 0.35);
  }

  /** All of a scene as it is filmed: the ground and what is on it, in its light and its weather. */
  private film(pen: Pen, scene: Scene, ground = () => this.lay(pen, groundOf(this.view.video, this.colours, scene, pen.clock), 1, this.ground(scene)), things = () => this.content(pen, scene)): void {
    if (this.plain) {
      ground();
      things();
      return this.card(pen, scene);
    }
    const surface = pen === this.pen ? this.surface : this.leaving!.surface;
    const { clock } = this;
    const shoot = () => {
      const split = this.split(scene);
      if (!split || split.p < 1) this.shoot(pen, surface, scene, ground, things);
      if (split) this.panels(pen, surface, scene, split);
    };
    const moment = this.moment(scene);
    if (!moment) shoot();
    else {
      const { frozen, t, seen } = moment;
      const [whom] = frozen?.items ?? [];
      const r = whom && this.scene(t, () => this.at(scene, whom));
      clock.at(t, shoot, seen);
      if (whom && r) this.stopped(pen, surface, scene, whom, r, frozen!.t);
    }
    this.graded(pen, surface, scene);
    this.card(pen, scene);
    const lies = this.lies(scene);
    if (lies && lies.what !== "live") this.overlays.over(pen, surface, lies, lies.since, this.view.video.settings.ticker && !upright(pen) ? TICKER : 0);
  }

  /** The name on a postcard, for which there has to be room as long as it is seen. */
  private card(pen: Pen, scene: Scene): void {
    if (!scene.postcard) return;
    let free = this.cards.get(scene);
    if (!free && scene.items.length) {
      const { W, H } = pen;
      const { plain } = this;
      // where the camera has them, also for the checks, which look at a picture without one
      this.plain = false;
      const ground = (H * (placesOf(scene.opts.bg)[0]?.horizon ?? 70)) / 100;
      const all = [scene.start + 0.05, scene.end - 0.05].flatMap((t) => this.scene(t, () => scene.items.flatMap((item) => this.at(scene, item) ?? [])));
      this.plain = plain;
      const [top, foot] = [Math.min(ground, ...all.map(({ y }) => y)), Math.max(ground, ...all.map(({ y, h }) => y + h))];
      const { ticker } = this.view.video.settings;
      const said = captioned(this.view.video, scene);
      free = { above: [H * (H > W ? 0.11 : 0.06), top - 26], below: [foot + 26, said ? floorOf(pen) - 10 : H * (H > W ? 0.86 : 0.965) - (ticker ? TICKER : 0)] };
      this.cards.set(scene, free);
    }
    lettering(pen, scene, free);
  }
  private cards = new WeakMap<Scene, Free>();

  /** What `of` finds at another moment, without any trace on the clock. */
  private scene<T>(t: number, of: () => T): T {
    let found: T;
    this.clock.at(t, () => (found = of()), () => Infinity);
    return found!;
  }

  /** The moment of a scene that is seen instead of this one, where the picture has been stopped or goes back a little. `seen`: when a later
   *  one of its moments comes. */
  private moment({ directions, start }: Scene): { t: number; seen: (t: number) => number; frozen?: Direction; again?: Direction } | undefined {
    const last = directions.findLast(({ verb, t }) => /^(?:freeze|replay)$/.test(verb) && this.clock.past(t));
    if (!last || last.seconds === 0) return undefined;
    if (last.verb === "freeze") return { t: last.t, seen: () => Infinity, frozen: last };
    const [from, long] = [Math.max(start, last.t - last.seconds!), rerun(last, start)];
    if (this.clock.past(last.t + long)) return undefined;
    return { t: from + (this.clock.t - last.t) * SLOW, seen: (t) => last.t + (t - from) / SLOW, again: last };
  }

  /** A picture that has stopped: grey, but for the one whom it is about. */
  private stopped(pen: Pen, surface: Surface, scene: Scene, item: Item, r: Rect, since: number): void {
    const { surface: copy, pen: on } = this.spare(pen);
    const cut = /^(?:stage|flow|board)$/.test(scene.kind);
    if (cut) {
      // the same picture once more, with nobody else in it
      [on.only, on.nameless] = [item, true];
      this.scene(since, () => this.content(on, scene));
      [on.only, on.nameless] = [undefined, false];
    } else on.g.drawImage(surface as unknown as CanvasImageSource, 0, 0, pen.W, pen.H);
    this.overlays.star(pen, surface, copy, r, cut, this.clock.p(since, 0.22, linear), this.clock.p(since + 0.05, 0.35, outBack));
  }

  /** The colour that lies over the picture, of which there are two while it changes. */
  private graded(pen: Pen, surface: Surface, scene: Scene): void {
    const { hues: all } = huesOf(scene);
    const i = all.findLastIndex(({ t }) => t === -Infinity || this.clock.past(t));
    this.clock.past(all[i + 1]?.t ?? Infinity);
    const { grade, t, items } = all[i];
    const p = this.clock.p(t, 0.8, inOutSine);
    const before = p < 1 && all[i - 1].grade !== grade ? all[i - 1].grade : undefined;
    if (before === undefined) {
      if (grade !== "off") this.air.grade(pen, surface, grade);
    } else {
      const { surface: copy, pen: on } = this.spare(pen);
      on.g.drawImage(surface as unknown as CanvasImageSource, 0, 0, pen.W, pen.H);
      if (before !== "off") this.air.grade(on, copy, before);
      if (grade !== "off") this.air.grade(pen, surface, grade);
      pen.g.save();
      pen.g.globalAlpha = 1 - p;
      pen.g.drawImage(copy as unknown as CanvasImageSource, 0, 0, pen.W, pen.H);
      pen.g.restore();
    }
    if (grade !== "glamour") return;
    this.overlays.sparkles(pen, items.flatMap((item) => this.at(scene, item) ?? [])[0], t === -Infinity ? scene.start : t);
  }

  /** A second picture of the same size, empty. */
  private second?: { surface: Surface; pen: Pen };
  private spare(like: Pen): { surface: Surface; pen: Pen } {
    const { width, height } = this.surface;
    if (!this.second) {
      const surface = createSurface(width, height);
      this.second = { surface, pen: new Pen(surface.getContext("2d"), this.clock, this.colours, width, height, like.motion) };
    }
    const { pen } = this.second;
    pen.g.setTransform(1, 0, 0, 1, 0, 0);
    pen.g.clearRect(0, 0, width, height);
    pen.begin();
    return this.second;
  }

  /** What lies over the picture right now, and since when. */
  private lies({ overlay, directions, start }: Scene): (Overlay & { since: number }) | undefined {
    const now = directions.findLast(({ overlay, t }) => overlay && this.clock.past(t));
    if (now) return now.overlay!.what === "off" ? undefined : { ...now.overlay!, since: now.t };
    return overlay && { ...overlay, since: overlay.since ?? start };
  }

  private shoot(pen: Pen, surface: Surface, scene: Scene, ground: () => void, things: () => void): void {
    ground();
    const [lit, spots, falls] = [this.lit(scene), this.spots(scene), this.falls(scene)];
    const place = /^(?:stage|custom)$/.test(scene.kind) ? placesOf(scene.opts.bg)[0] : undefined;
    const kind: Ground = place ? { horizon: (pen.H * place.horizon) / 100 } : /^(?:drawing|photos)$/.test(scene.kind) || (scene.kind === "stage" && scene.opts.bg) ? "picture" : scene.kind === "stage" ? { horizon: pen.H * 0.7 } : "paper";
    const dark = isDim(lit) || brightness(place ? place.sky[0] : this.colours.bg[0]) < 0.2;
    const t = this.clock.t - (scene.since ?? scene.start);
    this.air.light(pen, lit, spots, kind, true);
    const [night, dusk] = ["night", "dusk"].map((tone) => lit.reduce((sum, { light, share }) => sum + (light.tone === tone ? share : 0), 0));
    pen.lamps = Math.min(1, night + dusk * 0.7);
    if (place) for (const [what, a] of [["rooms", pen.lamps], ["stars", night]] as const) if (a > 0.004) this.lay(pen, `${what} ${groundOf(this.view.video, this.colours, scene)}`, a, this.ground(scene));
    for (const { what, a } of falls) weather(pen, what, t, a, false, dark);
    things();
    pen.lamps = 0;
    const whip = !scene.camera.some(({ how }) => how === "whip") ? undefined : scene.kind === "drawing" ? thrownAt(pen, scene, safeArea(pen, captioned(this.view.video, scene) || Boolean(scene.yours))) : thrown(pen, this.stops(scene));
    if (whip) smear(pen, surface, whip.sideways, whip.fast);
    this.focus(pen, surface, scene);
    this.air.light(pen, lit, spots, kind, false);
    for (const { what, a } of falls) weather(pen, what, t, a, true, dark);
  }

  /** Whom a split screen shows right now, and how far their parts of it have come in. */
  private split({ directions }: Scene): { items: Item[]; p: number } | undefined {
    const all = directions.filter(({ verb }) => verb === "split");
    const i = all.filter(({ t }) => this.clock.past(t)).length - 1;
    if (i < 0) return undefined;
    const { items, t } = all[i];
    if (items.length) return { items, p: all[i - 1]?.items.length ? 1 : this.clock.p(t, 0.45, inOutCubic) };
    const p = 1 - this.clock.p(t, 0.4, inOutCubic);
    return all[i - 1]?.items.length && p > 0 ? { items: all[i - 1].items, p } : undefined;
  }
  private panel?: Aim;
  /** Several of them beside each other, each in a part of the picture that comes in from its side. */
  private panels(pen: Pen, surface: Surface, scene: Scene, { items, p }: { items: Item[]; p: number }): void {
    const { g, W } = pen;
    const all = panelsOf(pen, items.length);
    const speaks = this.view.plan.words.findLast(({ w, s }) => w && s <= this.clock.t)?.who;
    // on a stage the names stand below those who are seen; elsewhere they are in the boxes
    pen.nameless = scene.kind === "stage";
    items.forEach((item, i) => {
      const r = all[i];
      const box = this.where(scene, item, this.clock.t);
      this.clock.next = Math.min(this.clock.next, this.scouts.get(scene)?.pen.clock.next ?? Infinity);
      const face = scene.kind === "stage" && alive(item.icon);
      const away = (1 - p) * (i < items.length / 2 ? -r.x - r.w - 6 : W - r.x + 6);
      g.save();
      g.translate(away, 0);
      g.beginPath();
      g.rect(r.x, r.y, r.w, r.h);
      g.clip();
      this.panel = box ? panelAim(pen, face ? { ...box, h: box.h * 0.55 } : box, r) : whole(pen);
      this.shoot(pen, surface, scene, () => this.lay(pen, groundOf(this.view.video, this.colours, scene, pen.clock), 1, this.ground(scene)), () => this.content(pen, scene));
      this.panel = undefined;
      pen.layer = `split ${i}`;
      const free = freeIn(pen, r);
      const hue = speaks && speaks.toLowerCase() === item.label.toLowerCase() ? hueOf(this.view.video, this.view.plan, this.colours, speaks) : "#FFFFFF";
      if (item.label && box && pen.nameless) pen.chip(item.label, r.x + r.w / 2, free.y + free.h - 40, { size: 34, fill: hue, ink: inkOn(hue) });
      g.restore();
      // the line between two of them moves with them
      g.fillStyle = "#FFFFFF";
      const edge = i < items.length / 2 ? r.x + r.w : r.x;
      if (edge > 1 && edge < W - 1) g.fillRect(edge + away - 6, r.y, 12, r.h);
      if (r.y > 1) g.fillRect(r.x + away, r.y - 6, r.w, 12);
    });
    pen.nameless = false;
  }

  /** How a scene takes the place of the one before, if both have to be whole pictures for that. */
  private turnTo(before: Scene | undefined, scene: Scene): Turn | undefined {
    if (this.plain) return undefined;
    // in the light of the scene before, a word that is there already gets its colours in another way
    const lit = before && (!sameAir(before, scene) || (scene.there && (scene.light || scene.weather || scene.grade)));
    return scene.entry ?? (lit ? { way: "dissolve" } : undefined);
  }

  /** Whether the way into a scene finds what it opens on or goes into. */
  finds(scene: Scene): boolean {
    this.draw(scene.start + 0.1);
    return !scene.entry?.text || Boolean(this.goal(scene.entry, this.view.video.scenes[scene.index - 1], scene));
  }

  /** What a circle opens on, or a zoom goes into: something of either scene, or a word that can be read there. */
  private goal({ way, on, text }: Turn, before: Scene | undefined, scene: Scene): [number, number] | undefined {
    const [here, pen] = before && (way === "zoom" || !scene.items.includes(on!)) ? [before, this.leaving!.pen] : [scene, this.pen];
    const seen = on && this.at(here, on);
    if (seen) return [seen.x + seen.w / 2, seen.y + seen.h / 2];
    // what a word names is mostly above it
    const read = ({ drawn }: Pen) => drawn.find((d) => d.layer !== "caption" && d.text.toLowerCase().includes(text!.toLowerCase()));
    const word = text && (read(pen) ?? (way === "zoom" ? undefined : read(this.pen)));
    return word ? [word.x + word.w / 2, word.y - word.h] : undefined;
  }

  /** Where something is in the picture right now. */
  private at(scene: Scene, item: Item): Rect | undefined {
    const r = this.where(scene, item, this.clock.t);
    // whatever is on its way there takes the light along
    this.clock.next = Math.min(this.clock.next, this.scouts.get(scene)?.pen.clock.next ?? Infinity);
    if (!r) return undefined;
    const { aim, slow } = this.look(scene);
    const now = slow ? over(slow, aim) : aim;
    return seenBy(now, r);
  }

  /** The light of a scene right now, of which there are two while it changes. */
  private lit({ light, directions }: Scene): Lit[] {
    const all: Lit[] = [{ light: light ?? DAY, share: 1 }];
    for (const { light: next, t } of directions) if (next) {
      const p = this.clock.p(t, 1.4, inOutSine);
      if (!p) break;
      for (const lit of all) lit.share *= 1 - p;
      all.push({ light: next, share: p });
    }
    return all.filter(({ share }) => share > 0);
  }
  /** Who stands in a beam of light, and what gives light. */
  private spots(scene: Scene): Spot[] {
    const before = this.view.video.scenes[scene.index - 1];
    const burns = before && !comesWhole(scene) && sameAir(before, scene);
    return this.lit(scene).flatMap(({ light, share }) => [...light.on.map((item) => ({ item, lamp: false })), ...light.lamps.map((item) => ({ item, lamp: true }))].flatMap(({ item, lamp }) => {
      const r = this.at(scene, item);
      return r ? [{ r, lamp, a: share * (Number.isFinite(item.cue) && !(burns && light === scene.light) ? this.clock.p(item.cue, 0.5) : 1) }] : [];
    }));
  }
  /** What falls right now, and how much of it. */
  private falls({ weather, directions }: Scene): { what: string; a: number }[] {
    const { clock } = this;
    const all = [{ what: weather ?? "off", a: 1 }];
    for (const { weather: next, t } of directions) if (next) {
      const p = clock.p(t, 1.4, linear);
      if (!p) break;
      for (const one of all) one.a *= 1 - p;
      all.push({ what: next, a: p });
    }
    const there = all.filter(({ what, a }) => what !== "off" && a > 0.004);
    if (there.length) clock.live();
    return there;
  }

  /** Leaves what the script wants to be looked at sharp, and nothing else. */
  private focus(pen: Pen, surface: Surface, scene: Scene): void {
    if (this.plain) return;
    const all = scene.directions.filter(({ verb }) => verb === "focus");
    all.forEach(({ items, t }, i) => {
      const a = this.clock.p(t, 0.5, inOutSine) * (1 - this.clock.p(all[i + 1]?.t ?? Infinity, 0.5, inOutSine));
      // whatever is said has to be read, whoever says it
      const said = around(pen.drawn.filter(({ layer, alpha }) => layer.startsWith("bubble ") && alpha > 0.05));
      if (items.length && a > 0) this.air.focus(pen, surface, [...items.flatMap((item) => this.at(scene, item) ?? []), ...(said ? [said] : [])], a);
    });
  }

  /** The surface for the scene before, which leaves. */
  private other(): { surface: Surface; pen: Pen } {
    const { width, height } = this.surface;
    if (!this.leaving) {
      const surface = createSurface(width, height);
      this.leaving = { surface, pen: new Pen(surface.getContext("2d"), this.clock, this.colours, width, height, this.pen.motion) };
    }
    const { pen } = this.leaving;
    pen.g.setTransform(1, 0, 0, 1, 0, 0);
    pen.g.clearRect(0, 0, width, height);
    pen.begin();
    return this.leaving;
  }

  /** The scene before, fading out as one picture. */
  private leave(before: Scene, gone: number): void {
    const { surface, pen } = this.other();
    pen.headed = this.pen.headed === "stays" ? "gone" : "goes";
    this.content(pen, before, handedOver(pen, before, this.view));
    this.card(pen, before);
    const { g, W, H, motion } = this.pen;
    g.save();
    g.globalAlpha = 1 - gone;
    if (motion !== "calm" && gone > 0) g.translate(0, -26 * gone);
    g.drawImage(surface as unknown as CanvasImageSource, 0, 0, W, H);
    g.restore();
  }
}
