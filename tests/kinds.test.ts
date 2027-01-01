// Crowds, races, tables, questions and terminals: how they are read, and when things happen in them.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Composer } from "../narrated-video/scripts/lib/compose.ts";
import { effectsOf } from "../narrated-video/scripts/lib/effects.ts";
import { lintPicture } from "../narrated-video/scripts/lib/lint.ts";
import { Problems } from "../narrated-video/scripts/lib/problems.ts";
import { crowdOf, sharesOf } from "../narrated-video/scripts/lib/scenes/dots.ts";
import { finishes, pinsOf, raceOf, turns } from "../narrated-video/scripts/lib/scenes/race.ts";
import { columnsOf } from "../narrated-video/scripts/lib/scenes/table.ts";
import { pick } from "../narrated-video/scripts/lib/sheet.ts";
import { drawing, errors, planned, staged } from "./tools.ts";

const script = (source: string, more = "") => `---\ntitle: A film\ntype: explainer\n${more}---\n${source}`;
const one = (source: string) => {
  const made = planned(script(source));
  return { ...made, scene: made.video.scenes[0] };
};
/** What the checks find in the pictures, in every shape and in a few looks. */
async function looksRight(source: string) {
  for (const more of ["look: daylight\n", "look: scope\n", "look: print\nsize: vertical\n", "look: brass\nsize: square\n"]) {
    const { video, plan } = planned(script(source, more));
    const problems = new Problems();
    lintPicture(await Composer.open(video, plan, Math.round(video.width / 3), Math.round(video.height / 3)), problems);
    assert.deepEqual(problems.list.map(({ code, message }) => `${code}: ${message}`), [], more);
  }
}

const TEST = `## dots: What does a positive test mean?
follow: You in healthy positive
- 1000 people
- 10 ill
- 990 healthy
- 9 of ill: positive
- 50 of healthy: positive

Take a thousand people. Ten of them are ill. The other 990 are healthy. The test finds nine of the ill ones. But it also
rings for fifty healthy people. {only positive} So who is positive? {all} And these are all again.
`;

describe("A share that the voice tells", () => {
  const told = (end: string) => {
    const { video, plan } = planned(`## dots: Test\n- 1000 people\n- 10 ill\n- 990 healthy\n- 9 of ill: positive\n- 50 of healthy: positive\n\nTen are ill, nine hundred and ninety are healthy, and ninety percent of the ill ones test positive. {only positive} Here are the positive ones. ${end}\n`);
    return sharesOf(video.scenes[0], plan.words).map(({ t, says, group }) => [plan.words.find(({ s }) => s === t)!.w, says, group]);
  };
  it("shows with the word, if it is the share of a group", () => {
    assert.deepEqual(told("That makes fifteen percent."), [["fifteen", "15%", 0]]);
    assert.deepEqual(told("So 85% of them are healthy."), [["85%", "85%", 1]]);
    assert.deepEqual(told("That is less than thirty percent."), []);
    assert.deepEqual(told("Fifteen of them wait."), []);
  });
});

describe("A mark for a group of dots", () => {
  const crowd = (marks: string[]) => planned(`## dots: Test\n- 1000 people\n- 10 ill\n- 990 healthy\n- 9 of ill: positive\n- 50 of healthy: positive\n\nHere they all are. ${marks[0]} Some of them get this. ${marks[1]} And some of them get that.\n`);
  for (const marks of [["{9 of ill}", "{50 of healthy}"], ["{ill positive}", "{healthy positive}"], ["{positive of ill}", "{positive of healthy}"], ["{positive}", "{positive}"]]) it(`may be ${marks.join(" and ")}`, () => {
    const { video, problems } = crowd(marks);
    assert.deepEqual([video.scenes[0].items.filter(({ marked }) => marked).map(({ count, of }) => [count, of?.label]), problems.filter(({ level }) => level === "error")], [[[9, "ill"], [50, "healthy"]], []]);
  });
  it("still finds a whole group", () => {
    assert.deepEqual(crowd(["{ill}", "{990 healthy}"]).video.scenes[0].items.filter(({ marked }) => marked).map(({ count }) => count), [10, 990]);
  });
});

