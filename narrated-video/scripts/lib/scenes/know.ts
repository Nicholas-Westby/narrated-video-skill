// Who knows what: a lamp for everything that can still be true, one board of them for each person. Only the viewer sees all of it. A lamp goes out
// when somebody has seen or heard what rules it out, and nothing goes out on a board that a message never reaches.
import { mix } from "../canvas.ts";
import { inOutCubic, inOutSine, linear, outBack } from "../clock.ts";
import { logOf, modelOf, otherwise, replayed } from "../know.ts";
import type { Pen, Point } from "../pen.ts";
import type { Rect, Scene } from "../types.ts";
import { grid, heading, inkOn, together, upright } from "./common.ts";

/** The name of a possibility, as large as it can be. */
const NAME = { min: 26, weight: 750, lines: 1 };

const LAMP = "#FFDC73";
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const between = (a: Rect, b: Rect, p: number): Rect => ({ x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), w: lerp(a.w, b.w, p), h: lerp(a.h, b.h, p) });
const middle = ({ x, y, w, h }: Rect): Point => [x + w / 2, y + h / 2];
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** A colour for each of the people, which nobody takes for a lamp that is on. */
const huesOf = ({ look }: Pen) => [look.hi, look.alt, "#8E7CF8", "#35A7C4", "#3FB67A"].filter((hue) => Math.hypot(...rgb(hue).map((x, i) => x - rgb(LAMP)[i])) > 110);

interface Fact { icon: string; label: string }

/** One lamp. `p` is how far it has gone out, `only` how far it is known to be the one. Either way it turns over like a sign at a station. */
function lamp(pen: Pen, r: Rect, { icon, label }: Fact, how: { p: number; only: number; hue: string; base: string; size: number }): void {
  const { look, g } = pen;
  const { p, only, hue, base, size } = how;
  const [x, y] = middle(r);
  const radius = Math.min(20, r.h * 0.16);
  const socket = mix(base, look.ink, 0.09);
  pen.box(r, radius, socket);
  const off = p > 0.5;
  const turned = p || only;
  const fill = off ? socket : only > 0.5 ? hue : LAMP;
  const ink = off ? mix(base, look.ink, 0.5) : inkOn(fill);
  const free = Math.min(r.h - size * 1.3 - 26, r.w * 0.6, 150);
  const art = icon && free > 34 ? free : 0;
  const middleY = art ? art / 2 + 6 : 0;
  pen.place(x, y, () => {
    g.scale(1, Math.max(0.04, turned ? Math.abs(1 - 2 * turned) : 1));
    if (!off) pen.box({ x: -r.w / 2 + 5, y: -r.h / 2 + 5, w: r.w - 10, h: r.h - 10 }, radius - 4, fill);
    if (art) pen.put(0, 0, { a: off ? 0.28 : 1 }, () => pen.icon(icon, 0, middleY - size * 0.6 - art / 2 - 6, art, true, false));
    pen.label(label || icon, 0, middleY, size, { weight: 750, color: ink, fit: r.w - 30 });
    if (off) {
      const half = Math.min(r.w / 2 - 14, pen.width(label, { size, weight: 750 }) / 2 + 10);
      pen.line([[-half, middleY + size * 0.12], [half, middleY - size * 0.12]], { color: ink, width: Math.max(4, size * 0.1) });
    }
  });
}

/** One way in which it could have been: who sits where, and when each message goes and comes. */
interface Row { world: number; times: { sent: number; come: number }[]; seats: Rect[]; /** Lamps side by side. */ columns: number }

/** When each lamp of somebody goes out, and when only one is left. */
function outOf(scene: Scene, { world, times }: Row, who: number): { out: number[]; only: number } {
  const { still } = modelOf(scene);
  const open = times.map((_, i) => still(i, world, who));
  const first = (test: (left: number[]) => boolean) => times[open.findIndex(test)]?.come ?? Infinity;
  return { out: scene.know!.facts.map((_, fact) => first((left) => !left.includes(fact))), only: first((left) => left.length === 1) };
}

