// Gives people and animals on a stage a body. The icons show only their heads, or end at the chest: a head gets a
// shirt, arms and legs, and clothes that are cut off go on downwards. So actors stand, walk and wave, and a
// smiley with a body changes its mood with {Sam: swap 😱}. Nobody has to ask for any of this.
import { createSurface } from "../canvas.ts";
import { brow, palm } from "../artwork.ts";
import { objects, recipeOf } from "../recipes.ts";
import { subjectGroups } from "../subjects.ts";
import { editionOf, icon } from "../icons.ts";
import type { Pen } from "../pen.ts";

/** Faces that belong to people, then to animals and other creatures. */
const PERSON = /^(?:[\u{1F466}-\u{1F469}\u{1F46E}\u{1F470}-\u{1F478}\u{1F481}\u{1F482}\u{1F385}\u{1F575}\u{1F645}-\u{1F647}\u{1F64B}\u{1F64D}\u{1F64E}\u{1F926}\u{1F934}-\u{1F937}\u{1F977}\u{1F9B8}\u{1F9B9}\u{1F9CC}\u{1F9CF}\u{1F9D1}-\u{1F9D6}\u{1F9D9}\u{1F9DB}\u{1F9DD}\u{1F9DF}\u{1F600}-\u{1F637}\u{1F641}-\u{1F644}\u{1F910}-\u{1F917}\u{1F920}\u{1F922}-\u{1F925}\u{1F927}-\u{1F92F}\u{1F970}-\u{1F976}\u{1F978}\u{1F97A}\u{1F9D0}\u{1FAE0}-\u{1FAE8}\u{1F607}\u{1F608}])/u;
const CREATURE = /^(?:[\u{1F428}\u{1F42D}-\u{1F432}\u{1F434}-\u{1F43C}\u{1F638}-\u{1F640}\u{1F981}\u{1F984}\u{1F98A}\u{1F99D}\u{1F916}\u{1F47D}\u{1F479}\u{1F47A}\u{1F480}\u{1F921}])/u;
/** Drawn with arms and chest, though no straight edge says so. */
const GESTURE = /^[\u{1F645}-\u{1F647}\u{1F64E}\u{1F937}\u{1F9DF}]/u;
/** One arm up in the picture, which is as large as the body there and ends with it. These get the head of somebody who stands
 *  still, and arms of their own that do the same. */
const POSED = /^([\u{1F481}\u{1F64B}\u{1F9CF}])\uFE0F?(\p{EMod}?)(?:\u200D([\u2640\u2642]))?/u;
const SMILEY = /^[\u{1F600}-\u{1F637}\u{1F641}-\u{1F644}\u{1F910}-\u{1F917}\u{1F920}\u{1F922}-\u{1F925}\u{1F927}-\u{1F92F}\u{1F970}-\u{1F976}\u{1F978}\u{1F97A}\u{1F9D0}\u{1FAE0}-\u{1FAE8}]/u;
/** Arms as thick as in the picture need legs to match. */
const THICK = /^[\u{1F645}-\u{1F647}\u{1F926}]/u;
/** Drawn from head to foot already: with a cane, or in a wheelchair. */
const WHOLE = /\u{200D}[\u{1F9AF}\u{1F9BC}\u{1F9BD}]/u;
/** At a desk rather than on their feet. */
const SEATED = /\u{200D}\u{1F4BB}/u;
const TAILED = /^[\u{1F42D}\u{1F42F}\u{1F431}\u{1F435}\u{1F436}\u{1F43A}\u{1F638}-\u{1F640}\u{1F981}\u{1F98A}\u{1F99D}]/u;

