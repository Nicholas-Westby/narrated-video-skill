// Who knows what: a lamp for everything that can still be true, and what somebody can tell from what they have seen and heard.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { effectsOf } from "../narrated-video/scripts/lib/effects.ts";
import { certain, chainIn, logOf, modelOf, otherwise } from "../narrated-video/scripts/lib/know.ts";
import type { Scene } from "../narrated-video/scripts/lib/types.ts";
import { errors, planned, staged } from "./tools.ts";

const HARBOUR = `## know: Which pier?
what: Pier 1 | Pier 2
- 👩‍✈️ June sees Pier 2
- June -> 👨‍✈️ Kit | Pier 2
- Kit -> June | Got it | lost
bet: Does June know that Kit knows?
`;
const SAID = "June sees it first: the ferry comes in at pier two. She radios Kit. Kit answers at once, but his reply gets lost. Does June know that Kit knows? {pause 2} No. If her own message had got lost, Kit would never have answered. And June would hear exactly the same. For her, both are possible.";
const film = (source: string, narration = SAID) => planned(`${source}\n${narration}\n`);
const know = (body: string, narration = "Something is said here.") => film(`## know: Test\n${body}\n`, narration).video.scenes[0];
/** What somebody holds for possible after each step. */
const open = (scene: Scene, who: string) => {
  const { facts, people } = scene.know!;
  const { still, real } = modelOf(scene);
  return scene.items.map((_, i) => still(i, real, Math.max(0, people.findIndex(({ label }) => label === who))).map((fact) => facts[fact].label).join(" "));
};
const wrong = (body: string) => errors(`## know: Test\n${body}\n\nText.`).filter((text) => text.startsWith("know")).join();

