// Small sounds for what happens on screen: a pop when something appears, a thud when a stamp comes down, steps when
// somebody walks. All of them are computed here, but for the people of an audience (studio.ts). They are timed by the
// same plan as the pictures and stay far below the voice.
import type { Sound } from "./audio.ts";
import { decode, probe } from "./clips.ts";
import { walks } from "./scenes/figure.ts";
import { AUDIENCE, MACHINES, STINGS, type Shape, TADA, type Wave } from "./studio.ts";
import { moversOf } from "./change.ts";
import { WORKS } from "./scenes/edit.ts";
import { leaves } from "./scenes/note.ts";
import { thinkOf } from "./scenes/question.ts";
import { finishes } from "./scenes/race.ts";
import { printers, printing, rowsOf, slipsOf } from "./scenes/receipt.ts";
import { rerun } from "./tv.ts";
import type { Direction, Scene, Video } from "./types.ts";

export interface Effect { /** Decibels, on top of how loud it is anyway. */ db?: number; t: number; name: keyof typeof SOUNDS | "file"; /** A sound that the script brings along, and how many seconds of it. */ path?: string; seconds?: number; /** Hertz, where it has a pitch. Of an audience: how often it was heard before. */ pitch: number; /** Lets a louder event win when two fall together. */ weight: number }

/** What somebody may want to do without: the laughs of an audience, and music. */
export type Layer = "laughs" | "music";
/** The sounds that belong to one of them, or to none. */
export const layer = (effects: Effect[], which?: Layer): Effect[] => effects.filter(({ name }) => (Object.hasOwn(AUDIENCE, name) ? "laughs" : Object.hasOwn(STINGS, name) ? "music" : undefined) === which);
/** For how long one of them is heard. */
export const lasts = ({ name, seconds }: Effect): number => (name === "file" ? (seconds ?? MOST) : SOUNDS[name].seconds);

const TAU = 2 * Math.PI;

/** The same hiss every time, or a second build would differ from the first. */
function hiss(): () => number {
  let seed = 1234567;
  return () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x40000000) - 1;
}
/** Hiss through a band that moves: air. `center` is in hertz. */
function air(center: (t: number) => number, loud: (t: number) => number): Wave {
  const noise = hiss();
  let [low, band] = [0, 0];
  return (t, rate) => {
    const f = 2 * Math.sin((Math.PI * center(t)) / rate);
    low += f * band;
    band += f * (noise() - low - 0.8 * band);
    return band * loud(t);
  };
}
/** The same short knock at several moments. */
const knocks = (times: number[], knock: (t: number, hiss: number) => number): Wave => {
  const noise = hiss();
  return (t) => {
    const h = noise();
    return times.reduce((sum, at, i) => sum + (t >= at ? knock(t - at, h) * (i % 2 ? 0.8 : 1) : 0), 0);
  };
};
const every = (gap: number, count: number) => Array.from({ length: count }, (_, i) => i * gap);
/** Swings in without a crack, and dies away. */
const pluck = (t: number, fade: number) => Math.min(1, t / 0.003) * Math.exp(-t * fade);

/** Notes that are struck, each at its moment. */
const struck = (notes: [at: number, hertz: number, loud?: number][], fade: number): Wave => (t) => notes.reduce((sum, [at, hertz, loud = 1]) => sum + (t < at ? 0 : loud * (Math.sin(TAU * hertz * (t - at)) * pluck(t - at, fade) + 0.35 * Math.sin(TAU * hertz * 2.76 * (t - at)) * pluck(t - at, fade * 1.9))), 0);
/** Notes that are blown, from one moment to another. */
const blown = (notes: [from: number, to: number, hertz: number][]): Wave => (t) => notes.reduce((sum, [from, to, hertz]) => sum + (t < from || t > to ? 0 : Math.min(1, (t - from) / 0.025, (to - t) / 0.06) * [1, 2, 3, 4, 5].reduce((wave, n) => wave + Math.sin(TAU * hertz * n * (t - from)) / n ** 1.4, 0)), 0) * 0.4;
/** The horn of a car: its plates swing against their stops, so there are overtones far up, and the loudest is not the first. */
const honked = (tones: number[], times: [from: number, to: number][]): Wave => {
  const noise = hiss();
  const plate = (hertz: number, u: number) => Array.from({ length: 16 }, (_, i) => i + 1).reduce((sum, n) => sum + Math.sin(TAU * hertz * n * u + 0.7 * n * n) * n ** -0.2 * Math.exp(-(((hertz * n - 2200) / 2400) ** 2)), 0);
  return (t) => {
    const rough = 1 + 0.05 * noise();
    return times.reduce((sum, [from, to]) => sum + (t < from || t > to ? 0 : rough * Math.min(1, (t - from) / 0.018, (to - t) / 0.05) * tones.reduce((all, hertz) => all + plate(hertz, t - from), 0)), 0);
  };
};

