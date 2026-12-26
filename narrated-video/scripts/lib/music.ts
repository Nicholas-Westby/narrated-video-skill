// Music under a video: what plays when, equally loud whatever the recording, and further back while somebody speaks.
import { SAME, loud, probe, together } from "./clips.ts";
import type { Video } from "./types.ts";

/** A stretch of music in seconds of the film that is being made. `at` is where in its file it begins. */
export interface Stretch { path: string; at: number; from: number; to: number }

const EARLY = 0.4; // the next piece begins a little before its scene does
const FADE = 1.2;

/** The stretches that sound between two moments of the video. */
export function stretches(video: Video, from: number, length: number): Stretch[] {
  const last = video.scenes.at(-1)!;
  return video.tunes.flatMap(({ path, at, first, last: end }) => {
    const [a, b] = [first ? video.scenes[first].start - EARLY : 0, end === last.index ? last.end : video.scenes[end].end + FADE - EARLY];
    const [start, stop] = [Math.max(a, from), Math.min(b, from + length)];
    return stop - start > 0.3 ? [{ path, at: at + start - a, from: start - from, to: stop - from }] : [];
  });
}

/** The inputs of ffmpeg for the stretches. A file that is too short begins again. */
export const inputs = (all: Stretch[]): string[] => all.flatMap(({ path }) => ["-stream_loop", "-1", "-i", path]);

/** The filters that lay the music under [talk]. `voice` is the loudness of that, or undefined if nobody speaks: then the
 *  music may be heard. `first` is the number of its first input. */
export function under(all: Stretch[], voice: number | undefined, first: number, length: number): string {
  const level = voice === undefined ? -18 : voice - 10;
  const parts = all.map(({ path, at, from, to }, i) => {
    const long = to - from;
    // a file that is too short begins again, so all of it is heard
    const whole = probe(path)?.seconds ?? 0;
    const own = at + long > whole ? loud(path) : loud(path, at, long);
    const gain = own < -60 ? 0 : Math.max(-30, Math.min(24, level - own));
    // at the very end it fades with the picture, elsewhere into the next one
    const out = Math.min(long / 2, to > length - 0.1 ? 2 : FADE);
    return `[${first + i}:a]${SAME},atrim=start=${at.toFixed(3)}:duration=${long.toFixed(3)},asetpts=PTS-STARTPTS,volume=${gain.toFixed(1)}dB,afade=t=in:d=${from ? 0.8 : 0.05},afade=t=out:st=${(long - out).toFixed(3)}:d=${out.toFixed(3)},adelay=${Math.round(from * 48_000)}S|${Math.round(from * 48_000)}S,apad[t${i}]`;
  });
  const whole = `${all.map((_, i) => `[t${i}]`).join("")}${together(all.length)}[m]`;
  // between two sentences it does not come back at once: that would pump
  return `${parts.join(";")};${whole};[talk]asplit[v0][key];[m][key]sidechaincompress=threshold=0.02:ratio=2.2:attack=60:release=900[low];[v0][low]${together(2)},alimiter=limit=0.85:level=false,${SAME}[all]`;
}
