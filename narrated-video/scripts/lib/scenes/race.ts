// Lanes on one clock. All of them start together, and the clock runs while the voice speaks: who has to wait can be seen
// while it happens, not read afterwards. Where the lanes are far apart (a memory access and a trip around the world), the
// clock runs faster and faster and the scale shrinks with it, until what was a whole lane is a speck.
import { mix } from "../canvas.ts";
import { onOneScale } from "../numbers.ts";
import type { Pen } from "../pen.ts";
import type { Item, Rect, Scene } from "../types.ts";
import { early, heading, inkOn, wide, sourceLine } from "./common.ts";

/** Lanes that differ by more than this do not fit on one scale. */
const FAR = 12;
/** How much of the track the clock has used when the scale begins to shrink. */
const FULL = 0.84;

interface Race {
  lanes: { item: Item; total: number; /** Where each leg ends. */ ends: number[] }[];
  longest: number;
  /** The scale shrinks while the clock runs. */
  far: boolean;
  say: (value: number, places?: number) => string;
  round?: number[];
  /** The leg that `follow:` names, in each lane; -1 where it is missing. */
  followed: number[];
  /** Which lanes keep the colour once all are through: those that `win:` names, or else the fastest, if it is about time. */
  best: boolean[];
}
const races = new WeakMap<Scene, Race>();
export function raceOf(scene: Scene): Race | { wrong: string; fix: string } {
  const known = races.get(scene);
  if (known) return known;
  const legs = scene.items.flatMap((item) => item.legs!);
  const scale = onOneScale(legs.map(({ written }) => written), scene.opts.unit);
  if ("wrong" in scale) return scale;
  legs.forEach((leg, i) => (leg.value = scale.values[i]));
  const lanes = scene.items.map((item) => {
    let sum = 0;
    const ends = item.legs!.map(({ value }) => (sum += value));
    return { item, total: sum, ends };
  });
  const [longest, shortest] = [Math.max(...lanes.map(({ total }) => total)), Math.min(...lanes.map(({ total }) => total))];
  const who = scene.opts.follow?.toLowerCase();
  const wins = scene.opts.win?.toLowerCase();
  const all = shortest === longest || wins === "none" || (!wins && !scale.time);
  const best = lanes.map(({ item, total }) => all || (wins ? item.label.toLowerCase() === wins : total === shortest));
  const race = { lanes, longest, best, far: longest / shortest > FAR, say: scale.say, round: scale.round, followed: scene.items.map(({ legs }) => (who ? legs!.findIndex(({ label }) => label.toLowerCase() === who) : -1)) };
  races.set(scene, race);
  return race;
}

/** When the clock shows what: at the marks, or else from the first word to the last one. Where the scale shrinks, each lane is
 *  through when it is spoken of. */
export function pinsOf(scene: Scene, race: Race): { t: number; value: number }[] {
  const { lanes, longest, far } = race;
  const end = Math.max(scene.start + 2, Math.min(scene.end - 0.9, Math.max(scene.spoken[1] - 0.4, scene.start + 2)));
  let pins = scene.pins.map(({ t, value }) => ({ t, value: Math.min(value, longest) })).sort((a, b) => a.t - b.t);
  const slow = Math.min(...lanes.map(({ total }) => total)) / 5;
  if (far) {
    // about when its amount is said, so that the run can be watched while the voice speaks of it
    const after = (cue: number) => Math.min(scene.spoken[1], ...lanes.map(({ item }) => item.cue).filter((other) => other > cue));
    const told = lanes.map(({ item, total }) => ({ t: item.cue + Math.min(2.4, Math.max(0.2, (after(item.cue) - item.cue) * 0.5)), value: total })).filter(({ t }) => Number.isFinite(t)).sort((a, b) => a.value - b.value);
    // only if they are told in that order, too
    if (!pins.some(({ value }) => value > 0) && told.every(({ t }, i) => !i || t > told[i - 1].t + 0.4)) pins = [...pins, ...told.filter(({ t }) => !pins.length || t > pins[0].t + 0.4)];
    pins = pins.map(({ t, value }) => ({ t, value: Math.max(value, slow) }));
  }
  if (!pins.length || pins[0].value > (far ? slow : 0)) pins.unshift({ t: Math.min(Math.max(scene.start + 0.5, scene.spoken[0]), (pins[0]?.t ?? Infinity) - 0.6), value: far ? slow : 0 });
  if (pins.at(-1)!.value < longest) pins.push({ t: Math.max(end, pins.at(-1)!.t + 1.2), value: longest });
  return pins;
}

