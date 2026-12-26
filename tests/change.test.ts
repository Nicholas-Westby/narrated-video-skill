// A rule that becomes another one: who is on which side of it, before and after, and when they go.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { effectsOf } from "../narrated-video/scripts/lib/effects.ts";
import { freshIn } from "../narrated-video/scripts/lib/change.ts";
import type { Change, Item } from "../narrated-video/scripts/lib/types.ts";
import { drawing, errors, planned, staged } from "./tools.ts";

const POST = `## change: Friday pickup
rule: posted by 17:00 -> 16:55
outcomes: 📬 Friday | 📅 Monday
- 16:51
- 16:58 | 3 days later
- 17:05
`;
const DOOR = `## change: Who gets in?
rule: Staff only -> Staff and contractors
- 👩‍💼 Ana | In
- 👷 Bo | Out -> In
- 🧹 Kim | Out
`;
const SAID = "Everything posted by five went out on Friday. Now the van comes at four fifty-five.";
const film = (source: string, narration = SAID) => planned(`${source}\n${narration}\n`);
const cases = (rule: string, ...amounts: string[]) => {
  const { video, codes } = film(`## change: A limit\nrule: ${rule}\noutcomes: Yes | No\n${amounts.map((amount, i) => `- C${i} | ${amount}`).join("\n")}\n`);
  const [{ change, items }] = video.scenes;
  const way = ({ move }: Item) => `${"yn"[move!.from]}${"yn"[move!.to]}`;
  return { change: change!, codes, moves: Object.fromEntries(items.map((item) => [item.written, way(item)])), order: items.map(({ written }) => written) };
};

describe("a rule that changes", () => {
  it("is written once, with what changes in it", () => {
    const both = (rule: string) => {
      const { old, now } = cases(rule, "1", "99").change;
      return [old, now];
    };
    assert.deepEqual(both("up to 10 kg -> 8 kg"), ["up to 10 kg", "up to 8 kg"]);
    assert.deepEqual(both("18 or over -> 16"), ["18 or over", "16 or over"]);
    assert.deepEqual(both("from €50 -> 40"), ["from €50", "from €40"]);
    assert.deepEqual(both("free for [under 6 -> under 12] with a grown-up"), ["free for under 6 with a grown-up", "free for under 12 with a grown-up"]);
    const door = film("## change: Who gets in?\nfrom: Staff only\nto: Everybody\n- Bo | Out -> In\n- Ana | In\n").video.scenes[0].change!;
    assert.deepEqual([door.old, door.now], ["Staff only", "Everybody"]);
  });
  it("puts each case on its side, also at the limit itself", () => {
    assert.deepEqual(cases("up to 10 -> 8", "7", "8", "9", "10", "11").moves, { 7: "yy", 8: "yy", 9: "yn", 10: "yn", 11: "nn" });
    assert.deepEqual(cases("under 10 -> 8", "7", "8", "9", "10").moves, { 7: "yy", 8: "yn", 9: "yn", 10: "nn" });
    assert.deepEqual(cases("18 or over -> 16", "15", "16", "17", "18").moves, { 15: "nn", 16: "ny", 17: "ny", 18: "yy" });
    assert.deepEqual(cases("over 18 -> 16", "16", "17", "18", "19").moves, { 16: "nn", 17: "ny", 18: "ny", 19: "yy" });
    assert.deepEqual(cases("no later than 5 pm -> 4 pm", "3 pm", "4:30 pm", "6 pm").moves, { "3 pm": "yy", "4:30 pm": "yn", "6 pm": "nn" });
  });
  it("compares what is written in different units", () => {
    const { moves, order } = cases("up to 2 GB -> 500 MB", "1.5 GB", "300 MB", "800 MB", "3 GB");
    assert.deepEqual(moves, { "1.5 GB": "yn", "300 MB": "yy", "800 MB": "yn", "3 GB": "nn" });
    assert.deepEqual(order, ["300 MB", "800 MB", "1.5 GB", "3 GB"], "in the order in which they stand on the scale");
  });
  it("knows what lies between both limits", () => {
    const apart = (rule: string, ...amounts: string[]) => cases(rule, ...amounts).change.limit!.apart;
    assert.deepEqual([apart("by 17:00 -> 16:55", "16:50", "16:58"), apart("by 9:00 -> 11:30", "8:00", "10:00"), apart("from €50 -> €40", "€12", "€44"), apart("18 or over -> 16", "17", "3")], ["5 min", "2 h 30 min", "€10", ""]);
  });
  it("takes the amount out of the name", () => {
    const { items } = film("## change: Shipping\nrule: from €50 -> €40\noutcomes: Free | €4.90\n- Lamp €44 | €4.90 saved\n- Mug: €12\n- Chair | €89\n").video.scenes[0];
    assert.deepEqual(items.map(({ label, written, detail }) => [label, written, detail]), [["Mug", "€12", ""], ["Lamp", "€44", "€4.90 saved"], ["Chair", "€89", ""]]);
  });
  it("without a limit, is told who goes where", () => {
    const { change, items } = film(DOOR, "Only staff gets in. Now contractors get in, too. Bo is one.").video.scenes[0];
    assert.deepEqual(change!.sides.map(({ label }) => label), ["In", "Out"]);
    assert.deepEqual(items.map(({ label, move }) => `${label} ${move!.from}${move!.to}`), ["Ana 00", "Bo 10", "Kim 11"]);
    assert.equal(change!.limit, undefined);
  });
});

