// A drawing in the script: an SVG whose named parts are what the narration can speak of and move. This is what stands between the two: which
// parts there are, what a mark can ask of them, and what is wrong with either.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { takeIcon } from "./loose.ts";
import { absent } from "./paths.ts";
import { type Problems, nearest } from "./problems.ts";
import { type Drawing, type Part, type Slip, TONES, boxOf, readSvg, wrongColor } from "./svg.ts";
import type { Item, Scene } from "./types.ts";

/** What {part: verb} can do to a part of a drawing, and how it is written if there is more to say. */
export const DEEDS: Record<string, string> = {
  show: "", hide: "", draw: "", to: "{drop: to tank} or {drop: to 400,300}", by: "{lid: by 0,-80}", along: "{drop: along pipe}", turn: "{door: turn 90}", spin: "", flow: "{pipe: flow} or {pipe: flow back}", stop: "",
  level: "{water: level 60%}", color: "{wire: color bad}", becomes: "{closed: becomes open}", say: '{pump: say "Too cold."}', glow: "", dim: "", pulse: "", shake: "", hop: "", grow: "{sun: grow 1.5}", shrink: "{sun: shrink 0.5}",
};
/** Other words for the same. */
const SAME: Record<string, string> = {
  appear: "show", appears: "show", enter: "show", fadein: "show", in: "show", disappear: "hide", vanish: "hide", vanishes: "hide", leave: "hide", out: "hide", remove: "hide", draws: "draw", sketch: "draw", trace: "draw",
  move: "to", moves: "to", go: "to", goes: "to", shift: "by", lift: "by", follow: "along", follows: "along", travel: "along", rotate: "turn", rotates: "turn", tilt: "turn", turns: "turn", spins: "spin", run: "flow", runs: "flow", flows: "flow", stream: "flow",
  halt: "stop", rest: "stop", still: "stop", fill: "level", fills: "level", full: "level", rise: "level", rises: "level", sink: "level", empty: "level", colour: "color", tint: "color", paint: "color", red: "color", green: "color", swap: "becomes", become: "becomes", morph: "becomes",
  says: "say", light: "glow", lights: "glow", highlight: "glow", shine: "glow", fade: "dim", bounce: "hop", jump: "hop", jumps: "hop", wobble: "shake", shakes: "shake", beat: "pulse", grows: "grow", scale: "grow", shrinks: "shrink",
};
/** "heat-pump" and "heatPump" as they are said. */
export const wordsOf = (id: string): string => id.replace(/([\p{Ll}\d])(\p{Lu})/gu, "$1 $2").replace(/[-_.:]+/g, " ").trim().toLowerCase();

