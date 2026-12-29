import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, it } from "node:test";
import { ROOT, errors, planned } from "./tools.ts";

const scene = (head: string, items: string[], prose: string) => `## title: Start\n\nHere is the point of it all, in one short sentence.\n\n## ${head}\n${items.map((item) => `- ${item}`).join("\n")}\n\n${prose}\n`;
const shown = (...args: Parameters<typeof scene>) => planned(scene(...args)).shown(1);
const codes = (...args: Parameters<typeof scene>) => planned(scene(...args)).codes;

describe("an item appears when the voice speaks of it", () => {
  it("by its label, in any form", () => {
    assert.deepEqual(shown("list: Three", ["🔒 Private", "⚡ Fast", "🌍 Works anywhere"], "Your data stays private. It is faster than before. And it works anywhere, even on a train."), ["Private: private.", "Fast: faster", "Works anywhere: works"]);
  });
  it("by its letter, and not at an article before that", () => {
    assert.deepEqual(shown("list: Letters", ["A", "B"], "There was a server, all alone. Then A came, and later B."), ["A: A", "B: B."]);
    assert.deepEqual(shown("list: Letters", ["A", "B"], "Here is a “smart” lock. A waits for it. B has it."), ["A: A", "B: B"]);
    assert.deepEqual(shown("list: Two", ["Save", "Plan A"], "You save—a dialog opens. TEAM A WINS, with plan A."), ["Save: save—a", "Plan A: plan"]);
    assert.deepEqual(shown("list: Plans", ["Plan A", "Plan B"], "We need a plan. Plan A is a boat. Plan B is a bridge."), ["Plan A: Plan", "Plan B: Plan"]);
    assert.equal(shown("chart: Versions", ["Version A: 21", "Version B: 26"], "This is a good idea. Version B has twenty-six. Version A has twenty-one.")[0], "Version A: Version");
  });
  it("with numbers as words or digits", () => {
    assert.deepEqual(shown("stat: Numbers", ["6 | in ten call again", "2 | days to wait"], "Six in ten customers call again. They wait 2 days."), ["in ten call again: Six", "days to wait: wait"]);
  });
  it("at its own number, not at the one before, however large and however written", () => {
    assert.deepEqual(shown("list: Users", ["30 users", "300 users"], "It began with three users. By spring there were thirty users. Now it is three hundred users."), ["30 users: thirty", "300 users: three"]);
    assert.deepEqual(shown("list: Money", ["$4,200 a month", "1.2 million a year"], "It costs money every month. It is four thousand two hundred dollars a month. That adds up, to 1,200,000 a year."), ["$4,200 a month: four", "1.2 million a year: 1,200,000"]);
    assert.deepEqual(shown("list: Share", ["1.2 million people", "24/7 help"], "There are two million people here. One point two million people of them ask, and get help. And that twenty-four seven."), ["1.2 million people: One", "24/7 help: help."]);
    assert.deepEqual(shown("timeline: Day", ["9:00 Coffee", "13:10 Leave", "14:30 Train"], "At nine there is coffee. Nobody may leave before noon. At 1:10 pm you leave. Do not miss the train at two thirty."), ["Coffee: nine", "Leave: 1:10", "Train: train"]);
    assert.deepEqual(shown("timeline: Day", ["10:30 Review", "14:45 Release"], "At ten thirty we review everything. A quarter to three, or fourteen forty-five, is the release."), ["Review: ten", "Release: quarter"]);
  });
  it("by its name alone, however many numbers stand behind it", () => {
    for (const arrow of [[], ["Lotus 1-2-3, 1983 -> Excel : same numbers"]]) assert.deepEqual(shown("flow: How a mistake stays", ["📊 Lotus 1-2-3, 1983", "📗 Excel", ...arrow], "Lotus, the great spreadsheet of the eighties, took nineteen hundred for a leap year. Excel had to read the same sheets, so it copied the mistake.").slice(0, 2), ["Lotus 1-2-3, 1983: Lotus,", "Excel: Excel"]);
    assert.deepEqual(shown("list: Time", ["47 minutes", "4 minutes"], "Every minute counts. It took forty-seven minutes. Now it takes four."), ["47 minutes: forty-seven", "4 minutes: four."]);
  });
  it("at the word itself, not at one that begins in the same way", () => {
    assert.deepEqual(shown("list: Parts", ["Form", "Port"], "The format is simple, and the portal is open. Fill in the form. Then use the port."), ["Form: form.", "Port: port."]);
    assert.deepEqual(shown("list: Parts", ["Resolver"], "It resolves the name for you."), ["Resolver: resolves"], "but that is better than nothing");
  });
  it("by its detail when the label is not said", () => {
    assert.deepEqual(shown("list: Why", ["📚 Help centre | password questions fell", "⚡ Faster replies | 58% solved with the first answer, up from 41%"], "Both now have articles in the help centre. More tickets are solved with the first answer."), ["Help centre: help", "Faster replies: solved"]);
  });
  it("in the sentence that says it, not where two sentences happen to meet", () => {
    assert.deepEqual(shown("list: Plants", ["Thirsty again", "Never thirsty"], "The fern is thirsty again. And the cactus is never thirsty."), ["Thirsty again: thirsty", "Never thirsty: never"]);
  });
  it("at the word that tells it from its neighbours", () => {
    const prose = "Both chords have a middle note. In major the middle one is a white key. In minor it moves down to a black key.";
    assert.deepEqual(shown("list: Keys", ["Major middle", "Minor middle"], prose), ["Major middle: major", "Minor middle: minor"]);
    assert.deepEqual(shown("chart: Tokens", ["Without the skill: 16000", "With the skill: 3000"], "It took sixteen thousand tokens without the skill. With it, about three thousand."), ["Without the skill: sixteen", "With the skill: three"]);
    assert.deepEqual(shown("list: Who", ["Client A", "Client B"], "Now picture many clients. Say client A, and client B."), ["Client A: client", "Client B: client"]);
  });
  it("by the number that its sentence begins with", () => {
    const items = ["Approve small corrections", "A colleague learns to write articles", "Look at everything again in spring"];
    assert.deepEqual(shown("steps: Plan", items, "First, approve small corrections. Second, train somebody else. Third, check the numbers."), ["Approve small corrections: approve", "A colleague learns to write articles: Second,", "Look at everything again in spring: Third,"]);
    assert.deepEqual(codes("steps: Plan", items, "First, approve small corrections. Second, train somebody else. Third, check the numbers."), []);
  });
  it("in the order of the voice, when a list has another one", () => {
    const [items, prose] = [["⏳ Two days", "🧾 690 tickets"], "Invoices rose to 690 tickets. And solving them takes two days on average."];
    assert.deepEqual(shown("list: Slow", items, prose), ["690 tickets: 690", "Two days: two"]);
    assert.deepEqual(codes("list: Slow", items, prose), []);
    assert.ok(codes("steps: Slow", items, prose).includes("order"), "steps have their own order");
  });
  it("and says once which ones it never speaks of", () => {
    const { problems } = planned(scene("list: What we propose", ["✅ Decide", "👤 Second writer", "📅 January"], "Please decide the first point at this meeting. Everything else can wait for a while."));
    assert.deepEqual(problems.map(({ code }) => code), ["unsaid"]);
    assert.match(problems[0].message, /"Second writer", "January"/);
  });
  it("and names a mark that brings the first of them in, also when that has no words of its own", () => {
    const told = (marks = "") => planned(`## shot: The form\nimage: shots/filled.png\n- box 10,10,50,50\n- circle 90,90,50,50\n\nIt asks for ${marks}two things.\n`, join(ROOT, "examples/form.md"))
      .problems.filter(({ code }) => code === "unsaid").map(({ fix }) => /put (\{.*?\})/.exec(fix)?.[1]);
    assert.deepEqual([told(), told("{10,10,50,50} "), told("{10,10,50,50} {90,90,50,50} ")], [["{10,10,50,50}"], ["{90,90,50,50}"], []]);
    // {Zoom} would move the camera
    assert.deepEqual(planned("## flow: Hm\n- 🙂 Ana\n- 🔍 Zoom\n\nAna is here, and that is all.\n").problems.filter(({ code }) => code === "unsaid").map(({ fix }) => fix), ["speak of it in its words"]);
  });
});

