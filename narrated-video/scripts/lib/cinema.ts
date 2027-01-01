// How a film is shot: `camera: push`, `light: night, lamp Window`, `weather: rain`, `grade: noir` and `enter: wipe left` under the title of a
// scene, and {focus Cook}, {shake}, {night} or {rain} at a word. Here these are read; camera.ts, air.ts and cuts.ts do what they say.
import { readCamera, suits, wayOf } from "./camera.ts";
import type { Problems } from "./problems.ts";
import { slipIn } from "./later.ts";
import { finds, listed } from "./loose.ts";
import { writtenBy } from "./tv.ts";
import type { Direction, Item, Light, Overlay, Scene, Turn } from "./types.ts";

type Wrong = { wrong: string; fix: string };
type Words = [RegExp, string][];
const isWrong = (x: unknown): x is Wrong => typeof x === "object" && x !== null && "wrong" in x;
const meant = (words: Words, text: string) => words.find(([test]) => test.test(text.trim().toLowerCase()))?.[1];

const TONES: Words = [
  [/^(?:dawn|sunrise|(?:early )?morning|daybreak)$/, "dawn"], [/^(?:day(?:light|time)?|noon|midday|bright|sun(?:ny|light|shine)?|on|full|lights on)$/, "day"],
  [/^(?:dusk|sunset|evening|twilight|golden(?: hour)?)$/, "dusk"], [/^(?:night(?:time|fall)?|midnight|moon(?:light)?)$/, "night"], [/^(?:dark(?:ness)?|black(?:out)?|off|lights (?:off|out)|theatre|theater)$/, "dark"],
];
const WEATHERS: Words = [
  [/^(?:off|none|no|clear|stops?|over|nothing)$/, "off"], [/^(?:rain(?:s|y|ing|fall)?|drizzle|showers?)$/, "rain"], [/^(?:(?:thunder|rain) ?(?:storm)?s?|storm(?:y|s)?|lightning)$/, "storm"], [/^(?:snow(?:s|y|ing|fall|flakes)?|blizzard)$/, "snow"],
  [/^(?:fog(?:gy)?|mist(?:y)?|haze|smoke|steam)$/, "fog"], [/^(?:dust(?:y)?|motes)$/, "dust"], [/^(?:leaves|leaf|autumn|fall)$/, "leaves"], [/^(?:sparks?|embers?|fire)$/, "sparks"], [/^(?:stars?|starry)$/, "stars"], [/^(?:bubbles?|underwater)$/, "bubbles"], [/^(?:confetti|party)$/, "confetti"],
];
const GRADES: Words = [
  [/^(?:off|none|no|normal|plain)$/, "off"], [/^(?:warm|golden|orange)$/, "warm"], [/^(?:cold|cool|blue|icy)$/, "cold"], [/^(?:noir|black (?:and|&) white|b ?& ?w|bw|mono(?:chrome)?|gr[ae]y(?:scale)?)$/, "noir"],
  [/^(?:faded|sepia|old|vintage|memory|past|flashback|film)$/, "faded"], [/^(?:dream(?:y|s)?|soft|glow)$/, "dream"], [/^(?:glam(?:our|or)?(?:ous)?|beauty(?: filter)?|star|soap(?: opera)?)$/, "glamour"],
];
const list = (words: Words) => words.map(([, word]) => word).filter((word, i, all) => word !== "off" && all.indexOf(word) === i).join(", ");
const LIGHT = `${list(TONES)}; also: on Cook (a beam of light), night, lamp Window (what gives light)`;

