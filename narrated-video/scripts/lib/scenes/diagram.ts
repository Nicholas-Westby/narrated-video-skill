// Things and the arrows between them. `flow` lays boxes out by itself; `stage` puts actors on a backdrop where the
// script says, and lets them act on spoken words. Both share one engine, so an item that appears in two scenes in
// a row glides from its old place to its new one: the viewer keeps hold of it.
import { comesWhole } from "../cinema.ts";
import { type Ease, inOutCubic, linear, outBack } from "../clock.ts";
import type { Pen, Side } from "../pen.ts";
import type { Act, Item, Rect, Scene } from "../types.ts";
import { mix } from "../canvas.ts";
import { isBack, visitBefore } from "../home.ts";
import { takeIcon } from "../loose.ts";
import { findItem } from "../script.ts";
import { type View, cornerOf, focus, ghost, heading, heads, hueOf, inkOn, quietly, safeArea, signAt, upright, wide } from "./common.ts";
import { bodyOf, bottomOf, chestOf, handAt, rolls, walks } from "./figure.ts";
import { HELD, type Node, type Pose, across, actor, behind, grounded, inHand, level, placeStage, shadow, stageArea, takes, titlePlate } from "./stage.ts";

type Point = [number, number];

const boxes = (scene: Scene) => scene.items.filter((item) => !item.from);
const arrows = (scene: Scene) => scene.items.filter((item) => item.from && item.to);
const isDiagram = (scene?: Scene) => scene?.kind === "flow" || scene?.kind === "stage";

/** Which column (or row) of the diagram each box belongs to: one after everything that points at it. */
function ranks(scene: Scene): Map<Item, number> {
  const nodes = boxes(scene);
  const order = new Map(nodes.map((node, i) => [node, i]));
  const rank = new Map(nodes.map((node) => [node, 0]));
  // an arrow to a box listed earlier goes back, and does not push that box further along
  const forward = arrows(scene).filter((arrow) => order.get(arrow.from!)! < order.get(arrow.to!)!);
  if (!forward.length) return new Map(nodes.map((node, i) => [node, i]));
  for (let round = 0; round < nodes.length; round++) for (const { from, to } of forward) rank.set(to!, Math.max(rank.get(to!)!, rank.get(from!)! + 1));
  return rank;
}

/** The box with the most arrows in the middle, the others on both sides of it (above and below when upright): what
 *  sends to it first, what gets something from it last. */
function placeHub(pen: Pen, scene: Scene, box: Rect): Node[] {
  const all = arrows(scene);
  const count = (item: Item) => all.filter((arrow) => arrow.from === item || arrow.to === item).length;
  const hub = boxes(scene).reduce((a, b) => (count(b) > count(a) ? b : a));
  const others = boxes(scene).filter((item) => item !== hub);
  const senders = others.filter((item) => all.some((arrow) => arrow.from === item && arrow.to === hub));
  // all of one sort, or nearly so, are split in the middle
  const mixed = senders.length && senders.length < others.length && Math.max(senders.length, others.length - senders.length) <= Math.ceil(others.length / 2) + 1;
  const first = mixed ? senders : others.slice(0, Math.ceil(others.length / 2));
  const sides = [first, others.filter((item) => !first.includes(item))];
  const most = Math.max(...sides.map((side) => side.length));
  const down = !wide(pen);
  const across = (down ? box.w : box.h) / most;
  const w = down ? Math.min(400, across - 28) : Math.min(360, box.w * 0.21);
  const h = down ? Math.min(230, box.h * 0.19) : Math.min(260, across - 28);
  const middle = [box.x + box.w / 2, box.y + box.h / 2];
  return [
    { item: hub, x: middle[0], y: middle[1], w: down ? Math.max(w, 320) : w, h: Math.max(h, Math.min(230, box.h * 0.4)), card: true },
    ...sides.flatMap((side, s) => side.map((item, i) => {
      const off = (i - (side.length - 1) / 2) * across;
      const away = (s ? 1 : -1) * ((down ? box.h : box.w) - (down ? h : w)) / 2;
      return { item, x: middle[0] + (down ? off : away), y: middle[1] + (down ? away : off), w, h, card: true };
    })),
  ];
}

/** Of a box in a row. */
const WIDEST = 430;
/** The words on an arrow. */
const WORDS = { size: 36, min: 26, weight: 600, lines: 3, lh: 1.12, align: "center" } as const;

function placeFlow(pen: Pen, scene: Scene, box: Rect): Node[] {
  const nodes = boxes(scene);
  const n = nodes.length;
  const layout = scene.opts.layout ?? "auto";
  if (layout === "hub" && n > 2) return placeHub(pen, scene, box);
  if (layout === "circle" && n > 2) {
    // the words on the arrows need the corners
    const [w, h] = wide(pen) ? [n > 5 ? 280 : 340, Math.min(n > 5 ? 190 : 220, box.h / 3.2)] : [Math.min(330, box.w / (arrows(scene).some((arrow) => arrow.label) ? 3.8 : 3)), Math.min(210, box.h / 4)];
    return nodes.map((item, i) => {
      const turn = (i / n) * 2 * Math.PI - Math.PI / 2;
      const reach = Math.min(box.w / 2 - w / 2, wide(pen) ? box.w * 0.36 : Infinity);
      return { item, x: box.x + box.w / 2 + Math.cos(turn) * reach, y: box.y + box.h / 2 + Math.sin(turn) * (box.h / 2 - h / 2), w, h, card: true };
    });
  }
  const rank = ranks(scene);
  const count = Math.max(...rank.values()) + 1;
  const groups = Array.from({ length: count }, (_, r) => nodes.filter((node) => rank.get(node) === r));
  const most = Math.max(...groups.map((group) => group.length));
  // a row of boxes in a tall picture would be tiny, so there it runs downwards too
  const down = upright(pen) || layout === "column" || (layout !== "row" && !wide(pen));
  const labels = arrows(scene).some((arrow) => arrow.label);
  // arcs that jump over a box need room above or below it
  const arcs = arrows(scene).some((arrow) => Math.abs(rank.get(arrow.from!)! - rank.get(arrow.to!)!) > 1);
  const room = arcs && !down ? { ...box, y: box.y + 90, h: box.h - 180 } : arcs ? { ...box, x: box.x + 60, w: box.w - 120 } : box;
  const along = (down ? room.h : room.w) / count;
  const across = (down ? room.w : room.h) / most;
  // boxes in a row are as large as the words on the arrows between them allow: these stay in one piece and off the boxes
  const words = arrows(scene).filter(({ label, from, to }) => label && Math.abs(rank.get(from!)! - rank.get(to!)!) === 1).map(({ label }) => label);
  const pitchOf = (w: number) => (count > 1 ? Math.min((room.w - w) / (count - 1), w + (words.length ? 330 : 210)) : along);
  const least = Math.max(52, Math.min(92, along * 0.27));
  const between = (w: number, strict: boolean) => pitchOf(w) - w >= least && words.every((label) => {
    const { size, cut } = pen.fit(label, { w: pitchOf(w) - w - 44, h: 118 }, { ...WORDS, lines: strict ? (label.length < 15 ? 1 : 2) : 3 });
    return !cut && size >= (strict ? 32 : 28);
  });
  const widths = Array.from({ length: 22 }, (_, i) => WIDEST - i * 15);
  const w = down ? Math.min(760, across - 40) : (widths.find((w) => between(w, true)) ?? widths.find((w) => between(w, false)) ?? Math.min(340, along * 0.54));
  const h = down ? Math.min(230, along * (labels ? 0.52 : 0.64)) : Math.min(400, across - 36, Math.max(290, w * 1.02));
  const pitch = down ? along : pitchOf(w);
  return groups.flatMap((group, r) => group.map((item, i) => {
    const main = (down ? room.y + room.h / 2 : room.x + room.w / 2) + pitch * (r - (count - 1) / 2);
    const side = (down ? room.x + room.w / 2 : room.y + room.h / 2) + (i - (group.length - 1) / 2) * across;
    return { item, x: down ? side : main, y: down ? main : side, w, h, card: true };
  }));
}

/** Where an item stands at time `t`, moves included. What is worn moves with whoever wears it until it goes itself. */
function standing(pen: Pen, scene: Scene, nodes: Node[], node: Node, t: number, depth = 0): Point {
  let [x, y]: Point = [node.x, node.y];
  const moves = node.item.acts.filter((act) => act.verb === "to" && act.t < t);
  const wearer = node.item.on && depth < 4 ? nodes.find((other) => other.item === node.item.near) : undefined;
  if (wearer) {
    const [wx, wy] = standing(pen, scene, nodes, wearer, moves[0]?.t ?? t, depth + 1);
    [x, y] = [x + wx - wearer.x, y + wy - wearer.y];
  }
  if (depth < 4) moves.forEach((act, i) => {
    [x, y] = goal(pen, scene, nodes, node, act, [x, y], depth);
    const by = holder(scene, nodes, node, act);
    if (!by) return;
    // and from then on it goes where its new owner goes
    const [then, now] = [act.t, moves[i + 1]?.t ?? t].map((when) => standing(pen, scene, nodes, by, when, depth + 1));
    [x, y] = [x + now[0] - then[0], y + now[1] - then[1]];
  });
  return [x, y];
}

