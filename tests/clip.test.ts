// Recordings inside a video: when they play, what they show, and that picture and sound stay together.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { before, describe, it } from "node:test";
import { crc32, deflateRawSync } from "node:zlib";
import { Reel, blend, busiest, probe } from "../narrated-video/scripts/lib/clips.ts";
import { Composer } from "../narrated-video/scripts/lib/compose.ts";
import { ask, ffmpegPath, findFfmpeg, peak } from "../narrated-video/scripts/lib/ffmpeg.ts";
import { packageOf } from "../narrated-video/scripts/lib/libraries.ts";
import { grabber, loopback, recordScreen, soundInputs } from "../narrated-video/scripts/lib/screen.ts";
import { follow } from "../narrated-video/scripts/lib/shotinfo.ts";
import type { Clip } from "../narrated-video/scripts/lib/types.ts";
import { unzip } from "../narrated-video/scripts/lib/zip.ts";
import { commands, drawing, errors, planned, temporary } from "./tools.ts";

const folder = temporary();
const at = (name: string) => join(folder, name).replaceAll("\\", "/");
const make = (...args: string[]) => {
  const { status, stderr } = spawnSync(ffmpegPath(), ["-y", "-v", "error", ...args], { encoding: "utf8" });
  assert.equal(status, 0, stderr);
};
/** Six seconds, dark, with a white flash and a beep of a tenth of a second at every full second. */
const beeps = () => make("-f", "lavfi", "-i", "color=0x202040:s=320x180:r=30:d=6,drawbox=c=white:t=fill:enable='lt(mod(t,1),0.0999)'", "-f", "lavfi", "-i", "aevalsrc='0.4*sin(2*PI*880*t)*lt(mod(t,1),0.1)':d=6:s=48000", "-c:v", "libx264", "-c:a", "aac", at("beeps.mp4"));
const tools = findFfmpeg() ? {} : { skip: "needs ffmpeg: nv setup" };

