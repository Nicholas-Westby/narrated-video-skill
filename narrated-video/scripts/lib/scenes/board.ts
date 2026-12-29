// Panels with things in them: memory and disk, a queue, to do and done. Things move from one panel to another, are copied,
// change and vanish when the narration says so, and the rest closes ranks. A board that goes on from the one before starts
// exactly as that one ended, so the viewer keeps hold of everything.
import { panelsOf } from "../board.ts";
import { brightness, mix } from "../canvas.ts";
import { comesWhole } from "../cinema.ts";
import { inOutCubic, linear, outBack } from "../clock.ts";
import { takeIcon } from "../loose.ts";
import type { Pen } from "../pen.ts";
import { findItem } from "../script.ts";
import type { Item, Rect, Scene } from "../types.ts";
import { type View, heading, quietly, safeArea, upright, wide } from "./common.ts";
import { stamp, stampSize } from "./diagram.ts";

/** What is in each panel from a moment on. */
interface Step { t: number; inside: Map<Item, Item[]> }
interface Layout {
  trays: Map<Item, Rect>;
  steps: Step[];
  /** Since when a thing shows another value than the one that was there before. */
  news: Map<Item, number>;
  /** The place of the n-th thing in a panel. */
  slot(panel: Item, n: number): Rect;
  /** The height of the letters on each thing, and of the head of a panel. */
  sizes: Map<Item, number>;
  head: number;
  /** How many panels are next to each other. */
  across: number;
}

const GAP = 36;
const PAD = 20;
const BETWEEN = 12;
/** A row gets no lower than this. Where even that does not fit, the lints say so. */
const LOW = 44;
const thingsOf = (scene: Scene) => scene.items.filter((item) => item.near);
const shift = (r: Rect, from: Rect, to: Rect, q: number): Rect => ({ x: r.x + (to.x - from.x) * q, y: r.y + (to.y - from.y) * q, w: r.w + (to.w - from.w) * q, h: r.h + (to.h - from.h) * q });

const valueAt = (item: Item, t: number) => item.acts.findLast((act) => act.verb === "set" && act.t <= t)?.arg ?? item.detail;

/** Plays the narration through once: who is where after everything that happens. */
function stepsOf(scene: Scene): Pick<Layout, "steps" | "news"> {
  const panels = panelsOf(scene);
  const news = new Map<Item, number>();
  const inside = new Map<Item, Item[]>(panels.map((panel) => [panel, []]));
  const take = (item: Item) => {
    for (const [panel, list] of inside) if (list.includes(item)) inside.set(panel, list.filter((x) => x !== item));
  };
  const put = (item: Item, panel: Item | undefined, t = -Infinity) => {
    take(item);
    if (!panel) return;
    // what has a value takes the place of the one of the same name; see lib/board.ts
    const list = inside.get(panel)!;
    const old = list.findIndex((x) => x.label === item.label && t > -Infinity && (valueAt(x, t) || valueAt(item, t)));
    inside.set(panel, old < 0 ? [...list, item] : list.with(old, item));
    if (old >= 0 && valueAt(list[old], t) !== valueAt(item, t)) news.set(item, t + 0.7);
  };
  const events: { t: number; happen: () => void }[] = [];
  for (const item of scene.items) {
    if (item.near && !item.marked && !item.hidden) put(item, item.near);
    else if (item.near && Number.isFinite(item.cue)) events.push({ t: item.cue, happen: () => put(item, item.near, item.cue) });
    for (const { verb, arg, t } of item.acts) {
      if (verb === "to") events.push({ t, happen: () => put(item, findItem(scene, arg, panels), t) });
      if (verb === "hide") events.push({ t, happen: () => take(item) });
      if (verb === "again" && item.near) events.push({ t, happen: () => put(item, item.near, t) });
      if (verb === "clear") events.push({ t, happen: () => inside.set(item, []) });
    }
  }
  const steps = [{ t: -Infinity, inside: new Map(inside) }];
  for (const { t, happen } of events.sort((a, b) => a.t - b.t)) {
    happen();
    steps.push({ t, inside: new Map(inside) });
  }
  return { steps, news };
}

