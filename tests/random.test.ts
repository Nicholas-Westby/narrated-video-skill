// Random scripts for every kind of scene that is drawn from text, in every size and look. What the reader accepts has to be
// drawn, however odd it is: without a crash, and with real numbers. The scripts are the same in every run.
// Others: SEED=7 node --test tests/random.test.ts
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { it } from "node:test";
import { createSurface } from "../narrated-video/scripts/lib/canvas.ts";
import { Composer } from "../narrated-video/scripts/lib/compose.ts";
import { SOUND_NAMES } from "../narrated-video/scripts/lib/effects.ts";
import { KINDS, MOVES, SIZES } from "../narrated-video/scripts/lib/kinds.ts";
import { lintPicture } from "../narrated-video/scripts/lib/lint.ts";
import { Problems } from "../narrated-video/scripts/lib/problems.ts";
import { LOOK_NAMES } from "../narrated-video/scripts/lib/styles.ts";
import { drawing, errors, planned, temporary } from "./tools.ts";

let state = Number(process.env.SEED ?? 1);
const random = () => (state = (state * 1_103_515_245 + 12_345) & 0x7fffffff) / 0x7fffffff;
const int = (from: number, to: number) => from + Math.floor(random() * (to - from + 1));
const pick = <T>(list: readonly T[]): T => list[int(0, list.length - 1)];
const maybe = (chance: number, text: () => string) => (random() < chance ? text() : "");
const many = (from: number, to: number, text: (i: number) => string) => Array.from({ length: int(from, to) }, (_, i) => text(i));

const WORDS = "cache server the of a memory request latency Donaudampfschifffahrtsgesellschaft customer queue disk page key 42 3.5% $1,200 naïve I it and slow configuration-management x 24/7".split(" ");
const ICONS = ["🍳", "👩‍🍳", "🔑", "🙂", "🐢", "💾", "📦", "⚙️", "🐘", "☕"];
const words = (from: number, to: number) => many(from, to, () => pick(WORDS)).join(" ");
const name = () => words(1, pick([1, 2, 5, 14]));
const icon = (chance = 0.6) => maybe(chance, () => `${pick(ICONS)} `);
/** What an edit scene has for a title. */
const change = () => `${maybe(0.8, () => `${words(1, pick([3, 9, 20]))}${pick([" ", " ", ""])}`)}[${words(0, 4)} -> ${words(0, 5)}${pick([1, 2, 3])}]${pick(["", ".", " ", "s "])}${maybe(0.6, () => words(1, 9))}`;
const detail = (chance = 0.5) => maybe(chance, () => ` | ${words(1, 9)}`);
/** Who speaks in the script that is being written, besides the narrator. */
let cast: string[] = [];
const PEOPLE = ["Ana", "Ben", "Ana Maria", "José", "Dr. Lee", "O'Neil", "R2-D2", "The Fox", "42"];
const TURNS = [(who: string) => `${who}: `, (who: string) => `**${who}:** `, (who: string) => `${who} (quietly): `, (who: string) => `🙂 ${who}: `, (who: string) => `[${who}] `, (who: string) => `${who}:\n`, (who: string) => `${who} — `, (who: string) => `${who} and ${cast[0]}: `];
const turn = () => (cast.length ? maybe(0.4, () => `\n\n${pick(TURNS)(pick([...cast, "Narrator", "Remember", "One more thing"]))}`) : "");
/** Whether the film has a last scene to which a slip can lead. */
let ahead = false;
/** What television does at a word, in any scene, and what a slip says. */
const show = () => (ahead && random() < 0.2 ? `later: Much later${detail()}` : pick([`aside: ${words(1, 12)}`, "flash", "replay 2", "replay", "freeze", `freeze | ${words(1, 5)}`, "freeze off", `name: ${words(1, 3)} | ${words(1, 5)}`, `place: ${words(1, 4)}${detail()}`, `message: Ana | ${words(1, 12)}`, `message: me | ${words(1, 5)}`, "message off", "timer 5", "timer 2 min", "timer off", "score: Ana 2, Ben 1", "glamour", "glamour off", "grade: noir",
  "grade: none", "overlay: vhs", "overlay: rec", "overlay: off", "laugh", "applause", "sting: doom", "news", "light: night", "weather: snow"]));