/** Whoever gets something with {Key: to Sam} has it in their hand from then on. */
function holder(scene: Scene, nodes: Node[], node: Node, act: Act): Node | undefined {
  if (scene.kind !== "stage" || act.inside) return undefined;
  const item = findItem(scene, act.arg, boxes(scene));
  const by = item && nodes.find((x) => x.item === item);
  return by && by !== node && takes(by, node) ? by : undefined;
}

interface Leg { act: Act; from: Point; end: Point; by?: Node; side: number; /** When it goes on, or is gone. */ until: number }
const journeys = new WeakMap<Node, Leg[]>();
/** Every way that an actor goes in a scene. */
function journey(pen: Pen, scene: Scene, nodes: Node[], node: Node): Leg[] {
  let legs = journeys.get(node);
  if (!legs) {
    legs = [];
    const moves = node.item.acts.filter((act) => act.verb === "to");
    for (const [i, act] of moves.entries()) {
      const from = standing(pen, scene, nodes, node, act.t);
      const end = goal(pen, scene, nodes, node, act, from);
      const by = holder(scene, nodes, node, act);
      const until = Math.min(moves[i + 1]?.t ?? Infinity, node.item.acts.find((x) => x.verb === "hide" && x.t > act.t)?.t ?? Infinity);
      legs.push({ act, from, end, by, side: by ? Math.sign(end[0] - standing(pen, scene, nodes, by, act.t)[0]) || 1 : 0, until });
    }
    journeys.set(node, legs);
  }
  return legs;
}

/** Where {A: to B} ends: beside B, on the side A comes from. */
function goal(pen: Pen, scene: Scene, nodes: Node[], node: Node, act: Act, from: Point, depth = 0): Point {
  // like "at": 60 is a place at the same height, 60,40 is anywhere
  const place = /^(-?[\d.]+)(?:\s*[, ]\s*([\d.]+))?$/.exec(act.arg);
  if (place) {
    const box = scene.kind === "stage" ? stageArea(pen) : safeArea(pen, true);
    return [scene.kind === "stage" ? across(pen, +place[1], node.w) : box.x + (box.w * +place[1]) / 100, place[2] ? box.y + (box.h * +place[2]) / 100 : from[1]];
  }
  const target = nodes.find((x) => x.item === findItem(scene, act.arg, boxes(scene)));
  if (!target || target === node) return from;
  const [x, y] = standing(pen, scene, nodes, target, act.t, depth + 1);
  // whoever has feet stays on the ground, also below something that hovers or that somebody holds
  const floor = scene.kind === "stage" && grounded(node);
  if (act.inside) return [x, floor ? node.y : y];
  const side = act.side ?? (from[0] <= x ? -1 : 1);
  const held = holder(scene, nodes, node, act) && inHand(target, node.h, side, HELD);
  const end = floor ? node.y : held ? y + held[1] : y + (scene.kind === "stage" ? level(target, node) : (target.h - node.h) * 0.22);
  const beside = held ? Math.abs(held[0]) : target.w * 0.5 + node.w * 0.42;
  // not on top of somebody else: rather a little in front of B, behind whoever is there already (but nothing is handed over
  // behind somebody's back), or on its other side. Of two who set out together the second knows where the first one goes
  const together = (other: Node) => nodes.indexOf(other) < nodes.indexOf(node) && other.item.acts.some((x) => x.verb === "to" && Math.abs(x.t - act.t) < 0.4);
  const others = scene.kind === "stage" && depth < 2 ? nodes.filter((other) => other !== node && other !== target && present(other.item, act.t)).map((other) => ({ other, at: standing(pen, scene, nodes, other, act.t + (together(other) ? 0.4 : 0), depth + 1) })) : [];
  // people walk past furniture and below what hovers, or they would stop far from the door; and a key may be in front of them
  const matters = (other: Node) => (Boolean(node.whole) !== Boolean(other.whole) ? 0.25 : 1);
  const shared = (at: number, other: Node, place: Point) => (Math.abs(place[1] - (other === target ? y : end)) < (other.h + node.h) * 0.4 ? Math.max(0, (other.w + node.w) * 0.4 - Math.abs(at - place[0])) : 0);
  const far = (at: number) => (node.whole ? Math.max(0, Math.abs(at - x) - beside) * 0.5 : 0);
  const cost = (at: number) => far(at) + others.reduce((sum, { other, at: place }) => sum + shared(at, other, place) * matters(other), 0) + shared(at, target, [x, y]) * 0.5 + (Math.abs(at - pen.W / 2) > pen.W / 2 - node.w * 0.45 ? 1e4 : 0);
  const [best] = [1, ...(held ? [] : [0.8, 0.6, 0.45]), ...(node.whole || !target.whole ? [1.35, 1.7] : []), ...(act.side ? [] : [-1])].map((k) => x + side * beside * k).sort((a, b) => cost(a) - cost(b));
  const stop = cost(x + side * beside) <= cost(best) + 20 ? x + side * beside : best;
  if (scene.kind !== "stage" || floor || held) return [stop, end];
  // what flies stops above the head of whoever stands there, as long as it is still next to B
  const tops = others.filter(({ other }) => other.whole).flatMap(({ other, at: [ox, oy] }) => {
    const [head, reach] = [oy - other.h * 0.3, (other.h * 0.42 + node.h * 0.9) / 2];
    return Math.abs(stop - ox) < (other.w * 0.62 + node.w * 0.9) / 2 && Math.abs(end - head) < reach ? [head - reach] : [];
  });
  const above = Math.max(stageArea(pen).y + node.h * 0.5, Math.min(end, ...tops));
  return [stop, end - above < (target.h + node.h) * 0.5 ? above : end];
}

/** Which way somebody looks at the end of a scene: where they went last. */
function headed(pen: Pen, scene: Scene, nodes: Node[], node: Node, before = 0): number {
  return journey(pen, scene, nodes, node).reduce((way, { from: [a], end: [b] }) => (Math.abs(b - a) > 20 ? Math.sign(b - a) : way), before);
}

/** The longest that a way takes, unless the mark says how long: {Fox: to Door in 3 s}. */
export const wayOf = ({ long = 1.7 }: Act): number => long;

/** Whether an actor is on stage at a time. */
export function present(item: Item, t: number): boolean {
  const last = item.acts.findLast((act) => (act.verb === "show" || act.verb === "hide" || act.inside) && act.t + (act.inside ? wayOf(act) : 0) <= t);
  return item.cue <= t && last?.verb !== "hide" && !last?.inside;
}

/** People walk evenly; things slide. */
const walking: Ease = (x) => x * x * (3 - 2 * x);