const SOUNDS = {
  pop: { seconds: 0.16, gain: 0.5, wave: (pitch) => (t) => Math.sin(TAU * pitch * (t + 0.018 * (1 - Math.exp(-t * 55)))) * pluck(t, 34) },
  bell: { seconds: 0.8, gain: 0.34, wave: (pitch) => (t) => Math.sin(TAU * pitch * t) * pluck(t, 7) + 0.45 * Math.sin(TAU * pitch * 2.004 * t) * pluck(t, 10) + 0.2 * Math.sin(TAU * pitch * 3.01 * t) * pluck(t, 17) },
  whoosh: { seconds: 0.45, gain: 0.8, wave: () => air((t) => 420 + 1300 * Math.sin((Math.PI * t) / 0.45), (t) => Math.sin((Math.PI * t) / 0.45) ** 2) },
  slide: { seconds: 0.5, gain: 0.7, wave: () => air((t) => 700 + 700 * t, (t) => Math.sin((Math.PI * t) / 0.5) ** 2) },
  puff: { seconds: 0.28, gain: 1, wave: () => air((t) => 900 - 1800 * t, (t) => pluck(t, 16)) },
  thud: { seconds: 0.4, gain: 1.05, wave: () => {
    const noise = hiss();
    return (t) => Math.sin(TAU * (64 * t + 4.2 * (1 - Math.exp(-t * 30)))) * pluck(t, 12) + 0.5 * Math.sin(TAU * 230 * t) * pluck(t, 38) + 0.3 * noise() * Math.exp(-t * 130);
  } },
  boing: { seconds: 0.5, gain: 0.55, wave: () => {
    let phase = 0;
    return (t, rate) => {
      phase += (TAU * (190 + 420 * t + 45 * Math.sin(TAU * 10 * t) * Math.exp(-t * 3))) / rate;
      return (Math.sin(phase) + 0.25 * Math.sin(3 * phase)) * pluck(t, 7);
    };
  } },
  rattle: { seconds: 0.45, gain: 0.7, wave: () => knocks(every(0.065, 6), (t, h) => Math.sin(TAU * 320 * t) * pluck(t, 70) + 0.4 * h * Math.exp(-t * 210)) },
  steps: { seconds: 0.95, gain: 0.6, wave: () => knocks(every(0.17, 5), (t, h) => Math.sin(TAU * 135 * t) * pluck(t, 48) + 0.18 * h * Math.exp(-t * 160)) },
  plip: { seconds: 0.18, gain: 0.45, wave: () => (t) => Math.sin(TAU * (470 * t + 2300 * t * t)) * pluck(t, 22) },
  click: { seconds: 0.12, gain: 0.6, wave: () => knocks([0, 0.07], (t, h) => Math.sin(TAU * 2100 * t) * pluck(t, 420) + 0.5 * h * Math.exp(-t * 500)) },
  ticks: { seconds: 0.75, gain: 0.25, wave: () => knocks(every(0.075, 9), (t) => Math.sin(TAU * 1500 * t) * pluck(t, 230)) },
  right: { seconds: 0.8, gain: 0.42, wave: () => struck([[0, 1318.5], [0.14, 2093]], 7) },
  wrong: { seconds: 0.62, gain: 0.55, wave: () => blown([[0, 0.24, 155.6], [0, 0.24, 164.8], [0.3, 0.6, 116.5], [0.3, 0.6, 123.5]]) },
  cash: { seconds: 0.95, gain: 0.32, wave: () => {
    const drawer = knocks([0, 0.05], (t, h) => 0.9 * h * Math.exp(-t * 170) + 0.7 * Math.sin(TAU * 240 * t) * pluck(t, 60));
    const bells = struck([[0.11, 2349], [0.11, 3136, 0.8], [0.21, 2637], [0.21, 3520, 0.7]], 6);
    return (t, rate) => drawer(t, rate) + bells(t, rate);
  } },
  camera: { seconds: 0.25, gain: 0.7, wave: () => knocks([0, 0.09], (t, h) => h * Math.exp(-t * 190) + 0.5 * Math.sin(TAU * 310 * t) * pluck(t, 90)) },
  horn: { seconds: 0.7, gain: 0.13, wave: () => honked([420, 510], [[0, 0.16], [0.24, 0.68]]) },
  ring: { seconds: 1.1, gain: 0.32, wave: () => (t) => (Math.floor(t * 24) % 2 ? Math.sin(TAU * 1480 * t) : Math.sin(TAU * 1175 * t)) * Math.abs(Math.sin(Math.PI * t * 24)) ** 0.4 * Math.min(1, (1.1 - t) / 0.2) },
  drum: { seconds: 2, gain: 0.55, wave: () => {
    const roll = knocks(every(1 / 23, 33), (t, h) => h * Math.exp(-t * 75) + 0.5 * Math.sin(TAU * 185 * t) * pluck(t, 55));
    const hit = knocks([1.5], (t, h) => 1.5 * h * Math.exp(-t * 13) + 1.6 * Math.sin(TAU * 88 * t) * pluck(t, 9));
    return (t, rate) => roll(t, rate) * Math.min(1, 0.12 + (t / 1.45) ** 2 * 0.6) + hit(t, rate);
  } },
  tada: TADA,
  // one row at a pitch of 1, else a whole line
  print: { seconds: 0.4, gain: 0.26, wave: (pitch) => knocks(every(0.052, pitch === 1 ? 1 : 7), (t, h) => 0.8 * Math.sin(TAU * 330 * t) * pluck(t, 130) + 0.3 * Math.sin(TAU * 1470 * t) * pluck(t, 260) + 0.8 * h * Math.exp(-t * 240)) },
  tear: { seconds: 0.4, gain: 0.42, wave: () => {
    const noise = hiss();
    let before = 0;
    return (t) => {
      const now = noise();
      const sharp = now - 0.8 * before;
      before = now;
      return sharp * (0.3 + 0.7 * Math.abs(Math.sin(TAU * (26 * t + 34 * t * t)))) * Math.sin(Math.PI * Math.min(1, t / 0.4)) ** 0.6;
    };
  } },
  // one long stroke at a pitch of 1, else a few words in a hurry
  pencil: { seconds: 0.72, gain: 0.5, wave: (pitch) => air((t) => 2600 + 900 * Math.sin(TAU * (pitch === 1 ? 1.1 : 7) * t), (t) => (pitch === 1 ? Math.sin(Math.PI * Math.min(1, t / 0.55)) ** 0.5 : Math.abs(Math.sin(TAU * 4.6 * t + 0.7 * Math.sin(9 * t))) ** 0.7) * Math.min(1, t / 0.02)) },
  keys: { seconds: 0.85, gain: 0.32, wave: () => knocks([0, 0.09, 0.15, 0.26, 0.33, 0.41, 0.52, 0.58, 0.69, 0.75], (t, h) => 0.6 * Math.sin(TAU * 1250 * t) * pluck(t, 300) + 0.6 * h * Math.exp(-t * 330)) },
  ...AUDIENCE, ...STINGS, ...MACHINES,
} satisfies Record<string, Shape>;

