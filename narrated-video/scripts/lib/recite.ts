// Reads texts of a page out loud, with the voice of a film and in the way its narration is made: each paragraph is spoken once and kept, so
// that an edit costs one paragraph. All of it goes into one MP3, of which every part of the page plays its own stretch.
import { basename, dirname, join } from "node:path";
import { mkdirSync } from "node:fs";
import { type Sound, writeWav } from "./audio.ts";
import { run } from "./ffmpeg.ts";
import { MADE } from "./keep.ts";
import type { Log } from "./log.ts";
import { writeWhole } from "./paths.ts";
import { newScene } from "./sections.ts";
import type { Video } from "./types.ts";
import { assemble, speak } from "./voice.ts";

/** Texts that belong together, and the film whose voice reads them. */
export interface Reading { video: Video; texts: string[] }
/** Where that is in the recording, and when its words are spoken, text by text. */
export interface Recital { from: number; to: number; words: { w: string; s: number }[][] }

/** Seconds of silence between two parts, so that none runs into the next. */
const APART = 1;

export async function recite(readings: Reading[], out: string, log: Log): Promise<Recital[]> {
  const found: Recital[] = [];
  const sounds: { sound: Sound; at: number }[] = [];
  const files: string[] = [];
  let at = 0;
  log.begin(out);
  try {
    for (const [video, own] of Map.groupBy(readings, ({ video }) => video)) {
      const texts = own.flatMap(({ texts }) => texts);
      const alone: Video = { ...video, marks: [], scenes: texts.map((text, i) => ({ ...newScene(i, 1, "page"), prose: [text], who: [""] })) };
      await log.step("voice of the page", async () => (await speak(alone, log)).listen());
      const { track, sound, files: spoken } = assemble(alone, log, true);
      files.push(...spoken);
      let n = 0;
      let start = 0;
      for (const { texts } of own) {
        // each part is cut out in the middle of the silence around it
        const [first, last] = [track.cues[`s${n}`], track.cues[`e${n + texts.length - 1}`]];
        const words = texts.map((_, i) => track.words.slice(track.cues[`s${n + i}`].word, track.cues[`e${n + i}`].word + 1));
        n += texts.length;
        const next = track.cues[`s${n}`]?.t ?? track.duration;
        const end = Math.min(track.duration, last.t + Math.max(0.1, (next - last.t) / 2));
        const { rate, samples } = sound!;
        sounds.push({ sound: { rate, samples: samples.subarray(Math.round(start * rate), Math.round(end * rate)) }, at });
        found.push({ from: at + Math.max(0, first.t - start - 0.1), to: at + end - start, words: words.map((some) => some.map(({ w, s }) => ({ w, s: at + s - start }))) });
        at += end - start + APART;
        start = end;
      }
    }
    const rate = sounds[0]?.sound.rate ?? 24_000;
    const all = new Float32Array(Math.ceil(at * rate));
    for (const { sound, at } of sounds) all.set(sound.samples.subarray(0, all.length - Math.round(at * rate)), Math.round(at * rate));
    const wav = log.work("page.wav");
    writeWav(wav, { rate, samples: all });
    mkdirSync(dirname(out), { recursive: true });
    // the same number of bits for every second: a player then finds any place in it
    await run(["-i", wav, "-ac", "1", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "64k", "-metadata", `comment=${MADE}`, "-y", out]);
    writeWhole(join(log.dir, "page.json"), JSON.stringify({ files: files.map((path) => basename(path)) }));
  } finally {
    log.end();
  }
  return found;
}