/** Complete pictures that move along the ground, on wheels (or a keel) and on feet. */
const ROLLS = /^(?:[🚗🚕🚙🚌🚎🏎🚓🚑🚒🚐🛻🚚🚛🚜🛴🚲🛵🏍🛺🚂🚃🚋🚆🚄🚅🛒🛹🛷🚴🚵🚢⛵🚤🛶⛴🛳🛥🚣]|.*\u200D[🦼🦽])/u;
const WALKS = /^(?:[🧍🚶🏃💃🕺🧎🏇⛷🤾⛹👫👬👭👯🐕🐩🐈🐎🐄🐂🐃🐖🐏🐑🐐🐪🐫🦒🐘🦏🦛🐁🐀🐇🐿🦔🐓🐤🐥🐣🦃🦆🦢🦩🐧🐢🦎🐊🐅🐆🦓🦍🦧🦣🦘🦡🐌🐜🐛🕷🦂🦀🦕🦖🦌🦬🦮🫏🪿]|.*\u200D🦯)/u;
/** Seen from the side these look to the left, as icons do, apart from three that go up to the right. */
const LEFTWARD = /^(?:[🚗🚕🚙🚌🚎🏎🚓🚑🚒🚐🛻🚚🚛🚜🛴🚲🛵🏍🛺🚂🚄🚅🛒🚴🚵🚢🚤⛴🛳🛥🚣🚁🚶🏃🧎🏇⛷🤾⛹🐕🐩🐈🐎🐄🐂🐃🐖🐏🐑🐐🐪🐫🦒🐘🦏🦛🐁🐀🐇🐿🦔🐓🐔🐤🦃🦆🦢🦩🦜🐢🐅🐆🦓🦍🦣🦘🦡🐌🐜🐝🐛🐟🐠🐡🦈🐬🐳🐋🦭🐦🕊🦅🦕🦖🐉🦌🦬🦮🫏🪿🐴🦄🐲🫎]|.*\u200D[🦯🦼🦽])/u;
const RIGHTWARD = /^[✈🛩🚀]/u;

/** Which emoji a drawn picture is like: from that the stage knows how large it is, where it is worn, whether it rolls or walks, and
 *  that the head of a fox needs a body. What is not here is a thing like most others, which somebody can hold. */
export const LIKE = new Map(Object.entries({
  "🦊": "fox", "🐱": "cat", "🐶": "dog", "🐰": "bunny", "🐻": "bear", "🤖": "robot",
  "🏰": "castle pagoda lighthouse windmill skyline temple observatory sphinx", "🌳": "tree pine world-tree painted-tree", "🚪": "portal", "🚀": "rocket",
  "🧍": "film-aeronaut", "💃": "dancer painted-wind painted-dancer", "🏃": "runner", "🧎": "thinker painted-poet",
  "🚂": "locomotive", "🚢": "submarine", "⛵": "longship dream-boat painted-boat", "🚁": "airship flying-saucer film-airship", "🗄": "database server difference-engine tesla-coil",
  "🐋": "whale", "🐘": "film-elephant film-dragon", "🐎": "pegasus blue-horse film-pegasus film-griffin", "🐕": "photo-fox painted-wolf", "🐈": "wire-cat",
  "🎩": "fedora cowboy-hat", "👑": "crown olive-wreath", "📛": "badge", "⭐": "star", "❤": "heart",
  "🔑": "key", "📱": "phone", "📨": "envelope letter", "📄": "file", "📜": "scroll map-scroll", "🎁": "gift", "📖": "book", "☕": "cup", "🔍": "magnifier", "💼": "briefcase", "🧳": "suitcase",
  "☂": "umbrella", "🌹": "rose photo-lotus", "🔨": "hammer", "🍎": "apple photo-apple photo-shell photo-clock",
  "🌍": "sun moon crescent earth planet comet black-hole galaxy cloud rainbow lightning drop flame wave mountain cactus telescope monitor thunder-drum labyrinth rune-stone",
  "🦉": "owl octopus fish bee scarab brass-owl clockwork-beetle photo-butterfly phoenix sunbird serpent feathered-serpent moon-rabbit nine-tailed-fox",
  "🎭": "split-face dreamer scream embrace floating-eye vortex mobile",
}).flatMap(([emoji, names]) => names.split(" ").map((name) => [name, emoji])));
/** The emoji that says what a picture is, or the name itself. */
export function alike(name: string): string {
  const recipe = recipeOf(name);
  // many together are no single thing any more
  return !recipe || recipe.o.arrange ? name : (recipe.subject === "icon" ? recipe.o.name : LIKE.get(recipe.subject)) ?? name;
}
/** Of the drawn pictures, those that go to the left, and to the right. The others look at us, or are the same on both sides. */
export const LEFT = new Set("whale fish paper-crane film-airship film-elephant film-griffin film-dragon".split(" "));
export const RIGHT = new Set("longship dream-boat locomotive submarine airship pegasus blue-horse runner sunbird painted-wolf painted-boat film-pegasus".split(" "));