describe("A crowd of dots", () => {
  const crowd = (lines: string) => {
    const { total, whole, groups } = crowdOf(one(`## dots: Who?\n${lines}\n\nSomebody says something.\n`).scene);
    return [total, whole?.label, ...groups.map(({ item, count, parts }) => [item?.label ?? "the others", count, ...parts.map((part) => `${part.count} ${part.label}`)])];
  };
  it("knows who is a part of whom", () => {
    assert.deepEqual(crowd("- 1000 people\n- 10 ill\n- 990 healthy\n- 9 of ill: positive\n- 50 of healthy: positive"), [1000, "people", ["ill", 10, "9 positive"], ["healthy", 990, "50 positive"]]);
    assert.deepEqual(crowd("- 1000 people\n- 3 seasick"), [1000, "people", ["seasick", 3], ["the others", 997]]);
    assert.deepEqual(crowd("- 35% rent\n- 20% food\n- 45% the rest"), [100, undefined, ["rent", 35], ["food", 20], ["the rest", 45]], "nobody counts them all");
    assert.deepEqual(crowd("- 100 people\n- 30 of people: left-handed"), [100, "people", ["the others", 100, "30 left-handed"]], "a ring in the middle of the crowd");
  });
  it("reads it the way people write it", () => {
    const wanted = [100, "people", ["ill", 40, "30 positive"], ["the others", 60]];
    for (const lines of ["- 100 people\n- 40 ill\n- 30 of ill: positive", "- 100 people\n- 40 of the people are ill\n- positive of ill: 30", "- people: 100\n- ill: 40\n- 30 positive out of the ill", "- 100 people\n- 40 of 100 people: ill\n- 30 of the 40 ill test positive"]) assert.deepEqual(crowd(lines), wanted, lines);
  });
  it("says what cannot be drawn", () => {
    const wrong = (lines: string) => errors(`## dots: Who?\n${lines}\n\nSomebody says something.\n`).join("\n");
    assert.match(wrong("- 100 people\n- 9 of sick: positive"), /no line above counts "sick"/);
    assert.match(wrong("- 100 people\n- 10 ill\n- 12 of ill: positive"), /12 are more than 10 ill/);
    assert.match(wrong("- 1000 people\n- 10 ill\n- 990 healthy\n- 59 of people: positive"), /1059 are more than 1000 people.*- 10 of ill: positive/);
    assert.match(wrong("- 100 people\n- 40 ill\n- 30 of ill: positive\n- 20 of positive: treated"), /no ring in a ring/);
    assert.match(wrong("- 5000 people\n- 10 ill"), /5000 dots apart.*per 100 or per 1000/);
    assert.match(wrong("- people\n- ill"), /no number of dots/);
    assert.match(errors("## dots: Who?\n- 100 people\n- 10 ill\n\n{only purple} Hm.\n").join(), /groups here: people, ill/);
    assert.ok(planned("## dots: Who?\nfollow: You\n- 100 people\n- 10 ill\n\nA hundred people, and ten are ill.\n").problems.some(({ message }) => /does not say where/.test(message)));
  });
  it("lets nobody get lost", drawing, async () => {
    const { scenes: [scene], where } = await staged(TEST);
    const { me, dots, groups } = crowdOf(scene);
    assert.deepEqual([me!.name, groups[dots[me!.dot].group].item!.label, dots[me!.dot].part], ["You", "healthy", 0]);
    const at = (t: number) => where("You", t)!;
    const only = scene.camera[0].t;
    assert.ok(at(scene.start + 1.4) && at(only - 0.1) && at(only + 1.5), "the one that is followed has its name in every picture");
    assert.ok(Math.hypot(at(only + 1.5).x - at(only - 0.1).x, at(only + 1.5).y - at(only - 0.1).y) > 50, "and goes along");
    assert.ok(where("990", only - 0.1), "the groups stand apart");
    assert.ok(!where("990", only + 1.5), "until only a part of them is left");
    assert.ok(where("9", only + 1.5) && where("50", only + 1.5));
    assert.ok(where("990", scene.end - 0.3), "and then everybody is back");
  });
  it("fits in every shape and look", drawing, () => looksRight(TEST));
});