describe("a change that cannot be shown", () => {
  const wrong = (body: string) => errors(`## change: A rule\n${body}\n\nSomething is said here.\n`).join("\n");
  const sides = "outcomes: Yes | No\n";
  it("says what is missing", () => {
    assert.match(wrong("- Bo | Out -> In"), /no rule that changes.*rule: Staff only -> Staff and contractors/);
    assert.match(wrong("rule: Staff only -> staff only\n- Bo | Out -> In"), /the same before and after/);
    assert.match(wrong(`rule: 17:00 -> 16:55\n${sides}- 16:58`), /does not say on which side of 17:00.*by 17:00/);
    assert.match(wrong("rule: by 17:00 -> 16:55\n- 16:58"), /nobody learns what follows.*outcomes: Friday \| Monday/);
    assert.match(wrong(`rule: by 17:00 -> 16:55\n${sides}- A letter`), /"A letter" has nothing that could be on one side of 17:00/);
    assert.match(wrong(`rule: up to 10 kg -> 8 kg\n${sides}- Bag | 9 min`), /kg.*min|min.*kg/);
  });
  it("names the outcomes there are", () => {
    assert.match(wrong(`rule: Staff -> All\n${sides}- Bo | No -> Yess`), /"Yess" is none of the outcomes.*Yes\? outcomes here: Yes, No/);
    assert.match(wrong("rule: Staff -> All\n- Bo | In\n- Ana | In"), /everybody ends up in the same place/);
    assert.match(wrong("rule: Staff -> All\n- A | B -> C\n- D | E -> F"), /4 outcomes are too many/);
    assert.match(wrong("rule: Staff -> All\n- Bo\n- Ana | Out -> In"), /nothing says what becomes of "Bo"/);
  });
  it("is doubted where nobody or everybody is concerned", () => {
    const doubts = (...amounts: string[]) => film(`## change: A limit\nrule: up to 10 -> 8\n${sides}${amounts.map((x) => `- ${x}`).join("\n")}\n`).problems.filter(({ code }) => code === "change").map(({ message }) => message);
    assert.deepEqual([doubts("3", "20"), doubts("9", "10"), doubts("3", "9")], [["the new rule moves nobody here"], ["the new rule moves everybody here"], []]);
  });
});