function pose(pen: Pen, scene: Scene, nodes: Node[], node: Node, start?: { x: number; y: number; k: number; heading: number }, wearer?: { node: Node; pose: Pose }, poses = new Map<Item, Pose>()): Pose {
  const { item, whole } = node;
  const feet = whole || (!node.card && walks(item.icon));
  const now: Pose = { x: node.x, y: node.y, air: 0, worn: false, moving: false, since: item.cue, k: 1, rot: 0, a: 1, icon: item.icon, count: item.count, glow: 0, step: 0, left: 0, right: 0, bob: 0, heading: start?.heading ?? 0 };
  if (start) {
    const p = pen.p(scene.start, 0.8, inOutCubic);
    now.x = start.x + (node.x - start.x) * p;
    now.y = start.y + (node.y - start.y) * p;
    now.k = start.k + (1 - start.k) * p;
  }
  let at: Point = [node.x, node.y];
  if (wearer) {
    const leaves = item.acts.find((act) => act.verb === "to")?.t ?? Infinity;
    const gone = pen.p(leaves, 0.01) > 0;
    const [wx, wy] = gone ? standing(pen, scene, nodes, wearer.node, leaves) : [wearer.pose.x, wearer.pose.y];
    at = [node.x + wx - wearer.node.x, node.y + wy - wearer.node.y];
    [now.x, now.y] = at;
    now.worn = !gone;
    if (!gone) [now.air, now.a, now.rot] = [wearer.pose.air, wearer.pose.a, wearer.pose.rot];
    const shown = gone ? wearer.node.item.acts.findLast((act) => act.verb === "swap" && act.t < leaves)?.arg ?? wearer.node.item.icon : wearer.pose.icon;
    const body = node.hand && bodyOf(shown);
    if (body) {
      // up and down with the hand
      const [[ax, ay], [bx, by]] = [handAt(bodyOf(wearer.node.item.icon) ?? body, wearer.node.h, node.hand!), handAt(body, wearer.node.h, node.hand!, gone ? 0 : node.hand! > 0 ? wearer.pose.right : wearer.pose.left, gone ? 0 : wearer.pose.step)];
      [now.x, now.y] = [now.x + bx - ax, now.y + by - ay];
    }
    if (!gone || body?.kind === "drawn") {
      const [dx, dy] = turnedOffset(pen, wearer.node.item, [now.x - wx, now.y - wy], leaves);
      at = [wx + dx, wy + dy];
      [now.x, now.y] = at;
    }
  }
  const lift = (hand: "left" | "right", up: number) => (now[hand] = Math.max(now[hand], up));
  let grown = 1;
  for (const act of item.acts) {
    const { verb, arg, t, inside } = act;
    const p = pen.p(t, 0.45, inOutCubic);
    if (verb === "to") {
      const leg = journey(pen, scene, nodes, node).find((x) => x.act === act)!;
      let { end } = leg;
      const owner = leg.by && poses.get(leg.by.item);
      if (owner && pen.p(t, 0.01) > 0) {
        // with the hand, wherever that is by now, until it goes on
        const { by, side, until } = leg;
        const left = until < Infinity && pen.p(until, 0.01) > 0;
        const then = standing(pen, scene, nodes, by!, t);
        const there = left ? standing(pen, scene, nodes, by!, until) : [owner.x, owner.y - owner.air];
        const held = inHand(by!, node.h, side, HELD);
        const shown = left ? by!.item.acts.findLast((act) => act.verb === "swap" && act.t < until)?.arg : owner.icon;
        const hand = turnedOffset(pen, by!.item, inHand(by!, node.h, side, left ? HELD : side < 0 ? owner.left : owner.right, left ? 0 : owner.step, shown), until);
        end = [end[0] + there[0] - then[0] + hand[0] - held[0], end[1] + there[1] - then[1] + hand[1] - held[1]];
      }
      const way = Math.hypot(end[0] - at[0], end[1] - at[1]);
      const wheels = !whole && !node.card && rolls(item.icon);
      const long = act.long ?? (feet ? Math.min(wayOf(act), Math.max(0.7, way / 620)) : wheels ? Math.min(1.5, Math.max(0.9, way / 800)) : 0.9);
      const q = pen.p(t, long, feet || wheels || act.long ? walking : inOutCubic);
      if (q > 0) [now.moving, now.since] = [q < 1, q < 1 ? t : t + long];
      // looks where it goes, from the start if it goes nowhere before
      const side = Math.abs(end[0] - at[0]) > 20 ? Math.sign(end[0] - at[0]) : 0;
      if (side) now.heading = now.heading ? now.heading + (side - now.heading) * pen.p(t, 0.3) : side;
      if (inside) {
        const gone = pen.p(t + long * 0.75, long * 0.25 + 0.1);
        now.a *= 1 - gone;
        now.k *= 1 - (whole ? 0.12 : 0.5) * gone;
      }
      now.x += (end[0] - at[0]) * q;
      now.y += (end[1] - at[1]) * q;
      // whole steps, so that both feet are together again on arrival; whoever takes their time makes small ones
      const steps = Math.max(2, Math.round(way / 120), Math.round((act.long ?? 0) * 2.5));
      if (feet && q > 0 && q < 1) {
        now.step = Math.sin(Math.PI * steps * q);
        now.air += Math.abs(now.step) * 9;
        now.rot += Math.sign(end[0] - at[0]) * 0.05 * Math.sin(Math.PI * q);
      } else if (!feet && !grounded(node)) now.air += Math.sin(Math.PI * q) * 26;
      at = end;
    } else if (verb === "orbit") {
      const q = pen.p(t, act.long, linear);
      const pivot = nodes.find((n) => n.item === findItem(scene, arg));
      if (pivot && q > 0 && q < 1) {
        // One revolution about the other actor's place at the cue. No accumulated frame error.
        const [cx, cy] = standing(pen, scene, nodes, pivot, t);
        const a = 2 * Math.PI * q;
        const dx = now.x - cx, dy = now.y - cy;
        now.x = cx + dx * Math.cos(a) - dy * Math.sin(a);
        now.y = cy + dx * Math.sin(a) + dy * Math.cos(a);
        now.moving = true;
        now.since = t;
      } else if (pivot && q === 1 && !now.moving) now.since = Math.max(now.since, t + act.long!);
    } else if (verb === "hop") {
      const q = pen.p(t, 0.75, linear);
      now.air += Math.abs(Math.sin(q * Math.PI * 2)) * 54 * (1 - q * 0.45);
      for (const hand of ["left", "right"] as const) lift(hand, Math.min(1, Math.sin(Math.PI * q) * 1.6));
    } else if (verb === "shake") {
      const q = pen.p(t, 0.65, linear);
      now.x += Math.sin(q * Math.PI * 8) * 15 * (1 - q);
      for (const hand of ["left", "right"] as const) lift(hand, Math.sin(Math.PI * q) * 0.45);
    } else if (verb === "say") lift(now.x > pen.W / 2 ? "left" : "right", 0.62 * pen.p(t, 0.25) * (1 - pen.p(t + speech(arg) - 0.3, 0.3)));
    else if (verb === "stamp") now.k *= 1 - 0.07 * Math.sin(Math.PI * pen.p(t + 0.16, 0.25, linear));
    else if (verb === "pulse") now.k *= 1 + 0.2 * Math.sin(Math.PI * pen.p(t, 0.55, linear));
    else if (verb === "spin") now.rot += Math.PI * 2 * pen.p(t, 0.85, inOutCubic);
    else if (verb === "grow") grown *= 1 + ((Number(arg) || 1.5) - 1) * pen.p(t, 0.5, outBack);
    else if (verb === "shrink") grown *= 1 + ((Number(arg) || 0.6) - 1) * p;
    else if (verb === "glow") now.glow = Math.max(now.glow, p);
    else if (verb === "dim") {
      now.a *= 1 - 0.65 * p;
      now.glow *= 1 - p;
    } else if (verb === "hide") now.a *= 1 - p;
    else if (verb === "show") {
      now.a += (1 - now.a) * p;
      if (now.k < 1) now.k += (1 - now.k) * p;
    }
    else if (verb === "count") now.count = Math.round(now.count + ((Number(arg) || now.count) - now.count) * pen.p(t, 0.8, linear));
    else if (verb === "swap") {
      if (p >= 0.5) now.icon = arg;
      // another face on the same body only blinks; another thing takes its place
      now.k *= 1 - (whole || arg.startsWith(":art/") ? 0.06 : 0.55) * Math.sin(Math.PI * p);
    }
  }
  now.k *= grown;
  // what stands on the ground grows upwards, and does not sink into it
  if (node.firm && !now.worn) now.y -= (grown - 1) * node.h * (whole ? 0.5 : bottomOf(item.icon) - 0.5);
  if (scene.kind === "stage" && !whole && !node.card) letGo(pen, scene, nodes, node, now, wearer, poses);
  // what somebody has been given is in a hand that is held out
  if (whole) for (const other of nodes) if (!other.whole && !other.card) for (const { act, by, side, until } of journey(pen, scene, nodes, other)) {
    if (by === node) lift(side < 0 ? "left" : "right", HELD * pen.p(act.t + 0.25, 0.5) * (until < Infinity ? 1 - pen.p(until, 0.4) : 1));
  }
  return now;
}

/** How long an actor takes to become what it stands for. */
const PEEL = 1.2;
/** Things are not as tall as people. */
const THING = 0.64;

