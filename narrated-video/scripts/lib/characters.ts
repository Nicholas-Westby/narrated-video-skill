// Heads, clothes and lower bodies share a neck at 47 and a waist at 69 in a square 100 units high.
import { type Ctx, type Picture, brightness, mix, shapeOf } from "./canvas.ts";
import { drawFace, faceOptions, tools } from "./faces.ts";
import { drawHead, headNames, headSkin } from "./heads.ts";
import type { Swatches } from "./swatches.ts";

export { drawFace };

type Options = Record<string, string>;
export const characterOptions: Record<string, string[]> = {
  ...faceOptions,
  head: headNames,
  framing: ["full", "portrait"],
  shape: ["classic", "round", "square", "oval", "heart", "angular"],
  gender: ["neutral", "female", "male"],
  age: ["adult", "child", "elder"],
  build: ["regular", "slim", "broad", "strong"],
  body: ["human", "centaur", "octopus", "mermaid", "genie", "robot", "fairy", "spider", "ghost", "serpent", "winged", "satyr", "lion", "giant"],
  wings: ["none", "feather", "bat", "insect"],
  hair: ["sweep", "crop", "bob", "curls", "afro", "braids", "bun", "waves", "spikes", "ponytail", "long", "bald"],
  outfit: ["jacket", "tee", "suit", "glam", "robe", "armor", "hoodie", "lab", "sailor", "overalls",
    "trench", "tux", "cape", "western", "pirate", "space", "ninja", "victorian", "toga", "kimono", "tunic", "scales",
    "steampunk", "solarpunk", "cyberpunk"],
  hat: ["none", "cap", "crown", "wizard", "beret", "fedora", "helmet", "flower",
    "cowboy", "pirate", "tiara", "viking", "space", "chef", "detective", "samurai", "beanie", "headband", "laurel", "horns", "sun-disk", "lotus", "winged",
    "top-hat", "solar", "headset"],
  accessory: ["none", "eyepatch", "mask", "pearls", "earpiece", "scarf", "monocle", "bowtie", "badge", "pendant", "goggles", "visor", "sprout"],
  beard: ["none", "moustache", "goatee", "full"],
  pose: ["rest", "wave", "cheer", "present", "point"],
  ears: ["human", "elf", "cat", "bear"],
};

/** Wide things behind the hair and sleeves. The centaur stands right of centre to leave space for the horse. */
function behind(g: Ctx, o: Options, c: Swatches) {
  const { body, detail, outfit } = o;
  const wings = o.wings ?? (body === "fairy" ? "insect" : body === "winged" ? "feather" : "none");
  const { line, path, oval, both, gradient } = tools(g);
  const { main, dark, accent, light } = c;
  if (outfit === "cape") {
    path("M-8 49Q-19 67-34 85Q-20 81-10 88Q1 83 15 88Q14 66 8 49Z", gradient(48, 88, accent, mix(accent, dark, 0.45)), dark, 1.5);
    path("M-10 56Q-16 80-25 83L-17 84ZM6 53L14 85L10 84Z", "#00000032");
    line("M-11 60L-17 73", "#FFFFFF60", 1.72);
  }
  g.save();
  g.translate(50 - centre(o), 0);
  // The long-legged figure raises the shoulders. Shorten the tallest feathers to match.
  if (wings === "feather" && o.style === "fashion") {
    g.translate(0, 12);
    g.scale(1, 0.8);
  }
  if (wings === "feather") both(() => {
    path("M6 61Q12 42 23 38Q39 31 46 10Q52 28 42 39L47 36Q46 46 37 51L43 50Q35 63 25 63Q24 69 15 71Z", gradient(15, 71, light, mix(main, light, 0.52)), dark, 1.4);
    for (let i = 0; i < 4; i++) {
      const x = 44 - i * 3, y = 23 + i * 10;
      path(`M${x} ${y}Q${x - 5} ${y + 18} 13 ${61 + i}Q${x - 12} ${y + 15} ${x} ${y}`, mix(main, dark, 0.12));
    }
    path("M6 54Q13 43 23 44L32 38Q30 46 24 48L28 49Q25 57 14 59Z", light, dark, 1.1);
    line("M14 54Q20 53 23 50", accent, 2);
  });
  if (wings === "bat") both(() => {
    path("M6 56Q21 20 41 23Q37 45 48 67Q30 51 28 72Q18 60 12 75Z", gradient(30, 68, dark, main), dark, 1.6);
    path("M8 54L24 33L29 24L31 29L42 20L38 31L31 34Z", main, dark, 1.1);
    line("M30 34Q37 40 43 59M30 34L28 67M30 34L13 65", mix(accent, dark, 0.16), 1.7);
  });
  if (wings === "insect") both(() => {
    path("M4 62C10 34 35 23 45 25C46 43 39 54 25 58C53 60 39 97 16 75Z", gradient(24, 78, light, main), dark, 1.3);
    path("M13 59Q26 55 42 29Q41 48 13 59M15 60Q31 57 36 69Q29 76 15 60", accent);
    line("M12 59Q15 39 37 30M13 61Q19 75 31 76", light, 1.6);
    for (const [x, y, r] of [[38, 45, 1.8], [33, 51, 1.1], [36, 72, 1.1]]) oval(x, y, r, r, light);
  });
  g.restore();
  if (body === "lion") {
    const fur = gradient(64, 85, main, mix(main, dark, 0.31));
    line("M-39 72C-64 68-42 47-53 44", dark, 5.2);
    line("M-39 72C-64 68-42 47-53 44", main, 3.2);
    path("M-51 47Q-60 46-59 35Q-46 39-51 47Z", accent, dark, 1.3);
    for (const x of [-29, 6, -39, -5]) {
      g.save();
      g.translate(x, 0);
      path("M-5 72L-4 91Q-4 96 8 95Q13 91 5 88L4 72", x === 6 || x === -29 ? mix(main, dark, 0.5) : fur, dark, 1.26);
      line("M5 92V94M1 92V94", dark, 0.8);
      g.restore();
    }
    path("M-44 74Q-41 60-26 65Q-13 68-8 61L9 62L11 76Q7 87-11 82Q-19 79-33 83L-39 84", fur, dark, 1.4);
    path("M-25 79Q-6 78 8 72Q3 83-9 81Q-15 79-25 82Z", mix(accent, light, 0.39));
    line("M-39 72Q-34 66-29 73L-33 81", mix(main, dark, 0.49), 1.53);
    path("M-14 64L-16 72L-10 70L-8 76L-4 72L1 77L4 72L10 73L8 64Z", accent, dark, 1.16);
  }
  if (body === "centaur") {
    const coat = mix(main, dark, 0.24);
    path("M-37 68C-58 49-51 81-60 82C-43 89-53 64-37 75", c.hair, dark);
    line("M-41 68C-55 59-49 77-56 80", "#FFFFFF47", 1.4);
    // The far pair of legs step forwards.
    for (const side of [1, -1]) {
      const hue = side > 0 ? mix(main, dark, 0.49) : coat;
      g.save();
      g.translate(side * 5.25, 0);
      path("M-40 72L-43 81L-40 93H-34L-35 83L-29 75M-9 75L-5 93H1L2 72", hue, dark);
      path("M-40 90H-34L-31 95H-40ZM-6 90H1L4 95H-5Z", dark, dark);
      line("M-39 90H-34M-5 90H1", accent, 1.2);
      g.restore();
    }
    path("M-43 73C-42 56-22 67-13 63L-9 54L8 55C16 73 8 81-5 81C-26 78-40 85-43 73Z", gradient(60, 81, main, coat), dark, 1.25);
    path("M-42 76Q-39 66-30 66Q-34 77-42 76", "#FFFFFF3D");
    line("M-16 64Q-15 76-19 80", accent, 3.4);
    if (detail !== "low") line("M-32 65Q-28 72-16 71", accent, 1.2);
  }
}

/** Nobody wears trainers with a toga. Bare legs and sandals go with the first ones, and boots without a white sole with the others. */
const SANDALS = ["toga", "robe", "tunic", "kimono"];
const BOOTS = ["armor", "scales", "cape", "pirate", "western", "ninja", "victorian"];

