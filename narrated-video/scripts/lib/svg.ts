// Reads the part of SVG that people draw with, as a tree whose named parts can move by themselves. What it leaves out is said with its line, so
// that nothing is missing from a picture without anybody knowing. Two things are easier than in a browser: colours may have the names of the look
// ("hi", "ink"), and what a line lacks to be seen (a colour, a width) it gets.
import { takeIcon } from "./loose.ts";
import { MATERIALS, materialOf } from "./materials.ts";
import type { Point } from "./pen.ts";
import { nearest } from "./problems.ts";
import { artIn, shortArt } from "./recipes.ts";
import type { Rect } from "./types.ts";

/** a, b, c, d, e, f, as the canvas takes them. */
export type Matrix = [number, number, number, number, number, number];
/** Absolute commands: to a point, over a line, or along a curve with two handles. */
export type Step = ["M", number, number] | ["L", number, number] | ["C", number, number, number, number, number, number] | ["Z"];
export interface Style {
  fill: string;
  stroke: string;
  width: number;
  cap: CanvasLineCap;
  join: CanvasLineJoin;
  dash: number[];
  /** Shares of the colour, on their own. */
  filled: number;
  stroked: number;
  evenodd: boolean;
  size: number;
  weight: number;
  family: string;
  anchor: "left" | "center" | "right";
}
export interface Part {
  /** What `id="..."` calls it. */
  id: string;
  line: number;
  kind: "group" | "shape" | "text" | "image";
  at: Matrix;
  alpha: number;
  style: Style;
  parts: Part[];
  /** Shapes: their outline. */
  steps: Step[];
  /** Heads of arrows at its start and its end. */
  heads: [boolean, boolean];
  /** Texts: their lines, each from its own point. */
  lines: { text: string; x: number; y: number }[];
  file?: string;
  box?: Rect;
  /** What can be seen of it. */
  clip?: Part[];
  /** How far away it is: 2 moves half as much as the rest when the camera does. */
  depth: number;
  hidden: boolean;
  /** It shines: how far. */
  light: number;
  /** How far it stands out from what is behind it: its shadow. */
  shadow: number;
  /** How much of it is there at first, from its foot up: 1 is all of it. */
  level: number;
  /** What it turns and grows around, in its own units, if that is not its middle. */
  hub?: Point;
}
export interface Gradient { round: boolean; from: Point; to: Point; r: number; /** In shares of the box of what it fills. */ share: boolean; stops: { at: number; color: string; alpha: number }[] }
export interface Drawing {
  /** The part of the plane that is seen. */
  view: Rect;
  root: Part;
  /** The parts that have a name, by it. */
  named: Map<string, Part>;
  gradients: Map<string, Gradient>;
}
export interface Slip { line: number; what: string; fix: string }

export const STILL: Matrix = [1, 0, 0, 1, 0, 0];
export const times = ([a, b, c, d, e, f]: Matrix, [g, h, i, j, k, l]: Matrix): Matrix => [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f];
export const onto = ([a, b, c, d, e, f]: Matrix, [x, y]: Point): Point => [a * x + c * y + e, b * x + d * y + f];

/** What a tag was, before anybody knows what it means. */
interface Tag { name: string; line: number; own: Record<string, string>; tags: Tag[]; text: string }

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00A0" };
const plain = (text: string) => text.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, code, name) => (hex ? String.fromCodePoint(parseInt(hex, 16)) : code ? String.fromCodePoint(+code) : ENTITIES[name] ?? all));

