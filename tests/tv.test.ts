// What television does: an audience, stings, several cameras, split screens, words and frames over the picture, postcards, and its formats.
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { airOf } from "../narrated-video/scripts/lib/cinema.ts";
import { effectsOf, mix } from "../narrated-video/scripts/lib/effects.ts";
import { help } from "../narrated-video/scripts/lib/help.ts";
import { lintPicture } from "../narrated-video/scripts/lib/lint.ts";
import { Problems } from "../narrated-video/scripts/lib/problems.ts";
import { AUDIENCE, MACHINES, STINGS } from "../narrated-video/scripts/lib/studio.ts";
import { FORMATS } from "../narrated-video/scripts/lib/styles.ts";
import { SKILL, drawing, errors, planned, staged } from "./tools.ts";

const stage = (said: string, more = "", top = "") => `${top && `---\n${top}\n---\n`}## stage: The late order\nbg: kitchen\n${more}- 👩‍🍳 Cook at 25\n- 🙂 Guest at 75\n- 🕯️ Candle at 50\n\n${said}\n`;

describe("the audience", () => {
  const said = (mark: string) => `Here is the cook, and she has forgotten the soup. ${mark} The guest looks at the empty plate.`;
  const heard = (mark: string, more = "", top = "") => {
    const { video, plan } = planned(stage(said(mark), more, top));
    return { sounds: video.scenes[0].sounds, words: plan.words, all: effectsOf(video), long: plan.duration, start: video.scenes[0].start };
  };
  it("laughs, claps and gasps at its mark, and whoever speaks waits for it", () => {
    const [without, laugh, short, claps] = ["", "{laugh}", "{chuckle}", "{applause}"].map((mark) => heard(mark));
    const next = ({ words }: ReturnType<typeof heard>) => words.findLast(({ w }) => w === "The")!.s;
    assert.deepEqual(laugh.sounds.map(({ name }) => name), ["laugh"]);
    assert.ok(next(laugh) - next(without) > 1 && next(laugh) - next(without) < 2.2, `${next(laugh) - next(without)} s for a laugh`);
    assert.ok(next(short) < next(laugh) && next(claps) > next(laugh), "and longer for applause");
    // it begins while the last word can still be heard in the room, and not with the next one
    const soup = laugh.words.find(({ w }) => w === "soup.")!;
    assert.ok(laugh.sounds[0].t > soup.s && laugh.sounds[0].t < soup.e + 0.35, `${soup.e}, ${laugh.sounds[0].t}`);
  });
  it("goes by many names, and is heard even where sounds are off", () => {
    for (const [mark, name] of [["laughs", "laugh"], ["laugh track", "laugh"], ["clapping", "applause"], ["awww", "aww"], ["ooh", "ooh"], ["gasps", "gasp"], ["crickets", "crickets"], ["cheers", "cheer"]]) assert.deepEqual(heard(`{${mark}}`, "", "sounds: off").sounds.map(({ name }) => name), [name], mark);
  });
  it("does not make anybody wait who asks for the sound alone", () => {
    const next = (mark: string) => heard(mark).words.findLast(({ w }) => w === "The")!.s;
    assert.ok(Math.abs(next("{sound: laugh}") - next("")) < 0.05);
  });
  it("leaves an item its name", () => {
    const { video } = planned(stage("Here is the cook. {Applause: hop} And there is some applause.").replace("Candle at 50", "Applause at 50"));
    assert.deepEqual([video.scenes[0].sounds.length, video.scenes[0].items[2].acts.length], [0, 1]);
  });
});

describe("a sting", () => {
  const names = (text: string, more = "", top = "") => planned(stage(text, more, top)).video.scenes[0].sounds.map(({ name }) => name);
  it("is a few notes for what has just happened", () => {
    for (const name of Object.keys(STINGS)) assert.deepEqual(names(`Here is the cook. {sting: ${name}} And the soup is gone.`), [name]);
    assert.deepEqual(["{sting}", "{sting: sad trombone}", "{sting: dun dun dun}", "{sting: flashback}"].flatMap((mark) => names(`Here is the cook. ${mark} And the soup is gone.`)), ["doom", "fail", "doom", "harp"]);
    assert.deepEqual(["{doom}", "{fail}", "{News}"].flatMap((mark) => names(`Here is the cook. ${mark} And the soup is gone.`)), ["doom", "fail", "news"]);
    assert.match(errors(stage("Here. {sting: polka} And there."))[0], /^mark: \{sting: polka\}.* Fix: .*doom, suspense, comedy/);
  });
  it("opens a scene, and the voice comes in after it", () => {
    const [without, with_] = ["", "sting: news\n"].map((more) => planned(stage("Here is the cook, and the soup is gone.", more)));
    const { sounds, start } = with_.video.scenes[0];
    assert.deepEqual([sounds.map(({ name }) => name), sounds[0].t <= start + 0.5], [["news"], true]);
    assert.ok(with_.plan.words[0].s - without.plan.words[0].s > 1.2);
    // where nobody speaks it is heard as well
    const [quiet] = planned("## title: The end | of the soup\nsting: fail\n").video.scenes;
    assert.deepEqual(quiet.sounds.map(({ name, t }) => [name, t]), [["fail", quiet.start]]);
  });
});

describe("the sounds of a studio", () => {
  const rate = 24000;
  const all = { ...AUDIENCE, ...STINGS, ...MACHINES };
  const render = (name: string, rate_ = rate) => mix({ rate: rate_, samples: new Float32Array(rate_ * 6) }, [{ t: 0.2, name: name as "laugh", pitch: 1, weight: 1 }]).samples;
  it("begin and end without a crack, and nothing is louder than it should be", () => {
    const most = (samples: Float32Array) => samples.reduce((top, x) => Math.max(top, Math.abs(x)), 0);
    for (const [name, { seconds }] of Object.entries(all)) {
      const samples = render(name);
      const end = Math.round((0.2 + seconds) * rate);
      assert.ok(samples.every(Number.isFinite), name);
      assert.ok(most(samples) < 0.85, `${name} at ${most(samples)}`);
      assert.ok(most(samples.subarray(end - 40, end)) < 0.02, `the end of ${name}`);
      assert.equal(most(samples.subarray(end)), 0, `after ${name}`);
    }
  });
  it("are people who were really there, each named with where they come from", () => {
    const [file, notices] = [join(SKILL, "sounds/audience.mp3"), readFileSync(join(SKILL, "THIRD_PARTY_NOTICES.md"), "utf8")];
    // a few seconds of each are enough: what is large is fetched, not kept here
    assert.ok(statSync(file).size < 300_000, `${statSync(file).size} bytes`);
    assert.match(notices, /sounds\/audience\.mp3.*CC0/);
    const tool = readFileSync(join(SKILL, "../dev/audience.ts"), "utf8");
    const from = [...tool.matchAll(/(?:G|R)\d\d-\d\d-[A-Z][\w ]+|Crowd reactions[\w; ]+|sandermotions_applause-2/g)].map(([name]) => name);
    assert.ok(from.length >= 6, from.join());
  });
  it("laugh in another way each time, and with each of them something is heard at once", () => {
    const film = planned(stage("One. {laugh} Two. {laugh} Three. {gasp} Four. {laugh} Five. {laugh} And six."));
    const heard = effectsOf(film.video).filter(({ name }) => name === "laugh");
    assert.deepEqual(heard.map(({ pitch }) => pitch), [0, 1, 2, 3]);
    const takes = heard.map((laugh) => mix({ rate, samples: new Float32Array(rate * 4) }, [{ ...laugh, t: 0 }]).samples);
    const same = (a: Float32Array, b: Float32Array) => a.every((x, i) => x === b[i]);
    assert.ok(!same(takes[0], takes[1]) && !same(takes[1], takes[2]) && !same(takes[0], takes[2]), "three laughs");
    assert.ok(same(takes[0], takes[3]), "and then the first one again");
    const level = (some: Float32Array) => Math.sqrt(some.reduce((sum, x) => sum + x * x, 0) / some.length);
    for (const name of Object.keys(AUDIENCE)) for (const pitch of [0, 1, 2]) {
      const { samples } = mix({ rate, samples: new Float32Array(rate * 5) }, [{ t: 0, name: name as "laugh", pitch, weight: 1 }]);
      const loudest = Math.max(...Array.from({ length: 80 }, (_, i) => level(samples.subarray(i * rate * 0.05, (i + 1) * rate * 0.05))));
      assert.ok(level(samples.subarray(0, rate * 0.4)) > loudest / 25, `${name} ${pitch} begins late`);
    }
  });
  it("are the same people every time", () => assert.deepEqual(render("laugh"), render("laugh")));
});