/** The waist hides the join with each of these lower bodies. */
function legs(g: Ctx, { body, outfit, detail, build, style }: Options, c: Swatches) {
  const { line, path, oval, both, gradient } = tools(g);
  const { main, dark, accent, light } = c;
  const shade = mix(main, dark, 0.43), shine = mix(main, light, 0.38);
  const edge = 1.1;
  if (body === "centaur" || body === "lion") return;
  if (body === "serpent") {
    path("M-13 88C-24 71-47 85-42 62C-33 79-16 61-4 84Z", gradient(65, 87, accent, shade), dark, 1.35);
    path("M-10 66C-11 85 21 73 21 82C21 89-30 71-29 87C-28 97 24 100 32 88C42 72 10 71 10 66Z", gradient(69, 95, main, shade), dark, 1.3);
    path("M-8 71Q-3 83 21 79Q16 74 4 71Z", accent);
    line("M-22 86Q-7 87 6 89T29 87", shine, 2.8);
    both(() => {
      for (const x of [6, 14, 22]) path(`M${x} 89l3 2-3 2-3-2Z`, accent);
    });
    if (detail !== "low") line("M-27 74L-30 78M-21 74L-24 80M-15 76L-18 82M26 76L23 79M31 78L28 83", light, 1.56);
  } else if (body === "satyr") {
    both(() => {
      path("M0 66L11 65L18 78L14 76L15 81L12 80L8 86L12 92H6L1 85L6 78L1 75Z", gradient(65, 92, accent, shade), dark, 1.3);
      path("M4 89H12L18 95H10L8 92V95H4Z", dark, dark, 0.85);
      line("M5 71L9 75L10 72L13 76", shine, 1.23);
    });
  } else if (body === "giant") {
    both(() => {
      path("M0 65H15L18 78L15 90H5L2 79L0 74Z", shade, dark, 1.56);
      path("M3 79L17 78L18 89Q25 89 24 95H3Z", main, dark, 1.33);
      line("M4 82L16 81M5 86L16 85", accent, 2.4);
      line("M4 94H23", dark, 2.45);
    });
  } else if (body === "octopus") {
    const tentacles = [
      "M3 71C23 77 26 77 34 72S46 71 42 65Q48 68 44 75Q36 85 7 80",
      "M3 73C21 73 26 92 36 86C44 82 37 77 36 83C33 79 42 75 42 83C42 96 27 93 15 86L4 81",
      "M0 74C19 78 13 91 23 91Q27 91 25 87C36 93 22 103 12 91L1 82",
      "M0 70C6 74 12 80 10 91C10 96 4 97 3 91Q6 94 6 90Q6 86-2 81",
    ];
    tentacles.forEach((d, i) => both(() => path(d, i % 2 ? gradient(76, 96, main, shade) : gradient(70, 84, shade, main), dark, edge)));
    oval(0, 73, 11.4, 9.9, main);
    both(() => {
      line("M14 75Q24 81 33 76M16 83C28 89 29 92 38 87M10 85Q19 96 23 94", accent, 1.45);
      if (detail !== "low") for (const [x, y, r] of [[9, 77, 1.7], [13, 78, 1.1], [16, 79, 0.9], [18, 80, 0.56], [3, 81, 1.3], [6, 83, 0.74]]) oval(x, y, r, r, shine);
    });
  } else if (body === "spider") {
    both(() => {
      for (let i = 0; i < 4; i++) {
        const x = 35 - i * 6, y = 61 + i * 6;
        const leg = `M8 76L${x} ${y}L${45 - i * 9} ${82 + i * 4}`;
        line(leg, dark, 4);
        line(leg, i % 2 ? main : shade, 1.9);
        oval(x, y, 2.5, 2.5, accent, dark);
      }
    });
    oval(0, 75, 13, 10, gradient(68, 84, main, shade), dark, edge);
    path("M-5 71H5L1.4 76L5 80H-5L-1.4 76Z", accent);
  } else if (body === "mermaid") {
    path("M19 86Q25 68 42 69Q38 80 28 83Q42 84 45 93Q28 97 19 86Z", gradient(69, 94, light, accent), dark, edge);
    path("M-11 66Q-16 96 9 93Q19 92 25 85L21 80C10 85 5 82 11 66Z", gradient(68, 94, main, shade), dark, edge);
    line("M-9 72C-10 87 2 97 21 85M26 82L36 74M27 86L39 90", "#FFFFFF68", 1.6);
    if (detail !== "low") line("M-8 74q3 4 6 0q3 4 6 0M-5 78q3 4 6 0q3 4 6 0M-2 82q3 4 6 0", accent, 1.1);
  } else if (body === "genie") {
    path("M-11 66C-30 100 27 77 10 94C45 84 0 83 11 66Z", gradient(67, 95, main, shine), dark, edge);
    line("M-10 71C-17 88 16 77 18 88", light, 1.7);
    for (const [x, y] of [[-18, 83], [-25, 77], [5, 92], [19, 75]]) path(`M${x} ${y - 3}l1 2 2 1-2 1-1 2-1-2-2-1 2-1Z`, accent);
  } else if (body === "ghost") {
    path("M-10 67Q-9 80-20 93Q-12 87-8 92T3 92T14 92T27 88Q14 86 10 67Z", gradient(68, 93, shine, light), dark, edge);
  } else {
    const robot = body === "robot", bare = !robot && SANDALS.includes(outfit), boots = !robot && BOOTS.includes(outfit);
    const pants = bare ? c.skin : outfit === "overalls" ? shade : mix(dark, main, 0.29);
    g.save();
    const weight = build === "broad" ? 1.25 : build === "slim" ? 0.85 : 1;
    g.scale(style === "fashion" ? weight * 0.74 : weight, 1);
    both(() => {
      if (style === "rubber-hose" && !robot) {
        line("M6 70Q1 82 10 90", dark, 5.4);
        path("M1 66H12L11 76L0 75Z", main, dark, 1.47);
        oval(5, 71, 1.5, 2, light, dark, 0.62);
        path("M5 87Q10 83 13 87Q23 87 22 93Q19 97 5 94Q3 90 5 87Z", light, dark, 1.7);
        line("M5 92Q14 94 21 91", dark, 0.84);
        return;
      }
      if (style === "fashion" && !robot) {
        path("M0 67H11L10 92H6L0 72", pants, dark, edge);
        path("M5 88H10L16 95H5Z", dark, dark);
        line("M7 72V86M6 90H10", accent, 0.94);
        return;
      }
      path("M-.1 67H10L12.3 91H4L0 74", pants, dark, edge);
      if (robot) {
        oval(7, 82, 5.5, 5.5, main, dark, edge);
        oval(7, 82, 2.1, 2.1, accent);
        line("M4 74H10M4 77H10", light);
      } else if (detail === "high") line("M8 75L9.4 85", "#FFFFFF55", 1.5);
      if (bare) {
        const leather = mix(dark, "#A4633A", 0.72);
        path("M3.6 88L11 87.4Q17.4 88.4 17 94H3.4Z", c.skin, dark, edge);
        line("M3.6 94.4H17", leather, 1.9);
        line("M9 87.6L13.4 93.4M12.8 88.2L8.6 93.4", leather, 1.4);
        return;
      }
      path("M3.2 89L12 88Q18 88 17 95H3Z", robot ? main : boots ? mix(dark, main, 0.2) : dark, dark, edge);
      line("M4 94H16", boots ? dark : light, 1.35);
      if (boots) line("M4.4 85.4L11.6 84.8", accent, 2.2);
      else line("M9 89L12 91", accent, 1.6);
    });
    if (!robot && ["glam", "robe", "trench", "victorian", "kimono", "toga"].includes(outfit)) {
      path("M-10 64Q-12 81-19 88Q0 94 19 88Q12 80 10 64Z", gradient(74, 90, main, shade), dark, edge);
      path("M-3 72L-6 90L2 91L-1 72Z", "#FFFFFF3F");
      if (outfit === "trench") {
        line("M2 68L4 90", dark, 1.1);
        both(() => line("M7 76L11 78", dark, 1.34));
      } else if (outfit === "victorian") {
        for (const [w, y] of [[15, 80], [18, 86]]) line(`M-${w} ${y}Q0 ${y + 6} ${w} ${y}`, light, 2.6);
      } else line("M-16 86Q0 91 16 86", accent, 1.7);
    }
    g.restore();
  }
}

const centre = (o: Options) => (o.body === "centaur" || o.body === "lion") && o.framing !== "portrait" ? 62 : 50;
const width = (o: Options) => (o.body === "giant" ? 1.39 : o.style === "fashion" ? 0.81 : 1) * (o.build === "broad" ? 1.32 : o.build === "strong" ? 1.21 : o.build === "slim" ? 0.82 : 1) * (o.age === "child" ? 0.9 : 1);
const poseOf = (o: Options, side: number) => side > 0 && o.hold && o.hold !== "none" ? "present" : side > 0 && ["wave", "point"].includes(o.pose) ? "rest" : o.pose;

/** Vary the length of the body about the feet. Heads keep their own proportions. */
const stature = (o: Options) => o.style === "chibi" ? 0.74 : o.style === "fashion" && o.framing !== "portrait" ? 1.22 : 1;
/** How much a portrait is enlarged: a giant less, whose arms would not fit. Below 1.43 the lower edge of the shirt would show. */
const crop = (o: Options) => o.framing !== "portrait" ? 1 : o.style === "chibi" ? 1.28 : o.body === "giant" ? 1.43 : 1.56;
/** From the middle to where a hand is no longer behind the shirt. */
const beside = (o: Options) => (o.build === "strong" ? 15 : 12) * width(o) + (o.body === "giant" ? 8.5 : 5.5);

