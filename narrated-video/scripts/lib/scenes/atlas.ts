// A map: countries light up as they are named, places get a mark, routes draw themselves, and the view travels from the whole
// to a detail and back without a cut. The land lies under everything, also under the title and the captions, but what matters
// is fitted into the room between them.
import { type Aim, EARTH, type Shape, type Vector, apart, between, country, countryCalled, fit, flat, landsOf, mainland, onSphere, onTheWay, partOfWorld, wholeEarth } from "../atlas.ts";
import { type Ctx, type Surface, brightness, createSurface, mix } from "../canvas.ts";
import { comesWhole } from "../cinema.ts";
import { inOutSine, linear } from "../clock.ts";
import type { Pen, Point } from "../pen.ts";
import { timesFor } from "../rate.ts";
import { SWITCH } from "../timeline.ts";
import type { Item, Rect, Scene } from "../types.ts";
import { type View, heads, inkOn } from "./common.ts";
import { titlePlate } from "./stage.ts";

/** How much of the earth has to be seen around something, in km across. */
const [AROUND_PLACE, AROUND_LAND] = [900, 160];

const cached = <K extends object, V>(make: (key: K) => V): ((key: K) => V) => {
  const known = new WeakMap<K, V>();
  return (key) => {
    if (!known.has(key)) known.set(key, make(key));
    return known.get(key)!;
  };
};
/** What an item shows on the map, in fine detail. */
const shapesOf = cached((item: Item): Shape[][] => (item.geo?.names ?? []).map((name) => mainland(country(name, "50m"))));
const thin = (line: Float64Array, most = 200): Vector[] => {
  const every = Math.max(1, Math.floor(line.length / 3 / most)) * 3;
  const points: Vector[] = [];
  for (let i = 0; i < line.length; i += every) points.push([line[i], line[i + 1], line[i + 2]]);
  return points;
};
/** The points that have to be on the picture for an item to be seen. */
const pointsOf = cached((item: Item): Vector[] => (item.from && item.to ? [] : [...(item.geo?.points ?? []).map(onSphere), ...shapesOf(item).flat().flatMap(({ rings }) => thin(rings[0]))]));

interface Wanted { points: Vector[]; least: number; ball: number; world: boolean }
/** What `view: Egypt, Sudan`, `view: world`, `view: globe`, `view: Europe` and `view: 22,33.5 600 km` mean, or what is unknown in it. */
export function wantedView(scene: Scene, text = ""): Wanted | string {
  const items = scene.items.filter((item) => item.geo);
  const least = (among: Item[]) => (among.some(({ geo }) => geo!.kind !== "place") ? AROUND_LAND : AROUND_PLACE);
  const ball = /\bglobe\b/i.test(text) ? 1 : 0;
  const rest = text.replace(/\b(?:the\s+)?globe\b/i, "").replace(/^[\s:,|-]+|[\s:,|-]+$/g, "");
  if (/^(?:the\s+)?(?:whole\s+)?(?:world|earth|everything)$/i.test(rest)) return { points: [], least: 0, ball, world: true };
  if (!rest) return { points: items.flatMap(pointsOf), least: least(items), ball, world: !items.length };
  const [, lat, lon, km] = /^(-?[\d.]+)\s*,\s*(-?[\d.]+)\s+([\d.,]+)\s*km$/i.exec(rest) ?? [];
  if (km) return { points: [onSphere([+lat, +lon])], least: Number(km.replace(/,/g, "")), ball, world: false };
  const points: Vector[] = [];
  for (const name of rest.split(/\s*(?:,|\band\b|\+)\s*/i).filter(Boolean)) {
    const found = [...items, ...(scene.earlier ?? [])].find(({ label }) => label.toLowerCase() === name.toLowerCase()) ?? countryCalled(name)?.name ?? partOfWorld(name);
    if (!found) return name;
    points.push(...(typeof found === "string" ? mainland(country(found, "50m")).flatMap(({ rings }) => thin(rings[0])) : Array.isArray(found) ? found : pointsOf(found)));
  }
  return { points, least: AROUND_LAND, ball, world: false };
}

/** Where the map stands between the title and the captions. */
function roomFor(pen: Pen, scene: Scene, area: Rect): Rect {
  const plate = titlePlate(pen, scene).r;
  const top = Math.max(area.y, scene.title ? plate.y + plate.h + 24 : 0);
  const foot = scene.opts.source ? 56 : 0;
  return { x: area.x - 40, y: top, w: area.w + 80, h: area.y + area.h - top - foot };
}