/** What `{sound: NAME}` may ask for. */
export const SOUND_NAMES = Object.keys(SOUNDS);

/** A file is heard for this many seconds if the script does not say how long. */
const MOST = 12;
/** How long a sound that the script asks for goes on. */
export const lengthOf = ({ name, seconds = MOST }: { name: string; seconds?: number }): number => (Object.hasOwn(SOUNDS, name) ? SOUNDS[name as "pop"].seconds : Math.min(seconds, probe(name)?.seconds ?? 0));

/** What each action on stage sounds like. */
const ACTIONS: Record<string, [name: Effect["name"], pitch?: number]> = {
  stamp: ["thud"], hop: ["boing"], shake: ["rattle"], swap: ["plip"], becomes: ["slide"], hide: ["puff"], show: ["pop", 520], say: ["pop", 330], count: ["ticks"], spin: ["slide"], grow: ["plip"], shrink: ["puff"],
  set: ["plip"], strike: ["slide"], clear: ["puff"], off: ["thud"], on: ["pop", 330], again: ["pop", 520],
  draw: ["pencil", 1], along: ["slide"], by: ["slide"], turn: ["slide"], level: ["slide"], color: ["plip"],
};
/** What is heard when a mark writes on the picture, stops it or shows it again. */
function heardOf(one: Direction, start: number): [t: number, name: Effect["name"], weight: number][] {
  const { verb, t, seconds, says, items, grade, overlay } = one;
  if (seconds === 0) return [];
  if (verb === "shake") return [[t, "thud", 4]];
  if (verb === "flash") return [[t, "camera", 4]];
  if (verb === "freeze") return [[t, "scratch", 4]];
  if (verb === "replay") return [[t - 0.3, "whoosh", 4], [t + rerun(one, start) - 0.3, "whoosh", 4]];
  if (verb === "split") return items.length ? [[t, "slide", 3]] : [];
  if (verb === "glamour") return grade === "own" ? [] : [[t, "chimes", 4]];
  if (verb === "overlay") return /^(?:cctv|vhs|nightvision)$/.test(overlay!.what) ? [[t, "static", 3]] : overlay!.what === "off" ? [] : [[t, "plip", 2]];
  if (verb === "name") return [[t, "slide", 2]];
  if (verb === "place") return [[t, "keys", 3]];
  if (verb === "message") return [[t, /^(?:me|i|you|us)$/i.test(says?.[0] ?? "") ? "whoosh" : "plip", 3]];
  if (verb === "score") return [[t, "plip", 2]];
  return verb === "timer" ? [[t + seconds!, "horn", 4], [t + seconds! - 3, "ticks", 3]] : [];
}

