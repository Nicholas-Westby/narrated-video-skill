// All sources go through the same lens. For a figure the hand follows the lens too.
import { type Picture, type Surface, brightness, createSurface } from "./canvas.ts";
import { arrange } from "./arrange.ts";
import { GRIPS, characterBrow, characterHand, drawCharacter, drawFace } from "./characters.ts";
import { finish } from "./finishes.ts";
import { drawObject } from "./objects.ts";
import { drawPattern } from "./patterns.ts";
import { atlasOf, drawSubject, headIn } from "./subjects.ts";
import { type Recipe, objects, patterns } from "./recipes.ts";
import { type Swatches, swatches } from "./swatches.ts";

const image = (surface: Surface) => surface as unknown as Picture;

function lens(o: Recipe["o"], w: number, h: number, cover: boolean) {
  const angle = Number(o.rotate || 0) * Math.PI / 180;
  const a = Math.cos(angle), b = Math.sin(angle);
  // Fit icons inside their original box. A backdrop is drawn large enough to cover every corner.
  const span = Math.abs(a) + Math.abs(b) * Math.max(w / h, h / w);
  const k = cover ? 1 : (o.style?.includes("motion-blur") ? 0.8 : 1) / span;
  const x = k * (o.flip === "horizontal" || o.flip === "both" ? -1 : 1);
  const y = k * (o.flip === "vertical" || o.flip === "both" ? -1 : 1);
  return { angle, a, b, x, y };
}

/** The first style is the one that it is drawn in. */
const drawnAs = (o: Recipe["o"]) => ({ ...o, style: o.style?.split("+")[0], hold: o.hold === "none" ? "" : o.hold });
/** Where a point of a figure shows, from the middle of its picture, in parts of its size. */
function shown(o: Recipe["o"], [px, py]: [number, number]): [number, number] {
  const { a, b, x, y } = lens(o, 1, 1, false);
  const dx = (px / 100 - 0.5) * x, dy = (py / 100 - 0.5) * y;
  return [a * dx - b * dy, b * dx + a * dy];
}
export function palm(o: Recipe["o"], side: number): [number, number] {
  const { a, x } = lens(o, 1, 1, false);
  return shown(o, characterHand(drawnAs(o), x * a < 0 ? -side : side));
}
/** Where a hat ends that somebody gets on stage, drawn or cut out, and how wide it is. */
export function brow({ subject, o }: Recipe): { at: [number, number]; wide: number } {
  const [x, y, wide] = atlasOf(subject) ? headIn(subject) : characterBrow(drawnAs(o));
  return { at: shown(o, [x, y]), wide: (wide / 100) * Math.abs(lens(o, 1, 1, false).x) };
}

/** Held objects use the same drawings as their full-size counterparts. Two look a little different in a hand: a shield, and a
 *  hammer, which depends on who swings it. */
function prop(o: Recipe["o"], c: Swatches, width: number, source?: Picture) {
  const size = Math.ceil(width * 0.28 * (GRIPS[o.hold]?.[2] ?? 1));
  const paint = (down: number) => {
    const held = createSurface(size, size);
    const g = held.getContext("2d");
    g.scale(size / 100, size / 100);
    g.translate(0, down);
    if (source) drawSubject(g, o.hold, source);
    else drawObject(g, o.hold, { detail: o.detail, style: o.style, held: o.head === "oni" ? "club" : o.hair === "braids" ? "north" : "plain" }, c);
    return held;
  };
  const held = paint(0);
  if (GRIPS[o.hold]) return image(held);
  // A cloud or a ticket has an empty margin below. It stands on the palm all the same.
  const { data } = held.getContext("2d").getImageData(0, 0, size, size);
  const last = data.findLastIndex((value, i) => i % 4 === 3 && value > 128);
  const foot = 100 * Math.ceil(last / 4 / size) / size;
  return image(foot < 94 ? paint(96 - foot) : held);
}