/** Two people who talk, each with a voice. */
const TALK = `---
voices: Cook = af_heart, Guest = am_michael
sounds: on
---
## stage: The late order
bg: kitchen
CAMERA- 👩‍🍳 Cook at 25
- 🙂 Guest at 75
- 🕯️ Candle at 50

It is late, and the kitchen is nearly closed for the night, as it is every day at this time.

Cook: What can I do for you, now that everybody else has gone home?

Guest: I would like the soup of the day, please, if there is any of it left.

Cook: There is some of it left, but it is the soup of yesterday, I am afraid.

Guest: Then I would like that one, please, and a very large spoon to go with it.

And so the two of them had soup.
`;
const talk = (camera: string) => TALK.replace("CAMERA", camera);

describe("several cameras", drawing, () => {
  it("cut at a word, with nothing in between", async () => {
    const { composer, scenes: [scene], where } = await staged(stage("Here is the cook, who has been here since the morning. {cut Cook} She has forgotten the soup, and she knows it well enough. {cut wide} The guest looks at the empty plate."));
    const [near, wide] = scene.camera;
    assert.deepEqual(scene.camera.map(({ item, how }) => [item?.label, how]), [["Cook", "cut"], [undefined, "cut"]]);
    const seen = (t: number) => composer.seen(scene, scene.items[0], t)!;
    const [before, after, later] = [near.t - 0.04, near.t + 0.04, wide.t - 0.04].map(seen);
    assert.ok(after.w > before.w * 1.5, `${before.w} ${after.w}`);
    assert.deepEqual([Math.round(later.w), Math.round(later.x)], [Math.round(after.w), Math.round(after.x)], "and nothing moves after it");
    assert.ok(Math.abs(seen(wide.t + 0.04).w - before.w) < 1);
    // of a person the face and the hands, not the shoes
    assert.ok(after.y > 0 && after.y + after.h * 0.6 < 1000 && after.y + after.h > 1080, JSON.stringify(after));
    assert.ok(Math.abs(after.x + after.w / 2 - 960) < 200, JSON.stringify(after));
    assert.ok(where("Cook", near.t + 0.5) === undefined || where("Cook", near.t + 0.5)!.y > 1080);
  });
  it("go by the words that are used for them", () => {
    const looks = (mark: string) => planned(stage(`Here is the cook, and there is the guest. ${mark} And now something happens.`)).video.scenes[0].camera.map(({ item, also, how }) => [[item, ...(also ?? [])].map((one) => one?.label).join("+"), how]);
    for (const [mark, name, how] of [["cut Cook", "Cook", "cut"], ["cut to the Cook", "Cook", "cut"], ["close-up of Cook", "Cook", "cut"], ["close up on Guest", "Guest", "cut"], ["smash cut to Guest", "Guest", "cut"], ["cut Cook, Guest", "Cook+Guest", "cut"], ["wide", "", "cut"],
      ["wide shot", "", "cut"], ["cut out", "", "cut"], ["cut back", "", "cut"], ["whip Guest", "Guest", "whip"], ["whip pan to Guest", "Guest", "whip"], ["snap Cook", "Cook", "snap"], ["snap zoom on Cook", "Cook", "snap"], ["crash zoom Cook", "Cook", "snap"], ["zoom Cook", "Cook", undefined]] as const) assert.deepEqual(looks(`{${mark}}`), [[name, how]], mark);
    assert.match(errors(stage("Here. {cut Nobody} And there."))[0], /^mark: \{cut Nobody\} names no item Fix: items here: Cook, Guest, Candle/);
  });
  it("whip and snap in a third of a second, and only a whip smears what it passes", async () => {
    const film = async (mark: string) => {
      const { composer, scenes: [scene] } = await staged(stage(`Here is the cook, who has been here since the morning. {cut Cook} She has forgotten the soup, and she knows it well enough. {${mark}} And the guest looks at the empty plate, for quite a while.`));
      const t = scene.camera[1].t;
      const x = (t: number) => composer.seen(scene, scene.items[1], t)!.x;
      return { moved: [t + 0.1, t + 0.36, t + 0.6].map(x), before: x(t - 0.04) };
    };
    for (const mark of ["whip Guest", "snap Guest"]) {
      const { before, moved: [there, end, still] } = await film(mark);
      assert.ok(there < before - 60 && end < there - 100 && Math.abs(end - still) < 2, `${mark}: ${[before, there, end, still].map(Math.round)}`);
    }
    assert.ok(effectsOf(planned(stage("Here is the cook, and there is the guest. {whip Guest} And now something happens."), undefined).video).length === 0, "silent where sounds are off");
  });
  it("show all of the room first, and then whoever speaks", async () => {
    const { video, plan } = planned(talk("camera: cuts\n"));
    const [scene] = video.scenes;
    const looks = scene.camera.map(({ item, how, t }) => ({ who: item?.label ?? "all", how, t }));
    assert.ok(looks.every(({ how }) => how === "cut"));
    assert.deepEqual(looks.map(({ who }) => who), ["Cook", "Guest", "Cook", "all", "all"].slice(0, looks.length), JSON.stringify(looks));
    assert.ok(looks[0].t > scene.start + 2 && looks.every(({ t }, i) => !i || t - looks[i - 1].t >= 1.6), JSON.stringify(looks));
    // it comes just before the first word that they say
    const word = plan.words.find(({ w }) => w === "What")!;
    assert.ok(word.s - looks[0].t > 0 && word.s - looks[0].t < 0.4, `${word.s} ${looks[0].t}`);
    assert.equal(looks.at(-1)!.who, "all", "and in the end, all of it again");
  });
  it("leave the script its own marks, and go on by themselves before and after them", () => {
    const looks = (text: string) => planned(text).video.scenes[0].camera.map(({ item, how }) => `${how} ${item?.label ?? "all"}`);
    const [plain, whip] = [talk("camera: cuts\n"), talk("camera: cuts\n").replace("I am afraid.", "{whip Guest} I am afraid of that, you know.")].map(looks);
    assert.deepEqual(whip.slice(0, 4), ["cut Cook", "cut Guest", "cut Cook", "whip Guest"], `${plain} / ${whip}`);
    assert.equal(whip.at(-1), "cut all");
    // two cuts at once are one: the one that the script asks for
    const both = looks(talk("camera: cuts\n").replace("Guest: I would like", "Guest: I {snap Guest} would like"));
    assert.deepEqual(both.slice(0, 2), ["cut Cook", "snap Guest"], both.join());
  });
  it("miss nothing: whoever comes or walks is seen with the whole room", async () => {
    const { scenes: [scene] } = await staged(stage("Here is the cook, and she has been here since this morning, at least. The cook looks into the pot, and there is nothing in it. {Guest: show} A guest comes in. {Guest: to Cook} He walks over to her at once, and he is hungry. The cook thinks about that for a while.", "camera: cuts\n").replace("Guest at 75", "Guest at 75 hidden"));
    const [come, walk] = scene.items[1].acts.map(({ t }) => t);
    const seen = (t: number) => scene.camera.findLast((look) => look.t <= t)?.item?.label ?? "all";
    assert.ok(["all", "Guest"].includes(seen(come + 0.1)), seen(come + 0.1));
    assert.equal(seen(walk + 0.1), "all");
    assert.equal(seen(walk + 1), "all");
  });
  it("can be asked for at the top, where there is a room for it", () => {
    const { video } = planned(`---\ncamera: cuts\n---\n${stage("Here is the cook, who has been here since this morning, all alone. The guest is new here. And the candle is old.")}\n## stat: Nine\n- 9 | lives\n\nA cat has nine lives, and it needs every one of them.\n`);
    assert.deepEqual(video.scenes.map(({ drift, camera }) => [drift?.way, camera.length > 0]), [["cuts", true], [undefined, false]]);
    for (const words of ["cuts", "multi-camera", "multicam", "three cameras", "studio"]) assert.equal(planned(stage("Here is the cook.", `camera: ${words}\n`)).video.scenes[0].drift?.way, "cuts", words);
  });
});