const said = (mark = () => "next", tv = show) => many(1, 5, () => `${turn()}${maybe(0.5, () => `{${mark()}} `)}${maybe(0.12, () => `{${tv()}} `)}${maybe(0.1, () => `{sound: ${pick(SOUND_NAMES)}} `)}${words(2, 12)}.`).join(" ");
const PHOTOS = { "wide.png": [90, 60], "tall.png": [30, 90], "strip.png": [200, 11], "dot.png": [1, 1] };
const points = (most: number, line = () => `${icon()}${name()}${detail()}`) => many(1, most, () => `- ${line()}\n`).join("");

const BODY: Record<string, () => string> = {
  title: () => `${maybe(0.5, () => "icon: 🐢\n")}\n${said(() => "pause 1")}`,
  postcard: () => `${maybe(0.4, () => `bg: ${pick(["city", "sea", "castle", "space"])}\n`)}${maybe(0.3, () => "sting: scene\n")}${many(0, 5, () => `- ${pick(ICONS)} ${name()} at ${int(0, 100)}\n`).join("")}\n${maybe(0.4, () => said(() => "pause 1"))}`,
  words: () => `${many(0, 3, () => `- ${pick(ICONS)} ${words(1, 3)}\n`).join("")}\n${said(() => pick(["pause 1", "next"]))} **${words(1, 4)}** ${words(1, 9)}. ${maybe(0.5, () => `*${words(1, 2)}*!`)}`,
  list: () => `${maybe(0.3, () => "style: rows\n")}${points(8)}\n${said()}`,
  steps: () => `${points(8)}\n${said()}`,
  recap: () => `${points(6)}\n${said()}`,
  flow: () => {
    const boxes = many(1, 9, (i) => `${name()} ${i}`);
    return `layout: ${pick(["auto", "row", "column", "circle", "hub"])}\n${boxes.map((box) => `- ${icon()}${box}\n`).join("")}${many(0, 9, () => `- ${pick(boxes)} -> ${pick(boxes)}: ${words(1, 4)}\n`).join("")}\n${said(() => pick(boxes))}`;
  },
  stage: () => {
    const actors = [...many(1, 8, (i) => `${name()} ${i}`), ...(cast.length ? [pick(cast)] : [])];
    const place = (i: number) => pick([`at ${int(-10, 110)}`, `at ${int(0, 100)},${int(0, 100)}`, "", ...(i ? [`on ${actors[int(0, i - 1)]}`, `at ${actors[int(0, i - 1)]}`] : [])]);
    const shots = () => pick([`cut ${pick(actors)}`, `cut ${pick(actors)}, ${pick(actors)}`, "wide", `snap ${pick(actors)}`, `whip ${pick(actors)}`, `split ${pick(actors)}, ${pick(actors)}`, "split off", `freeze ${pick(actors)} | ${words(1, 6)}`, `glamour ${pick(actors)}`]);
    const act = () => random() < 0.2 ? shots() : `${pick(actors)}: ${pick([`to ${int(-10, 110)}`, `to ${pick(actors)}`, `say "${words(1, 8)}"`, "swap 😱", `count ${int(0, 30)}`, `stamp "${words(1, 3)}"`, "hop", "spin", "grow", "shrink", "hide", "show", `becomes ${pick(ICONS)} ${name()}`])}`;
    return `bg: ${pick(["kitchen", "street", "night", "space"])}\n${maybe(0.2, () => `limit: ${words(2, 14)}\n`)}${actors.map((actor, i) => `- ${pick(ICONS)} ${actor} ${place(i)}${maybe(0.2, () => ` size ${pick([0.5, 1.5, 3])}`)}${maybe(0.2, () => ` x${int(2, 14)}`)}\n`).join("")}\n${said(act)}`;
  },
  board: () => {
    const [panels, things] = [many(1, 7, (i) => `${name()} p${i}`), many(1, 14, (i) => `${name()} t${i}`)];
    const act = () => pick([`${pick(things)}: ${pick([`to ${pick(panels)}`, `copy to ${pick(panels)}`, String(int(0, 2000)), "strike", "hide", "show", "shake", `stamp "${words(1, 2)}"`])}`, `${pick(panels)}: ${pick(["clear", "off", "on", "stamp OK"])}`]);
    return `${panels.map((panel) => `- ${icon()}${panel}${detail()}\n`).join("")}${things.map((thing) => `- ${icon(0.3)}${thing}${maybe(0.6, () => `: ${pick([int(0, 5000), words(1, 2)])}`)} in ${pick(panels)}\n`).join("")}\n${said(act)}`;
  },
  drawing: () => {
    const n = () => int(-200, 2100);
    const ids = many(1, 7, (i) => `${pick(["pump", "cold-drop", "mainPipe", "x"])}${i}`);
    const color = () => pick(["hi", "ink-light", "card", "none", "#A1B2C3", "url(#sky)", "tomato", "rgb(1 2 3 / 40%)"]);
    const own = () => [maybe(0.6, () => ` fill="${color()}"`), maybe(0.5, () => ` stroke="${color()}" stroke-width="${pick([0, 0.1, 6, 90])}"`), maybe(0.2, () => ` transform="${pick([`rotate(${int(-400, 400)} ${n()} ${n()})`, `translate(${n()} ${n()}) scale(${pick([0, 0.2, -1, 3])})`, "skewX(30)"])}"`),
      maybe(0.15, () => ` opacity="${pick([0, 0.4, 1])}"`), maybe(0.1, () => ' depth="4"'), maybe(0.1, () => ' light="200"'), maybe(0.1, () => ' level="30%"'), maybe(0.1, () => ' stroke-dasharray="9 5"'), maybe(0.1, () => ' marker-end="arrow"'), maybe(0.05, () => ' clip-path="url(#cut)"')].join("");
    const shape = (id: string): string => pick([
      () => `<rect ${id} x="${n()}" y="${n()}" width="${int(1, 900)}" height="${int(1, 900)}" rx="${int(0, 60)}"${own()}/>`, () => `<circle ${id} cx="${n()}" cy="${n()}" r="${int(1, 300)}"${own()}/>`, () => `<line ${id} x1="${n()}" y1="${n()}" x2="${n()}" y2="${n()}"${own()}/>`,
      () => `<path ${id} d="M${n()} ${n()}${many(1, 4, () => pick([`L${n()} ${n()}`, `h${n()}`, `c1 2 3 4 ${n()} ${n()}`, `Q9 9 ${n()} ${n()}`, `a${int(0, 90)} 40 ${int(0, 90)} 0 1 ${n()} ${n()}`, `M${n()} ${n()}`, "z"])).join("")}"${own()}/>`, () => `<text ${id} x="${n()}" y="${n()}" font-size="${int(8, 200)}"${own()}>${icon()}${words(1, 5)}</text>`,
      () => `<g ${id}${own()}>${many(0, 3, () => shape("")).join("")}</g>`, () => `<use ${id} href="#one" x="${n()}"${own()}/>`, () => `<image ${id} href="wide.png" x="${n()}" y="${n()}" width="${int(1, 900)}"${own()}/>`,
    ])();
    const place = () => pick([`${n()},${n()}`, pick(ids)]);
    const act = () => pick([`zoom ${pick(ids)}`, "zoom out", pick(ids), `${pick(ids)}, ${pick(ids)}: glow`, `${pick(ids)}: ${pick(["show", "hide", "draw", `to ${place()}`, `by ${n()},${n()}`, `along ${pick(ids)}`, `along ${pick(ids)} back`, `turn ${int(-400, 400)}`, "spin", "flow", "flow back", "stop", `level ${int(0, 100)}%`, "color bad", `becomes ${pick(ids)}`, `say "${words(1, 8)}"`, "glow", "dim", "pulse", "shake", "hop", "grow", "shrink 0.2"])}`]);
    return `${maybe(0.2, () => "show: draw\n")}${[...new Set(many(0, 4, () => pick(ids)))].map((id) => `- ${id}${maybe(0.3, () => ` at ${pick(["left", "right", "above", "below", "inside"])}`)} | ${name()}${detail(0.3)}\n`).join("")}\n\`\`\`svg\n<svg viewBox="${pick(["0 0 1920 1080", "0 0 1600 800", "-100 -100 300 2000", "0 0 10 10"])}">
<defs><linearGradient id="sky"><stop offset="0" stop-color="hi"/><stop offset="1" stop-color="card" stop-opacity="0.3"/></linearGradient><g id="one"><rect width="90" height="50"/></g><clipPath id="cut"><circle cx="300" cy="300" r="200"/></clipPath></defs>
${ids.map((id) => shape(`id="${id}"`)).join("\n")}\n</svg>\n\`\`\`\n\n${said(act)}`;
  },
  compare: () => `left: ${icon()}${name()}\nright: ${name()}\n${points(7, () => `${maybe(0.4, () => `${name()} | `)}${icon(0.3)}${name()} | ${name()}`)}\n${said()}`,
  map: () => `${points(7, () => `${icon()}${name()} = ${icon()}${name()}`)}limit: ${words(2, 14)}\n\n${said()}`,
  chart: () => `type: ${pick(["bars", "columns", "line"])}\n${maybe(0.5, () => "unit: ms\n")}${points(10, () => `${name()}: ${pick(["0", "-12", "3.5", "1,200", "0.0001", "99999999", int(1, 100)])}`)}\n${said()}`,
  stat: () => `${maybe(0.3, () => `live: ${pick(["on", "early"])}\n`)}${points(4, () => `${pick(["82%", "$1,240", "0", "-3.5", "1,000,000", "47 min", "44 per second", "$5,600 a minute", "every 7 minutes", "0.3 mm/s"])} | ${words(1, 9)}`)}\n${said()}`,
  day: () => {
    const events = many(1, 8, (i) => `${name()} ${i}`);
    const time = (i: number) => pick([`${7 + i * 2}:${int(10, 59)}`, `${7 + i * 2}:00-${8 + i * 2}:15`, `${7 + i * 2}:00 +${int(1, 200)}`, `${(6 + i) % 12 || 12} ${pick(["am", "pm"])}`, "noon"]);
    const gates = many(0, 2, () => `${maybe(0.7, () => "- ")}before ${pick(events)}: ${many(1, 4, () => `${icon(0.2)}${words(1, 5)}`).join(" > ")}\n`);
    return `${events.map((event, i) => `- ${time(i)} ${icon(0.4)}${event}${detail(0.4)}\n`).join("")}${gates.join("")}${maybe(0.4, () => "free: Evening\n")}\n${said(() => pick(["all", "gap", `gap after ${pick(events)}`, pick(events), "pause 1"]))}`;
  },
  receipt: () => {
    const count = () => pick([0, 0, 1, int(2, 2000), "1,200", "48,250", "15,000,000"]);
    const steps = () => many(1, 5, () => words(1, 6)).join(" > ");
    const slip = (i: number) => pick([() => `${count()} ${icon(0.3)}${name()} ${i}`, () => `${icon(0.3)}${name()} ${i}: ${count()}`, () => `${pick(["09:00", "Now", "After the fix", "Monday"])}: ${steps()}`, () => `${int(1, 9)}:00 ${steps()}`])();
    return `${many(1, 6, (i) => `- ${slip(i)}${detail(0.4)}\n`).join("")}\n${said(() => pick(["pause 1", "next"]))} ${pick(["None", "Nothing at all", "Twelve hundred", "Fifteen million", "Not one"])}. ${said()}`;
  },
  change: () => {
    const limited = random() < 0.6;
    const sides = Array.from({ length: limited || random() < 0.7 ? 2 : 3 }, (_, i) => `${words(1, 3)} s${i}`);
    const cases = Array.from({ length: int(1, 6) }, (_, i) => `${icon(0.4)}${name()} ${i}`);
    const amount = pick([() => `${int(7, 22)}:${int(10, 59)}`, () => `€${int(1, 400)}`, () => `${int(1, 90)} kg`, () => String(int(1, 5000))]);
    const rule = limited ? `${pick(["by", "before", "from", "over"])} ${amount()} -> ${amount()}` : `${words(1, 12)} -> ${words(1, 12)}`;
    return `rule: ${rule}\noutcomes: ${sides.map((side) => `${icon(0.3)}${side}`).join(" | ")}\n${cases.map((x) => `- ${x} | ${limited ? amount() : `${pick(sides)}${maybe(0.5, () => ` -> ${pick(sides)}`)}`}${detail(0.3)}\n`).join("")}\n${said(() => pick(["new", "old", pick(cases).replace(/^\P{L}+/u, "")]))}`;
  },
  choose: () => {
    const cases = Array.from({ length: int(2, 4) }, (_, i) => `${words(1, 2)} c${i}, ${int(1, 40)} films`);
    const price = () => pick([() => `${int(1, 90)} each`, () => `${int(1, 90)} + ${int(1, 20)} each`, () => String(int(1, 2000)), () => cases.map(() => int(0, 3000)).join(" | ")])();
    return `cases: ${cases.map((one) => `${icon(0.4)}${one}`).join(" | ")}\n${maybe(0.6, () => `unit: ${pick(["$", "min", "tons"])}\n`)}${maybe(0.3, () => "best: high\n")}${Array.from({ length: int(2, 4) }, (_, i) => `- ${icon(0.3)}${name()} ${i} | ${price()}\n`).join("")}\n${said(() => pick(["worst", pick(cases), pick(cases)]))}`;
  },
  know: () => {
    const facts = Array.from({ length: int(2, 9) }, (_, i) => `${words(1, 2)} f${i}`);
    const people = Array.from({ length: int(0, 3) }, (_, i) => `${words(1, 2)} p${i}`);
    const told = (from: string, to: string) => `- ${from} -> ${to}${maybe(0.8, () => ` | ${pick([facts[0], words(1, 4), words(1, 12)])}`)}${maybe(0.3, () => " | lost")}\n`;
    const step = () => (people.length > 1 && random() < 0.7 ? told(...(people.toSorted(() => random() - 0.5) as [string, string])) : `- ${maybe(0.6, () => (people.length ? `${pick(people)}: ` : ""))}not ${pick(facts.slice(1))}${detail()}\n`);
    return `what: ${random() < 0.2 ? `1 to ${int(2, 70)}` : facts.map((fact) => `${icon(0.4)}${fact}`).join(" | ")}\n${maybe(0.4, () => `truth: ${facts[0]}\n`)}${maybe(0.4, () => `loss: ${pick(["possible", "none"])}\n`)}${people.length > 1 ? `${maybe(0.5, () => `ask: Does ${people[0]} know that ${people[1]} knows?\n`)}- ${icon(0.5)}${people[0]} sees ${facts[0]}\n` : ""}${many(1, 7, step).join("")}\n${said(() => pick(["replay", "cover", "open", "pause 1"]))}`;
  },
  timeline: () => `${many(1, 8, (i) => `- ${pick([`${8 + i}:00`, 1950 + i * 7, `Week ${i}`])} ${icon()}${name()}${detail()}\n`).join("")}\n${said()}`,
  code: () => `\`\`\`ts\n${many(1, 24, () => `${"  ".repeat(int(0, 4))}const x = ${words(0, 9)};`).join("\n")}\n\`\`\`\n- 1 | ${words(1, 5)}\n\n${said()}`,
  photos: () => `${maybe(0.4, () => "style: prints\n")}${points(7, () => `${pick(Object.keys(PHOTOS))}${maybe(0.5, () => ` ${pick(MOVES)}`)}${maybe(0.3, () => ` ${int(0, 100)},${int(0, 100)}`)}${maybe(0.7, () => ` | ${name()}${detail()}`)}`)}\n${maybe(0.8, () => said())}`,
  question: () => {
    const right = int(0, 3);
    return `${maybe(0.5, () => `think: ${pick([0, 1, 5])}\n`)}${many(2, 5, (i) => `- ${i === Math.min(right, 1) ? "[x] " : ""}${icon()}${name()}${detail(0.3)}\n`).join("")}\n${said(() => "answer")}`;
  },
  table: () => {
    const columns = int(1, 6);
    return `| | ${Array.from({ length: columns }, () => `${icon(0.3)}${name()}`).join(" | ")} |\n|${"---|".repeat(columns + 1)}\n${many(1, 8, () => `| ${name()} | ${many(1, columns, () => pick(["✓", "✗", "✅", "", `${icon(0.3)}${name()}`])).join(" | ")} |\n`).join("")}\n${said()}`;
  },
  edit: () => `${points(5, () => `${words(1, pick([3, 12, 30]))}${detail(0.7)}`)}\n${maybe(0.7, () => "{claim} ")}${said(() => pick(["next", "pause 1"]))}${maybe(0.7, () => " {edit}")} ${words(0, 5)}. ${maybe(0.8, () => "{corrected}")}`,
  dots: () => {
    const [all, groups] = [int(1, 2000), many(1, 4, (i) => `${words(1, 3)} ${i}`)];
    return `${maybe(0.4, () => `follow: You in ${pick(groups)}\n`)}- ${all} people\n${groups.map((group) => `- ${icon(0.3)}${int(1, Math.ceil(all / groups.length))} ${group}\n`).join("")}${many(0, 3, (i) => `- ${int(1, 9)} of ${pick(groups)}: ${words(1, 2)} p${i}\n`).join("")}\n${said(() => pick(["all", `only ${pick(groups)}`, pick(groups)]))}`;
  },
  race: () => {
    const far = random() < 0.3;
    const amount = () => (far ? `${int(1, 900)} ${pick(["ns", "ms", "s"])}` : String(pick([int(1, 90), 0.5, 1.25])));
    return `${far ? "" : "unit: min\n"}${maybe(0.5, () => "follow: You\n")}${maybe(0.2, () => "dial: off\n")}${many(1, 6, (i) => `- ${icon(0.4)}${name()} ${i}: ${many(1, 5, () => `${pick(["You", "Ana", "wait", words(1, 2).replace(/[\d,$.%/]+/g, "x")])} ${amount()}`).join(", ")}\n`).join("")}\n${said(() => pick(["go", "next"]))}`;
  },
  atlas: () => {
    const lands = ["Egypt", "Sudan", "France", "Fiji", "Russia", "🇧🇷", "New Zealand", "Vatican", "United States of America", "Chile"];
    const place = (i: number) => `${icon(0.3)}${words(1, 3)} ${i} ${int(-89, 89)}.${int(0, 99)},${int(-179, 179)}.${int(0, 99)}`;
    const [here, places] = [many(1, 4, () => pick(lands)), many(0, 5, place)];
    const ends = [...here, ...places.map((text) => text.replace(/^\P{L}+(?=\p{L})|\s\S+$/gu, ""))];
    return `${maybe(0.5, () => `view: ${pick(["world", "globe", "Europe", "globe Africa", "22,33.5 600 km", "Egypt, Sudan"])}\n`)}${[...new Set(here), ...places].map((text) => `- ${text}\n`).join("")}${many(0, 4, () => `- ${pick(ends)} -> ${pick(ends)}${maybe(0.6, () => `: ${icon()}${words(1, 3)}`)}\n`).join("")}${maybe(0.3, () => "- area Somewhere: 22,33 22,34 21.7,33.8\n- line River: 15.6,32.5 24.1,32.9 30.1,31.2\n")}\n${said(() => pick([`zoom ${pick(ends)}`, "zoom out", pick(ends)]))}`;
  },
  formula: () => {
    const [tex, terms] = pick([["\\hat{x} = x_p + K\\,(z - x_p)", ["\\hat x", "x_p", "K", "z"]], ["P(A \\mid B) = \\frac{P(B \\mid A)\\, P(A)}{P(B)}", ["P(A)", "P(B)", "P(A | B)"]], ["\\sum_{i=1}^{n} i^2 = \\frac{n(n+1)(2n+1)}{6}", ["n", "i", "6"]], ["\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}^{-1}", ["a", "d", "-1"]], ["\\left\\{ \\sqrt[3]{x} \\;\\middle|\\; \\text{x is large} \\right\\}", ["x"]]] as [string, string[]][]);
    return `$$ ${tex} $$\n${terms.filter(() => random() < 0.8).map((term) => `- ${term} | ${icon(0.3)}${name()}\n`).join("")}\n${said(() => pick(["next", ...terms]))}`;
  },
  terminal: () => `\`\`\`\n${many(1, 4, () => `$ ${words(1, 12)}\n${many(0, 5, () => words(1, 14)).join("\n")}`).join("\n")}\n\`\`\`\n\n${said(() => "pause 1")}`,
};