const SHIRTS = ["#2A9D8F", "#5B5BD6", "#E5484D", "#2F7DE1", "#8E4EC6", "#C2571A"];
const [TROUSERS, SHOES] = ["#3A4260", "#1D2130"];

export interface Body {
  kind: "head" | "bust" | "seated" | "drawn";
  /** The icon that its head is taken from. */
  face: string;
  /** What one of its hands does when it has nothing else to do: 💁 offers something, 🙋 is up. */
  pose?: { side: number; offers: boolean };
  /** Of a creature: the colour of its fur. */
  fur?: string;
  /** Of somebody whose icon shows more than the head: what they wear there, so that they are known again elsewhere. */
  shirt?: string;
  tail: boolean;
  /** Where the picture ends, in parts of its size: the last row, and how far it reaches to the left and right. */
  bottom: number; left: number; right: number;
  hand: string;
}

/** A smiley, which can show any mood. */
export const isFace = (name: string): boolean => SMILEY.test(name.trim());
export const alive = (name: string): boolean => PERSON.test(alike(name)) || CREATURE.test(alike(name)) || drawn(name);
/** Drawn from head to foot, with hands of its own. */
const drawn = (name: string): boolean => name.startsWith(":art/person") && !name.includes(",arrange=") && !name.includes(",framing=portrait");
/** The icon whose head somebody has: their own, but for the few that come with an arm. */
export function faceOf(name: string): string {
  const [, , tone = "", sex = ""] = POSED.exec(name) ?? [];
  return POSED.test(name) ? `${{ "\u2640": "👩", "\u2642": "👨" }[sex] ?? "🧑"}${tone}` : name;
}

/** What hardly ever hangs in the air when people are there. */
export const CARRIED = /^[🔑🗝📱📞✉📧📨📩📦🎁📖📕📗📘📙📓📔📒📄📃📜📝💳🎫🎟🪪💰💵💶☂🍕🍔🍰🎂☕🍵🥤💐🔨🔧🔦🔍🔎🧸📷💼🧳👜]/u;
/** What else fits into a hand. */
const HANDY = /^[🥪🥙🌮🌯🌭🍟🍎🍏🍐🍊🍋🍌🍉🍇🍓🍒🍑🥕🍞🥐🥖🥨🧀🥚🍪🍩🍫🍬🍭🍦🍿🍺🍷🥛🧃🍼🍜🍲🥗🥫🥄🍴🍽🧂💴💷🪙🪛🪚🧰🪓🖊✏🖍🖌✂📏📐📰🗞🗒📋📑🧾📚🌹🌷🌻📲💻⌚🎧🎤📻💿📀💾🔋🔌🎮⚽🏀🏈⚾🎾🏐🎲🃏🧩🪀🧴🧼🪥🩹💊💉🌡🧪🗡🔪🪄🕯🏆🎈🪁🧵🧶🔔🎻🎸🎺🪣🧹🧺🏷🗺🧭🔐🔒🔓❤💌🌂👝🎒🛍👛]/u;
export function fits(name: string): boolean {
  const like = alike(name);
  return CARRIED.test(like) || HANDY.test(like) || (name.startsWith(":art/") && objects.includes(recipeOf(name)?.subject ?? "") && (like === name || HAT.test(like) || BADGE.test(like)));
}
/** Worn on the head, or on the chest. Everything else is carried in a hand. */
const HAT = /^[🎩👒🧢👑⛑🪖🎓]/u;
const BADGE = /^[📛🎫🎟🏅🎖🎗🥇🥈🥉🪪🔒🔓🔐❤💔🧡💛💚💙💜🖤🤍⭐🌟🛡🎀👔🧣]/u;
export const isHat = (name: string): boolean => HAT.test(alike(name));
export const isBadge = (name: string): boolean => BADGE.test(alike(name));

