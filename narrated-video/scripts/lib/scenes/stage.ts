// Where actors stand on a stage and how they look: as large as the places allow, feet on the ground, with a body if
// they are alive. Their moves are in `diagram.ts`, which `flow` scenes share.
import type { Pen } from "../pen.ts";
import { findItem } from "../script.ts";
import { placesOf } from "../styles.ts";
import type { Item, Rect, Scene } from "../types.ts";
import { safeArea, signAt, wide, upright } from "./common.ts";
import { type Motion, alike, bodyOf, bottomOf, figure, fits, handAt, hatOn, isBadge, isHat, restOn, rolls, tallness, turned, walks } from "./figure.ts";

/** A box of a diagram or an actor of a stage, around (x, y). `whole`: a figure with a body, or a crowd of them. */
export interface Node { item: Item; x: number; y: number; w: number; h: number; card: boolean; /** The size of its label. */ text?: number; whole?: boolean; /** Stands on the ground. */ firm?: boolean; /** In whose left (-1) or right (1) hand it is, as seen by the viewer. */ hand?: -1 | 1;
  /** Its name is above it, because below it is somebody's face. */
  over?: boolean;
  /** It hovers elsewhere than the script says: where that was, what it would have hidden there or been hidden by, and whether that one only comes later. */
  aside?: { from: [number, number]; of?: Node; later?: boolean } }
/** What a node looks like at one moment. `air` is how far its feet are off the ground; `worn`: by somebody else. */
export interface Pose extends Motion { x: number; y: number; air: number; worn: boolean; /** On its way to somebody or somewhere. */ moving: boolean; /** When it last set out or arrived. */ since: number; k: number; rot: number; a: number; icon: string; count: number; glow: number }

/** Things that are larger than a person wherever they stand on the ground. */
const LARGE: [RegExp, number][] = [
  [/^[🏠🏡🏢🏬🏭🏰🏯🏛🏦🏥🏫🏪🏨⛪🕌🗼🗽🏗🎡🎪🌳🌲🌴🎄🚪🚀🦒]/u, 1.9],
  [/^(?:[🧍🚶🏃💃🕺🏋🤸⛹🤾🤺👫👬👭👯]|.*\u200D🦯)/u, 1.75],
  [/^(?:[🚴🚵🏇🧎🏌⛷🏂🏄]|.*\u200D[🦼🦽])/u, 1.6],
  [/^[🚗🚕🚙🚌🚎🏎🚓🚑🚒🚐🛻🚚🚛🚜🛺🚂🚃🚋🚆🚄🚅🚢⛴🛥⛵✈🚁🐘🦣🦏🦛🦕🦖🐋🐎🐄🐂🐃🐪🐫🦓🦌🦬🫏🛏🛋⛺🪜🚤🛳🗄👥👤👪]/u, 1.45],
  [/^[🚲🏍🛵🛴🛒🦍🐅🐆]/u, 1.25],
];
const large = (icon: string): number | undefined => LARGE.find(([test]) => test.test(alike(icon)))?.[1];

/** What stays on the ground wherever it goes: whoever has feet or wheels, and what is too large to be carried. */
export const grounded = ({ firm, whole, item: { icon } }: Node): boolean => !!firm && (!!whole || rolls(icon) || walks(icon) || !!large(icon));

/** How far up an arm is that holds something out. */
export const HELD = 0.42;
/** Whether somebody takes what comes to them into their hand. */
export const takes = (by: Node, node: Node): boolean => !!by.whole && most(by.item) === 1 && !node.card && !node.whole && most(node.item) === 1 && fits(node.item.icon);
/** Where something is in a hand, from the middle of whoever holds it. */
export function inHand(by: Node, h: number, hand: number, up = 0, step = 0, icon = by.item.icon): [number, number] {
  const [dx, dy] = handAt(bodyOf(icon) ?? bodyOf(by.item.icon)!, by.h, hand, up, step);
  return [dx + hand * h * 0.22, dy - h * 0.12];
}

/** A size in the script makes something larger or smaller than that, never a house smaller than its owner by accident. */
function scale({ icon, size }: Item, firm: boolean): number {
  const usual = (firm && large(icon)) || 1;
  return size === 1 ? usual : size > 1 ? Math.max(size, usual) : size;
}

export const stageArea = (pen: Pen): Rect => {
  const area = safeArea(pen, true);
  const top = upright(pen) ? area.y : 60;
  return { x: 50, y: top, w: pen.W - 100, h: area.y + area.h - top };
};

/** How far from the left something is. Below 0 and above 100 it is just outside, with all that it carries, where nobody sees
 *  it yet, or any more. */
export const across = (pen: Pen, percent: number, w: number): number => {
  const box = stageArea(pen);
  return percent < 0 ? -w : percent > 100 ? pen.W + w : box.x + (box.w * percent) / 100;
};