/** The colour of the picture at a place, in thousandths of its width and height. */
const pixel = ({ surface }: { surface: { width: number; height: number; getContext(kind: "2d"): unknown } }, x: number, y: number): number[] => {
  const g = surface.getContext("2d") as CanvasRenderingContext2D;
  return [...g.getImageData(Math.round((surface.width * x) / 1000), Math.round((surface.height * y) / 1000), 1, 1).data].slice(0, 3);
};
const far = (a: number[], b: number[]) => Math.max(...a.map((x, i) => Math.abs(x - b[i])));

/** Where the names of a split screen are, under those who are seen in it. */
const tags = (composer: { draw(t: number): void; pen: { drawn: { text: string; layer: string; x: number; y: number; w: number; h: number }[] } }, t: number) => {
  composer.draw(t);
  return composer.pen.drawn.filter(({ layer }) => layer.startsWith("split")).map(({ text, x, y, w, h }) => ({ text, x: x + w / 2, y: y + h / 2 }));
};

describe("a split screen", drawing, () => {
  const said = "Here is the cook, and there is the guest, who has never been here. {split Cook, Guest} They are on the phone, and they talk for a long time about the soup. {split off} And here they are again, in one room.";
  it("shows some of them beside each other, each from near", async () => {
    const { composer, scenes: [scene] } = await staged(stage(said));
    const [open, shut] = scene.directions.map(({ t }) => t);
    assert.deepEqual(scene.directions.map(({ verb, items }) => [verb, items.map(({ label }) => label)]), [["split", ["Cook", "Guest"]], ["split", []]]);
    const [cook, guest] = tags(composer, open + 1);
    assert.deepEqual([cook.text, guest.text], ["Cook", "Guest"]);
    assert.ok(cook.x > 400 && cook.x < 560 && guest.x > 1360 && guest.x < 1520, `${cook.x} ${guest.x}`);
    assert.ok(cook.y < 960, "with their names above the captions");
    const line = (t: number) => (composer.draw(t), far(pixel(composer as never, 500, 200), [255, 255, 255]));
    assert.ok(line(open - 0.1) > 20 && line(open + 1) < 3 && line(shut + 0.8) > 20, `${line(open - 0.1)} ${line(open + 1)} ${line(shut + 0.8)}`);
    // each has a camera of its own: where there was a wall above somebody, there is the hat, or the head
    const over = (t: number) => (composer.draw(t), [pixel(composer as never, 250, 200), pixel(composer as never, 750, 200)]);
    const [wide, near] = [over(open - 0.1), over(open + 1)];
    assert.ok(far(wide[0], near[0]) > 20 && far(wide[1], near[1]) > 20, JSON.stringify([wide, near]));
    // and nobody has two names
    assert.equal(composer.pen.drawn.filter(({ text, kind, layer }) => kind === "text" && text === "Cook" && layer !== "caption").length, 1);
  });
  it("takes three or four of them, one above the other in an upright film", async () => {
    const three = stage("Here they are. {split Cook, Guest, Candle} All three of them, for a while, and nobody says a word.");
    const { composer, scenes: [scene] } = await staged(three);
    const at = scene.directions[0].t + 1;
    assert.deepEqual(tags(composer, at).map(({ text, x }) => [text, Math.floor(x / 640)]), [["Cook", 0], ["Guest", 1], ["Candle", 2]]);
    const upright = await staged(three, "1080x1920");
    const rows = tags(upright.composer, at).map(({ y }) => y);
    assert.ok(rows[0] < 640 && rows[1] > 640 && rows[1] < 1280 && rows[2] > 1280 - 300, rows.join());
  });
  it("says what is wrong with it", () => {
    assert.match(errors(stage("Here. {split Cook, Nobody} And there."))[0], /^mark: \{split Cook, Nobody\}: nothing is called "Nobody" Fix: items here: Cook, Guest, Candle/);
    assert.match(errors(stage("Here. {split Cook} And there."))[0], /^mark: \{split Cook\}.*Fix: .*\{split Cook, Guest\}/);
    assert.match(errors("## stat: Nine\n- 9 | lives\n\nA cat {split lives, lives} has nine.\n")[0], /^mark: .*split.*stage/);
  });
});

describe("two places at once", drawing, () => {
  const call = (bg: string) => stage("Here is the cook, and there is the guest. They are on the phone for a long time.").replace("bg: kitchen", `bg: ${bg}`);
  it("stand side by side behind whoever is on a stage", async () => {
    const sky = async (bg: string) => {
      const { composer } = await staged(call(bg));
      composer.draw(3);
      return [pixel(composer as never, 300, 250), pixel(composer as never, 700, 250), pixel(composer as never, 500, 250)];
    };
    const [both, kitchen, street] = [await sky("kitchen | street"), await sky("kitchen"), await sky("street")];
    assert.ok(far(both[0], kitchen[0]) < 4 && far(both[1], street[1]) < 6, JSON.stringify({ both, kitchen, street }));
    assert.ok(far(both[2], [255, 255, 255]) < 3, `no line between them: ${both[2]}`);
  });
  it("have to exist, both of them", () => {
    assert.deepEqual(errors(call("the kitchen | home")), []);
    assert.match(errors(call("kitchen | nowhere"))[0], /^option: bg: nowhere is no place/);
  });
});

type Filmed = Awaited<ReturnType<typeof staged>>["composer"];
/** What is written over the picture at a moment. */
const over = (composer: Filmed, t: number) => (composer.draw(t), composer.pen.drawn.filter(({ layer, alpha }) => layer === "overlay" && alpha > 0.3));
const texts = (composer: Filmed, t: number) => over(composer, t).map(({ text }) => text);
/** How many pictures a second of the film needs. */
const pictures = (composer: Filmed, t: number) => {
  let [now, count] = [t, 0];
  while (now < t + 1) [now, count] = [(composer.draw(now), Math.max(now + 1 / 30, composer.pen.clock.next)), count + 1];
  return count;
};

