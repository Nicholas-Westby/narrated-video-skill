// What a script may bring along: a drawing of its own, also one that goes on from scene to scene, and its own font.
import assert from "node:assert/strict";
import { copyFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, it } from "node:test";
import { Composer, lookOf } from "../narrated-video/scripts/lib/compose.ts";
import { lintPicture, lintStory, moments } from "../narrated-video/scripts/lib/lint.ts";
import { Log } from "../narrated-video/scripts/lib/log.ts";
import { depFile } from "../narrated-video/scripts/lib/paths.ts";
import { piecesOf } from "../narrated-video/scripts/lib/pieces.ts";
import { Problems } from "../narrated-video/scripts/lib/problems.ts";
import { pick } from "../narrated-video/scripts/lib/sheet.ts";
import { SKILL, drawing, errors, planned, temporary } from "./tools.ts";

const types = `import type { DrawCustom, View } from ${JSON.stringify(`${SKILL.replaceAll("\\", "/")}/scripts/lib/scenes/common.ts`)};\n`;

describe("a drawing of one's own", drawing, () => {
  const folder = temporary();
  const file = join(folder, "a.md");
  const put = (name: string, text: string) => writeFileSync(join(folder, name), text);
  /** Fills one half of the picture and then the other one, each scene with its colour. */
  const colours = `${types}export const draw: DrawCustom = (pen, scene) => {\n  pen.g.fillStyle = scene.opts.colour;\n  pen.g.fillRect(scene.index % 2 ? pen.W / 2 : 0, 0, pen.W / 2, pen.H);\n};\n`;
  put("plain.ts", colours);
  put("whole.ts", `${colours}export const seamless = true;\n`);
  const script = (module: string, first = "This is the first one.") => `---\nvoice: none\ncaptions: off\nsize: 320x320\n---\n## custom: One\nmodule: ${module}\ncolour: red\n\n${first}\n\n## custom: Two\nmodule: ${module}\ncolour: blue\n\nThis is the second one.\n\n## custom: Three\nmodule: ${module}\ncolour: lime\n\nThis is the third one.\n`;
  const open = async (source: string) => {
    const { video, plan } = planned(source, file);
    return { video, plan, composer: await Composer.open(video, plan, 320, 320) };
  };
  const pieces = (source: string) => {
    const { video, plan } = planned(source, file);
    return piecesOf(video, plan, new Log(file)).map((piece) => piece.file);
  };

  it("fades into the next scene, unless it is one picture that goes on", async () => {
    /** How much of the first scene is left in the second one. */
    const left = async (module: string) => {
      const { video, composer } = await open(script(module));
      const colour = async (t: number) => {
        await composer.show(t);
        const [r, g] = composer.surface.getContext("2d").getImageData(80, 160, 1, 1).data;
        return r - g;
      };
      const { start, end } = video.scenes[1];
      const [first, after, last] = [await colour(start - 0.1), await colour(start + 0.06), await colour(end - 0.1)];
      return (after - last) / (first - last);
    };
    assert.equal(await left("whole.ts"), 0);
    const share = await left("plain.ts");
    assert.ok(share > 0.4 && share < 1, `${share}`);
  });
  it("may turn things, and they are still known to be where they are", async () => {
    put("turned.ts", `${types}export const draw: DrawCustom = (pen) => {\n  for (const [i, angle] of [0, Math.PI / 2, Math.PI].entries()) pen.place(960, 540, () => pen.label(\`turned \${i}\`, 0, 300, 80), { angle });\n};\n`);
    const { video, codes, plan } = planned("---\nvoice: none\ncaptions: off\n---\n## custom: One\nmodule: turned.ts\n\nThis is the only one.\n", file);
    const composer = await Composer.open(video, plan, 480, 270);
    composer.draw(1);
    const at = [0, 1, 2].map((i) => composer.pen.drawn.find(({ text }) => text === `turned ${i}`)!);
    const near = (a: number, b: number, by = 1) => Math.abs(a - b) < by;
    assert.ok(at.every(({ x, y, w, h }, i) => near(x + w / 2, [960, 660, 960][i]) && near(y + h / 2, [840, 540, 240][i])), JSON.stringify(at));
    assert.ok(at[0].w > 3 * at[0].h && near(at[1].h, at[0].w, 30) && near(at[2].w, at[0].w, 30), "a quarter turn makes it upright");
    assert.ok(!codes.includes("outside"));
    composer.close();
  });
  it("shows another scene of the film in a box, and changes with it", async () => {
    const drawIt = (name: string) => `import { type DrawCustom, replay } from ${JSON.stringify(pathToFileURL(join(SKILL, "scripts/lib/scenes/common.ts")).href)};\nexport const draw: DrawCustom = (pen, scene, area, view) => {\n  const at = replay(pen, view, "${name}", view.video.scenes[0].start + pen.clock.live() - scene.start, { x: 0, y: 0, w: pen.W / 2, h: pen.H / 2 });\n  const dog = at("Dog");\n  if (dog) pen.area("Dog", dog);\n};\n`;
    put("again.ts", drawIt("the yard"));
    put("lost.ts", drawIt("The barn"));
    const source = (to: number, module = "again.ts") => `---\nvoice: none\ncaptions: off\n---\n## stage: The yard\nworld: real\n- 🐕 Dog at 10\n\n{Dog: to ${to}} The dog runs to the other side of the yard, and then it waits there.\n\n## custom: Once more\nmodule: ${module}\n\nHere it runs once more, all the way to the other side, and then it waits.\n`;
    const { video, plan } = planned(source(80), file);
    const composer = await Composer.open(video, plan, 480, 270);
    const [, { start, end }] = video.scenes;
    const where = (t: number) => {
      composer.draw(t);
      const { x, w } = composer.pen.areas.get("Dog")!;
      return x + w / 2;
    };
    const [first, last] = [where(start + 0.3), where(end - 0.3)];
    assert.ok(first < 300 && last > 650 && last < 960, `from ${first} to ${last}, and the box is 960 wide`);
    const [a, b, same] = [pieces(source(80)), pieces(source(60)), pieces(source(80))];
    assert.ok(a[1] !== b[1] && a[1] === same[1], "whoever changes the first scene sees that in the second one");
    const lost = await open(source(80, "lost.ts"));
    assert.throws(() => lost.composer.draw(lost.video.scenes[1].start + 1), /the film has no scene "The barn"; its titles: 1 The yard, 2 Once more/);
  });
  it("is drawn again from where it changed, if it goes on", () => {
    const differ = (module: string) => {
      const [a, b] = [pieces(script(module)), pieces(script(module, "These are other words."))];
      return a.map((piece, i) => piece !== b[i]);
    };
    // the second scene of a plain one shows the end of the first, the third one does not
    assert.deepEqual(differ("plain.ts"), [true, true, false]);
    assert.deepEqual(differ("whole.ts"), [true, true, true]);
  });
  it("may load what the next picture needs", async () => {
    put("loads.ts", `${types}import { setTimeout as sleep } from "node:timers/promises";
let ready: string[] = [];
export const prepare = async (view: View, t: number, scale: number) => {
  await sleep(20);
  ready.push([t.toFixed(1), scale.toFixed(3), view.plan.words.length].join(" "));
};
export const draw: DrawCustom = (pen, scene, area) => void pen.text(ready.at(-1) ?? "nothing yet", area.x, area.y + 90, { size: 60 });
`);
    const { composer, plan } = await open(script("loads.ts"));
    const seen = () => composer.pen.drawn.filter(({ kind }) => kind === "text").map(({ text }) => text);
    composer.draw(0.5);
    assert.ok(seen().includes("nothing yet"), "the checks draw without it");
    await composer.show(1.5);
    assert.ok(seen().includes(`1.5 ${composer.pen.S.toFixed(3)} ${plan.words.length}`), seen().join());
  });
  it("may have options of any kind, and hears at once about a way to move that there is not", async () => {
    put("easy.ts", `${types}export const draw: DrawCustom = (pen, scene) => {\n  pen.p(scene.start, 1, "easeInOut" as "linear");\n};\n`);
    const { video, plan, composer } = await open("## custom: Mine\nmodule: easy.ts\nspeed: 3\nhint: Hello, this one ends in a full stop.\n\nHere is one.\n");
    assert.deepEqual([video.scenes[0].opts.speed, video.scenes[0].opts.hint, plan.words.map(({ w }) => w).join(" ")], ["3", "Hello, this one ends in a full stop.", "Here is one."]);
    assert.throws(() => composer.draw(1), /there is no "easeInOut"; use linear, outCubic/);
  });
  it("is drawn again when its words change, also without captions", () => {
    const drawn = (words: string, captions: string, module: string) => pieces(`---\nvoice: none\ncaptions: ${captions}\n---\n## custom: Mine\nmodule: ${module}\n\n${words}\n`).join();
    for (const captions of ["off", "file", "on"]) assert.notEqual(drawn("Here is one.", captions, "plain.ts"), drawn("Here is two.", captions, "plain.ts"), captions);
  });
  it("tells where it is wrong when it cannot be loaded", async () => {
    const wrong = async (text: string) => {
      put("wrong.ts", text);
      return open(script("wrong.ts")).then(() => "", (error: Error) => error.message);
    };
    assert.match(await wrong(`${types}export const draw: DrawCustom = (pen) => {\n  pen.text("a" "b", 0, 0, { size: 9 });\n};\n`), /^wrong\.ts:3 cannot be loaded: /);
    put("wrong2.ts", 'import { gone } from "./gone.ts";\nexport const draw = () => gone;\n');
    await assert.rejects(open(script("wrong2.ts")), /^Error: wrong2\.ts.* cannot be loaded: .*gone\.ts/);
    if (process.platform === "win32") {
      put("wrong3.ts", 'import { readFileSync } from "C:/nowhere/gone.ts";\nexport const draw = () => readFileSync;\n');
      await assert.rejects(open(script("wrong3.ts")), /^Error: wrong3\.ts cannot be loaded: .* Fix: import "file:\/\/\/C:/);
    }
  });
  it("draws lines and rings that go from one word to another, and what they have drawn stays", async () => {
    put("trace.ts", `${types}export const draw: DrawCustom = (pen, scene) => {
  const [start, end] = scene.items;
  const p = pen.between(start, end);
  const [x, y] = pen.line([[80, 200], [680, 200], [680, 800]], { p, color: "#FF0000", width: 60 });
  pen.disc(x, y, 60, { fill: "#0000FF" });
  pen.disc(860, 540, 100, { stroke: "#00FF00", width: 50, to: p });
  pen.clip({ x: 0, y: 900, w: 1080 * p, h: 100 }, () => pen.shape([[0, 900], [1080, 900], [1080, 1000], [0, 1000]], "#FF00FF"));
};
`);
    const { composer, video } = await open("---\nvoice: none\ncaptions: off\nsize: 320x320\n---\n## custom: One\nmodule: trace.ts\n- Alpha\n- Omega\n\nIt begins at Alpha and then it goes on for quite a while until it is at last at Omega.\n");
    const [from, to] = video.scenes[0].items.map(({ cue }) => cue);
    const at = (share: number, x: number, y: number) => {
      composer.draw(from + (to - from) * share);
      return [...composer.surface.getContext("2d").getImageData(Math.round((x * 320) / 1080), Math.round((y * 320) / 1080), 1, 1).data.subarray(0, 3)].map((c) => (c > 200 ? 1 : c < 60 ? 0 : 0.5)).join("");
    };
    const [red, blue, green, pink] = ["100", "001", "010", "101"];
    assert.ok(to - from > 2);
    // a quarter of the way is half of the first part, three quarters are half of the second one
    assert.equal(at(0.25, 380, 200), blue, "the end of the line");
    assert.equal(at(0.25, 200, 200), red, "what it has drawn");
    assert.equal(at(0.75, 680, 500), blue);
    assert.equal(at(0.75, 200, 200), red);
    assert.equal(at(0.25, 860 + 70, 540 - 70), green, "the ring begins at the top and turns right");
    assert.notEqual(at(0.25, 860 - 70, 540 - 70), green);
    assert.equal(at(0.99, 860 - 70, 540 - 70), green);
    assert.deepEqual([at(0.5, 400, 950), at(0.5, 700, 950) === pink], [pink, false], "only a part can be seen");
    // with the middle of what goes on, and not the same picture twice
    const middle = (from + to) / 2;
    assert.ok(moments(video.scenes[0]).some((t) => Math.abs(t - middle) < 0.6), moments(video.scenes[0]).join());
  });
  it("has tools that keep step with the words", async () => {
    put("tools.ts", `${types}export const seen: Record<string, unknown> = {};
export const draw: DrawCustom = (pen, scene, area) => {
  seen.even = pen.through({ start: 0, Alpha: 1000, Omega: 1e6 }, { log: false });
  seen.factor = pen.through({ Alpha: 100, Omega: 1e6 }, { log: true });
  seen.rests = pen.through({ start: [0, 5], Alpha: [10, 5], Omega: [20, 9] }, { in: 0.5 });
  seen.steps = pen.steps("Alpha", 4, 0.5, 0.2);
  const [front, back] = pen.space([[0, 0, 2], [0, 0, -2]], { at: [500, 500], size: 100, tilt: 0 });
  seen.space = [front, back];
  pen.camera(area, { start: [area.x + area.w / 2, area.y + area.h / 2, area.w], Omega: [300, 300, area.w / 2] }, () => pen.disc(300, 300, 10, { fill: "#00FF00" }));
  let calls = 0;
  pen.lens([300, 300], [800, 800], 100, 4, (zoom) => { calls += zoom; pen.disc(300, 300, 10, { fill: "#FF0000" }); pen.text("in the lens", 300, 300, { size: 4 }); });
  const times: number[] = [];
  pen.trail(0.7, 0.8, (at) => void times.push(at), 4);
  seen.cells = pen.cells({ x: 20, y: 70, w: 302, h: 202 }, 2, 2, 2)[3];
  seen.label = [pen.label("Train 742", 450, 153, 80), pen.label("Train 742", 450, 153, 80, { fit: 134 })];
  seen.later = pen.when("Alpha + 0.5") - pen.when("Alpha");
  seen.spot = pen.frame({ x: 15, y: 40, w: 30, h: 20 }, { x: 100, y: 900, w: 200, h: 100 }, () => {
    pen.place(30, 50, () => pen.box({ x: -4, y: -4, w: 8, h: 8 }, 0, "#FF00FF"), { scale: 2 });
    pen.text("far away", 900, 50, { size: 5 });
    pen.text("in it", 30, 50, { size: 5 });
  })(30, 50);
  pen.pixels({ x: 0, y: 0, w: 100, h: 100 }, 2, 1, (x) => x, { color: "#0000FF", crisp: true, key: "two" });
  Object.assign(seen, { calls, times });
};
`);
    const { composer, video } = await open("---\nvoice: none\ncaptions: off\nsize: 320x320\n---\n## custom: One\nmodule: tools.ts\n- Alpha\n- Omega\n\nIt takes a while until it is at Alpha, and then it goes on for quite a while until it is at last at Omega. {pause 2}\n");
    const { seen } = (await import(pathToFileURL(join(folder, "tools.ts")).href)) as { seen: Record<string, any> };
    const { start, items: [{ cue: alpha }, { cue: omega }] } = video.scenes[0];
    const at = (t: number) => (composer.draw(t), seen);
    const near = (a: number, b: number, by = 1e-6) => assert.ok(Math.abs(a - b) <= by * Math.max(1, Math.abs(b)), `${a} is not ${b}`);
    near(at((start + alpha) / 2).even, 500);
    assert.equal(at(alpha).even, 1000);
    near(at((alpha + omega) / 2).factor, 1e4);
    assert.deepEqual([at(alpha - 0.01).factor, at(omega + 1).factor], [100, 1e6]);
    assert.deepEqual([at(alpha - 0.01).rests, at(alpha + 0.6).rests, at(omega + 0.6).rests], [[0, 5], [10, 5], [20, 9]]);
    near(at(alpha + 0.25).rests[0], 5);
    assert.deepEqual([at(alpha).steps, at(alpha + 0.3).steps, at(alpha + 1.3).steps, at(alpha + 3).steps], [0, 1, 3, 4]);
    near(at(alpha + 0.6).steps, 1.5);
    const [front, back] = seen.space;
    near(front.x, 500);
    assert.deepEqual([front.near, back.near], [1, 0]);
    assert.equal(seen.calls, 4);
    assert.deepEqual(seen.times.map((t: number) => +t.toFixed(3)), [0.1, 0.3, 0.5, 0.7], "nothing before it began");
    assert.deepEqual(seen.cells, { x: 172, y: 172, w: 150, h: 100, cx: 247, cy: 222, col: 1, row: 1 });
    assert.ok(seen.label[0] > 200);
    near(seen.label[1], 134);
    near(seen.later, 0.5);
    assert.deepEqual(seen.spot, [200, 950]);
    const pixel = (x: number, y: number) => [...composer.surface.getContext("2d").getImageData(Math.round((x * 320) / 1080), Math.round((y * 320) / 1080), 1, 1).data.subarray(0, 3)].map((c) => (c > 200 ? 1 : 0)).join("");
    at(omega + 2);
    assert.equal(pixel(75, 50), "001", "a computed picture, not smeared");
    assert.equal(pixel(772, 800), "100", "ten wide, four times as large");
    assert.deepEqual([pixel(200 + 36, 950), pixel(200 + 44, 950)], ["101", "000"], "eight wide, twice as large, five times as large");
    const { drawn } = composer.pen;
    assert.deepEqual(drawn.filter(({ text }) => ["far away", "in it"].includes(text)).map(({ text, size }) => `${text} ${size.toFixed(1)}`), ["in it 25.0"], "what is outside of the window is not there");
    assert.equal(drawn.find(({ text }) => text === "in the lens")!.layer, "scenery");
    // the camera has the view in the middle of the area, twice as large
    assert.deepEqual([pixel(540 + 13, 536), pixel(540 + 27, 536)], ["010", "000"]);
  });
  it("knows the stops of a dial by their names", async () => {
    put("stops.ts", `${types}export const seen: Record<string, unknown> = {};
export const draw: DrawCustom = (pen) => {
  Object.assign(seen, { value: pen.dial(), at: pen.when("steeper"), past: pen.past("steeper"), on: pen.through({ start: 0, steeper: 1, flat: 2 }, { in: 0.5 }), pushes: pen.p("push", 0.4) });
};
`);
    const script = (marks: string) => `---\nvoice: none\ncaptions: off\nsize: 320x320\n---\n## custom: One\nmodule: stops.ts\ndial: Angle: 20, 30 {steeper}, 5 {flat}\n- push\n\n{push} It lies there for a while, until ${marks} you lift it, and it is steeper. Then {flat} it lies flat again. {pause 1}\n`;
    const { composer, video } = await open(script("{steeper}"));
    const { seen } = (await import(pathToFileURL(join(folder, "stops.ts")).href)) as { seen: Record<string, number | boolean> };
    const [{ items: [push], marks }] = video.scenes.map(({ items, dial }) => ({ items, marks: dial!.stops }));
    const [, steeper, flat] = marks.map(({ t }) => t);
    const at = (t: number) => (composer.draw(t), { ...seen });
    assert.ok(push.cue < steeper! && steeper! < flat!);
    assert.deepEqual([at(steeper! - 0.1).past, at(steeper! + 0.1).past], [false, true]);
    assert.ok(Math.abs((at(steeper!).at as number) - steeper!) < 0.01);
    assert.deepEqual([at(push.cue + 0.5).on, at(steeper! + 0.6).on, at(flat! + 0.6).on], [0, 1, 2]);
    assert.deepEqual([at(push.cue + 0.5).value, at(flat! + 1).value], [20, 5]);
    assert.equal(at(steeper!).pushes, 1, "items keep their names beside them");
  });
  it("is on the sheet where the script falls silent, and never twice with the same picture", async () => {
    put("still.ts", `${types}export const draw: DrawCustom = (pen, scene) => {
  if (pen.clock.past(scene.items[1].cue)) pen.box({ x: 0, y: 0, w: 900, h: 900 }, 0, "red");
};
`);
    const { composer, video } = await open("---\nvoice: none\ncaptions: off\nsize: 320x320\n---\n## custom: One\nmodule: still.ts\n- Alpha\n- Omega\n\nThis is Alpha, about which there is a lot to say before anything happens. Now listen. {pause 4} And at last here is Omega.\n");
    const [{ t, long }] = video.scenes[0].rests;
    assert.ok(Math.abs(long - 4) < 0.1, `${long}`);
    assert.ok(moments(video.scenes[0]).some((at) => at > t + 1 && at < t + long), "in the silence");
    assert.ok(pick(video).length > 2, "nobody has looked yet");
    lintPicture(composer, new Problems());
    assert.equal(pick(video).length, 2, "before and after");
  });
  it("may go on moving under a long sentence, but not stand still", async () => {
    const still = async (name: string, colour: string) => {
      put(name, `${types}export const draw: DrawCustom = (pen, scene) => {\n  const t = pen.clock.live();\n  pen.box({ x: 0, y: 0, w: 900, h: 900 }, 0, ${colour});\n};\n`);
      const problems = new Problems();
      const words = "This goes on and on about a thing that nobody has given a name of its own yet";
      const { composer, video, plan } = await open(`---\nvoice: none\nsize: 320x320\n---\n## custom: One\nmodule: ${name}\n\n${words}, and ${words.toLowerCase()}, and ${words.toLowerCase()}.\n`);
      const stills = () => problems.list.filter(({ code }) => code === "still").map(({ message }) => message);
      lintStory(video, plan, problems);
      assert.deepEqual(stills(), [], "nobody knows before the pictures are there");
      lintPicture(composer, problems);
      return stills();
    };
    assert.deepEqual(await still("moves.ts", "`hsl(${Math.round(t * 60) % 360} 90% 50%)`"), []);
    const [told, ...more] = await still("stands.ts", 't < 0 ? "red" : "blue"');
    assert.match(told, /^nothing changes from 0:00\.\d to 0:\d\d\.\d, while the voice says "This goes on and \.\.\. /);
    assert.equal(more.length, 0);
  });
  it("may show several pictures at once, of which each viewer reads one", async () => {
    put("four.ts", `${types}export const draw: DrawCustom = (pen, scene) => {
  (scene.parts ?? pen.cells({ x: 0, y: 0, w: pen.W, h: 940 }, 2, 2)).forEach((part, i) => pen.frame({ x: 0, y: 0, w: part.w, h: part.h }, part, () => {
    for (const y of [90, 170, 250, 330]) pen.text(\`one word and another \${i * 9 + y}\`, 60, y, { size: 34 });
  }));
};
`);
    const dense = async (options: string) => {
      const problems = new Problems();
      const { video, plan } = planned(`---\nvoice: none\n---\n## custom: One\nmodule: four.ts\n${options}\n\nWhich one? {bet} Keep it. {answer} That is all.\n`, file);
      lintPicture(await Composer.open(video, plan, 480, 270), problems);
      return problems.list.map(({ code }) => code);
    };
    const bet = "bet: Which one? Sun, Leaf, Star, Moon";
    assert.deepEqual([await dense(bet), await dense(`${bet}\nfocus: 2 x 2`)], [["dense"], []]);
  });
  it("may have text that nobody needs to read", async () => {
    const small = (layer: string) => `${types}export const draw: DrawCustom = (pen, scene, area) => {\n  pen.layer = "${layer}";\n  pen.text("as small as the print on a parcel", area.x, area.y + 90, { size: 9 });\n};\n`;
    const codes = async (name: string, layer: string) => {
      put(name, small(layer));
      const problems = new Problems();
      lintPicture((await open(script(name))).composer, problems);
      return problems.list.map(({ code }) => code);
    };
    assert.ok((await codes("small.ts", "label")).includes("small"));
    assert.deepEqual(await codes("scenery.ts", "scenery"), []);
  });
});

describe("a font", drawing, () => {
  const folder = temporary();
  const file = join(folder, "a.md");
  const script = (font: string) => `---\nvoice: none\n${font && `font: ${font}\n`}---\n## title: Wide or narrow\n\nThis is about letters.\n`;
  const oswald = depFile("@fontsource-variable/oswald/files/oswald-latin-wght-normal.woff2");
  const width = async (font: string) => {
    const { video, plan } = planned(script(font), file);
    const composer = await Composer.open(video, plan, 640, 360);
    composer.draw(1);
    return Math.round(composer.pen.drawn.filter(({ layer, kind }) => layer !== "caption" && kind === "text").reduce((sum, { w, size }) => sum + w / size, 0) * 100);
  };
  it("is one of those that are here, or a file", async () => {
    copyFileSync(oswald, join(folder, "brand.woff2"));
    const [plain, narrow, own] = [await width(""), await width("oswald"), await width("brand.woff2")];
    assert.ok(narrow < plain * 0.9, `${narrow} and ${plain}`);
    assert.ok(Math.abs(own - narrow) <= 2, `${own} and ${narrow}`);
    assert.equal(lookOf(planned(script("oswald"), file).video).head, "Oswald");
  });
  it("is missed at once, and a file that is none is named", async () => {
    assert.match(errors(script("gone.ttf"), file).join(), /^file: font: no file gone\.ttf \(looked in .*Fix: give a \.ttf/);
    writeFileSync(join(folder, "text.ttf"), "This is no font.");
    await assert.rejects(width("text.ttf"), /text\.ttf is no font that can be read: use \.ttf, \.otf or \.woff2/);
  });
  it("changes the pictures", () => {
    // a font that has been used cannot be replaced on Windows until this process ends
    const other = temporary();
    const piece = (font: string) => {
      const { video, plan } = planned(script(font), join(other, "a.md"));
      return piecesOf(video, plan, new Log(join(other, "a.md")))[0].file;
    };
    copyFileSync(oswald, join(other, "brand.woff2"));
    const [none, before] = [piece(""), piece("brand.woff2")];
    copyFileSync(depFile("@fontsource-variable/fredoka/files/fredoka-latin-wght-normal.woff2"), join(other, "brand.woff2"));
    assert.equal(new Set([none, before, piece("brand.woff2")]).size, 3);
  });
});
