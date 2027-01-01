// Drawings of the script's own: an SVG whose parts come, move and light up at the words of the narration.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { Composer } from "../narrated-video/scripts/lib/compose.ts";
import { lintPicture } from "../narrated-video/scripts/lib/lint.ts";
import { Log } from "../narrated-video/scripts/lib/log.ts";
import { piecesOf } from "../narrated-video/scripts/lib/pieces.ts";
import { Problems } from "../narrated-video/scripts/lib/problems.ts";
import { type Part, type Slip, boxOf, nearestOn, outline, readSvg, wrongColor } from "../narrated-video/scripts/lib/svg.ts";
import { drawing, errors, planned, staged, temporary } from "./tools.ts";

const read = (body: string, own = 'viewBox="0 0 1000 500"') => {
  const slips: Slip[] = [];
  const found = readSvg(`<svg ${own}>\n${body}\n</svg>`, 1, slips);
  return { drawing: found!, slips, part: (id: string) => found!.named.get(id)!, says: slips.map(({ line, what }) => `${line}: ${what}`) };
};
const box = (part: Part) => {
  const { x, y, w, h } = boxOf(part, () => 0)!;
  return [x, y, w, h].map(Math.round);
};
const script = (body: string, narration: string, more = "") => `## drawing: One\n${more}\n\`\`\`svg\n<svg viewBox="0 0 1920 1080">\n${body}\n</svg>\n\`\`\`\n\n${narration}\n`;

describe("the SVG of a drawing", () => {
  it("need not have a part with a name, but something in it", () => {
    assert.deepEqual(errors(script('<rect width="900" height="900"/>', "This is how it looks.")), []);
    assert.match(errors(script("", "This is how it looks.")).join(), /shows nothing/);
  });
  it("has the shapes that people draw with", () => {
    const { part, slips } = read(`<rect id="a" x="10" y="20" width="100" height="50"/><circle id="b" cx="200" cy="200" r="40"/><ellipse id="c" cx="400" cy="100" rx="60" ry="20"/>
<line id="d" x1="0" y1="0" x2="50" y2="80" stroke-width="2"/><polyline id="e" points="0,0 10,10 20,0"/><polygon id="f" points="500 100, 600 100, 550 200"/><path id="g" d="M700 100 h100 v50 h-100 z"/>`);
    assert.deepEqual(slips, []);
    assert.deepEqual([box(part("a")), box(part("b")), box(part("c")), box(part("f")), box(part("g"))], [[10, 20, 100, 50], [160, 160, 80, 80], [340, 80, 120, 40], [500, 100, 100, 100], [700, 100, 100, 50]]);
    assert.deepEqual(box(part("d")), [-1, -1, 52, 82], "with the width of its line");
  });
  it("moves, turns and scales groups", () => {
    const { part } = read('<g id="a" transform="translate(100 50) scale(2)"><rect id="b" width="10" height="20"/></g><rect id="c" width="100" height="10" transform="rotate(90 0 0)"/>');
    assert.deepEqual([box(part("a")), box(part("c"))], [[100, 50, 20, 40], [-10, 0, 10, 100]]);
  });
  it("uses a part again", () => {
    const { part, slips, drawing } = read('<defs><g id="tree"><rect width="10" height="30"/></g></defs><use id="left" href="#tree" x="100"/><use id="right" xlink:href="#tree" x="300" y="50"/>');
    assert.deepEqual(slips, []);
    assert.deepEqual([box(part("left")), box(part("right"))], [[100, 0, 10, 30], [300, 50, 10, 30]]);
    assert.deepEqual([...drawing.named.keys()], ["left", "right"], "what is only defined is not in the picture");
  });
  it("takes colours from attributes, styles and classes, and from around", () => {
    const { part } = read('<style>.wire { stroke: alt; stroke-width: 9 } #b { fill: good }</style><g fill="hi"><rect id="a" width="1" height="1"/><rect id="b" width="1" height="1"/><rect id="c" width="1" height="1" style="fill: #123456"/></g><path id="d" class="wire" d="M0 0 L9 9"/>');
    assert.deepEqual(["a", "b", "c", "d"].map((id) => part(id).style.fill), ["hi", "good", "#123456", "none"]);
    assert.deepEqual([part("d").style.stroke, part("d").style.width], ["alt", 9]);
  });
  it("makes visible what a browser would not", () => {
    const { part } = read('<line id="a" x1="0" y1="0" x2="9" y2="9"/><path id="b" d="M0 0 L9 9 L0 9" stroke="hi"/><path id="c" d="M0 0 L9 9 L0 9"/><path id="d" d="M0 0 L9 9" marker-end="url(#arrow)"/>');
    const look = (id: string) => [part(id).style.fill, part(id).style.stroke];
    assert.deepEqual([look("a"), look("b"), look("c"), look("d")], [["none", "ink"], ["none", "hi"], ["ink", "none"], ["none", "ink"]]);
    assert.ok(part("a").style.width > 2, "a line as thin as a hair is no line on a screen");
    assert.deepEqual(part("d").heads, [false, true]);
  });
  it("sets lines of text", () => {
    const { part } = read('<text id="a" x="10" y="20">One &amp; <tspan font-weight="700">two</tspan></text><text id="b" x="10" y="20"><tspan x="10">First</tspan><tspan x="10" dy="1.2em">Second</tspan></text>', 'viewBox="0 0 960 500"');
    assert.deepEqual(part("a").lines, [{ text: "One & two", x: 10, y: 20 }]);
    assert.deepEqual(part("b").lines, [{ text: "First", x: 10, y: 20 }, { text: "Second", x: 10, y: 44 }]);
  });
  it("turns around its hub", () => {
    const { part } = read('<g id="fan"><path d="M50 50 L90 40 Z"/><circle cx="50" cy="50" r="5"/></g><g id="door" transform-origin="10 0"><rect width="20" height="9"/></g><g id="car"><circle cx="1" cy="1" r="1"/><circle cx="9" cy="1" r="1"/></g>');
    assert.deepEqual([part("fan").hub, part("door").hub, part("car").hub], [[50, 50], [10, 0], undefined]);
  });
  const slips: Record<string, [body: string, says: RegExp]> = {
    "a tag that is never closed": ["<g>\n<rect width='1' height='1'/>", /^2: <g> is never closed$|^4: <\/svg> closes nothing: <g> of line 2 is still open$/],
    "a path that cannot be read": ['<path d="M10 10 L20"/>', /^2: this <path> cannot be drawn$/],
    "a path that begins nowhere": ['<path d="L20 20"/>', /^2: this <path> cannot be drawn$/],
    "a box without a size": ['<rect x="1" y="1"/>', /^2: this <rect> cannot be drawn$/],
    "two parts of one name": ['<g id="a"/>\n<g id="a"/>', /^3: two parts are called "a"$/],
    "a part that is not there": ['<use href="#b"/>', /^2: there is no part "b" to use$/],
    "a part made of itself": ['<g id="a"><use href="#a"/></g>', /^2: .*itself/],
    "a colour that is not there": ['<rect width="1" height="1" fill="url(#sky)"/>', /^2: fill: there is no gradient "sky"$/],
    "what is not drawn": ['<foreignObject/>', /^2: <foreignObject> is not drawn$/],
    "a colour that nobody knows": ['<rect width="1" height="1" fill="purpel"/>', /^2: fill: nobody knows the colour "purpel"$/],
    "one in a gradient": ['<linearGradient id="a">\n<stop offset="0" stop-color="hy"/></linearGradient>', /^3: stop-color: nobody knows the colour "hy"$/],
    "one in a style": ['<style>.wire { stroke: gren }</style>\n<path class="wire" d="M0 0 L9 9"/>', /^3: stroke: nobody knows the colour "gren"$/],
    "values without quotes": ["<rect width=10 height=20/>", /^2: this is no tag/],
    "a picture among words": ['<text>:art/key: Key</text>\n<text>The :art/key,color=red: is here</text>', /^3: :art\/key…: stands among words/],
  };
  for (const [name, [body, says]] of Object.entries(slips)) it(`says where there is ${name}`, () => assert.match(read(body).says[0] ?? "", says));
  it("knows the colours of the look, their shades, and those of a browser", () => {
    for (const color of ["hi", "hi-ink", "ink-light", "Tomato", "tomato-dark", "#abc", "#aabbccdd", "rgb(1 2 3 / 50%)", "hsl(120, 50%, 50%)", "none", "currentColor", "transparent"]) assert.equal(wrongColor(color), "", color);
    assert.match(wrongColor("purpel"), /^purple, or a colour of the look: ink sub/);
  });
  it("needs a size", () => assert.match(read("<g/>", "").says[0], /how large/));
});