describe("a clip", tools, () => {
  before(() => {
    beeps();
    make("-i", at("beeps.mp4"), "-an", "-c:v", "copy", at("silent.mp4"));
    make("-f", "lavfi", "-i", "sine=880:d=6:r=48000", at("beeps.wav"));
  });
  const scene = (lines: string, words: string) => `## title: Hm?\n\nSomething short comes first.\n\n## clip: Beeps\nfile: ${at("beeps.mp4")}\n${lines}\n\n${words}\n\n## title: Bye\n\nAnd that was all.\n`;
  const inside = (clip: Clip) => clip.parts.map(({ start, from, to }) => [start, start + (to - from) / clip.speed]);

  it("that is heard makes the voice wait where {play} stands", () => {
    const { video: { scenes }, plan, problems } = planned(scene("to: 3", "Listen to this. {play} That was a beep."));
    const [[from, to]] = inside(scenes[1].clip!);
    const said = (text: string) => plan.words.find(({ w }) => w === text)!;
    assert.ok(Math.abs(to - from - 3) < 1e-6);
    assert.ok(said("this.").e < from && from - said("this.").e < 0.4, "it starts right after the word before");
    assert.ok(said("That").s > to && said("That").s - to < 0.5, "the voice goes on right after it");
    assert.deepEqual(plan.words.filter(({ s, e }) => e > from && s < to), []);
    assert.deepEqual(problems.map(({ code }) => code), []);
  });

  it("without a mark plays after the narration, and in a scene without words at once", () => {
    const { video: { scenes }, plan } = planned(scene("to: 2", "Listen to this.").replace("## title: Bye", `## clip: Again\nfile: ${at("beeps.mp4")}\nfrom: 4\n\n## title: Bye`));
    const [first, second] = [inside(scenes[1].clip!)[0], inside(scenes[2].clip!)[0]];
    assert.ok(first[0] > plan.words.find(({ w }) => w === "this.")!.e);
    assert.ok(first[1] < scenes[1].end && scenes[1].end - first[1] < 1, "the scene ends soon after it");
    assert.ok(second[0] > scenes[2].start + 0.5 && second[1] < scenes[2].end);
    assert.ok(Math.abs(second[1] - second[0] - 2) < 1e-6, "to the end of the file");
  });

  it("that is not heard plays under the voice, which waits at a mark that comes too early", () => {
    const { video: { scenes }, plan } = planned(scene("sound: off", "This is one. {play to 3} And two. {play} The end of it."));
    const { clip, end } = scenes[1];
    const [one, two] = inside(clip!);
    assert.deepEqual(clip!.parts.map(({ from, to }) => [from, to]), [[0, 3], [3, 6]]);
    assert.ok(two[0] >= one[1] - 1e-6, "one part after the other");
    assert.ok(plan.words.find(({ w }) => w === "The")!.s >= one[1] - 0.05, "the voice has waited for the first part");
    assert.ok(two[1] < end, "nothing is cut off by the next scene");
  });

  describe("whose next part is due before the last one is over", () => {
    /** The words, the parts of the clip and what is told about them, in a scene that is mostly one long sentence. */
    const timed = (words: string) => {
      const source = scene("sound: off", words);
      const { video: { scenes }, plan, problems } = planned(source);
      const n = (text: string) => plan.words.findIndex(({ w }) => w === text);
      return {
        at: (text: string) => plan.words[n(text)].s,
        /** The silence before a word. */
        gap: (text: string) => plan.words[n(text)].s - plan.words[n(text) - 1].e,
        parts: inside(scenes[1].clip!), start: scenes[1].start, end: scenes[1].end,
        told: problems.filter(({ code }) => code === "clip").map(({ message, fix, line }) => `${source.split("\n")[line - 1] === words ? "" : "elsewhere: "}${message}. ${fix}`),
      };
    };
    const natural = 0.1;

    it("lets the voice wait before the sentence, and plays on meanwhile", () => {
      const { at, gap, parts: [one, two], start, told } = timed("{play to 3} A form opens, and it lights up {play to 4} one part at a time.");
      assert.ok(gap("one") < natural && gap("it") < natural, "nothing interrupts the sentence");
      assert.ok(Math.abs(two[0] - at("one")) < 0.05 && two[0] >= one[1] - 1e-6, `the second part comes with its word: ${two[0]} and ${at("one")}`);
      assert.ok(one[0] >= start + 0.6 - 1e-6 && one[0] < start + 0.64, "the first one begins as soon as the scene is there");
      assert.ok(at("A") - one[0] > 0.4, "and ahead of the sentence");
      assert.deepEqual(told, []);
    });
    it("lets it wait before the last sentence that begins meanwhile", () => {
      const { at, gap, parts: [one, two], told } = timed("{play to 3} Look. A form opens and lights up {play to 4} one part.");
      assert.ok(gap("A") > 0.8 && gap("one") < natural, `${gap("A")} s before the sentence`);
      assert.ok(at("Look.") < one[0], "what comes before that is not moved");
      assert.ok(Math.abs(two[0] - at("one")) < 0.05);
      assert.deepEqual(told, []);
    });
    it("takes a comma where no sentence begins, and says so when that takes long", () => {
      const { at, gap, parts: [, two], told } = timed("First of all {play to 2.9} a form opens, and lights up {play to 4} one part.");
      assert.ok(gap("and") > 0.6 && gap("a") < natural && gap("one") < natural, `${gap("and")} s after the comma`);
      assert.ok(Math.abs(two[0] - at("one")) < 0.05);
      assert.match(told.join("\n"), /^the voice stops for [\d.]+ s in the middle of a sentence, before "and".*\. move the \{play\} from before "one" to where a sentence begins/);
    });
    it("does not take the breath of a slow voice after a comma for a pause", () => {
      for (const voice of ["warm-storyteller", "patient-teacher", "curious-host", "calm-narrator"]) {
        const waiting = (words: string) => {
          const { plan, problems } = planned(`---\nvoice: ${voice}\n---\n${scene("sound: off", words)}`);
          const n = plan.words.findIndex(({ w }) => w === "and");
          return { gap: plan.words[n].s - plan.words[n - 1].e, told: problems.filter(({ code }) => code === "clip").map(({ message }) => message).join("\n") };
        };
        const breath = waiting("{play to 1} A form opens, and it lights up one part at a time.").gap;
        assert.ok(breath > 0.28 && breath < 0.7, `${voice} rests ${breath} s`);
        assert.ok(Math.abs(waiting("{play to 4} A form opens, and it lights up {play to 5} one part at a time.").gap - breath) < 0.05, `${voice} waits before the sentence`);
        assert.match(waiting("First of all {play to 4} a form opens, and lights up {play to 5} one part.").told, /^the voice stops for [\d.]+ s in the middle of a sentence, before "and"/);
        assert.equal(waiting("First of all {play to 3.5} a form opens, {pause 0.8} and lights up {play to 4.5} one part.").told, "", `${voice} may wait in a pause`);
      }
    });
    it("comes a little late rather than stop the voice between any two words", () => {
      const few = timed("First of all {play to 1.4} a form lights up {play to 2.7} one part.");
      const late = few.parts[1][0] - few.at("one");
      assert.ok(few.gap("one") < natural && late > 0.1 && late < 0.35, `${late} s late`);
      assert.deepEqual(few.told, []);
      const more = timed("First of all {play to 2.5} a form lights up {play to 4} one part.");
      assert.ok(more.gap("one") > 0.5, "that is not enough here");
      assert.ok(Math.abs(more.parts[1][0] - more.at("one") - 0.3) < 0.05);
      assert.match(more.told.join("\n"), /^the voice stops for [\d.]+ s in the middle of a sentence, before "one"/);
    });
    it("takes the place where the script has a pause", () => {
      const { gap, told } = timed("First of all {play to 2.5} a form lights up {pause 0.4} {play to 4} one part.");
      assert.ok(gap("one") > 0.9 && gap("a") < natural, `${gap("one")} s in the pause`);
      assert.deepEqual(told, []);
      // what is written before the pause happens before it
      const { at, parts: [, two] } = timed("First of all {play to 2.5} a form lights up {play to 4} {pause 1} one part.");
      assert.ok(at("one") - two[0] > 0.95, `${at("one") - two[0]} s after the clip goes on`);
    });
    it("says when the voice waits long, and where", () => {
      const { told } = timed("{play to 5} A form opens and lights up {play} one part at a time.");
      assert.match(told.join("\n"), /^the voice waits [23]\.\d s for the clip before "A"\. say more before "one", play less, or add speed: 2$/);
    });
    it("is no reason to wait after the last word", () => {
      const { at, gap, parts: [one, two], end } = timed("{play to 2.5} One two. {play to 4}");
      assert.ok(gap("two.") < natural && at("One") - one[0] < 0.1, "neither there nor before the first one");
      assert.ok(Math.abs(two[0] - one[1]) < 0.05 && two[1] < end);
    });
    it("lets it wait before the first word of the film, too", () => {
      const { video, plan, problems } = planned(`${scene("sound: off", "{play to 3} A form opens, and it lights up {play to 4} one part.").replace(/^## title[^]*?(?=## clip)/m, "")}`);
      const [one, two] = inside(video.scenes[0].clip!);
      const at = (text: string) => plan.words.find(({ w }) => w === text)!.s;
      assert.ok(at("A") - one[0] > 0.4 && Math.abs(two[0] - at("one")) < 0.05, `${one[0]} ${at("A")} ${two[0]} ${at("one")}`);
      assert.deepEqual(problems.filter(({ code }) => code === "clip"), []);
    });
    it("adds up what it waits at one place", () => {
      const { gap, told } = timed("{play to 1.7} Quail? {play to 2.6} Zenith {play to 4.4} wagon.");
      assert.ok(gap("Zenith") > 1.5);
      assert.match(told.join("\n"), /^the voice waits [12]\.\d s for the clip before "Zenith"\. say more before "Zenith"/, "words after it would not help the first of the two");
      const twice = timed("{play to 2.5} Quail? {play to 4} Zenith {play to 6} wagon.").told;
      assert.equal(twice.length, 1, `one place is told of once: ${twice.join(" ")}`);
      assert.match(twice[0], /^the voice waits [23]\.\d s for the clip before "Zenith"\. say more before "Zenith"/, "words after it would not help the first of the two");
    });
    it("does not wait inside of a name", () => {
      const { gap } = timed("{play to 2} Samuel L. Jackson came. {play to 5} Then J. S. Bach {play} and George W. Bush.");
      assert.ok(gap("Bach") < 0.5 && gap("Bush.") < 0.5 && gap("Then") > 0.5, `${gap("Then")} s, but ${gap("Bach")} and ${gap("Bush.")} s after an initial`);
    });
    it("is not told where nobody speaks", () => assert.deepEqual(timed("{play to 3} {pause 1} {play to 5} {pause 0.3} {play}").told, []));
  });

  it("goes on in the next scene where it stopped", () => {
    const { video: { scenes } } = planned(scene("", "First. {play to 2.5} Then.").replace("## title: Bye", `## clip: More\nfile: ${at("beeps.mp4")}\n\nAnd on.\n\n## title: Bye`));
    assert.deepEqual(scenes[2].clip!.parts.map(({ from, to }) => [from, to]), [[2.5, 6]]);
  });

  it("begins on a frame, so that its pictures are the same wherever it stands", () => {
    for (const words of ["Listen. {play} Good.", "Listen to this one. {play to 1} Fine. {play} Good."]) for (const { start } of planned(scene("", words)).video.scenes[1].clip!.parts) assert.ok(Math.abs(start * 30 - Math.round(start * 30)) < 1e-6, String(start));
  });

  it("shows marks at its own seconds, and captions for what is said in it", () => {
    const { video: { scenes }, plan } = planned(scene("- 1-2 box 10,10,50,50 | Here\n- 3-4.5 \"Somebody says this\"", "Listen. {play} Good."));
    const { clip, items: [box] } = scenes[1];
    const { start } = clip!.parts[0];
    assert.deepEqual([box.cue, box.until].map((t) => +(t! - start).toFixed(3)), [1, 2]);
    const quote = plan.captions.find(({ words }) => words[0].w === "Somebody")!;
    assert.deepEqual([quote.start, quote.end].map((t) => +(t - start).toFixed(3)), [3, 4.5]);
    assert.ok(quote.words.every(({ s }) => s === Infinity), "nobody knows when each word is said, so none lights up");
    const { plan: poem } = planned(scene('- 1-5.5 "Here is a line by the poet A. Pope and nobody else"', "Listen. {play} Good."));
    assert.ok(poem.captions.every(({ words }) => words.at(-1)!.w !== "A."), "an initial ends no caption");
  });

  it("says what is wrong with it", () => {
    const wrong = (lines: string, words = "Listen.") => errors(scene(lines, words)).join("\n");
    assert.match(errors("## clip: A\nfile: nothing.mp4\n\nListen.\n").join(), /file: no file nothing\.mp4 .*nv record URL FILE\.mp4/);
    assert.match(errors("## clip: A\n\nListen.\n").join(), /needs "file: FILE"/);
    assert.match(wrong("from: 9"), /from: 9 is not a number from 0 to 5\.9.*is 6\.0 s long/);
    assert.match(wrong("sound: loud"), /use on, low, off/);
    assert.match(wrong("", "Listen. {play 4-99}"), /nothing from second 4 to 99.*has 6\.0 s/);
    assert.match(wrong('- blur "Ana"'), /hide=TARGET/);
    assert.match(wrong("- 1 \"Hello\""), /one time instead of two/);
    const { problems } = planned(scene("to: 2\n- 4 box 1,1,9,9", "Listen."));
    assert.ok(problems.some(({ message }) => /does not play second 4/.test(message)), JSON.stringify(problems));
    assert.deepEqual(wrong("video: x.mp4").match(/no file/g)?.length, 1, "video: means file:");
  });

  it("does not keep everybody waiting for its first sound", () => {
    make("-f", "lavfi", "-i", "color=0x202040:s=320x180:r=30:d=12", "-f", "lavfi", "-i", "aevalsrc='0.4*sin(2*PI*880*t)*gt(t,7)':d=12:s=48000", "-c:v", "libx264", "-c:a", "aac", at("late.mp4"));
    const told = (lines: string) => planned(scene(lines, "Listen to this.").replace("beeps.mp4", "late.mp4")).problems.filter(({ code, message }) => code === "clip" && message.includes("silent")).map(({ message, fix }) => `${message} ${fix}`);
    const [late, ...more] = told("to: 11");
    assert.match(late, /for (6\.9|7\.0) s nobody speaks and the recording is silent.*from: 6\.[12]/);
    assert.equal(more.length, 0);
    assert.deepEqual(told("from: 6\nto: 11"), []);
    assert.deepEqual(told("to: 11\nsound: off"), []);
    assert.match(told("to: 6.5")[0], /sound: off/);
  });

  it("may be a sound alone, a silent film, or a short part at another speed", () => {
    assert.deepEqual(probe(at("beeps.wav")), { seconds: 6, width: 0, height: 0, picture: false, sound: true });
    assert.equal(planned(scene("speed: 2", "Look.")).video.scenes[1].clip!.sound, "off");
    const silent = planned(scene("", "Look at this for a while, and then some more.").replace("beeps.mp4", "silent.mp4")).video.scenes[1].clip!;
    assert.deepEqual([silent.sound, silent.width, silent.height], ["off", 320, 180]);
  });

  it("may come from a phone, a browser or a chat", () => {
    // held upright: stored lying, with a note to turn it
    make("-display_rotation:v:0", "90", "-i", at("beeps.mp4"), "-c", "copy", at("turned.mp4"));
    make("-i", at("beeps.mp4"), "-t", "2", "-vf", "fps=10", at("moving.gif"));
    // written while it was recorded, so that nothing in it says how long it is
    make("-i", at("beeps.mp4"), "-c:v", "libvpx", "-deadline", "realtime", "-c:a", "libopus", "-f", "webm", "-live", "1", at("live.webm"));
    const [turned, moving, live] = ["turned.mp4", "moving.gif", "live.webm"].map((name) => ({ ...probe(at(name))!, seconds: Math.round(probe(at(name))!.seconds) }));
    assert.deepEqual(turned, { seconds: 6, width: 180, height: 320, picture: true, sound: true });
    assert.deepEqual(moving, { seconds: 2, width: 320, height: 180, picture: true, sound: false });
    assert.deepEqual(live, { seconds: 6, width: 320, height: 180, picture: true, sound: true });
  });

  it("with short, sharp sounds is raised to the voice without peaks that players distort", () => {
    make("-f", "lavfi", "-i", "aevalsrc='0.5*sin(2*PI*880*t)*lt(mod(t,1),0.01)':d=4:s=48000", at("clicks.wav"));
    make("-f", "lavfi", "-i", "anullsrc=r=48000:d=4", "-t", "4", at("nobody.wav"));
    const filters = blend([{ path: at("clicks.wav"), from: 0, seconds: 4, speed: 1, start: 0, low: false }], -16, 2, 0);
    make("-f", "lavfi", "-i", "color=black:s=64x64:d=4", "-i", at("nobody.wav"), "-i", at("clicks.wav"), "-filter_complex", filters, "-map", "[talk]", "-c:a", "aac", at("mixed.m4a"));
    const most = peak(at("mixed.m4a"));
    assert.ok(most < -1 && most > -4, `peaks at ${most} dB`);
  });
});

