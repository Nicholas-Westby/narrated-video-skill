// What a film shows of itself. A title has the picture behind it that comes next, and at the end the last one, or what it speaks of. Each point of
// a recap brings back the moment that it is about, and a map shows whom it means where they were last seen.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { comesWhole } from "./cinema.ts";
import { takeIcon } from "./loose.ts";
import { kinship, listen, places, says } from "./match.ts";
import type { Echo, Item, Scene, Video, Word } from "./types.ts";

/** These open with a picture, */
const OPENS = /^(?:stage|shot|photos|atlas|drawing)$/;
/** and these end with one. */
const ENDS = /^(?:stage|shot|photos|atlas|drawing|custom|dots|race)$/;
/** What a small picture of a scene tells: of a list, nothing. */
const TELLS: Record<string, number> = { stat: 0.75, compare: 0.75, map: 0.6, table: 0.7, code: 0.8, terminal: 0.8, formula: 0.9, title: 0, words: 0, list: 0, steps: 0, recap: 0, question: 0, clip: 0 };
/** From here on, a point and a moment have something to do with each other. */
const LIKE = 0.24;
/** What leads to a moment is shown again, and then a little of what has come of it. */
const [LEADS, STAYS] = [1.3, 1.1];

/** What loads its data for each frame can only be drawn where it is. */
const free = ({ dir }: Video, { opts }: Scene): boolean => !opts.module || !/^export\s+(?:async\s+)?(?:function|const)\s+prepare\b/m.test(readFileSync(resolve(dir, opts.module.split("#")[0]), "utf8"));

/** Says which titles lie over a picture. The scenes after them begin a little differently, so this comes before their times are known. */
export function announce(video: Video): void {
  const { scenes } = video;
  for (const scene of scenes) [scene.behind, scene.there, scene.calls] = [undefined, undefined, undefined];
  for (const scene of scenes) {
    if (scene.kind !== "title" || scene.plain || scene.opts.image || scene.opts.bg) continue;
    const next = scenes[scene.index + 1];
    // "Which country is this?" does not lie over its map
    const asks = /\?["”’)]*\s*$/.test(scene.title) || /\?["”’)]*\s*$/.test(scene.sub);
    if (next && (!OPENS.test(next.kind) || comesWhole(next) || (asks && next.kind !== "stage"))) continue;
    const seen = next ?? scenes.findLast((other) => ENDS.test(other.kind) && free(video, other));
    if (!seen) continue;
    scene.behind = { of: seen.index, from: 0, t: 0 };
    if (next) next.there = true;
  }
}

/** Finds the moments themselves, once every time is known. `ahead`: how long before its word something comes. */
export function remember(video: Video, words: Word[], ahead: number): void {
  const { scenes } = video;
  for (const scene of scenes) {
    for (const item of scene.items) item.echo = undefined;
    if (scene.kind === "title") scene.calls = calledIn(scene, scenes, words, ahead);
    // what it speaks of says more than what was seen last
    if (scene.calls?.some(({ n }) => n) && !scenes[scene.index + 1]) scene.behind = undefined;
    if (scene.behind) {
      const { start, end, index } = scenes[scene.behind.of];
      scene.behind.from = scene.behind.t = index > scene.index ? start : end - 0.1;
    }
    if (scene.kind === "map") bridge(scene, scenes);
    if (scene.kind === "recap") recall(scene, video, words);
  }
}

const ORDER = ["first", "second", "third", "fourth", "fifth", "sixth"];
/** What a title speaks of: a point of the list before it, by its words or as "the first point", or something in the picture that comes next. */
function calledIn(scene: Scene, scenes: Scene[], words: Word[], ahead: number): Scene["calls"] {
  const [a, b] = [words.findIndex(({ s }) => s >= scene.start), words.findLastIndex(({ s }) => s < scene.end)];
  if (a < 0 || b < a) return undefined;
  const [before, next] = [scenes[scene.index - 1], scenes[scene.index + 1]];
  const at = (word: number) => Math.max(scene.start + 0.3, words[word].s - ahead);
  const heard = listen(words, a, b);
  const saidOf = (item: Item, enough: number) => places(item.label, heard).find(({ score }) => score >= enough)?.word;
  if (before && /^(?:list|steps|recap)$/.test(before.kind)) {
    const plain = words.slice(a, b + 1).map(({ w }) => w.toLowerCase().replace(/[^a-z]/g, ""));
    const counted = plain.flatMap((w, i) => (/^(?:point|item|step|proposal|option|idea|rule|reason|thing|measure|task|tip|part)$/.test(plain[i + 1] ?? "") ? [{ n: w === "last" ? before.items.length - 1 : ORDER.indexOf(w), word: a + i }] : [])).filter(({ n }) => before.items[n]);
    const named = before.items.flatMap((item, n) => (item.label.includes(" ") && saidOf(item, 0.99) !== undefined ? [{ n, word: saidOf(item, 0.99)! }] : []));
    const all = counted.length ? counted : named;
    // of several nobody knows which one is meant
    if (all.length === 1) {
      const { icon, label, detail } = before.items[all[0].n];
      return [{ icon, label, detail, n: all[0].n + 1, t: at(all[0].word) }];
    }
  }
  if (!next || scene.behind || !scene.opts.icon || !/^(?:flow|board|list|steps)$/.test(next.kind)) return undefined;
  const cast = next.items.flatMap((item) => {
    const word = item.icon && item.icon !== scene.opts.icon && !item.hidden && !item.from ? saidOf(item, 0.99) : undefined;
    return word === undefined ? [] : [{ icon: item.icon, label: item.label, detail: "", t: at(word) }];
  }).sort((x, y) => x.t - y.t);
  return cast.length ? cast.slice(0, 1) : undefined;
}