describe("an overlay", drawing, () => {
  const long = "Here is the cook, and there is the guest, and nothing happens here for a while, as it is on most nights.";
  it("makes the picture one that a camera has taken", async () => {
    const [plain, rec] = [await staged(stage(long)), await staged(stage(long, "overlay: rec\n"))];
    assert.deepEqual([texts(plain.composer, 3), texts(rec.composer, 3)], [[], ["REC", "0:00:03"]]);
    // its clock runs on, and yet not every picture is a new one
    assert.ok(texts(rec.composer, 5).includes("0:00:05"));
    assert.ok(pictures(rec.composer, 3) - pictures(plain.composer, 3) < 5, `${pictures(rec.composer, 3)} pictures a second`);
  });
  it("is known by the words that people use", () => {
    const words = { rec: "rec, camcorder, video camera", cctv: "cctv, security camera, surveillance", vhs: "vhs, home video, tape", nightvision: "night vision, infrared", viewfinder: "viewfinder, photo camera", binoculars: "binoculars", telescope: "telescope, spyglass", keyhole: "keyhole", live: "live, on air" };
    for (const [name, all] of Object.entries(words)) for (const word of all.split(", ")) assert.equal(planned(stage("Here.", `overlay: ${word}\n`)).video.scenes[0].overlay?.what, name, word);
    assert.match(errors(stage("Here.", "overlay: hologram\n"))[0], /^option: overlay: hologram\? Fix: rec, cctv, vhs, night vision/);
    assert.equal(planned(stage("Here.", "overlay: cctv | Back door, 2:14\n")).video.scenes[0].overlay?.text, "Back door, 2:14");
  });
  it("comes and goes at a word, and is there in all scenes that say nothing else", () => {
    const film = planned(`---\noverlay: live\n---\n${stage(long)}\n${stage("Here is the cook. {overlay: rec} This was filmed by a neighbour. {overlay: off} And this was not.", "overlay: off\n")}`).video;
    assert.deepEqual(film.scenes.map(({ overlay, directions }) => [overlay?.what, ...directions.map(({ overlay }) => overlay?.what)]), [["live"], [undefined, "rec", "off"]]);
  });
  it("counts on from scene to scene, as one camera does", async () => {
    const { composer, scenes } = await staged([1, 2, 3].map(() => stage(long, "overlay: rec\n")).join("\n"));
    const [t, third] = [scenes[2].start + 2, scenes[2]];
    assert.equal(third.overlay!.since, 0);
    assert.ok(texts(composer, t).includes(`0:00:${String(Math.floor(t)).padStart(2, "0")}`), `${t} ${texts(composer, t)}`);
  });
  it("covers what cannot be seen through binoculars, a telescope or a keyhole", async () => {
    for (const what of ["binoculars", "telescope", "keyhole"]) {
      const { composer } = await staged(stage(long, `overlay: ${what}\n`));
      composer.draw(3);
      const [corner, middle] = [pixel(composer as never, 20, 30), pixel(composer as never, 500, 400)];
      assert.ok(Math.max(...corner) < 12 && Math.max(...middle) > 60, `${what}: ${corner} ${middle}`);
    }
  });
  it("of a channel stays where it is while the scenes change", async () => {
    const { composer, scenes } = await staged(`${stage(long, "enter: slide\n")}\n${stage(long, "enter: slide\n")}`, "1080p", "overlay: live | Harbour\nticker: Soup of yesterday sold out | The cook is sorry\n");
    const [before, between, after] = [scenes[1].start - 0.3, scenes[1].start + 0.4, scenes[1].start + 1.5].map((t) => over(composer, t));
    const at = (all: typeof before, text: string) => all.filter((d) => d.text === text).map(({ x, y }) => [Math.round(x), Math.round(y)])[0];
    assert.ok(at(before, "LIVE") && at(before, "Harbour"));
    assert.deepEqual([at(between, "LIVE"), at(after, "LIVE")], [at(before, "LIVE"), at(before, "LIVE")]);
    // the ticker runs to the left all the time
    const x = (all: typeof before) => at(all, "Soup of yesterday sold out")?.[0];
    assert.ok(x(between)! < x(before)!, `${x(before)} ${x(between)}`);
  });
  it("does not get into the way of the checks", async () => {
    const { composer } = await staged(stage(long, "overlay: vhs\n"));
    composer.plain = true;
    assert.deepEqual(texts(composer, 3), []);
  });
});

/** What a stage in which this is said asks for, by its verbs. */
const asked = (says: string) => planned(stage(says)).video.scenes[0].directions.map(({ t, items, ...rest }) => ({ ...rest, ...(items.length && { items: items.map(({ label }) => label) }) }));