/** Every value that a thing has in the course of the scene. */
const values = (item: Item) => [item.detail, ...item.acts.filter((act) => act.verb === "set").map((act) => act.arg)];

/** The panels in lines of `across`, with the things in them in one or two columns; and how well the names can be read then. */
function arrange(pen: Pen, scene: Scene, box: Rect, { steps, news }: Pick<Layout, "steps" | "news">, across: number, columns: number): { layout: Layout; letters: number } {
  const panels = panelsOf(scene);
  const lines = Array.from({ length: Math.ceil(panels.length / across) }, (_, i) => panels.slice(i * across, (i + 1) * across));
  const w = Math.min(wide(pen) ? 720 : Infinity, (box.w - GAP * (across - 1)) / across);
  // a phone is small, so everything is larger
  const big = upright(pen) ? 1.25 : 1;
  const head = (panels.some((panel) => values(panel).some(Boolean)) ? 134 : 100) * big;
  const rows = lines.map((line) => Math.ceil(Math.max(1, ...line.flatMap((panel) => steps.map((step) => step.inside.get(panel)!.length))) / columns));
  const space = box.h - GAP * (lines.length - 1) - (head + PAD - BETWEEN) * lines.length;
  const one = { w: (w - PAD * 2 - BETWEEN * (columns - 1)) / columns, h: Math.max(LOW, Math.min(124 * big, space / rows.reduce((a, b) => a + b, 0) - BETWEEN)) };
  const high = rows.map((count) => Math.max(head + PAD + count * (one.h + BETWEEN) - BETWEEN, lines.length === 1 ? box.h * 0.7 : 0));
  let y = box.y + Math.max(0, box.h - high.reduce((a, b) => a + b, 0) - GAP * (lines.length - 1)) * 0.4;
  const trays = new Map<Item, Rect>();
  lines.forEach((line, i) => {
    const left = box.x + (box.w - w * line.length - GAP * (line.length - 1)) / 2;
    line.forEach((panel, k) => trays.set(panel, { x: left + k * (w + GAP), y, w, h: high[i] }));
    y += high[i] + GAP;
  });
  const slot = (panel: Item, i: number): Rect => {
    const r = trays.get(panel)!;
    return { x: r.x + PAD + (i % columns) * (one.w + BETWEEN), y: r.y + head + Math.floor(i / columns) * (one.h + BETWEEN), ...one };
  };
  // the largest letters that fit, whatever the value is by then. All have one size, unless a long name would make all small
  const sizes = new Map(thingsOf(scene).map((item): [Item, number] => {
    const fits = (size: number, lines: number) => values(item).every((value) => !pen.fit(item.label, room(pen, item, value, one, size), { size, min: size, weight: 700, lines, lh: 1.08 }).cut);
    const largest = (lines: number) => {
      let size = Math.min(50 * big, one.h * 0.46);
      while (size > 24 && !fits(size, lines)) size = Math.max(24, size * 0.94);
      return size;
    };
    // "Page 1" is better a little smaller than in two lines
    const [short, long] = [largest(1), largest(2)];
    return [item, short > long * 0.7 && fits(short, 1) ? short : long];
  }));
  const least = Math.min(50 * big, ...sizes.values());
  const usual = Math.max(least, Math.max(24, ...sizes.values()) * 0.75);
  for (const [item, size] of sizes) sizes.set(item, Math.min(size, usual));
  return { layout: { trays, steps, news, slot, sizes, head, across }, letters: least + usual };
}

