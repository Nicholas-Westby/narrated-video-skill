// A crowd of dots, one for each person or thing. The groups step out of the crowd as they are named, a part of a group
// gets a ring, and {only ...} sends everybody else away, so that what is left can be compared. No dot is ever replaced by
// another one: whoever is followed by name can be found in every picture.
import { inOutCubic, linear, outBack } from "../clock.ts";
import type { Pen } from "../pen.ts";
import type { Item, Rect, Scene, Word } from "../types.ts";
import { numbersIn } from "../facts.ts";
import { type View, heading, upright, waiting, wide, sourceLine } from "./common.ts";

/** Some dots that stand together, and those among them that have a ring. */
interface Group { item?: Item; count: number; parts: Item[] }
interface Crowd {
  total: number;
  /** The line that counts everybody, if there is one. */
  whole?: Item;
  groups: Group[];
  /** For each dot: its group, its part (or -1), and where it stands before the groups part. */
  dots: { group: number; part: number; home: number }[];
  me?: { name: string; icon: string; dot: number };
}
/** How the dots stand at a time: far apart by `s`, each at its place; those who have left have none. */
interface Order { s: number; at: ([number, number] | undefined)[]; blocks: { group: number; count: number; x: number; y: number; w: number }[] }

/** More than these cannot be told apart. */
export const MOST_DOTS = 2000;

const crowds = new WeakMap<Scene, Crowd>();
/** Who belongs to whom. The first line counts everybody if it has room for the lines after it. */
export function crowdOf(scene: Scene): Crowd {
  const known = crowds.get(scene);
  if (known) return known;
  const tops = scene.items.filter((item) => !item.of);
  const sum = (items: Item[]) => items.reduce((all, { count }) => all + count, 0);
  const whole = tops.length > 1 && sum(tops.slice(1)) <= tops[0].count ? tops[0] : scene.items.some((item) => item.of === tops[0]) || tops.length === 1 ? tops[0] : undefined;
  const named = tops.filter((item) => item !== whole);
  const parts = (group?: Item) => scene.items.filter((item) => item.of && item.of === group);
  const groups: Group[] = named.map((item) => ({ item, count: item.count, parts: parts(item) }));
  const rest = (whole?.count ?? 0) - sum(named);
  // whoever belongs to no group stays behind, and so do the parts of the whole
  if (rest > 0) groups.push({ count: rest, parts: parts(whole) });
  const total = groups.reduce((all, { count }) => all + count, 0);
  // the same crowd every time: everybody gets a place by lot, so that the few are scattered among the many
  const homes = Array.from({ length: total }, (_, i) => i);
  let seed = 20_261_224 + total;
  for (let i = total - 1; i > 0; i--) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const j = Math.floor((seed / 0x80000000) * (i + 1));
    [homes[i], homes[j]] = [homes[j], homes[i]];
  }
  const dots: Crowd["dots"] = [];
  groups.forEach(({ count, parts }, group) => {
    const ends = parts.map((_, i) => sum(parts.slice(0, i + 1)));
    for (let k = 0; k < count; k++) dots.push({ group, part: ends.findIndex((end) => k < end), home: homes[dots.length] });
  });
  const crowd: Crowd = { total, whole, groups, dots };
  // "You in healthy positive": the last one of those, so that the others can still be counted
  const [, name = "", where = ""] = /^(.+?)\s*(?:\bin\b|\bof\b|=|:|\|)\s*(.+)$/i.exec(scene.opts.follow ?? "") ?? [, scene.opts.follow ?? ""];
  if (name) {
    const said = where.toLowerCase();
    const fits = (label: string) => Boolean(label) && said.includes(label.toLowerCase());
    const score = ({ group, part }: Crowd["dots"][number]) => (fits(groups[group].item?.label ?? "") ? 2 : 0) + (part >= 0 && fits(groups[group].parts[part].label) ? 1 : 0);
    const best = Math.max(...dots.map(score));
    const dot = dots.findLastIndex((x) => score(x) === best);
    const [, icon, plain] = /^(\P{L}*)(.*)$/u.exec(name)!;
    crowd.me = { name: plain.trim() || name, icon: icon.trim(), dot };
  }
  crowds.set(scene, crowd);
  return crowd;
}

const NUMBER = { size: 68, weight: 800 };
const NAME = { size: 44, weight: 600 };
const RING = { size: 38, weight: 600 };
const [LINE, MORE] = [88, 54];

/** How wide the words above some dots are. */
const wordsOf = (pen: Pen, count: string, label: string, icon = "") => (icon ? 84 : 0) + pen.width(count, NUMBER) + (label ? 16 + pen.width(label, NAME) : 0);

