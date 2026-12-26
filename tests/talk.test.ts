// Several people who talk in one video: whose turn it is, and how that is heard, seen and read.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { Composer } from "../narrated-video/scripts/lib/compose.ts";
import { ffmpegPath } from "../narrated-video/scripts/lib/ffmpeg.ts";
import { writePage } from "../narrated-video/scripts/lib/page.ts";
import { toSrt, toVtt } from "../narrated-video/scripts/lib/subtitles.ts";
import { drawing, errors, planned, temporary } from "./tools.ts";

const porch = (head = "voices: Mia = af_bella, Grandpa = bm_george") => `---
type: explainer
${head}
---

## stage: On the porch
bg: park
- 👧 Mia at 28
- 👴 Grandpa at 72

It is a warm evening.

Mia: Grandpa, why is the sky blue?

{Grandpa: hop} **Grandpa:** Because sunlight carries every colour. It runs into the air,
and the air spreads the blue.

Narrator: The sun goes down.

## list: What stays
- 🔵 Blue light
- 🔴 Red light

Blue light goes everywhere. Red light goes straight on.

mia: Even at night?
`;
/** Who says what, one entry per turn. */
const turns = (source: string) => planned(source).plan.words.reduce<string[]>((all, { w, who = "" }, i, words) => {
  if (i && who === (words[i - 1].who ?? "")) all[all.length - 1] += ` ${w}`;
  else all.push(`${who}> ${w}`);
  return all;
}, []);

