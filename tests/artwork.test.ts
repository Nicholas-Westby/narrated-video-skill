// Pixel checks compare pictures from the same run, so a new drawing needs no new reference PNG.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { illustrate, palm } from "../narrated-video/scripts/lib/artwork.ts";
import { type Picture, createSurface, loadPicture } from "../narrated-video/scripts/lib/canvas.ts";
import { GRIPS, MIRRORED, characterOptions, drawCharacter } from "../narrated-video/scripts/lib/characters.ts";
import { styles } from "../narrated-video/scripts/lib/finishes.ts";
import { objects, patterns } from "../narrated-video/scripts/lib/recipes.ts";
import { atlasOf, subjectGroups } from "../narrated-video/scripts/lib/subjects.ts";
import { swatches } from "../narrated-video/scripts/lib/swatches.ts";
import { drawing } from "./tools.ts";

const subjects = ["person", "icon", "photo", ...objects, ...patterns];

it("every picture, including a background, has a name of its own", () => {
  for (const name of subjects) {
    assert.match(name, /^[a-z][a-z0-9-]*$/);
    assert.equal(subjects.indexOf(name), subjects.lastIndexOf(name), name);
  }
});

function pixels(subject: string, o: Record<string, string> = {}, w = 100, h = w, cover = false, source?: Picture) {
  const g = createSurface(w, h).getContext("2d");
  g.drawImage(illustrate({ subject, o }, w, h, undefined, source, cover), 0, 0);
  return Buffer.from(g.getImageData(0, 0, w, h).data);
}

/** How many pixels changed by more than rounding alone. */
function changes(a: Buffer, b: Buffer, from = 0, to = a.length / 4) {
  let count = 0;
  for (let i = from * 4; i < to * 4; i += 4) {
    for (let j = i; j < i + 4; j++) if (Math.abs(a[j] - b[j]) > 5) {
      count++;
      break;
    }
  }
  return count;
}