describe("arrows of a flow", () => {
  const flow = ["🖥️ Browser", "⚡ Cache", "🗄️ Database", "Browser -> Cache: asks", "Cache -> Database: only if not", "Cache -> Browser: here you go"];
  it("come when they are spoken of, and never point at nothing", () => {
    const { video } = planned(scene("flow: Path", flow, "Your browser asks the cache. If it is not there, the cache asks the database. Then the cache answers the browser."));
    const items = video.scenes[1].items;
    for (const arrow of items.filter((item) => item.from && item.to)) assert.ok(arrow.from!.cue <= arrow.cue && arrow.to!.cue <= arrow.cue, `${arrow.from!.label} -> ${arrow.to!.label}`);
    const cues = items.filter((item) => item.from).map((item) => item.cue);
    assert.deepEqual(cues, cues.toSorted((a, b) => a - b));
  });
});

describe("an arrow back", () => {
  it("comes with the answer", () => {
    assert.deepEqual(shown("flow: Cache", ["Browser", "Cache", "Browser -> Cache: have it?", "Cache -> Browser: here you go"], "Your browser asks the cache first. Either way, the answer comes back, and next time it is there.").slice(-1), ["here you go: answer"]);
  });
});

describe("a scene in which nobody speaks", () => {
  const silent = (head: string, items: string[], prose = "", captions = "off") => planned(`---\nvoice: none\ncaptions: ${captions}\n---\n${scene(head, items, prose)}`);
  it("shows one thing after the other, each long enough to be read", () => {
    const { video, codes } = silent("list: What you get", ["🏊 A lane to try, free", "🧑‍🏫 The coaches", "🍲 Hot soup"]);
    const { items, start, end } = video.scenes[1];
    const cues = items.map((item) => item.cue - start);
    assert.ok(cues[0] > 0.4 && cues[0] < 1.6, `the first one comes after ${cues[0].toFixed(1)} s`);
    assert.ok(cues[1] - cues[0] > 1.2, `five words have ${(cues[1] - cues[0]).toFixed(1)} s`);
    assert.ok(end - items[2].cue > 1.5, `the last one has ${(end - items[2].cue).toFixed(1)} s`);
    assert.deepEqual(codes, ["silent"]); // which is about the sentence in the first scene
  });
  it("needs no narration, and says so once", () => {
    const { problems } = silent("list: Two", ["🐢 Slow", "🐇 Quick"], "Something that has nothing to do with it.");
    assert.deepEqual(problems.map(({ code, message }) => `${code}: ${message}`), ["silent: voice: none and captions: off, so nobody hears or reads the narration of scene 1, 2"]);
    assert.ok(silent("list: Two", ["🐢 Slow", "🐇 Quick"], "Something that has nothing to do with it.", "on").codes.includes("unsaid"));
  });
  for (const voice of ["voice: none\ncaptions: off", "type: explainer"]) it(`follows its marks and pauses (${voice.split("\n")[0]})`, () => {
    const beat = "## stage: The kitchen\nbg: kitchen\nworld: real\n- 🦝 Raccoon at -10\n- 🍰 Cake at 70\n\n{pause 1} {Raccoon: to Cake} {pause 2} {Cake: hide} {pause 1.5}\n";
    const { video, plan } = planned(`---\n${voice}\n---\n## title: Who?\n\nWho ate it?\n\n${beat}\n## list: What we know\n- 🐾 Paw prints\n\nThere are paw prints. See [the guide](https://example.com).\n`);
    const [, stage, list] = video.scenes;
    const [walks, eaten] = [stage.items[0].acts[0].t, stage.items[1].acts[0].t];
    assert.ok(Math.abs(eaten - walks - 2) < 0.1, `2 s of pause are ${(eaten - walks).toFixed(2)} s`);
    assert.ok(walks > stage.start + 0.6 && stage.end > eaten + 1.2, `${stage.start} ${walks} ${eaten} ${stage.end}`);
    // nothing that nobody says gets into the captions, the transcript or the times of its words
    assert.equal(plan.words.map(({ w }) => w).join(" "), "Who ate it? There are paw prints. See the guide.");
    assert.equal(plan.words[list.links[0].word!].w, "the");
    assert.ok(plan.captions.every(({ words }) => words.length && words.every(({ w }) => w)));
    assert.equal(list.items[0].said, "paw");
  });
});

