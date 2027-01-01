// A `board` is a few panels with things in them: memory and disk, a queue, to do and done. This file reads it, and keeps
// track of what is where while the narration moves things about. So a name always means the one that is there at that
// moment, and a later board can go on where this one ended. How it looks is in scenes/board.ts.
import type { Problems } from "./problems.ts";
import { nearest } from "./problems.ts";
import { blank, findItem } from "./script.ts";
import { IDLE, deedOf, takeArrows, takeIcon } from "./loose.ts";
import type { Item, Mark, Scene } from "./types.ts";

/** What {Name: action} can do on a board. */
export const BOARD: Record<string, string> = {
  to: "{Ana: to Memory}", copy: "{Ana: copy to Memory}", set: '{Ana: 400} or {Ana: set "paid"}', strike: "", hide: "", show: "",
  clear: "{Memory: clear} (all that is in it is gone)", off: "{Memory: off}", on: "{Memory: on}",
  glow: "", dim: "", pulse: "", shake: "", swap: "{Ana: swap 🔥}", stamp: '{Disk: stamp "Safe"}',
};
/** Other words for the same. */
const SAME: Record<string, string> = { move: "to", moves: "to", into: "to", add: "show", remove: "hide", delete: "hide", drop: "hide", empty: "clear", wipe: "clear", change: "set", changes: "set", becomes: "set", update: "set", cross: "strike", highlight: "glow", light: "glow" };
/** Only a panel can do the first, only a thing the second. */
const FOR_PANELS = ["clear", "off", "on"];
const FOR_THINGS = ["to", "copy", "strike"];

/** What a board calls the deed that begins with this word, if it knows it. */
const verbOf = (word: string): string | undefined => [word, Object.hasOwn(SAME, word) ? SAME[word] : "", deedOf(word)].find((verb) => Object.hasOwn(BOARD, verb));
export const isBoardDeed = (word: string): boolean => Boolean(verbOf(word));

interface State { /** In which panel each thing is, in the order in which they came. */ where: Map<Item, Item>; text: Map<Item, string>; /** After a swap. */ icon: Map<Item, string>; off: Set<Item>; struck: Set<Item>; gone: Set<Item> }
const states = new WeakMap<Scene, State>();

export const panelsOf = (scene: Scene): Item[] => scene.items.filter((item) => !item.near);
const plain = (text: string) => text.toLowerCase().replace(/^the\s+/, "").trim();
/** "Ana in In review" -> ["Ana", "in review"], if there is a panel of that name, or a single one whose name begins so. */
function apart(text: string, names: string[]): { label: string; panel: string } | undefined {
  const low = text.toLowerCase();
  const panel = names.map(plain).filter((name) => name && (low.endsWith(` in ${name}`) || low.endsWith(` in the ${name}`))).sort((a, b) => b.length - a.length)[0];
  if (panel) return { label: text.slice(0, low.lastIndexOf(" in ", low.length - panel.length - 4)).trim(), panel };
  const [, label, short] = /^(.+)\s+in\s+(\S.*)$/i.exec(text) ?? [];
  const begun = short ? names.map(plain).filter((name) => name.startsWith(plain(short)) && /^[^\p{L}\p{N}]/u.test(name.slice(plain(short).length))) : [];
  return new Set(begun).size === 1 ? { label: label.trim(), panel: begun[0] } : undefined;
}
const among = (items: Item[]) => items.map((x) => x.label).join(", ") || "nothing";

/** Puts a thing into a panel. If it has a value, it takes the place of the one of the same name: a page is written over the
 *  old page. Without values, two of a name are two. */
function put(state: State, item: Item, panel: Item): void {
  const valued = (x: Item) => Boolean(state.text.get(x) ?? x.detail);
  state.where.delete(item);
  const old = [...state.where].find(([x, place]) => place === panel && x.label === item.label && (valued(x) || valued(item)))?.[0];
  if (!old) return void state.where.set(item, panel);
  state.where = new Map([...state.where].map(([x, place]) => [x === old ? item : x, place]));
  state.gone.add(old);
}