it("what is blurred in a recording is blurred in every scene that plays it", drawing, async (t) => {
  const play = (more: string) => `## clip: Part\nfile: ${at("stripes.mp4")}\n${more}\n\n`;
  // stripes so narrow that the squares wipe them out
  make("-f", "lavfi", "-i", "nullsrc=s=320x180:r=30:d=2,geq=lum='if(mod(floor(X/2),2),235,16)':cb=128:cr=128", at("stripes.mp4"));
  const { video, plan } = planned(`---\nvoice: none\n---\n${play("to: 0.9")}${play("from: 1\nto: 1.9\n- blur 0,0,160,180")}`);
  const composer = await Composer.open(video, plan, 640, 360);
  t.after(() => composer.close());
  for (const scene of video.scenes) {
    await composer.show(scene.clip!.parts[0].start + 0.5);
    const { picture } = composer.view.clips.get(scene)!;
    const line = picture.data().subarray(Math.round(picture.height / 2) * picture.width * 4);
    /** How much the picture changes from one pixel to the next, in one half of it. */
    const rough = (half: number) => Array.from({ length: Math.floor(picture.width / 2) - 40 }, (_, i) => (Math.floor(picture.width / 2) * half + 20 + i) * 4).reduce((sum, x) => sum + Math.abs(line[x] - line[x + 4]), 0);
    assert.ok(rough(1) > 5 * rough(0), `scene ${scene.index + 1}: ${rough(0)} on the left, where it is blurred, and ${rough(1)} on the right`);
  }
});