/** Whoever has become a thing has no hands: what was in them falls down beside it, and a hat sinks onto it. */
function letGo(pen: Pen, scene: Scene, nodes: Node[], node: Node, now: Pose, wearer: { node: Node; pose: Pose } | undefined, poses: Map<Item, Pose>): void {
  const legs = journey(pen, scene, nodes, node);
  const owners = legs.flatMap(({ act, by, side, until }) => (by && poses.get(by.item) ? [{ by, pose: poses.get(by.item)!, side, from: act.t, until }] : []));
  if (wearer) owners.unshift({ by: wearer.node, pose: wearer.pose, side: node.hand ?? 0, from: -Infinity, until: legs[0]?.act.t ?? Infinity });
  for (const { by, pose: { x, y }, side, from, until } of owners) {
    const turn = by.whole && by.item.acts.find(({ verb, arg }) => verb === "becomes" && !bodyOf(takeIcon(arg)[0]));
    if (!turn || turn.t > until) continue;
    const p = pen.p(Math.max(turn.t + PEEL * 0.35, from), Math.max(0.42, Math.min(0.9, (from - turn.t) * 9)), (x) => x * x) * (1 - pen.p(until, 0.3));
    const [ground, tall] = [y + by.h / 2, by.h * THING];
    // what is worn above the new thing sinks onto it; what is worn in front of it stays there
    const to = side ? [x + side * (tall / 2 + node.w / 2 + 16), ground - node.h / 2] : [x, Math.max(now.y, ground - tall - node.h * 0.3)];
    now.x += (to[0] - now.x) * p;
    now.y += (to[1] - now.y) * p;
    now.air *= 1 - p;
  }
}
interface Guise { node: Node; now: Pose }
/** What an actor looks like by now: as itself, as what it has become, or, while the one is peeled off the other, both. */
function guisesOf(pen: Pen, node: Node, now: Pose): { seen: Guise; under?: Guise; p: number } {
  let seen: Guise = { node, now };
  for (const { verb, arg, t } of node.item.acts) {
    if (verb === "swap" && seen.node !== node && pen.p(t, 0.45, inOutCubic) >= 0.5) seen.now.icon = arg;
    if (verb !== "becomes") continue;
    const p = pen.p(t, PEEL, inOutCubic);
    if (!p) break;
    const [icon, label] = takeIcon(arg);
    const whole = Boolean(bodyOf(icon));
    // things are not as tall as people, and stand on the same ground
    const h = node.whole && !whole ? node.h * THING : node.h;
    const under: Guise = {
      node: { ...node, item: { ...node.item, icon, label: label || node.item.label }, whole, h, w: node.whole && !whole ? h : node.w },
      now: { ...now, icon, y: now.y + ((node.h - h) / 2) * now.k },
    };
    if (p < 1) return { seen, under, p };
    seen = under;
  }
  return { seen, p: 0 };
}

/** Paper that is rolled up from below: under it is `fresh`, on it still `old`. (An idea of Codex's.) */
function peel(pen: Pen, r: Rect, p: number, old: () => void, fresh: () => void): void {
  const { g, look } = pen;
  const [left, right, bottom] = [r.x, r.x + r.w, r.y + r.h];
  const y = bottom - r.h * p;
  const round = Math.min(1, p * 6, (1 - p) * 14);
  const tilt = round * Math.min(16, r.w * 0.04);
  for (const [edge, draw] of [[bottom + 40, fresh], [r.y - 40, old]] as const) {
    g.save();
    g.beginPath();
    for (const [x, at] of [[left - 40, edge], [right + 40, edge], [right + 40, y - tilt], [left - 40, y + tilt]] as const) g.lineTo(x, at);
    g.closePath();
    g.clip();
    draw();
    g.restore();
  }
  // the roll gets thicker on its way
  const thick = round * (22 + 26 * p);
  const paper = mix(look.cycle ? look.card : "#F4F1E8", "#8A8F9C", 0.12);
  pen.put((left + right) / 2, y, { rot: -Math.atan2(tilt * 2, r.w), a: Math.min(1, round * 3) }, () => {
    pen.box({ x: left + 8, y: y - 2, w: r.w - 16, h: thick * 0.7 }, thick / 3, "rgba(12,18,28,0.22)");
    pen.box({ x: left, y: y - thick, w: r.w, h: thick }, thick / 2, pen.fade([left, y - thick], [left, y], [mix(paper, "#000000", 0.18), mix(paper, "#FFFFFF", 0.8), paper, mix(paper, "#000000", 0.34)]));
  });
}

/** How an actor moves who is one of the speakers: up a little with each word, and a hand goes along. `turn` is 1 while
 *  their caption is there. */
function speaking(pen: Pen, scene: Scene, view: View, item: Item): { who: string; nod: number; turn: number } | undefined {
  const who = view.video.cast.find(({ name }) => name.toLowerCase() === item.label.toLowerCase())?.name;
  if (!who) return undefined;
  const { t } = pen.clock;
  const own = view.plan.words.filter((word) => word.who === who && word.s >= scene.start && word.s < scene.end);
  const [now, next] = [own.findLast((word) => word.s <= t), own.find((word) => word.s > t)];
  if (next) pen.clock.past(next.s);
  const line = view.plan.captions.find((caption) => t < caption.end && caption.words[0].who === who);
  const turn = line ? pen.p(line.start, 0.2) * (1 - pen.p(line.end - 0.01, 0.01)) : 0;
  return { who, turn, nod: now ? Math.sin(Math.PI * pen.p(now.s, 0.22, linear)) : 0 };
}

/** How long something said stays up: long enough to read it. */
const speech = (text: string) => Math.max(1.8, 0.9 + text.split(/\s+/).length * 0.32);

/** Where the tail of a bubble ends that stands on one side of a speaker. */
const mouth = (side: Side, x: number, y: number, node: Node, k = 1): Point => (side === "above" ? [x, y - (node.h * k) / 2 + (node.whole ? 6 : 0)] : [x + (side === "right" ? 0.5 : -0.5) * node.w * k * (node.whole ? 0.62 : 1), y - node.h * k * (node.whole ? 0.3 : 0.1)]);

/** The side on which a bubble hides neither the title nor somebody else. Judged once for each, so that it stays there. */
function bubbleSide(pen: Pen, scene: Scene, nodes: Node[], node: Node, act: Act): Side {
  const at = (other: Node): Rect => {
    const [x, y] = standing(pen, scene, nodes, other, act.t + 0.5);
    // with its name
    const name = other.item.label ? 56 : 0;
    return { x: x - other.w / 2, y: y - other.h / 2 - (other.over ? name : 0), w: other.w, h: other.h + name };
  };
  const corner = cornerOf(scene);
  const sign = { x: pen.W - corner - 10, y: signAt(pen).y - 40, w: corner && corner - 30, h: 80 };
  const taken = [titlePlate(pen, scene).r, titlePlate(pen, scene).r, sign, ...nodes.filter((other) => present(other.item, act.t + 0.5) && !(other.item.on && other.item.near === node.item)).map(at)];
  const [x, y] = standing(pen, scene, nodes, node, act.t + 0.5);
  const cost = (side: Side): number => {
    const r = pen.bubbleRect(act.arg, ...mouth(side, x, y, node), side);
    const hidden = taken.reduce((sum, o) => sum + Math.max(0, Math.min(r.x + r.w, o.x + o.w) - Math.max(r.x, o.x)) * Math.max(0, Math.min(r.y + r.h, o.y + o.h) - Math.max(r.y, o.y)), 0);
    const outside = Math.max(0, 30 - r.x, r.x + r.w - pen.W + 30);
    return hidden + outside * r.h * 3 + (side === "above" ? 0 : r.w * r.h * 0.2);
  };
  return (["above", "right", "left"] as const).map((side) => ({ side, cost: cost(side) })).reduce((a, b) => (b.cost < a.cost ? b : a)).side;
}

/** Items of the scene before (`was`) that are in this one too, with the place they ended at. */
interface Brought { x: number; y: number; k: number; heading: number; was: Item }
const brought = new WeakMap<Scene, Map<Item, Brought>>();
function carried(pen: Pen, scene: Scene, view: View): Map<Item, Brought> {
  const known = brought.get(scene);
  if (known) return known;
  const before = view.video.scenes[scene.index - 1];
  const kept = new Map<Item, Brought>();
  brought.set(scene, kept);
  if (visitBefore(scene, view.video.scenes)) {
    // all that has been done there is done again, long ago: only the places can be others, when boxes have come in between
    const old = place(pen, visitBefore(scene, view.video.scenes)!, view);
    for (const node of place(pen, scene, view)) {
      const same = isBack(scene, node.item) && old.find(({ item }) => item === node.item.was);
      if (same) kept.set(node.item, { x: same.x, y: same.y, k: same.w / node.w, was: same.item, heading: 0 });
    }
    return kept;
  }
  if (!isDiagram(before) || comesWhole(scene)) return kept;
  const earlier = carried(pen, before, view);
  const old = place(pen, before, view);
  const now = place(pen, scene, view);
  /** What somebody is called in the end. */
  const last = ({ acts, icon, label }: Item) => takeIcon(acts.findLast(({ verb }) => verb === "becomes")?.arg ?? `${icon} ${label}`).join(" ");
  const kin = (node: Node, all: Node[]) => all.filter(({ item }) => (all === old ? last(item) : `${item.icon} ${item.label}`) === `${node.item.icon} ${node.item.label}`);
  for (const node of now) {
    // three trees without a name are told apart by their order
    const same = kin(node, old)[kin(node, now).indexOf(node)];
    // whoever is hidden at first in the new scene goes with the old one
    if (!same || node.item.hidden || !present(same.item, before.end)) continue;
    const [x, y] = standing(pen, before, old, same, before.end);
    kept.set(node.item, { x, y, k: Math.min(3, Math.max(0.33, same.w / node.w)), was: same.item, heading: headed(pen, before, old, same, earlier.get(same.item)?.heading) });
  }
  return kept;
}

