// The countries of the world, as Natural Earth draws them (public domain), and ways to lay a ball flat. Points are kept on the
// unit sphere, so that to draw a map from any side takes three products a point and no angles.
import { readFileSync } from "node:fs";
import { depFile } from "./paths.ts";

export type Place = [lat: number, lon: number];
export type Vector = [x: number, y: number, z: number];
/** Points on the sphere: x, y and z, one after the other. */
export type Line = Float64Array;
/** A piece of land: its outline first, then the holes in it. */
export interface Shape { rings: Line[]; /** Around which point it lies, and how far it reaches from there (radians). */ mid: Vector; reach: number; /** Roughly, in square radians. */ area: number }
export interface Country { name: string; /** Its two letters, if it has any. */ code: string; shapes: Shape[] }

/** A side to look from: the point in the middle, and how many units a radian takes there. `ball` is 0 for a flat map with true
 *  areas and 1 for a globe; `world` is the whole earth at once. */
export interface Aim { mid: Vector; k: number; ball: number; world?: boolean }

const RAD = Math.PI / 180;
export const EARTH = 6371;
export const onSphere = ([lat, lon]: Place): Vector => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];
export const placeOf = ([x, y, z]: Vector): Place => [Math.asin(Math.max(-1, Math.min(1, z))) / RAD, Math.atan2(y, x) / RAD];
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v: Vector): Vector => {
  const long = Math.hypot(...v) || 1;
  return [v[0] / long, v[1] / long, v[2] / long];
};
/** How far apart two points are, in radians. */
export const apart = (a: Vector, b: Vector): number => Math.acos(Math.max(-1, Math.min(1, dot(a, b))));
/** The point that is `p` of the shortest way from `a` to `b`. */
export function between(a: Vector, b: Vector, p: number): Vector {
  const angle = apart(a, b);
  if (angle < 1e-6) return p < 0.5 ? a : b;
  const [u, v] = [Math.sin((1 - p) * angle), Math.sin(p * angle)];
  return unit([a[0] * u + b[0] * v, a[1] * u + b[1] * v, a[2] * u + b[2] * v]);
}

/** The whole earth in the projection Equal Earth, by Šavrič, Patterson and Jenny: takes the longitude (radians) and the sine of the
 *  latitude. Greenwich is in the middle. */
export function wholeEarth({ k, mid }: Aim): (lon: number, z: number) => [number, number] {
  const [A, B, C, D] = [1.340264, -0.081106, 0.000893, 0.003796];
  const height = (t: number) => t * (A + B * t ** 2 + t ** 6 * (C + D * t ** 2));
  const tilt = (z: number) => Math.asin((Math.sqrt(3) / 2) * Math.max(-1, Math.min(1, z)));
  const middle = height(tilt(mid[2]));
  return (lon, z) => {
    const t = tilt(z);
    return [((2 * Math.sqrt(3) * lon * Math.cos(t)) / (3 * (A + 3 * B * t ** 2 + t ** 6 * (7 * C + 9 * D * t ** 2)))) * k, (middle - height(t)) * k];
  };
}

