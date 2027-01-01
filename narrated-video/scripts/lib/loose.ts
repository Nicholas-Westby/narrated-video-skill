// Other ways to write the same. Whoever writes a script has read one page about it, and the rest comes from habit. So
// the parser asks here before it complains or, worse, shows "Sam at left" as somebody's name.
import { numberIn } from "./numbers.ts";
import type { Item } from "./types.ts";

/** Flags and 1️⃣ are made of signs that are no pictures by themselves. */
export const MADE = String.raw`\p{RI}\p{RI}|\u{1F3F4}[\u{E0061}-\u{E007A}]+\u{E007F}|[0-9#*]\uFE0F?\u20E3`;
/** A picture in letters: one :name:, or a part of a drawing of the script's own, :name#part:, or :art/apple,seed=3:. */
const SPELLED = String.raw`:art/[^:\s|{}<>]+:|:(?=\d*[a-z])[a-z0-9]+(?:-[a-z0-9]+)*(?:#[\w-]+)?:`;
/** One emoji, with whatever is joined to it, or a picture in letters, or the sign that stands for one in `masked`. */
export const PICTURE = String.raw`(?:${SPELLED}|[\uFDD0-\uFDEF]|${MADE}|\p{Extended_Pictographic}(?:\uFE0F|\p{EMod})*(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{EMod})*)*)`;
const [FIRST, LAST] = [new RegExp(`^(${PICTURE})\\s*`, "u"), new RegExp(`^(.*[^\\s:,–—-])[\\s:,–—-]+(${PICTURE})$`, "u")];

/** "🔒 Private" -> ["🔒", "Private"] */
export function takeIcon(text: string): [string, string] {
  const found = FIRST.exec(text);
  return found ? [found[1], text.slice(found[0].length).trim()] : ["", text.trim()];
}
/** The same, also for "Private 🔒". */
export function findIcon(text: string): [string, string] {
  const last = !FIRST.test(text) && LAST.exec(text.trim());
  return last ? [last[2], last[1]] : takeIcon(text);
}
/** In a text, such a picture begins where a word can: "user:admin: 5" and "/users/:id: 5" have none. */
const SHOWN = new RegExp(String.raw`(?<=^|[\s("“'‘[*>=])(?:${SPELLED})`, "gu");
/** ":art/apple,seed=3: Ana 7" has colons, a comma and a number that belong to the picture, and a line must not be split there. So while `read` takes
 *  it apart, each picture in letters is one sign that no text has, as an emoji is. In all that comes back they are written out again. */