describe("what somebody can tell", () => {
  it("follows from what they have seen and heard themselves, and from nothing else", () => {
    const [scene] = film(HARBOUR).video.scenes;
    assert.deepEqual(open(scene, "June"), ["Pier 2", "Pier 2", "Pier 2"]);
    assert.deepEqual(open(scene, "Kit"), ["Pier 1 Pier 2", "Pier 2", "Pier 2"]);
    const { real } = modelOf(scene);
    assert.deepEqual([0, 1].map((who) => logOf(scene, 2, real, who)), [["saw it", "said “Pier 2”", "no answer"], ["heard “Pier 2”", "said “Got it”"]], "nobody writes down that something was lost: they cannot know it");
  });
  it("is the same in both ways it could have been for whoever is asked about, and not for the other one", () => {
    const [scene] = film(HARBOUR).video.scenes;
    const { chain, yes, other, step } = scene.know!;
    const { real, worlds, came } = modelOf(scene);
    assert.deepEqual([chain, yes, step], [[0, 1], false, 2]);
    assert.deepEqual([worlds[other!].truth, came[1][other!]], [worlds[real].truth, false], "the nearest one: the same pier, and only the first message is gone");
    assert.equal(otherwise(scene), "June’s “Pier 2” had got lost");
    assert.deepEqual(logOf(scene, 2, other!, 0), logOf(scene, 2, real, 0));
    assert.notDeepEqual(logOf(scene, 2, other!, 1), logOf(scene, 2, real, 1));
  });
  it("never grows by more than one step with each message that arrives, as the two generals found out", () => {
    // each of them confirms what the other one has said; the last message is lost or not
    for (let sent = 1; sent <= 6; sent++) for (const last of [true, false]) {
      const lines = Array.from({ length: sent }, (_, i) => `- ${i % 2 ? "B -> A" : "A -> B"} | ${i ? `ok ${i}` : "Dawn"}${i === sent - 1 && !last ? " | lost" : ""}`);
      const scene = know(`what: Dawn | Dusk\nloss: possible\n- A sees Dawn\n${lines.join("\n")}`);
      const model = modelOf(scene);
      const arrived = last ? sent : sent - 1;
      for (let depth = 1; depth <= 8; depth++) {
        // the chain ends with B, who has to be told: B, then A knows that B knows, and so on
        const chain = Array.from({ length: depth }, (_, i) => ((depth - 1 - i) % 2 ? 0 : 1));
        assert.equal(certain(model, chain, sent, model.real), depth <= arrived, `${arrived} of ${sent} have arrived, asked ${depth} deep`);
      }
    }
  });
  it("does not need a reply where nothing can be lost", () => {
    const told = "what: X | Y\n- A sees X\n- A -> B | X\n";
    const yes = (scene: Scene) => certain(modelOf(scene), [0, 1, 0, 1], 1, modelOf(scene).real);
    assert.deepEqual([yes(know(told)), yes(know(`${told}loss: possible`))], [true, false]);
  });
  it("goes on from whoever knows to whoever is told, and says nothing about the matter where only thanks are sent", () => {
    const chain = know("what: Coat | Bag | Car\n- Grandpa sees Bag\n- Grandpa -> Mona | Bag\n- Mona -> Tim | It is in the bag\n- Tim -> Mona | Thanks");
    assert.deepEqual([open(chain, "Tim").at(-1), open(chain, "Mona")[1]], ["Bag", "Bag"]);
    const blind = know("what: 💊 Medicine | 🍬 Sugar\nwho: 🤒 Patient | 👩‍⚕️ Doctor\ntruth: Medicine\n- Pharmacist sees\n- Pharmacist -> Patient | One a day\n- Patient -> Doctor | I feel better");
    assert.deepEqual([open(blind, "Patient").at(-1), open(blind, "Doctor").at(-1), open(blind, "Pharmacist").at(-1)], ["Medicine Sugar", "Medicine Sugar", "Medicine"]);
    assert.deepEqual(blind.know!.people.map(({ icon, label }) => icon + label), ["🤒Patient", "👩‍⚕️Doctor", "Pharmacist"]);
  });
  it("learns from a message that comes twice that the answer did not arrive", () => {
    const scene = know("what: Pier 1 | Pier 2\n- June sees Pier 2\n- June -> Kit | Pier 2\n- Kit -> June | Got it | lost\n- June -> Kit | Pier 2\n- Kit -> June | Got it");
    const model = modelOf(scene);
    const lostFor = (step: number) => new Set(model.alike(step, model.real, 1).map((world) => model.came[2][world]));
    assert.deepEqual([...lostFor(2)].sort(), [false, true], "Kit cannot know whether his answer has arrived");
    assert.deepEqual([...lostFor(3)], [false], "until June asks once more");
    assert.deepEqual([certain(model, [0, 1], 3, model.real), certain(model, [0, 1], 4, model.real)], [false, true]);
  });
  it("shrinks with each piece of evidence, for one person or for the viewer", () => {
    const shop = know("what: Network | Database | Disk | Memory\n- not Network | the ping takes 3 ms\n- not Memory, Disk | both are idle");
    assert.deepEqual([open(shop, ""), shop.know!.facts[shop.know!.truth].label, shop.know!.people], [["Database Disk Memory", "Database"], "Database", []]);
    const number = know("what: 1 to 16\n- not 9 to 16\n- only 5 to 8\n- not 5, 6");
    assert.deepEqual([open(number, ""), number.know!.truth], [["1 2 3 4 5 6 7 8", "5 6 7 8", "7 8"], NaN]);
    const two = know("what: Flu | Cold | Hay fever\n- Ada: not Flu | no fever\n- Ben: not Cold | sneezes only outside\n- Ada -> Ben | not Flu");
    assert.deepEqual([open(two, "Ada").at(-1), open(two, "Ben").at(-1)], ["Cold Hay fever", "Hay fever"]);
  });
});