describe("an outline", () => {
  const ends = (d: string) => outline(d)?.map((step) => step.slice(-2).map((x) => (typeof x === "number" ? Math.round(x * 10) / 10 : x)));
  it("goes on from where it is", () => {
    assert.deepEqual(ends("m10 10 20 0v5H0l-5-5z"), [[10, 10], [30, 10], [30, 15], [0, 15], [-5, 10], ["Z"]]);
    assert.deepEqual(ends("M0 0c1 1 2 2 3 3s2 2 3 3M9 9q1 1 2 0t2 0"), [[0, 0], [3, 3], [6, 6], [9, 9], [11, 9], [13, 9]]);
  });
  it("knows its point that is nearest to another one, also between two corners", () => {
    assert.deepEqual(nearestOn([[[0, 0], [100, 0], [100, 50]]], [40, 30]), [40, 0]);
    assert.deepEqual(nearestOn([[[0, 0], [100, 0]], [[0, 90], [10, 90]]], [200, 80]), [100, 0]);
    assert.equal(nearestOn([], [1, 1]), undefined);
  });
  it("mirrors the handle of a smooth curve", () => assert.deepEqual(outline("M0 0 C0 10 10 10 10 0 S20 -10 20 0")?.at(-1), ["C", 10, -10, 20, -10, 20, 0]));
  it("makes arcs of curves, also where the flags have no space between them", () => {
    assert.deepEqual(ends("M0 0a50 50 0 0150 50"), [[0, 0], [50, 50]]);
    assert.equal(ends("M0 0A10 10 0 1 1 0.1 0")!.length, 5, "nearly a circle");
    // an arc that is too small for its ends grows until it reaches them
    assert.deepEqual(ends("M0 0A1 1 0 0 1 100 0")!.at(-1), [100, 0]);
  });
  it("is none if numbers are missing", () => assert.deepEqual(["M", "M1", "M1 2 L3", "10 10", "M1 2 X3", "M0 0 A1 1 0 1 5"].map(outline), Array(6).fill(undefined)));
});

