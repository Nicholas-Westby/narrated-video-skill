// Light, weather, colour, focus and the ways from one scene to the next: one word each, and what it does to the picture.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readEnter, readGrade, readLight, readWeather } from "../narrated-video/scripts/lib/cinema.ts";
import { effectsOf } from "../narrated-video/scripts/lib/effects.ts";
import { lintPicture } from "../narrated-video/scripts/lib/lint.ts";
import { Log } from "../narrated-video/scripts/lib/log.ts";
import { piecesOf } from "../narrated-video/scripts/lib/pieces.ts";
import { Problems } from "../narrated-video/scripts/lib/problems.ts";
import { drawing, errors, planned, staged } from "./tools.ts";

const stage = (said: string, more = "") => `## stage: The late order\nbg: kitchen\n${more}- 👩‍🍳 Cook at 25\n- 🙂 Guest at 75\n- 🕯️ Candle at 50\n\n${said}\n`;
const LONG = "Here is the cook, and there is a guest, with a candle between them, and it is quite late in the evening.";
type Staged = Awaited<ReturnType<typeof staged>>;
/** The mean colour of a part of the picture, given in its own units, at a time. */
const colour = ({ composer }: Pick<Staged, "composer">, t: number, x: number, y: number, w = 60, h = 60): number[] => {
  composer.draw(t);
  const { width, height } = composer.surface;
  const [k, data] = [width / composer.pen.W, composer.surface.data()];
  const sum = [0, 0, 0];
  let count = 0;
  for (let i = Math.max(0, Math.round((x - w / 2) * k)); i < Math.min(width, (x + w / 2) * k); i++) for (let j = Math.max(0, Math.round((y - h / 2) * k)); j < Math.min(height, (y + h / 2) * k); j++, count++) for (const c of [0, 1, 2]) sum[c] += data[(j * width + i) * 4 + c];
  return sum.map((x) => x / count);
};
const bright = (rgb: number[]) => 0.3 * rgb[0] + 0.59 * rgb[1] + 0.11 * rgb[2];
const far = (a: number[], b: number[]) => a.reduce((sum, x, i) => sum + Math.abs(x - b[i]), 0);
/** How much there is to see in a part of the picture: edges, which a blur takes away. */
const crisp = ({ composer }: Staged, t: number, x: number, y: number, size = 160) => {
  composer.draw(t);
  const { width } = composer.surface;
  const [k, data] = [width / composer.pen.W, composer.surface.data()];
  let sum = 0;
  for (let i = Math.round((x - size / 2) * k); i < (x + size / 2) * k; i++) for (let j = Math.round((y - size / 2) * k); j < (y + size / 2) * k; j++) sum += Math.abs(data[(j * width + i) * 4] - data[(j * width + i + 1) * 4]) ** 2;
  return sum;
};