function palm(o: Options, side: number): [number, number] {
  const pose = poseOf(o, side);
  const portrait = o.framing === "portrait", giant = o.body === "giant";
  // what is held at its left end needs room on the right
  const far = side > 0 && GRIPS[o.hold]?.[0] < 40;
  // beside a broad chest a portrait has no room for a hand, but over the shoulder it has
  const up = portrait && (giant || far && o.build === "strong"), y = up ? 45 : 54;
  switch (pose) {
    case "present": return [side * (!portrait ? Math.max(24, beside(o)) : up ? far ? 21 : 25.5 : Math.max(far ? 18.5 : 22, beside(o))), y];
    case "point": return [side * (portrait ? giant ? 20.5 : 21.6 : 34), y];
    case "wave":
    case "cheer": return [side * (portrait ? 25 : 30), 38];
    default: return [side * Math.min(width(o) * 11 + 8, portrait ? 27.4 : 40), 70];
  }
}

/** Where the head is: how low, and how wide and high compared with the one that all heads and hats are drawn for. */
function headOf(o: Options): { y: number; wide: number; high: number } {
  const portrait = o.framing === "portrait", child = o.age === "child";
  const chibi = o.style === "chibi", fashion = o.style === "fashion" && !portrait, sculpted = o.style === "realistic" && !child;
  const stretch = o.shape === "oval" ? 0.85 : o.shape === "angular" ? 0.95 : o.shape === "square" || o.shape === "round" ? 1.07 : 1;
  const size = chibi ? 1.32 : fashion ? 0.62 : child ? 1.11 : sculpted ? 0.87 : 1;
  // Allow the widest brim or pair of ears after the portrait is enlarged.
  const limit = portrait ? 1.65 / crop(o) : centre(o) > 50 ? 1.21 : 1.44;
  return { y: chibi ? 40.5 : fashion ? 23 : child ? 35.5 : sculpted ? 35 : 33, wide: Math.min(stretch * size, limit), high: chibi ? 1.21 : fashion ? 0.66 : child ? 1.08 : sculpted ? 0.92 : 1 };
}
/** Where the lower edge of a hat is that somebody gets on stage, and how wide its picture should be. */
export function characterBrow(o: Options): [x: number, y: number, wide: number] {
  const { y, wide, high } = headOf(o);
  return [centre(o), crop(o) * (y - 11 * high), crop(o) * 40 * wide];
}

/** Nobody grasps these. They are only not to be put down in the middle. */
const RESTING: Record<string, [x: number, y: number]> = { fedora: [50, 80], "cowboy-hat": [50, 84], crown: [50, 80], dancer: [76, 92] };
/** With their handle on the right. In a hand they face the other way. */
export const MIRRORED = ["magnifier", "search"];
/** Where a hand takes hold of something, in hundredths of its picture, and how much larger than others it is. What is not here
 *  stands on the palm. */
export const GRIPS: Record<string, [x: number, y: number, times?: number]> = {
  spear: [30, 70, 1.45], wand: [27, 76], key: [27, 72], "peacock-feather": [25, 85], pencil: [33, 68], leaf: [14, 86], sword: [24, 78], axe: [28, 78],
  bow: [23, 80], spyglass: [25, 68], magnifier: [22, 78], search: [20, 80], raygun: [35, 78], hammer: [50, 80], torch: [50, 82], trident: [50, 84],
  umbrella: [50, 76], rose: [54, 88], conch: [20, 82], thunderbolt: [27, 86], ...RESTING,
};
const handColor = (o: Options, { light, main, dark, skin }: Swatches) => o.style === "rubber-hose" ? light : o.body === "robot" ? mix(main, dark, 0.5) : skin;

/** The same palm position for something drawn with the figure and something that arrives there on stage. */
export function characterHand(o: Options, side: number): [number, number] {
  const [dx, y] = palm(o, side);
  return [centre(o) + crop(o) * dx, crop(o) * (95 + (y - 95) * stature(o))];
}

function arms(g: Ctx, o: Options, c: Swatches) {
  const { line, oval, both } = tools(g);
  const { main, dark, light, accent } = c;
  const robot = o.body === "robot", strong = o.build === "strong" || o.body === "giant";
  const vintage = o.style === "rubber-hose", fashion = o.style === "fashion";
  const arm = handColor(o, c);
  const sleeve = o.outfit === "lab" || o.outfit === "space" ? light : o.outfit === "overalls" ? accent : mix(main, dark, 0.15);
  both((side) => {
    const [x, y] = palm(o, side);
    const pose = poseOf(o, side), reach = Math.abs(x), high = pose === "wave" || pose === "cheer";
    const shoulder = 8 * width(o), elbow = Math.round((shoulder + reach) / 2) + (high ? 3 : 1);
    const bend = pose === "point" ? 56 : high ? 53 : pose === "present" ? 63 : 61;
    const start = `M${shoulder} 54L${elbow} ${bend}`;
    const thickness = (o.body === "giant" ? 11 : strong ? 8.2 : width(o) + 5) * (fashion ? 0.72 : 1);
    if (vintage) {
      line(`M${shoulder} 54Q${high ? 34 : 25} ${pose === "rest" || !pose ? 50 : bend + 12} ${reach} ${y}`, dark, 5.3);
    } else {
      line(`${start}L${reach} ${y}`, dark, thickness + 1.9);
      line(`${start}L${reach} ${y}`, arm, thickness);
    }
    if (!vintage && o.outfit !== "glam" && !(o.outfit === "toga" && side > 0)) {
      line(start, dark, thickness + 3);
      line(start, sleeve, thickness + 1);
      if (robot || o.outfit === "armor") oval(elbow, bend, 4.5, 4.5, accent, dark);
    }
    g.translate(reach, y);
    if (vintage) {
      g.scale(1.13, 1.13);
      oval(0, high ? 4 : pose === "present" ? 2 : -4, 4.8, 2, light, dark, 1.5);
    } else if (o.body === "giant") g.scale(1.52, 1.44);
    else if (fashion) g.scale(0.78, 0.72);
    if (high || pose === "point") {
      const fingers = high ? "M-2 0L-4-5M0 0V-6M2 0L4-4" : "M0 0H7";
      line(fingers, dark, 4.1);
      line(fingers, arm, 2.1);
    }
    oval(0, 0, pose === "present" ? 5.2 : 4, pose === "present" ? 3.2 : 4.4, arm, dark, 1.1);
    oval(-2.2, -1.1, 1.9, 1.8, arm);
    if (vintage) line("M-1-1V.6M1-1V.6", dark, 0.67);
    else if (o.detail === "high") line("M-2-1.8L-.4-.4", "#FFFFFF66", 1.5);
  });
}

/** Brass gear pinned to a waistcoat or a hat band. */
function cog(g: Ctx, x: number, y: number, r: number, c: Swatches) {
  g.save();
  g.translate(x, y);
  g.scale(r, r);
  const { oval } = tools(g);
  const metal = mix("#EC9F42", c.accent, 0.29);
  g.fillStyle = metal;
  for (let i = 0; i < 8; i++) {
    g.rotate(Math.PI / 4);
    g.fillRect(-0.17, -1, 0.34, 0.46);
  }
  oval(0, 0, 0.7, 0.7, metal, c.dark, 0.1);
  oval(0, 0, 0.35, 0.35, c.dark, c.light, 0.11);
  g.restore();
}

