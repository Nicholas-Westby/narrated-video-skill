// Formulas: which part of the TeX is meant, what is said for it, and where its meaning is written.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Composer } from "../narrated-video/scripts/lib/compose.ts";
import { lintPicture } from "../narrated-video/scripts/lib/lint.ts";
import { Problems } from "../narrated-video/scripts/lib/problems.ts";
import { rowsFor, texOf } from "../narrated-video/scripts/lib/scenes/formula.ts";
import { calledAs, formulaOf, loadFormulas, termsIn } from "../narrated-video/scripts/lib/tex.ts";
import { drawing, errors, planned } from "./tools.ts";

const script = (source: string, more = "") => `---\ntitle: A film\ntype: explainer\n${more}---\n${source}`;
const found = (tex: string, terms: string[]) => termsIn(tex, terms).map(({ from, to, term }) => `${terms[term]}: ${tex.slice(from, to)}`);
async function checked(source: string, more = "") {
  const { video, plan, problems: told } = planned(script(source, more));
  const problems = new Problems();
  const composer = await Composer.open(video, plan, Math.round(video.width / 3), Math.round(video.height / 3));
  lintPicture(composer, problems);
  return { composer, scene: video.scenes[0], told, list: problems.list.map(({ code, message }) => `${code}: ${message}`) };
}

const KALMAN = `## formula: One line keeps a rocket on course
- \\hat{x} | 📍 the best guess
- x_p | what the model expected
- z | what the sensor says
- K | how much to trust the sensor

\`\`\`tex
\\hat{x} = x_p + K\\,(z - x_p)
\`\`\`

{x_p} First comes what the model expected. Then the sensor speaks. The gain K says how much to trust the sensor. And out comes
the best guess of where we are.
`;

describe("The parts of a formula", () => {
  it("are found as whole signs", () => {
    assert.deepEqual(found("x_p + K (z - x_p) = x", ["x", "x_p", "K"]), ["x_p: x_p", "K: K", "x_p: x_p", "x: x"], "the x of x_p is not the x");
    assert.deepEqual(found("10 x + 1 = 11.5", ["1", "10"]), ["10: 10", "1: 1"], "the 1 in 11.5 is no 1");
    assert.deepEqual(found("m c^2 + \\text{cost of m} + \\sin m", ["m"]), ["m: m", "m: m"], "words are words");
    assert.deepEqual(found("\\sigma + s", ["s"]), ["s: s"]);
    assert.deepEqual(found("a + b", ["c", ""]), []);
  });
  it("may be written the way people write them", () => {
    assert.deepEqual(found("P(A \\mid B) = \\frac{P(B \\mid A)\\, P(A)}{P(B)}", ["P(A | B)", "P(A)"]), ["P(A | B): P(A \\mid B)", "P(A): P(A)"]);
    assert.deepEqual(found("\\hat{x} + \\left(a + b\\right)^{2} + m_{1} \\sigma", ["\\hat x", "(a+b)²", "m₁", "σ"]), ["\\hat x: \\hat{x}", "(a+b)²: \\left(a + b\\right)^{2}", "m₁: m_{1}", "σ: \\sigma"]);
    assert.deepEqual(found("\\hat{x}_2", ["x_2"]), [], "the hat has the x for itself");
  });
  it("have names of their own when they are one sign", () => {
    const names = Object.entries({ K: "K", "σ": "sigma", "\\pi": "pi", "\\hat{x}": "x hat", "\\hat x": "x hat", "\\vec{v}": "v", a: "", i: "", A: "", x_p: "", "P(A)": "", "": "" });
    for (const [term, name] of names) assert.equal(calledAs(term), name, term);
  });
  it("can be written in three ways, and named in any order", () => {
    const lines = "- r | 📏 the radius\n- A | the area";
    const talk = "\n\nThe area is what we want. And the radius counts twice.\n";
    for (const source of [`tex: A = \\pi r^2\n${lines}`, `${lines}\n\n$$ A = \\pi r^2 $$`, `${lines}\n\n\\[ A = \\pi r^2 \\]`, `${lines}\n\n$$\nA = \\pi r^2\n$$`, `${lines}\n\n\`\`\`tex\nA = \\pi r^2\n\`\`\``, `${lines}\n\n\`\`\`\nA = \\pi r^2\n\`\`\``]) {
      const { video, problems } = planned(script(`## formula: A circle\n${source}${talk}`));
      const [scene] = video.scenes;
      assert.deepEqual([texOf(scene), problems], [{ tex: "A = \\pi r^2", terms: ["r", "A"] }, []], source);
      assert.deepEqual(scene.items.map(({ icon, label }) => [icon, label]), [["📏", "the radius"], ["", "the area"]]);
      assert.ok(scene.items[1].cue < scene.items[0].cue);
    }
  });
  it("tell upper from lower case, and a bar of the formula from the one before the meaning", () => {
    const { video, problems } = planned(script("## formula: Two\n- K | the gain\n- k | the step\n- P(k | K) | how likely it is\n\n$$ P(k \\mid K) = K + k $$\n\nLook. {k} One. {K} Two. {P(k | K)} Three.\n"));
    assert.deepEqual(problems.filter(({ level }) => level === "error"), []);
    const [big, small, both] = video.scenes[0].items.map(({ cue }) => cue);
    assert.ok(small < big && big < both, String([small, big, both]));
  });
  it("need no meaning, if the formula speaks for itself", () => {
    assert.deepEqual(errors("## formula: A circle\n$$ A = \\pi r^2 $$\n\nThat is the area.\n"), []);
    assert.match(errors("## formula: A circle\n- r | the radius\n\n$$ A = \\pi r^2 $$\n\nThe radius, {z} squared.\n").join(), /items here: r\b/);
  });
  it("that are missing are named", () => {
    const wrong = (lines: string) => errors(`## formula: A circle\n${lines}\n\nHere it is.\n`).join("\n");
    assert.match(wrong("tex: A = \\pi r^2\n- d | the diameter"), /"d" is not in the formula Fix: write it exactly as in: A = \\pi r\^2/);
    assert.match(wrong("tex: A = \\pi r^2\n- r"), /a part without its meaning/);
    assert.match(wrong("- r | the radius"), /without its formula/);
  });
});

