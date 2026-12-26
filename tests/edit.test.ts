// A sentence, what speaks against it, and the pencil that corrects it.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { readEdit, sentence } from "../narrated-video/scripts/lib/edit.ts";
import { effectsOf } from "../narrated-video/scripts/lib/effects.ts";
import { lookUp, misread } from "../narrated-video/scripts/lib/facts.ts";
import { lintStory } from "../narrated-video/scripts/lib/lint.ts";
import { Problems } from "../narrated-video/scripts/lib/problems.ts";
import { WORKS, typeset } from "../narrated-video/scripts/lib/scenes/edit.ts";
import type { Edit } from "../narrated-video/scripts/lib/types.ts";
import { drawing, errors, planned, staged, temporary } from "./tools.ts";

const PICNIC = "## edit: The picnic is [called off -> in the greenhouse].\n- We've moved the picnic into the greenhouse. | the organiser\n\n";
const SAID = "{claim} I was just about to send that. Then the organiser wrote: we've moved the picnic into the greenhouse.";
const film = (narration: string, head = PICNIC) => planned(`---\nlook: print\n---\n${head}${narration}\n`);
const parts = (title: string) => {
  const change = readEdit(title);
  return "wrong" in change ? change.wrong : [change.before, change.old, change.now, change.tail];
};

describe("a sentence with a change", () => {
  it("is read as an editor writes it", () => {
    assert.deepEqual(parts("The picnic is [called off -> in the greenhouse]."), ["The picnic is ", "called off", "in the greenhouse", "."]);
    assert.deepEqual(parts("[Three → Seven] days"), ["", "Three", "Seven", " days"]);
    assert.deepEqual(parts("It can[not -> ] change."), ["It can", "not", "", " change."]);
    assert.deepEqual(parts("It is [-> mostly] true."), ["It is ", "", "mostly", " true."]);
    assert.deepEqual(parts("It is [one > two]"), ["It is ", "one", "two", ""]);
  });
  it("has one change, and one that changes something", () => {
    assert.equal(parts("The picnic is called off."), 'nothing changes in "The picnic is called off."');
    assert.equal(parts("The [picnic] is off."), "[picnic] does not say what is right instead");
    assert.equal(parts("[a -> b] and [c -> d]"), "2 changes in one sentence");
    assert.equal(parts("It is [so -> so]."), "[so -> so] changes nothing");
    assert.match(errors("## edit: The picnic is off.\n- It is not | the organiser\n\nSo.").join(), /nothing changes in "The picnic is off."/);
  });
  it("is spoken as a whole sentence, before and after", () => {
    const both = (title: string) => [false, true].map((right) => sentence(readEdit(title) as Edit, right));
    assert.deepEqual(both("The picnic is [called off -> in the greenhouse]"), ["The picnic is called off.", "The picnic is in the greenhouse."]);
    assert.deepEqual(both("It is [very -> ] cold."), ["It is very cold.", "It is cold."]);
    assert.deepEqual(both("It [ -> often] rains [here]".replace(" [here]", " here!")), ["It rains here!", "It often rains here!"]);
    assert.deepEqual(both("They did [not -> ]."), ["They did not.", "They did."]);
  });
  it("is not corrected without evidence", () => assert.match(errors("## edit: It is [so -> not so].\n\n{claim} {edit} {corrected}").join(), /nothing shows that the sentence is wrong/));
});

describe("the lines of a corrected sentence", () => {
  const width = (text: string) => text.length * 10;
  const lay = (title: string, room: number) => typeset(readEdit(title) as Edit, room, width);
  it("move only behind the change, and only in its line", () => {
    const { bits, at, lines } = lay("The picnic is [off -> in the greenhouse] today, my friends.", 400);
    assert.deepEqual([at, lines], [{ x: 140, line: 0 }, 2]);
    assert.deepEqual(bits.filter(({ from, to }) => from !== to).map(({ text }) => text), ["today,"]);
    assert.deepEqual(bits.filter(({ line }) => line === 1).map(({ text, from }) => `${text} ${from}`), ["my 0", "friends. 30"]);
  });
  it("break at the same words before and after it, whichever is longer", () => {
    for (const title of ["One two three [a -> a very long word] four", "One two three [a very long word -> a] four"]) for (let room = 180; room < 600; room += 20) {
      const { bits, widest } = lay(title, room);
      assert.ok(widest <= room, `${title} ${room}: ${widest}`);
      assert.ok(bits.every(({ from, to, text }) => Math.max(from, to) + width(text) <= room + 1e-6));
    }
  });
  it("keep together what has no space between it", () => {
    const { bits, at } = lay("It can[not -> ] do that", 60);
    assert.deepEqual([bits[1].text, bits[1].line, bits[1].from + 30], ["can", 1 - Number(bits[1].line === 0), at.x]);
    const end = lay("It is [off -> on].", 200);
    assert.deepEqual(end.bits.at(-1), { text: ".", line: 0, from: 90, to: 80 });
  });
  it("lose one of two spaces where words are only taken away", () => {
    const [cold] = lay("It is [very -> ] cold.", 400).bits.slice(-1);
    assert.deepEqual([cold.from, cold.to], [110, 60]);
  });
});

