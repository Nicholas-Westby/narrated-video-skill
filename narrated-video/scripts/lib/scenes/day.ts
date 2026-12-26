// A day on the face of a clock. The hand goes where the voice goes, also back in time, and beside it the day rolls along: what is spoken
// about stands large in the middle, what comes earlier is above it, and what comes later below. After a film by Codex.
import { brightness, mix } from "../canvas.ts";
import { inOutCubic, inOutSine } from "../clock.ts";
import { appointments, longShown } from "../day.ts";
import type { Pen, Point } from "../pen.ts";
import type { Item, Rect, Scene } from "../types.ts";
import { heading, lots, wide } from "./common.ts";

/** Seconds in which the hand gets to another time, and in which a minute gets from its place to the work that it is for. */
const [TURN, HOP] = [0.7, 0.6];
/** The height of a line that nobody speaks about, and its letters. */
const [LINE, SMALL] = [68, 42];
const clamp = (x: number) => Math.max(0, Math.min(1, x));
/** From the sun (0) to the moon (1), at a minute that may be on the next day. */
const moonAt = (minute: number): number => {
  const m = minute % 1440;
  return m < 720 ? 1 - clamp((m - 290) / 70) : clamp((m - 1050) / 60);
};
const between = (a: number, b: number, share: number) => a + (b - a) * share;

/** What stands beside the clock, from the morning to the evening: what has to be done before a time stands above it. */
export const reelOf = (scene: Scene): Item[] => [...appointments(scene).flatMap((one) => [
  ...scene.items.filter(({ gate }) => gate === one), one, ...scene.items.filter(({ gap }) => gap?.from === one),
]), ...scene.items.filter(({ verb }) => verb === "free")];

/** The minutes of a gap in rows of a quarter of an hour; of a long one, every dot is five minutes and every row an hour. */
const dotsOf = ({ minutes }: NonNullable<Item["gap"]>) => (minutes > 120 ? { count: Math.ceil(minutes / 5), cols: 12, each: 5 } : { count: minutes, cols: 15, each: 1 });