describe("what is written on the picture", drawing, () => {
  it("is known by the words that people use", () => {
    const words: [string, object][] = [
      ["name: Ana Lee | Night cook", { verb: "name", says: ["Ana Lee", "Night cook"] }], ["lower third: Ana Lee", { verb: "name", says: ["Ana Lee", ""] }],
      ["place: Harbour | 6:42 am", { verb: "place", says: ["Harbour", "6:42 am"] }], ["location: Harbour", { verb: "place", says: ["Harbour"] }],
      ["message: Ben | Where are you?", { verb: "message", says: ["Ben", "Where are you?"] }], ["text: Ben: Where are you?", { verb: "message", says: ["Ben", "Where are you?"] }], ["message off", { verb: "message", seconds: 0 }],
      ["timer 30", { verb: "timer", seconds: 30 }], ["countdown: 2 min", { verb: "timer", seconds: 120 }], ["timer 1:30", { verb: "timer", seconds: 90 }], ["timer off", { verb: "timer", seconds: 0 }],
      ["score: Ana 2, Ben 1", { verb: "score", says: ["Ana", "2", "Ben", "1"] }], ["score: Ana Lee: 12 | Ben: 9", { verb: "score", says: ["Ana Lee", "12", "Ben", "9"] }],
      ["flash", { verb: "flash" }], ["camera flash", { verb: "flash" }], ["freeze", { verb: "freeze", says: [] }], ["freeze frame Cook | That is me", { verb: "freeze", says: ["That is me"], items: ["Cook"] }], ["freeze off", { verb: "freeze", seconds: 0 }], ["unfreeze", { verb: "freeze", seconds: 0 }],
      ["replay", { verb: "replay", seconds: 3 }], ["slow motion 2", { verb: "replay", seconds: 2 }], ["instant replay: the last 4 s", { verb: "replay", seconds: 4 }],
      ["glamour Cook", { verb: "glamour", grade: "glamour", items: ["Cook"] }], ["glamour", { verb: "glamour", grade: "glamour" }], ["glamour off", { verb: "glamour", grade: "own" }], ["grade: noir", { verb: "grade", grade: "noir" }], ["grade off", { verb: "grade", grade: "off" }],
    ];
    for (const [mark, one] of words) assert.deepEqual(asked(`Here is the cook. {${mark}} There is the guest.`), [one], mark);
  });
  it("says what it needs where something is missing", () => {
    const wrong = (mark: string) => errors(stage(`Here is the cook. {${mark}} There is the guest.`))[0];
    assert.match(wrong("name"), /whose name\? Fix: \{name: Ana Lee \| Night cook\}/);
    assert.match(wrong("timer: soon"), /count down\? Fix: \{timer 30\}/);
    assert.match(wrong("score: Ana"), /how many points\? Fix: \{score: Ana 2, Ben 1\}/);
    assert.match(wrong("freeze Waiter"), /nothing is called "Waiter" Fix: items here: Cook, Guest/);
    assert.match(wrong("replay 40"), /how much of it\? Fix: \{replay 3\}/);
  });
  it("means whatever has that name, if something has it", () => {
    const { video } = planned("## stage: Post\nbg: street\n- 👩‍🍳 Cook at 25\n- ✉️ Message at 60\n\nThe cook waits. {Message: hop} It is there.\n");
    assert.equal(video.scenes[0].directions.length, 0);
    assert.equal(video.scenes[0].items[1].acts[0].verb, "hop");
  });

  const talk = "Here is the cook. {name: Ana Lee | Night cook} She has worked here for nine years, and by now she has really seen it all, or so she says. {place: Harbour | 6:42 am} And there is the guest, who has never been here before and who will not come again.";
  it("tells who somebody is, for a while and clear of the captions", async () => {
    const { composer, scenes: [scene] } = await staged(stage(talk));
    const [name, place] = ["name", "place"].map((verb) => scene.directions.find((one) => one.verb === verb)!.t);
    assert.deepEqual([name - 0.1, name + 1, name + 4.2].map((t) => texts(composer, t)), [[], ["Ana Lee", "Night cook"], []]);
    const [plate] = over(composer, name + 1);
    const caption = composer.pen.drawn.filter(({ layer }) => layer === "caption");
    assert.ok(caption.length && plate.x < 300 && plate.y + plate.h * 2 < Math.min(...caption.map(({ y }) => y)), JSON.stringify(plate));
    // letter by letter
    assert.deepEqual([place + 0.2, place + 0.42, place + 1.2].map((t) => texts(composer, t)), [["Harb"], ["Harbour", "6:"], ["Harbour", "6:42 am"]]);
  });
  it("shows messages, one below the other, until they go", async () => {
    const { composer, scenes: [scene] } = await staged(stage("Here is the cook. {message: Ben | Where are you?} She waits for an answer. {message: me | On my way} That was an hour ago. {message off} And there is the guest."));
    const [first, second, off] = scene.directions.map(({ t }) => t);
    assert.deepEqual([first + 0.8, second + 0.8, off + 0.8].map((t) => texts(composer, t).toSorted()), [["Ben", "Where are you?"], ["Ben", "On my way", "Where are you?"], []]);
    const at = (text: string) => over(composer, second + 0.8).find((d) => d.text === text)!;
    assert.ok(at("On my way").y > at("Where are you?").y + 40 && at("On my way").x > at("Where are you?").x);
  });
  it("counts down, and keeps the score", async () => {
    const { composer, scenes: [scene] } = await staged(stage("Here is the cook. {timer 5} {score: Ana 2, Ben 1} Now she has five seconds for the soup, and nobody knows whether that is enough. {score: Ana 2, Ben 2} There is the guest."));
    const [timer, , later] = scene.directions.map(({ t }) => t);
    assert.deepEqual([timer + 0.5, timer + 2.5].map((t) => texts(composer, t).filter((x) => /:/.test(x))), [["0:05"], ["0:03"]]);
    assert.ok(texts(composer, timer + 5.5).includes("0:00"));
    assert.deepEqual(texts(composer, timer + 0.8).filter((x) => !/:/.test(x)), ["Ana", "2", "Ben", "1"]);
    assert.deepEqual(texts(composer, later + 0.8).filter((x) => !/:/.test(x)), ["Ana", "2", "Ben", "2"]);
    const boxes = over(composer, timer + 0.8);
    for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${a.text} lies on ${b.text}`);
  });
  it("is not part of the picture that is checked", async () => {
    const { composer, scenes: [scene] } = await staged(stage(talk));
    composer.plain = true;
    assert.deepEqual(texts(composer, scene.directions[0].t + 1), []);
  });
});

describe("a picture that stops", drawing, () => {
  const jump = "Here is the cook. {Cook: hop} She jumps. {freeze Cook | That is me} You will ask yourself how I got here. It is a long story. {freeze off} {Cook: hop} And there is the guest.";
  const cook = (composer: Filmed, t: number) => (composer.draw(t), composer.pen.drawn.findLast(({ text }) => text === "Cook"));
  it("stands still while the voice goes on, with everything grey but one", async () => {
    const { composer, scenes: [scene] } = await staged(stage(jump));
    const [freeze, off] = scene.directions.map(({ t }) => t);
    // the wall is orange, and then it is not
    const hue = (t: number) => (composer.draw(t), pixel(composer as never, 500, 120)).slice(0, 3);
    const grey = (rgb: number[]) => Math.max(...rgb) - Math.min(...rgb);
    assert.ok(grey(hue(freeze - 0.2)) > 25 && grey(hue(freeze + 1)) < 6 && grey(hue(off + 0.3)) > 25, [freeze - 0.2, freeze + 1, off + 0.3].map((t) => grey(hue(t))).join(" "));
    assert.ok(texts(composer, freeze + 1).includes("That is me"));
    assert.ok(composer.pen.drawn.some(({ layer }) => layer === "caption"), "the captions go on");
    // whatever is under way stops there
    assert.ok(pictures(composer, freeze + 1.5) < 14, `${pictures(composer, freeze + 1.5)} pictures a second`);
    // whoever it is about keeps their colours
    const { x, y, w } = cook(composer, freeze - 0.2)!;
    const reds = (t: number) => {
      composer.draw(t);
      let count = 0;
      for (let dx = -60; dx < 60; dx += 6) for (let up = 90; up < 420; up += 6) count += +(grey(pixel(composer as never, ((x + w / 2 + dx) / 1920) * 1000, ((y - up) / 1080) * 1000).slice(0, 3)) > 90);
      return count;
    };
    assert.ok(reds(freeze + 1) > 40, `${reds(freeze + 1)} coloured points`);
  });
  it("keeps what is written on the picture until the end of the film", async () => {
    const last = "Here is the cook. {score: Ana 2, Ben 1} She jumps. {freeze Cook | That is me}";
    /** How far a label has moved out of the picture shortly before the end, and how much of the score can still be seen. */
    const leaving = ({ composer }: Awaited<ReturnType<typeof staged>>, end: number) => {
      const at = (t: number, text: string) => over(composer, t).find((one) => one.text === text);
      return [Math.round(at(end - 0.7, "That is me")!.x - (at(end - 0.02, "That is me")?.x ?? 0)), +(at(end - 0.02, "Ben")?.alpha ?? 0).toFixed(1)];
    };
    const film = await staged(stage(last));
    assert.deepEqual(leaving(film, film.plan.duration), [0, 1], "its last picture");
    const longer = await staged(`${stage(last)}\n## title: Two\n\nThat is all.\n`);
    const [moved, score] = leaving(longer, longer.scenes[0].end);
    assert.ok(moved > 40 && score < 0.5, `elsewhere it goes with its scene: ${moved} ${score}`);
  });
  it("stops in the middle of what somebody has just begun", async () => {
    const { composer, scenes: [scene] } = await staged(stage("Here is the cook. {Cook: hop} {freeze Cook} You will ask yourself how I got here. It is a long story."));
    const { t } = scene.items[0].acts[0];
    const [{ t: freeze }] = scene.directions;
    assert.ok(freeze > t + 0.1 && freeze < t + 0.5, `${t} ${freeze}`);
    const top = (at: number) => composer.where(scene, scene.items[0], at)!.y;
    assert.ok(top(freeze) < top(t - 0.1) - 20, `in the air: ${top(freeze)} ${top(t - 0.1)}`);
  });
  it("goes back a few seconds, and shows them at half their speed", async () => {
    const { composer, scenes: [scene] } = await staged(stage("Here is the cook. {Cook: to 60} She walks over to the guest, as she does every night. {replay 2} Did you see that? Look at her feet, and at how she does it. And there is the guest."));
    const [{ t, seconds }] = scene.directions;
    assert.equal(seconds, 2);
    const x = (at: number) => Math.round(cook(composer, at)!.x);
    const [then, again, over] = [x(t - 1), x(t + 2), x(t + 4.5)];
    assert.equal(again, then);
    assert.equal(over, x(t - 0.05));
    assert.ok(texts(composer, t + 2).includes("REPLAY") && !texts(composer, t + 4.6).includes("REPLAY"));
  });
  it("is long enough for what is shown again", () => {
    const { video: { scenes: [scene] } } = planned(stage("Here is the cook. {Cook: to 60} She walks over to the guest. {replay 3} Did you see that?"));
    assert.ok(scene.end >= scene.directions[0].t + 6.2, `${scene.directions[0].t} ${scene.end}`);
  });
  it("hides what comes meanwhile, which the checks say", async () => {
    const told = async (said: string, source = stage(said)) => {
      const problems = new Problems();
      lintPicture((await staged(source)).composer, problems);
      return problems.list.filter(({ code }) => code === "unseen").map(({ message, fix }) => `${message} Fix: ${fix}`);
    };
    const [one, ...more] = await told("Here is the cook. {freeze Cook} That is her, as you know. {Guest: hop} And there is the guest. {freeze off} They wait.");
    assert.match(one, /"Guest" does something at .*the picture is frozen from .* Fix: \{freeze off\} before that word/);
    assert.deepEqual([more, await told(jump)], [[], []]);
    // an arm that comes down again is nothing to be seen
    const mia = (does: string) => told("", `## stage: By the sea\nbg: beach\n- :art/person: Mia at 30\n\nHere is Mia. {Mia: waves} Hello! {freeze} ${does} That is her, as you know, and she is here every day. {freeze off} They wait for her.\n`);
    assert.deepEqual([(await mia("")).length, (await mia("And {Mia: face sad} so on.")).length], [0, 1]);
    assert.match((await told("Here is the cook. {Cook: to 60} She walks over there. {replay 3} See that? {Guest: hop} And there is the guest, who does the same. They wait."))[0], /goes back from .* Fix: a shorter \{replay 2\}/);
  });
});

