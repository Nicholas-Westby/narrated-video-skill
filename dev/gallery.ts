// Remake the README sampler from the same recipes used in scripts. Run node dev/gallery.ts after nv setup.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { illustrate } from "../narrated-video/scripts/lib/artwork.ts";
import { createSurface, loadPictureFile, type Picture } from "../narrated-video/scripts/lib/canvas.ts";
import { recipeOf, sourceOf } from "../narrated-video/scripts/lib/recipes.ts";
import { atlasOf } from "../narrated-video/scripts/lib/subjects.ts";

type Options = Record<string, string>;
const atlases = new Map<string, Picture>();
for (const subject of ["film-detective", "painted-tree", "film-airship"]) {
  const file = atlasOf(subject)!;
  atlases.set(file, await loadPictureFile(file));
}
const sheet = createSurface(1536, 1316);
const g = sheet.getContext("2d");
g.fillStyle = "#FFF8EE";
g.fillRect(0, 0, sheet.width, sheet.height);

/** The centre and size of a cut-out, in pixels from this frame's top left. */
function place(x: number, y: number, size: number, subject: string, o: Options = {}) {
  const recipe = recipeOf(`:art/${subject}:`)!;
  Object.assign(recipe.o, o);
  g.drawImage(illustrate(recipe, size, size, undefined, atlases.get(sourceOf(recipe))), x - size / 2, y - size / 2);
}

function frame(x: number, y: number, w: number, h: number, subject: string, o: Options = {}, draw?: () => void) {
  g.save();
  g.translate(x, y);
  g.beginPath();
  g.rect(0, 0, w, h);
  g.clip();
  g.drawImage(illustrate({ subject, o }, w, h), 0, 0);
  draw?.();
  g.restore();
}

frame(0, 0, 626, 500, "nebula", { detail: "high", seed: "18" }, () => {
  place(87, 88, 148, "planet", { style: "realistic" });
  place(525, 414, 166, "rocket", { style: "cartoon", palette: "ember", rotate: "-36" });
  place(313, 251, 564, "black-hole", { style: "realistic", face: "happy" });
});

frame(634, 0, 408, 500, "woodblock", { phase: "-80" }, () => {
  place(204, 269, 382, "person", { body: "centaur", skin: "bronze", hair: "braids", ears: "elf", style: "anime+paper-cutout",
    outfit: "armor", hat: "crown", hold: "wand", face: "wink", palette: "desert" });
});

frame(1050, 0, 486, 246, "synthwave", { phase: "21" });
frame(1050, 254, 486, 246, "circuits", { color: "#0E5761", dark: "#001529", accent: "#46BAC7", light: "#87CDF8" }, () => {
  place(89, 123, 122, "chip", { style: "led", color: "#FAD971", accent: "#3B5442", detail: "low" });
  place(396, 123, 122, "server", { style: "led", color: "#FAD971", accent: "#3B5442", detail: "low" });
  place(243, 123, 214, "database", { style: "chrome" });
});

frame(0, 508, 392, 392, "deco", { scale: "2" }, () => {
  place(196, 196, 392, "person", { framing: "portrait", gender: "female", shape: "heart", outfit: "glam", hair: "waves",
    dye: "gold", palette: "ember", style: "fashion+comic", glasses: "shades", face: "smirk" });
});
frame(400, 508, 246, 192, "paper", {}, () => {
  place(120, 92, 186, "orange", { style: "realistic" });
});
frame(400, 708, 246, 192, "chladni", { seed: "14", scale: "0.87", detail: "high" });

frame(654, 508, 446, 392, "water", { detail: "high" }, () => {
  place(61, 66, 102, "fish", { style: "paper-cutout", flip: "horizontal" });
  place(392, 214, 88, "fish", { style: "paper-cutout", palette: "citrus" });
  place(223, 198, 380, "person", { body: "octopus", hair: "curls", skin: "honey", glasses: "round", outfit: "lab",
    pose: "wave", hold: "atom", style: "cartoon+paper-cutout", palette: "candy", face: "excited" });
});
frame(1108, 508, 428, 392, "starry-night", { detail: "high" }, () => {
  place(254, 286, 250, "lighthouse", { style: "expressionist" });
});

frame(0, 908, 358, 408, "mist", { palette: "glacier" }, () => {
  place(185, 236, 446, "film-detective");
});
frame(366, 908, 360, 408, "paper", { palette: "glacier" }, () => {
  place(179, 205, 360, "painted-tree");
});
frame(734, 908, 308, 408, "paper", {}, () => {
  place(155, 206, 308, "split-face", { palette: "candy" });
});
frame(1050, 908, 486, 408, "sunset", { palette: "copper" }, () => {
  place(314, 134, 310, "film-airship");
  place(138, 278, 289, "steampunk", { framing: "portrait" });
});

writeFileSync(join(import.meta.dirname, "../examples/gallery.jpg"), await sheet.encode("jpeg", 87));