describe("the pictures of a clip", drawing, () => {
  before(beeps);
  // a film that rarely changes; the second one as a browser writes it, without a table of contents
  for (const [name, ...kind] of [["rare.mp4"], ["rare.webm", "-c:v", "libvpx", "-deadline", "realtime", "-f", "webm", "-live", "1"]]) it(`are the same after a jump as in a row: ${name}`, async () => {
    make("-f", "lavfi", "-i", "testsrc2=s=320x180:r=30:d=9", "-vf", "select='not(mod(n,40))+between(n,100,120)'", "-fps_mode", "vfr", "-g", "600", ...kind, at(name));
    const { seconds, width, height } = probe(at(name))!;
    const clip: Clip = { path: at(name), seconds, width, height, picture: true, sound: "off", speed: 1.5, range: [1, 8], parts: [{ start: 10, from: 1, to: 8 }], quotes: [] };
    const [all, jumps] = [new Reel(clip, 30, 320), new Reel(clip, 30, 320)];
    const row = new Map<number, string>();
    const look = (reel: Reel) => reel.picture.data().toString("latin1");
    try {
      for (let n = 0; n < 140; n++) {
        await all.show(10 + n / 30);
        row.set(n, look(all));
      }
      // it changes at 0, 40, 80, 100 to 120, 160 and 200, which is shown two thirds as long and one second earlier
      const changes = [...row.keys()].filter((n) => n && row.get(n) !== row.get(n - 1));
      assert.deepEqual([changes[0], changes[1], changes.length > 12, changes.at(-1)], [7, 33, true, 113]);
      for (const n of [130, 3, 71, 72, 40, 101]) {
        await jumps.show(10 + n / 30);
        assert.ok(look(jumps) === row.get(n), `picture ${n}`);
      }
    } finally {
      all.close();
      jumps.close();
    }
  });

  it("are on the sheet where something happens", () => {
    // black, and white from 3 to 3.6
    make("-f", "lavfi", "-i", "color=black:s=320x180:r=30:d=6", "-vf", "drawbox=c=white:t=fill:enable='between(t,3,3.6)'", at("once.mp4"));
    const { seconds, width, height } = probe(at("once.mp4"))!;
    const part = { start: 10, from: 1, to: 6 };
    const clip: Clip = { path: at("once.mp4"), seconds, width, height, picture: true, sound: "off", speed: 1, range: [1, 6], parts: [part], quotes: [] };
    const t = busiest(clip, part);
    assert.ok(t > 12 && t < 12.6, `${t}: the flash is on screen from 12 to 12.6`);
    assert.equal(busiest(clip, { start: 10, from: 4, to: 6 }), 11, "the middle, where nothing happens");
  });

  it("stay together with the sound in the finished video, and are as loud as the voice", () => {
    const { nv, folder: here } = commands({ "a.md": `---\nvoice: none\nsize: 640x360\ncaptions: off\n---\n## title: Hm?\n\nA beep.\n\n## clip: Beeps\nfile: ${at("beeps.mp4")}\nfrom: 0.5\nto: 4.5\nframe: full\n\nListen. {play} Good.\n` });
    const { status, out } = nv("build", "a.md");
    assert.equal(status, 0, out);
    const [, start] = /@([\d.]+)/.exec(JSON.parse(readFileSync(join(here, ".nv/a/report.json"), "utf8")).scenes[1].clip[0])!;
    const raw = (...args: string[]) => spawnSync(ffmpegPath(), ["-v", "error", "-i", join(here, "a.mp4"), ...args, "-"], { maxBuffer: 2 ** 28 }).stdout;
    const light = raw("-vf", "scale=1:1,format=gray", "-f", "rawvideo");
    const pcm = raw("-vn", "-ac", "1", "-ar", "48000", "-f", "s16le");
    for (const second of [1, 2, 3, 4]) {
      const wanted = Number(start) + second - 0.5;
      const flash = [...light].findIndex((x, i) => i / 30 > wanted - 0.4 && x > 150) / 30;
      let beep = Math.round((wanted - 0.4) * 48_000);
      while (Math.abs(pcm.readInt16LE(beep * 2)) < 1500) beep++;
      assert.ok(Math.abs(flash - wanted) < 0.035, `flash ${second} at ${flash}, wanted ${wanted}`);
      assert.ok(Math.abs(beep / 48_000 - wanted) < 0.02, `beep ${second} at ${beep / 48_000}, wanted ${wanted}`);
    }
    assert.ok(peak(join(here, "a.mp4")) < -1, `peaks at ${peak(join(here, "a.mp4"))} dB: some players distort above -1`);
    assert.equal(nv("page", "a.md").status, 0);
    assert.match(readFileSync(join(here, "a-page/index.html"), "utf8"), /<p>Listen\.<\/p><div class="nv-clip">A recording plays \(4 seconds\)\.<\/div><p>Good\.<\/p>/);
  });
});

