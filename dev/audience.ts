// Makes narrated-video/sounds/audience.mp3 anew: the people who laugh, clap and gasp in a film. They were really there, and whoever recorded
// them has given the recordings away (CC0). Prints where each take is in that file, for narrated-video/scripts/lib/studio.ts.
//
//   node dev/audience.ts FOLDER     keeps in FOLDER what it fetches
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { readWav, writeWav } from "../narrated-video/scripts/lib/audio.ts";
import { run } from "../narrated-video/scripts/lib/ffmpeg.ts";

/** Sounds that film studios in Hollywood have collected, given away by the film school of the University of Southern California. */
const studio = (item: string, name: string) => `https://archive.org/download/${item}/${name.split("/").map(encodeURIComponent).join("/")}.mp3`;
const RECORDINGS = {
  hall: "https://upload.wikimedia.org/wikipedia/commons/6/6d/277021_sandermotions_applause-2.wav",
  theater: studio("GOLD_TAPE_28_29_30_Crowds", "G29-40-Theater Audience Laughing"),
  theater2: studio("GOLD_TAPE_28_29_30_Crowds", "G29-41-Theater Laughter"),
  few: studio("Red_Library_Crowds_Indoor_2", "R15-84-Intimate Group Laughing"),
  boos: studio("Red_Library_Crowds_Indoor_2", "R07-20-Chorus of Boos"),
  gasps: studio("Red_Library_Crowds_Indoor_2", "R27-20-Small Crowd Gasps"),
  show: studio("SSE_Library_CROWDS", "REACTION/CRWDReac_Crowd reactions; oohs; ahh; cheering; laughing;_CS_USC"),
};

/** A stretch of a recording: from which second, how loud, how fast at its beginning, in the middle and at its end, and by how many decibels it
 *  is duller. */
interface Layer { of: keyof typeof RECORDINGS; from: number; loud?: number; speed?: [number, number, number]; dull?: number }
/** What is heard, for how many seconds, how many of them it takes to die away, and what it is made of. Each begins where the people do. */
type Take = [name: string, seconds: number, fade: number, ...Layer[]];
const TAKES: Take[] = [
  ["laugh", 2.7, 0.8, { of: "theater", from: 17.38 }],
  ["laugh", 2.4, 0.7, { of: "theater2", from: 27.95 }],
  ["laugh", 2.7, 0.8, { of: "theater", from: 51.35 }],
  ["chuckle", 1.65, 0.2, { of: "few", from: 1.86 }],
  ["chuckle", 1.6, 0.6, { of: "few", from: 3.86 }],
  ["applause", 4.2, 1.6, { of: "hall", from: 0.5 }],
  ["cheer", 4, 1.4, { of: "show", from: 13.6 }, { of: "hall", from: 0.5, loud: 0.6 }],
  // nobody has recorded an aww: this crowd is delighted, and here its voices sink
  ["aww", 1.9, 0.7, { of: "show", from: 61.2, speed: [0.9, 0.88, 0.66] }],
  // a mouth that says ooh is nearly closed
  ["ooh", 2, 0.6, { of: "show", from: 60.9, dull: 8 }],
  ["boo", 2, 0.6, { of: "boos", from: 0.48 }],
  ["gasp", 1.1, 0.35, { of: "gasps", from: 37.48 }],
];
/** Seconds of silence between two of them, at least. */
const APART = 0.2;
const RATE = 48_000;

const folder = resolve(process.argv[2] ?? "");
if (!process.argv[2]) throw new Error("node dev/audience.ts FOLDER");
mkdirSync(folder, { recursive: true });

/** Fetched once, in one channel, without the rumble. What was filmed for television also has its whistle, above all that a voice has. */
async function recording({ of, dull = 0 }: Layer): Promise<Float32Array> {
  const [from, wav] = [join(folder, `${of}.source`), join(folder, `${of}-${dull}.wav`)];
  if (!existsSync(from)) {
    const answer = await fetch(RECORDINGS[of], { headers: { "user-agent": "narrated-video" } });
    if (!answer.ok) throw new Error(`${RECORDINGS[of]} says HTTP ${answer.status}`);
    writeFileSync(from, Buffer.from(await answer.arrayBuffer()));
  }
  const clean = ["highpass=f=90", "highpass=f=90", ...(of === "hall" ? [] : ["lowpass=f=8500", "lowpass=f=8500"]), ...(dull ? [`treble=g=${-dull}:f=1300:t=o:w=1.5`] : [])];
  await run(["-i", from, "-af", clean.join(","), "-ac", "1", "-ar", String(RATE), wav]);
  return readWav(wav).samples;
}
const loudest = (samples: Float32Array) => {
  const size = RATE * 0.05;
  let most = 1e-6;
  for (let at = 0; at + size <= samples.length; at += size / 2) most = Math.max(most, Math.sqrt(samples.subarray(at, at + size).reduce((sum, x) => sum + x * x, 0) / size));
  return most;
};
/** One stretch, as long as it is wanted and as loud as every other. */
function cut(samples: Float32Array, seconds: number, { from, loud = 1, speed: [first, middle, last] = [1, 1, 1] }: Layer): Float32Array {
  const out = new Float32Array(Math.round(seconds * RATE));
  let place = from * RATE;
  for (let i = 0; i < out.length; i++) {
    const [whole, part, half] = [Math.floor(place), place % 1, (2 * i) / out.length];
    out[i] = (samples[whole] ?? 0) * (1 - part) + (samples[whole + 1] ?? 0) * part;
    place += half < 1 ? first + (middle - first) * half : middle + (last - middle) * (half - 1);
  }
  const most = loudest(out);
  return out.map((x) => (x / most) * loud);
}

const all: Float32Array[] = [];
const places: Record<string, string[]> = {};
let at = 0;
for (const [name, seconds, fade, ...layers] of TAKES) {
  const sum = (await Promise.all(layers.map(async (layer) => cut(await recording(layer), seconds, layer)))).reduce((a, b) => a.map((x, i) => x + b[i]));
  const swell = sum.map((x, i) => x * Math.min(1, i / RATE / 0.012) * (0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, (sum.length - i) / RATE / fade))));
  const most = loudest(swell);
  // a single clap may stand out, but not by much
  const next = Math.ceil((at + seconds + APART) * 4) / 4;
  const slot = new Float32Array((next - at) * RATE);
  slot.set(swell.map((x) => 0.2 * 3 * Math.tanh(x / most / 3)));
  all.push(slot);
  (places[name] ??= []).push(`[${at}, ${seconds}]`);
  at = next;
}
const [wav, out] = [join(folder, "audience.wav"), resolve(import.meta.dirname, "../narrated-video/sounds/audience.mp3")];
writeWav(wav, { rate: RATE, samples: Float32Array.from(all.flatMap((slot) => [...slot])) });
mkdirSync(dirname(out), { recursive: true });
await run(["-i", wav, "-map_metadata", "-1", "-fflags", "+bitexact", "-ac", "1", "-ar", "32000", "-c:a", "libmp3lame", "-q:a", "6", out]);
for (const [name, takes] of Object.entries(places)) console.log(`${name}: ${takes.join(", ")}`);
