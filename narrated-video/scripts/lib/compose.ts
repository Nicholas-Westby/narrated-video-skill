// Puts a frame together: background, the scene before on its way out, the scene now, and the caption. The
// background never blinks: it stays when two scenes share it and dissolves when they do not.
import { existsSync, readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { type Picture, type Surface, brightness, contrast, createSurface, familyOf, loadPictureFile, mix, useFonts } from "./canvas.ts";
import { Reel, moment, pixelate, probe, second } from "./clips.ts";
import { Clock, inOutCubic, inOutSine, linear } from "./clock.ts";
import { EMOJI, PICTURES, loadIcons, putIcon } from "./icons.ts";
import { ownPicture } from "./own.ts";
import { loadFormulas } from "./tex.ts";
import { faceOf } from "./scenes/figure.ts";
import { UserError, sameFile } from "./paths.ts";
import { Pen } from "./pen.ts";
import { atlas } from "./scenes/atlas.ts";
import { board } from "./scenes/board.ts";
import { chart, timeline } from "./scenes/data.ts";
import { code, terminal } from "./scenes/code.ts";
import { type CustomModule, type DrawCustom, type Screen, type View, captionY, fieldOf, hueOf, inkOn, safeArea, signAt, upright, wide } from "./scenes/common.ts";
import { day } from "./scenes/day.ts";
import { diagram, handedOver } from "./scenes/diagram.ts";
import { drawing, portrait } from "./scenes/drawing.ts";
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
import { BACKDROPS, CAPTION, LOOKS, type Look, MOODS, chosenFor } from "./styles.ts";
import { type Plan, SWITCH } from "./timeline.ts";
import type { Part } from "./svg.ts";
import type { Echo, Item, Rect, Scene, Video } from "./types.ts";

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

/** Which background a scene has, as a name that is equal when the pictures are. */
export function groundOf(video: Video, look: Look, scene: Scene): string {
  const { bg } = scene.opts;
  if (bg) return `${/^(?:stage|drawing)$/.test(scene.kind) ? "" : "dim "}${scene.kind === "stage" && scene.title ? "titled " : ""}${bg}`;
  // people stand on something, also where the script names no place
  const floor = scene.kind === "stage" && scene.items.some((item) => !item.near && !(item.at && Number.isFinite(item.at[1]))) ? "floor " : "";
  if (scene.behind) return `behind ${scene.index} ${fieldOf(video, look, scene)}`;
  // paper lies on something of another colour
  if (/^(title|words|edit)$/.test(scene.kind)) return fieldOf(video, look, scene);
  return floor + (look.cycle ? look.cycle[scene.index % look.cycle.length] : "look");
}

/** Whether a scene has captions in the picture: where the narration is the picture, nobody needs them twice. */
export const captioned = ({ settings }: Video, scene?: Scene): boolean => settings.captions === "on" && scene?.kind !== "words";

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

/** When the last actor of a stage has begun to become what it stands for; Infinity if nobody does. */
const turnsAt = ({ items, opts }: Scene): number => {
  const all = opts.world === "metaphor" ? items.flatMap(({ acts }) => acts.filter(({ verb }) => verb === "becomes").map(({ t }) => t)) : [];
  return all.length ? Math.max(...all) : Infinity;
};
/** Every icon that a scene shows, and the line of the script that asks for it. */
export const iconsIn = (scene: Scene): { name: string; line: number }[] => {
  const { opts, line, items } = scene;
  const texts = [...(scene.drawing ? lettersIn(scene.drawing.root).map((text) => ({ text, line })) : []), ...[opts.icon, opts.left, opts.right, opts.follow, ...columnsOf(scene).map(({ icon }) => icon)].map((text) => ({ text, line })), ...items.flatMap((x) => [x.icon, x.left?.icon, x.right?.icon, ...(x.cells ?? []).map(({ icon }) => icon), ...(scene.kind === "board" ? [x.detail] : []), ...x.acts.filter((act) => /^(swap|becomes|say|set)$/.test(act.verb)).map((act) => act.arg)].map((text) => ({ text, line: x.line })))];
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
  private look: Look;
  private leaving?: { surface: Surface; pen: Pen };
  private painted = new Map<string, Surface>();
  private cues = new Map<Scene, Map<string, number>>();
  private stills = new Map<string, { surface: Surface; pen: Pen; clock: Clock; t: number }>();

  private constructor(view: View, width: number, height: number) {
    this.view = view;
    view.still = (...how) => this.still(...how);
    this.look = lookOf(view.video);
    this.surface = createSurface(width, height);
    this.pen = new Pen(this.surface.getContext("2d"), this.clock, this.look, width, height, view.video.settings.motion);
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
      for (const [name] of BACKDROPS[opts.bg]?.props ?? []) icons.add(name);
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
    await loadIcons([...icons, ...[...icons].map(faceOf)], lookOf(video).hi);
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
    for (const { name, found } of own) putIcon(name, (px) => portrait(found, lookOf(video), px, view.pictures));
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
    return new Composer(view, width, height);
  }

  /** Ends what still reads from a recording. */
  close(): void {
    for (const reel of this.view.clips.values()) reel.close();
  }

  private paint(name: string): Surface {
    const known = this.painted.get(name);
    if (known) return known;
    const surface = createSurface(this.surface.width, this.surface.height);
    const pen = new Pen(surface.getContext("2d"), this.clock, this.look, surface.width, surface.height, "calm");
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
    const dim = name.startsWith("dim ");
    const titled = name.startsWith("titled ");
    const floor = name.startsWith("floor ");
    const bg = name.replace(/^(dim|titled|floor) /, "");
    const picture = this.view.pictures.get(bg);
    const place = BACKDROPS[bg];
    const { hand } = pen;
    const field = bg.startsWith("#");
    const line = field ? this.look.fieldInk : this.look.mark;
    if (picture) {
      const k = Math.max(W / picture.width, H / picture.height);
      g.drawImage(picture, (W - picture.width * k) / 2, (H - picture.height * k) / 2, picture.width * k, picture.height * k);
    } else if (place) {
      const horizon = (H * place.horizon) / 100;
      const sky = g.createLinearGradient(0, 0, 0, horizon);
      const tone = (color: string) => (hand ? mix(color, this.look.bg[0], hand.tint) : color);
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
      for (const [name, x, y, size] of place.props) {
        // nothing hangs where the title goes
        if (titled && x <= 42 && y <= 30) continue;
        const px = 170 * size * (wide(pen) ? 1 : 0.8);
        // what is near the ground stands on it
        const at = y > 45 && y < place.horizon ? horizon + 8 - (bottomOf(name) - 0.5) * px : (H * y) / 100;
        pen.put((W * x) / 100, at, { a: 0.8 }, () => pen.icon(name, (W * x) / 100, at, px, true, false));
      }
    } else {
      const flat = /^#[\da-f]{6}$/i.test(bg) ? [bg] : this.look.bg;
      const fill = g.createLinearGradient(0, 0, W * 0.4, H);
      flat.forEach((color, i) => fill.addColorStop(flat.length > 1 ? i / (flat.length - 1) : 0, color));
      g.fillStyle = flat.length > 1 ? fill : flat[0];
      g.fillRect(0, 0, W, H);
      hand?.ground(pen, line, field);
      if (floor && hand) hand.floor(pen, H * 0.7, line);
      else if (floor) {
        const horizon = H * 0.7;
        g.fillStyle = mix(flat.at(-1)!, this.look.ink, 0.13);
        g.fillRect(0, horizon, W, H - horizon);
        g.fillStyle = mix(flat.at(-1)!, this.look.ink, 0.24);
        g.fillRect(0, horizon, W, 6);
      }
      if (this.look.grid) {
        g.strokeStyle = this.look.grid;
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
      g.fillStyle = this.look.bg[0];
      g.globalAlpha = 0.84;
      g.fillRect(0, 0, W, H);
      g.globalAlpha = 1;
      hand?.ground(pen, line, false);
    }
    if (this.painted.size > 3) this.painted.delete(this.painted.keys().next().value!);
    this.painted.set(name, surface);
    return surface;
  }

  private lay(name: string, a: number, k = 1): void {
    const { g, W, H } = this.pen;
    g.globalAlpha = a;
    g.drawImage(this.paint(name) as unknown as CanvasImageSource, (W - W * k) / 2, (H - H * k) / 2, W * k, H * k);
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
      kept = { surface, clock, pen: new Pen(surface.getContext("2d"), clock, this.look, width, height, this.pen.motion), t: NaN };
      if (this.stills.size > 7) this.stills.delete(this.stills.keys().next().value!);
      this.stills.set(key, kept);
    }
    const { surface, pen, clock } = kept;
    if (t !== kept.t && !(t > kept.t && t < clock.next)) {
      clock.set(t);
      pen.begin();
      [pen.headed, pen.wordless] = ["gone", wordless];
      pen.g.drawImage(this.paint(groundOf(video, this.look, scene)) as unknown as CanvasImageSource, 0, 0, pen.W, pen.H);
      this.content(pen, scene, undefined, true);
      kept.t = this.loaded(of, t) ? t : NaN;
    }
    if (runs) this.clock.next = Math.min(this.clock.next, this.clock.t + Math.max(0, clock.next - t));
    return { picture: surface, drawn: pen.drawn };
  }

  private content(pen: Pen, scene: Scene, leaving?: Set<Item>, bare = false): void {
    const area = safeArea(pen, captioned(this.view.video, scene) || Boolean(scene.yours));
    const custom = this.view.custom.get(scene);
    // after a cut, whoever is there from the start is there already
    pen.there = scene.opts.enter === "cut" ? scene.start + 0.3 : scene.there ? scene.start : -1;
    pen.layer = scene.kind;
    if (custom) {
      pen.cues = this.names(scene, custom.path);
      pen.stops = scene.dial?.stops ?? [];
      pen.g.save();
      custom.draw(pen, scene, area, this.view);
      pen.g.restore();
    } else DRAW[scene.kind](pen, scene, area, this.view, leaving);
    if (!bare) this.world(pen, scene);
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
    const hue = hueOf(this.view.video, this.view.plan, this.look, who);
    const ink = hue === this.look.hi ? this.look.hiInk : inkOn(hue);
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
        pen.box(r, pen.hand ? 0 : 20, this.look.hi);
        pen.block(text, { x: r.x + 30, y: r.y + 6, w: w - 60, h: h - 24 }, { ...style, min: 26, lines: 1, color: this.look.hiInk, align: "center", valign: "middle" });
        const track = { x: r.x + 30, y: r.y + h - 17, w: w - 60, h: 7 };
        pen.box(track, 3.5, `${this.look.hiInk}33`);
        if (left > 0.01) pen.box({ ...track, w: track.w * left }, 3.5, this.look.hiInk);
      });
    }
  }

  /** Draws the frame at `t`, with the pictures of the recordings that are on it. */
  async show(t: number): Promise<void> {
    const { scenes } = this.view.video;
    const { index, start } = scenes.findLast((s) => s.start <= t + 1e-6) ?? scenes[0];
    // the scene before is still leaving
    const there = t < start + SWITCH ? scenes.slice(Math.max(0, index - 1), index + 1) : [scenes[index]];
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
    const switching = before && !goesOn && scene.opts.enter !== "cut" && t < scene.start + SWITCH;
    const stays = Boolean(before && scene.title) && before.kind !== "title" && scene.kind !== "title" && before.title === scene.title && before.sub === scene.sub && (before.kind === "stage") === (scene.kind === "stage") && (before.kind !== "stage" || before.index > 0);
    pen.headed = stays ? "stays" : "comes";
    const [old, now] = [before ? groundOf(video, this.look, before) : "", groundOf(video, this.look, scene)];
    // the picture behind a title comes to rest where it goes on
    const nearer = ({ behind, start, end }: Scene) => (behind ? 1 + (pen.motion === "calm" ? 0.025 : 0.06) * (1 - clock.p(start, end - start, inOutSine)) : 1);
    if (switching && scene.there) {
      // it gets its colours, while the words go
      this.lay(now, 1);
      this.content(pen, scene);
      this.lay(old, 1 - clock.p(scene.start, SWITCH, inOutSine));
      this.leave(before, scene, clock.p(scene.start, 0.3, linear));
      this.corner(scene, before);
      this.below(scene);
      return;
    }
    if (switching && old !== now) this.lay(old, 1, nearer(before));
    this.lay(now, switching && old !== now ? clock.p(scene.start, SWITCH, inOutSine) : 1, nearer(scene));
    if (switching) {
      const inPlace = IN_PLACE[scene.kind] && IN_PLACE[scene.kind] === IN_PLACE[before.kind];
      // a photo dissolves over the whole old picture
      const covered = (scene.kind === "photos" && scene.opts.style !== "prints") || scene.kind === "atlas";
      const gone = inPlace || covered ? +(clock.p(scene.start, covered ? SWITCH : 0.45, linear) >= 1) : clock.p(scene.start, 0.3, linear);
      if (gone < 1) this.leave(before, scene, gone);
    }
    this.content(pen, scene);
    this.corner(scene, before);
    this.below(scene);
  }

  /** The scene before, fading out as one picture. */
  private leave(before: Scene, scene: Scene, gone: number): void {
    const { width, height } = this.surface;
    if (!this.leaving) {
      const surface = createSurface(width, height);
      this.leaving = { surface, pen: new Pen(surface.getContext("2d"), this.clock, this.look, width, height, this.pen.motion) };
    }
    const { surface, pen } = this.leaving;
    pen.g.setTransform(1, 0, 0, 1, 0, 0);
    pen.g.clearRect(0, 0, width, height);
    pen.begin();
    pen.headed = this.pen.headed === "stays" ? "gone" : "goes";
    this.content(pen, before, handedOver(pen, before, this.view));
    const { g, W, H, motion } = this.pen;
    const into = /^zoom\s+(.+)$/i.exec(scene.opts.enter ?? "")?.[1];
    const target = into && pen.drawn.find((d) => d.text.toLowerCase().includes(into.toLowerCase()));
    g.save();
    g.globalAlpha = 1 - gone;
    if (target) {
      const [x, y, k] = [target.x + target.w / 2, target.y - target.h, 1 + 1.6 * this.clock.p(scene.start, 0.45, inOutCubic)];
      g.translate(x, y);
      g.scale(k, k);
      g.translate(-x, -y);
    } else if (motion !== "calm" && gone > 0) g.translate(0, -26 * gone);
    g.drawImage(surface as unknown as CanvasImageSource, 0, 0, W, H);
    g.restore();
  }
}