/** Lays the sphere flat: takes x, y, z and returns where that is, seen from the middle of the picture (y goes down). */
export function flat(aim: Aim): (x: number, y: number, z: number) => [number, number] {
  const { k, ball } = aim;
  if (aim.world) {
    const at = wholeEarth(aim);
    return (x, y, z) => at(Math.atan2(y, x), z);
  }
  const [c, e, n] = around(aim.mid);
  return (x, y, z) => {
    const [right, up, near] = [x * e[0] + y * e[1], x * n[0] + y * n[1] + z * n[2], x * c[0] + y * c[1] + z * c[2]];
    // Lambert's equal area; a globe has nothing beyond its edge
    const wide = Math.sqrt(2 / Math.max(1e-6, 1 + near));
    const f = ball ? wide + ((near >= 0 ? 1 : 1 / (Math.hypot(right, up) || 1)) - wide) * ball : wide;
    return [right * f * k, -up * f * k];
  };
}
/** The point in the middle, and the ways to the east and to the north from there. */
function around(mid: Vector): [Vector, Vector, Vector] {
  const e = unit(Math.hypot(mid[0], mid[1]) < 1e-9 ? [0, 1, 0] : [-mid[1], mid[0], 0]);
  return [mid, e, [mid[1] * e[2] - mid[2] * e[1], mid[2] * e[0] - mid[0] * e[2], mid[0] * e[1] - mid[1] * e[0]]];
}
/** The point of a flat map that is (x, y) radians from its middle. */
function unflat(mid: Vector, x: number, y: number): Vector {
  const [c, e, n] = around(mid);
  const far = Math.hypot(x, y);
  if (far < 1e-9) return mid;
  const angle = 2 * Math.asin(Math.min(1, far / 2));
  return unit([0, 1, 2].map((i) => c[i] * Math.cos(angle) + (Math.sin(angle) / far) * (x * e[i] - y * n[i])) as Vector);
}

/** From where all of these points fit into a box, with some room around them. `least` is how much of the earth, in km, has to be
 *  seen at the least. */
export function fit(points: Vector[], box: { w: number; h: number }, least: number, ball = 0): Aim & { /** How far the points reach from the middle, in radians. */ reach: number } {
  let mid = unit(points.reduce<Vector>((sum, p) => [sum[0] + p[0], sum[1] + p[1], sum[2] + p[2]], [0, 0, 0]));
  let [w, h] = [0, 0];
  for (let i = 0; i < 5; i++) {
    const at = flat({ mid, k: 1, ball: 0 });
    const spots = points.map((p) => at(...p));
    const [xs, ys] = [spots.map(([x]) => x), spots.map(([, y]) => y)];
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    [w, h] = [right - left, bottom - top];
    mid = unflat(mid, (left + right) / 2, (top + bottom) / 2);
  }
  const reach = Math.max(...points.map((p) => apart(mid, p)));
  if (ball) return { mid, k: Math.min(box.w * 0.5, box.h * 0.6), ball, reach };
  const room = 1.14;
  return { mid, k: Math.min(box.w / Math.max(w * room, least / EARTH), box.h / Math.max(h * room, least / EARTH)), ball: 0, reach };
}

/** On the way from one view to another: what is on screen moves evenly, however much larger it gets, and a long way is seen
 *  from further up. */
export function onTheWay(a: Aim, b: Aim, p: number, width: number): Aim {
  if (p <= 0) return a;
  if (p >= 1) return b;
  const angle = apart(a.mid, b.mid);
  const lift = Math.max(0, Math.min(24, (angle * Math.min(a.k, b.k)) / width - 0.8));
  const near = (p: number) => Math.exp(Math.log(a.k) * (1 - p) + Math.log(b.k) * p) / (1 + lift * Math.sin(Math.PI * p) ** 2);
  const steps = 40;
  let [gone, all] = [0, 0];
  for (let i = 0; i < steps; i++) {
    const part = 1 / near((i + 0.5) / steps);
    gone += part * Math.max(0, Math.min(1, p * steps - i));
    all += part;
  }
  return { mid: between(a.mid, b.mid, gone / all), k: near(p), ball: a.ball + (b.ball - a.ball) * p };
}

export type Detail = "50m" | "10m";
interface Topology { transform: { scale: [number, number]; translate: [number, number] }; arcs: [number, number][][]; objects: { countries: { geometries: { type: string; id?: string; arcs: number[][] | number[][][]; properties: { name: string } }[] } } }
export interface Lands { countries: Country[]; /** Every coast and every border, once. */ edges: (Pick<Shape, "mid" | "reach"> & { line: Line; coast: boolean })[] }