const scene = (kind: string) => `\n## ${kind}: ${kind === "edit" ? change() : name()}${detail(0.3)}\n${shot()}${BODY[kind]()}\n`;
/** How it is shot, now and then. */
const shot = () => maybe(0.4, () => many(1, 3, () => pick([() => `camera: ${pick(["push", "pull", "pan up", "drift", "follow", "still", "cuts"])}`, () => `light: ${pick(["day", "dawn", "dusk", "night", "dark"])}`, () => `weather: ${pick(["rain", "storm", "snow", "fog", "dust", "leaves", "sparks", "stars", "bubbles", "confetti", "off"])}`, () => `grade: ${pick(["warm", "cold", "noir", "faded", "dream", "glamour"])}`, () => `enter: ${pick(["cut", "dissolve", "black", "wipe", "slide up", "iris", "whip down", "zoom cache", "star", "clock", "ripple", "static"])}`, () => `overlay: ${pick(["rec", "cctv | Back door", "vhs", "night vision", "viewfinder", "binoculars", "telescope", "keyhole", "live | Harbour", "off"])}`])()).map((line) => `${line}\n`).join(""));
/** A film with a home: a visit, something else, and another visit, which brings some more and does again what has been done before. */
const visits = (kind: string) => {
  const first = BODY[kind]();
  const marks = first.match(/\{[^{}]+\}/g)?.map((mark) => mark.slice(1, -1)) ?? ["pause 1"];
  const more = kind === "drawing" ? [] : (BODY[kind]().match(/^- .*$/gm) ?? []).slice(0, int(0, 3));
  return `\n## home: ${name()}\n${shot()}${first}\n${scene(pick(Object.keys(BODY)))}\n## home${maybe(0.5, () => `: ${name()}`)}\n${more.join("\n")}\n\n${said(() => pick([...marks, ...marks, "night", "shake", "rain", "weather: off", "focus off", "light: dusk", show(), show()]))}\n`;
};