describe("what a script may say", () => {
  it("knows each kind of light, weather, colour and change by many words", () => {
    const tones = Object.fromEntries(["day", "sunrise", "evening", "at night", "darkness", "on Cook", "night, lamp Candle", "spotlight on Cook", "off"].map((text) => [text, readLight(text)]));
    assert.deepEqual(tones, {
      day: { tone: "day", on: [], lamps: [] }, sunrise: { tone: "dawn", on: [], lamps: [] }, evening: { tone: "dusk", on: [], lamps: [] }, "at night": { tone: "night", on: [], lamps: [] }, darkness: { tone: "dark", on: [], lamps: [] },
      "on Cook": { tone: "dark", on: ["Cook"], lamps: [] }, "night, lamp Candle": { tone: "night", on: [], lamps: ["Candle"] }, "spotlight on Cook": { tone: "dark", on: ["Cook"], lamps: [] }, off: { tone: "dark", on: [], lamps: [] },
    });
    assert.deepEqual(["rain", "snowing", "thunderstorm", "mist", "embers", "none"].map(readWeather), ["rain", "snow", "storm", "fog", "sparks", "off"]);
    assert.deepEqual(["noir", "black and white", "sepia", "cool", "warm", "dreamy", "none"].map(readGrade), ["noir", "noir", "faded", "cold", "warm", "dream", "off"]);
    assert.deepEqual(["cut", "crossfade", "fade to black", "wipe", "wipe left", "slide up", "push right", "iris", "iris on Cook", "whip pan", "zoom Cook"].map(readEnter), [
      { way: "cut" }, { way: "dissolve" }, { way: "black" }, { way: "wipe", side: "right" }, { way: "wipe", side: "left" }, { way: "slide", side: "up" }, { way: "slide", side: "right" }, { way: "iris" }, { way: "iris", on: "Cook" }, { way: "whip", side: "left" }, { way: "zoom", on: "Cook" },
    ]);
  });
  it("says what there is when it does not know a word", () => {
    for (const [line, list] of [["light: disco", /dawn, day, dusk, night, dark/], ["weather: frogs", /rain, storm, snow, fog/], ["grade: pink", /warm, cold, noir, faded, dream/], ["enter: spiral", /cut, dissolve, black, wipe, slide, iris, whip/], ["light: on Nobody", /Cook, Guest, Candle/]] as const) {
      const [told] = errors(stage(LONG, `${line}\n`));
      assert.match(told ?? "nothing", list, line);
      assert.ok(told.startsWith("option: "), told);
    }
    assert.match(errors(stage("{light: disco} Here."))[0], /^mark: \{light: disco\}.*dawn, day/);
    assert.match(errors(stage("{focus Nobody} Here."))[0], /^mark: .*Nobody.*Fix: items here: Cook/);
  });
  it("lets an item with that name have its mark", () => {
    const { video, problems } = planned("---\nvoice: none\n---\n## stage: Switch\nbg: room\n- 💡 Light at 50\n- 🌧️ Rain at 20\n\n{Light: glow} The light is on. {Rain} And there is rain.\n");
    assert.deepEqual([video.scenes[0].directions.length, problems.filter(({ code }) => code === "mark").length], [0, 0]);
    assert.equal(video.scenes[0].items[0].acts.length, 1);
  });
  it("takes one word for a mark: {night}, {rain}, {shake}", () => {
    const { video } = planned(`---\nvoice: none\n---\n${stage("Here is the cook. {night} It gets dark. {rain} It begins to rain. {shake} And there is thunder. {focus Cook} She looks up. {focus off} So does the guest.")}`);
    assert.deepEqual(video.scenes[0].directions.map(({ verb, items, light, weather }) => [verb, items.map(({ label }) => label).join(), light?.tone ?? weather ?? ""]), [["light", "", "night"], ["weather", "", "rain"], ["shake", "", ""], ["focus", "Cook", ""], ["focus", "", ""]]);
  });
  it("points a light at somebody by its name, too", () => {
    for (const mark of ["spotlight on Cook", "spotlight Cook", "Spotlight: Cook", "a spotlight on the Cook", "light: on Cook"]) {
      const { video, problems } = planned(`---\nvoice: none\n---\n${stage(`Here is the cook. {${mark}} And there is the guest.`)}`);
      assert.deepEqual([video.scenes[0].directions.map(({ verb, light }) => [verb, light?.tone, light?.on.map(({ label }) => label).join()]), problems.filter(({ code }) => code === "mark")], [[["light", "dark", "Cook"]], []], mark);
      assert.equal(video.scenes[0].items[0].acts.length, 0, mark);
    }
  });
  it("may say at the top how all scenes look and how each one comes", () => {
    const { video } = planned(`---\nvoice: none\ngrade: warm\nenter: dissolve\n---\n${stage(LONG)}\n${stage(LONG, "grade: none\nenter: cut\n")}`);
    assert.deepEqual(video.scenes.map(({ grade, entry }) => [grade, entry?.way]), [["warm", undefined], [undefined, "cut"]]);
  });
});