describe("the pencil", () => {
  const work = (narration: string, head?: string) => {
    const { video, plan, problems } = film(narration, head);
    const [scene] = video.scenes;
    const word = (t: number) => plan.words.filter(({ s }) => s <= t + 0.2).at(-1)?.w;
    return { ...scene.edit!, scene, video, plan, problems, spoken: plan.words.map(({ w }) => w).join(" "), at: word(scene.edit!.t), reads: word(scene.edit!.read) };
  };
  it("comes at its mark, and the sentence is read again at the other", () => {
    const { at, reads, spoken, problems, t, read } = work(`${SAID} {edit} Wait. That is another place, not another day. {corrected}`);
    assert.deepEqual([at, reads, problems], ["Wait.", "The", []]);
    assert.ok(read - t >= WORKS);
    assert.match(spoken, /^The picnic is called off\. I was .* another day\. The picnic is in the greenhouse\.$/);
  });
  it("gets its time where the voice would go on at once", () => {
    for (const end of ["{edit} {corrected}", "{edit} Wait. {corrected}", "{corrected}"]) {
      const { t, read, problems } = work(`${SAID} ${end}`);
      assert.ok(read - t > WORKS * 0.8 && read - t < WORKS * 1.5, `${end}: ${read - t}`);
      assert.deepEqual(problems, []);
    }
  });
  it("finds the corrected sentence that is written out, and does not say it twice", () => {
    assert.equal(work(`${SAID} {edit} Wait. That is another place, not another day. The picnic is in the greenhouse.`).reads, "The");
    const twice = work(`${SAID} {edit} Wait, that is another place. {corrected} The picnic is in the greenhouse.`);
    assert.equal(twice.spoken.match(/The picnic is in the greenhouse/g)!.length, 1);
  });
  it("waits for the evidence without a mark, and tells when nobody says how it is right", () => {
    const { scene, t, problems } = work(`${SAID} That is another place.`);
    assert.ok(t > scene.items[0].cue + 1);
    assert.deepEqual(problems.map(({ code }) => code), ["unsaid"]);
  });
  it("does not come before the evidence", () => {
    const { problems } = work("{claim} {edit} No, it is not off. We've moved the picnic into the greenhouse. {corrected}");
    assert.deepEqual(problems.map(({ code }) => code), ["order"]);
  });
  it("asks who says so", () => {
    const { video, plan } = work(`${SAID} {edit} {corrected}`, PICNIC.replace(" | the organiser", ""));
    const problems = new Problems();
    lintStory(video, plan, problems);
    assert.ok(problems.warnings.some(({ code }) => code === "proof"));
  });
  it("is heard when sounds are on", () => {
    const heard = (sounds: string) => effectsOf(planned(`---\nsounds: ${sounds}\n---\n${PICNIC}${SAID} {edit} {corrected}\n`).video).filter(({ name }) => name === "pencil").length;
    assert.deepEqual([heard("on"), heard("off")], [2, 0]);
  });
  it("is not called by the sentence itself: evidence comes when somebody says it", () => {
    // the evidence is made of the very words of the sentence
    const { video, plan, problems } = film("{claim} Count them. {pause 1} This, sentence, has, seven, words. I get five. {edit} {pause 1} {corrected}", "## edit: This sentence has [seven -> exactly six] words.\n- This / sentence / has / seven / words | First count\n\n");
    const [{ items }] = video.scenes;
    const five = plan.words.filter(({ w }) => w === "This,")[0];
    assert.ok(items[0].cue > five.s - 0.3 && items[0].cue < five.s + 0.6, `${items[0].cue} ${five.s}`);
    assert.deepEqual(problems, []);
  });
  it("answers a bet with the corrected sentence", () => {
    const { video, problems } = film(`{claim} {bet} But the organiser wrote: we've moved the picnic into the greenhouse. {edit} Wait. {corrected}`, PICNIC.replace("\n", "\nbet: Is it off? yes, no | no\n"));
    const [{ bet, edit }] = video.scenes;
    assert.deepEqual([problems, bet!.told], [[], edit!.read + 0.4]);
  });
  it("works in a film without a voice, too", () => {
    const { scene, t, read } = (({ video }) => ({ scene: video.scenes[0], ...video.scenes[0].edit! }))(planned(`---\nvoice: none\ncaptions: off\n---\n${PICNIC}`));
    assert.ok(t > scene.items[0].cue + 0.5 && read > t && scene.end - read > 1, `${scene.items[0].cue} ${t} ${read} ${scene.end}`);
  });
});

