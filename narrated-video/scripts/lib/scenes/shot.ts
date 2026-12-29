// A screenshot, or a recording that plays, with annotations. A screenshot opens on the whole picture, then moves in on
// whatever is being spoken about, close enough to read on a phone, and stays put while the next target is already in
// view. In a recorded page the camera goes to what is clicked and typed, and back when it is done.
import { playing } from "../clips.ts";
import { inOutCubic, linear, outBack } from "../clock.ts";
import type { Pen } from "../pen.ts";
import type { Item, Rect, Scene } from "../types.ts";
import { type View, heading, upright } from "./common.ts";
import { drawNote, noteArea } from "./note.ts";

interface Camera { x: number; y: number; k: number }

export function shot(pen: Pen, scene: Scene, area: Rect, view: View): void {
  const { look, g } = pen;
  const { clip } = scene;
  if (clip) {
    for (const { start } of clip.parts) pen.clock.past(start);
    if (playing(clip, pen.clock.t).moves) pen.clock.live();
    if (!clip.picture) return wave(pen, scene, area, view);
  }
  const screen = view.screens.get(scene);
  if (!screen) return;
  const { picture, info, places, path: done } = screen;
  const full = scene.opts.frame === "full";
  const below = full ? { x: 0, y: 0, w: pen.W, h: pen.H } : heading(pen, scene, area);
  const [paper, box] = scene.note ? noteArea(pen, scene, below) : [undefined, below];
  const host = /^https?:\/\/(?:www\.)?([^/?#]+)([^?#]*)/.exec(scene.opts.url ?? info.url);
  const address = scene.opts.url ?? (host && !/^(localhost|127\.|\[)/.test(host[1]) ? host[1] + (host[2] === "/" ? "" : host[2]) : "");
  const bar = full || scene.opts.frame === "none" || (clip && !scene.opts.url && !info.url) ? 0 : 50;
  const rect = (item: Item) => places.get(item)!.at as Rect;
  const real = scene.items.filter((item) => typeof places.get(item)!.at !== "string");
  // a picture that nobody explains is shown whole. One that is explained fills the place instead, like a browser
  // window of that shape: what does not fit at first comes into view when it is spoken about
  const still = clip ? scene.opts.zoom === "off" || (scene.opts.zoom !== "on" && !done.length) : scene.opts.zoom === "off" || !real.some((item) => item.verb !== "blur");
  const ratio = info.width / info.height;
  const room = { w: box.w, h: box.h - bar };
  const [narrow, broad] = full ? [0, Infinity] : still || clip ? [ratio, ratio] : [ratio / 1.5, ratio * 1.5];
  if (room.w / room.h > broad) room.w = room.h * broad;
  else if (room.w / room.h < narrow) room.h = room.w / narrow;
  // a small recording does not get better by making it huge
  const shrink = clip && !full ? Math.min(1, (2 * info.scale) / Math.max(room.w / info.width, room.h / info.height)) : 1;
  [room.w, room.h] = [room.w * shrink, room.h * shrink];
  const k = Math.max(room.w / info.width, room.h / info.height);
  const frame = { w: room.w, h: room.h + bar, x: box.x + (box.w - room.w) / 2, y: box.y + (box.h - room.h - bar) / 2 };
  const glass: Rect = { x: frame.x, y: frame.y + bar, w: frame.w, h: frame.h - bar };

  // where the camera looks: each stop is a point of the picture and a magnification
  const wanted = Math.min(clip ? 2 : 2.4, Math.max(1, (upright(pen) ? 34 : 29) / (15 * k)));
  const legible = wanted > 1.12 ? wanted : 1;
  /** A label that the page itself shows at that very place, in letters that can be read. */
  const repeats = (item: Item) => (still ? 1 : legible) * k * 15 > 20 && [item.target, (places.get(item)!.at as { text?: string }).text].some((text) => text && plain(text) === plain(item.label));
  /** Half of what the window shows at a magnification, in pixels of the page. */
  const half = (zoom: number) => [room.w / k / zoom / 2, room.h / k / zoom / 2];
  const keep = (c: Camera): Camera => {
    const [w, h] = half(c.k);
    return { k: c.k, x: Math.max(w, Math.min(info.width - w, c.x)), y: Math.max(h, Math.min(info.height - h, c.y)) };
  };
  const whole = keep({ x: 0, y: 0, k: 1 });
  const onto = (r: Rect, most: number): Camera => keep({ x: r.x + r.w / 2, y: r.y + r.h / 2, k: Math.max(1, Math.min(most, (half(1)[0] * 1.44) / r.w, (half(1)[1] * 1.32) / r.h)) });
  const stops: { t: number; to: Camera }[] = [];
  const asked = scene.camera.map(({ item, t }) => ({ t, to: item && real.includes(item) ? onto(rect(item), Math.max(1.8, legible)) : whole }));
  let last = whole;
  const wishes = [
    ...(still ? [] : done.map(({ t, at }) => ({ t: t - 0.3, r: at, zoom: !at }))),
    ...scene.items.filter((item) => item.verb === "zoom" || (!still && item.verb !== "blur" && real.includes(item))).map((item) => ({ t: item.verb === "zoom" ? item.cue : Math.max(scene.start + 0.9, item.cue - 0.45), r: item.target && real.includes(item) ? rect(item) : undefined, zoom: item.verb === "zoom" })),
  ].sort((a, b) => a.t - b.t);
  for (const { t, r, zoom } of wishes) {
    if (zoom || !r) stops.push({ t, to: (last = r ? onto(r, Math.max(1.8, legible)) : whole) });
    else {
      const [w, h] = half(last.k);
      const inView = last.k > legible * 0.9 && Math.abs(r.x + r.w / 2 - last.x) + r.w / 2 < w * 0.86 && Math.abs(r.y + r.h / 2 - last.y) + r.h / 2 < h * 0.8;
      if (inView) continue;
      let to = onto(r, legible);
      if (Math.abs(to.k - last.k) < 0.05) {
        // the shortest way that brings it into view, so that the page moves no more than it has to
        const near = (from: number, middle: number, size: number, reach: number) => Math.min(middle - size / 2 + reach, Math.max(middle + size / 2 - reach, from));
        to = keep({ k: to.k, x: near(last.x, r.x + r.w / 2, r.w, w * 0.72), y: near(last.y, r.y + r.h / 2, r.h, h * 0.62) });
      }
      stops.push({ t, to: (last = to) });
    }
  }
  const path = [...stops, ...asked].sort((a, b) => a.t - b.t);
  const lens = (settled?: number): Camera => path.reduce((now, stop) => {
    const p = settled === undefined ? pen.p(stop.t, 0.9, inOutCubic) : +(stop.t <= settled);
    return { x: now.x + (stop.to.x - now.x) * p, y: now.y + (stop.to.y - now.y) * p, k: now.k + (stop.to.k - now.k) * p };
  }, whole);
  const project = (c: Camera) => (r: Rect): Rect => ({ x: glass.x + glass.w / 2 + (r.x - c.x) * k * c.k, y: glass.y + glass.h / 2 + (r.y - c.y) * k * c.k, w: r.w * k * c.k, h: r.h * k * c.k });

  // a screen that follows a screen is the same window: it changes in place
  const same = full || /^(shot|clip)$/.test(view.video.scenes[scene.index - 1]?.kind);
  pen.put(frame.x + frame.w / 2, frame.y + frame.h / 2, scene.index === 0 || scene.there ? {} : same ? { a: pen.p(scene.start, 0.4, linear) } : pen.enter(scene.start + 0.1), () => {
    if (!full) pen.box({ x: frame.x - 2, y: frame.y - 2, w: frame.w + 4, h: frame.h + 4 }, 18, "#FFFFFF", look.edge ? look.line : "rgba(20,28,45,0.28)", look.edge || 3);
    if (bar) {
      pen.box({ x: frame.x, y: frame.y, w: frame.w, h: bar + 14 }, 16, "#E9EDF3");
      ["#FF5F57", "#FEBC2E", "#28C840"].forEach((color, i) => {
        g.beginPath();
        g.arc(frame.x + 30 + i * 26, frame.y + bar / 2, 8, 0, 7);
        g.fillStyle = color;
        g.fill();
      });
      if (address) {
        pen.box({ x: frame.x + 130, y: frame.y + 9, w: Math.min(620, frame.w - 160), h: bar - 18 }, 16, "#FFFFFF");
        pen.layer = "address";
        pen.block(address, { x: frame.x + 150, y: frame.y + 9, w: Math.min(580, frame.w - 200), h: bar - 18 }, { size: 22, min: 20, weight: 500, color: "#4A5568", lines: 1, valign: "middle", lh: 1 });
      }
    }
    const now = lens();
    const seen = project(now);
    g.save();
    g.beginPath();
    g.roundRect(glass.x, glass.y, glass.w, glass.h, full ? 0 : [bar ? 0 : 16, bar ? 0 : 16, 16, 16]);
    g.clip();
    const all = seen({ x: 0, y: 0, w: info.width, h: info.height });
    pen.area("screen", all);
    g.imageSmoothingQuality = "high";
    g.drawImage(picture, all.x, all.y, all.w, all.h);
    const told = real.filter((item) => item.verb !== "blur");
    const marks = told.filter((item) => item.verb !== "zoom");
    /** One mark at a time: it leaves as the next one arrives, or when the camera goes to something else. */
    const leaving = (item: Item, seconds: number) => {
      const next = told.slice(told.indexOf(item) + 1).find((later) => later.verb !== "zoom" || later.target !== item.target);
      // in a recording also when its time is over, or when what it marks is about to move
      return pen.p(Math.min(next ? next.cue - 0.25 : Infinity, item.until ?? Infinity, places.get(item)!.until), seconds, linear);
    };
    /** Where the label goes, for where the camera comes to rest: so it neither swims nor jumps. When the camera moves on, it goes along. */
    const settled = (item: Item) => {
      const spotAt = (t: number) => {
        const still = project(lens(t));
        return spotFor(pen, item, still(rect(item)), glass, places.get(item)!.elements.filter((e) => e.text && !e.behind).map(still));
      };
      const since = item.cue + 0.5;
      return path.filter(({ t }) => t > since).reduce((from, { t }) => {
        const p = pen.p(t, 0.9, inOutCubic);
        if (!p) return from;
        const to = spotAt(t);
        const between = (a: number, b: number) => a + (b - a) * p;
        return { ...to, x: between(from.x, to.x), y: between(from.y, to.y), tail: [between(from.tail[0], to.tail[0]), between(from.tail[1], to.tail[1])] as [number, number] };
      }, spotAt(since));
    };
    marks.forEach((item, i) => {
      const a = pen.p(item.cue, 0.2, linear) * (1 - leaving(item, 0.3));
      if (a <= 0) return;
      const r = seen(rect(item));
      pen.layer = `mark ${i + 1}`;
      pen.put(0, 0, { a }, () => annotate(pen, item, r, glass, "tight" in rect(item) ? 5 : 10, item.verb === "arrow" ? settled(item) : undefined));
    });
    // the pointer keeps its place between clicks
    const clicks = marks.filter((item) => item.verb === "click");
    if (clicks.length) {
      let [x, y] = [info.width * 0.72, info.height * 0.8];
      for (const item of clicks) {
        const r = rect(item);
        const p = pen.p(item.cue - 0.55, 0.7, inOutCubic);
        [x, y] = [x + (r.x + r.w * 0.55 - x) * p, y + (r.y + r.h * 0.6 - y) * p];
      }
      const at = seen({ x, y, w: 0, h: 0 });
      const press = Math.max(...clicks.map((item) => Math.sin(Math.PI * pen.p(item.cue + 0.18, 0.28, linear))));
      pen.put(at.x, at.y, { a: pen.p(clicks[0].cue - 0.6, 0.2, linear), k: 1 - 0.16 * press }, () => pointer(pen, at.x, at.y));
    }
    g.restore();
    told.forEach((item, i) => {
      // what is kept has its name on the note
      if (!item.label || item.kept || repeats(item)) return;
      const a = pen.p(item.cue + (item.verb === "zoom" ? 0.7 : 0.2), 0.25, linear) * (1 - leaving(item, 0.25));
      pen.layer = `label ${i + 1}`;
      if (a > 0) callout(pen, item.label, settled(item), a);
    });
  });
  if (paper) drawNote(pen, scene, paper, view, project(lens()));
}

/** A sound without a picture: how loud it is, and how far it has played. */
function wave(pen: Pen, scene: Scene, area: Rect, view: View): void {
  const { g, look } = pen;
  const clip = scene.clip!;
  const { wave: levels } = view.clips.get(scene)!;
  const box = heading(pen, scene, area);
  const [from, to] = [Math.min(...clip.parts.map((part) => part.from)), Math.max(...clip.parts.map((part) => part.to))];
  const card = { x: box.x, y: box.y + box.h / 2 - Math.min(210, box.h / 2), w: box.w, h: Math.min(420, box.h) };
  const line = { x: card.x + 60, w: card.w - 120, y: card.y + card.h * 0.45, h: card.h * 0.62 };
  const count = Math.floor(line.w / 17);
  const bars = Array.from({ length: count }, (_, i) => {
    const [a, b] = [i, i + 1].map((n) => Math.floor((from + ((to - from) * n) / count) * 10));
    return Math.max(0.04, ...levels.slice(a, Math.max(a + 1, b))) ** 0.7;
  });
  const { part, into } = playing(clip, pen.clock.t);
  const now = clip.parts[part].from + into * clip.speed;
  const x = line.x + (line.w * (now - from)) / (to - from);
  const time = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
  pen.layer = "wave";
  pen.put(card.x + card.w / 2, card.y + card.h / 2, scene.index === 0 ? {} : pen.enter(scene.start + 0.1), () => {
    pen.card(card);
    for (const [left, right, color] of [[line.x - 9, x, look.hi], [x, line.x + line.w + 9, look.line]] as const) {
      g.save();
      g.beginPath();
      g.rect(left, card.y, Math.max(0, right - left), card.h);
      g.clip();
      g.fillStyle = color;
      g.beginPath();
      bars.forEach((level, i) => g.roundRect(line.x + i * (line.w / count), line.y - (line.h * level) / 2, 10, line.h * level, 5));
      g.fill();
      g.restore();
    }
    const y = card.y + card.h - 48;
    pen.text(time(now - from), line.x, y, { size: 32, weight: 700, color: look.sub });
    pen.text(time(to - from), line.x + line.w, y, { size: 32, weight: 700, color: look.sub, align: "right" });
  });
}

const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

function annotate(pen: Pen, item: Item, r: Rect, glass: Rect, pad: number, from?: Spot): void {
  const { g, look } = pen;
  const p = pen.p(item.cue, 0.45, inOutCubic);
  const color = item.verb === "check" ? "#13805A" : look.hi;
  const around = { x: r.x - pad, y: r.y - pad, w: r.w + pad * 2, h: r.h + pad * 2 };
  const trace = (path: () => void, length: number, width: number) => {
    // a light edge under the colour keeps the mark visible on any screenshot
    for (const [stroke, w] of [["rgba(255,255,255,0.9)", width + 5], [color, width]] as const) {
      g.beginPath();
      path();
      g.setLineDash(p < 1 ? [length * p, length] : []);
      g.strokeStyle = stroke;
      g.lineWidth = w;
      g.lineCap = "round";
      g.stroke();
    }
    g.setLineDash([]);
  };
  switch (item.verb) {
    case "keep":
    case "check":
    case "box":
      return trace(() => g.roundRect(around.x, around.y, around.w, around.h, 12), 2 * (around.w + around.h), 7);
    case "circle": {
      const [rx, ry] = [(r.w / 2) * 1.2 + 16, (r.h / 2) * 1.25 + 16];
      return trace(() => g.ellipse(r.x + r.w / 2, r.y + r.h / 2, rx, ry, 0, -2, Math.PI * 2 - 2), Math.PI * 2 * Math.max(rx, ry), 7);
    }
    case "underline":
      return trace(() => {
        g.moveTo(r.x, r.y + r.h + 8);
        g.lineTo(r.x + r.w, r.y + r.h + 8);
      }, r.w, 8);
    case "spotlight":
      g.beginPath();
      g.rect(glass.x, glass.y, glass.w, glass.h);
      g.roundRect(around.x, around.y, around.w, around.h, 14);
      g.fillStyle = `rgba(8,12,22,${0.62 * p})`;
      g.fill("evenodd");
      return;
    case "arrow": {
      const [dx, dy] = from!.tail;
      const tip: [number, number] = [r.x + r.w / 2 + Math.sign(dx) * (r.w / 2 + 14), r.y + r.h / 2];
      const tail: [number, number] = [tip[0] + dx, tip[1] + dy];
      const bend = dx < 0 === dy > 0 ? 24 : -24;
      pen.arrow(tail, tip, { p, bend, color: "#FFFFFF", width: 15 });
      pen.arrow(tail, tip, { p, bend, color, width: 9 });
      return;
    }
    case "click": {
      const q = pen.p(item.cue + 0.25, 0.55, linear);
      const [x, y] = [r.x + r.w * 0.55, r.y + r.h * 0.6];
      pen.put(0, 0, { a: 0.9 }, () => pen.box(around, 12, undefined, color, 5));
      if (q > 0 && q < 1) {
        g.beginPath();
        g.arc(x, y, 16 + 62 * q, 0, 7);
        g.strokeStyle = color;
        g.globalAlpha *= 1 - q;
        g.lineWidth = 9;
        g.stroke();
      }
    }
  }
}

function pointer(pen: Pen, x: number, y: number): void {
  const { g } = pen;
  g.beginPath();
  for (const [a, b] of [[0, 0], [0, 50], [12, 39], [20, 57], [29, 53], [21, 36], [37, 36]]) g.lineTo(x + a, y + b);
  g.closePath();
  g.fillStyle = "#111111";
  g.strokeStyle = "#FFFFFF";
  g.lineWidth = 5;
  g.lineJoin = "round";
  g.stroke();
  g.fill();
}

const labelStyle = (pen: Pen) => ({ size: 36, min: 28, weight: 700, color: pen.look.hiInk, lines: 2, lh: 1.14, align: "center" as const });
/** Where a label sits, and how far from its tip an arrow begins. */
type Spot = Rect & { size: number; tail: [number, number] };

/** The place next to a target that hides the least: never the target, and of the rest of the page as little as can be. */
function spotFor(pen: Pen, { label, verb }: Item, r: Rect, glass: Rect, others: Rect[]): Spot {
  const fitted = pen.fit(label, { w: 470, h: 100 }, labelStyle(pen));
  const [w, h] = label ? [fitted.width + 44, fitted.height + 24] : [60, 30];
  const [cx, cy] = [r.x + r.w / 2, r.y + r.h / 2];
  // an arrow comes from the middle of the window
  const [sx, sy] = [cx > glass.x + glass.w / 2 ? -1 : 1, cy < glass.y + glass.h * 0.55 ? 1 : -1];
  const tails = [[150, 110], [270, 75], [120, 210]].flatMap(([dx, dy]) => [[sx * dx, sy * dy], [-sx * dx, sy * dy], [sx * dx, -sy * dy], [-sx * dx, -sy * dy]]) as [number, number][];
  const spots = verb === "arrow"
    ? tails.map((tail) => ({ x: cx + Math.sign(tail[0]) * (r.w / 2 + 14) + tail[0] - w / 2, y: cy + tail[1] + (tail[1] > 0 ? 10 : -10 - h), tail }))
    : [[r.x + r.w + 26, cy - h / 2], [cx - w / 2, r.y + r.h + 26], [cx - w / 2, r.y - h - 26], [r.x - w - 26, cy - h / 2]].map(([x, y]) => ({ x, y, tail: [0, 0] as [number, number] }));
  const shared = (a: Rect, b: Rect, pad = 0) => Math.max(0, Math.min(a.x + a.w, b.x + b.w + pad) - Math.max(a.x, b.x - pad)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h + pad) - Math.max(a.y, b.y - pad));
  // what surrounds the target or fills the window is background
  const near = others.filter((o) => o.w * o.h < glass.w * glass.h * 0.1 && shared(o, r) < r.w * r.h * 0.7);
  return spots.map((spot, i) => {
    const at = { ...spot, w, h, size: fitted.size, x: Math.min(glass.x + glass.w - w - 14, Math.max(glass.x + 14, spot.x)), y: Math.min(glass.y + glass.h - h - 14, Math.max(glass.y + 14, spot.y)) };
    // an arrow that had to be pushed back into the window would point from the wrong place
    const pushed = Math.abs(at.x - spot.x) + Math.abs(at.y - spot.y);
    return { at, cost: shared(at, r, 12) * 20 + near.reduce((sum, o) => sum + shared(at, o), 0) + (verb === "arrow" ? pushed * 150 : 0) + i * 400 };
  }).sort((a, b) => a.cost - b.cost)[0].at;
}

function callout(pen: Pen, text: string, spot: Spot, a: number): void {
  const { look } = pen;
  const { w, h } = spot;
  pen.put(spot.x + w / 2, spot.y + h / 2, { a, k: 0.9 + 0.1 * Math.min(1, outBack(a)) }, () => {
    pen.box({ x: spot.x - 3, y: spot.y - 3, w: w + 6, h: h + 6 }, 18, "#FFFFFF");
    pen.box({ x: spot.x, y: spot.y, w, h }, 16, look.hi);
    pen.block(text, { x: spot.x + 20, y: spot.y + 12, w: w - 40, h: h - 24 }, { ...labelStyle(pen), size: spot.size, valign: "middle" });
  });
}