/** Ink, thread and light leave holes. Nothing may show through those of a backdrop: a film paints over its last frame without
 *  clearing it, and so everything that moved would leave a trail. */
function ground(plain: Surface, made: Surface, style: string, c: Swatches): Surface {
  const full = createSurface(made.width, made.height);
  const g = full.getContext("2d");
  g.fillStyle = ["stencil", "engraving", "halftone"].includes(style) ? c.light : c.dark;
  g.fillRect(0, 0, made.width, made.height);
  // the cells of these have fine seams, and a blur ends thin
  if (["pixel", "low-poly", "motion-blur"].includes(style)) g.drawImage(image(plain), 0, 0);
  g.drawImage(image(made), 0, 0);
  return full;
}

/** Whether a face shows better in light lines there. This looks at a small picture at rest, so that the lines keep their colour
 *  while a pattern moves. Contrast is a ratio, hence the logarithm: otherwise a few bright sparks would outweigh a night sky. */
function shady(small: Picture, x: number, y: number, size: number): boolean {
  const { width: w, height: h } = small;
  const g = createSurface(w, h).getContext("2d");
  g.drawImage(small, 0, 0);
  const { data } = g.getImageData(0, 0, w, h);
  let sum = 0, count = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128 || Math.abs(((i >> 2) % w) + 0.5 - x) > size * 0.42 || Math.abs(Math.floor(i / 4 / w) + 0.5 - y) > size * 0.3) continue;
    sum += Math.log(brightness(data.subarray(i, i + 3)) + 0.05);
    count++;
  }
  return sum < count * Math.log(0.25);
}