function shirt(g: Ctx, o: Options, c: Swatches) {
  const { line, path, oval, both, gradient } = tools(g);
  const { main, dark, light, accent } = c;
  const outfit = o.outfit ?? "jacket", coat = outfit === "lab";
  const cloth = coat || outfit === "space" ? light : outfit === "overalls" ? accent : main;
  const shade = mix(cloth, dark, o.style === "realistic" ? 0.46 : 0.28);
  const waist = o.build === "strong" ? 8 : o.gender === "female" ? 9 : 10.8;
  const shoulder = o.build === "strong" ? 15 : 12;
  g.save();
  g.scale(width(o), 1);
  path(`M-6 46H6Q${shoulder} 48 ${shoulder} 55L${waist} 70Q0 73-${waist} 70L-${shoulder} 55Q-${shoulder} 48-6 46Z`, gradient(50, 72, cloth, shade), dark, 1.25);
  path("M-4 46H4V50Q0 55-4 50Z", c.skin, dark, 1.1);
  if (o.detail !== "low") line(`M-${shoulder - 2} 55l1.5 9`, "#FFFFFF47", 1.5);
  switch (outfit) {
    case "steampunk":
      path("M-8 48L0 62L8 48Z", light, dark, 0.9);
      path("M-4 50L0 52L4 50L2 55L0 58L-2 55Z", accent, dark, 0.64);
      both(() => path("M9 47L13 54L9 55L10 57L0 63Z", mix(dark, "#6A3927", 0.65), dark));
      line("M-8 58Q-7 69 5 61", dark, 2.24);
      line("M-8 58Q-7 69 5 61", accent, 1.08);
      line("M-10 67H10", dark, 3);
      cog(g, 5, 62, 5, c);
      break;
    case "solarpunk":
      both(() => {
        path("M0 58Q1 48 15 46Q18 54 10 58Q6 61 0 58Z", mix(main, "#46B565", 0.54), dark, 1.1);
        line("M2 58L13 49M7 54V51M9 53L13 54", light, 0.88);
        path("M1 64Q5 59 10 61Q8 66 1 67Z", light, dark, 0.69);
      });
      line("M0 57V70", dark, 2);
      oval(0, 58, 4.1, 4.1, accent, dark, 0.94);
      oval(0, 58, 2.45, 2.45, "#FFF1B0");
      break;
    case "cyberpunk":
      path("M-13 45L-1 54L13 45L11 55L6 57L8 69L-8 70L-10 55Z", dark, dark);
      line("M-12 49L0 57L12 49M-8 55L-4 58V67", accent, 1.54);
      line("M8 59H3L1 62V67L5 70", "#51F7FC", 1.53);
      path("M10 48L14 45L18 53L13 55L9 52Z", main, dark);
      line("M12 49L14 52", "#51F7FC", 1.54);
      break;
    case "toga":
      path("M0 48L11 49L10 64L-4 53Z", c.skin, dark);
      path("M-13 48L-6 46L11 62L10 68L-10 55Z", light, dark, 1.04);
      line("M-7 51L6 63", mix(main, light, 0.45), 1.46);
      line("M-10 67H10", accent, 2.8);
      oval(-9, 51, 3, 3, accent, dark, 0.83);
      break;
    case "kimono":
      path("M-8 47L7 64L11 62L-4 47Z", light, dark, 0.88);
      path("M7 47L-8 63H-3L11 49Z", light, dark, 0.88);
      path("M-11 61H11V69H-11Z", accent, dark, 0.94);
      line("M-10 65H10", main, 1.33);
      oval(0, 65, 1.92, 1.92, light, dark, 0.61);
      break;
    case "tunic":
      path("M-7 47L0 56L7 47L8 52L0 60L-8 52Z", accent, dark, 0.67);
      line("M-10 65H10", dark, 3.1);
      oval(0, 65, 3, 2.53, accent, dark, 0.7);
      path("M-10 67H10L14 76Q0 81-14 76Z", main, dark, 1.28);
      line("M-11 74L-7 76L-4 74L0 76L4 74L7 76L11 74", accent, 1.4);
      break;
    case "scales":
      for (let row = 0; row < 4; row++) {
        const y = 61 - row * 3.38;
        const x = row % 2 ? -9 : -7;
        for (let i = x; i <= 6; i += 4.6) {
          path(`M${i} ${y}h4.6q0 4-2.3 5q-2.3-1-2.3-5Z`, row % 2 ? main : mix(main, light, 0.32), dark, 0.68);
        }
      }
      both(() => path("M8 48Q15 46 16 54L10 57Z", accent, dark, 1.08));
      line("M-10 68H10", accent, 3);
      break;
    case "trench":
      both(() => {
        path("M7 47L15 44L12 53L7 55L10 58L0 64Z", mix(main, light, 0.37), dark, 0.95);
        for (const y of [62, 69]) oval(4.5, y, 1.14, 1.14, dark);
      });
      line("M-10 66H10", dark, 3);
      path("M-3 64H3V68H-3Z", accent, dark);
      break;
    case "tux":
      path("M-8 48L0 68L8 48Z", light, dark);
      both(() => {
        path("M5 48L10 52L7 54L9 55L0 68Z", dark);
        path("M0 53L6 50L6 56Z", accent, dark, 0.67);
      });
      oval(0, 53, 1.72, 1.65, accent, dark, 0.7);
      for (const y of [57, 60, 63, 67]) oval(0, y, 0.8, 0.8, dark);
      break;
    case "cape":
      path("M-12 47Q-17 58-2 55L0 53L2 55Q17 58 12 47L0 50Z", accent, dark, 0.86);
      path("M-6 57H7L0 65Z", light, dark);
      // a hero's sign, but lightning is not for every king
      if (o.hat === "crown") oval(0, 60, 2, 2, accent, dark, 0.7);
      else path("M1 56L-3 60H0L-1 64L4 59H1Z", accent, dark, 0.4);
      line("M-10 68H10", accent, 3);
      break;
    case "western":
      path("M-4 52H4V70H-4Z", light, dark);
      both(() => line("M5 55L7 62L10 60", dark, 1.3));
      path("M-10 48L0 60L10 48Z", accent, dark);
      line("M-10 67H10", dark, 4);
      oval(0, 67, 4, 2.8, accent, dark, 0.9);
      break;
    case "pirate":
      path("M-4 49L-6 71H6L4 49Z", light, dark);
      for (const y of [54, 59, 64, 69]) line(`M-4 ${y}H4`, main, 2.23);
      line("M-9 51L10 66", dark, 4);
      line("M-10 67H10", accent, 4.2);
      path("M5 67L13 75L9 74L6 77Z", accent, dark, 0.7);
      break;
    case "space":
      path("M-8 54H8V65H-8Z", dark, main, 1.5);
      line("M-5 57H5", accent, 2.4);
      for (const x of [-4, 0, 4]) oval(x, 62, 1.37, 1.37, x ? light : main);
      both(() => line("M7 64L10 70", main, 2.7));
      break;
    case "ninja":
      path("M-10 48L4 67L10 67L-5 48Z", dark);
      path("M8 48L-9 65L-4 67L12 50Z", shade, dark);
      line("M-10 66H10", accent, 4);
      // the ends of the sash are as long on a giant as on anybody else
      g.scale(Math.min(1, 1.3 / width(o)), 1);
      path("M-7 66Q-17 68-22 58L-21 66L-24 68Q-15 75-7 66Z", accent, dark, 0.64);
      break;
    case "victorian":
      both(() => {
        path("M0 61L10 48L11 54L6 55L5 58Z", light, dark, 0.92);
        oval(12, 53, 4.2, 5, main, dark);
      });
      oval(0, 54, 3, 3.8, accent, dark, 0.86);
      line("M-8 66H8", dark, 3.7);
      for (const x of [-5, 0, 5]) oval(x, 66, 0.97, 0.97, light);
      break;
    case "suit":
    case "lab":
    case "jacket": {
      path("M-6 48L0 67L6 48Z", coat ? main : light);
      both(() => path("M4 48L10 54L6 55L8 58L0 67Z", mix(cloth, dark, 0.13), dark, 0.76));
      if (outfit === "suit") path("M-1 51H1L2 59L0 63L-2 59Z", accent, dark, 0.67);
      else if (coat) {
        path("M3 60H9V65H3Z", light, dark, 0.61);
        line("M5 58V61M7 57V61", main, 1.3);
      } else line("M-8 62L-5 61M8 62L5 61", accent, 1.8);
      oval(0, 67, 1.45, 1.45, accent, dark, 0.62);
      break;
    }
    case "glam":
      path("M-8 49Q0 64 8 49Q0 45-8 49", c.skin);
      line("M-7 49Q0 60 7 49", light, 1.5);
      path("M0 52L2 55L0 58L-2 55Z", accent, dark, 0.6);
      line("M-9 66Q0 64 9 66", accent, 2.6);
      break;
    case "armor":
      path("M-10 50L0 55L10 50L8 58L0 65L-8 58Z", mix(cloth, light, 0.48), dark, 1.1);
      path("M0 54L4 57L0 62L-4 57Z", accent, dark);
      both(() => path("M8 48Q16 47 16 56L10 58Z", shade, dark));
      line("M-7 63L0 67L7 63", light, 1.6);
      break;
    case "robe":
      line("M-8 48L6 65M8 48L-6 65", light, 2.3);
      line("M-9 66H9", dark, 4);
      path("M0 65L7 70L3 72L0 67L-5 72L-7 69Z", accent, dark, 0.65);
      break;
    case "sailor":
      path("M-9 49L0 59L9 49L9 54L0 63L-9 54Z", light);
      path("M-6 55L0 58L6 55L6 62L1 60L4 66H-4L-1 60L-6 62Z", accent, dark, 0.77);
      break;
    case "overalls":
      both(() => {
        line("M6 50L7 63", main, 3.4);
        oval(6.5, 57, 1.1, 1.1, light, dark, 0.5);
      });
      path("M-8 59H8L10 70Q0 72-10 70Z", main, dark);
      path("M-4 61H4V65Q0 68-4 65Z", shade, light, 0.64);
      break;
    case "hoodie":
      both(() => {
        path("M0 53Q12 39 14 48Q18 55 0 53Z", main, dark);
        line("M3 53L4 60", light, 1.2);
      });
      path("M-8 67L-5 62H5L8 67Z", shade, dark, 0.72);
      break;
    default:
      path("M0 54L2 58L6 59L3 62L4 66L0 64L-4 66L-3 62L-6 59L-2 58Z", accent);
  }
  if (o.detail === "high" && o.build === "strong") both(() => line("M10 57Q9 59 5 58M7 61L6 64", "#00000037", 1.36));
  g.restore();
}

