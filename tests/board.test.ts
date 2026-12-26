// Panels with things in them: what is where, read from the script and from what is drawn.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { lintPicture } from "../narrated-video/scripts/lib/lint.ts";
import { Problems } from "../narrated-video/scripts/lib/problems.ts";
import { drawing, errors, planned, staged } from "./tools.ts";

const PANELS = "- 🧠 Memory | fast\n- 💾 Disk\n- Ana: 500 in Disk\n- Ben: 200 in the Disk\n- 📝 First note in Disk\n";
const near = (a: number | undefined, b: number | undefined, slack = 1) => a !== undefined && b !== undefined && Math.abs(a - b) <= slack;

describe("a board as it is read", () => {
  const items = (source: string, scene = 0) => planned(source).video.scenes[scene].items.map((x) => [x.near?.label ?? "", x.label, x.detail]);

  it("tells panels from things, and names from values", () => {
    assert.deepEqual(items(`## board: A\n${PANELS}\nLook at the disk.`), [["", "Memory", "fast"], ["", "Disk", ""], ["Disk", "Ana", "500"], ["Disk", "Ben", "200"], ["Disk", "First note", ""]]);
    // the name of a panel may begin with "in" itself, and the panels may come last
    assert.deepEqual(items("## board: A\n- Login: Cleo in In review\n- In review\n- Work in progress\n\nLogin is in review."), [["", "In review", ""], ["", "Work in progress", ""], ["In review", "Login", "Cleo"]]);
  });
  it("finds a panel by the first words of its name, if there is only one that begins so", () => {
    const long = "- The invoice of this month | what we pay\n- The invoicing team\n- Disk space\n- Disk speed\n";
    assert.deepEqual(items(`## board: A\n${long}- Servers: 980 in The invoice\n\nLook at the servers.`).at(-1), ["The invoice of this month", "Servers", "980"]);
    assert.deepEqual(errors(`## board: A\n${long}- Logs: 10 in Disk\n- Files: 20 in Disk\n\nLook at the disk.`), ['item: no panel is called "Disk", also in line 7 Fix: use Disk space, or add "- Disk"']);
  });
  it("says what is wrong with a line or a mark", () => {
    const first = (source: string) => errors(source)[0];
    assert.match(first("## board: A\n\nNothing here."), /no panels, and there is no board before it/);
    assert.match(first("## board: A\n- Memory\n- Disk\n- Ana: 500 in Dsk\n\nLook at Ana."), /no panel is called "Dsk" Fix: use Disk/);
    const mark = (text: string) => first(`## board: A\n${PANELS}\n{${text}} Look at the disk.`);
    assert.match(mark("Ana: to Tape"), /no panel is called "Tape" Fix: panels: Memory, Disk/);
    assert.match(mark("Disk: to Memory"), /"Disk" is a panel and stays where it is/);
    assert.match(mark("Ana: off"), /only a panel can go off/);
    assert.match(mark("Ana: paid"), /no action "paid" on a board .*a new value: \{Ana: set "paid"\}/);
    assert.match(mark("Zoe: hide"), /names nothing on this board/);
    assert.match(mark("Ana in Memory: 900"), /there is no "Ana" in Memory at this point Fix: Ana is in Disk$/);
    assert.match(first(`## board: A\n${PANELS}\n{Ana: copy to Memory} Ana is loaded. {Ana in Memory: hide} She goes. {Ana in Memory: to Disk} Nothing is left.`) ?? "", /^$/, "what has gone can still be named there");
    assert.match(first(`## board: A\n- Memory\n- Disk\n\nHere is the disk.\n\n## board: B\n- Log\n- Data: 500 in Memory\n\nLook at the log.`), /"Data" goes into a panel of the board before, and this is a new board Fix: add "- \.\.\."/);
    assert.deepEqual(planned(`## board: A\n${PANELS}- Cleo: 100 in Disk | a new customer\n\n{Ana: copy to Memory} {Ben: copy to Memory} {Cleo: copy to Memory} All three of them are loaded at once.`).codes.filter((code) => code !== "hook"), ["item"]);
  });
  it("keeps a new face, also on a copy and on the next board", () => {
    const { video, problems } = planned(`## board: A\n${PANELS}\n{Ana: swap 😃} Ana is happy. {Ana: copy to Memory} Now she is in memory, too.\n\n## board: B\n- ...\n\nHere is Ana again.`);
    assert.deepEqual(problems.filter(({ level }) => level === "error"), []);
    const [first, second] = video.scenes.map((scene) => scene.items.filter((item) => item.label === "Ana").map((item) => item.icon));
    assert.deepEqual([first.at(-1), second], ["😃", ["😃", "😃"]]);
  });
  it("a later board goes on where the last one ended, with a title in between or not", () => {
    const source = `## board: A\n${PANELS}\n{Ana: copy to Memory} Ana is loaded. {Ana: 400} She pays. {Ben: hide} Ben goes. {First note: to Memory} The note moves.\n\n## title: Later\n\nSome time goes by.\n\n## board: B\n- ...\n- 📒 Log\n- 📝 Second note in Log\n\nHere is the log.\n\n## board: C\n\n{Memory: clear} {Memory: off} And then the power goes.\n\n## board: D\n\nMemory is still dark.`;
    const { video, problems } = planned(source);
    assert.deepEqual(problems.filter(({ level }) => level === "error"), []);
    assert.deepEqual(items(source, 2), [["", "Memory", "fast"], ["", "Disk", ""], ["Disk", "Ana", "500"], ["Memory", "Ana", "400"], ["Memory", "First note", ""], ["", "Log", ""], ["Log", "Second note", ""]]);
    assert.deepEqual(items(source, 4), [["", "Memory", "fast"], ["", "Disk", ""], ["", "Log", ""], ["Disk", "Ana", "500"], ["Log", "Second note", ""]]);
    assert.deepEqual(video.scenes[4].items[0].acts.map(({ verb, t }) => [verb, t]), [["off", -Infinity]]);
  });
});