const layouts = new WeakMap<Scene, Layout>();
function layoutOf(pen: Pen, scene: Scene, view: View): Layout {
  const known = layouts.get(scene);
  if (known) return known;
  const box = quietly(pen, () => heading(pen, scene, safeArea(pen, view.video.settings.captions === "on")));
  const n = panelsOf(scene).length;
  const each = (box.w - GAP * (n - 1)) / n;
  const steps = stepsOf(scene);
  // all in one line as long as that can be read, else below each other or in a grid, whatever gives the largest letters
  const ways: [number, number][] = wide(pen) ? [[n, 1], ...(each >= 520 ? [[n, 2]] : n > 3 ? [[Math.ceil(n / 2), 1]] : []) as [number, number][]] : [...(each >= 400 ? [[n, 1]] : []) as [number, number][], [1, 2], [1, 1], ...(n > 2 ? [[2, 1]] : []) as [number, number][]];
  const { layout } = ways.map(([across, columns]) => arrange(pen, scene, box, steps, across, columns)).reduce((a, b) => (b.letters > a.letters * 1.08 ? b : a));
  layouts.set(scene, layout);
  return layout;
}

/** The space for the name of a thing, between its picture and its value. */
function room(pen: Pen, item: Item, value: string, r: { w: number; h: number }, size: number): { w: number; h: number } {
  const [icon, text] = takeIcon(value);
  const right = (text ? pen.width(text, { size, weight: 800 }) : 0) + (icon ? size * 1.4 : 0);
  return { w: r.w - size * (item.icon ? 1.95 : 0.5) - (right ? right + size * 0.9 : size * 0.5), h: r.h - 8 };
}

/** Where a thing is in a step, or undefined. */
function placeIn(layout: Layout, step: Step, item: Item): Rect | undefined {
  for (const [panel, list] of step.inside) {
    const i = list.indexOf(item);
    if (i >= 0) return layout.slot(panel, i);
  }
  return undefined;
}
const panelIn = (step: Step, item: Item) => [...step.inside].find(([, list]) => list.includes(item))?.[0];

interface Pose { r: Rect; a: number; k: number; /** On its way from one panel to another. */ flies: boolean }

function poseOf(pen: Pen, scene: Scene, layout: Layout, item: Item, start?: Rect): Pose {
  const { steps } = layout;
  let last = placeIn(layout, steps[0], item);
  let now = last && { ...last };
  if (now && start) now = shift(now, now, start, 1 - pen.p(scene.start, 0.8, inOutCubic));
  let [a, k, lift, flies] = [now ? 1 : 0, 1, 0, false];
  const fly = (q: number) => {
    if (q <= 0 || q >= 1) return;
    flies = true;
    lift = Math.sin(Math.PI * q);
  };
  steps.forEach((step, i) => {
    if (!i) return;
    const goal = placeIn(layout, step, item);
    if (goal && !last) {
      // a copy comes out of the one that it was copied from; anything else appears where it belongs
      const from = item.copy && step.t === item.cue ? placeIn(layout, steps[i - 1], item.copy) : undefined;
      const q = pen.p(step.t, 0.8, inOutCubic);
      if (pen.p(step.t, 0.01) > 0) {
        now = from ? shift(from, from, goal, q) : { ...goal };
        a = from ? 1 : pen.p(step.t, 0.25, linear);
        if (from) fly(q);
        else k = pen.motion === "calm" ? 1 : 0.8 + 0.2 * pen.p(step.t, 0.4, outBack);
      }
    } else if (last && !goal) {
      // what is written over stays until the new one is there
      const spot = last;
      const over = [...step.inside].some(([panel, list]) => list.some((x, n) => x.label === item.label && layout.slot(panel, n).x === spot.x && layout.slot(panel, n).y === spot.y));
      const q = over ? pen.p(step.t + 0.7, 0.15, linear) : pen.p(step.t, 0.45, linear);
      a *= 1 - q;
      lift -= over ? 0 : q;
    } else if (last && goal && now && (last.x !== goal.x || last.y !== goal.y)) {
      const moves = panelIn(steps[i - 1], item) !== panelIn(step, item);
      // whoever stays waits a moment before moving up
      const q = moves ? pen.p(step.t, 0.8, inOutCubic) : pen.p(step.t + 0.25, 0.45, inOutCubic);
      now = shift(now, last, goal, q);
      if (moves) fly(q);
    }
    last = goal;
  });
  const r = now ?? { x: 0, y: 0, w: 0, h: 0 };
  return { r: { ...r, y: r.y - lift * 26 }, a, k: k * (1 + Math.max(0, lift) * 0.05), flies };
}