/** `light: night, on Cook, lamp Candle`, with the names as they are written. */
export function readLight(text: string): { tone: Light["tone"]; on: string[]; lamps: string[] } | Wrong {
  const light = { tone: "" as Light["tone"], on: [] as string[], lamps: [] as string[] };
  for (const part of listed(text, /\s*(?:,|\+|\bwith\b)\s*/i)) {
    const [, lamp] = /^(?:an?\s+|the\s+)?(?:lamp|glow|lit by|light from)\s+(?:(?:at|on|in|of|from)\s+)?(?:the\s+)?(.+)$/i.exec(part) ?? [];
    const [, whom] = /^(?:(?:an?\s+|the\s+)?(?:spot(?:light)?|beam|light)\s+)?on\s+(?:the\s+)?(.+)$/i.exec(part) ?? /^spot(?:light)?\s+(?:the\s+)?(.+)$/i.exec(part) ?? [];
    const tone = meant(TONES, part.replace(/^(?:at|in|by)\s+(?:the\s+)?/i, "")) as Light["tone"] | undefined;
    if (tone) light.tone = tone;
    else if (lamp) light.lamps.push(lamp);
    else if (whom) light.on.push(whom);
    else return { wrong: `light: ${part}?`, fix: LIGHT };
  }
  // a beam and a lamp are only seen where it is dark
  light.tone ||= light.on.length ? "dark" : light.lamps.length ? "night" : "day";
  return light;
}
const OVERLAYS: Words = [
  [/^(?:off|none|no|nothing)$/, "off"], [/^(?:rec(?:ord(?:ing)?)?|cam(?:corder|era)?|video camera|handheld|found footage)$/, "rec"], [/^(?:cctv|(?:security|surveillance)(?: cam(?:era)?)?|cam \d+)$/, "cctv"],
  [/^(?:vhs|(?:video ?)?tape|home (?:video|movie)|video cassette|vcr)$/, "vhs"], [/^(?:night ?-?vision|infra-?red|night camera)$/, "nightvision"], [/^(?:view ?finder|photo(?: camera)?|still camera|dslr)$/, "viewfinder"],
  [/^(?:binoculars?|field glasses)$/, "binoculars"], [/^(?:telescope|spy ?glass|scope)$/, "telescope"], [/^key ?hole$/, "keyhole"], [/^(?:live|on air|(?:live )?broadcast|news)$/, "live"],
];
/** `overlay: cctv | Back door, 2:14`. */
export function readOverlay(said: string): Overlay | Wrong {
  const [name, ...rest] = said.split(/\s*\|\s*/);
  const what = meant(OVERLAYS, name.replace(/^(?:an?|the|through(?: an?| the)?)\s+/i, ""));
  const text = rest.join(" ").trim();
  return what ? { what, ...(text && { text }) } : { wrong: `overlay: ${name}?`, fix: `${list(OVERLAYS).replace("nightvision", "night vision")}; some take words: cctv | Back door, 2:14; or off` };
}
export const readWeather = (text: string): string | Wrong => meant(WEATHERS, text) ?? { wrong: `weather: ${text}?`, fix: `${list(WEATHERS)}; or off` };
export const readGrade = (text: string): string | Wrong => meant(GRADES, text) ?? { wrong: `grade: ${text}?`, fix: `${list(GRADES)}; or none` };

const CHANGES: Words = [
  [/^(?:hard )?cut$/, "cut"], [/^(?:dissolve|cross ?-?(?:fade|dissolve)|fade)$/, "dissolve"], [/^(?:black|fade (?:to|through|from|in from) black|blackout)$/, "black"], [/^(?:wipe|swipe)$/, "wipe"], [/^(?:slide|push|cover)$/, "slide"],
  [/^(?:iris(?: in| out)?|circle|spotlight)$/, "iris"], [/^(?:whip(?: ?pan)?|swish(?: ?pan)?|swoosh)$/, "whip"],
  [/^star(?: ?wipe)?$/, "star"], [/^(?:clock(?: ?wipe)?|clock hand|sweep)$/, "clock"], [/^(?:ripples?|wav(?:e|es|y)|shimmer|flash ?back|dream(?: sequence)?|memory|remember)$/, "ripple"], [/^(?:static|zap(?:ping)?|channel(?: change)?|glitch|noise|interference)$/, "static"],
];
/** `enter: wipe left`: how a scene takes the place of the one before it. */
export function readEnter(text: string): { way: Turn["way"]; side?: Turn["side"]; on?: string } | Wrong {
  const said = text.trim();
  const [, into] = /^zoom\s+(?:in(?:to)?\s+|on\s+|to\s+)?(?:the\s+)?(.+)$/i.exec(said) ?? [];
  if (into) return { way: "zoom", on: into };
  const [, how, side, on] = /^(.*?)(?:\s+(?:(?:to\s+(?:the\s+)?)?(left|right|up|down)|(?:on|at|around|from)\s+(?:the\s+)?(.+)))?$/i.exec(said)!;
  const way = meant(CHANGES, how) as Turn["way"] | undefined;
  if (!way || (on && !/^(?:iris|star)$/.test(way))) return { wrong: `enter: ${text}?`, fix: `${list(CHANGES)}, or zoom Cook (into something of the scene before); wipe, slide and whip also take left, right, up or down, and iris or star on Cook opens there` };
  if (on) return { way, on };
  // the edge of a wipe goes to the right, as one reads, and a camera that is thrown to the right sees everything go to the left
  return /^(?:wipe|slide|whip)$/.test(way) ? { way, side: (side?.toLowerCase() ?? (way === "wipe" ? "right" : "left")) as Turn["side"] } : { way };
}

