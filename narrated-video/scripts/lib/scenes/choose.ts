// Which offer to take before anybody knows what comes. All of them stand on one line, as far from its beginning as they cost more than the best
// one. With each case they change their places, and in the end each stands at the farthest it has ever been. After a film by Codex.
import { FLIES, shortly } from "../choose.ts";
import { mix } from "../canvas.ts";
import { inOutCubic, outCubic } from "../clock.ts";
import type { Pen, Point } from "../pen.ts";
import type { Rect, Scene } from "../types.ts";
import { heading, inkOn, wide } from "./common.ts";
import { step } from "./race.ts";

const huesOf = (pen: Pen) => [pen.look.hi, pen.look.alt, "#6F4DF0", "#0FA3B8", "#C77700"];
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

/** Marks on which the offers themselves stand, where a few are enough. */
function common(values: number[]): number | undefined {
  const times = [1, 10, 100, 1000].find((times) => values.every((x) => Math.abs(x * times - Math.round(x * times)) < 1e-6 * times));
  if (!times) return undefined;
  const every = values.map((x) => Math.round(x * times)).reduce((a, b) => {
    while (b) [a, b] = [b, a % b];
    return a;
  });
  return every && Math.max(...values) * times <= every * 6 ? every / times : undefined;
}

/** A ticket around (0, 0), with a bite out of either side. */
function ticket({ g }: Pen, w: number, h: number, fill: string): void {
  const [x, y, r, bite, at] = [w / 2, h / 2, 16, Math.min(15, h * 0.1), h * 0.2];
  g.beginPath();
  g.moveTo(-x + r, -y);
  g.arcTo(x, -y, x, y, r);
  g.arc(x, at, bite, -Math.PI / 2, Math.PI / 2, true);
  g.arcTo(x, y, -x, y, r);
  g.arcTo(-x, y, -x, -y, r);
  g.arc(-x, at, bite, Math.PI / 2, -Math.PI / 2, true);
  g.arcTo(-x, -y, x, -y, r);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}