const pump = '<rect id="tank" x="1200" y="400" width="300" height="400" fill="#0000ff"/><path id="pipe" d="M200 900 H1200" stroke="#ff0000" stroke-width="40"/><g id="cold-drop"><text x="300" y="300" font-size="60">Drop</text></g>';
describe("what a script asks of a drawing", () => {
  const wrong = (narration: string, more = "") => errors(script(pump, narration, more))[0] ?? "";
  it("can name all its parts, as they are written or as they are said", () => {
    for (const mark of ["{tank: glow}", "{cold-drop: hop}", "{cold drop: hop}", "{Cold drop: to tank}", "{tank}", "{tank, pipe: dim}", "{tank and cold drop: hide}"]) assert.equal(wrong(`Here ${mark} it is.`), "", mark);
  });
  const slips: Record<string, RegExp> = {
    "{boiler: glow}": /no part "boiler" Fix: items here: tank, pipe, cold drop/,
    "{tank: explode}": /no action "explode"/,
    "{cold drop: to nowhere}": /"nowhere" is neither a part nor a point like 400,300/,
    "{cold drop: along nowhere}": /"nowhere" is no other part/,
    "{tank: level 140%}": /how full/,
    "{tank: turn}": /by how many degrees/,
    "{tank: hide pipe}": /"hide" takes no other part Fix: \{pipe: hide\}/,
    "{tank: color}": /which colour/,
    "{tank: color purpel}": /nobody knows the colour "purpel" Fix: purple/,
    "{cold drop: by up}": /how far across and down/,
    "{tank: glow in 3 s}": /"glow" takes no time Fix: \{tank: glow\}/,
    "{tank: spin in 3 s}": /"spin" takes no time Fix: \{tank: spin\}, and later \{tank: stop\}/,
    "{tank: level 100% in 90 s}": /90 s is longer than/,
  };
  for (const [mark, says] of Object.entries(slips)) it(`says what is wrong with ${mark}`, () => assert.match(wrong(`Here ${mark} it is.`), says));
  it("says what is wrong with a line that names a part", () => {
    assert.match(wrong("Here it is.", "- boiler | Boiler"), /item: the drawing has no part "boiler" Fix: its parts: tank, pipe, cold-drop/);
    assert.match(wrong("Here it is.", "- tank: explode | Tank"), /tank: no action "explode"/);
    assert.match(errors(script('<g id="air"/>', "Here is the air.", "- air | Cold air"))[0], /there is nothing to see in "air"/);
  });
  it("needs a drawing", () => {
    assert.match(errors("## drawing: One\n\nHere it is.")[0], /^drawing: a drawing scene without its drawing/);
    assert.match(errors("## drawing: One\nfile: none.svg\n\nHere it is.")[0], /none\.svg/);
  });
  it("tells the line of the script, or that of the file", () => {
    const problems = planned(script('<rect id="a"/>', "Here it is.")).problems;
    assert.deepEqual([problems[0].line, problems[0].message], [5, "this <rect> cannot be drawn"]);
    const folder = temporary();
    writeFileSync(join(folder, "a.svg"), '<svg viewBox="0 0 10 10">\n\n<rect id="a"/>\n</svg>');
    assert.match(errors("## drawing: One\nfile: a.svg\n\nHere it is.", join(folder, "a.md"))[0], /a\.svg:3: this <rect> cannot be drawn/);
  });
});