/** "500" counts to "400"; anything else changes at once. */
function between(a: string, b: string, p: number): string {
  const [x, y] = [a, b].map((text) => /^([^\d-]*)(-?\d[\d,]*(?:\.\d+)?)(\D*)$/.exec(text));
  if (!x || !y || x[1] !== y[1] || x[3] !== y[3]) return p < 0.5 ? a : b;
  const [from, to] = [x, y].map((found) => Number(found[2].replaceAll(",", "")));
  const text = (from + (to - from) * p).toFixed(y[2].split(".")[1]?.length ?? 0);
  return `${y[1]}${y[2].includes(",") || x[2].includes(",") ? text.replace(/\B(?=(\d{3})+(?!\d))/g, ",") : text}${y[3]}`;
}
/** What a value is right now, and whether it has been changed. `since`: it was written over another one at that time. */
function valueOf(pen: Pen, item: Item, since = Infinity): { text: string; changed: number; beat: number } {
  const ring = (t: number) => pen.p(t, 0.15) * (1 - pen.p(t + 1.3, 0.4));
  // a copy of what was changed looks like it
  const copied = item.copy?.acts.some((act) => act.verb === "set" && act.t <= item.cue) ? 1 : 0;
  let [text, changed, beat] = [item.detail, Math.max(copied, pen.p(since, 0.2)), ring(since)];
  for (const { verb, arg, t } of item.acts) {
    const p = verb === "set" ? pen.p(t, 0.55, linear) : 0;
    if (!p) continue;
    text = p < 1 ? between(text, arg, p) : arg;
    changed = Math.max(changed, pen.p(t, 0.2));
    beat = ring(t);
  }
  return { text, changed, beat };
}
/** Something that is switched on and off by two actions, 0 to 1. */
function level(pen: Pen, item: Item, on: string, off: string, quick: number): number {
  let v = 0;
  for (const { verb, t } of item.acts) {
    if (verb === on) v += (1 - v) * pen.p(t, quick, linear);
    if (verb === off) v *= 1 - pen.p(t, 0.5);
  }
  return v;
}
/** A light goes out when the next one goes on; two that go on together shine together. What is spoken of lights up by itself,
 *  unless the name could mean another one as well. */
function lit(pen: Pen, scene: Scene, item: Item): number {
  const all = scene.items.flatMap((x) => x.acts.filter((act) => act.verb === "glow").map((act) => act.t));
  const glow = item.acts.filter((act) => act.verb === "glow").map(({ t }) => pen.p(t, 0.25) * (1 - pen.p(Math.min(...all.filter((other) => other > t + 0.6)), 0.35)));
  const twins = scene.items.some((x) => x !== item && x.near && x.label === item.label && x.cue < item.heard + 1);
  const heard = Number.isNaN(item.heard) || twins ? 0 : pen.p(item.heard - 0.1, 0.25) * (1 - pen.p(item.heard + 1.5, 0.4));
  return Math.max(heard, ...glow);
}
/** What the short actions do to the size and the place. */
function stirred(pen: Pen, item: Item): { k: number; dx: number } {
  let [k, dx] = [1, 0];
  for (const { verb, t } of item.acts) {
    if (verb === "pulse") k *= 1 + 0.08 * Math.sin(Math.PI * pen.p(t, 0.55, linear));
    if (verb === "stamp") k *= 1 - 0.03 * Math.sin(Math.PI * pen.p(t + 0.16, 0.25, linear));
    if (verb !== "shake") continue;
    const q = pen.p(t, 0.65, linear);
    dx += Math.sin(q * Math.PI * 8) * 12 * (1 - q);
  }
  return { k, dx };
}
const iconOf = (pen: Pen, item: Item) => item.acts.reduce((icon, { verb, arg, t }) => (verb === "swap" && pen.p(t + 0.15, 0.01) > 0 ? arg : icon), item.icon);