describe("files that somebody else made", tools, () => {
  const { nv, folder: here } = commands({ "demo.md": "## title: Hm?\n\nSomething short.\n", "talk.md": "## clip: A talk\nfile: talk.mp4\n\nListen.\n", "notes.md": "Nothing to do with it.\n" });
  const size = (name: string) => statSync(join(here, name)).size;
  before(() => {
    beeps();
    for (const name of ["demo.mp4", "talk.mp4", "own.mp4"]) copyFileSync(at("beeps.mp4"), join(here, name));
    writeFileSync(join(here, "own.png"), "a picture");
  });
  it("are never replaced by a video, least of all what the video is made of", () => {
    for (const command of ["check", "build"]) for (const [script, message] of [["demo.md", /demo\.mp4 is already there and was not made by nv.*--out/], ["talk.md", /overwrite talk\.mp4, which it is made of. Rename that file to talk-clip\.mp4/]] as const) {
      const { status, out } = nv(command, script);
      assert.equal(status, 2, out);
      assert.match(out, message);
    }
    assert.deepEqual([size("demo.mp4"), size("talk.mp4")], [size("own.mp4"), size("own.mp4")]);
  });
  it("are never replaced by a picture or a recording", () => {
    for (const [args, message] of [[["shot", "x.html", "own.png"], /own\.png is already there/], [["record", "x.html", "own.mp4"], /own\.mp4 is already there/], [["record", "x.html", "notes.mp4"], /notes\.md makes a video.*notes-clip\.mp4/]] as [string[], RegExp][]) {
      const { status, out } = nv(...args);
      assert.equal(status, 2, out);
      assert.match(out, message);
    }
    assert.equal(readFileSync(join(here, "own.png"), "utf8"), "a picture");
  });
  it("do not stand in the way of a video from here", () => {
    writeFileSync(join(here, "new.md"), "---\nvoice: none\nsize: 320x320\nfps: 10\n---\n## title: Hm?\n\nShort.\n");
    for (let i = 0; i < 2; i++) assert.equal(nv("build", "new.md").status, 0);
    // also when the folder with the work is gone
    renameSync(join(here, ".nv"), join(here, "gone"));
    const { status, out } = nv("build", "new.md");
    assert.equal(status, 0, out);
    mkdirSync(join(here, "site"));
    writeFileSync(join(here, "site", "index.html"), "<h1>My page</h1>");
    assert.match(nv("page", "new.md", "--out", "site").out, /index\.html is already there/);
    for (let i = 0; i < 2; i++) assert.equal(nv("page", "new.md", "--out", ".").status, 0);
  });
});