describe("light", drawing, () => {
  it("changes the place more than those who are in it, and leaves their names readable", async () => {
    const [day, night, dark] = await Promise.all(["", "light: night\n", "light: dark\n"].map((more) => staged(stage(LONG, more))));
    const t = day.scenes[0].end - 1;
    const wall = [day, night, dark].map((film) => bright(colour(film, t, 960, 330)));
    assert.ok(wall[1] < wall[0] * 0.5 && wall[2] < wall[1], `the wall is ${wall}`);
    const face = [day, night].map((film) => bright(colour(film, t, film.where("Cook", t)!.x, film.where("Cook", t)!.y - 330)));
    assert.ok(face[1] > face[0] * 0.45, `whoever stands there is ${face}`);
    // the plate of a name against its letters
    const name = night.where("Guest", t)!;
    const plate = bright(colour(night, t, name.x - name.w / 2 - 9, name.y, 6, 6));
    night.composer.draw(t);
    const { width } = night.composer.surface;
    const row = Array.from({ length: Math.round(name.w / 3) }, (_, i) => night.composer.surface.data()[(Math.round(name.y / 3) * width + Math.round((name.x - name.w / 2) / 3) + i) * 4]);
    assert.ok(plate - Math.min(...row) > 90, `letters of ${Math.min(...row)} on ${plate}`);
  });
  it("falls on somebody, and goes with them", async () => {
    const film = await staged(stage("Here is the cook, and there is a guest. {Cook: to 60} The cook walks over to the candle, and stays there for a while.", "light: on Cook\n"));
    const act = film.scenes[0].items[0].acts[0].t;
    const [before, after] = [act - 0.3, act + 3];
    const at = (x: number, t: number) => bright(colour(film, t, x, 250, 40, 40));
    const [left, right] = [film.where("Cook", before)!.x, film.where("Cook", after)!.x];
    assert.ok(right > left + 300);
    assert.ok(at(left, before) > at(right, before) * 1.3, `${at(left, before)} where she is, ${at(right, before)} where she is not`);
    assert.ok(at(right, after) > at(left, after) * 1.3, `${at(right, after)} where she is now, ${at(left, after)} where she was`);
  });
  it("comes from a lamp", async () => {
    const [without, lit] = await Promise.all(["light: night\n", "light: night, lamp Candle\n"].map((more) => staged(stage(LONG, more))));
    const t = without.scenes[0].end - 1;
    const { x, y } = lit.where("Candle", t)!;
    const [a, b, corner, same] = [colour(without, t, x + 90, y - 200), colour(lit, t, x + 90, y - 200), colour(without, t, 60, 300), colour(lit, t, 60, 300)];
    assert.ok(bright(b) > bright(a) * 1.4 && b[0] - b[2] > a[0] - a[2] + 20, `${a} becomes ${b}`);
    assert.ok(far(corner, same) < 12, "far from it nothing changes");
  });
  it("has one moon or sun in the sky, and none where the script keeps its own out of sight", async () => {
    /** How bright it is at a spot of the sky. */
    const sky = async (bg: string, lines: string, [x, y]: [number, number]) => {
      const film = await staged(`## stage: By the sea\nbg: ${bg}\n- 🧑‍🍳 Cook at 20\n${lines}\nHere is the cook, and she looks up at the sky for a while, as she does every night.\n`);
      return { light: bright(colour(film, film.scenes[0].end - 1, x, y, 20, 20)), codes: film.codes.filter((code) => code === "unsaid") };
    };
    const beach = (light: string, line = "") => sky(`beach\nlight: ${light}`, line, [1459, 151]);
    const [moon, far, hidden] = [await beach("night"), await beach("night", "- 🌙 at 50,20\n"), await beach("night", "- 🌙 at 50,10 hidden\n")];
    assert.ok(moon.light > far.light + 60 && Math.abs(far.light - hidden.light) < 8, `${moon.light}, with another one ${far.light}, hidden ${hidden.light}`);
    // one with a name has been forgotten, rather
    assert.deepEqual([hidden.codes, (await beach("night", "- 🌙 Moon at 50,10 hidden\n")).codes], [[], ["unsaid"]]);
    const [sun, other] = [await beach("day"), await beach("day", "- :art/sun: at 50,20\n")];
    assert.ok(Math.abs(sun.light - other.light) > 8, `${sun.light}, with another one ${other.light}`);
    const night = (line = "") => sky("night", line, [1520, 185]);
    assert.ok((await night()).light > (await night("- :art/crescent: at 50,20\n")).light + 60);
    // what somebody holds or is called is not in the sky
    assert.ok(Math.abs((await beach("night", "- :art/person,hold=🌙: Moon at 50\n")).light - moon.light) < 8);
  });
  it("goes on when what gives it has become something else", async () => {
    const film = await staged(stage("Here is the cook, and the guest, and a candle. The candle is {Candle: becomes 🔦 Torch} a torch by now, and the {Guest: swap 😱} guest does not like it at all.", "light: night, lamp Candle, on Guest\n"));
    const { x, y } = film.where("Candle", 2)!;
    const [before, after] = [2, film.scenes[0].end - 1].map((t) => bright(colour(film, t, x + 90, y - 200)));
    assert.ok(after > before * 0.9, `${before} becomes ${after}`);
  });
  it("changes at its word, not at once and not for long", async () => {
    const film = await staged(stage("Here is the cook, and there is a guest, at noon. {light: night} And then it is night, all of a sudden, for all of them."));
    const [{ t }] = film.scenes[0].directions;
    const [a, b, c, d] = [t - 0.1, t + 0.5, t + 1.7, t + 3].map((t) => bright(colour(film, t, 960, 330)));
    assert.ok(a > b + 8 && b > c + 8 && Math.abs(c - d) < 1.5, `${[a, b, c, d]}`);
  });
  it("goes on without a change from one night to the next, while everybody walks on", async () => {
    const night = (more: string) => `light: night, lamp Candle\nweather: ${more}\n`;
    const film = await staged(`${stage(LONG, night("rain"))}\n${stage(LONG, night("rain")).replace("Cook at 25", "Cook at 10")}\n${stage(LONG, night("snow"))}`);
    const [first, second, third] = film.scenes;
    // nothing fades over the whole picture: in the dark, a place that is empty in both stays as it is
    const sky = [-0.1, 0.1, 0.3, 0.5, 1].map((t) => bright(colour(film, second.start + t, 1500, 120, 300, 100)));
    assert.ok(Math.max(...sky) - Math.min(...sky) < 3, `${sky}`);
    // the cook is on the way, and not in two places at once
    const { x } = film.where("Cook", second.start + 0.3)!;
    assert.ok(x > 10 * 19.2 + 20 && x < 25 * 19.2, `${x}`);
    const glow = [-0.1, 0.05, 0.2].map((t) => bright(colour(film, second.start + t, 960, 640, 60, 40)));
    assert.ok(Math.min(...glow) > glow[0] * 0.6, `the candle burns on: ${glow}`);
    assert.deepEqual([first, second, third].map(({ since }) => since), [first.start, first.start, third.start], "it is the same rain, and then it is snow");
  });
  it("stays at home until the next visit", () => {
    const { video } = planned(`---\nvoice: none\nhome: stage\n---\n## home: Kitchen\nbg: kitchen\nlight: day\n- 👩‍🍳 Cook at 25\n- 🕯️ Candle at 50\n\nHere is the cook. {light: night, lamp Candle} And now it is night.\n\n## stat: Nine\n- 9 | lives\n\nA cat has nine.\n\n## home\n\nThe cook is still here.\n`);
    const [, , again] = video.scenes;
    assert.deepEqual([again.light?.tone, again.light?.lamps.map((item) => again.items.indexOf(item))], ["night", [1]]);
  });
});

