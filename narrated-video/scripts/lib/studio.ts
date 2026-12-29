// What a television studio plays in: an audience that laughs, claps and holds its breath, and short pieces of music for a turn of the story.
// The people are real: a computed laugh sounds like nobody, and computed applause like fireworks. All of them fit into one small file, from
// recordings that were given away. The music is computed, like every other sound.
import { join } from "node:path";
import { decode } from "./clips.ts";

export type Wave = (t: number, rate: number) => number;
export interface Shape { seconds: number; /** Against the loudness of the voice. */ gain: number; wave: (pitch: number) => Wave; /** How long whoever speaks waits for it. */ wait?: number }

const TAU = 2 * Math.PI;
/** The same people every time, or a second build would differ from the first. */
function chances(seed: number): (from?: number, to?: number) => number {
  let state = seed;
  return (from = 0, to = 1) => from + ((state = (state * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * (to - from);
}
type Paint = (out: Float32Array, rate: number) => void;
/** How loud the loudest moment is that lasts for so many seconds. */
function loudest(samples: Float32Array, rate: number, long: number): number {
  const size = Math.round(rate * long);
  let most = 1e-6;
  for (let from = 0; from + size <= samples.length; from += size / 2) most = Math.max(most, Math.sqrt(samples.subarray(from, from + size).reduce((sum, x) => sum + x * x, 0) / size));
  return most;
}
/** Computed as a whole when it is first heard, and then as loud as its `gain` says, whoever happens to laugh at the same time. */
const made = (paint: Paint, seconds: number, long = 0.05): Wave => {
  let [all, at]: [Float32Array | undefined, number] = [undefined, 0];
  return (t, rate) => {
    if (!all) {
      paint((all = new Float32Array(Math.ceil(seconds * rate) + 1)), (at = rate));
      const most = loudest(all, rate, long);
      // a single clap or string may stand out, but not by much
      all.forEach((x, i, all) => (all[i] = 3 * Math.tanh(x / most / 3)));
    }
    return all[Math.round(t * at)] ?? 0;
  };
};

/** A tone that rings at some hertz, however it is struck. */
function ringing(hertz: number, wide: number, rate: number): (x: number) => number {
  const r = Math.exp((-Math.PI * wide) / rate);
  const [a, b] = [2 * r * Math.cos((TAU * hertz) / rate), -r * r];
  let [one, two] = [0, 0];
  return (x) => {
    const y = x * (1 - r) + a * one + b * two;
    [two, one] = [one, y];
    return y;
  };
}
/** Walls: what was heard is heard again, softer and duller each time. */
function room(out: Float32Array, rate: number, wet = 0.32, long = 0.74): void {
  const lines = [0.0297, 0.0371, 0.0411, 0.0533].map((s) => ({ data: new Float32Array(Math.round(s * rate)), i: 0, dull: 0 }));
  for (let n = 0; n < out.length; n++) {
    let echo = 0;
    for (const line of lines) {
      const old = line.data[line.i];
      line.dull += 0.42 * (old - line.dull);
      line.data[line.i] = out[n] + line.dull * long;
      line.i = (line.i + 1) % line.data.length;
      echo += old;
    }
    out[n] = out[n] * (1 - wet) + (echo / lines.length) * wet * 1.6;
  }
}

// ---- music

const NOTES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** "F#3" in hertz. */
const hertz = (note: string): number => {
  const [, name, sign, octave] = /^([A-G])([#b]?)(\d)$/.exec(note)!;
  return 440 * 2 ** ((NOTES[name] + (sign === "#" ? 1 : sign ? -1 : 0) + 12 * (Number(octave) - 4) - 9) / 12);
};
type Player = (out: Float32Array, rate: number, at: number, long: number, f: number, loud: number) => void;
/** An instrument whose overtones each have their own loudness over time. */
const pipes = (tones: number, loud: (n: number, t: number, long: number) => number, bend = (_t: number, _long: number) => 1): Player => (out, rate, at, long, f, share) => {
  const phases = new Float64Array(tones + 1);
  const from = Math.round(at * rate);
  for (let i = 0; i < long * rate && from + i < out.length; i++) {
    const t = i / rate;
    const step = (TAU * f * bend(t, long)) / rate;
    let sum = 0;
    for (let n = 1; n <= tones && f * n < rate / 2.3; n++) sum += Math.sin((phases[n] += step * n)) * loud(n, t, long);
    out[from + i] += sum * share;
  }
};
const swell = (t: number, long: number, soon: number, late: number) => Math.min(1, t / soon) * Math.min(1, Math.max(0, long - t) / late);
/** Bright only when it is loud, as whatever is blown. */
const brass = pipes(11, (n, t, long) => (swell(t, long, 0.028, 0.07) * Math.exp(-(n - 1) * (0.34 + 0.5 * Math.exp(-t * 26)))) / 2.2, (t) => 1 + 0.004 * Math.sin(TAU * 5.4 * t) * Math.min(1, t * 2));
const trombone = pipes(12, (n, t, long) => {
  // the hand before the bell opens and closes: wah
  const open = 0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, (t / Math.min(long, 0.5)) * 0.8)) ** 2;
  return (swell(t, long, 0.05, 0.12) * Math.exp(-Math.abs(n * 0.5 - 2.2 * open) * 0.9)) / 1.5;
}, (t, long) => 1 + (long > 0.6 ? 0.022 * Math.sin(TAU * 5.2 * t) * Math.min(1, t * 1.6) : 0) - 0.03 * Math.max(0, 1 - t / 0.07));
/** Bows that do not quite agree with each other. */
const strings = (shiver = 0): Player => (out, rate, at, long, f, share) => {
  for (const [i, off] of [-0.0042, 0.0011, 0.005].entries()) pipes(9, (n, t, long) => (swell(t, long, 0.07, 0.16) * (1 - shiver * (0.5 + 0.5 * Math.sin(TAU * (12 + i) * t)))) / n ** 1.25 / 3)(out, rate, at + i * 0.008, long, f * (1 + off), share);
};
const organ = pipes(8, (n, t, long) => ([0, 1, 0.8, 0.55, 0.5, 0, 0.3, 0, 0.32][n] * swell(t, long, 0.012, 0.09)) / 2.4, (t) => 1 + 0.009 * Math.sin(TAU * 6.4 * t));
const bells = (fade: number): Player => pipes(6, (n, t) => ([0, 1, 0, 0, 0.32, 0, 0.12][n] * Math.min(1, t / 0.002) * Math.exp(-t * fade * (1 + n * 0.35))) / 1.3);
/** A string that is plucked: a burst of noise that runs round and gets duller. */
const plucked = (fade: number, dull: number): Player => (out, rate, at, long, f, share) => {
  const chance = chances(Math.round(f * 97));
  const line = Float32Array.from({ length: Math.max(2, Math.round(rate / f)) }, () => chance(-1, 1));
  for (let k = 0; k < 2; k++) for (let i = 1; i < line.length; i++) line[i] = line[i] * (1 - dull) + line[i - 1] * dull;
  const from = Math.round(at * rate);
  for (let i = 0; i < long * rate && from + i < out.length; i++) {
    const [a, b] = [i % line.length, (i + 1) % line.length];
    out[from + i] += line[a] * share * Math.min(1, (long * rate - i) / (0.03 * rate));
    line[a] = ((line[a] + line[b]) / 2) * (1 - fade / f);
  }
};
const [short, harp, bass] = [plucked(12, 0.35), plucked(1.2, 0.3), plucked(1.6, 0.5)];
const kettle: Player = (out, rate, at, long, f, share) => {
  const chance = chances(7);
  const from = Math.round(at * rate);
  for (let i = 0; i < long * rate && from + i < out.length; i++) {
    const t = i / rate;
    out[from + i] += share * (Math.sin(TAU * (f * t + 1.4 * (1 - Math.exp(-t * 28)))) * Math.exp(-t * 4.2) + 0.5 * Math.sin(TAU * f * 1.5 * t) * Math.exp(-t * 7) + 0.25 * chance(-1, 1) * Math.exp(-t * 90));
  }
};
/** Lines such as "0 0.3 E3 G3 Bb3": from when, how long, and what. */
type Part = [player: Player, loud: number, lines: string];
const score = (parts: Part[], hall = 0.26, long = 0.8): Paint => (out, rate) => {
  for (const [player, loud, lines] of parts) for (const line of lines.split("|")) {
    const [at, seconds, ...notes] = line.trim().split(/\s+/);
    for (const note of notes) player(out, rate, Number(at), Number(seconds), hertz(note), loud / Math.sqrt(notes.length));
  }
  if (hall) room(out, rate, hall, long);
};
/** One note after another, `gap` seconds apart. */
const run = (from: number, gap: number, long: number, notes: string): string => notes.split(" ").map((note, i) => `${(from + i * gap).toFixed(3)} ${long} ${note}`).join("|");

const shape = (seconds: number, gain: number, wait: number, paint: Paint): Shape => ({ seconds, gain, wait, wave: () => made(paint, seconds) });

/** Everybody who can be heard, one after the other. `node dev/audience.ts` makes this file and says where each of them is. */
const PEOPLE = join(import.meta.dirname, "../../sounds/audience.mp3");
const decoded = new Map<number, Float32Array>();
const hall = (rate: number) => decoded.get(rate) ?? decoded.set(rate, decode(PEOPLE, rate, 60)).get(rate)!;
/** Each time they are asked they do it in another way, as long as there is one. All are equally loud to an ear, which listens for longer than a clap. */
const people = (gain: number, wait: number, ...takes: [from: number, seconds: number][]): Shape => {
  const all = takes.map(([from, seconds]) => made((out, rate) => out.set(hall(rate).subarray(Math.round(from * rate), Math.round((from + seconds) * rate))), seconds, 0.4));
  return { seconds: Math.max(...takes.map(([, seconds]) => seconds)), gain, wait, wave: (nth) => all[nth % all.length] };
};
export const AUDIENCE = {
  laugh: people(0.54, 1.5, [0, 2.7], [3, 2.4], [5.75, 2.7]),
  chuckle: people(0.35, 0.8, [8.75, 1.65], [10.75, 1.6]),
  applause: people(0.47, 1.9, [12.75, 4.2]),
  cheer: people(0.53, 1.9, [17.25, 4]),
  aww: people(0.46, 1.2, [21.5, 1.9]),
  ooh: people(0.5, 1.2, [23.75, 2]),
  boo: people(0.48, 1.2, [26, 2]),
  gasp: people(0.45, 0.7, [28.25, 1.1]),
  crickets: shape(2.6, 0.24, 2.1, (out, rate) => {
    for (const [f, at, gap] of [[4300, 0.1, 0.62], [4720, 0.34, 0.81]]) for (let i = 0; i < out.length; i++) {
      const t = i / rate - at;
      const call = ((t % gap) + gap) % gap;
      if (t > 0 && call < 0.27) out[i] += Math.sin(TAU * f * t) * Math.max(0, Math.sin(TAU * 26 * call)) ** 1.5 * Math.sin((Math.PI * call) / 0.27) * 0.5;
    }
    room(out, rate, 0.2);
  }),
} satisfies Record<string, Shape>;

/** Short pieces of music, by what has just happened. */
export const STINGS = {
  doom: shape(2.7, 0.62, 2.1, score([[brass, 0.9, "0 0.24 E3 G3 Bb3|0.34 0.24 E3 G3 Bb3|0.72 1.7 C#2 G2 Bb2 E3"], [strings(0.5), 0.9, "0 0.24 E4 Bb4|0.34 0.24 E4 Bb4|0.72 1.75 C#4 G4 Bb4"], [kettle, 1.1, "0 0.4 E2|0.34 0.4 E2|0.72 1.6 C#2"]])),
  suspense: shape(3, 0.5, 2.3, score([[strings(0.85), 0.8, "0 2.9 A5 Bb5"], [strings(), 0.9, "0 2.9 D2 A2"], [kettle, 0.9, "0.15 0.5 D2|0.42 0.5 D2|1.35 0.5 D2|1.62 0.5 D2"]])),
  comedy: shape(1.5, 0.5, 1.3, score([[short, 1.3, "0 0.3 C4 E4|0.16 0.3 G4|0.32 0.3 Eb4|0.48 0.3 G4|0.8 0.35 B3 F4|1.05 0.4 C4 E4 C5"], [bass, 0.9, "0 0.3 C3|0.32 0.3 G2|0.8 0.25 G2|1.05 0.4 C3"]], 0.16)),
  fail: shape(2.4, 0.52, 2, score([[trombone, 1, "0 0.34 Bb3|0.4 0.34 A3|0.8 0.34 Ab3|1.2 1.1 G3"]], 0.2)),
  win: shape(1.9, 0.55, 1.6, score([[brass, 0.8, "0 0.13 G4|0.15 0.13 C5|0.3 0.13 E5|0.45 0.28 G5 E5|0.78 0.13 E5 C5|0.93 0.9 G5 E5 C5"], [brass, 0.6, "0.45 0.28 C4 G3|0.93 0.9 C4 G3 C3"], [kettle, 0.8, "0.45 0.4 C3|0.93 0.8 C3"]])),
  news: shape(2.6, 0.58, 2.1, score([[strings(), 0.8, `${run(0, 0.107, 0.1, "D4 D4 D4 F4 D4 D4 G4 D4 D4 D4 A4 D4 G4 D4 F4 D4")}|1.72 0.8 D4 A4 D5`], [brass, 0.9, "0 0.2 D3 A3 D4|0.856 0.2 Bb2 F3 Bb3|1.284 0.2 C3 G3 C4|1.72 0.75 D3 A3 D4 F#4"], [kettle, 1, "0 0.4 D2|0.856 0.4 D2|1.284 0.3 D2|1.498 0.3 D2|1.72 0.8 D2"]])),
  scene: shape(2, 0.6, 1.7, score([[bass, 1.5, "0 0.2 E2|0.2 0.1 E3|0.36 0.18 G2|0.56 0.18 A2|0.78 0.1 A3|0.94 0.16 B2|1.12 0.12 D3|1.3 0.55 E2 E3"], [short, 0.5, "0.2 0.06 E5|0.78 0.06 A5|1.12 0.06 D5"]], 0.1)),
  soap: shape(2.3, 0.6, 1.8, score([[organ, 0.8, "0 0.16 F#3 A3 C4 Eb4|0.24 1.95 G#3 B3 D4 F4 G#4"], [kettle, 0.8, "0.24 0.9 G#2"]], 0.34)),
  mystery: shape(2.4, 0.45, 1.8, score([[bells(2.2), 0.9, run(0, 0.2, 1.4, "E5 C5 G#4 E4 C#4")], [strings(), 0.5, "0.8 1.5 C#3 G#3"]], 0.36)),
  harp: shape(1.9, 0.4, 1.4, score([[harp, 1, `${run(0, 0.05, 0.9, "C4 D4 E4 F#4 G#4 A#4 C5 D5 E5 F#5 G#5 A#5")}|${run(0.64, 0.055, 0.8, "C6 A#5 G#5 F#5 E5 D5 C5 A#4 G#4 F#4 E4 D4")}`]], 0.34)),
  chimes: shape(1.9, 0.34, 1.2, score([[bells(5), 0.7, run(0, 0.055, 1, "C6 E6 G6 A6 C7 E7 G7 A7 B7 G7 E7 C7 D7 G7 B7")]], 0.36)),
} satisfies Record<string, Shape>;

/** For what is presented. It belongs to no layer: whoever switches the music off still hears it. */
export const TADA = shape(1.5, 0.5, 0, score([[brass, 0.9, "0 0.13 G4 B4 D5|0.17 1.25 C4 G4 C5 E5"], [kettle, 0.8, "0.17 0.9 C3"]], 0.24));

const noise = (seed: number) => {
  const chance = chances(seed);
  return () => chance(-1, 1);
};
/** What is done to records, tapes and screens. */
export const MACHINES = {
  // a needle that is pulled across a record
  scratch: shape(0.55, 0.5, 0.5, (out, rate) => {
    const [hiss, low] = [noise(3), ringing(900, 700, rate)];
    let phase = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / rate;
      const pull = t < 0.2 ? Math.sin((Math.PI * t) / 0.2) : t < 0.5 ? -0.8 * Math.sin((Math.PI * (t - 0.2)) / 0.3) : 0;
      phase += (TAU * (240 + 1500 * Math.abs(pull))) / rate;
      out[i] = (low(hiss()) * 3 + 0.35 * Math.sign(Math.sin(phase))) * Math.abs(pull) ** 0.7;
    }
  }),
  static: shape(0.34, 0.36, 0.3, (out, rate) => {
    const [hiss, high] = [noise(5), ringing(3200, 3800, rate)];
    for (let i = 0; i < out.length; i++) out[i] = (high(hiss()) * 1.4 + 0.12 * Math.sign(Math.sin(TAU * 120 * (i / rate)))) * Math.min(1, i / (rate * 0.004), (out.length - i) / (rate * 0.03));
  }),
} satisfies Record<string, Shape>;