/** Long hair falls behind the shoulders. The fringe will be drawn above the forehead. */
function backHair(g: Ctx, hair: string, c: Swatches) {
  const { path, line, oval, both, gradient } = tools(g);
  const { dark, accent } = c;
  const shade = mix(c.hair, dark, 0.46), shine = mix(c.hair, c.light, 0.22);
  const mass = gradient(-22, 25, c.hair, shade);
  if (hair === "waves" || hair === "long" || hair === "bob") {
    const bottom = hair === "waves" ? "C29 19 18 31 11 23Q0 31-11 23C-23 32-31 17-22 8"
      : hair === "long" ? "L26 26Q15 32 10 27Q0 32-10 27Q-16 32-26 26L-22 8" : "L22 14Q0 21-22 14L-22 8";
    path(`M-22 8Q-25-22 0-22Q23-22 22 8${bottom}Z`, mass, dark, 1.15);
    if (hair === "waves") both(() => line("M19-4C14 7 28 12 19 19", shine, 2));
  } else if (hair === "afro") {
    oval(0, -6, 26, 22, c.hair);
    for (let i = 0; i < 15; i++) {
      const a = (i * Math.PI * 2) / 15;
      oval(21.9 * Math.cos(a), -5.5 + 16 * Math.sin(a), 7.6, 7.6, mass);
      if (i > 8) oval(24 * Math.cos(a), -7.2 + 17 * Math.sin(a), 2.5, 1, shine);
    }
  } else if (hair === "braids") {
    both(() => {
      for (let i = 0; i < 6; i++) {
        const x = 17 + (i % 2) * 2, y = i * 4.2;
        oval(x, y, 4.5 - i / 4, 4.7, mass, dark, 0.96);
        oval(x + 1.5, y, 0.82, 2.1, shine);
      }
      path("M18 22Q23 26 23 30Q15 30 18 22Z", c.hair, dark);
      line("M16 23L21 22", accent, 2.35);
    });
  } else if (hair === "ponytail") {
    path("M-14-13C-36-30-25 8-36 7Q-22 16-20-2L-16 0Z", mass, dark, 1.25);
    line("M-19-12Q-24-9-25-1", shine, 2);
    oval(-17, -13, 4, 5, accent, dark);
  } else if (hair === "bun") {
    oval(-5, -23, 10, 8.3, mass, dark);
    line("M-11-26Q-6-31 0-28", shine, 2.4);
    line("M-14-20Q-6-24 4-22", accent, 2.6);
  }
}

function fringe(g: Ctx, hair: string, o: Options, c: Swatches) {
  const { path, line, oval, gradient } = tools(g);
  const { dark } = c;
  const base = c.hair, shine = mix(base, c.light, 0.28);
  const fill = gradient(-20, 3, mix(base, c.light, 0.09), base);
  if (hair === "bald") return;
  if (hair === "afro" || hair === "curls") {
    const count = hair === "afro" ? 8 : 6;
    for (let i = 0; i <= count; i++) {
      const a = i * Math.PI / count;
      const x = 17.5 * Math.cos(a), y = -5.8 - 12.5 * Math.sin(a);
      const r = 5.84 + Math.sin(i * 2.5) * 0.9;
      oval(x, y, r, r, fill, mix(base, dark, 0.38), 0.78);
      oval(x - 1.5, y - 1.75, 1.85, 0.95, shine);
    }
    return;
  }
  const shape: Record<string, string> = {
    sweep: "M-17 1L-21-9L-18-18Q-7-27 12-20L18-22L16-17L22-18Q21-10 18-8L17 0L12-13Q0-6-11-8L-8-12L-15-9Z",
    crop: "M-17-1Q-25-22-1-22Q23-22 17-1L14-12L8-11L9-14L0-11L-6-13L-13-12Z",
    spikes: "M-17 0L-24-12L-19-10L-23-20L-13-18L-15-27L-6-21L0-30L6-22L17-27L14-20L23-22L19-12L24-15L17 1L13-10L9-14L3-8L4-15L-7-9L-5-15L-14-11Z",
    waves: "M-17 2C-31-24-1-30 7-21Q23-20 18 3Q16-10 7-13C1-8-12-13-17 2Z",
    bob: "M-18 5Q-28-23 0-22Q25-23 19 6L15-10L5-10L3-15L2-10H-15Z",
    long: "M-19 7Q-24-23-1-22Q22-24 19 6Q16-9 1-15Q-2-9-13-9Z",
  };
  const part = "M-17 2Q-24-23 0-22Q24-22 17 2L14-8Q5-9 0-15Q-5-9-14-8Z";
  path(shape[hair] ?? part, fill, dark, 1.16);
  if (o.detail !== "low") {
    const highlight = hair === "spikes" ? "M-16-17L-11-15L-12-21M-8-15L0-24L-1-18" : "M-13-14Q-9-19-1-18";
    line(highlight, shine, 2.14);
    if (o.style === "anime" || o.detail === "high") line("M3-18Q8-18 11-16", shine, 1.3);
  }
}