describe("a line that begins with a name", () => {
  it("is spoken by that person, up to the next name or paragraph", () => {
    assert.deepEqual(turns(porch()), [
      "> It is a warm evening.",
      "Mia> Grandpa, why is the sky blue?",
      "Grandpa> Because sunlight carries every colour. It runs into the air, and the air spreads the blue.",
      "> The sun goes down. Blue light goes everywhere. Red light goes straight on.",
      "Mia> Even at night?",
    ]);
  });
  it("may look like it does in a play", () => {
    const said = (line: string) => turns(`---\nvoices: Ana = af_bella, Ben = bm_george\n---\n## title: Rain\n\nBen: Hm.\n\n${line}\n`).at(-1);
    for (const line of ["Ana: Hi there.", "ANA: Hi there.", "**Ana**: Hi there.", "*Ana:* Hi there.", "🐻 Ana: Hi there.", "Ana (whispering): Hi there.", "Ana, laughing: Hi there.", "[Ana] Hi there.", "[Ana]: Hi there.", '"Ana": Hi there.', "> Ana: Hi there.", "Ana:\nHi there.", "Ana:\n\nHi there.", "{pause 1} Ana: Hi there."]) assert.equal(said(line), "Ana> Hi there.", line);
    // names come in all forms
    for (const name of ["Ana Maria", "José", "Dr. Lee", "Anne-Marie", "O'Neil", "R2-D2", "The Fox"]) {
      const { plan, codes } = planned(`---\nvoice: calm-narrator\nvoices: ${name} = af_bella, Ana = am_puck\n---\n## title: Rain\n\nRemember this: it rains.\n\n${name}: Hello.\n\nAna: Hi.\n`);
      assert.deepEqual([plan.words.find(({ w }) => w === "Hello.")!.who, codes.includes("speaker")], [name, false], name);
    }
    // her name in a sentence is none of her turns
    for (const line of ["Ana says: Hi there.", "Anabel: Hi there.", "Ana Hi there.", "Ana, who had waited all day at the door, said: Hi there."]) assert.equal(said(line), `> ${line}`, line);
  });
  it("is text like any other when nobody has that voice", () => {
    assert.match(turns(porch("look: daylight")).join(" "), /evening\. Mia: Grandpa, why/);
    // one behind the other on one line
    assert.deepEqual(turns(porch().replace("It is a warm evening.", "It is a warm evening. Mia: Look up! Grandpa: Where?")).slice(0, 3), ["> It is a warm evening.", "Mia> Look up!", "Grandpa> Where?"]);
    // in the middle of a sentence it is no turn
    assert.deepEqual(turns(porch().replace("It is a warm evening.", "One wish of Mia: a warm evening.")).slice(0, 1), ["> One wish of Mia: a warm evening."]);
  });
  it("gets a hint when a name is left without a voice, and when a voice never speaks", () => {
    const hints = (source: string) => planned(source).problems.filter(({ code }) => code === "speaker").map(({ message, fix }) => `${message}. ${fix}`);
    assert.deepEqual(hints(porch()), []);
    // two names once each may be "Pros:" and "Cons:"
    assert.deepEqual(hints(porch("look: daylight")), []);
    const [none, ...others] = hints(porch("look: daylight").replace("mia:", "Mia:"));
    assert.match(none, /^"Mia:" and "Grandpa:" are read aloud.*voices: Mia = \w+, Grandpa = \w+$/);
    assert.deepEqual(others, []);
    assert.match(hints(porch("voices: Mia = af_bella")).join(), /^"Grandpa:" is read aloud.*voices: Mia = af_bella, Grandpa = \w+$/);
    assert.match(hints(porch("voices: Mia = af_bella, Grandpa = bm_george, Tom = am_puck")).join(), /^Tom has a voice and never speaks/);
    // what many people write before a colon is no name
    assert.deepEqual(hints("## title: One\n\nRemember: lock the door.\n\nQuestion: who has the key?\n\nQuestion: where is the lock?\n"), []);
    assert.deepEqual(hints("## list: Rent\n- ➕ Freedom\n\nPros: you have your freedom.\n\nCons: you have no garden.\n\n## list: Buy\n- ➖ A loan\n\nPros: you have a garden.\n\nCons: you have a loan.\n"), []);
    assert.deepEqual(hints(porch().replace("It is a warm evening.", "Question one: is it warm?\n\nCorrect: it is.")), []);
    // a turn that nobody takes, and names that look like a turn
    const wrong = (line: string) => hints(porch().replace("The sun goes down.", `The sun goes down.\n\n${line}`)).join();
    assert.match(wrong("Mia:"), /^Mia has a turn and says nothing/);
    assert.match(wrong("Mia — Good night."), /^"Mia —" is read aloud.*write "Mia: \.\.\."/);
    assert.match(wrong("Mia - look at that!"), /^"Mia —" is read aloud/);
    assert.equal(wrong("Mia — the younger one — goes in."), "");
    for (const slip of ["Mina: Good night!", "[Mina] Good night!"]) assert.match(wrong(slip), /^"Mina" is read aloud like any other word, for nobody of that name has a voice\. if it is Mia's turn, write "Mia: \.\.\."$/, slip);
    for (const both of ["Mia and Grandpa", "Mia & Grandpa", "Mia, Grandpa", "Mia/Grandpa", "Little Mia"]) assert.match(wrong(`${both}: Good night!`), new RegExp(`^"${both}:" is read aloud like any other word\\. a turn begins with one name`), both);
    assert.equal(wrong("However, dear friends: Good night!"), "");
    assert.match(wrong("Old man: Good night!\n\nMia: Hm.\n\nOld man: Yes."), /^"Old man:" is read aloud/);
  });
  it("sounds like that person only", () => {
    const hints = (head: string) => planned(porch(head)).problems.filter(({ code }) => code === "speaker").map(({ message, fix }) => `${message}. ${fix}`).join();
    // curious-host is the narrator of an engaging video, and calm-narrator is bm_george
    assert.match(hints("approach: engaging\nvoices: Mia = af_bella, Grandpa = curious-host"), /^the narrator and Grandpa have the same voice\. give one of them another, such as /);
    assert.match(hints("voice: calm-narrator\nvoices: Mia = af_bella, Grandpa = bm_george"), /^the narrator and Grandpa have the same voice/);
    assert.match(hints("voices: Mia = af_bella, Grandpa = af_bella"), /^Mia and Grandpa have the same voice/);
    assert.match(hints("voice: none\nvoices: Mia = af_bella, Grandpa = bm_george"), /^voice: none silences Mia and Grandpa, too/);
    // a drum roll is nobody's voice
    assert.equal(planned("---\nvoice: curious-host\nvoices: Ana = af_bella, Ben = curious-host\n---\n## title: Rain\n\nAna: Why?\n\n{sound: drum} {pause 1}\n\nBen: Because.\n").codes.includes("speaker"), false);
    // the narrator may be named there, too
    const { video, problems } = planned(porch("voices: Narrator = documentary-guide, Mia = af_bella, Grandpa = bm_george"));
    assert.deepEqual([video.settings.voice, video.cast.map(({ name }) => name), problems.filter(({ code }) => code === "speaker")], ["documentary-guide", ["Mia", "Grandpa"], []]);
  });
  it("needs a voice that can be one", () => {
    const wrong = (voices: string) => errors(porch(`voices: ${voices}`)).join("\n");
    assert.match(wrong("Mia, Grandpa"), /voices: "Mia" is not a speaker with a voice Fix: write: voices: Ana = /);
    assert.match(wrong("Mia = af_bella, mia = bf_emma"), /mia has two voices/i);
    for (const voice of ["curious-host", "af_bella*0.6+af_sky*0.4", "timbre=am_michael;pitch=-1.6;pace=-0.6", "timbre=af_bella; pitch=+1.6"]) assert.equal(wrong(`Mia = ${voice}, Grandpa = bm_george`), "", voice);
  });
});

describe("a conversation", () => {
  it("has captions of one speaker at a time, and names them in the files", () => {
    const { plan } = planned(porch());
    for (const { words } of plan.captions) assert.equal(new Set(words.map(({ who }) => who)).size, 1, words.map(({ w }) => w).join(" "));
    for (const text of [toSrt(plan), toVtt(plan)]) {
      assert.match(text, /\nMia: Grandpa, why is the sky blue\?\n/);
      assert.equal(text.match(/^Grandpa: /gm)!.length, 1, "only where the turn begins");
      assert.match(text, /\nNarrator: The sun goes down\.\n/);
      assert.match(text, /\nIt is a warm evening\.\n/);
    }
  });
  it("on a stage is neither a metaphor without a map nor a picture that stands still", () => {
    assert.deepEqual(planned(porch()).codes.filter((code) => /ground|still/.test(code)), []);
    assert.ok(planned(porch("voices: Mia = af_bella, Grandpa = bm_george\nmetaphor: a porch")).codes.includes("ground"), "unless it says that it is one");
  });
  it("opens well if the first one to speak gets to the point", () => {
    const hooks = (first: string) => planned(`---\nvoices: Mia = af_bella, Grandpa = bm_george\n---\n## stage: On the porch\n- 👧 Mia at 28\n- 👴 Grandpa at 72\n\nMia: ${first}\n\nGrandpa: ${"That is a very long story, and it began a long time ago. ".repeat(4)}\n`).codes.filter((code) => code === "hook");
    assert.deepEqual(hooks("Why is the sky blue?"), []);
    assert.deepEqual(hooks("I have been thinking about this for a long time. ".repeat(6)), ["hook"]);
  });
  it("has the name of whoever speaks above the words, unless they stand on the stage", drawing, async () => {
    const { video, plan } = planned(porch().replace("- 👴 Grandpa at 72\n", ""));
    const composer = await Composer.open(video, plan, 640, 360);
    const above = (word: string) => {
      composer.draw(plan.words.find(({ w }) => w === word)!.s + 0.1);
      const caption = composer.pen.drawn.filter(({ layer, kind }) => layer === "caption" && kind === "text");
      const line = caption.find(({ text }) => text === word)!;
      return caption.filter(({ y, h }) => y + h <= line.y + 1).map(({ text }) => text);
    };
    assert.deepEqual(["warm", "blue?", "sunlight", "everywhere.", "Even"].map(above), [[], [], ["Grandpa"], [], ["Mia"]]);
  });
  it("moves whoever speaks", drawing, async () => {
    /** How much the picture of somebody changes while a sentence is spoken. */
    const change = async (head: string, icon: string, from: string, to: string) => {
      const { video, plan } = planned(porch(`${head}\ncaptions: off`));
      const composer = await Composer.open(video, plan, 640, 360);
      const [a, b] = [plan.words.find(({ w }) => w === from)!.s, plan.words.find(({ w }) => w === to)!.e];
      let [sum, before]: [number, Uint8ClampedArray | undefined] = [0, undefined];
      for (let t = a; t < b; t += 1 / 30) {
        composer.draw(t);
        const { x, y, w, h } = composer.pen.drawn.find(({ kind, text }) => kind === "icon" && text === icon)!;
        const k = 640 / composer.pen.W;
        const { data } = composer.surface.getContext("2d").getImageData(Math.round((x - 40) * k), Math.round((y - 40) * k), Math.round((w + 80) * k), Math.round((h + 80) * k));
        if (before?.length === data.length) sum += data.reduce((n, x, i) => n + Math.abs(x - before![i]), 0);
        before = data;
      }
      return sum;
    };
    const cast = "voices: Mia = af_bella, Grandpa = bm_george";
    const [speaks, listens] = [await change(cast, "👧", "why", "blue?"), await change(cast, "👴", "why", "blue?")];
    assert.ok(speaks > listens * 1.5, `${speaks} and ${listens}`);
  });
  it("is written with its names on a page, where they do not count as words", drawing, async () => {
    const folder = temporary();
    const file = join(folder, "porch.mp4");
    spawnSync(ffmpegPath(), ["-f", "lavfi", "-i", "color=c=teal:s=64x36:r=5:d=20", "-y", file], { windowsHide: true });
    const { video, plan } = planned(porch());
    await writePage([{ video, plan, file }], join(folder, "page"), "On the porch");
    const page = readFileSync(join(folder, "page/index.html"), "utf8");
    assert.match(page, /<p>It is a warm evening\.<\/p><p><b>Mia:<\/b> Grandpa, why is the sky blue\?<\/p><p><b>Grandpa:<\/b> Because/);
    const starts = JSON.parse(/data-words="(\[[^"]*\])"/.exec(page)?.[1] ?? /(\[(?:\d+(?:\.\d+)?,){20,}[\d.]+\])/.exec(page)![1]) as number[];
    assert.equal(starts.length, plan.words.length);
    // the player lights up a word by its place among these
    const text = /<ol class="nv-said".*?<\/ol>/s.exec(page)![0];
    const words = [...text.matchAll(/<p>(.*?)<\/p>/g)].flatMap(([, inner]) => inner.replace(/<b>.*?<\/b>/g, "").replace(/<[^>]+>/g, "").split(/[ \n]+/).filter(Boolean));
    assert.deepEqual(words, plan.words.map(({ w }) => w));
  });
});