const isBright = (look: Pen["look"]) => brightness(look.bg[0]) > 0.4;
const OFF = { fill: "#0B0D12", ink: "#A3ABBB" };

function tray(pen: Pen, panel: Item, r: Rect, head: number, light: number, off: number): void {
  const { look, g } = pen;
  const radius = Math.min(look.radius, 26);
  pen.area(pen.layer, r);
  // cards of the look on a tray, or white cards on a tray in the colour of its cards
  if (isBright(look) && brightness(look.card) < 0.95) pen.box(r, radius, look.card);
  else pen.put(r.x, r.y, { a: 0.07 }, () => pen.box(r, radius, look.ink));
  if (look.edge) pen.box(r, radius, undefined, look.line, look.edge);
  if (off) pen.put(r.x, r.y, { a: off * 0.94 }, () => pen.box(r, radius, OFF.fill));
  if (light) pen.put(r.x, r.y, { a: light }, () => pen.box({ x: r.x - 3, y: r.y - 3, w: r.w + 6, h: r.h + 6 }, radius + 3, undefined, look.mark, 6));
  const icon = iconOf(pen, panel);
  const { text } = valueOf(pen, panel);
  const big = upright(pen) ? 1.25 : 1;
  const left = r.x + PAD + 6 + (icon ? 70 * big : 0);
  const w = r.x + r.w - PAD - left;
  if (icon) pen.put(r.x, r.y, { a: 1 - off * 0.6 }, () => pen.icon(icon, r.x + PAD + 32 * big, r.y + head / 2 - 2, 58 * big));
  const style = { size: 40 * big, min: 27, weight: look.headWeight, family: look.head, lines: 1, color: off > 0.5 ? OFF.ink : look.ink };
  const middle = r.y + head / 2 - (text ? 20 * big : 0);
  pen.block(panel.label, { x: left, y: middle - 26 * big, w, h: 52 * big }, { ...style, valign: "middle" });
  if (text) pen.block(text, { x: left, y: middle + 24 * big, w, h: 40 * big }, { size: 30 * big, min: 26, weight: 500, lines: 1, color: off > 0.5 ? OFF.ink : look.sub, valign: "middle" });
  g.globalAlpha = 1;
}

/** `past` is 1 as long as the last scene still shows that it has changed. */
function thing(pen: Pen, item: Item, r: Rect, size: number, light: number, past: number, since?: number): void {
  const { look } = pen;
  const radius = Math.min(look.radius, 16);
  const { text, changed, beat } = valueOf(pen, item, since);
  const struck = level(pen, item, "strike", "", 0.35);
  if (look.shadow === "solid") pen.box({ ...r, x: r.x + 5, y: r.y + 5 }, radius, look.line);
  pen.box(r, radius, isBright(look) ? "#FFFFFF" : look.card, look.line, Math.max(3, look.edge * 0.7));
  const ring = Math.max(light, beat);
  if (ring > 0.01) pen.put(r.x, r.y, { a: ring }, () => pen.box({ x: r.x - 2, y: r.y - 2, w: r.w + 4, h: r.h + 4 }, radius + 2, undefined, look.mark, 6));
  const icon = iconOf(pen, item);
  const middle = r.y + r.h / 2;
  pen.put(r.x, r.y, { a: 1 - struck * 0.5 }, () => {
    if (icon) pen.icon(icon, r.x + size * 1.05, middle, size * 1.3);
    const space = room(pen, item, text, r, size);
    const left = r.x + size * (item.icon ? 1.95 : 0.5);
    pen.block(item.label, { x: left, y: r.y + 4, ...space }, { size, min: 22, weight: 700, lines: 2, lh: 1.08, valign: "middle" });
    if (!text) return;
    const [mark, value] = takeIcon(text);
    const right = r.x + r.w - size * 0.5;
    if (mark) pen.icon(mark, right - (value ? pen.width(value, { size, weight: 800 }) + size * 0.75 : size * 0.6), middle, size * 1.15);
    if (value) pen.text(value, right, middle, { size, weight: 800, align: "right", color: mix(look.ink, look.mark, Math.max(changed, past)) });
  });
  if (!struck) return;
  const { g } = pen;
  g.strokeStyle = look.bad;
  g.lineWidth = 5;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(r.x + size * 0.4, middle);
  g.lineTo(r.x + size * 0.4 + (r.w - size * 0.8) * struck, middle);
  g.stroke();
}