export function day(pen: Pen, scene: Scene, area: Rect): void {
  const { look, W, H } = pen;
  const rows = reelOf(scene);
  const focus = scene.focus ?? [];
  // the first thing is there when the film opens
  const began = (t: number, i: number, seconds: number, ease = inOutCubic) => (i || scene.index ? pen.p(t, seconds, ease) : 1);
  const came = focus.map(({ t }, i) => began(t, i, TURN));
  const share = came.map((p, i) => p - (came[i + 1] ?? 0));
  const on = (test: (item?: Item) => boolean) => focus.reduce((sum, { item }, i) => sum + (test(item) ? share[i] : 0), 0);
  const all = on((item) => !item) + (1 - (came[0] ?? 0));

  let dark = false;
  const nights = focus.map(({ item }) => (dark = item?.verb === "free" ? dark || /evening|night/i.test(item.label) : item?.clock ? moonAt(item.clock.at) === 1 : dark));
  const night = clamp(nights.reduce((sum, is, i) => sum + (Number(is) - Number(nights[i - 1] ?? false)) * began(focus[i].t, i, 1.5, inOutSine), 0));
  const bright = brightness(look.bg[0]) > 0.25;
  const beside = wide(pen);
  // where the list needs the room at the end, the clock makes some
  const R = beside ? Math.min(392, area.h / 2 - 8) : Math.min(area.w * 0.27, area.h * 0.22) * (1 - 0.4 * all);
  const sheet = beside ? { ...area, x: area.x + 2 * R + 110, w: area.w - 2 * R - 110 } : area;
  pen.layer = "scenery";
  if (night) pen.put(0, 0, { a: night }, () => {
    if (bright) pen.box({ x: 0, y: 0, w: W, h: H }, 0, pen.fade([0, 0], [0, H], ["#0E1C38", "#1D4263", "#4B7D8E"]));
    const lot = lots(7);
    for (let i = 0; i < 60; i++) {
      const [x, y, r] = [lot() * W, lot() * H * 0.72, 1.6 + lot() * 2.6];
      // a star in front of a word would be a dot too many
      if (x < sheet.x - 24 || x > sheet.x + sheet.w * 0.8 || y < area.y - 20) pen.disc(x, y, r, { fill: "rgba(255,248,224,0.75)" });
    }
  });
  // the ink changes quickly in the middle, or it would be as grey as the ground for a while
  const tint = (day: string, dusk: string) => (bright && night ? mix(day, dusk, clamp((night - 0.38) / 0.24)) : day);
  pen.look = { ...look, ink: tint(look.ink, "#FFF8E6"), sub: tint(look.sub, "#C9D4E0"), mark: tint(look.mark, "#FFD27A"), good: tint(look.good, "#8FE3B4") };

  let box = heading(pen, scene, sheet);
  const [cx, cy] = beside ? [area.x + R + 6, area.y + area.h / 2] : [area.x + area.w / 2, box.y + R + 6];
  if (!beside) box = { ...box, y: box.y + 2 * R + 40, h: box.h - 2 * R - 40 };

  // ---- the clock
  const first = appointments(scene)[0]?.clock!.at ?? 540;
  // half a day later, the hand is at the same place again: a long day winds inwards
  const last = Math.max(...appointments(scene).map(({ clock }) => clock!.to ?? clock!.at));
  const ring = (minute: number) => R - (last - first > 660 ? ((minute - first) / 720) * R * 0.13 : 0);
  const at = (minute: number, r: number): Point => [cx + Math.sin((minute / 360) * Math.PI) * r, cy - Math.cos((minute / 360) * Math.PI) * r];
  const arc = (from: number, to: number, color: string, width: number) => {
    const n = Math.ceil(Math.abs(to - from) / 6) + 1;
    if (Math.abs(to - from) > 0.5) pen.line(Array.from({ length: n + 1 }, (_, i) => at(between(from, to, i / n), ring(between(from, to, i / n)))), { color, width });
  };
  const wedge = (from: number, to: number, color: string, alpha: number) => {
    if (alpha > 0.01 && to - from > 0.5) pen.put(0, 0, { a: alpha }, () => pen.shape([[cx, cy], ...Array.from({ length: 41 }, (_, i) => at(between(from, to, i / 40), R * 0.86))], color));
  };
  /** From when to when the hand runs through a gap: it is through when the voice has said how long it is. */
  const runs = ({ item, t }: (typeof focus)[number]): [from: number, seconds: number] => [t + TURN * 0.7, Math.max(0.9, (item!.heard || t) - t - TURN * 0.7)];
  const swept = (i: number) => pen.p(...runs(focus[i]), inOutSine);
  const minute = (i: number): number => {
    const { item, over } = focus[i];
    return item?.gap ? item.gap.at + item.gap.minutes * swept(i) : (over ? item?.clock?.to : undefined) ?? item?.clock?.at ?? item?.gate?.clock!.at ?? (i ? minute(i - 1) : first);
  };
  const now = focus.reduce((sum, _, i) => sum + (i ? (minute(i) - minute(i - 1)) * came[i] : minute(0)), 0);
  const seen = (item: Item) => (item === focus[0]?.item && !scene.index ? 1 : pen.p(item.gate && !item.clock ? groupOf(item) : item.cue, TURN * 0.7, inOutCubic));
  const groupOf = (step: Item) => Math.min(...scene.items.filter(({ gate }) => gate === step.gate).map(({ cue }) => cue));
  const lit = (item: Item) => on((x) => x === item);

  pen.layer = "clock";
  pen.put(cx, cy, scene.index ? pen.enter(scene.start + 0.1) : {}, () => {
    pen.disc(cx, cy, R, { fill: look.card });
    // while it is told what comes before a time, all of the day up to there; and the free time
    for (const gate of new Set(rows.flatMap(({ gate }) => gate ?? []))) wedge(Math.min(first, gate.clock!.at - 60), gate.clock!.at, look.bad, 0.2 * on((x) => x?.gate === gate));
    rows.forEach((row) => {
      const i = focus.findIndex(({ item }) => item === row);
      if (row.gap && i >= 0) wedge(row.gap.at, row.gap.at + row.gap.minutes * swept(i), look.good, 0.2 + 0.2 * lit(row));
    });
    for (let i = 0; i < 48; i++) pen.line([at(i * 15, R * (i % 4 ? 0.955 : 0.9)), at(i * 15, R * 0.985)], { color: i % 4 ? look.sub : look.ink, width: i % 4 ? 3 : 7 });
    for (let i = 1; i <= 12; i++) pen.label(String(i), ...at(i * 60, R * 0.75), R * 0.155, { color: look.ink, family: look.head, weight: look.headWeight });
    const moon = moonAt(now) * (1 - night) + night;
    // opposite the hand, where it is never in the way
    const sun = (icon: string, a: number) => pen.put(0, 0, { a }, () => pen.icon(icon, ...at(now + 360, R * 0.42), R * 0.24, true));
    sun("☀️", 1 - moon);
    sun("🌙", moon);
    pen.disc(cx, cy, R, { stroke: look.ink, width: Math.max(8, look.edge * 2) });
    // the way that the hand has just come
    focus.forEach(({ t, item }, i) => {
      if (i && !item?.gap) pen.put(0, 0, { a: 0.55 * (1 - pen.p(t + 1.6, 0.6)) }, () => arc(minute(i - 1), minute(i - 1) + (minute(i) - minute(i - 1)) * came[i], look.mark, 14));
    });
    for (const row of rows) {
      if (row.gap) {
        const i = focus.findIndex(({ item }) => item === row);
        if (i >= 0) arc(row.gap.at, row.gap.at + row.gap.minutes * swept(i), look.good, 18);
      }
      if (row.clock?.to) pen.put(0, 0, { a: seen(row) }, () => arc(row.clock!.at, row.clock!.at + (row.clock!.to! - row.clock!.at) * seen(row), look.ink, 24));
    }
    for (const row of rows) if (row.clock) {
      const gate = scene.items.some((x) => x.gate === row);
      const w = Math.max(lit(row), on((x) => x?.gate === row));
      pen.place(...at(row.clock.at, ring(row.clock.at)), () => {
        pen.disc(0, 0, 25, { fill: look.card });
        pen.disc(0, 0, 19, { fill: gate ? look.bad : w > 0.5 ? look.mark : look.ink });
      }, { scale: seen(row) * (1 + 0.45 * w) });
    }
    const hand = clamp(focus.length ? 1 - on((x) => !x || x.verb === "free") : 0) * (scene.index ? came[0] : 1);
    pen.put(0, 0, { a: hand }, () => {
      const color = on((x) => Boolean(x?.gap)) > 0.5 ? look.good : on((x) => rows.some(({ gate }) => gate && gate === (x?.gate ?? x))) > 0.5 ? look.bad : look.mark;
      pen.shape([at(now + 360, R * 0.13), at(now - 180, R * 0.034), at(now, R * 0.64), at(now + 180, R * 0.034)], color);
    });
    pen.disc(cx, cy, R * 0.075, { fill: look.ink });
    pen.disc(cx, cy, R * 0.03, { fill: look.card });
  });

  // ---- the day beside it
  const { ink, sub, mark, good } = pen.look;
  const [body, strong] = [{ size: SMALL, weight: 650 } as const, { family: look.head, weight: look.headWeight } as const];
  const times = rows.flatMap(({ when }) => (when ? [when] : []));
  // names begin behind the longest time
  const col = Math.max(110, ...times.map((when) => pen.width(when, { ...body, weight: 750 }))) + 34;
  const name = { size: 76, min: 42, weight: 800, lines: 2, lh: 1.08 } as const;
  const note = { size: 50, min: 30, weight: 650, lines: 2, lh: 1.12 } as const;
  const under = (row: Item) => row.detail || (row.clock?.to ? `${row.when} – ${row.clock.written}` : "");
  const room = { w: box.w, h: 160 };
  /** How high each line is when it is large, and its parts. */
  const parts = rows.map((row) => {
    if (row.clock) {
      const [title, below] = [pen.fit(row.label || row.icon, room, name).height, under(row) ? pen.fit(under(row), { w: box.w, h: 110 }, note).height + 12 : 0];
      return { title, below, high: 146 + title + below + 30 };
    }
    if (row.gap) {
      const { count, cols } = dotsOf(row.gap);
      const pitch = Math.min(46, box.w / cols);
      return { title: 0, below: Math.ceil(count / cols) * Math.min(42, pitch), high: 196 + Math.ceil(count / cols) * Math.min(42, pitch) };
    }
    const title = pen.fit(row.label, { w: box.w - 100, h: 150 }, { ...name, size: row.verb === "free" ? 104 : 68 }).height;
    return { title, below: 0, high: title + (row.verb === "free" ? 78 : 48) };
  });
  const lights = rows.map(lit);
  /** How far a minute has come to be the number of this step. */
  const given = (step: Item, late: number, seconds: number) => rows.reduce((p, { gap }) => (gap?.goes?.item === step ? pen.p(gap.goes.t + late, seconds) : p), 0);
  const shown = rows.map(seen);
  // all of it at once has to fit
  const total = shown.reduce((sum, v) => sum + v * LINE, 0);
  const tight = between(1, Math.min(1, box.h / Math.max(1, total)), all);
  const highs = rows.map((_, i) => shown[i] * between(LINE * tight, parts[i].high, lights[i]));
  const tops = highs.map((_, i) => highs.slice(0, i).reduce((a, b) => a + b, 0));
  const whole = highs.reduce((a, b) => a + b, 0);
  const middle = rows.reduce((sum, _, i) => sum + lights[i] * (tops[i] + highs[i] / 2), all * (whole / 2));
  const centre = box.y + box.h / 2;
  const places = rows.map((_, i) => centre + tops[i] + highs[i] / 2 - middle);
  const inside = (y: number) => clamp((y - box.y + 6) / 44) * clamp((box.y + box.h + 6 - y) / 44);

  const later: (() => void)[] = [];
  rows.forEach((row, i) => {
    // a line needs its room before it can be read
    const [y, w, a] = [places[i], lights[i], clamp(shown[i] * 1.7 - 0.7) * inside(places[i])];
    if (a <= 0.01) return;
    pen.layer = `line ${i + 1}`;
    const { title, below, high } = parts[i];
    const x = box.x;
    const small = (draw: () => void) => pen.put(x, y, { a: a * clamp(1 - w * 2.2), k: tight * (1 + 0.5 * w) }, draw);
    const large = (draw: () => void) => pen.put(x, y, { a: a * clamp(w * 1.8 - 0.8), k: 0.6 + 0.4 * w }, draw);
    const top = y - high / 2;
    // what has not been told yet is there as a gap to be filled
    const told = row.gate ? (row === focus[0]?.item && !scene.index ? 1 : pen.p(row.cue, 0.4)) : 1;
    if (row.clock) {
      small(() => {
        pen.text(row.when!, x + col - 34, y, { ...body, weight: 750, align: "right", color: sub });
        pen.label(row.label || row.icon, x + col, y, SMALL, { weight: 650, align: "left", color: ink, fit: box.w - col });
      });
      large(() => {
        const [, hour, half = ""] = /^([\d:]+)(?: ([AP]M))?$/.exec(row.when!) ?? [row.when!, row.when!];
        const hue = rows.some(({ gate }) => gate === row) ? pen.look.bad : mark;
        const wide = pen.text(hour, x - 5, top + 76, { size: 150, ...strong, color: hue });
        if (half) pen.text(half, x + wide + 14, top + 106, { size: 56, ...strong, color: hue });
        if (row.icon && row.label) pen.icon(row.icon, x + wide + (half ? 150 : 82), top + 74, 108);
        pen.block(row.label || row.icon, { x, y: top + 150, ...room, h: title }, { ...name, color: ink });
        if (below) pen.put(x, y, { a: row.detail && row.noted !== undefined ? pen.p(row.noted, 0.35) : 1 }, () => pen.block(under(row), { x, y: top + 162 + title, w: box.w, h: below }, { ...note, color: row.detail ? mark : sub }));
      });
    } else if (row.gate) {
      const steps = rows.filter(({ gate }) => gate === row.gate);
      const bx = x + 38;
      const r = between(23, 38, w) * (w ? 1 : tight) * (1 + 0.34 * Math.sin(Math.PI * given(row, HOP * 0.86, 0.34)));
      const hue = given(row, HOP * 0.86, 0.1) > 0.5 ? good : w > 0.5 ? mark : sub;
      // down to what it has to be done before
      if (rows[i + 1]) pen.put(0, 0, { a: a * 0.8 }, () => pen.line([[bx, y + r + 4], [bx, places[i + 1] - (rows[i + 1].gate ? between(23, 38, lights[i + 1]) + 4 : between(28, parts[i + 1].high / 2 - 6, lights[i + 1]))]], { color: sub, width: 4 }));
      pen.put(0, 0, { a: a * (1 - told) }, () => {
        pen.disc(bx, y, r, { stroke: sub, width: 3 });
        pen.line([[x + col, y], [x + col + 260, y]], { color: sub, width: 4, dash: [16, 18] });
      });
      pen.put(0, 0, { a: a * told }, () => {
        pen.disc(bx, y, r, { fill: hue });
        pen.label(String(steps.indexOf(row) + 1), bx, y, r * 1.2, { color: brightness(hue) > 0.3 ? "#15181F" : "#FFFFFF", weight: 800 });
      });
      if (told) {
        small(() => pen.put(0, 0, { a: told }, () => pen.label(row.label, x + col, y, SMALL, { weight: 650, align: "left", color: ink, fit: box.w - col })));
        large(() => pen.put(0, 0, { a: told }, () => pen.block(row.label, { x: x + 100, y: y - title / 2, w: box.w - 100, h: title }, { ...name, size: 68, color: ink })));
      }
    } else if (row.gap) {
      const { count, cols, each } = dotsOf(row.gap);
      const [from, seconds] = runs(focus.find(({ item }) => item === row) ?? { item: row, t: row.cue });
      // it never says less than the voice does: where that begins at once with the number, only the dots are counted
      const atOnce = row.heard - from < 0.8;
      const p = atOnce ? 1 : pen.p(from, seconds, inOutSine);
      small(() => pen.label(row.label, x + col, y, SMALL, { weight: 750, align: "left", color: good, fit: box.w - col }));
      large(() => {
        pen.put(0, 0, { a: atOnce ? pen.p(row.noted ?? row.cue, 0.2) : 1 }, () => pen.label(p < 1 ? longShown(Math.round((row.gap!.minutes * p) / each) * each, row.gap!.minutes) : row.label, x - 3, top + 62, 118, { ...strong, align: "left", color: good, fit: box.w }));
        pen.text(`${row.gap!.since} – ${row.gap!.to.when}${each > 1 ? ", one dot is 5 minutes" : ""}`, x, top + 146, { size: 40, weight: 650, color: sub });
      });
      // each minute walks off the clock and sits down
      const pitch = Math.min(46, box.w / cols);
      const high = Math.min(42, pitch);
      const lines = Math.ceil(count / cols);
      const tiny = Math.min((col - 40) / cols, 36 / lines);
      for (let n = 0; n < count; n++) {
        // when the hand has passed it, which begins and ends its way slowly
        const leaves = from + (seconds * Math.acos(1 - (2 * (n + 0.5)) / count)) / Math.PI;
        if (!pen.clock.past(leaves)) break;
        const p = pen.p(leaves, 0.6, inOutSine);
        // the last one goes on to what it is for, and becomes its number
        const { goes } = row.gap;
        const step = goes && n === count - 1 && pen.clock.past(goes.t) ? rows.indexOf(goes.item) : -1;
        const when = row.gap.at + (n + 0.5) * each;
        const [u, v] = at(when, ring(when));
        const [colAt, line] = [n % cols, Math.floor(n / cols)];
        const seat: Point = [between(x + (colAt + 0.5) * tiny, x + (colAt + 0.4) * pitch, w), between(y + (line + 0.5 - lines / 2) * tiny, top + 194 + (line + 0.4) * high, w)];
        if (step >= 0 && inside(places[step]) * a > 0.5) {
          const hop = pen.p(goes!.t, HOP, inOutSine);
          if (hop < 1) later.push(() => pen.disc(between(seat[0], x + 38, hop), between(seat[1], places[step], hop) - Math.sin(Math.PI * hop) * 74, between(between(tiny * 0.36, 14.5, w), 23, hop), { fill: good }));
          continue;
        }
        const fly = p < 1 ? 1 : a;
        if (fly > 0.02) pen.put(0, 0, { a: fly }, () => pen.disc(between(u, seat[0], p), between(v, seat[1], p) - Math.sin(Math.PI * p) * 60, between(7, between(tiny * 0.36, 14.5, w), p), { fill: good }));
      }
    } else {
      small(() => pen.label(row.label, x + col, y, SMALL, { weight: 750, align: "left", color: good, fit: box.w - col }));
      large(() => pen.block(row.label, { x, y: y - title / 2, w: box.w, h: title }, { ...name, size: 104, family: look.head, weight: look.headWeight, color: good }));
    }
  });
  for (const draw of later) draw();
  pen.look = look;
}