describe("a drawing in the film", drawing, () => {
  /** The colour at a point of the picture, "0000ff". */
  const colors = async (source: string) => {
    const { video, composer } = await staged(source);
    // the captions light up with every word
    composer.bare = true;
    return { video, composer, at: (t: number, x: number, y: number) => {
      composer.draw(t);
      const i = (Math.round(y / 3) * composer.surface.width + Math.round(x / 3)) * 4;
      return composer.surface.data().subarray(i, i + 3).toString("hex");
    } };
  };
  const words = "First there is only this picture, and nobody has said a thing about it. ";
  it("is there from the start, and a part that a mark brings in comes at its word", async () => {
    const { video, at } = await colors(script(pump, `${words}{pipe: draw} Now there is a pipe, too, and it stays there for a while.`));
    const [{ t }] = video.scenes[0].items.find(({ target }) => target === "pipe")!.acts;
    assert.equal(at(t - 0.2, 1300, 600), "0000ff");
    assert.notEqual(at(t - 0.2, 300, 900), "ff0000");
    // it draws itself from its beginning
    assert.deepEqual([at(t + 0.5, 300, 900) === "ff0000", at(t + 0.5, 1100, 900) === "ff0000"], [true, false]);
    assert.equal(at(t + 3, 1100, 900), "ff0000");
  });
  it("moves its parts to a point, to another part, by a distance and along a line", async () => {
    const ends = async (mark: string) => {
      const { where, scenes } = await staged(script(pump, `${words}{cold drop: ${mark}} Off it goes, and then it stays there until the end of all this.`));
      const { x, y } = where("Drop", scenes[0].end - 0.3)!;
      return [x, y].map((value) => Math.round(value / 20) * 20);
    };
    const [x, y] = [360, 280];
    assert.deepEqual(await ends("glow"), [x, y]);
    assert.deepEqual(await ends("to 900,500"), [900, 500]);
    assert.deepEqual(await ends("by 100,-100"), [x + 100, y - 100]);
    assert.deepEqual(await ends("to tank"), [1360, 600]);
    assert.deepEqual(await ends("along pipe"), [1200, 900]);
    assert.deepEqual(await ends("along pipe back"), [200, 900]);
  });
  it("takes as long for it as the mark says, so that two of them stay in step", async () => {
    const { video, at, composer } = await colors(script(pump, `${words}{tank: level 0% in 4 s} {cold drop: by 0,-200 over 4 seconds} Out it runs, slowly, and what floats on it goes along, until there is nothing left of it at all.`));
    const [{ t, long }] = video.scenes[0].items.find(({ target }) => target === "tank")!.acts;
    assert.equal(long, 4);
    const high = (time: number) => {
      composer.draw(time);
      return Math.round(composer.pen.drawn.find(({ text }) => text === "Drop")!.y);
    };
    const [start, half, end] = [high(t - 0.1), high(t + 2), high(t + 4.1)];
    assert.deepEqual([start - half, start - end], [100, 200]);
    assert.deepEqual([at(t + 2, 1350, 620), at(t + 2, 1350, 580) === "0000ff", at(t + 4.1, 1350, 780) === "0000ff"], ["0000ff", false, false]);
  });
  it("reads a time wherever one can be meant, and leaves it where it is said", async () => {
    const long = async (mark: string) => {
      const { scenes } = await staged(script(pump, `${words}{cold drop: ${mark}} Off it goes, and then it stays there until the end of all this.`));
      const [{ verb, arg, long }] = scenes[0].items.find(({ target }) => target === "cold-drop")!.acts;
      return [verb, arg, long];
    };
    assert.deepEqual(await long("to 900,500 in 2.5s"), ["to", "900,500", 2.5]);
    assert.deepEqual(await long("turn 90° slowly"), ["turn", "90", 4]);
    assert.deepEqual(await long("draw in 3 seconds"), ["draw", "", 3]);
    assert.deepEqual(await long("along pipe back in 3 s"), ["along", "pipe|back", 3]);
    assert.deepEqual(await long("along pipe in 3 s back"), ["along", "pipe|back", 3]);
    assert.deepEqual(await long("fade in"), ["dim", "", undefined]);
    assert.deepEqual(await long('say "Back in 5 s"'), ["say", "Back in 5 s", undefined]);
  });
  it("moves a part inside a group that is turned and scaled as far as any other", async () => {
    const { where, scenes } = await staged(script('<g transform="translate(400 400) rotate(90) scale(2)"><g id="drop"><text x="0" y="0" font-size="30" text-anchor="middle">Drop</text></g></g>', `${words}{drop: by 300,0} Off it goes, and then it stays there until the end of all this.`));
    const [from, to] = [where("Drop", 0.5)!, where("Drop", scenes[0].end - 0.3)!];
    assert.deepEqual([to.x - from.x, to.y - from.y].map(Math.round), [300, 0]);
  });
  it("fills a part, colours it and puts another in its place", async () => {
    const { video, at } = await colors(script(`${pump}<rect id="full-tank" x="1200" y="400" width="300" height="400" fill="#00ff00"/>`, `${words}{tank: level 50%} Now it is half full, and it stays like that for some time. {tank: color #ff00ff} Now it is another one, and it stays like that for some time. {tank: becomes full-tank} Now it is full, and that is the end of it, for good.`));
    const [level, color, other] = video.scenes[0].items.find(({ target }) => target === "tank")!.acts.map(({ t }) => t);
    assert.deepEqual([at(level - 0.2, 1350, 450), at(level + 2, 1350, 750)], ["0000ff", "0000ff"]);
    assert.notEqual(at(level + 2, 1350, 450), "0000ff");
    assert.equal(at(color + 1.5, 1350, 750), "ff00ff");
    assert.equal(at(other + 1.5, 1350, 450), "00ff00");
  });
  it("can begin half full", async () => {
    const { at } = await colors(script('<rect id="tank" level="50%" x="1200" y="400" width="300" height="400" fill="#0000ff"/>', words));
    assert.deepEqual([at(1, 1350, 450) === "0000ff", at(1, 1350, 750)], [false, "0000ff"]);
  });
  it("puts a part back in its place after another one has taken it", async () => {
    const { video, at } = await colors(script('<rect id="closed" x="900" y="300" width="100" height="300" fill="#0000ff"/><rect id="open" x="1300" y="300" width="100" height="300" fill="#00ff00"/>', `${words}{closed: becomes open} Now somebody opens it, and it stays like that for some time. {open: becomes closed} Then it is shut again, and it stays like that until the end.`));
    const [first, second] = ["closed", "open"].map((id) => video.scenes[0].items.find(({ target }) => target === id)!.acts.find(({ verb }) => verb === "becomes")!.t);
    const seen = (t: number) => [at(t, 950, 450) === "0000ff", at(t, 1350, 450) === "00ff00"];
    assert.deepEqual([seen(first - 0.2), seen(first + 1), seen(second + 1)], [[true, false], [false, true], [true, false]]);
  });
  it("lights up the edge of what is drawn, without a box around each emoji in it", async () => {
    const { video, composer, at } = await colors(script('<g id="boat"><rect x="800" y="500" width="400" height="100" fill="#0000ff"/><text x="900" y="480" font-size="120">🐕</text></g><g id="cat"><text x="1500" y="480" font-size="120">🐈</text></g>', `${words}Now look at the boat, please, for it is large. After that, there is the cat, and nothing more to say.`));
    const [boat, cat] = ["boat", "cat"].map((id) => video.scenes[0].items.find(({ target }) => target === id)!.heard);
    const parts = (color: string) => [0, 2, 4].map((i) => parseInt(color.slice(i, i + 2), 16));
    const mark = parts(composer.pen.look.mark.slice(1));
    const bright = (color: string) => parts(color).every((value, i) => Math.abs(value - mark[i]) < 40);
    assert.ok(bright(at(boat + 0.5, 1000, 607)), "the edge of the hull");
    // above the dog, where the frame of its picture would be
    const row = (t: number, y: number, from: number, to: number) => Array.from({ length: (to - from) / 6 }, (_, i) => at(t, from + i * 6, y)).filter(bright).length;
    const lit = (t: number, from: number, to: number) => Math.max(...Array.from({ length: 30 }, (_, i) => row(t, 340 + i * 4, from, to)));
    assert.ok(lit(boat + 0.5, 890, 1030) === 0, "no frame around the dog");
    assert.ok(lit(cat + 0.5, 1490, 1630) === 0, "nor around the cat");
    const changed = (x: number) => at(cat + 0.5, x, 434) !== at(cat - 0.6, x, 434);
    assert.deepEqual([changed(1636), changed(1484), changed(1690)], [true, true, false], "but light behind her, for she has no edge of her own");
  });
  it("lights up the letters of words, without a box around them", async () => {
    const { video, at } = await colors(script('<g id="load"><text x="900" y="600" font-size="160" font-weight="bold">LOAD</text></g>', `${words}Now look at the load, please, for it is large.`));
    const { heard } = video.scenes[0].items.find(({ target }) => target === "load")!;
    const row = (t: number, y: number) => Array.from({ length: 180 }, (_, i) => at(t, 870 + i * 3, y));
    const changed = (y: number) => {
      const before = row(heard - 0.6, y);
      return row(heard + 0.5, y).filter((color, i) => color !== before[i]).length;
    };
    // through the middle of the letters there is an edge on both sides of each stroke, and above and below them there is nothing
    assert.ok(changed(545) > 40, `${changed(545)} of the edges of the letters`);
    assert.deepEqual([440, 455, 630, 645].map(changed), [0, 0, 0, 0], "no box");
  });
  it("leaves what fills most of the picture as it is when its name is said, unless it is told to glow", async () => {
    const seen = async (mark: string) => {
      const { video, at } = await colors(script('<g id="kitchen"><rect x="100" y="150" width="1700" height="850" fill="#0000ff"/></g><rect id="oven" x="800" y="500" width="300" height="200" fill="#00ff00"/>', `${words}Now this ${mark}kitchen has all that anybody needs. And then there is the oven.`));
      const [kitchen, oven] = ["kitchen", "oven"].map((id) => video.scenes[0].items.find(({ target }) => target === id)!);
      const t = Math.max(kitchen.heard, kitchen.acts[0]?.t ?? 0);
      return [at(t + 0.6, 900, 144) !== at(t - 0.6, 900, 144), at(oven.heard + 0.6, 900, 494) !== at(t - 0.6, 900, 494)];
    };
    assert.deepEqual([await seen(""), await seen("{kitchen: glow} ")], [[false, true], [true, true]]);
  });
  it("lights up for a moment where a mark only names it, and for good where it is told to glow", async () => {
    const tail = "Now there it is, and we go on with something else for quite a while, so that nobody looks at it any longer.";
    const edge = async (mark: string) => {
      const { video, at } = await colors(script('<rect id="box" x="800" y="500" width="400" height="100" fill="#0000ff"/>', `${words}${mark} ${tail}`));
      const [{ t }] = video.scenes[0].items.find(({ target }) => target === "box")!.acts;
      const plain = at(t - 0.3, 1000, 607);
      return [at(t + 0.8, 1000, 607) !== plain, at(t + 5, 1000, 607) !== plain];
    };
    assert.deepEqual([await edge("{box}"), await edge("{box: glow}")], [[true, false], [true, true]]);
  });
  it("lights up neither of two gates when the voice only says gate", async () => {
    const gates = '<rect id="top-gate" x="300" y="300" width="100" height="300" fill="#0000ff"/><rect id="bottom-gate" x="1300" y="300" width="100" height="300" fill="#0000ff"/><rect id="gate-keeper" x="600" y="300" width="50" height="300"/><rect id="keeper" x="700" y="300" width="50" height="300"/>';
    const heard = async (text: string) => {
      const { scenes } = await staged(script(gates, `${words}${text}`));
      return scenes[0].items.filter(({ heard }) => Number.isFinite(heard)).map(({ target }) => target);
    };
    assert.deepEqual(await heard("Now the gate is shut, and it stays shut."), []);
    assert.deepEqual(await heard("Now the top gate is shut, and it stays shut."), ["top-gate"]);
    assert.deepEqual(await heard("Now the one at the bottom is shut, and it stays shut."), ["bottom-gate"]);
    assert.deepEqual(await heard("Now the keeper is there, and he stays there."), ["keeper"]);
    assert.deepEqual(await heard("Now the gate keeper is there, and he stays there."), ["gate-keeper"]);
  });
  it("may have as many parts as it likes, as nobody has to follow them all", () => {
    const parts = Array.from({ length: 14 }, (_, i) => `<rect id="stone-${i}" x="${i * 100}" y="500" width="80" height="80" fill="ink"/>`).join("");
    assert.deepEqual(planned(script(parts, `${words}That is all.`)).problems.filter(({ code }) => code === "dense"), []);
  });
  it("leaves out what the drawing itself hides, until a mark brings it in", async () => {
    const hidden = '<rect id="ghost" visibility="hidden" x="900" y="300" width="100" height="300" fill="#0000ff"/>';
    const { video, at } = await colors(script(hidden, `${words}{ghost: show} Now it is there, and it stays there until the end of all this.`));
    const [{ t }] = video.scenes[0].items.find(({ target }) => target === "ghost")!.acts;
    assert.deepEqual([at(t - 0.2, 950, 450) === "0000ff", at(t + 1, 950, 450)], [false, "0000ff"]);
    assert.match(planned(script(hidden, words)).problems.map(({ code, message }) => `${code}: ${message}`).join(), /^unsaid: "ghost" is hidden and never shown$/);
  });
  it("may hide in one scene what only another scene with the same drawing shows", () => {
    const folder = temporary();
    const part = (id: string, x: number) => `<rect id="${id}" display="none" x="${x}" y="300" width="100" height="300" fill="#0000ff"/>`;
    writeFileSync(join(folder, "pair.svg"), `<svg viewBox="0 0 1920 1080">${part("before", 200)}${part("after", 900)}${part("never", 1500)}</svg>`);
    const scene = (title: string, id: string) => `## drawing: ${title}\nfile: pair.svg\n\n${words}{${id}: show} Now it is there, and it stays there until the end of all this.\n\n`;
    const { problems } = planned(`---\nvoice: none\n---\n${scene("One", "before")}${scene("Two", "after")}`, join(folder, "a.md"));
    assert.deepEqual([...new Set(problems.map(({ code, message }) => `${code}: ${message}`))], ['unsaid: "never" is hidden and never shown']);
  });
  it("turns a part, and takes that for no turn of the viewers", async () => {
    const { video, at } = await colors(script('<g id="door"><rect x="900" y="300" width="40" height="300" fill="#0000ff"/></g>', `${words}{door: turn 90} Now it lies there, and it stays like that until the end of all this.`));
    const [{ t }] = video.scenes[0].items.find(({ target }) => target === "door")!.acts;
    assert.equal(video.scenes[0].yours, undefined);
    assert.deepEqual([at(t - 0.2, 920, 340), at(t - 0.2, 1040, 450) === "0000ff"], ["0000ff", false]);
    assert.deepEqual([at(t + 1.5, 920, 340) === "0000ff", at(t + 1.5, 1040, 450)], [false, "0000ff"]);
  });
  it("spins and flows until it is told to stop", async () => {
    const { video, composer } = await colors(script(`${pump}<g id="fan"><rect x="600" y="300" width="200" height="20"/><circle cx="700" cy="310" r="5"/></g>`, `${words}{fan: spin} {pipe: flow} Now all of it is moving, and it goes on and on like that. {fan, pipe: stop} And now it is still, and nothing moves any more in here.`));
    const [spin, stop] = video.scenes[0].items.find(({ target }) => target === "fan")!.acts.map(({ t }) => t);
    composer.draw(spin + 1);
    assert.ok(composer.clock.next < spin + 1.05, "every frame is another one");
    composer.draw(stop + 2.6);
    assert.ok(composer.clock.next > stop + 3, "nothing moves any more");
  });
  it("knows a part by its name only, and names in any order", async () => {
    const { scenes, codes } = await staged(script(pump, `${words}The pipe comes first here, and the tank after it, although they are listed the other way round.`, "- tank | A tank\n- pipe | The pipe"));
    const said = Object.fromEntries(scenes[0].items.map(({ target, said, heard }) => [target, said || heard]));
    assert.deepEqual([said.tank, said.pipe, said["cold-drop"]], ["tank", "pipe", "-"]);
    assert.ok(Number.isNaN(scenes[0].items.find(({ target }) => target === "cold-drop")!.heard), "nobody speaks of the drop");
    assert.deepEqual(codes, []);
  });
  it("lights up what the voice names", async () => {
    const { video, at } = await colors(script(pump, `${words}Now look at the tank, please, for it is large. After that, there is nothing more to say about any of it.`));
    const { heard } = video.scenes[0].items.find(({ target }) => target === "tank")!;
    const beside = (t: number) => at(t, 1194, 600);
    assert.notEqual(beside(heard + 0.8), beside(heard - 0.5));
    assert.equal(beside(heard + 3), beside(heard - 0.5));
  });
  it("goes near to a part and back, and the title makes room", async () => {
    const { where, scenes, codes } = await staged(script(pump, `${words}{zoom cold drop} Look at this drop from near, it is very small in here. {zoom out} And from here again, all of it can be seen at once.`));
    const [near, far] = scenes[0].camera.map(({ t }) => t);
    const [before, close, after] = [near - 0.2, near + 1.6, far + 1.6].map((t) => where("Drop", t)!);
    assert.ok(close.w > before.w * 2, `${close.w} from ${before.w}`);
    assert.ok(Math.abs(close.x - 960) < 60 && Math.abs(close.y - 440) < 120, "it is in the middle");
    assert.equal(Math.round(after.w), Math.round(before.w));
    assert.equal(where("One", near + 1.6), undefined);
    assert.ok(where("One", far + 1.6));
    assert.deepEqual(codes, []);
  });
  it("writes a name beside a part when it is said, off all other parts", async () => {
    const { where, scenes, composer } = await staged(script(pump, `${words}Here is the hot water, which is what all of this is about, after all.`, "- tank | Hot water"));
    const [item] = scenes[0].items;
    assert.equal(where("Hot water", item.cue - 0.2), undefined);
    const { x, y, w, h } = where("Hot water", item.cue + 1)!;
    assert.ok(x + w / 2 < 1200 || x - w / 2 > 1500 || y + h / 2 < 400 || y - h / 2 > 800, `it does not hide the tank: ${x} ${y}`);
    const problems = new Problems();
    lintPicture(composer, problems);
    assert.deepEqual(problems.list, []);
  });
  it("writes a name on the side that the script wants, if there is room for it", async () => {
    const side = async (at: string, body: string) => {
      const { where, scenes } = await staged(script(body, `${words}Here is the hot water, which is what all of this is about, after all.`, `- tank ${at} | Hot water`));
      const { x, y, w } = where("Hot water", scenes[0].end - 0.3)!;
      assert.ok(x - w / 2 > 0 && x + w / 2 < 1920, "it is in the picture");
      const [left, top, right, bottom] = [1200, 400, 1500, 800];
      return x + w / 2 < left - (body === pump ? 0 : 1160) ? "left" : x - w / 2 > right - (body === pump ? 0 : 1160) ? "right" : y < top ? "above" : y > bottom ? "below" : "inside";
    };
    for (const wish of ["left", "right", "above", "inside"]) assert.equal(await side(wish, pump), wish);
    const near = pump.replace('x="1200"', 'x="40"');
    assert.notEqual(await side("left", near), "left");
  });
  it("does what a line says when its name is said", async () => {
    const { scenes } = await staged(script(pump, `${words}The water comes through a pipe, and that takes some time in here.`, "- pipe: draw | A pipe"));
    const [item] = scenes[0].items;
    assert.deepEqual(item.acts.map(({ verb, t }) => [verb, t]), [["draw", item.cue]]);
  });
  it("draws all of itself, one line after the other", async () => {
    const { at } = await colors(script(pump, words, "show: draw"));
    assert.notEqual(at(0.3, 1100, 900), "ff0000");
    assert.equal(at(4.5, 1100, 900), "ff0000");
  });
  it("has the colours of the look, and shades of them", async () => {
    const { composer, at } = await colors(script('<rect x="0" y="0" width="960" height="1080" fill="hi"/><rect x="960" y="0" width="960" height="1080" fill="hi-dark"/>', words));
    const hi = composer.pen.look.hi.slice(1).toLowerCase();
    assert.deepEqual([at(1, 300, 600), at(1, 1500, 600) < hi], [hi, true]);
  });
  it("is looked over like any other picture", async () => {
    const { composer } = await staged(script('<text x="600" y="500" font-size="80">Compressor</text><path d="M300 475 H1500" stroke="ink" stroke-width="8"/>', words));
    const problems = new Problems();
    lintPicture(composer, problems);
    assert.deepEqual(problems.list.map(({ code }) => code), ["crossed"]);
  });
  it("says on which line a fault of it stands", async () => {
    const [text, line] = ['<text x="600" y="500" font-size="80">Compressor</text>', '<path d="M300 475 H1500" stroke="ink" stroke-width="8"/>'];
    const svg = `<svg viewBox="0 0 1920 1080">\n${line}\n<rect width="9" height="9"/>\n${text}\n</svg>`;
    const look = async (source: string, folder = temporary()) => {
      writeFileSync(join(folder, "pump.svg"), svg);
      const { video, plan } = planned(source, join(folder, "a.md"));
      const problems = new Problems();
      lintPicture(await Composer.open(video, plan, 640, 360), problems);
      return problems.list.filter(({ code }) => code === "crossed").map(({ line, message }) => `${line} ${message}`).join();
    };
    const inside = `---\nvoice: none\n---\n## drawing: A pump\n\n\`\`\`svg\n${svg}\n\`\`\`\n\n${words}\n`;
    assert.equal(inside.split("\n")[9], text);
    assert.match(await look(inside), /^10 a line runs through "Compressor" at 0:[\d.]+$/);
    assert.match(await look(`---\nvoice: none\n---\n## drawing: A pump\nfile: pump.svg\n\n${words}\n`), /^4 a line runs through "Compressor" at 0:[\d.]+ \(pump\.svg:4\)$/);
  });
  it("is drawn again when its file has changed", () => {
    const folder = temporary();
    mkdirSync(join(folder, ".nv"), { recursive: true });
    const file = join(folder, "a.md");
    const piece = (color: string) => {
      writeFileSync(join(folder, "a.svg"), `<svg viewBox="0 0 1920 1080"><defs><linearGradient id="g"><stop offset="0" stop-color="${color}"/></linearGradient></defs><rect width="99" height="99" fill="url(#g)"/></svg>`);
      const { video, plan } = planned(`---\nvoice: none\n---\n## drawing: One\nfile: a.svg\n\n${words}\n`, file);
      return piecesOf(video, plan, new Log(file))[0].own;
    };
    const first = piece("red");
    assert.equal(piece("red"), first);
    assert.notEqual(piece("blue"), first);
  });
  it("fits into an upright film below its title", async () => {
    const { where, composer } = await staged(script(pump, words).replace("0 0 1920 1080", "0 0 1600 1000"), "vertical");
    const { x, y, w } = where("Drop", 1)!;
    assert.ok(x - w / 2 > 0 && y > composer.pen.H * 0.2 && y < composer.pen.H * 0.7);
  });
});