function aimAt(wanted: Wanted, box: Rect): Aim {
  const seen = wanted.world && !wanted.ball ? { reach: Math.PI, mid: onSphere([14, 0]), k: 0, ball: 0 } : fit(wanted.points.length ? wanted.points : [onSphere([15, 10])], box, wanted.least, wanted.ball);
  // the whole earth without the far south, where nobody lives
  if (!wanted.ball && seen.reach > 1.35) return { mid: onSphere([14, 0]), k: Math.min(box.w / 5.45, box.h / 2.3), ball: 0, world: true };
  return { mid: seen.mid, k: seen.k, ball: seen.ball };
}

interface Stop { t: number; aim: Aim; takes: number }
const stops = new WeakMap<Scene, Map<string, Stop[]>>();
/** Every place that the view travels to, one after the other. */
function stopsOf(pen: Pen, scene: Scene, box: Rect, view: View): Stop[] {
  const key = `${pen.W}x${pen.H} ${Math.round(box.y)}`;
  const mine = stops.get(scene) ?? new Map<string, Stop[]>();
  stops.set(scene, mine);
  const known = mine.get(key);
  if (known) return known;
  const aim = (text = "", item?: Item | null) => {
    const wanted = item ? { points: pointsOf(item), least: item.geo?.kind === "place" ? AROUND_PLACE / 3 : AROUND_LAND, ball: 0, world: false } : wantedView(scene, text || scene.opts.view);
    return aimAt(typeof wanted === "string" ? { points: [], least: 0, ball: 0, world: true } : wanted, box);
  };
  const list: Stop[] = [{ t: -Infinity, aim: aim(), takes: 0 }];
  // a map after a map goes on from where that one was
  const before = view.video.scenes[scene.index - 1];
  if (before?.kind === "atlas" && !comesWhole(scene)) list.unshift({ t: -Infinity, aim: stopsOf(pen, before, box, view).at(-1)!.aim, takes: 0 });
  if (list.length > 1) list[1].t = scene.start + 0.15;
  for (const { item, t, view: text } of scene.camera) list.push({ t: Math.max(scene.start + 0.1, t - 0.25), aim: aim(text, item), takes: 0 });
  list.forEach((stop, i) => {
    if (!i) return;
    const from = list[i - 1].aim;
    const takes = 1 + 0.2 * Math.abs(Math.log(stop.aim.k / from.k)) + Math.min(0.9, (apart(from.mid, stop.aim.mid) * Math.min(from.k, stop.aim.k)) / pen.W);
    stop.takes = Math.min(takes, 2.8, Math.max(0.6, (list[i + 1]?.t ?? scene.end) - stop.t));
  });
  mine.set(key, list);
  return list;
}

type Tracer = (g: Ctx, line: Float64Array, closed: boolean) => void;
/** Makes outlines into paths on the picture. Points that lie closer than a pixel are one. */
function tracer(aim: Aim, [cx, cy]: Point, least: number): Tracer {
  const at = flat(aim);
  if (!aim.world) return (g, line) => {
    let [px, py] = [Infinity, Infinity];
    const last = line.length - 3;
    for (let i = 0; i <= last; i += 3) {
      const [x, y] = at(line[i], line[i + 1], line[i + 2]);
      if (i && i !== last && Math.abs(x - px) + Math.abs(y - py) < least) continue;
      if (i) g.lineTo(cx + x, cy + y);
      else g.moveTo(cx + x, cy + y);
      [px, py] = [x, y];
    }
  };
  const lay = wholeEarth(aim);
  const turn = Math.PI * 2;
  return (g, line, closed) => {
    // what crosses the edge of the map goes on beyond it, and is drawn at the other edge once more
    const lons = new Float64Array(line.length / 3);
    let [round, low, high] = [0, Infinity, -Infinity];
    for (let i = 0; i < lons.length; i++) {
      const lon = Math.atan2(line[i * 3 + 1], line[i * 3]);
      const jump = i ? lon + round - lons[i - 1] : 0;
      if (Math.abs(jump) > Math.PI) round -= Math.sign(jump) * turn;
      lons[i] = lon + round;
      [low, high] = [Math.min(low, lons[i]), Math.max(high, lons[i])];
    }
    for (const shift of [-turn, 0, turn]) {
      if (low + shift > Math.PI || high + shift < -Math.PI) continue;
      let [px, py] = [Infinity, Infinity];
      lons.forEach((lon, i) => {
        const [x, y] = lay(lon + shift, line[i * 3 + 2]);
        if (i && i < lons.length - 1 && Math.abs(x - px) + Math.abs(y - py) < least) return;
        if (i) g.lineTo(cx + x, cy + y);
        else g.moveTo(cx + x, cy + y);
        [px, py] = [x, y];
      });
      // a coast that goes once around the earth has a pole behind it
      if (closed && Math.abs(round) > 1) for (const lon of [lons.at(-1)!, lons[0]]) {
        const [x, y] = lay(lon + shift, Math.sign(line[2]));
        g.lineTo(cx + x, cy + y);
      }
    }
  };
}
/** Of a map of the whole earth, only what lies inside its edges. */
function inside(g: Ctx, aim: Aim, [cx, cy]: Point, draw: () => void): void {
  if (!aim.world) return draw();
  const lay = wholeEarth(aim);
  g.save();
  g.beginPath();
  for (let i = 0; i < 80; i++) {
    const [x, y] = lay(i < 40 ? -Math.PI : Math.PI, Math.sin(((i < 40 ? i : 79 - i) / 39 - 0.5) * Math.PI));
    g[i ? "lineTo" : "moveTo"](cx + x, cy + y);
  }
  g.clip();
  draw();
  g.restore();
}
/** How far from its middle a view reaches, in radians. */
const reachOf = (pen: Pen, aim: Aim) => (aim.world ? 4 : aim.ball > 0.5 ? 1.6 : 2 * Math.asin(Math.min(1, Math.hypot(pen.W, pen.H) / aim.k / 4)) * 1.05 + 0.01);
const detailOf = (pen: Pen, aim: Aim) => (!aim.world && pen.W / aim.k < 0.2 ? "10m" : "50m");