/** Items of this scene that the next one takes over: they do not fade out, because they are not leaving. */
export function handedOver(pen: Pen, scene: Scene, view: View): Set<Item> {
  const next = view.video.scenes[scene.index + 1];
  if (scene.kind === "board" && next?.kind === "board" && !comesWhole(next) && next.items.some((item) => item.was && scene.items.includes(item.was))) return new Set(scene.items);
  if (!isDiagram(scene) || !isDiagram(next)) return new Set();
  return new Set([...carried(pen, next, view).values()].map(({ was }) => was));
}

/** When everybody on a stage has come to rest: at first, and after every walk and every arrival. */
const rests = (scene: Scene, nodes: Node[]): number[] => [scene.start + 0.6, ...nodes.flatMap(({ item }) => [item.cue + 0.6, ...item.acts.filter(({ verb }) => verb === "to" || verb === "show").map((act) => act.t + wayOf(act) + 0.1)])].filter((t) => t < scene.end);

/** What hovers steps aside for whoever walks behind it later on: a face is worth more than an exact place. */
function clearFaces(pen: Pen, scene: Scene, nodes: Node[]): void {
  for (const node of nodes) {
    if (node.firm || node.item.on || node.item.near || node.item.was || node.x < 0 || node.x > pen.W || node.item.acts.some((act) => act.verb === "to")) continue;
    const heads = rests(scene, nodes).filter((t) => present(node.item, t)).flatMap((t) => nodes.filter((other) => other.whole && present(other.item, t) && other.item.acts.some((act) => act.verb === "to" && act.t < t)).flatMap((other) => {
      const [x, y] = standing(pen, scene, nodes, other, t);
      return behind(pen, nodes, node, other, undefined, [x, y]) ? [] : [{ other, x, y: y - other.h * 0.3, w: other.w * 0.62, h: other.h * 0.42 }];
    }));
    const hides = (x: number) => heads.find((head) => Math.abs(x - head.x) < (head.w + node.w * 0.9) / 2 && Math.abs(node.y - head.y) < (head.h + node.h * 0.9) / 2);
    const first = hides(node.x);
    if (!first) continue;
    const free = heads.flatMap((head) => [-1, 1].map((side) => head.x + side * ((head.w + node.w * 0.9) / 2 + 4))).filter((x) => x > node.w * 0.55 && x < pen.W - node.w * 0.55 && !hides(x));
    if (!free.length) continue;
    node.aside = { from: node.aside?.from ?? [node.x, node.y], of: first.other, later: true };
    node.x = free.reduce((a, b) => (Math.abs(b - node.x) < Math.abs(a - node.x) ? b : a));
  }
}
/** What hovers far from the place that the script gives it: where it is instead, and because of whom. `front`: they would hide it, and not it them. */
export function astray(pen: Pen, scene: Scene): { item: Item; at: [number, number]; of?: Item; front: boolean; larger: boolean; later: boolean }[] {
  const nodes = placed.get(scene) ?? [];
  const { w, h } = stageArea(pen);
  return nodes.flatMap((node) => {
    const { item, x, y, aside: { from, of, later = false } = { from: [node.x, node.y] } } = node;
    const [dx, dy] = [x - from[0], y - from[1]];
    if (!item.at || Math.hypot(dx, dy) < pen.W * 0.1) return [];
    return [{ item, at: [item.at[0] + (dx / w) * 100, item.at[1] + (dy / h) * 100], of: of?.item, front: Boolean(of) && nodes.indexOf(of!) > nodes.indexOf(node), larger: Boolean(of) && node.h >= of!.h, later }];
  });
}

/** Whether the name of something that hovers would lie on a face, wherever it comes to rest. Judged once for a scene, so that
 *  the name stays where it is. */
function faceBelow(pen: Pen, scene: Scene, nodes: Node[], node: Node): boolean {
  const { item } = node;
  if (node.firm || item.on || !item.label) return false;
  const half = pen.width(item.label, { size: 30, weight: 700 }) / 2 + 18;
  return rests(scene, nodes).some((t) => {
    if (!present(item, t)) return false;
    const [x, y] = standing(pen, scene, nodes, node, t);
    return nodes.some((other) => {
      if (!other.whole || !present(other.item, t)) return false;
      const [ox, oy] = standing(pen, scene, nodes, other, t);
      return Math.abs(x - ox) < half + other.w * 0.34 && y + node.h / 2 + 55 > oy - other.h / 2 && y + node.h / 2 + 5 < oy;
    });
  });
}

const placed = new WeakMap<Scene, Node[]>();
function place(pen: Pen, scene: Scene, view: View): Node[] {
  let nodes = placed.get(scene);
  if (!nodes) {
    const last = visitBefore(scene, view.video.scenes);
    const old = last ? place(pen, last, view) : [];
    nodes = scene.kind === "stage" ? placeStage(pen, scene, boxes(scene), old.map((node) => ({ ...node, now: standing(pen, last!, old, node, last!.end) }))) : placeFlow(pen, scene, quietly(pen, () => heading(pen, scene, safeArea(pen, view.video.settings.captions === "on"))));
    // the labels of one diagram share a size, unless one of them is so long that it would make all the others small
    const cards = nodes.filter((node) => node.card);
    const sizes = cards.map((node) => pen.fit(node.item.label, labelRoom(node.item, Boolean(node.item.icon), node), labelStyle(node)).size);
    if (scene.kind === "stage") {
      clearFaces(pen, scene, nodes);
      for (const node of nodes) if (!node.item.was) node.over = faceBelow(pen, scene, nodes, node);
    }
    for (const node of cards) node.text = Math.max(Math.min(...sizes), Math.max(...sizes) * 0.8);
    placed.set(scene, nodes);
  }
  return nodes;
}

const labelStyle = ({ w, text = Infinity }: Pick<Node, "w" | "text">) => ({ size: Math.min(58, text, Math.max(40, w * 0.15)), min: 26, weight: 700, lines: 2, lh: 1.1 });
/** The space for the label of a card: beside the picture when the card is wide, else below it. */
function labelRoom(item: Item, icon: boolean, r: { w: number; h: number }): { flat: boolean; size: number; w: number; h: number } {
  const flat = icon && r.w > r.h * 1.7;
  const size = flat ? Math.min(r.h * 0.68, 150) : icon ? Math.min(r.h * (item.detail ? 0.4 : 0.5), r.w * 0.62) : 0;
  return { flat, size, w: r.w - (flat ? size + 80 : 32), h: flat ? r.h * 0.6 : r.h - size - 40 };
}

/** Where the name of an actor stands: below it, above it when a face is there, or beside what is worn on the chest. */
interface Plate { text: string; size: number; x: number; y: number; w: number; h: number; align: "left" | "center" }
function plateOf(pen: Pen, node: Node, now: Pose): Plate {
  const { item, w, h, hand } = node;
  const text = !now.worn && now.count > 12 ? `${item.label} ×${now.count}` : item.label;
  const size = now.worn ? 28 : Math.min(38, Math.max(30, 34 * Math.sqrt(item.size)));
  const wide = pen.width(text, { size, weight: 700 }) + size * 1.2;
  const within = (x: number, room: number) => Math.min(pen.W - room - wide / 2, Math.max(room + wide / 2, x));
  const plate = { text, size, w: wide, h: size * 1.6 };
  if (!now.worn) return { ...plate, x: within(now.x, 30), y: now.y + ((h * now.k) / 2 + 30) * (node.over ? -1 : 1), align: "center" };
  return hand ? { ...plate, x: within(now.x + hand * 14, 26), y: now.y + h * 0.5 + 22, align: "center" } : { ...plate, x: now.x + w * 0.58, y: now.y, align: "left" };
}