/** Reads the drawing of a scene, and makes an item of each part with a name. */
export function readDrawing(scene: Scene, dir: string, problems: Problems, last?: Scene): void {
  const { file } = scene.opts;
  const slips: Slip[] = [];
  if (last && (scene.code.lines.length || file !== last.opts.file)) return problems.error("drawing", scene.code.line ?? scene.line, "the home of a film is one drawing, and this is another one", "change what is there with marks, such as {part: show}, or show the other one in a scene of its own: ## drawing: Title");
  if (last && !last.drawing) return;
  if (file && !existsSync(resolve(dir, file))) return problems.error("file", scene.line, absent(dir, file), "an .svg file beside the script, or the drawing itself between ```svg and ```");
  if (!file && !last && !scene.code.lines.length) return problems.error("drawing", scene.line, "a drawing scene without its drawing", 'put it between ```svg and ```: <svg viewBox="0 0 1600 800"> ... </svg>, or write file: kitchen.svg');
  if (last) scene.code = last.code;
  const drawing = last ? last.drawing : file ? readSvg(readFileSync(resolve(dir, file), "utf8"), 1, slips) : readSvg(scene.code.lines.join("\n"), (scene.code.line ?? scene.line) + 1, slips);
  for (const { line, what, fix } of slips) problems.error("drawing", file ? scene.line : line, file ? `${file}:${line}: ${what}` : what, fix);
  if (!drawing) return;
  scene.drawing = drawing;
  const ids = [...drawing.named.keys()];
  /** The part that somebody means by a name. */
  const called = (name: string) => ids.find((id) => id === name) ?? ids.find((id) => wordsOf(id) === wordsOf(name)) ?? ids.find((id) => wordsOf(id) === name.trim().toLowerCase().replace(/^the /, ""));
  for (const item of scene.items) {
    const id = called(item.target!);
    if (!id) problems.error("item", item.line, `the drawing has no part "${item.target}"`, `its parts: ${ids.join(", ") || "none: give what you speak of an id"}`);
    else {
      [item.target, item.label] = [id, item.label || wordsOf(id)];
      if (!boxOf(drawing.named.get(id)!, () => 1)) problems.error("item", item.line, `there is nothing to see in "${id}", so its name would stand beside nothing`, "draw something in it, or name another part");
    }
  }
  const missing = (part: Part): Part[] => [...(part.kind === "image" ? [part] : []), ...part.parts.flatMap(missing)];
  for (const { file: picture, line } of last ? [] : missing(drawing.root)) if (picture && !existsSync(resolve(dir, picture))) problems.error("file", file ? scene.line : line, `${file ? `${file}:${line}: ` : ""}${absent(dir, picture)}`);
  // what no line speaks of can still be named by a mark, and lights up when it is said
  for (const id of ids) if (!scene.items.some(({ target }) => target === id)) {
    scene.items.push({ line: scene.line, icon: "", label: wordsOf(id), detail: "", size: 1, count: 1, hidden: false, nth: -1, cue: 0, said: "", heard: NaN, marked: false, acts: [], verb: "part", target: id });
  }
}

/** The lines of a part: what something can move along. */
export const tracksOf = (part: Part): Part[] => (part.kind === "shape" ? [part] : part.parts.flatMap(tracksOf));