describe("weather", drawing, () => {
  it("falls all the time, in front of a picture that is drawn once", async () => {
    const film = await staged(stage(LONG, "weather: rain\n"));
    const { composer, scenes: [scene] } = film;
    const t = scene.end - 1.2;
    const [a, b] = [t, t + 1 / 30].map((t) => {
      composer.draw(t);
      return Uint8ClampedArray.from(composer.surface.data());
    });
    assert.ok(a.some((x, i) => Math.abs(x - b[i]) > 8), "nothing falls");
    assert.ok(composer.clock.next <= composer.clock.t);
    const count = composer.plates;
    for (let i = 2; i < 9; i++) composer.draw(t + i / 30);
    assert.ok(composer.plates - count <= 1, `the scene was drawn ${composer.plates - count} times`);
  });
  it("is the same in every process that draws a part of the film", async () => {
    const [one, two] = await Promise.all([0, 1].map(() => staged(stage(LONG, "weather: snow\n"))));
    one.composer.draw(2);
    for (const t of [0.5, 1, 2]) two.composer.draw(t);
    assert.deepEqual(one.composer.surface.data(), two.composer.surface.data());
  });
  it("comes and stops at a word", async () => {
    const { composer, scenes: [scene] } = await staged(stage("Here is the cook, and there is a guest. {weather: snow} It begins to snow, and it snows for quite a while. {weather: off} Then it stops, and the sun comes out, and all is as it was."));
    const [on, off] = scene.directions.map(({ t }) => t);
    const quiet = (t: number) => {
      composer.draw(t);
      return composer.clock.next > t;
    };
    assert.deepEqual([on - 0.8, on + 1, off + 2.5].map(quiet), [true, false, true]);
  });
  it("has every kind of it, and each leaves names and captions alone", async () => {
    for (const what of ["rain", "storm", "snow", "fog", "dust", "leaves", "sparks", "stars", "bubbles", "confetti"]) {
      const film = await staged(stage(LONG, `weather: ${what}\n`));
      const problems = new Problems();
      lintPicture(film.composer, problems);
      assert.deepEqual(problems.list.map(({ code, message }) => `${code} ${message}`), [], what);
      film.composer.draw(3);
      const a = Uint8ClampedArray.from(film.composer.surface.data());
      film.composer.plain = true;
      film.composer.draw(3);
      assert.ok(film.composer.surface.data().some((x, i) => Math.abs(x - a[i]) > 6), `${what} cannot be seen`);
    }
  });
});