/** Finds the panels, puts the things into them, and brings over what the board before had. */
export function readBoard(scene: Scene, earlier: Scene[], problems: Problems): void {
  const last = earlier.findLast((s) => states.has(s));
  const old = last && { ...states.get(last)!, panels: panelsOf(last) };
  const names = [...scene.items, ...(old?.panels ?? [])].map((x) => x.label);
  const split = (item: Item) => apart(item.label, names);
  const things = scene.items.filter((item) => split(item));
  const own = scene.items.filter((item) => !split(item));
  const goesOn = Boolean(scene.opts["..."]) || !own.length;
  const state: State = { where: new Map(), text: new Map(), icon: new Map(), off: new Set(), struck: new Set(), gone: new Set() };
  states.set(scene, state);
  if (goesOn && !old) return problems.error("item", scene.line, "this board has no panels, and there is no board before it to go on from", "add lines such as: - 💾 Disk | slow, but it stays");

  const kept: Item[] = [];
  if (goesOn && old) {
    // as it was at the end, nothing has to be told twice
    const again = new Map<Item, Item>();
    const bring = (was: Item): Item => ({ ...blank(scene.line), icon: old.icon.get(was) ?? was.icon, label: was.label, detail: old.text.get(was) ?? was.detail, was });
    for (const panel of old.panels) {
      const now = bring(panel);
      again.set(panel, now);
      if (old.off.has(panel)) {
        now.acts.push({ verb: "off", arg: "", t: -Infinity, line: scene.line });
        state.off.add(now);
      }
      kept.push(now);
    }
    for (const [thing, panel] of old.where) {
      const now = { ...bring(thing), near: again.get(panel)! };
      if (old.struck.has(thing)) {
        now.acts.push({ verb: "strike", arg: "", t: -Infinity, line: scene.line });
        state.struck.add(now);
      }
      kept.push(now);
      state.where.set(now, now.near);
    }
  }
  const panels = [...kept.filter((x) => !x.near), ...own.filter((x) => !kept.some((y) => !y.near && plain(y.label) === plain(x.label)))];
  // "- Ana: 500 in Disc", and there is no Disc
  const lost = new Map<string, Item[]>();
  for (const line of own) {
    const [, name] = /^.+?:\s.*\s+in\s+(\S.*)$/i.exec(line.label) ?? [];
    if (name) lost.set(name, [...(lost.get(name) ?? []), line]);
  }
  // "- Queue -> Worker: takes it"
  for (const line of own) {
    const [arrow] = takeArrows(line.label.replace(/:.*$/, ""));
    if (arrow && [arrow.from, arrow.to].every((name) => own.some((x) => x !== line && plain(x.label) === plain(name)))) problems.error("item", line.line, `a board has no arrows: "${line.label}"`, "let something move from one to the other, {Thing: to Worker}, or make it a flow");
  }
  const real = panels.filter((x) => ![...lost.values()].flat().includes(x));
  for (const [name, [first, ...more]] of lost) problems.error("item", first.line, `no panel is called "${name}"${more.length ? `, also in line ${more.map(({ line }) => line).join(", ")}` : ""}`, `use ${nearest(name, real.map((x) => x.label)) || "the name of a panel"}, or add "- ${name}"`);
  for (const thing of things) {
    const { label, panel } = split(thing)!;
    const [, name = label, value = thing.detail] = /^(.+?):\s+(.+)$/.exec(label) ?? [];
    if (thing.detail && value !== thing.detail) problems.warn("item", thing.line, `"${thing.detail}" is not shown: a thing has a name and one value`, `write "- ${name}: ${value} in ${panel}", and say the rest`);
    Object.assign(thing, { label: name, detail: value, near: panels.find((x) => plain(x.label) === panel) });
    if (!thing.near) problems.error("item", thing.line, `"${name}" goes into a panel of the board before, and this is a new board`, 'add "- ..." to go on from the one before, or add the panel here');
    else if (!thing.hidden) state.where.set(thing, thing.near);
  }
  scene.items = [...panels.filter((x) => x.was), ...kept.filter((x) => x.near), ...panels.filter((x) => !x.was), ...things];
  if (real.length > 6) problems.warn("dense", scene.line, `${real.length} panels are too many to follow`, "join some, or show them in two scenes");
}

/** What a name means right now: the newest thing of that name that is on the board. "Ana in Disk" is the one there, and never
 *  one in another panel. */
function named(scene: Scene, name: string): Item | { wrong: string; fix: string } {
  const { where } = states.get(scene)!;
  const panels = panelsOf(scene);
  const things = [...[...where.keys()].reverse(), ...scene.items.filter((x) => x.near && !where.has(x))];
  const split = things.some((x) => plain(x.label) === plain(name)) ? undefined : apart(name, panels.map((x) => x.label));
  if (!split) return findItem(scene, name, [...things.filter((x) => where.has(x)), ...panels, ...things.filter((x) => !where.has(x))]) ?? { wrong: "names nothing on this board", fix: `there is: ${among(scene.items)}` };
  const placeOf = (x: Item) => where.get(x) ?? x.near!;
  const found = findItem(scene, split.label, things.filter((x) => plain(placeOf(x).label) === split.panel));
  if (found) return found;
  const elsewhere = findItem(scene, split.label, things);
  const place = panels.find((x) => plain(x.label) === split.panel)!;
  return { wrong: `there is no "${split.label}" in ${place.label} at this point`, fix: elsewhere ? `${elsewhere.label} is in ${placeOf(elsewhere).label}` : `in ${place.label}: ${among(things.filter((x) => placeOf(x) === place))}` };
}

