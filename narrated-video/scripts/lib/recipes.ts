// A recipe is expanded at the line that uses it. The result travels as a single icon through
// the existing layout, animation and scene cache, without a second global namespace of aliases.
import { statSync } from "node:fs";
import { resolve } from "node:path";
import { isPicture } from "./canvas.ts";
import { arrangements } from "./arrange.ts";
import { cast } from "./roles.ts";
import { atlasOf, subjectGroups } from "./subjects.ts";
import { characterOptions } from "./characters.ts";
import { faceOptions } from "./faces.ts";
import { styleGroups, styles } from "./finishes.ts";
import { takeIcon } from "./loose.ts";
import { objectGroups } from "./objects.ts";
import { patternGroups } from "./patterns.ts";
import { Problems, nearest } from "./problems.ts";
import { hairColors, palettes, tones } from "./swatches.ts";
import type { Act, Item, Mark, Scene } from "./types.ts";

type Options = Record<string, string>;
export interface Recipe { subject: string; o: Options }
export const objects = Object.values(objectGroups).flat();
export const patterns = Object.values(patternGroups).flat();
const subjects = ["person", "photo", "icon", ...objects, ...patterns, ...Object.values(subjectGroups).flat(), ...cast.keys()];
const common = {
  style: styles, palette: [...Object.keys(palettes), "film"], detail: ["low", "medium", "high"],
  flip: ["horizontal", "vertical", "both", "none"], texture: ["none", ...patterns],
  arrange: arrangements, field: patterns, fieldpalette: [...Object.keys(palettes), "film"],
};
const numbers: Record<string, [number, number]> = { seed: [0, 2147483647], copies: [1, 144], phase: [-3600, 3600], scale: [0.25, 4], rotate: [-3600, 3600], amount: [0, 1] };
const anchors: Record<string, [number, number]> = { x: [0, 100], y: [0, 100], width: [5, 100] };
const hex = /^#[0-9a-f]{6}$/i;
const own = /^[a-z][a-z0-9-]*$/;
const icon = /^(?:[a-z0-9][a-z0-9-]*|\p{Extended_Pictographic}(?:\uFE0F|\p{EMod}|\u200D\p{Extended_Pictographic})*)$/u;

