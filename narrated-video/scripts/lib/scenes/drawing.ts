// A drawing whose parts move by the words of the narration: they come, draw themselves, travel, fill up and light up, and the camera goes to
// whatever the voice speaks of. What a part looks like is up to whoever draws it; everything about time is done here.
import { type Picture, brightness, createSurface, mix } from "../canvas.ts";
import { type Aim, type Stop, TRAVEL, aimAt, freeOf, held, thrown } from "../camera.ts";
import { Clock, inOutCubic, inOutSine, linear, outBack } from "../clock.ts";
import { comesAt, tracksOf } from "../drawing.ts";
import { takeIcon } from "../loose.ts";
import { type Material, materialOf } from "../materials.ts";
import type { Own } from "../own.ts";
import { Pen, type Point } from "../pen.ts";
import type { Look } from "../styles.ts";
import { type Drawing, type Matrix, type Part, STILL, type Step, type Style, along, boxOf, flat, longOf, nearestOn, onto, times } from "../svg.ts";
import type { Act, Item, Rect, Scene } from "../types.ts";
import { type View, heads, heading } from "./common.ts";
import { titlePlate } from "./stage.ts";

/** How long a part stays lit when the voice names it. */
const LIT = 1.7;
/** The share of the drawing from which on a part is the place itself, and not something in it. */
const VAST = 0.5;

const known = new Map<string, string>();
/** A colour by its name in the look, with "-light", "-dark" and "-soft" behind it, or any that a browser knows. */
export function tone(name: string, look: Look): string {
  const [, base, shade] = /^(.*?)(?:-(light|dark|soft))?$/.exec(name.trim())!;
  const own: Record<string, string> = { ink: look.ink, sub: look.sub, card: look.card, line: look.line, hi: look.hi, "hi-ink": look.hiInk, mark: look.mark, alt: look.alt, good: look.good, bad: look.bad, bg: look.bg[0], paper: look.bg[0], accent: look.hi };
  const color = Object.hasOwn(own, base) ? own[base] : css(base);
  return !shade ? (Object.hasOwn(own, base) ? color : css(name)) : shade === "soft" ? mix(look.bg[0], color, 0.28) : mix(color, shade === "light" ? "#FFFFFF" : "#000000", shade === "light" ? 0.32 : 0.28);
}
/** Any colour of CSS as "#rrggbb", or with its share if it has one. */
function css(name: string): string {
  let color = known.get(name);
  if (color === undefined) {
    const g = createSurface(1, 1).getContext("2d");
    const read = (first: string) => {
      g.fillStyle = first;
      g.fillStyle = name;
      return String(g.fillStyle);
    };
    const [a, b] = [read("#010203"), read("#030201")];
    known.set(name, (color = a === b ? a : ""));
  }
  return color;
}

const familyOf = ({ family }: Style, look: Look) => (/mono|courier|consol/i.test(family) ? "JetBrains Mono" : /^(?:head|title|heading)$/i.test(family) ? look.head : /serif|georgia|times|fraunces/i.test(family) && !/sans/i.test(family) ? "Fraunces" : look.body);
const measure = (pen: Pen) => (text: string, style: Style) => {
  const [icon, rest] = takeIcon(text);
  return (icon ? style.size * (rest ? 1.25 : 1) : 0) + (rest ? pen.width(rest, { size: style.size, weight: style.weight, family: familyOf(style, pen.look) }) : 0);
};

/** What is known about a drawing before anything moves. */
interface Plan {
  /** Where each part with a name is, in units of the drawing, and what leads from its own units to those. */
  boxes: Map<string, Rect>;
  worlds: Map<string, Matrix>;
  /** The same, as what is around it has it. */
  outer: Map<string, Matrix>;
  /** The same for every part, as those around it see it: what it turns and grows around. */
  own: Map<Part, Rect>;
  /** How long all lines of a part are, for drawing them one after the other. */
  long: Map<Part, number>;
}
const plans = new WeakMap<Drawing, Plan>();
function planOf(pen: Pen, drawing: Drawing): Plan {
  const found = plans.get(drawing);
  if (found) return found;
  const plan: Plan = { boxes: new Map(), worlds: new Map(), outer: new Map(), own: new Map(), long: new Map() };
  const wide = measure(pen);
  const walk = (part: Part, world: Matrix): number => {
    const own = boxOf(part, wide);
    if (own) plan.own.set(part, own);
    if (part.id) {
      const box = boxOf(part, wide, world);
      if (box) plan.boxes.set(part.id, box);
      plan.worlds.set(part.id, times(world, part.at));
      plan.outer.set(part.id, world);
    }
    const inner = times(world, part.at);
    const long = part.kind === "shape" ? flat(part.steps, inner).reduce((sum, points) => sum + longOf(points), 0) : part.kind === "group" ? 0 : (own?.w ?? 0) * 1.5;
    const all = long + part.parts.reduce((sum, one) => sum + walk(one, inner), 0);
    plan.long.set(part, all);
    return all;
  };
  walk(drawing.root, STILL);
  plans.set(drawing, plan);
  return plan;
}

/** How a part is at a moment, apart from how it was drawn. Distances are in units of the drawing. */
interface Pose { dx: number; dy: number; turn: number; k: number; a: number; drawn: number; level: number; glow: number; color?: string; tinted: number; flows: { t: number; until: number; back: boolean }[] }

const between = (a: number, b: number, p: number) => a + (b - a) * p;
const middle = ({ x, y, w, h }: Rect): Point => [x + w / 2, y + h / 2];
/** How long somebody is on the way. */
const takes = (far: number, view: Rect) => Math.max(0.55, Math.min(1.7, 0.45 + (far / view.w) * 2));
/** How long a part takes to draw itself. */
export const draws = (long: number, view: Rect): number => Math.max(0.6, Math.min(2.4, 0.5 + long / view.w / 1.6));

/** Whether anything in a part has an outline of its own. */
const shaped = (part: Part): boolean => part.kind === "shape" || part.parts.some(shaped);

class Scenery {
  pen: Pen;
  scene: Pick<Scene, "drawing" | "items">;
  drawing: Drawing;
  plan: Plan;
  items: Map<string, Item>;
  private poses = new Map<string, Pose>();

  constructor(pen: Pen, scene: Pick<Scene, "drawing" | "items">) {
    [this.pen, this.scene, this.drawing] = [pen, scene, scene.drawing!];
    this.plan = planOf(pen, this.drawing);
    this.items = new Map(scene.items.map((item) => [item.target!, item]));
  }

  /** The way of something along the lines of a part. */
  track(id: string): Point[] {
    const world = this.plan.worlds.get(id)!;
    const part = this.drawing.named.get(id)!;
    const lines = tracksOf(part).flatMap((one) => flat(one.steps, one === part ? world : times(world, one.at)));
    return lines.reduce((a, b) => (longOf(b) > longOf(a) ? b : a), lines[0]);
  }