/** What goes on the head. A few hats have another shape with the clothes that they belong to. */
function headwear(g: Ctx, { hat, outfit, head, wings }: Options, c: Swatches) {
  const { path, line, oval, gradient, both } = tools(g);
  const { accent, main, light, dark } = c;
  const fabric = gradient(-28, -9, main, mix(main, dark, 0.36));
  switch (hat) {
    case "top-hat": {
      // a magician has a plain one
      const steam = outfit === "steampunk";
      path("M-14-13L-17-28Q0-31 17-28L14-13Z", gradient(-28, -14, mix(main, dark, 0.53), dark), dark, 1.26);
      path("M-15-20Q0-18 15-20L14-15Q0-13-14-15Z", steam ? mix(main, "#C56636", 0.55) : accent, dark, 0.72);
      path("M-23-15Q0-12 23-15Q25-10 15-10Q0-12-15-10Q-25-10-23-15Z", dark, dark, 1.18);
      line("M-12-26L-11-22", "#FFFFFF58", 2.58);
      if (!steam) break;
      path("M11-18Q13-28 23-30Q24-23 11-18Z", accent, dark, 1.11);
      cog(g, 9, -18, 5.5, c);
      break;
    }
    case "solar":
      for (let i = -3; i <= 3; i++) {
        g.save();
        g.translate(0, -2);
        g.rotate(i * 0.31);
        path("M-3-14L-4-25L0-29L4-25L3-14Z", i % 2 ? main : accent, dark, 0.98);
        line("M0-17V-24M-2-21H2", light, 0.78);
        g.restore();
      }
      path("M-18-13Q0-24 18-13V-9Q0-17-18-9Z", light, dark, 1.06);
      oval(0, -15, 4.37, 4.37, accent, dark);
      break;
    case "headset":
      line("M-21-4Q-21-25 0-25T21-4", dark, 3.67);
      line("M-21-4Q-21-25 0-25T21-4", "#51F7FC", 1.38);
      both(() => {
        path("M17-6L22-8L26-2L24 5L18 7L16 3Z", dark, dark, 1.16);
        line("M19-4L22-5L24-1L22 3L19 4", main, 2.3);
        line("M20-2L21 1", "#51F7FC", 1.38);
      });
      line("M22-6L25-16", dark, 1.74);
      oval(25, -16, 2, 2, accent, dark, 0.84);
      break;
    case "laurel":
      both(() => {
        line("M1-11Q16-10 21-21", accent, 2.12);
        for (let i = 0; i < 5; i++) {
          g.save();
          g.translate(3 + i * 4, -11.5 - i * i * 0.49);
          g.rotate(-0.22 * i);
          path("M0 0Q0-6 6-6Q6-1 0 0Z", mix(main, light, 0.3), dark, 0.66);
          path("M0 0Q3 5 8 2Q5-1 0 0Z", accent, dark, 0.65);
          g.restore();
        }
      });
      oval(0, -11, 1.9, 1.9, accent, dark, 0.63);
      break;
    case "horns":
      both(() => {
        path("M10-13Q26-4 25-29Q21-20 10-23Q18-20 10-13Z", gradient(-26, -12, light, accent), dark, 1.24);
        line("M16-20L15-13M20-21L19-14", mix(dark, accent, 0.43), 1.05);
      });
      break;
    case "sun-disk":
      path("M-18-14Q0-19 18-14V-10Q0-13-18-10Z", accent, dark, 1.12);
      both(() => path("M0-14Q20-14 13-30Q26-14 0-11Z", accent, dark, 1.02));
      oval(0, -22, 9, 9, gradient(-29, -15, "#FFC94A", "#F66B35"), dark, 1.14);
      line("M-6-24Q-5-28-1-28", light, 1.67);
      break;
    case "lotus":
      path("M-18-14Q0-18 18-14L16-10Q0-13-16-10Z", accent, dark, 1.08);
      both(() => {
        path("M0-13Q-2-21 14-20Q11-11 0-13Z", main, dark, 1.04);
        path("M0-13Q-1-23 9-26Q12-16 0-13Z", light, dark, 0.86);
      });
      path("M0-12Q-8-20 0-29Q8-20 0-12Z", gradient(-29, -11, light, accent), dark, 1.05);
      break;
    case "winged":
      path("M-18-11Q-19-25 0-25Q19-25 18-11Z", gradient(-23, -12, light, accent), dark, 1.28);
      both(() => {
        path("M14-8Q10-15 20-19L27-27Q29-17 24-16L28-18Q28-11 14-8Z", light, dark, 1.27);
        line("M16-12L24-18", main, 1.47);
      });
      line("M-14-11Q0-15 14-11", dark, 2.12);
      break;
    case "cowboy":
      path("M-18-13L-14-26Q-13-29-8-27Q0-23 8-27Q13-29 14-26L18-13Z", fabric, dark, 1.36);
      line("M-16-17Q0-15 16-17", accent, 3.5);
      path("M-28-19Q-12-10 0-14Q12-10 28-19Q26-6 10-10Q0-13-10-10Q-26-6-28-19Z", mix(main, light, 0.22), dark, 1.35);
      path("M0-21L1-18L4-18L2-16L3-13L0-15L-3-13L-2-16L-4-18L-1-18Z", accent, dark, 0.62);
      break;
    case "pirate":
      path("M-20-14Q7-19 20-12L25-6L19-7L20-1L15-10Q0-12-20-9Z", accent, dark);
      path("M-19-14L-26-24Q-17-20-11-25Q0-31 11-25Q17-20 26-24L19-14Q2-17-19-14Z", dark, dark, 1.36);
      line("M-21-21Q-16-18-10-23Q0-29 10-23Q16-18 21-21", accent, 1.4);
      line("M-5-22L5-17M5-22L-5-17", light, 1.25);
      oval(0, -21, 3.42, 3.16, light);
      both(() => oval(1.3, -21, 0.85, 1, dark));
      break;
    case "tiara":
      path("M-19-14Q-9-16 0-25Q9-16 19-14L16-11Q8-15 0-12Q-8-15-16-11Z", gradient(-24, -11, light, accent), dark, 0.95);
      path("M0-24L4-18L0-13L-4-18Z", main, light, 1.2);
      both(() => {
        oval(9, -16, 1.94, 1.94, light, dark, 0.56);
        oval(14, -14, 1.24, 1.24, main);
      });
      break;
    case "viking":
      both(() => path("M14-21Q28-16 28-29Q32-11 16-11Z", gradient(-29, -11, light, accent), dark, 1.42));
      path("M-20-10Q-19-26 0-27Q19-26 20-10Z", fabric, dark, 1.26);
      line("M0-25V-12", accent, 3.7);
      path("M-21-16Q0-19 21-16V-10Q0-13-21-10Z", accent, dark, 1.15);
      for (let x = -16; x <= 16; x += 8) oval(x, -14 + x * x * 0.003, 0.98, 0.98, dark);
      break;
    case "space":
      oval(0, -2.6, 24, 24.7, "#5CDEFF15", dark, 5.4);
      oval(0, -2.6, 24, 24.7, "", light, 3.4);
      both(() => {
        path("M20-6L25-7L28-4V5L25 7L20 6Z", main, dark, 1.2);
        line("M24-3V3", accent, 2.5);
      });
      line("M-16-15Q-12-21-6-21", "#FFFFFFC0", 2.37);
      path("M-13 17Q0 21 13 17V23Q0 27-13 23Z", light, dark, 1.28);
      line("M-5 22H5", main, 2.2);
      break;
    case "chef":
      path("M-15-10L-17-17C-26-23-14-34-8-27C-7-33 7-33 8-27C14-34 26-23 17-17L15-10Q0-13-15-10Z", light, dark, 1.3);
      line("M-16-15Q0-18 16-15", main, 1.5);
      line("M-9-18L-11-23M0-18V-26M9-18L11-23", mix(light, dark, 0.36), 1.7);
      break;
    case "detective":
      path("M-24-10L-18-19Q0-32 18-19L24-10Q6-14-24-10Z", fabric, dark, 1.22);
      line("M-16-19Q0-22 16-19M-20-15Q0-18 20-15", accent, 1.4);
      line("M-10-12L-7-22M10-12L7-22M0-12V-24", dark, 1.23);
      path("M-19-13Q0-18 19-13L23-9Q0-11-23-9Z", main, dark, 1.24);
      path("M0-24L-8-29L-7-23L0-24L7-23L8-29Z", dark, dark);
      break;
    case "samurai":
      path("M-19-15Q-16-26 0-26Q16-26 19-15L26-3L18 1L14-11Q0-15-14-11L-18 1L-26-3Z", fabric, dark, 1.35);
      both(() => {
        line("M24-4L19-2M22-8L18-6", accent, 1.3);
        path("M1-16Q11-20 17-30Q17-20 4-12Z", accent, dark, 0.78);
      });
      line("M-20-10Q0-14 20-10", dark, 2.8);
      oval(0, -15, 4, 4, accent, dark, 1.24);
      break;
    case "beanie":
      oval(5, -27, 4.45, 4.45, accent, dark);
      path("M-19-16Q-18-28 5-26Q18-25 20-13Z", fabric, dark, 1.3);
      path("M-21-17Q0-20 21-16V-9Q1-12-21-9Z", main, dark, 1.24);
      for (let x = -18; x <= 18; x += 4) line(`M${x}-15l-1 4`, "#0000004F", 1.32);
      path("M-14-16H-6V-10H-14Z", accent, dark, 0.72);
      break;
    case "headband":
      if (wings === "feather") {
        // the ostrich feather of Maat
        path("M-2-13Q-8-22-4-28Q0-33 6-30Q9-26 4-25Q8-19 2-13Z", light, dark, 1.1);
        line("M0-14Q-3-22 2-28M-3-20L-1-22M4-19L1-22", mix(main, dark, 0.2), 0.9);
      }
      path("M-18-12L-29-15L-25-10L-29-5L-17-9Z", accent, dark, 1.04);
      path("M-20-14Q0-19 20-14L19-9Q0-12-19-9Z", main, dark, 1.16);
      oval(0, -13, 2.94, 2.94, accent, dark, 0.72);
      break;
    case "cap":
      oval(0, -24, 2.4, 1.8, accent, dark);
      path("M-21-11Q-19-25 0-24Q19-25 21-11Q0-16-21-11Z", fabric, dark, 1.3);
      path("M-17-12Q-4-20 20-13Q28-8 18-8Q3-12-17-12Z", accent, dark, 1.23);
      line("M-11-15Q-10-22-4-23", light);
      break;
    case "crown":
      path("M-15-25L-7-20L0-29L7-20L15-25L12-13Q0-16-12-13Z", gradient(-26, -12, light, accent), dark, 1.2);
      for (const x of [-8, 0, 8]) oval(x, x ? -17.5 : -20, 1.75, 2.2, main, dark, 0.64);
      break;
    case "wizard":
      path("M-19-14L-7-28L17-31L6-25L18-14Z", fabric, dark, 1.2);
      line("M-15-16Q0-22 15-16", accent, 3.2);
      path("M-28-10Q0-24 28-10Q31-6 24-7Q0-13-24-7Q-31-6-28-10Z", main, dark, 1.24);
      path("M-4-27L-3-25L0-24L-3-23L-4-20L-5-23L-8-24L-5-25Z", light);
      break;
    case "beret":
      line("M-6-24L-9-28", dark, 3.2);
      path("M-22-10C-33-23-2-29 13-22Q20-20 20-14Q-3-18-22-10Z", fabric, dark, 1.2);
      line("M-19-12Q0-18 18-15", dark, 2.9);
      oval(11, -17, 3, 3, accent, dark);
      break;
    case "fedora":
      path("M-18-14L-13-26L0-24L12-27L18-14Z", fabric, dark, 1.3);
      line("M-15-17H15", accent, 3.25);
      path("M-25-15Q0-9 25-15Q27-11 19-10H-19Q-27-11-25-15Z", main, dark, 1.24);
      break;
    case "helmet":
      if (outfit === "armor") {
        // With armour it is no builder's hat, but steel with a crest. It goes around a face without a snout.
        const open = !head || ["human", "skull", "gorgon"].includes(head);
        path("M-4-23Q-5-33 8-32Q23-30 25-13Q17-21 9-21Q4-21 3-23Z", accent, dark, 1.25);
        line("M1-28Q13-30 20-21", mix(accent, dark, 0.35), 1.3);
        path(open ? "M-20-6Q-22-26 0-26Q22-26 20-6V5L15 13Q12 9 14 1Q15-9 9-11Q0-14-9-11Q-15-9-14 1Q-12 9-15 13L-20 5Z" : "M-20-9Q-21-26 0-26Q21-26 20-9Q0-15-20-9Z",
          gradient(-26, 12, mix(light, main, 0.16), mix(light, dark, 0.44)), dark, 1.3);
        line(open ? "M-14.6 12Q-12 9-14 1Q-15-9-9-11Q0-14 9-11Q15-9 14 1Q12 9 14.6 12" : "M-19-10Q0-16 19-10", accent, 1.5);
        line("M0-25V-14", mix(light, dark, 0.5), 1.5);
        line("M-13-19Q-9-23-5-23", "#FFFFFFB0", 1.9);
        break;
      }
      path("M-21-10Q-24-25 0-25Q23-26 21-10Z", accent, dark, 1.25);
      line("M-22-11H22", dark, 5.1);
      line("M-22-11H22", accent, 3);
      line("M-3-23V-15M3-23V-15", light, 2.4);
      break;
    case "flower":
      g.translate(15, -12);
      for (let i = 0; i < 5; i++) {
        g.rotate(Math.PI * 2 / 5);
        oval(0, -4, 2.82, 3.4, light, dark, 0.61);
      }
      oval(0, 0, 3.2, 3.2, accent, dark);
      break;
  }
}