describe("a corrected sentence on screen", () => {
  for (const size of ["1080p", "vertical", "square"]) it(`shows both, one after the other, and the evidence with each: ${size}`, drawing, async () => {
    const { video, composer } = await staged(`${PICNIC}${SAID} {edit} Wait. That is another place. {corrected}\n`, size);
    const { t, read } = video.scenes[0].edit!;
    const texts = (at: number) => {
      composer.draw(at);
      return composer.pen.drawn.filter(({ kind, layer, alpha }) => kind === "text" && layer !== "caption" && alpha > 0.5).map(({ text }) => text);
    };
    const [first, before, crossed, after] = [0.05, t - 0.1, read - 0.05, read + 1.5].map(texts);
    for (const seen of [first, before]) assert.ok(seen.includes("called off") && seen.includes("DRAFT") && !seen.includes("in the greenhouse"), String(seen));
    assert.ok(!first.includes("the organiser") && before.includes("the organiser"));
    assert.ok(crossed.includes("called off") && crossed.includes("in the greenhouse"), String(crossed));
    assert.ok(after.includes("in the greenhouse") && !after.includes("called off") && after.includes("CORRECTED") && after.includes("the organiser"), String(after));
    composer.close();
  });
  it("never moves the words before the change", drawing, async () => {
    const { video, composer } = await staged(`${PICNIC}${SAID} {edit} Wait. That is another place. {corrected}\n`);
    const { t, read } = video.scenes[0].edit!;
    const places = [0.5, t, read, read + 0.4, read + 2].map((at) => {
      composer.draw(at);
      return composer.pen.drawn.filter(({ text, layer }) => layer === "sentence" && /^(?:The|picnic|is)$/.test(text)).map(({ text, x, y }) => `${text} ${x.toFixed(2)},${y.toFixed(2)}`).join();
    });
    assert.equal(new Set(places).size, 1, places.join("\n"));
    composer.close();
  });
});

describe("a number that contradicts the screen", () => {
  const plant = (narration: string, label = "Your new plant") => planned(`## shot: There it is\nimage: done.png\n- circle #new | ${label}\n\n${narration}\n`).video.scenes[0];
  const found = (narration: string, shows: string, label?: string) => misread(plant(narration, label), () => shows);
  it("is found where the same thing is counted", () => {
    assert.deepEqual((({ said, there }) => [said, there])(found("Leafy will remind you every three days.", "Basil Water every 7 days")!), ["three days", "7 days"]);
    assert.equal(found("The disk is ninety percent full.", "41% used")?.there, "41%");
    assert.equal(found("Your plant.", "Water every 7 days", "Every 3 days")?.said, "3 days");
  });
  it("is none where it is right, rounded, or counts something else", () => {
    assert.equal(found("Leafy will remind you every seven days.", "Basil Water every 7 days"), undefined);
    assert.equal(found("The disk is ninety percent full.", "92% used"), undefined);
    assert.equal(found("It takes three clicks, and one of them is this.", "Water every 7 days"), undefined);
    assert.equal(found("Choose three days.", "3 days 7 days 21 days"), undefined);
  });
});

it("the example with the missing one tells the truth", () => {
  const N = 10 ** 16;
  assert.deepEqual([1 + N === N, 1 + N - N, 1 + (N - N)], [true, 0, 1]);
});

it("a wrong number that is corrected is not looked for in the facts", () => {
  const file = join(temporary(), "turn.md");
  writeFileSync(join(file, "..", "book.txt"), "One turn against the stars: 23 hours, 56 minutes.");
  const source = "---\nfacts: book.txt\n---\n## edit: A turn takes [24 hours -> 23 hours and 56 minutes].\n- 23 hours and 56 minutes against the stars | the textbook\n\n{claim} That is a day. Against the stars it is 23 hours and 56 minutes. {edit} {corrected}\n";
  assert.equal(lookUp(planned(source, file).video, source), "");
  assert.match(lookUp(planned(source.replaceAll("56", "17"), file).video, source.replaceAll("56", "17")), /not in book.txt: 17/);
});
