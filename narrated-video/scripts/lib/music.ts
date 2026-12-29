// Music under a video: what plays when, equally loud whatever the recording, and further back while somebody speaks. And the tracks of a
// film: whoever likes no music or no laughs can hear it without them.
import { SAME, heard, loud, probe, together } from "./clips.ts";
import { type Effect, type Layer, lasts, layer } from "./effects.ts";
import { ask } from "./ffmpeg.ts";
import type { Video, Word } from "./types.ts";

/** A stretch of music in seconds of the film that is being made. `at` is where in its file it begins. */
export interface Stretch { path: string; at: number; from: number; to: number; db: number; pauses: boolean }

const EARLY = 0.4; // the next piece begins a little before its scene does
const FADE = 1.2;

/** The stretches that sound between two moments of the video. */
export function stretches(video: Video, from: number, length: number): Stretch[] {
  const last = video.scenes.at(-1)!;
  return video.tunes.flatMap(({ path, at, first, last: end, db, pauses }) => {
    const [a, b] = [first ? video.scenes[first].start - EARLY : 0, end === last.index ? last.end : video.scenes[end].end + FADE - EARLY];
    const [start, stop] = [Math.max(a, from), Math.min(b, from + length)];
    return stop - start > 0.3 ? [{ path, at: at + start - a, from: start - from, to: stop - from, db, pauses }] : [];
  });
}

/** The inputs of ffmpeg for the stretches. A file that is too short begins again. */
export const inputs = (all: Stretch[]): string[] => all.flatMap(({ path }) => ["-stream_loop", "-1", "-i", path]);

/** An orchestra goes from a whisper to a storm. Under a voice, neither is wanted: the loud and the quiet passages come closer together. */
const EVEN = "dynaudnorm=f=500:g=11:p=0.5:m=12:r=0.12:b=1,";
const [COMES, GOES, LEAST] = [0.6, 0.45, 1.6];
/** The pauses of a film that music can fill: nobody speaks or laughs, and nothing else plays. A short breath between two sentences is none. */
export function pausesOf(video: Video, words: Word[], effects: Effect[]): [from: number, to: number][] {
  const end = video.scenes.at(-1)!.end;
  const busy = [...words.map(({ s, e }) => [s, e]), ...[...layer(effects, "laughs"), ...layer(effects, "music")].map((effect) => [effect.t, effect.t + lasts(effect)]), ...heard(video).map(({ start, seconds, speed }) => [start, start + seconds / speed]), [end, end]].sort(([a], [b]) => a - b);
  let last = 0;
  return busy.flatMap(([from, to]) => {
    const pause: [number, number] = [last, from];
    last = Math.max(last, to);
    return pause[1] - pause[0] >= LEAST ? [pause] : [];
  });
}
/** The filter that lets music be heard only then. It begins behind the last word, and is gone before the next one: no filter that listens to
 *  the voice could know that it comes. */
const only = (pauses: [number, number][]) => `asetnsamples=n=512,volume='${pauses.map(([a, b]) => `max(0,min(1,min((t-${a.toFixed(3)})/${COMES},(${b.toFixed(3)}-t)/${GOES})))`).join("+") || "0"}':eval=frame`;

/** The filters that make a bed of music `[name]` of stretches. `voice` is the loudness of what is said, or undefined if nobody speaks: then
 *  the music may be heard, and keeps its storms. Every stretch comes with the number of its input. */
function bed(all: [input: number, stretch: Stretch][], voice: number | undefined, length: number, name: string, how = ""): string {
  const [level, even] = voice === undefined ? [-18, ""] : [voice - 10, EVEN];
  const parts = all.map(([input, { path, at, from, to, db }]) => {
    const long = to - from;
    // a file that is too short begins again, so all of it is heard
    const whole = probe(path)?.seconds ?? 0;
    // in two channels, as it is played: what makes it even gives each of them the same
    const own = at + long > whole ? loud(path, 0, 1e5, `${SAME},${even}`) : loud(path, at, long, `${SAME},${even}`);
    const gain = own < -60 ? 0 : Math.max(-30, Math.min(24, level - own)) + db;
    // at the very end it fades with the picture, elsewhere into the next one
    const out = Math.min(long / 2, to > length - 0.1 ? 2 : FADE);
    return `[${input}:a]${SAME},atrim=start=${at.toFixed(3)}:duration=${long.toFixed(3)},asetpts=PTS-STARTPTS,${even}volume=${gain.toFixed(1)}dB,afade=t=in:d=${from ? 0.8 : 0.05},afade=t=out:st=${(long - out).toFixed(3)}:d=${out.toFixed(3)},adelay=${Math.round(from * 48_000)}S|${Math.round(from * 48_000)}S,apad=whole_dur=${length.toFixed(3)}[${name}t${input}]`;
  });
  return `${parts.join(";")};${all.map(([input]) => `[${name}t${input}]`).join("")}${together(all.length)}${how && `,${how}`}[${name}]`;
}