/** The colours of sea, land and lines in a look. */
const colours = cached((look: Pen["look"]) => {
  const light = brightness(look.bg[0]) > 0.3;
  // a look of many colours has one that is water
  return { sea: look.cycle?.[1] ?? mix(look.bg.at(-1)!, "#2F8FD8", light ? 0.24 : 0.06), land: light ? look.card : mix(look.card, look.ink, 0.13), coast: mix(look.line, look.ink, light ? 0.45 : 0.15), border: mix(look.line, light ? look.ink : look.bg[0], 0.2) };
});

const base = new Map<string, Surface>();
/** Sea, land, coasts and borders. A view that stays is painted once. */
function ground(pen: Pen, aim: Aim, centre: Point, stays: boolean): Surface {
  const { W, H, S, look } = pen;
  const key = stays ? JSON.stringify([aim, centre, W, H, S, look.bg, look.card, look.line]) : `moving ${W}x${H} ${S}`;
  const known = base.get(key);
  if (known && stays) return known;
  const surface = known ?? createSurface(Math.round(W * S), Math.round(H * S));
  if (!known) base.set(key, surface);
  if (base.size > 5) base.delete([...base.keys()].find((name) => name !== key && !name.startsWith("moving"))!);
  const g = surface.getContext("2d");
  g.setTransform(S, 0, 0, S, 0, 0);
  const { sea, land, coast, border } = colours(look);
  g.fillStyle = aim.ball ? look.bg[0] : sea;
  g.fillRect(0, 0, W, H);
  if (aim.ball) {
    // the ball stands out from the room around it, and is darker at its edge
    const r = aim.k * (aim.ball + (1 - aim.ball) * 2);
    const light = g.createRadialGradient(centre[0] - r * 0.3, centre[1] - r * 0.35, r * 0.1, ...centre, r);
    light.addColorStop(0, mix(sea, "#FFFFFF", 0.22));
    light.addColorStop(1, mix(sea, "#000000", 0.22));
    g.fillStyle = light;
    g.beginPath();
    g.arc(...centre, r, 0, Math.PI * 2);
    g.fill();
  }
  const { countries, edges } = landsOf(detailOf(pen, aim));
  const far = reachOf(pen, aim);
  const seen = ({ mid, reach }: Pick<Shape, "mid" | "reach">) => aim.world || apart(aim.mid, mid) - reach < far;
  const trace = tracer(aim, centre, 0.8 / S);
  inside(g, aim, centre, () => {
    g.beginPath();
    for (const { shapes } of countries) for (const shape of shapes) if (seen(shape)) for (const ring of shape.rings) trace(g, ring, true);
    g.fillStyle = land;
    g.fill("evenodd");
    g.lineJoin = "round";
    for (const [color, width, coasts] of [[border, 2, false], [coast, 2.6, true]] as const) {
      g.beginPath();
      for (const edge of edges) if (edge.coast === coasts && seen(edge)) trace(g, edge.line, false);
      g.strokeStyle = color;
      g.lineWidth = width;
      g.stroke();
    }
  });
  return surface;
}

interface Label { item: Item; /** Inside its country, or on a plate beside the point. */ inside: boolean; x: number; y: number; size: number; r: Rect; point: Point; flag: string }
const hits = (a: Rect, b: Rect, gap = 8) => a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;

/** Every level line inside some land that has room for letters of this height above and below it, the best one first: long, and
 *  near the middle. */