const PRINTER = `## race: One printer, three jobs
unit: min
follow: You
- First come, first served: Report 8, You 1, Ana 1
- Shortest first: You 1, Ana 1, Report 8

In both offices the clock starts now. {go} First come, first served means that you wait for the report. {clock 5} You still
wait. In the other office, the shortest job goes first. You were done after a minute.
`;

describe("A race", () => {
  it("gives the colour to the fastest, to whoever wins, or to nobody", () => {
    const best = (lines: string) => {
      const race = raceOf(one(`## race: Who?\n${lines}\n\nHere is Ana, and here is Ben.\n`).scene);
      return "wrong" in race ? race.wrong : race.best;
    };
    assert.deepEqual(best("- Ana: 5 min\n- Ben: 2 min"), [false, true], "less time is better");
    assert.deepEqual(best("unit: min\nwin: ana\n- Ana: 5\n- Ben: 2"), [true, false]);
    assert.deepEqual(best("unit: parcels\n- Ana: 5\n- Ben: 2"), [true, true], "nobody knows whether more parcels are better");
    assert.deepEqual(best("win: none\n- Ana: 5 min\n- Ben: 2 min"), [true, true]);
    assert.match(errors("## race: Who?\nwin: Carl\n- Ana: 5 min\n- Ben: 2 min\n\nHere is Ana, and Ben.\n").join(), /win: Carl is no lane/);
  });
  it("runs all lanes on one clock", () => {
    const { scene, problems, video } = one(PRINTER);
    assert.deepEqual(problems, []);
    const race = raceOf(scene);
    assert.ok(!("wrong" in race));
    assert.deepEqual([race.longest, race.far, race.followed], [10, false, [1, 0]]);
    const [zero, five, last] = pinsOf(scene, race);
    assert.deepEqual([zero.value, five.value, last.value], [0, 5, 10]);
    assert.ok(zero.t < five.t && five.t < last.t && last.t <= scene.spoken[1]);
    const ends = finishes(scene);
    assert.equal(ends.length, 6);
    const mine = ends.filter(({ followed }) => followed).map(({ t }) => t);
    assert.ok(mine[1] < five.t && mine[0] > five.t, "done after one minute here, after nine there");
    assert.equal(ends.filter(({ last }) => last).length, 2);
    const bells = effectsOf({ ...video, settings: { ...video.settings, sounds: "on" } }).filter(({ name }) => name === "bell").map(({ t }) => t);
    assert.deepEqual(bells, mine.toSorted((a, b) => a - b), "whoever is followed is heard, too");
  });
  it("counts waiting as time, but not as something that ends", () => {
    const { scene } = one("## race: To the station\n- On foot: 25 min\n- By bus: wait 7 min, ride 6 min\n\nOn foot it takes twenty five minutes. By bus you wait first.\n");
    assert.deepEqual(scene.items[1].legs!.map(({ label, value, idle }) => [label, value, idle]), [["wait", 7, true], ["ride", 6, false]]);
    assert.equal(finishes(scene).length, 2);
  });
  it("shrinks the scale when the lanes are far apart", () => {
    const { scene } = one("## race: How far away is your data?\n- Memory: 100 ns\n- SSD: 150 µs\n- Around the world: 150 ms\n\nMemory takes a hundred nanoseconds. The SSD needs a hundred and fifty microseconds. And a trip around the world takes a hundred and fifty milliseconds.\n");
    const race = raceOf(scene);
    assert.ok(!("wrong" in race) && race.far);
    assert.deepEqual(race.lanes.map(({ total }) => race.say(total)), ["100 ns", "150 µs", "150 ms"]);
    finishes(scene).forEach(({ t }, i) => assert.ok(t > scene.items[i].cue && t < (scene.items[i + 1]?.cue ?? scene.end), "each is through while the voice speaks of it"));
  });
  it("is a dial for the viewer, which shows what the clock shows", () => {
    const { scene } = one(PRINTER);
    const all = turns(scene, 30);
    const minutes = all.map(({ says }) => Number.parseFloat(says));
    assert.ok(all.length > 10 && minutes.every((x, i) => !i || x >= minutes[i - 1]), "it only goes forward");
    assert.deepEqual([all[0].says, all.at(-1)!.says], ["0.0 min", "10.0 min"]);
    assert.ok(all.every(({ t }) => t >= scene.start && t < scene.end));
    for (const wanted of [1, 8, 9]) assert.ok(minutes.includes(wanted), `it stops when somebody is through: ${wanted}`);
  });
  it("says what cannot run", () => {
    const wrong = (lines: string) => errors(`## race: Who?\n${lines}\n\nSomebody says something.\n`).join("\n");
    assert.match(wrong("- One: 5 min\n- Two: 3 km"), /no common scale/);
    assert.match(wrong("- One: 5 min\n- Two: 0 min"), /takes no time/);
    assert.match(wrong("- One\n- Two"), /no amount/);
    assert.ok(planned("## race: Who?\nfollow: You\n- One: You 5, Ana 2\n- Two: Ana 2, Ben 3\n\nOne lane. Two lanes.\n").problems.some(({ message }) => /not in every lane/.test(message)));
  });
  it("fits in every shape and look", drawing, () => looksRight(PRINTER));
});

