// The times of a day: what "- 9:00-9:15 Standup" says, how long it is from the end of one appointment to the next, and how
// people say that.
import type { Item, Scene } from "./types.ts";

const POINT = String.raw`(?:\d{1,2}(?:[:.h]\d{2})?(?:\s?[ap]\.?m\b\.?)?|noon|midday|midnight)`;
const SPAN = new RegExp(String.raw`^(?:(?:at|from)\s+)?(${POINT})(?:\s*(?:[-–—]|to\b|until\b|till\b)\s*(${POINT})|\s*\+\s*(\d[\d.]*(?:\s*(?:h(?:(?:ou)?rs?)?|m(?:in(?:ute)?s?)?)\b)?))?\s*[:,–—-]?(?:\s+|$)`, "i");
/** "15 min", "1 h 30 min", "(1.5 hours)" */
const LONG = /^\(?(?=\d)(?:(\d+(?:\.\d+)?)\s*h(?:(?:ou)?rs?)?)?\s*(?:(\d+)\s*(?:m(?:in(?:ute)?s?)?)?)?\)?$/i;

/** Minutes after midnight, and whether it says which half of the day it means. */
export interface Time { at: number; sure: boolean; half: boolean }
export function timeOf(text: string): Time | undefined {
  if (/^(?:noon|midday)$/i.test(text)) return { at: 720, sure: true, half: false };
  if (/^midnight$/i.test(text)) return { at: 1440, sure: true, half: false };
  const [, h, m = "0", half] = /^(\d{1,2})(?:[:.h](\d{2}))?\s?(?:([ap])\.?m\.?)?$/i.exec(text) ?? [];
  if (!h || +h > 24 || +m > 59 || (half && (+h > 12 || !+h))) return undefined;
  return { at: (half ? (+h % 12) + (/p/i.test(half) ? 12 : 0) : +h) * 60 + +m, sure: Boolean(half) || +h > 12 || h[0] === "0", half: Boolean(half) };
}

/** What stands in front of an appointment: when it begins, and when it ends if the script says so. */
export interface Hours { from: Time; to?: Time; long?: number }
export const minutesIn = (text: string): number => {
  const [, h, m] = LONG.exec(text.trim()) ?? [];
  return h || m ? Math.round(Number(h ?? 0) * 60 + Number(m ?? 0)) : NaN;
};
export function takeHours(text: string): { hours: Hours; rest: string } | undefined {
  const [all = "", a = "", b, more] = SPAN.exec(text) ?? [];
  const [from, to] = [timeOf(a), b ? timeOf(b) : undefined];
  if (!from || (b && !to)) return undefined;
  const long = more ? minutesIn(/[a-z]/i.test(more) ? more : `${more} min`) : undefined;
  return { hours: { from, to, long: long && long > 0 ? long : undefined }, rest: text.slice(all.length) };
}

/** Puts the appointments of a scene on one line of time. "2:00" after "12:00" is in the afternoon, and 0:45 after 23:35 on the next day. */
export function settleHours(items: Item[]): void {
  const all = items.flatMap(({ hours }) => (hours ? [hours.from, ...(hours.to ? [hours.to] : [])] : []));
  const halves = all.some(({ half }) => half);
  // 14:00 or 09:00 somewhere: then 2:00 is at night
  const twelve = halves || !all.some(({ at, sure }) => sure && at !== 720 && at !== 1440);
  const words = (at: number) => {
    const [h, m] = [Math.floor(at / 60) % 24, String(at % 60).padStart(2, "0")];
    return halves || (twelve && all.some(({ at }) => at !== 720)) ? `${h % 12 || 12}:${m}${halves ? (h < 12 ? " AM" : " PM") : ""}` : `${h}:${m}`;
  };
  let [last, first, past] = [-1, Infinity, 0];
  for (const item of items) {
    const { from, to, long } = item.hours!;
    let { at } = from;
    if (!from.sure && twelve) {
      // "9-10 am": the end says it for both
      if (to?.half) at = [at + 720, at].find((x) => x < to.at) ?? at;
      else if (last >= 0 ? at < last && at + 720 >= last : at < 300) at += 720;
    }
    // a night shift goes on after midnight, but who lists 18:00 before 9:00 has only told the evening first
    if (at < last && last >= 960 && at + 1440 - last <= 600) past = 1440;
    if (at + past - first < 1440) at += past;
    first = Math.min(first, at);
    let end = long ? at + long : to?.at;
    while (end !== undefined && end <= at) end += to && !to.sure && twelve ? 720 : 1440;
    Object.assign(item, { clock: { at, ...(end !== undefined && { to: end, written: words(end) }) }, when: words(at) });
    last = at;
  }
}