describe("fog", drawing, () => {
  it("takes what is far away, and leaves whoever is near", async () => {
    const [clear, foggy, night] = await Promise.all(["", "weather: fog\n", "weather: fog\nlight: night\n"].map((more) => staged(stage(LONG, more).replace("bg: kitchen", "bg: street"))));
    const t = clear.scenes[0].end - 1;
    const guest = clear.where("Guest", t)!;
    const spread = (film: Staged, x: number, y: number) => {
      const seen = colour(film, t, x, y);
      return Math.max(...seen) - Math.min(...seen);
    };
    // the sky loses its blue, and the coat of the guest keeps most of its own colour
    assert.ok(spread(foggy, 960, 120) < spread(clear, 960, 120) * 0.62, `the sky: ${spread(clear, 960, 120)} becomes ${spread(foggy, 960, 120)}`);
    assert.ok(spread(foggy, guest.x, guest.y - 130) > spread(clear, guest.x, guest.y - 130) * 0.5, `the guest: ${spread(clear, guest.x, guest.y - 130)} becomes ${spread(foggy, guest.x, guest.y - 130)}`);
    assert.ok(Math.max(...colour(night, t, 960, 120, 60, 60)) < 170, "at night it is dark, too");
  });
});

describe("focus", drawing, () => {
  it("leaves one thing sharp, and the rest steps back", async () => {
    const film = await staged(stage("Here is the cook, and there is a guest. {focus Cook} The cook has not slept for two days, and it shows. {focus off} The guest has no idea."));
    const [on, off] = film.scenes[0].directions.map(({ t }) => t);
    const [cook, guest] = ["Cook", "Guest"].map((name) => film.where(name, on)!);
    const see = (t: number) => [cook, guest].map(({ x, y }) => crisp(film, t, x, y - 300));
    const [before, during, after] = [on - 0.1, on + 1, off + 1].map(see);
    assert.ok(during[0] > before[0] * 0.9, `the cook: ${before[0]} becomes ${during[0]}`);
    assert.ok(during[1] < before[1] * 0.25, `the guest: ${before[1]} becomes ${during[1]}`);
    assert.ok(Math.abs(after[1] - before[1]) < before[1] * 0.05);
  });
});