/** The title of a stage hangs on a plate in the corner. Where a film begins with a stage, it is the headline of the film. */
export function titlePlate(pen: Pen, scene: Scene) {
  const { look } = pen;
  const lead = !scene.index;
  const lines = !lead ? 1 : wide(pen) ? 2 : 3;
  const style = { size: lead ? 68 : 44, min: 32, weight: look.headWeight, family: look.head, lines, lh: 1.1 };
  const text = look.caps ? scene.title.toUpperCase() : scene.title;
  const { width, height, size } = pen.fit(text, { w: pen.W * (upright(pen) ? 0.56 : 0.6), h: lines * 75 }, style);
  return { text, width, style: { ...style, size, valign: "middle" as const }, r: { x: 50, y: signAt(pen).y - 41, w: scene.title ? width + 56 : 0, h: Math.max(82, height + 26) } };
}

/** The most there will ever be of a crowd: it is laid out for that. */
export const most = (item: Item) => Math.min(24, Math.max(item.count, ...item.acts.filter((act) => act.verb === "count").map((act) => Number(act.arg) || 1)));
/** How a crowd of figures lines up: in rows, one behind the other. `k` is how tall each is. */
function lineUp(count: number): { columns: number; k: number; h: number } {
  const columns = count <= 4 ? count : Math.ceil(Math.sqrt(count * 2));
  const rows = Math.ceil(count / columns);
  const k = count === 1 ? 1 : (0.84 - rows * 0.06);
  return { columns, k, h: k * (1 + DEEP * (rows - 1)) };
}
/** How far apart figures of a crowd stand, in parts of their width and height. */
const [APART, DEEP] = [0.76, 0.17];

/** Roughly how far from the left somebody is at a time. */
const about = (item: Item, t: number): number => parseFloat(item.acts.findLast(({ verb, arg, t: when }) => verb === "to" && when <= t && /^-?\d/.test(arg))?.arg ?? String(item.at?.[0]));
/** The hand in which somebody has the first thing that they carry: the one towards whoever gets it, so that it need not pass
 *  in front of them, or else the one towards the middle of the picture. */
function firstHand(pen: Pen, scene: Scene, by: Node, carried: Item[]): -1 | 1 {
  for (const [i, item] of carried.entries()) {
    const act = item.acts.find(({ verb }) => verb === "to");
    const to = act && findItem(scene, act.arg);
    const way = to ? Math.sign(about(to, act.t) - about(by.item, act.t)) : 0;
    if (way) return (i ? -way : way) as -1 | 1;
  }
  return by.x > pen.W * 0.6 ? -1 : 1;
}

/** Whether somebody may stand in front of what hovers, which is no reason to step aside: it is larger than they are, as a moon is, and its name can be
 *  read. Whoever is listed later stands in front. */
export function behind(pen: Pen, nodes: Node[], node: Node, other: Node, [x, y] = [node.x, node.y], [ox, oy] = [other.x, other.y]): boolean {
  if (nodes.indexOf(other) < nodes.indexOf(node) || node.h < other.h) return false;
  const { label } = node.item;
  return !label || Math.abs(x - ox) > (pen.width(label, { size: 38, weight: 700 }) + 46 + other.w * 0.7) / 2 || Math.abs(y + node.h / 2 + 30 - oy) > (other.h + 60) / 2;
}