describe("a colour at a word", drawing, () => {
  it("comes over the picture, and goes", async () => {
    const { composer, scenes: [scene] } = await staged(stage("Here is the cook. {grade: noir} This was forty years ago, when nobody had a phone in the kitchen. {grade: off} There is the guest. They are both here now."));
    const [noir, off] = scene.directions.map(({ t }) => t);
    const grey = (t: number) => (composer.draw(t), ((rgb) => Math.max(...rgb) - Math.min(...rgb))(pixel(composer as never, 500, 120).slice(0, 3)));
    const [before, half, there, after] = [noir - 0.1, noir + 0.3, noir + 1.2, off + 1.2].map(grey);
    assert.ok(there < 5 && before > 25 && after === before && half > there + 4 && half < before - 4, `${before} ${half} ${there} ${after}`);
  });
  it("can be that of a star", async () => {
    const { composer, scenes: [scene] } = await staged(stage("Here is the cook. {glamour Cook} She has always wanted to be on television, and now she is, for once. {glamour off} There is the guest."));
    const [on, off] = scene.directions.map(({ t }) => t);
    const wide = (t: number) => (composer.draw(t), composer.pen.drawn.findLast(({ text }) => text === "Cook")?.w ?? 0);
    assert.ok(wide(on + 2) > wide(on - 0.1) * 1.3 && Math.abs(wide(off + 2) - wide(on - 0.1)) < 3, "the camera goes near, and back");
  });
});

describe("what is written or stopped is heard, too", () => {
  const heard = (said: string, top = "sounds: on") => {
    const { video } = planned(stage(said, "", top));
    const [{ directions: [one] }] = video.scenes;
    return effectsOf(video).filter(({ name, t }) => name !== "pop" && t > one.t - 0.4).map(({ name, t }) => `${name} ${(t - one.t).toFixed(1)}`);
  };
  it("where sounds are on", () => {
    const after = "And there is the guest, who has been here for a long time and who will not go away before he has had his soup.";
    const expected: Record<string, string[]> = {
      flash: ["camera 0.0"], "freeze Cook": ["scratch 0.0"], "replay 1": ["whoosh -0.3", "whoosh 1.7"], "message: Ben | Hello?": ["plip 0.0"], "message: me | Hello?": ["whoosh 0.0"], "place: Harbour": ["keys 0.0"], "name: Ana Lee": ["slide 0.0"],
      "timer 5": ["ticks 2.0", "horn 5.0"], "glamour Cook": ["chimes 0.0"], "overlay: vhs": ["static 0.0"], "split Cook, Guest": ["slide 0.0"],
    };
    for (const [mark, all] of Object.entries(expected)) assert.deepEqual(heard(`Here is the cook of this house. {${mark}} ${after}`).slice(0, all.length), all, mark);
    assert.deepEqual(heard(`Here is the cook of this house. {flash} ${after}`, "sounds: off"), []);
  });
});

describe("the ways of television from one scene to the next", drawing, () => {
  const two = (enter: string, more = "") => `${stage("Here is the cook.")}\n## stage: Outside\nbg: street\nenter: ${enter}\n${more}- 🙂 Guest at 75\n\nAnd here is the guest, who waits.\n`;
  it("are known by the words that people use", () => {
    const words = { star: "star, star wipe, star on Guest", clock: "clock, clock wipe", ripple: "ripple, flashback, wavy, dream sequence", static: "static, zap, zapping, channel change" };
    for (const [way, all] of Object.entries(words)) for (const word of all.split(", ")) assert.equal(planned(two(word)).video.scenes[1].entry?.way, way, word);
    assert.match(errors(two("shutters"))[0], /^option: enter: shutters\? Fix: .*star, clock, ripple, static/);
  });
  it("show the old picture first and then the new one", async () => {
    const [cut] = [await staged(two("cut"))];
    const { start } = cut.scenes[1];
    const sky = ({ composer }: Awaited<ReturnType<typeof staged>>, t: number, x = 40, y = 200) => (composer.draw(t), pixel(composer as never, x, y).slice(0, 3));
    const [kitchen, street] = [sky(cut, start - 0.1), sky(cut, start + 2)];
    assert.ok(far(kitchen, street) > 40);
    for (const way of ["star", "clock", "ripple", "static"]) {
      const film = await staged(two(way));
      const long = way === "ripple" ? 1.4 : 0.6;
      assert.ok(far(sky(film, film.scenes[1].start + 0.01), kitchen) < 25, `${way}: ${sky(film, film.scenes[1].start + 0.01)} ${kitchen}`);
      assert.ok(far(sky(film, film.scenes[1].start + long + 0.05), street) < 3, way);
      // and in between it is neither
      const middle = [0.3, 0.45, 0.6].map((p) => sky(film, film.scenes[1].start + long * p, 500, 300));
      assert.ok(middle.some((rgb) => far(rgb, kitchen) > 12), `${way}: ${middle.join(" ")}`);
    }
  });
  it("are heard", () => {
    const names = (way: string) => effectsOf(planned(two(way), undefined).video).filter(({ t }) => t > 1).map(({ name }) => name);
    const film = (way: string) => effectsOf(planned(`---\nsounds: on\n---\n${two(way)}`).video).map(({ name }) => name);
    assert.ok(names("ripple").length === 0 || names("ripple").includes("harp"));
    assert.deepEqual([film("ripple").includes("harp"), film("static").includes("static"), film("star").includes("chimes")], [true, true, true]);
  });
});

