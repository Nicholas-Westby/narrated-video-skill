// `views:` gives the page a switch: the same moment, seen another way. Viewers look at one part of the picture as large as all of it, and
// change their mind in the middle of a sentence. Neither the time nor the sound notices, and the film itself stays as it is.
import { Composer } from "./compose.ts";
import type { Problems } from "./problems.ts";
import { floorOf } from "./scenes/common.ts";
import type { Plan } from "./timeline.ts";
import type { Rect, Scene, Video } from "./types.ts";

const [NUMBER, GAP] = [String.raw`(\d+(?:\.\d+)?)\s*%?`, String.raw`\s*[,x× ]\s*`];
const PLACE = new RegExp(`^(.*?)[\\s:(]*${[NUMBER, NUMBER, NUMBER, NUMBER].join(GAP)}\\)?$`);
const SIDES = /^(.*?)[\s:(]+(?:on\s+)?(?:the\s+)?((?:(?:left|right|top|bottom|upper|lower|middle|cent(?:er|re))(?:\s+|-|(?=\)|$)))+)(?:half|side)?\)?$/i;
const LISTED = /^(?:board|stage|flow|receipt)$/;

/** What can be looked at by its name alone. */
const named = ({ kind, items, know, opts }: Scene): string[] =>
  know ? know.people.map(({ label, icon }) => label || icon) : kind === "compare" ? [opts.left ?? "", opts.right ?? ""] : LISTED.test(kind) ? items.filter(({ verb, near }) => verb !== "arrow" && !near).map(({ label, icon }) => label || icon) : [];
const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Reads `views: Window | Stage`, `views: App left | Log right` and `views: Hands 40,55,30,40`. */
export function readViews(scene: Scene, problems: Problems): void {
  const { views: text } = scene.opts;
  // it changes nothing that can be seen in the film
  delete scene.opts.views;
  const names = named(scene);
  if (text === undefined) {
    // whoever wants to can look at everything through the eyes of one of them
    if (scene.know && names.length > 1) scene.views = names.map((name) => ({ name }));
    return;
  }
  if (/^(?:off|none|no)$/i.test(text)) return;
  const wrong = (message: string, fix: string) => problems.error("option", scene.line, `views: ${message}`, fix);
  const parts = (text.includes("|") ? text.split("|") : text.split(/,\s*(?=[^\s\d])/)).map((part) => part.trim()).filter(Boolean);
  const views = parts.map((part) => {
    const [, called, ...numbers] = PLACE.exec(part) ?? [];
    if (numbers.length) {
      const [x, y, w, h] = numbers.map((n) => Number(n) / 100);
      return { name: called.trim(), place: { x, y, w, h } };
    }
    const [, name, sides = ""] = names.some((x) => plain(x) === plain(part)) ? [] : (SIDES.exec(part) ?? []);
    const at = (first: RegExp, last: RegExp) => (first.test(sides) ? [0, 0.5] : last.test(sides) ? [0.5, 0.5] : /middle|cent/i.test(sides) ? [0.25, 0.5] : [0, 1]);
    const [[x, w], [y, h]] = [at(/left/i, /right/i), at(/top|upper/i, /bottom|lower/i)];
    return name ? { name: name.trim(), place: { x, y, w, h } } : { name: part };
  });
  const place = "or say where it is: App left | Log right, or in percent of the picture (left, top, width, height): Hands 40,55,30,40";
  const outside = views.find(({ place: at }) => at && !(at.w >= 0.05 && at.h >= 0.05 && at.x + at.w <= 1.001 && at.y + at.h <= 1.001));
  const lost = scene.kind === "custom" ? undefined : views.find(({ name, place: at }) => !at && !names.some((x) => plain(x) === plain(name)));
  if (views.length > 4) wrong(`${views.length} are too many to choose from`, "up to four");
  else if (views.some(({ name }) => !name)) wrong("each needs a name for its button", "views: Window left | Stage right");
  else if (outside) wrong(`"${outside.name}" does not lie in the picture`, "left, top, width and height in percent: Hands 40,55,30,40");
  else if (lost) wrong(`nothing here is called "${lost.name}"`, names.filter(Boolean).length ? `one of: ${names.filter(Boolean).join(", ")}, ${place}` : place.slice(3));
  else if (scene.kind === "custom" && views.length < 2 && !views[0]?.place) wrong("one view alone is the whole picture", "views: Window | Stage, or views: Hands 40,55,30,40");
  else scene.views = views;
}

/** For a drawing of one's own, the boxes of its views, in the units of the pen: side by side, or above each other in an upright film. */
export function gridOf({ views, opts }: Scene, upright: boolean): [cols: number, rows: number] | undefined {
  if (!views || views.some(({ place }) => place)) return undefined;
  const [, cols, rows] = /^(\d)\s*(?:x|×|by|\*)\s*(\d)$/i.exec(opts.focus?.trim() ?? "") ?? [];
  return Number(cols) * Number(rows) >= views.length ? [Number(cols), Number(rows)] : upright ? [1, views.length] : [views.length, 1];
}