describe("The words below a formula", () => {
  it("come at a mark that has braces of its own", () => {
    const { video, problems } = planned(script("## formula: One line\n$$ \\hat{x} = x_p + K $$\n- \\hat{x} | the new estimate\n- K | the trust\n\nOut comes {\\hat{x}} something better. And {K} this is the trust.\n"));
    assert.deepEqual(problems.filter(({ level }) => level === "error"), []);
    const [guess, trust] = video.scenes[0].items;
    assert.ok(guess.cue < trust.cue && guess.cue > 0.5, `${guess.cue} ${trust.cue}`);
  });
  it("never stand in the way of a line", () => {
    let seed = 7;
    const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    let solved = 0;
    for (let round = 0; round < 300; round++) {
      const n = 2 + Math.floor(random() * 5);
      const xs = Array.from({ length: n }, () => 200 + random() * 1400).sort(() => random() - 0.5);
      const widths = xs.map(() => 120 + random() * 500);
      const spots = rowsFor(xs, widths, 60, 1860);
      if (!spots) continue;
      solved++;
      spots.forEach(({ row, x }, i) => {
        assert.ok(x >= 60 && x + widths[i] <= 1860 && xs[i] >= x - 1 && xs[i] <= x + widths[i] + 1, "each at its own line, inside of the picture");
        spots.forEach((other, j) => {
          if (i === j) return;
          if (other.row === row) assert.ok(x + widths[i] <= other.x || other.x + widths[j] <= x, "not on each other");
          if (other.row > row) assert.ok(xs[j] < x || xs[j] > x + widths[i], "the line to a lower one passes beside it");
        });
      });
    }
    assert.ok(solved > 200, `${solved} of 300, and the others get a smaller formula`);
  });
});

describe("Set by MathJax", drawing, () => {
  it("each part keeps its shapes and its places", async () => {
    const [tex, terms] = ["\\hat{x} = x_p + K\\,(z - x_p)", ["\\hat{x}", "x_p", "K"]];
    await loadFormulas([{ tex, terms }, { tex, terms: [] }]);
    const [with3, without] = [formulaOf(tex, terms)!, formulaOf(tex, [])!];
    assert.deepEqual(with3.terms.map(({ length }) => length), [1, 2, 1]);
    assert.equal(with3.glyphs.length, without.glyphs.length);
    assert.ok(Math.abs(with3.w - without.w) < 60, "it is as wide as without the marks");
    const [[hat], [first, second], [gain]] = with3.terms;
    assert.ok(hat.x < first.x && first.x < gain.x && gain.x < second.x);
  });
  it("tells what is wrong with the TeX", async () => {
    const { list } = await checked("## formula: Broken\ntex: \\frac{a}{b + \\oops\n- a | the first\n\nHere is the first.\n");
    assert.match(list.join("\n"), /^tex: /m);
  });
  it("lights up what is spoken about", async () => {
    const { scene, told, list, composer } = await checked(KALMAN);
    assert.deepEqual([told, list], [[], []]);
    const gain = scene.items.find(({ target }) => target === "K")!;
    const words = (t: number) => {
      composer.draw(t);
      return composer.pen.drawn.filter(({ text, alpha }) => text && /trust the sensor/.test(text) && alpha > 0.5).length;
    };
    assert.deepEqual([words(gain.cue - 0.2), words(gain.cue + 1)], [0, 1], "its meaning comes with the word");
  });
  it("fits in every shape and look", async () => {
    for (const more of ["look: daylight\n", "look: scope\n", "look: print\nsize: vertical\n", "look: brass\nsize: square\n", "look: pop\n"]) for (const source of [KALMAN, "## formula: Bayes\n- P(A | B) | what you know after the test\n- P(A) | how common the illness is\n- P(B) | how often the test rings\n\n$$ P(A \\mid B) = \\frac{P(B \\mid A)\\, P(A)}{P(B)} $$\n\nHow common the illness is matters most. Then how often the test rings. And that gives what you know after the test.\n"]) {
      assert.deepEqual((await checked(source, more)).list, [], `${more} ${source.slice(0, 30)}`);
    }
  });
});