const files = new Map<Detail, Topology>();
const read = (detail: Detail): Topology => {
  const known = files.get(detail);
  if (known) return known;
  const file = JSON.parse(readFileSync(depFile(`world-atlas/countries-${detail}.json`), "utf8")) as Topology;
  files.set(detail, file);
  return file;
};

function bounds(line: Line): Pick<Shape, "mid" | "reach"> {
  const sum: Vector = [0, 0, 0];
  for (let i = 0; i < line.length; i++) sum[i % 3] += line[i];
  const mid = unit(sum);
  let least = 1;
  for (let i = 0; i < line.length; i += 3) least = Math.min(least, line[i] * mid[0] + line[i + 1] * mid[1] + line[i + 2] * mid[2]);
  return { mid, reach: Math.acos(Math.max(-1, least)) };
}

const lands = new Map<Detail, Lands>();
/** All countries, in 1:50 million or, for a close look, in 1:10 million. */
export function landsOf(detail: Detail): Lands {
  const known = lands.get(detail);
  if (known) return known;
  const { transform: { scale, translate }, arcs, objects } = read(detail);
  const lines = arcs.map((arc) => {
    let [x, y] = [0, 0];
    const line = new Float64Array(arc.length * 3);
    arc.forEach(([dx, dy], i) => {
      [x, y] = [x + dx, y + dy];
      line.set(onSphere([y * scale[1] + translate[1], x * scale[0] + translate[0]]), i * 3);
    });
    return line;
  });
  const uses = new Uint8Array(lines.length);
  const ringOf = (ids: number[]): Line => {
    const parts = ids.map((id, i) => {
      uses[id < 0 ? ~id : id]++;
      const line = lines[id < 0 ? ~id : id];
      // where one arc ends, the next one begins: that point is needed once
      if (id >= 0) return i ? line.subarray(3) : line;
      const back = new Float64Array(line.length);
      for (let k = 0; k < line.length; k += 3) back.set(line.subarray(line.length - 3 - k, line.length - k), k);
      return i ? back.subarray(3) : back;
    });
    const ring = new Float64Array(parts.reduce((sum, { length }) => sum + length, 0));
    let at = 0;
    for (const part of parts) {
      ring.set(part, at);
      at += part.length;
    }
    return ring;
  };
  const countries = objects.countries.geometries.filter(({ arcs }) => arcs).map(({ type, id = "", arcs, properties }): Country => {
    const shapes = (type === "Polygon" ? [arcs as number[][]] : (arcs as number[][][])).map((rings) => {
      const lines = rings.map(ringOf);
      const around = bounds(lines[0]);
      const at = flat({ mid: around.mid, k: 1, ball: 0 });
      let twice = 0;
      let [px, py] = at(lines[0][lines[0].length - 3], lines[0][lines[0].length - 2], lines[0][lines[0].length - 1]);
      for (let i = 0; i < lines[0].length; i += 3) {
        const [x, y] = at(lines[0][i], lines[0][i + 1], lines[0][i + 2]);
        twice += px * y - x * py;
        [px, py] = [x, y];
      }
      return { rings: lines, ...around, area: Math.abs(twice) / 2 };
    });
    return { name: properties.name, code: codeOf(properties.name, Number(id)), shapes: shapes.sort((a, b) => b.area - a.area) };
  });
  const made = { countries, edges: lines.map((line, i) => ({ line, coast: uses[i] < 2, ...bounds(line) })) };
  lands.set(detail, made);
  return made;
}

/** The land that people think of: the largest piece, what is about as large, and the islands off its coast; not a territory
 *  on the other side of an ocean. */
