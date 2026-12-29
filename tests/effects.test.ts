import assert from "node:assert/strict";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { type Sound, readWav, writeWav } from "../narrated-video/scripts/lib/audio.ts";
import { type Effect, SOUND_NAMES, effectsOf, mix } from "../narrated-video/scripts/lib/effects.ts";
import { drawing, errors, planned, temporary } from "./tools.ts";

const story = (settings = "") => `---
approach: entertaining
${settings}---

## title: A thief is coming | Now what?

There is a thief in our street tonight.

## stage: The door
bg: street
world: real
- 🙂 Sam at 20
- 🚪 Door at 80
- 🦝 Thief at 45
- 🔑 Key at 45,30 hidden

Sam sleeps. {Key: show} The thief has found a key. {Thief: to Door} He walks to the door. {Door: stamp "Access denied"} But the door stays shut. {Sam: swap 😃} Sam is happy.

## recap: Remember
- 🔒 Lock the door
- 🔑 Keep the key

Lock the door. And keep the key.
`;
const names = (source: string) => effectsOf(planned(source).video).map(({ name }) => name);

describe("sound effects", () => {
  it("follow what happens on screen, in order and never two at once", () => {
    const effects = effectsOf(planned(story()).video);
    const heard = effects.map(({ name }) => name);
    for (const name of ["pop", "steps", "thud", "plip", "bell"] as const) assert.ok(heard.includes(name), `${name} is missing in ${heard.join(" ")}`);
    effects.forEach(({ t }, i) => assert.ok(!i || t - effects[i - 1].t >= 0.14, `${t.toFixed(2)} s`));
  });
  it("tell a new world or a new chapter from the next scene", () => {
    const scene = (kind: string, lines = "") => `## ${kind}: Something\n${lines}\nSome words are said here.\n`;
    const world = (name: string) => `world: ${name}\n- 🙂 Sam at 20\n`;
    const count = (...scenes: string[]) => names(`---\nsounds: on\n---\n${scenes.join("\n")}`).filter((name) => name === "whoosh").length;
    assert.equal(count(scene("stage", world("metaphor")), scene("stage", world("metaphor")), scene("stage", world("metaphor"))), 0);
    assert.equal(count(scene("stage", world("metaphor")), scene("stage", world("real")), scene("stage", world("real"))), 1);
    assert.equal(count(scene("stage", world("real")), scene("recap", "- 🔑 A key\n"), scene("stage", world("real"))), 0);
    assert.equal(count(scene("title"), scene("title"), scene("title")), 1, "a chapter in the middle, not the end");
  });
  it("come with the entertaining approach, and on request", () => {
    assert.equal(planned(story()).video.settings.sounds, "on");
    assert.equal(planned(story("sounds: off\n")).video.settings.sounds, "off");
    assert.equal(planned(story().replace("entertaining", "technical")).video.settings.sounds, "off");
    assert.equal(planned(story("sounds: on\n").replace("entertaining", "technical")).video.settings.sounds, "on");
  });
  it("let people walk and things slide", () => {
    assert.ok(names(story()).includes("steps"));
    assert.ok(!names(story().replace("{Thief: to Door}", "{Key: to Door}")).includes("steps"));
  });

  const rate = 24000;
  const loud = (samples: Float32Array) => Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
  /** Two seconds of something as loud as a voice, then silence. */
  const voice = (): Sound => ({ rate, samples: Float32Array.from({ length: rate * 5 }, (_, i) => (i < rate * 2 ? 0.37 * Math.sin((2 * Math.PI * 180 * i) / rate) : 0)) });
  const everything = SOUND_NAMES as Effect["name"][];
  it("stay well below the voice", () => {
    for (const name of everything) {
      const { samples } = mix(voice(), [{ t: 3, name, pitch: 660, weight: 1 }]);
      const size = rate * 0.05;
      let most = 0;
      for (let at = rate * 3; at + size < samples.length; at += size / 2) most = Math.max(most, loud(samples.subarray(at, at + size)));
      const below = 20 * Math.log10(loud(voice().samples.subarray(0, rate * 2)) / most);
      assert.ok(below >= 3.5 && below < 40, `${name}: ${below.toFixed(1)} dB below the voice`);
      assert.ok(samples.every(Number.isFinite), name);
    }
  });
  it("have overtones by which one knows them: a horn is no busy signal", () => {
    /** How bright it is: high tones change faster from one moment to the next than low ones. */
    const bright = (name: Effect["name"]) => {
      const { samples } = mix({ rate, samples: new Float32Array(rate * 2) }, [{ t: 0, name, pitch: 0, weight: 1 }]);
      return samples.reduce((sum, x, i) => sum + (x - (samples[i - 1] ?? 0)) ** 2, 0) / samples.reduce((sum, x) => sum + x * x, 0);
    };
    assert.ok(bright("horn") > 0.15, `${bright("horn")}`);
  });
  it("are as loud where nobody speaks, or hardly ever", () => {
    const bell = ({ samples }: Sound) => mix({ rate, samples }, [{ t: 3, name: "bell", pitch: 880, weight: 1 }]).samples.subarray(rate * 3, rate * 4);
    const [talk, silence] = [voice(), { rate, samples: new Float32Array(rate * 60) }];
    const word = { rate, samples: silence.samples.map((x, i) => (i < rate ? talk.samples[i] : x)) };
    assert.deepEqual([bell(silence), bell(word)], [bell(talk), bell(talk)]);
  });
  it("are the same in every build, leave the voice alone, and end with the video", () => {
    const effects = everything.map((name, i) => ({ t: 2.4 + i * 0.1, name, pitch: 500, weight: 1 }));
    const [a, b] = [mix(voice(), effects), mix(voice(), effects)];
    assert.deepEqual(a.samples, b.samples);
    assert.equal(a.samples.length, voice().samples.length);
    assert.deepEqual(a.samples.subarray(0, rate * 2), voice().samples.subarray(0, rate * 2));
  });
});