describe("a blow", drawing, () => {
  it("shakes the picture for a moment, and can be heard", async () => {
    const film = await staged(stage("Here is the cook. {shake} And there is thunder, all of a sudden, and the guest is not amused at all."), "1080p", "sounds: on\n");
    const [{ t }] = film.scenes[0].directions;
    const at = (t: number) => film.where("Cook", t)!;
    const [before, during, after] = [t - 0.05, t + 0.06, t + 0.8].map(at);
    assert.ok(Math.hypot(during.x - before.x, during.y - before.y) > 4, "it does not move");
    assert.ok(Math.hypot(after.x - before.x, after.y - before.y) < 0.5, "it does not come to rest");
    assert.ok(effectsOf(film.video).some((effect) => effect.name === "thud" && Math.abs(effect.t - t) < 0.1));
  });
});

describe("colour", drawing, () => {
  it("is taken away, or lies over all of the picture but the captions", async () => {
    const [plain, noir, warm, cold] = await Promise.all(["", "grade: noir\n", "grade: warm\n", "grade: cold\n"].map((more) => staged(stage(LONG, more))));
    const t = plain.scenes[0].end - 1;
    const wall = [plain, noir, warm, cold].map((film) => colour(film, t, 960, 330));
    assert.ok(Math.max(...wall[1]) - Math.min(...wall[1]) < 3, `noir is ${wall[1]}`);
    assert.ok(wall[2][0] - wall[2][2] > wall[3][0] - wall[3][2] + 25, `warm ${wall[2]}, cold ${wall[3]}`);
    // a face stays a face: yellow without its red would be olive
    const { x, y } = plain.where("Guest", t)!;
    const [face, chilled] = [plain, cold].map((film) => colour(film, t, x + 60, y - 330, 12, 12));
    assert.ok(face[0] - face[1] > 60 && chilled[0] - chilled[1] > 32 && chilled[0] > 195, `a face of ${face} becomes ${chilled}`);
    const under = [plain, noir].map((film) => colour(film, t, 960, 988, 240, 50));
    // a little of what is below shines through their plate
    assert.ok(far(under[0], under[1]) < 30, `the captions keep their colours: ${under}`);
  });
});

