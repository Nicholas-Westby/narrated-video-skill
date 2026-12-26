// Looks up the numbers of a script in the files that its facts come from. One that is not there was worked out or made
// up, and `nv check` asks which.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { longSaid } from "./day.ts";
import { sentence } from "./edit.ts";
import { numberIn } from "./numbers.ts";
import { absent } from "./paths.ts";
import type { Item, Scene, Video } from "./types.ts";

const ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const SCALES: Record<string, number> = { hundred: 100, k: 1e3, thousand: 1e3, million: 1e6, bn: 1e9, billion: 1e9 };
const NAME = [...ONES, ...TENS, "hundred", "thousand", "million", "billion"].join("|");
const POINT = `\\s+point(?:\\s+(?:${ONES.slice(0, 10).join("|")}))+(?:\\s+(?:thousand|million|billion))?`;
// 13:10, 1 pm, 4,180, 1.2 million, twenty-three thousand; not the digits of 2FA, IPv6 or v1.2.3
const NUMBER = new RegExp(`(?<![\\p{L}\\d.,:/-])(?:(\\d{1,2})(?::(\\d{2}))?\\s*([ap])\\.?m\\b\\.?|(\\d{1,2}):(\\d{2})(?![:\\d])|(\\d(?:[\\d,]*\\d)?(?:\\.\\d+)?)(?![A-Z\\d]{2}|\\d|\\.\\d)(?:\\s*(k|thousand|million|bn|billion)\\b)?)|\\b(?:${NAME})(?:(?:\\s+and\\s+|[\\s-]+)(?:${NAME}))*(?:${POINT})?\\b|\\b(noon|midday|midnight)\\b`, "giu");
/** "half past nine", "a quarter to ten" */
const PAST = new RegExp(`\\b(half(?=\\s+(?:past|after))|quarter)\\s+(past|after|to|before)\\s+(${ONES.slice(1, 13).join("|")}|1?\\d)\\b(?!\\s*(?:%|percent|hundred|thousand|[mb]illion|third|half|fifth|tenth)|[.,:/]\\d)`, "gi");

interface Found { said: string; /** Where in the text. */ at: number; /** What it may mean: "1.2 million" is 1.2 and 1200000. */ values: number[]; /** Minutes after midnight, twice when it may be in the morning or in the afternoon. */ times: number[]; spelled: boolean }

/** "three hundred and twenty" is 320, "nineteen eighty-four" 1984, "nine fifteen" 915, "one point two million" 1200000. */
function spelled(text: string): number {
  let [sum, part, place] = [0, 0, 0];
  for (const word of text.toLowerCase().split(/[\s-]+/)) {
    const value = ONES.includes(word) ? ONES.indexOf(word) : TENS.includes(word) ? (TENS.indexOf(word) + 2) * 10 : 0;
    if (word === "point") place = 1;
    else if (place && ONES.includes(word)) part = +(part + value * (place /= 10)).toFixed(9);
    else if (word === "hundred") part = (part || 1) * 100;
    else if (SCALES[word]) [sum, part] = [sum + (part || 1) * SCALES[word], 0];
    else part = value >= 10 && part % 100 ? part * 100 + value : part + value;
  }
  return sum + part;
}

/** "at 1:10" may mean 13:10. */
const either = (minutes: number) => (minutes < 780 ? [minutes, (minutes + 720) % 1440] : [minutes]);

export function numbersIn(text: string): Found[] {
  const parts = [...text.matchAll(PAST)].map(({ index: at, 0: said, 1: part, 2: way, 3: name }): Found => {
    const hour = ONES.includes(name.toLowerCase()) ? ONES.indexOf(name.toLowerCase()) : +name;
    return { said, at, values: [], times: either((hour * 60 + (/half/i.test(part) ? 30 : 15) * (/past|after/i.test(way) ? 1 : -1)) % 720), spelled: true };
  });
  const others = [...text.matchAll(NUMBER)].map(({ index: at, 0: said, 1: hour, 2: past, 3: half, 4: h, 5: m, 6: digits, 7: scale, 8: named }): Found => {
    if (named) return { said, at, values: [], times: [/^midnight$/i.test(named) ? 0 : 720], spelled: true };
    if (hour) return { said, at, values: [], times: [((+hour % 12) + (half.toLowerCase() === "p" ? 12 : 0)) * 60 + Number(past ?? 0)], spelled: false };
    if (h) return { said, at, values: [], times: either(+h * 60 + +m), spelled: false };
    if (!digits) {
      const value = spelled(said);
      // "nine fifteen", but not "nine hundred and fifteen"
      const clock = /^[a-z]+[\s-]+(?!hundred|thousand)[a-z]+([\s-]+[a-z]+)?$/i.test(said) && value >= 110 && value < 2400 && value % 100 >= 10 && value % 100 < 60;
      return { said, at, values: [value], times: clock ? either(Math.floor(value / 100) * 60 + (value % 100)) : [], spelled: true };
    }
    const value = Number(digits.replaceAll(",", ""));
    return { said, at, values: scale ? [value, value * SCALES[scale.toLowerCase()]] : [value], times: [], spelled: false };
  });
  return parts.length ? [...parts, ...others.filter(({ at }) => !parts.some((part) => at >= part.at && at < part.at + part.said.length))].sort((a, b) => a.at - b.at) : others;
}