export const rolls = (name: string): boolean => ROLLS.test(alike(name));
export const walks = (name: string): boolean => WALKS.test(alike(name)) || (alive(name) && !rolls(name));
/** How wide a picture is drawn that is `heading` to the left (-1) or right (1): -1 is mirrored, and between the two it turns. */
export const turned = (name: string, heading: number): number => heading * faces(name) || 1;
/** Whether a picture looks to the left (-1), to the right (1) or to neither side. */
function faces(name: string): number {
  const recipe = recipeOf(name);
  if (!recipe || recipe.o.arrange) return LEFTWARD.test(name) ? -1 : RIGHTWARD.test(name) ? 1 : 0;
  const side = recipe.subject === "icon" ? faces(recipe.o.name) : LEFT.has(recipe.subject) ? -1 : RIGHT.has(recipe.subject) ? 1 : 0;
  return /^(?:horizontal|both)$/.test(recipe.o.flip ?? "") ? -side : side;
}

const N = 96;
const bodies = new Map<string, Body | undefined>();

/** What is missing below an icon, or undefined when it is complete, like a ghost or a turtle, or no living thing. */
export function bodyOf(name: string): Body | undefined {
  // a drawn one can have other colours in the next film
  const key = name.startsWith(":art/") ? editionOf(name) : name;
  if (!bodies.has(key)) bodies.set(key, look(name));
  return bodies.get(key);
}

const bottoms = new Map<string, number>();
/** Where the picture of an icon ends, in parts of its size: most have an empty margin, on which nothing can stand. */
export function bottomOf(name: string): number {
  let bottom = bottoms.get(editionOf(name));
  if (bottom === undefined) {
    bottom = (measure(name)?.last.y ?? N * 0.94) / N;
    bottoms.set(editionOf(name), bottom);
  }
  return bottom;
}

const color = (data: Uint8ClampedArray, x: number, y: number) => `rgb(${[0, 1, 2].map((i) => data[(y * N + x) * 4 + i]).join(",")})`;

/** The pixels of an icon, and the outline of its last row and the one a little above. */
function measure(name: string) {
  const picture = icon(name, N);
  if (!picture) return undefined;
  const g = createSurface(N, N).getContext("2d");
  g.drawImage(picture, 0, 0, N, N);
  const { data } = g.getImageData(0, 0, N, N);
  const solid = (x: number, y: number) => data[(y * N + x) * 4 + 3] > 200;
  const row = (y: number) => {
    const xs = Array.from({ length: N }, (_, x) => x).filter((x) => solid(x, y));
    return { y, left: xs[0] ?? 0, right: xs.at(-1) ?? 0, width: xs.length };
  };
  const last = Array.from({ length: N }, (_, i) => row(N - 1 - i)).find(({ width }) => width > 2);
  return last && { data, last, above: row(last.y - 4) };
}

/** The skin at the height of the eyes, where neither hair nor a beard is in the way: the colour of the hands. */
function skin(data: Uint8ClampedArray): string {
  const seen = new Map<string, number>();
  for (let y = Math.round(N * 0.38); y < N * 0.56; y++) for (let x = Math.round(N * 0.3); x < N * 0.7; x++) {
    const [r, g, b, a] = data.subarray((y * N + x) * 4);
    // from yellow to dark brown: red leads, blue is last, and it is no grey
    if (a > 250 && r > 60 && r > g && g >= b && r - b > r * 0.2 && g > r * 0.45) seen.set(color(data, x, y), (seen.get(color(data, x, y)) ?? 0) + 1);
  }
  return [...seen].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "#FFC83D";
}

function most(data: Uint8ClampedArray): string {
  const seen = new Map<string, number>();
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 250) {
    const at = color(data, i / 4, 0);
    seen.set(at, (seen.get(at) ?? 0) + 1);
  }
  return [...seen].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "#FFC83D";
}