export function diagram(pen: Pen, scene: Scene, area: Rect, view: View, leaving = new Set<Item>()): void {
  const { look } = pen;
  const stage = scene.kind === "stage";
  if (!stage && !pen.only) heading(pen, scene, area);
  const nodes = place(pen, scene, view);
  const old = carried(pen, scene, view);
  // what is there already lights up when the voice comes to it
  const all = [...boxes(scene), ...arrows(scene)].filter((item) => Number.isFinite(item.cue)).map((item) => ({ item, cue: !isBack(scene, item) && scene.opts.show !== "all" ? item.cue : Number.isFinite(item.heard) ? item.heard : Infinity })).sort((a, b) => a.cue - b.cue);
  const live = new Map(all.map(({ item }, i) => [item, focus(pen, all, i)]));
  const byItem = new Map(nodes.map((node) => [node.item, node]));
  const poses = new Map<Item, Pose>();
  // whoever wears something first, then what they wear
  const after = (node: Node) => (node.item.on ? 2 : node.whole ? 0 : 1);
  for (const node of nodes.toSorted((a, b) => after(a) - after(b))) {
    const { near, on } = node.item;
    poses.set(node.item, pose(pen, scene, nodes, node, stage && node.item.was ? undefined : old.get(node.item), on && near ? { node: byItem.get(near)!, pose: poses.get(near)! } : undefined, poses));
  }

  const guises = new Map(nodes.map((node) => [node, guisesOf(pen, node, poses.get(node.item)!)]));
  // names give way while somebody walks past: first the one that moves
  const owner = ({ item }: Node) => (poses.get(item)!.worn ? item.near! : item);
  const goes = (node: Node) => poses.get(owner(node))!.moving || poses.get(node.item)!.moving;
  const plates = nodes.filter(({ card, item }) => !card && item.label && present(item, pen.clock.t) && poses.get(item)!.a > 0.3).map((node) => {
    const { seen } = guises.get(node)!;
    return { node, plate: plateOf(pen, seen.node, seen.now), goes: goes(node) };
  });
  // the name of what is in a hand stands beside the name of whoever holds it. With something in both hands, one may push the other
  for (const _ of [1, 2]) for (const { node: { item, hand }, plate } of plates) {
    const holder = hand && poses.get(item)!.worn && plates.find(({ node }) => node.item === item.near)?.plate;
    if (!holder || Math.abs(holder.y - plate.y) >= (holder.h + plate.h) / 2) continue;
    const near = Math.max(0, (holder.w + plate.w) / 2 + 8 - (plate.x - holder.x) * hand);
    const room = Math.max(0, (hand > 0 ? pen.W - plate.x : plate.x) - plate.w / 2 - 20);
    plate.x += Math.min(near, room) * hand;
    holder.x -= Math.max(0, near - room) * hand;
  }
  // whoever has come to rest beside or behind something has their name next to its name
  for (const mine of plates) {
    if (mine.goes || mine.plate.align === "left" || !mine.node.item.acts.some((act) => act.verb === "to" && pen.clock.t > act.t)) continue;
    const { plate } = mine;
    const other = plates.find(({ node, plate: its, goes }) => node !== mine.node && !goes && Math.abs(its.y - plate.y) < (its.h + plate.h) / 2 && Math.abs(its.x - plate.x) < (its.w + plate.w) / 2 + 8);
    if (!other || (other.plate.align === "left")) continue;
    const step = (other.plate.w + plate.w) / 2 + 10;
    const places = [other.plate.x - step, other.plate.x + step].filter((x) => x - plate.w / 2 > 20 && x + plate.w / 2 < pen.W - 20);
    if (places.length) plate.x = places.reduce((a, b) => (Math.abs(b - plate.x) < Math.abs(a - plate.x) ? b : a));
  }
  // the names of neighbours move apart where there is room beside them, and glide as somebody comes or goes. Of two things on top
  // of each other the lints tell
  const still = plates.filter(({ node, plate }) => !poses.get(node.item)!.worn && plate.align === "center").map(({ node, plate, goes }) => {
    const p = pen.p(poses.get(node.item)!.since, 0.3);
    return { plate, there: goes ? 1 - p : p };
  }).sort((a, b) => a.plate.x - b.plate.x);
  for (const _ of still) still.forEach((a, i) => still.slice(i + 1).forEach((b) => {
    const [one, two] = [a.plate, b.plate];
    const near = ((one.w + two.w) / 2 + 10 - (two.x - one.x)) * Math.min(a.there, b.there);
    if (near <= 0 || Math.abs(one.y - two.y) > (one.h + two.h) * 0.54 || two.x - one.x < 0.66 * Math.min(one.h, two.h)) return;
    const [left, right] = [Math.max(0, one.x - one.w / 2 - 20), Math.max(0, pen.W - two.x - two.w / 2 - 20)];
    const back = Math.min(left, Math.max(near / 2, near - right));
    one.x -= back;
    two.x += Math.min(right, near - back);
  }));
  const legible = (node: Node, plate: Plate) => {
    // whoever has gone round somebody is next to them again: their name comes back while both move apart
    const round = node.item.acts.findLast(({ verb, t }) => (verb === "to" || verb === "orbit") && t < pen.clock.t)?.verb === "orbit";
    const there = goes(node) ? 0 : round ? pen.p(poses.get(node.item)!.since, 0.3) : 1;
    if (there === 1) return 1;
    const i = plates.findIndex((x) => x.node === node);
    const left = (p: Plate) => (p.align === "left" ? p.x : p.x - p.w / 2);
    return Math.max(there, 1 - Math.max(0, ...plates.map((other, j) => {
      if (j === i || owner(other.node) === owner(node) || (other.goes && j > i)) return 0;
      const [across, down] = [Math.min(left(plate) + plate.w, left(other.plate) + other.plate.w) - Math.max(left(plate), left(other.plate)), (plate.h + other.plate.h) / 2 - Math.abs(plate.y - other.plate.y)];
      return down > 0 ? Math.max(0, Math.min(1, (across + 24) / 30)) : 0;
    })));
  };

  if (!pen.only) arrows(scene).forEach((arrow, i) => {
    pen.layer = `arrow ${i + 1}`;
    if (pen.p(arrow.cue, 0.01) > 0) connect(pen, scene, arrow, byItem, poses, live.get(arrow) ?? 0, nodes);
  });
  for (const { card, item, x, y, w, h } of nodes) if (card && !pen.only && !old.has(item) && !leaving.has(item)) ghost(pen, scene, { x: x - w / 2, y: y - h / 2, w, h }, item.cue);
  nodes.forEach((node, i) => {
    const { item } = node;
    if (leaving.has(item)) return;
    const now = poses.get(item)!;
    if (pen.only && pen.only !== item && !(now.worn && item.near === pen.only)) return;
    const shown = item.acts.find((act) => act.verb === "show");
    const cue = Number.isFinite(item.cue) ? item.cue : (shown?.t ?? Infinity);
    const arrival = old.has(item) ? { dy: 0, k: 1, a: 1 } : pen.enter(cue);
    // an idle sway, still at both ends of the scene so that an actor who stays on does not jump
    const calm = pen.p(scene.start + 0.8, 0.8) * (1 - pen.p(scene.end - 0.5, 0.5));
    const bob = stage && pen.motion === "bouncy" && arrival.a === 1 ? Math.sin((pen.clock.live() - scene.start) * 2.1 + (now.worn ? nodes.findIndex((other) => other.item === item.near) : i) * 1.7) * 5 * calm : 0;
    // a box at the head of the arrow being spoken about lights up with it
    const target = arrows(scene).filter((arrow) => arrow.to === item).map((arrow) => (live.get(arrow) ?? 0) * pen.p(arrow.cue + 0.35, 0.3));
    const heard = Number.isNaN(item.heard) ? 0 : pen.p(item.heard - 0.1, 0.25) * (1 - pen.p(item.heard + 1.5, 0.4));
    const active = Math.max(now.glow, stage ? heard : (live.get(item) ?? 0), ...target);
    // what is worn belongs to the picture of its wearer
    pen.layer = `box ${(item.on ? nodes.findIndex((other) => other.item === item.near) : i) + 1}`;
    const { seen, under, p: peeled } = guises.get(node)!;
    if (stage && !pen.only) pen.put(now.x, now.y, { a: arrival.a * now.a }, () => shadow(pen, seen.node, seen.now));
    const voice = stage ? speaking(pen, scene, view, item) : undefined;
    const lift = (voice?.nod ?? 0) * node.h * 0.022;
    // whoever stands breathes; whatever hangs in the air sways
    const hangs = !node.whole && !(node.firm && now.y > node.y - 2 - Math.max(0, now.k - 1) * node.h * 0.5);
    if (seen.node.whole) seen.now.bob = bob * 0.8 - lift;
    if (voice?.turn) now[now.x > pen.W / 2 ? "left" : "right"] = Math.max(now[now.x > pen.W / 2 ? "left" : "right"], voice.turn * (0.3 + 0.12 * voice.nod));
    const picture = ({ node, now }: Guise) => pen.put(now.x, now.y, { dy: arrival.dy - now.air + (hangs ? bob - lift : 0), k: arrival.k * now.k, a: arrival.a * now.a, rot: now.rot }, () => {
      if (node.card) nodeCard(pen, node.item, now, { x: now.x - node.w / 2, y: now.y - node.h / 2, w: node.w, h: node.h }, active, node.text);
      else turnPicture(pen, node.item, now.x, now.y, () => actor(pen, node, now));
    });
    if (!under) picture(seen);
    // a name does not wait at the edge for somebody who is outside
    if ((!under && (node.card || !seen.node.item.label)) || pen.nameless || scene.postcard) return;
    const holder = now.worn ? byItem.get(item.near!)! : node;
    const middle = poses.get(holder.item)!.x;
    const inside = Math.max(0, Math.min(1, (Math.min(middle, pen.W - middle) / holder.w + 0.2) * 4));
    const plate = plates.find((x) => x.node === node)?.plate ?? plateOf(pen, seen.node, seen.now);
    const name = ({ text, size, x, y, align }: Plate) => text && pen.put(now.x, now.y, { dy: arrival.dy - (now.worn ? now.air : 0), a: arrival.a * now.a * inside * legible(node, plate) }, () => {
      // the name of whoever speaks has the colour that it has in the captions
      const hue = voice && voice.turn > 0.5 ? hueOf(view.video, view.plan, look, voice.who) : active > 0.5 && !voice ? look.hi : "#FFFFFF";
      pen.chip(text, x, y, { size, align, fill: hue, ink: hue === look.hi ? look.hiInk : inkOn(hue) });
    });
    if (!under) return void name(plate);
    // both names stand in one place
    const next = { ...plateOf(pen, under.node, under.now), x: plate.x, y: plate.y };
    const w = Math.max(node.w * now.k, under.node.w * now.k, ...(node.card ? [] : [plate.w, next.w])) + 36;
    const [top, bottom] = [now.y - now.air - (node.h * now.k) / 2 - 24, node.card ? now.y + node.h / 2 + 18 : plate.y + plate.h / 2 + 10];
    const both = (guise: Guise, plate: Plate) => () => {
      picture(guise);
      if (!node.card) name(plate);
    };
    peel(pen, { x: now.x - w / 2, y: top, w, h: bottom - top }, peeled, both(seen, plate), both(under, next));
  });
  if (pen.only) return;
  // verdicts and speech go on top of everything
  nodes.forEach((node, i) => {
    const { item } = node;
    const last = item.acts.findLast((act) => act.verb === "stamp" && pen.p(act.t, 0.01) > 0);
    if (!last || leaving.has(item)) return;
    const now = poses.get(item)!;
    pen.layer = `box ${i + 1}`;
    // on somebody's chest, so that the face can be seen
    const body = stage && bodyOf(now.icon);
    const y = now.y - now.air + (body ? chestOf(body) * node.h * now.k : 0);
    pen.put(now.x, y, { k: 1.9 - 0.9 * pen.p(last.t, 0.18, linear), rot: -0.13, a: now.a * pen.p(last.t, 0.1, linear) }, () => stamp(pen, last.arg || "Done", now.x, y, { room: Math.max(300, node.w * 1.1) }));
  });
  const talk = nodes.flatMap((node) => node.item.acts.filter((act) => act.verb === "say").map((act) => ({ node, act }))).sort((a, b) => a.act.t - b.act.t);
  talk.forEach(({ node, act }, i) => {
    const end = Math.min(act.t + speech(act.arg), talk[i + 1]?.act.t ?? Infinity, scene.end);
    const now = poses.get(node.item)!;
    pen.layer = `bubble ${i + 1}`;
    if (!pen.clock.within(act.t, end)) return;
    const side = bubbleSide(pen, scene, nodes, node, act);
    pen.bubble(act.arg, ...mouth(side, now.x, now.y - now.air, node, now.k), { side, k: 0.7 + 0.3 * pen.p(act.t, 0.3, outBack), a: pen.p(act.t, 0.12, linear) * (1 - pen.p(end - 0.15, 0.15, linear)) });
  });
  if (stage && scene.opts.limit && scene.limit !== undefined) {
    const top = scene.title ? titlePlate(pen, scene).r.y + titlePlate(pen, scene).r.h + 24 : 150;
    const words = `Where it breaks: ${scene.opts.limit}`;
    const style = { size: 38, min: 28, weight: 650, lines: 2, lh: 1.14 } as const;
    const { width, height } = pen.fit(words, { w: pen.W - 300, h: 110 }, style);
    const r = { x: 60, y: top, w: width + 150, h: height + 36 };
    pen.layer = "limit";
    pen.put(r.x + r.w / 2, r.y + r.h / 2, pen.enter(scene.limit), () => {
      pen.box(r, look.radius, look.card, look.alt, 5);
      pen.icon("⚠️", r.x + 58, r.y + r.h / 2, 54);
      pen.block(words, { x: r.x + 108, y: r.y + 18, w: width + 4, h: height + 2 }, style);
    });
  }
  if (stage && scene.title && !scene.postcard) {
    // over a picture, the title needs a plate of its own
    const { text, width, style, r } = titlePlate(pen, scene);
    pen.layer = "heading";
    pen.put(60, 90, heads(pen, scene), () => {
      if (pen.hand) pen.hand.plate(pen, r);
      else pen.box(r, look.radius, look.cycle ? look.card : look.bg[0], look.edge ? look.line : undefined, look.edge);
      pen.block(text, { x: r.x + 28, y: r.y, w: width + 4, h: r.h }, style);
    });
  }
}