/** How a board is divided: from `line` to `foot` are the lamps. */
function partsOf(r: Rect): { k: number; size: number; line: number; foot: number; room: Rect } {
  const k = Math.min(1.1, r.h / 430, r.w / 560);
  const size = Math.max(34, 54 * k);
  const line = r.y + 14 * k + size * 1.72;
  const foot = Math.max(58, 84 * k);
  return { k, size, line, foot, room: { x: r.x + 28 * k, y: line + 26 * k, w: r.w - 56 * k, h: r.y + r.h - foot - line - 26 * k } };
}
const lamps = (r: Rect, count: number, columns: number): Rect[] => {
  const { k, room } = partsOf(r);
  return grid(room, count, columns, 18 * k, Infinity, 0);
};
const nameSize = (pen: Pen, facts: Fact[], [{ w, h }]: Rect[], largest: number): number => together(facts.map(({ icon, label }) => pen.fit(label || icon, { w: w - 44, h }, { ...NAME, size: Math.min(largest, h * 0.4) }).size));
/** Side by side or below each other, whatever lets the names be larger. */
function columnsFor(pen: Pen, facts: Fact[], seat: Rect): number {
  const sizes = Array.from({ length: Math.min(4, facts.length) }, (_, i) => i + 1).map((columns) => ({ columns, size: nameSize(pen, facts, lamps(seat, facts.length, columns), 64) }));
  const most = Math.max(...sizes.map(({ size }) => size));
  return sizes.findLast(({ size }) => size >= most - 2)!.columns;
}

/** What somebody has in front of them: their lamps, and what they have seen, said and heard. */
function board(pen: Pen, scene: Scene, row: Row, who: number, hue: string): void {
  const { look } = pen;
  const { facts, people } = scene.know!;
  const { came } = modelOf(scene);
  const r = row.seats[who];
  const { k, size, line, foot } = partsOf(r);
  const { icon, label, detail } = people[who];
  pen.card(r);
  const [x] = middle(r);
  const face = icon ? size * 1.45 : 0;
  const top = r.y + 14 * k + size * 0.8;
  if (icon) pen.icon(icon, r.x + 30 * k + face / 2, top, face);
  const left = r.x + 30 * k + (face && face + 14 * k);
  const role = detail ? pen.width(detail, { size: 30, weight: 500 }) + 30 : 0;
  pen.label(label, left, top, size, { align: "left", weight: look.headWeight, family: look.head, fit: Math.max(100, r.x + r.w - 58 - left - role) });
  if (detail) pen.label(detail, r.x + r.w - 30 * k, top, 30, { align: "right", weight: 500, color: look.sub, fit: r.w * 0.45 });
  pen.box({ x: r.x + 28 * k, y: line, w: r.w - 56 * k, h: 7 * k }, 3.5 * k, hue);
  const cells = lamps(r, facts.length, row.columns);
  const { out, only } = outOf(scene, row, who);
  const text = nameSize(pen, facts, cells, 64 * k);
  cells.forEach((cell, i) => lamp(pen, cell, facts[i], { p: pen.p(out[i], 0.45, inOutSine), only: pen.p(only + 0.2, 0.35), hue, base: look.card, size: text }));
  // whoever waits for an answer needs a moment to see that there is none
  const step = row.times.findLastIndex(({ sent, come }, i) => {
    const { from, to: whom } = scene.items[i].clue!;
    return pen.clock.past(from === who && Number.isFinite(sent) ? sent : come + (from !== undefined && whom.includes(who) && !came[i][row.world] ? 0.55 : 0));
  });
  const log = logOf(scene, step, row.world, who);
  // both of the last two if they can be read
  const small = Math.max(28, 36 * k);
  const both = log.slice(-2).join("   ·   ");
  const words = pen.width(both, { size: 28, weight: 600 }) <= r.w - 44 * k ? both : (log.at(-1) ?? "");
  pen.label(words || "nothing so far", x, r.y + r.h - foot * 0.5, small, { weight: 600, color: look.sub, fit: r.w - 44 * k });
}

/** Whether somebody can tell which one it is, at the corner of their board, when the voice says so. */
function badge(pen: Pen, scene: Scene, row: Row, who: number, hue: string): void {
  const since = scene.know!.named.find(({ at }) => at === who)?.t ?? Infinity;
  if (!pen.clock.past(since)) return;
  const { only } = outOf(scene, row, who);
  const r = row.seats[who];
  const knows = pen.clock.past(only);
  const [x, y] = [r.x + r.w - 14, r.y + 14];
  pen.put(x, y, { k: pen.p(knows ? Math.max(only, since) : since, 0.4, outBack) }, () => {
    pen.disc(x, y, 38, { fill: knows ? hue : LAMP, stroke: pen.look.bg[0], width: 6 });
    pen.label(knows ? "✓" : "?", x, y + 1, 48, { weight: 850, color: inkOn(knows ? hue : LAMP) });
  });
}