/** Finds a place for everybody. `old`: whoever was there on the last visit, and where they were in the end. */
export function placeStage(pen: Pen, scene: Scene, nodes: Item[], old: (Node & { now: [number, number] })[] = []): Node[] {
  const box = stageArea(pen);
  const loose = nodes.filter((node) => !node.at && !node.near && !node.was);
  const ground = (pen.H * (placesOf(scene.opts.bg)[0]?.horizon ?? 70)) / 100;
  const plate = titlePlate(pen, scene).r;
  const lay = (crowd: number): Node[] => {
    const placed: Node[] = [];
    for (const item of nodes) {
      const was = old.find((node) => node.item === item.was);
      if (was) {
        const { now: _, ...same } = was;
        placed.push({ ...same, item, aside: undefined });
        continue;
      }
      const unit = (upright(pen) ? 0.88 : 1) * crowd;
      const [px, py] = item.at ?? [((loose.indexOf(item) + 0.5) / loose.length) * 100, NaN];
      const host = placed.find((node) => node.item === item.near);
      const there = host && !item.on && old.find((node) => node.item === host.item.was)?.now;
      const by = host && there ? { ...host, x: there[0], y: there[1] } : host;
      const body = bodyOf(item.icon);
      const crew = lineUp(most(item));
      const tall = 440 * unit * scale(item, false) * crew.h;
      // In the air an emoji is a portrait. An illustrated actor still has hands, wings or a tail.
      const whole = !!body && !item.on && (body.kind === "drawn" || Number.isNaN(py) || box.y + (box.h * py) / 100 + tall / 2 > ground - 20);
      const firm = whole || (Number.isNaN(py) && !item.on);
      let h = whole ? tall : (body ? 300 : 235) * unit * scale(item, firm && !by);
      let w = h;
      if (whole) {
        const each = ((tall / crew.h) * crew.k) / tallness(body);
        w = each * (body.kind === "seated" ? 1.24 : 0.98) * (1 + APART * (crew.columns - 1));
      }
      let hand: Node["hand"];
      let [x, y] = [across(pen, px, w), Number.isNaN(py) ? ground + (whole ? 34 - h / 2 : 16 - (bottomOf(item.icon) - 0.5) * h) : box.y + (box.h * py) / 100];
      if (by && item.on) {
        // on its middle, or below the face in a portrait, where a hat is not in the way; several share the height
        const all = nodes.filter((other) => other.on && other.near === item.near && (by.whole || !isHat(other.icon) || !hatOn(by.item.icon, by.h)));
        const { down, room } = by.whole ? { down: 0.16, room: 0.34 } : restOn(by.item.icon);
        w = h = Math.min(room / all.length, 0.36) * by.h * item.size;
        [x, y] = [by.x, by.y + by.h * down + (all.indexOf(item) - (all.length - 1) / 2) * h * 1.08];
        const carried = by.whole && most(by.item) === 1 ? all.filter((other) => !isHat(other.icon) && !isBadge(other.icon)) : [];
        const place = carried.indexOf(item);
        const brim = isHat(item.icon) ? hatOn(by.item.icon, by.h) : undefined;
        if (brim || (by.whole && isHat(item.icon))) {
          w = h = brim ? brim.w * item.size : by.w * 0.6;
          [x, y] = brim ? [by.x + brim.x, by.y + brim.y - (bottomOf(item.icon) - 0.5) * h] : [by.x, by.y - by.h * 0.5];
        } else if (place === 0 || place === 1) {
          // two hands
          const first = firstHand(pen, scene, by, carried);
          hand = place ? (-first as -1 | 1) : first;
          w = h = by.h * 0.28 * item.size;
          const [dx, dy] = inHand(by, h, hand);
          [x, y] = [by.x + dx, by.y + dy];
        }
      } else if (by) [x, y] = [by.x + (item.side ?? (by.x < pen.W * 0.6 ? 1 : -1)) * (by.w * 0.5 + w * 0.42), by.y + level(by, { h, whole })];
      const away = x < 0 || x > pen.W;
      placed.push({ item, x: away ? x : Math.min(box.x + box.w - w * 0.45, Math.max(box.x + w * 0.45, x)), y: Math.min(box.y + box.h - h * 0.5 - (item.label ? 56 : 0), Math.max(box.y + h * 0.5, y)), w, h, card: false, whole, firm, hand });
    }
    // what hovers over somebody makes room, upwards or a little to the side, rather than make everybody small
    for (const node of placed) if (!node.item.was && !node.firm && !node.item.on && !node.item.near && node.x > 0 && node.x < pen.W) {
      const { x, y } = node;
      const label = node.item.label ? 58 : 0;
      const [left, right] = [box.x + node.w / 2, box.x + box.w - node.w / 2];
      // what is in front of the lower half of something is meant to be there
      const others = placed.filter((other) => other !== node && other.item !== node.item.near && !(other.firm && other.y < y) && !(other.item.on && other.item.near === node.item));
      const shared = (px: number, py: number, cx: number, cy: number, w: number, h: number) => Math.max(0, (w + node.w * 0.9) / 2 - Math.abs(px - cx)) * Math.max(0, (h + node.h + label) / 2 - Math.abs(py + label / 2 - cy));
      const meets = (other: Node, px: number, py: number) => (behind(pen, placed, node, other, [px, py]) ? 0 : shared(px, py, other.x, other.y, other.w * 0.9, other.h));
      const hides = (px: number, py: number) => others.reduce((sum, other) => sum + meets(other, px, py), 0) + shared(px, py, plate.x + plate.w / 2, plate.y + plate.h / 2, plate.w, plate.h);
      if (hides(x, y) <= 0) continue;
      const [most] = others.filter((other) => meets(other, x, y) > 0).sort((a, b) => meets(b, x, y) - meets(a, x, y));
      const beside = others.flatMap((other) => [-1, 1].map((side) => [other.x + side * ((other.w + node.w) * 0.45 + 2), y]));
      const above = others.map((other) => [x, other.y - (other.h + node.h) / 2 - label - 4]);
      const places = [[x, y], ...above, [x, plate.y + plate.h + node.h / 2 + 4], ...beside, ...beside.flatMap(([px]) => above.map(([, py]) => [px, py]))].map(([px, py]) => [Math.min(right, Math.max(left, px)), Math.max(box.y + node.h / 2, py)]);
      const cost = ([px, py]: number[]) => hides(px, py) / 40 + Math.abs(px - x) * 2 + Math.abs(py - y);
      [node.x, node.y] = places.reduce((best, place) => (cost(place) < cost(best) - 1 ? place : best)) as [number, number];
      if (node.x !== x || node.y !== y) node.aside = { from: [x, y], of: most };
    }
    return placed;
  };
  // as large as the places allow: no two may touch that would not touch anyway
  const touching = (all: Node[]) => all.reduce((sum, a, i) => sum + all.slice(i + 1).filter((b) => a.item.near !== b.item && b.item.near !== a.item && !a.item.on && !b.item.on && Math.abs(a.x - b.x) < (a.w + b.w) * 0.45 && Math.abs(a.y - b.y) < (a.h + b.h) * 0.5 + 60).length, 0);
  const least = touching(lay(0.66));
  let crowd = 1.2;
  while (crowd > 0.67 && touching(lay(crowd)) > least) crowd -= 0.04;
  return lay(crowd);
}