describe("the way to the next scene", drawing, () => {
  const two = (enter: string) => staged(`## title: One\nbg: "#B02020"\n\nThis is the first of the two scenes.\n\n## title: Two\nbg: "#2040B0"\nenter: ${enter}\n\nAnd this is the second one, which comes now.\n`, "1080p", "captions: off\n");
  const red = ([r, , b]: number[]) => r > b;
  it("goes from the old picture to the new one, whatever it is", async () => {
    for (const enter of ["cut", "dissolve", "black", "wipe left", "slide up", "iris", "whip right"]) {
      const film = await two(enter);
      const [, { start }] = film.scenes;
      const corner = (t: number) => colour(film, t, 90, 90);
      assert.ok(red(corner(start - 0.05)) && !red(corner(start + 0.75)), `${enter}: ${corner(start - 0.05)} becomes ${corner(start + 0.75)}`);
      if (enter !== "cut") assert.ok(red(corner(start + 0.02)) || enter === "black", `${enter} begins with what was there`);
    }
  });
  it("has each its own shape", async () => {
    const half = async (enter: string, x: number, y: number, after = 0.3) => {
      const film = await two(enter);
      return colour(film, film.scenes[1].start + after, x, y);
    };
    // a wipe to the left uncovers the right side first
    assert.deepEqual([red(await half("wipe left", 60, 200)), red(await half("wipe left", 1860, 200))], [true, false]);
    assert.deepEqual([red(await half("wipe right", 60, 200)), red(await half("wipe right", 1860, 200))], [false, true]);
    // a circle opens
    assert.deepEqual([red(await half("iris", 960, 860)), red(await half("iris", 40, 40))], [false, true]);
    // in between there is black
    assert.ok(bright(await half("black", 300, 200, 0.27)) < 25);
    // both are seen at once, one through the other
    const [r, , b] = await half("dissolve", 300, 200);
    assert.ok(r > 60 && r < 160 && b > 60 && b < 160, `${r} ${b}`);
  });
  it("goes into something that was there, also into a part of a drawing without a name", async () => {
    const film = await staged(`## drawing: A pump\n- tank | The tank\n\n\`\`\`svg\n<svg viewBox="0 0 1920 1080"><rect width="1920" height="1080" fill="#dde8f0"/><rect id="tank" x="1500" y="300" width="200" height="400" fill="#c02020"/><rect id="valve" x="300" y="500" width="80" height="80" fill="#20a040"/></svg>\n\`\`\`\n\nThis is the tank of the pump, and there is a valve.\n\n## title: Inside\nenter: zoom valve\n\nLet us look inside.\n`, "1080p", "captions: off\n");
    const [, { start }] = film.scenes;
    const [r, g] = colour(film, start + 0.2, 340, 560, 200, 200);
    assert.ok(g > r + 20, `the valve is not nearer: ${r} ${g}`);
  });
  it("says when there is nothing to go into, or to open on", async () => {
    const says = async (enter: string) => {
      const { composer } = await staged(`## stage: Who cooks?\n- 🧑 Cook at 30\n- 🍲 Pot at 70\n\nThe cook looks into the pot.\n\n## list: Three things\nenter: ${enter}\n- Salt\n- Pepper\n\nThere is salt. And there is pepper.\n`);
      const problems = new Problems();
      lintPicture(composer, problems);
      return problems.list.filter(({ message }) => message.startsWith("enter")).map(({ code, message, fix }) => `${code}: ${message} Fix: ${fix}`).join("\n");
    };
    for (const enter of ["zoom Pot", "zoom into the pot", "zoom cooks", "iris on things", "star on Cook", "iris"]) assert.equal(await says(enter), "", enter);
    for (const [enter, name] of [["zoom Oven", "Oven"], ["iris on the oven", "oven"], ["zoom Salt", "Salt"]]) assert.match(await says(enter), new RegExp(`^option: enter: nothing is called "${name}" Fix: .*Cook, Pot`), enter);
    assert.match(await says("iris on Salt"), /^unseen: enter: "Salt" is not in the picture yet/);
  });
  it("does not break the check of a scene, and is in the key of its piece", async () => {
    const keys = ["dissolve", "wipe left", "wipe right", "iris"].map((enter) => {
      const { video, plan } = planned(`---\nvoice: none\n---\n${stage(LONG)}\n${stage(LONG, `enter: ${enter}\n`)}`);
      return piecesOf(video, plan, new Log(video.file))[1].file;
    });
    assert.equal(new Set(keys).size, 4);
  });
});
