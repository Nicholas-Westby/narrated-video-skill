// Pictures by emoji: "🚢" is drawn from Microsoft's Fluent flat set (MIT), "🇪🇬" from Circle Flags (MIT) and ":server:" from
// Lucide (ISC), so a script looks the same on every system. What no set has falls back to the system's own font.
import { readFileSync } from "node:fs";
import { MADE, PICTURE } from "./loose.ts";
import { depFile } from "./paths.ts";
import { nearest } from "./problems.ts";
import { type Picture, type Surface, brightness, createSurface, loadPicture } from "./canvas.ts";
import type { Look } from "./styles.ts";

/** Every emoji and every :name: in a text. */
export const EMOJI = new RegExp(PICTURE, "gu");
/** Only what is a picture by itself: © and ↔ are letters unless somebody asks for the picture. */
export const PICTURES = new RegExp(`(?:${MADE}|(?:\\p{Emoji_Presentation}|\\p{Extended_Pictographic}\\uFE0F)(?:\\uFE0F|\\p{EMod})*(?:\\u200D\\p{Extended_Pictographic}(?:\\uFE0F|\\p{EMod})*)*)`, "gu");
/** Several people in one emoji, which the set lacks: they stand next to each other. */
const GROUPS: Record<string, string[]> = { "👪": ["👨", "👩", "👧"], "👫": ["👩", "👨"], "👬": ["👨", "👨"], "👭": ["👩", "👩"], "💑": ["👩", "❤️", "👨"], "💏": ["👩", "💋", "👨"] };
/** The set has this one only as seen from the other side. */
const MIRRORED: Record<string, string> = { "👉": "👈" };

interface IconSet { icons: Record<string, { body: string; width?: number; height?: number }>; aliases?: Record<string, { parent: string }>; width?: number; height?: number }

const json = <T>(path: string): T => JSON.parse(readFileSync(depFile(path), "utf8")) as T;
let sets: { fluent: IconSet; chars: Record<string, string>; lucide: IconSet; flags: IconSet } | undefined;
const load = () => (sets ??= {
  fluent: json<IconSet>("@iconify-json/fluent-emoji-flat/icons.json"),
  chars: json<Record<string, string>>("@iconify-json/fluent-emoji-flat/chars.json"),
  lucide: json<IconSet>("@iconify-json/lucide/icons.json"),
  flags: json<IconSet>("@iconify-json/circle-flags/icons.json"),
});

/** "eg" of 🇪🇬, "gb-sct" of the Scottish flag. */
function countryOf(name: string): string {
  const letters = [...name].map((sign) => sign.codePointAt(0)!);
  if (letters.length === 2 && letters.every((c) => c >= 0x1f1e6 && c <= 0x1f1ff)) return String.fromCharCode(...letters.map((c) => c - 0x1f1e6 + 97));
  return letters[0] === 0x1f3f4 && letters.at(-1) === 0xe007f ? String.fromCharCode(...letters.slice(1, -1).map((c) => c - 0xe0000)).replace(/^../, "$&-") : "";
}

/** The SVG of an icon, or undefined when no set has it. */
function svg(name: string, px: number, ink: string): string | undefined {
  const { fluent, chars, lucide, flags } = load();
  const page = (body: string, w: number, h: number) => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${px}" height="${px}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
  const from = (set: IconSet, key: string, size: number) => {
    const icon = set.icons[key] ?? set.icons[set.aliases?.[key]?.parent ?? ""];
    return icon && page(icon.body.replaceAll("currentColor", ink), icon.width ?? set.width ?? size, icon.height ?? set.height ?? size);
  };
  const country = countryOf(name);
  if (country) return from(flags, country, 512);
  const named = /^:(.+):$/.exec(name)?.[1];
  if (named) return from(lucide, named, 24) ?? from(fluent, named, 32);
  const keyOf = (name: string) => {
    const code = [...name].map((c) => c.codePointAt(0)!.toString(16).padStart(4, "0")).filter((c) => c !== "fe0f").join("-");
    // a skin tone that the set lacks is better drawn without one
    return chars[code] ?? chars[code.replace(/-1f3f[b-f]/g, "")];
  };
  const key = keyOf(name);
  if (key) return from(fluent, key, 32);
  const bodyOf = (part: string) => fluent.icons[keyOf(part) ?? ""]?.body;
  const other = MIRRORED[name.replace(/\p{EMod}|\uFE0F/gu, "")];
  if (other) return page(`<g transform="translate(32 0) scale(-1 1)">${bodyOf(other)}</g>`, 32, 32);
  const group = (GROUPS[name.replace(/\p{EMod}/gu, "")] ?? name.split("\u200D").filter((part) => part !== "🤝")).map(bodyOf);
  if (group.length < 2 || group.length > 4 || !group.every(Boolean)) return undefined;
  // four stand in two rows
  const [columns, size] = group.length === 4 ? [2, 0.5] : [group.length, group.length === 2 ? 0.62 : 0.5];
  const step = (32 - 32 * size) / (columns - 1);
  return page(group.map((body, i) => `<g transform="translate(${(i % columns) * step} ${group.length === 4 ? Math.floor(i / 2) * 16 : 16 - 16 * size}) scale(${size})">${body}</g>`).join(""), 32, 32);
}