/** What the clock shows at `t`. */
function clockAt(pins: ReturnType<typeof pinsOf>, far: boolean, p: (from: number, long: number) => number): number {
  let value = pins[0].value;
  pins.slice(1).forEach((pin, i) => {
    const share = p(pins[i].t, pin.t - pins[i].t);
    if (share) value = far ? pins[i].value * (pin.value / pins[i].value) ** share : pins[i].value + (pin.value - pins[i].value) * share;
  });
  return value;
}
/** When the clock gets to `value`. */
function whenAt(pins: ReturnType<typeof pinsOf>, far: boolean, value: number): number {
  const i = Math.max(1, pins.findIndex((pin) => pin.value >= value * 0.999999));
  const [a, b] = [pins[i - 1], pins[i]];
  if (a.value === b.value) return b.t;
  return a.t + (b.t - a.t) * (far ? Math.log(value / a.value) / Math.log(b.value / a.value) : (value - a.value) / (b.value - a.value));
}

/** When something is through: every leg, for the ear and for the sheet. */
export function finishes(scene: Scene): { t: number; followed: boolean; last: boolean }[] {
  const race = raceOf(scene);
  if ("wrong" in race || !scene.items.length) return [];
  const pins = pinsOf(scene, race);
  return race.lanes.flatMap(({ ends }, i) => ends.map((end, k) => ({ t: whenAt(pins, race.far, end), followed: race.followed[i] === k, last: k === ends.length - 1, idle: scene.items[i].legs![k].idle }))).filter(({ idle }) => !idle);
}

/** While the clock runs. */
export function runOf(scene: Scene): { from: number; long: number }[] {
  const race = raceOf(scene);
  if ("wrong" in race || !scene.items.length) return [];
  const pins = pinsOf(scene, race);
  return [{ from: pins[0].t, long: pins.at(-1)!.t - pins[0].t }];
}

/** What the clock shows, in so many digits that the number does not flicker. */
const shows = ({ far, say, longest }: Race, now: number) => (far ? say(now) : say(now, longest >= 20 ? 0 : longest >= 2 ? 1 : 2));

/** The clock as something to turn: what it shows from moment to moment, and whenever something is through. */
export function turns(scene: Scene, fps: number): { t: number; says: string }[] {
  const race = raceOf(scene);
  if ("wrong" in race || !scene.items.length) return [];
  const pins = pinsOf(scene, race);
  const [from, long] = [pins[0].t, pins.at(-1)!.t - pins[0].t];
  const steps = Math.min(80, Math.max(10, Math.round(long / 0.15)));
  const ends = finishes(scene).map(({ t }) => t);
  const even = Array.from({ length: steps + 1 }, (_, i) => from + (long * i) / steps).filter((t) => !ends.some((end) => Math.abs(end - t) < long / steps / 2));
  return [...new Set([...even, ...ends])].sort((a, b) => a - b).map((wanted) => {
    // what is said beside the dial is what the clock shows in that very frame
    const t = Math.min(Math.ceil((wanted + (wanted >= from + long ? 0.3 : 0)) * fps + 0.01) / fps, scene.end - 1 / fps);
    return { t: t + 0.3 / fps, says: shows(race, clockAt(pins, race.far, (start, dur) => Math.min(1, Math.max(0, (t - start) / (dur || 1))))) };
  });
}

/** Round steps for a scale: 1, 2 or 5 times a power of ten, or what is round for hours and days. */
export const step = (span: number, round: number[] = []): number => {
  const known = span > 0.5 && round.find((x) => x >= span * 0.999);
  if (known) return known;
  const power = 10 ** Math.floor(Math.log10(span));
  return power * ([1, 2, 5].find((x) => x * power >= span * 0.999) ?? 10);
};

