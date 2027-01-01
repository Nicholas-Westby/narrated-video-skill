// What television does besides filming: it lets an audience laugh, plays a few notes when the story turns, and writes on the picture. Marks such as
// {laugh}, {sting: doom} or {name: Ana Lee | Night cook} are read here; studio.ts and overlay.ts are what they ask for.
import { finds, listed, soundOf } from "./loose.ts";
import { AUDIENCE, MACHINES, STINGS, type Shape } from "./studio.ts";
import type { Direction, Item, Scene } from "./types.ts";

type Wrong = { wrong: string; fix: string };
const PLAYED: Record<string, Shape> = STINGS;
const ALONE: Record<string, Shape> = { ...AUDIENCE, ...MACHINES };

/** What a studio plays in at a mark, and how long whoever speaks waits for it. */
export function playIn(mark: string): { name: string; wait: number } | Wrong | undefined {
  const [, sting] = /^(?:(?:musical\s+|dramatic\s+)?sting|stinger)\b\s*:?\s*(.*)$/i.exec(mark) ?? [];
  if (sting !== undefined) {
    const own = sting.trim().toLowerCase() || "doom";
    const name = Object.hasOwn(PLAYED, own) ? own : soundOf(sting);
    return Object.hasOwn(PLAYED, name) ? { name, wait: PLAYED[name].wait! } : { wrong: `no sting "${sting}"`, fix: Object.keys(PLAYED).join(", ") };
  }
  // the plain name of a sting is enough, but not every word that may also mean one
  const plain = mark.trim().toLowerCase();
  if (Object.hasOwn(PLAYED, plain)) return { name: plain, wait: PLAYED[plain].wait! };
  const name = soundOf(mark.replace(/^(?:the\s+)?(?:audience|crowd|everybody|everyone)\s+/i, ""));
  return Object.hasOwn(ALONE, name) ? { name, wait: ALONE[name].wait! } : undefined;
}

/** Letters a second. */
export const TYPED = 22;
/** What is seen again goes at this share of its speed. */
export const SLOW = 0.5;
/** For how long it is seen, in a scene that begins at `start`. */
export const rerun = ({ t, seconds = 0 }: Pick<Direction, "t" | "seconds">, start: number): number => (t - Math.max(start, t - seconds)) / SLOW;
/** How long it takes to see what a mark writes or shows. */
export function lasts(one: Direction, start: number): number {
  const { verb, says = [], seconds } = one;
  const letters = says.join(" ").length;
  if (seconds === 0) return 0;
  return verb === "replay" ? rerun(one, start) + 0.4 : verb === "place" ? letters / TYPED + 1.4 : verb === "message" || verb === "name" || (verb === "freeze" && letters) ? 1.4 + letters * 0.05 : verb === "score" || verb === "flash" ? 1.2 : verb === "later" ? 1.4 + letters * 0.045 : 0;
}

/** What is asked for, by the words that people use for it. */
const WRITTEN: [RegExp, Direction["verb"]][] = [
  [/^(?:name(?: ?tag| ?plate)?|lower[ -]third|who is it|caption)$/, "name"], [/^(?:(?:time and )?place|location|dateline|place and time)$/, "place"], [/^(?:(?:text |phone )?messages?|text|sms|chat)$/, "message"],
  [/^(?:timer|count ?down|stopwatch)$/, "timer"], [/^(?:score(?: ?board)?|points)$/, "score"], [/^(?:(?:photo |camera )?flash(?: ?bulb)?|snapshot)$/, "flash"], [/^(?:freeze(?:[ -]?frame)?|frozen|unfreeze|record scratch)$/, "freeze"],
  [/^(?:(?:instant |action )?replay|slow[ -]?mo(?:tion)?)$/, "replay"], [/^glamou?r(?: shot)?$/, "glamour"],
];
const OFF = /^(?:off|out|end|gone|none|over|stop|back)$/i;
/** "30", "1:30", "2 min": in seconds. */
function secondsIn(text: string): number {
  const [, m, s, n, unit] = /^(?:(\d+):(\d\d)|(\d+(?:\.\d+)?)\s*(s|sec|secs|seconds?|m|min|mins|minutes?)?)$/i.exec(text.trim()) ?? [];
  return m ? Number(m) * 60 + Number(s) : n ? Number(n) * (/^m/i.test(unit ?? "") ? 60 : 1) : NaN;
}

