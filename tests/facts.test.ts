// The numbers of a script, looked up in the file that they come from.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { factsOf, lookUp, numbersIn } from "../narrated-video/scripts/lib/facts.ts";
import { Problems } from "../narrated-video/scripts/lib/problems.ts";
import { parse } from "../narrated-video/scripts/lib/script.ts";
import { drawing, commands, planned, temporary } from "./tools.ts";

describe("a number", () => {
  const read = (text: string) => numbersIn(text).map(({ values, times }) => values.at(-1) ?? times[0]);
  it("is found in digits and in words", () => {
    assert.deepEqual(read("4,180 tickets, 17 percent, $1.2 million, 9.4k users"), [4180, 17, 1.2e6, 9400]);
    assert.deepEqual(read("sixteen thousand tokens, three hundred and twenty people, twenty-three days, in nineteen eighty-four"), [16000, 320, 23, 1984]);
    assert.deepEqual(read("at 13:10, or 1:10 pm, or 1 p.m."), [790, 790, 780]);
    assert.deepEqual(numbersIn("at nine fifteen, at 9:15, not nine hundred and fifteen").map(({ times }) => times), [[555, 1275], [555, 1275], []]);
  });
  it("is found in the ways people tell the time", () => {
    assert.deepEqual(numbersIn("noon, half past nine, a quarter to ten, quarter past 2").map(({ times }) => times[0]), [720, 570, 585, 135]);
    assert.deepEqual(read("from a quarter to 10 percent, and to half a million"), [10, 1e6], "these are no times");
  });
  it("is not what belongs to a name", () => assert.deepEqual(read("2FA over IPv6, version v1.2.3, MP4, 5GB, someone, often"), []));
});

