// What was entered in a form is gone from the screen when the form is. A note beside the window keeps it: `keep #name | Name` takes it from one
// screenshot, `check "Basil" | Name` finds it again on another. The page itself says what stood there, so nothing is ticked off that is not there.
import { resolve } from "node:path";
import { nearest, type Problems } from "./problems.ts";
import { type Card, type Read, type ShotInfo, everywhere, findAll, findTarget, within } from "./shotinfo.ts";
import type { Item, Kept, Rect, Scene } from "./types.ts";

/** So many lines the note has room for. */
const MOST = 5;
const FIELD = /^(?:input|textarea|select)$/;
const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const quote = (text: string) => `"${text.length > 60 ? `${text.slice(0, 57)}...` : text}"`;
const crosses = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** Fills an item with what the picture shows at its place `at`: `keep` takes it, `check` compares it with what was taken. */
export function readKept(item: Item, info: ShotInfo, at: Rect & { tag?: string; text?: string; empty?: boolean }, scene: Scene, all: Scene[], dir: string, problems: Problems): void {
  const { verb, target, label, line } = item;
  const { image } = scene.opts;
  // under a form lie words of the page, which can still be read there
  const own = at.text ?? target!;
  const words = within(info, at).filter(([word, x, y, w, h]) => (FIELD.test(at.tag ?? "") ? x === at.x && y === at.y && w === at.w && h === at.h : own.includes(word)));
  const text = words.length ? words.map(([word]) => word).join(" ") : FIELD.test(at.tag ?? "") ? "" : (at.text ?? "");
  // of a place given in numbers nothing is known but how it looks
  const known = !/^[\d.]+%?\s*,/.test(target!);
  if (verb === "keep") {
    const same = all.filter(({ opts }) => opts.image && resolve(dir, opts.image) === resolve(dir, image));
    const hidden = same.flatMap(({ items }) => items.filter((x) => x.verb === "blur")).flatMap((x) => [findAll(info, x.target!)].filter((found) => typeof found !== "string").flat());
    if (hidden.some((r) => crosses(r, at))) return problems.error("keep", line, `${target} is blurred, and the note would show it`, "keep something else");
    if (at.empty) return problems.error("keep", line, `the field ${target} is empty in ${image}`, "take the picture when it is filled in: nv shot URL type=#name=Basil OUT.png");
    if (known && !text) return problems.error("keep", line, `${image} does not tell what stands in ${target}`, info.words ? "point it at the place that shows the words" : "it was taken with an earlier version: take it again with nv shot");
    if (text.length > 34) problems.warn("keep", line, `${quote(text)} is long for a note`, "keep only the part that matters, by its words or as x,y,w,h");
    item.kept = { label, value: text, image, at: words.length === 1 || !words.length ? { x: at.x, y: at.y, w: at.w, h: at.h } : around(words), scale: info.scale, field: FIELD.test(at.tag ?? "") };
    if (text) item.written = text;
    return;
  }
  const rows = all.slice(0, scene.index + 1).flatMap(({ items }) => items.filter((x) => x.kept && x.verb === "keep").map((x) => x.kept!));
  if (!rows.length) return problems.error("check", line, "nothing has been kept that could be checked", "take it from the picture of the form first: - keep #name | Name");
  const named = label && rows.find((row) => plain(row.label) === plain(label));
  const shows = (words: string, { value }: Kept) => !!value && ` ${plain(words)} `.includes(` ${plain(value)} `);
  const row = named || (!label && (rows.find((row) => plain(row.value) === plain(target!)) ?? rows.find((row) => shows(text, row))));
  if (!row) {
    const names = rows.map((x) => x.label || x.value);
    return problems.error("check", line, label ? `nothing was kept as "${label}"` : `${quote(text)} was not kept`, `use one of: ${[nearest(label || text, names), ...names].filter((name, i, list) => name && list.indexOf(name) === i).join(", ")}`);
  }
  if (known && row.value && !shows(text, row)) return problems.error("check", line, `${target} shows ${quote(text)}, and not the ${quote(row.value)} that was kept`, "point it at the place that shows it; for a value that is meant to differ, use box");
  item.kept = row;
  item.written = row.value || undefined;
}

const holds = (a: Rect, b: Rect) => b.x + b.w / 2 >= a.x && b.x + b.w / 2 <= a.x + a.w && b.y + b.h / 2 >= a.y && b.y + b.h / 2 <= a.y + a.h;

/** The words of a value may stand on somebody else's card, too. Takes the place that is on the same card as the others, and refuses a tick
 *  where there is none. A script that names the field itself (#owner) knows which one it means. */