/** The way of a message from one seat to another: through the gap between two, or over the heads of three. */
function wayOf(pen: Pen, seats: Rect[], from: number, to: number): (k: number) => Point {
  const [a, b] = [seats[from], seats[to]];
  const [[ax, ay], [bx, by]] = [middle(a), middle(b)];
  if (upright(pen)) {
    const down = by > ay ? 1 : -1;
    const [y0, y1] = [ay + (down * a.h) / 2, by - (down * b.h) / 2];
    // past the one in the middle
    const aside = Math.abs(from - to) > 1 ? a.w * 0.4 : 0;
    return (k) => [ax + aside * Math.sin(Math.PI * k), lerp(y0, y1, k)];
  }
  if (seats.length < 3) {
    const right = bx > ax ? 1 : -1;
    const [x0, x1] = [ax + (right * a.w) / 2, bx - (right * b.w) / 2];
    return (k) => [lerp(x0, x1, k), a.y + a.h * 0.5];
  }
  const high = Math.abs(from - to) > 1 ? 88 : 70;
  return (k) => [lerp(ax, bx, k), a.y - high * Math.sin(Math.PI * k)];
}

/** The lines between those who talk to each other, the messages on their way, and where one got lost. */
function traffic(pen: Pen, scene: Scene, row: Row, hues: string[]): void {
  const { look } = pen;
  const { sent, came } = modelOf(scene);
  const clues = scene.items.map(({ clue }) => clue!);
  const pairs = clues.flatMap(({ from, to: all }) => (from === undefined ? [] : all.map((to) => [Math.min(from, to), Math.max(from, to)])));
  pen.layer = "wire";
  for (const [i, [a, b]] of pairs.entries()) if (pairs.findIndex(([c, d]) => a === c && b === d) === i) {
    const way = wayOf(pen, row.seats, a, b);
    pen.line(Array.from({ length: 25 }, (_, n) => way(n / 24)), { color: mix(look.bg[0], look.ink, 0.35), width: 5, dash: [14, 14] });
  }
  const flat = !upright(pen) && row.seats.length < 3;
  const gap = flat ? Math.abs(middle(row.seats[1] ?? row.seats[0])[0] - middle(row.seats[0])[0]) - row.seats[0].w : 330;
  clues.forEach(({ from, to: who, text }, i) => {
    const time = row.times[i];
    if (from === undefined || !time || !sent[i][row.world] || !pen.clock.past(time.sent)) return;
    const next = Math.min(...clues.flatMap(({ from: other, to }, j) => (j > i && other !== undefined && (to.includes(from) || other === from) && row.times[j] && sent[j][row.world] ? [row.times[j].sent] : [])));
    const gone = !came[i][row.world];
    const long = Number.isFinite(time.sent) ? time.come - time.sent : 0;
    const q = long ? pen.p(time.sent, long, gone ? inOutSine : inOutCubic) * (gone ? 0.5 : 1) : 1;
    const broken = gone ? pen.p(time.come - 0.05, 0.45) : 0;
    for (const to of who) {
      const way = wayOf(pen, row.seats, from, to);
      const [x, y] = way(q);
      if (gone && pen.clock.past(time.come - 0.05)) {
        const [mx, my] = way(0.5);
        pen.layer = `lost ${i}`;
        const a = Math.min(1, broken * 2) * (1 - pen.p(next - 0.15, 0.2));
        for (let n = 0; broken < 1 && n < 11; n++) pen.disc(mx + Math.cos(n * 0.571) * 110 * broken, my + Math.sin(n * 0.571) * 90 * broken, 9 * (1 - broken), { fill: hues[from] });
        pen.put(mx, my, { a, k: 0.85 + 0.15 * pen.p(time.come, 0.3, outBack) }, () => {
          pen.disc(mx, my, 44, { fill: look.bg[0] });
          for (const s of [-1, 1]) pen.line([[mx - 24, my - 24 * s], [mx + 24, my + 24 * s]], { color: look.bad, width: 13 });
          if (upright(pen)) pen.box({ x: mx - 42, y: my + 46, w: 84, h: 40 }, 10, look.bg[0]);
          pen.label("lost", mx, my + 66, 34, { weight: 700, color: look.bad });
        });
      }
      if ((gone && broken >= 1) || (!gone && q >= 1)) continue;
      pen.layer = "moving";
      const words = text || "✉️";
      const style = { size: 40, weight: 750 };
      const size = Math.max(26, Math.min(40, (40 * Math.max(200, gap - 90)) / (pen.width(words, style) + 40)));
      // it comes out of one board and goes into the other
      const a = Math.min(1, q * 8, gone ? 1 : (1 - q) * 8) * (1 - broken);
      pen.put(x, y, { a, k: 1 - 0.4 * broken, rot: -0.2 * broken, dy: 30 * broken }, () => {
        const [bx, by] = way(Math.max(0, q - 0.02));
        const [dx, dy] = [x - bx, y - by];
        const step = Math.hypot(dx, dy) || 1;
        const half = (pen.width(words, { size, weight: 750 }) + size) / 2;
        for (const n of [1, 2, 3]) pen.disc(x - (dx / step) * (Math.abs(dx) > Math.abs(dy) ? half + n * 24 : size + n * 20), y - (dy / step) * (size + n * 20), 9 - n * 1.8, { fill: hues[from] });
        pen.chip(words, x, y, { size, fill: hues[from], ink: inkOn(hues[from]), align: "center" });
      });
    }
  });
}