  /** The lines of a part that is nothing but lines, such as a pipe: its middle may well be empty. */
  thread(id: string): Point[][] | undefined {
    const world = this.plan.worlds.get(id)!;
    const part = this.drawing.named.get(id)!;
    const filled = (one: Part): boolean => (one.kind === "shape" ? !/^(?:none|transparent)$/.test(one.style.fill) : one.kind !== "group" || one.parts.some(filled));
    return filled(part) ? undefined : tracksOf(part).flatMap((one) => flat(one.steps, one === part ? world : times(world, one.at)));
  }

  /** Where the middle of a part is at a moment. */
  spot(id: string, t: number, depth = 0): Point {
    const box = this.plan.boxes.get(id);
    if (!box) return middle(this.drawing.view);
    const item = this.items.get(id);
    let now = middle(box);
    for (const act of item?.acts ?? []) if (act.t < t) now = this.moved(now, act, 1, depth);
    return now;
  }

  /** How long an act takes that moves something. */
  private lasts(act: Act, from: Point, depth: number): number {
    if (act.long) return act.long;
    if (act.verb === "along") return Math.max(0.9, Math.min(4, (longOf(this.track(act.arg.split("|")[0])) / this.drawing.view.w) * 3.4));
    const to = this.moved(from, act, 1, depth);
    return takes(Math.hypot(to[0] - from[0], to[1] - from[1]), this.drawing.view);
  }

  private moved(from: Point, act: Act, p: number, depth: number): Point {
    if (act.verb === "along") {
      const track = this.track(act.arg.split("|")[0]);
      const { at } = along(track, act.arg.endsWith("|back") ? 1 - p : p);
      // whoever does not stand at its beginning goes there first
      const on = Math.min(1, p / 0.18);
      return [between(from[0], at[0], on), between(from[1], at[1], on)];
    }
    if (act.verb !== "to" && act.verb !== "by") return from;
    const [, x, y] = /^(-?[\d.]+),(-?[\d.]+)$/.exec(act.arg) ?? [];
    const to: Point = x === undefined ? (depth < 4 ? this.spot(act.arg, act.t, depth + 1) : from) : act.verb === "by" ? [from[0] + +x, from[1] + +y] : [+x, +y];
    return [between(from[0], to[0], p), between(from[1], to[1], p)];
  }

  pose(part: Part): Pose | undefined {
    const { pen } = this;
    const item = this.items.get(part.id);
    if (!item || !part.id) return undefined;
    const known = this.poses.get(part.id);
    if (known) return known;
    const box = this.plan.boxes.get(part.id);
    const now: Pose = { dx: 0, dy: 0, turn: 0, k: 1, a: 1, drawn: 1, level: part.level, glow: 0, tinted: 0, flows: [] };
    this.poses.set(part.id, now);
    if (!box) return now;
    const start = middle(box);
    let at = start;
    const comes = comesAt(item);
    if (comes !== undefined && !pen.past(comes)) now.a = 0;
    const last = (verbs: RegExp, since: number) => item.acts.find(({ verb, t }) => verbs.test(verb) && t > since)?.t ?? Infinity;
    for (const [i, act] of item.acts.entries()) {
      const { verb, arg, t, long } = act;
      if (!pen.past(t)) break;
      const p = pen.p(t, long ?? 0.5);
      if (verb === "show") {
        // what is there already need not come
        if (item.acts.slice(0, i).some((x) => x.verb === "show" || x.verb === "draw") && now.a > 0.99) continue;
        if (long) {
          now.a = pen.p(t, long, linear);
          continue;
        }
        const how = pen.enter(t);
        [now.a, now.k, now.dy] = [how.a, now.k * how.k, now.dy + (how.dy * this.drawing.view.w) / 1920];
      } else if (verb === "hide") now.a *= 1 - pen.p(t, long ?? 0.35);
      else if (verb === "draw") [now.a, now.drawn] = [1, pen.p(t, long ?? draws(this.plan.long.get(part) ?? 0, this.drawing.view), linear)];
      else if (/^(?:to|by|along)$/.test(verb)) at = this.moved(at, act, pen.p(t, this.lasts(act, at, 0), verb === "along" ? inOutSine : inOutCubic), 0);
      else if (verb === "turn") now.turn += Number(arg) * pen.p(t, long ?? Math.max(0.5, Math.min(1.6, Math.abs(Number(arg)) / 150)), inOutCubic);
      else if (verb === "spin") {
        const until = last(/^(?:stop|spin)$/, t);
        // it gets going, and runs down
        const run = Math.min(pen.clock.t, until) - t;
        const slow = until < Infinity ? Math.min(1, Math.max(0, pen.clock.t - until)) : 0;
        if (pen.clock.t < until + 1) pen.clock.live();
        now.turn += 300 * (run < 0.8 ? (run * run) / 1.6 : run - 0.4) + 300 * Math.min(1, run / 0.8) * (slow - (slow * slow) / 2);
      } else if (verb === "flow") now.flows.push({ t, until: last(/^(?:stop|flow)$/, t), back: arg === "back" });
      else if (verb === "level") now.level = between(now.level, Number(arg), pen.p(t, long ?? 1.1, inOutCubic));
      else if (verb === "color") [now.color, now.tinted] = [arg, p];
      else if (verb === "becomes") now.a *= 1 - pen.p(t, long ?? 0.4, linear);
      else if (verb === "comes") now.a = between(now.a, 1, pen.p(t + 0.1, long ?? 0.35, linear));
      else if (verb === "glow") now.glow = Math.max(now.glow, p * (1 - pen.p(arg ? t + LIT : last(/^(?:stop|dim)$/, t), 0.5)));
      else if (verb === "dim") now.a *= 1 - 0.72 * p * (1 - pen.p(last(/^(?:show|glow)$/, t), 0.4));
      else if (verb === "pulse") now.k *= 1 + 0.16 * Math.sin(Math.PI * pen.p(t, 0.55, linear));
      else if (verb === "shake") now.dx += Math.sin(pen.p(t, 0.6, linear) * Math.PI * 7) * 12 * (1 - pen.p(t, 0.6, linear)) * (this.drawing.view.w / 1920);
      else if (verb === "hop") now.dy -= Math.sin(Math.PI * pen.p(t, 0.5, linear)) * Math.min(box.h * 0.5, this.drawing.view.h * 0.09);
      else if (verb === "grow" || verb === "shrink") now.k *= 1 + ((Number(arg) || (verb === "grow" ? 1.4 : 0.6)) - 1) * pen.p(t, long ?? 0.5, long ? inOutCubic : outBack);
    }
    [now.dx, now.dy] = [now.dx + at[0] - start[0], now.dy + at[1] - start[1]];
    // what the voice speaks of lights up, whether or not anything happens to it. The edge of what fills the picture says nothing
    const share = (box.w * box.h) / (this.drawing.view.w * this.drawing.view.h);
    if (Number.isFinite(item.heard) && now.a > 0.5 && share < VAST) {
      const t = Math.max(item.heard - 0.1, item.cue);
      now.glow = Math.max(now.glow, pen.p(t, 0.25) * (1 - pen.p(t + LIT, 0.5)));
      if (share < 0.12 && pen.motion !== "calm") now.k *= 1 + 0.05 * Math.sin(Math.PI * pen.p(t, 0.5, linear));
    }
    return now;
  }

