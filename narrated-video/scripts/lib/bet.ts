// `bet:` lets viewers say what they think before the film does. The film itself does not change: on the page it waits at a
// word until somebody has chosen, and reminds them of it when the answer comes, in the same scene or a later one.
import { mentions, says } from "./match.ts";
import type { Problems } from "./problems.ts";
import { floorOf } from "./scenes/common.ts";
import type { Bet, Mark, Rect, Scene, Word } from "./types.ts";

const RIGHT = /\s*(?:✓|✔|✅|\[x\]|\((?:right|correct)\))\s*/i;

/** Reads `bet: How long is the average wait? 4 s, 5 s, 6 s | 5 s`. */
export function readBet(scene: Scene, problems: Problems): void {
  const { bet: text } = scene.opts;
  // it changes nothing that can be seen
  delete scene.opts.bet;
  if (text === undefined) return;
  const [, asks = "", rest] = /^(.*\?)?\s*(.*)$/.exec(text)!;
  const [list, last] = rest.split("|").map((part) => part.trim());
  const parts = list.split(/,\s+(?:or\s+)?|\s+or\s+/).flatMap((part, _, all) => (all.length > 1 ? [part] : part.split(","))).map((part) => part.trim()).filter(Boolean);
  const answers = parts.map((part) => part.replace(RIGHT, ""));
  const right = last ? (answers.find((answer) => answer.toLowerCase() === last.toLowerCase()) ?? last) : answers[parts.findIndex((part) => RIGHT.test(part))];
  const wrong = answers.length < 2 || answers.length > 5 ? `bet: ${text} has ${answers.length} ${answers.length === 1 ? "answer" : "answers"} to choose from` : right && !answers.includes(right) ? `bet: "${right}" is none of the answers` : "";
  if (wrong) problems.error("option", scene.line, wrong, "write it like: bet: How long will you wait? 4 s, 5 s, 6 s | 5 s   with two to five answers and then the right one");
  scene.bet = { asks: asks || "Your guess?", answers, right, stop: NaN };
  // in another scene it has no meaning, and says so like any other option that there is not
  const { focus } = scene.opts;
  if (scene.kind !== "custom" || focus === undefined) return;
  delete scene.opts.focus;
  const [, cols, rows = "1"] = /^(\d)(?:\s*(?:x|×|by|\*)\s*(\d))?$/i.exec(focus.trim()) ?? [];
  if (Number(cols) * Number(rows) >= answers.length) scene.bet.grid = [Number(cols), Number(rows)];
  else problems.error("option", scene.line, cols ? `focus: ${focus} has fewer pictures than there are answers` : `focus: ${focus} is no number of pictures`, "write how many stand side by side and in how many rows: focus: 2 x 2");
}

/** The boxes of the pictures, in the units of the pen: they fill all of the sheet above the captions. */
export function partsOf([cols, rows]: [number, number], width: number, height: number, captions: boolean): Rect[] {
  const k = 1080 / Math.min(width, height);
  const sheet = { W: width * k, H: height * k };
  const [w, h] = [sheet.W / cols, (captions ? floorOf(sheet) : sheet.H) / rows];
  return Array.from({ length: cols * rows }, (_, i) => ({ x: (i % cols) * w, y: Math.floor(i / cols) * h, w, h }));
}

/** Without {bet} in the narration, the film waits behind the question that it asks, or else behind the last one in the scene, or at its end. "The
 *  club? Just six." asks nothing. */
export function placeBet(scene: Scene, marks: Mark[]): void {
  if (!scene.bet || marks.some((mark) => mark.scene === scene.index && mark.verb === "bet")) return;
  if (!scene.prose.length) return;
  const { asks } = scene.bet;
  const all = scene.prose.flatMap((text, paragraph) => [...text.matchAll(/[^.!?…]*\?+["”’)]*/g)].map(({ 0: said, index }) => ({ paragraph, end: index + said.length, said: said.replace(/\{[^{}]*\}/g, " ").trim() })));
  const { paragraph, end } = all.findLast(({ said }) => says(said, asks, 0.6)) ?? all.findLast(({ said }) => said.split(/\s+/).length > 2) ?? all.at(-1) ?? { paragraph: scene.prose.length - 1, end: scene.prose.at(-1)!.length };
  const cue = `{cue:m${marks.push({ scene: scene.index, item: null, verb: "bet", arg: "", line: scene.line }) - 1}}`;
  const text = scene.prose[paragraph];
  scene.prose[paragraph] = `${text.slice(0, end)} ${cue} ${text.slice(end)}`.trim();
}

/** Finds the silence in which the film waits, and the word with which it gives the answer. */
export function setBet(bet: Bet, words: Word[], problems: Problems, line: number): void {
  const spoken = words.filter(({ w }) => w);
  const before = spoken.findLast(({ s }) => s < bet.stop - 0.01);
  bet.stop = Math.max(0.1, Math.min(bet.stop - 0.05, (before?.e ?? bet.stop) + 0.25));
  if (bet.told === undefined && bet.grid) return void problems.warn("unsaid", line, "focus: nothing says when all of the pictures are to be seen again", "put {answer} before the word at which the view goes back, in this scene or a later one");
  if (bet.told !== undefined || !bet.right) return;
  // "Five seconds!" says "5 s", at the word that tells it from the other answers
  const told = mentions(bet.answers, spoken, bet.stop, Infinity).find(({ which }) => bet.answers[which] === bet.right);
  if (told) bet.told = told.t + 0.4;
  else problems.warn("unsaid", line, `bet: nobody says "${bet.right}" after the film has waited`, "put {answer} before the word that gives it away, in this scene or a later one");
}