describe("the glamour of a star", drawing, () => {
  it("lies over a whole scene or film as any colour does", async () => {
    for (const word of ["glamour", "glam", "beauty filter", "soap opera"]) assert.equal(planned(stage("Here is the cook.", `grade: ${word}\n`)).video.scenes[0].grade, "glamour", word);
    const [plain, star] = [await staged(stage("Here is the cook. There is the guest.")), await staged(stage("Here is the cook. There is the guest.", "grade: glamour\n"))];
    const [a, b] = [plain, star].map(({ composer }) => (composer.draw(2), pixel(composer as never, 500, 200).slice(0, 3)));
    assert.ok(far(a, b) > 6 && far(a, b) < 120, `${a} ${b}`);
  });
  it("ends with the colours that were there before it", async () => {
    const said = "Here is the cook, and she looks at the soup. {glamour Cook} She has always wanted to be on television. {glamour off} There is the guest, who has waited for a long time now.";
    const hues = async (more: string, text = said) => {
      const { scenes: [scene], composer } = await staged(stage(text, more));
      const seen = (t: number) => (composer.draw(t), pixel(composer as never, 500, 200).slice(0, 3));
      return { end: airOf(scene, true).grade, gone: far(seen(scene.end - 0.1), seen(scene.directions.find(({ verb }) => verb === "glamour")!.t - 0.1)) };
    };
    assert.deepEqual([(await hues("")).end, (await hues("grade: noir\n")).end, (await hues("grade: glamour\n")).end], ["", "noir", ""]);
    const late = await hues("", `{grade: noir} ${said}`);
    assert.deepEqual([late.end, late.gone < 12], ["noir", true], `${late.gone}`);
  });
});

describe("a postcard", drawing, () => {
  const card = "## postcard: Lisbon harbour | 6:40 in the morning\n- 🚢 Ferry at 60\n";
  it("needs nobody who speaks, with things on it or without", () => {
    const inside = "\n## stage: In\nbg: kitchen\n- 👩‍🍳 Cook\n\nThe cook is late.\n";
    for (const one of [card, "## postcard: The hotel | 11 pm\n", "## postcard: Lisbon\nicon: 🚢\n"]) assert.deepEqual(planned(one + inside).codes, [], one);
    assert.deepEqual(planned(card.replace("postcard", "stage") + inside).codes, ["mute"], "any other scene does");
  });
  it("needs nobody on it, and nothing said", () => {
    assert.deepEqual(errors("## postcard: Lisbon | 6:40 am\n\n## stage: In\nbg: kitchen\n- 👩‍🍳 Cook\n\nThe cook is late.\n"), []);
  });
  it("shows a place from outside for a few seconds, with its name in large letters", async () => {
    const { composer, scenes: [scene], where } = await staged(`${card}\n## stage: Inside\nbg: kitchen\n- 👩‍🍳 Cook at 30\n\nThe cook is late.\n`);
    assert.deepEqual([scene.kind, scene.postcard, scene.opts.bg, scene.light?.tone, scene.drift?.way], ["stage", true, "sea", "dawn", "push"]);
    assert.ok(scene.end - scene.start > 2.6 && scene.end - scene.start < 4.5, `${scene.end - scene.start} s`);
    const [name, time] = [where("LISBON HARBOUR", 2), where("6:40 in the morning", 2)];
    assert.ok(name && time && name.size > 90 && Math.abs(name.x - 960) < 20 && time.y > name.y + 60, JSON.stringify([name, time]));
    // the ferry is there, without a name tag, and no title stands in the corner
    assert.ok(composer.pen.drawn.some(({ kind, layer }) => kind === "icon" && layer === "box 1"));
    assert.deepEqual(composer.pen.drawn.filter(({ text }) => /^(?:Ferry|Lisbon harbour)$/.test(text)), []);
  });
  const cards = {
    school: "## postcard: St Mary's school | Monday, 9:15\n- 🚌 Bus at 30\n- 🌳 Tree at 80\n",
    reef: "## postcard: The Great Barrier Reef, a long way from everything | Two years later\nbg: sea\n- 🐠 Fish at 50\n",
    farm: "## postcard: The old farm | Sunday, 7 pm\nweather: rain\n- 🚜 Tractor at 40\n",
  };
  it("writes the name where nobody stands", async () => {
    for (const [name, card] of Object.entries(cards)) for (const size of ["1080p", "portrait"]) for (const said of ["", "\nIt is early, and nobody is awake.\n"]) {
      const { composer, scenes: [scene] } = await staged(`${card}${said}\n## title: The end\n`, size);
      for (const t of [scene.start + 1.6, scene.end - 0.1]) {
        composer.draw(t);
        const drawn = composer.pen.drawn.filter(({ alpha }) => alpha > 0.05);
        const [words, actors] = [drawn.filter(({ kind, layer }) => kind === "text" && layer === "title"), drawn.filter(({ kind, layer }) => kind === "icon" && layer.startsWith("box "))];
        assert.ok(words.length > 1 && actors.length, `${name}: ${words.length} words, ${actors.length} actors`);
        for (const w of words) {
          assert.ok(w.size >= 30 && w.y > 0 && w.y + w.h < composer.pen.H, `${name}: ${w.text}`);
          for (const a of actors) assert.ok(w.x + w.w < a.x + 6 || a.x + a.w < w.x + 6 || w.y + w.h < a.y + 12 || a.y + a.h < w.y + 12, `${name}, ${size}, ${said ? "said" : "silent"}: "${w.text}" lies on ${a.text} at ${t.toFixed(1)}`);
        }
      }
    }
  });
  it("has nothing to say for the checks, with captions or without", async () => {
    for (const [name, card] of Object.entries({ ...cards, hospital: "## postcard: The hospital | 11 pm\n", snow: "## postcard: Oslo\nlight: night\nweather: snow\n" })) for (const size of ["1080p", "portrait"]) for (const said of ["", "\nIt is early, and nobody is awake.\n"]) {
      const { composer } = await staged(`${card}${said}\n## title: The end\n`, size);
      const problems = new Problems();
      lintPicture(composer, problems);
      assert.deepEqual(problems.list.filter(({ code }) => code !== "still").map(({ code, message }) => `${code}: ${message}`), [], `${name}, ${size}, ${said ? "said" : "silent"}`);
    }
  });
  it("knows the time of day and the place by its words, unless the script says them", () => {
    const of = (heading: string, more = "") => {
      const { light, opts } = planned(`## postcard: ${heading}\n${more}\n## stage: In\nbg: kitchen\n- 👩‍🍳 Cook\n\nThe cook is late.\n`).video.scenes[0];
      return `${opts.bg} ${light?.tone ?? "day"}`;
    };
    const all = { "The hospital | 11 pm": "city night", "The old farm | Sunday, 7 pm": "farm dusk", "St Mary's school | 9:15": "street day", "Oslo | midnight": "city night", "The beach | sunset": "beach dusk", "Room 12 | 23:40": "street night", "Paris | Two years later": "city day" };
    for (const [heading, expected] of Object.entries(all)) assert.equal(of(heading), expected, heading);
    assert.equal(of("The hospital | 11 pm", "bg: street\nlight: day\n"), "street day");
  });
  it("shows what is indoors from outside: the house, and nothing of the room", async () => {
    const of = (heading: string, more = "") => {
      const { items, opts } = planned(`## postcard: ${heading}\n${more}\n## stage: In\nbg: kitchen\n- 👩‍🍳 Cook\n\nThe cook is late.\n`).video.scenes[0];
      return `${opts.bg}: ${items.map(({ icon }) => icon).join(" ")}`;
    };
    const all = { "A small kitchen | Tuesday, 7:10": "street: 🏠", "The office | Monday": "city: 🏢", "St Mary's school | 9:15": "street: 🏫", "The hospital | 11 pm": "city: 🏥", "The old library": "city: 🏛️", "The harbour | 6 am": "sea: ", "Oslo | midnight": "city: " };
    for (const [heading, expected] of Object.entries(all)) assert.equal(of(heading), expected, heading);
    // whoever is on it already, and a place that the script gives, stay as they are
    assert.equal(of("A small kitchen", "- 🚐 Van at 30\n"), "street: 🚐");
    assert.equal(of("A small kitchen", "bg: kitchen\n"), "kitchen: ");
    const { composer, scenes: [scene] } = await staged("## postcard: A small kitchen | Tuesday, 7:10\n\n## stage: Inside\nbg: kitchen\n- 👩‍🍳 Cook at 30\n\nThe cook is late.\n");
    composer.draw(scene.start + 1.6);
    const seen = composer.pen.drawn.filter(({ kind, alpha }) => kind === "icon" && alpha > 0.05);
    assert.deepEqual(seen.filter(({ text }) => /🍳|🥄|🧂/u.test(text)), []);
    assert.ok(seen.some(({ text, w, x }) => text === "🏠" && w > 260 && Math.abs(x + w / 2 - 960) < 40), JSON.stringify(seen.map(({ text, w, x }) => [text, x, w])));
  });
  it("shows the icon that it is given in the middle of the place", () => {
    const of = (more: string) => planned(`## postcard: Lisbon | 6:40 am\n${more}\n## title: The end\n`).video.scenes[0];
    assert.deepEqual(of("icon: 🏨\n").items.map(({ icon, at }) => [icon, at?.[0]]), [["🏨", 50]]);
    assert.deepEqual(of("icon: 🏨\n- 🚕 Taxi at 20\n").items.map(({ icon }) => icon), ["🚕", "🏨"]);
  });
  it("needs no words, but may have some", () => {
    const { plan, video } = planned(`${card}\nLisbon, early in the morning.\n\n## title: The end\n`);
    assert.ok(plan.words.some(({ w }) => w === "Lisbon,"));
    assert.equal(errors(card).length, 0);
    assert.ok(video.scenes[0].end > plan.words.findLast(({ w }) => w === "morning.")!.e);
  });
});