/** The boxes of the pictures, in the units of the pen: they fill all of the sheet above the captions. */
export function partsOf([cols, rows]: [number, number], width: number, height: number, captions: boolean): Rect[] {
  const k = 1080 / Math.min(width, height);
  const sheet = { W: width * k, H: height * k };
  const [w, h] = [sheet.W / cols, (captions ? floorOf(sheet) : sheet.H) / rows];
  return Array.from({ length: cols * rows }, (_, i) => ({ x: (i % cols) * w, y: Math.floor(i / cols) * h, w, h }));
}

/** Shares of the picture at a moment: what stands between two of them lies between them, too. */
export type Track = [t: number, x: number, y: number, w: number, h: number][];
export interface Look { from: number; to: number; /** Down to where there is picture; below it are the captions. */ floor: number; views: { name: string; track: Track; /** The colour beside it. */ ground: string }[]; /** Whether the script asks for it. */ asked: boolean }

/** The layers in which a scene draws what a view is about. */
function layersOf(scene: Scene, name: string): (layer: string) => boolean {
  const { kind, items, know } = scene;
  if (know) {
    const who = know.people.findIndex(({ label, icon }) => plain(label || icon) === plain(name)) + 1;
    return (layer) => layer === `board ${who}` || layer === `board ${who + 3}`;
  }
  if (kind === "compare") {
    const side = plain(name) === plain(scene.opts.left ?? "") ? 1 : 2;
    return (layer) => layer === `head ${side}` || layer.endsWith(` side ${side}`);
  }
  const among = kind === "board" ? items.filter(({ near, verb }) => !near && verb !== "arrow") : items;
  const at = among.findIndex(({ label, icon }) => plain(label || icon) === plain(name)) + 1;
  return (layer) => layer === `${kind === "board" ? "tray" : kind === "receipt" ? "slip" : "box"} ${at}`;
}

const around = (rects: Rect[]): Rect | undefined => {
  if (!rects.length) return undefined;
  const [x, y] = [Math.min(...rects.map((r) => r.x)), Math.min(...rects.map((r) => r.y))];
  return { x, y, w: Math.max(...rects.map((r) => r.x + r.w)) - x, h: Math.max(...rects.map((r) => r.y + r.h)) - y };
};

/** Only the points that a straight line between two others does not come near. */
function thin(track: Track): Track {
  const kept = track.slice(0, 1);
  for (let from = 0; from < track.length - 1; ) {
    let to = from + 1;
    const fits = (end: number) => track.slice(from + 1, end).every((point) => {
      const k = (point[0] - track[from][0]) / (track[end][0] - track[from][0]);
      return [1, 2, 3, 4].every((i) => Math.abs(track[from][i] + (track[end][i] - track[from][i]) * k - point[i]) < 0.004);
    });
    while (to + 1 < track.length && fits(to + 1)) to++;
    kept.push(track[(from = to)]);
  }
  return kept.length === 2 && kept[0].slice(1).every((x, i) => Math.abs(x - kept[1][i + 1]) < 0.004) ? kept.slice(0, 1) : kept;
}

