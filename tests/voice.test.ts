import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import { readWav, saidBy, writeWav } from "../narrated-video/scripts/lib/audio.ts";
import { HEARD, initials, lettered, spellLetters } from "../narrated-video/scripts/lib/letter.ts";
import { Log } from "../narrated-video/scripts/lib/log.ts";
import { effectsOf } from "../narrated-video/scripts/lib/effects.ts";
import { ends } from "../narrated-video/scripts/lib/match.ts";
import { asOne, assemble, breathe, spellPlurals, unmarked, spoken, telling, understood } from "../narrated-video/scripts/lib/voice.ts";
import { MISSAID, correct, isSaid, noSound, readSay, respell } from "../narrated-video/scripts/lib/say.ts";
import { SKILL, commands, drawing, errors, humming, planned, temporary } from "./tools.ts";

describe("the length of what nobody has read aloud yet", () => {
  it("is about what the voice takes for it, with many small words, long ones and numbers", () => {
    // what curious-host took for these on 2026-12-28, each as a scene of a film
    const measured: [seconds: number, text: string][] = [
      [20.1, "All three are acrylic, a clear plastic. The inner one only guards against scratches. The other two are built to take pressure. In flight, the cabin air presses with about 11 pounds per square inch. Outside, at 35,000 feet, about 3.4."],
      [16.1, "At cruising height, about 35,000 feet, the air outside presses with only 3.4 pounds per square inch. Inside, the cabin is kept at about 11. So the cabin air pushes hard to get out."],
      [13.9, "Cut the window open, and you find three panes of clear plastic. The inner one just protects the others from scratches. The outer one holds in the cabin's air. And the hole is in the middle one."],
      [8.5, "Cabin air slips through the hole. Now it presses equally on both sides of the middle pane. {pause 0.4} So the whole push lands on the outer pane."],
      [5.8, "So that tiny hole keeps a spare pane rested, for the day you hope never comes."],
    ];
    const film = planned(`---\nvoice: curious-host\nspeed: 1\n---\n${measured.map(([, text], i) => `## title: Scene ${i}\n\n${text}\n`).join("\n")}`);
    const guessed = film.video.scenes.map(({ start, end }) => film.plan.words.filter(({ s }) => s >= start && s < end)).map((words) => words.at(-1)!.e - words[0].s);
    for (const [i, [seconds, text]] of measured.entries()) assert.ok(Math.abs(guessed[i] / seconds - 1) < 0.12, `${guessed[i].toFixed(1)} s for ${seconds} s: ${text}`);
    const sum = (all: number[]) => all.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum(guessed) / sum(measured.map(([seconds]) => seconds)) - 1) < 0.05, `${sum(guessed).toFixed(1)} s in all`);
  });
});

