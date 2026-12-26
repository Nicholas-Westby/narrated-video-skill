// A rule that becomes another one. The cases stand still, each at its own place on one side; where the rule sends them is the other side. When
// the rule changes, only those go whose outcome changes, and leave an empty outline behind. After a film by Codex.
import { brightness, mix } from "../canvas.ts";
import { GOES, TURNS, freshIn } from "../change.ts";
import { inOutCubic, linear, outBack, outCubic } from "../clock.ts";
import type { Pen, Point, TextStyle } from "../pen.ts";
import type { Item, Rect, Scene } from "../types.ts";
import { heading, inkOn, wide } from "./common.ts";

/** The colour of each outcome. They are only told apart: which one is good is for the voice to say. */
const huesOf = (pen: Pen) => [pen.look.hi, pen.look.alt, "#6F4DF0"];
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

export function change(pen: Pen, scene: Scene, area: Rect): void {
  const { look } = pen;
  const { items } = scene;
  const { old, now, sides, limit, told, t } = scene.change!;
  const box = heading(pen, scene, area);
  // the outcomes are rows, or columns where there is more room downwards
  const flat = wide(pen);
  const hues = huesOf(pen);
  const count = items.length;
  const come = scene.index ? pen.p(scene.start + 0.12, 0.45, outCubic) : 1;

  // where the rule stands, where the outcomes are, and what is left below them for how far the limit has moved
  const band = flat ? 132 : limit ? 214 : 190;
  const foot = flat && limit?.apart ? 62 : 0;
  const body: Rect = flat || !limit ? { x: box.x, y: box.y + band + 16, w: box.w, h: box.h - band - 16 - foot } : { x: box.x + band + 14, y: box.y, w: box.w - band - 14, h: box.h };
  const plate = flat ? Math.min(270, body.w * 0.17) : 108;
  const lanes = pen.cells(body, flat ? 1 : sides.length, flat ? sides.length : 1, 18);
  /** Where the cases stand, from the first to the last. */
  const [from, long] = flat ? [body.x + plate + 14, body.w - plate - 28] : [body.y + plate + 8, body.h - plate - 22];
  const slot = long / count;
  const size = flat ? { w: Math.min(330, slot - 26), h: Math.min(150, lanes[0].h - 54) } : { w: lanes[0].w - 40, h: Math.min(150, slot - 44) };
  const middle = (k: number, side: number): Point => {
    const lane = lanes[side];
    return flat ? [from + (k + 0.5) * slot, lane.y + lane.h / 2 - 8] : [lane.x + lane.w / 2, from + (k + 0.5) * slot - 8];
  };
  // the place of a limit, between those before it and those after it; where nobody is in between, both are in the same gap
  const gaps = limit ? limit.left.map((n, i) => from + slot * (n + (limit.left[0] === limit.left[1] ? (i ? -0.16 : 0.16) * (limit.up ? -1 : 1) : 0))) : [0, 0];
  const turned = pen.p(t, TURNS, inOutCubic);
  const wall = lerp(gaps[0], gaps[1], turned);
  const shown = pen.p(told, 0.4, outCubic);
  const [start, end] = flat ? [lanes[0].y, lanes.at(-1)!.y + lanes.at(-1)!.h] : [lanes[0].x, lanes.at(-1)!.x + lanes.at(-1)!.w];
  /** A part of the lanes between two places, across all of them or in one. */
  const part = (a: number, b: number, lane?: Rect): Rect => (flat ? { x: Math.min(a, b), y: lane?.y ?? start, w: Math.abs(b - a), h: lane?.h ?? end - start } : { x: lane?.x ?? start, y: Math.min(a, b), w: lane?.w ?? end - start, h: Math.abs(b - a) });

  pen.layer = "outcomes";
  sides.forEach((side, i) => {
    const lane = lanes[i];
    pen.put(lane.x, lane.y, { a: come }, () => {
      pen.put(lane.x, lane.y, { a: 0.1 }, () => pen.box(lane, look.radius, hues[i]));
      pen.box(lane, look.radius, undefined, look.line, 3);
      // where a limit rules, each outcome has its part
      if (limit && shown) {
        const near = (i === 0) !== limit.up;
        const whole = flat ? [lane.x + plate, lane.x + lane.w] : [lane.y + plate, lane.y + lane.h];
        const mine = part(near ? whole[0] : wall, near ? wall : whole[1], lane);
        pen.put(lane.x, lane.y, { a: 0.24 * shown }, () => pen.box({ x: mine.x + 5, y: mine.y + 5, w: mine.w - 10, h: mine.h - 10 }, look.radius * 0.7, hues[i]));
      }
      const name: Rect = flat ? { x: lane.x, y: lane.y, w: plate, h: lane.h } : { x: lane.x, y: lane.y, w: lane.w, h: plate };
      pen.box(name, look.radius, hues[i]);
      const ink = inkOn(hues[i]);
      const mark = side.icon ? (flat ? Math.min(92, lane.h * 0.42) : 66) : 0;
      const style = { size: flat ? 48 : 44, min: 28, weight: look.headWeight, family: look.head, lines: 2, lh: 1.08, align: "center" as const, valign: "middle" as const, color: ink };
      if (flat) {
        const text = { x: name.x + 16, y: name.y + 14 + (mark && mark + 4), w: name.w - 32, h: name.h - 28 - (mark && mark + 4) };
        if (mark) pen.icon(side.icon, name.x + name.w / 2, name.y + 16 + mark / 2, mark);
        pen.block(side.label, text, style);
      } else {
        if (mark) pen.icon(side.icon, name.x + 20 + mark / 2, name.y + name.h / 2, mark);
        pen.block(side.label, { x: name.x + 16 + mark, y: name.y + 8, w: name.w - 32 - mark, h: name.h - 16 }, style);
      }
    });
  });

  pen.layer = "rule";
  if (limit) bounds();
  else words();

  // first those who stay, so that whoever goes passes in front of them
  const away = (item: Item) => +(item.move!.from !== item.move!.to);
  for (const item of [...items].sort((x, y) => away(x) - away(y))) card(item, items.indexOf(item));

  /** A limit that moves: a gate on the line of the cases, and a wall below it. */
  function bounds(): void {
    const { written, apart } = limit!;
    const [before, after] = [old, now].map((rule, i) => rule.split(written[i]).map((x) => x.trim()));
    const seen = pen.p(scene.change!.shown, 0.4, outCubic);
    // a light falls on all that is no longer on the same side
    if (seen && gaps[0] !== gaps[1]) pen.put(0, 0, { a: (brightness(look.bg[0]) > 0.4 ? 0.5 : 0.16) * seen }, () => pen.box(part(gaps[0], gaps[1]), 0, "#FFFFFF"));
    const line = (at: number): Point[] => (flat ? [[at, box.y + band - 8], [at, end + 6]] : [[box.x + band - 8, at], [end + 4, at]]);
    if (turned) {
      pen.put(0, 0, { a: Math.min(1, turned * 3) }, () => {
        pen.line(line(gaps[0]), { color: look.sub, width: 4, dash: [4, 16] });
        const text = `was ${written[0]}`;
        const wideText = pen.width(text, { size: 34, weight: 600 });
        if (flat) pen.label(text, gaps[0], box.y + band - 36, 34, { weight: 600, color: look.sub, fit: slot - 20 });
        else pen.label(text, box.x + band / 2 - 6, gaps[0], 34, { weight: 600, color: look.sub, fit: Math.min(wideText, band - 24) });
      });
    }
    pen.put(0, 0, { a: shown }, () => {
      pen.line(line(wall), { color: look.ink, width: 7 });
      const w = flat ? Math.min(300, slot * 0.9) : band - 18;
      const h = flat ? 112 : Math.min(124, slot * 0.9);
      const at: Point = flat ? [wall, box.y + band / 2 - 8] : [box.x + band / 2 - 8, wall];
      pen.place(at[0], at[1], () => {
        const ink = inkOn(look.ink);
        const place = { x: -w / 2, y: -h / 2, w, h };
        pen.box(place, 16, look.ink);
        const [head, tail] = turned < 0.5 ? before : after;
        const [amount, small] = [turned < 0.5 ? written[0] : written[1], [head, tail].filter(Boolean).join(" … ")];
        const fold = Math.abs(1 - 2 * turned);
        if (small) pen.label(small, 0, tail && !head ? h * 0.27 : -h * 0.27, 29, { weight: 600, color: mix(ink, look.ink, 0.25), fit: w - 28 });
        pen.put(0, small ? (tail && !head ? -h * 0.14 : h * 0.16) : 0, { a: 0.15 + 0.85 * fold }, () => pen.label(amount, 0, small ? (tail && !head ? -h * 0.14 : h * 0.16) : 0, 54, { weight: look.headWeight, family: look.head, color: ink, fit: w - 28 }));
      }, { scale: 0.9 + 0.1 * shown });
    });
    if (seen && foot && apart && gaps[0] !== gaps[1]) pen.put(0, 0, { a: seen }, () => {
      const y = end + 22;
      const [a, b] = [Math.min(...gaps), Math.max(...gaps)];
      const mid = (a + b) / 2;
      const [w] = [pen.width(apart, { size: 38, weight: 800 }) + 36];
      for (const [x0, x1] of [[mid - w / 2, a + 4], [mid + w / 2, b - 4]]) if ((x1 - x0) * (x0 - mid) > 0) {
        pen.line([[x0, y + 14], [x1, y + 14]], { color: look.mark, width: 5, p: seen });
        pen.line([[x1, y + 2], [x1, y + 26]], { color: look.mark, width: 5 });
      }
      pen.label(apart, mid, y + 14, 38, { weight: 800, color: look.mark });
    });
  }

  /** A rule in words: the old one makes room for the new one, and what is new in it stands out. */
  function words(): void {
    const r: Rect = { x: box.x, y: box.y, w: box.w, h: band };
    pen.put(r.x, r.y, { a: come }, () => pen.card(r, { active: pen.p(t, 0.3) * (1 - pen.p(t + 1.8, 0.5)) }));
    const strong: TextStyle = { size: flat ? 54 : 50, weight: look.headWeight, family: look.head };
    const room = r.w - 72;
    const one = (text: string) => Math.min(1, room / pen.width(text, strong));
    // one line if that is not too small, and otherwise two
    const big = strong.size * Math.max(0.62, Math.min(one(old), one(now)));
    const lines = Math.min(one(old), one(now)) < 0.62 ? 2 : 1;
    const y = r.y + r.h / 2;
    const up = pen.p(t, 0.5, inOutCubic);
    const small = Math.min(36, big) / big;
    const above = r.y + (flat ? 34 : 44);
    if (shown) pen.place(r.x + r.w / 2, lerp(y, above, up), () => {
      const width = Math.min(room, pen.width(old, { ...strong, size: big }));
      if (lines > 1 && up < 1) pen.block(old, { x: -room / 2, y: -r.h / 2 + 12, w: room, h: r.h - 24 }, { ...strong, size: big, min: 26, lines: 2, align: "center", valign: "middle", color: mix(look.ink, look.sub, up) });
      else pen.label(old, 0, 0, big, { ...strong, fit: room / (lines > 1 ? small : 1), color: mix(look.ink, look.sub, up) });
      if (up) pen.line([[-width / 2 - 8, 0], [width / 2 + 8, 0]], { p: up, color: look.bad, width: 5 / small });
    }, { scale: lerp(1, small, up), alpha: shown });
    const arrives = pen.enter(t + 0.3);
    if (!arrives.a) return;
    // each new word stands out from when it is said
    const { heard } = scene.change!;
    const fresh = freshIn(scene.change!);
    const below: Rect = { x: r.x + 36, y: r.y + r.h * (flat ? 0.4 : 0.36), w: room, h: r.h * (flat ? 0.56 : 0.6) };
    const set = lines > 1 ? pen.fit(now, below, { ...strong, size: big, min: 26, lines: 2, align: "center" }) : { size: big * Math.min(1, room / pen.width(now, { ...strong, size: big })), lines: [now], lh: 1 };
    const style = { ...strong, size: set.size };
    const space = pen.width("a b", style) - pen.width("ab", style);
    let n = 0;
    pen.put(r.x + r.w / 2, below.y + below.h / 2, arrives, () => set.lines.forEach((line, i) => {
      let x = r.x + r.w / 2 - pen.width(line, style) / 2;
      for (const word of line.split(/\s+/)) {
        const lit = !fresh[n] ? 0 : heard ? pen.p(heard[n], 0.3, outCubic) : 1;
        x += pen.text(word, x, below.y + below.h / 2 + (i - (set.lines.length - 1) / 2) * set.size * set.lh, { ...style, color: fresh[n] ? mix(mix(look.ink, look.card, 0.5), look.mark, lit) : look.ink }) + space;
        n++;
      }
    }));
  }

  function card(item: Item, k: number): void {
    const { move, icon, label, written } = item;
    const [goes, here] = [move!.from !== move!.to, middle(k, move!.from)];
    // it waits where the rule stands, until the rule is told
    const queue: Point = flat ? [here[0], limit ? box.y + band / 2 : lanes[0].y] : limit ? [box.x + band / 2, here[1]] : [lanes[0].x + size.w * 0.32, here[1]];
    const falls = pen.p(item.cue, 0.5, pen.motion === "calm" ? outCubic : outBack);
    const way = goes ? pen.p(move!.t, GOES, inOutCubic) : 0;
    const there = middle(k, move!.to);
    const [x0, y0]: Point = [lerp(queue[0], here[0], falls), lerp(queue[1], here[1], falls)];
    const at: Point = [lerp(x0, there[0], way), lerp(y0, there[1], way)];
    const r: Rect = { x: -size.w / 2, y: -size.h / 2, w: size.w, h: size.h };
    pen.layer = `case ${k + 1}`;
    if (way) {
      // what is left where it was
      pen.place(here[0], here[1], () => {
        pen.line([[r.x + 14, r.y], [r.x + r.w - 14, r.y], [r.x + r.w, r.y + 14], [r.x + r.w, r.y + r.h - 14], [r.x + r.w - 14, r.y + r.h], [r.x + 14, r.y + r.h], [r.x, r.y + r.h - 14], [r.x, r.y + 14], [r.x + 14, r.y]], { color: look.sub, width: 4, dash: [6, 14] });
      }, { alpha: Math.min(1, way * 4) * 0.9 });
      const edge = ([x, y]: Point): Point => (flat ? [x, y + (Math.sign(there[1] - here[1]) * size.h) / 2] : [x + (Math.sign(there[0] - here[0]) * size.w) / 2, y]);
      if (Math.abs(at[+flat] - here[+flat]) > (flat ? size.h : size.w)) pen.line([edge(here), at], { color: look.mark, width: 7, dash: [2, 18] });
    }
    const lit = Number.isNaN(move!.lit) ? 0 : pen.p(move!.lit - 0.05, 0.25) * (1 - pen.p(Math.max(move!.lit, goes ? move!.t + GOES : 0) + 1.2, 0.5));
    const wait = 1 - Math.min(1, falls);
    pen.place(at[0], at[1], () => {
      pen.box(r, Math.min(look.radius, 20), look.card, look.line, Math.max(3, look.edge));
      const ring = Math.max(lit, goes ? Math.sin(Math.PI * way) : 0);
      if (ring > 0.01) pen.put(0, 0, { a: Math.min(1, ring) }, () => pen.box({ x: r.x - 2, y: r.y - 2, w: r.w + 4, h: r.h + 4 }, Math.min(look.radius, 20) + 2, undefined, look.mark, 7));
      const value = written && written !== label ? written : "";
      const side = icon ? Math.min(size.h * 0.62, size.w * 0.3) : 0;
      const text: Rect = { x: r.x + 16 + (side && side + 8), y: r.y + 8, w: r.w - 32 - (side && side + 8), h: r.h - 26 };
      if (icon) pen.icon(icon, r.x + 14 + side / 2, -7, side);
      const head = value ? text.h * 0.56 : text.h;
      pen.block(label || value, { ...text, h: head }, { size: value ? 42 : Math.min(58, size.h * 0.42), min: 26, weight: 750, lines: value || size.h < 90 ? 1 : 2, lh: 1.1, align: "center", valign: "middle" });
      if (value) pen.label(value, text.x + text.w / 2, text.y + head + (text.h - head) / 2, 38, { weight: 600, color: look.sub, fit: text.w });
      note(item, goes, way);
    }, { alpha: scene.index ? pen.p(scene.start + 0.25 + k * 0.05, 0.35, linear) : 1, scale: lerp(1, 0.86, wait) * (1 + 0.07 * Math.sin(Math.PI * way)) });
  }

  /** What the change costs whoever goes, and that nothing changes for the others. */
  function note(item: Item, goes: boolean, way: number): void {
    const { shown: first } = scene.change!;
    const last = Math.max(first, ...items.map(({ move }) => (move!.from === move!.to ? -Infinity : move!.t)));
    const text = item.detail || (goes ? "" : "no change");
    const since = item.noted ?? (goes ? item.move!.t + GOES + 0.1 : Number.isNaN(item.move!.lit) ? last + GOES + 0.3 : Math.max(item.move!.lit + 0.3, t + 0.5));
    const p = pen.p(Math.max(since, goes ? item.move!.t + GOES * 0.8 : 0), 0.35, outCubic);
    if (!text || p <= 0 || (goes && way < 0.5)) return;
    const fit = Math.min(1, (size.w + 60) / (pen.width(text, { size: 32, weight: 700 }) + 40));
    // below the card as far as there is room, so that it hides nothing that stands there
    const free = (flat ? lanes[0].h : slot) / 2 + 8 - size.h / 2;
    pen.place(0, size.h / 2 + Math.max(2, Math.min(21, free - 32)), () => pen.chip(text, 0, 0, goes ? { size: 32 * fit, fill: look.mark, ink: inkOn(look.mark) } : { size: 28 * Math.min(1, fit * 1.1), fill: mix(look.card, look.ink, 0.14), ink: look.ink, weight: 600 }), { alpha: p, scale: 0.8 + 0.2 * p });
  }

}