export function masked<T>(text: string, read: (text: string, back: (text: string) => string) => T): T {
  const pictures = text.match(SHOWN) ?? [];
  if (!pictures.length || pictures.length > 32) return read(text, (same) => same);
  let next = 0;
  const back = (text: string) => text.replace(/[\uFDD0-\uFDEF]/g, (sign) => pictures[sign.charCodeAt(0) - 0xfdd0]);
  // an item that is named in the answer stays the one it is
  const whole = (made: unknown, inside = false): unknown => {
    if (typeof made === "string") return back(made);
    if (Array.isArray(made)) return made.map((one) => whole(one));
    return made && typeof made === "object" && !inside ? Object.fromEntries(Object.entries(made).map(([key, one]) => [key, whole(one, true)])) : made;
  };
  return whole(read(text.replace(SHOWN, () => String.fromCharCode(0xfdd0 + next++)), back)) as T;
}
/** What a pattern finds in a text that may name somebody by such a picture. */
export const finds = (pattern: RegExp, text: string): (string | undefined)[] => masked(text, (text) => [...(pattern.exec(text) ?? [])]);
/** The names in "Ana, :art/fox,hat=cap: and Ben". */
export const listed = (text: string, between = /\s*(?:,|&|\+|\band\b)\s*/i): string[] => masked(text, (text) => text.split(between).filter(Boolean));
export const unquote = (text: string): string => text.replace(/^["'“](.*)["'”]$/s, "$1");

/** Other words for the same, from the words that each one stands for. */
const same = (words: Record<string, string>): Map<string, string> => new Map(Object.entries(words).flatMap(([word, others]) => others.split(" ").map((other): [string, string] => [other, word])));

/** How long a film should be, as people say it: "90", "90 s", "1:30", "2 min", "1-2 min", "under 2 min". The shortest and the longest
 *  that still count as that, in seconds. */
export function lengthOf(text: string): [low: number, high: number] | undefined {
  const whole = text.replace(/(\d+)\s*m(?:in(?:ute)?s?)?\s*(?:and\s*)?(\d+)\s*s(?:ec(?:ond)?s?)?\b/i, (_, m, s) => `${Number(m) * 60 + Number(s)} s`);
  const parts = [...whole.matchAll(/(\d+):(\d\d)(?!\d)|(\d+(?:[.,]\d+)?)\s*([a-z]*)/gi)].map(([, m, s, number, unit]) => (m ? { value: Number(m) * 60 + Number(s), unit: "s" } : { value: Number(number.replace(",", ".")), unit: unit.toLowerCase().replace(/^(?:to|and|or)$/, "") }));
  // in "1-2 min" the first number has the unit of the second one, and nobody wants a film of two seconds
  const last = parts.at(-1)?.unit;
  const seconds = parts.map(({ value, unit }) => (/^m(?:in|ins|inutes?)?$/.test(unit || last!) || (!last && value < 10) ? value * 60 : /^(?:s|secs?|seconds?|)$/.test(unit || last!) ? value : NaN));
  if (!seconds.length || seconds.length > 2 || seconds.some((x) => !(x >= 1 && x <= 7200))) return undefined;
  if (seconds.length === 2) return [Math.min(...seconds), Math.max(...seconds)];
  return /^\s*(?:under|below|at most|max(?:imum)?|up to|less than|no more than|<)/i.test(text) ? [0, seconds[0]] : [seconds[0] * 0.85, seconds[0] * 1.1];
}

// ---- where an actor stands, behind its name

export type Place = Partial<Pick<Item, "at" | "size" | "count" | "hidden">>;
const SIDES = new Map([["far left", 8], ["left", 22], ["center", 50], ["centre", 50], ["middle", 50], ["right", 78], ["far right", 92]]);
const NUMBER = String.raw`(-?\d+(?:\.\d+)?)\s*%?`;
const POINT = String.raw`(?:x\s*[:=]?\s*)?${NUMBER}(?:\s*(?:[,/;]|\s)\s*(?:y\s*[:=]?\s*)?${NUMBER})?`;
const last = (words: string, flags = "i") => new RegExp(String.raw`(?:\s*[,;:(\[–—]|\s-|\s)[\s,;:(\[–—-]*(?:${words})[\s)\].,;]*$`, flags);
const FORMS: [RegExp, (found: string[]) => Place | undefined][] = [
  [last(String.raw`(?:at|@|pos(?:ition)?)\s*[:=]?\s*[(\[]?\s*${POINT}`), ([, x, y]) => ({ at: [+x, y === undefined ? NaN : +y] })],
  [last(String.raw`(?:at\s+(?:the\s+)?(top|upper|bottom|lower)?|on\s+(?:the\s+)?(?=(?:far\s+)?(?:left|right)))[\s-]*((?:far\s+)?(?:left|right|center|centre|middle))?(?:\s+(?:side|corner|edge))?`), ([, height = "", across = ""]) => (height || across ? { at: [SIDES.get(across.toLowerCase().replace(/\s+/g, " ")) ?? 50, /top|upper/i.test(height) ? 25 : NaN] } : undefined)],
  // a shoe of size 40 is just called so
  [last(String.raw`(?:size|scale)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*([x×%])?`), ([, size, unit]) => (unit === "%" || +size <= 10 ? { size: Math.min(6, Math.max(0.3, +size / (unit === "%" ? 100 : 1))) } : undefined)],
  [last(String.raw`[x×]\s?(\d+)`), ([, count]) => (+count ? { count: Math.min(24, +count) } : undefined)],
  [last("hidden(?: at first)?|invisible", ""), () => ({ hidden: true })],
];
/** "Sam at 20, hidden" -> ["Sam", { at: [20, NaN], hidden: true }]; without `where`, "at 20" stays in the name. */
export function takePlace(text: string, where = true): [string, Place] {
  return masked(text, (text) => {
    const place: Place = {};
    for (let before = ""; before !== text; ) {
      before = text;
      for (const [form, read] of where ? FORMS : FORMS.slice(2)) {
        const found = form.exec(text);
        const more = found && read(found);
        // "Standup at 9 at 20": only the last one is its place
        if (!more || Object.keys(more).some((key) => key in place)) continue;
        Object.assign(place, more);
        text = text.slice(0, found.index);
      }
    }
    return [text, place];
  });
}

// ---- arrows

const [BOTH, LEFT, RIGHT] = [String.raw`<+-+>+|<=+>+|[↔⇔⟷⟺]\uFE0F?`, String.raw`<+-+|<==+|[←⇐⟵⟸⬅]\uFE0F?`, String.raw`-+>+|=+>+|-\.+->|[→⇒⟶⟹➔➜➝➞➡]\uFE0F?`];
/** All the ways to draw one, the longest first: "<=>" is not a "=>" behind a "<". */
export const ARROW = `${BOTH}|${LEFT}|${RIGHT}`;
const AHEAD = new RegExp(`^(?:${RIGHT}|${BOTH})$`, "u");
/** "A -> B -> C" and "C <- B <- A" as pairs of names, from whom to whom. */
export function takeArrows(text: string): { from: string; to: string; both: boolean }[] {
  const chain = text.split(new RegExp(`\\s*(${ARROW})\\s*`, "u"));
  if (chain.some((part) => !part)) return [];
  return chain.flatMap((sign, i) => (i % 2 ? [{ ...(AHEAD.test(sign) ? { from: chain[i - 1], to: chain[i + 1] } : { from: chain[i + 1], to: chain[i - 1] }), both: new RegExp(`^(?:${BOTH})$`, "u").test(sign) }] : []));
}

const BESIDE = /(?:^|[\s,(]+)(on top of|in front of|next to|close to|(?:to the )?(?:left|right) of|(?:held|worn|carried) by|at|@|on|inside|in|by|near|beside|behind)\s+(?:the\s+)?/gi;
/** Whether somebody is called this, also while their label still says beside whom they stand. */
export const isCalled = (label: string, name: string): boolean => label.toLowerCase() === name.toLowerCase() || (label.toLowerCase().startsWith(`${name.toLowerCase()} `) && label.slice(name.length).search(BESIDE) === 0);
type Side = -1 | 1;
const sideOf = (text: string): Side | undefined => (/\bleft\b/i.test(text) ? -1 : /\bright\b/i.test(text) ? 1 : undefined);
/** "Key on Cook" is on the cook, "Key next to Cook" beside them, if there is a cook. */
export function takeHost(label: string, host: (name: string) => Item | undefined, placed: boolean): { label: string; near: Item; on: boolean; side?: Side } | undefined {
  for (const found of label.matchAll(BESIDE)) {
    // "Letter by Ana at 50" has its place already, so the rest is a name
    if (placed && !/^(?:at|@|on)$/i.test(found[1])) continue;
    const near = host(label.slice(found.index + found[0].length).replace(/[)\].,]+$/, "").replace(/['’]s\s+(?:hands?|side|head)$/i, ""));
    if (near) return { label: label.slice(0, found.index), near, on: /^(?:on|in|inside|on top of|\w+ by)$/i.test(found[1]), side: sideOf(found[1]) };
  }
}
/** What of a place is left in a name because nobody understood it: "above Door" of "Sam above Door". */
export function leftover(label: string, others: string[]): string {
  const [, words = "", rest = ""] = /(?:^|\s)((?:at|@|position|size|scale|above|over|below|under|between)(?!\p{L})\s*[:=]?\s*(.*))$/iu.exec(label) ?? [];
  return /\d|\b(?:left|right|center|middle|top|bottom)\b/i.test(rest) || others.some((other) => other && rest.toLowerCase().includes(other.toLowerCase())) ? words : "";
}

// ---- what somebody does, in a mark

const DOES = same({
  to: "into go goes going goto move moves walk walks run runs fly flies travel travels return returns", say: "says ask asks tell tells shout shouts whisper whispers think thinks reply replies answer answers speak speaks",
  hop: "hops jump jumps bounce bounces", shake: "shakes tremble trembles wobble wobbles", pulse: "pulses beat beats blink blinks flash flashes", spin: "spins rotate rotates turn turns", glow: "glows highlight highlights shine shines light lights",
  dim: "dims fade fades", grow: "grows enlarge scale", shrink: "shrinks", show: "shows appear appears reveal reveals visible", hide: "hides disappear disappears vanish vanishes remove removes delete invisible gone",
  swap: "swaps become becomes change changes face", stamp: "stamps stamped", count: "counts",
});
const FEELS = same({ "😀": "happy glad smile smiles smiling cheer cheers", "😂": "laugh laughs laughing", "😢": "sad cry cries crying", "😠": "angry", "😱": "shocked scared afraid", "😮": "surprised amazed", "😕": "confused puzzled", "😟": "worried", "😴": "asleep sleep sleeps sleeping", "😎": "proud" });
const TAKES = /^(?:takes?|grabs?|gets?|holds?|carry|carries|catch|catches|picks?)$/;
const GIVES = /^(?:gives?|sends?|throws?|pass|passes|hands?|brings?|puts?)$/;
const COMES = /^(?:enters?|arrives?|comes?)$/;
const GOES = /^(?:exits?|leaves?)$/;
const AWAY = /^(?:(?:off|out of)\b.*|(?:out|away|outside|offstage|offscreen)(?:,?\s+(?:(?:to|on|at)\s+)?(?:the\s+)?(?:left|right)(?:\s+side)?)?)$/i;
/** The word of ACTS for another one. */
export const deedOf = (word: string): string => DOES.get(word) ?? word;
/** Whether a deed can begin with this word. */
export const isDeed = (word: string): boolean => DOES.has(word) || FEELS.has(word) || [TAKES, GIVES, COMES, GOES].some((words) => words.test(word));

/** "Sam: hop" -> ["Sam", "hop"]. A name may have a colon of its own: "user:42". */
export function splitMark(mark: string, items: Item[]): [name: string, action: string] {
  return masked(mark, (mark) => {
    let at = mark.indexOf(":");
    for (const { label } of items) {
      const start = label.includes(":") ? mark.toLowerCase().indexOf(label.toLowerCase()) : -1;
      if (start >= 0 && at >= start && at < start + label.length) at = mark.indexOf(":", start + label.length);
    }
    return at < 0 ? [mark, ""] : [mark.slice(0, at).trim(), mark.slice(at + 1).trim()];
  });
}
/** "move Sam to Door" and "Sam moves to Door" in the order of "Sam: moves to Door". */
export function inOrder(name: string, action: string, items: Item[], deed: (word: string) => boolean): [name: string, action: string] {
  const labels = items.flatMap(({ label, art = "", icon }) => (label ? [label] : [art, art.replaceAll("-", " "), icon])).filter(Boolean).map((name) => name.toLowerCase()).sort((a, b) => b.length - a.length);
  /** The longest name that the text begins with, and what follows it. */
  const begins = (text: string): [string, string] | undefined => {
    const bare = text.replace(/^(?:the|an?)\s+/i, "");
    for (const words of [bare, takeIcon(bare)[1]]) {
      const label = labels.find((label) => words.toLowerCase().startsWith(label) && !/^[\p{L}\p{N}]/u.test(words.slice(label.length)));
      if (label) return [words.slice(0, label.length), words.slice(label.length).replace(/^['’]s\b/, "").trim()];
    }
  };
  const first = (text: string) => /^[a-z]+(?![\p{L}\p{N}])/iu.exec(text)?.[0].toLowerCase() ?? "";
  const whole = begins(name);
  if (whole) return whole[1] && deed(first(whole[1])) ? [whole[0], `${whole[1]} ${action}`.trim()] : [name, action];
  if (!deed(first(name)) || labels.some((label) => label.startsWith(name.toLowerCase()))) return [name, action];
  const whom = begins(name.slice(first(name).length).trim());
  return whom ? [whom[0], [first(name), whom[1], action].filter(Boolean).join(" ")] : [name, action];
}

/** What a mark on a stage or in a flow asks for, in the words of ACTS. `x` is where the actor is by then. */
export function readDeed(item: Item, action: string, find: (name: string) => Item | undefined, x: number): { item: Item; verb: string; arg: string; inside?: boolean; side?: Side } {
  const said = action.trim();
  const [, first = "", arg = ""] = /^([a-z]+)(?![\p{L}\p{N}])(?:\s*[:,](?=[\s"“]))?\s*(.*)$/isu.exec(said) ?? [];
  const word = first.toLowerCase();
  const does = (verb: string, arg = "") => ({ item, verb, arg: unquote(arg.trim()) });
  const away = () => does("to", (sideOf(arg) ?? (x < 50 ? -1 : 1)) < 0 ? "-10" : "110");
  /** "to the left of Ana" has a side, "to Ana" has none. */
  const toward = (item: Item, text: string) => {
    const [, side, whom] = /^(?:over\s+|back\s+)?(?:to\s+|on\s+|at\s+)?(?:the\s+)?(left|right)(?:[\s-]hand)?(?:\s+side)?\s+of\s+(\S.*)$/i.exec(text.trim()) ?? [];
    return { item, verb: "to", arg: goal(whom ?? text), side: side ? sideOf(side) : undefined };
  };
  if (!word) {
    if (/^["“].*["”]$/s.test(said)) return does("say", said);
    if (/^[x×]\s?\d+$/.test(said)) return does("count", said.slice(1));
    const [icon, rest] = takeIcon(said);
    return icon && !rest ? does("swap", icon) : does(said.split(" ")[0]);
  }
  // "is sad", "looks sad", "becomes sad"
  const feels = FEELS.get(/^(?:is|looks?|feels?|gets?|becomes?|turns?)$/.test(word) ? arg.toLowerCase() : word);
  if (feels) return does("swap", feels);
  // "becomes 🗄️ Database": what it stands for, under its own name
  const into = /^(?:becomes?|turns?)$/.test(word) ? takeIcon(arg.replace(/^(?:(?:into|to)\s+)?(?:(?:an?|the|your)\s+(?=\P{L}))?/iu, "")) : ["", ""];
  if (/\p{L}/u.test(into[1]) && (into[0] || /^becomes?$/.test(word))) return does("becomes", into.join(" ").trim());
  if (TAKES.test(word)) {
    const thing = find(arg.replace(/^up\s+/i, ""));
    if (thing && thing !== item) return { item: thing, verb: "to", arg: item.label || item.icon };
  }
  if (GIVES.test(word)) {
    const [, what = "", whom = ""] = /^(.*?)\s*\b(?:to|on|into)\s+(.*)$/i.exec(arg) ?? [];
    const thing = what ? find(what) : item;
    if (thing && whom) return toward(thing, whom);
  }
  if (GOES.test(word)) {
    const door = find(/^(?:through|by|via|into)\s+(?:the\s+)?(\S.*)$/i.exec(arg)?.[1] ?? "");
    return door && door !== item ? { ...does("to", door.label || door.icon), inside: true } : away();
  }
  if (COMES.test(word)) {
    if (arg && !/^in$/i.test(arg)) return toward(item, arg);
    return item.hidden || (x >= 0 && x <= 100) ? does("show") : does("to", x < 0 ? "25" : "75");
  }
  if (/^fades?$/.test(word) && /^(?:in|out)\b/i.test(arg)) return does(/^in/i.test(arg) ? "show" : "hide");
  // "turns into 🐸", but "turns red" is nothing that can be drawn
  if (/^turns?$/.test(word) && arg && !/^(?:around|round|over|back)\b/i.test(arg)) return does(/\p{Extended_Pictographic}/u.test(arg) ? "swap" : word, picture(arg));
  const verb = deedOf(word);
  if (/^(?:grow|shrink)$/.test(verb) && /^(?:to|by|x)?\s*[\d.,]+\s*(?:[x×%]|times)?$/i.test(arg)) {
    // "grow by 50%", "shrink to 60%", "scale 0.5"
    const size = numberIn(arg) / (arg.includes("%") ? 100 : 1);
    const k = /^by\b.*%/i.test(arg) ? (verb === "grow" ? 1 + size : 1 - size) : verb === "shrink" && size > 1 ? 1 / size : size;
    return does(k < 1 ? "shrink" : "grow", String(+Math.min(4, Math.max(0.2, k)).toFixed(2)));
  }
  if (verb === "to") {
    if (AWAY.test(goal(arg))) return away();
    // into a house, but not into somebody's hand
    const place = /^(?:over\s+|back\s+)?(?:into|inside|through)\s/i.test(`${word === "into" ? "into " : ""}${arg}`) ? find(goal(arg)) : undefined;
    return { ...toward(item, arg), inside: Boolean(place) && place !== item && !/hands?$/i.test(arg) };
  }
  if (verb === "swap") return does("swap", picture(arg));
  if (verb === "count") return does("count", arg.replace(/^(?:up\s+|down\s+)?to\s+/i, ""));
  return does(verb, arg);
}
/** What may follow an action that takes nothing, because it changes nothing. */
export const IDLE = /^(?:(?:again|once|twice|more|now|then|too|up|down|and|around|round|over|on|off|in|out|away|back|a|an|the|bit|little|moment|lot|for|with|joy|slowly|quickly|slightly|gently|happily|softly|briefly|well|all)\b[\s,.!]*)*$/i;
/** Where to: "over to the Door", "Sam's hand", "the left", "(50%, 20%)". */
function goal(text: string): string {
  const plain = unquote(text.trim()).replace(/^(?:over\s+|back\s+|up\s+|down\s+)?(?:to|into|onto|towards?|on|next to|beside|at)\s+/i, "").replace(/['’]s\s+(?:hands?|side|head)$/i, "").trim();
  const [, x, y] = new RegExp(`^[(\\[]?\\s*${POINT}\\s*[)\\]]?$`, "i").exec(plain) ?? [];
  const side = SIDES.get(plain.toLowerCase().replace(/^the\s+/, "").replace(/\s+side$/, ""));
  return x ? [x, y].filter(Boolean).join() : side ? String(side) : plain;
}
const picture = (text: string) => unquote(text.trim()).replace(/^(?:in)?(?:to|for|with|by)\s+/i, "").replace(/^an?\s+/i, "").trim();

const SOUNDS = same({
  laugh: "laughs laughter laughing laughtrack cannedlaughter haha", chuckle: "chuckles giggle giggles titter", applause: "clap claps clapping ovation", cheer: "cheers cheering hooray hurray", aww: "aw awww", ooh: "oooh wooo woo", boo: "boos booing", gasp: "gasps shock", crickets: "cricket awkward",
  doom: "drama dramatic dundundun dunduuun", suspense: "tension tense", comedy: "funny comic", fail: "sadtrombone trombone loser sad", win: "victory winner triumph", news: "headline headlines breaking", scene: "transition bass sitcom", soap: "organ soapopera", mystery: "clue strange", harp: "flashback dream dreamy", chimes: "glamour sparkle magic windchimes", scratch: "recordscratch needle", static: "zap zapping noise tvstatic",
  tada: "fanfare success", bell: "ding chime gong", whoosh: "swoosh swish", thud: "boom bang knock crash", cash: "coin coins money", wrong: "error buzzer fail", right: "correct ok", keys: "typing keyboard", steps: "footsteps walking",
  ticks: "clock tick ticking", ring: "phone telephone", camera: "shutter photo", plip: "drop drip splash water", horn: "honk", drum: "drumroll drums", boing: "bounce spring jump",
});
/** The sound that somebody means by "drum roll" or "applause". */
export const soundOf = (name: string): string => SOUNDS.get(name.toLowerCase().replace(/[\s-]+/g, "")) ?? name.toLowerCase();

/** What an annotation is called, for those who call it something else. */
const POINTS = same({ box: "highlight rect rectangle outline frame square", circle: "ring oval ellipse", arrow: "point pointer", click: "press tap", spotlight: "focus", blur: "redact hide mask censor pixelate", keep: "note remember collect", check: "tick verify confirm" });
export const annotationOf = (word: string): string => POINTS.get(word.toLowerCase()) ?? word.toLowerCase();
/** For the test that each of these leads to a word that there is. */
export const LEADS_TO = { deeds: new Set(DOES.values()), sounds: new Set(SOUNDS.values()), annotations: new Set(POINTS.values()) };

/** "Ana: Hi!", if there is an Ana, and what else her turn may look like: "**Ana:** Hi!", "🐻 Bear: Hi!", "[Ana] Hi!",
 *  "Ana (whispering): Hi!", or her name alone, with the words in the next line. Marks may stand before it. */
export function takeTurn(line: string, names: string[]): { name: string; text: string } | undefined {
  const [, marks, rest] = /^((?:\{[^{}]*\}\s*)*)(.*)$/s.exec(line)!;
  const bare = takeIcon(rest)[1];
  for (const name of names) {
    const start = /^[*_"“[]*/.exec(bare)![0].length;
    if (bare.slice(start, start + name.length).toLowerCase() !== name.toLowerCase()) continue;
    const found = /^[*_"”]*(?:\]\s*:?|(?:\s*[([][^)\]]*[)\]]|(,(?:\s+\p{L}+){1,3}))?[*_]*\s*:)[*_]*\s*(.*)$/su.exec(bare.slice(start + name.length));
    // "Ana, laughing:" is she, "Ana, Ben:" are two
    if (found && !names.some((other) => found[1]?.toLowerCase().includes(` ${other.toLowerCase()}`))) return { name, text: marks + found[2] };
  }
}

// ---- lines with two or three parts

/** What stands before a command: "$", "mysql>", "hospital=#", "ana@box:~/app$", "PS C:\\>", ">>>", "In [3]:". With nothing behind it, it waits. */
const PROMPT = /^\s*(\$|[#%>]|>>>|\.\.\.|In \[\d+\]:|(?:PS )?[A-Z]:\\[^>]*>|[\w.@~:/()[\]-]*[\w)\]~/=*!-]\*?[#$>])(?:\s+(.*))?$/;
/** The commands among the lines of a terminal; the lines between them are what it answers. */
export function takeCommands(lines: string[]): { at: number; prompt: string; command: string }[] {
  const read = (known: RegExp) => lines.flatMap((line, at) => {
    const [found, prompt, command = ""] = known.exec(line) ?? [];
    return found === undefined ? [] : [{ at, prompt, command }];
  });
  if (lines.some((line) => /^\s*\$\s+\S/.test(line))) return read(/^\s*(\$)(?:\s+(.*))?$/);
  // a block begins with a command, and its prompt tells what the others look like: an answer can hold a "%" or "->", too
  const root = (prompt: string) => (prompt === "..." ? ">>>" : /^(?:PS |[A-Z]:|\w+)/.exec(prompt)?.[0] ?? prompt);
  const some = lines.filter((line) => line.trim());
  const first = PROMPT.exec(some[0] ?? "")?.[1];
  const own = first ? read(PROMPT).filter(({ prompt }) => root(prompt) === root(first)) : [];
  // npm begins lines of its output with ">", and a list of languages may begin with "C#"
  return some.length === 1 || own.some(({ command }) => command) ? own : read(/^\s*(>)\s+(.*)$/);
}

/** A line of a code block as it is shown. A tab at its beginning is a step of two letters, and a later one leads to the next column, as in a
 *  terminal. Nobody sees spaces at its end, but all letters would be smaller for them. */
export function codeLine(row: string): string {
  let line = row.trimEnd().replace(/^[ \t]+/, (steps) => steps.replaceAll("\t", "  "));
  for (let at; (at = line.indexOf("\t")) >= 0; ) line = line.replace("\t", " ".repeat(8 - (at % 8)));
  return line;
}

const AMOUNT = String.raw`[-−–+~≈<>]?\s?[$€£¥]?\s?[-−–]?(?:\.?\d|[½¼¾⅓⅔⅛⅜⅝⅞])`;
/** "After: 4 min", "After | 4 min", "After = 4", "After 4 min" -> ["After", "4 min"] */
export function takeValue([name, value, note = ""]: string[]): [label: string, written: string, more: string] | undefined {
  return masked(name, (text) => {
    // the last colon counts, because "9:00: 40 orders" has more of them
    const forms = [/^(.+):\s+(\S.*)$/, /^([^:=]+?)\s*[:=]\s*(\S.*)$/];
    // with two numbers, nobody knows which of them is the value
    if (text.match(/\d[\d.,]*/g)?.length === 1) forms.push(new RegExp(String.raw`^(.*?\S)(?:\s*\(|\s+[–—-]?\s*)(${AMOUNT}.*?)\)?$`));
    const inside = forms.map((form) => form.exec(text)).filter((found) => found && !Number.isNaN(numberIn(found[2])));
    const best = inside.find((found) => new RegExp(`^${AMOUNT}`).test(found![2])) ?? inside[0];
    if (value !== undefined && !(best && Number.isNaN(numberIn(value)))) return Number.isNaN(numberIn(value)) ? undefined : [text, value, note];
    return best ? [best[1], best[2], value ?? ""] : undefined;
  });
}
/** "82% of viewers leave", "$4.5M in revenue" -> the number as it is written, and the words */
export function takeFigure(text: string): [written: string, label: string] | undefined {
  const found = new RegExp(String.raw`^(${AMOUNT}[\d.,:]*(?:\s?(?:%|[x×°+]|(?:percent|[kmbtgsh]|bn|[kmgt]b|ms|secs?|mins?|hrs?|[ck]m|mm|kg|thousand|million|billion|trillion)\b))*)\s*(?:[:–—-]\s+|\s)\s*(\S.*)$`, "iu").exec(text);
  return found ? [found[1], found[2]] : undefined;
}
const COUNT = String.raw`\d{1,3}(?:[,.\u00A0 ]\d{3})+(?!\d)|\d+`;
/** "1000 people", "9 of ill: positive", "9 positive of the ill", "positive of ill: 9": how many, what they are, and the group
 *  that they are a part of. `lost` is one that nobody knows. */
export function takeCount(text: string, group: (name: string) => Item | undefined): { count: number; percent: boolean; label: string; of?: Item; lost?: string } | undefined {
  return masked(text, (text, full) => {
    const front = new RegExp(`^(${COUNT})\\s*(%|percent\\b)?(?:\\s*[:|–—-])?\\s*(.*)$`, "i").exec(text);
    const back = front ? null : new RegExp(`^(.+?)\\s*[:=|]\\s*(${COUNT})\\s*(%|percent\\b)?$`, "i").exec(text);
    if (!front && !back) return undefined;
    const [digits, percent, words] = front ? front.slice(1) : [back![2], back![3], back![1]];
    const found = { count: Number(digits.replace(/\D/g, "")), percent: Boolean(percent) };
    const some = String.raw`(?:out\s+of|of|among)\s+(?:(?:the|those|these)\s+)?(?:\d[\d,]*\s+)?`;
    const [, first, label] = new RegExp(`^${some}(.+?)(?:\\s*[:|=–—]\\s*|\\s+(?:are|is|were|test|tests|get|gets|have|has)\\s+)(.+)$`, "i").exec(words) ?? [];
    const part = first && group(full(first));
    if (first) return { ...found, label, of: part || undefined, lost: part ? undefined : first };
    // "cans of beer" are no part of anything, unless there is some beer
    const [, name, whole] = new RegExp(`^(.+?)\\s+${some}(.+)$`, "i").exec(words) ?? [];
    const of = whole && group(full(whole));
    return of ? { ...found, label: name, of } : { ...found, label: words };
  });
}
/** "Shortest first: You 1 min, Ana 1, wait 2, Report 8": a lane, and what runs in it one after the other. */
export function takeLegs(text: string): { label: string; legs: { label: string; written: string }[] } | undefined {
  const amount = String.raw`[$€£¥]?\s?(?:\d[\d.,]*\d|\d)\s?[\p{L}µμ%°]*(?:\s\d+\s?(?:min|m|s|sec|h))?`;
  const [, name, rest] = /^([^:|=]+?)\s*[:|=]\s*(\S.*)$/.exec(text) ?? new RegExp(`^(.*?\\S)\\s+(${amount})$`, "u").exec(text) ?? [];
  if (!rest) return undefined;
  const legs = rest.split(/\s*(?:,(?!\d{3}(?!\d))|;|\+|→|->|\bthen\b)\s*/).filter(Boolean).map((part) => {
    const [, before = "", one] = new RegExp(`^(?:(.*?\\S)\\s*[:=(]?\\s*)??(${amount})\\)?$`, "u").exec(part) ?? [];
    const [, two, after] = one ? [] : (new RegExp(`^(${amount})\\s+(.+)$`, "u").exec(part) ?? []);
    return { label: (after ?? before).replace(/[\s:=(]+$/, ""), written: (one ?? two ?? "").trim() };
  });
  return legs.length && legs.every(({ written }) => written) ? { label: name, legs } : undefined;
}
/** The cells of a row in two columns, with its name in front if there is one: "Time: 40 min vs 4 min". */
export function takePair(parts: string[]): string[] {
  return masked(parts.join("\n"), (text) => {
    const cells = text.split(parts.length > 1 ? "\n" : /\s+(?:vs?\.?|versus)\s+/i);
    const [, name, first] = (cells.length === 2 && !/:\s/.test(cells[1]) && /^([^:]{1,30}):\s+(\S.*)$/.exec(cells[0])) || [];
    return name ? [name, first, cells[1]] : cells;
  });
}
/** "Cook = CPU", and with an arrow, a bar or a colon instead */
export function takeSides(text: string): string[] {
  return masked(text, (text) => {
    const sign = [/\s*=+>?\s*/, new RegExp(`\\s*(?:${ARROW}|≈|≙)\\s*`, "u"), /\s*\|\s*/, /:\s+/, /\s+is\s+(?:like\s+)?(?:(?:the|an?)\s+)?/i].find((sign) => sign.test(text));
    return sign ? text.split(sign) : [text];
  });
}

const [CLOCK, YEAR, NTH] = [String.raw`(?:\d{1,2}(?:[:.]\d\d){0,2}\s?[ap]\.?m\b\.?|\d{1,2}(?::\d\d){1,2}|\d{1,2}\s?(?:h|o['’]clock)|noon|midday|midnight)`, String.raw`\d{4}s?`, String.raw`\d{1,2}(?:st|nd|rd|th)?\.?`];
const MONTH = String.raw`(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?`;
const WEEKDAY = String.raw`(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?s?\.?`;
const DATE = String.raw`(?:${MONTH}\s+${YEAR}|${MONTH}\s+${NTH}(?:,?\s+${YEAR})?|${NTH}\s+${MONTH}(?:,?\s+${YEAR})?)`;
const SPAN = String.raw`(?:(?:week|day|phase|month|year|quarter|sprint|round|hour|minute|act)\s+\d+|q[1-4](?:\s+\d{4})?|\d+\s?(?:bce?|ad|ce)\b)`;
const TIME = String.raw`(?:(?:${DATE}|${WEEKDAY}(?:,?\s+${DATE})?|${SPAN}|today|tomorrow|tonight|yesterday|${YEAR})(?:,?\s+(?:at\s+)?${CLOCK})?|${CLOCK})`;
const WHEN = new RegExp(String.raw`^(${TIME}(?:\s*(?:[-–—]|to|until)\s*${TIME})?)(?:\s*[:,–—-]\s+|\s*:?$|\s+)`, "i");
/** "Dec 24, 9:00 - Party" -> ["Dec 24, 9:00", "Party"]. Without a time in front, the first word stands for it. */
export function takeTime(text: string): [when: string, label: string] | undefined {
  const found = WHEN.exec(text) ?? /^(\d+\s*[-–—]\s*\d+|\S+?)\s*:?\s+(?=\S)/.exec(text);
  return found ? [found[1], text.slice(found[0].length)] : undefined;
}