type Find = (scene: Scene, name: string) => Item | undefined;
/** The names that something can have here. */
export const namesIn = ({ items }: Scene): string => [...new Set(items.map(({ label, target, art, icon }) => label || target || art || icon).filter(Boolean))].slice(0, 8).join(", ") || "none here";

/** What is lit, by name. */
function lightFor(scene: Scene, read: Exclude<ReturnType<typeof readLight>, Wrong>, find: Find): Light | Wrong {
  const missing: string[] = [];
  // "on Cook and Guest" are two, unless somebody is called so
  const found = (names: string[]) => names.flatMap((name) => (find(scene, name) ? [name] : listed(name))).flatMap((name) => find(scene, name) ?? (missing.push(name), []));
  const [on, lamps] = [found(read.on), found(read.lamps)];
  return missing.length ? { wrong: `nothing is called "${missing[0]}"`, fix: `items here: ${namesIn(scene)}` } : { tone: read.tone, on, lamps };
}

/** What a mark asks of those who film, if it does: {focus Cook}, {shake}, {light: night} or {night}, {weather: rain} or {rain}. */
export function readDirection(scene: Scene, mark: string, find: Find): Omit<Direction, "t"> | Wrong | undefined {
  const [, whom] = finds(/^(?:rack\s+)?focus\b\s*:?\s*(?:on\s+(?:the\s+)?|the\s+)?(.*)$/i, mark);
  if (whom !== undefined) {
    if (/^(?:off|out|none|all|everything|everybody|end)?$/i.test(whom)) return { verb: "focus", items: [] };
    const whole = find(scene, whom);
    const items = whole ? [whole] : listed(whom).map((name) => find(scene, name));
    return items.includes(undefined) || !items.length ? { wrong: `nothing is called "${whom}"`, fix: `items here: ${namesIn(scene)}` } : { verb: "focus", items: items as Item[] };
  }
  const written = slipIn(mark) ?? writtenBy(scene, mark, find, namesIn(scene));
  if (written) return written;
  const [, beside] = finds(/^(?:split(?:[- ]?screen)?|side by side)\b\s*:?\s*(.*)$/i, mark);
  if (beside !== undefined) {
    if (/^(?:off|out|none|end|back|over)$/i.test(beside)) return { verb: "split", items: [] };
    if (!/^(?:stage|drawing|flow|board)$/.test(scene.kind)) return { wrong: "there is nobody here to be seen side by side", fix: "split screens are for a stage, a drawing, a flow or a board" };
    const names = listed(beside, /\s*(?:,|&|\+|\||\band\b)\s*/i);
    const items = names.map((name) => find(scene, name));
    if (items.includes(undefined)) return { wrong: `nothing is called "${names[items.indexOf(undefined)]}"`, fix: `items here: ${namesIn(scene)}` };
    return items.length > 1 && items.length < 5 ? { verb: "split", items: items as Item[] } : { wrong: "a split screen shows two to four of them", fix: "{split Cook, Guest}, and {split off} at the word where all of it is seen again" };
  }
  if (/^(?:shake|jolt|quake|earthquake|tremble|impact|bang)$/i.test(mark)) return { verb: "shake", items: [] };
  const [, key, what = ""] = finds(/^(lights?|weather|overlay|grade|colou?rs?)\b\s*:?\s*(.*)$/i, mark);
  if (key && !/^l/i.test(key)) {
    const read = /^w/i.test(key) ? readWeather(what) : /^o/i.test(key) ? readOverlay(what) : readGrade(what);
    if (isWrong(read)) return read;
    return typeof read !== "string" ? { verb: "overlay", items: [], overlay: read } : /^w/i.test(key) ? { verb: "weather", items: [], weather: read } : { verb: "grade", items: [], grade: read };
  }
  // in a screenshot, that is how a part of it is marked
  const [, beam] = scene.kind === "shot" ? [] : finds(/^(?:an?\s+|the\s+)?spotlight(?:\s*:\s*|\s+)(?:on\s+)?(.+)$/i, mark);
  // a single word is enough
  const tone = key ? undefined : meant(TONES.filter(([, word]) => word !== "day"), mark) ?? (/^(?:day(?:light)?|noon)$/i.test(mark) ? "day" : undefined);
  const weather = key || tone ? undefined : meant(WEATHERS.slice(1), mark);
  if (weather) return { verb: "weather", items: [], weather };
  if (!key && !beam && (!tone || /^(?:off|on)$/i.test(mark))) return undefined;
  const read = readLight(beam ? `on ${beam}` : key ? what : mark);
  const light = isWrong(read) ? read : lightFor(scene, read, find);
  return isWrong(light) ? light : { verb: "light", items: [], light };
}