/** Things that arrive one after the other climb this scale, so a list sounds like it is getting somewhere. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];

/** Story or real thing. The map between the two belongs to what is real. */
const worldOf = ({ kind, opts }: Scene) => (kind === "map" ? "real" : /^(metaphor|real)$/.test(opts.world ?? "") ? opts.world : "");

/** Everything in a video that makes a sound. */
export function effectsOf(video: Video): Effect[] {
  const all: Effect[] = [];
  const add = (t: number, name: Effect["name"], pitch = 0, weight = 1) => all.push({ t, name, pitch, weight });
  // what the script asks for by name is heard in any case
  const asked = video.scenes.flatMap(({ sounds }) => sounds.filter(({ name }) => video.settings.laughs !== "off" || !Object.hasOwn(AUDIENCE, name)).map(({ name, seconds, db, t }): Effect => (Object.hasOwn(SOUNDS, name) ? { t, name: name as "pop", seconds, db, pitch: 520, weight: 9 } : { t, name: "file", path: name, seconds, db, pitch: 0, weight: 9 })));
  const before: Record<string, number> = {};
  for (const one of asked) if (Object.hasOwn(AUDIENCE, one.name)) one.pitch = before[one.name] = (before[one.name] ?? -1) + 1;
  const across = video.width > video.height;
  // a printer knocks at every row, however many there are
  const printed = video.settings.sounds === "off" ? [] : video.scenes.filter(({ kind }) => kind === "receipt").flatMap((scene) => {
    const knock = (t: number, pitch = 0): Effect => ({ t, name: "print", pitch, weight: 5 });
    const slips = slipsOf(scene);
    const lines = scene.items.filter(({ cue }) => Number.isFinite(cue) && (scene.index || cue > scene.start + 0.05)).map((item): Effect => (item.verb === "seal" ? { t: item.cue + 0.14, name: "thud", pitch: 0, weight: 5 } : knock(item.cue)));
    const counts = slips.filter(({ value, cue }) => value !== undefined && Number.isFinite(cue)).flatMap((slip) => {
      const [[from, seconds], rows] = [printing(slip), rowsOf(scene, slip)];
      return [...Array.from({ length: rows }, (_, i) => knock(from + (seconds * i) / rows, 1)), knock(slip.counted ?? slip.cue + 2)];
    });
    const torn = slips.slice(printers(scene, across)).filter(({ cue }) => Number.isFinite(cue)).map(({ cue }): Effect => ({ t: cue - 0.42, name: "tear", pitch: 0, weight: 5 }));
    return [...lines, ...counts, ...torn];
  });
  let world = "";
  for (const scene of video.settings.sounds === "on" ? video.scenes : []) {
    // the same sound at every change is soon a nuisance: it is for a new world (from the story to the real thing) and a new chapter
    const now = worldOf(scene) || world;
    const chapter = scene.kind === "title" && scene.index > 0 && scene.index < video.scenes.length - 1;
    const played = ({ whip: "whoosh", ripple: "harp", static: "static", star: "chimes" } as Record<string, Effect["name"]>)[scene.entry?.way ?? ""];
    if (played) add(scene.start, played, 0, 3);
    else if (/^(?:wipe|slide|clock)$/.test(scene.entry?.way ?? "")) add(scene.start + 0.05, "slide", 0, 2);
    else if (chapter || (world && now !== world)) add(scene.start - 0.16, "whoosh", 0, 0);
    for (const one of scene.directions) for (const [t, name, weight] of heardOf(one, scene.start)) if (t < scene.end) add(t, name, 0, weight);
    world = now;
    // what is there from the beginning comes with the scene
    const late = scene.items.filter((item) => Number.isFinite(item.cue) && item.cue > scene.start + 0.5).sort((a, b) => a.cue - b.cue);
    late.forEach((item, i) => {
      const pitch = 440 * 2 ** (SCALE[Math.min(i, SCALE.length - 1)] / 12);
      if (scene.kind === "terminal") add(item.cue, "keys");
      else if (scene.kind === "photos") scene.opts.style === "prints" && add(item.cue, "slide");
      else if (item.copy) add(item.cue, "slide", 0, 2);
      else if (item.kept) {
        if (item.verb === "keep") add(leaves(item) + 0.1, "slide", 0, 2);
        else add(item.cue + 0.45, "right", 0, 3);
      } else if (scene.kind === "shot" || scene.clip?.sound === "off") add(item.cue + 0.35, item.verb === "click" ? "click" : "pop", 520, item.verb === "click" ? 2 : 1);
      else if (scene.kind === "recap") add(item.cue + 0.15, "bell", pitch * 2);
      else if (/^(?:race|question|receipt)$/.test(scene.kind)) return;
      else if (scene.change) add(item.cue + 0.3, "plip", 0, 1);
      else if (item.clue) {
        const { from, lost, come } = item.clue;
        if (from !== undefined) add(item.cue, "slide", 0, 2);
        add(come, lost ? "puff" : "plip", 0, 2);
      }
      else if (scene.kind !== "code" && !scene.clip) add(item.cue, "pop", item.from ? pitch / 1.5 : pitch);
    });
    // a race can be followed with closed eyes
    if (scene.kind === "race") for (const { t, followed, last } of finishes(scene)) if (followed || last) add(t, followed ? "bell" : "plip", 660, followed ? 2 : 1);
    if (scene.kind === "question" && scene.answer) {
      if (thinkOf(scene) >= 1) add(scene.answer - thinkOf(scene), "ticks", 0, 2);
      add(scene.answer, "right", 0, 3);
    }
    if (scene.edit) {
      const { t, read, old, now } = scene.edit;
      const pace = Math.min(1, (read - t) / WORKS);
      if (old) add(t, "pencil", 1, 3);
      if (now) add(t + (old ? 0.95 : 0.35) * pace, "pencil", 0, 3);
    }
    if (scene.change) for (const t of [scene.change.t, ...moversOf(scene).map(({ move }) => move!.t)]) add(t, "slide", 0, 3);
    if (scene.choice) {
      for (const { t } of scene.choice.views) add(t, "slide", 0, 3);
      if (scene.choice.winners.length === 1) add(scene.choice.picked, "right", 0, 3);
    }
    if (scene.know) for (const t of [scene.know.replay, scene.know.cover, scene.know.open]) if (Number.isFinite(t)) add(t, "whoosh", 0, 3);
    // a screen has its clicks
    if (!/^(?:shot|clip)$/.test(scene.kind)) for (const { t, how } of scene.camera) if (t >= scene.start && how !== "cut") add(t, how === "whip" ? "whoosh" : "slide", 0, how === "whip" ? 3 : 2);
    // what happens only now and then is heard each time
    for (const { rate, cue } of scene.items) if (rate && !rate.places && rate.per < 4) for (let k = Math.ceil((cue + 0.3) * rate.per); k / rate.per < scene.end - 0.1; k++) all.push({ t: k / rate.per, name: "plip", pitch: 0, weight: 0, db: -7 });
    for (const item of scene.items) for (const { verb, arg, t } of item.acts) if (t >= scene.start) {
      if (verb === "to") add(t, scene.kind === "stage" && !item.on && walks(item.icon) ? "steps" : "slide", 0, 2);
      else if (ACTIONS[verb] && !(verb === "show" && arg)) add(t + (verb === "stamp" ? 0.16 : 0), ACTIONS[verb][0], ACTIONS[verb][1], verb === "stamp" ? 3 : 2);
    }
  }
  // two at once are noise: the weightier one stays
  const kept = [...asked, ...printed];
  for (const effect of all.sort((a, b) => b.weight - a.weight || a.t - b.t)) if (effect.t >= 0 && !kept.some((other) => Math.abs(other.t - effect.t) < 0.14)) kept.push(effect);
  return kept.sort((a, b) => a.t - b.t);
}