function rowsIn(rings: Point[][], box: Rect, h: number, enough = Infinity): { x: number; y: number; w: number }[] {
  const ys = rings.flat().map(([, y]) => y);
  const [top, bottom] = [Math.max(box.y, Math.min(...ys)), Math.min(box.y + box.h, Math.max(...ys))];
  const spans = (y: number) => {
    const xs: number[] = [];
    for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if (ring[i][1] > y !== ring[j][1] > y) xs.push(ring[i][0] + ((ring[j][0] - ring[i][0]) * (y - ring[i][1])) / (ring[j][1] - ring[i][1]));
    xs.sort((a, b) => a - b);
    return Array.from({ length: Math.floor(xs.length / 2) }, (_, i) => [Math.max(box.x, xs[i * 2]), Math.min(box.x + box.w, xs[i * 2 + 1])]).filter(([a, b]) => b > a);
  };
  const worth = ({ y, w }: { y: number; w: number }) => Math.min(w, enough * 1.25) * (1 - 0.7 * Math.abs(y - (top + bottom) / 2) / (bottom - top || 1));
  return Array.from({ length: 47 }, (_, i) => top + ((bottom - top) * (i + 1)) / 48).flatMap((y) => {
    const rows = h ? [y - h / 2, y, y + h / 2] : [y];
    const common = rows.map(spans).reduce((all, row) => all.flatMap(([a, b]) => row.map(([c, d]) => [Math.max(a, c), Math.min(b, d)]).filter(([c, d]) => d > c)));
    return common.map(([a, b]) => ({ x: (a + b) / 2, y, w: b - a }));
  }).sort((a, b) => worth(b) - worth(a));
}

const [NAME, MORE] = [{ size: 36, weight: 800 }, { size: 28, weight: 500 }];
/** How far something is: a round number of kilometres, as long as it is here. */
function scaleOf(pen: Pen, aim: Aim, box: Rect): { text: string; long: number; x: number; y: number; r: Rect } | undefined {
  if (aim.world || aim.ball) return undefined;
  const most = (Math.min(pen.W, 1500) * 0.18 * EARTH) / aim.k;
  const power = 10 ** Math.floor(Math.log10(most));
  const km = power * ([5, 2, 1].find((x) => x * power <= most) ?? 1);
  const [text, long] = [`${km.toLocaleString("en")} km`, (km / EARTH) * aim.k];
  const w = Math.max(long, pen.width(text, { size: 28, weight: 700 })) + 28;
  const r = { x: box.x + box.w - 40 - w, y: box.y + box.h - 72, w, h: 62 };
  return { text, long, x: r.x + w / 2, y: r.y + 47, r };
}
/** The rows in the corner that say what a colour means. */
const legend = (pen: Pen, scene: Scene, box: Rect): { item: Item; r: Rect }[] => scene.items.filter(({ geo }) => geo?.kind === "group").map((item, i, all) => ({ item, r: { x: box.x + 40, y: box.y + box.h - 62 - (all.length - 1 - i) * 66, w: pen.width(item.label, NAME) + 82, h: 56 } }));