describe("a picture of the script's own in place of an emoji", drawing, () => {
  const folder = temporary();
  writeFileSync(join(folder, "kitchen.svg"), `<svg viewBox="0 0 400 200"><rect width="400" height="200" fill="#ffff00"/><g id="pan" transform="translate(250 100)"><circle r="40" fill="#0000ff"/></g></svg>`);
  writeFileSync(join(folder, "wrong.svg"), '<svg viewBox="0 0 10 10">\n<rect id="a"/>\n</svg>');
  const film = (items: string, kind = "list") => planned(`---\nvoice: none\n---\n## ${kind}: One\n${items}\n\nFirst comes the pan, and it stays there for a while.\n`, join(folder, "a.md"));
  const seen = async (items: string, kind = "list") => {
    const { video, plan } = film(items, kind);
    const composer = await Composer.open(video, plan, 960, 540);
    const problems = new Problems();
    lintPicture(composer, problems);
    composer.draw(video.scenes[0].end - 0.5);
    const icons = composer.pen.drawn.filter((d) => d.kind === "icon");
    const middle = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) => {
      const i = (Math.round((y + h / 2) / 2) * 960 + Math.round((x + w / 2) / 2)) * 4;
      return composer.surface.data().subarray(i, i + 3).toString("hex");
    };
    return { icons: icons.map(({ text }) => text), colors: icons.map(middle), problems: problems.list.filter(({ code }) => /icon|drawing/.test(code)).map(({ message, fix }) => `${message} Fix: ${fix}`) };
  };
  it("is a file beside the script, or one part of it", async () => {
    const { icons, colors, problems } = await seen("- :kitchen: The kitchen\n- :kitchen#pan: The pan");
    assert.deepEqual([icons, colors, problems], [[":kitchen:", ":kitchen#pan:"], ["ffff00", "0000ff"], []]);
  });
  it("stands on a stage", async () => assert.deepEqual((await seen("- :kitchen#pan: Pan at 50", "stage")).colors, ["0000ff"]));
  it("comes before an icon of the same name", async () => {
    writeFileSync(join(folder, "server.svg"), '<svg viewBox="0 0 10 10"><rect width="10" height="10" fill="#00ff00"/></svg>');
    assert.deepEqual((await seen("- :server: The pan")).colors, ["00ff00"]);
  });
  it("is gone in the next film that has none", async () => {
    const [own] = (await seen("- :server: The pan")).colors;
    const { video, plan } = planned("---\nvoice: none\n---\n## list: One\n- :server: The pan\n\nFirst comes the pan, and it stays there for a while.\n");
    const composer = await Composer.open(video, plan, 960, 540);
    composer.draw(video.scenes[0].end - 0.5);
    const { x, y, w, h } = composer.pen.drawn.find((d) => d.kind === "icon")!;
    const seenAgain = composer.surface.data().subarray((Math.round((y + h / 2) / 2) * 960 + Math.round((x + w / 2) / 2)) * 4).subarray(0, 3).toString("hex");
    assert.deepEqual([own, seenAgain === own], ["00ff00", false]);
  });
  const slips: Record<string, RegExp> = {
    ":kitchen#pot: Pan": /^:kitchen#pot:: kitchen\.svg has no part "pot" Fix: its parts: pan$/,
    ":garden#pot: Pan": /^:garden#pot:: there is no garden\.svg beside the script Fix: /,
    ":wrong: Pan": /^wrong\.svg:2: this <rect> cannot be drawn/,
  };
  for (const [item, says] of Object.entries(slips)) it(`says what is wrong with ${item}`, async () => assert.match((await seen(`- ${item}`)).problems[0] ?? "", says));
  it("is drawn again when its file has changed", () => {
    const piece = (color: string) => {
      writeFileSync(join(folder, "pot.svg"), `<svg viewBox="0 0 10 10"><rect width="10" height="10" fill="${color}"/></svg>`);
      const { video, plan } = film("- :pot: Pan");
      return piecesOf(video, plan, new Log(join(folder, "a.md")))[0].own;
    };
    const first = piece("red");
    assert.equal(piece("red"), first);
    assert.notEqual(piece("blue"), first);
  });
});