/** What is true, for the viewer alone. Returns where it stands. */
function truthLine(pen: Pen, scene: Scene, y: number, how: { a: number; from: number; x: number; w: number }): Point {
  const { look } = pen;
  const { facts, truth } = scene.know!;
  const size = 34;
  const wide = facts.map(({ icon, label }) => pen.width(label, { size, weight: 700 }) + (icon ? 52 : 0) + 44);
  const intro = pen.width("What is true", { size: 32, weight: 600 }) + 30;
  const all = wide.reduce((a, b) => a + b, 0) + 14 * (facts.length - 1) + intro;
  const k = Math.min(1, how.w / all);
  let x = how.x - (all * k) / 2;
  let at: Point = [how.x, y];
  const lit = pen.p(how.from, 0.35);
  pen.layer = "truth";
  if (how.a > 0) pen.put(how.x, y, { a: how.a }, () => pen.label("What is true", x, y, 32 * k, { align: "left", weight: 600, color: look.sub }));
  x += intro * k;
  facts.forEach(({ icon, label }, i) => {
    const w = wide[i] * k;
    if (i === truth) at = [x + w / 2, y];
    const on = i === truth ? lit : 0;
    const fill = mix(mix(look.bg[0], look.ink, 0.1), look.ink, on);
    if (how.a > 0) pen.put(x + w / 2, y, { a: how.a, k: 1 + 0.06 * on }, () => {
      pen.box({ x, y: y - 32 * k, w, h: 64 * k }, 16, fill);
      if (icon) pen.icon(icon, x + 40 * k, y, 46 * k, true, false);
      pen.label(label, x + w / 2 + (icon ? 24 * k : 0), y, size * k, { weight: 700, color: on > 0.5 ? inkOn(look.ink) : mix(look.bg[0], look.ink, 0.72) });
    });
    x += w + 14 * k;
  });
  return at;
}

/** Where everybody sits in a part of the picture. */
function seatsIn(pen: Pen, area: Rect, count: number, talk: boolean): Rect[] {
  if (count === 1) {
    const [w, h] = [Math.min(area.w, 1180), Math.min(area.h, 560)];
    return [{ x: area.x + (area.w - w) / 2, y: area.y + (area.h - h) / 2, w, h }];
  }
  if (upright(pen)) {
    const gap = !talk ? 60 : count === 2 ? 210 : 120;
    const h = Math.min(talk ? 430 : 520, (area.h - gap * (count - 1)) / count);
    const top = area.y + (area.h - h * count - gap * (count - 1)) / 2;
    return Array.from({ length: count }, (_, i) => ({ x: area.x, y: top + i * (h + gap), w: area.w, h }));
  }
  // room for messages: between two, or over the heads of three
  const lane = count > 2 && talk ? 96 : 0;
  const w = count === 2 && talk ? Math.min(660, area.w * 0.375) : (area.w - 48 * (count - 1)) / count;
  const h = Math.min(!talk ? 560 : count === 2 ? 470 : 440, area.h - lane);
  const y = area.y + lane + (area.h - lane - h) / 2;
  return Array.from({ length: count }, (_, i) => ({ x: area.x + (i * (area.w - w)) / (count - 1), y, w, h }));
}