it("whatever the reader accepts can be drawn", drawing, async () => {
  assert.deepEqual(Object.keys(KINDS).filter((kind) => !BODY[kind]), ["shot", "clip", "custom"], "every other kind is tried");
  const folder = temporary();
  const file = join(folder, "test.md");
  for (const [name, [w, h]] of Object.entries(PHOTOS)) writeFileSync(join(folder, name), await createSurface(w, h).encode("png"));
  let drawn = 0;
  for (let i = 0; i < 340; i++) {
    const kinds = [Object.keys(BODY)[i % Object.keys(BODY).length], ...many(0, 1, () => pick(Object.keys(BODY)))];
    cast = random() < 0.3 ? [...new Set([pick(PEOPLE), pick(PEOPLE)])] : [];
    ahead = random() < 0.3;
    const back = /^(?:stage|flow|board|atlas|drawing)$/.test(kinds[0]) && random() < 0.5;
    const source = `---\nvoice: none\n${cast.length ? `voices: ${cast.map((who, k) => `${who} = ${["af_bella", "am_fenrir"][k]}`).join(", ")}\n` : ""}size: ${pick([...Object.keys(SIZES), "1920x640", "640x1920", "320x320"])}\nlook: ${pick(LOOK_NAMES)}\nmotion: ${pick(["calm", "lively", "bouncy"])}\ncaptions: ${pick(["on", "off"])}\nfps: 10\n${back ? `home: ${kinds[0]}\n` : ""}---\n${back ? visits(kinds[0]) : kinds.map(scene).join("")}${ahead ? "\n## words: Much later\n\nThat is all.\n" : ""}`;
    if (errors(source, file).length) continue;
    drawn++;
    try {
      const { video, plan } = planned(source, file);
      const composer = await Composer.open(video, plan, Math.round(video.width / 4), Math.round(video.height / 4));
      lintPicture(composer, new Problems());
      for (const { start, end } of video.scenes) for (const part of [0, 0.02, 0.5, 0.999]) {
        await composer.show(start + (end - start) * part);
        for (const { layer, x, y, w, h } of composer.pen.drawn) assert.ok(Number.isFinite(x + y) && w >= 0 && h >= 0, `${layer} is at ${x},${y} and ${w} x ${h} large`);
      }
    } catch (error) {
      throw new Error(`script ${i} cannot be drawn:\n${source}`, { cause: error });
    }
  }
  assert.ok(drawn > 280, `only ${drawn} scripts were accepted`);
});
