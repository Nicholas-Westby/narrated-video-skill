// What a film settles before anything else: its one idea, a format, and its home, the drawn scene that it keeps coming back to: `home: kitchen.svg`
// at the top, and "## home: Title" wherever the film is there. The first visit says what is in it. Every later one goes on as the last one was
// left, so nothing is listed twice, and whoever has moved stays moved.
import { airOf, huesOf } from "./cinema.ts";
import { says } from "./match.ts";
import type { Problems } from "./problems.ts";
import { apart } from "./problems.ts";
import { FORMATS, formatOf } from "./styles.ts";
import type { Item, Scene, Video } from "./types.ts";

/** The kinds of scene that something can be left in. */
export const HOMES = ["drawing", "stage", "board", "flow", "atlas", "shot", "custom"];
/** Those whose things are still there the next time. A board has a way of its own to go on, and what is marked on a screenshot is marked once. */
const KEEPS = /^(?:stage|flow|atlas|drawing)$/;
/** Options that belong to the place, and not to one visit. */
const STAYS = ["bg", "layout", "file", "module", "image", "world", "view", "show"];
/** How long before a visit each deed of the last ones is taken to have been: long enough for any of them to be over, and always the same, so that
 *  a scene is not drawn anew because one before it has become longer. */
const AGO = 9;