/** Whom each row of a map means, and where they were last seen. */
function bridge(scene: Scene, scenes: Scene[]): void {
  const kin = (row: Item, actor: Item): number => {
    const [a, b] = [row.label, actor.label].map((x) => x.toLowerCase());
    const alike = Boolean(row.icon) && row.icon === actor.icon;
    return !b || !actor.icon || actor.from ? 0 : a === b ? 3 : alike && (a.includes(b) || b.includes(a)) ? 2 : +alike;
  };
  for (const row of scene.items) {
    for (const other of scenes.slice(0, scene.index).reverse()) {
      if (other.kind !== "stage") continue;
      const scored = other.items.map((actor) => ({ actor, score: kin(row, actor) })).filter(({ actor, score }) => score && actor.cue < other.end - 0.5).sort((x, y) => y.score - x.score);
      if (!scored.length || (scored[0].score === 1 && scored[1]?.score === 1)) continue;
      const { actor } = scored[0];
      // before it has left, or become something else
      const gone = actor.acts.find(({ verb, inside, t }) => t > actor.cue && (inside || /^(?:hide|becomes|swap)$/.test(verb)))?.t ?? Infinity;
      const t = Math.min(other.end - 0.1, gone - 0.1);
      if (t < Math.max(actor.cue, other.start) + 0.5) continue;
      row.echo = { of: other.index, from: t, t, name: actor.label, icon: actor.icon };
      break;
    }
  }
}

/** One thing that was said, and what could be seen with it. */
interface Said { scene: Scene; from: number; to: number; text: string; icons: Set<string>; /** With the last of a scene: by then its picture is what this promises. */ title: string }
const iconsOf = ({ icon, left, right, acts }: Item): string[] => [icon, left?.icon ?? "", right?.icon ?? "", ...acts.map(({ arg }) => takeIcon(arg)[0])].filter(Boolean);

function recall(scene: Scene, video: Video, words: Word[]): void {
  const { scenes } = video;
  // a point speaks of the password, and the picture that it is about shows a key
  const means = scenes.filter(({ kind }) => kind === "map").flatMap(({ items }) => items.map(({ label, right }) => ({ story: label, real: right?.label ?? "" })));
  const all = scenes.slice(0, scene.index).filter((other) => (TELLS[other.kind] ?? 1) > 0 && free(video, other)).flatMap((other): Said[] => {
    const own = words.filter(({ s }) => s >= other.start - 1e-3 && s < other.end);
    const ends = own.flatMap(({ w }, i) => (i === own.length - 1 || /[.!?…]["”’)]*$/.test(w) ? [i] : []));
    return ends.map((end, n) => {
      const part = own.slice(n ? ends[n - 1] + 1 : 0, end + 1);
      const [from, to] = [part[0].s, own[end + 1]?.s ?? other.end];
      // what comes or does something meanwhile
      const items = other.items.filter(({ cue, heard, acts }) => [cue, heard, ...acts.filter(({ over }) => !over).map(({ t }) => t)].some((t) => t >= from - 0.4 && t < to));
      const text = [...part.map(({ w }) => w), ...items.flatMap(({ label, detail }) => [label, detail])].join(" ");
      const meant = other.kind === "stage" ? means.filter(({ story }) => says(text, story, 1)).map(({ real }) => real) : [];
      return { scene: other, from, to, text: [text, ...meant].join(" "), icons: new Set(items.flatMap(iconsOf)), title: end === own.length - 1 ? other.title : "" };
    });
  });
  const taken: Echo[] = [];
  for (const item of scene.items) {
    // a title that has half of its words means the same; with one word of four, that is chance
    const promised = ({ title }: Said) => Boolean(title) && says(title, item.label, 0.5);
    const like = kinship(`${item.label} ${item.detail}`, all.map((said) => (promised(said) ? `${said.title} ${said.text}` : said.text)));
    const scored = all.map((said, i) => ({ said, score: (like[i] + (item.icon && said.icons.has(item.icon) ? 0.3 : 0)) * (TELLS[said.scene.kind] ?? 1) })).sort((a, b) => b.score - a.score || a.said.from - b.said.from);
    for (const { said, score } of scored) {
      if (score < LIKE) break;
      const { scene: other } = said;
      const t = Math.min(other.end - 0.1, Math.max(other.start + 1, promised(said) ? other.end : momentOf(item, said) + STAYS));
      const echo = { of: other.index, from: Math.max(other.start + 0.6, t - LEADS - STAYS), t };
      // the same picture twice says less than another one that is almost as good
      if (taken.some(({ of, t }) => of === echo.of && Math.abs(t - echo.t) < 1.6)) continue;
      taken.push((item.echo = echo));
      break;
    }
  }
}

/** When something in a sentence comes or happens that has to do with a point of the recap, or else its middle. */
function momentOf({ icon }: Item, { scene, from, to }: Said): number {
  const times = scene.items.flatMap((item) => [item.cue, ...item.acts.filter(({ over }) => !over).map(({ t }) => t)].filter((t) => t >= from - 0.4 && t < to).map((t) => ({ t, same: Boolean(icon) && iconsOf(item).includes(icon) })));
  return (times.findLast(({ same }) => same) ?? times.at(-1))?.t ?? (from + to) / 2;
}