/** Share the picture's transform with props. When a prop leaves, keep the hand's position at release. */
function turns(pen: Pen, item: Item, until = Infinity) {
  let a = 1, b = 0, c = 0, d = 1;
  for (const { verb, t, arg, long } of item.acts) {
    if (verb !== "flip" && verb !== "rotate") continue;
    const p = pen.clock.t < until ? pen.p(t, long, inOutCubic) : until <= t ? 0 : inOutCubic(Math.min(1, (until - t) / (long || 0.7)));
    if (!p) continue;
    if (verb === "rotate") {
      const angle = p * Number(arg) * Math.PI / 180;
      const x = Math.cos(angle), y = Math.sin(angle);
      // The next turn is in screen coordinates, even after a mirror.
      [a, b, c, d] = [x * a - y * b, y * a + x * b, x * c - y * d, y * c + x * d];
    } else {
      const k = Math.cos(Math.PI * p);
      const across = Math.abs(k) < 0.012 ? 0.012 : k;
      if (arg === "horizontal") [a, c] = [a * across, c * across];
      else [b, d] = [b * across, d * across];
    }
  }
  return { a, b, c, d };
}

function turnedOffset(pen: Pen, item: Item, [x, y]: Point, until: number): Point {
  const { a, b, c, d } = turns(pen, item, until);
  return [x * a + y * c, x * b + y * d];
}

/** Transform only the picture. The name, arrows and speech still read left to right. */
function turnPicture(pen: Pen, item: Item, x: number, y: number, draw: () => void): void {
  const { a, b, c, d } = turns(pen, item);
  if (a === 1 && !b && !c && d === 1) return draw();
  const { g } = pen;
  g.save();
  g.transform(a, b, c, d, x - a * x - c * y, y - b * x - d * y);
  draw();
  g.restore();
}

function nodeCard(pen: Pen, item: Item, now: Pose, r: Rect, active: number, text?: number): void {
  pen.card(r, { active });
  const { icon } = now;
  const style = { ...labelStyle({ w: r.w, text }), align: "center" as const };
  const { flat, size, w, h } = labelRoom(item, Boolean(icon), r);
  if (flat) {
    const x = r.x + 30 + size / 2, y = r.y + r.h / 2;
    turnPicture(pen, item, x, y, () => pen.icon(icon, x, y, size));
    const text = { x: r.x + size + 56, w };
    const a = pen.fit(item.label, { w, h }, { ...style, align: "left" }).height;
    const b = item.detail ? pen.fit(item.detail, { w: text.w, h: r.h * 0.4 }, { size: 32, min: 26, weight: 500, lines: 2 }).height : 0;
    pen.block(item.label, { ...text, y: r.y + (r.h - a - b) / 2, h }, { ...style, align: "left" });
    if (b) pen.block(item.detail, { ...text, y: r.y + (r.h - a - b) / 2 + a, h: r.h * 0.4 }, { size: 32, min: 26, weight: 500, lines: 2, color: pen.look.sub });
    return;
  }
  const a = item.label ? pen.fit(item.label, { w, h }, style).height : 0;
  const detail = { size: 32, min: 26, weight: 500, lines: 2, align: "center" as const, color: pen.look.sub };
  const b = item.detail ? pen.fit(item.detail, { w, h: r.h - size - a - 36 }, detail).height + 4 : 0;
  const top = r.y + (r.h - size - (size ? 14 : 0) - a - b) / 2;
  if (icon) {
    const x = r.x + r.w / 2, y = top + size / 2;
    turnPicture(pen, item, x, y, () => pen.icon(icon, x, y, size));
  }
  pen.block(item.label, { x: r.x + 16, y: top + size + (size ? 14 : 0), w, h }, style);
  if (b) pen.block(item.detail, { x: r.x + 16, y: top + size + (size ? 18 : 4) + a, w, h: r.h - size - a - 36 }, detail);
}

const GOOD = /\b(ok(ay)?|yes|done|approved?|accepted|granted|allowed|pass(ed)?|paid|solved|verified|safe|fixed|shipped|delivered|ready|valid|signed|won|free|correct|open|kept|survived|committed|saved|restored|recovered)\b/i;

