// Music under a video: what plays when, and how loud it is next to a voice.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { ffmpegPath } from "../narrated-video/scripts/lib/ffmpeg.ts";
import { commands, drawing, errors, humming, planned } from "./tools.ts";

describe("music", drawing, () => {
  const { folder, nv, put } = commands({});
  const ffmpeg = (...args: string[]) => spawnSync(ffmpegPath(), ["-hide_banner", ...args], { cwd: folder, encoding: "utf8", windowsHide: true }).stderr;
  /** How loud a film is around one pitch, in dB. The voice hums at 220 Hz. */
  const loudness = (film: string, pitch: number, from: number, to: number) => {
    const near = `bandpass=f=${pitch}:width_type=h:w=300`;
    return Number(/mean_volume: (-?[\d.]+|-inf) dB/.exec(ffmpeg("-ss", String(from), "-t", String(to - from), "-i", film, "-af", `${near},${near},volumedetect`, "-f", "null", "-"))![1].replace("-inf", "-99"));
  };
  before(() => {
    process.env.NV_TTS = humming(folder);
    // one recording is twenty times quieter than the other
    ffmpeg("-f", "lavfi", "-i", "sine=f=3000:d=30", "-y", "loud.wav");
    ffmpeg("-f", "lavfi", "-i", "sine=f=5000:d=4", "-af", "volume=-26dB", "-y", "quiet.wav");
    ffmpeg("-f", "lavfi", "-i", "color=c=red:s=64x64", "-frames:v", "1", "-y", "red.png");
  });
  after(() => void delete process.env.NV_TTS);

  const words = "One two three four five six seven eight nine ten.";
  const scene = (title: string, option = "") => `## title: ${title}\n${option}\n${words} {pause 3} ${words}\n`;
  const film = (music: string, ...scenes: string[]) => `---\nsize: 320x320\nfps: 10\ncaptions: off\nvoice: calm-narrator\n${music}---\n${scenes.join("\n")}`;
  const times = (name: string) => (JSON.parse(readFileSync(join(folder, `.nv/${name}/report.json`), "utf8")).scenes as { start: number; end: number }[]);

  it("steps back while somebody speaks, is as loud whatever the recording, and changes with a scene", () => {
    put("a.md", film("music: loud.wav\n", scene("First"), scene("Second", "music: quiet.wav\n"), scene("Third", "music: off\n")));
    const { status, out } = nv("build", "a.md");
    assert.equal(status, 0, out);
    const [first, second, third] = times("a");
    // four seconds of humming, three of silence, four of humming
    const [talk, rest] = [[1.5, 3.5], [5.2, 6.8]];
    const at = ({ start }: { start: number }, pitch: number, [from, to]: number[]) => loudness("a.mp4", pitch, start + from, start + to);
    const levels = { talk: [at(first, 3000, talk), at(second, 5000, talk)], rest: [at(first, 3000, rest), at(second, 5000, rest)] };
    const all = JSON.stringify(levels);
    assert.ok(Math.abs(levels.rest[0] - levels.rest[1]) < 3 && Math.abs(levels.talk[0] - levels.talk[1]) < 3, all);
    for (const i of [0, 1]) assert.ok(levels.rest[i] - levels.talk[i] > 4, all);
    const voice = loudness("a.mp4", 220, first.start + talk[0], first.start + talk[1]);
    for (const level of levels.rest) assert.ok(voice - level > 6 && voice - level < 22, `${voice} ${all}`);
    for (const level of levels.talk) assert.ok(voice - level > 14, `${voice} ${all}`);
    // each only in its own scene
    assert.ok(at(second, 3000, rest) < -65 && at(first, 5000, rest) < -65);
    assert.ok(at(third, 5000, [3, 7]) < -65 && at(third, 3000, [3, 7]) < -65);
    // a file that is too short begins again
    assert.ok(second.end - second.start > 8);
  });
  it("changes no picture", () => {
    put("a.md", film("music: loud.wav from 0:05\n", scene("First"), scene("Second"), scene("Third")));
    assert.match(nv("build", "a.md").out, /^nothing looks different/m);
    const { end } = times("a")[1];
    assert.ok(loudness("a.mp4", 3000, end - 1, end) > -60, "it goes on over the scenes");
  });
  it("is up front when nobody speaks", () => {
    const text = (music: string) => film(music, "## title: Silent\n\nThis is only read, it is not said.\n").replace("calm-narrator", "none");
    put("b.md", text("music: quiet.wav\n"));
    assert.equal(nv("build", "b.md").status, 0);
    assert.ok(loudness("b.mp4", 5000, 0.5, 2) > -32, `${loudness("b.mp4", 5000, 0.5, 2)}`);
  });
  it("that starts over is as loud as any other", () => {
    // three loud seconds, and three quiet ones, where it begins
    ffmpeg("-f", "lavfi", "-i", "sine=f=5000:d=6", "-af", "volume=0.05:enable='gte(t,3)'", "-y", "uneven.wav");
    const text = (music: string) => film(music, "## title: Silent\nhold: 9\n\nThis is only read, it is not said.\n").replace("calm-narrator", "none");
    put("b.md", text("music: uneven.wav from 0:03\n"));
    assert.equal(nv("build", "b.md").status, 0);
    const again = loudness("b.mp4", 5000, 3.6, 5.4);
    put("b.md", text("music: quiet.wav\n"));
    assert.equal(nv("build", "b.md").status, 0);
    const other = loudness("b.mp4", 5000, 1, 2.8);
    assert.ok(Math.abs(again - other) < 5, `${again} ${other}`);
  });
  it("starts where the script says, and its files are missed at once", () => {
    const { video } = planned(film("music: loud.wav from 0:12\n", scene("First"), scene("Second", "music: loud.wav\n"), scene("Third", "music: loud.wav from 3\n"), scene("Fourth", "music: loud.wav at 0:07\n")), join(folder, "c.md"));
    assert.deepEqual(video.tunes.map(({ at, first, last }) => [at, first, last]), [[12, 0, 1], [3, 2, 2], [7, 3, 3]]);
    const wrong = (music: string) => errors(film(`music: ${music}\n`, scene("First")), join(folder, "c.md")).join();
    assert.match(wrong("gone.mp3"), /^file: no file gone\.mp3 \(looked in /);
    assert.match(wrong("red.png"), /^file: red\.png has no sound/);
    assert.match(wrong("quiet.wav from 0:09"), /^option: music: quiet\.wav has no second 0:09 Fix: it is 4 s long/);
    assert.match(errors(film("", scene("First", "music: gone.mp3\n")), join(folder, "c.md")).join(), /^file: no file gone\.mp3/);
  });
});