/** Accessories are independent of the costume and the expression. */
function lapel(g: Ctx, accessory: string, c: Swatches) {
  const { path, line, oval } = tools(g);
  const { accent, light, dark } = c;
  switch (accessory) {
    case "scarf":
      path("M-8 51Q-8 62-2 72L-7 70L-10 73L-13 53Z", accent, dark);
      line("M-9 64L-5 63M-10 67L-4 66", light, 1.74);
      path("M-12 47Q0 53 12 47L13 54Q0 60-13 54Z", accent, dark, 1.14);
      line("M-10 52Q-2 55 6 53", "#0000004A", 1.32);
      break;
    case "bowtie":
      path("M0 54L-8 50L-7 59L0 56L7 59L8 50Z", accent, dark, 1.06);
      oval(0, 55, 2.5, 2.63, accent, dark, 0.96);
      break;
    case "badge":
      path("M6 54L8 57L11 57L9 60L10 63L6 62L3 63L4 60L1 57L5 57Z", accent, dark, 0.88);
      oval(6.3, 59, 1.2, 1.2, light);
      break;
    case "pendant":
      line("M-9 50L0 61L9 50", dark, 2.1);
      line("M-9 50L0 61L9 50", accent, 1);
      path("M0 57L4 61L0 66L-4 61Z", accent, dark);
      path("M0 59L2 61L0 64L-2 61Z", light);
      break;
    case "pearls":
      for (let i = -4; i <= 4; i++) oval(i * 2.47, 56 - i * i * 0.34, 1.56, 1.56, light, dark, 0.64);
      break;
  }
}

function eyewear(g: Ctx, accessory: string, c: Swatches, dim: boolean) {
  const { path, line, oval, both, gradient } = tools(g);
  const { main, accent, dark, light } = c;
  switch (accessory) {
    case "goggles":
      line("M-17-3H-14M-1-3H1M14-3H17", dark, 4.15);
      both(() => {
        oval(7.4, -1.65, 6.45, 6.22, "#68E4E438", dark, 2.85);
        oval(7.4, -1.65, 6.45, 6.22, "", "#DA8843", 1.52);
        line("M3.6-4Q5-6 7.3-6", "#FFFFFFCA", 1.13);
        oval(14, -1.6, 1.1, 1.1, "#FFE692", dark, 0.47);
      });
      break;
    case "visor":
      path("M-16-7H16L14 1L10 3H3L0 1L-3 3H-10L-14 1Z", gradient(-7, 3, "#12132C77", "#49EDFF66"), dark, 1.37);
      line("M-14-5H14", "#51F7FC", 1.47);
      line("M-12 0L-10-3M-9 0L-7-3", "#FFFFFFBB", 0.83);
      break;
    case "sprout":
      path("M16-5Q12-14 22-18Q25-9 16-5Z", "#84C94E", dark, 0.89);
      path("M16-5Q21-12 27-8Q25 0 16-5Z", "#48AF71", dark, 0.89);
      line("M16-5L20-14M17-5L24-7", light, 0.79);
      oval(16, -5, 2.15, 2.15, accent, dark);
      break;
    case "mask": {
      const mask = shapeOf("M-17-9Q-10-5 0-7Q10-5 17-9Q13 7 0 2Q-13 7-17-9ZM-12-4Q-6-8-2-2Q-9 5-12-4ZM12-4Q6-8 2-2Q9 5 12-4Z");
      g.fillStyle = main;
      g.fill(mask, "evenodd");
      g.strokeStyle = dark;
      g.lineWidth = 0.9;
      g.stroke(mask);
      break;
    }
    case "eyepatch": {
      // on a dark head only its edge can be seen
      const edge = dim ? mix(dark, light, 0.5) : dark;
      line("M-17-7L-7-2L14-11", edge, 1.78);
      path("M-13-6Q-7-8-1-5Q-2 5-10 3Q-14 2-13-6Z", dark, edge);
      line("M-11-4Q-7-6-4-4", "#FFFFFF60", 0.95);
      break;
    }
    case "monocle":
      line("M-12 1Q-18 10-9 14", dark, 1.74);
      line("M-12 1Q-18 10-9 14", accent, 0.95);
      oval(-7, -1.7, 5.94, 5.94, "#C1EFFF24", dark, 2);
      oval(-7, -1.7, 5.94, 5.94, "", accent, 1.02);
      line("M-10-4L-8-6", light);
      break;
    case "earpiece":
      path("M16-4L20-5Q24 0 20 5L16 4Z", main, dark, 1.2);
      line("M18 3Q17 8 8 7", dark, 1.43);
      oval(8, 7, 2.5, 1.3, dark, light, 0.65);
      break;
  }
}