describe("a name that no dictionary has", () => {
  const said = (text: string, setting: string) => respell(text, readSay(setting).say);

  it("is said as the script tells at its top, wherever it comes", () => {
    assert.equal(said("Tawil's sand. Bir Tawil, {Tawil} [Tawil](https://a.org) and Tawilan.", "Tawil = ta-weel"), "[Tawil's](=ta-weel's) sand. Bir [Tawil](=ta-weel), {Tawil} [Tawil](https://a.org) and Tawilan.");
    assert.equal(said("At L’Anse aux Meadows. Khipu knots, a khipu.", "khipu = key-poo, L'Anse aux Meadows = lance oh meadows"), "At [L’Anse aux Meadows](=lance oh meadows). [Khipu](=key-poo) knots, a [khipu](=key-poo).");
    assert.equal(said("The US and us.", "US = you ess"), "The [US](=you ess) and us.");
  });
  it("may be given in the signs of a dictionary, which the voice writes in its own way", () => {
    assert.equal(said("Tawil", "Tawil = /təˈwiːl/"), "[Tawil](/təwˈiːl/)");
    assert.equal(said("Cusco's gold and [Hayden](/ˈheɪdən/).", "Cusco = /ˈkuːskoʊ/"), "[Cusco's](/kˈuːskOz/) gold and [Hayden](/hˈAdən/).");
    assert.equal(noSound("/n4l/"), "4");
    assert.equal(noSound("/ˈtʃɜːrtʃ dʒæz/"), "");
  });
  it("may have its stress in capitals, which the voice would spell letter by letter", () => {
    assert.deepEqual(readSay('Tawil = tah-WEEL, "CTL" = C T L').say, [["Tawil", "tah-weel"], ["CTL", "C T L"]]);
  });
  it("is an error where nobody can tell what is meant, and a warning where nobody says it", () => {
    const script = (say: string, text = "Tawil is far.") => `---\nsay: ${say}\n---\n## title: One\n\n${text}\n`;
    assert.match(errors(script("Tawil"))[0], /"Tawil" does not say how a word sounds/);
    assert.match(errors(script("Tawil = /ta#/"))[0], /stands for no sound: #/);
    assert.match(errors(script("Tawil = ta-weel", "[Neil](/n4l/) is here."))[0], /\[Neil\]\(\/n4l\/\) has a sign that stands for no sound: 4/);
    assert.deepEqual(errors(script("Tawil = ta-weel")), []);
    const { problems } = planned(script("Tawel = ta-weel"));
    assert.match(problems.find(({ code }) => code === "say")!.fix, /Tawil/);
    assert.ok(isSaid("Tawil", "Tawil's") && !isSaid("Tawil", "Tawilan"));
  });
});

describe("ordinary words that the voice says wrong", () => {
  const said = (text: string, british = false, setting = "", lexicon = {}) => correct(respell(text, readSay(setting).say), british, lexicon);

  it("are put right without being asked, in the accent of the voice", () => {
    assert.equal(said("Click Walkthrough. The walkthrough's end, two walkthroughs and a webpage."), "Click [Walkthrough](/wˈɔkθɹˌu/). The [walkthrough's](/wˈɔkθɹˌuz/) end, two [walkthroughs](/wˈɔkθɹˌuz/) and a [webpage](/wˈɛbpˌAʤ/).");
    assert.equal(said("A walkthrough in an inode.", true), "A [walkthrough](/wˈɔːkθɹuː/) in an [inode](/ˈInQd/).");
    assert.equal(said("THE WALKTHROUGH, with Vitest."), "THE [WALKTHROUGH](/wˈɔkθɹˌu/), with [Vitest](/vˈitˌɛst/).");
    assert.equal(said("They walk through a web of pages, call out and work together."), "They walk through a web of pages, call out and work together.");
  });
  it("are said as the script wants them, if it says so anywhere", () => {
    assert.equal(said("The walkthrough.", false, "walkthrough = walk-thru"), "The [walkthrough](=walk-thru).");
    assert.equal(said("One [walkthrough](=walk-throo) and one [webpage](https://a.org)."), "One [walkthrough](=walk-throo) and one [webpage](https://a.org).");
    // the voice finds only "Webpage" in this lexicon, and only "walkthrough"
    const lexicon = { Webpage: "web page", walkthrough: "/wˈɔkθɹˌu/", rope: "row" };
    assert.equal(said("Webpage, webpage. Walkthrough, a callout and a rope.", true, "", lexicon), "[Webpage](=web page), [webpage](=web page). [Walkthrough](/wˈɔkθɹˌu/), a [callout](/kˈɔːlWt/) and a rope.");
  });
  it("are left alone inside of an address or a file name, of which the voice would say nothing else", () => {
    for (const text of ["Go to zapier.com now.", "Open walkthrough.md or example.com/walkthrough.", "Ask @zapier about callout_box.", "A docs/callout, iframe=1 and coworking&coffee."]) assert.equal(said(text), text);
    assert.equal(said("Open the walkthrough. Then (the callout), a webpage: done."), "Open the [walkthrough](/wˈɔkθɹˌu/). Then (the [callout](/kˈɔlˌWt/)), a [webpage](/wˈɛbpˌAʤ/): done.");
    // what somebody asks for goes further, as long as nothing is lost
    assert.equal(said("See khipu.org and khipu&rope, or a khipu/rope, khipu-like.", false, "khipu = key-poo"), "See khipu.org and khipu&rope, or a [khipu](=key-poo)/rope, [khipu](=key-poo)-like.");
  });
  it("are written with sounds that the voice has, and stressed", () => {
    for (const [word, sounds] of Object.entries(MISSAID)) for (const sound of sounds.filter(Boolean)) assert.ok(noSound(`/${sound}/`) === "" && sound.split("ˈ").length === 2, `${word}: ${sound}`);
  });
});

describe("an A", () => {
  /** What the voice is told: ^A for the letter, _A for the article, ~B for a letter that keeps its full stop, and nothing where it finds out by itself. */
  const told = (text: string, named?: boolean) =>
    spellLetters(text, named === undefined ? lettered([text]) : named ? "AB" : "").replace(/\[(A(?:'s)?|a)\]\(\/ˈ+Az?\/\)/g, "^$1").replace(/\[(A|a)\]\(\/ɐ\/\)/g, "_$1").replace(/\[(\w+)\]\(=\1\)/g, "~$1");
  const check = (sentences: string, named?: boolean) => {
    for (const line of sentences.trim().split("\n").map((x) => x.trim())) assert.equal(told(line.replace(/[\^_~]/g, ""), named), line);
  };

  it("is a letter where it is the name of something, whatever comes after it", () => {
    check(`
      Process ^A synchronizes with process B.
      First, ^A writes. Then B reads.
      When ^A rises, B falls. Plan ^A works.
      ^A and B share a lock. ^A is faster, but ^A was late.
      ^A sends a message to B, and B tells A.
      ^A waits for B. ^A reads files, B writes them.
      ^A then waits, ^A never asks, and ^A only reads.
      ^A will wait. ^A can go first.
      ^A asked B for a file. ^A left the room.
      From ^A to B. ^A plus B is ten. ^A mimics B.
      Two threads (^A and B) share it. He said: "^A waits for B."
      ^A's lock is free. An ^A student and a B student.
      Vitamin ^A is in carrots. Vitamin B is not.
      Class ^A IP addresses are gone. In group ^A John won.
      ^A crashed yesterday, B did not. ^A left without a word. ^A never gave it back.
      ^A timed out. ^A backed up the file. ^A rolled back, and B went on.
      ^A no longer waits. ^A later returns it. ^A quickly takes the lock. ^A will always wait.
      ^A crashed, and B took over. ^A turned it off. ^A thought it was free. ^A let go of the lock. ^A once more wins.
      ^A started writing. ^A looked fine. ^A froze, too. ^A made none, B made three.
      ^A sends small files. ^A sent data to B. ^A lost packets. ^A returned true, B returned false. ^A turned left, B turned right.
      ^A made mistakes, too. ^A cost ten dollars. ^A rose by ten points. ^A rose to the top. ^A shut down. ^A split the file. ^A won by a point.
      ^A bit B. ^A fed the cat. ^A hung up. ^A hung for ten seconds. ^A stuck to the plan. ^A spent the day. ^A reset it. ^A rewrote B's file.
      ^A idle, B busy. ^A (blue) is faster than B (red). ^A next to B. ^A times two is ten.
      ^A minor is the saddest key.`, true);
    assert.equal(spellLetters("Plan A works.", ""), "Plan [A](/ˈˈA/) works.", "with one stress the voice says something like planner works");
    // one sentence shows how the other is meant
    check("Client ^A connects. ^A gets stuck. ^A will wait.");
  });
  it("is the article everywhere else", () => {
    const always = `
      A synchronous process waits for a client.
      A client connects first. A new process starts.
      A settings page opens. A series of steps. A sales call.
      A bus stops here. A famous actress. A physics book.
      A while ago it rained. A will is a document. A can of paint. A must for all.
      A means to an end. A first step. A still life. A not so good idea.
      A family gets a card. A reply comes back. A used car. A left turn.
      A 10 minute walk, a $5 bill and a 3D model.
      A [walkthrough](/wˈɔkθɹˌu/) helps. We watched A Quiet Place.
      A to-do list. A must-see. Rent-A-Car. THIS IS A TEST.
      A for loop runs ten times. A where clause picks the rows. A read from the disk is slow. A bed for two.
      (Laughs) A good one. At 9:46 A tired guest arrives. A used one. A planned first stop.
      A timed out request is sent again. A rolled back transaction. A shared nothing design.
      A blues is twelve bars long. A thermos. A results page that changes. A terms and conditions page opens.
      A to scale model. A for each loop. A from scratch rewrite. A left to right scan. A can opener is handy.
      A used clothes shop. A mixed doubles match. A paid parking lot. A cost of ten dollars. A rose is a flower. A shut down server. A lost keys notice.
      A bit more time. A bit later. A shot in the dark. A bet on red. A split second. A reset link. A hung process. A fed up guest. A spent cartridge.
      A later or a better one. A slowly moving train. A first for the team. A combined 30 points.`;
    check(always, false);
    check(always, true);
    // these could be either, and nothing else is called by a letter here
    check("A notes image is kept. A minor is under age. A hit song.");
    check("A would be thief. A to the point answer. A waits and measures list. A left the room note. A students union meets.", false);
  });
  it("is the article also before a quote or a bracket, where the voice takes it for the letter", () => {
    check(`
      _A "smart" fridge. Buy _a “smart” fridge, or _a ‘cheap’ one.
      _A (small) dog. _A (small dog. _A "was" is a verb.`);
    check('_A "to do" list. _A "waits for" arrow.', true);
    check("Is ^A \"ready\"? B is.");
  });
  it("is a letter in compounds, and in formulas", () => {
    assert.equal(spellLetters("An A-B test, two A-levels and a USB-A plug.", ""), "An [A](/ˈA/)-B test, two [A](/ˈA/)-levels and a USB-[A](/ˈA/) plug.");
    check("If ^a is ten, ^a plus b is more. ^a and b. Let ^a be ten. ^a squared plus b squared. ^A - B is five.");
    assert.equal(spellLetters("If A=B or a=b, stop.", "AB"), "If A = B or a = b, stop.", "the voice says uh equals bee");
    assert.equal(spellLetters("If A==B, A!=B, A>=B or A<B. Wow!! A => B.", "AB"), "If A == B, A != B, A >= B or A < B. Wow!! A => B.");
    check("If B=^A then stop. X = a list of things. **Look at this.** A lost reply. Use a -v option.", true);
    check("> A lost reply is sent again.", true);
  });
  it("is left to the voice where that knows, and to the script where that says so", () => {
    for (const text of ["Plan A, plan B, or A?", "It is plan A", "a", "A ", "An A/B test, an A+ and an A4 page at 7 a.m.", "[A](=ay) waits for B.", "Look: {cue:m3}A, B and C.", "A-ha."]) assert.equal(spellLetters(text, "AB"), text);
    assert.equal(told("Now {cue:m1}A {cue:m2}waits."), "Now {cue:m1}^A {cue:m2}waits.");
  });
  it("keeps its full stop, as any letter, where the voice would hear an initial", () => {
    check(`
      The winner is ~A. B is second. Send it to ~A. Send it to ~B. Everybody waits.
      Press ~C. Release it. Client ~A. Client ~B. 4 of them wait. It was ~A. "B is slow," she says.
      Shoot in ~4K. Nobody sees it. It goes to {cue:m1}~B. {cue:m2}Press Enter.
      Plan A. The plan is B. A waits. A.
      John F. Kennedy met J. K. Rowling and George B. Shaw. A. Smith wrote B.`.replace("B. A waits. A.", "B. ^A waits. A."), true);
    check(`
      Take vitamin ~C. Drink water. It is in ~C. Compile it.
      It is by I. M. Pei. Ask J. Smith. He met J. Robert Oppenheimer.
      The author is J. Smith. It was J. Edgar Hoover. The winner is H. Kane, the player J. Smith.
      It is in N. America. That is an E. Coli strain. Then ask A. Smith.`, false);
    check("Draw a line to ~B. (It may be short.) It is by B. (2021).", true);
    // the voice reads "one", "five" and "the fifth"
    const numbers = "It was World War I. Nobody won. The end of World War I. The soldiers go. See Part V. Everybody has it. Read Henry V. The play is short. It is Type I. Doctors know it.";
    check(numbers, true);
    check(numbers, false);
  });
  it("ends a sentence, or is an initial, for the voice, the breaths and the captions alike", () => {
    // each of them is a film of its own; "|" is where a sentence ends after a letter
    const films = `
      The first server is A.| The second is B.| The third is C.
      Send it to B.| Everybody waits.
      Give the medal to B.| Give the rest to A.| That is fair.
      Point P is here. Go to P.| Turn left.
      The winner is A.| B is second. Then John F. Kennedy came.
      Take vitamin C.| Drink water. Press X.| Release it. It is by J. S. Bach.
      It is by the poet A. Pope and nobody else. The physicist C. Raman won it.
      A letter from B. Franklin arrives. It was described by A. Winter in 1936.
      The speaker A. Jones answers B.| The player J. Smith scores for team B.
      A book by the late A. Milne helps B.| Thanks to the author D. Brown, B is known.
      As told by C. Scott, A waits for B.| He waits. A. Smith comes.
      Here is John F. "Jack" Kennedy. Ann B. First won. Henry V. liked it, and the book is by V. Woolf. It is in C.| Nobody knows C, but it is by C. Shannon and D. Ritchie. She got a B.| "Not bad," he said. It was World War I.| The soldiers went home.`;
    for (const film of films.trim().split("\n").map((x) => x.trim())) {
      const text = film.replaceAll("|", "");
      const wanted = film.split(" ").flatMap((w, i) => (w.endsWith("|") ? [i] : []));
      const words = initials(text.split(" ").map((w, i) => ({ w, s: i, e: i + 0.9 })), lettered([text]));
      const letters = words.flatMap(({ w }, i) => (/^\p{Lu}\.$/u.test(w) && i < words.length - 1 ? [i] : []));
      assert.deepEqual(letters.filter((i) => ends(words[i], words[i + 1])), wanted, `captions: ${film}`);
      assert.deepEqual(breathe({ words, cues: {}, duration: 99 }).gaps.map(({ from }) => words.findIndex(({ e }) => e === from)).filter((i) => letters.includes(i)), wanted, `breaths: ${film}`);
      assert.equal(spellLetters(text, lettered([text])).split("](=").length - 1, wanted.filter((i) => !HEARD.has(words[i + 1].w)).length, `voice: ${film}`);
    }
    // and so it is on its way from the script to the captions
    const { plan } = planned("## title: One\n\nHere is a line by the poet A. Pope and nobody else. Point B is far away. All of the others went to B. Everybody else has to wait.");
    assert.deepEqual(plan.captions.map(({ words }) => words.at(-1)!.w).filter((w) => /^[AB]\.$/.test(w)), ["B."], plan.captions.map(({ words }) => words.map(({ w }) => w).join(" ")).join(" | "));
  });
  it("is looked at in the light of the whole film", () => {
    assert.deepEqual(["Then B waits.", "Client A", "A", "Then A waits.", "got an A.", "In C major."].map((text) => /[AB]/.test(lettered([text]))), Array(6).fill(true));
    assert.deepEqual(["A client waits.", "B-side and B&B", "In A Quiet Place", "THIS IS A TEST", "At 7 A.M. sharp", "Once. A dog.", "Then Susan B. Anthony and Thomas A. Edison."].map((text) => lettered([text])), Array(7).fill(""));
    // what is said or written in one scene holds for all of them, but for no other film that is spoken in the same go
    const film = (first: string) => planned(`${first}\n\n## title: Two\n\nA reads files.\n`).video;
    const films = [film("## title: One\n\nSo B waits."), film("## flow: One\n- 💻 Client A\n- 💾 Disk\n\nThe client, then the disk."), film("## title: One\n\nA client waits.")];
    assert.deepEqual(films.map(({ scenes }) => scenes.map((scene) => !!scene.lettered)), [[true, true], [true, true], [false, false]]);
    assert.deepEqual(asOne(films).flatMap(({ scenes }) => scenes.map((scene) => !!scene.lettered)), [true, true, true, true, false, false]);
  });
});

describe("names that the voice has to guess", drawing, () => {
  const { folder, nv, put } = commands({});
  const script = (text: string, more = "") => `---\nsize: 640x360\nfps: 10\n${more}---\n## title: One\n\n${text}\n`;
  const told = (...args: string[]) => /^N names sound like this: (.*?)\. One is wrong/m.exec(nv(...args).out)?.[1];

  it("are told once, with their sounds, by whatever comes first: the check or the build", () => {
    // the tests below have a voice of their own already
    const other = process.env.NV_TTS!;
    process.env.NV_TTS = humming(folder);
    put("a.md", script("Zork met Neil. Zork's hat is red."));
    assert.equal(told("check", "a.md"), "guessed Zork /zork/; probably Neil /neil/");
    assert.equal(told("check", "a.md"), undefined, "the same words again");
    put("a.md", script("Zork met Neil. Zork's hat is red, and Zelda's is blue.", "say: Zork = zoh-rk\n"));
    assert.equal(told("build", "a.md"), "guessed Zelda's /zelda's/; as you say Zork /zoh-rk/");
    assert.equal(told("check", "a.md"), undefined, "it has been spoken");
    put("a.md", script("The walkthrough of Zoe and Zapier."));
    assert.equal(told("check", "a.md"), "guessed Zoe /zoe/", "what the skill puts right by itself is not worth a word");
    put("a.md", `${script("The walkthrough of Zoe and Zapier.")}\n## page: More\nZappa was there.\n`);
    assert.equal(told("check", "a.md"), "guessed Zappa /zappa/", "its page reads that aloud");
    put("a.md", `${script("The walkthrough of Zoe and Zapier.")}\n## page: Zeno\nZappa was there.\n\n| Who | When |\n|---|---|\n| Zuse | then |\n`);
    assert.equal(told("check", "a.md"), "guessed Zeno /zeno/", "a heading is read aloud, and a table is not");
    process.env.NV_TTS = other;
  });
});

describe("what is spoken for a scene", drawing, () => {
  const { folder, nv, start, put } = commands({});
  const script = (text: string) => `---\nsize: 640x360\nfps: 10\n---\n## title: One\n\n${text}\n`;
  const said = () => (JSON.parse(readFileSync(join(folder, ".nv/a/report.json"), "utf8")).captions as { text: string }[]).map(({ text }) => text).join(" ");
  process.env.NV_TTS = humming(folder);
  /** Starts a build that gets no further than this step of the voice. */
  const stuck = async (step: "say" | "check") => {
    const at = (state: string) => join(folder, `voice/scripts/${step}.${state}`);
    rmSync(at("held"), { force: true });
    writeFileSync(at("hold"), "");
    const build = start("build", "a.md");
    let over = "";
    void build.then(({ out }) => (over = `it ended before: ${out}`));
    while (!existsSync(at("held"))) {
      assert.equal(over, "");
      await new Promise((done) => setTimeout(done, 20));
    }
    return { build };
  };

  it("is never that of another build, even when the script changes while the voice speaks", async () => {
    put("a.md", script("These are the old words."));
    const { build: old } = await stuck("say");
    put("a.md", script("And now something new."));
    const [first, second] = await Promise.all([old, start("build", "a.md")]);
    assert.deepEqual([first.status, second.status], [1, 0], first.out + second.out);
    assert.equal(said(), "And now something new.");
    // whatever was kept can be used again
    put("a.md", script("These are the old words."));
    assert.equal(nv("build", "a.md").status, 0);
    assert.equal(said(), "These are the old words.");
  });

  it("is not told by an older build that ends after a newer one", async () => {
    put("a.md", script("These are different words."));
    // it goes on listening to its voice, while the newer one finds its words among those that were kept
    const { build: old } = await stuck("check");
    put("a.md", script("These are the old words."));
    assert.equal((await start("build", "a.md")).status, 0);
    const { status, out } = await old;
    assert.equal(status, 1, out);
    assert.equal(said(), "These are the old words.");
  });

  it("is as fast alone as among others, so that every computer says it in the same way, and a scene that was changed fits in", () => {
    const said = ["Somewhere a dog has found a very old bone in the garden, and nobody knows whose it was.", "That is short.", "But the last one says a little more, because there is always somebody who wants to know the rest."];
    const film = (some: string[]) => `---\nsize: 640x360\nfps: 10\n---\n${some.map((text) => `## title: One\n\n${text}\n`).join("\n")}`;
    const long = (some: string[]) => {
      put("alone.md", film(some));
      const { status, out } = nv("build", "alone.md", "--fresh");
      assert.equal(status, 0, out);
      const { plan } = planned(film(some), join(folder, "alone.md"));
      const word = (text: string) => plan.words.find(({ w }) => w === text)!;
      return some.map((text) => word(text.split(" ").at(-1)!).e - word(text.split(" ")[0]).s);
    };
    const together = long(said);
    said.forEach((text, i) => {
      const [alone] = long([text]);
      assert.ok(Math.abs(alone - together[i]) < 0.02, `"${text}" takes ${alone.toFixed(2)} s alone, and ${together[i].toFixed(2)} s in its film`);
    });
  });

  it("is listened to, whoever says it, and a word that sounds like another one is told", () => {
    const check = join(folder, "voice/scripts/check.ts");
    const before = readFileSync(check, "utf8");
    // what local-tts says of a recording with several speakers, and everybody has two names there
    writeFileSync(check, `import { readFileSync } from "node:fs";
const { words } = JSON.parse(readFileSync(process.argv[2].replace(/\\.wav$/, ".json"), "utf8"));
const at = words.findIndex(({ w }: { w: string }) => w === "raccoon");
const [paragraph = ""] = readFileSync(process.argv[2].replace(/\\.wav$/, ".txt"), "utf8").split("\\n\\n").filter((x) => x.includes("raccoon"));
console.log(at < 0 ? "PASS" : \`WARN  \${process.argv[2]}\\n    WARN   words          1 difference in \${words.length} words: \${paragraph.split(": ")[0]}: "raccoon" heard as "balloon" at \${words[at].s.toFixed(1)} s\`);
`);
    try {
      const told = (top: string, prose: string) => {
        put("heard.md", script(prose).replace("size:", `${top}size:`));
        return nv("build", "heard.md").out.split("\n").filter((line) => line.includes("balloon"));
      };
      for (const lines of [told("", "First a raccoon comes in."), told("voices: Ana = curious-host, Ben = am_fenrir\n", "Ana: Who comes in?\n\nBen: Then a raccoon comes in.")]) {
        assert.equal(lines.length, 1, lines.join("\n"));
        assert.match(lines[0], /^N voice: [^"]*"raccoon" heard as "balloon"/);
        assert.doesNotMatch(lines[0], /Narrator|Ana|Ben|again/);
      }
    } finally {
      writeFileSync(check, before);
    }
  });

  it("is spoken again when half of it is lost", () => {
    const clips = join(folder, ".nv/_voice");
    for (const name of readdirSync(clips)) if (name.endsWith(".wav")) rmSync(join(clips, name));
    const { status, out } = nv("build", "a.md");
    assert.equal(status, 0, out);
    assert.equal(readdirSync(clips).filter((name) => name.endsWith(".wav")).length, 1);
  });

  it("waits where the script says so, and a mark stays on its side of the pause", () => {
    const source = "---\nsize: 640x360\nfps: 10\n---\n## title: One\n\nWho wins? {sound: drum} {pause 2} {sound: tada} Ben!\n\n## title: Two\n\n{sound: pop} {pause 1.5} Nobody expected that. {pause 1} {sound: bell} {pause 1.2}\n\n## title: Three\n\nGoodbye.\n";
    const look = (how: string) => {
      const { video, plan } = planned(source, join(folder, "pause.md"));
      const [drum, tada, pop, bell] = effectsOf(video).map(({ t }) => t);
      const word = (text: string) => plan.words.find(({ w }) => w === text)!;
      const near = (found: number, wanted: number, what: string) => assert.ok(Math.abs(found - wanted) < 0.12, `${how}, ${what}: ${found.toFixed(2)} s, not ${wanted}`);
      near(drum - word("wins?").e, 0, "from the question to the drum");
      near(word("Ben!").s - word("wins?").e, 2, "from the question to the answer");
      near(tada - word("Ben!").s, 0, "from the answer to the fanfare");
      near(word("Nobody").s - pop, 1.5, "from the pop to the next word");
      near(bell - word("that.").e, 1, "from the last word to the bell");
      assert.ok(pop >= video.scenes[1].start - 0.05 && video.scenes[2].start >= bell + 1.1, `${how}: the pauses are part of their scene`);
    };
    look("in a draft");
    put("pause.md", source);
    const { status, out } = nv("build", "pause.md");
    assert.equal(status, 0, out);
    look("spoken");
  });

  it("does not depend on the marks in it, which find their words by themselves", () => {
    const said = join(folder, "voice/scripts/said.txt");
    const at = (text: string) => {
      const source = script(text).replace("## title: One", "## stage: One\nworld: real\n- 🍲 Soup at 20\n- 🐕 Dog at 80");
      const spoken = existsSync(said) ? readFileSync(said, "utf8") : "";
      put("marks.md", source);
      const { status, out } = nv("build", "marks.md");
      assert.equal(status, 0, out);
      const { video, plan } = planned(source, join(folder, "marks.md"));
      const { t } = video.scenes[0].items[1].acts[0];
      return { again: readFileSync(said, "utf8") !== spoken, word: plan.words.find(({ s }) => s > t)?.w, times: plan.words.map(({ s }) => s) };
    };
    const first = at("Here is the [soup](=soap). {pause 0.5} And {Dog: hop} here comes the dog, who is hungry.");
    const second = at("Here is the [soup](=soap). {pause 0.5} And here comes {Soup: shake} the dog, {Dog: hop} who [is](https://example.com) hungry.{poster}");
    assert.deepEqual([first.again, first.word, second.again, second.word], [true, "here", false, "who"]);
    assert.deepEqual(second.times, first.times, "every word stays where it was");
    assert.deepEqual([unmarked("Soup{cue:m0}.{cue:m1}And {cue:m2} {cue:m3}[Ms](=ems)\n\n{cue:m4}{pause:1}"), unmarked("({cue:m0}one)")], ["Soup. And [Ms](=ems)\n\n{pause:1}", "(one)"]);
  });

  it("comes from everybody's own voice, and again only where somebody sounds different", () => {
    const talk = (ben: string, cleo = "") => `---\nsize: 640x360\nfps: 10\nvoice: calm-narrator\nvoices: Ana = curious-host, Ben = ${ben}${cleo && ", Cleo = af_sky"}\n---\n## title: One\n\nThey meet again.\n\nAna: Good evening, Ben.\n\nBen: And a good evening to you.\n\n## title: Two\n\nThen they part.\n\nAna: See you tomorrow.\n${cleo}\n## title: Three\n\nIt gets dark.\n`;
    const said = join(folder, "voice/scripts/said.txt");
    const build = (source: string) => {
      rmSync(said, { force: true });
      put("talk.md", source);
      const { status, out } = nv("build", "talk.md");
      assert.equal(status, 0, out);
      return existsSync(said) ? readFileSync(said, "utf8").trim().split("\n").sort() : [];
    };
    const one = (ben: string) => ["calm-narrator: They meet again.", "curious-host: Good evening, Ben.", `${ben}: And a good evening to you.`].sort();
    const two = ["calm-narrator: Then they part.", "curious-host: See you tomorrow."];
    assert.deepEqual(build(talk("am_fenrir")), [...one("am_fenrir"), ...two, "calm-narrator: It gets dark."].sort());
    assert.deepEqual(build(talk("am_fenrir")), []);
    assert.deepEqual(build(talk("timbre=am_michael;pitch=-1")), one("timbre=am_michael;pitch=-1"));
    assert.deepEqual(build(talk("am_fenrir", "\nCleo: Wait for me!\n")), ["af_sky: Wait for me!", ...two].sort());
    // what the voice would say wrong is put right for each of them in their own accent, and for nobody whose lexicon knows better
    const page = (more = "") => talk("am_fenrir").replace("size: ", `${more}size: `).replace("They meet again.", "They meet on a webpage.").replace("Good evening, Ben.", "Good webpage, Ben.").replace(/## title: Two[^]*/, "");
    assert.deepEqual(build(page()), ["am_fenrir: And a good evening to you.", "calm-narrator: They meet on a [webpage](/wˈɛbpAʤ/).", "curious-host: Good [webpage](/wˈɛbpˌAʤ/), Ben."]);
    put("own.json", JSON.stringify({ webpage: "web page" }));
    assert.deepEqual(build(page("lexicon: own.json\n")), ["am_fenrir: And a good evening to you.", "calm-narrator: They meet on a [webpage](=web page).", "curious-host: Good [webpage](=web page), Ben."]);
    // a file that is not there, or that nobody can read
    writeFileSync(join(folder, "bad.json"), "Webpage = web page");
    assert.match(errors(page("lexicon: gone.json\n")).join(), /^file: lexicon: no file gone\.json \(looked in .*Fix: write such a file like this: \{"Novalume"/);
    assert.match(errors(page("lexicon: bad.json\n"), join(folder, "a.md")).join(), /^file: lexicon: bad\.json is no JSON/);
    // sliders and mixtures sound like the first voice that they name, and what the script says comes before all else
    const alone = (more: string, words: string) => `---\nsize: 640x360\nfps: 10\n${more}\n---\n## title: One\n\n${words}\n`;
    assert.deepEqual(build(alone("voice: timbre=bf_emma*0.6+af_bella*0.4;pace=-1", "One webpage.")), ["timbre=bf_emma*0.6+af_bella*0.4;pace=-1: One [webpage](/wˈɛbpAʤ/)."]);
    assert.deepEqual(build(alone("voice: af_bella\nsay: webpage = web page", "Two webpages, one webpage, and A waits for B.")), ["af_bella: Two [webpages](/wˈɛbpˌAʤɪz/), one [webpage](=web page), and [A](/ˈˈA/) waits for B."]);
    const reads = (first: string) => build(alone("voice: af_bella", `${first}\n\n## title: Two\n\nA reads files.`)).at(-1);
    assert.deepEqual([reads("So B waits."), reads("So it waits.")], ["af_bella: [A](/ˈˈA/) reads files.", "af_bella: So it waits."]);
    delete process.env.NV_TTS;
  });
});

describe("the end of what is said", () => {
  /** Stretches of a tone, each from one second to another and so many decibels below the loudest that there can be. */
  const heard = (...parts: [from: number, to: number, below: number][]) => {
    const samples = new Float32Array(24000 * 4);
    for (const [from, to, below] of parts) for (let i = Math.round(from * 24000); i < to * 24000; i++) samples[i] = 10 ** (-below / 20) * Math.sin(i / 8);
    return { rate: 24000, samples };
  };
  const about = (is: number, wanted: number) => assert.ok(Math.abs(is - wanted) < 0.011, `${is.toFixed(3)} and not ${wanted}`);

  it("is where the voice falls silent, whatever else was spoken with it", () => {
    // the tail of the word is 32 dB quieter than the word: it belongs to it, next to a loud scene as well, where it was given up too early
    const scene: [number, number, number][] = [[1, 2, 12], [2, 2.1, 44]];
    about(saidBy(heard(...scene), 1, 2.1, 4), 2.1);
    about(saidBy(heard([0, 0.8, 0], ...scene, [3, 3.5, 0]), 1, 2, 3), 2.1);
  });
  it("comes before a breath, whether somebody took that for the word or not", () => {
    const breath: [number, number, number][] = [[1, 2, 6], [2.35, 2.6, 38]];
    for (const guess of [2, 2.6]) about(saidBy(heard(...breath), 1, guess, 4), 2);
  });
  it("comes after a last consonant, for which the mouth closes for a moment, and after all the parts of a number", () => {
    about(saidBy(heard([1, 2, 6], [2.1, 2.14, 36]), 1, 2.14, 4), 2.14);
    about(saidBy(heard([1, 1.4, 6], [1.8, 2.2, 14]), 1, 2.2, 4), 2.2);
  });
  it("is left as it was in silence", () => assert.equal(saidBy(heard(), 1, 2, 4), 2));
});

describe("what a voice would get wrong", () => {
  it("two Ms are not a lady, and words stay words", () => {
    assert.equal(spellPlurals("Two Ms, three B's and both {cue:m3} As."), "Two [Ms](=ems), three [B's](=bees) and both {cue:m3} [As](/ˈAz/).");
    assert.equal(spellPlurals("The Ms in it are silent."), "The [Ms](=ems) in it are silent.");
    for (const text of ["Ask the two Ms. Lee is there.", "The Ms Lee file", "The Us in us. All Is Well.", "Ask Ms. Lee about the US.", "Two TVs and both CDs", "As we know, it is so."]) assert.equal(spellPlurals(text), text);
  });
  it("straight As are no word, either", () => {
    assert.equal(spellPlurals("She has straight As, and {cue:m1} As are rare. As we know, the As wait."), "She has straight [As](/ˈAz/), and {cue:m1} [As](/ˈAz/) are rare. As we know, the [As](/ˈAz/) wait.");
    assert.equal(spellPlurals("As and Bs wait."), "[As](/ˈAz/) and [Bs](=bees) wait.");
    for (const text of ["Do As I Say", "\"As if,\" he said."]) assert.equal(spellPlurals(text), text);
  });
  it("there is a breath after a letter, too, but not in a name", () => {
    const added = (text: string) => breathe({ words: initials(text.split(" ").map((w, i) => ({ w, s: i * 0.5, e: i * 0.5 + 0.4 })), "AB"), cues: {}, duration: 9 }).gaps.length;
    assert.deepEqual(["Send it to A. Send it to B. Everybody waits.", "The winner is A. B is second.", "Then John F. Kennedy came.", "By J. S. Bach.", "Take vitamin C. Drink water."].map(added), [2, 1, 0, 0, 1]);
  });
  it("there is a breath between two sentences, but not after Ms. or in the middle of one", () => {
    const words = "Ask Ms. Lee now. She knows it! And then... wait. For what?".split(" ").map((w, i) => ({ w, s: i * 0.5, e: i * 0.5 + 0.4 }));
    const track = { words, cues: { a: { t: 2, word: 4 }, z: { t: 6, word: -1 } }, duration: 6 };
    const { track: slow, gaps } = breathe(track);
    const added = [0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3].map((n) => n * 0.2);
    slow.words.forEach(({ w, s, e }, i) => {
      assert.ok(Math.abs(s - words[i].s - added[i]) < 1e-9, `${w} comes ${(s - words[i].s).toFixed(2)} s later`);
      assert.ok(Math.abs(e - s - 0.4) < 1e-9);
    });
    assert.equal(gaps.length, 3);
    assert.ok(Math.abs(slow.cues.a.t - 2.2) < 1e-9 && Math.abs(slow.cues.z.t - 6.6) < 1e-9 && Math.abs(slow.duration - 6.6) < 1e-9);
    // a voice that takes its time is left alone
    const calm = { words: words.map(({ w }, i) => ({ w, s: i, e: i + 0.5 })), cues: {}, duration: 12 };
    assert.deepEqual(breathe(calm), { track: calm, gaps: [] });
  });
  it("the sound has the breath where the words have it", drawing, () => {
    const { folder, nv, put } = commands({ "b.md": "---\nsize: 640x360\nfps: 10\n---\n## title: One\n\nThis is one. That is two. And here is three.\n" });
    process.env.NV_TTS = humming(folder);
    const { status, out } = nv("build", "b.md");
    delete process.env.NV_TTS;
    assert.equal(status, 0, out);
    const { video } = planned(readFileSync(join(folder, "b.md"), "utf8"), join(folder, "b.md"));
    const { track, sound, guessed } = assemble(video, new Log(join(folder, "b.md")), true);
    assert.equal(guessed, 0);
    const loud = (t: number) => {
      const at = Math.round(t * sound!.rate);
      return Math.max(...sound!.samples.subarray(at - 80, at + 80).map(Math.abs));
    };
    for (const { w, s, e } of track.words) assert.ok(loud((s + e) / 2) > 0.15, `${w} is heard`);
    const [one, that] = ["one.", "That"].map((w) => track.words.find((word) => word.w === w)!);
    assert.ok(that.s - one.e > 0.29, `${(that.s - one.e).toFixed(2)} s`);
    assert.ok(loud((one.e + that.s) / 2) < 0.01, "and in between it is silent");
    assert.ok(readWav(join(folder, ".nv/_voice", readdirSync(join(folder, ".nv/_voice")).find((name) => name.endsWith(".wav"))!)).samples.length / 8000 < track.duration, "what is kept is as it was spoken");
    put("b.md", "");
  });
});

describe("what the recogniser did not hear", () => {
  const wav = join(temporary(), "lane0.wav");
  const words = "Bell please Nice try No bell no cookies Sorry raccoon".split(" ").map((w, i) => ({ w, s: i * 0.5 + (i > 1 ? 1 : 0), e: i * 0.5 + (i > 1 ? 1 : 0) + 0.4 }));
  writeFileSync(wav.replace(".wav", ".json"), JSON.stringify({ words, cues: [], duration_s: 7 }));
  const missing = 'missing "Nice try. No bell, no cookies. Sorry, raccoon." at 2.0 s';
  /** A tone wherever a word of these is said. */
  const say = (said: typeof words) => writeWav(wav, { rate: 8000, samples: Float32Array.from({ length: 56_000 }, (_, i) => (said.some(({ s, e }) => i / 8000 >= s && i / 8000 < e) ? 0.2 * Math.sin(i) : 0)) });

  it("is no fault when somebody speaks there", () => {
    say(words);
    assert.ok(spoken(wav, missing));
    assert.ok(!spoken(wav, 'missing "Nice try." at 2.0 s'), "a few words may really be missing between others");
  });
  it("is not told when it is only spelled in another way", () => {
    const heard = (a: string, b: string) => `"${a}" heard as "${b}" at 3.1 s`;
    for (const difference of [heard("retries", "retry is"), heard("retrying.", "re-traing."), heard("Client", '"Clients'), heard("Client B comes", '"Clients become'), heard("doorman.", "dormant."), heard("codes", "code"), 'missing "percent." at 7.8 s', heard("cache", "cash"), heard("the", "a"), heard("twenty", "20")]) assert.ok(!telling(difference), difference);
    for (const difference of [heard("Nguyen", "win"), heard("attempts", "a tense"), heard("Leafy", "leave"), heard("Qdrant", "quadratic"), 'missing "raccoon" at 2 s', heard("queue", "cute")]) assert.ok(telling(difference), difference);
  });
  it("is not told when the same word was understood elsewhere, because the voice always says it in the same way", () => {
    const [name, verb] = ['"Anna" heard as "honestly," by the recogniser', '"sends" heard as "it\'s" by the recogniser'];
    const words = "Anna pays. Now Anna’s page is written, and Anna sends Ben a hundred.".split(" ");
    assert.ok(understood(name, [name, verb], words));
    assert.ok(!understood(name, [name, name, verb], words), "misheard twice, understood once");
    assert.ok(!understood(verb, [name, verb], words), "never understood");
    assert.ok(understood(verb, [name, verb], words, ["Bir Sends"]), "how a rare name sounds has been told");
    assert.ok(!understood('"live" as verb (else [live](/lIv/))', [], ["live", "live"]), "another kind of note");
  });
  it("is one when it is silent there", () => {
    say(words.slice(0, 4));
    assert.ok(!spoken(wav, missing));
  });
});

describe("the voice of another skill", () => {
  const home = temporary();
  /** Runs a few lines that see voice.ts, on a computer that has nothing yet and never reaches GitHub. */
  const run = (lines: string) => {
    const code = `const { fetchTts, findTts, isBundled } = await import(${JSON.stringify(pathToFileURL(join(SKILL, "scripts/lib/voice.ts")).href)});\n${lines}`;
    const env = { ...process.env, NARRATED_VIDEO_HOME: join(home, "nv"), HOME: home, USERPROFILE: home, NV_OFFLINE: "1", NV_TTS: "", NODE_NO_WARNINGS: "1" };
    const { stdout, stderr } = spawnSync(process.execPath, ["--input-type=module", "-e", code], { cwd: home, env, encoding: "utf8", windowsHide: true });
    assert.equal(stderr, "");
    return JSON.parse(stdout);
  };
  const dir = join(home, "nv", "local-tts-backup");

  it("comes from the copy in this skill when GitHub cannot be reached, and is found from then on", () => {
    assert.deepEqual(run("console.log(JSON.stringify(findTts()))"), []);
    const got = run("console.log(JSON.stringify(await fetchTts()))");
    assert.equal(got.dir, dir);
    assert.match(got.from, /^bundled copy [0-9a-f]{7}$/);
    assert.deepEqual(run("console.log(JSON.stringify(findTts().map((tts) => [tts.dir, isBundled(tts)])))"), [[dir, true]]);
  });
  it("is unpacked again when it is damaged", () => {
    rmSync(join(dir, "scripts", "say.ts"));
    assert.equal(run("console.log(JSON.stringify(await fetchTts()))").dir, dir);
    assert.ok(existsSync(join(dir, "scripts", "say.ts")));
  });
  it("makes way for one that is installed, unless that lacks an option", () => {
    const installed = join(home, ".claude", "skills", "local-tts");
    spawnSync(process.execPath, ["-e", `require("fs").cpSync(${JSON.stringify(dir)}, ${JSON.stringify(installed)}, { recursive: true })`]);
    const found = () => run("console.log(JSON.stringify(findTts().map((tts) => tts.dir)))");
    assert.deepEqual(found(), [installed, dir]);
    const say = join(installed, "scripts", "say.ts");
    writeFileSync(say, readFileSync(say, "utf8").replaceAll("--lexicon", "--dictionary"));
    assert.deepEqual(found(), [dir]);
  });
});