/** For an icon, h = w. For a backdrop use the actual frame, including its aspect ratio. */
export function illustrate({ subject, o: options }: Recipe, width: number, height: number, film?: { hi: string; alt: string }, source?: Picture, cover = false, motifs?: Map<string, Picture>): Picture {
  const { angle, a, b, x, y } = lens(options, width, height, cover);
  // Enlarging a turned backdrop afterwards would blur it. The copies in an arrangement turn by themselves.
  const wide = cover && angle !== 0 && !options.arrange;
  const w = wide ? Math.ceil(width * Math.abs(a) + height * Math.abs(b)) + 2 : width, h = wide ? Math.ceil(width * Math.abs(b) + height * Math.abs(a)) + 2 : height;
  const passes = (options.style || "cartoon").split("+");
  const o: Recipe["o"] = { ...options, style: passes[0] };
  const c = swatches(o, film);
  const src = createSurface(w, h);
  const g = src.getContext("2d");
  if (o.arrange) {
    const { arrange: _, copies, phase, field, fieldpalette, scale, ...single } = options;
    // the first copy in a tunnel is as large as the frame
    const part = options.arrange === "tunnel" ? 1 : 2;
    const size = Math.min(960 / part, Math.max(160, Math.round(Math.min(w, h) / part)));
    const key = JSON.stringify([subject, single, size]);
    let motif = motifs?.get(key);
    if (!motif) {
      motif = illustrate({ subject, o: single }, size, size, film, source);
      motifs?.set(key, motif);
    }
    if (field) {
      // Only the copies move with the phase. Cache the still field across those frames.
      const key = JSON.stringify(["field", field, w, h, o.seed, o.detail, fieldpalette]);
      let background = motifs?.get(key);
      if (!background) {
        const layer = motifs ? createSurface(w, h) : src;
        const settings = { seed: o.seed, detail: o.detail, palette: fieldpalette };
        drawPattern(layer.getContext("2d"), field, w, h, settings, swatches(settings, film));
        if (motifs) {
          background = image(layer);
          motifs.set(key, background);
        }
      }
      if (background) g.drawImage(background, 0, 0);
    } else if (cover) {
      g.fillStyle = c.dark;
      g.fillRect(0, 0, w, h);
    }
    arrange(g, motif, w, h, o);
    if (motifs) while (motifs.size > 4) motifs.delete(motifs.keys().next().value!);
    return image(src);
  }
  const pattern = patterns.includes(subject);
  if (pattern) drawPattern(g, subject, w, h, o, c);
  g.save();
  g.scale(w / 100, h / 100);
  let anchor: [number, number, number, boolean?] = [50, 50, 38];
  if (subject === "person") {
    const held = objects.includes(o.hold) || atlasOf(o.hold) ? prop(o, c, w, source) : source;
    drawCharacter(g, o.hold === "none" ? { ...o, hold: "" } : o, c, held);
  } else if (!pattern) {
    if (source && atlasOf(subject)) {
      // two styles add a rim, which needs some room
      const room = passes.includes("paper-cutout") || passes.includes("neon") ? 0.95 : 1;
      g.translate(50 - 50 * room, 50 - 50 * room);
      g.scale(room, room);
      const [x, y, size] = drawSubject(g, subject, source);
      anchor = [50 + (x - 50) * room, 50 + (y - 50) * room, size * room];
    }
    else if (source) {
      // A local sprite sheet can provide expressions, poses or alternate illustrations.
      const [cols, rows] = (o.grid ?? "1x1").split("x").map(Number);
      const cell = Number(o.cell ?? 1) - 1;
      const sw = source.width / cols, sh = source.height / rows;
      const k = 100 / Math.max(sw, sh);
      g.drawImage(source, (cell % cols) * sw, Math.floor(cell / cols) * sh, sw, sh, 50 - sw * k / 2, 50 - sh * k / 2, sw * k, sh * k);
      if (subject === "icon" && (o.color || o.palette)) {
        g.globalCompositeOperation = "source-in";
        g.fillStyle = c.main;
        g.fillRect(0, 0, 100, 100);
      }
    } else if (objects.includes(subject)) anchor = drawObject(g, subject, o, c);
  }
  g.restore();
  if (patterns.includes(o.texture)) {
    const layer = createSurface(w, h);
    drawPattern(layer.getContext("2d"), o.texture, w, h, o, c);
    g.save();
    g.globalCompositeOperation = "source-atop";
    g.globalAlpha = Number(o.amount ?? 0.24);
    g.drawImage(image(layer), 0, 0);
    g.restore();
  }
  if (subject !== "person" && o.face && o.face !== "none") {
    const [x, y, size] = [w * Number(o.x ?? anchor[0]) / 100, h * Number(o.y ?? anchor[1]) / 100, Math.min(w, h) * Number(o.width ?? anchor[2]) / 100];
    const k = 64 / Math.min(w, h);
    const plain = () => illustrate({ subject, o: { ...o, style: "cartoon", face: "none", phase: "0", rotate: "0", flip: "none" } }, Math.round(w * k), Math.round(h * k), film, source);
    const light = o.lines ? o.lines === "light" : anchor[3] ?? shady(plain(), x * k, y * k, size * k);
    if (!objects.includes(subject)) {
      // On a chequered ground neither light nor dark lines can be read everywhere, unless they bring some ground along.
      // With little detail the face has no cheeks: under those the halo would look like a bruise.
      const layer = createSurface(w, h), halo = layer.getContext("2d");
      halo.translate(x, y);
      drawFace(halo, { ...o, detail: "low" }, c, 0, 0, size, light);
      g.save();
      g.shadowColor = light ? c.dark : c.light;
      g.shadowBlur = size * 0.05;
      g.drawImage(image(layer), 0, 0);
      g.restore();
    }
    g.save();
    g.translate(x, y);
    drawFace(g, o, c, 0, 0, size, light);
    g.restore();
  }
  const done = image(passes.reduce((s, style) => {
    const made = finish(s, { ...o, style }, c);
    return cover && made !== s ? ground(s, made, style, c) : made;
  }, src));
  if (!angle && x === 1 && y === 1) return done;
  const out = createSurface(width, height);
  const brush = out.getContext("2d");
  brush.translate(width / 2, height / 2);
  brush.rotate(angle);
  brush.scale(x, y);
  brush.drawImage(done, -w / 2, -h / 2);
  return image(out);
}
