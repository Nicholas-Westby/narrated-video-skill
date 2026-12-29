// Music under a video: what plays when, and how loud it is next to a voice.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import { Browser, findBrowser, sleep } from "../narrated-video/scripts/lib/browser.ts";
import { ffmpegPath } from "../narrated-video/scripts/lib/ffmpeg.ts";
import { tracksIn } from "../narrated-video/scripts/lib/music.ts";
import { commands, drawing, errors, humming, planned, ready } from "./tools.ts";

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

describe("the sound of a film", drawing, () => {
  const { folder, nv, put } = commands({});
  const ffmpeg = (...args: string[]) => spawnSync(ffmpegPath(), ["-hide_banner", ...args], { cwd: folder, encoding: "utf8", windowsHide: true }).stderr;
  /** How loud one of the tracks of a film is, in dB: all of it, or around one pitch. */
  const level = (film: string, track: number, [from, to]: number[], pitch?: number) => {
    const near = pitch ? `${`bandpass=f=${pitch}:width_type=h:w=300,`.repeat(2)}` : "";
    return Number(/mean_volume: (-?[\d.]+|-inf) dB/.exec(ffmpeg("-ss", String(from), "-t", String(to - from), "-i", film, "-map", `0:a:${track}`, "-af", `${near}volumedetect`, "-f", "null", "-"))![1].replace("-inf", "-99"));
  };
  before(() => {
    process.env.NV_TTS = humming(folder);
    ffmpeg("-f", "lavfi", "-i", "sine=f=3000:d=30", "-y", "bed.wav");
  });
  after(() => void delete process.env.NV_TTS);

  const words = "One two three four five six seven eight nine ten.";
  const show = (top: string, laugh = "{laugh}", sting = "{doom}") => `---\nsize: 320x320\nfps: 10\ncaptions: off\nvoice: calm-narrator\nsounds: off\n${top}---\n## title: First\n\n${words}\n\n## title: Second\n\n${words} ${laugh} {pause 4}\n\n## title: Third\n\n${words} ${sting} {pause 4}\n`;
  const built = (name: string, source: string) => {
    put(`${name}.md`, source);
    const { status, out } = nv("build", `${name}.md`);
    assert.equal(status, 0, out);
    const [first, second, third] = JSON.parse(readFileSync(join(folder, `.nv/${name}/report.json`), "utf8")).scenes as { start: number; end: number }[];
    // each comes behind the last word, before four seconds of silence and what every scene waits at its end
    const film = join(folder, `${name}.mp4`);
    // the last track has nothing but the voice
    const bare = tracksIn(film).length - 1;
    const quiet = ({ start, end }: { start: number; end: number }) => {
      let at = end - 4;
      while (at > start && level(film, bare, [at - 0.2, at], 220) < -30) at -= 0.2;
      return [at + 0.2, at + 1.6];
    };
    return { film, talk: [first.start + 1.2, first.start + 3.2], laugh: quiet(second), sting: quiet(third) };
  };
  it("has a track without music, one without laughs, and one without either", () => {
    const { film, talk, laugh, sting } = built("show", show("music: bed.wav\n"));
    assert.deepEqual(tracksIn(film), ["Full sound", "No music", "No laugh track", "No music, no laugh track"]);
    assert.match(nv("look", "show.mp4").out, /\n {2}4 sound tracks: Full sound; No music; No laugh track; No music, no laugh track\n/);
    // the voice is as loud in each of them
    const voices = [0, 1, 2, 3].map((track) => level(film, track, talk, 220));
    assert.ok(voices.every((db) => Math.abs(db - voices[0]) < 0.8), voices.join());
    // the bed of music is in two of them, and the laugh in two others
    const [beds, laughs, stings] = [[0, 1, 2, 3].map((track) => level(film, track, talk, 3000)), [0, 1, 2, 3].map((track) => level(film, track, laugh)), [0, 1, 2, 3].map((track) => level(film, track, sting))];
    assert.ok(beds[0] > -60 && beds[2] > -60 && Math.abs(beds[0] - beds[2]) < 1.5 && beds[1] < -70 && beds[3] < -70, beds.join());
    assert.ok(laughs[1] > -45 && laughs[3] < -65, laughs.join());
    // a sting is music
    assert.ok(stings[1] < -65 && stings[3] < -65 && stings[2] > -45, stings.join());
    // only one of them is on until somebody chooses
    assert.equal(ffmpeg("-i", film).split("\n").filter((line) => / Audio: .*\(default\)/.test(line)).length, 1);
  });
  it("has only the tracks that differ", () => {
    assert.deepEqual(tracksIn(built("plain", show("", "", "")).film), ["Full sound"]);
    assert.deepEqual(tracksIn(built("laughs", show("", "{applause}", "")).film), ["Full sound", "No laugh track"]);
    assert.deepEqual(tracksIn(built("sting", show("", "", "{sting: news}")).film), ["Full sound", "No music"]);
  });
  it("is heard only while nobody speaks, when the script says so", () => {
    const { film, talk, laugh } = built("pauses", show("music: bed.wav, in pauses\n", "", ""));
    // the voice of these tests stops for four seconds at the end of the second scene
    const [while_, between] = [level(film, 0, talk, 3000), level(film, 0, [laugh[0] + 1.5, laugh[0] + 3], 3000)];
    assert.ok(while_ < -60 && between > -45, `${while_} ${between}`);
    const { film: soft } = built("soft", show("music: bed.wav -8dB\n", "", ""));
    const { film: usual } = built("usual", show("music: bed.wav\n", "", ""));
    const less = level(usual, 0, talk, 3000) - level(soft, 0, talk, 3000);
    assert.ok(less > 6 && less < 10, `${less}`);
  });
  it("leaves out what the top of the script switches off", () => {
    const { film, laugh, sting } = built("off", show("laughs: off\nmusic: off\n"));
    assert.deepEqual(tracksIn(film), ["Full sound", "No music"]);
    const [none, played] = [level(film, 0, laugh), level(film, 0, sting)];
    assert.ok(none < -65 && played > -45, `${none} ${played}`);
  });

  describe("on a page", () => {
    it("is a file of its own for each of them, and the film there is no larger than before", () => {
      const { film } = built("show", show("music: bed.wav\n"));
      assert.equal(nv("page", "show.md", "--out", "seen").status, 0);
      assert.deepEqual(tracksIn(join(folder, "seen/show.mp4")).length, 1);
      const length = (file: string) => Number(/Duration: 00:00:([\d.]+)/.exec(ffmpeg("-i", file))![1]);
      for (const name of ["no-music", "no-laughs", "no-music-no-laughs"]) assert.ok(Math.abs(length(join(folder, `seen/show-${name}.mp3`)) - length(film)) < 0.15, name);
      const page = readFileSync(join(folder, "seen/index.html"), "utf8");
      assert.match(page, /<button [^>]*data-what="music"[^>]*>Music<\/button><button [^>]*data-what="laughs"[^>]*>Laughs<\/button>/);
      // a film without either has nothing to switch
      built("plain", show("", "", ""));
      assert.equal(nv("page", "plain.md", "--out", "bare").status, 0);
      assert.ok(!/<button [^>]*data-what|<audio class/.test(readFileSync(join(folder, "bare/index.html"), "utf8")) && !existsSync(join(folder, "bare/plain-no-music.mp3")));
    });
    it("can be changed while the film plays, stays in step, and is remembered", ready && findBrowser() ? {} : { skip: "needs a browser, and nv setup" }, async () => {
      /** Whether nobody hears a player that plays. It is not muted: then it would have no sound device, and in some browsers its clock jumps when it gets one. */
      const QUIET = "((one) => one.muted || one.volume < 0.01)";
      type State = { t: number; muted: boolean; paused: boolean; file: string; silent: boolean; off: number; on: string[] };
      const STATE = `(() => { const v = document.querySelector(".nv video"), all = [...document.querySelectorAll(".nv-apart")], a = all.find((x) => !x.paused) ?? all[0]; return { t: v.currentTime, muted: ${QUIET}(v), paused: v.paused, file: a.currentSrc.split("/").at(-1), silent: a.paused, off: a.currentTime - v.currentTime,
        on: [...document.querySelectorAll(".nv-mixes button")].map((x) => x.getAttribute("aria-pressed")) }; })()`;
      const browser = await Browser.start(["--mute-audio", "--autoplay-policy=no-user-gesture-required", "--allow-file-access-from-files"]);
      try {
        const tab = await browser.tab({ width: 1000, height: 800, scale: 1 });
        const until = async (what: string, fits: (now: State) => boolean) => {
          for (const end = Date.now() + 15_000; ; await sleep(50)) {
            const now = (await tab.run(STATE, true)) as State;
            if (fits(now)) return now;
            assert.ok(Date.now() < end, `${what}: ${JSON.stringify(now)}`);
          }
        };
        const press = (what: string) => tab.run(`document.querySelector('[data-what="${what}"]').click()`, true);
        const open = async () => {
          await tab.goto(pathToFileURL(join(folder, "seen/index.html")).href);
          await tab.settle();
        };
        await open();
        assert.deepEqual(await until("nothing is fetched before somebody asks", () => true), { t: 0, muted: false, paused: true, file: "", silent: true, off: 0, on: ["true", "true"] });
        await tab.run('document.querySelector(".nv-big").click()', true);
        await until("it plays", ({ t, muted }) => t > 0.3 && !muted);
        // what is heard, picture by picture: the film itself, or how far a file is behind it
        await tab.run(`window.heard = []; (function note() {
          const v = document.querySelector(".nv video");
          const files = [...document.querySelectorAll(".nv-apart")].filter((a) => !a.paused && !a.seeking && !${QUIET}(a) && a.readyState > 2);
          if (!v.paused && !v.seeking) heard.push([${QUIET}(v) ? "" : "film", ...files.map((a) => a.currentSrc.split("/").at(-1).slice(5, -4) + " " + (v.currentTime - a.currentTime).toFixed(3))].filter(Boolean).join("+") || "nothing");
          requestAnimationFrame(note);
        })()`, true);
        const switched = async (what: string, file: string) => {
          await tab.run("heard.length = 0", true);
          await press(what);
          await until(`the switch of ${what}`, (now) => now.file === file && now.muted && !now.silent);
          await sleep(1200);
          const heard = (await tab.run("heard", true)) as string[];
          const own = file.slice(5, -4);
          const late = heard.filter((x) => x.startsWith(`${own} `)).map((x) => Math.abs(Number(x.split(" ")[1])));
          assert.ok(late.length > 10, heard.join(", "));
          assert.deepEqual(heard.filter((x) => x === "nothing"), [], `silence after the switch of ${what}: ${heard.join(", ")}`);
          // the clock of a film that falls silent needs some pictures itself
          assert.ok(Math.max(...late.slice(0, 10)) < 0.1 && Math.max(...late.slice(10)) < 0.04, `${what} is off by ${late.join(", ")}`);
        };
        await switched("music", "show-no-music.mp3");
        await switched("laughs", "show-no-music-no-laughs.mp3");
        assert.deepEqual(await tab.run('[document.querySelector(".nv video"), ...document.querySelectorAll(".nv-apart")].map((one) => one.muted)', true), [false, false, false], "turned down, and not muted");
        // both on again and off again, and on to another place before a file has come
        await press("music");
        await press("laughs");
        await until("the film itself", ({ muted, silent }) => !muted && silent);
        await tab.run('document.querySelector(\'[data-what="laughs"]\').click()', true);
        await until("without its laughs", ({ file, muted }) => file === "show-no-laughs.mp3" && muted);
        await tab.run('document.querySelector(\'[data-what="music"]\').click(); { const s = document.querySelector(".nv-seek"); s.value = 8; s.dispatchEvent(new Event("input")); }', true);
        const from = Date.now();
        await until("without both, elsewhere", ({ file, t, muted, off }) => file === "show-no-music-no-laughs.mp3" && t > 8 && muted && Math.abs(off) < 0.08);
        assert.ok(Date.now() - from < 2500, `heard after ${Date.now() - from} ms`);
        // somebody who cannot make up their mind, and stops in the middle of it
        const click = () => tab.run('document.querySelector(".nv-play").click()', true);
        for (const what of ["music", "laughs", "music"]) await press(what);
        await click();
        await until("both stop at once", ({ paused, silent }) => paused && silent);
        await click();
        await until("the one that was asked for last", ({ file, muted, silent, off }) => file === "show-no-music.mp3" && muted && !silent && Math.abs(off) < 0.08);
        await switched("laughs", "show-no-music-no-laughs.mp3");
        // at another moment, and faster
        await tab.run('document.querySelector(\'.nv-speed [data-speed="1.5"]\').click(); const s = document.querySelector(".nv-seek"); s.value = 9; s.dispatchEvent(new Event("input"))', true);
        await until("somewhere else", ({ t, muted, off }) => t > 9.4 && muted && Math.abs(off) < 0.08);
        await click();
        await until("both stop", ({ paused, silent }) => paused && silent);
        await open();
        assert.deepEqual((await until("it is still so", () => true)).on, ["false", "false"]);
        await press("music");
        await press("laughs");
        await tab.run('document.querySelector(".nv-play").click()', true);
        await until("all of it again", ({ t, muted, silent, on }) => t > 0.2 && !muted && silent && on.join() === "true,true");
        // on a phone, where only its owner sets the volume
        await open();
        await tab.run('Object.defineProperty(HTMLMediaElement.prototype, "volume", { get: () => 1, set() {} }); document.querySelector(".nv-big").click()', true);
        await until("it plays there", ({ t, muted }) => t > 0.3 && !muted);
        await press("music");
        await until("without its music there", ({ file, muted, silent, off }) => file === "show-no-music.mp3" && muted && !silent && Math.abs(off) < 0.08);
        assert.deepEqual(await tab.run('[document.querySelector(".nv video"), ...document.querySelectorAll(".nv-apart")].map((one) => one.muted)', true), [true, false, false]);
        await press("music");
        await until("all of it there", ({ muted, silent }) => !muted && silent);
      } finally {
        await browser.close();
      }
    });
  });
});