/** Where every view is, at every moment. Scenes in a row with the same views are one. */
export async function looksOf(video: Video, plan: Plan): Promise<Look[]> {
  const scenes = video.scenes.filter(({ views }) => views);
  if (!scenes.length) return [];
  const composer = await Composer.open(video, plan, Math.round(video.width / 4), Math.round(video.height / 4));
  const { pen, surface } = composer;
  const { W, H } = pen;
  const floor = video.settings.captions === "on" ? floorOf(pen) : H;
  const spans: { scenes: Scene[]; names: string }[] = [];
  for (const scene of scenes) {
    const names = scene.views!.map(({ name }) => name).join("|");
    const last = spans.at(-1);
    if (last?.names === names && last.scenes.at(-1)!.index === scene.index - 1) last.scenes.push(scene);
    else spans.push({ scenes: [scene], names });
  }
  const share = ({ x, y, w, h }: Rect): Rect => ({ x: x / W, y: y / H, w: w / W, h: h / H });
  const looks = spans.map(({ scenes }): Look => {
    const [from, to] = [scenes[0].start, scenes.at(-1)!.end];
    const points: Rect[][] = scenes[0].views!.map(() => []);
    const times: number[] = [];
    const last: (Rect | undefined)[] = [];
    for (const scene of scenes) {
      const step = !/^(?:clip|shot|custom)$/.test(scene.kind) && scene.views!.every(({ place }) => place) ? Infinity : Math.max(0.2, (scene.end - scene.start) / 200);
      for (let t = scene.start + (scene.index ? 0.7 : 0.4); t < scene.end - 0.05; t += step) {
        times.push(t);
        composer.draw(t);
        scene.views!.forEach(({ name, place }, i) => {
          // a recording, wherever the camera is
          const glass = pen.areas.get("screen");
          // a drawing may say itself where something is, and that may move
          const own = scene.kind === "custom" ? [...pen.areas].find(([layer]) => plain(layer) === plain(name))?.[1] : undefined;
          const box = own ?? (place ? (glass ? { x: glass.x + place.x * glass.w, y: glass.y + place.y * glass.h, w: place.w * glass.w, h: place.h * glass.h } : { x: place.x * W, y: place.y * floor, w: place.w * W, h: place.h * floor }) : seen(scene, name));
          points[i].push((last[i] = within(box ?? last[i] ?? { x: 0, y: 0, w: W, h: floor })));
        });
      }
    }
    /** All that is drawn for somebody or something, with some air around it. */
    function seen(scene: Scene, name: string): Rect | undefined {
      const mine = layersOf(scene, name);
      const box = around([...pen.drawn.filter((d) => d.alpha > 0.3 && mine(d.layer)), ...[...pen.areas].filter(([layer]) => mine(layer)).map(([, r]) => r)]);
      if (!box) return undefined;
      const wide = { x: box.x - 26, y: box.y - 26, w: box.w + 52, h: box.h + 52 };
      if (scene.kind !== "stage" && scene.kind !== "flow") return wide;
      // whoever walks about has something around them
      const h = Math.min(floor, Math.max(wide.h, floor * 0.5, (wide.w * floor) / W));
      const w = (h * W) / floor;
      return { x: Math.max(0, Math.min(W - w, wide.x + wide.w / 2 - w / 2)), y: Math.max(0, Math.min(floor - h, wide.y + wide.h / 2 - h / 2)), w, h };
    }
    function within(r: Rect): Rect {
      const [x, y] = [Math.max(0, Math.min(W - 40, r.x)), Math.max(0, Math.min(floor - 40, r.y))];
      return { x, y, w: Math.max(40, Math.min(W, r.x + r.w) - x), h: Math.max(40, Math.min(floor, r.y + r.h) - y) };
    }
    composer.draw(scenes[0].end - 0.4);
    const g = surface.getContext("2d");
    const views = scenes[0].views!.map(({ name }, i) => {
      // the picture on a phone must not shake with every step
      const calm = points[i].map((_, n) => {
        const near = points[i].filter((_, m) => Math.abs(times[m] - times[n]) < 0.5);
        const mean = (side: keyof Rect) => near.reduce((sum, r) => sum + r[side], 0) / near.length;
        return share({ x: mean("x"), y: mean("y"), w: mean("w"), h: mean("h") });
      });
      const track = thin(calm.map((r, n) => [times[n], r.x, r.y, r.w, r.h]));
      const { x, y, w, h } = points[i][Math.max(0, times.findLastIndex((t) => t < scenes[0].end - 0.3))];
      return { name, track, ground: edge(g, { x: x * pen.S, y: y * pen.S, w: w * pen.S, h: h * pen.S }) };
    });
    return { from, to, floor: floor / H, views, asked: scenes.some(({ views, know }) => views!.some(({ place }) => place) || !know) };
  });
  composer.close();
  return looks;
}

/** The colour of the picture along the edge of a box, for what is beside it when it is seen alone. */
function edge(g: Pick<CanvasRenderingContext2D, "getImageData">, r: Rect): string {
  const [x, y, w, h] = [Math.ceil(r.x) + 1, Math.ceil(r.y) + 1, Math.max(2, Math.floor(r.w) - 3), Math.max(2, Math.floor(r.h) - 3)];
  const sums = [0, 0, 0];
  let count = 0;
  for (const [left, top, wide, high] of [[x, y, w, 1], [x, y + h - 1, w, 1], [x, y, 1, h], [x + w - 1, y, 1, h]]) {
    const { data } = g.getImageData(left, top, wide, high);
    for (let i = 0; i < data.length; i += 4, count++) for (let c = 0; c < 3; c++) sums[c] += data[i + c];
  }
  return `#${sums.map((sum) => Math.round(sum / count).toString(16).padStart(2, "0")).join("")}`;
}

/** The box of a view at a moment. */
export function boxAt(track: Track, t: number): [x: number, y: number, w: number, h: number] {
  const at = Math.max(0, track.findLastIndex(([start]) => start <= t));
  const [a, b] = [track[at], track[at + 1] ?? track[at]];
  const k = b === a ? 0 : Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0])));
  return [1, 2, 3, 4].map((i) => a[i] + (b[i] - a[i]) * k) as [number, number, number, number];
}