/** The tags of a text, one within the other. */
function tagsIn(source: string, first: number, slips: Slip[]): Tag {
  const top: Tag = { name: "", line: first, own: {}, tags: [], text: "" };
  const open = [top];
  const lineAt = (place: number) => first + (source.slice(0, place).match(/\n/g)?.length ?? 0);
  const token = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<[?!][^>]*>|<\/\s*([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)|</g;
  for (const found of source.matchAll(token)) {
    const [all, data, closed, name, own, alone, text] = found;
    const now = open.at(-1)!;
    if (name) {
      const tag: Tag = { name, line: lineAt(found.index), own: Object.fromEntries([...own.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(([, key, a, b]) => [key, plain(a ?? b)])), tags: [], text: "" };
      now.tags.push(tag);
      if (!alone) open.push(tag);
    } else if (closed) {
      if (now.name === closed) open.pop();
      else slips.push({ line: lineAt(found.index), what: `</${closed}> closes ${open.length > 1 ? `nothing: <${now.name}> of line ${now.line} is still open` : "nothing"}`, fix: open.length > 1 ? `close it first: </${now.name}>, or write <${now.name} ... />` : "take it out" });
    } else if (text ?? data) {
      now.text += plain(text ?? data);
      // words between tags keep their place
      if (/\S/.test(text ?? data)) now.tags.push({ name: "#text", line: lineAt(found.index), own: {}, tags: [], text: plain(text ?? data) });
    } else if (all === "<") slips.push({ line: lineAt(found.index), what: `this is no tag: "${source.slice(found.index, found.index + 30).split("\n")[0]}"`, fix: 'values stand in quotes: x="10"; a "<" in a text is &lt;' });
  }
  if (open.length > 1) slips.push({ line: open.at(-1)!.line, what: `<${open.at(-1)!.name}> is never closed`, fix: `</${open.at(-1)!.name}>, or <${open.at(-1)!.name} ... />` });
  return top;
}

const numbers = (text = ""): number[] => (text.match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi) ?? []).map(Number);

/** What `transform="..."` does. */
function moved(text = ""): Matrix {
  let now = STILL;
  for (const [, name, list] of text.matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const [a = 0, b, c, d, e, f] = numbers(list);
    const turn = (a * Math.PI) / 180;
    const next: Matrix = name === "translate" ? [1, 0, 0, 1, a, b ?? 0]
      : name === "scale" ? [a, 0, 0, b ?? a, 0, 0]
      : name === "rotate" ? times([1, 0, 0, 1, b ?? 0, c ?? 0], times([Math.cos(turn), Math.sin(turn), -Math.sin(turn), Math.cos(turn), 0, 0], [1, 0, 0, 1, -(b ?? 0), -(c ?? 0)]))
      : name === "skewX" ? [1, 0, Math.tan(turn), 1, 0, 0]
      : name === "skewY" ? [1, Math.tan(turn), 0, 1, 0, 0]
      : name === "matrix" ? [a, b, c, d, e, f] : STILL;
    now = times(now, next);
  }
  return now;
}

/** An arc of an ellipse as curves, after the notes on arcs in the SVG standard. */
function arc([x1, y1]: Point, rx: number, ry: number, lean: number, large: boolean, sweep: boolean, [x2, y2]: Point): Step[] {
  if (!rx || !ry || (x1 === x2 && y1 === y2)) return [["L", x2, y2]];
  [rx, ry] = [Math.abs(rx), Math.abs(ry)];
  const phi = (lean * Math.PI) / 180;
  const [cos, sin] = [Math.cos(phi), Math.sin(phi)];
  const [dx, dy] = [(x1 - x2) / 2, (y1 - y2) / 2];
  const [u, v] = [cos * dx + sin * dy, -sin * dx + cos * dy];
  const grow = Math.sqrt((u / rx) ** 2 + (v / ry) ** 2);
  if (grow > 1) [rx, ry] = [rx * grow, ry * grow];
  const root = Math.sqrt(Math.max(0, (rx * ry) ** 2 - (rx * v) ** 2 - (ry * u) ** 2) / ((rx * v) ** 2 + (ry * u) ** 2 || 1)) * (large === sweep ? -1 : 1);
  const [cu, cv] = [(root * rx * v) / ry, (-root * ry * u) / rx];
  const [cx, cy] = [cos * cu - sin * cv + (x1 + x2) / 2, sin * cu + cos * cv + (y1 + y2) / 2];
  const from = Math.atan2((v - cv) / ry, (u - cu) / rx);
  let turn = Math.atan2((-v - cv) / ry, (-u - cu) / rx) - from;
  if (sweep && turn < 0) turn += Math.PI * 2;
  if (!sweep && turn > 0) turn -= Math.PI * 2;
  const count = Math.max(1, Math.ceil(Math.abs(turn) / (Math.PI / 2) - 1e-6));
  const step = turn / count;
  const long = (4 / 3) * Math.tan(step / 4);
  const place = (x: number, y: number): Point => [cx + cos * x * rx - sin * y * ry, cy + sin * x * rx + cos * y * ry];
  return Array.from({ length: count }, (_, i): Step => {
    const [a, b] = [from + i * step, from + (i + 1) * step];
    const [p, q] = [place(Math.cos(a) - long * Math.sin(a), Math.sin(a) + long * Math.cos(a)), place(Math.cos(b) + long * Math.sin(b), Math.sin(b) - long * Math.cos(b))];
    return ["C", ...p, ...q, ...(i === count - 1 ? [x2, y2] as Point : place(Math.cos(b), Math.sin(b)))];
  });
}

/** How many numbers each command takes. */
const TAKES: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

/** The outline that `d="..."` describes; undefined if it cannot be read. */
export function outline(d: string): Step[] | undefined {
  const steps: Step[] = [];
  let [now, start]: Point[] = [[0, 0], [0, 0]];
  let last: { kind: string; hold: Point } = { kind: "", hold: [0, 0] };
  for (const [, letter, list] of d.matchAll(/([a-z])([^a-df-z]*)/gi)) {
    const kind = letter.toUpperCase();
    if (!(kind in TAKES)) return undefined;
    // the flags of an arc may stand without a space: "a5 5 0 0110 10"
    const all = kind === "A" ? [...list.matchAll(/([+-]?[\d.]+(?:e[+-]?\d+)?)[\s,]*([+-]?[\d.]+(?:e[+-]?\d+)?)[\s,]*([+-]?[\d.]+(?:e[+-]?\d+)?)[\s,]*([01])[\s,]*([01])[\s,]*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)[\s,]*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)/gi)].flatMap(([, ...x]) => x.map(Number)) : numbers(list);
    const takes = TAKES[kind];
    if (takes ? !all.length || all.length % takes : all.length) return undefined;
    for (let i = 0; i < Math.max(1, takes ? all.length / takes : 1); i++) {
      const n = all.slice(i * takes, (i + 1) * takes);
      const [ox, oy] = letter === kind ? [0, 0] : now;
      const to = (k: number): Point => [n[k] + ox, n[k + 1] + oy];
      const from = now;
      let hold: Point = now;
      // what follows a move without a letter of its own is a line
      if (kind === "M") steps.push([i ? "L" : "M", ...(now = to(0))]);
      else if (kind === "L") steps.push(["L", ...(now = to(0))]);
      else if (kind === "H") steps.push(["L", ...(now = [n[0] + ox, now[1]] as Point)]);
      else if (kind === "V") steps.push(["L", ...(now = [now[0], n[0] + oy] as Point)]);
      else if (kind === "C") steps.push(["C", ...to(0), ...(hold = to(2)), ...(now = to(4))]);
      else if (kind === "S") steps.push(["C", ...(/[CS]/.test(last.kind) ? [2 * now[0] - last.hold[0], 2 * now[1] - last.hold[1]] as Point : now), ...(hold = to(0)), ...(now = to(2))]);
      else if (kind === "Q" || kind === "T") {
        hold = kind === "Q" ? to(0) : /[QT]/.test(last.kind) ? [2 * now[0] - last.hold[0], 2 * now[1] - last.hold[1]] : now;
        now = to(kind === "Q" ? 2 : 0);
        const near = ([x, y]: Point): Point => [x + (2 / 3) * (hold[0] - x), y + (2 / 3) * (hold[1] - y)];
        steps.push(["C", ...near(from), ...near(now), ...now]);
      } else if (kind === "A") steps.push(...arc(now, n[0], n[1], n[2], Boolean(n[3]), Boolean(n[4]), (now = to(5))));
      else [now] = [start, steps.push(["Z"])];
      if (kind === "M" && !i) start = now;
      last = { kind, hold };
    }
  }
  return steps[0]?.[0] === "M" ? steps : undefined;
}