it("a mark on a recorded page stays with its target until the page moves", () => {
  const button = { tag: "button", id: "go", classes: [], text: "Go", mark: "", x: 10, y: 10, w: 40, h: 20 };
  const info = { url: "", title: "", width: 100, height: 100, scale: 1, elements: [button], steps: [{ t: 1, step: "click=#go" }, { t: 3, step: "scroll=200" }], states: [{ t: 0, elements: [button] }, { t: 2, elements: [button, { ...button, id: "new", text: "New" }] }, { t: 4, elements: [{ ...button, y: 60 }] }] };
  assert.deepEqual([follow(info, "#go", 0.5).until, follow(info, "#go", 3.9).until], [3, 3]);
  assert.equal((follow(info, "#go", 4.5).at as { y: number }).y, 60);
  assert.equal(typeof follow(info, "#new", 1.2).at, "object", "a mark may come a moment before its target");
  assert.equal(typeof follow(info, "#new", 0.1).at, "string");
});
it("its label goes along when the camera moves on", drawing, async (t) => {
  // the camera comes near for the mark, and for the step it looks at the whole page again
  make("-f", "lavfi", "-i", "color=white:s=1280x720:r=10:d=6", at("page.mp4"));
  const button = { tag: "button", id: "save", classes: [], text: "Save", mark: "", x: 200, y: 180, w: 70, h: 40 };
  writeFileSync(at("page.mp4.json"), JSON.stringify({ url: "", title: "", width: 1280, height: 720, scale: 1, elements: [button], steps: [{ t: 3, step: "scroll=200" }], states: [{ t: 0, elements: [button] }, { t: 4, elements: [button] }] }));
  const { video, plan } = planned(`---\nvoice: none\n---\n## clip: Shop\nfile: ${at("page.mp4")}\n- 1.5-5.5 box "Save" | Keeps it\n\n`);
  const composer = await Composer.open(video, plan, 1280, 720);
  t.after(() => composer.close());
  const [scene] = video.scenes;
  /** How large the page is drawn, and how far the label stands from what it names. */
  const look = async (second: number) => {
    await composer.show(scene.clip!.parts[0].start + second);
    const screen = composer.pen.areas.get("screen")!;
    const label = composer.pen.drawn.find(({ text }) => text === "Keeps it");
    const k = screen.w / 1280;
    if (!label) return undefined;
    return { k, x: label.x, y: label.y, gap: Math.hypot(Math.max(0, label.x - (screen.x + 270 * k), screen.x + 200 * k - label.x - label.w), Math.max(0, label.y - (screen.y + 220 * k), screen.y + 180 * k - label.y - label.h)) };
  };
  const [near, far] = [(await look(2.5))!, (await look(5))!];
  assert.ok(near.k > far.k * 1.2, `the camera moves from ${near.k} to ${far.k}`);
  assert.ok(near.gap < 80 && far.gap < 80, `${near.gap} and ${far.gap} px away`);
  // it is there while the camera still comes near, and stands still; then it glides once and stands still again
  const places: { x: number; y: number }[] = [];
  for (let n = 0; n <= 50; n++) places.push(...[await look(n / 10)].flatMap((place) => place ?? []));
  const steps = places.slice(1).map(({ x, y }, i) => Math.hypot(x - places[i].x, y - places[i].y));
  const moves = steps.flatMap((step, i) => (step > 0.5 ? [i] : []));
  const way = Math.hypot(far.x - near.x, far.y - near.y);
  assert.ok(way > 30 && Math.max(...steps) < way / 3, `${way} px, at most ${Math.max(...steps)} at once`);
  assert.ok(moves[0] > 5 && moves.at(-1)! - moves[0] === moves.length - 1, `it moves at ${moves}`);
});