/** What a film can be heard with. The first one is all of it, and what players play that know nothing of others. */
export interface Track { name: string; without: Layer[] }
const CALLED: Record<Layer, string> = { music: "no music", laughs: "no laugh track" };
export const TRACKS: Track[] = ([[], ["music"], ["laughs"], ["music", "laughs"]] as Layer[][]).map((without) => {
  const name = without.map((what) => CALLED[what]).join(", ") || "full sound";
  return { name: name[0].toUpperCase() + name.slice(1), without };
});
/** Those of them that are not the same in this film. */
export function tracksOf(video: Video, effects: Effect[]): Track[] {
  const has: Record<Layer, boolean> = { music: video.tunes.length > 0 || layer(effects, "music").length > 0, laughs: layer(effects, "laughs").length > 0 };
  return TRACKS.filter(({ without }) => without.every((what) => has[what]));
}
/** The tracks that a finished film has, by their names. */
export function tracksIn(path: string): string[] {
  return ask(["-i", path]).split(/^\s*Stream #/m).filter((stream) => / Audio: /.test(stream)).map((stream) => /handler_name\s*:\s*(.*)/.exec(stream)?.[1].trim() ?? "");
}

/** The filters that make each track `[a0]`, `[a1]`... of `[talk]`, of its layers, which are the inputs with these numbers, and of the music. */
export function mixes(tracks: Track[], layers: Partial<Record<Layer, number>>, music: Stretch[], pauses: [number, number][], voice: number | undefined, first: number, length: number): string {
  const sounds = (["laughs", "music"] as const).filter((what) => layers[what] !== undefined);
  const takes = (what: Layer) => tracks.filter(({ without }) => !without.includes(what));
  /** One sound for each track that wants it: a filter can be asked for what it gives only once. */
  const share = (from: string, name: string, all: Track[]) => (all.length ? [`${from}asplit=${all.length}${all.map((track) => `[${name}${tracks.indexOf(track)}]`).join("")}`] : []);
  const numbered = music.map((stretch, i): [number, Stretch] => [first + i, stretch]);
  const [always, between] = [numbered.filter(([, stretch]) => !stretch.pauses), numbered.filter(([, stretch]) => stretch.pauses)];
  return [
    ...share("[talk]", "v", tracks),
    ...sounds.flatMap((what) => share(`[${layers[what]}:a]${SAME},`, what, takes(what))),
    ...(always.length ? [bed(always, voice, length, "under"), ...share("[under]", "under", takes("music"))] : []),
    ...(between.length ? [bed(between, voice, length, "between", only(pauses)), ...share("[between]", "between", takes("music"))] : []),
    ...tracks.flatMap(({ without }, i) => {
      const played = !without.includes("music");
      const all = [`[v${i}]`, ...sounds.filter((what) => !without.includes(what)).map((what) => `[${what}${i}]`), ...(played && between.length ? [`[between${i}]`] : [])];
      const [sum, end] = [`${all.join("")}${together(all.length)}`, `alimiter=limit=0.85:level=false,${SAME}[a${i}]`];
      if (!played || !always.length) return [`${sum},${end}`];
      // it steps back while somebody speaks, and between two sentences it does not come back at once: that would pump
      return [`${sum},asplit[s${i}][key${i}]`, `[under${i}][key${i}]sidechaincompress=threshold=0.02:ratio=2.2:attack=60:release=900[low${i}]`, `[s${i}][low${i}]${together(2)},${end}`];
    }),
  ].join(";");
}