/** The same for a drawn picture. Light and shadow make hundreds of colours out of one there, so they are counted by hue. */
function coat(data: Uint8ClampedArray): string {
  const hues = new Map<number, number[]>();
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 250) {
    const [r, g, b] = data.subarray(i, i + 3);
    const [high, low] = [Math.max(r, g, b), Math.min(r, g, b)];
    const hue = high === r ? (g - b) / (high - low || 1) : high === g ? 2 + (b - r) / (high - low) : 4 + (r - g) / (high - low);
    const key = high - low < 40 ? -9 : Math.round(hue * 2);
    const sum = hues.get(key) ?? [0, 0, 0, 0];
    [r, g, b, 1].forEach((x, n) => (sum[n] += x));
    hues.set(key, sum);
  }
  const [r, g, b, n] = [...hues.values()].reduce((best, sum) => (sum[3] > best[3] ? sum : best), [255, 200, 61, 1]);
  return `rgb(${[r, g, b].map((x) => Math.round(x / n)).join(",")})`;
}

function look(name: string): Body | undefined {
  if (drawn(name)) return { kind: "drawn", face: name, bottom: 1, left: 0, right: 1, hand: "", tail: false };
  const face = faceOf(name);
  const found = alive(name) && !WHOLE.test(name) ? measure(face) : undefined;
  if (!found) return undefined;
  const { data, last, above } = found;
  const like = alike(name);
  const creature = CREATURE.test(like);
  // in the middle of its last row
  const own = face === name ? undefined : measure(name);
  // the colour seen most often is the fur, or the skin of a smiley
  const main = name.startsWith(":art/") ? coat(data) : most(data);
  // clothes that go to the edge of the picture end in a straight line there; a chin is round
  const straight = !creature && last.width > N * 0.45 && above.width - last.width < N * 0.05;
  return {
    face, ...(face !== name && { pose: { side: name.startsWith("🙋") ? -1 : 1, offers: name.startsWith("💁") } }),
    kind: SEATED.test(like) ? "seated" : straight || GESTURE.test(like) ? "bust" : "head",
    fur: creature ? main : undefined, shirt: own && color(own.data, (own.last.left + own.last.right) >> 1, own.last.y - 2), tail: TAILED.test(like),
    bottom: (last.y + 1) / N, left: last.left / N, right: (last.right + 1) / N,
    // a smiley is all one colour
    hand: creature || isFace(like) ? main : skin(data),
  };
}

/** How tall the whole figure is when its picture has the size 1. */
export const tallness = ({ kind, bottom }: Body): number => kind === "drawn" ? 1 : bottom + (kind === "bust" ? 0.4 : kind === "head" ? 0.6 : 0.3);
/** How far below the middle of a figure its chest is, in parts of its height. */
export const chestOf = (body: Body): number => body.kind === "drawn" ? 0.09 : (body.bottom + (body.kind === "bust" ? -0.2 : 0.24)) / tallness(body) - 0.5;

/** A portrait that has no body here, drawn or cut out: its face is in the middle of the picture, and only the lower third is free. */
const bust = (name: string): boolean => {
  const art = name.startsWith(":art/") ? recipeOf(name) : undefined;
  return !!art && !art.o.arrange && (art.subject === "person" ? art.o.framing === "portrait" : subjectGroups.actors.includes(art.subject));
};
/** Where what is on a picture without a body goes: how far below its middle, and how much room there is, in parts of its height. */
export const restOn = (name: string): { down: number; room: number } => bust(name) ? { down: 0.31, room: 0.34 } : { down: 0.03, room: 0.62 };

/** What the figure is doing: `step` swings the legs (-1 to 1), arms go from 0 (hanging) to 1 (up). */
export interface Motion { step: number; left: number; right: number; bob: number; /** To the left (-1) or right (1). 0: nowhere yet. */ heading: number }

/** Where a hat sits, from the middle of a picture that is `h` high: the line that it goes down to, and how wide it is. That is known of people
 *  who are drawn or cut out, also in a portrait. */