describe("the screen", () => {
  // never the real one: nobody who runs the tests expects to be recorded
  it("is taken with what each system has", () => {
    assert.deepEqual(grabber("win32", { window: "My app", sound: "Stereo Mix" }).filter((x) => /=/.test(x)), ["title=My app", "audio=Stereo Mix"]);
    assert.ok(grabber("darwin", { sound: "BlackHole 2ch" }).includes("Capture screen 0:BlackHole 2ch"));
    assert.ok(grabber("linux", {}).includes("x11grab"));
    assert.throws(() => grabber("darwin", { window: "My app" }), /Windows only/);
  });
  it("can be off limits", () => {
    const { nv } = commands({});
    process.env.NV_SCREEN = "off";
    for (const args of [["record", "screen", "a.mp4", "--seconds", "1"], ["shot", "screen", "a.png"], ["shot", "https://example.com", "--login"]]) {
      const { status, out } = nv(...args);
      assert.equal(status, 2);
      assert.match(out, /off limits/);
    }
  });
  it("has sound only where an input carries it, and never takes a microphone for that", () => {
    const windows = '[dshow @ 1] "HD Webcam" (video)\n[dshow @ 1] "Microphone (Realtek)" (audio)\n[dshow @ 1]   Alternative name "@device_cm_{33D9}"\n[dshow @ 1] "Stereo Mix (Realtek)" (audio)\n';
    const mac = "[AVFoundation indev @ 1] AVFoundation video devices:\n[AVFoundation indev @ 1] [0] FaceTime HD Camera\n[AVFoundation indev @ 1] AVFoundation audio devices:\n[AVFoundation indev @ 1] [0] MacBook Pro Microphone\n[AVFoundation indev @ 1] [1] BlackHole 2ch\n";
    assert.deepEqual(soundInputs("win32", () => windows), ["Microphone (Realtek)", "Stereo Mix (Realtek)"]);
    assert.equal(loopback(soundInputs("win32", () => windows)), "Stereo Mix (Realtek)");
    assert.equal(loopback(soundInputs("darwin", () => mac)), "BlackHole 2ch");
    assert.equal(loopback(["Microphone (Realtek)", "MacBook Pro Microphone", "alsa_input.pci-0000.analog-stereo"]), undefined);
    assert.equal(loopback(["alsa_input.pci-0000.analog-stereo", "alsa_output.pci-0000.analog-stereo.monitor"]), "alsa_output.pci-0000.analog-stereo.monitor");
  });
  it("becomes a file that can be shown", tools, async () => {
    const lines: string[] = [];
    await recordScreen(at("screen.mp4"), ["-f", "lavfi", "-i", "testsrc2=s=641x361:r=30", "-f", "lavfi", "-i", "sine=440"], 1, (line) => lines.push(line));
    assert.deepEqual({ ...probe(at("screen.mp4")), seconds: 1 }, { seconds: 1, width: 640, height: 360, picture: true, sound: true });
    assert.match(lines[0], /with sound/);
    await assert.rejects(recordScreen(at("screen.mp4"), ["-f", "lavfi", "-i", "testsrc2"], 1, () => {}), /already there/);
    await recordScreen(at("mute.mp4"), ["-f", "lavfi", "-i", "testsrc2=s=640x360:r=30"], 1, (line) => lines.push(line));
    assert.match(lines[1], /without sound/);
    await assert.rejects(recordScreen(at("x.wav"), ["-f", "lavfi", "-i", "testsrc2"], 1, () => {}), /no input with the sound/);
    assert.ok(!existsSync(at("x.wav")));
    assert.match(ask(["-i", at("screen.mp4")]), /bt709/);
  });
});