/** It begins a word: "docs:art/readme.txt" is a file. What stands between backticks is to be read, as in the code that it comes from. */
const IN_TEXT = /`[^`]*`|(?<![\p{L}\p{N}_/.-]):art\/([^:\s|{}<>]*)(:?)/gu;
/** A picture among words, where its recipe would be read like any other word. */
export const artIn = (text: string): string | undefined => [...text.matchAll(IN_TEXT)].find(([, body]) => body)?.[0];
/** A recipe in a message: what it is of. All of it would fill the line. */
export const shortArt = (name: string): string => name.replace(/^(:art\/[^,:]+),.*:$/, "$1…:");
/** The same picture has the same name, in whatever order its options were given. */
export const artName = ({ subject, o }: Recipe) => `:art/${[subject, ...Object.entries(o).map(([k, v]) => k + "=" + v).sort()].join(",")}:`;
/** The canonical name, also usable from custom scenes without the script reader. */
export function recipeOf(name: string): Recipe | undefined {
  if (!name.startsWith(":art/") || !/^:art\/[^:\s|{}<>]+:$/.test(name)) return;
  const [subject, ...pairs] = name.slice(5, -1).split(",");
  if (!subjects.includes(subject)) return;
  const role = cast.get(subject);
  return { subject: role ? "person" : subject, o: Object.fromEntries([...(role?.split(" ") ?? []), ...pairs].map((s) => s.split("="))) };
}

/** A figure can hold anything from the object catalogue, or a stock icon. */
export const sourceOf = ({ subject, o }: Recipe) => atlasOf(subject === "person" ? o.hold : subject) ?? o.file;
export function stockOf({ subject, o }: Recipe): string {
  if (subject === "person" && atlasOf(o.hold)) return "";
  const name = subject === "icon" ? o.name : o.hold && o.hold !== "none" && !objects.includes(o.hold) ? o.hold : "";
  return !name ? "" : own.test(name) || /^\d/.test(name) ? `:${name}:` : name;
}

function revise(base: Recipe, pairs: string[], line: number, problems: Problems, dir: string): Recipe {
  const { subject } = base;
  const person = subject === "person";
  const options: Record<string, string[]> = { ...common, ...(person ? characterOptions : { ...faceOptions, lines: ["light", "dark"] }) };
  const colors: Record<string, string[]> = { color: [], accent: [], dark: [], light: [] };
  if (person) Object.assign(colors, { skin: Object.keys(tones), dye: Object.keys(hairColors) });
  const ranges = person ? numbers : { ...numbers, ...anchors };
  const extra = person ? ["hold"] : subject === "photo" ? ["file", "grid", "cell"] : subject === "icon" ? ["name"] : [];
  const keys = [...Object.keys(options), ...Object.keys(colors), ...Object.keys(ranges), ...extra];
  const o = { ...base.o };
  const seen = new Set<string>();
  for (const pair of pairs) {
    const [, key, value] = /^([a-z]+)=([^=,\s:|{}]+)$/.exec(pair) ?? [];
    const wrong = (why: string, fix: string) => problems.error("art", line, `${subject} ${pair}: ${why}`, fix);
    if (!key) {
      wrong("expected key=value", "art sam: person hair=bob   or   :art/person,hair=bob:");
      continue;
    }
    if (seen.has(key)) wrong("set twice", `choose one value for ${key}`);
    seen.add(key);
    if (!keys.includes(key)) {
      const like = nearest(key, keys);
      wrong("unknown option", like ? `use ${like}=${value}` : "nv help art");
      continue;
    }
    if (key === "style" && value.includes("+")) {
      const passes = value.split("+");
      if (passes.length > 4 || passes.some((s, i) => !styles.includes(s) || (i > 0 && styleGroups.drawing.includes(s)))) {
        wrong("invalid combination", "use up to four styles, drawing style first, e.g. style=anime+aged   (nv help styles)");
        continue;
      }
    } else if (Object.hasOwn(options, key) && !options[key].includes(value)) {
      const like = nearest(value, options[key]);
      wrong("unknown value", like ? `try ${key}=${like}` : `choose from ${options[key].join(" ")}`);
      continue;
    }
    if (Object.hasOwn(ranges, key)) {
      const [low, high] = ranges[key];
      const integer = key === "seed" || key === "copies";
      if (!/^-?(?:\d+\.?\d*|\.\d+)$/.test(value) || +value < low || +value > high || (integer && !Number.isInteger(+value))) {
        wrong("out of range", `use ${integer ? "an integer" : "a number"} from ${low} to ${high}`);
        continue;
      }
    }
    if (Object.hasOwn(colors, key) && !hex.test(value) && !colors[key].includes(value)) {
      wrong("unknown colour", ["use #RRGGBB", ...colors[key]].join(" "));
      continue;
    }
    if ((key === "name" || key === "hold") && !icon.test(value)) {
      wrong("expected a picture", "use an emoji or a name like apple");
      continue;
    }
    if (key === "file") {
      const path = resolve(dir, value);
      if (!/\.(png|jpe?g|webp)$/i.test(value) || !statSync(path, { throwIfNoEntry: false })?.isFile() || !isPicture(path)) {
        wrong("no such picture", "use a local PNG, JPEG or WebP with no spaces in its path");
        continue;
      }
    }
    o[key] = value;
  }
  if (subject === "photo" && !o.file && !seen.has("file")) problems.error("art", line, "photo needs file=portrait.png");
  if (o.grid || o.cell) {
    const [cols, rows] = (o.grid ?? "").split("x").map(Number);
    if (!/^[1-9]\d?x[1-9]\d?$/.test(o.grid)) problems.error("art", line, "expected a rectangular grid", "grid=3x2 for three columns and two rows");
    else if (o.cell && (!/^[1-9]\d*$/.test(o.cell) || +o.cell > cols * rows)) problems.error("art", line, "cell outside the picture", `use cell=1 to cell=${cols * rows}, left to right from the top`);
  }
  if (subject === "icon" && !o.name && !seen.has("name")) problems.error("art", line, "icon needs name=server or name=🍍");
  if ((o.copies || o.field) && !o.arrange) problems.error("art", line, "copies and field need an arrangement", "try arrange=scatter");
  if (o.fieldpalette && !o.field) problems.error("art", line, "fieldpalette needs a field", "try arrange=wave field=water");
  if (o.scale && !o.arrange && !patterns.includes(subject) && (!o.texture || o.texture === "none")) problems.error("art", line, "scale changes patterns and copies, and here is neither", "on a stage, say how large it is: - :art/sam: Sam at 50 size 2");
  if (o.amount && (!o.texture || o.texture === "none")) problems.error("art", line, "amount needs a texture", "try texture=water");
  return { subject, o };
}

/** art sam: person hair=bob  /  art guest: sam face=wink  /  :art/guest,hat=cap: */
export class Recipes {
  private aliases = new Map<string, Recipe>();
  /** What a picture is called in the line that shows it: once it is written out, nobody can tell. */
  private called = new Map<string, string>();
  private problems: Problems;
  private dir: string;
  constructor(dir: string, problems: Problems) {
    this.dir = dir;
    this.problems = problems;
  }
  private read(parts: string[], line: number): Recipe {
    const [name, ...pairs] = parts;
    const base = this.aliases.get(name);
    if (!base && !subjects.includes(name)) {
      const like = nearest(name, [...this.aliases.keys(), ...subjects]);
      this.problems.error("art", line, `no picture called "${name}"`, like ? `try ${like}` : "nv help art");
      return { subject: "person", o: {} };
    }
    const role = cast.get(name);
    const preset = role && revise({ subject: "person", o: {} }, role.split(" "), line, this.problems, this.dir);
    return revise(base ?? (preset || { subject: name, o: {} }), pairs, line, this.problems, this.dir);
  }
  define(name: string, text: string, line: number) {
    // a name that is in the library, too, stands for this one from here on
    if (!own.test(name) || this.aliases.has(name)) {
      this.problems.error("art", line, this.aliases.has(name) ? `there is an art ${name}: already` : `cannot name a picture "${name}"`, this.aliases.has(name) ? "give the second one another name" : "use lower-case letters, digits and -, e.g. art sam: person");
      return;
    }
    this.aliases.set(name, this.read(text.trim().split(/[ ,]+/), line));
  }
  expand(text: string, line: number): string {
    if (!text.includes(":art/")) return text;
    return text.replace(IN_TEXT, (all, body: string | undefined, end: string) => {
      if (body === undefined) return all;
      if (!end) {
        this.problems.error("art", line, `unfinished picture ${all}`, "no spaces, close with a colon   :art/apple,face=smile:");
        return all;
      }
      const picture = artName(this.read(body.split(","), line));
      this.called.set(`${line} ${picture}`, body.split(",")[0]);
      return picture;
    });
  }
  /** Gives everybody in a scene the name of their picture, too. */
  name({ items }: Pick<Scene, "items">): void {
    for (const item of items) if (item.icon) item.art ??= this.called.get(`${item.line} ${item.icon}`);
  }
}

const clothes = new Set([...Object.keys(characterOptions), "hold", "skin", "dye", "color", "accent", "palette", "style", "texture", "cell"]);
/** What is over by itself, and after how many seconds: whoever waves does not stand there with an arm in the air for the rest of the film. */
const PASSING: Record<string, number> = { wave: 2.4, cheer: 2.4, wink: 1 };
/** What {Sam: face sad}, {Sam: art hat=cap hold=key} or just {Sam: hat=cap} asks for, as pairs. Only if he is drawn, {Sam: pose wave} and
 *  {Sam: waves} or {Sam: looks sad} mean it, too. */
function asks(action: string): { pairs: string[]; sure: boolean; brief?: number } | undefined {
  const text = action.trim().replace(/\s*=\s*/g, "=");
  const [, word = "", mark, rest = ""] = /^([a-z]+)([=\s:]\s*)(.+)$/i.exec(text) ?? [];
  const key = word.toLowerCase();
  const deed = /^(?:(?:is|looks?|gets?|feels?)\s+)?([a-z]+)$/i.exec(text)?.[1].toLowerCase() ?? "";
  for (const did of [deed, deed.replace(/s$/, ""), deed.replace(/ies$/, "y")]) for (const part of ["pose", "face"]) if (did !== "none" && characterOptions[part].includes(did)) return { pairs: [`${part}=${did}`], sure: false, ...(deed === text.toLowerCase() && { brief: PASSING[did] }) };
  if (key === "art" && mark !== "=") return { pairs: rest.split(/[ ,]+/), sure: true };
  if (!clothes.has(key) || (mark !== "=" && /\s/.test(rest))) return undefined;
  return mark === "=" ? { pairs: text.split(/[ ,]+/), sure: true } : { pairs: [`${key}=${rest.toLowerCase()}`], sure: key === "face" };
}
/** The picture of somebody at this moment of the script, with all earlier changes that stay, also those of earlier visits home. */
export function seenAs(item: Item, marks: Mark[]): string {
  for (let old: Item | undefined = item; old; old = old.was) {
    const last = marks.findLast((m) => m.item === old && (m.verb === "swap" || m.verb === "becomes") && !m.brief);
    if (last) return takeIcon(last.arg)[0];
  }
  return item.icon;
}
/** That picture after such a change, which is then an ordinary swap. Undefined if nothing of it can be changed. */
export function changeArt(now: string, action: string, line: number, problems: Problems, dir: string): Required<Pick<Mark, "arg" | "pairs">> & Pick<Mark, "brief"> | undefined {
  const change = asks(action);
  const base = change && recipeOf(now);
  // a key can wink, but it has no arms
  if (!base || (!change.sure && base.subject !== "person" && !change.pairs[0].startsWith("face="))) return undefined;
  return { arg: artName(revise(base, change.pairs, line, problems, dir)), pairs: change.pairs, brief: change.brief };
}
/** A wave lies over whatever else is asked of somebody, until it is over or something else is done with that arm: then they look as all the rest says. */
export function endGestures(item: Item, dir: string): void {
  if (!item.acts.some(({ brief }) => brief)) return;
  let [calm, shown, going] = [item.icon, item.icon, [] as Act[]];
  const acts: Act[] = [];
  const keys = ({ pairs = [] }: Act) => pairs.map((pair) => pair.replace(/=.*/, ""));
  const look = () => going.reduce((icon, { pairs, line }) => artName(revise(recipeOf(icon)!, pairs!, line, new Problems(), dir)), calm);
  const until = (t: number) => {
    for (const one of going.filter((one) => one.t + one.brief! <= t).sort((a, b) => a.t + a.brief! - b.t - b.brief!)) {
      going = going.filter((other) => other !== one);
      if (look() !== shown) acts.push({ verb: "swap", arg: (shown = look()), t: one.t + one.brief!, line: one.line, over: true });
    }
  };
  for (const act of item.acts) {
    until(act.t);
    if (act.verb !== "swap" && act.verb !== "becomes") {
      acts.push(act);
      continue;
    }
    // another picture leaves nothing of it
    going = act.pairs ? going.filter((one) => !keys(one).some((key) => keys(act).includes(key))) : [];
    if (act.brief) going.push(act);
    else calm = takeIcon(act.arg)[0];
    const { pairs: _, brief: __, ...rest } = act;
    acts.push(act.verb === "swap" && going.length ? { ...rest, arg: look() } : rest);
    shown = look();
  }
  until(Infinity);
  item.acts = acts;
}
/** Whether a mark asks somebody who is no drawn picture to change like one. {Sam: face 😱} changes a smiley. */
export const changesArt = (action: string): boolean => !!asks(action)?.sure && !takeIcon(action.replace(/^\S+\s+/, ""))[0];