/** How much lower than the middle of `target` something beside it has its own: people share the ground, and what they
 *  handle is at the height of their hands. */
export const level = (target: Pick<Node, "h" | "whole">, node: Pick<Node, "h" | "whole">): number => (target.h - node.h) * (node.whole ? 0.5 : target.whole ? 0.14 : 0.22);

/** The shadow keeps an actor on the ground, also while it hops. */
export function shadow(pen: Pen, node: Node, now: Pose): void {
  if (!node.firm) return;
  const { g } = pen;
  g.beginPath();
  g.ellipse(now.x, now.y + node.h * now.k * (node.whole ? 0.5 : bottomOf(node.item.icon) - 0.5) - (node.whole ? 6 : 2), node.w * now.k * 0.46, 15, 0, 0, 7);
  g.fillStyle = `rgba(20,24,40,${0.17 - Math.min(0.08, now.air / 900)})`;
  g.fill();
}

/** An actor, or a crowd of them, at the middle of its pose. */
export function actor(pen: Pen, node: Node, now: Pose): void {
  const { x, y } = now;
  if (now.glow > 0) {
    // a halo: white where it is brightest, so that yellow things stand out in it too
    const { g } = pen;
    const [rx, ry] = [node.w * (node.whole ? 0.8 : 0.92), node.h * (node.whole ? 0.66 : 0.92)];
    const light = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const [at, color] of [[0, "255,255,255,0.95"], [0.45, "255,244,190,0.9"], [0.7, "255,205,60,0.55"], [1, "255,190,30,0"]] as const) light.addColorStop(at, `rgba(${color})`);
    g.save();
    g.translate(x, y);
    g.scale(rx * now.glow, ry * now.glow);
    g.beginPath();
    g.arc(0, 0, 1, 0, 7);
    g.fillStyle = light;
    g.fill();
    g.restore();
  }
  if (node.whole) {
    const { columns, k, h } = lineUp(most(node.item));
    const tall = (node.h / h) * k;
    const each = tall / tallness(bodyOf(node.item.icon)!);
    const body = bodyOf(now.icon);
    for (let i = 0; i < Math.min(24, now.count); i++) {
      const row = Math.floor(i / columns);
      const inRow = Math.min(columns, now.count - row * columns);
      const left = x + ((i % columns) - (inRow - 1) / 2) * each * 0.98 * APART;
      const middle = y - node.h / 2 + tall / 2 + row * tall * DEEP;
      const move = i % 2 ? { ...now, step: -now.step } : now;
      if (body) figure(pen, now.icon, body, left, middle, tall, Math.max(0, node.item.nth) + i, move);
      else pen.icon(now.icon, left, middle + tall / 2 - each / 2, each, i > 0, true, now.icon, turned(now.icon, now.heading));
    }
    return;
  }
  const count = Math.min(12, now.count);
  const turn = turned(now.icon, now.heading);
  if (count <= 1) return pen.icon(now.icon, x, y, node.h, false, true, now.icon, turn);
  const columns = Math.ceil(Math.sqrt(count * 1.5));
  const total = Math.ceil(count / columns);
  const each = Math.min(node.h * 0.62, (node.h * 1.5) / columns);
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / columns);
    const inRow = Math.min(columns, count - row * columns);
    pen.icon(now.icon, x + ((i % columns) - (inRow - 1) / 2) * each * 0.82, y + (row - (total - 1) / 2) * each * 0.8, each, i > 0, true, now.icon, turn);
  }
}