/** Blocks beside each other, or one under the other, with the dots as far apart as fits. */
function arrange(pen: Pen, box: Rect, blocks: { group: number; members: number[]; words: number; lines: number }[], total: number, most: number): Order {
  const down = !wide(pen);
  const [gapX, gapY] = [90, 34];
  const lines = Math.max(...blocks.map((block) => block.lines));
  for (let s = most; ; s *= 0.97) {
    const sizes = blocks.map(({ members: { length }, words, lines: own }) => {
      const tall = down ? box.h : box.h - lines;
      const square = Math.ceil(Math.sqrt(length * (down ? 2.4 : 1.25)));
      const columns = Math.max(1, Math.min(length, Math.floor(box.w / s), Math.max(square, Math.ceil(length / Math.max(1, Math.floor(tall / s))))));
      return { columns, w: Math.max(words, columns * s), h: Math.ceil(length / columns) * s + (down ? own : lines) };
    });
    const w = down ? Math.max(...sizes.map((size) => size.w)) : sizes.reduce((sum, size) => sum + size.w, 0) + gapX * (blocks.length - 1);
    const h = down ? sizes.reduce((sum, size) => sum + size.h, 0) + gapY * (blocks.length - 1) : Math.max(...sizes.map((size) => size.h));
    if ((w > box.w + 1 || h > box.h + 1) && s > 7) continue;
    const at: Order["at"] = Array(total).fill(undefined);
    let [x, y] = [box.x + Math.max(0, box.w - w) / 2, box.y + Math.max(0, box.h - h) / 2];
    const placed = blocks.map(({ group, members, lines: own }, i) => {
      const { columns, ...size } = sizes[i];
      const top = y + (down ? own : lines);
      members.forEach((dot, k) => (at[dot] = [x + ((k % columns) + 0.5) * s, top + (Math.floor(k / columns) + 0.5) * s]));
      const block = { group, count: members.length, x, y: top, w: size.w };
      if (down) y += size.h + gapY;
      else x += size.w + gapX;
      return block;
    });
    return { s, at, blocks: placed };
  }
}

const orders = new WeakMap<Scene, Map<string, Order>>();
/** The crowd before anybody has stepped out ("home"), its groups ("groups"), or only those with a label. */
function orderOf(pen: Pen, scene: Scene, box: Rect, which: string): Order {
  const crowd = crowdOf(scene);
  const key = `${pen.W}x${pen.H} ${Math.round(box.y)} ${which}`;
  const mine = orders.get(scene) ?? new Map<string, Order>();
  orders.set(scene, mine);
  const known = mine.get(key);
  if (known) return known;
  const { dots, groups, total } = crowd;
  const all = dots.map((_, i) => i);
  let order: Order;
  if (which === "home") {
    order = arrange(pen, box, [{ group: -1, members: all, words: 0, lines: LINE + (crowd.whole ? 0 : -LINE + 20) }], total, 64);
    const places = order.at;
    order = { ...order, at: dots.map(({ home }) => places[home]) };
  } else if (which === "groups") {
    order = arrange(pen, box, groups.map(({ item, parts }, group) => ({
      group, members: all.filter((i) => dots[i].group === group),
      words: Math.max(wordsOf(pen, item?.written ?? "", item?.label ?? "", item?.icon), ...parts.map((part) => 50 + pen.width(`${part.written} ${part.label}`, RING))),
      lines: LINE + parts.length * MORE,
    })), total, 64);
  } else {
    const label = which.slice(5);
    const inside = (i: number) => groups[dots[i].group].item?.label.toLowerCase() === label || groups[dots[i].group].parts[dots[i].part]?.label.toLowerCase() === label;
    const blocks = groups.map((group, i) => ({ group: i, members: all.filter((dot) => dots[dot].group === i && inside(dot)), words: 0, lines: LINE + (group.item?.label.toLowerCase() === label ? group.parts.length * MORE : LINE) })).filter(({ members }) => members.length);
    for (const block of blocks) block.words = Math.max(wordsOf(pen, String(block.members.length), groups[block.group].item?.label ?? "others", groups[block.group].item?.icon), 200);
    order = arrange(pen, box, blocks, total, 78);
  }
  mine.set(key, order);
  return order;
}

