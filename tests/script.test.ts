import assert from "node:assert/strict";
import { readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { KINDS } from "../narrated-video/scripts/lib/kinds.ts";
import { lintStory } from "../narrated-video/scripts/lib/lint.ts";
import { Problems } from "../narrated-video/scripts/lib/problems.ts";
import { parse } from "../narrated-video/scripts/lib/script.ts";
import { commands, errors, planned, ready, temporary } from "./tools.ts";

const say = "Something worth hearing is said here, in a sentence of its own.";

describe("a mistake in a script gets an answer that helps", () => {
  const cases: [what: string, source: string, answer: RegExp][] = [
    ["a kind that does not exist", `## flows: A\n- One\n\n${say}`, /flows.*flow|flow/],
    ["a type that does not exist", `---\ntype: explain\n---\n## title: A\n\n${say}`, /explain/],
    ["an arrow to nothing", `## flow: A\n- Browser\n- Browser -> Cash: asks\n\n${say}`, /Cash/],
    ["an unknown annotation", `## shot: A\nimage: a.png\n- wiggle "Save"\n\n${say}`, /wiggle.*box/s],
    ["a mark for nobody", `## list: A\n- One\n\n{Two: show} ${say}`, /Two/],
    ["a cell too many", `## compare: A\n- Price | 4 euros | 9 euros | 12 euros\n\n${say}`, /too many.*40 minutes \| 4 minutes/s],
    ["a comment where a map has no place for one", `## map: A\n- Cook = CPU | does the work\nlimit: none\n\n${say}`, /too many/],
    ["a list in a title", `## title: A\n- One\n\n${say}`, /a list item in a title scene: "One" Fix: .*## list/],
    ["a list under a terminal", `## terminal: A\n\`\`\`\n$ ls\na.txt\n\`\`\`\n- 2 | A file\n\n${say}`, /a list item in a terminal scene: .* Fix: .*## code, with - 2 \| /],
    ["a row without cells", `## table: A\n- Setup\n\n${say}`, /no "\|" between the cells .* Fix: write it like: - Setup \| none/],
    ["no scene at all", "just some text", /##/],
  ];
  for (const [what, source, answer] of cases) it(what, () => {
    const found = errors(source);
    assert.ok(found.length, "nothing was found");
    assert.match(found.join("\n"), answer);
  });
  it("whatever the kind of the scene is, and with lines that can be read", () => {
    for (const [kind, { example, instead = "" }] of Object.entries(KINDS)) {
      assert.ok(instead || /^- /m.test(example), kind);
      // the first row of a table names its columns
      const [, line] = /^write it like: (- [^.]*)/.exec(instead) ?? [];
      if (line) assert.deepEqual(errors(`## ${kind}: A\n${line}\n${line}\n\n${say}`).filter((x) => x.startsWith("item")), [], kind);
    }
  });
  it("and all of them at once", () => assert.ok(errors(`---\ntype: nope\n---\n## flows: A\n\n${say}\n\n## list: B\n- {x} One\n\n${say}`).length >= 3));
});

describe("options", () => {
  const flow = (after: string) => planned(`## steps: Three moves\n- Download it\n- Unpack it\n\nDownload it first. Then unpack it.\n${after}\n`);
  const words = (after: string) => flow(after).video.scenes[0].prose.join(" ");
  it("also count after the narration, and are never read aloud", () => {
    for (const after of ["link: https://example.com/get | Downloads", "\nlink: https://example.com/get | Downloads", "hold: 2\nlink: https://example.com/get | Downloads"]) {
      assert.equal(words(after), "Download it first. Then unpack it.");
      assert.equal(flow(after).video.scenes[0].links[0].url, "https://example.com/get");
    }
    assert.equal(flow("hold: 2").video.scenes[0].opts.hold, "2");
  });
  it("are speech in the middle of a sentence, and with a capital letter", () => {
    assert.match(words("That was easy, and the\nicon: it is new."), /and the icon: it is new\.$/);
    assert.match(words("Remember: do it twice."), /Remember: do it twice\.$/);
  });
});

describe("the command line", () => {
  it("has the last word, and lines keep their numbers", () => {
    const source = `---\ntitle: A\nsize: 1080p\n---\n## list: A\n- One\n\n{Two: show} ${say}`;
    const found = (given: { size?: string; fps?: string }) => {
      const problems = new Problems();
      const { width, settings } = parse("a.md", source, problems, given);
      return [width, settings.fps, ...problems.errors.map(({ line }) => line)];
    };
    assert.deepEqual([found({}), found({ size: "720p", fps: "24" })], [[1920, 30, 8], [1280, 24, 8]]);
  });
});

describe("comments", () => {
  it("are never heard or seen, wherever they stand", () => {
    const { video, problems } = planned("## list: Two <!-- or three? --> things\n<!-- ask Ana\n- Not this\n-->\n- One <!-- first --> thing\n- Another\n\nHere is one <!-- pause? --> thing. And <!-- this goes\non for a while --> another.\n<!-- done -->\nThat is all.\n");
    const [{ title, items, prose }] = video.scenes;
    assert.deepEqual([title, items.map(({ label }) => label), prose], ["Two things", ["One thing", "Another"], ["Here is one thing. And another. That is all."]]);
    assert.deepEqual(problems.map(({ code }) => code), []);
  });
  it("need an end, so that a word about them does not swallow the rest", () => {
    const { video } = planned("## title: HTML\n\nA comment begins with <!-- and that is it.\n\n## title: More\n\nHere is more.\n");
    assert.deepEqual(video.scenes.map(({ title }) => title), ["HTML", "More"]);
  });
  it("in code are code", () => {
    assert.deepEqual(planned("## code: HTML\n```html\n<!-- menu -->\n<nav></nav>\n```\n- 2 | here\n\nHere it is.\n").video.scenes[0].code.lines, ["<!-- menu -->", "<nav></nav>"]);
  });
});

describe("a terminal", () => {
  const commands = (text: string) => planned(`## terminal: Build\n\`\`\`\n${text}\n\`\`\`\n\nWe build it, and then we look.\n`).video.scenes[0].items.map(({ label, lines }) => [label, lines]);
  it("types what comes after a prompt, and not what npm prints", () => {
    assert.deepEqual(commands("$ npm run build\n> app@1.0.0 build\n> vite build\ndone\n$ ls"), [["npm run build", [1, 4]], ["ls", [5, 5]]]);
    assert.deepEqual(commands("> dir\nfile.txt\n> cd .."), [["dir", [1, 2]], ["cd ..", [3, 3]]]);
  });
});

describe("a line of code", () => {
  const shown = (text: string, kind = "code") => planned(`## ${kind}: Look\n\`\`\`text\n${text}\n\`\`\`\n\nWe look at it, and it stays there for a while.\n`).video.scenes[0];
  it("loses the spaces at its end, which nobody sees and which would make all letters smaller", () => {
    assert.deepEqual(shown(`notes.txt${" ".repeat(70)}\n\nplan.md\t`).code.lines, ["notes.txt", "", "plan.md"]);
    assert.equal(shown("$ ls   \nnotes.txt", "terminal").items[0].label, "ls", "the cursor waits right behind a command");
  });
  it("goes in by two letters for each tab, in the script and in a file", () => {
    const folder = temporary();
    const go = "func main() {\n\tfor {\n\t\tfmt.Println(1)\n\t}\n}";
    writeFileSync(join(folder, "main.go"), `${go}\n`);
    const lines = ["func main() {", "  for {", "    fmt.Println(1)", "  }", "}"];
    assert.deepEqual(shown(go).code.lines, lines);
    assert.deepEqual(planned("## code: Look\nfile: main.go\n\nWe look at it, and it stays there for a while.\n", join(folder, "a.md")).video.scenes[0].code.lines, lines);
  });
  it("has its columns where a terminal has them", () => assert.deepEqual(shown("4.0K\tnotes.txt\n12K\tplan.md\n\t1\t2").code.lines, ["4.0K    notes.txt", "12K     plan.md", "  1     2"]));
});

describe("a prompt", () => {
  const typed = (text: string) => planned(`## terminal: Look\n\`\`\`\n${text}\n\`\`\`\n\nWe type it, and then we look at it.\n`).video.scenes[0].items.map(({ prompt, label, lines }) => [prompt, label, lines]);
  it("can be the one of a database, of Windows or of Python", () => {
    assert.deepEqual(typed("hospital=# BEGIN;\nhospital=*# COMMIT;\nERROR:  could not do it\nHINT:  Try again."), [["hospital=#", "BEGIN;", [1, 1]], ["hospital=*#", "COMMIT;", [2, 4]]]);
    assert.deepEqual(typed("mysql> SELECT 1;\n1 -> 100% done"), [["mysql>", "SELECT 1;", [1, 2]]]);
    assert.deepEqual(typed("PS C:\\Users> dir\nfile.txt"), [["PS C:\\Users>", "dir", [1, 2]]]);
    assert.deepEqual(typed("ana@box:~/app$ ls\na.txt\nana@box:~/app$ cat a.txt"), [["ana@box:~/app$", "ls", [1, 2]], ["ana@box:~/app$", "cat a.txt", [3, 3]]]);
    assert.deepEqual(typed(">>> def f():\n...   return 1\n>>> f()\n1"), [[">>>", "def f():", [1, 1]], ["...", "return 1", [2, 2]], [">>>", "f()", [3, 4]]]);
  });
  it("waits when nothing stands behind it, with or without a space", () => {
    for (const space of ["", " "]) {
      assert.deepEqual(typed(`$ ls\na.txt\n$${space}`), [["$", "ls", [1, 2]], ["$", "", [3, 3]]]);
      assert.deepEqual(typed(`mysql> SELECT 1;\n1\nmysql>${space}`), [["mysql>", "SELECT 1;", [1, 2]], ["mysql>", "", [3, 3]]]);
      assert.deepEqual(typed(`>>> def f():\n...   return 1\n...${space}\n>>> f()`), [[">>>", "def f():", [1, 1]], ["...", "return 1", [2, 2]], ["...", "", [3, 3]], [">>>", "f()", [4, 4]]]);
      assert.deepEqual(typed(`$${space}`), [["$", "", [1, 1]]]);
    }
    assert.match(errors("## terminal: Look\n```\nC#\nJava\n```\n\nWe type it, and then we look at it.\n").join(), /no command in the block/);
  });
});

describe("a check", () => {
  it("leaves nothing beside the script but the folder .nv", { skip: !ready }, () => {
    const { nv, folder } = commands({ "a.md": "## title: Nguyen\n\nHere comes Nguyen, from Hlqxth.\n" });
    nv("check", "a.md");
    assert.deepEqual(readdirSync(folder).sort(), [".nv", "a.md"]);
  });
});

describe("a link", () => {
  it("at the top of the script belongs to the end of the film", () => {
    const { video, problems } = planned("---\ntitle: A film\nlink: https://example.com/a | The study\nlink: https://example.com/b\n---\n## title: One\n\nHere is one.\n\n## title: Two\n\nHere is two.\n");
    assert.deepEqual(problems.filter(({ level }) => level === "error"), []);
    assert.deepEqual(video.scenes.map(({ links }) => links.map(({ label }) => label)), [[], ["The study", "example.com/b"]]);
  });
  it("may have brackets in its address", () => {
    const { marks, scenes } = planned("## title: Cache\nlink: https://en.wikipedia.org/wiki/Cache_(computing) | Cache\n\nThis is a [cache](https://en.wikipedia.org/wiki/Cache_(computing)), and [another](https://example.com/a).\n").video;
    assert.equal(scenes[0].prose[0].replace(/\{[^}]*\}/g, ""), "This is a cache, and another.");
    assert.deepEqual(marks.map(({ arg }) => arg), ["https://en.wikipedia.org/wiki/Cache_(computing) cache", "https://example.com/a another"]);
    assert.equal(scenes[0].links[0].url, "https://en.wikipedia.org/wiki/Cache_(computing)");
  });
});

describe("an address in the narration", () => {
  const said = (text: string) => {
    const { marks, scenes } = planned(`## title: Links\n\n${text}\n`).video;
    return [scenes[0].prose[0].replace(/\{[^}]*\}/g, "").replace(/ {2,}/g, " "), ...marks.filter(({ verb }) => verb === "link").map(({ arg }) => arg)];
  };
  it("may be written in every way that Markdown knows", () => {
    assert.deepEqual(said('A [token](https://example.com/a "How to (safely) lock") and [one](<https://example.com/b>).'), ["A token and one.", "https://example.com/a How to (safely) lock", "https://example.com/b one"]);
  });
  it("on its own is shown short, and is a link", () => {
    assert.deepEqual(said("See https://www.example.com/guide, or <https://example.org/>. Or https://en.wikipedia.org/wiki/Lock_(tool)!"), ["See example.com/guide, or example.org. Or en.wikipedia.org/wiki/Lock_(tool)!", "https://www.example.com/guide example.com/guide", "https://example.org/ example.org", "https://en.wikipedia.org/wiki/Lock_(tool) en.wikipedia.org/wiki/Lock_(tool)"]);
  });
});

describe("a row", () => {
  it("has two sides, and a name if three cells are given", () => {
    const { video, problems } = planned("## compare: Which one?\nleft: Bus\nright: Tram\nwin: right\n- Time | 40 minutes | 4 minutes\n- 🎫 2 euros | 3 euros\n\nLook at the time first. The tram costs three euros, though.\n");
    assert.deepEqual(problems, []);
    const [time, price] = video.scenes[0].items;
    assert.deepEqual([time.label, time.left?.label, time.right?.label], ["Time", "40 minutes", "4 minutes"]);
    assert.deepEqual([price.icon, price.label, price.left, price.right?.label], ["🎫", "2 euros", undefined, "3 euros"]);
    assert.deepEqual([time.said, price.said], ["time", "three"]);
  });
});

describe("numbers", () => {
  const written = (kind: string, item: string) => planned(`## ${kind}: Numbers\nsource: example data\n- ${item}\n\nThis is the number.\n`).video.scenes[0].items[0].written;
  it("get separators when they are long, and years do not", () => {
    assert.equal(written("chart", "Tokens: 16400"), "16,400");
    assert.equal(written("chart", "Time: 3200 ms"), "3,200 ms");
    assert.equal(written("chart", "Share: 0.12345"), "0.12345");
    assert.equal(written("chart", "Price: 1,250,000"), "1,250,000");
    assert.equal(written("stat", "1250000 | plays"), "1,250,000");
    assert.equal(written("stat", "2024 | the year it began"), "2024");
  });
});

describe("steps that bring numbers of their own", () => {
  const labels = (kind: string, ...items: string[]) => planned(`## ${kind}: A\n${items.map((item) => `- ${item}`).join("\n")}\n\nFirst this, then that, and nothing more.\n`).video.scenes[0].items.map(({ icon, label }) => `${icon}${label}`);
  it("lose them, because the picture counts too", () => {
    assert.deepEqual(labels("steps", "1 📤 Send it", "2. Wait", "3) 🔁 Again"), ["📤Send it", "Wait", "🔁Again"]);
    assert.deepEqual(labels("recap", "1 📤 Send it", "2 🔁 Again"), ["📤Send it", "🔁Again"]);
  });
  it("keep numbers that mean something else", () => {
    assert.deepEqual(labels("steps", "2 eggs", "1 cup of milk"), ["2 eggs", "1 cup of milk"]);
    assert.deepEqual(labels("list", "1 cup of milk", "2 eggs"), ["1 cup of milk", "2 eggs"]);
  });
});

describe("times", () => {
  const source = `---\ntitle: T\n---\n## title: One\n\n${say}\n\n## list: Two\n- First thing\n- Second thing\nhold: 2\n\nThe first thing comes. And then the second thing comes too.\n\n## stat: Three\n- 5 | of them\n\nThere are five of them, all in all.`;
  const { video, plan } = planned(source);
  it("follow each other without a gap, on whole frames", () => {
    const { scenes, settings: { fps } } = video;
    scenes.forEach((scene, i) => {
      assert.ok(Math.abs(scene.start * fps - Math.round(scene.start * fps)) < 1e-6, `scene ${i + 1} starts at ${scene.start}`);
      if (i) assert.ok(Math.abs(scene.start - scenes[i - 1].end) < 1e-6);
      assert.ok(scene.spoken[0] >= scene.start - 0.01 && scene.spoken[1] <= scene.end + 0.01, "the voice stays inside its scene");
    });
    assert.equal(scenes.at(-1)!.end, plan.duration);
  });
  it("leave a scene on screen for as long as it asks", () => {
    const [, two] = video.scenes;
    assert.ok(two.end - two.spoken[1] >= 2);
  });
  it("show nothing before its scene, and nothing too late to be read", () => {
    for (const scene of video.scenes) for (const item of scene.items) assert.ok(item.cue >= scene.start - 0.2 && item.cue < scene.end - 0.8, item.label);
  });
  it("cover every spoken word with a caption, in order", () => {
    assert.deepEqual(plan.captions.flatMap((caption) => caption.words.map((word) => word.w)), plan.words.map((word) => word.w));
    for (const caption of plan.captions) assert.ok(caption.end > caption.start);
  });
});

describe("a pause that the script asks for", () => {
  it("is not slow speech", () => {
    const codes = (pause: string) => planned(`## list: Which is the largest?\n- 🔴 Mars\n- 🟠 Jupiter\n- 🔵 Neptune\n\nWhich planet is the largest? Mars, Jupiter or Neptune? ${pause} It is Jupiter, of course, and by far.\n`).codes.filter((code) => /pace|still/.test(code));
    assert.deepEqual(codes("{sound: ticks} {pause 5}"), codes(""));
  });
});

describe("the real voice", () => {
  it("may take a little longer than expected without a new warning", () => {
    const { video, plan, codes } = planned(`---\nmotion: lively\n---\n## title: One\n\nA short beginning.\n\n## list: Two\n- Something\n\nSomething ${"is said here for a while ".repeat(5)}and that is all.\n`);
    assert.ok(codes.includes("still"));
    const [scene] = video.scenes.slice(1);
    const quiet = scene.end - scene.items[0].cue;
    assert.ok(quiet > 10 && quiet < 11.1, `${quiet}`);
    const problems = new Problems();
    lintStory(video, plan, problems, 1.12);
    assert.deepEqual(problems.list.filter(({ code }) => code === "still"), []);
  });
});

describe("a caption", () => {
  it("does not end in the middle of a name", () => {
    const lines = (text: string) => planned(`## title: One\n\n${text}\n`).plan.captions.map(({ words }) => words.map(({ w }) => w).join(" "));
    for (const [text, name] of [["A huge Saturn V rocket lifted off from Cape Kennedy, carrying three astronauts.", "Cape Kennedy,"], ["Neil Armstrong, Michael Collins and Buzz Aldrin flew to the moon and back.", "Michael Collins"], ["Their little capsule splashed down on the morning of July 24, far out in the ocean.", "July 24,"]]) {
      const found = lines(text);
      assert.ok(found.length > 1 && found.some((line) => line.includes(name)), found.join(" | "));
    }
  });
});

describe("the story", () => {
  const codes = (source: string) => planned(source).codes;
  it("does not stand still, and the warning says which words have nothing to look at", () => {
    const { problems } = planned(`## list: Two things\n- Apples\n- Pears\n\nThere are apples. And pears. ${"But then somebody talks and talks about other fruit. ".repeat(5)}Is that all?\n`);
    assert.match(problems.map(({ message }) => message).join("\n"), /nothing changes .* while the voice says "[^"]* \.\.\. [^"]*Is that all\?"/);
  });
  const story = (cast: string, map: string, more = "limit: a door has one lock") => `---\ntype: explainer\nmetaphor: a front door\n---\n## title: Is one key enough?\n\n${say}\n\n## stage: The door\n${cast}\n\nThe guard looks at the key, and the door stays shut for everybody without a badge.\n\n## map: For real\n${map}\n${more}\n\nThe guard is the server. The badge is a code. But a door has one lock only, and a server has many.`;
  it("may open with a question, not with a greeting", () => {
    assert.ok(!codes(`## title: Why?\n\n${say}`).includes("hook"));
    assert.ok(codes("## title: Hi\n\nHello and welcome to this video about something.").includes("hook"));
  });
  it("does not begin with a card that stands still while the voice goes on", () => {
    const opening = (text: string) => planned(`## title: Why?\n\n${text}\n\n## stage: Here\nbg: room\n- 🙂 Sam at 20\n\nThis is Sam.\n\n## title: So\n\nThat is why.\n`).problems.find(({ code }) => code === "hook");
    assert.equal(opening("Why does it work at all?"), undefined);
    assert.match(opening(`Why does it work at all? ${"Nobody knows, and nobody asks. ".repeat(3)}`)!.fix, /one short sentence.*scene 2.*title of the stage/);
  });
  it("names the first item before eyes wander", () => {
    const list = (first: string) => codes(`## list: Fruit\n- 🍎 Apples\n- 🍐 Pears\n\n${first} There are apples. And pears.\n`).includes("empty");
    assert.deepEqual([list(""), list("Let me tell you what I bought at the market this morning before it rained.")], [false, true]);
  });
  it("puts what people carry into a hand", () => {
    const key = (at: string, icon = "🔑", bg = "room") => planned(`## stage: The door\nbg: ${bg}\nworld: real\n- 🙂 Sam at 20\n- ${icon} Key ${at}\n\nSam has a key.\n`).problems.find(({ code }) => code === "float");
    assert.match(key("at 30,30")!.fix, /- 🔑 Key on Sam/);
    assert.match(key("at 30,30", ":art/key:")!.fix, /- :art\/key: Key on Sam/);
    // among the stars, things float
    assert.deepEqual([key("on Sam"), key("at 60"), key("at 30,30", ":art/key:", ":art/nebula:")], [undefined, undefined, undefined]);
  });
  it("says aloud where the comparison ends", () => {
    const silent = story("- 💂 Guard at 30\n- 📛 Badge at 60", "- 💂 Guard = 🖥️ Server\n- 📛 Badge = 🔢 Code").replace(/ But a door has one lock.*$/, "");
    assert.match(planned(silent).problems.filter(({ code }) => code === "ground").map(({ message }) => message).join(), /the voice never says where the metaphor stops/);
  });
  it("does not call the real parts a metaphor, and has its map the right way round", () => {
    const mail = (front: string, map: string) => planned(`---\ntype: explainer\n${front}---\n## flow: The queue\n- 📦 Queue\n- 👷 Worker\n- Queue -> Worker: hands out a job\n\nThe queue hands a job to the worker.\n\n## stage: At work\nbg: room\n- 👷 Worker at 20\n- 📦 Queue box at 75\n\nThe worker goes to the queue box.\n\n${map}`).problems.filter(({ code }) => code === "ground").map(({ message, fix }) => `${message}. ${fix}`);
    const map = (lines: string) => `## map: Who is who\n${lines}\nlimit: a clerk can think\n\nThe clerk is the worker, and the tray is the queue. But a clerk can think.\n`;
    const [bare] = mail("metaphor: a post office\n", "");
    assert.match(bare, /"Worker" and "Queue box" are real parts.*world: real.*delete "metaphor:"/);
    assert.match(mail("metaphor: a post office\n", map("- 👷 Worker = 🛎️ Clerk\n- 📦 Queue = 🗃️ Tray"))[0], /wrong way round: "Worker" and "Queue"/);
    assert.match(mail("metaphor: a post office\n", map("- 🛎️ Clerk = 👷 Worker\n- 🗃️ Tray = 📦 Queue")).join(), /"Clerk", "Tray" are explained but never seen/);
    assert.deepEqual(mail("approach: straightforward\n", ""), []);
  });
  it("shows on stage what it explains later, and says where the comparison ends", () => {
    assert.ok(!codes(story("- 💂 Guard at 30\n- 📛 Badge at 60", "- 💂 Guard = 🖥️ Server\n- 📛 Badge = 🔢 Code")).includes("ground"));
    assert.ok(codes(story("- 💂 Guard at 30", "- 💂 Guard = 🖥️ Server\n- 📛 Badge = 🔢 Code")).includes("ground"), "the badge was never on stage");
    assert.ok(codes(story("- 💂 Guard at 30\n- 📛 Badge at 60\n- 🖥️ Old server at 80", "- 💂 Guard = 🖥️ Server\n- 📛 Badge = 🔢 Code")).includes("ground"), "a real name on stage");
    assert.ok(codes(story("- 💂 Guard at 30\n- 📛 Badge at 60", "- 💂 Guard = 🖥️ Server\n- 📛 Badge = 🔢 Code", "")).includes("ground"), "no limit");
    // where no metaphor is named, a funny scene may well show the real thing
    const sky = (world: string) => planned(`---\napproach: entertaining\n---\n## title: Why is the sky blue?\n\nLet us see.\n\n## stage: Light and air\nbg: garden\n${world}- ☀️ Sun at 20,20\n- 🧒 Kid at 60\n\nThe sun shines. The kid looks up.\n`).problems.find((x) => x.code === "ground");
    assert.match(sky("")!.message + sky("")!.fix, /the real thing, or a metaphor.*write "world: real".*add "## map/);
    // or neither of the two: a picture that nobody takes for either
    for (const world of ["real", "none"]) assert.equal(sky(`world: ${world}\n`), undefined);
  });
});