/** The `loudness` of a narrator: local-tts brings every voice to -16 LUFS, which is 0.23 to 0.29. Sounds go by this and not by
 *  what is said in the film, where perhaps nobody speaks, or only now and then. */
const VOICE = 0.26;

/** How loud something is, pauses left out: the level that nine tenths of its moments stay below. */
function loudness({ rate, samples }: Sound): number {
  const size = Math.round(rate * 0.05);
  const levels: number[] = [];
  for (let i = 0; i + size <= samples.length; i += size) levels.push(Math.sqrt(samples.subarray(i, i + size).reduce((sum, x) => sum + x * x, 0) / size));
  levels.sort((a, b) => a - b);
  return levels[Math.floor(levels.length * 0.9)] || 0.1;
}

/** Weighed as ears do it (ITU-R BS.1770), so that a whistle is not three times as shrill as the voice: high tones count
 *  for more than their numbers, a rumble for less. */
function weighed({ rate, samples }: Sound): Sound {
  const pass = (input: Float32Array, hertz: number, q: number, shape: (k: number, q: number) => number[]) => {
    const k = Math.tan((Math.PI * hertz) / rate);
    const [whole, b0, b1, b2] = [1 + k / q + k * k, ...shape(k, q)];
    const [a1, a2] = [(2 * (k * k - 1)) / whole, (1 - k / q + k * k) / whole];
    let [x1, x2, y1, y2] = [0, 0, 0, 0];
    return input.map((x) => {
      const y = (b0 * x + b1 * x1 + b2 * x2) / whole - a1 * y1 - a2 * y2;
      [x2, x1, y2, y1] = [x1, x, y1, y];
      return y;
    });
  };
  const [high, middle] = [1.5849, 1.2588];
  const shelf = pass(samples, 1681.97, 0.70718, (k, q) => [high + (middle * k) / q + k * k, 2 * (k * k - high), high - (middle * k) / q + k * k]);
  return { rate, samples: pass(shelf, 38.135, 0.50033, () => [1, -2, 1]) };
}