/** Nobody is named, so it is the viewer who finds it out: large lamps, and on each what has put it out. */
function alone(pen: Pen, scene: Scene, box: Rect): void {
  const { look, g } = pen;
  const { facts, told } = scene.know!;
  const { items } = scene;
  const count = facts.length;
  const row: Row = { world: modelOf(scene).real, times: items.map(({ cue }) => ({ sent: cue, come: cue })), seats: [], columns: 1 };
  const { out, only } = outOf(scene, row, 0);
  const [hue] = huesOf(pen);
  // where the film asks which one it is, everybody may think first
  const since = Math.max(only + 0.45, Number.isNaN(told) ? 0 : told);
  if (count <= 8) {
    const columns = upright(pen) ? (count <= 3 ? 1 : 2) : count <= 4 ? count : Math.ceil(count / 2);
    const cells = grid(box, count, columns, 28, upright(pen) ? 330 : 520, 0.5);
    const { w, h } = cells[0];
    const flat = w > h * 1.9;
    const pictures = facts.some(({ icon }) => icon);
    const reasons = items.some(({ clue }) => clue!.text);
    const art = pictures ? Math.min(h * (reasons && !flat ? 0.32 : 0.42), w * 0.5, 200) : 0;
    const largest = Math.min(56, Math.max(40, h * 0.15));
    const why = { size: 46, min: 27, weight: 600, lines: 4, lh: 1.14, align: "center" as const };
    const text = { min: 28, weight: look.headWeight, family: look.head, lines: 2, lh: 1.08, align: "center" as const };
    const nameWidth = w - 36 - (flat ? art + 16 : 0);
    const names = facts.map(({ label }) => pen.fit(label, { w: nameWidth, h: h * 0.4 }, { ...text, size: largest }));
    const size = together(names.map((name) => name.size));
    const tall = Math.max(...facts.map(({ label }) => pen.fit(label, { w: nameWidth, h: h * 0.4 }, { ...text, size }).height));
    // all of it in the middle of the card, with room for a reason under it
    const upper = flat ? Math.max(art, tall) : art + (art && 14) + tall;
    const free = h - upper;
    const top = reasons ? Math.min(30, free * 0.16) : free / 2;
    const won = pen.p(since, 0.5, inOutSine);
    cells.forEach((r, i) => {
      const { icon, label } = facts[i];
      const p = pen.p(out[i], 0.5, inOutSine);
      const last = out[i] === Infinity ? won : 0;
      const [x, y] = middle(r);
      pen.layer = `fact ${i + 1}`;
      pen.put(x, y, { ...pen.enter(scene.start + 0.15 + i * 0.07), k: 1 + 0.03 * last }, () => {
        const lit = last > 0.5 ? hue : LAMP;
        // the one that is left turns over
        g.translate(0, y);
        g.scale(1, Math.max(0.04, Math.abs(1 - 2 * last)));
        g.translate(0, -y);
        pen.box(r, 24, mix(lit, mix(look.bg[0], look.ink, 0.09), p));
        if (last > 0.5) pen.box({ x: r.x - 12, y: r.y - 12, w: r.w + 24, h: r.h + 24 }, 34, undefined, hue, 7);
        const ink = p > 0.5 ? mix(look.bg[0], look.ink, 0.62) : inkOn(lit);
        const iconAt: Point = flat ? [r.x + 18 + art / 2, r.y + top + upper / 2] : [x, r.y + top + art / 2];
        if (icon) pen.put(0, 0, { a: 1 - 0.7 * p }, () => pen.icon(icon, ...iconAt, art));
        const name = { x: r.x + 18 + (flat && art ? art + 16 : 0), y: r.y + top + (flat ? (upper - tall) / 2 : art + (art && 14)), w: nameWidth, h: tall };
        const { height, lines } = pen.fit(label, name, { ...text, size });
        const put = pen.block(label, { ...name, y: name.y + (tall - height) / 2 }, { ...text, size, color: ink });
        // crossed out, one stroke through each line of the name
        if (p) for (const [n, words] of lines.entries()) {
          const half = Math.min(name.w, pen.width(words, { ...text, size }) + 24) / 2;
          const at = put.y + (height * (n + 0.5)) / lines.length;
          pen.line([[put.x + put.w / 2 - half, at + size * 0.07], [put.x + put.w / 2 + half, at - size * 0.05]], { p, color: ink, width: 6 });
        }
        const reason = items.find(({ cue, clue }) => cue === out[i] && clue!.out.includes(i))?.clue!.text ?? "";
        if (reason && p) pen.put(x, r.y + r.h - free / 2, { a: Math.max(0, p * 2 - 1), dy: 14 * (1 - p) }, () => {
          const place = { x: r.x + 20, y: r.y + top + upper + 10, w: r.w - 40, h: free - top - 24 };
          const { height } = pen.fit(reason, place, why);
          pen.block(reason, { ...place, y: place.y + (place.h - height) / 2 }, { ...why, color: look.ink });
        });
      });
    });
    return;
  }
  // many small ones, and under them the last thing that was found out
  const foot = 128;
  const room = { ...box, h: box.h - foot - 24 };
  // whole tens or eights in a row, whatever lets the numbers be larger
  const large = (n: number) => Math.min((room.w / n) * 0.4, (room.h / Math.ceil(count / n)) * 0.42);
  const columns = Math.min(count, [4, 5, 8, 10, 16].filter((n) => count % n === 0).concat(Math.ceil(Math.sqrt((count * room.w) / room.h))).reduce((a, b) => (large(b) > large(a) * 1.15 ? b : a)));
  const cells = grid(room, count, columns, count > 32 ? 12 : 18, 190, 0.5);
  const size = Math.max(28, Math.min(64, cells[0].h * 0.42, cells[0].w * 0.4));
  cells.forEach((cell, i) => {
    pen.layer = `fact ${i + 1}`;
    // they go out one after the other, like a wave
    const at = out[i] + (out[i] < Infinity ? 0.35 * (i / count) : 0);
    const last = out[i] === Infinity ? pen.p(since, 0.4, inOutSine) : 0;
    pen.put(...middle(cell), pen.enter(scene.start + 0.1 + (0.5 * i) / count), () => lamp(pen, cell, facts[i], { p: pen.p(at, 0.35, inOutSine), only: last, hue, base: look.bg[0], size }));
  });
  const now = items.findLastIndex(({ cue }) => pen.clock.past(cue));
  // the number that is asked about
  const about = now < 0 ? -1 : facts.findIndex(({ label }) => (items[now].clue!.text.match(/\d+/g) as string[] | null)?.includes(label));
  if (about >= 0) {
    const { x, y, w, h } = cells[about];
    pen.put(x + w / 2, y + h / 2, { k: 1.25 - 0.25 * pen.p(items[now].cue, 0.35, outBack), a: pen.p(items[now].cue, 0.15, linear) }, () => pen.box({ x: x - 5, y: y - 5, w: w + 10, h: h + 10 }, 20, undefined, look.ink, 7));
  }
  const left = facts.filter((_, i) => !pen.clock.past(out[i] + 0.35)).length;
  pen.layer = "left";
  const y = box.y + box.h - foot / 2;
  const share = pen.label(`${left} of ${count} left`, box.x + box.w, y, 56, { align: "right", weight: 800, color: look.ink });
  if (now >= 0) pen.put(box.x, y, pen.enter(items[now].cue), () => pen.block(items[now].clue!.text || items[now].label, { x: box.x, y: y - 40, w: box.w - share - 60, h: 90 }, { size: 52, min: 30, weight: 650, lines: 2, color: look.ink }));
}