function humanHead(g: Ctx, hair: string, o: Options, c: Swatches) {
  const { path, line, oval, both, gradient } = tools(g);
  const { dark, skin, light, accent } = c;
  const shadow = mix(skin, "#6C2835", 0.24);
  const outline = mix(dark, "#38202B", 0.28);
  const child = o.age === "child", elder = o.age === "elder", shaded = o.style === "realistic";
  const forehead = "M-18-2C-18-27 18-27 18-2";
  const chin: Record<string, string> = {
    classic: o.gender === "male" && !child ? "L16 9Q14 17 0 17Q-14 17-16 9Z" : "C18 10 10 16 0 17C-10 16-18 10-18-2Z",
    square: "L16 9Q16 16 10 16H-10Q-16 16-16 9Z",
    round: "C21 11 9 18 0 18C-9 18-21 11-18-2Z",
    oval: "C18 10 10 19 0 19C-10 19-18 10-18-2Z",
    heart: "C18 8 11 12 0 17C-11 12-18 8-18-2Z",
    angular: "L15 9L5 18H-5L-15 9Z",
  };
  const contour = forehead + chin[o.shape ?? (o.style === "fashion" ? "angular" : o.style === "chibi" ? "round" : "classic")];
  both(() => {
    if (o.ears === "bear") {
      oval(18, -16, 7.6, 7.8, c.hair, outline, 1.3);
      oval(18, -16, 4.8, 4.6, shadow);
    } else if (o.ears === "cat") {
      path("M9-16Q14-24 22-26Q25-15 20-8Z", c.hair, dark, 1.3);
      path("M13-17L20-22L20-12Z", skin);
    } else if (o.ears === "elf") {
      path("M15-2L26-9Q25 4 15 6Z", skin, outline, 1.21);
      line("M17 2L22-3", shadow, 1.4);
    }
    oval(17, 1, 4.1, 5.2, skin, outline, 1.15);
    oval(18, 1, 1.81, 2.63, shadow);
    if (o.outfit === "glam") {
      oval(18, 6, 1.95, 2.1, accent, dark, 0.64);
      path("M18 7L20 11L18 14L16 11Z", light, dark, 0.69);
    }
  });
  path(contour, gradient(-8, 20, mix(skin, light, 0.08), skin), outline, 1.31);
  if (shaded) {
    // Light from the left. Keep the sheen within the chosen jaw line.
    const key = g.createRadialGradient(-6, -6, 1, -5, -4, 23);
    key.addColorStop(0, mix(skin, light, 0.39));
    key.addColorStop(0.62, skin);
    key.addColorStop(1, mix(skin, "#341521", 0.49));
    path(contour, key);
    g.save();
    g.clip(shapeOf(contour));
    const patch = (x: number, y: number, r: number, color: string) => {
      const blush = g.createRadialGradient(x, y, 0, x, y, r);
      blush.addColorStop(0, color);
      blush.addColorStop(1, color.slice(0, 7) + "00");
      oval(x, y, r, r, blush);
    };
    both(() => {
      patch(9.8, 4, 5.8, "#D6474560");
      patch(8.1, -3, 6.6, "#37142554");
    });
    if (o.face !== "none") {
      patch(0.5, 2.1, 3.3, "#992C2E99");
      patch(-0.7, 0.66, 1.6, "#FFF5D596");
    }
    patch(-4, 10.4, 4.7, "#FFF5D54A");
    g.restore();
  } else if (o.style !== "fashion" && (!o.shape || o.shape === "classic")) path("M-17-2Q-13 14 0 14Q11 15 17 3Q14 15 0 16.4Q-17 14-17-2Z", shadow);
  if (elder) {
    both(() => line("M11.4 3.4l2.3.8M11.9 1.8l2 .1M7 5q4 1.7 3 5.5", mix(shadow, dark, 0.22), 0.75));
    line("M-6-9Q0-10 6-9", shadow, 0.98);
  }
  if (o.beard === "full") path("M-17-3Q-13 9-7 7Q-3 14 6 7Q13 9 17-3Q18 14 0 20Q-18 14-17-3Z", c.hair, dark);
  if (o.beard === "goatee") path("M-6 11Q0 13 6 11L4 16L0 19L-4 16Z", c.hair, dark, 0.92);
  g.save();
  if (covers(o.hat)) under(g, 20, -16);
  fringe(g, hair, o, c);
  g.restore();
  if (o.face !== "none" && o.detail !== "low" && o.style !== "chibi" && o.style !== "rubber-hose") line("M-.75 .2L-1.1 1.5L.48 1.8", shadow, 1.27);
  drawFace(g, o, c, 0, child ? 1.05 : 0, child ? 29 : shaded ? 26 : 28, brightness(skin) < 0.12);
  if (o.beard === "moustache") both(() => path("M0 2Q3 1 5 3Q7 4 8 2C9 7 2 5 0 3Z", c.hair, dark, 0.44));
}

/** Whether a hat covers the top of the head. Hair shows around and above all others. */
const covers = (hat?: string) => !!hat && !["none", "flower", "crown", "tiara", "headband", "space", "horns", "laurel", "sun-disk", "lotus", "headset"].includes(hat);
/** Leaves only the hair that comes out from under a hat, with round shoulders where it is wider than the hat. */
function under(g: Ctx, half: number, top: number) {
  const r = half * 0.5;
  g.beginPath();
  g.moveTo(-half, 32);
  g.lineTo(-half, top + r);
  g.quadraticCurveTo(-half, top, r - half, top);
  g.lineTo(half - r, top);
  g.quadraticCurveTo(half, top, half, top + r);
  g.lineTo(half, 32);
  g.closePath();
  g.clip();
}

/** A complete figure is one icon, regardless of which body carries it. */
export function drawCharacter(g: Ctx, o: Options, c: Swatches, hold?: Picture): void {
  const hair = o.hair ?? (o.gender === "female" ? "waves" : o.gender === "male" ? "crop" : "sweep");
  const portrait = o.framing === "portrait";
  const chibi = o.style === "chibi", fashion = o.style === "fashion" && !portrait;
  const human = !o.head || o.head === "human";
  if (!human) c = { ...c, skin: headSkin(o, c) };
  else if (o.style === "rubber-hose" && !o.skin) c = { ...c, skin: "#FFF2D2" };
  const atHead = (paint: () => void) => {
    g.save();
    const { y, wide, high } = headOf(o);
    g.translate(0, y);
    g.scale(wide, high);
    paint();
    g.restore();
  };
  g.save();
  g.translate(centre(o), 0);
  if (portrait) {
    g.beginPath();
    g.rect(-50, 0, 100, 100);
    g.clip();
    g.scale(crop(o), crop(o));
  }
  const body = (paint: () => void) => {
    g.save();
    const height = stature(o);
    g.translate(0, 95 * (1 - height));
    g.scale(1, height);
    paint();
    g.restore();
  };
  // Ears, horns and hair stay behind the glass of a space helmet.
  const glass = () => {
    if (o.hat !== "space") return;
    g.beginPath();
    g.ellipse(0, -2.6, 24, 24.7, 0, 0, 2 * Math.PI);
    g.clip();
  };
  if (!portrait) body(() => behind(g, o, c));
  if (human) atHead(() => {
    glass();
    if ((hair === "afro" || hair === "bun") && covers(o.hat)) under(g, 32, -13);
    if (hair === "ponytail") g.scale(portrait ? 0.73 : chibi ? 0.92 : 1, 1);
    if (portrait && hair === "afro") g.scale(0.88, 1);
    backHair(g, hair, c);
  });
  const posed = hold && !o.hold ? { ...o, hold: "prop" } : o;
  body(() => {
    if (!portrait) legs(g, o, c);
    arms(g, posed, c);
    if (fashion) tools(g).path("M-3 39H3L4 49H-4Z", c.skin, c.dark);
    shirt(g, o, c);
  });
  atHead(() => {
    g.save();
    glass();
    if (human) humanHead(g, hair, o, c);
    else drawHead(g, o, c);
    let fits = true;
    if (o.head === "cyclops") {
      // everything that is made for two eyes
      if (o.accessory === "eyepatch" || o.accessory === "monocle") {
        g.translate(8, -2.5);
        g.scale(1.15, 1.15);
      } else if (o.accessory === "visor") g.translate(0, -2.6);
      else if (o.accessory === "goggles") {
        const { line, oval } = tools(g);
        line("M-18-5.5H-10M10-5.5H18", c.dark, 4.15);
        oval(0, -4.5, 9.8, 9.4, "#68E4E438", c.dark, 2.85);
        oval(0, -4.5, 9.8, 9.4, "", "#DA8843", 1.52);
        line("M-5.5-8Q-4-11 0-11.3", "#FFFFFFCA", 1.13);
        fits = false;
      } else if (o.accessory === "mask") {
        const mask = shapeOf("M-16-12Q0-9 16-12Q10 6 0 2Q-10 6-16-12ZM-7-5C-7-12 7-12 7-5C7 2-7 2-7-5Z");
        g.fillStyle = c.main;
        g.fill(mask, "evenodd");
        g.strokeStyle = c.dark;
        g.lineWidth = 1.23;
        g.stroke(mask);
        fits = false;
      }
    }
    if (fits) eyewear(g, o.accessory, c, o.head === "tv" || o.head === "android" || brightness(c.skin) < 0.08);
    g.restore();
    headwear(g, o, c);
  });
  if (o.accessory) body(() => lapel(g, o.accessory, c));
  g.restore();
  if (hold) {
    const [x, y] = characterHand(posed, 1);
    const grip = GRIPS[o.hold], [gx, gy, times = 1] = grip ?? [50, 92.5];
    // as large as there is room between the hand and the edge, so that the hand never misses it
    const size = Math.min((portrait ? 28 : chibi ? 22 : 26) * times, (99.5 - x) / (1 - gx / 100));
    const left = x - size * gx / 100, top = y - size * gy / 100;
    g.save();
    if (MIRRORED.includes(o.hold)) {
      g.translate(2 * left + size, 0);
      g.scale(-1, 1);
    }
    g.drawImage(hold, left, top, size, size);
    g.restore();
    if (grip && !RESTING[o.hold]) {
      // the thumb in front of the shaft
      const { oval } = tools(g), k = crop(o) * (o.body === "giant" ? 1.4 : fashion ? 0.75 : 1);
      g.save();
      g.translate(x, y);
      g.scale(k, k);
      g.rotate(-0.35);
      oval(0.7, 0.9, 3, 1.55, handColor(o, c), c.dark, 0.95);
      g.restore();
    }
  }
}
