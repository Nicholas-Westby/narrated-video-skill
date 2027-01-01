// What the checks see in a drawing, whoever has written it: lines that run through words, words that stand out of their box, words that something
// covers, and words that can hardly be told from what is behind them.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import { Composer } from "../narrated-video/scripts/lib/compose.ts";
import { lintPicture } from "../narrated-video/scripts/lib/lint.ts";
import { Problems } from "../narrated-video/scripts/lib/problems.ts";
import { SKILL, drawing, planned, temporary } from "./tools.ts";

const COMMON = `import { type DrawCustom, heading } from ${JSON.stringify(pathToFileURL(join(SKILL, "scripts/lib/scenes/common.ts")).href)};\n`;

describe("what the checks see in a drawing", drawing, () => {
  const folder = temporary();
  let count = 0;
  /** What the checks say about the body of a draw function: "crossed Compressor". */
  const seen = async (body: string, { look = "print", narration = "Here it is, and it stays there for a while." } = {}): Promise<string[]> => {
    const name = `d${count++}.ts`;
    writeFileSync(join(folder, name), `${COMMON}export const draw: DrawCustom = (pen, scene, area) => {\n  const { g, look } = pen;\n${body}\n};\n`);
    const { video, plan } = planned(`---\nvoice: none\nlook: ${look}\n---\n## custom: One\nmodule: ${name}\n- 🔧 Later\n\n${narration} {Later} And this comes at the end of it.\n`, join(folder, "a.md"));
    const [problems, composer] = [new Problems(), await Composer.open(video, plan, 480, 270)];
    lintPicture(composer, problems);
    composer.close();
    return problems.list.map(({ code, message }) => `${code} ${/"([^"]*)"/.exec(message)?.[1] ?? message}`);
  };
  const label = 'pen.label("Compressor", 960, 540, 80);';

  describe("a line that runs through a word", () => {
    const lines: Record<string, string> = {
      "of the pen": `pen.line([[300, 540], [1600, 560]]); ${label}`,
      "over it": `${label} pen.line([[960, 200], [960, 900]], { color: look.mark });`,
      "that is an arrow": `${label} pen.arrow([500, 300], [1400, 760], { color: look.alt });`,
      "that is curved": `${label} pen.arrow([400, 700], [1500, 700], { bend: 160 });`,
      "of the canvas itself": `${label} g.strokeStyle = look.ink; g.lineWidth = 6; g.beginPath(); g.moveTo(300, 540); g.lineTo(1600, 540); g.stroke();`,
      "that is a thin box": `g.fillStyle = look.ink; g.fillRect(300, 536, 1300, 8); ${label}`,
      "inside of something turned": `pen.place(960, 540, () => { pen.label("Compressor", 0, 0, 80); pen.line([[0, -300], [0, 300]]); }, { angle: 0.6 });`,
      "of a ring": `${label} pen.disc(960, 940, 400, { stroke: look.mark, width: 8 });`,
    };
    for (const [name, body] of Object.entries(lines)) it(name, async () => assert.deepEqual(await seen(body), ["crossed Compressor"]));
    it("behind a wide gap", async () => assert.deepEqual(await seen('pen.text("Time      Place", 500, 540, { size: 60, family: "JetBrains Mono" }); pen.line([[950, 300], [950, 800]]);'), ["crossed Time      Place"]));
    it("of a frame that ends in the middle of a column", async () => assert.deepEqual(await seen('pen.text("Time      Place", 500, 540, { size: 60, family: "JetBrains Mono" }); pen.box({ x: 480, y: 500, w: 470, h: 80 }, 10, undefined, look.ink, 5);'), ["crossed Time      Place"]));
    it("of a formula, where gaps in its source are none in the picture", async () => assert.deepEqual(await seen('pen.words("E  =  m", { x: 740, y: 490, w: 440, h: 100 }, 80); pen.line([[300, 540], [1600, 560]]);'), ["crossed E  =  m"]));
    it("is told with what to do about it", async () => {
      const problems = new Problems();
      writeFileSync(join(folder, "told.ts"), `${COMMON}export const draw: DrawCustom = (pen) => { pen.line([[300, 540], [1600, 560]]); ${label} };\n`);
      const { video, plan } = planned("---\nvoice: none\nlook: print\n---\n## custom: One\nmodule: told.ts\n\nHere it is, and it stays there for a while.\n", join(folder, "a.md"));
      lintPicture(await Composer.open(video, plan, 480, 270), problems);
      assert.match(problems.list[0].message, /^a line runs through "Compressor" at 0:0\d\.\d$/);
      assert.match(problems.list[0].fix, /move .*pen\.chip/);
    });
  });
  describe("a line that is no trouble", () => {
    const lines: Record<string, string> = {
      "stands under the word": `${label} pen.line([[740, 590], [1180, 590]]);`,
      "strikes it out": `${label} pen.line([[730, 540], [1190, 540]], { color: look.bad, width: 8 });`,
      "strikes out a whole row of columns": `pen.text("Time      Place", 500, 540, { size: 60, family: "JetBrains Mono" }); pen.line([[490, 540], [1050, 540]], { color: look.bad, width: 8 });`,
      "ends beside it": `${label} pen.arrow([300, 540], [735, 540], {}); pen.line([[960, 100], [960, 505]]);`,
      "goes behind the plate of the word": `pen.line([[300, 540], [1600, 540]]); pen.chip("Compressor", 960, 540, { size: 60 });`,
      "is covered by a box": `pen.line([[300, 540], [1600, 540]]); pen.box({ x: 600, y: 440, w: 720, h: 200 }, 20, look.card); ${label}`,
      "goes around it": `${label} pen.disc(960, 540, 330, { stroke: look.mark });`,
      "is interrupted for it": `pen.measure([400, 540], [1520, 540], "Compressor");`,
      "is a faint grid": `pen.g.globalAlpha = 0.5; for (let y = 60; y < 1000; y += 60) pen.line([[60, y], [1860, y]], { color: look.line, width: 2 }); pen.g.globalAlpha = 1; ${label}`,
      "is called scenery": `pen.layer = "scenery"; pen.line([[300, 540], [1600, 540]]); pen.layer = "custom"; ${label}`,
      "is not to be seen": `g.save(); g.beginPath(); g.rect(0, 0, 500, 1080); g.clip(); pen.line([[300, 540], [1600, 540]]); g.restore(); ${label}`,
      "stands in a wide gap": `pen.text("Time      Place", 500, 540, { size: 60, family: "JetBrains Mono" }); pen.line([[750, 300], [750, 800]]);`,
      "stands where the line has not begun": `pen.line([[560, 300], [560, 800]]); pen.text("      Place", 500, 540, { size: 60, family: "JetBrains Mono" });`,
      "only sweeps over it": `const turn = (pen.clock.live() - scene.start) * 2.2; pen.line([[960, 940], [960 + Math.cos(turn) * 700, 940 + Math.sin(turn) * 700]]); ${label}`,
    };
    for (const [name, body] of Object.entries(lines)) it(name, async () => assert.deepEqual(await seen(body), []));
  });
  describe("a word that stands out of its box", () => {
    const boxes: Record<string, string> = {
      "of the pen": `pen.box({ x: 860, y: 480, w: 200, h: 120 }, 16, look.card, look.ink, 5); ${label}`,
      "that is a card": `pen.card({ x: 860, y: 480, w: 200, h: 120 }); ${label}`,
      "that is round": `pen.disc(960, 540, 130, { fill: "#FFE08A" }); ${label}`,
      "of the canvas itself, with words of the canvas": `g.fillStyle = "#FFE08A"; g.fillRect(860, 480, 200, 120); g.fillStyle = look.ink; g.font = '700 80px "NV Figtree"'; g.textAlign = "center"; g.fillText("Compressor", 960, 565);`,
      "to one side": `pen.box({ x: 700, y: 480, w: 400, h: 120 }, 16, "#FFE08A"); pen.text("Compressor", 760, 540, { size: 80 });`,
      "of some points": `pen.shape([[860, 480], [1060, 480], [1060, 600], [860, 600]], "#FFE08A"); ${label}`,
      "that is only drawn around it": `pen.box({ x: 860, y: 480, w: 200, h: 120 }, 16, undefined, look.ink, 5); ${label}`,
    };
    for (const [name, body] of Object.entries(boxes)) it(name, async () => assert.deepEqual(await seen(body), ["spill Compressor"]));
    it("with its last lines", async () => {
      const body = 'pen.box({ x: 700, y: 400, w: 520, h: 130 }, 16, "#FFE08A"); ["One line", "Another line", "A third one"].forEach((line, i) => pen.text(line, 740, 440 + i * 62, { size: 50 }));';
      assert.deepEqual(await seen(body), ["spill A third one"]);
    });
  });
  describe("a word that is no trouble", () => {
    const boxes: Record<string, string> = {
      "fills its box": `pen.box({ x: 730, y: 480, w: 460, h: 120 }, 16, "#FFE08A"); ${label}`,
      "has a marker behind one of its parts": `pen.box({ x: 900, y: 500, w: 130, h: 84 }, 8, "#FFE08A"); ${label}`,
      "has a marker behind a part of a column": `pen.box({ x: 900, y: 505, w: 200, h: 70 }, 8, "#FFE08A"); pen.text("Time      Place", 500, 540, { size: 60, family: "JetBrains Mono" });`,
      "has a box around the word above it in the same column": `pen.box({ x: 840, y: 460, w: 220, h: 94 }, 16, "#FFE08A"); ["Time      Place", "Nine      Paris"].forEach((line, i) => pen.text(line, 500, 510 + i * 75, { size: 60, family: "JetBrains Mono" }));`,
      "has a chip on the edge of a card": `pen.card({ x: 500, y: 540, w: 900, h: 400 }); pen.chip("Compressor", 960, 540, { size: 50 });`,
      "stands in the middle of a large picture": `pen.shape([[0, 700], [960, 300], [1920, 700], [1920, 1080], [0, 1080]], "#FFE08A"); ${label}`,
      "stands on something that nobody sees": `pen.box({ x: 860, y: 480, w: 200, h: 120 }, 16, look.bg[0]); ${label}`,
      "has spaces that stand out of it": `pen.box({ x: 730, y: 480, w: 460, h: 120 }, 16, "#FFE08A"); pen.label("    Compressor    ", 960, 540, 80);`,
      "lies on scenery": `pen.layer = "scenery"; pen.disc(960, 540, 130, { fill: "#FFE08A" }); pen.layer = "custom"; ${label}`,
    };
    for (const [name, body] of Object.entries(boxes)) it(name, async () => assert.deepEqual(await seen(body), []));
  });
  it("words that something covers, or other words", async () => {
    assert.deepEqual(await seen(`${label} pen.box({ x: 900, y: 440, w: 500, h: 220 }, 16, "#FFE08A");`), ["overlap Compressor"]);
    assert.deepEqual(await seen(`${label} pen.icon("🔧", 1000, 540, 160);`), ["overlap Compressor"]);
    assert.deepEqual(await seen(`${label} pen.label("Pressure", 1000, 560, 70, { color: look.mark });`), ["overlap Compressor"]);
    assert.deepEqual(await seen(`pen.icon("🔧", 960, 540, 400); ${label}`), [], "a word may stand on a picture");
    assert.deepEqual(await seen(`pen.label("Compressor", 964, 544, 80, { color: look.line }); ${label}`), [], "and may have a shadow");
    assert.deepEqual(await seen(`${label} pen.layer = "ball"; pen.text("On   it", 960, 540, { size: 0 });`), ["small On   it"], "what has no size lies on nothing");
    assert.deepEqual(await seen('pen.text("On   it", 960, 540, { size: 0 }); pen.line([[300, 540], [1600, 540]]);'), ["small On   it"], "and nothing runs through it");
  });
  it("gaps between words hide nothing", async () => {
    // 36 px a letter: the gap is between 644 and 860
    const line = 'pen.text("NAME      READY", 500, 540, { size: 60, family: "JetBrains Mono" });';
    const over = (x: number, w: number, color = "#FFE08A") => seen(`${line} pen.box({ x: ${x}, y: 440, w: ${w}, h: 200 }, 16, "${color}");`);
    assert.deepEqual(await seen(line), []);
    assert.deepEqual(await seen(line.replace("NAME", "    ")), [], "nor does a line that begins further in");
    assert.deepEqual(await seen(line.replace("  READY", " `READY`")), [], "nor a small sign after one");
    assert.deepEqual(await over(400, 800, "rgba(0,0,0,0.2)"), [], "also in a light shade");
    assert.deepEqual(await over(664, 176), [], "and something may stand in a gap");
    assert.deepEqual(await over(664, 176, "#1B1F27"), [], "whatever its colour is");
    assert.deepEqual(await seen(`pen.box({ x: 664, y: 440, w: 176, h: 200 }, 16, "#1B1F27"); ${line}`), [], "also behind the line");
    assert.deepEqual(await seen(`${line} pen.box({ x: 840, y: 480, w: 220, h: 120 }, 16, undefined, look.ink, 5);`), [], "a frame may be around one of the words");
    for (const layer of ["custom", "ball"]) {
      const number = (x: number) => seen(`${line} pen.layer = "${layer}"; pen.text("42", ${x}, 540, { size: 60, align: "center" });`);
      assert.deepEqual([await number(750), await number(930)], [[], ["overlap 42"]], "a number has its place between two words, and not on one");
    }
    const ball = (x: number) => seen(`pen.layer = "ball"; pen.icon("⚽", ${x}, 540, 90); pen.layer = "custom"; ${line}`);
    assert.deepEqual([await ball(750), await ball(950)], [[], ["overlap NAME      READY"]], "and so has a picture");
    assert.deepEqual(await over(850, 300), ["overlap NAME      READY"], "but not on a word");
    assert.deepEqual(await over(932, 36), ["overlap NAME      READY"], "nor on a single letter of it");
    assert.deepEqual(await seen(`${line} pen.icon("⬛", 950, 540, 200);`), ["overlap NAME      READY"], "also if it has the colour of the letters");
    assert.deepEqual(await seen(`${line} pen.layer = "moving"; pen.box({ x: 850, y: 440, w: 300, h: 200 }, 16, "#FFE08A");`), [], "unless it only passes by");
  });
  it("words that can hardly be read on what is behind them", async () => {
    assert.deepEqual(await seen('pen.box({ x: 500, y: 400, w: 900, h: 300 }, 16, "#2A3350"); pen.label("Compressor", 960, 540, 80, { color: "#1B2238" });'), ["faint Compressor"]);
    assert.deepEqual(await seen(`pen.shape([[0, 0], [960, 0], [960, 1080], [0, 1080]], look.ink); ${label}`), ["faint Compressor"], "also half of a word");
    assert.deepEqual(await seen('pen.box({ x: 500, y: 400, w: 900, h: 300 }, 16, "#2A3350"); pen.label("Compressor", 960, 540, 80, { color: "#FFFFFF" });'), []);
  });
});