export function mainland({ shapes }: Country): Shape[] {
  const main = shapes.filter(({ area }) => area > shapes[0].area * 0.25);
  const rest = new Set(shapes.filter((shape) => !main.includes(shape)));
  for (let found = true; found;) {
    found = false;
    for (const shape of rest) {
      if (!main.some((other) => apart(other.mid, shape.mid) < other.reach + shape.reach && nearby(other.rings[0], shape.rings[0], 3.5 * RAD))) continue;
      main.push(shape);
      rest.delete(shape);
      found = true;
    }
  }
  return main;
}
/** Whether two outlines come closer to each other than `limit` anywhere. */
function nearby(a: Line, b: Line, limit: number): boolean {
  const least = Math.cos(limit);
  const step = (line: Line) => Math.max(1, Math.floor(line.length / 3 / 160)) * 3;
  for (let i = 0; i < a.length; i += step(a)) for (let k = 0; k < b.length; k += step(b)) if (a[i] * b[k] + a[i + 1] * b[k + 1] + a[i + 2] * b[k + 2] > least) return true;
  return false;
}

// ---- names

const LETTERS = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));
const plain = (name: string): string => name.normalize("NFD").replace(/\p{M}|['’.]/gu, "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, " ").replace(/\b(?:the|and|of)\b/g, " ").replace(/\s+/g, " ").trim();
/** What the map shortens or calls otherwise, by the number that ISO gives it. */
const NUMBERED: Record<number, string> = { 840: "US", 180: "CD", 178: "CG", 260: "TF", 275: "PS", 104: "MM", 792: "TR", 807: "MK", 336: "VA", 580: "MP", 239: "GS", 876: "WF", 663: "MF", 652: "BL", 248: "AX", 234: "FO", 446: "MO", 344: "HK", 132: "CV", 334: "HM", 581: "UM", 732: "EH", 140: "CF", 226: "GQ", 214: "DO", 70: "BA", 728: "SS", 90: "SB", 28: "AG", 659: "KN", 670: "VC", 666: "PM", 238: "FK", 136: "KY", 92: "VG", 850: "VI", 86: "IO", 796: "TC", 184: "CK", 584: "MH", 258: "PF", 612: "PN" };
/** What else people call them. */
const ALSO: Record<string, string> = {
  us: "US", usa: "US", america: "US", "united states america": "US", uk: "GB", britain: "GB", "great britain": "GB", holland: "NL", "czech republic": "CZ", burma: "MM", myanmar: "MM", "ivory coast": "CI", swaziland: "SZ", "cape verde": "CV", "east timor": "TL", macedonia: "MK",
  drc: "CD", "dr congo": "CD", "democratic republic congo": "CD", "congo kinshasa": "CD", congo: "CG", "republic congo": "CG", "congo brazzaville": "CG", vatican: "VA", palestine: "PS", turkey: "TR", uae: "AE", "russian federation": "RU", bosnia: "BA", "hong kong": "HK", macau: "MO", macao: "MO", korea: "KR", "republic korea": "KR", dprk: "KP",
};
let codes: Map<string, string> | undefined;
/** Two letters by name. */
function named(): Map<string, string> {
  if (!codes) {
    const names = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
    codes = new Map(LETTERS.flatMap((a) => LETTERS.flatMap((b): [string, string][] => {
      const name = names.of(a + b);
      // UK, SU and the like stand for another code
      return name && Intl.getCanonicalLocales(`und-${a}${b}`)[0] === `und-${a}${b}` ? [[plain(name), a + b]] : [];
    })));
    for (const [name, code] of Object.entries(ALSO)) codes.set(name, code);
  }
  return codes;
}
const codeOf = (name: string, id: number): string => NUMBERED[id] ?? named().get(plain(name)) ?? "";

/** The flag as an emoji. */
export const flagOf = (code: string): string => (/^[A-Z]{2}$/.test(code) ? String.fromCodePoint(...[...code].map((letter) => letter.charCodeAt(0) + 0x1f1a5)) : "");
/** The two letters behind a flag. */
const lettersOf = (flag: string): string => [...flag].map((sign) => sign.codePointAt(0)! - 0x1f1a5).filter((code) => code >= 65 && code <= 90).map((code) => String.fromCharCode(code)).join("");

/** The country with this name, two letters or flag, as the map calls it; "" if it has none. */
export function countryCalled(text: string): { name: string; code: string } | undefined {
  const wanted = plain(text);
  const code = lettersOf(text) || named().get(wanted) || (/^[A-Z]{2}$/.test(text.trim()) ? text.trim() : "");
  const all = read("10m").objects.countries.geometries;
  const found = all.find(({ id, properties: { name } }) => (code ? codeOf(name, Number(id)) === code : wanted && plain(name) === wanted));
  return found && { name: found.properties.name, code: codeOf(found.properties.name, Number(found.id)) };
}
export const countryNames = (): string[] => [...named().keys()];
export const country = (name: string, detail: Detail): Country => landsOf(detail).countries.find((x) => x.name === name) ?? landsOf("10m").countries.find((x) => x.name === name)!;

/** Parts of the world that are no countries: the middle, and how far they reach in degrees. */
const PARTS: Record<string, [lat: number, lon: number, reach: number]> = {
  europe: [53, 14, 21], africa: [2, 18, 37], asia: [34, 88, 45], "north america": [46, -98, 35], "central america": [15, -86, 13], "south america": [-22, -60, 36], oceania: [-22, 145, 34], australia: [-26, 134, 20], "middle east": [28, 46, 17], "southeast asia": [6, 113, 21], "east asia": [36, 118, 21], "south asia": [21, 79, 17],
  scandinavia: [63, 16, 10], mediterranean: [38, 16, 19], caribbean: [18, -72, 12], balkans: [43, 20, 7], arctic: [90, 0, 32], antarctica: [-90, 0, 28], atlantic: [28, -38, 46], "north atlantic": [54, -28, 28], pacific: [5, -165, 62], "indian ocean": [-12, 76, 46],
};
/** A part of the world as a ring of points. */
export function partOfWorld(name: string): Vector[] | undefined {
  const [lat, lon, reach] = PARTS[plain(name)] ?? [];
  if (reach === undefined) return undefined;
  const [c, e, n] = around(onSphere([lat, lon!]));
  return Array.from({ length: 24 }, (_, i) => [0, 1, 2].map((k) => c[k] * Math.cos(reach * RAD) + Math.sin(reach * RAD) * (Math.cos((i * Math.PI) / 12) * e[k] + Math.sin((i * Math.PI) / 12) * n[k])) as Vector);
}
export const partNames = (): string[] => Object.keys(PARTS);

/** What Natural Earth shows that not everybody agrees with: it draws who is in control. */
const DISPUTED: [codes: string, what: string][] = [
  ["RU UA", "Crimea is drawn with Russia"], ["MA EH", "most of Western Sahara is drawn with Morocco"], ["IL SY", "the Golan Heights are drawn with Israel"], ["IN PK CN", "Kashmir is divided along the line of control"], ["RS XK", "Kosovo is a country of its own"], ["CY", "the north of Cyprus is a country of its own"], ["SO", "Somaliland is a country of its own"], ["TW", "Taiwan is a country of its own"], ["EG SD", "Hala'ib is drawn with Egypt and Bir Tawil with Sudan"],
];
export const disputed = (codes: string[]): string[] => DISPUTED.filter(([who]) => who.split(" ").some((code) => codes.includes(code))).map(([, what]) => what);

// ---- what a script says

export interface Geo { kind: "country" | "group" | "area" | "line" | "place"; /** Countries, as the map calls them. */ names?: string[]; points?: Place[] }

const DEGREES = /(-?\d{1,3}(?:\.\d+)?)\s*(?:°\s*(?:(\d{1,2}(?:\.\d+)?)\s*['’′]\s*(?:\d{1,2}(?:\.\d+)?\s*["”″]\s*)?)?)?([NSEW](?![\p{L}]))?/giu;
const TAIL = /(?:^|[\s:=(])((?:[([]?-?\d{1,3}(?:\.\d+)?\s*(?:°[\d.'’′"”″\s]*)?(?:[NSEW](?![\p{L}]))?[)\]]?(?:\s*[,;]\s*|\s+|$))+)$/iu;
/** "Lisbon 38.72,-9.14" and "Lisbon (38.72° N, 9.14° W)": the name, and the points behind it. */
export function takePoints(text: string): [name: string, points: Place[]] {
  const tail = TAIL.exec(text)?.[1] ?? "";
  let found = [...tail.matchAll(DEGREES)].map(({ 0: { length }, 1: degrees, 2: minutes = "0", 3: side = "", index }) => ({ at: index, length, side: side.toUpperCase(), value: (Math.abs(Number(degrees)) + Number(minutes) / 60) * (degrees.startsWith("-") || /[SW]/i.test(side) ? -1 : 1) }));
  // "Bus 42 38.72,-9.14": the first number belongs to the name
  if (found.length % 2) found = found.slice(1);
  if (!found.length) return [text, []];
  const name = text.slice(0, text.length - tail.length + found[0].at).replace(/(?:\s+at)?[\s:=([,]*$/i, "");
  return [name, Array.from({ length: found.length / 2 }, (_, i): Place => {
    const [a, b] = [found[i * 2], found[i * 2 + 1]];
    return /[EW]/.test(a.side) ? [b.value, a.value] : [a.value, b.value];
  })];
}

/** What a line of a map means. */
export function geoOf(text: string): { label: string; detail?: string; geo: Geo } | { wrong: string; fix: string } {
  const [name, points] = takePoints(text);
  const sample = "- Lisbon 38.72,-9.14";
  if (points.length) {
    const out = points.find(([lat, lon]) => Math.abs(lat) > 90 || Math.abs(lon) > 180);
    if (out) return { wrong: `${out.join(",")} is nowhere on earth`, fix: `the latitude comes first, then the longitude: ${sample}` };
    if (points.length === 1) return { label: name, geo: { kind: "place", points } };
    const [, word = "", rest] = /^(?:the\s+)?(?:(area|region|zone|polygon|shape|line|path|track)\b\s*:?\s*)?(.*)$/is.exec(name)!;
    const closed = points[0].join() === points.at(-1)!.join();
    if (!word && !closed && !/\b(?:river|border|route|road|railway|cable|wall|coast|parallel|meridian)\b/i.test(name)) return { wrong: `"${name}" has ${points.length} points: is it an area or a line?`, fix: `write "- area ${name}: ..." or "- line ${name}: ..."` };
    const area = word ? /^(?:area|region|zone|polygon|shape)$/i.test(word) : closed;
    if (area && points.length < 3) return { wrong: `the area "${rest}" has two points`, fix: "give at least three, one after the other around it" };
    return { label: word ? rest : name, geo: { kind: area ? "area" : "line", points } };
  }
  const known = countryCalled(text);
  if (known) return { label: text, geo: { kind: "country", names: [known.name] } };
  const [, label = "", list = ""] = /^(.+?)\s*[:=]\s*(.+)$/s.exec(text) ?? [];
  const own = label && countryCalled(label);
  if (own) return { label, detail: list, geo: { kind: "country", names: [own.name] } };
  const members = list.split(/\s*[,;]\s*/).filter(Boolean).flatMap((part) => (countryCalled(part) ? [part] : part.split(/\s*\band\b\s*/).filter(Boolean)));
  const found = members.map((part) => countryCalled(part.replace(/^\P{L}+/u, "")));
  if (found.some(Boolean)) {
    const lost = members.filter((_, i) => !found[i]);
    return lost.length ? { wrong: `${lost.map((x) => `"${x}"`).join(" and ")} ${lost.length > 1 ? "are no countries" : "is no country"}`, fix: "use the names of countries" } : { label, geo: { kind: "group", names: found.map((x) => x!.name) } };
  }
  return { wrong: `"${label || text}" is no country on the map`, fix: `a town or any other place needs its latitude and longitude: ${sample}; an area its corners: - area Bir Tawil: 22,33.17 22,34.09 21.75,33.85 21.75,33.4` };
}