it("the packages that a bare Linux lacks are named as its archive names them", () => {
  const names = { "libnss3.so": "libnss3", "libsmime3.so": "libnss3", "libnspr4.so": "libnspr4", "libasound.so.2": "libasound2", "libXfixes.so.3": "libxfixes3", "libdbus-1.so.3": "libdbus-1-3", "libpango-1.0.so.0": "libpango-1.0-0", "libatk-1.0.so.0": "libatk1.0-0", "libatk-bridge-2.0.so.0": "libatk-bridge2.0-0", "libgio-2.0.so.0": "libglib2.0-0", "libX11.so.6": "libx11-6", "libgssapi_krb5.so.2": "libgssapi-krb5-2" };
  for (const [file, name] of Object.entries(names)) assert.equal(packageOf(file), name);
});

describe("an archive", () => {
  /** The smallest archive that has these files; a mode of 0o120777 is a link. */
  const zip = (files: [name: string, body: string, mode: number, packed: boolean][]) => {
    const [bodies, table]: Buffer[][] = [[], []];
    let offset = 0;
    for (const [name, text, mode, packed] of files) {
      const [raw, title] = [Buffer.from(text), Buffer.from(name)];
      const body = packed ? deflateRawSync(raw) : raw;
      const head = Buffer.alloc(30);
      head.writeUInt32LE(0x04034b50, 0);
      head.writeUInt16LE(title.length, 26);
      const entry = Buffer.alloc(46);
      entry.writeUInt32LE(0x02014b50, 0);
      for (const [value, place] of [[packed ? 8 : 0, 10], [title.length, 28], [mode, 40]]) entry.writeUInt16LE(value, place);
      for (const [value, place] of [[crc32(raw), 16], [body.length, 20], [raw.length, 24], [offset, 42]]) entry.writeUInt32LE(value, place);
      bodies.push(head, title, body);
      table.push(entry, title);
      offset += 30 + title.length + body.length;
    }
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(files.length, 10);
    end.writeUInt32LE(offset, 16);
    return Buffer.concat([...bodies, ...table, end]);
  };
  it("is unpacked with its folders and programs", () => {
    const into = temporary();
    unzip(zip([["a/run.sh", "echo hi\n", 0o100755, false], ["a/b/long.txt", "yes ".repeat(5000), 0o100644, true]]), into);
    assert.equal(readFileSync(join(into, "a/b/long.txt"), "utf8"), "yes ".repeat(5000));
    if (process.platform !== "win32") assert.equal(spawnSync(join(into, "a/run.sh"), { shell: true, encoding: "utf8" }).stdout, "hi\n");
  });
  it("cannot write outside its folder", () => {
    for (const name of ["../evil.txt", "a/../../evil.txt", "/evil.txt", "C:/evil.txt"]) assert.throws(() => unzip(zip([[name, "x", 0o100644, false]]), temporary()), /outside/, name);
    assert.throws(() => unzip(zip([["a/link", "../../evil", 0o120777, false]]), temporary()), /leaves it/);
  });
  const links = (() => {
    try {
      const place = temporary();
      writeFileSync(join(place, "x"), "");
      symlinkSync("x", join(place, "y"));
      return {};
    } catch {
      return { skip: "links need more rights on this Windows" };
    }
  })();
  it("keeps the links that programs for macOS are made of", links, () => {
    const into = temporary();
    unzip(zip([["app/1/file", "here", 0o100644, false], ["app/now", "1", 0o120777, false]]), into);
    assert.equal(readFileSync(join(into, "app/now/file"), "utf8"), "here");
  });
});
