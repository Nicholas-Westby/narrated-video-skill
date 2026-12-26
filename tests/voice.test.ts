import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import { readWav, writeWav } from "../narrated-video/scripts/lib/audio.ts";
import { Log } from "../narrated-video/scripts/lib/log.ts";
import { effectsOf } from "../narrated-video/scripts/lib/effects.ts";
import { assemble, breathe, spellPlurals, unmarked, spoken, telling, understood } from "../narrated-video/scripts/lib/voice.ts";
import { isSaid, noSound, readSay, respell } from "../narrated-video/scripts/lib/say.ts";
import { SKILL, commands, drawing, errors, humming, planned, temporary } from "./tools.ts";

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
    while (!existsSync(at("held"))) await new Promise((done) => setTimeout(done, 20));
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
    delete process.env.NV_TTS;
  });
});

describe("what a voice would get wrong", () => {
  it("two Ms are not a lady, and words stay words", () => {
    assert.equal(spellPlurals("Two Ms, three B's and both {cue:m3} As."), "Two [Ms](=ems), three [B's](=bees) and both {cue:m3} [As](/ˈAz/).");
    assert.equal(spellPlurals("The Ms in it are silent."), "The [Ms](=ems) in it are silent.");
    for (const text of ["Ask the two Ms. Lee is there.", "The Ms Lee file", "The Us in us. All Is Well.", "Ask Ms. Lee about the US.", "Two TVs and both CDs", "As we know, it is so."]) assert.equal(spellPlurals(text), text);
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
