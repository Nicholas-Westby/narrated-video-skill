// The drawing surface: Skia through @napi-rs/canvas, which needs no system libraries, no browser and no GPU.
import { closeSync, openSync, readFileSync, readSync } from "node:fs";
import { resolve } from "node:path";
import { UserError, dep, depFile } from "./paths.ts";

export type Ctx = CanvasRenderingContext2D;
export interface Surface {
  width: number;
  height: number;
  getContext(kind: "2d"): Ctx;
  /** Raw RGBA. */
  data(): Buffer;
  encode(format: "png"): Promise<Buffer>;
  encode(format: "jpeg", quality: number): Promise<Buffer>;
}
export type Picture = CanvasImageSource & { width: number; height: number };

/** How bright a colour is to the eye, 0 to 1 (the relative luminance of WCAG). Takes "#RRGGBB" or [r, g, b]. */
export function brightness(color: string | ArrayLike<number>): number {
  const part = (i: number) => {
    const c = (typeof color === "string" ? parseInt(color.slice(1 + i * 2, 3 + i * 2), 16) : color[i]) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * part(0) + 0.7152 * part(1) + 0.0722 * part(2);
}
/** From 1 (the same) to 21 (black on white). */
export function contrast(a: string, b: string): number {
  const [light, dark] = [brightness(a), brightness(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}
/** `a` with `share` of `b` in it. */
export const mix = (a: string, b: string, share: number): string => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - share) + parseInt(b.slice(i, i + 2), 16) * share).toString(16).padStart(2, "0")).join("")}`;

interface Skia {
  Path2D: new (d: string) => Path2D;
  createCanvas(width: number, height: number): Surface;
  loadImage(source: Buffer | string): Promise<Picture>;
  GlobalFonts: { registerFromPath(path: string, name: string): unknown };
}

const FONTS: Record<string, string> = { Figtree: "figtree", Fredoka: "fredoka", Fraunces: "fraunces", Oswald: "oswald", "JetBrains Mono": "jetbrains-mono" };
let skia: Skia | undefined;

function open(): Skia {
  if (skia) return skia;
  skia = dep<Skia>("@napi-rs/canvas");
  for (const [family, name] of Object.entries(FONTS)) {
    const file = (range: string) => depFile(`@fontsource-variable/${name}/files/${name}-${range}-wght-normal.woff2`);
    skia.GlobalFonts.registerFromPath(file("latin"), `NV ${family}`);
    skia.GlobalFonts.registerFromPath(file("latin-ext"), `NV ${family} Ext`);
  }
  return skia;
}

/** The family that `font:` means: one of those that are here, or the files of somebody's own. */
export const familyOf = (text: string): string => Object.keys(FONTS).find((name) => name.toLowerCase() === text.trim().toLowerCase()) ?? "Own";
/** The files in `font: Brand-Regular.ttf, Brand-Bold.ttf`. */
export const fontFiles = (text: string): string[] => (text && familyOf(text) === "Own" ? text.split(/\s*,\s*/).filter(Boolean) : []);
export function useFonts(text: string, dir: string): void {
  for (const file of fontFiles(text)) if (!open().GlobalFonts.registerFromPath(resolve(dir, file), "NV Own")) throw new UserError(`${file} is no font that can be read: use .ttf, .otf or .woff2`);
}

export const createSurface = (width: number, height: number): Surface => open().createCanvas(width, height);
/** A path from the "d" of an SVG. */
export const shapeOf = (d: string): Path2D => new (open().Path2D)(d);
export const loadPicture = (source: Buffer): Promise<Picture> => open().loadImage(source);
export const loadPictureFile = (path: string): Promise<Picture> => loadPicture(readFileSync(path)).catch((error: Error) => {
  throw new UserError(`${path} cannot be read as a picture: ${error.message}`);
});
/** Whether a file begins like a picture that can be read, whatever its name says. */
export function isPicture(path: string): boolean {
  const [head, file] = [Buffer.alloc(200), openSync(path, "r")];
  readSync(file, head);
  closeSync(file);
  return /^(?:\xFF\xD8\xFF|\x89PNG|GIF8|BM|RIFF.{4}WEBP|.{4}ftyp.{0,40}avi[fs]|(?:\xEF\xBB\xBF)?\s*<(?:svg|\?xml|!--|!DOCTYPE svg))/s.test(head.toString("latin1"));
}

/** A CSS font value. The system's fonts stand in for letters that the bundled ones lack. */
export const font = (family: string, size: number, weight: number) => `${weight} ${size}px "NV ${family}", "NV ${family} Ext", "Segoe UI", "Helvetica Neue", "Noto Sans", sans-serif`;