export interface Place { kind: string; opts: Record<string, string> }
/** What `home:` means. */
export function homeOf(text: string): Place | undefined {
  const name = text.trim();
  if (/\.svg$/i.test(name)) return { kind: "drawing", opts: { file: name } };
  if (/\.[cm]?ts(?:#\w+)?$/i.test(name)) return { kind: "custom", opts: { module: name } };
  if (/\.(?:png|jpe?g|webp)$/i.test(name)) return { kind: "shot", opts: { image: name } };
  const kind = name.toLowerCase();
  return HOMES.includes(kind) ? { kind, opts: {} } : undefined;
}
/** The same where the top says nothing: from the lines below the first heading. */
export function homeIn(lines: string[]): Place {
  const next = lines.findIndex((line) => /^##\s/.test(line.trim()));
  const own = lines.slice(0, next < 0 ? undefined : next).map((line) => line.trim());
  const named = own.map((line) => /^(?:file|module|image)\s*:\s*(\S+)$/.exec(line)?.[1]).find((name) => name && homeOf(name));
  return named ? homeOf(named)! : { kind: own.some((line) => /^(?:`{3,}|~{3,})\s*(?:svg|xml|html)\b/i.test(line)) ? "drawing" : "stage", opts: {} };
}

/** The visit before this one. */
export const visitBefore = (scene: Scene, all: Scene[]): Scene | undefined => (scene.home ? all.slice(0, scene.index).findLast(({ home }) => home) : undefined);

/** The number of the scene that decides how a place looks: for a home, its first visit. */
export const placeOf = (scene: Scene, all: Scene[]): number => (scene.home ? all.findIndex(({ home }) => home) : scene.index);

/** Begins another visit: the place is the same, whatever its lines add. */
export function comeBack(scene: Scene, last: Scene): void {
  scene.title ||= last.title;
  for (const name of STAYS) if (last.opts[name] !== undefined) scene.opts[name] ??= last.opts[name];
  if (scene.kind === "board") scene.opts["..."] = "on";
}

/** Puts what was there into another visit, once all is known about the one before. */
export function settleBack(scene: Scene, last: Scene, problems: Problems): void {
  if (!KEEPS.test(scene.kind)) return;
  const drawn = scene.kind === "drawing";
  const nameOf = (item: Item) => (drawn ? item.target! : item.label);
  const same = (line: Item, old: Item) => (drawn ? line.target === old.target : !line.verb && !old.from && Boolean(line.label) && line.label.toLowerCase() === old.label.toLowerCase() && (!line.icon || line.icon === old.icon));
  const known = new Map<Item, Item>(last.items.map((was) => {
    const { near, from, to, line } = was;
    return [was, { ...was, was, near, from, to, line, acts: [], heard: NaN, marked: false, said: "", also: was.also?.slice(), behind: undefined, deed: undefined }];
  }));
  for (const item of known.values()) for (const other of ["near", "from", "to"] as const) if (item[other]) item[other] = known.get(item[other]!);
  const added: Item[] = [];
  for (const line of scene.items) {
    const old = [...known.values()].find((one) => same(line, one));
    if (!old) added.push(line);
    // a part of a drawing that gets its name now
    else if (drawn && line.verb === "name" && (old.verb !== "name" || old.label !== line.label)) Object.assign(old, { ...line, was: old.was });
    else if (!drawn || line.verb === "name") {
      const moves = scene.kind === "stage" ? `; {${nameOf(line)}: to ${line.at ? line.at.filter(Number.isFinite).join(",") : "60"}} moves it` : "";
      problems.warn("home", line.line, `"${nameOf(line)}" is there already: home goes on as it was left`, `leave this line out${moves}`);
    }
  }
  scene.items = [...known.values(), ...added];
}

/** Whether something waits for its first {Name: show}, in all visits so far. */
const waits = (item: Item): boolean => item.hidden && !item.marked && !item.acts.length && (!item.was || waits(item.was));
/** Whether something was there when the last visit ended, or had been there and left. */
export const isBack = (scene: Scene, item: Item): boolean => Boolean(scene.home && item.was && KEEPS.test(scene.kind) && !waits(item.was) && !isRenamed(item));
/** A part of a drawing whose name is new in this visit. */
const isRenamed = ({ verb, label, was }: Item): boolean => verb === "name" && (was!.verb !== "name" || was!.label !== label);
/** Whether another scene shows what this one only hides: a later visit, or one with the same drawing. */
export const comesElsewhere = (item: Item, scene: Scene, all: Scene[]): boolean => all.some(({ index, home, items, opts }) => (index > scene.index && home && items.some((one) => {
  for (let old = one.was; old; old = old.was) if (old === item) return !waits(one);
  return false;
})) || (index !== scene.index && item.verb === "part" && Boolean(opts.file) && opts.file === scene.opts.file && items.some((one) => one.target === item.target && !waits(one))));

/** Puts all that has happened there into a visit, in the order in which it did, and long over. The times of the visits before are known. */
export function resume(scene: Scene, all: Scene[]): void {
  const last = visitBefore(scene, all);
  if (!last) return;
  // it is still night, and it still rains, unless the script says something else
  const again = (items: Item[]) => items.flatMap((old) => scene.items.find(({ was }) => was === old) ?? []);
  const { light, weather } = airOf(last, true);
  const { stays } = huesOf(last);
  if (light && !scene.light) scene.light = { ...light, on: again(light.on), lamps: again(light.lamps) };
  if (weather !== "off" && !scene.opts.weather) scene.weather = weather;
  if (stays !== "off" && !scene.opts.grade) scene.grade = stays;
  const phase = last.phases?.at(-1);
  if (phase && scene.opts.bg === last.opts.bg) (scene.phases ??= []).unshift({ ...phase, t: scene.start - AGO, long: 0 });
  if (!KEEPS.test(scene.kind)) return;
  const past = scene.items.flatMap((item) => (item.was ? item.was.acts.map((act) => ({ item, act })) : [])).sort((a, b) => a.act.t - b.act.t);
  const first = scene.start - AGO * (past.length + 2);
  const then = (n: number) => first + AGO * (n + 1);
  for (const item of scene.items) {
    if (!item.was) continue;
    if (isBack(scene, item) && Number.isFinite(item.was.cue)) item.cue = first;
    const before = past.flatMap(({ item: whose, act }, n) => (whose === item ? [{ ...act, t: then(n), ...(act.long && { long: Math.min(act.long, AGO) }) }] : []));
    // a part that was there from the start is there, whatever brings it in once more
    if (scene.kind === "drawing" && !before.some(({ verb }) => /^(?:show|draw|comes|hide|becomes)$/.test(verb)) && item.acts.some(({ verb }) => /^(?:show|draw|comes)$/.test(verb)) && !waits(item.was)) before.unshift({ verb: "show", arg: "", t: first, line: item.line });
    item.acts = [...before, ...item.acts];
  }
  // the view comes from what was looked at last, there or on the way out, and sees all of it again
  const into = /^zoom\s+(.+)$/i.exec(all[last.index + 1]?.opts.enter ?? "")?.[1].toLowerCase();
  const target = (into && scene.items.find(({ label, target }) => [label, target].some((name) => name?.toLowerCase() === into))) || (last.camera.at(-1)?.item && scene.items.find(({ was }) => was === last.camera.at(-1)!.item));
  if (scene.kind === "drawing" && target) scene.camera.unshift({ item: target, t: first }, ...(scene.camera.some(({ t }) => t < scene.start + 1) ? [] : [{ item: null, t: scene.start + 0.3 }]));
}

/** A film this long needs an idea, */
const LONG = 45;
/** nobody remembers a longer one than this, */
const IDEA = 22;
/** and a home that is not seen for this long is forgotten. */
const AWAY = 45;
/** What may come after the last visit: a closing word. */
const CLOSING = 14;

/** What a film has not settled, or not kept to. */
export function lintSettled({ settings, scenes }: Video, duration: number, leeway: number, problems: Problems): void {
  const { idea, format, home } = settings;
  const none = /^(?:none|no)$/i.test(home);
  const visits = scenes.filter((scene) => scene.home);
  // photos and recordings follow what they show
  const shows = scenes.filter(({ kind }) => /^(?:photos|clip|day)$/.test(kind)).length > scenes.length / 3;
  const missing = [idea ? "" : "idea:", format ? "" : "format:", home || visits.length ? "" : "home:"].filter(Boolean);
  if (missing.length && duration > LONG * leeway && scenes.length > 3 && !shows) {
    const what: Record<string, string> = { "idea:": "idea: the one sentence that stays", "format:": `format: ${Object.keys(FORMATS).slice(0, 4).join(", ")}, or your own`, "home:": "home: the drawn scene that it keeps coming back to (nv help home), or none" };
    problems.warn("idea", 1, `the top does not say what the film settles first: ${missing.join(", ").replace(/, ([^,]*)$/, " and $1")}`, missing.map((name) => what[name]).join("; "));
  }
  if (idea) {
    const count = idea.split(/\s+/).length;
    const sentences = idea.split(/[.!?]+["”’)]*(?:\s+|$)/).filter(Boolean).length;
    if (sentences > 1 || count > IDEA) problems.warn("idea", 1, `the idea is ${sentences > 1 ? `${sentences} sentences` : `${count} words long`}`, "one sentence that a viewer could say to a friend tomorrow; what does not serve it goes");
    else if (settings.voice !== "none" || settings.captions !== "off") if (!scenes.some(({ prose }) => says(prose.join(" "), idea, 0.55))) problems.warn("idea", 1, `nobody says the idea of the film: "${idea}"`, "say it once in plain words, best in the last visit to the home");
  }
  const meant = Object.keys(FORMATS).find((name) => name !== format.toLowerCase() && name[0] === format[0]?.toLowerCase() && apart(name, format.toLowerCase()) < 3);
  if (meant && !formatOf(format)) problems.warn("idea", 1, `there is no format "${format}"`, `${meant}, or say in a few words what yours is`);
  if (none || (!home && !visits.length)) return;
  const [first] = visits;
  if (!first) return problems.warn("home", 1, `the film never shows its home, ${home}`, "## home: Title   where it begins, and wherever it comes back");
  if (duration < LONG * leeway && visits.length < 2) return;
  if (visits.length < 2) return problems.warn("home", first.line, "the film never comes back to its home", "## home: Title   after a detour, and at the end: it goes on as it was left (nv help home)");
  const last = visits.at(-1)!;
  if (scenes.length - 1 - last.index > 1 || duration - last.end > CLOSING * leeway) problems.warn("home", scenes[last.index + 1].line, "the film ends far from its home", "end with ## home: Title, where the idea can be seen; a short title may follow");
  else {
    const gone = visits.slice(1).map((visit, n) => ({ from: visits[n], long: visit.start - visits[n].end })).reduce((a, b) => (b.long > a.long ? b : a));
    if (gone.long > AWAY * leeway) problems.warn("home", scenes[gone.from.index + 1].line, `the film is away from its home for ${Math.round(gone.long)} s`, "come back in between, if only for a sentence, or cut the detour");
  }
}