export interface Share { t: number; /** The camera's place in the scene. */ look: number; group: number; says: string }
/** Where the voice says how large a group is among those who are left: of 59 with a positive test, 9 are "fifteen percent". */
export function sharesOf(scene: Scene, words: Word[]): Share[] {
  const { groups } = crowdOf(scene);
  return scene.camera.flatMap(({ item, t }, look) => {
    const label = item?.label.toLowerCase();
    const counts = groups.map(({ parts }) => parts.find((part) => part.label.toLowerCase() === label)?.count ?? 0);
    const sum = counts.reduce((a, b) => a + b, 0);
    if (!item?.of || counts.filter(Boolean).length < 2) return [];
    const heard = words.filter(({ s }) => s >= t && s < (scene.camera[look + 1]?.t ?? scene.end));
    const starts: number[] = [];
    let text = "";
    for (const { w } of heard) {
      starts.push(text.length);
      text += `${w} `;
    }
    for (const { said, at, values } of numbersIn(text)) {
      if (!/^\s*(?:%|percent\b|per cent\b)/i.test(text.slice(at + said.length)) && !/%$/.test(said)) continue;
      for (const value of values) {
        const group = counts.findIndex((count) => count && Math.abs(value - (count / sum) * 100) < 0.75);
        if (group >= 0) return [{ t: heard[starts.findLastIndex((start) => start <= at)].s, look, group, says: `${value}%` }];
      }
    }
    return [];
  });
}

