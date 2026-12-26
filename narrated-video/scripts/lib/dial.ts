// `dial:` gives viewers a value that they can turn on the page. It shows nothing that is not in the film: every stop is a
// moment at which the picture has come to rest, so the page only has to go there, and back again.
import { numberIn, onOneScale } from "./numbers.ts";
import { type Problems, nearest } from "./problems.ts";
import type { Dial, Scene } from "./types.ts";

/** How long the picture takes from one value to the next, at most. */
const MOVE = 0.45;
/** Until an item that has just come can be looked at. */
const COME = 0.9;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Reads `dial: Share of flat roads: 10 {change}, 20, 30 {tie}`, or `dial: Year`, which stops at every item. */
export function readDial(scene: Scene, problems: Problems): void {
  const { dial: text, try: task } = scene.opts;
  // they change nothing that can be seen
  delete scene.opts.dial;
  delete scene.opts.try;
  if ((text === undefined && task === undefined) || (/^(?:off|no|none)$/i.test(text ?? "") && scene.kind !== "race")) return;
  if (scene.kind === "race" && (!text || !text.includes(":"))) {
    // its clock is a dial of its own
    const [what = "", goal] = (task ?? "").split("|").map((part) => part.trim());
    scene.dial = { name: text ?? "", stops: [], ...(task && { task: what, goal }) };
    return;
  }
  const wrong = (message: string, fix = "write it like: dial: Share of flat roads: 10 {change}, 20, 30 {tie}   with {change} and {tie} in the narration; or dial: Year   to stop at every item") => problems.error("option", scene.line, message, fix);
  if (!text) return wrong("try: needs a dial: that the viewer can turn");
  const [, name, list] = /^([^:{}]*?)\s*(?::\s*(.*))?$/.exec(text) ?? [, "", text];
  const parts = !list ? [] : /,\s/.test(list) ? list.split(/,\s+/) : list.split(",");
  const stops: Dial["stops"] = list
    ? parts.map((part) => {
      const [, says, mark = ""] = /^(.*?)\s*(?:\{([^{}]*)\})?\s*$/.exec(part)!;
      return { says: says || mark, value: NaN, mark, item: scene.items.find((item) => mark && same(item.label || item.icon, mark)), t: NaN };
    })
    : scene.items.filter(({ from, hidden }) => !from && !hidden).map((item) => ({ says: item.label || item.icon, value: NaN, mark: "", item, t: NaN }));
  if (stops.length < 2) return wrong(`dial: ${text} has ${stops.length ? "one stop" : "no stops"}, and nothing can be turned`);
  const values = stops.map(({ says }) => numberIn(says));
  stops.forEach((stop, i) => (stop.value = values.some(Number.isNaN) ? i : values[i]));
  const [what, goal] = (task ?? "").split("|").map((part) => part.trim());
  if (goal && !stops.some(({ says }) => same(says, goal))) wrong(`try: the dial never stops at "${goal}"`, `stops: ${stops.map(({ says }) => says).join(", ")}`);
  scene.dial = { name: /^(?:yes|on|true)$/i.test(name) ? "" : name, stops, ...(what && { task: what, goal }) };
}

/** The place of the stop that a mark in the narration belongs to, or -1. */
export const stopOf = (scene: Scene, mark: string): number => scene.dial?.stops.findIndex((stop) => !stop.item && stop.mark && same(stop.mark, mark)) ?? -1;

/** Says which stops wait for a word that never comes. */
export function checkDial(scene: Scene, told: string, problems: Problems): void {
  const marks = [...told.matchAll(/\{([^{}]*)\}/g)].map(([, mark]) => mark);
  for (const { mark, item } of scene.dial?.stops ?? []) if (mark && !item && !marks.some((x) => same(x, mark))) problems.error("option", scene.line, `dial: {${mark}} is nowhere in the narration`, `put {${mark}} before the word with which this value comes${nearest(mark, marks) ? `, or did you mean {${nearest(mark, marks)}}` : ""}`);
}

/** Gives a time to every stop. Those without a word of their own share the time between their neighbours. */
export function setDial(scene: Scene, from: number): void {
  const stops = scene.dial?.stops ?? [];
  for (const stop of stops) if (stop.item) stop.t = stop.item.cue;
  if (stops.length && Number.isNaN(stops[0].t)) stops[0].t = scene.start;
  for (let i = 1; i < stops.length; i++) {
    if (!Number.isNaN(stops[i].t)) continue;
    let j = i;
    while (j < stops.length && Number.isNaN(stops[j].t)) j++;
    const [a, b] = [Math.max(from, stops[i - 1].t), stops[j]?.t ?? Math.max(scene.spoken[1], stops[i - 1].t + 0.8 * (j - i + 1))];
    // the last one comes with the last word, not a step before it
    const steps = j - i + (stops[j] ? 1 : 0);
    for (let k = i; k < j; k++) stops[k].t = a + ((b - a) * (k - i + 1)) / Math.max(1, steps);
    i = j;
  }
}

/** How long the picture takes to get to a stop: it has to rest there, before it goes on. */
export function moveTo(stops: Dial["stops"], i: number): number {
  const gap = Math.min(...stops.map(({ t }) => t - stops[i].t).filter((gap) => gap > 0), Infinity);
  return Math.min(MOVE, gap * 0.6);
}

/** The moments at which the picture rests at each stop. */
export function rests(scene: Scene): { t: number; says: string }[] {
  const { stops } = scene.dial!;
  return stops.map((stop, i) => {
    // the camera may get there only after the word
    const look = stop.item && scene.camera.find(({ item, t }) => item === stop.item && t > stop.t - 1.5);
    const from = Math.max(stop.t, look?.t ?? 0);
    const next = Math.min(...[...stops.map(({ t }) => t), ...scene.camera.map(({ t }) => t), ...(look ? [] : scene.items.map(({ cue }) => cue))].filter((t) => t > from + 0.05), scene.end);
    return { says: stop.says, t: Math.max(scene.start, Math.min(from + (look ? 2 : stop.item ? COME : moveTo(stops, i) + 0.08), next - 0.06)) };
  });
}

/** Where the viewer has to get to, in a race: the stop whose value is closest to what is asked for. */
export function goalOf(says: string[], goal: string | undefined, unit?: string): number {
  if (!goal) return -1;
  const exact = says.findIndex((x) => same(x, goal));
  if (exact >= 0) return exact;
  const scale = onOneScale([...says, goal], unit);
  if ("wrong" in scale) return -1;
  const wanted = scale.values.at(-1)!;
  const off = says.map((_, i) => Math.abs(scale.values[i] - wanted));
  return off.indexOf(Math.min(...off));
}