  /** Any colour as "#rrggbb", or on its way to another one. */
  private mixed(tint?: { color: string; share: number }): (color: string) => string {
    const { look } = this.pen;
    return (color) => {
      const own = tone(color, look) || look.ink;
      return tint && /^#[\da-f]{6}$/i.test(own) ? mix(own, tone(tint.color, look) || own, tint.share) : own;
    };
  }

  /** The colours of a material, all of them lighter, darker or on their way to another one. */
  private toned(shade?: "light" | "dark" | "soft", tint?: { color: string; share: number }): (color: string, alpha?: number) => string {
    const { look } = this.pen;
    const mixed = this.mixed(tint);
    return (color, alpha = 1) => {
      const own = mixed(!shade ? color : shade === "soft" ? mix(look.bg[0], color, 0.4) : mix(color, shade === "light" ? "#FFFFFF" : "#000000", shade === "light" ? 0.32 : 0.28));
      return alpha < 1 ? `${own}${Math.round(alpha * 255).toString(16).padStart(2, "0")}` : own;
    };
  }

  /** What can be seen on a part, and the light on its surface, which is at `top`. None of it is a line of the drawing. */
  private grain({ material, shade }: { material: Material; shade?: "light" | "dark" | "soft" }, part: Part, box: Rect, tint?: { color: string; share: number }, top = box.y): void {
    if (!material.grain && !material.surface) return;
    const { pen } = this;
    const { g } = pen;
    const layer = pen.layer;
    pen.layer = "scenery";
    g.save();
    this.trace(part.steps);
    g.clip(part.style.evenodd ? "evenodd" : "nonzero");
    const [unit, own] = [this.drawing.view.w / 1920, this.toned(shade, tint)];
    material.grain?.(g, box, unit, own);
    if (material.surface) {
      const [high, color, alpha] = material.surface;
      g.fillStyle = own(color, alpha);
      g.fillRect(box.x, Math.max(box.y, top), box.w, high * unit);
    }
    g.restore();
    pen.layer = layer;
  }