/** A verdict, stamped across an item. */
export function stamp(pen: Pen, text: string, x: number, y: number, { room, size = 60, lines = 2, right = false }: { room: number; size?: number; lines?: number; /** x is its right end, not its middle. */ right?: boolean }): void {
  // "not paid" is bad, "nothing lost" is good
  const [good, no] = [GOOD.test(text), /\b(no|not|nothing|never|zero|un\w+)\b/i.test(text)];
  const color = (no ? !good && /\b(lost|lose|missing|broken|leak\w*|fail\w*|errors?|wrong|stolen|damaged?|harm\w*|loss)\b/i.test(text) : good) ? "#12805C" : "#CF2233";
  const { style, fitted, wide, w, h } = stampSize(pen, text, { room, size, lines });
  const r = { x: right ? x - w : x - w / 2, y: y - h / 2, w, h };
  pen.box(r, 14, "rgba(255,255,255,0.93)", color, size * 0.15);
  pen.block(text.toUpperCase(), { x: r.x + wide - 2, y: r.y, w: fitted.width + 4, h: r.h }, { ...style, color, size: fitted.size, valign: "middle" });
}
/** The room that a verdict takes. */
export function stampSize(pen: Pen, text: string, { room, size = 60, lines = 2 }: { room: number; size?: number; lines?: number }) {
  const style = { size, min: Math.min(34, size * 0.7), weight: 800, family: pen.look.head, lines, lh: 1.05, align: "center" as const };
  const fitted = pen.fit(text.toUpperCase(), { w: room, h: 150 }, style);
  return { style, fitted, wide: size / 2, w: fitted.width + size, h: fitted.height + size * 0.54 };
}

/** Where the line from a box to `toward` leaves the box. */
function edge(node: Node, now: Pose, toward: Point, space: number): Point {
  const [dx, dy] = [toward[0] - now.x, toward[1] - now.y];
  const [w, h] = [(node.w * now.k) / 2 + space, (node.h * now.k) / 2 + space];
  if (!node.card) {
    // an oval around the actor
    const [rx, ry] = [w - space * 0.6, h - space * 0.6];
    const q = 1 / (Math.hypot(dx / rx, dy / ry) || 1);
    return [now.x + dx * q, now.y + dy * q];
  }
  const k = Math.min(w / (Math.abs(dx) || 1e-6), h / (Math.abs(dy) || 1e-6));
  return [now.x + dx * k, now.y + dy * k];
}

function connect(pen: Pen, scene: Scene, arrow: Item, nodes: Map<Item, Node>, poses: Map<Item, Pose>, active: number, all: Node[]): void {
  const { look } = pen;
  const [a, b] = [nodes.get(arrow.from!)!, nodes.get(arrow.to!)!];
  const [from, to] = [poses.get(arrow.from!)!, poses.get(arrow.to!)!];
  if (a === b || from.a < 0.2 || to.a < 0.2) return;
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const length = Math.hypot(dx, dy) || 1;
  const pair = arrows(scene).some((x) => x.from === arrow.to && x.to === arrow.from);
  // another box in the way: go around it, forward above and back below
  const blocked = all.some((node) => {
    if (node === a || node === b) return false;
    const k = ((node.x - from.x) * dx + (node.y - from.y) * dy) / length ** 2;
    if (k <= 0.05 || k >= 0.95) return false;
    return Math.abs((node.x - from.x) * dy - (node.y - from.y) * dx) / length < (Math.abs(dy) * node.w + Math.abs(dx) * node.h) / (2 * length) + 8;
  });
  const flat = Math.abs(dx) > Math.abs(dy);
  let start: Point;
  let end: Point;
  let bend = 0;
  if (blocked && a.card) {
    // on the side where its target lies; when both are level, forward goes over the top and back underneath
    const off = flat ? dy : -dx;
    const lift = Math.abs(off) > 30 ? Math.sign(off) : (flat ? dx : dy) < 0 ? 1 : -1;
    start = flat ? [from.x, from.y + lift * (a.h / 2 + 12)] : [from.x - lift * (a.w / 2 + 12), from.y];
    end = flat ? [to.x, to.y + lift * (b.h / 2 + 14)] : [to.x - lift * (b.w / 2 + 14), to.y];
    bend = Math.min(150, 60 + length * 0.06) * -lift * (Math.sign(flat ? dx : dy) || 1);
  } else {
    const lane = pair ? Math.min(34, a.h * 0.18) : 0;
    // the offset turns with the direction, so forward and back run side by side
    const shift = ([x, y]: Point): Point => [x + (dy / length) * lane, y - (dx / length) * lane];
    [start, end] = [shift(edge(a, from, [to.x, to.y], 14)), shift(edge(b, to, [from.x, from.y], 16))];
    if (scene.opts.layout === "circle") bend = 26;
  }
  const color = active > 0.02 || scene.opts.bg ? (active > 0.5 ? (scene.opts.bg ? "#15181F" : look.mark) : scene.opts.bg ? "#3B4252" : look.sub) : look.sub;
  const line = pen.arrow(start, end, { p: pen.p(arrow.cue, 0.5, inOutCubic), bend, color, width: 6 + 2 * active, both: arrow.both });
  // something travels along the arrow while it is being spoken about
  const trips = pen.motion === "calm" ? 1 : 2;
  for (let trip = 0; trip < trips; trip++) {
    const q = pen.p(arrow.cue + 0.55 + trip * 0.95, 0.8, inOutCubic);
    if (q > 0 && q < 1) {
      const [x, y] = line.at(q);
      pen.g.beginPath();
      pen.g.arc(x, y, 15, 0, 7);
      pen.g.fillStyle = look.alt;
      pen.g.fill();
    }
  }
  if (!arrow.label) return;
  const reach = Math.hypot(end[0] - start[0], end[1] - start[1]);
  const style = { ...WORDS, color: scene.opts.bg ? "#15181F" : look.ink };
  const horizontal = Math.abs(end[0] - start[0]) > Math.abs(end[1] - start[1]);
  const room = horizontal ? { w: Math.max(150, bend ? 420 : reach - 6), h: 118 } : { w: Math.min(420, pen.W * 0.36), h: 100 };
  // rather a little smaller than in two lines
  const line1 = pen.fit(arrow.label, room, { ...style, lines: 1, min: 30 });
  const text = line1.cut ? pen.fit(arrow.label, room, style) : line1;
  // at a right angle to the line, as far as the words need so as not to touch it: outside an arc, on the outer sides of
  // a pair, else above or to the right
  const turn = (bend ? Math.sign(bend) : pair || (horizontal ? end[0] > start[0] : end[1] > start[1]) ? 1 : -1) / (reach || 1);
  const [nx, ny] = [(end[1] - start[1]) * turn, (start[0] - end[0]) * turn];
  const off = (Math.abs(nx) * text.width + Math.abs(ny) * text.height) / 2 + 20 + 6 * Math.abs(nx);
  // further along or on the other side if a box or another arrow is there; judged by where things come to rest, so that
  // nothing jumps
  const others = arrows(scene).filter((x) => x !== arrow && !(x.from === arrow.to && x.to === arrow.from)).map((x) => [nodes.get(x.from!)!, nodes.get(x.to!)!]);
  const beside = (k: number, way: number): Point => [line.at(k)[0] + nx * off * way, line.at(k)[1] + ny * off * way];
  const taken = ([k, way]: Point): number => {
    const px = beside(k, way)[0] + (a.x - from.x) * (1 - k) + (b.x - to.x) * k;
    const py = beside(k, way)[1] + (a.y - from.y) * (1 - k) + (b.y - to.y) * k;
    const [w, h] = [text.width / 2 + 8, text.height / 2 + 8];
    const boxed = all.reduce((sum, node) => sum + Math.max(0, w + node.w / 2 - Math.abs(px - node.x)) * Math.max(0, h + node.h / 2 - Math.abs(py - node.y)), 0);
    const crossed = others.flatMap(([p, q]) => Array.from({ length: 41 }, (_, i) => [p.x + ((q.x - p.x) * i) / 40, p.y + ((q.y - p.y) * i) / 40])).filter(([x, y]) => Math.abs(x - px) < w && Math.abs(y - py) < h);
    const outside = Math.max(0, w - px, px + w - pen.W, h - py, py + h - pen.H);
    return boxed + crossed.length * 500 + outside * 1000 + (way < 0 ? 200 : 0) + Math.abs(k - 0.5) * 400;
  };
  const places: Point[] = [0.5, 0.62, 0.38, 0.72].flatMap((k): Point[] => [[k, 1], [k, -1]]);
  const [x, y] = beside(...places.map((place) => ({ place, cost: taken(place) })).reduce((a, b) => (b.cost < a.cost ? b : a)).place);
  pen.put(x, y, { a: pen.p(arrow.cue + 0.25, 0.35, linear) }, () => {
    if (scene.opts.bg) pen.box({ x: x - text.width / 2 - 14, y: y - text.height / 2 - 6, w: text.width + 28, h: text.height + 12 }, 14, "rgba(255,255,255,0.92)");
    pen.block(arrow.label, { x: x - text.width / 2 - 2, y: y - text.height / 2, w: text.width + 4, h: text.height + 2 }, { ...style, size: text.size, balance: false });
  });
}