describe("a sound that the narration asks for", () => {
  const asks = (mark: string, settings = "sounds: off\n") => story(settings).replace("But the door", `${mark} But the door`);
  it("comes with the next word, also when nothing else makes a sound", () => {
    const { video, plan } = planned(asks("{sound: wrong}"));
    const [sound, ...others] = effectsOf(video);
    assert.deepEqual([sound.name, others.length], ["wrong", 0]);
    assert.ok(Math.abs(sound.t - plan.words.findLast(({ w }) => w === "But")!.s) < 0.05);
    // what would be heard at the same time makes way
    const all = effectsOf(planned(asks("{sound: wrong}", "")).video);
    assert.ok(all.some(({ name }) => name === "wrong") && all.length > 4);
    all.forEach(({ t }, i) => assert.ok(!i || t - all[i - 1].t >= 0.14, `${t.toFixed(2)} s`));
  });
  it("has to exist", () => {
    assert.match(errors(asks("{sound: meow}")).join(), /^mark: \{sound: meow\}: no sound "meow" Fix: use a file, or pop bell .*\bcash\b/);
    assert.match(errors(asks("{sound: meow.wav}")).join(), /^mark: \{sound: meow\.wav\}: no file meow\.wav \(looked in /);
  });
  it("does not make a scene shorter in which nobody speaks", () => {
    const long = (mark: string) => {
      const { video } = planned(`## title: One\n\nHere we go.\n\n## list: Three planets\n- Mars\n- Jupiter\n- Neptune\n\n${mark}\n\n## title: End\n\nThat is all.\n`);
      return [video.scenes[1].end - video.scenes[1].start, ...video.scenes[1].items.map(({ cue }) => cue - video.scenes[1].start)];
    };
    const [without, with_] = [long(""), long("{sound: ticks}")];
    assert.ok(with_.every((x, i) => Math.abs(x - without[i]) < 0.35), `${without} ${with_}`);
  });
  it("is heard to its end, or fades with the picture", drawing, () => {
    const folder = temporary();
    const rate = 24000;
    writeWav(join(folder, "applause.wav"), { rate, samples: Float32Array.from({ length: rate * 10 }, (_, i) => 0.1 * Math.sin((2 * Math.PI * 900 * i) / rate)) });
    const end = (mark: string) => {
      const { plan, video } = planned(`## title: One\n\nHere we go, and that is all. ${mark}\n`, join(folder, "a.md"));
      return { duration: plan.duration, sounds: effectsOf(video), from: video.scenes[0].sounds[0]?.t ?? 0 };
    };
    const [none, short, long] = [end(""), end("{sound: applause.wav 3}"), end("{sound: applause.wav}")];
    assert.ok(short.duration >= short.from + 3 && short.duration < short.from + 3.6, JSON.stringify(short));
    // not for ever
    assert.ok(long.duration - none.duration > 3.5 && long.duration - none.duration < 4.5, `${none.duration} ${long.duration}`);
    const { samples } = mix({ rate, samples: new Float32Array(Math.round(long.duration * rate)) }, long.sounds);
    const level = (from: number, to: number) => Math.max(...samples.subarray(Math.round((long.duration + from) * rate), Math.round((long.duration + to) * rate)).map(Math.abs));
    assert.ok(level(-0.05, 0) < level(-2, -1.5) / 10 && level(-0.7, -0.5) < level(-2, -1.5) * 0.7, [level(-2, -1.5), level(-0.7, -0.5), level(-0.05, 0)].join());
  });
  it("begins with the first picture of a scene, if it stands under its title", drawing, () => {
    const folder = temporary();
    writeWav(join(folder, "trains.wav"), { rate: 24000, samples: Float32Array.from({ length: 24000 * 20 }, (_, i) => 0.1 * Math.sin(i / 9)) });
    const film = (option: string) => planned(`## title: One\n\nHere is one, and there is time enough to read it.\n\n## title: Two\n${option}\n\nHere is two, and that is all.\n`, join(folder, "a.md"));
    const { video, plan, codes } = film("sound: trains.wav");
    assert.deepEqual([video.scenes[1].sounds, codes], [[{ name: join(folder, "trains.wav"), seconds: 20, t: video.scenes[1].start, db: 0 }], []]);
    assert.deepEqual(film("sound: trains.wav 5 -12dB").video.scenes[1].sounds.map(({ seconds, db }) => [seconds, db]), [[5, -12]]);
    assert.equal(plan.duration, film("").plan.duration, "the film does not wait for its end");
    assert.match(errors("## title: One\nsound: bell\n\nHere is one.\n").join(), /^file: sound: no file bell .*use \{sound: NAME\}/);
  });
  it("may be computed by the script's own code, once, and again after a change", () => {
    const folder = temporary();
    const file = join(folder, "a.md");
    const code = (text: string) => writeFileSync(join(folder, "bells.ts"), text);
    const film = (what: string) => `## title: One\n\nHere is one. {sound: ${what}} And here is a second one.\n`;
    const made = () => planned(film("bells.ts#ring"), file).video.scenes[0].sounds[0].name;
    code('import { HIGH } from "./tones.ts";\nexport const ring = { seconds: 1.5, wave: (t: number) => 40 * Math.sin(2 * Math.PI * HIGH * t) };\nexport const steps = { rate: 8000, samples: Array.from({ length: 4000 }, (_, i) => Math.sin(i)) };\nexport const broken = { seconds: 1, wave: (t: number) => Math.sqrt(0.5 - t) };\n');
    writeFileSync(join(folder, "tones.ts"), "export const HIGH = 880;\n");
    const first = made();
    assert.ok(existsSync(first) && first.startsWith(join(folder, ".nv", "_sounds")), first);
    const { rate, samples } = readWav(first);
    assert.ok(Math.abs(samples.length / rate - 1.5) < 0.01);
    const top = Math.max(...samples.map(Math.abs));
    assert.ok(top > 0.78 && top < 0.82 && Math.abs(samples.at(-1)!) < 0.01, "as high as any other, and it ends without a crack");
    assert.equal(made(), first, "the same code, the same sound");
    // what it imports is a part of it
    writeFileSync(join(folder, "tones.ts"), "export const HIGH = 440;\n");
    assert.notEqual(made(), first);
    assert.equal(planned(film("bells.ts#steps"), file).codes.length, 0);
    assert.equal(readdirSync(join(folder, ".nv", "_sounds")).length, 3);
    const wrong = (what: string) => errors(film(what), file).join();
    assert.match(wrong("bells.ts#rung"), /^sound: bells\.ts exports no sound "rung"\. Write: export const rung = /);
    assert.match(wrong("bells.ts#broken"), /bells\.ts#broken is no number at 0\.500 s/);
    assert.match(wrong("gone.ts#ring"), /no file gone\.ts/);
    writeFileSync(join(folder, "bad.ts"), "export const ring = {{;\n");
    assert.match(wrong("bad.ts#ring"), /bad\.ts cannot be loaded: /);
  });
  it("leaves the marks of a thing with that name alone", () => {
    const { video } = planned("## stage: The band\n- 🔊 Sound at 30\n- 🙂 Sam at 70\n\nHere is Sam. {Sound: hop} The band plays.\n");
    assert.deepEqual([video.scenes[0].sounds.length, video.scenes[0].items[0].acts.map(({ verb }) => verb)], [0, ["hop"]]);
  });
  it("may be a file, as loud as the voice, and as long as it is or as it says", drawing, () => {
    const folder = temporary();
    const rate = 24000;
    // two seconds, forty times quieter than a voice
    writeWav(join(folder, "bark.wav"), { rate, samples: Float32Array.from({ length: rate * 2 }, (_, i) => 0.004 * Math.sin((2 * Math.PI * 900 * i) / rate)) });
    const voice = Float32Array.from({ length: rate * 6 }, (_, i) => (i < rate * 2 ? 0.37 * Math.sin((2 * Math.PI * 180 * i) / rate) : 0));
    const play = (mark: string) => {
      const [sound] = effectsOf(planned(asks(mark), join(folder, "a.md")).video);
      assert.deepEqual([sound.name, sound.path], ["file", join(folder, "bark.wav")]);
      const { samples } = mix({ rate, samples: voice }, [{ ...sound, t: 3 }]);
      return (from: number, to: number) => Math.sqrt(samples.subarray(from * rate, to * rate).reduce((sum, x) => sum + x * x, 0) / ((to - from) * rate));
    };
    const [half, whole] = [play("{sound: bark.wav 0.5}"), play("{sound: bark.wav}")];
    assert.ok(half(3, 3.3) > 0.02 && whole(3, 3.3) > 0.02, `${half(3, 3.3)} ${whole(3, 3.3)}`);
    assert.equal(half(3.55, 6), 0);
    assert.ok(whole(4.5, 4.9) > 0.02, `${whole(4.5, 4.9)}`);
    assert.equal(whole(5.05, 6), 0);
    // a shrill sound of the same strength is heard as louder, so it gets less
    for (const [name, hertz] of [["low", 300], ["high", 3000]] as const) writeWav(join(folder, `${name}.wav`), { rate, samples: Float32Array.from({ length: rate }, (_, i) => 0.1 * Math.sin((2 * Math.PI * hertz * i) / rate)) });
    const [low, high] = ["low", "high"].map((name) => mix({ rate, samples: voice }, [{ t: 3, name: "file", path: join(folder, `${name}.wav`), pitch: 0, weight: 9 }]).samples.subarray(3 * rate, 4 * rate).reduce((sum, x) => sum + x * x, 0));
    const less = 10 * Math.log10(low / high);
    assert.ok(less > 2.5 && less < 5, `${less.toFixed(1)} dB`);
    // a file that turns out to be broken is no silence
    assert.throws(() => mix({ rate, samples: voice }, [{ t: 3, name: "file", path: join(folder, "none.wav"), pitch: 0, weight: 9 }]), /no sound can be read from .*none\.wav/);
  });
});