  /** The colour of a line or a surface. `box` is what a gradient spreads over. */
  private color(name: string, box: Rect | undefined, tint?: { color: string; share: number }): string | CanvasGradient | undefined {
    const { g, look } = this.pen;
    if (name === "none" || name === "transparent") return undefined;
    const [, called] = /^url\(\s*['"]?#([^)'"]+)/.exec(name) ?? [];
    const mixed = this.mixed(tint);
    const made = materialOf(name);
    if (made) {
      const own = this.toned(made.shade, tint);
      const { lit, shades, plain } = made.material;
      if (!box) return own(plain);
      const flat = lit === "slant" || (lit === "rod" && Math.max(box.w, box.h) < Math.min(box.w, box.h) * 2.2);
      const fill = g.createLinearGradient(box.x, box.y, flat || (lit === "rod" && box.h > box.w) ? box.x + box.w : box.x, flat || lit !== "rod" || box.w >= box.h ? box.y + box.h : box.y);
      for (const [at, color, alpha] of shades) fill.addColorStop(at, own(color, alpha));
      return fill;
    }
    if (!called) return mixed(name);
    const found = this.drawing.gradients.get(called);
    if (!found || !box) return look.ink;
    const at = ([x, y]: Point): Point => (found.share ? [box.x + box.w * x, box.y + box.h * y] : [x, y]);
    const [from, to] = [at(found.from), at(found.to)];
    const r = found.share ? found.r * Math.max(box.w, box.h) : found.r;
    const fill = found.round ? g.createRadialGradient(...from, 0, ...to, r) : g.createLinearGradient(...from, ...to);
    for (const { at, color, alpha } of found.stops) {
      const own = mixed(color);
      fill.addColorStop(at, alpha < 1 && /^#[\da-f]{6}$/i.test(own) ? `${own}${Math.round(alpha * 255).toString(16).padStart(2, "0")}` : own);
    }
    return fill;
  }

  /** The lines of a tube, one on the other: dark at its edges, with light along it. Anything thinner is one line. */
  private tube(name: string, width: number, color: string | CanvasGradient, tint?: { color: string; share: number }): [share: number, color: string | CanvasGradient, up: number][] {
    const made = materialOf(name);
    if (!made) return [[1, color, 0]];
    const { plain, shades, lit } = made.material;
    const own = this.toned(made.shade, tint);
    if (width < 12 * (this.drawing.view.w / 1920)) return [[1, own(plain), 0]];
    return [[1, own(shades.at(lit === "rod" ? 0 : -1)![1]), 0], [0.72, own(plain), 0.04], [0.26, own(shades[lit === "rod" ? 1 : 0][1]), 0.14]];
  }

  private trace(steps: Step[]): void {
    this.pen.g.beginPath();
    this.trail(steps);
  }
  /** The same, to what is there already. */
  private trail(steps: Step[]): void {
    const { g } = this.pen;
    for (const step of steps) {
      if (step[0] === "M") g.moveTo(step[1], step[2]);
      else if (step[0] === "L") g.lineTo(step[1], step[2]);
      else if (step[0] === "Z") g.closePath();
      else g.bezierCurveTo(step[1], step[2], step[3], step[4], step[5], step[6]);
    }
  }

  /** A line up to a share of its length, piece after piece. */
  private partly(lines: Point[][], p: number, from = 0): Point[][] {
    const all = lines.reduce((sum, points) => sum + longOf(points), 0);
    let [skip, left] = [all * from, all * p];
    const kept: Point[][] = [];
    for (const points of lines) {
      const now: Point[] = [];
      for (const [i, [x, y]] of points.entries()) {
        if (!i) continue;
        const [a, b] = points[i - 1];
        const long = Math.hypot(x - a, y - b);
        const [s, e] = [Math.max(0, Math.min(1, skip / (long || 1))), Math.max(0, Math.min(1, left / (long || 1)))];
        if (e > s) {
          if (!now.length) now.push([a + (x - a) * s, b + (y - b) * s]);
          now.push([a + (x - a) * e, b + (y - b) * e]);
        }
        [skip, left] = [skip - long, left - long];
      }
      if (now.length) kept.push(now);
    }
    return kept;
  }

  private stroke(lines: Point[][]): void {
    const { g } = this.pen;
    g.beginPath();
    for (const points of lines) points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  }

  /** Draws a part with all that is in it. `drawn`: how far its lines have come, if it draws itself. */
  part(part: Part, state: { drawn: number; tint?: { color: string; share: number }; flows: Pose["flows"]; /** Where what fills it ends just now, as what is around it has it. */ top?: number }): void {
    if (part.hidden) return;
    const { pen } = this;
    const { g } = pen;
    const pose = this.pose(part);
    const a = part.alpha * (pose?.a ?? 1);
    if (a <= 0.004) return;
    const own = this.plan.own.get(part);
    const tint = pose?.tinted ? { color: pose.color!, share: pose.tinted } : state.tint;
    const flows = pose?.flows.length ? pose.flows : state.flows;
    const drawn = Math.min(state.drawn, pose?.drawn ?? 1);
    const level = own && pose && pose.level < 0.999 ? own.y + own.h * (1 - pose.level) : state.top;
    const upright = !part.at[1] && !part.at[2];
    const top = level === undefined || !upright ? undefined : (level - part.at[5]) / part.at[3];
    pen.put(0, 0, { a }, () => {
      if (pose && own) {
        // it goes where it goes in the drawing, whatever turns and scales what is around it
        const { a, b, c, d } = g.getTransform();
        const base = this.base;
        const [ia, ib, ic, id] = [a / base, b / base, c / base, d / base];
        const area = ia * id - ib * ic || 1;
        const [dx, dy] = [(id * pose.dx - ic * pose.dy) / area, (-ib * pose.dx + ia * pose.dy) / area];
        const [x, y] = part.hub ? onto(part.at, part.hub) : middle(own);
        g.translate(x + dx, y + dy);
        if (pose.turn) g.rotate((pose.turn * Math.PI) / 180);
        if (pose.k !== 1) g.scale(pose.k, pose.k);
        g.translate(-x, -y);
        if (pose.level < 0.999) {
          g.beginPath();
          g.rect(own.x - 1, own.y + own.h * (1 - pose.level), own.w + 2, own.h * pose.level + 1);
          g.clip();
        }
        if (part.shadow && pose.level >= 0.999) this.shade(part, drawn, pose.turn);
        if (pose.glow > 0.01) this.halo(part, pose.glow);
      } else if (part.shadow) this.shade(part, drawn);
      g.transform(...part.at);
      if (part.clip?.length) {
        g.beginPath();
        for (const inner of part.clip) for (const points of flat(inner.steps, inner.at)) points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.clip();
      }
      if (part.light) this.shine(part, own);
      if (part.kind === "shape") this.shape(part, drawn, tint, flows, top);
      else if (part.kind === "text") this.words(part, drawn, tint);
      else if (part.kind === "image") {
        const picture = this.pictures.get(part.file!);
        const { x, y, w } = part.box!;
        if (picture) pen.put(0, 0, { a: drawn }, () => g.drawImage(picture, x, y, w, part.box!.h || (w * Number(picture.height)) / Number(picture.width)));
      } else {
        // one after the other, as a hand would do it
        const all = this.plan.long.get(part) || 1;
        let before = 0;
        for (const inner of part.parts) {
          const long = this.plan.long.get(inner) ?? 0;
          const share = drawn >= 1 ? 1 : Math.max(0, Math.min(1, (drawn * all * 1.12 - before) / Math.max(long, all * 0.04)));
          before += long;
          if (share > 0) this.part(inner, { drawn: share, tint, flows, top });
        }
      }
    });
  }

  /** Pixels for a unit of the drawing, at rest. */
  base = 1;
  pictures: View["pictures"] = new Map();

  private shape(part: Part, drawn: number, tint: { color: string; share: number } | undefined, flows: Pose["flows"], top?: number): void {
    const { pen } = this;
    const { g } = pen;
    const { style, steps, heads } = part;
    const box = boxOf({ ...part, at: STILL, clip: undefined, style: { ...style, stroke: "none" } }, () => 0);
    const [fill, line] = [this.color(style.fill, box, tint), this.color(style.stroke, box, tint)];
    [g.lineCap, g.lineJoin] = [style.cap, style.join];
    const faint = (share: number, draw: () => void) => (share > 0.004 ? pen.put(0, 0, { a: Math.min(1, share) }, draw) : undefined);
    const solid = materialOf(style.fill);
    if (fill) faint(style.filled * (drawn >= 1 ? 1 : line ? Math.max(0, drawn - 0.55) / 0.45 : drawn), () => {
      this.trace(steps);
      g.fillStyle = fill;
      g.fill(style.evenodd ? "evenodd" : "nonzero");
      if (solid && box) this.grain(solid, part, box, tint, top);
    });
    if (line && style.width > 0) faint(style.stroked, () => {
      const lines = drawn >= 1 && !heads.some(Boolean) ? undefined : this.partly(flat(steps), drawn);
      const ends: [Point[], boolean][] = [[lines?.[0]?.slice(0, 14).reverse() ?? [], heads[0]], [lines?.at(-1)?.slice(-14) ?? [], heads[1]]];
      const back = ends.map(([, has]) => (has ? style.width * 1.6 : 0));
      const long = lines?.reduce((sum, points) => sum + longOf(points), 0) || 1;
      const tube = this.tube(style.stroke, style.width, line, tint);
      const { layer } = pen;
      for (const [i, [share, color, up]] of tube.entries()) {
        // the light on it is no line of its own
        if (i) pen.layer = "scenery";
        g.strokeStyle = color;
        g.lineWidth = style.width * share;
        g.setLineDash(style.dash);
        g.save();
        g.translate(-style.width * up * 0.7, -style.width * up);
        if (!lines) {
          this.trace(steps);
          g.stroke();
        } else this.stroke(back.some(Boolean) ? this.partly(lines, Math.max(0.02, 1 - back[1] / long), Math.min(0.9, back[0] / long)) : lines);
        g.restore();
      }
      pen.layer = layer;
      g.setLineDash([]);
      const plain = tube[Math.min(1, tube.length - 1)][1];
      for (const [points, has] of ends) if (has && points.length > 1) this.head(points, style.width, plain);
      for (const { t, until, back } of flows) this.flow(drawn >= 1 ? flat(steps) : this.partly(flat(steps), drawn), style.width, plain, t, until, back);
    });
  }

  /** The head of an arrow at the last of some points. */
  private head(points: Point[], width: number, color: string | CanvasGradient): void {
    const { g } = this.pen;
    const [x, y] = points.at(-1)!;
    const long = width * 3.4 + 6 * (this.drawing.view.w / 1920);
    const from = points.findLast(([a, b]) => Math.hypot(x - a, y - b) > long * 0.6) ?? points[0];
    const way = Math.atan2(y - from[1], x - from[0]);
    const at = (back: number, side: number): Point => [x - Math.cos(way) * back - Math.sin(way) * side, y - Math.sin(way) * back + Math.cos(way) * side];
    g.beginPath();
    for (const point of [at(0, 0), at(long, long * 0.52), at(long * 0.74, 0), at(long, -long * 0.52)]) g.lineTo(...point);
    g.closePath();
    g.fillStyle = color;
    g.fill();
  }

  /** Something that runs along a line: drops in a wide one, dashes over a thin one. */
  private flow(lines: Point[][], width: number, color: string | CanvasGradient, t: number, until: number, back: boolean): void {
    const { pen } = this;
    const { g, look } = pen;
    const a = pen.p(t, 0.4) * (1 - pen.p(until, 0.5));
    if (a <= 0) return;
    if (pen.clock.t < until + 0.5) pen.clock.live();
    const unit = this.drawing.view.w / 1920;
    const wide = width > 13 * unit;
    const gap = wide ? Math.max(width * 1.7, 40 * unit) : 40 * unit;
    const light = typeof color === "string" && /^#[\da-f]{6}$/i.test(color) ? mix(color, brightness(color) > 0.45 ? look.ink : "#FFFFFF", 0.72) : "#FFFFFF";
    pen.put(0, 0, { a }, () => {
      g.strokeStyle = light;
      g.lineWidth = wide ? width * 0.46 : width * 1.05;
      g.lineCap = "round";
      g.setLineDash(wide ? [width * 0.5, gap] : [12 * unit, gap - 12 * unit]);
      g.lineDashOffset = (back ? 1 : -1) * ((pen.clock.t - t) * 190 * unit);
      this.stroke(lines);
      g.setLineDash([]);
      g.lineDashOffset = 0;
    });
  }

  /** `edge`: only the light around the letters, this wide, and behind an emoji. */
  private words(part: Part, drawn: number, tint?: { color: string; share: number }, edge = 0): void {
    const { pen } = this;
    const { style } = part;
    const wide = measure(pen);
    const color = this.color(style.fill || "ink", undefined, tint);
    if (!color) return;
    pen.put(0, 0, { a: Math.min(1, drawn * 1.5) * style.filled }, () => {
      for (const { text, x, y } of part.lines) {
        const [icon, rest] = takeIcon(text);
        const w = wide(text, style);
        const left = style.anchor === "left" ? x : style.anchor === "center" ? x - w / 2 : x - w;
        const line = y - style.size * 0.35;
        if (edge) {
          if (icon) this.aura(left + style.size / 2, rest ? line : y - style.size * 0.38, style.size * 0.86);
          if (rest) pen.text(rest, left + (icon ? style.size * 1.25 : 0), line, { size: style.size, weight: style.weight, family: familyOf(style, pen.look), color: pen.look.mark, edge: Math.min(edge, style.size * 0.2) });
          continue;
        }
        if (icon) pen.icon(icon, left + style.size / 2, rest ? line : y - style.size * 0.38, style.size * (rest ? 1.1 : 1));
        if (rest) pen.text(rest, left + (icon ? style.size * 1.25 : 0), line, { size: style.size, weight: style.weight, family: familyOf(style, pen.look), color: String(color) });
      }
    });
  }

  /** The shadow of a part on what is behind it: five faint outlines pass for a blur at a hundredth of its cost. What has no outline, an emoji,
   *  has one on the ground. `turn`: how it is turned just now, for a shadow falls down all the same. */
  private shade(part: Part, drawn: number, turn = 0): void {
    const { pen } = this;
    const { g } = pen;
    const layer = pen.layer;
    pen.layer = "scenery";
    const far = part.shadow;
    const way = (turn * Math.PI) / 180;
    let wide = 0;
    /** The ground below an emoji. */
    const stand = (one: Part) => {
      if (one.hidden || (one !== part && this.items.has(one.id) && this.pose(one)?.a === 0)) return;
      g.save();
      g.transform(...one.at);
      const { anchor, size } = one.style;
      for (const { text, x, y } of one.lines) if (takeIcon(text)[0]) for (let i = 1; i <= 3; i++) {
        g.beginPath();
        g.ellipse(anchor === "left" ? x + size / 2 : anchor === "center" ? x : x - size / 2, y + size * 0.05, size * (0.26 + 0.07 * i), size * (0.035 + 0.02 * i), 0, 0, Math.PI * 2);
        g.fillStyle = `rgba(0,0,0,${0.1 * drawn})`;
        g.fill();
      }
      one.parts.forEach(stand);
      g.restore();
    };
    /** All of it is one outline, so that nothing is darker where two shapes lie on each other. */
    const add = (one: Part) => {
      if (one.hidden || (one !== part && this.items.has(one.id) && this.pose(one)?.a === 0)) return;
      g.save();
      g.transform(...one.at);
      if (one.kind === "shape" && one.style.fill !== "none") this.trail(one.steps);
      else if (one.kind === "shape" && one.style.stroke !== "none") {
        wide = Math.max(wide, one.style.width);
        this.trail(one.steps);
      }
      one.parts.forEach(add);
      g.restore();
    };
    if (!shaped(part)) {
      stand(part);
      pen.layer = layer;
      return;
    }
    g.save();
    g.beginPath();
    g.translate(Math.sin(way) * far * 0.6, Math.cos(way) * far * 0.6);
    add(part);
    [g.lineJoin, g.lineCap, g.strokeStyle, g.fillStyle] = ["round", "round", "rgba(0,0,0,0.05)", "rgba(0,0,0,0.05)"];
    pen.put(0, 0, { a: drawn }, () => {
      for (let i = 1; i <= 5; i++) {
        g.lineWidth = wide + far * 0.32 * i;
        g.stroke();
        if (!wide) g.fill();
      }
    });
    g.restore();
    pen.layer = layer;
  }

  /** Light behind something without an edge of its own. */
  private aura(x: number, y: number, r: number): void {
    const { g, look } = this.pen;
    const fill = g.createRadialGradient(x, y, r * 0.35, x, y, r);
    for (const [at, share] of [[0, 0.8], [0.6, 0.45], [1, 0]] as const) fill.addColorStop(at, `${look.mark}${Math.round(share * 255).toString(16).padStart(2, "0")}`);
    g.fillStyle = fill;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }

  /** An edge of light around all of a part. It is no line of the drawing, and runs through nothing. */
  private halo(part: Part, glow: number): void {
    const { pen } = this;
    const { g, look } = pen;
    const layer = pen.layer;
    pen.layer = "scenery";
    const wide = 9 * (this.drawing.view.w / 1920);
    const edged = shaped(part);
    pen.put(0, 0, { a: glow }, () => {
      for (const [more, a] of [[wide * 2.1, 0.22], [wide, 0.9]] as const) pen.put(0, 0, { a }, () => {
        const walk = (one: Part) => {
          if (one.hidden || (one !== part && this.items.has(one.id) && this.pose(one)?.a === 0)) return;
          g.save();
          g.transform(...one.at);
          [g.lineCap, g.lineJoin] = ["round", "round"];
          g.strokeStyle = look.mark;
          const { a, b } = g.getTransform();
          const own = Math.hypot(a, b) / this.base || 1;
          if (one.kind === "shape" && (one.style.fill !== "none" || one.style.stroke !== "none")) {
            g.lineWidth = (one.style.stroke === "none" ? 0 : one.style.width) + (more * 2) / own;
            this.trace(one.steps);
            g.stroke();
          } else if (one.kind === "text" && !edged) pen.put(0, 0, { a: more > wide ? 1 : 0.4 }, () => this.words(one, 1, undefined, (more * 1.4) / own));
          else if (one.kind === "image" && !edged) {
            const box = boxOf({ ...one, at: STILL }, measure(pen));
            g.lineWidth = (more * 2) / own;
            g.beginPath();
            if (box) g.roundRect(box.x - wide, box.y - wide, box.w + wide * 2, box.h + wide * 2, Math.min(box.w, box.h) * 0.2);
            g.stroke();
          }
          one.parts.forEach(walk);
          g.restore();
        };
        walk(part);
      });
    });
    pen.layer = layer;
  }

  /** Light that a part gives off. */
  private shine(part: Part, own?: Rect): void {
    if (!own) return;
    const { pen } = this;
    const { g, look } = pen;
    const [x, y] = middle(boxOf({ ...part, at: STILL }, measure(pen)) ?? own);
    const far = part.light;
    const lit = this.color(part.style.fill || "hi", undefined) ?? look.hi;
    const color = typeof lit === "string" && /^#[\da-f]{6}$/i.test(lit) ? lit : look.hi;
    const fill = g.createRadialGradient(x, y, 0, x, y, far);
    for (const [at, share] of [[0, 0.75], [0.35, 0.3], [1, 0]] as const) fill.addColorStop(at, `${mix(color, "#FFFFFF", 0.3)}${Math.round(share * 255).toString(16).padStart(2, "0")}`);
    g.save();
    g.globalCompositeOperation = brightness(look.bg[0]) < 0.3 ? "lighter" : "source-over";
    g.fillStyle = fill;
    g.fillRect(x - far, y - far, far * 2, far * 2);
    g.restore();
  }
}

/** A part of a drawing by itself, on a square of `px` pixels: a picture for a list, or somebody on a stage. */
export function portrait({ drawing, part }: Own, look: Look, px: number, pictures: View["pictures"]): Picture {
  const surface = createSurface(px, px);
  const pen = new Pen(surface.getContext("2d"), new Clock(), look, px, px, "calm");
  const scenery = new Scenery(pen, { drawing, items: [] });
  const { plan } = scenery;
  const box = (part.id && plan.boxes.get(part.id)) || drawing.view;
  const { g, W } = pen;
  const k = (W * (part.id ? 0.94 : 1)) / Math.max(box.w, box.h, 1e-6);
  const [x, y] = middle(box);
  pen.begin();
  g.translate(W / 2 - x * k, W / 2 - y * k);
  g.scale(k, k);
  scenery.base = k * pen.S;
  scenery.pictures = pictures;
  g.transform(...(plan.outer.get(part.id) ?? STILL));
  scenery.part(part, { drawn: 1, flows: [] });
  return surface as unknown as Picture;
}

/** Where everything is while nothing is looked at closely: a drawing with the shape of the picture fills it, any other stands below the title. */
function whole(pen: Pen, view: Rect, area: Rect): { aim: Aim; full: boolean } {
  const full = Math.abs(view.w / view.h / (pen.W / pen.H) - 1) < 0.04;
  const to = full ? { x: 0, y: 0, w: pen.W, h: pen.H } : area;
  return { full, aim: { c: middle(view), s: middle(to), k: full ? Math.max(pen.W / view.w, pen.H / view.h) : Math.min(to.w / view.w, to.h / view.h) } };
}

/** Where the camera rests, one place after the other, and since when. */
function stops(pen: Pen, scene: Scene, scenery: Scenery, rest: { aim: Aim; full: boolean }): Stop[] {
  const free = freeOf(pen);
  return [{ t: -Infinity, aim: rest.aim, near: false }, ...scene.camera.map(({ item, t, also = [], how }) => {
    const all = (item ? [item, ...also] : []).flatMap(({ target }) => scenery.plan.boxes.get(target!) ?? []);
    if (!all.length) return { t, aim: rest.aim, near: false, how };
    const [x, y] = [Math.min(...all.map((r) => r.x)), Math.min(...all.map((r) => r.y))];
    const box = { x, y, w: Math.max(...all.map((r) => r.x + r.w)) - x, h: Math.max(...all.map((r) => r.y + r.h)) - y };
    const k = Math.max(rest.aim.k * 1.15, Math.min(rest.aim.k * 6, (free.w * 0.5) / box.w, (free.h * 0.52) / box.h));
    // one that is on its way is met there
    const aim = { c: also.length ? middle(box) : scenery.spot(item!.target!, t + 0.01), s: middle(free), k };
    return { t, aim: rest.full ? held(aim, pen, scenery.drawing.view) : aim, near: true, how };
  })];
}

type Spot = { at: Point; side: string };
const shared = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** Beside which part of the picture the name of a part stands: where it hides the least, and near. On the side that the script wants if there is
 *  room for it, for whoever wrote that has not seen the picture. */
function placeLabel(size: { w: number; h: number }, box: Rect, free: Rect, others: Rect[], taken: Rect[], side: string): Spot {
  const [x, y] = middle(box);
  const { w, h } = size;
  const spots: (Spot & { cost: number; out: number })[] = [];
  for (const gap of [34, 80, 150, 230]) for (const [name, dx, dy] of [["above", 0, -1], ["right", 1, 0], ["left", -1, 0], ["below", 0, 1], ["above", 0.7, -1], ["above", -0.7, -1], ["below", 0.7, 1], ["below", -0.7, 1]] as const) {
    const at: Point = [x + dx * (dy ? w * 0.55 + gap * 0.6 : box.w / 2 + gap + w / 2), y + dy * (box.h / 2 + gap + h / 2)];
    const r = { x: at[0] - w / 2, y: at[1] - h / 2, w, h };
    const out = Math.max(0, free.x - r.x) + Math.max(0, r.x + w - free.x - free.w) + Math.max(0, free.y - r.y) + Math.max(0, r.y + h - free.y - free.h);
    const wide = { x: r.x - 12, y: r.y - 12, w: w + 24, h: h + 24 };
    const cost = out * h * 40 + shared(r, box) * 8 + taken.reduce((sum, other) => sum + shared(wide, other), 0) * 12 + others.reduce((sum, other) => sum + shared(wide, other), 0) * 2 + gap * h * 0.55 + (dx && dy ? w * h * 0.15 : 0) + (name === "below" ? w * h * 0.1 : 0);
    spots.push({ at, side: name, cost, out });
  }
  if (side === "inside") return { at: [x, y], side };
  const wanted = spots.filter((spot) => spot.side === side && spot.out < 1);
  return (wanted.length ? wanted : spots).reduce((a, b) => (b.cost < a.cost ? b : a));
}

/** With a title, a drawing of another shape than the picture has the room below it. */
const roomFor = (pen: Pen, scene: Scene, sheet: Rect, area: Rect): Rect => (Math.abs(sheet.w / sheet.h / (pen.W / pen.H) - 1) < 0.04 || !scene.title ? area : { ...area, y: area.y + 104, h: area.h - 104 });

/** Where a part is in the picture right now. */
export function partAt(pen: Pen, scene: Scene, area: Rect, item: Item): Rect | undefined {
  if (!scene.drawing || !item.target) return undefined;
  const scenery = new Scenery(pen, scene);
  const box = scenery.plan.boxes.get(item.target);
  if (!box) return undefined;
  const { view } = scene.drawing;
  const { c, s, k } = aimAt(pen, stops(pen, scene, scenery, whole(pen, view, roomFor(pen, scene, view, area))));
  const [x, y] = scenery.spot(item.target, pen.clock.t);
  return { x: s[0] + (x - c[0]) * k - (box.w * k) / 2, y: s[1] + (y - c[1]) * k - (box.h * k) / 2, w: box.w * k, h: box.h * k };
}

/** How the camera is thrown around in a drawing right now. */
export function thrownAt(pen: Pen, scene: Scene, area: Rect): ReturnType<typeof thrown> {
  return scene.drawing && thrown(pen, stops(pen, scene, new Scenery(pen, scene), whole(pen, scene.drawing.view, roomFor(pen, scene, scene.drawing.view, area))));
}

export function drawing(pen: Pen, scene: Scene, area: Rect, view: View): void {
  if (!scene.drawing) return;
  const { g, look } = pen;
  const scenery = new Scenery(pen, scene);
  scenery.pictures = view.pictures;
  const { view: sheet, root } = scene.drawing;
  const plate = titlePlate(pen, scene);
  const box = roomFor(pen, scene, sheet, area);
  const rest = whole(pen, sheet, box);
  const places = stops(pen, scene, scenery, rest);
  const aim = aimAt(pen, places);
  const layer = (depth: number): Aim => (depth === 1 ? aim : { c: [between(rest.aim.c[0], aim.c[0], 1 / depth), between(rest.aim.c[1], aim.c[1], 1 / depth)], s: aim.s, k: rest.aim.k * (aim.k / rest.aim.k) ** (1 / depth) });
  const seen = ({ c, s, k }: Aim) => ([x, y]: Point): Point => [s[0] + (x - c[0]) * k, s[1] + (y - c[1]) * k];
  const sketch = scene.opts.show === "draw" ? pen.p(scene.start + (scene.index ? 0.35 : 0.1), Math.max(1.4, Math.min(3, draws(scenery.plan.long.get(root) ?? 0, sheet) * 1.3)), linear) : 1;
  // from near, words may well be cut off by the edge
  pen.layer = aim.near > 0.02 ? "scenery" : "drawing";
  const arrives = scene.opts.show === "draw" || !scene.index || scene.there ? {} : { a: pen.p(scene.start + 0.08, 0.45) };
  pen.put(0, 0, arrives, () => {
    g.save();
    if (!rest.full) {
      // a drawing may be larger than what is shown of it
      g.beginPath();
      g.rect(0, between(box.y - 40, 0, aim.near), pen.W, pen.H);
      g.clip();
    }
    // things far away move less, so each part of the whole drawing has a camera of its own
    const all = scenery.plan.long.get(root) || 1;
    let before = 0;
    for (const part of root.parts) {
      const { c, s, k } = layer(part.depth);
      const long = scenery.plan.long.get(part) ?? 0;
      const share = sketch >= 1 ? 1 : Math.max(0, Math.min(1, (sketch * all * 1.12 - before) / Math.max(long, all * 0.04)));
      before += long;
      if (share <= 0) continue;
      g.save();
      g.translate(s[0] - c[0] * k, s[1] - c[1] * k);
      g.scale(k, k);
      scenery.base = k * pen.S;
      scenery.part(part, { drawn: share, flows: [] });
      g.restore();
    }
    g.restore();
  });
  labels(pen, scene, scenery, places, aim, seen, scene.title && rest.full ? plate.r : undefined);
  for (const item of scene.items) for (const act of item.acts) if (act.verb === "say") {
    const end = Math.min(act.t + 1.1 + act.arg.length * 0.075, item.acts.find((next) => next.verb === "say" && next.t > act.t)?.t ?? Infinity, scene.end);
    if (!pen.clock.within(act.t, end)) continue;
    const at = scenery.plan.boxes.get(item.target!);
    if (!at) continue;
    const [x, y] = seen(aim)(scenery.spot(item.target!, pen.clock.t));
    pen.layer = `says ${item.target}`;
    const side = y - (at.h * aim.k) / 2 > 230 ? "above" : x < pen.W / 2 ? "right" : "left";
    const mouth: Point = side === "above" ? [x, y - (at.h * aim.k) / 2 - 6] : [x + ((side === "right" ? 1 : -1) * at.w * aim.k) / 2, y];
    pen.bubble(act.arg, ...mouth, { side, k: 0.7 + 0.3 * pen.p(act.t, 0.3, outBack), a: pen.p(act.t, 0.12, linear) * (1 - pen.p(end - 0.15, 0.15, linear)) });
  }
  // the title makes room when the camera comes near
  if (!scene.title) return;
  pen.layer = "heading";
  if (rest.full) {
    pen.put(plate.r.x, plate.r.y + plate.r.h / 2, heads(pen, scene), () => pen.put(0, 0, { a: 1 - aim.near }, () => {
      if (pen.hand) pen.hand.plate(pen, plate.r);
      else pen.box(plate.r, 22, look.card, look.edge ? look.line : undefined, look.edge);
      pen.block(plate.text, { x: plate.r.x + 28, y: plate.r.y, w: plate.width + 4, h: plate.r.h }, plate.style);
    }));
  } else pen.put(0, 0, { a: 1 - aim.near }, () => void heading(pen, scene, area));
}

const LABEL = { size: 36, weight: 700 };
const BELOW = { size: 28, weight: 500 };
const sizeOf = (pen: Pen, { label, detail }: Item) => ({ w: Math.max(pen.width(label, LABEL), detail ? pen.width(detail, BELOW) : 0) + 44, h: detail ? 100 : 62 });

/** Where the names stand for each place of the camera: how far from the middle of their parts, and whether those can be seen from there. */
const laid = new WeakMap<Scene, Map<Item, { off: Point; side: string; seen: boolean }[]>>();
function layNames(pen: Pen, scene: Scene, scenery: Scenery, places: ReturnType<typeof stops>, seen: (aim: Aim) => (point: Point) => Point, plate?: Rect): Map<Item, { off: Point; side: string; seen: boolean }[]> {
  const { plan, drawing } = scenery;
  const known = laid.get(scene);
  if (known) return known;
  const named = scene.items.filter(({ verb }) => verb === "name");
  const all = new Map(named.map((item) => [item, [] as { off: Point; side: string; seen: boolean }[]]));
  laid.set(scene, all);
  const free = freeOf(pen);
  const texts: Rect[] = [];
  const walk = (part: Part, world: Matrix) => {
    if (part.kind === "text") texts.push(...[boxOf(part, measure(pen), world)].filter((box) => box !== undefined));
    part.parts.forEach((inner) => walk(inner, times(world, part.at)));
  };
  walk(drawing.root, STILL);
  const large = drawing.view.w * drawing.view.h * 0.3;
  for (const [i, { aim, near }] of places.entries()) {
    const until = places[i + 1]?.t ?? Infinity;
    const shown = (box: Rect, [x, y] = middle(box)): Rect => {
      const [left, top] = seen(aim)([x - box.w / 2, y - box.h / 2]);
      return { x: left, y: top, w: box.w * aim.k, h: box.h * aim.k };
    };
    const boxes = scene.items.flatMap(({ target }) => plan.boxes.get(target!) ?? []);
    const taken: Rect[] = plate && !near ? [plate] : [];
    for (const item of named) {
      const box = plan.boxes.get(item.target!)!;
      const at = shown(box, scenery.spot(item.target!, Math.min(until, Math.max(item.cue + 0.1, places[i].t))));
      const [x, y] = middle(at);
      const others = [...boxes.filter((other) => other !== box && other.w * other.h < large).map((other) => shown(other)), ...texts.map((other) => shown(other))];
      // from near, there may be no room where the script wants it
      const spot = placeLabel(sizeOf(pen, item), at, free, others, taken, near && item.place !== "inside" ? "" : (item.place ?? ""));
      const { w, h } = sizeOf(pen, item);
      const r = { x: spot.at[0] - w / 2, y: spot.at[1] - h / 2, w, h };
      const fits = x > free.x && x < free.x + free.w && y > free.y && y < free.y + free.h && (!near || shared(r, free) > w * h * 0.98);
      if (item.cue < until && fits) taken.push(r);
      all.get(item)!.push({ off: [spot.at[0] - x, spot.at[1] - y], side: spot.side, seen: fits });
    }
  }
  return all;
}

/** The names of parts, each beside its own, with a line to it. */
function labels(pen: Pen, scene: Scene, scenery: Scenery, places: ReturnType<typeof stops>, aim: Aim, seen: (aim: Aim) => (point: Point) => Point, plate?: Rect): void {
  const { look } = pen;
  if (pen.wordless) return;
  for (const [item, spots] of layNames(pen, scene, scenery, places, seen, plate)) {
    const box = scenery.plan.boxes.get(item.target!)!;
    const cue = item.cue + (comesAt(item) !== undefined ? 0.45 : 0);
    const leaves = item.acts.findLast(({ verb }) => /^(?:hide|show|draw|becomes)$/.test(verb));
    const there = pen.p(cue, 0.3) * (/^(?:hide|becomes)$/.test(leaves?.verb ?? "") ? 1 - pen.p(leaves!.t, 0.25) : 1);
    if (there <= 0.01) continue;
    // it goes with what it names, and to its next place while the camera does
    let [off, a]: [Point, number] = [spots[0].off, +spots[0].seen];
    let { side } = spots[0];
    for (const [i, spot] of spots.entries()) if (i) {
      const p = pen.p(places[i].t, TRAVEL, inOutCubic);
      if (!p) break;
      [off, a] = [[between(off[0], spot.off[0], p), between(off[1], spot.off[1], p)], between(a, +spot.seen, p)];
      if (p > 0.5) side = spot.side;
    }
    if (a * there <= 0.02) continue;
    const { w, h } = sizeOf(pen, item);
    const [x, y] = seen(aim)(scenery.spot(item.target!, pen.clock.t));
    const now = { x: x - (box.w * aim.k) / 2, y: y - (box.h * aim.k) / 2, w: box.w * aim.k, h: box.h * aim.k };
    const r = { x: x + off[0] - w / 2, y: y + off[1] - h / 2, w, h };
    const hold = (value: number, from: number, long: number) => Math.max(from, Math.min(from + long, value));
    // the line ends within the part, where a dot says what is meant
    const inside: Point = [hold(x + off[0], now.x, now.w), hold(y + off[1], now.y, now.h)];
    // where it is now, and where it was drawn
    const [mx, my] = middle(box);
    const thread = scenery.thread(item.target!)?.map((points) => points.map(([px, py]): Point => [x + (px - mx) * aim.k, y + (py - my) * aim.k]));
    const on = thread && nearestOn(thread, [x + off[0], y + off[1]]);
    const near = on ?? inside;
    const edge: Point = [hold(near[0], r.x + 16, w - 32), hold(near[1], r.y, h)];
    const tip: Point = on ?? [between(near[0], x, 0.18), between(near[1], y, 0.18)];
    pen.layer = `name ${item.target}`;
    pen.put(0, 0, { a: a * there }, () => {
      if (side !== "inside") {
        // with an edge in the colour of the plate, it can be seen on whatever somebody has drawn
        const p = pen.p(cue + 0.05, 0.3);
        pen.line([edge, tip], { p, color: look.card, width: 9 });
        pen.disc(...tip, 10, { fill: look.card });
        pen.line([edge, tip], { p, color: look.mark, width: 4 });
        pen.disc(...tip, 7, { fill: look.mark });
      }
      pen.put(...middle(r), { k: 0.92 + 0.08 * pen.p(cue, 0.35, outBack) }, () => {
        // a look that draws cards as mere lines has a plate for what lies on a picture
        if (pen.hand) pen.hand.plate(pen, r);
        else pen.card(r, { radius: 16 });
        pen.text(item.label, r.x + w / 2, r.y + (item.detail ? 34 : h / 2), { ...LABEL, color: look.ink, align: "center" });
        if (item.detail) pen.text(item.detail, r.x + w / 2, r.y + 72, { ...BELOW, color: look.sub, align: "center" });
      });
    });
  }
}