export function know(pen: Pen, scene: Scene, area: Rect): void {
  const { look } = pen;
  const { people, facts, truth, chain, other, yes, replay, cover, open } = scene.know!;
  const { items } = scene;
  const box = heading(pen, scene, area);
  if (!people.length) return alone(pen, scene, box);
  const hues = huesOf(pen);
  const { real } = modelOf(scene);
  const tall = upright(pen);
  const count = people.length;

  // the other way it could have been takes half of the picture
  const split = other === undefined ? 0 : pen.p(replay, 0.9, inOutCubic);
  const looks = items.findIndex(({ clue }) => clue!.from === undefined && clue!.tells);
  const strip = !Number.isNaN(truth) && (looks >= 0 || Boolean(scene.opts.truth)) ? 104 : 0;
  const whole = { x: box.x, y: box.y + strip, w: box.w, h: box.h - strip };
  const [gap, head] = tall ? [40, 92] : [count > 2 ? 10 : 58, 0];
  const halves: Rect[] = tall
    ? [0, 1].map((i) => ({ x: box.x + (i * (box.w + gap)) / 2, y: box.y + head, w: (box.w - gap) / 2, h: box.h - head }))
    : [0, 1].map((i) => ({ x: box.x, y: box.y + (i * (box.h + gap)) / 2, w: box.w, h: (box.h - gap) / 2 }));
  const talk = items.some(({ clue }) => clue!.from !== undefined);
  const seats = (area: Rect) => seatsIn(pen, area, count, talk);
  const first = seats(whole).map((seat, i) => between(seat, seats(halves[0])[i], split));
  const columns = columnsFor(pen, facts, seats(whole)[0]);
  const rows: Row[] = [{ world: real, times: items.map(({ cue, clue }) => ({ sent: cue, come: clue!.come })), seats: first, columns }];

  const viewer = chain?.[0] ?? 0;
  const c = other === undefined || Number.isNaN(cover) ? 0 : pen.p(cover, 0.7, inOutCubic) * (1 - pen.p(open, 0.6, inOutCubic));
  /** What nobody can see behind the curtain is not there. */
  const hidden = (who: number) => c >= 1 && who !== viewer;

  pen.put(box.x, box.y, pen.enter(scene.start + 0.2), () => {
    const from = strip ? truthLine(pen, scene, box.y + 34, { a: 1 - split * 1.6, from: looks >= 0 ? items[looks].cue - 0.35 : scene.start + 0.5, x: box.x + box.w / 2, w: box.w }) : undefined;
    if (split > 0) rows.push({ world: other!, times: replayed(scene), seats: seats(halves[1]).map((seat, i) => between(first[i], seat, split)), columns });
    // the second one comes out from behind the first
    for (const [n, row] of [...rows.entries()].reverse()) pen.put(0, 0, { a: n ? Math.min(1, split * 1.5) : 1 }, () => {
      if (c < 1) traffic(pen, scene, row, hues);
      row.seats.forEach((_, who) => {
        if (hidden(who)) return;
        // while it comes out from behind the first one, nobody reads it
        pen.layer = n && split < 1 ? "moving" : `board ${n * 3 + who + 1}`;
        board(pen, scene, row, who, hues[who]);
      });
      pen.layer = "moving";
      if (!n) row.seats.forEach((_, who) => hidden(who) || badge(pen, scene, row, who, hues[who]));
    });
    // what somebody sees or finds out goes to their board
    pen.layer = "moving";
    items.forEach(({ cue, clue, label }) => {
      const { from: teller, to: who, tells, text, come } = clue!;
      if (teller !== undefined || !pen.clock.within(cue, come)) return;
      const q = pen.p(cue, come - cue, inOutSine);
      for (const one of who) {
        const r = first[one];
        const to: Point = [r.x + r.w / 2, r.y + 20];
        const [x0, y0] = tells && from ? from : [to[0], r.y - 60];
        const what = tells ? facts[truth] : { icon: "", label: text || `not ${label}` };
        pen.put(lerp(x0, to[0], q), lerp(y0, to[1], q), { a: Math.min(1, q * 6, (1 - q) * 5) }, () => pen.chip(what.label, lerp(x0, to[0], q), lerp(y0, to[1], q), { size: 36, icon: what.icon, fill: look.ink, ink: inkOn(look.ink), align: "center" }));
      }
    });
  });
  if (!chain) return;

  const names = chain.map((who) => people[who].label);
  const { asked, told } = scene.know!;
  // what is asked is what somebody asks themselves
  if (names.length > 1 && split < 1) {
    const seat = first[viewer];
    const below = !tall || viewer < count - 1;
    // which becomes something that they know
    const sure = yes && pen.clock.past(told);
    const text = sure ? `${names.slice(1).join(" knows that ")} knows` : `Does ${names.slice(1).join(" know that ")} know?`;
    const fill = sure ? hues[viewer] : look.ink;
    const y = below ? seat.y + seat.h + 44 : seat.y - 44;
    const size = 38;
    const x = tall ? seat.x + pen.width(text, { size, weight: 700 }) / 2 + 80 : seat.x + seat.w / 2;
    pen.layer = "question";
    pen.put(x, y, { ...pen.enter(asked - 0.5), ...(sure && { k: 0.9 + 0.1 * pen.p(told, 0.35, outBack) }), ...(split && { a: 1 - split }) }, () => pen.chip(text, x, y, { size, icon: sure ? "✅" : "💭", fill, ink: inkOn(fill), align: "center" }));
  }
  if (split < 0.3 || rows.length < 2) return;

  // what is what
  const [a, b] = rows.map(({ seats }) => seats);
  // a short quotation stays in one line
  const words = ["What happened", `What if ${otherwise(scene)}?`.replace(/“[^”]{1,12}”/g, (quote) => quote.replaceAll(" ", "\u00a0"))];
  [a, b].forEach((seats, i) => {
    pen.layer = `row ${i + 1}`;
    const style = { size: 34, min: 26, weight: 700, lines: 3, align: "center" as const, color: i ? look.ink : look.sub };
    const x0 = seats[0].x + seats[0].w + 16;
    const r = tall ? { x: halves[i].x, y: halves[i].y - head + 4, w: halves[i].w, h: head - 10 } : count === 2 ? { x: x0, y: seats[0].y, w: seats[1].x - 16 - x0, h: seats[0].h * 0.5 - 52 } : { x: box.x, y: halves[i].y, w: 440, h: 84 };
    pen.put(r.x + r.w / 2, r.y + r.h / 2, pen.enter(replay + 0.45 + i * 0.2), () => {
      const { height } = pen.fit(words[i], r, style);
      // over the lines from head to head
      if (count > 2 && !tall) pen.box({ x: r.x, y: r.y - 4, w: r.w, h: height + 12 }, 14, look.bg[0]);
      pen.block(words[i], r, style);
    });
  });

  const last = chain.at(-1)!;
  const seen = Number.isNaN(cover) ? Infinity : open;
  if (c > 0) {
    // everything that this person cannot see is out of sight for the viewer, too
    const seat = a[viewer];
    const [top, bottom] = [box.y - 14, box.y + box.h + 14];
    const parts: { r: Rect; big: boolean }[] = [];
    const [low, high] = tall ? [seat.y - 34, seat.y + seat.h + 34] : [seat.x - 34, seat.x + seat.w + 34];
    if (viewer > 0) parts.push({ r: tall ? { x: 0, y: top, w: pen.W, h: (low - top) * c } : { x: 0, y: top, w: low * c, h: bottom - top }, big: viewer === count - 1 || count === 2 });
    if (viewer < count - 1) parts.push({ r: tall ? { x: 0, y: bottom - (bottom - high) * c, w: pen.W, h: (bottom - high) * c } : { x: pen.W - (pen.W - high) * c, y: top, w: (pen.W - high) * c, h: bottom - top }, big: true });
    parts.forEach(({ r, big }, i) => {
      pen.layer = `curtain ${i}`;
      pen.g.fillStyle = "#10131C";
      pen.g.fillRect(r.x, r.y, r.w, r.h);
      if (big && c >= 1) pen.put(0, 0, { a: pen.p(cover + 0.7, 0.3) }, () => {
        const [x, y] = middle(r);
        pen.icon("🙈", x, y - 84, 150, true, false);
        pen.label(`${people[viewer].label} cannot see this`, x, y + 46, 52, { weight: 750, color: "#FFFFFF", fit: r.w - 80 });
      });
    });
  }
  // and then what is the same and what is not
  const verdict = Number.isFinite(seen) ? open + 0.35 : Math.max(...rows[1].times.map(({ come }) => come), replay + 1) + 0.7;
  for (const [who, text, hue] of [[viewer, `The same for ${names[0]}`, hues[viewer]], [last, `Not the same for ${names.at(-1)}`, hues[last]]] as const) {
    if (who === viewer && text.startsWith("Not")) continue;
    const seat = a[who];
    const [x, y] = tall ? [box.x + box.w / 2, who && who === count - 1 ? seat.y - 40 : seat.y + seat.h + 40] : [seat.x + seat.w / 2, (a[who].y + a[who].h + b[who].y) / 2];
    pen.layer = `verdict ${who}`;
    pen.put(x, y, pen.enter(verdict + (who === viewer ? 0 : 0.3)), () => pen.chip(text, x, y, { size: 38, fill: hue, ink: inkOn(hue), align: "center" }));
  }
}