export function hatOn(name: string, h: number): { x: number; y: number; w: number } | undefined {
  const art = name.startsWith(":art/") ? recipeOf(name) : undefined;
  if (!art || art.o.arrange || (art.subject !== "person" && !subjectGroups.actors.includes(art.subject))) return undefined;
  const { at: [x, y], wide } = brow(art);
  return { x: x * h, y: y * h, w: wide * h };
}

/** Where a hand is, from the middle of a figure that is `h` high: beside a chest, at the desk, or at the end of the arm. */
export function handAt(body: Body, h: number, side: number, up = 0, step = 0): [number, number] {
  if (body.kind === "drawn") {
    const [x, y] = palm(recipeOf(body.face)!.o, side);
    return [x * h, y * h];
  }
  const s = h / tallness(body);
  const chin = body.bottom * s - h / 2;
  if (body.kind === "seated") return [side * s * 0.38, chin - s * 0.12];
  if (body.kind === "bust") return [((side > 0 ? body.right : body.left) - 0.5) * s, chin + s * 0.1];
  const own = body.pose?.side === side ? body.pose : undefined;
  const high = own && !own.offers ? Math.max(up, 0.92) : up;
  // hanging a little away from the body, or stretched up and out
  const turn = 0.35 + high * 2.05 + step * side * 0.35 * (1 - high);
  const [dx, dy] = [side * (s * 0.2 + Math.sin(turn) * s * 0.36), chin + s * 0.11 + Math.cos(turn) * s * 0.36];
  if (!own?.offers) return [dx, dy];
  // the forearm is up, until the arm has something else to do
  const other = Math.min(1, up * 2.5);
  return [side * s * 0.47 * (1 - other) + dx * other, (chin + s * 0.06) * (1 - other) + dy * other];
}