/** Verdicts, on top of everything. `at` tells where a panel or a thing is. */
function stamps(pen: Pen, scene: Scene, layout: Layout, area: Rect, at: (item: Item) => Rect | undefined, a = 1): void {
  for (const item of scene.items) {
    const last = item.acts.findLast((act) => act.verb === "stamp" && pen.p(act.t, 0.01) > 0);
    const r = last && at(item);
    if (!last || !r) continue;
    pen.layer = item.near ? `box ${thingsOf(scene).indexOf(item) + 1}` : "stamp";
    // "crashed" is over when the panel is on again
    const over = item.acts.find((act) => act.verb === "on" && act.t > last.t)?.t ?? Infinity;
    const how = { k: 1.9 - 0.9 * pen.p(last.t, 0.18, linear), rot: item.near ? -0.05 : -0.08, a: a * pen.p(last.t, 0.1, linear) * (1 - pen.p(over, 0.3)) };
    if (item.near) {
      // over the right end, and further to the right if its name could not be read otherwise
      const [size, as] = [layout.sizes.get(item)!, { room: r.w * 0.36, size: 34 }];
      const name = pen.fit(item.label, room(pen, item, valueOf(pen, item).text, r, size), { size, min: 22, weight: 700, lines: 2, lh: 1.08 }).width + size * (item.icon ? 1.95 : 0.5);
      const [x, y] = [Math.min(pen.W - 16, Math.max(r.x + r.w + 16, r.x + name + 12 + stampSize(pen, last.arg || "Done", as).w)), r.y + r.h / 2];
      pen.put(x, y, how, () => stamp(pen, last.arg || "Done", x, y, { ...as, right: true }));
      continue;
    }
    if (layout.across === 1 && layout.trays.size > 1) {
      const [x, y] = [r.x + r.w * 0.74, r.y + (r.h + layout.head) / 2 - 8];
      pen.put(x, y, how, () => stamp(pen, last.arg || "Done", x, y, { room: r.w * 0.42, lines: 1 }));
      continue;
    }
    // on a panel, below what is in it: on the free part, else on its lower edge
    const count = layout.steps.findLast((step) => step.t <= last.t)!.inside.get(item)?.length ?? 0;
    const free = count ? layout.slot(item, count - 1).y + layout.slot(item, 0).h : r.y + layout.head;
    const floor = r.y + r.h;
    const below = [...layout.trays.values()].some((other) => other.y > floor);
    const [x, y] = [r.x + r.w / 2, floor - free > 120 ? (free + floor) / 2 : below ? floor - 12 : Math.min(floor + 36, area.y + area.h - 40)];
    pen.put(x, y, how, () => stamp(pen, last.arg || "Done", x, y, { room: Math.max(300, r.w * 0.86), lines: 1 }));
  }
}

/** Whether a scene shows the board that the scene right before it left behind. */
const goesOn = (scene: Scene, before?: Scene) => before?.kind === "board" && !comesWhole(scene) && scene.items.some((item) => item.was && before.items.includes(item.was));