export const hasIcon = (name: string) => svg(name, 1, "#000") !== undefined;
/** The name that may have been meant by one that is nowhere. */
export const iconLike = (name: string): string => nearest(name.replaceAll(":", ""), Object.keys(load().lucide.icons));

const SIZES = [160, 480, 960];
const pictures = new Map<string, Picture>();
/** The light around what would hardly show on a dark look: how wide it is, in parts of the picture, and how strong. */
export type Rim = [wide: number, strong: number];
interface Prepared { draw: (px: number) => Picture; rim?: Rim }
/** Whoever has asked for a picture by its recipe. While one film is open, another look can be taken at it; the last one counts. */
const recipes = new Map<string, Prepared[]>();
const STICKER: Rim = [0.023, 1];
/** How a picture was drawn last: those with a :name: have a colour of the look, and so are others in the next film. */
const drawn = new Map<string, { way: string; edition: number }>();
/** Its name for whoever remembers something about a picture. */
export const editionOf = (name: string): string => `${name}@${drawn.get(name)?.edition ?? 0}`;
const draws = (name: string, way: string) => drawn.set(name, { way, edition: (drawn.get(name)?.edition ?? 0) + 1 });

/** Draws every named icon once, at a few sizes, so that frames only copy pixels. */
export async function loadIcons(names: Iterable<string>, ink: string): Promise<void> {
  await Promise.all([...new Set(names)].filter(Boolean).map(async (name) => {
    const way = name.startsWith(":") ? ink : "";
    if (drawn.get(name)?.way === way) return;
    const made = await Promise.all(SIZES.map(async (px) => {
      const source = svg(name, px, ink);
      return source ? loadPicture(Buffer.from(source)) : undefined;
    }));
    made.forEach((picture, i) => (picture ? pictures.set(`${name}@${SIZES[i]}`, picture) : pictures.delete(`${name}@${SIZES[i]}`)));
    draws(name, way);
  }));
}

/** Pictures of the script's own, by the same names. */
export function putIcon(name: string, draw: (px: number) => Picture): void {
  for (const px of SIZES) pictures.set(`${name}@${px}`, draw(px));
  draws(name, "own");
}

/** A texture or a fractal can cost much more than an SVG. Only draw the sizes actually seen. People get a finer rim than
 *  things, and photos none. */
export function prepareIcon(name: string, draw: (px: number) => Picture, kind: "person" | "thing" | "photo" = "thing"): () => void {
  const recipe: Prepared = { draw, rim: kind === "person" ? [0.008, 0.6] : kind === "thing" ? STICKER : undefined };
  const begin = () => {
    for (const px of SIZES) pictures.delete(`${name}@${px}`);
    for (const key of rims.keys()) if (key.startsWith(`${editionOf(name)}@`)) rims.delete(key);
    draws(name, "art");
  };
  recipes.set(name, [...(recipes.get(name) ?? []), recipe]);
  begin();
  return () => {
    const all = recipes.get(name) ?? [];
    const rest = all.filter((x) => x !== recipe);
    if (rest.length) recipes.set(name, rest);
    else recipes.delete(name);
    // whoever is still open draws it again, with its own palette or source
    if (all.at(-1) === recipe) begin();
  };
}