describe("formats of television", () => {
  const top = (format: string, more = "") => planned(`---\nformat: ${format}\n${more}---\n${stage("Here is the cook. There is the guest.")}\n## stage: Two\nbg: street\n- 🙂 Guest at 30\n- 👩‍🍳 Cook at 70\n\nHere they are again.\n`).video;
  it("set what suits them where the script says nothing", () => {
    assert.equal(top("sitcom").scenes[0].drift?.way, "cuts");
    assert.equal(top("the evening news").scenes[1].entry?.way, "wipe");
    assert.deepEqual([top("soap opera").scenes[0].grade, top("soap opera", "grade: none\n").scenes[0].grade, top("soap opera", "grade: cold\n").scenes[0].grade], ["glamour", undefined, "cold"]);
    assert.equal(top("sports").scenes[0].overlay?.what, "live");
    assert.deepEqual([top("mystery").scenes[0].drift, top("a story about a cook").scenes[0].drift], [undefined, undefined]);
  });
  it("are found by what people call them, and tell which words to use", () => {
    for (const [word, name] of Object.entries({ news: "newscast", "quiz show": "game show", "wildlife documentary": "nature film", telenovela: "soap opera", "late night show": "talk show", crime: "crime series" })) assert.match(help(word), new RegExp(`^format: ${name} `), word);
    assert.match(help("sitcom"), /sets camera: cuts, unless/);
    assert.match(help("formats"), /mystery[\s\S]*as on television[\s\S]*sitcom/);
    // every word in braces that they name is one
    for (const [name, { beats, tv }] of Object.entries(FORMATS)) if (tv) for (const [, mark] of beats.matchAll(/\{([^{}]*)\}/g)) {
      const film = `## stage: One\nbg: kitchen\n- 👩‍🍳 Ana at 25\n- 🙂 Ben at 75\n- 🔑 Key at 50\n\nHere is Ana, and there is Ben, and the key lies there. {${mark}} And that is all there is to say about the three of them.\n`;
      assert.deepEqual(errors(film), [], `${name}: {${mark}}`);
    }
  });
  it("have a page of their own in the help, in which every example works", () => {
    const text = help("tv");
    assert.ok(text.length < 3200, `${text.length} letters`);
    for (const [, mark] of text.matchAll(/\{([^{}]*)\}/g)) assert.deepEqual(errors(`## stage: One\nbg: kitchen\n- 👩‍🍳 Ana at 25\n- 🙂 Ben at 75\n\nHere is Ana, and there is Ben. {${mark}} And that is all there is to say about the two of them.\n`), [], mark);
  });
});

describe("a place at night", drawing, () => {
  const shine = async (more: string, bg = "city", kind = "stage: The town") => {
    const { composer, where, scenes } = await staged(`## ${kind}\nbg: ${bg}\n${more}- 🙂 Guest at 60\n- 🏥 Clinic at 40\n\nHere is the guest, and there is the clinic.\n`);
    composer.draw(1.5);
    return { composer, where, scenes };
  };
  /** How many pixels of a part of the picture are warm and light, as lamps are. */
  const warm = ({ composer }: Awaited<ReturnType<typeof shine>>, x: number, y: number, w: number, h: number) => {
    const { width } = composer.surface;
    const k = width / 1920;
    const data = composer.surface.data();
    let n = 0;
    for (let row = Math.round(y * k); row < (y + h) * k; row++) for (let col = Math.round(x * k); col < (x + w) * k; col++) {
      const [r, g, b] = data.subarray((row * width + col) * 4);
      if (r > 120 && g > 100 && b < r * 0.8) n++;
    }
    return n;
  };
  it("has light behind its windows, and a moon where the sun was", async () => {
    const [day, night] = [await shine(""), await shine("light: night\n")];
    assert.deepEqual([warm(day, 0, 450, 560, 370) < 20, warm(night, 0, 450, 560, 370) > 60], [true, true], `${warm(day, 0, 450, 560, 370)} ${warm(night, 0, 450, 560, 370)}`);
    const [noon, late] = [await shine("", "beach"), await shine("light: night\n", "beach")];
    const sun = [760, 140] as const;
    const disc = ({ composer }: typeof noon) => pixel(composer as never, ...sun).slice(0, 3);
    assert.ok(disc(late).every((c) => c > 90) && far(disc(noon), disc(late)) > 60, `${disc(noon)} ${disc(late)}`);
  });
  it("has none of that in a room, nor when the lights go out", async () => {
    const [room, out] = [await shine("light: night\n", "kitchen"), await shine("light: dark\n")];
    assert.ok(warm(out, 0, 450, 560, 370) < 20);
    assert.ok(pixel(room.composer as never, 860, 150).slice(0, 3).every((c) => c < 90), "no moon in a kitchen");
  });
});