/** Settles how each scene is shot. `top`: what the front matter says for all of them. */
export function shoot(scenes: Scene[], top: { camera: string; grade: string; enter: string; overlay: string }, find: Find, problems: Problems): void {
  const camera = top.camera ? readCamera(top.camera) : undefined;
  if (isWrong(camera)) problems.error("setting", 1, camera.wrong, camera.fix);
  else if (camera?.on) problems.error("setting", 1, `camera: ${top.camera} is about one scene`, "write it under the title of that scene; at the top: push, pull, drift or follow");
  const [grade, enter] = [top.grade ? readGrade(top.grade) : undefined, top.enter ? readEnter(top.enter) : undefined];
  const overlay = top.overlay ? readOverlay(top.overlay) : undefined;
  for (const read of [grade, overlay]) if (isWrong(read)) problems.error("setting", 1, read.wrong, read.fix);
  if (isWrong(enter)) problems.error("setting", 1, enter.wrong, enter.fix);
  else if (enter?.on) problems.error("setting", 1, `enter: ${top.enter} is about one scene`, "write it under the title of that scene; at the top: dissolve, black, wipe, slide, iris, whip or cut");
  for (const [i, scene] of scenes.entries()) {
    const { opts, line } = scene;
    /** What it says itself, or else what holds for all. */
    const say = <T>(name: string, read: (text: string) => T | Wrong, all?: T | Wrong): T | undefined => {
      const own = opts[name] ? read(opts[name]) : undefined;
      if (isWrong(own)) problems.error("option", line, own.wrong, own.fix);
      return isWrong(own) ? undefined : (own ?? (isWrong(all) ? undefined : all));
    };
    const drift = say("camera", readCamera, camera && !isWrong(camera) && suits(scene, camera.way) ? camera : undefined);
    if (drift) {
      const on = drift.on && find(scene, drift.on);
      if (drift.on && !on) problems.error("option", line, `camera: nothing is called "${drift.on}"`, `one of: ${namesIn(scene)}`);
      const way = wayOf(drift, i);
      if (way !== "still") scene.drift = { way, ...(on && { on }) };
    }
    const read = say("light", readLight);
    const light = read && lightFor(scene, read, find);
    if (isWrong(light)) problems.error("option", line, `light: ${light.wrong}`, light.fix);
    else if (light) scene.light = light;
    const [weather, hue] = [say("weather", readWeather), say("grade", readGrade, grade)];
    if (weather && weather !== "off") scene.weather = weather;
    if (hue && hue !== "off") scene.grade = hue;
    const lies = say("overlay", readOverlay, overlay);
    if (lies && lies.what !== "off") scene.overlay = lies;
    // the first one comes out of the dark, if it says so itself
    const change = say("enter", readEnter, i ? enter : undefined);
    // what it opens on may be there in either of the two scenes, and what it goes into was there before
    const on = change?.on && ((i && find(scenes[i - 1], change.on)) || (change.way !== "zoom" && find(scene, change.on)));
    if (change && (i || !/^(?:cut|zoom)$/.test(change.way))) {
      scene.entry = { way: change.way, ...(change.side && { side: change.side }), ...(change.on && { text: change.on }), ...(on && { on }) };
      opts.enter ??= top.enter;
    }
  }
}