const DATABASES = `## table: Which one for a small team?
win: postgres

| | SQLite | PostgreSQL | DynamoDB |
|---|---|---|---|
| Setup | nothing | one server | an account |
| Cost | free | free | by use |
| Many writers | ❌ | ✅ | ✅ |

Setup first. SQLite needs nothing at all. Cost comes next, and Dynamo charges by use. Many writers are too much for SQLite.
`;

describe("A table", () => {
  const read = (source: string) => {
    const { scene } = one(source);
    return [columnsOf(scene).map(({ icon, label }) => icon + label), ...scene.items.map(({ label, cells }) => [label, ...cells!.map((cell) => cell.icon + cell.label)])];
  };
  it("is written like any table, or as a list", () => {
    const wanted = [["Time", "Yolk"], ["Soft", "6 min", "runny"], ["Hard", "10 min", "firm"]];
    const talk = "\n\nSoft takes six minutes. Hard takes ten.\n";
    for (const lines of ["| | Time | Yolk |\n|---|---|---|\n| Soft | 6 min | runny |\n| Hard | 10 min | firm |", "- | Time | Yolk\n- Soft | 6 min | runny\n- Hard | 10 min | firm", "columns: Time, Yolk\n- Soft | 6 min | runny\n- Hard | 10 min | firm", "columns: Time | Yolk\n- Soft | 6 min | runny\n- Hard | 10 min | firm"]) assert.deepEqual(read(`## table: Eggs\n${lines}${talk}`), wanted, lines);
  });
  it("has a name above the names of its rows, too, if it is given one", () => {
    const wanted = [["Date"], ["59", "February 28"], ["60", "February 29"]];
    for (const lines of ["columns: Day, Date\n- 59 | February 28\n- 60 | February 29", "| Day | Date |\n|---|---|\n| 59 | February 28 |\n| 60 | February 29 |"]) {
      const { scene, problems } = one(`## table: Days\n${lines}\n\nFifty-nine is February 28. Sixty is February 29.\n`);
      assert.deepEqual([scene.corner, problems], ["Day", []], lines);
      assert.deepEqual(read(`## table: Days\n${lines}\n\nFifty-nine, sixty.\n`), wanted, lines);
    }
    assert.match(one("## table: Eggs\ncolumns: Time, Yolk, Price\n- Soft | 6 min | runny | \n- Hard | 10 min | firm |\n\nSoft takes six minutes. Hard takes ten.\n").problems.map(({ message }) => message).join(), /nothing stands in the column "Price"/);
  });
  it("knows the best column by any of its names", () => {
    const { scene, problems, shown } = one(DATABASES);
    assert.deepEqual([scene.opts.win, problems], ["PostgreSQL", []]);
    assert.deepEqual(shown(0), ["Setup: Setup", "Cost: Cost", "Many writers: Many"]);
  });
  it("frames the row that wins, too", drawing, async () => {
    const { composer, codes, scenes } = await staged(DATABASES.replace("win: postgres", "win: cost"));
    assert.deepEqual([scenes[0].opts.win, codes], ["Cost", []]);
    composer.draw(scenes[0].end - 0.05);
    const { drawn } = composer.pen;
    const place = (text: string) => drawn.find((d) => d.text === text)!;
    assert.ok(place("Cost").y > place("Setup").y);
  });
  it("says what does not fit", () => {
    const wrong = (lines: string) => errors(`## table: Eggs\n${lines}\n\nSoft and hard.\n`).join("\n");
    assert.match(wrong("- | Time\n- Soft | 6 min | runny"), /2 cells, and the table has 1 column /);
    assert.match(wrong("win: Pepper\n- | Time | Yolk\n- Soft | 6 min | runny"), /Pepper is neither a column nor a row.*Time, Yolk, Soft/);
    assert.deepEqual(errors("## table: Eggs\n- | Time | Yolk\n- Soft | 6 min\n\nSoft.\n"), [], "an empty cell at the end may be left out");
  });
  it("fits in every shape and look", drawing, () => looksRight(DATABASES));
});