/** The sound with the effects laid under it. */
export function mix(sound: Sound, effects: Effect[]): Sound {
  const { rate } = sound;
  const samples = Float32Array.from(sound.samples);
  for (const { t, name, pitch, path, db = 0, seconds: most = MOST } of effects) {
    const louder = 10 ** (db / 20);
    if (name === "file") {
      const own = decode(path!, rate, most);
      // a voice has pauses between its syllables, so a steady tone would be louder at the same level
      const gain = louder * Math.min(8, (0.75 * VOICE) / loudness(weighed({ rate, samples: own })));
      const from = Math.round(t * rate);
      // what is cut off fades: soon where the script says when, slowly where the film ends
      const over = own.length > samples.length - from;
      const [count, fade] = [Math.min(own.length, samples.length - from), over ? rate * 1.2 : own.length < most * rate - 1 ? 0 : rate * 0.25];
      for (let i = 0; i < count; i++) samples[from + i] += own[i] * gain * (fade ? Math.min(1, (count - i) / Math.min(fade, count / 3)) : 1);
      continue;
    }
    const { seconds, gain, wave }: Shape = SOUNDS[name];
    const [at, from, count] = [wave(pitch), Math.round(t * rate), Math.round(seconds * rate)];
    // the last tenth fades, so that nothing breaks off
    for (let i = 0; i < count && from + i < samples.length; i++) samples[from + i] += at(i / rate, rate) * gain * louder * VOICE * Math.min(1, ((count - i) / count) * 10);
  }
  return { rate, samples };
}