describe("a line of who knows what", () => {
  it("can be written in many ways", () => {
    const plain = (scene: Scene) => scene.items.map(({ clue }) => [clue!.from, clue!.to, clue!.out, clue!.tells, clue!.lost, clue!.text]);
    const say = (line: string) => plain(know(`what: Pier 1 | Pier 2\nwho: June, Kit\n- June sees Pier 2\n- ${line}`))[1];
    for (const line of ["June -> Kit | Pier 2", "June → Kit: Pier 2", "Kit <- June | Pier 2", "June tells Kit: Pier 2", "June tells Kit | “Pier 2”", "**June** -> Kit | Pier 2"]) assert.deepEqual(say(line), [0, [1], [], true, false, "Pier 2"], line);
    for (const gone of ["lost", "it gets lost", "never arrives", "❌", "times out"]) assert.equal(say(`June -> Kit | Pier 2 | ${gone}`)[4], true, gone);
    const rule = (line: string) => plain(know(`what: Flu | Cold | Hay fever\nwho: Ada, Ben\n- ${line}`))[0];
    for (const line of ["Ada: not Flu | no fever", "Ada: can't be Flu | no fever", "Ada: no fever -> not Flu", "Ada: only Cold or Hay fever | no fever", "Ada: one of Cold, Hay fever | no fever"]) assert.deepEqual(rule(line), [undefined, [0], [0], false, false, "no fever"], line);
    assert.deepEqual([rule("both: not Flu")[1], rule("Ada, Ben: not Flu")[1], rule("~~Flu~~ | no fever")[1]], [[0, 1], [0, 1], [0, 1]]);
    assert.deepEqual(rule("Ada: Cold")[2], [0, 2], "what somebody has is what it is");
    for (const line of ["June sees", "June sees Pier 2", "Only June knows it", "June: Pier 2", "June checks the board | Pier 2"]) assert.deepEqual(open(know(`what: Pier 1 | Pier 2\ntruth: Pier 2\n- ${line}\n- June -> Kit | Hello`), "June")[0], "Pier 2", line);
  });
  it("is refused with a way out where it cannot be", () => {
    assert.match(wrong("what: Pier 1 | Pier 2\ntruth: Pier 2\n- June -> Kit | Pier 2"), /June does not know yet that it is "Pier 2" Fix: before it, June has to find out: - June sees Pier 2/);
    assert.match(wrong("what: Pier 1 | Pier 2\n- June sees Pier 2\n- June -> Kit | Pier 2 | lost\n- Kit -> June | Got it"), /Kit answers a message that never came/);
    assert.match(wrong("what: Pier 1 | Pier 2\n- June sees Pier 2\n- Kit sees Pier 1"), /Kit sees "Pier 1", but "Pier 2" is true, and nobody is mistaken here/);
    assert.match(wrong("what: Flu | Cold\n- not Flu\n- not Cold"), /everything is ruled out/);
    assert.match(wrong("what: Flu | Cold\ntruth: Flu\n- not Flu | no fever"), /"Flu" is ruled out here, but it is true/);
    assert.match(wrong("what: Flu | Cold\n- not Fever"), /"Fever" is nothing that can be true here Fix: one of "Flu", "Cold"/);
    assert.match(wrong("what: Flu | Cold\n- Flu | no fever"), /nothing says whether it is ruled out Fix: - not Flu \| no fever, or - only Flu/);
    assert.match(wrong("what: Pier 2\n- June sees"), /only one thing can be true/);
    assert.match(wrong("- June sees"), /nothing says what can be true Fix: list all of it: what: Pier 1 \| Pier 2/);
    assert.match(wrong("what: Pier 1 | Pier 2\n- June sees Pier 3\n- June -> Kit | Pier 2"), /"Pier 3" is nothing that can be true here Fix: one of "Pier 1", "Pier 2"/);
    assert.match(wrong("what: Pier 1 | Pier 2\n- June sees Pier 2\n- June -> Kit | Pier 3"), /"Pier 3" is nothing that can be true here/);
    assert.match(film("## know: Test\nwhat: X | Y\n- A sees X\n- A -> B | X | lostt\n", "A sees X. A tells B.").problems.map(({ message }) => message).join(), /"lostt" is neither the words of a message nor what happens to it/);
    assert.match(wrong("what: X | Y\n- June sees"), /nothing says what is true Fix: truth: X/);
    assert.match(wrong("what: X | Y\nloss: none\n- A sees X\n- A -> B | X | lost"), /loss: none says that none can be/);
    assert.match(wrong("what: X | Y\ntruth: X\n- A -> B | hi\n- C -> D | hi"), /4 people are too many to follow: A, B, C, D/);
    assert.match(wrong("what: 1 to 16\n- June: not 5"), /too many for the board of each person/);
  });
  it("finds whom a question is about", () => {
    const people = ["June", "Kit", "Dr. Weiss"].map((label) => ({ icon: "", label, detail: "" }));
    const chain = (text: string) => chainIn(text, people.slice(0, text.includes("Weiss") ? 3 : 2));
    assert.deepEqual([chain("Does June know that Kit knows?"), chain("Does Kit know that June knows that he knows?"), chain("Can Kit be sure?"), chain("Does Dr. Weiss know?"), chain("Which pier is it?")], [[0, 1], [1, 0, 1], [1], [2], undefined]);
  });
});