export function dots(pen: Pen, scene: Scene, area: Rect, view: View): void {
  const { look, g } = pen;
  let box = heading(pen, scene, area);
  if (scene.opts.source) box = { ...box, h: box.h - 50 };
  const { whole, groups, dots: all, me, total } = crowdOf(scene);
  const known = (item?: Item) => (item ? pen.p(item.cue, 0.35) : 0);
  // everybody parts when the first group is named
  const parting = Math.min(...groups.flatMap(({ item, parts }) => (item ? [item, ...parts] : parts)).map(({ cue }) => cue));
  const alone = groups.length === 1 && !groups[0].item;
  const changes = [
    { t: alone ? Infinity : parting + 0.25, order: orderOf(pen, scene, box, "groups"), only: "" },
    ...scene.camera.map(({ item, t }) => ({ t, order: orderOf(pen, scene, box, item ? `only ${item.label.toLowerCase()}` : alone ? "home" : "groups"), only: item?.label ?? "" })),
  ];
  const home = orderOf(pen, scene, box, alone && groups[0].parts.length ? "groups" : "home");
  const states = [{ t: -Infinity, order: home, only: "" }, ...changes];
  /** How far each change has come, for a dot that sets out a little later than the first one. */
  const come = (late: number) => states.map(({ t }, i) => (i ? pen.p(t + late, 0.8, inOutCubic) : 1));
  const there = pen.p(whole?.cue ?? scene.start, 0.8, linear);
  const largest = Math.max(...groups.map(({ count }) => count));
  const colours = [look.mark, look.alt, "#8B6CF6", "#0FA3B8", "#C77700", look.good, look.bad];
  const named = groups.filter((group) => group.item);
  /** The many stay as they are, and the others are told apart by colour, too. */
  const hue = (group: Group) => (named.length > 1 && group.count === largest && groups.indexOf(group) === groups.findIndex(({ count }) => count === largest) ? look.sub : (colours[named.indexOf(group)] ?? look.sub));
  const rings = [...new Set(groups.flatMap(({ parts }) => parts.map(({ label }) => label.toLowerCase())))];
  const ringOf = (part: Item) => [look.alt, "#8B6CF6", "#0FA3B8"][rings.indexOf(part.label.toLowerCase()) % 3];

  pen.layer = "crowd";
  // dots of the same colour are one shape: a thousand of them cost as much as a few
  const fills = new Map<string, [number, number, number][]>();
  const edges = new Map<string, [number, number, number][]>();
  const lay = (to: Map<string, [number, number, number][]>, colour: string, a: number, spot: [number, number, number]) => {
    if (a < 0.01) return;
    const key = `${colour}|${a.toFixed(2)}`;
    to.set(key, [...(to.get(key) ?? []), spot]);
  };
  let mine: [number, number, number] | undefined;
  const steps = Array.from({ length: 13 }, (_, i) => come((i / 12) * 0.18));
  all.forEach(({ group, part, home: seat }, i) => {
    let [x, y, s, a] = [...(home.at[i] ?? [0, 0]), home.s, 0.32 + 0.68 * Math.min(1, Math.max(0, there * 1.6 - (seat / total) * 0.6))];
    const progress = steps[Math.floor((seat / total) * 12.99)];
    states.forEach(({ order }, k) => {
      const [p, to] = [progress[k], order.at[i]];
      if (!k || !p) return;
      if (!to) return void (a *= 1 - p);
      // whoever was away comes back where they are needed
      if (states[k - 1].order.at[i]) [x, y] = [x + (to[0] - x) * p, y + (to[1] - y) * p];
      else [x, y, a] = [...to, p];
      s += (order.s - s) * p;
    });
    if (me?.dot === i) return void (mine = [x, y, s]);
    const lit = known(groups[group].item);
    lay(fills, look.sub, a * (1 - lit) * 0.8, [x, y, s * 0.34]);
    lay(fills, hue(groups[group]), a * lit, [x, y, s * 0.34]);
    const mark = groups[group].parts[part];
    if (mark) lay(edges, ringOf(mark), a * known(mark), [x, y, s * (0.44 + 0.2 * (1 - pen.p(mark.cue, 0.4, outBack)))]);
  });
  const trace = (spots: [number, number, number][]) => {
    g.beginPath();
    for (const [x, y, r] of spots) {
      g.moveTo(x + r, y);
      g.arc(x, y, r, 0, Math.PI * 2);
    }
  };
  for (const [key, spots] of fills) pen.put(0, 0, { a: Number(key.split("|")[1]) }, () => {
    trace(spots);
    g.fillStyle = key.split("|")[0];
    g.fill();
  });
  for (const [key, spots] of edges) pen.put(0, 0, { a: Number(key.split("|")[1]) }, () => {
    trace(spots);
    g.strokeStyle = key.split("|")[0];
    g.lineWidth = Math.max(3, spots[0][2] * 0.28);
    g.stroke();
  });

  // the words above each block, in every state of the crowd
  const strength = (k: number) => (k ? pen.p(states[k].t + 0.3, 0.35) : 1) * (1 - pen.p(states[k + 1]?.t ?? Infinity, 0.25));
  const words = (count: string, label: string, x: number, y: number, colour: string, icon = "") => {
    if (icon) pen.icon(icon, x + 34, y, 68);
    const left = x + (icon ? 84 : 0);
    const right = pen.text(count, left, y, { ...NUMBER, color: colour }) + left + 16;
    if (label) pen.text(label, right, y + 6, { ...NAME, color: look.ink });
  };
  const ring = (part: Item, x: number, y: number) => {
    pen.disc(x + 17, y, 14, { stroke: ringOf(part), width: 6 });
    pen.text(`${part.written} ${part.label}`, x + 48, y + 2, RING);
  };
  states.forEach(({ order, only }, k) => {
    const a = strength(k);
    if (!a) return;
    if (!k && whole && !(alone && groups[0].parts.length)) {
      const [{ x, y }] = order.blocks;
      pen.layer = "crowd";
      pen.put(x, y, { a: a * (waiting(pen, scene, whole.cue) + known(whole)) }, () => words(whole.written!, whole.label, x, y - 48, look.ink, whole.icon));
    }
    if (!k && !alone) return;
    for (const { group, count, x, y } of order.blocks) {
      const { item, parts } = groups[Math.max(0, group)];
      const own = !only || item?.label === only ? parts : [];
      pen.layer = `group ${group + 1}`;
      const top = y - own.length * MORE - 48;
      const [from, name] = [item ?? (alone ? whole : undefined), item?.label ?? (alone ? (whole?.label ?? "") : "others")];
      if (from || only) pen.put(x, y, { a: a * (only ? 1 : known(from)) }, () => words(only && item?.label !== only ? String(count) : from!.written!, name, x, top, from === whole ? look.ink : hue(groups[group]), from?.icon));
      own.forEach((part, i) => pen.put(x, y, { a: a * known(part) }, () => ring(part, x, top + 68 + i * MORE)));
    }
    // what all of these have in common
    const common = only && groups.flatMap(({ parts }) => parts).find((part) => part.label.toLowerCase() === only.toLowerCase());
    if (common) {
      const x = Math.min(...order.blocks.map((block) => block.x));
      const y = Math.min(...order.blocks.map((block) => block.y)) - LINE - 48;
      const sum = order.blocks.reduce((all, { count }) => all + count, 0);
      pen.layer = "common";
      pen.put(x, y, { a }, () => {
        pen.disc(x + 24, y, 20, { stroke: ringOf(common), width: 8 });
        words(String(sum), common.label, x + 66, y, look.ink);
        const share = sharesOf(scene, view.plan.words).find(({ look }) => look === k - 2);
        if (!share) return;
        const left = x + 66 + wordsOf(pen, String(sum), common.label) + 44;
        const group = groups[share.group];
        pen.put(left, y, pen.enter(share.t), () => {
          const right = left + pen.text(share.says, left, y, { ...NUMBER, color: hue(group) }) + 16;
          pen.text(group.item?.label ?? "others", right, y + 6, NAME);
        });
      });
    }
  });
  if (me && mine) {
    const [x, y, s] = mine;
    const r = Math.max(15, s * 0.44);
    pen.layer = "followed";
    pen.disc(x, y, r + 5, { fill: look.ink });
    pen.disc(x, y, r, { fill: look.hi });
    const size = upright(pen) ? 34 : 32;
    const right = x + pen.width(me.name, { size, weight: 700 }) + 90 < box.x + box.w;
    pen.chip(me.name, right ? x + r + 14 : x - r - 14, y, { size, icon: me.icon || undefined, align: right ? "left" : "right" });
  }
  sourceLine(pen, scene, area);
}