/** What a mark on a board does: an item with its action for the timeline, or what is wrong with it. */
/** `changed` gives a drawn picture after {Ana: face sad} or {Ana: art hat=cap}. */
export function actOn(scene: Scene, name: string, action: string, line: number, changed: (icon: string) => Pick<Mark, "arg" | "pairs" | "brief"> | undefined = () => undefined): { item: Item; verb: string; arg: string } & Pick<Mark, "pairs" | "brief"> | { wrong: string; fix: string } {
  const state = states.get(scene)!;
  const panels = panelsOf(scene);
  const item = named(scene, name);
  if ("wrong" in item) return item;
  let [, verb = "", arg = ""] = /^([a-z]+)\b\s*(.*)$/is.exec(action.trim()) ?? [];
  const drawn = changed(state.icon.get(item) ?? item.icon);
  if (drawn) [verb, arg] = ["swap", drawn.arg];
  // {Ana: 400} reads like the line that put her there
  if (!verb && action) [verb, arg] = ["set", action.trim()];
  verb = verbOf(verb.toLowerCase()) ?? verb.toLowerCase();
  if (verb === "set") arg = arg.replace(/^to\s+/i, "");
  arg = arg.trim().replace(/^["'“](.*)["'”]$/s, "$1");
  if (verb && !Object.hasOwn(BOARD, verb)) return { wrong: `no action "${verb}" on a board`, fix: `actions: ${Object.keys(BOARD).join(" ")}; a new value: {${item.label}: set "${action.trim()}"}` };
  const panel = !item.near;
  if (panel && FOR_THINGS.includes(verb)) return { wrong: `"${item.label}" is a panel and stays where it is`, fix: `panels take: ${Object.keys(BOARD).filter((x) => !FOR_THINGS.includes(x)).join(" ")}` };
  if (!panel && FOR_PANELS.includes(verb)) return { wrong: `only a panel can go ${verb}, and "${item.label}" is a thing in one`, fix: `write {${item.label}: hide} or {${item.label}: dim}, or name one of: ${among(panels)}` };

  if (verb === "to" || verb === "copy") {
    const target = findItem(scene, arg.replace(/^(?:in)?to\s+/i, ""), panels);
    if (!target) return { wrong: `no panel is called "${arg}"`, fix: `panels: ${among(panels)}` };
    if (verb === "copy") {
      const copy: Item = { ...blank(line), icon: state.icon.get(item) ?? item.icon, label: item.label, detail: state.text.get(item) ?? item.detail, near: target, copy: item };
      scene.items.push(copy);
      put(state, copy, target);
      return { item: copy, verb: "cue", arg: "" };
    }
    put(state, item, target);
    return { item, verb, arg: target.label };
  }
  if (verb === "swap" && !takeIcon(arg)[0]) return { wrong: `"${arg}" is no picture`, fix: `like {${item.label}: swap 🔥}` };
  // {Ana: hide Ben}
  if (arg && !BOARD[verb] && !IDLE.test(arg)) return { wrong: `"${verb}" takes nothing after it, so "${arg}" does not count`, fix: `{${item.label}: ${verb}} is for "${item.label}" itself; write a mark for each thing` };
  const back = state.gone.has(item);
  if (!verb || verb === "show") {
    if (!panel) state.where.set(item, state.where.get(item) ?? item.near!);
    state.gone.delete(item);
    // what is there already cannot appear, so naming it draws the eye to it
    return { item, verb: back ? "again" : item.was || item.copy ? "pulse" : "cue", arg: "" };
  }
  if (verb === "hide") {
    state.where.delete(item);
    state.gone.add(item);
  } else if (verb === "clear") for (const [thing, place] of [...state.where]) if (place === item) {
    state.where.delete(thing);
    state.gone.add(thing);
  }
  // a wave is over when the next thing happens
  if (verb === "swap" && !drawn?.brief) state.icon.set(item, arg);
  if (verb === "set") state.text.set(item, arg);
  if (verb === "strike") state.struck.add(item);
  if (verb === "off") state.off.add(item);
  if (verb === "on") state.off.delete(item);
  return { item, verb, arg, pairs: drawn?.pairs, brief: drawn?.brief };
}