/** An ellipse as four curves, from its right and down, as in a browser. */
const oval = (x: number, y: number, rx: number, ry: number): Step[] => {
  const [u, v] = [rx * 0.5523, ry * 0.5523];
  return [["M", x + rx, y], ["C", x + rx, y + v, x + u, y + ry, x, y + ry], ["C", x - u, y + ry, x - rx, y + v, x - rx, y], ["C", x - rx, y - v, x - u, y - ry, x, y - ry], ["C", x + u, y - ry, x + rx, y - v, x + rx, y], ["Z"]];
};
const plate = (x: number, y: number, w: number, h: number, rx: number, ry: number): Step[] => {
  if (!rx || !ry) return [["M", x, y], ["L", x + w, y], ["L", x + w, y + h], ["L", x, y + h], ["Z"]];
  const [u, v] = [rx * 0.4477, ry * 0.4477];
  return [["M", x + rx, y], ["L", x + w - rx, y], ["C", x + w - u, y, x + w, y + v, x + w, y + ry], ["L", x + w, y + h - ry], ["C", x + w, y + h - v, x + w - u, y + h, x + w - rx, y + h], ["L", x + rx, y + h], ["C", x + u, y + h, x, y + h - v, x, y + h - ry], ["L", x, y + ry], ["C", x, y + v, x + u, y, x + rx, y], ["Z"]];
};