/** Whether `x` is `y`, or `y` rounded to as many digits as `x` has: 4,200 for 4,180, and 17 for 16.8. A twentieth more or
 *  less is still the same thing: 100 may stand for 96, but not for 140. */
export function stands(x: number, y: number): boolean {
  const digits = String(x).replace(/\D/g, "").replace(/^0+|0+$/g, "").length || 1;
  return x === y || (Number(y.toPrecision(Math.min(digits, 100))) === x && Math.abs(x - y) <= Math.abs(y) * 0.055);
}

/** Everything that a source may be quoted for, however it writes its numbers: 90min, 4.180 or 4 180, 0.17 for 17%, 10h30. */
function knownFrom(text: string): { values: number[]; times: Set<number> } {
  const found = numbersIn(text);
  const plain = [...text.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map(([said]) => Number(said.replaceAll(",", "")));
  const grouped = [...text.matchAll(/\d{1,3}(?:[ .'\u00A0\u202F]\d{3})+(?!\d)/g)].map(([said]) => Number(said.replace(/\D/g, "")));
  // "10:00-11:30" also says 90 minutes, and an hour and a half
  const spans = [...text.matchAll(/(\d{1,2}):(\d{2})\s*(?:-|–|—|to|until)\s*(\d{1,2}):(\d{2})/g)].map(([, a, b, c, d]) => (+c * 60 + +d - +a * 60 - +b + 1440) % 1440);
  const values = [...found.flatMap((x) => x.values), ...plain, ...grouped, ...spans.flatMap((minutes) => [minutes, minutes / 60])];
  const other = [...text.matchAll(/(?<!\d)(\d{1,2})[h.:](\d{2})(?!\d)/g)].flatMap(([, h, m]) => either(+h * 60 + +m));
  return { values: [...values, ...values.filter((x) => x > 0 && x < 1).map((x) => +(x * 100).toFixed(6))], times: new Set([...found.flatMap((x) => x.times), ...other]) };
}

/** What stands behind a number and is not counted by it: "seven of them", "in 7 and". */
const UNCOUNTED = new Set("of and or in to at is are was were for the per on by from as than more less other out if so but with after before until past".split(" "));
/** Numbers together with what they count: 7 of "day" in "every 7 days". */
const countsIn = (text: string): { said: string; values: number[]; of: string }[] => numbersIn(text).flatMap(({ said, at, values }) => {
  const [unit = ""] = /^[\s-]*(?:%|\p{L}{2,})/u.exec(text.slice(at + said.length)) ?? [];
  const of = unit.replace(/[\s-]/g, "").toLowerCase().replace(/^percent$/, "%").replace(/(?<=\p{L}{2})s$/u, "");
  return values.length && of && !UNCOUNTED.has(of) ? [{ said: `${said}${unit}`, values, of }] : [];
});
/** What the voice or a label says of a marked place on a screen, although something else stands there: "every three days", and in the box
 *  "Water every 7 days". */
export function misread(scene: Scene, shown: (item: Item) => string): { item: Item; said: string; there: string } | undefined {
  const marked = scene.items.filter(({ verb }) => verb !== "blur").flatMap((item) => countsIn(shown(item)).map((x) => ({ ...x, item })));
  for (const { said, values, of } of [...scene.prose.map(unmarked), ...scene.items.map(({ label }) => label)].flatMap(countsIn)) {
    const same = marked.filter((x) => x.of === of);
    if (same.length && !same.some((x) => x.values.some((there) => values.some((value) => stands(value, there))))) return { item: same[0].item, said, there: same[0].said };
  }
}

/** Narration without its marks and the addresses in it. */
const unmarked = (text: string) => text.replace(/\{[^{}]*\}/g, " ").replace(/\[([^\]]*)\]\((?:[^()]|\([^()]*\))*\)/g, "$1");
/** All that a scene says or shows, without the marks, the addresses and the code. */
const texts = (scene: Scene): string[] => [
  // what turns out to be wrong is in no source
  scene.edit ? sentence(scene.edit, true) : scene.title, scene.sub, scene.opts.limit ?? "", scene.opts.left ?? "", scene.opts.right ?? "",
  // how long a gap is has been worked out here
  scene.change?.old ?? "", scene.change?.now ?? "", ...[...(scene.choice?.cases ?? []), ...(scene.know?.facts ?? [])].map(({ label }) => label),
  ...scene.items.filter(({ gap }) => !gap).flatMap((x) => [x.label, x.detail, x.left?.label ?? "", x.right?.label ?? "", ...(x.cells ?? []).map(({ label }) => label), x.kept ? "" : (x.written ?? ""), x.when ?? ""]),
  ...scene.prose.map((text) => (scene.edit ? text.replace(sentence(scene.edit, false), " ") : text)).map((text) => unmarked(scene.items.reduce((rest, { gap }) => (gap ? rest.replace(longSaid(gap.minutes), " ") : rest), text))),
];

/** The files that `facts:` names, or what is wrong with them. */
export function factsOf(facts: string, dir: string): { names: string[]; text: string; wrong: string } {
  const names = facts.split(",").map((name) => name.trim()).filter(Boolean);
  const wrong = names.find((name) => !existsSync(resolve(dir, name)));
  if (wrong) return { names, text: "", wrong: absent(dir, wrong) };
  const all = names.map((name) => readFileSync(resolve(dir, name)));
  const odd = all.findIndex((data) => data.subarray(0, 4000).includes(0) || data.subarray(0, 5).toString("latin1") === "%PDF-");
  return { names, text: all.map((data) => data.toString("utf8")).join("\n"), wrong: odd < 0 ? "" : `${names[odd]} is not plain text` };
}

/** The numbers of a scene, without those that only count: "two of them", "3 reasons". */
const quoted = (scene: Scene): Found[] => texts(scene).flatMap(numbersIn).filter(({ values, spelled }) => (spelled ? values[0] > 12 : values[0] !== scene.items.length) && !values.some((x) => reckoned(scene).includes(x)));
/** What has been worked out here: how far a limit has moved, what an offer costs in each case and how much too much that is. */
const reckoned = ({ change, items }: Scene): number[] => [...(change?.limit?.apart ? [numberIn(change.limit.apart)] : []), ...items.flatMap(({ totals = [], extra = [] }) => [...totals, ...extra])];
const isIn = ({ values, times }: Found, known: ReturnType<typeof knownFrom>): boolean => values.some((x) => known.values.some((y) => stands(x, y))) || times.some((time) => known.times.has(time));

/** The longer words of a text: they tell what it is about. */
const topic = (text: string) => new Set(text.toLowerCase().match(/\p{L}{6,}/gu));

/** A text beside the script that has most of its numbers. Whoever writes from a text may forget to say so. A long text has
 *  nearly any number by chance, so it has to be about the same thing: a source has 43 to 100 percent of the longer words of
 *  its script, another text 32 at most (measured on 20 scripts). */
function source(video: Video): string {
  const mine = video.scenes.flatMap(quoted).filter(({ values, times }) => times.length || values[0] > 12);
  const telling = [...new Map(mine.map((x) => [x.said, x])).values()];
  if (telling.length < 3) return "";
  const words = [...topic(video.scenes.flatMap(texts).join(" "))];
  const beside = readdirSync(video.dir).filter((name) => /\.(txt|md|csv)$/i.test(name) && resolve(video.dir, name) !== video.file && statSync(join(video.dir, name)).size < 1e6);
  const all = beside.map((name) => {
    const text = readFileSync(join(video.dir, name), "utf8");
    const there = topic(text);
    // another script is no source
    const known = /^## \w+:/m.test(text) || words.filter((word) => there.has(word)).length < words.length * 0.4 ? undefined : knownFrom(text);
    return { name, count: known ? telling.filter((x) => isIn(x, known)).length : 0 };
  });
  const best = all.sort((a, b) => b.count - a.count)[0];
  return best && best.count >= 3 && best.count >= telling.length * 0.6 ? best.name : "";
}

/** One line about the numbers that are not in the files, or "" when all are, or when there is no such file. */
export function lookUp(video: Video, script: string): string {
  const given = video.settings.facts || source(video);
  if (!given) return "";
  const { names, text } = factsOf(given, video.dir);
  const known = knownFrom(text);
  const lines = script.split("\n");
  const strange = new Map<string, Set<number>>();
  for (const scene of video.scenes) {
    for (const x of quoted(scene)) {
      if (isIn(x, known)) continue;
      const { said } = x;
      const to = video.scenes[scene.index + 1]?.line ?? Infinity;
      const at = lines.flatMap((text, i) => (i + 1 >= scene.line && i + 1 < to && numbersIn(text).some((y) => y.said === said) ? [i + 1] : []));
      strange.set(said, new Set([...(strange.get(said) ?? []), ...(at.length ? at : [scene.line])]));
    }
  }
  const list = [...strange].slice(0, 15).map(([said, at]) => `${said} (line ${[...at].join(", ")})`);
  return list.length ? `N facts: not in ${names.join(" or ")}${video.settings.facts ? "" : ", which has the others"}: ${list.join(", ")}${strange.size > 15 ? ", ..." : ""}. Worked out, or made up?` : "";
}