describe("the facts of a script", () => {
  const facts = `Friday, 8 January\n10:00-11:30  Interview\n13:30-14:00  Dentist! leave by 13:10\nWe had 4,180 tickets, a drop of 16.8 percent. It costs 1.2 million.\n`;
  const ask = (script: string, from = facts) => {
    const dir = temporary();
    writeFileSync(join(dir, "facts.txt"), from);
    const source = `---\nfacts: facts.txt\n---\n${script}`;
    const problems = new Problems();
    const video = parse(join(dir, "a.md"), source, problems);
    assert.deepEqual(problems.errors, []);
    return lookUp(video, source);
  };
  it("may be rounded, or follow from a span of time", () => {
    assert.equal(ask("## timeline: Friday, the 8th\n- 10:00 Interview | 90 min\n- 13:30 Dentist | leave at 1:10 pm\n\nThe interview takes an hour and a half. Then the dentist, for 30 minutes."), "");
    assert.equal(ask("## title: Friday\n\nIt ends at eleven thirty. The dentist is at one thirty, so leave at 1:10."), "");
    assert.equal(ask("## title: Friday\n\nIt ends at eleven twenty."), "N facts: not in facts.txt: eleven twenty (line 6). Worked out, or made up?");
    assert.equal(ask("## stat: Tickets\n- 4,200 | tickets, down 17%\n\nAbout four thousand two hundred tickets came in, seventeen percent less, for 1.2 million euros."), "");
    assert.equal(ask("## title: Tickets\n\nIt costs one point two million, and sixteen point eight percent less."), "");
  });
  it("are not rounded so far that they say something else", () => {
    const more = "24 percent of 140 people, 1,449 in all, and 96 of them twice. That took 1.96 million steps.";
    assert.equal(ask("## title: Numbers\n\nThat is 20 percent of 100 people, and 1,000 in all.", more), "N facts: not in facts.txt: 20 (line 6), 1,000 (line 6). Worked out, or made up?");
    assert.equal(ask("## title: Numbers\n\nAbout 100 of 1,450 came twice, with 2 million steps.", more), "");
  });
  it("are found however the source writes them", () => {
    const more = "It took 90min. 4.180 people, or 12 500 in all, a share of 0.17. Doors open at 10h30.";
    assert.equal(ask("## stat: All\n- 12,500 | people in all\n\nIt took 90 minutes. Of 4,180 people, 17 percent were early, at 10:30. In all it was 12,500.", more), "");
    assert.match(ask("## stat: All\n- 12,600 | people in all\n\nThat is 12,600, at 10:45.", more), /not in facts\.txt: 12,600 \(line 5, 7\), 10:45 \(line 7\)\./);
  });
  it("are missed where they are not in the file, with the line", () => {
    const told = ask("## list: Go\n- Leave at 16:15\n- Two tasks\n\nLeave at 16:15, and take two of the three bags. That is 45 percent, or eighty people.");
    assert.equal(told, "N facts: not in facts.txt: 16:15 (line 5, 8), 45 (line 8), eighty (line 8). Worked out, or made up?");
  });
  it("are not the places on a stage, the lines of code, an address or a pause", () => {
    assert.equal(ask("## stage: Out\n- 🙂 Sam at 25\n- 🚪 Door at 75,40 size 1.5\n\n{Sam: to 61} Sam goes out. {pause 0.7} [Here](https://example.com/99) it is.\n\n## code: Loop\n```ts\nfor (let i = 0; i < 77; i++) go(i);\n```\n- 1 | all of them\n\nIt goes on."), "");
  });
  it("come from text files that are there", () => {
    const dir = temporary();
    writeFileSync(join(dir, "a.pdf"), "%PDF-1.7 ...");
    writeFileSync(join(dir, "a.txt"), "12");
    assert.match(factsOf("a.txt, b.txt", dir).wrong, /no file b\.txt/);
    assert.match(factsOf("a.txt, a.pdf", dir).wrong, /a\.pdf is not plain text/);
    assert.deepEqual([factsOf("a.txt", dir).wrong, factsOf("", dir).wrong], ["", ""]);
  });
  it("may lie beside the script without being named", () => {
    const dir = temporary();
    const ask = (script: string) => {
      const problems = new Problems();
      const video = parse(join(dir, "a.md"), script, problems);
      assert.deepEqual(problems.errors, []);
      return lookUp(video, script);
    };
    const story = "## title: Tickets\n\nWe had 4,180 tickets, 17 percent less than before. The interview is at 10:00, the dentist at half past nine, or 9:35.\n";
    assert.equal(ask(story), "", "there is nothing yet");
    writeFileSync(join(dir, "notes.txt"), facts);
    writeFileSync(join(dir, "other.txt"), "12 of 4,180");
    // the draft of another video has the same numbers, and is no source
    writeFileSync(join(dir, "old.md"), `${story}\nAnd 9:35.`);
    assert.equal(ask(story), "N facts: not in notes.txt, which has the others: 9:35 (line 3). Worked out, or made up?");
    // a long text has every number, and is about something else
    writeFileSync(join(dir, "notes.txt"), `Our trains and their stations. ${Array.from({ length: 5000 }, (_, i) => i).join(" ")}`);
    assert.equal(ask(`${story}\nIt was 7,777 last week.`), "");
    writeFileSync(join(dir, "notes.txt"), facts);
    // a text that has little to do with it is left alone
    assert.equal(ask("## title: Else\n\nThere are 77 trains, 88 buses and 4,180 bicycles, at 23:23.\n"), "");
    assert.equal(ask("## title: Else\n\nThere are 4,180 bicycles.\n"), "");
  });
  it("are looked up by nv check", drawing, () => {
    const { nv } = commands({ "facts.txt": facts, "a.md": "---\nfacts: facts.txt\n---\n## title: 4,180 tickets\n\nThat is 5 percent less than last time.\n" });
    assert.match(nv("check", "a.md").out, /^N facts: not in facts\.txt: 5 \(line 6\)\. Worked out, or made up\?$/m);
  });
});

describe("a scene in which nobody speaks", () => {
  const scenes = "## title: Why?\n\nHere is what comes today.\n\n## timeline: The day\n- 9:00 Standup | 15 minutes\n- 10:00 Interview | bring the notes\n- 13:30 Dentist | leave early\n- 15:00 Numbers | in the other room\nhold: 2\n\n## title: Go\n\nThat is all.\n";
  it("is reported, and lasts long enough to be read all the same", () => {
    const { video, codes, problems } = planned(scenes);
    assert.deepEqual(codes, ["mute"], problems.map(({ message }) => message).join("; "));
    assert.ok(video.scenes[1].end - video.scenes[1].start > 5);
  });
  it("is as it should be in a video without a voice, and when it has nothing to explain", () => {
    assert.ok(!planned(`---\nvoice: none\n---\n${scenes}`).codes.includes("mute"));
    assert.ok(!planned("## title: Why?\n\nHere it comes.\n\n## title: Part two\n\n## title: Go\n\nThat is all.\n").codes.includes("mute"));
  });
});