const NUMBERS = "no one two three four five six seven eight nine ten eleven twelve".split(" ");
/** "75 minutes", "two and a half hours" */
export function longSaid(minutes: number): string {
  const [h, m] = [Math.floor(minutes / 60), minutes % 60];
  if (minutes < 120) return minutes === 1 ? "one minute" : `${minutes} minutes`;
  const hours = NUMBERS[h] ?? String(h);
  return !m ? `${hours} hours` : m === 30 ? `${hours} and a half hours` : `${hours} hours and ${m} minutes`;
}
/** The same for the eye, in the form that `all` of the minutes will have. */
export const longShown = (minutes: number, all = minutes): string => (all < 120 ? `${minutes} ${minutes === 1 ? "minute" : "minutes"}` : all === minutes && all % 60 === 0 ? `${all / 60} hours` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`);

export const appointments = (scene: Scene): Item[] => scene.items.filter(({ clock }) => clock).sort((a, b) => a.clock!.at - b.clock!.at);

/** The free time that a {gap} means: after or before the one it names, or else beside the one that the voice has just named. */
export function gapOf(scene: Scene, side: string, named: Item | undefined, before: string, after: string): NonNullable<Item["gap"]> | { wrong: string; fix: string } {
  const all = appointments(scene);
  const gaps = all.slice(0, -1).flatMap((from, i) => {
    const to = all[i + 1];
    // something that began earlier may go on for longer
    const longest = all.slice(0, i + 1).reduce((a, b) => ((b.clock!.to ?? 0) > (a.clock!.to ?? 0) ? b : a));
    const at = longest.clock!.to ?? Infinity;
    return from.clock!.to !== undefined && to.clock!.at > at ? [{ from, to, at, since: longest.clock!.written!, minutes: to.clock!.at - at }] : [];
  });
  const busy = (from: Item) => {
    const i = all.indexOf(from);
    const [to, longest] = [all[i + 1], all.slice(0, i + 1).reduce((a, b) => ((b.clock!.to ?? 0) > (a.clock!.to ?? 0) ? b : a))];
    const instead = gaps.length ? `there is some after ${gaps.map(({ from }) => from.label).join(", ")}` : "correct the times, or say it without {gap}";
    if (!to) return { wrong: `nothing comes after "${from.label}"`, fix: instead };
    return { wrong: `there is no free time after "${from.label}"${longest === from ? `, which ends at ${from.clock!.written}` : `, for "${longest.label}" goes on until ${longest.clock!.written}`}: "${to.label}" begins at ${to.when}`, fix: instead };
  };
  const endless = (item?: Item) => (item ? { wrong: `nobody knows when "${item.label}" ends`, fix: `say how long it takes: - ${item.when} +30 ${item.label}. Or leave {gap} out` } : { wrong: "nothing here ends before something else begins", fix: "it takes two appointments, and the end of the first: - 9:00-9:15 Standup" });
  if (named) {
    const gap = gaps.find(({ from, to }) => (side === "before" ? to : from) === named);
    const first = side === "before" ? all[all.indexOf(named) - 1] : named;
    if (gap) return gap;
    if (first && first.clock!.to === undefined) return endless(first);
    return first ? busy(first) : { wrong: `nothing comes before "${named.label}"`, fix: "say it without {gap}" };
  }
  const place = (text: string, item: Item) => text.toLowerCase().lastIndexOf(item.label.toLowerCase());
  // "after the lamp test you have {gap}" means no other gap, also when there is none
  const plain = before.replace(/\{[^{}]*\}/g, (mark) => " ".repeat(mark.length));
  const sentence = plain.slice(plain.search(/[^.!?]*$/));
  const [meant] = all.filter((item) => place(sentence, item) >= 0).sort((a, b) => place(sentence, b) - place(sentence, a));
  if (meant && !gaps.some(({ from }) => from === meant)) return meant.clock!.to === undefined ? endless(meant) : busy(meant);
  const [said] = gaps.filter(({ from }) => place(before, from) >= 0).sort((a, b) => place(before, b.from) - place(before, a.from));
  const [next] = gaps.filter(({ to }) => place(after, to) >= 0).sort((a, b) => place(after, a.to) - place(after, b.to));
  if (said ?? next ?? gaps.length === 1) return said ?? next ?? gaps[0];
  return gaps.length ? { wrong: "there are several gaps", fix: `say which: ${gaps.map(({ from }) => `{gap after ${from.label}}`).join(" or ")}` } : endless(all.slice(0, -1).find(({ clock }) => clock!.to === undefined));
}