/** What a mark writes on the picture, or does with all of it: {name: Ana Lee | Night cook}, {timer 30}, {freeze Cook | That is me}. What ends has
 *  0 `seconds`. */
export function writtenBy(scene: Scene, mark: string, find: (scene: Scene, name: string) => Item | undefined, names: string): Omit<Direction, "t"> | Wrong | undefined {
  // {freeze frame Cook} and {slow motion 3} begin with two words, {time and place: ...} with three
  const read = [3, 2, 1].map((n) => finds(new RegExp(`^((?:[a-z-]+\\s+){${n - 1}}[a-z-]+)(?:\\s*:\\s*|\\s+|(?=\\|)|$)(.*)$`, "i"), mark)).find(([, key]) => key && WRITTEN.some(([test]) => test.test(key.toLowerCase())));
  if (!read) return undefined;
  const [key, what] = [read[1]!.toLowerCase(), read[2]!.trim()];
  const verb = WRITTEN.find(([test]) => test.test(key))![1];
  const says = what.split(/\s*\|\s*/).map((part) => part.trim());
  const ends = OFF.test(what) || key === "unfreeze";
  if (verb === "flash") return { verb, items: [] };
  if (verb === "freeze" || verb === "replay") {
    if (/^(?:clip|photos)$/.test(scene.kind)) return { wrong: `not in ${scene.kind === "clip" ? "a recording" : "photos"}`, fix: "it is for what the skill draws itself" };
    if (ends) return { verb, items: [], seconds: 0 };
  }
  if (verb === "replay") {
    const seconds = what ? secondsIn(what.replace(/^(?:the last|of the last)\s+/i, "")) : 3;
    return seconds >= 1 && seconds <= 10 ? { verb, items: [], seconds } : { wrong: "how much of it?", fix: "{replay 3}: the last 3 seconds, at half their speed; 1 to 10" };
  }
  if (verb === "freeze" || verb === "glamour") {
    if (ends) return { verb, items: [], grade: "own" };
    const whom = says[0].replace(/^(?:on|for)\s+(?:the\s+)?/i, "");
    const item = whom ? find(scene, whom) : undefined;
    if (whom && !item) return { wrong: `nothing is called "${whom}"`, fix: `items here: ${names}` };
    return { verb, items: item ? [item] : [], ...(verb === "glamour" ? { grade: "glamour" } : { says: says.slice(1).filter(Boolean) }) };
  }
  if (ends) return { verb, items: [], seconds: 0 };
  if (verb === "timer") {
    const seconds = secondsIn(what);
    return seconds > 0 && seconds <= 5999 ? { verb, items: [], seconds } : { wrong: "from what does it count down?", fix: "{timer 30}, {timer 2 min} or {timer 1:30}" };
  }
  if (verb === "score") {
    const rows = listed(what, /\s*[,|]\s*/).map((row) => /^(.*?)\s*:?\s*([-+]?[\d.,]+\s*%?)$/.exec(row));
    return rows.length <= 4 && rows.every((row) => row?.[1]) ? { verb, items: [], says: rows.flatMap((row) => [row![1], row![2]]) } : { wrong: "who has how many points?", fix: "{score: Ana 2, Ben 1}, for up to four" };
  }
  if (verb === "message") {
    const [who = "", text = what] = says.length > 1 ? [says[0], says.slice(1).join(" ")] : finds(/^([^:]{1,24}):\s+(.+)$/, what).slice(1);
    return text ? { verb, items: [], says: [who, text] } : { wrong: "what does it say?", fix: "{message: Ben | Where are you?}, and {message: me | On my way}" };
  }
  const parts = says.filter(Boolean);
  if (parts.length && parts.length < 4) return { verb, items: [], says: verb === "name" ? [parts[0], parts.slice(1).join(", ")] : parts };
  return verb === "name" ? { wrong: "whose name?", fix: "{name: Ana Lee | Night cook}" } : { wrong: "where is it?", fix: "{place: Harbour | 6:42 am}" };
}