describe("A question", () => {
  const ask = (lines: string, prose = "How many people does it take? Fifty seven.") => one(`## question: How many?\n${lines}\n\n${prose}\n`);
  it("has a right answer, however it is marked", () => {
    for (const lines of ["- 183\n- [x] 57", "- 183\n- 57 ✓", "- 183\n- ✅ 57", "- A) 183\n- B) 57 (correct)", "answer: B\n- 183\n- 57", "answer: 57\n- 183\n- 57", "- [ ] 183\n- [x] 57 | as many as you think"]) {
      const { scene: { items }, codes } = ask(lines);
      assert.deepEqual(items.map(({ label, correct }) => [label, Boolean(correct)]), [["183", false], ["57", true]], lines);
      assert.ok(!codes.includes("question"), lines);
    }
    assert.equal(ask("- 183\n- [x] 57 | as many as you think").scene.items[1].detail, "as many as you think");
  });
  it("leaves time to think, then the answer comes", () => {
    const { scene } = ask("- 183\n- [x] 57");
    const waited = scene.answer! - scene.start;
    assert.ok(waited > 3 + 1.5 && scene.answer! < scene.spoken[1], "after the question and three seconds");
    const longer = ask("think: 6\n- 183\n- [x] 57").scene;
    assert.ok(Math.abs(longer.answer! - longer.start - waited - 3) < 0.05);
    const marked = ask("- 183\n- [x] 57", "How many does it take? Is it a lot? Let me see. {answer} Fifty seven.").scene;
    const last = ask("- 183\n- [x] 57", "How many does it take? Is it a lot? Let me see. Fifty seven.").scene;
    assert.ok(marked.answer! > last.answer!, "the mark says where, or else the last question mark");
    const none = ask("think: 0\n- 183\n- [x] 57").scene;
    assert.ok(none.answer! - none.start < waited - 2.5, "at once");
  });
  it("says what is missing", () => {
    const wrong = (lines: string, title = ": How many?") => errors(`## question${title}\n${lines}\n\nHow many? Many.\n`).join("\n");
    assert.match(wrong("- 183\n- 57"), /no answer is marked/);
    assert.match(wrong("answer: Z\n- 183\n- 57"), /Z is none of the answers/);
    assert.match(wrong("- [x] 183"), /one answer is no choice/);
    assert.match(wrong("- [x] 183\n- 57", ""), /the question is missing/);
    assert.match(wrong("think: long\n- [x] 183\n- 57"), /not a number of seconds/);
  });
  it("does not give the answer away", drawing, async () => {
    const { scenes: [scene], composer } = await staged("## question: How many?\n- 183\n- [x] 57 | as many as you think\n- 366\n\nHow many people does it take? Fifty seven.\n");
    const cards = (t: number) => {
      composer.draw(t);
      return composer.pen.drawn.filter(({ layer }) => /^option/.test(layer)).map(({ alpha }) => alpha.toFixed(2));
    };
    assert.equal(new Set(cards(scene.answer! - 0.1)).size, 1, "all of them look alike before");
    assert.ok(new Set(cards(scene.answer! + 1)).size > 1);
    composer.draw(scene.answer! - 0.1);
    assert.ok(!composer.pen.drawn.some(({ text }) => /as many as/.test(text ?? "")), "and so does the reason");
  });
  it("fits in every shape and look", drawing, async () => {
    await looksRight("## question: Which line is longer?\n- 🔴 The upper one\n- 🔵 The lower one\n- [x] 🟰 Both are the same | The arrow heads fool the eye\n\nWhich of these two lines is longer? They are exactly the same.\n");
    await looksRight("## question: What does the database do when two doctors go off call at the same moment?\n- It lets both of them go, because each one changed a different row\n- [x] It rolls one of them back, and that one has to try again\n- It locks the whole table until the shift is over\n\nSo what happens now? One of them is rolled back.\n");
  });
});