const labels = new WeakMap<Aim, { scene: Scene; labels: Label[] }>();
/** Where the names stand in a view that has come to rest: in the land if there is room, else beside it. */
function labelsOf(pen: Pen, scene: Scene, aim: Aim, box: Rect, centre: Point): Label[] {
  const known = labels.get(aim);
  if (known?.scene === scene) return known.labels;
  const at = flat(aim);
  const spot = (v: Vector): Point => {
    const [x, y] = at(...v);
    return [centre[0] + x, centre[1] + y];
  };
  const far = reachOf(pen, aim);
  // what lies on top finds its place first
  const order = ["place", "area", "line", "country"];
  const items = scene.items.filter(({ geo }) => geo && geo.kind !== "group").sort((a, b) => order.indexOf(a.geo!.kind) - order.indexOf(b.geo!.kind));
  const taken: Rect[] = [...legend(pen, scene, box).map(({ r }) => r), ...[scaleOf(pen, aim, box)?.r ?? []].flat()];
  const family = pen.look.head;
  const lettersOf = (item: Item, size: number): Rect => {
    const w = pen.width(item.label, { size, weight: 800, family }) + (item.icon ? size * 1.35 : 0);
    return { x: -w / 2, y: -size * 0.6, w: Math.max(w, item.detail ? pen.width(item.detail, { size: 30, weight: 600 }) : 0), h: size * 1.2 + (item.detail ? 38 : 0) };
  };
  const spots = items.map((item): { item: Item; point: Point; w: number; h: number; land?: { x: number; y: number; size: number } } | undefined => {
    const { kind, points = [] } = item.geo!;
    if (kind === "place") {
      const v = onSphere(points[0]);
      const point = spot(v);
      if (apart(aim.mid, v) > far || point[0] < box.x || point[0] > box.x + box.w || point[1] < box.y || point[1] > box.y + box.h) return undefined;
      taken.push({ x: point[0] - 13, y: point[1] - 13, w: 26, h: 26 });
      return { item, point, w: 26, h: 26 };
    }
    if (kind === "line") {
      const way = points.map(onSphere).map(spot).filter(([x, y]) => x > box.x && x < box.x + box.w && y > box.y && y < box.y + box.h);
      return way.length ? { item, point: way[Math.floor(way.length / 2)], w: 20, h: 20 } : undefined;
    }
    const outlines = kind === "area" ? [[points.map(onSphere).map(spot)]] : shapesOf(item)[0].filter((shape) => aim.world || apart(aim.mid, shape.mid) - shape.reach < far).map(({ rings }) => rings.map((ring) => thin(ring, 900).map(spot)));
    const lands = outlines.flatMap((rings) => rowsIn(rings, box, 0).slice(0, 1).map((land) => ({ rings, land }))).sort((a, b) => b.land.w - a.land.w);
    if (!lands.length) return undefined;
    const [{ rings, land }] = lands;
    const [xs, ys] = [rings[0].map(([x]) => x), rings[0].map(([, y]) => y)];
    const whole = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    // the largest letters for which there is room
    for (let size = 66; size >= 28; size *= 0.9) {
      const letters = lettersOf(item, size);
      const row = rowsIn(rings, box, letters.h * 1.05, letters.w / 0.86).find((row) => row.w * 0.9 >= letters.w && !taken.some((other) => hits({ ...letters, x: row.x - letters.w / 2, y: row.y - letters.h / 2 }, other, 14)));
      if (!row) continue;
      const y = row.y - (letters.h - size * 1.2) / 2;
      taken.push(kind === "area" ? whole : { ...letters, x: row.x - letters.w / 2, y: row.y - letters.h / 2 });
      return { item, point: [row.x, y], w: whole.w, h: whole.h, land: { x: row.x, y, size } };
    }
    taken.push(kind === "area" ? whole : { x: land.x - 13, y: land.y - 13, w: 26, h: 26 });
    return { item, point: [land.x, land.y], w: Math.min(land.w, whole.w), h: whole.h };
  });
  const made = spots.flatMap((found): Label[] => {
    if (!found) return [];
    const { item, point, land } = found;
    const flag = item.icon;
    if (land) {
      const w = pen.width(item.label, { size: land.size, weight: 800, family }) + (flag ? land.size * 1.35 : 0);
      return [{ item, inside: true, ...land, r: { x: land.x - w / 2, y: land.y - land.size * 0.6, w, h: land.size * 1.2 + (item.detail ? 38 : 0) }, point, flag }];
    }
    const [w, h] = [Math.max(pen.width(item.label, NAME) + (flag ? 50 : 0), item.detail ? pen.width(item.detail, MORE) : 0) + 36, item.detail ? 96 : 60];
    const [dx, dy] = [found.w / 2 + 26, found.h / 2 + 26];
    const ways: Point[] = [[1, 0], [-1, 0], [0, -1], [0, 1], [1, -1], [-1, -1], [1, 1], [-1, 1]];
    const places = [1, 1.6, 2.4].flatMap((k) => ways.map(([sx, sy]): Rect => ({ x: point[0] + sx * dx * k - (sx > 0 ? 0 : sx < 0 ? w : w / 2), y: point[1] + sy * dy * k - (sy > 0 ? 0 : sy < 0 ? h : h / 2), w, h })));
    const free = places.find((r) => r.x >= box.x && r.x + w <= box.x + box.w && r.y >= box.y && r.y + h <= box.y + box.h && !taken.some((other) => hits(r, other)));
    const r = free ?? { ...places[0], x: Math.max(box.x, Math.min(box.x + box.w - w, places[0].x)), y: Math.max(box.y, Math.min(box.y + box.h - h, places[0].y)) };
    taken.push(r);
    return [{ item, inside: false, x: r.x, y: r.y, size: NAME.size, r, point, flag }];
  });
  labels.set(aim, { scene, labels: made });
  return made;
}

/** The colour of everything that lights up. Many countries are of one kind; a few are told apart. */
function huesOf(pen: Pen, scene: Scene): Map<Item, string> {
  const { look } = pen;
  const list = [look.hi, look.alt, "#7C5CF0", "#0E93A6", "#B8690A", look.good, look.bad];
  const lands = scene.items.filter(({ geo }) => geo && geo.kind !== "place" && geo.kind !== "line");
  const few = lands.length <= 5;
  return new Map(scene.items.map((item) => [item, !lands.includes(item) ? look.hi : few || item.geo!.kind === "group" ? list[lands.indexOf(item) % list.length] : item.geo!.kind === "area" ? look.alt : look.hi]));
}