export function onOneCard(scene: Scene, all: Scene[], info: ShotInfo, dir: string, problems: Problems): void {
  const { cards = [] } = info;
  const image = resolve(dir, scene.opts.image);
  const checks = all.slice(0, scene.index + 1).filter(({ opts }) => opts.image && resolve(dir, opts.image) === image).flatMap(({ items }) => items.filter(({ verb, kept }) => verb === "check" && kept?.value));
  if (!cards.length || !checks.length) return;
  /** On which cards a place lies, and in which field of them. */
  const spots = (at: Rect) => cards.flatMap((card) => (holds(card, at) ? [{ card, path: card.fields.filter((field) => holds(field, at)).sort((a, b) => a.w * a.h - b.w * b.h)[0]?.path }] : []));
  type Spots = ReturnType<typeof spots>;
  const has = (card: Card, path?: string) => card.fields.some((field) => field.path === path);
  // a name on one card and a pattern on the other, where both cards have a name and a pattern. In a list of single values, each stands on its own
  const split = (a: Spots, b: Spots) => a.some((x) => b.some((y) => x.card.group === y.card.group && x.card !== y.card && x.path !== y.path && has(x.card, y.path) && has(y.card, x.path)));
  const found = checks.map((item) => {
    const target = item.target!;
    const at = placeOf(info, findTarget(info, target) as Rect, item);
    const sure = /^(?:[#.[]|[\d.]+%?\s*,)/.test(target) || info.elements.some(({ mark }) => mark === target);
    const others = sure ? [] : everywhere(info, target.replace(/^["“]|["”]$/g, "")).map((r) => placeOf(info, r, item)).filter((r) => within(info, r, item.kept!.value).length && !holds(r, at));
    return { item, sure, places: [at, ...others].slice(0, 8).map((at) => ({ at, spots: spots(at) })) };
  });
  type Place = (typeof found)[number]["places"][number];
  const clashes = (i: number, one: Place, j: number, other: Place) => !(found[i].sure && found[j].sure) && split(one.spots, other.spots);
  let best: { cost: number; picks: Place[]; others: Place[][] } = { cost: Infinity, picks: [], others: [] };
  const search = (picks: Place[], cost: number) => {
    if (cost > best.cost) return;
    if (picks.length === found.length) return void (cost < best.cost ? (best = { cost, picks, others: [] }) : best.others.push(picks));
    for (const place of found[picks.length].places) search([...picks, place], cost + picks.filter((one, i) => clashes(i, one, picks.length, place)).length);
  };
  search([], 0);
  const { picks, others } = best;
  const twice: { item: Item; cards: number }[] = [];
  for (const [i, { item, sure, places }] of found.entries()) {
    if (!scene.items.includes(item)) continue;
    const { value } = item.kept!;
    const against = found.findIndex((other, j) => (j < i || !scene.items.includes(other.item) || other.sure) && !sure && clashes(i, picks[i], j, picks[j]));
    if (against >= 0) {
      const { card } = picks[against].spots.find(({ card }) => picks[i].spots.some((x) => x.card.group === card.group && x.card !== card))!;
      const beside = info.elements.filter((e) => holds(card, e) && e.w * e.h < card.w * card.h * 0.6 && e.text && (e.id || e.classes.length)).map((e) => `${e.id ? `#${e.id}` : `.${e.classes[0]}`} ${quote(e.text)}`);
      problems.error("check", item.line, `${quote(value)} is not on the card that shows ${quote(found[against].item.kept!.value)}, but on another one: a tick would say that they belong together`, `check the fields of the one that is meant${beside.length ? `; it has ${beside.slice(0, 6).join(", ")}` : ", by #id, .class or x,y,w,h"}`);
      continue;
    }
    if (picks[i] !== places[0]) item.spot = picks[i].at;
    const same = new Set(others.map((other) => other[i]).filter((place) => place.spots.some((x) => picks[i].spots.some((y) => x.card.group === y.card.group && x.card !== y.card))));
    if (same.size) twice.push({ item, cards: same.size + 1 });
  }
  if (twice.length) problems.warn("check", twice[0].item.line, `${twice.map(({ item }) => quote(item.kept!.value)).join(" and ")} stand${twice.length > 1 ? "" : "s"} on ${twice[0].cards} cards, and the first one is ticked`, "name the fields of the one that is meant: #id, .class or x,y,w,h");
}

const around = (words: Read[]): Rect => {
  const [x, y] = [Math.min(...words.map((w) => w[1])), Math.min(...words.map((w) => w[2]))];
  return { x, y, w: Math.max(...words.map((w) => w[1] + w[3])) - x, h: Math.max(...words.map((w) => w[2] + w[4])) - y };
};

const screen = (scene?: Scene) => !!scene && (scene.kind === "shot" || !!scene.clip?.picture);

/** Lays the note beside every screenshot, from the first of the row in which something is kept to the last. Its lines are there from the
 *  beginning, so everybody sees what will be asked for. */
export function layNote(scenes: Scene[], problems: Problems): void {
  const uses = (scene: Scene, verb?: string) => scene.items.some((item) => item.kept && (!verb || item.verb === verb));
  const rows = [...new Set(scenes.flatMap(({ items }) => items.flatMap(({ kept }) => kept ?? [])))];
  if (!rows.length) return;
  if (rows.length > MOST) {
    const over = scenes.flatMap(({ items }) => items).find(({ kept }) => kept === rows[MOST])!;
    return problems.error("keep", over.line, `${rows.length} things do not fit on the note`, `keep the ${MOST} that matter`);
  }
  let [first, last] = [scenes.findIndex((scene) => uses(scene)), scenes.findLastIndex((scene) => uses(scene))];
  while (screen(scenes[first - 1])) first--;
  while (screen(scenes[last + 1])) last++;
  const icon = (scenes[0].kind === "title" && scenes[0].opts.icon) || scenes.slice(first, last + 1).find(({ opts }) => opts.icon)?.opts.icon || "";
  const done = rows.map(() => 0);
  for (const scene of scenes.slice(first, last + 1)) {
    if (screen(scene)) {
      if (scene.opts.frame === "full") problems.error("option", scene.line, "frame: full leaves no room for the note", "take it away in the scenes with keep and check, and in those between them");
      scene.note = { rows, done: [...done], icon };
    }
    for (const { kept, verb } of scene.items) if (kept) done[rows.indexOf(kept)] = Math.max(done[rows.indexOf(kept)], verb === "check" ? 2 : 1);
  }
}

/** Where something is that was kept: the very words, and not all of the card around them. */
export function placeOf(info: ShotInfo, at: Rect, { verb, kept }: Item): Rect {
  const words = verb === "check" && kept?.value ? within(info, at, kept.value) : [];
  return words.length ? ({ ...around(words), tight: true } as Rect) : at;
}