/** What a mark asks of a part, or what is wrong with it. */
export function askPart(scene: Scene, item: Item, action: string, find: (name: string) => Item | undefined): { verb: string; arg: string } | { wrong: string; fix: string } {
  const [, first = "", rest = ""] = /^([\p{L}-]+)\s*(.*)$/su.exec(action.trim()) ?? [];
  const word = first.toLowerCase();
  const verb = Object.hasOwn(DEEDS, word) ? word : SAME[word] ?? "";
  let arg = rest.trim();
  const like = (what: string) => ({ wrong: what, fix: `like ${DEEDS[verb] || `{${item.target}: ${verb}}`}` });
  if (!verb) return { wrong: `no action "${first || action}"`, fix: `actions: ${nearest(word, Object.keys(DEEDS)) || Object.keys(DEEDS).join(" ")}` };
  const parts = () => `its parts: ${scene.items.flatMap(({ target }) => target ?? []).join(", ")}`;
  if (word === "red" || word === "green") arg = word === "red" ? "bad" : "good";
  if (word === "empty") arg = "0";
  if (verb === "to" || verb === "by") {
    arg = arg.replace(/^(?:to|by)\s+/i, "");
    const by = verb === "by" || /^by\b/i.test(rest);
    const [, x, y] = /^([+-]?[\d.]+)\s*[, ]\s*([+-]?[\d.]+)$/.exec(arg) ?? [];
    if (x !== undefined) return { verb: by ? "by" : "to", arg: `${+x},${+y}` };
    if (by) return like(`"${arg}" is not how far across and down, in units of the drawing`);
    const other = find(arg);
    return other && other !== item ? { verb, arg: other.target! } : { wrong: `"${arg}" is neither a part nor a point like 400,300`, fix: parts() };
  }
  if (verb === "along" || verb === "becomes") {
    const back = verb === "along" && /\s+back(?:wards)?$/i.test(arg);
    const [, name, long] = /^(.*?)(?:\s+(?:in\s+)?([\d.]+)\s*s?)?$/.exec(arg.replace(/\s+back(?:wards)?$/i, "").replace(/^(?:into|to|the)\s+/i, ""))!;
    const other = find(name) ?? (long ? find(`${name} ${long}`) : undefined);
    if (!other || other === item) return { wrong: `"${name}" is no other part`, fix: parts() };
    if (verb === "along" && !tracksOf(scene.drawing!.named.get(other.target!)!).length) return { wrong: `"${other.target}" has no line to follow`, fix: "name a path or a line" };
    return { verb, arg: verb === "becomes" ? other.target! : [other.target, long && find(name) ? long : "", back ? "back" : ""].filter(Boolean).join("|") };
  }
  if (verb === "turn" || verb === "level") {
    const [, amount, unit] = /^(?:to\s+|by\s+)?([+-]?[\d.]+)\s*(%|°|deg(?:rees)?)?$/i.exec(arg) ?? [];
    if (verb === "level" && (word === "full" || (!arg && word === "fill"))) return { verb, arg: "1" };
    if (amount === undefined || (verb === "level" && !(+amount >= 0 && +amount <= 100))) return like(verb === "turn" ? "by how many degrees?" : "how full, from 0% to 100%?");
    return { verb, arg: String(verb === "level" && (unit || +amount > 1) ? +amount / 100 : +amount) };
  }
  if (verb === "color") {
    arg = arg.replace(/^to\s+/i, "");
    const wrong = arg && wrongColor(arg);
    return !arg ? like(`which colour? ${TONES.slice(0, 11).join(" ")}, or any other`) : wrong ? { wrong: `nobody knows the colour "${arg}"`, fix: wrong } : { verb, arg };
  }
  if (verb === "say") return arg ? { verb, arg: arg.replace(/^["“](.*)["”]$/s, "$1") } : like("what does it say?");
  if (verb === "flow") return { verb, arg: /^(?:back|backwards|reverse)/i.test(arg) ? "back" : "" };
  if ((verb === "grow" || verb === "shrink") && arg) {
    const share = Number(/^(?:to\s+)?x?([\d.]+)x?$/i.exec(arg)?.[1]);
    return share > 0 && share <= 20 ? { verb, arg: String(share) } : like("how large?");
  }
  // {fan: hide coil} would hide the fan
  const other = arg && !/^(?:in|out|up|now|again|on|softly|slowly|quickly)$/i.test(arg) ? find(arg) : undefined;
  if (other && other !== item) return { wrong: `"${verb}" takes no other part`, fix: `{${other.target}: ${verb}}` };
  return { verb, arg: "" };
}

/** A "- " line of a drawing: "fan | Fan", "fan at left | Fan | blows air in", "pipe: draw | Pipe". */
export function takePart(parts: string[]): { target: string; side: string; deed: string; label: string; detail: string } {
  const [, name, deed = ""] = /^(.+?)(?:\s*:\s+(\S.*))?$/s.exec(parts[0])!;
  const [, front, side = ""] = /^(.*?)(?:\s+(?:(?:at|on|to)\s+(?:the\s+)?)?(left|right|above|below|inside|top|bottom))?$/i.exec(takeIcon(name)[1] || name)!;
  const word = side.toLowerCase();
  return { target: front.trim(), side: word === "top" ? "above" : word === "bottom" ? "below" : word, deed, label: parts[1] ?? "", detail: parts[2] ?? "" };
}

/** Whether a part waits for a mark that brings it in, and the first of those. */
export const comesAt = (item: Item): number | undefined => {
  const first = item.acts.find(({ verb }) => /^(?:show|draw|hide)$/.test(verb));
  return first && first.verb !== "hide" ? first.t : undefined;
};
/** The drawing as the script has it. */
export type { Drawing };
