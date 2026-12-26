// `if: 90 %` under the title of a scene: on the page, only those see it who gave this answer to the question right before it. The film
// itself shows all of these scenes in a row. So each of them has to be true for everybody, and what comes after them clear to those who saw none.
import { nearest, type Problems } from "./problems.ts";
import type { Plan } from "./timeline.ts";
import type { Scene, Video } from "./types.ts";

/** As long as this, the scene before still shines through the next one. Whoever comes from elsewhere arrives when it is gone. */
export const ARRIVES = 0.6;

/** What can be answered, with all the names that an answer has. */
const answersOf = ({ bet, kind, items }: Scene): { names: string[]; right: boolean }[] =>
  bet ? bet.answers.map((name) => ({ names: [name], right: name === bet.right })) : kind === "question" ? items.map(({ label, icon, correct }, i) => ({ names: [label || icon, "ABCDEF"[i]], right: Boolean(correct) })) : [];

/** "90%" is "90 %". */
const plain = (name: string) => name.toLowerCase().replace(/[\s."“”']+/g, "");

/** Reads `if: 90 %` or `if: 4 s, 5 s`. */
export function readWay(scene: Scene, all: Scene[], problems: Problems): void {
  const { if: text } = scene.opts;
  // like the question, it changes nothing in the picture
  delete scene.opts.if;
  if (text === undefined) return;
  const asked = all.slice(0, scene.index).findLast(({ way }) => !way);
  const answers = asked ? answersOf(asked) : [];
  const read = (parts: string[]) => parts.map((part) => answers.findIndex(({ names }) => names.some((name) => plain(name) === plain(part))));
  const parts = text.split(/,\s+(?:or\s+)?|\s+or\s+/).filter(Boolean);
  const of = [parts, text.split(",")].map(read).find((found) => found.length && !found.includes(-1));
  scene.way = { asked: asked?.index ?? -1, of: of ?? [] };
  const wrong = (why: string, fix: string) => problems.error("option", scene.line, `if: ${text} ${why}`, fix);
  const names = answers.map(({ names }) => names[0]);
  const unknown = parts[read(parts).indexOf(-1)] ?? "";
  if (!answers.length) wrong("comes after no question", "put it right behind the scene with the bet: that it answers; several scenes with if: may follow each other");
  else if (asked!.bet?.grid) wrong("and focus: both do something with the answer", "take out one of the two");
  else if (!of) wrong(`is none of the answers${names.includes(nearest(unknown, names)) ? `; perhaps ${nearest(unknown, names)}` : ""}`, `write one of: ${names.join(", ")}`);
  else if (scene.bet || scene.kind === "question") wrong("stands in a scene that asks something itself", "ask that in the next scene without if:, where everybody meets again");
  else if (of.some((n) => answers[n].right)) problems.warn("way", scene.line, `if: ${text} is right`, "whoever knew it goes straight on to the scene that shows why, so leave this one out; or take if: away, and everybody sees it");
}

/** After the scenes for some there has to be one for all. */
export function checkWays(scenes: Scene[], problems: Problems): void {
  const last = scenes.at(-1);
  if (last?.way) problems.error("option", last.line, "the film ends with a scene that only some see on the page (if:)", "add one after it for everybody: it shows what is true, and {answer} belongs there");
}

/** What everybody who sees this scene has seen before it. What happens in a scene with `if:` has only happened there. */
export const seenBefore = ({ index, way }: Scene, all: Scene[]): Scene[] => all.slice(0, index).filter((one) => !one.way || (way?.asked === one.way.asked && way.of.every((n) => one.way!.of.includes(n))));

/** "If you said 90 %", or nothing. */
export function wayOf({ way }: Scene, scenes: Scene[]): string {
  const answers = way && scenes[way.asked] ? answersOf(scenes[way.asked]) : [];
  return answers.length ? `If you said ${way!.of.map((n) => answers[n].names[0]).join(" or ")}` : "";
}

/** For each answer to the question of a scene, where the film leaves its order, and where it goes on: seconds, one pair after the other. */
export function waysOf(scene: Scene, { scenes }: Video, { words }: Plan): [from: number, to: number][][] {
  const own = scenes.filter(({ way }) => way?.asked === scene.index);
  const all = scenes[scene.index + own.length + 1];
  if (!own.length || !all) return [];
  const spoken = words.filter(({ w }) => w);
  // the silence after a bet is for those who only have the film
  const { bet } = scene;
  const over = bet && !spoken.some(({ s }) => s >= bet.stop && s < scene.end) ? bet.stop : scene.end - 0.05;
  return answersOf(scene).map((_, answer) => {
    const path = [scene, ...own.filter(({ way }) => way!.of.includes(answer)), all];
    return path.slice(1).flatMap((next, i): [number, number][] => {
      const from = i ? path[i].end - 0.05 : over;
      // to the scene right behind it, the picture dissolves by itself
      if (next.index === path[i].index + 1) return from < next.start - 0.1 ? [[from, next.start]] : [];
      const first = spoken.find(({ s }) => s >= next.start)?.s ?? Infinity;
      return [[from, next.opts.enter === "cut" ? next.start : Math.max(next.start, Math.min(next.start + ARRIVES, first - 0.06))]];
    });
  });
}