describe("when it happens", () => {
  it("follows the voice: whoever sees, tells or answers", () => {
    const { video, plan, codes, shown } = film(HARBOUR);
    assert.deepEqual([shown(0), codes.filter((code) => /unsaid|order|sum/.test(code))], [["June sees: sees", "Pier 2: radios", "Got it: answers"], []]);
    const [{ items, know, bet }] = video.scenes;
    const at = (text: string) => plan.words.find(({ w }) => w === text)!.s;
    assert.ok(items.every(({ cue, clue }, i) => clue!.come > cue && (!i || cue > items[i - 1].cue)), "one after the other");
    assert.ok(items[2].cue > items[1].clue!.come, "nobody answers before the message is there");
    assert.ok(know!.replay > bet!.stop && Math.abs(know!.replay - at("If")) < 0.6, "the other way comes with the sentence that begins with If");
    assert.ok(know!.cover > at("And") - 0.4 && know!.open > know!.cover + 1.5 && know!.open < video.scenes[0].end - 1.5);
    assert.deepEqual([bet!.answers, bet!.right, bet!.told! > bet!.stop], [["Yes", "No"], "No", true]);
  });
  it("also where the evidence is a question and its answer", () => {
    const { video, plan, codes } = film("## know: Which number?\nwhat: 1 to 16\n- not 9 to 16 | Bigger than 8? No.\n- not 1 to 4 | Bigger than 4? Yes.\n", "I am thinking of a number from one to sixteen. Is it bigger than eight? No. Bigger than four? Yes. Eight, or less.");
    const words = video.scenes[0].items.map(({ cue }) => plan.words.find(({ s }) => s > cue)!.w);
    assert.deepEqual([words, codes.includes("unsaid")], [["No.", "Yes."], false], "not at the word sixteen");
  });
  it("also behind a question that comes before all of it", () => {
    const { shown, codes } = film("## know: Which change broke the app?\nwhat: 1 to 64\n- not 33 to 64 | 32 is broken\n- not 1 to 16 | 16 still works\n- not 21 to 32 | 20 is broken\nbet: How many do you have to test? 6, 32 | 6\n", "How many do you have to test? {pause 1} Thirty-two is broken. Sixteen works. Twenty is broken. And so on. It takes six.");
    assert.deepEqual([shown(0).map((text) => text.replace(/.*: /, "")), codes], [["Thirty-two", "Sixteen", "Twenty"], []]);
  });
  it("lets the marks decide where there are any", () => {
    const { video, plan } = film(HARBOUR, "June sees it. She radios Kit. Kit answers, and it gets lost. Does June know that Kit knows? No, for {replay} there is another story. It goes like this. {cover} Look at June alone now. {open} And at both again, please.");
    const { replay, cover, open } = video.scenes[0].know!;
    const near = (t: number, text: string) => Math.abs(t - plan.words.find(({ w }) => w === text)!.s) < 0.5;
    assert.deepEqual([near(replay, "there"), near(cover, "Look") || cover > plan.words.find(({ w }) => w === "Look")!.s, open > cover], [true, true, true]);
  });
  it("goes on by itself where nobody speaks", () => {
    const { video, codes } = planned(`---\nvoice: none\n---\n${HARBOUR}`);
    const [{ items, know, bet, start, end }] = video.scenes;
    const times = [start, ...items.map(({ cue }) => cue), bet!.stop, know!.replay, know!.cover, know!.open, end];
    assert.deepEqual(times, times.toSorted((a, b) => a - b));
    assert.ok(!codes.includes("sum") && end - know!.open > 1.5, times.join());
  });
  it("does not name the last one before the question is over", () => {
    const source = "## know: What is slow?\nwhat: Network | Database | Disk\n- not Network\n- not Disk\nbet: Which one is it?\n";
    const { video, plan } = film(source, "The network is fine. The disk is idle. Which one is it? {pause 2} The database.");
    const [{ know, bet }] = video.scenes;
    assert.ok(know!.told > bet!.stop + 1.5 && Math.abs(know!.told - plan.words.find(({ w }) => w === "database.")!.s) < 0.4);
    assert.deepEqual([bet!.answers, bet!.right], [["Network", "Database", "Disk"], "Database"]);
  });
});