describe("A terminal", () => {
  it("fits in every shape and look, with columns, lines that begin further in, and small signs", drawing, async () => {
    const shows = (text: string) => looksRight(`## terminal: Look\n\`\`\`\n${text}\n\`\`\`\n\nWe type it, and then we look at what it says.\n`);
    await shows("$ kubectl get pods\nNAME        READY     STATUS      AGE\nweb         1/1       Running     2d");
    await shows("$ git status\nChanges not staged for commit:\n        modified:   notes.txt");
    await shows("$ api /v1/proposals/1\nDesktop's user accepted the new project `greenhouse`");
  });
});

describe("Large type", () => {
  const NEWS = `## words: Nobody reads it
- ⏱️ four minutes

Nobody reads the report. So here it is in **four minutes**. {pause 0.6} **Ship** it: on Friday.

## list: What to do
- 🔒 Lock the door

Then lock the door.
`;
  it("breaks the narration at sentences, pauses and colons, and marks what stands in stars", () => {
    const { scene, plan, problems, video } = one(NEWS);
    const all = scene.verses!.map(({ words }) => words.map(({ w, strong }) => (strong ? `<${w}>` : w)).join(" "));
    assert.deepEqual([all, problems], [["Nobody reads the report.", "So here it is in <four> <minutes.>", "<Ship> it:", "on Friday."], []]);
    assert.ok(!plan.words.some(({ w }) => w.includes("*")), "nobody reads a star aloud");
    // each word when it is said, and the next verse just before its first word
    const times = scene.verses!.flatMap(({ words }) => words.map(({ t }) => t));
    assert.deepEqual(times, plan.words.slice(0, times.length).map(({ s }) => s));
    assert.ok(scene.verses!.every(({ t, words: [first] }, i) => !i || (first.t - t > 0.01 && first.t - t < 0.2)) && scene.verses![0].t === 0);
    assert.equal(video.scenes[1].verses, undefined);
    // nothing but the number is marked where the script marks nothing
    assert.deepEqual(one("## words\n\nIt took 47 minutes. Now it takes 4.\n").scene.verses!.flatMap(({ words }) => words.filter(({ strong }) => strong).map(({ w }) => w)), ["47", "4."]);
    const last = one("## words\n\nYour brain guessed too early. {pause 0.6} And then it had to go **all the way back**.\n\n## title: The end\n\nThat was it.\n").scene.verses!.at(-1)!.words;
    assert.deepEqual(last.slice(-4).map(({ w, strong }) => [w, strong]), [["all", true], ["the", true], ["way", true], ["back.", true]], "up to the last word of the scene");
  });
  it("has every verse on the sheet", () => {
    const { video } = one("## words\n\nI put a bookmark there. {pause 0.6} Why? {pause 0.6} So that it stops. {pause 0.6} Oh. {pause 0.6} That is all.\n");
    assert.equal(pick(video).length, video.scenes[0].verses!.length);
  });
  it("shows every word from when it is said, and no captions with it", drawing, async () => {
    const { composer, video } = await staged(NEWS);
    const seen = (t: number) => {
      composer.draw(t);
      return composer.pen.drawn.filter(({ kind, alpha }) => kind === "text" && alpha > 0.5);
    };
    const [first, second] = video.scenes[0].verses!;
    assert.deepEqual(seen(0).length, 0, "the opening is only faint");
    assert.equal(composer.pen.drawn.filter(({ kind }) => kind === "text").length, 4, "but there");
    for (const [n, { t, w }] of first.words.entries()) {
      assert.deepEqual(seen(t + 0.1).map(({ text }) => text), first.words.slice(0, n + 1).map(({ w }) => w), w);
    }
    assert.deepEqual(seen(second.words.at(-1)!.t + 0.3).map(({ text }) => text), second.words.map(({ w }) => w), "the verse before is gone");
    assert.ok(seen(video.scenes[1].start + 1.2).some(({ layer }) => layer === "caption"), "the next scene has captions again");
  });
  it("shows a picture with its words, and says what cannot be shown", drawing, async () => {
    const { composer, scenes: [scene] } = await staged(NEWS);
    const [four] = scene.items;
    const icons = (t: number) => {
      composer.draw(t);
      return composer.pen.drawn.filter(({ kind, alpha }) => kind === "icon" && alpha > 0.5).length;
    };
    assert.deepEqual([icons(four.cue - 0.05), icons(four.cue + 0.4)], [0, 1]);
    for (const kind of ["words", "title"]) assert.deepEqual(errors(`## ${kind}: Ask first\n\nDid the people change, or **the line**?\n`), [], `${kind} needs nothing but what is said`);
    assert.match(errors("## words\n- four minutes\n\nIn four minutes.\n").join(), /"four minutes" is only read, and nothing is drawn for it Fix: .* - ⏱️ four minutes/);
    assert.deepEqual(one("## words\n- ⏱️ four minutes | really\n\nIn four minutes.\n").codes, ["item"]);
    assert.ok(one("## words: Hello\n").codes.includes("empty"));
    const long = "Nobody reads the report, and nobody ever will. ";
    assert.ok(one(`## words\n\n${long.repeat(9)}\n`).codes.includes("len"));
  });
  it("fits in every shape and look", drawing, async () => {
    await looksRight(NEWS);
    await looksRight("## words\n- 🐢 slow\n- 🚀 fast\n- 🎉 party\n\nIt was slow, now fast, and a party. {pause 0.6} Donaudampfschifffahrtsgesellschaftskapitän. {pause 0.6} I do not so if it is to be as he or we do. {pause 0.6} Go!\n");
  });
});