export function atlas(pen: Pen, scene: Scene, area: Rect, view: View): void {
  const { g, look } = pen;
  const box = roomFor(pen, scene, area);
  const list = stopsOf(pen, scene, box, view);
  const centre: Point = [box.x + box.w / 2, box.y + box.h / 2];
  let [aim, moving, rest] = [list[0].aim, 0, list[0].aim];
  list.slice(1).forEach((stop, i) => {
    const p = pen.p(stop.t, stop.takes, inOutSine);
    if (!p) return;
    const from = list[i].aim;
    // a flat map of the whole earth cannot turn: there the pictures change places on the way
    aim = p < 1 && from.world !== stop.aim.world ? (p < 0.5 ? { ...from, k: from.k * (1 + p) } : { ...stop.aim, k: stop.aim.k * (0.4 + 0.6 * (p * 2 - 1)) }) : onTheWay(from, stop.aim, p, pen.W);
    moving = p < 1 ? p : 0;
    rest = p < 0.5 ? from : stop.aim;
  });
  const come = scene.index && !scene.there ? pen.p(scene.start, SWITCH, linear) : 1;
  const surface = ground(pen, aim, centre, !moving);
  pen.put(0, 0, { a: come }, () => g.drawImage(surface as unknown as CanvasImageSource, 0, 0, pen.W, pen.H));

  const at = flat(aim);
  const spot = (v: Vector): Point => {
    const [x, y] = at(...v);
    return [centre[0] + x, centre[1] + y];
  };
  const far = reachOf(pen, aim);
  const hues = huesOf(pen, scene);
  const { sea } = colours(look);
  const trace = tracer(aim, centre, 0.7 / pen.S);
  const outline = (item: Item) => {
    g.beginPath();
    if (item.geo!.kind === "area") {
      for (const [i, point] of item.geo!.points!.map(onSphere).entries()) g[i ? "lineTo" : "moveTo"](...spot(point));
      g.closePath();
    } else for (const name of item.geo!.names!) for (const shape of country(name, detailOf(pen, aim)).shapes) if (aim.world || apart(aim.mid, shape.mid) - shape.reach < far) for (const ring of shape.rings) trace(g, ring, true);
  };
  pen.layer = "scenery";
  const lands = scene.items.filter(({ geo }) => geo && /^(country|group|area)$/.test(geo.kind));
  // areas lie over countries
  for (const item of [...lands.filter(({ geo }) => geo!.kind !== "area"), ...lands.filter(({ geo }) => geo!.kind === "area")]) {
    const p = pen.p(item.cue, 0.45);
    if (!p) continue;
    const hue = hues.get(item)!;
    const flash = p * (1 - pen.p(item.cue + 0.5, 0.7));
    // A surveyed area sits over the map. Keep both its land and its water legible.
    if (item.geo!.kind === "area") {
      const points = item.geo!.points!.map(onSphere).map(spot);
      const sums = points.map(([x, y]) => x + y);
      const base = sums[0];
      const lo = Math.max(0, Math.min(...sums)), hi = Math.min(pen.W + pen.H, Math.max(...sums));
      pen.put(0, 0, { a: p }, () => inside(g, aim, centre, () => {
        outline(item);
        g.save();
        g.clip("evenodd");
        const a = g.globalAlpha;
        g.fillStyle = hue;
        g.globalAlpha = a * (0.14 + 0.1 * flash);
        g.fillRect(0, 0, pen.W, pen.H);
        g.globalAlpha = a * 0.42;
        g.strokeStyle = hue;
        g.lineWidth = 2.4;
        g.beginPath();
        for (let s = base + Math.floor((lo - base) / 32) * 32; s <= hi + 2; s += 32) {
          g.moveTo(s, 0);
          g.lineTo(s - pen.H, pen.H);
        }
        g.stroke();
        g.restore();
        outline(item);
        g.lineJoin = "round";
        g.lineWidth = 10 + flash * 6;
        g.strokeStyle = inkOn(hue);
        g.stroke();
        g.lineWidth = 5 + flash * 6;
        g.strokeStyle = hue;
        g.stroke();
      }));
      continue;
    }
    pen.put(0, 0, { a: p, dy: 7 }, () => inside(g, aim, centre, () => {
      outline(item);
      g.fillStyle = "rgba(0,0,0,0.22)";
      g.fill("evenodd");
    }));
    pen.put(0, 0, { a: p }, () => inside(g, aim, centre, () => {
      outline(item);
      g.fillStyle = hue;
      g.fill("evenodd");
      g.lineJoin = "round";
      g.lineWidth = 3 + flash * 6;
      g.strokeStyle = mix(hue, look.ink, 0.45);
      g.stroke();
    }));
  }
  for (const item of scene.items.filter(({ geo }) => geo?.kind === "line")) pen.line(item.geo!.points!.map(onSphere).map(spot), { p: pen.p(item.cue, 1.1, "inOutCubic"), color: look.mark, width: 8 });

  const known = labelsOf(pen, scene, rest, box, centre);
  // names go before the view sets out, and come when it has arrived
  const quiet = !moving ? 1 : moving < 0.5 ? Math.max(0, 1 - moving / 0.18) : Math.max(0, (moving - 0.8) / 0.2);
  /** Where a route may begin: outside of the name that stands there. */
  const edge = (item: Item, towards: Point): Point => {
    const label = known.find((x) => x.item === item);
    const from = label ? (label.inside ? ([label.r.x + label.r.w / 2, label.r.y + label.r.h / 2] as Point) : label.point) : spot(pointsOf(item).length > 1 ? middleOf(item) : pointsOf(item)[0]);
    const [dx, dy] = [towards[0] - from[0], towards[1] - from[1]];
    const long = Math.hypot(dx, dy) || 1;
    const room = label?.inside ? Math.min((label.r.w / 2 + 20) / Math.abs(dx / long || 1e-9), (label.r.h / 2 + 20) / Math.abs(dy / long || 1e-9)) : 24;
    return [from[0] + (dx / long) * Math.min(room, long * 0.4), from[1] + (dy / long) * Math.min(room, long * 0.4)];
  };
  const middle = (item: Item): Point => {
    const label = known.find((x) => x.item === item);
    return label?.inside ? [label.x, label.y] : label ? label.point : spot(middleOf(item));
  };
  const routes = scene.items.filter(({ from, to }) => from && to);
  routes.forEach((route, i) => {
    // what runs in the corner takes its time: "878 km" is gone when the number has come to that
    const [takes] = timesFor(scene, route.label);
    const come = takes ? pen.p(route.cue, 0.4) : 1;
    const p = come && (takes ? pen.p(0, takes, "linear") : pen.p(route.cue, 1.1, "inOutCubic"));
    if (!p) return;
    const [begin, end] = [0, 1].map((side) => route.ends?.[side] && spot(onSphere(route.ends[side])));
    const [a, b] = [begin ?? edge(route.from!, end ?? middle(route.to!)), end ?? edge(route.to!, begin ?? middle(route.from!))];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    // up, wherever it goes; of a way there and back, the second takes the other side
    const back = routes.slice(0, i).some((other) => other.from === route.to && other.to === route.from);
    const bend = long * 0.13 * (b[0] >= a[0] ? 1 : -1) * (back ? -1 : 1);
    pen.layer = "scenery";
    // of a way that leaves the picture, only a hint
    const shown = [a, b].every(([x, y]) => x > 0 && x < pen.W && y > 0 && y < pen.H);
    let way = { at: (_: number): Point => a };
    pen.put(0, 0, { a: (shown ? 1 : 0.4) * Math.min(come, p * 4) }, () => {
      pen.put(0, 0, { a: 0.55 }, () => pen.arrow(a, b, { p, bend, color: sea, width: 18, head: false }));
      way = pen.arrow(a, b, { p, bend, color: look.ink, width: 8, both: route.both });
    });
    const [icon, text] = [route.icon, route.label];
    if (icon && p < 1) pen.put(0, 0, { a: come }, () => pen.icon(icon, ...way.at(p), 84));
    if (text && shown && quiet) {
      pen.layer = `route ${i + 1}`;
      // on the way, or beside it where a name is in the way
      const half = (pen.width(text, { size: 32, weight: 700 }) + (icon ? 85 : 38)) / 2;
      const [nx, ny] = [(b[1] - a[1]) / (long || 1), (a[0] - b[0]) / (long || 1)];
      const places = [0, 60, -60, 110, -110].flatMap((off) => [0.5, 0.4, 0.6, 0.3, 0.7].map((k): Point => [way.at(k)[0] + nx * off, way.at(k)[1] + ny * off]));
      const within = places.filter(([x, y]) => x - half > box.x && x + half < box.x + box.w && y - 30 > box.y && y + 30 < box.y + box.h);
      if (!within.length) return;
      const [x, y] = within.find(([x, y]) => !known.some(({ r, point }) => [r, { x: point[0] - 14, y: point[1] - 14, w: 28, h: 28 }].some((other) => hits({ x: x - half, y: y - 28, w: half * 2, h: 56 }, other, 4)))) ?? within[0];
      pen.put(x, y, { a: quiet * pen.p(route.cue + (icon ? 0.95 : 0.35), 0.35), k: 0.9 + 0.1 * pen.p(route.cue + 0.6, 0.4, "outBack") }, () => pen.chip(text, x, y, { size: 32, icon, fill: look.ink, ink: inkOn(look.ink) }));
    }
  });

  for (const { item, inside, x, y, size, r, point, flag } of known) {
    const now = pen.p(item.cue, 0.4);
    const mark = item.geo!.kind === "place";
    if (mark && now) {
      const [px, py] = moving ? spot(onSphere(item.geo!.points![0])) : point;
      pen.layer = "scenery";
      const wave = pen.p(item.cue + 0.05, 0.9);
      pen.put(px, py, { a: 1 - wave }, () => pen.disc(px, py, 14 + 50 * wave, { stroke: look.mark, width: 6 }));
      pen.put(px, py, { k: 0.4 + 0.6 * pen.p(item.cue, 0.35, "outBack"), a: now }, () => {
        pen.disc(px, py, 15, { fill: look.card });
        pen.disc(px, py, 10, { fill: look.mark });
      });
    }
    if (!now || !quiet) continue;
    pen.layer = `name ${item.label}`;
    const hue = hues.get(item)!;
    pen.put(inside ? x : point[0], inside ? y : point[1], { ...pen.enter(item.cue), a: now * quiet }, () => {
      if (inside) {
        const color = inkOn(hue);
        const mark = flag ? size * 1.35 : 0;
        if (item.geo!.kind === "area") {
          const w = Math.max(r.w, item.detail ? pen.width(item.detail, { ...MORE, size: 30, weight: 600 }) : 0);
          pen.box({ x: x - w / 2 - 10, y: r.y, w: w + 20, h: r.h }, 5, hue, color, 3);
        }
        if (flag) pen.icon(flag, r.x + size * 0.55, y, size * 1.05, true);
        pen.text(item.label, r.x + mark, y, { size, weight: 800, family: look.head, color });
        if (item.detail) pen.text(item.detail, x, y + size * 0.6 + 20, { ...MORE, size: 30, weight: 600, color, align: "center" });
        return;
      }
      const end: Point = [Math.max(r.x + 8, Math.min(r.x + r.w - 8, point[0])), Math.max(r.y + 8, Math.min(r.y + r.h - 8, point[1]))];
      if (Math.hypot(end[0] - point[0], end[1] - point[1]) > 44) pen.line([point, end], { color: look.ink, width: 4 });
      if (!mark) pen.disc(...point, 9, { fill: look.ink });
      if (pen.hand) pen.hand.plate(pen, r);
      else pen.box(r, 14, look.card, mix(look.card, look.ink, 0.35), 3);
      if (flag) pen.icon(flag, r.x + 38, r.y + (item.detail ? 32 : 30), 42, true);
      pen.text(item.label, r.x + 18 + (flag ? 50 : 0), r.y + (item.detail ? 32 : 30), NAME);
      if (item.detail) pen.text(item.detail, r.x + 18, r.y + 70, { ...MORE, color: look.sub });
    });
  }

  // groups have their names in a corner
  legend(pen, scene, box).forEach(({ item, r }) => {
    pen.layer = `name ${item.label}`;
    const y = r.y + 28;
    pen.put(box.x, y, pen.enter(item.cue), () => {
      if (pen.hand) pen.hand.plate(pen, r);
      else pen.box(r, 14, look.card, mix(look.card, look.ink, 0.35), 3);
      pen.disc(r.x + 32, y, 14, { fill: hues.get(item)! });
      pen.text(item.label, r.x + 60, y, NAME);
    });
  });

  // how far that is
  const scale = scaleOf(pen, rest, box);
  if (scale && quiet) {
    const { text, long, x, y, r } = scale;
    pen.layer = "scale";
    pen.put(0, 0, { a: come * quiet }, () => {
      pen.put(0, 0, { a: 0.8 }, () => pen.box(r, look.radius / 2, look.card));
      pen.line([[x - long / 2, y - 9], [x - long / 2, y], [x + long / 2, y], [x + long / 2, y - 9]], { color: look.ink, width: 4 });
      pen.text(text, x, y - 24, { size: 28, weight: 700, align: "center" });
    });
  }
  if (scene.opts.source) {
    pen.layer = "source";
    pen.put(0, 0, { a: pen.p(scene.start + 0.6, 0.4) }, () => pen.chip(`Source: ${scene.opts.source}`, area.x, area.y + area.h - 26, { size: 26, weight: 500, fill: look.card, ink: look.sub, align: "left" }));
  }
  if (scene.title) {
    const { text, width, style, r } = titlePlate(pen, scene);
    pen.layer = "heading";
    pen.put(60, 90, heads(pen, scene), () => {
      if (pen.hand) pen.hand.plate(pen, r);
      else pen.box(r, look.radius, look.cycle ? look.card : look.bg[0], look.edge ? look.line : undefined, look.edge);
      pen.block(text, { x: r.x + 28, y: r.y, w: width + 4, h: r.h }, style);
    });
  }
}

const middleOf = (item: Item): Vector => {
  const { kind, points = [] } = item.geo!;
  if (kind === "country") return shapesOf(item)[0][0].mid;
  const all = points.map(onSphere);
  return all.length > 1 ? all.slice(1).reduce((mid, p, i) => between(mid, p, 1 / (i + 2)), all[0]) : (all[0] ?? [1, 0, 0]);
};