describe("what the voice says about it", () => {
  const sums = (narration: string, source = HARBOUR) => film(source, narration).problems.filter(({ code }) => code === "sum").map(({ message }) => message);
  it("is checked against what somebody can know", () => {
    assert.deepEqual(sums(SAID), []);
    assert.match(sums(SAID.replace("No. If", "Yes. If"))[0], /says "Yes", but June cannot know that Kit knows: it would look the same to June if June’s “Pier 2” had got lost/);
    assert.match(sums(SAID.replace("Kit answers at once", "Kit doesn't know. Kit answers at once"))[0], /says "Kit doesn't know", but Kit knows by then that it is "Pier 2"/);
    assert.match(sums(SAID.replace("She radios", "Kit still has no idea. June knows. She radios").replace("June sees it first", "Kit knows. June sees it first"))[0], /says "Kit knows", but Kit cannot tell "Pier 1" from "Pier 2" by then/);
  });
  it("is told to the author, too", () => {
    const { video } = film(HARBOUR);
    assert.equal(video.scenes[0].know!.yes, false);
    assert.deepEqual(sums(SAID, `${HARBOUR.replace(" | lost", "")}loss: possible\n`).map((text) => text.replace(/,.*/, "")), ['the voice says "No"'], "the reply has arrived: she knows");
  });
});