describe("the voice and the rule", () => {
  const times = (source: string, narration: string) => {
    const { video, plan, codes, problems } = film(source, narration);
    const [scene] = video.scenes;
    const word = (t: number) => plan.words.filter(({ s, w }) => w && s <= t + 0.2).at(-1)?.w;
    const item = (name: string) => scene.items.find(({ label, written }) => [label, written].includes(name))!;
    return { scene, change: scene.change!, codes, problems, word, item, goes: (name: string) => word(item(name).move!.t), lit: (name: string) => word(item(name).move!.lit) };
  };
  const comes = (source: string, narration: string) => {
    const { change, word } = times(source, narration);
    return word(change.t);
  };
  it("the new rule comes when it is said", () => {
    const { change, word, codes } = times(POST, `${SAID} One letter waits until Monday, the one from four fifty-eight.`);
    assert.equal(word(change.t), "four");
    assert.ok(change.told < change.t);
    assert.deepEqual(codes, []);
    assert.equal(comes(POST, "Everything posted by five went out on Friday. Now the van comes earlier. Sixteen fifty-eight goes on Monday."), "Now");
    // Mia is as old as the rule asks for
    const votes = "## change: Votes\nrule: 18 or over -> 16\noutcomes: Votes | Waits\n- Mia | 16\n- Tim | 14\n";
    assert.equal(comes(votes, "Until this year you had to be eighteen. From next year, sixteen will do. So Mia votes."), "sixteen");
  });
  it("a rule in words lights up while it is read out", () => {
    const planets = "## change: What is a planet?\nrule: What we call one -> What is round, and has cleared its orbit\noutcomes: Planet | Dwarf planet\n- Earth | Planet\n- Pluto | Planet -> Dwarf planet\n";
    const lit = (narration: string) => {
      const { change, word } = times(planets, narration);
      return change.heard?.map((t) => (Number.isNaN(t) ? "-" : word(t)));
    };
    assert.deepEqual(lit("It was what we call one. {new} The rule: it is round, and it has cleared its orbit. Pluto has not. It is a dwarf planet."), ["-", "round,", "round,", "cleared", "cleared", "cleared", "orbit.", "orbit."]);
    assert.equal(lit("It was what we call one. {new} Then came a vote. Pluto is a dwarf planet now."), undefined, "in other words, all of it stands out at once");
  });
  it("only what is new in it stands out, and a comma is not new", () => {
    const fresh = (rule: string) => {
      const { now, old } = film(`## change: A rule\nrule: ${rule}\n- Bo | Out -> In\n- Ana | In\n`).video.scenes[0].change!;
      return now.split(" ").filter((_, i) => freshIn({ now, old } as Change)[i]);
    };
    assert.deepEqual(fresh("Every fourth year -> Every fourth year, but not every century"), ["but", "not", "century"]);
    assert.deepEqual(fresh("Staff only -> Staff and contractors"), ["and", "contractors"]);
  });
  it("somebody goes at the word that says where to, and the others are only pointed at", () => {
    const { goes, lit, item } = times(POST, `${SAID} Sixteen fifty-one still makes it. But sixteen fifty-eight has to wait. It goes on Monday.`);
    assert.equal(goes("16:58"), "Monday.");
    assert.equal(lit("16:51"), "Sixteen");
    assert.ok(Number.isNaN(item("16:51").move!.t) && Number.isNaN(item("17:05").move!.lit));
  });
  it("nobody goes before the viewer has guessed", () => {
    const { change, scene, codes } = times(POST.replace("- 16:51", "bet: Which one changes days?\n- 16:51"), `${SAID} Does sixteen fifty-eight still go on Friday, or on Monday? {pause 1} On Monday.`);
    assert.ok(change.shown > scene.bet!.stop, `${change.shown} ${scene.bet!.stop}`);
    assert.deepEqual([scene.bet!.answers, scene.bet!.right], [["16:51", "16:58", "17:05"], "16:58"], "one who moves is the answer");
    assert.deepEqual(codes, []);
  });
  it("{old}, {new} and {the case} say it where no word does", () => {
    const { change, word, goes, codes } = times(DOOR, "The guards know everybody by face. {new} A letter arrives on a grey morning. The door opens {Bo} for one more.");
    assert.deepEqual([word(change.t), goes("Bo")], ["A", "for"]);
    assert.deepEqual(codes, []);
  });
  it("what is left unsaid is reported", () => {
    const { problems } = times(DOOR, "The guards know everybody by face. A letter arrives on a grey morning.");
    assert.match(problems.map(({ message, fix }) => `${message} ${fix}`).join("\n"), /nothing says when the new rule comes.*\{new\}[^]*"Bo" goes from Out to In, and the voice does not say so.*\{Bo\}/);
  });
  it("nobody is said to be where the rule does not put them", () => {
    const sums = (narration: string) => times(POST, `${SAID} ${narration}`).problems.filter(({ code }) => code === "sum").map(({ message }) => message);
    assert.match(sums("The letter from 16:51 waits until Monday. And 16:58 goes on Monday, too.").join(), /"The letter from 16:51 waits until Monday\.", but the rule puts "16:51" into "Friday"/);
    for (const right of ["16:51 still goes on Friday. 16:58 waits until Monday.", "16:58 used to go on Friday. It waits until Monday.", "16:51 does not wait until Monday, 16:58 does.", "Does 16:51 wait until Monday? 16:58 does."]) assert.deepEqual(sums(right), [], right);
  });
  it("can be heard", () => {
    const heard = effectsOf(film(`---\nsounds: on\n---\n${POST}`, `${SAID} Sixteen fifty-eight goes on Monday.`).video).map(({ name }) => name);
    assert.deepEqual([heard.filter((name) => name === "plip").length, heard.filter((name) => name === "slide").length], [3, 2], "three cases fall, the rule and one of them slide");
  });
});

