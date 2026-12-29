// What the parts of a drawing are made of: fill="wood" has the shades and the grain of wood, and shadow="14" lets a part stand out.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { lintPicture } from "../narrated-video/scripts/lib/lint.ts";
import { MATERIALS } from "../narrated-video/scripts/lib/materials.ts";
import { Problems } from "../narrated-video/scripts/lib/problems.ts";
import { type Slip, readSvg, wrongColor } from "../narrated-video/scripts/lib/svg.ts";
import { errors, staged } from "./tools.ts";

const words = "First there is only this picture, and nobody has said a thing about it. ";
const script = (body: string, narration = words) => `## drawing: One\n\`\`\`svg\n<svg viewBox="0 0 1920 1080">\n${body}\n</svg>\n\`\`\`\n\n${narration}\n`;
/** The colours of a drawing at some points, each as red, green and blue. */
const seen = async (body: string, narration?: string) => {
  const { video, composer } = await staged(script(body, narration));
  composer.bare = true;
  const at = (t: number, x: number, y: number) => {
    const i = (Math.round(y / 3) * composer.surface.width + Math.round(x / 3)) * 4;
    composer.draw(t);
    return [...composer.surface.data().subarray(i, i + 3)];
  };
  return { video, composer, at };
};
const light = ([r, g, b]: number[]) => r * 0.3 + g * 0.59 + b * 0.11;
const box = 'x="600" y="300" width="700" height="500"';

describe("what a part of a drawing is made of", () => {
  it("is known by its name, as it is, lighter and darker", () => {
    for (const name of Object.keys(MATERIALS)) assert.deepEqual([name, `${name}-light`, `${name}-dark`].map(wrongColor), ["", "", ""], name);
    assert.match(wrongColor("wod"), /^wood, or /);
    assert.match(wrongColor("nothing-like-it"), /what it is made of: glass /);
  });
  it("has shades of its own in every material, and the same ones each time", async () => {
    for (const name of Object.keys(MATERIALS)) {
      const [one, again] = [await seen(`<rect ${box} fill="${name}"/>`), await seen(`<rect ${box} fill="${name}"/>`)];
      const spots = Array.from({ length: 60 }, (_, i) => [620 + (i % 10) * 70, 312 + Math.floor(i / 10) * 95] as const);
      const colors = spots.map(([x, y]) => one.at(1, x, y).join());
      assert.ok(new Set(colors).size > 3, `${name} is one flat colour`);
      assert.deepEqual(spots.map(([x, y]) => again.at(1, x, y).join()), colors, name);
    }
  });
  it("can be darker or lighter than usual", async () => {
    const shine = async (name: string) => light((await seen(`<rect ${box} fill="${name}"/>`)).at(1, 950, 550));
    const [dark, plain, bright] = [await shine("sky-dark"), await shine("sky"), await shine("sky-light")];
    assert.ok(dark < plain - 20 && plain < bright - 5, [dark, plain, bright].join());
  });
  it("makes a tube of a thick line, and a plain one of a thin line", async () => {
    const { at } = await seen('<path d="M300 400 H1600" stroke="copper" stroke-width="60"/><path d="M300 700 H1600" stroke="copper" stroke-width="6"/>');
    assert.ok(light(at(1, 900, 390)) > light(at(1, 900, 426)) + 40, "light runs along it");
    assert.notDeepEqual(at(1, 900, 700), at(1, 900, 760));
  });
  it("gives words a colour, too, and takes another one on", async () => {
    const { video, at } = await seen(`<rect id="door" ${box} fill="wood"/><text x="100" y="200" font-size="120" fill="brass">Brass</text>`, `${words}{door: color #0000ff} Now it is blue, and it stays like that for some time.`);
    const [{ t }] = video.scenes[0].items.find(({ target }) => target === "door")!.acts;
    const [before, after] = [at(t - 0.2, 950, 552), at(t + 1.5, 950, 552)];
    assert.ok(before[0] > before[2] + 40 && after[2] > after[0] + 40, `${before} ${after}`);
  });
  it("shows the surface of water where the water ends", async () => {
    const { at } = await seen(`<rect id="lock" level="50%" ${box} fill="water"/>`);
    assert.ok(light(at(1, 950, 553)) > light(at(1, 950, 580)) + 30, "a line of light on it");
    const full = await seen(`<rect id="lock" ${box} fill="water"/>`);
    assert.ok(Math.abs(light(full.at(1, 950, 553)) - light(full.at(1, 950, 580))) < 30, "and none within it");
  });
  it("keeps its grain to itself: neither its lines nor its stones run through words", async () => {
    for (const name of ["wood", "brick", "stone", "soil"]) {
      const { composer } = await staged(script(`<rect ${box} fill="${name}"/><text x="950" y="560" font-size="90" text-anchor="middle" fill="#ffffff">OPEN TODAY</text>`));
      const problems = new Problems();
      lintPicture(composer, problems);
      assert.deepEqual(problems.list.filter(({ code }) => code === "crossed"), [], name);
    }
  });
});

describe("a part that stands out", () => {
  it("has a soft shadow below, and none without being asked", async () => {
    const card = (more: string) => seen(`<rect width="1920" height="1080" fill="#ffffff"/><rect ${box} fill="#ff0000" ${more}/>`);
    const [plain, out] = [await card(""), await card('shadow="24"')];
    assert.deepEqual([plain.at(1, 950, 810), light(out.at(1, 950, 810)) < 245], [[255, 255, 255], true]);
    assert.ok(light(out.at(1, 950, 810)) < light(out.at(1, 950, 830)), "it fades");
    assert.deepEqual([out.at(1, 950, 285), out.at(1, 950, 550)], [plain.at(1, 950, 285), plain.at(1, 950, 550)]);
  });
  it("says what it takes", () => {
    const slips: Slip[] = [];
    const found = readSvg('<svg viewBox="0 0 100 100"><rect id="a" width="9" height="9" shadow="yes"/><rect id="b" width="9" height="9" shadow="30"/><rect id="c" width="9" height="9"/></svg>', 1, slips)!;
    assert.deepEqual(["a", "b", "c"].map((id) => found.named.get(id)!.shadow > 0), [true, true, false]);
    assert.deepEqual(errors(script('<rect id="a" width="900" height="900" shadow="soft"/>')), []);
  });
});