describe("a board as it is drawn", drawing, async () => {
  const play = drawing.skip ? undefined! : await staged(`## board: One
${PANELS}
Here is the disk, and nothing is in memory yet. {pause 1} {Ana: copy to Memory} Now it is loaded. {pause 1} {Ana: 400} She pays a hundred. {pause 1} {First note: to Memory} The note goes along. {pause 1} {Ana in Disk: hide} The old one is thrown away. {pause 1}

## board: Two
- ...
- 📒 Log

{pause 1} Now there is a log as well. {pause 1} {Memory: clear} {Ben: copy to Memory} All is forgotten, and Ben is loaded. {pause 1}
`);
  const [one, two] = play?.scenes ?? [];
  const at = (word: string, after = 1.2) => play.video.scenes.flatMap((s) => s.items.flatMap((x) => [{ key: x.copy ? `copy ${x.label}` : "", t: x.cue }, ...x.acts.map((act) => ({ key: `${x.label} ${act.verb}`, t: act.t }))])).find(({ key }) => key === word)!.t + after;
  const { where, all } = play ?? {};
  /** In which panel something is: the last one whose name begins further left. */
  const column = (text: string, t: number) => all(text, t).map((d) => ["Memory", "Disk", "Log"].findLast((panel) => where(panel, t) && where(panel, t)!.x - where(panel, t)!.w / 2 - 90 < d.x));

  it("a copy leaves the original where it is, and the name then means the copy", () => {
    assert.deepEqual(column("Ana", one.start + 1.5), ["Disk"]);
    assert.deepEqual(column("Ana", at("copy Ana")).sort(), ["Disk", "Memory"]);
    const t = at("Ana set");
    assert.deepEqual([column("400", t), column("500", t)], [["Memory"], ["Disk"]]);
  });
  it("what moves arrives, and the others close ranks", () => {
    const [before, after] = [where("First note", one.start + 1.5)!, where("First note", at("First note to"))!];
    assert.deepEqual(column("First note", at("First note to")), ["Memory"]);
    assert.ok(after.y < before.y - 40, "it is second in memory, and was third on the disk");
    const top = where("Ana", one.start + 1.5)!.y;
    assert.ok(where("Ben", one.start + 1.5)!.y > top + 40);
    assert.ok(near(where("Ben", at("Ana hide"))!.y, top), "Ben moves up when Ana is gone");
  });
  it("the next board starts exactly as the last one ended", () => {
    for (const text of ["Memory", "Disk", "Ana", "400", "Ben", "First note"]) {
      const [last, first] = [where(text, one.end - 0.02)!, where(text, two.start + 0.001)!];
      assert.ok(near(last.x, first.x, 2) && near(last.y, first.y, 2) && near(last.size, first.size, 1), `${text}: ${last.x},${last.y} and then ${first.x},${first.y}`);
    }
    assert.ok(where("Log", two.start + 2) && !where("Log", two.start + 0.1), "the new panel comes in afterwards");
  });
  it("a changed page is written over the old one, in its place", async () => {
    const { scenes, all, where } = await staged(`## board: One\n${PANELS}\n{Ana: copy to Memory} Loaded. {pause 1} {Ana: 400} Changed. {pause 1} {Ana: copy to Disk} And written back to where it was. {pause 1.5}\n\n## board: Two\n\nIt stays. {First note: copy to Memory} {First note in Disk: copy to Memory} Two notes are two notes. {pause 1.5}`);
    const end = scenes[0].end - 0.05;
    assert.deepEqual([all("Ana", end).length, all("400", end).length, all("500", end).length], [2, 2, 0]);
    assert.ok(near(all("Ana", end).at(-1)!.y, where("Ana", 0.85)!.y), "it lies where the old one lay");
    assert.equal(all("Ana", 0.85).length, 1, "nothing moves before the board has been seen");
    assert.ok(all("500", scenes[0].items.at(-1)!.cue + 0.4).length, "the old one is there until the new one covers it");
    assert.deepEqual([all("Ana", scenes[1].start + 0.5).length, all("First note", scenes[1].end - 0.05).length], [2, 3]);
  });
  it("panels stand in lines when that makes the letters larger", async () => {
    const names = ["Inbox", "Triage", "Work", "Review", "Live"];
    const source = (n: number) => `## board: Tickets\n${names.slice(0, n).map((name) => `- ${name}\n`).join("")}- Login fails: high in Inbox\n- Page 1: low in Inbox\n\n{Login fails: to Triage} The login goes on. {pause 1.5}`;
    for (const [size, n, across] of [["1080p", 5, 3], ["vertical", 5, 2], ["portrait", 4, 2], ["1080p", 2, 2], ["vertical", 2, 1]] as const) {
      const { where, scenes, codes } = await staged(source(n), size);
      const [first, ...others] = names.slice(0, n).map((name) => where(name, scenes[0].end - 0.1)!);
      assert.equal(others.filter(({ y }) => near(y, first.y)).length + 1, across, `${n} panels, ${size}`);
      // and "Page 1" is not broken in two
      for (const text of ["Login fails", "Page 1"]) assert.ok(where(text, scenes[0].end - 0.1)!.size >= 30, `${text}, ${size}: ${where(text, scenes[0].end - 0.1)!.size}`);
      assert.deepEqual(codes, []);
    }
  });
  it("too much for one board is drawn as well as it goes, and the lints say so", async () => {
    const { composer, codes } = await staged(`## board: All\n${[1, 2, 3, 4, 5, 6, 7].map((n) => `- Panel ${n} | of seven\n- One: 1 in Panel ${n}\n- Two: 2 in Panel ${n}\n`).join("")}\nThere is too much here.`, "vertical");
    const problems = new Problems();
    lintPicture(composer, problems);
    assert.deepEqual([codes.includes("dense"), problems.list.some(({ code }) => /^(outside|small|overlap)$/.test(code))], [true, true], JSON.stringify([codes, problems.list]));
  });
  it("marks at the same word happen in the order in which they are written", () => {
    const t = at("copy Ben");
    assert.deepEqual(column("Ben", t).sort(), ["Disk", "Memory"]);
    assert.equal(where("400", t), undefined);
    assert.equal(where("First note", t), undefined);
  });
});
