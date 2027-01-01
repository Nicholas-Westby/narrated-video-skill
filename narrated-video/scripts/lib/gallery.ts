// A small, labelled index of the actual pictures a script can use, without planning a film.
import { existsSync, readFileSync, statSync } from "node:fs";
import { arrangements } from "./arrange.ts";
import { illustrate } from "./artwork.ts";
import { type Picture, createSurface, font, loadPictureFile } from "./canvas.ts";
import { characterOptions } from "./characters.ts";
import { styleGroups, styles } from "./finishes.ts";
import { icon, loadIcons } from "./icons.ts";
import { MADE, signed } from "./keep.ts";
import { Log } from "./log.ts";
import { objectGroups } from "./objects.ts";
import { UserError, writeWhole } from "./paths.ts";
import { patternGroups } from "./patterns.ts";
import { nearest } from "./problems.ts";
import { objects, patterns, recipeOf, sourceOf, stockOf } from "./recipes.ts";
import { cast, roles } from "./roles.ts";
import { subjectGroups } from "./subjects.ts";
import { hairColors, palettes, tones } from "./swatches.ts";

const groups = new Map<string, { labels: string[]; key?: string }>();
function add(parts: Record<string, string[]>, key?: string) {
  for (const [group, labels] of Object.entries(parts)) groups.set(group, { labels, key });
}
const subjects = Object.values(subjectGroups).flat();
add({ roles: [...cast.keys()], objects, patterns, subjects, ...objectGroups, ...patternGroups, ...subjectGroups });
for (const [name, members] of Object.entries(roles)) add({ [name]: Object.keys(members) });
add({ styles, ...styleGroups }, "style");
add({ palettes: Object.keys(palettes) }, "palette");
add({ skin: Object.keys(tones) }, "skin");
add({ dye: Object.keys(hairColors) }, "dye");
add({ arrange: arrangements }, "arrange");
const plurals: Record<string, string> = { head: "heads", face: "faces", body: "bodies", hat: "hats", accessory: "accessories", outfit: "outfits", pose: "poses" };
for (const [key, labels] of Object.entries(characterOptions)) add({ [plurals[key] ?? key]: labels }, key);
export const galleryGroups = [...groups.keys()];

const usage = "nv gallery GROUP [SUBJECT] [--out sheet.jpg]";
export async function gallery(args: string[], out?: string): Promise<string> {
  if (!args.length) return `${usage}\n${galleryGroups.join(" ")}`;
  const [name, subject] = args;
  const group = groups.get(plurals[name] ?? name);
  if (!group) throw new UserError(`unknown gallery "${name}". Try nv gallery ${nearest(name, galleryGroups) || "roles"} or list groups with nv gallery`);
  const { key } = group;
  const vary = key && ["style", "arrange", "palette"].includes(key);
  if (args.length > (vary ? 2 : 1)) throw new UserError(`write: nv gallery ${name}${vary ? " [SUBJECT]" : ""} [--out sheet.jpg]`);
  const base = subject ?? (key === "arrange" ? "leaf" : "person");
  const choices = ["person", ...cast.keys(), ...objects, ...patterns, ...subjects];
  if (!choices.includes(base)) throw new UserError(`unknown subject "${base}". Try nv gallery ${name} ${nearest(base, choices) || "person"}`);
  // A finished cutout has no wardrobe or brushwork to vary. Show the treatments that apply to its pixels.
  if (key === "palette" && subjects.includes(base)) throw new UserError(`the colours of ${base} are fixed. Try nv gallery styles ${base}`);
  const finished = patterns.includes(base) || subjects.includes(base);
  // the styles of drawing are for people and faces: most things look the same in all of them
  const small = (style: string) => {
    const g = createSurface(48, 48).getContext("2d");
    g.drawImage(illustrate({ subject: base, o: { style } }, 48, 48), 0, 0);
    return g.getImageData(0, 0, 48, 48).data.join();
  };
  const plain = key === "style" && objects.includes(base) ? small("cartoon") : undefined;
  const labels = key === "style" ? group.labels.filter((s) => !styleGroups.drawing.includes(s) || (!finished && (plain === undefined || s === "cartoon" || small(s) !== plain))) : group.labels;
  if (!labels.length || (name === "drawing" && labels.length === 1)) throw new UserError(`drawing styles leave ${base} unchanged. Try nv gallery styles ${base}`);
  if (out !== undefined && !/\.(?:jpe?g|png)$/i.test(out)) throw new UserError("use --out sheet.jpg or sheet.png");
  const file = out ?? new Log("_gallery").path(`${args.join("-")}.jpg`);
  const png = /\.png$/i.test(file);
  const exists = existsSync(file);
  if (exists && !statSync(file).isFile()) throw new UserError(`${file} is not a file. Use --out sheet.jpg`);

  const count = labels.length;
  const ideal = Math.max(3, Math.round(Math.sqrt(count * 1.5)));
  const columns = Math.min(12, count % (ideal + 1) === 0 ? ideal + 1 : ideal);
  const cell = count > 96 ? 154 : 188, size = cell - 26, row = cell + 18;
  const sheet = createSurface(columns * cell + 24, 86 + row * Math.ceil(count / columns));
  const g = sheet.getContext("2d");
  g.fillStyle = "#F9F6EE";
  g.fillRect(0, 0, sheet.width, sheet.height);
  g.fillStyle = "#142941";
  g.fillRect(0, 0, sheet.width, 60);
  g.font = font("Figtree", 28, 740);
  g.fillStyle = "#FFFCF2";
  const close = key && ["head", "face", "hair", "skin", "dye", "glasses", "gaze", "shape", "ears", "beard", "hat"].includes(key);
  const title = name[0].toUpperCase() + name.slice(1) + (vary ? "  /  " + base : "");
  g.fillText(title, 24, 39, sheet.width * 0.4);
  g.textAlign = "right";
  g.font = font("JetBrains Mono", 17, 600);
  g.fillStyle = "#FFC65A";
  const example = key ? `${base},${key}=${labels[0]}${close ? ",framing=portrait" : ""}` : labels[0];
  g.fillText(`:art/${example}:`, sheet.width - 24, 36, sheet.width * 0.52);
  g.textAlign = "center";
  g.fillStyle = "#142941";
  g.font = font("Figtree", count > 96 ? 17 : 19, 680);

  const atlases = new Map<string, Picture>(), motifs = new Map<string, Picture>();
  for (const [i, label] of labels.entries()) {
    const recipe = recipeOf(`:art/${key ? base : label}:`)!;
    if (key) recipe.o[key] = label;
    if (close) recipe.o.framing = "portrait";
    const path = sourceOf(recipe), stock = stockOf(recipe);
    if (path && !atlases.has(path)) atlases.set(path, await loadPictureFile(path));
    if (stock) await loadIcons([stock], "#142941");
    const source = path ? atlases.get(path) : stock ? icon(stock, size) : undefined;
    const pic = illustrate(recipe, size, size, undefined, source, false, motifs);
    const x = 12 + (i % columns + 0.5) * cell, y = 80 + Math.floor(i / columns) * row;
    g.drawImage(pic, x - size / 2, y);
    g.fillText(label, x, y + size + 24, cell - 12);
  }

  const bytes = png ? await sheet.encode("png") : signed(await sheet.encode("jpeg", 90));
  if (exists) {
    const before = readFileSync(file);
    if (before.equals(bytes)) return file;
    if (png || !before.subarray(0, 64).includes(MADE)) throw new UserError(`${file} is already there. Choose another name with --out`);
  }
  writeWhole(file, bytes);
  return file;
}
