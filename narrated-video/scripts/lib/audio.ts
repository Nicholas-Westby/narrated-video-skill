// The few things a narration needs: read it, add silence where the picture asks for it, write it back.
import { readFileSync } from "node:fs";
import type { Cut } from "./timeline.ts";
import { UserError, writeWhole } from "./paths.ts";

export interface Sound { rate: number; samples: Float32Array }

export function readWav(path: string): Sound {
  const b = readFileSync(path);
  if (b.toString("latin1", 0, 4) !== "RIFF") throw new UserError(`${path} is not a WAV file`);
  let [format, channels, rate, bytes] = [1, 1, 24_000, 2];
  for (let p = 12; p + 8 <= b.length; ) {
    const size = b.readUInt32LE(p + 4);
    const id = b.toString("latin1", p, p + 4);
    if (id === "fmt ") {
      [format, channels, rate, bytes] = [b.readUInt16LE(p + 8), b.readUInt16LE(p + 10), b.readUInt32LE(p + 12), b.readUInt16LE(p + 22) / 8];
      if (format === 0xfffe) format = b.readUInt16LE(p + 32);
    } else if (id === "data") {
      const samples = new Float32Array(Math.floor(Math.min(size, b.length - p - 8) / (bytes * channels)));
      const read = format === 3 ? (o: number) => b.readFloatLE(o) : (o: number) => b.readIntLE(o, bytes) / 2 ** (8 * bytes - 1);
      for (let i = 0; i < samples.length; i++) for (let c = 0; c < channels; c++) samples[i] += read(p + 8 + (i * channels + c) * bytes) / channels;
      return { rate, samples };
    }
    p += 8 + size + (size % 2);
  }
  throw new UserError(`${path} has no sound in it`);
}

export function writeWav(path: string, { rate, samples }: Sound): void {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write("RIFF", 0, "latin1");
  b.writeUInt32LE(b.length - 8, 4);
  b.write("WAVEfmt ", 8, "latin1");
  b.writeUInt32LE(16, 16);
  [1, 1].forEach((n, i) => b.writeUInt16LE(n, 20 + i * 2));
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  [2, 16].forEach((n, i) => b.writeUInt16LE(n, 32 + i * 2));
  b.write("data", 36, "latin1");
  b.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((x, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x)) * 32767), 44 + i * 2));
  writeWhole(path, b);
}

/** The quietest moment between two times. */
export function quietest({ rate, samples }: Sound, from: number, to: number): number {
  const size = Math.max(1, Math.round(rate * 0.01));
  let [best, least] = [Math.round(((from + to) / 2) * rate), Infinity];
  for (let i = Math.max(0, Math.round(from * rate)); i + size <= Math.min(samples.length, to * rate); i += Math.ceil(size / 4)) {
    const energy = samples.subarray(i, i + size).reduce((sum, x) => sum + x * x, 0);
    if (energy < least) [best, least] = [i + (size >> 1), energy];
  }
  return best / rate;
}

/** When somebody has said what begins at `from`, which was thought to end at `about`, before somebody begins again at `next`. It is measured against
 *  the loudest moment of this stretch alone, so it is the same whatever else was spoken with it; and a breath after it does not count. */
export function saidBy({ rate, samples }: Sound, from: number, about: number, next: number): number {
  const size = Math.round(rate * 0.005);
  const first = Math.round(from * rate);
  const loud = Array.from({ length: Math.max(0, Math.floor((Math.min(samples.length, next * rate) - first) / size)) }, (_, n) => Math.sqrt(samples.subarray(first + n * size, first + (n + 1) * size).reduce((sum, x) => sum + x * x, 0) / size));
  const thought = loud.slice(0, Math.round(((about - from) * rate) / size));
  const most = thought.reduce((a, b) => Math.max(a, b), 0);
  if (!most) return about;
  // what is this loud is a voice for certain; whatever else belongs to it follows before a fifth of a second is over
  let end = thought.findLastIndex((x) => x > most * 10 ** (-25 / 20)) + 1;
  for (let n = end; n < Math.min(loud.length, end + 40); n++) if (loud[n] > most * 10 ** (-35 / 20)) end = n + 1;
  return (first + end * size) / rate;
}

/** The sound with `cuts` of silence in it, and exactly `duration` seconds long. */
export function splice({ rate, samples }: Sound, cuts: Cut[], duration: number): Sound {
  const out = new Float32Array(Math.round(duration * rate));
  let [from, to] = [0, 0];
  const copy = (until: number) => {
    const part = samples.subarray(from, Math.max(from, Math.min(until, samples.length)));
    out.set(part.subarray(0, Math.max(0, out.length - to)), Math.min(to, out.length));
    // a cut lies between words, where it is nearly silent; 5 ms of fade remove what little step remains
    const fade = Math.min(part.length >> 1, Math.round(rate * 0.005));
    for (let i = 0; i < fade && to + part.length <= out.length; i++) {
      if (from) out[to + i] *= i / fade;
      out[to + part.length - 1 - i] *= i / fade;
    }
    from += part.length;
    to += part.length;
  };
  // summed first and rounded once, so that a hundred cuts drift no more than one
  let added = 0;
  for (const cut of [...cuts].sort((a, b) => a.at - b.at)) {
    copy(Math.round(cut.at * rate));
    added += cut.add;
    to = from + Math.round(added * rate);
  }
  copy(samples.length);
  return { rate, samples: out };
}