/** Draws the whole figure around (x, y), `h` high. */
export function figure(pen: Pen, name: string, body: Body, x: number, y: number, h: number, shirt: number, { step, left, right, bob, heading }: Motion): void {
  if (body.kind === "drawn") return pen.icon(name, x, y + bob, h, false, true);
  const { g } = pen;
  const s = h / tallness(body);
  const feet = y + h / 2;
  const top = y - h / 2;
  // the feet stay on the ground while the rest breathes
  const chin = top + body.bottom * s + bob;
  const cloth = body.fur ?? body.shirt ?? SHIRTS[shirt % SHIRTS.length];
  const line = (width: number, color: string, ...points: [number, number][]) => {
    g.beginPath();
    points.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
    [g.lineWidth, g.strokeStyle, g.lineCap, g.lineJoin] = [width, color, "round", "round"];
    g.stroke();
  };
  if (body.kind === "seated") {
    // a desk in front of whoever works on a computer
    pen.icon(name, x, top + s / 2 + bob, s, false, false);
    const table = top + body.bottom * s;
    for (const side of [-1, 1]) line(s * 0.07, "#7A4B2B", [x + side * s * 0.46, table + s * 0.06], [x + side * s * 0.46, feet - s * 0.03]);
    pen.box({ x: x - s * 0.62, y: table - s * 0.02, w: s * 1.24, h: s * 0.1 }, s * 0.04, "#A5693F");
    return;
  }
  // a coat is wider than a shirt, and so are the legs that carry it
  const coat = body.kind === "bust";
  const hip = feet - s * (coat ? 0.3 : 0.24);
  const wide = Math.min(0.7, body.right - body.left) * s;
  const [leg, apart] = coat ? [wide * (THICK.test(name) ? 0.35 : 0.29), wide * (THICK.test(name) ? 0.22 : 0.2)] : [s * 0.15, s * 0.12];
  // under the middle of the clothes, which is not always the middle of the picture
  const mid = coat ? x + ((body.left + body.right) / 2 - 0.5) * s : x;
  for (const side of [-1, 1]) {
    const foot = mid + side * apart + step * side * s * 0.16;
    const lift = Math.max(0, step * side) * s * 0.05;
    line(leg, body.fur ?? TROUSERS, [mid + side * apart, hip - s * 0.06], [foot, feet - Math.max(s * 0.09, leg * 0.55) - lift]);
    const shoe = Math.min(leg * 1.38, apart * 2 - s * 0.02);
    pen.box({ x: foot - shoe / 2, y: feet - s * 0.09 - lift, w: shoe, h: s * 0.09 }, s * 0.045, body.fur ? shade(body.fur, 0.72) : SHOES);
  }
  if (body.kind === "bust") {
    pen.icon(body.face, x, top + s / 2 + bob, s, false, false, name);
    // the last row of the picture, drawn out downwards: every stripe and button line goes on. It covers that row itself, which
    // would show as a fine line
    const picture = icon(body.face, s * pen.S);
    if (picture) {
      const [bx, bw] = [x - s / 2 + body.left * s - 2, (body.right - body.left) * s + 4];
      g.save();
      g.beginPath();
      g.roundRect(bx, chin - s * 0.02, bw, hip - chin + s * 0.08, [0, 0, s * 0.12, s * 0.12]);
      g.clip();
      g.drawImage(picture, 0, Math.floor(body.bottom * picture.height) - 3, picture.width, 1, x - s / 2, chin - s * 0.02, s, hip - chin + s * 0.1);
      g.restore();
    }
    return;
  }
  if (body.tail) {
    g.beginPath();
    g.moveTo(x - s * 0.12, hip - s * 0.02);
    g.bezierCurveTo(x - s * 0.5, hip + s * 0.08, x - s * 0.62, hip - s * 0.2, x - s * 0.5, hip - s * 0.38 + bob * 2);
    [g.lineWidth, g.strokeStyle, g.lineCap] = [s * 0.12, shade(cloth, 0.86), "round"];
    g.stroke();
  }
  for (const [side, up] of [[-1, left], [1, right]] as const) {
    const [ax, ay] = [x + side * s * 0.2, chin + s * 0.11];
    const [dx, dy] = handAt(body, h, side, up, step);
    const [hx, hy] = [x + dx, y + dy + bob];
    const bent = body.pose?.offers && body.pose.side === side ? 1 - Math.min(1, up * 2.5) : 0;
    // the elbow is on the way, unless the forearm is up
    const [ex, ey] = [(ax + hx) / 2 + side * s * 0.05 * bent, (ay + hy) / 2 + s * 0.21 * bent];
    line(s * 0.13, body.fur ? shade(cloth, 0.9) : shade(cloth, 0.86), [ax, ay], [ex, ey], [ex + ((hx - ex) * 2) / 3, ey + ((hy - ey) * 2) / 3]);
    // an open hand
    if (bent) line(s * 0.055 * bent, body.hand, [hx, hy + s * 0.02], [hx + side * s * 0.13, hy - s * 0.01]);
    g.beginPath();
    g.arc(hx, hy, s * 0.075, 0, 7);
    g.fillStyle = body.fur ? shade(cloth, 0.72) : body.hand;
    g.fill();
  }
  g.beginPath();
  g.roundRect(x - s * 0.25, chin - s * 0.1, s * 0.5, hip - chin + s * 0.16, [s * 0.16, s * 0.16, s * 0.1, s * 0.1]);
  g.fillStyle = cloth;
  g.fill();
  if (body.fur) {
    g.beginPath();
    g.ellipse(x, (chin + hip) / 2 + s * 0.05, s * 0.15, (hip - chin) / 2 + s * 0.01, 0, 0, 7);
    g.fillStyle = "rgba(255,255,255,0.4)";
    g.fill();
  }
  pen.icon(body.face, x, top + s / 2 + bob, s, false, false, name, turned(name, heading));
}

/** A colour, darker (below 1). Takes "#RRGGBB" and "rgb(r,g,b)". */
function shade(color: string, k: number): string {
  const parts = color.startsWith("#") ? [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) : color.match(/\d+/g)!.slice(0, 3).map(Number);
  return `rgb(${parts.map((part) => Math.round(part * k)).join(",")})`;
}