/** The smallest loaded picture that is not blown up at `px` pixels. */
export function icon(name: string, px: number): Picture | undefined {
  const size = SIZES.find((size) => size >= px) ?? SIZES.at(-1)!;
  const key = `${name}@${size}`;
  const recipe = recipes.get(name)?.at(-1);
  if (recipe && !pictures.has(key)) pictures.set(key, recipe.draw(size));
  return pictures.get(key);
}

const HOUSES = /^(?:[\u{1F3E0}-\u{1F3F0}]|🏘|⛪|🚢|🚌|🚂)/u;
const PANES = [[0x83, 0xcb, 0xff], [0x50, 0xe2, 0xff], [0x26, 0xc9, 0xfc], [0x00, 0xa6, 0xed]];
const lamps = new Map<string, Surface | undefined>();
/** The light in the rooms of a house, to lie over its picture at night. In all of these pictures a pane is of one of four blues. */
export function windows(name: string): Surface | undefined {
  const picture = HOUSES.test(name) ? icon(name, SIZES[1]) : undefined;
  if (!picture) return undefined;
  const key = editionOf(name);
  if (!lamps.has(key)) {
    const surface = createSurface(picture.width, picture.height);
    const g = surface.getContext("2d");
    g.drawImage(picture, 0, 0);
    const pixels = g.getImageData(0, 0, picture.width, picture.height);
    const { data } = pixels;
    for (let i = 0; i < data.length; i += 4) {
      const far = Math.min(...PANES.map((pane) => pane.reduce((sum, c, n) => sum + Math.abs(c - data[i + n]), 0)));
      data[i + 3] *= Math.max(0, Math.min(1, (90 - far) / 40));
      [data[i], data[i + 1], data[i + 2]] = [255, 214, 112];
    }
    g.putImageData(pixels, 0, 0);
    lamps.set(key, surface);
  }
  return lamps.get(key);
}

const rims = new Map<string, Picture>();
/** The same for a certain look: what would hardly show on its cards or beside them (a top hat, a ninja, musical notes)
 *  gets a light rim where they are dark, like a sticker. */
export function iconOn({ card, bg, ink }: Pick<Look, "card" | "bg" | "ink">, name: string, px: number): Picture | undefined {
  const picture = icon(name, px);
  const rim = recipes.has(name) ? recipes.get(name)!.at(-1)!.rim : STICKER;
  if (!picture || !rim || brightness(card) > 0.2) return picture;
  const key = `${editionOf(name)}@${picture.width}@${card}`;
  if (!rims.has(key)) rims.set(key, [card, ...bg].some((ground) => sinks(name, brightness(ground))) ? rimmed(picture, ink, rim) : picture);
  return rims.get(key);
}

/** Whether more than half of the outline of an icon is about as dark as the ground. */
function sinks(name: string, ground: number): boolean {
  const n = SIZES[0];
  const g = createSurface(n, n).getContext("2d");
  g.drawImage(icon(name, n)!, 0, 0);
  const { data } = g.getImageData(0, 0, n, n);
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < n && y < n && data[(y * n + x) * 4 + 3] > 128;
  let [edge, weak] = [0, 0];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!solid(x, y) || (solid(x - 4, y) && solid(x + 4, y) && solid(x, y - 4) && solid(x, y + 4))) continue;
      const light = brightness(data.subarray((y * n + x) * 4, (y * n + x) * 4 + 3));
      edge++;
      if ((Math.max(light, ground) + 0.05) / (Math.min(light, ground) + 0.05) < 1.6) weak++;
    }
  }
  return weak > edge / 2;
}

function rimmed(picture: Picture, ink: string, [wide, strong]: Rim): Picture {
  const { width, height } = picture;
  const surface = createSurface(width, height);
  const g = surface.getContext("2d");
  for (let i = 0; i < 24; i++) g.drawImage(picture, Math.cos((i * Math.PI) / 12) * width * wide, Math.sin((i * Math.PI) / 12) * width * wide);
  g.globalCompositeOperation = "source-in";
  g.globalAlpha = strong;
  g.fillStyle = ink;
  g.fillRect(0, 0, width, height);
  g.globalAlpha = 1;
  g.globalCompositeOperation = "source-over";
  g.drawImage(picture, 0, 0);
  return surface as unknown as Picture;
}