/** The colours of the look by name. Behind each, and behind any other colour, may stand "-light", "-dark" or "-soft". */
export const TONES = "ink sub card line hi hi-ink mark alt good bad bg paper accent".split(" ");
const COLORS = "aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen".split(" ");
/** What to write instead of a colour that nobody knows, or nothing if it is one. */
export function wrongColor(name: string): string {
  const base = name.trim().toLowerCase().replace(/-(?:light|dark|soft)$/, "");
  if (/^(?:none|transparent|inherit|currentcolor)$/.test(base) || /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/.test(base) || /^[a-z-]+\(.*\)$/.test(base) || TONES.includes(base) || COLORS.includes(base) || materialOf(base)) return "";
  const like = nearest(base, [...TONES, ...COLORS, ...Object.keys(MATERIALS)]);
  return `${like ? `${like}, or ` : ""}a colour of the look: ${TONES.slice(0, 11).join(" ")}, each also as hi-light, hi-dark, hi-soft; what it is made of: ${Object.keys(MATERIALS).join(" ")}; or #RRGGBB`;
}

/** Tags that say something about the drawing and are none of it, and those that this does not draw. */
const SILENT = /^(?:title|desc|metadata|defs|symbol|linearGradient|radialGradient|stop|clipPath|marker|style|sodipodi:.*|inkscape:.*|#text)$/;
const OTHER: Record<string, string> = {
  animate: 'parts move by marks in the narration: {fan: spin}, {pipe: draw}', animateTransform: 'parts move by marks in the narration: {fan: spin}, {drop: along pipe}', animateMotion: 'parts move by marks in the narration: {drop: along pipe}', set: 'parts move by marks in the narration: {lamp: show}',
  foreignObject: "write it as <text>", script: "marks in the narration move the parts", filter: "leave it out; {part: glow} makes a part shine", mask: "use <clipPath>", pattern: "draw it with <use>, or fill it with a colour", video: "a clip scene plays a recording", switch: "leave it out",
};
const NAMES: Record<string, keyof Style> = { fill: "fill", stroke: "stroke", "stroke-width": "width", "stroke-linecap": "cap", "stroke-linejoin": "join", "stroke-dasharray": "dash", "fill-opacity": "filled", "stroke-opacity": "stroked", "fill-rule": "evenodd", "font-size": "size", "font-weight": "weight", "font-family": "family", "text-anchor": "anchor" };

/** Reads a drawing. `first` is the line of the script on which it begins. */
export function readSvg(source: string, first: number, slips: Slip[]): Drawing | undefined {
  const top = tagsIn(source, first, slips);
  const svg = top.tags.find(({ name }) => name === "svg") ?? (top.tags.some(({ name }) => name !== "#text") ? Object.assign(top, { name: "svg" }) : undefined);
  if (!svg) {
    slips.push({ line: first, what: "there is no <svg> in it", fix: '<svg viewBox="0 0 1600 800"> ... </svg>' });
    return undefined;
  }
  const [x = 0, y = 0, w = parseFloat(svg.own.width), h = parseFloat(svg.own.height)] = numbers(svg.own.viewBox);
  const view = { x, y, w: w || 1600, h: h || 800 };
  if (!svg.own.viewBox && !(w && h)) slips.push({ line: svg.line, what: "nothing says how large the drawing is", fix: 'viewBox="0 0 1600 800" on the <svg>' });
  /** Every tag that has a name, for <use>, clips and gradients. */
  const called = new Map<string, Tag>();
  const rules: { test: (tag: Tag) => boolean; own: Record<string, string> }[] = [];
  const pairs = (text: string) => Object.fromEntries(text.split(";").map((part) => part.split(/:(.*)/s)).filter(([key, value]) => key.trim() && value).map(([key, value]) => [key.trim(), value.trim()]));
  const gather = (tag: Tag) => {
    if (tag.own.id) {
      if (called.has(tag.own.id)) slips.push({ line: tag.line, what: `two parts are called "${tag.own.id}"`, fix: "give one of them another id" });
      else called.set(tag.own.id, tag);
    }
    if (tag.name === "style") for (const [, names, body] of tag.text.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^}]*)\}/g)) for (const name of names.split(",").map((part) => part.trim())) {
      const [, tagged = "", mark = "", word = ""] = /^([a-z]*)(?:([.#])([\w-]+))?$/i.exec(name) ?? [];
      if (tagged || word) rules.push({ test: (tag) => (!tagged || tag.name === tagged) && (!word || (mark === "#" ? tag.own.id === word : (tag.own.class ?? "").split(/\s+/).includes(word))), own: pairs(body) });
      else slips.push({ line: tag.line, what: `the style of "${name}" is not read`, fix: "only .name, #name and the name of a tag" });
    }
    tag.tags.forEach(gather);
  };
  gather(svg);
  const known = (tag: Tag): Record<string, string> => ({ ...tag.own, ...Object.assign({}, ...rules.filter(({ test }) => test(tag)).map(({ own }) => own)), ...pairs(tag.own.style ?? "") });
  const thin = view.w / 320;
  const first_: Style = { fill: "", stroke: "", width: thin, cap: "round", join: "round", dash: [], filled: 1, stroked: 1, evenodd: false, size: view.w / 48, weight: 600, family: "", anchor: "left" };
  /** The way of drawing that a tag has, by itself or from those it stands in. */
  const styled = (own: Record<string, string>, from: Style): Style => {
    const style = { ...from } as Record<keyof Style, unknown>;
    for (const [name, key] of Object.entries(NAMES)) {
      const value = own[name]?.trim();
      if (value === undefined || value === "inherit") continue;
      style[key] = key === "width" || key === "size" || key === "filled" || key === "stroked" ? parseFloat(value) * (/%$/.test(value) ? 0.01 : 1)
        : key === "dash" ? (value === "none" ? [] : numbers(value))
        : key === "evenodd" ? value === "evenodd"
        : key === "weight" ? { normal: 400, bold: 700, bolder: 800, lighter: 400 }[value] ?? (Number(value) || 600)
        : key === "anchor" ? { middle: "center", end: "right" }[value] ?? "left"
        : value === "currentColor" ? "ink" : value;
    }
    return style as unknown as Style;
  };
  const named = new Map<string, Part>();
  const length = (own: Record<string, string>, key: string, or = 0) => (own[key] === undefined ? or : /%$/.test(own[key]) ? (parseFloat(own[key]) / 100) * (/^(?:y|cy|y1|y2|height|ry)$/.test(key) ? view.h : view.w) : parseFloat(own[key]) || 0);
  const shapeOf = (tag: Tag, own: Record<string, string>): Step[] | undefined => {
    const n = (key: string, or = 0) => length(own, key, or);
    if (tag.name === "path") return outline(own.d ?? "");
    if (tag.name === "rect") {
      const [w, h] = [n("width"), n("height")];
      const round = [own.rx, own.ry].map((r, i) => (r === undefined ? NaN : n(i ? "ry" : "rx")));
      const [rx, ry] = [round[0], round[1]].map((r, i, all) => Math.min((i ? h : w) / 2, Number.isNaN(r) ? all[1 - i] || 0 : r));
      return w > 0 && h > 0 ? plate(n("x"), n("y"), w, h, rx, ry) : undefined;
    }
    if (tag.name === "circle") return n("r") > 0 ? oval(n("cx"), n("cy"), n("r"), n("r")) : undefined;
    if (tag.name === "ellipse") return n("rx") > 0 && n("ry") > 0 ? oval(n("cx"), n("cy"), n("rx"), n("ry")) : undefined;
    if (tag.name === "line") return [["M", n("x1"), n("y1")], ["L", n("x2"), n("y2")]];
    const all = numbers(own.points);
    if (all.length < 4 || all.length % 2) return undefined;
    const steps = Array.from({ length: all.length / 2 }, (_, i): Step => [i ? "L" : "M", all[i * 2], all[i * 2 + 1]]);
    return tag.name === "polygon" ? [...steps, ["Z"]] : steps;
  };
  /** `within`: what is being drawn, so that no part is made of itself. */
  const build = (tag: Tag, from: Style, within: string[]): Part | undefined => {
    if (SILENT.test(tag.name)) return undefined;
    if (Object.hasOwn(OTHER, tag.name) || !/^(?:svg|g|a|use|path|rect|circle|ellipse|line|polyline|polygon|text|image)$/.test(tag.name)) {
      slips.push({ line: tag.line, what: `<${tag.name}> is not drawn`, fix: OTHER[tag.name] ?? "use g, path, rect, circle, ellipse, line, polyline, polygon, text, use or image" });
      return undefined;
    }
    const own = known(tag);
    const style = styled(own, from);
    const part: Part = {
      id: own.id ?? "", line: tag.line, kind: "group", at: moved(own.transform), alpha: Number.isNaN(parseFloat(own.opacity)) ? 1 : parseFloat(own.opacity), style, parts: [], steps: [], heads: [false, false], lines: [],
      depth: Number(own.depth ?? own["data-depth"]) || 1, light: Number(own.light ?? own["data-light"]) || 0, shadow: own.shadow === undefined || /^(?:no|none|off|0)$/i.test(own.shadow) ? 0 : parseFloat(own.shadow) || 16, level: own.level === undefined ? 1 : parseFloat(own.level) / (parseFloat(own.level) > 1 || /%/.test(own.level) ? 100 : 1), hidden: own.display === "none" || own.visibility === "hidden",
    };
    const hub = numbers(own["transform-origin"]);
    if (hub.length > 1) part.hub = [hub[0], hub[1]];
    // a wheel, a fan or the hand of a clock has a disc in its middle
    else if (/^(?:g|svg)$/.test(tag.name)) {
      const discs = (inner: Tag): Tag[] => (inner.name === "circle" && !inner.own.transform ? [inner] : inner.own.transform ? [] : inner.tags.flatMap(discs));
      const all = tag.tags.flatMap(discs).map(({ own }) => `${own.cx ?? 0} ${own.cy ?? 0}`);
      if (all.length && new Set(all).size === 1) part.hub = numbers(all[0]) as Point;
    }
    if (part.id && !within.length) named.set(part.id, part);
    const cut = /url\(\s*['"]?#([^)'"]+)/.exec(own["clip-path"] ?? "")?.[1];
    if (cut) {
      const found = called.get(cut);
      if (!found) slips.push({ line: tag.line, what: `there is no clipPath "${cut}"`, fix: `<clipPath id="${cut}">` });
      else part.clip = found.tags.flatMap((inner) => build(inner, first_, [...within, cut]) ?? []);
    }
    for (const key of ["fill", "stroke"] as const) {
      const name = /url\(\s*['"]?#([^)'"]+)/.exec(own[key] ?? "")?.[1];
      if (name && !/Gradient$/.test(called.get(name)?.name ?? "")) slips.push({ line: tag.line, what: `${key}: there is no gradient "${name}"`, fix: `<linearGradient id="${name}">, or a colour` });
      const wrong = own[key] && !name && wrongColor(own[key]);
      if (wrong) slips.push({ line: tag.line, what: `${key}: nobody knows the colour "${own[key]}"`, fix: wrong });
    }
    if (tag.name === "use") {
      const name = (own.href ?? own["xlink:href"] ?? "").replace(/^#/, "");
      const found = called.get(name);
      if (!found || within.includes(name)) slips.push({ line: tag.line, what: found ? `"${name}" is made of itself` : `there is no part "${name}" to use`, fix: `known: ${[...called.keys()].slice(0, 12).join(", ") || "none"}` });
      else {
        part.at = times(part.at, [1, 0, 0, 1, length(own, "x"), length(own, "y")]);
        const again = found.name === "symbol" ? { ...found, name: "g" } : found;
        const inner = build(again, style, [...within, name]);
        if (inner) part.parts.push(inner);
      }
    } else if (tag.name === "text") {
      part.kind = "text";
      let [px, py] = [length(own, "x"), length(own, "y")];
      const write = (inner: Tag, from: Record<string, string>) => {
        const [x, y] = [from.x === undefined ? undefined : length(from, "x"), from.y === undefined ? undefined : length(from, "y")];
        const dy = /em$/.test(from.dy ?? "") ? parseFloat(from.dy) * style.size : parseFloat(from.dy) || 0;
        if (x !== undefined) px = x;
        if (y !== undefined) py = y;
        py += dy;
        const text = inner.text.replace(/\s+/g, " ").trim();
        if (!text) return;
        // what goes on in the same line is one text
        const last = part.lines.at(-1);
        if (last && x === undefined && !dy) last.text += ` ${text}`;
        else part.lines.push({ text, x: px, y: py });
      };
      if (tag.tags.every(({ name }) => name === "#text")) write(tag, own);
      else for (const inner of tag.tags) if (/^(?:#text|tspan)$/.test(inner.name)) write(inner, inner.name === "tspan" ? known(inner) : {});
      if (!part.lines.length) slips.push({ line: tag.line, what: "a text without words", fix: '<text x="100" y="80">Outside air</text>' });
      // in front of the words a picture is drawn, as an icon is
      const lost = part.lines.map(({ text }) => artIn(takeIcon(text)[1])).find(Boolean);
      if (lost) slips.push({ line: tag.line, what: `${shortArt(lost)} stands among words, where nothing can draw it`, fix: "put it in front of them, or into a <text> of its own" });
    } else if (tag.name === "image") {
      Object.assign(part, { kind: "image", file: own.href ?? own["xlink:href"] ?? "", box: { x: length(own, "x"), y: length(own, "y"), w: length(own, "width"), h: length(own, "height") } });
      if (!part.file || !part.box!.w) slips.push({ line: tag.line, what: "a picture needs a file and a width", fix: '<image href="photo.jpg" x="0" y="0" width="400" height="300"/>' });
    } else if (!/^(?:svg|g|a)$/.test(tag.name)) {
      const steps = shapeOf(tag, own);
      if (!steps) slips.push({ line: tag.line, what: `this <${tag.name}> cannot be drawn`, fix: tag.name === "path" ? 'd begins with M and has as many numbers as each letter takes: d="M100 200 L300 200"' : tag.name.startsWith("poly") ? 'points="100,200 300,200 200,80"' : "it needs a size of its own" });
      Object.assign(part, { kind: "shape", steps: steps ?? [], heads: [own["marker-start"], own["marker-end"]].map((head) => Boolean(head) && head !== "none") });
      // in a browser nobody would see a line without a colour, and a line with one would be filled in black
      const line = tag.name === "line" || tag.name === "polyline" || part.heads.some(Boolean);
      if (!style.fill) part.style = { ...style, fill: style.stroke || line ? "none" : "ink", stroke: style.stroke || (line ? "ink" : "none") };
      else if (tag.name === "line") part.style = { ...style, fill: "none", stroke: style.stroke || "ink" };
      if (!part.style.stroke) part.style = { ...part.style, stroke: "none" };
    } else part.parts = tag.tags.flatMap((inner) => build(inner, style, within) ?? []);
    return part;
  };
  const root = build({ ...svg, name: "g", own: { ...svg.own, id: "", transform: "" } }, first_, [])!;
  const gradients = new Map<string, Gradient>();
  for (const [name, tag] of called) if (/^(?:linear|radial)Gradient$/.test(tag.name)) {
    const round = tag.name.startsWith("radial");
    const own = known(tag);
    const share = own.gradientUnits !== "userSpaceOnUse";
    const n = (key: string, or: number) => (own[key] === undefined ? or : parseFloat(own[key]) / (/%$/.test(own[key]) ? 100 : 1));
    // one gradient may take its colours from another
    const from = called.get((own.href ?? own["xlink:href"] ?? "").replace(/^#/, ""));
    const stops = (tag.tags.some(({ name }) => name === "stop") ? tag : from ?? tag).tags.filter(({ name }) => name === "stop").map((stop) => {
      const own = known(stop);
      const wrong = own["stop-color"] && wrongColor(own["stop-color"]);
      if (wrong) slips.push({ line: stop.line, what: `stop-color: nobody knows the colour "${own["stop-color"]}"`, fix: wrong });
      return { at: Math.max(0, Math.min(1, parseFloat(own.offset ?? "0") / (/%$/.test(own.offset ?? "") ? 100 : 1))), color: own["stop-color"] ?? "ink", alpha: own["stop-opacity"] === undefined ? 1 : parseFloat(own["stop-opacity"]) };
    });
    if (!stops.length) slips.push({ line: tag.line, what: `the gradient "${name}" has no colours`, fix: '<stop offset="0" stop-color="hi"/><stop offset="1" stop-color="card"/>' });
    gradients.set(name, round ? { round, share, from: [n("fx", n("cx", 0.5)), n("fy", n("cy", 0.5))], to: [n("cx", 0.5), n("cy", 0.5)], r: n("r", 0.5), stops } : { round, share, from: [n("x1", 0), n("y1", 0)], to: [n("x2", 1), n("y2", 0)], r: 0, stops });
  }
  return { view, root, named, gradients };
}

/** An outline as straight lines, one list of points for each of its pieces. */
/** The point of some lines that is nearest to another one. */
export function nearestOn(lines: Point[][], [x, y]: Point): Point | undefined {
  let [best, least]: [Point | undefined, number] = [undefined, Infinity];
  for (const points of lines) for (const [i, [bx, by]] of points.entries()) {
    const [ax, ay] = points[Math.max(0, i - 1)];
    const long = (bx - ax) ** 2 + (by - ay) ** 2;
    const share = long ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long)) : 0;
    const at: Point = [ax + (bx - ax) * share, ay + (by - ay) * share];
    const far = Math.hypot(at[0] - x, at[1] - y);
    if (far < least) [best, least] = [at, far];
  }
  return best;
}

export function flat(steps: Step[], at: Matrix = STILL): Point[][] {
  const lines: Point[][] = [];
  let [now, start]: Point[] = [[0, 0], [0, 0]];
  for (const step of steps) {
    if (step[0] === "M") lines.push([onto(at, (now = start = [step[1], step[2]]))]);
    else if (step[0] === "L") lines.at(-1)!.push(onto(at, (now = [step[1], step[2]])));
    else if (step[0] === "Z") {
      if (now[0] !== start[0] || now[1] !== start[1]) lines.at(-1)!.push(onto(at, start));
      now = start;
    } else {
      const [, a, b, c, d, x, y] = step;
      const long = Math.hypot(a - now[0], b - now[1]) + Math.hypot(c - a, d - b) + Math.hypot(x - c, y - d);
      const count = Math.max(4, Math.min(40, Math.ceil(Math.sqrt(long * Math.hypot(at[0], at[1])) * 1.3)));
      for (let i = 1; i <= count; i++) {
        const [t, s] = [i / count, 1 - i / count];
        lines.at(-1)!.push(onto(at, [s ** 3 * now[0] + 3 * s * s * t * a + 3 * s * t * t * c + t ** 3 * x, s ** 3 * now[1] + 3 * s * s * t * b + 3 * s * t * t * d + t ** 3 * y]));
      }
      now = [x, y];
    }
  }
  return lines;
}

/** The smallest upright box around some boxes; undefined if there is none. */
export function around(boxes: (Rect | undefined)[]): Rect | undefined {
  const all = boxes.filter((box) => box !== undefined);
  if (!all.length) return undefined;
  const [left, top, right, bottom] = [Math.min(...all.map(({ x }) => x)), Math.min(...all.map(({ y }) => y)), Math.max(...all.map(({ x, w }) => x + w)), Math.max(...all.map(({ y, h }) => y + h))];
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/** Where a part is, in the units of whatever `at` leads to. `wide` measures a text. */
export function boxOf(part: Part, wide: (text: string, style: Style) => number, at: Matrix = STILL): Rect | undefined {
  const own = times(at, part.at);
  const over = (points: Point[]): Rect | undefined => {
    if (!points.length) return undefined;
    const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
    const [x, y] = [Math.min(...xs), Math.min(...ys)];
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  };
  const corners = ({ x, y, w, h }: Rect) => over([[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map((point) => onto(own, point as Point)));
  const cut = part.clip && around(part.clip.map((inner) => boxOf(inner, wide, own)));
  let box: Rect | undefined;
  if (part.kind === "shape") {
    box = over(flat(part.steps, own).flat());
    const half = part.style.stroke === "none" ? 0 : (part.style.width * Math.hypot(own[0], own[1])) / 2;
    if (box) box = { x: box.x - half, y: box.y - half, w: box.w + half * 2, h: box.h + half * 2 };
  } else if (part.kind === "image") box = corners(part.box!);
  else if (part.kind === "text") {
    const { size, anchor } = part.style;
    box = around(part.lines.map(({ text, x, y }) => {
      const w = wide(text, part.style);
      return corners({ x: anchor === "left" ? x : anchor === "center" ? x - w / 2 : x - w, y: y - size * 0.8, w, h: size });
    }));
  } else box = around(part.parts.map((inner) => boxOf(inner, wide, own)));
  if (!box || !cut) return box;
  const [x, y] = [Math.max(box.x, cut.x), Math.max(box.y, cut.y)];
  return { x, y, w: Math.max(0, Math.min(box.x + box.w, cut.x + cut.w) - x), h: Math.max(0, Math.min(box.y + box.h, cut.y + cut.h) - y) };
}

/** The point at the share `p` of the length of some points, and the way that it goes there, in radians. */
export function along(points: Point[], p: number): { at: Point; way: number } {
  const long = points.slice(1).map(([x, y], i) => Math.hypot(x - points[i][0], y - points[i][1]));
  let left = Math.max(0, Math.min(1, p)) * long.reduce((a, b) => a + b, 0);
  let i = 0;
  while (i < long.length - 1 && left > long[i]) left -= long[i++];
  const [a, b] = [points[i], points[i + 1] ?? points[i]];
  const k = long[i] ? left / long[i] : 0;
  return { at: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], way: Math.atan2(b[1] - a[1], b[0] - a[0]) };
}
export const longOf = (points: Point[]): number => points.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - points[i][0], y - points[i][1]), 0);