describe("the picture library", drawing, () => {
  it("every object draws, and every pattern fills even a tall frame", () => {
    const seen = new Map<string, Buffer>();
    for (const name of [...objects, ...patterns]) {
      const pattern = patterns.includes(name);
      const data = pixels(name, {}, 72, pattern ? 104 : 72);
      let solid = 0, varied = false;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] >= 128) solid++;
        if (!varied && data.readUInt32LE(i) !== data.readUInt32LE(0)) varied = true;
      }
      assert.ok(varied, name);
      assert.ok(pattern ? solid === data.length / 4 : solid > 120 && solid < data.length / 4, name);
      for (const [other, prior] of seen) assert.ok(!prior.equals(data), `${name} draws exactly like ${other}`);
      seen.set(name, data);
    }
  });

  it("each face, body, garment and other choice changes the picture on its own", () => {
    for (const [key, choices] of Object.entries(characterOptions)) {
      const variants = new Map<string, Buffer>();
      for (const value of choices) {
        const icon = pixels("person", { [key]: value });
        for (const [other, previous] of variants) {
          assert.ok(changes(icon, previous) > 8, `${key}: ${other} and ${value}`);
        }
        variants.set(value, icon);
      }
    }
  });

  it("an expression keeps the same clothes and can animate a normally inanimate object", () => {
    const o = { hair: "braids", hat: "beret", outfit: "sailor", body: "octopus", hold: "wand" };
    const a = pixels("person", { ...o, face: "excited" }), b = pixels("person", { ...o, face: "sleepy" });
    assert.ok(changes(a, b) > 80);
    assert.equal(changes(a, b, 5000), 0);
    assert.ok(changes(a, pixels("person", { ...o, face: "excited", hold: "apple" }), 2500, 5500) > 80);
    for (const name of ["black-hole", "apple", "database", "cloud"]) {
      const plain = pixels(name);
      assert.ok(plain.equals(pixels(name, { face: "none" })), name);
      assert.ok(changes(plain, pixels(name, { face: "happy" })) > 30, name);
    }
  });

  it("any head can wear a costume and change its expression", () => {
    for (const head of characterOptions.head) {
      const figure = { head, body: "mermaid", outfit: "western", hat: "cowboy", accessory: "badge" };
      const happy = pixels("person", { ...figure, face: "grin" });
      const worried = pixels("person", { ...figure, face: "worried" });
      assert.ok(changes(happy, worried, 0, 5000) > 35, head);
      assert.equal(changes(happy, worried, 5000), 0, head);
      assert.ok(changes(happy, pixels("person", { ...figure, hat: "none", face: "grin" }), 0, 3000) > 100, head);
    }
  });

  it("feet, ears, hats, tentacles and raised hands stay within the icon", () => {
    const surface = createSurface(120, 120);
    const g = surface.getContext("2d");
    g.translate(10, 10);
    for (const body of characterOptions.body) for (const style of ["cartoon", "chibi", "fashion", "rubber-hose"]) {
      const o = { body, style, hair: "ponytail", hat: "wizard", ears: "elf", age: "child", shape: "round", pose: "cheer" };
      g.clearRect(-10, -10, 120, 120);
      drawCharacter(g, o, swatches(o));
      const { data } = g.getImageData(0, 0, 120, 120);
      let count = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i] > 128) {
        count++;
        const x = (i >> 2) % 120, y = Math.floor(i / 480);
        if (x < 10 || y < 10 || x >= 110 || y >= 110) assert.fail(`${style} ${body} outside at ${x},${y}`);
      }
      assert.ok(count > 500, style + " " + body);
    }
  });

  it("a prop can find either hand after turning and mirroring a figure", () => {
    for (const pose of characterOptions.pose) for (const style of ["cartoon", "chibi", "fashion"]) {
      const o = { pose, style, body: "centaur", skin: "#11FF33", flip: "horizontal", rotate: "35" };
      const data = pixels("person", o, 160);
      for (const side of [-1, 1]) {
        const [x, y] = palm(o, side);
        const i = 4 * (Math.floor(160 * (x + 0.5)) + 160 * Math.floor(160 * (y + 0.5)));
        assert.ok(data[i + 1] > 225 && data[i + 3] > 230, `${pose} ${style} ${side}`);
      }
    }
  });

  it("a spiral, a tree and the rim around a cutout are not cut off", async () => {
    const edge = (data: Buffer) => Math.max(...Array.from({ length: 100 }, (_, i) => [i, 9900 + i, 100 * i, 100 * i + 99].map((at) => data[4 * at + 3])).flat());
    for (const copies of ["5", "12", "30"]) assert.ok(edge(pixels("star", { arrange: "spiral", copies })) < 40, `spiral of ${copies}`);
    const tree = pixels("branches");
    for (const row of [40, 50, 60]) for (const x of [0, 99]) assert.ok(changes(tree, pixels("branches", { seed: "2" }), row * 100 + x, row * 100 + x + 1) === 0, `a twig at the edge, row ${row}`);
    const star = await loadPicture(readFileSync(atlasOf("film-star")!));
    for (const style of ["paper-cutout", "neon"]) assert.ok(edge(pixels("film-star", { style }, 100, 100, false, star)) < 40, style);
  });

  it("ears, horns and hair stay inside a space helmet", () => {
    const bald = pixels("person", { hat: "space", hair: "none" });
    for (const more of [...characterOptions.head.map((head) => ({ head })), ...characterOptions.hair.map((hair) => ({ hair }))]) {
      const worn = pixels("person", { hat: "space", ...more });
      let out = 0;
      for (let i = 0; i < 4500; i++) if (Math.hypot((i % 100 + 0.5 - 50) / 28, (Math.floor(i / 100) + 0.5 - 30.4) / 29) > 1) out += changes(bald, worn, i, i + 1);
      assert.equal(out, 0, JSON.stringify(more));
    }
  });

  it("an added face has lines that can be read there, and sits on the cutout", async () => {
    for (const [lines, names] of Object.entries({ light: ["nebula", "circuits", "spirograph"], dark: ["paper", "sand", "grid"] })) {
      for (const name of names) assert.equal(changes(pixels(name, { face: "laugh" }), pixels(name, { face: "laugh", lines })), 0, `${name} needs ${lines} lines`);
    }
    for (const names of Object.values(subjectGroups)) {
      const sheet = await loadPicture(readFileSync(atlasOf(names[0])!));
      for (const name of names) {
        const plain = pixels(name, {}, 100, 100, false, sheet), faced = pixels(name, { face: "laugh" }, 100, 100, false, sheet);
        let on = 0;
        for (let i = 0; i < 1e4; i++) if (plain[4 * i + 3] > 128) on += changes(plain, faced, i, i + 1);
        assert.ok(on > 20 && on > 0.8 * changes(plain, faced), `${name}: the face is beside it`);
      }
    }
  });

  it("whatever somebody holds is in the hand: gripped at its shaft, or standing on the palm", () => {
    const empty = pixels("person", { pose: "present" });
    const [x, y] = palm({ pose: "present" }, 1).map((part) => Math.round(100 * (part + 0.5)));
    for (const name of objects) {
      const grip = GRIPS[name];
      if (grip) {
        const column = MIRRORED.includes(name) ? 100 - grip[0] : grip[0];
        assert.ok(pixels(name)[4 * (grip[1] * 100 + column) + 3] > 128, `${name} is not where the hand takes it`);
        continue;
      }
      const held = pixels("person", { pose: "present", hold: name });
      const rows = Array.from({ length: 7 }, (_, i) => y - 3 + i);
      assert.ok(rows.reduce((sum, row) => sum + changes(empty, held, row * 100 + x - 4, row * 100 + x + 5), 0) > 2, `${name} hangs over the hand`);
    }
  });

  it("the hands of broad people are free of their clothes, and a portrait has room for them", () => {
    for (const body of ["human", "giant"]) for (const build of characterOptions.build) for (const framing of characterOptions.framing) for (const pose of ["present", "point", "cheer"]) {
      const o = { body, build, framing, pose, style: "cartoon", skin: "#11FF33" };
      const data = pixels("person", o, 160), name = Object.values(o).join(" ");
      const [x, y] = palm(o, -1);
      const i = 4 * (Math.floor(160 * (x + 0.5)) + 160 * Math.floor(160 * (y + 0.5)));
      assert.ok(data[i + 1] > 225 && data[i + 3] > 230, `${name}: something is over the hand`);
      for (let row = 0; row < 160; row++) for (const column of [0, 159]) assert.ok(data[4 * (row * 160 + column) + 3] < 128, `${name}: cut off at the side`);
    }
  });

  it("the same seed and phase reproduce a pattern, and either can change the design", () => {
    const stars = pixels("starry-night", { seed: "12" });
    assert.ok(changes(stars, pixels("starry-night", { seed: "13" })) > 100);
    assert.ok(stars.equals(pixels("starry-night", { seed: "12" })));
    for (const name of ["julia", "chladni"]) {
      const a = pixels(name, { phase: "24" });
      assert.ok(changes(a, pixels(name, { phase: "124" })) > 100, name);
      assert.ok(a.equals(pixels(name, { phase: "384" })), name);
    }
  });

  it("nothing shows through a backdrop in any style, upright or turned", () => {
    for (const style of styles) for (const rotate of style === "knit" ? ["0", "35"] : ["0"]) {
      const data = pixels("plaid", { style, rotate }, 48, 27, true);
      for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) assert.fail(`${style} turned by ${rotate}: a hole at ${(i >> 2) % 48},${Math.floor(i / 192)}`);
    }
  });

  it("a wallpaper has no empty place, however many copies it is made of", () => {
    const filled = (o: Record<string, string>, w: number, h: number, x0: number, y0: number) => {
      const data = pixels("paper", o, w, h);
      let count = 0;
      for (let y = Math.floor(y0 * h); y < (y0 + 0.5) * h; y++) for (let x = Math.floor(x0 * w); x < (x0 + 0.5) * w; x++) if (data[4 * (y * w + x) + 3] > 128) count++;
      return count / (w * h / 4);
    };
    for (const [w, h] of [[160, 90], [90, 160], [100, 100]]) for (const copies of ["1", "5", "12", "40"]) {
      // as much in the last corner as in the first
      const [first, last] = [[0, 0], [0.5, 0.5]].map(([x, y]) => filled({ arrange: "wallpaper", copies }, w, h, x, y));
      assert.ok(first > 0.25 && Math.abs(first - last) < 0.05, `${copies} copies on ${w}x${h}: ${first} and ${last}`);
      if (copies === "12") assert.ok(filled({ arrange: "scatter", copies }, w, h, 0.5, 0.5) > 0.1, `scatter on ${w}x${h}`);
    }
  });

  it("a material colours only the object and can be turned off", () => {
    const plain = pixels("apple", { palette: "lagoon" }), texture = { texture: "wood", palette: "lagoon" };
    const painted = pixels("apple", texture);
    assert.ok(changes(plain, painted) > 500);
    for (let i = 3; i < plain.length; i += 4) if (plain[i] === 0) assert.equal(painted[i], 0);
    assert.ok(plain.equals(pixels("apple", { ...texture, amount: "0" })));
  });
});