export function race(pen: Pen, scene: Scene, area: Rect): void {
  const { look, g } = pen;
  let box = heading(pen, scene, area);
  if (scene.opts.source) box = { ...box, h: box.h - 50 };
  const found = raceOf(scene);
  if ("wrong" in found) return;
  const { lanes, longest, far, say, followed, best } = found;
  const pins = pinsOf(scene, found);
  const now = clockAt(pins, far, (from, long) => pen.p(from, long, "linear"));
  const following = followed.some((leg) => leg >= 0);
  // on a wide picture the names stand beside the lanes, else above them
  const beside = wide(pen);
  const name = { size: 42, min: 28, weight: 700, lines: 2, lh: 1.08 } as const;
  const pictured = scene.items.some((item) => item.icon) ? 84 : 0;
  const names = beside ? Math.min(box.w * 0.3, Math.max(...scene.items.map((item) => pen.width(item.label, name))) + 44) + pictured : 0;
  const values = Math.max(...lanes.map(({ total }) => pen.width(say(total), { size: 44, weight: 800 })), 60);
  const [x0, x1] = [box.x + names, box.x + box.w - (following ? 40 : Math.max(0, values + 24 - (beside ? 70 : 34)))];
  const whole = far ? now / FULL : longest;
  const x = (value: number) => x0 + (Math.min(value, whole) / whole) * (x1 - x0);
  const row = Math.min(beside ? 190 : 230, (box.h - 150) / lanes.length);
  const top = box.y + 84 + Math.max(0, box.h - 150 - row * lanes.length) / 2;
  const bottom = top + row * lanes.length;
  const thick = Math.min(78, row * (beside ? 0.46 : 0.36));
  // above a lane is the result of whoever is followed, or, on an upright picture, the name; then the result is below it
  const middle = (i: number) => top + row * (i + (beside ? 0.56 : following ? 0.52 : 0.68));
  const flag = (y: number) => (beside ? y - thick / 2 - 34 : y + thick / 2 + 34);
  const opened = scene.index ? pen.p(scene.start + 0.15, 0.5) : 1;

  // the scale: its lines wander to the left where it shrinks
  const every = step(whole / (beside ? 7 : 4), found.round);
  pen.layer = "scale";
  const tick = (value: number, a: number) => {
    if (a <= 0.02) return;
    pen.put(0, 0, { a: a * opened }, () => {
      g.fillStyle = look.line;
      g.fillRect(x(value) - 1.5, top - 6, 3, bottom - top + 12);
      const text = say(value);
      if (value && pen.width(text, { size: 28 }) < x(every) - x0 - 16) pen.text(text, x(value), bottom + 34, { size: 28, weight: 500, color: look.sub, align: "center" });
    });
  };
  for (let value = 0; value <= (far ? now : whole) * 1.0001; value += every) tick(value, 1);

  const going = pen.p(pins[0].t - 0.1, 0.3) * (1 - pen.p(pins.at(-1)!.t + 0.25, 0.4));
  /** What the line of the clock passes behind: names over their lanes, and results. */
  const results: (() => void)[] = [];
  lanes.forEach(({ item, total, ends }, i) => {
    const y = middle(i);
    const through = now >= total * 0.999999;
    const called = () => {
      pen.layer = `lane ${i + 1}`;
      const a = early(pen, scene, item.cue);
      const r = { x: box.x + pictured, y: y - thick / 2 - 66, w: box.w - pictured, h: 54 };
      // no line shows through it, however faint the name still is
      if (!beside) pen.put(0, 0, { a: Math.min(1, a * 3) }, () => pen.box({ x: box.x - 8, y: r.y + 2, w: pictured + 18 + pen.fit(item.label, r, { ...name, lines: 1 }).width, h: 50 }, 8, look.bg[0]));
      pen.put(box.x, y, { a }, () => {
        if (item.icon) pen.icon(item.icon, box.x + 32, beside ? y : r.y + 26, beside ? 68 : 56);
        if (beside) pen.block(item.label, { x: box.x + pictured, y: y - row / 2 + 4, w: names - pictured - 34, h: row - 8 }, { ...name, valign: "middle" });
        else pen.block(item.label, r, { ...name, lines: 1, valign: "middle" });
      });
    };
    if (beside) called();
    else results.unshift(called);
    pen.put(0, 0, { a: opened * (1 - pen.p(whenAt(pins, far, total) - 0.1, 0.2)) }, () => pen.box({ x: x0, y: y - 4, w: x1 - x0, h: 8 }, 4, look.line));
    let from = 0;
    item.legs!.forEach((leg, k) => {
      const [a, b] = [x(from), x(Math.min(now, ends[k]))];
      const [begin, end] = [from, ends[k]];
      from = end;
      if (now <= begin && !(k === 0 && now > 0)) return;
      const mine = followed[i] === k;
      const gap = item.legs!.length > 1 ? 2 : 0;
      const r = { x: a + gap, y: y - thick / 2, w: Math.max(4, b - a - gap * 2), h: thick };
      pen.layer = `lane ${i + 1} leg ${k + 1}`;
      if (leg.idle) {
        pen.clip(r, () => {
          for (let at = r.x - thick; at < r.x + r.w; at += 22) pen.line([[at, r.y + thick], [at + thick, r.y]], { color: look.sub, width: 3 });
        });
        pen.box(r, 6, undefined, look.sub, 3);
      } else {
        // one colour for whoever is followed; without anybody, for the lanes that still run and for the first one through
        const quiet = mix(look.bg[0], look.sub, k % 2 ? 0.45 : 0.6);
        const strong = following ? mine : !through || best[i];
        const fill = strong ? (following ? look.hi : look.mark) : quiet;
        if (pen.hand) pen.box(r, 0, fill);
        else pen.box(r, Math.min(10, r.w / 2), fill);
        const ink = strong ? (following ? look.hiInk : inkOn(fill)) : inkOn(quiet);
        const style = { size: Math.min(36, thick * 0.6), weight: 700, color: ink };
        if (leg.label && pen.width(leg.label, style) < r.w - 16) pen.text(leg.label, (r.x + r.x + r.w) / 2, y, { ...style, align: "center" });
      }
      if (mine && now >= end * 0.999999) {
        // how long it took, right where it ended
        const t = whenAt(pins, far, end);
        results.push(() => pen.put(x(end), y - thick / 2, pen.enter(t), () => {
          pen.layer = `result ${i + 1}`;
          pen.line([[x(end), flag(y)], [x(end), y]], { color: look.hi, width: 5 });
          const text = `${leg.label}: ${say(end)}`;
          const wide = pen.width(text, { size: 34, weight: 700 }) + 40;
          pen.chip(text, Math.max(x0 + wide / 2, Math.min(x1 + 30 - wide / 2, x(end))), flag(y), { size: 34 });
        }));
      }
    });
    if (through && !following) {
      const t = whenAt(pins, far, total);
      results.push(() => pen.put(x(total), y, { a: pen.p(t, 0.25) }, () => {
        pen.layer = `result ${i + 1}`;
        const style = { size: 40 + 8 * (1 - pen.p(t + 0.5, 0.5)), weight: 800, color: best[i] ? look.mark : look.ink };
        // the line of the clock passes behind it
        if (going) pen.box({ x: x(total) + 10, y: y - 28, w: pen.width(say(total), style) + 20, h: 56 }, 8, look.bg[0]);
        pen.text(say(total), x(total) + 20, y, style);
      }));
    }
  });

  // what the clock shows now
  if (going) {
    const at = x(now);
    const text = shows(found, now);
    const half = pen.width(text, { size: 54, weight: 800 }) / 2;
    pen.layer = "clock";
    pen.put(0, 0, { a: going }, () => {
      pen.line([[at, top - 30], [at, bottom + 4]], { color: look.ink, width: 4 });
      pen.text(text, Math.max(box.x + half, Math.min(box.x + box.w - half, at)), top - 62, { size: 54, weight: 800, align: "center" });
    });
  }
  for (const show of results) show();
  sourceLine(pen, scene, area);
}