/** All the words there are, for the help. */
export const FILMED = { light: list(TONES), weather: list(WEATHERS), grade: list(GRADES), enter: list(CHANGES), overlay: list(OVERLAYS).replace("nightvision", "night vision") };

/** The colours that lie over a scene, one after the other, and the one that stays: the light of a star is for a moment, and ends with what was
 *  there before it. */
export function huesOf({ grade = "off", directions }: Scene): { hues: { grade: string; t: number; items: Item[] }[]; stays: string } {
  const hues = [{ grade, t: -Infinity, items: [] as Item[] }];
  let stays = grade;
  for (const { verb, grade: next, t, items } of directions) if (next) {
    if (verb !== "glamour") stays = next;
    else if (next === "own" && stays === "glamour") stays = "off";
    hues.push({ grade: next === "own" ? stays : next, t, items });
  }
  return { hues, stays };
}

/** The light, the weather, the colour and what lies over the picture where a scene ends, or where it begins. What belongs to a channel is not
 *  part of any picture. */
export function airOf(scene: Scene, atEnd = false): { light?: Light; weather: string; grade: string; overlay: string } {
  const { light, weather, overlay, directions } = scene;
  const last = <K extends "light" | "weather" | "overlay">(key: K) => (atEnd ? directions.findLast((one) => one[key])?.[key] : undefined);
  const lies = last("overlay") ?? overlay;
  const { grade: hue } = huesOf(scene).hues.at(atEnd ? -1 : 0)!;
  return { light: last("light") || light, weather: last("weather") || (weather ?? "off"), grade: hue === "off" ? "" : hue, overlay: !lies || /^(?:off|live)$/.test(lies.what) ? "" : `${lies.what} ${lies.text ?? ""}` };
}
/** Whether nothing of all that changes from one scene to the next: then whoever is in both walks on, and it is the same rain. */
export function sameAir(before: Scene, scene: Scene): boolean {
  const [a, b] = [airOf(before, true), airOf(scene)].map(({ light, ...rest }) => JSON.stringify([light?.tone ?? "day", ...[light?.on ?? [], light?.lamps ?? []].map((all) => all.map(({ label, icon }) => label || icon)), rest]));
  return a === b;
}
/** Since when it has rained like this, and a camera has run, once every scene has its time. */
export function settleAir(scenes: Scene[]): void {
  for (const [i, scene] of scenes.entries()) if (scene.overlay) {
    const before = scenes[i - 1];
    const goesOn = before && airOf(before, true).overlay === airOf(scene).overlay;
    const { t, overlay } = (goesOn && before.directions.findLast(({ overlay }) => overlay)) || { t: undefined, overlay: before?.overlay };
    scene.overlay.since = goesOn ? (t ?? overlay?.since ?? scene.start) : scene.start;
  }
  for (const [i, scene] of scenes.entries()) if (scene.weather || scene.directions.some(({ weather }) => weather)) scene.since = (i && !comesWhole(scene) && sameAir(scenes[i - 1], scene) ? scenes[i - 1].since : undefined) ?? scene.start;
}

/** Whether a scene is a new picture, in which nothing goes on from the one before. */
export const comesWhole = ({ entry }: Scene): boolean => Boolean(entry && entry.way !== "zoom");