export function choose(pen: Pen, scene: Scene, area: Rect): void {
  const { look, g } = pen;
  const { items } = scene;
  const { cases, views, say, word, most, winners, named, picked } = scene.choice!;
  const box = heading(pen, scene, area);
  const hues = huesOf(pen);
  const flat = wide(pen);
  const first = views[0].t;
  const least = "$€£¥".includes(say(0)[0]) ? `${say(0)[0]}0` : "0";

  // the sign with the case, the offers, and the line on which they stand
  const sign: Rect = { x: box.x, y: box.y, w: box.w, h: flat ? 116 : 150 };
  const line = box.y + box.h - 104;
  const w = Math.min(flat ? 290 : 262, (box.w / items.length) * 0.92);
  const [left, right] = [box.x + w / 2, box.x + box.w - w / 2];
  const longest = Math.max(...items.map(({ worst }) => worst!)) || 1;
  const xOf = (extra: number) => lerp(left, right, extra / longest);
  /** On which level each offer stands in a view, so that no two are at the same place. */
  const placed = Array.from({ length: cases.length + 1 }, (_, at) => {
    // whoever costs least stands on the line itself
    const all = items.map(({ extra, worst }) => ({ x: xOf(at < cases.length ? extra![at] : worst!), level: -1 }));
    for (const one of all.toSorted((a, b) => a.x - b.x)) {
      let level = 0;
      while (all.some((other) => other !== one && other.level === level && Math.abs(other.x - one.x) < w + 14)) level++;
      one.level = level;
    }
    return all;
  });
  const levels = Math.max(...placed.flat().map(({ level }) => level)) + 1;
  const room = line - 30 - (sign.y + sign.h + 22);
  const h = Math.min(flat ? 214 : 232, (room - (levels - 1) * 14) / levels);

  const opened = pen.enter(first);
  pen.layer = "scale";
  pen.put(box.x, line, opened, () => {
    pen.line([[left, line], [right, line]], { color: look.ink, width: 6 });
    const every = common(items.flatMap(({ extra }) => extra!)) ?? step(longest / (flat ? 5 : 3));
    const marks = Array.from({ length: Math.floor(longest / every + 1e-6) + 1 }, (_, i) => i * every);
    for (const value of marks) {
      const x = xOf(value);
      pen.line([[x, line], [x, line + 16]], { color: look.ink, width: 5 });
      pen.label(value ? `${most ? "−" : "+"}${say(value)}` : least, x, line + 42, 34, { weight: 650, color: look.sub });
    }
    pen.label(most ? "less than the best one" : `more than the ${word} one`, (left + right) / 2, line + 84, 32, { weight: 600, color: look.sub });
  });

  /** How far each change of the view has come, and what is shown now. */
  const turns = views.map(({ t }, i) => pen.p(t, i ? FLIES : 0.8, inOutCubic));
  const now = turns.findLastIndex((p) => p > 0);
  const view = now < 0 ? undefined : views[now];
  const done = now < 0 ? 0 : turns[now];

  pen.layer = "sign";
  if (view) {
    // it turns over like the sign at a station
    const showing = done < 0.5 && now > 0 ? views[now - 1].at : view.at;
    const fold = now > 0 ? Math.abs(1 - 2 * done) : 1;
    const worst = showing === cases.length;
    const { icon, label } = worst ? { icon: "", label: "Worst case" } : cases[showing];
    const best = worst ? "" : items.filter(({ extra }) => extra![showing] === 0).map(({ label }) => label).join(" and ");
    const below = worst ? `${cases.slice(0, -1).map(({ label }) => shortly(label)).join(", ")} or ${shortly(cases.at(-1)!.label)}` : `${word}: ${best}, ${say(Math[most ? "max" : "min"](...items.map(({ totals }) => totals![showing])))}`;
    const wide = Math.min(sign.w, 860);
    pen.put(sign.x, sign.y, pen.enter(first), () => pen.put(sign.x + sign.w / 2, sign.y + sign.h / 2, { a: Math.max(0.05, fold) }, () => {
      const r: Rect = { x: sign.x + (sign.w - wide) / 2, y: sign.y, w: wide, h: sign.h };
      pen.box(r, 22, look.ink);
      const ink = inkOn(look.ink);
      const mark = icon ? sign.h * 0.74 : 0;
      const text = { x: r.x + r.w / 2 + (mark && mark / 2 + 8), fit: r.w - 60 - mark * 1.2 };
      const long = Math.min(text.fit, Math.max(pen.width(label, { size: 52, weight: look.headWeight, family: look.head }), pen.width(below, { size: 32, weight: 600 })));
      if (icon) pen.icon(icon, text.x - long / 2 - mark / 2 - 14, r.y + r.h / 2, mark, false, false);
      pen.label(label, text.x, r.y + r.h * 0.36, 52, { weight: look.headWeight, family: look.head, color: ink, fit: text.fit });
      pen.label(below, text.x, r.y + r.h * 0.76, 32, { weight: 600, color: ink, alpha: 0.8, fit: text.fit });
    }));
  }

  // what the case is about, large and faint behind the offers
  pen.layer = "scenery";
  for (const [i, { at }] of views.entries()) if (cases[at]?.icon) {
    const seen = turns[i] * (1 - (turns[i + 1] ?? 0));
    const large = Math.min(room * 0.86, 420);
    if (seen > 0.01) pen.put(0, 0, { a: 0.2 * seen }, () => pen.icon(cases[at].icon, box.x + box.w * 0.56, sign.y + sign.h + 14 + large / 2, large, true, false));
  }

  const won = pen.p(picked, 0.4, outCubic);
  // before the first case they stand side by side
  const rows = pen.cells({ x: box.x, y: box.y, w: box.w, h: line - box.y }, items.length);
  const big = Math.min(1.25, (rows[0].w * 0.92) / w, (rows[0].h * 0.8) / h);
  const where = (i: number, step: number): Point => {
    if (step < 0) return [rows[i].cx, rows[i].cy + 10];
    const { x, level } = placed[views[step].at][i];
    return [x, line - 30 - h / 2 - level * (h + 14)];
  };
  // whoever is spoken of, and whoever wins, is in front
  const order = items.map((_, i) => i).sort((a, b) => +winners.includes(items[a]) - +winners.includes(items[b]));
  if (view) for (const i of order) {
    const [x0, y0] = where(i, now - 1);
    const [x1, y1] = where(i, now);
    const x = lerp(x0, x1, done);
    pen.layer = "stem";
    const on = now ? 1 : done;
    const color = mix(hues[i], look.bg[0], winners.includes(items[i]) ? 0 : won * 0.62);
    pen.put(x, line, { a: on }, () => {
      pen.line([[x, line - 4], [x, Math.min(line - 8, lerp(y0, y1, done) + h / 2 - 6)]], { color, width: 7 });
      pen.disc(x, line, 13, { fill: color, stroke: look.ink, width: 4 });
    });
  }
  for (const i of order) {
    const item = items[i];
    const how = pen.enter(item.cue);
    if (!how.a) continue;
    const [a, b] = [where(i, now - 1), where(i, Math.max(now, -1))];
    const [x0, y0] = view ? a : b;
    const travels = Math.abs(b[0] - x0) > 4 && now > 0;
    const arc = Math.sin(Math.PI * done);
    // those that go to the right pass above the others
    const x = lerp(x0, b[0], done);
    const y = lerp(y0, b[1], done) - (travels ? arc * (b[0] > x0 ? h * 0.75 : -4) : 0);
    // its text changes while it is seen from the side
    const flips = view && (now === 0 || views[now - 1].at !== view.at);
    const turn = flips ? Math.abs(1 - 2 * done) : 1;
    const at = !view || (done < 0.5 && flips) ? views[now - 1]?.at : view.at;
    const mine = winners.includes(item);
    const said = Math.max(0, ...named.filter((x) => x.at === i).map(({ t }) => pen.p(t, 0.2) * (1 - pen.p(t + 1.3, 0.4))));
    const scale = (now < 0 ? big : now === 0 ? lerp(big, 1, done) : travels ? 1 - 0.2 * arc : 1) * how.k * (1 + 0.05 * (mine ? won : 0));
    pen.layer = `offer ${i + 1}`;
    pen.place(x, y + how.dy, () => {
      g.scale(Math.max(0.06, turn), 1);
      const ring = Math.max(said * (1 - won), mine ? won : 0);
      if (ring > 0.01) pen.put(0, 0, { a: ring }, () => pen.box({ x: -w / 2 - 9, y: -h / 2 - 9, w: w + 18, h: h + 18 }, 24, undefined, look.ink, 7));
      // those that lose fade into the background, but nothing shines through them
      const lost = mine ? 0 : won * 0.62;
      const fill = mix(hues[i], look.bg[0], lost);
      ticket(pen, w, h, fill);
      const ink = lost > 0.3 ? mix(inkOn(fill), fill, 0.3) : inkOn(hues[i]);
      const k = Math.min(1, h / 200);
      const fit = w - 40;
      const own = at === undefined ? undefined : at < cases.length ? item.extra![at] : item.worst!;
      const when = at === cases.length ? cases.filter((_, k) => item.extra![k] === item.worst) : [];
      // "$12 + $3 each": what is paid at once, and what comes on top
      const [, once = item.detail, more = ""] = /^(\S*\d[\d.,]*\s?(?:(?!each|every|per|an?\b)\p{L}{1,4}(?=\s*\+|$))?)\s*(\S.*)?$/u.exec(item.detail) ?? [];
      const large = at === undefined ? once : at < cases.length ? say(item.totals![at]) : own ? `${most ? "−" : "+"}${say(own)}` : least;
      const small = at === undefined ? more : at < cases.length ? (own ? `${most ? "−" : "+"}${say(own)}` : word) : when.length === cases.length ? (cases.length === 2 ? "either way" : "always") : when.map(({ label }) => shortly(label)).join(" or ");
      if (h < 128) {
        pen.label(item.label, -w / 2 + 20, -h * 0.17, Math.max(28, 38 * k), { align: "left", weight: 750, color: ink, fit: fit * 0.48 });
        pen.label(large, w / 2 - 20, -h * 0.17, Math.max(30, 46 * k), { align: "right", weight: 800, color: ink, fit: fit * 0.48 });
        if (small) pen.label(small, 0, h * 0.3, 28, { weight: 650, color: ink, fit });
        return;
      }
      // as long as nothing is known about it, its name is all there is
      const alone = !large && !small;
      if (item.icon) pen.icon(item.icon, alone ? 0 : -w / 2 + 34, alone ? -h * 0.14 : -h / 2 + 34, alone ? h * 0.46 : 50);
      pen.label(item.label, item.icon && !alone ? 18 : 0, alone ? h * (item.icon ? 0.3 : 0) : -h * 0.33, Math.max(28, (alone ? 48 : 40) * k), { weight: 750, color: ink, fit: fit - (item.icon && !alone ? 40 : 0) });
      if (large) pen.label(large, 0, small ? -h * 0.05 : 0, Math.max(34, (at === undefined ? 46 : 62) * k), { weight: 850, color: ink, fit });
      if (small) pen.line([[-w / 2 + 26, h * 0.2], [w / 2 - 26, h * 0.2]], { color: ink, width: 2.5, dash: [3, 9] });
      if (small) pen.label(small, 0, h * 0.35, Math.max(27, 32 * k), { weight: 650, color: ink, fit });
    }, { alpha: how.a, scale });
  }


}