export function board(pen: Pen, scene: Scene, area: Rect, view: View, leaving?: Set<Item>): void {
  heading(pen, scene, area);
  // the next scene takes all of it over, so only the title goes
  if (leaving?.size) return;
  const layout = layoutOf(pen, scene, view);
  const before = view.video.scenes[scene.index - 1];
  const old = goesOn(scene, before) ? layoutOf(pen, before, view) : undefined;
  const settled = old ? pen.p(scene.start, 0.8, inOutCubic) : 1;
  // what lit up in the last scene goes out in this one
  const past = old ? 1 - pen.p(scene.start, 0.4, linear) : 0;
  const light = (item: Item) => Math.max(lit(pen, scene, item), past && item.was ? past * lit(pen, before, item.was) : 0);
  const panels = panelsOf(scene);
  const trays = new Map(panels.map((panel, i) => {
    const goal = layout.trays.get(panel)!;
    const start = old && panel.was && old.trays.get(panel.was);
    const how = start ? { a: 1 } : pen.enter(panel.marked ? panel.cue : scene.start + 0.15 + (old ? 0.5 : i * 0.12));
    const { k, dx } = stirred(pen, panel);
    const shown = 1 - level(pen, panel, "hide", "again", 0.4);
    return [panel, { r: start ? shift(goal, goal, start, 1 - settled) : goal, how: { ...how, a: how.a * shown * (1 - 0.55 * level(pen, panel, "dim", "glow", 0.4)), dx, k: ("k" in how ? how.k : 1) * k }, off: level(pen, panel, "off", "on", 0.15) }];
  }));
  panels.forEach((panel, i) => {
    const { r, how, off } = trays.get(panel)!;
    pen.layer = `tray ${i + 1}`;
    pen.put(r.x + r.w / 2, r.y + r.h / 2, how, () => tray(pen, panel, r, layout.head, light(panel), off));
  });
  const sized = (item: Item) => {
    const [from, to] = [old?.sizes.get(item.was!), layout.sizes.get(item)!];
    return from ? from + (to - from) * settled : to;
  };
  const end = old?.steps.at(-1)!;
  const all = thingsOf(scene).map((item, i) => ({ item, i, pose: poseOf(pen, scene, layout, item, old && item.was && placeIn(old, end, item.was)) }));
  // whatever flies is in front of what stays
  for (const { item, i, pose } of all.toSorted((a, b) => Number(a.pose.flies) - Number(b.pose.flies))) {
    const now = layout.steps.findLast((step) => pen.p(step.t, 0.01) > 0 && panelIn(step, item));
    const home = trays.get((now && panelIn(now, item)) || item.near!)!;
    const { k, dx } = stirred(pen, item);
    const dim = level(pen, item, "dim", "glow", 0.4);
    pen.layer = pose.flies ? "moving" : `box ${i + 1}`;
    const { r } = pose;
    pen.put(r.x + r.w / 2, r.y + r.h / 2, { a: pose.a * home.how.a * (1 - dim * 0.6) * (1 - home.off * 0.72), k: pose.k * k, dx: dx + home.how.dx, dy: "dy" in home.how ? (home.how.dy as number) : 0 }, () => thing(pen, item, r, sized(item), light(item), past && item.was ? past * valueOf(pen, item.was, old!.news.get(item.was)).changed : 0, layout.news.get(item)));
  }
  // the moment a panel goes dark is seen from the corner of the eye
  if (pen.motion !== "calm") for (const panel of panels) for (const { verb, t } of panel.acts) if (verb === "off") {
    const flash = pen.p(t, 0.05, linear) * (1 - pen.p(t + 0.06, 0.35));
    const { r } = trays.get(panel)!;
    if (flash > 0.01) pen.put(r.x, r.y, { a: flash * 0.8 }, () => pen.box(r, Math.min(pen.look.radius, 26), "#FFFFFF"));
  }
  stamps(pen, scene, layout, area, (item) => (item.near ? all.find((x) => x.item === item)!.pose.r : trays.get(item)!.r));
  if (past) stamps(pen, before, old!, area, (item) => (item.near ? placeIn(old!, end, item) : old!.trays.get(item)), past);
}