describe("the page", () => {
  it("lets both rules be compared, unless it shall not", () => {
    const dial = (more: string) => film(POST.replace("- 16:51", `${more}- 16:51`), `${SAID} Sixteen fifty-eight goes on Monday.`).video.scenes[0].dial;
    assert.deepEqual(dial("")!.stops.map(({ says }) => says), ["posted by 17:00", "posted by 16:55"]);
    assert.ok(dial("")!.stops[0].t < dial("")!.stops[1].t);
    assert.equal(dial("dial: off\n"), undefined);
  });
});

describe("the picture of a change", drawing, () => {
  for (const size of ["1080p", "vertical", "square"]) it(`${size}: only those go whom the new rule moves, and their place stays empty`, async () => {
    const { scenes, where, all, codes } = await staged(POST, size);
    const [{ change, end }] = scenes;
    const flat = size === "1080p";
    const lane = (text: string, t: number) => Math.round(where(text, t)![flat ? "y" : "x"]);
    const before = change!.t - 0.3;
    const after = end - 0.4;
    assert.equal(lane("16:58", before), lane("16:51", before));
    assert.notEqual(lane("16:58", before), lane("17:05", before));
    assert.equal(lane("16:58", after), lane("17:05", after));
    for (const text of ["16:51", "17:05"]) assert.equal(lane(text, after), lane(text, before), text);
    const along = (t: number) => Math.round(where("16:58", t)![flat ? "x" : "y"]);
    assert.ok(Math.abs(along(after) - along(before)) <= 2, "it stays where it is on the scale");
    assert.deepEqual([all("no change", before).length, all("no change", after).length, all("3 days later", after).length], [0, 2, 1]);
    assert.ok(!codes.length, codes.join());
  });
  it("the limit moves over the cases, and leaves a line where it was", async () => {
    const { scenes, where } = await staged(POST);
    const [{ change, end }] = scenes;
    const at = (text: string, t: number) => where(text, t)!.x;
    const [before, after] = [change!.t - 0.3, end - 0.4];
    assert.ok(at("16:58", before) < at("17:00", before) && at("17:00", before) < at("17:05", before));
    assert.ok(at("16:51", after) < at("16:55", after) && at("16:55", after) < at("16:58", after));
    assert.equal(where("was 17:00", before), undefined);
    assert.ok(Math.abs(at("was 17:00", after) - at("17:00", before)) < 3);
    assert.ok(where("5 min", after), "how far it has moved");
  });
  it("the words that are new stand out in a rule without a limit", async () => {
    const { scenes, composer } = await staged(DOOR);
    const [{ end }] = scenes;
    composer.draw(end - 0.4);
    const text = composer.pen.drawn.map(({ text }) => text).join(" ");
    assert.match(text, /and contractors/);
    assert.match(text, /Staff only/);
  });
  it("six cases do not cover each other", async () => {
    for (const size of ["1080p", "vertical", "square"]) {
      const names = ["10", "20", "30", "40", "50", "60"];
      const { scenes, where } = await staged(`## change: Six\nrule: up to 35 -> 15\noutcomes: Yes | No\n${names.map((x) => `- Case ${"ABCDEF"[+x / 10 - 1]} | ${x} | detail`).join("\n")}\n`, size);
      const boxes = ["A", "B", "C", "D", "E", "F"].map((x) => where(`Case ${x}`, scenes[0].end - 0.4)!);
      for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2, size);
    }
  });
});