describe("the boards", () => {
  const words = (composer: Awaited<ReturnType<typeof staged>>["composer"], t: number, ...layers: RegExp[]) => {
    composer.draw(t);
    return composer.pen.drawn.filter((d) => d.kind === "text" && d.alpha > 0.5 && layers.every((layer) => layer.test(d.layer))).map(({ text }) => text);
  };
  it("show a person only what they have, and both stories under each other", async () => {
    const { composer, scenes } = await staged(`${HARBOUR}\n${SAID}\n`);
    const { items, know } = scenes[0];
    const kit = /^board 2$/;
    assert.ok(words(composer, items[0].clue!.come + 0.5, kit).includes("nothing so far"));
    assert.ok(words(composer, know!.asked + 0.5, /question/).includes("Does Kit know?"));
    assert.deepEqual(words(composer, know!.asked + 0.5, /^board [456]$/), []);
    // while the curtain is closed, only June is there, and she is twice the same
    const covered = know!.cover + 1.2;
    assert.deepEqual([words(composer, covered, kit), words(composer, covered, /^board 5$/), words(composer, covered, /^lost/)], [[], [], []]);
    assert.deepEqual(words(composer, covered, /^board 1$/), words(composer, covered, /^board 4$/));
    assert.ok(words(composer, covered).includes("June cannot see this"));
    const end = scenes[0].end - 0.1;
    assert.deepEqual([words(composer, end, /verdict/).sort(), words(composer, end, kit).at(-1), words(composer, end, /^board 5$/).at(-1)], [["Not the same for Kit", "The same for June"], "heard “Pier 2”   ·   said “Got it”", "nothing so far"]);
  });
  it("turn the question into an answer where it is yes", async () => {
    const { composer, scenes } = await staged(`${HARBOUR.replace(" | lost", "")}loss: possible\n\nJune sees pier two. She tells Kit. Kit answers. Does June know that Kit knows? {pause 2} Yes. She has heard it from him.\n`);
    const { know, end } = scenes[0];
    assert.deepEqual([words(composer, know!.asked + 0.6, /question/), words(composer, end - 0.1, /question/), words(composer, end - 0.1, /^board 4$/)], [["Does Kit know?"], ["Kit knows"], []]);
  });
  it("say of whom the voice says it whether they can tell", async () => {
    const { composer, scenes } = await staged("## know: What is in it?\nwhat: Medicine | Sugar\ntruth: Sugar\nwho: Patient, Doctor\n- Nurse sees\n- Nurse -> Patient | One a day\n\nOnly the nurse knows what is in it. She tells the patient: one a day. The patient doesn't know. Neither does the doctor.\n");
    const { end, know } = scenes[0];
    assert.deepEqual(know!.named.map(({ at }) => know!.people[at].label), ["Nurse", "Patient", "Doctor"]);
    assert.deepEqual(words(composer, end - 0.1, /moving/).sort(), ["?", "?", "✓"]);
    assert.deepEqual(words(composer, know!.named[0].t - 0.1, /moving/).filter((text) => text === "?"), [], "whoever finds it out just now is not in doubt before");
  });
  it("fit into every format, with two or three people", async () => {
    for (const size of ["1080p", "square", "vertical", "1080x1350"]) for (const third of ["", "- Kit -> Eve | Pier 2\n"]) {
      const { codes } = await staged(`${HARBOUR.replace("- Kit -> June", `${third}- Kit -> June`)}\n${SAID.replace("Kit answers", third ? "Kit tells Eve. Kit answers" : "Kit answers")}\n`, size);
      assert.deepEqual(codes.filter((code) => /overlap|outside|small|cut/.test(code)), [], `${size} ${third}`);
    }
  });
  it("give each lamp its place, however many there are", async () => {
    for (const count of [2, 3, 5, 8, 9, 16, 27, 64]) for (const size of ["1080p", "vertical"]) {
      const { composer, scenes } = await staged(`## know: Which one?\nwhat: ${count > 8 ? `1 to ${count}` : Array.from({ length: count }, (_, i) => `Name ${i + 1}`).join(" | ")}\n- not ${count > 8 ? 2 : "Name 2"} | it is not\n\nIt is not the second one. It is not.\n`, size);
      composer.draw(scenes[0].end - 0.1);
      const { W, H, drawn } = composer.pen;
      const names = drawn.filter((d) => d.kind === "text" && /^fact/.test(d.layer) && /^(?:Name )?\d+$/.test(d.text));
      assert.equal(names.length, count, `${count} ${size}`);
      assert.ok(names.every((d) => d.x > 0 && d.y > 0 && d.x + d.w < W && d.y + d.h < H && (d.size ?? 0) >= 26), `${count} ${size}`);
    }
  });
});

describe("the sound of it", () => {
  it("lets a message go, arrive or break, and the other story come", () => {
    const { video } = planned(`---\nsounds: on\n---\n${HARBOUR}\n${SAID}\n`);
    const names: string[] = effectsOf(video).map(({ name }) => name);
    for (const name of ["slide", "plip", "puff", "whoosh"]) assert.ok(names.includes(name), `${name}: ${names.join()}`);
  });
});