describe("marks", () => {
  it("time an item that is not named", () => {
    assert.deepEqual(shown("list: Two", ["🐢 Slow", "🐇 Quick"], "One takes {Slow} forever. The other {Quick} takes a blink."), ["Slow: forever.", "Quick: takes"]);
  });
  it("hold the items between them in their place", () => {
    // "Node" is said last of all, but the first command comes first
    const { video } = planned(`## terminal: Unpack it\n\`\`\`\n$ mkdir -p ~/.local/node\n$ tar xzf download.tar.gz\n$ export PATH=~/.local/node/bin\n$ node --version\nv24\n\`\`\`\n\nFirst make a folder of your own. {2} Unpack the archive into it. {3} Put it on your path. And ask Node for its version. {4} It answers.\n`);
    const [scene] = video.scenes;
    const cues = scene.items.map((item) => item.cue);
    assert.deepEqual(cues, cues.toSorted((a, b) => a - b));
    assert.ok(cues[0] - scene.start < 1, `the first command comes ${(cues[0] - scene.start).toFixed(1)} s into the scene`);
    assert.ok(cues.every((cue, i) => !i || cue - cues[i - 1] > 0.8), cues.map((cue) => cue.toFixed(1)).join(" "));
    assert.deepEqual(shown("list: Three", ["Alpha", "Beta", "Gamma"], "Gamma is not ready. {Alpha} This one is. {Gamma} That one is late, and beta was never good."), ["Alpha: This", "Beta: guessed", "Gamma: That"]);
  });
  it("belong into the narration, not into an item", () => {
    assert.match(errors(scene("list: Two", ["{Next} 👤 Next"], "Then the next one."))[0], /^mark: \{Next\} is in a "- " line/);
  });
});
