// What the actors of a cartoon scene do, read from what is drawn.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { createSurface } from "../narrated-video/scripts/lib/canvas.ts";
import { Composer } from "../narrated-video/scripts/lib/compose.ts";
import { PICTURES, loadIcons } from "../narrated-video/scripts/lib/icons.ts";
import { lintPicture } from "../narrated-video/scripts/lib/lint.ts";
import { Problems } from "../narrated-video/scripts/lib/problems.ts";
import { bottomOf } from "../narrated-video/scripts/lib/scenes/figure.ts";
import { BACKDROPS } from "../narrated-video/scripts/lib/styles.ts";
import { drawing, planned, staged, temporary } from "./tools.ts";

type Place = { x: number; y: number };
const apart = (a?: Place, b?: Place) => Math.hypot(a!.x - b!.x, a!.y - b!.y);

describe("on stage", drawing, async () => {
  const play = drawing.skip ? undefined! : await staged(`## stage: The door
bg: street
- 🙂 Sam at 20
- 🧢 Cap on Sam
- 🚪 Door at 80
- 🔑 Key at 50,30 hidden

Sam wears a cap, and he looks at the door. {Sam: to 60} Now Sam walks. {Key: show} Here is a key. {Key: to Sam} Sam takes it. {Sam: say "Thanks!"} {Door: stamp "Open"} The door is open now, and that was all.

## stage: Later
bg: night
- 🚪 Door at 30
- 🙂 Sam at 80

Sam has gone through the door.
`);
  const [first, second] = play?.scenes ?? [];
  const [early, late] = [first?.start + 1, first?.end - 0.1];
  const { where } = play ?? {};

  it("what is worn goes where its wearer goes", () => {
    assert.ok(where("🙂", late)!.x - where("🙂", early)!.x > 500, "Sam has walked");
    const gap = (t: number) => [where("🧢", t)!.x - where("🙂", t)!.x, where("🧢", t)!.y - where("🙂", t)!.y];
    const [a, b] = [gap(early), gap(late)];
    assert.ok(Math.abs(a[0] - b[0]) < 12 && Math.abs(a[1] - b[1]) < 12, `${a} and then ${b}`);
    assert.ok(a[1] < 0, "a cap is on top");
  });
  it("what is hidden comes with its mark, and what is given arrives", () => {
    assert.equal(where("🔑", early), undefined);
    assert.ok(where("🔑", late));
    assert.ok(apart(where("🔑", late), where("🙂", late)) < 360, `the key is ${apart(where("🔑", late), where("🙂", late)).toFixed(0)} away from Sam`);
  });
  it("an emoji without a name has no label, is found by its picture, and keeps its place in the next scene", async () => {
    const trees = (places: number[]) => places.map((x) => `- 🌳 at ${x}\n`).join("");
    const { scenes, codes, composer, all, where } = await staged(`## stage: Now\nbg: street\nworld: real\n${trees([10, 35])}- ☀️ at 70,20\n- 🐿️ hidden\n\nTwo trees stand here. {☀️: to 40,20} The sun goes on its way. {🐿️: show} And somebody lives here, too.\n\n## stage: Then\nbg: night\nworld: real\n${trees([12, 60])}\nThe trees are still here in the night.\n`);
    assert.deepEqual(codes, []);
    const [first, second] = scenes;
    assert.ok(where("☀️", first.start + 1)!.x - where("☀️", first.end - 0.2)!.x > 400, "the sun has moved");
    assert.ok(!where("🐿️", first.start + 1) && where("🐿️", first.end - 0.2), "shown by its mark");
    const said = () => composer.pen.drawn.filter(({ kind, layer }) => kind === "text" && layer !== "caption").map(({ text }) => text);
    composer.draw(first.end - 0.2);
    assert.deepEqual(said(), ["Now", "For real"]);
    // each tree goes to its own new place, and neither of them comes or goes
    const [before, after] = [first.end - 0.05, second.end - 0.2].map((t) => all("🌳", t).map(({ x }) => x));
    for (const t of [second.start, second.start + 0.1, second.start + 0.2, second.start + 0.4]) {
      const now = all("🌳", t).map(({ x }) => x);
      assert.equal(now.length, 2, `${now.length} trees at ${t}`);
      now.forEach((x, i) => assert.ok(x >= Math.min(before[i], after[i]) - 3 && x <= Math.max(before[i], after[i]) + 3, `${x} is not between ${before[i]} and ${after[i]}`));
    }
  });
  it("what somebody carries is in their hand, a hat on the head and a badge on the chest", async () => {
    const { video, plan } = planned("## stage: Out\nbg: street\n- 🙂 Sam at 30\n- 🔑 Key on Sam\n- 👑 Crown on Sam\n- 📛 Badge on Sam\n\nSam has a key. {Sam: say \"Look!\"} And there it is, up in the air. {pause 2} Then it goes down again.\n");
    const composer = await Composer.open(video, plan, 192, 108);
    const at = (t: number, icon: string) => {
      composer.draw(t);
      const d = composer.pen.drawn.find((x) => x.kind === "icon" && x.text === icon)!;
      return [d.x + d.w / 2, d.y + d.h / 2];
    };
    const said = video.scenes[0].items[0].acts[0].t;
    const [head, key, crown, badge] = ["🙂", "🔑", "👑", "📛"].map((icon) => at(said - 0.1, icon));
    assert.ok(key[0] > head[0] + 90 && key[1] > head[1] + 150, `the key at ${key} is beside the body of whoever has their head at ${head}`);
    assert.ok(Math.abs(crown[0] - head[0]) < 5 && crown[1] < head[1] - 80, "the crown is on top");
    assert.ok(Math.abs(badge[0] - head[0]) < 5 && badge[1] > head[1] + 100, "the badge is on the chest");
    assert.ok(at(said + 0.6, "🔑")[1] < key[1] - 60, "the key goes up with the arm");
  });
  it("whoever stands outside is not seen, walks in, and walks out again", async () => {
    const { video, plan, codes } = planned("## stage: In and out\nbg: street\n- 🙂 Sam at 40\n- 🦝 Raccoon at -10\n- 🔑 Key on Raccoon\n\nSam waits. {Raccoon: to 75} In comes the raccoon, with a key. {pause 1} It looks around. {pause 1} {Raccoon: to 110} And off it goes. {pause 2}\n");
    assert.deepEqual(codes, []);
    const composer = await Composer.open(video, plan, 192, 108);
    const [enters, leaves] = video.scenes[0].items[1].acts.map((act) => act.t);
    const seen = (t: number) => {
      composer.draw(t);
      return composer.pen.drawn.filter((d) => ["🦝", "🔑", "Raccoon", "Key"].includes(d.text) && d.alpha > 0.05 && d.x + d.w > 0 && d.x < 1920).length;
    };
    assert.deepEqual([seen(enters - 0.1), seen(enters + 2), seen(leaves + 2)], [0, 4, 0]);
    const problems = new Problems();
    lintPicture(composer, problems);
    assert.deepEqual(problems.list.filter((x) => x.code === "overlap"), [], "walking past Sam is no overlap");
    assert.deepEqual(planned("## stage: Forgotten\nbg: street\n- 🙂 Sam at 40\n- 🦝 Raccoon at 110\n\nSam waits for the raccoon, and waits.\n").codes, ["outside"], "who never comes in is told");
  });
  it("whoever is hidden at first in the next scene does not stay from the last one", async () => {
    const { video, plan } = planned("## stage: One\nbg: room\n- 🙂 Sam at 20\n- 🦝 Raccoon at 70\n\nBoth of them are here.\n\n## stage: Two\nbg: room\n- 🙂 Sam at 20\n- 🦝 Raccoon at 70 hidden\n\nNow Sam is alone for a while. {pause 1} {Raccoon: show} There it is again.\n");
    const composer = await Composer.open(video, plan, 192, 108);
    const there = (t: number) => {
      composer.draw(t);
      return composer.pen.drawn.some((d) => d.text === "🦝" && d.alpha > 0.05);
    };
    const [, two] = video.scenes;
    assert.deepEqual([there(two.start - 0.2), there(two.start + 1.2), there(two.end - 0.2)], [true, false, true]);
  });
  it("whoever goes into something is gone, and comes back when told to", async () => {
    const { scenes, codes, where } = await staged("## stage: In and out\nbg: street\nworld: real\n- 🙂 Sam at 20\n- 🚪 Door at 80\n\n{Sam: into Door} Sam goes in at the door. {pause 2} Nobody is here. {Sam: show} And there Sam is again.\n");
    const [{ start, end, items: [sam] }] = scenes;
    assert.deepEqual(codes, []);
    assert.ok(where("🙂", start + 0.05) && where("🙂", end - 0.1));
    assert.equal(where("🙂", sam.acts[1].t - 0.1), undefined);
  });
  it("what is put on a portrait leaves the face free, and a hat sits on the head", async () => {
    const people = { Pia: ":art/person,framing=portrait,hold=none:", Ada: ":art/film-star:" };
    const { scenes, where } = await staged(`## stage: Two portraits
- ${people.Pia} Pia at 30 size 2
- 🎩 Hat on Pia
- 🔑 Key on Pia
- ${people.Ada} Ada at 70 size 2
- 👑 Crown on Ada
- 🌹 Rose on Ada

Pia has a hat and a key, and Ada has a crown and a rose. {pause 2}
`);
    const seen = (icon: string) => where(icon, scenes[0].end - 0.1)!;
    for (const [name, icon] of Object.entries(people)) {
      const who = seen(icon), [hat, thing] = (name === "Pia" ? ["🎩", "🔑"] : ["👑", "🌹"]).map(seen);
      // the chin is a little below the middle of the picture
      assert.ok(thing.y - thing.size / 2 > who.y + who.size * 0.1 && thing.y + thing.size / 2 < who.y + who.size / 2, `${name}: something is over the face, or hangs out of the picture`);
      assert.ok(Math.abs(hat.y - who.y + who.size * 0.45) < who.size * 0.15 && Math.abs(hat.x - who.x) < who.size * 0.1, `${name}: the hat is not on the head`);
    }
  });
  it("what is hidden at first can come, go and come again", async () => {
    const { scenes, where } = await staged("## stage: Now you see it\nbg: room\n- 🙂 Sam at 20\n- 🐇 Rabbit at 70 hidden\n\nThis is Sam. {Rabbit: show} Here is a rabbit. {Rabbit: hide} Now it is gone. {Rabbit: show} And here it is again.\n");
    const { cue: come, acts: [{ t: go }, { t: again }] } = scenes[0].items[1];
    assert.deepEqual([come - 0.1, go - 0.1, again - 0.1, scenes[0].end - 0.1].map((t) => Boolean(where("🐇", t))), [false, true, false, true]);
  });
  it("whoever stops in front of something has their name next to its name", async () => {
    const { scenes, where } = await staged("## stage: One small counter\nbg: kitchen\n- 🧑‍🍳 Cook at 30\n- 🍽️ Counter at 60\n- 🚪 Pantry at 85\n\n{Cook: to Counter} The cook goes to the counter. {pause 2} And that is that.\n");
    const [cook, counter] = ["Cook", "Counter"].map((name) => where(name, scenes[0].end - 0.1)!);
    assert.ok(Math.abs(cook.x - counter.x) >= (cook.w + counter.w) / 2 || Math.abs(cook.y - counter.y) >= (cook.h + counter.h) / 2, `${JSON.stringify(cook)} ${JSON.stringify(counter)}`);
  });
  it("without a place there is a floor as soon as somebody stands on it", async () => {
    const floor = async (at: string) => {
      const { scenes, composer } = await staged(`## stage: Nowhere\nworld: real\n- 🐢 Tortoise at ${at}\n\nThis is a tortoise.\n`);
      composer.draw(scenes[0].end - 0.1);
      const [above, below] = [0.6, 0.98].map((y) => [...composer.surface.getContext("2d").getImageData(3, Math.round(composer.surface.height * y), 1, 1).data].slice(0, 3));
      return above.reduce((sum, x, i) => sum + Math.abs(x - below[i]), 0) > 30;
    };
    assert.deepEqual([await floor("50"), await floor("50,40")], [true, false]);
  });
  it("the title of the first scene is a headline, and later ones are smaller", async () => {
    const { scenes, where } = await staged("## stage: Who looks it up?\nbg: room\n- 🙂 Sam at 20\n\nThis is Sam.\n\n## stage: Then it goes on\nbg: room\n- 🙂 Sam at 60\n\nThere is Sam.\n");
    assert.ok(where("Who looks it up?", 0.02)!.h > where("Then it goes on", scenes[1].end - 0.1)!.h * 1.4);
  });
  it("of two who go to the same place together, neither hides the other", async () => {
    const { scenes, where } = await staged("## stage: Off to the door\nbg: street\n- 🙂 Sam at 12\n- 🚪 Door at 82\n- 🦝 Thief at 40\n- 🔑 Password at 40,35\n\nThis is Sam. {Thief: to Door} {Password: to Door} Off he goes to the door. {pause 2} And in.\n");
    const [thief, key] = ["🦝", "🔑"].map((icon) => where(icon, scenes[0].end - 0.1));
    assert.ok(apart(thief, key) > (thief!.w + key!.w) * 0.4, `thief at ${thief!.x}, key at ${key!.x}`);
  });
  it("what hovers hides neither a head nor the title", async () => {
    const { scenes, where } = await staged("## stage: Now add a doorman\nbg: room\n- 🙂 Sam at 20\n- 🚪 Door at 55\n- 📱 Phone at 25,40\n\nSam has a door, and a phone.\n");
    const t = scenes[0].end - 0.1;
    const [phone, head, title] = [where("📱", t)!, where("🙂", t)!, where("Now add a doorman", t)!];
    for (const other of [head, title]) assert.ok(Math.abs(phone.x - other.x) > (phone.w + other.w) * 0.44 || Math.abs(phone.y - other.y) > (phone.h + other.h) * 0.48, `phone ${JSON.stringify(phone)} and ${JSON.stringify(other)}`);
  });
  it("whoever has feet stays on the ground, also when they go to something in the air, and what hovers steps aside for their face", async () => {
    const { scenes, where } = await staged("## stage: The rule\nbg: room\n- 👷 Worker at -10\n- 📦 Box at 75,40\n- ✉️ Letter at 50,60 hidden\n\n{Worker: to Box} The worker goes to the box. {Letter: show} And there is a letter. {pause 2} That is all.\n");
    const t = scenes[0].end - 0.1;
    const [worker, box, letter] = ["👷", "📦", "✉️"].map((icon) => where(icon, t)!);
    assert.ok(Math.abs(worker.y - where("👷", scenes[0].start + 1)!.y) < 25, "as high as on the way");
    assert.ok(worker.y > box.y + 40 && Math.abs(worker.x - box.x) < (worker.w + box.w) * 0.6, "below the box, and near it");
    assert.ok(Math.abs(letter.x - worker.x) > (letter.w * 0.9 + worker.w * 0.6) / 2, `letter at ${letter.x}, worker at ${worker.x}`);
  });
  it("a way takes as long as the mark says", async () => {
    const film = (deed: string) => staged(`## stage: Here\nbg: street\n- 🦊 Fox at 15\n- 🚪 Door at 85\n- 🎈 Balloon at 45,20\n\n{${deed}} Here it goes, all of the way from here to there, and that takes quite a while, as everybody can see.\n`);
    /** Where it is some seconds after it has set out, and how long the mark says that it takes. */
    const way = async (deed: string, after: number[], what = "🦊") => {
      const { scenes: [{ items }], where, codes } = await film(deed);
      const act = items.flatMap(({ acts }) => acts)[0];
      assert.deepEqual(codes.filter((code) => /^(?:mark|rush)$/.test(code)), [], deed);
      return { long: act.long, x: after.map((t) => where(what, act.t + t)?.x) };
    };
    const [usual, slow] = [await way("Fox: to Door", [1, 2, 4.2]), await way("Fox: to Door in 4 s", [1, 2, 4.2])];
    assert.deepEqual([usual.long, slow.long], [undefined, 4]);
    assert.ok(Math.abs(usual.x[1]! - usual.x[2]!) < 1 && Math.abs(slow.x[2]! - usual.x[2]!) < 1, "both get there");
    assert.ok(slow.x[0]! < slow.x[1]! - 200 && slow.x[1]! < slow.x[2]! - 400, `${slow.x}`);
    const [from] = (await way("Fox: to 15", [1])).x;
    assert.ok(Math.abs((slow.x[1]! - from!) / (slow.x[2]! - from!) - 0.5) < 0.05, "half of the way in half of the time");
    // the same with what flies, with other words for it, and until somebody is through the door
    assert.ok((await way("Balloon: to 80,20 in 4 s", [2], "🎈")).x[0]! < (await way("Balloon: to 80,20", [2], "🎈")).x[0]! - 200);
    for (const [deed, long] of Object.entries({ "Fox: walks slowly to 60": 4, "Fox: to 60 slowly": 4, "Fox: goes to the left of Door over 3 s": 3, "Fox: leaves in 2.5 seconds": 2.5, "Fox: takes Balloon in 2 s": 2 })) assert.equal((await way(deed, [1])).long, long, deed);
    assert.deepEqual([await way("Fox: into Door", [3]), await way("Fox: into Door in 4 s", [3])].map(({ x: [x] }) => x === undefined), [true, false]);
    // nothing of it is lost without a word
    const said = (kind: string, deed: string) => planned(`## ${kind}\n- 🦊 Fox at 15\n- 🚪 Door at 85\n\nHere it is. {${deed}} And there it goes, all of the way.\n`).problems.filter(({ code }) => code === "mark").map(({ message }) => message);
    assert.deepEqual(said("stage: Here\nbg: street", "Fox: to 60 in 90 s"), ["{Fox: to 60 in 90 s} is no valid move"]);
    assert.deepEqual(said("stage: Here\nbg: street", "Fox: hops in 2 s"), ['{Fox: hops in 2 s}: "in 2 s" changes nothing']);
    const board = planned("## board: Here\n- 📥 To do\n- ✅ Done\n- 🔑 Key in To do\n\nHere is the key. {Key: to Done in 2 s} And now it is done.\n");
    assert.deepEqual(board.problems.filter(({ code }) => code === "mark").map(({ message }) => message), ['{Key: to Done in 2 s}: "in 2 s" changes nothing']);
  });
  it("what is larger than somebody stays behind them, and whatever steps far aside is told, with a way to keep it", async () => {
    /** Where the moon ends up, from 0 to 100, and what the check says about it. */
    const moon = async (lines: string, marks = ["", ""]) => {
      const { scenes, where, composer } = await staged(`## stage: The moon\nbg: room\n${lines}\n\n${marks[0]}Here we are, and we look up at the sky. ${marks[1]} And so it goes on, and on, until the end of it.\n`);
      const problems = new Problems();
      lintPicture(composer, problems);
      const place = scenes[0].items.find(({ icon }) => icon === ":art/moon:")!.at![0];
      const x = (where(":art/moon:", scenes[0].end - 0.1)!.x - 50) / 18.2;
      return [Math.abs(x - place) < 0.5 ? "there" : "aside", ...problems.list.filter(({ code }) => code === "place").map(({ message, fix }) => `${message.replace(/^.* not at /, "")}: ${fix}`)];
    };
    const [large, small, here, comes, walk] = ["- :art/moon: at 70,35 size 3", "- :art/moon: at 70,55", "- 🙂 Sam at 70", "- 🙂 Sam at 10", ["", "{Sam: to 70}"]];
    assert.deepEqual(await moon(`${large}\n${here}`), ["there"], "he stands in front of it");
    assert.deepEqual(await moon(`${large}\n${comes}`, walk), ["there"], "he comes, and stands in front of it");
    assert.deepEqual(await moon(`${here}\n${large}`), ["aside", '70,35, where it would hide "Sam": list it before "Sam", who then stands in front of it']);
    assert.deepEqual(await moon(`${comes}\n${large}`, walk), ["aside", '70,35, where it would hide "Sam": list it before "Sam", who then stands in front of it, or keep it there with {moon: to 70}']);
    for (const name of ["moon", "#2"]) assert.deepEqual(await moon(`${comes}\n${large}`, [`{${name}: to 70} `, walk[1]]), ["there"]);
    assert.deepEqual(await moon(`${small}\n${comes}`, walk), ["aside", '70,55, where "Sam" would hide it: give one of them another place, or keep it there with {moon: to 70}']);
    assert.deepEqual(await moon(`- :art/moon: The full moon at 70,35 size 2\n${here}`), ["aside", '70,35, where "Sam" would hide its name: leave its name out, or give one of them another place']);
    // a step that nobody notices is not worth a word
    assert.deepEqual(await moon("- 🙂 Sam at 40\n- :art/moon: at 62,55"), ["there"]);
  });
  it("a name that something else covers is told, and what covers it is called by its own name", async () => {
    const covered = async (actors: string, text: string) => {
      const { video, plan } = planned(`---\nvoice: none\n---\n## stage: A\nbg: room\n${actors}\n\n${text}\n`);
      const problems = new Problems();
      lintPicture(await Composer.open(video, plan, 640, 360), problems);
      return problems.list.filter(({ code }) => code === "overlap").map(({ message }) => message.replace(/ at \d.*/, ""));
    };
    const box = (at: string) => covered(`- 🚪 Door at 50\n- 📦 Box at ${at}`, "There is a door, and a box.");
    assert.deepEqual([(await box("51,88")).length, (await box("80")).length], [1, 0]);
    assert.deepEqual(await covered("- :art/spy,head=fox: Pip at 50\n- 📦 Box at 51,88", "There is Pip, and a box."), ['"Box" lies on "Pip"']);
    const given = "- :art/spy,hold=none: Pip at 30\n- :art/pirate,hold=none: Vic at 70\n- :art/key: Key on Vic size 1.3";
    assert.deepEqual(await covered(given, "Vic has a key. {Key: to Pip} {pause 1.5} Now Pip has it."), [], "it is in a hand");
  });
  it("the name of what hovers is not on a face, wherever it goes", async () => {
    const { scenes, where } = await staged("## stage: Above a head\nbg: street\n- 🙂 Sam at 50\n- 💨 Air at 72,30\n- 🔵 Blue wiggle at 10,30\n\nThis is Sam. {Blue wiggle: to Air} The wiggle flies to the air. {pause 2} And there it is.\n");
    const t = scenes[0].end - 0.1;
    const [name, head] = [where("Blue wiggle", t)!, where("🙂", t)!];
    assert.ok(Math.abs(name.x - head.x) > (name.w + head.w) / 2 || Math.abs(name.y - head.y) > (name.h + head.h) / 2, `the name is at ${JSON.stringify(name)}, the head at ${JSON.stringify(head)}`);
  });
  it("the names of two neighbours neither hop nor pop up once one has gone round the other", async () => {
    const { scenes: [scene], composer } = await staged(`## stage: The moon
- :art/earth: Planet Earth at 52,50 size 0.7
- :art/moon: Our moon at 60,54 size 0.5

The moon goes around. {Our moon: orbit Planet Earth in 2 s} It takes two seconds for one whole turn, and then it stops, and the film goes on.
`);
    const [{ t, long }] = scene.items[1].acts;
    const names = (t: number) => {
      composer.draw(t);
      return ["Planet Earth", "Our moon"].map((name) => composer.pen.drawn.find(({ kind, text, layer }) => kind === "text" && text === name && layer !== "caption"));
    };
    let [earth, moon] = names(t + long! - 0.1);
    for (let i = -2; i < 15; i++) {
      const [e, m] = names(t + long! + i / 30);
      assert.ok(Math.abs(e!.x - earth!.x) < 15, `the name of the Earth hops by ${(e!.x - earth!.x).toFixed(0)} at frame ${i}`);
      assert.ok(Math.abs((m?.alpha ?? 0) - (moon?.alpha ?? 0)) < 0.4, `the name of the moon changes from ${moon?.alpha ?? 0} to ${m?.alpha ?? 0} at frame ${i}`);
      [earth, moon] = [e, m];
    }
    assert.ok(moon!.alpha > 0.95 && moon!.x > earth!.x + earth!.w, "both can be read in the end");
  });
  it("what flies to something stops next to it, but above the head of whoever stands there", async () => {
    const { scenes, where } = await staged("## stage: Above a head\nbg: garden\n- 🧒 Kid at 50\n- 💨 Air at 80,55\n- 🔵 Wiggle at 30,30\n\nThis is a kid. {Wiggle: to Air} The wiggle flies to the air. {pause 2} And there it stays.\n", "vertical");
    const [ball, head, air] = ["🔵", "🧒", "💨"].map((icon) => where(icon, scenes[0].end - 0.1)!);
    assert.ok(ball.y + ball.h / 2 < head.y - head.h * 0.35, `the ball is at ${JSON.stringify(ball)}, the head at ${JSON.stringify(head)}`);
    assert.ok(apart(ball, air) < (ball.w + air.w) * 0.8, `the ball is at ${JSON.stringify(ball)}, the air at ${JSON.stringify(air)}`);
  });
  it("the name of what is in a hand stands beside the name of whoever holds it: standing, walking and at the edge", async () => {
    const { scenes: [scene], composer } = await staged("## stage: Both hands full\nbg: street\n- 🙂 Alexandra at 90\n- 🔑 Golden key on Alexandra\n- 📱 Telephone on Alexandra\n\nHer hands are full. {pause 1} {Alexandra: to 40} She walks to the middle. {pause 2} {Alexandra: to 97} And back to the edge. {pause 2}\n");
    for (let t = scene.start + 0.5; t < scene.end - 0.2; t += 0.1) {
      composer.draw(t);
      const [key, holder, phone] = ["Golden key", "Alexandra", "Telephone"].map((name) => composer.pen.drawn.find(({ kind, text }) => kind === "text" && text === name)!);
      const gaps = [holder.x - key.x - key.w, phone.x - holder.x - holder.w];
      assert.ok(gaps.every((gap) => gap > 20), `at ${t.toFixed(1)} the names are ${gaps.map(Math.round)} apart`);
      assert.ok(key.x > 0 && phone.x + phone.w < 1920, "all of them in the picture");
    }
  });
  it("a verdict is stamped on the thing it is about", () => {
    assert.equal(where("OPEN", early), undefined);
    assert.ok(apart(where("OPEN", late), where("🚪", late)) < 100);
  });
  it("speech comes at its word and goes again", () => {
    const { t } = first.items[0].acts.find((act) => act.verb === "say")!;
    assert.equal(where("Thanks!", t - 0.1), undefined);
    assert.ok(where("Thanks!", t + 0.6));
    assert.equal(where("Thanks!", t + 3), undefined);
  });
  it("whoever is in the next scene too starts from the same place", () => {
    for (const actor of ["🙂", "🚪"]) assert.ok(apart(where(actor, second.start - 0.02), where(actor, second.start + 0.04)) < 40, actor);
    assert.ok(where("🙂", second.end - 0.1)!.x > where("🚪", second.end - 0.1)!.x + 500, "and then takes the new one");
  });
  it("what grows or shrinks on the ground keeps standing on it", async () => {
    const { scenes: [scene], where } = await staged("## stage: Fire\nbg: street\n- 🔥 Fire at 30\n- 🌳 Tree at 60\n- 🐘 Ella at 85\n\nThere is a small fire. {Fire: grow 2} It gets larger. {Tree: shrink} The tree does not. {Ella: grow} And now look at Ella. {pause 1}\n");
    for (const [icon, k] of [["🔥", 2], ["🌳", 0.6], ["🐘", 1.5]] as const) {
      const [before, after] = [where(icon, scene.items[0].acts[0].t - 0.1)!, where(icon, scene.end - 0.2)!];
      // what is noted of a picture leaves out its rim
      const foot = (d: { y: number; h: number }) => d.y + ((bottomOf(icon) - 0.5) * d.h) / 0.84;
      assert.ok(Math.abs(after.h / before.h - k) < 0.05, `${icon} ${after.h / before.h}`);
      assert.ok(Math.abs(foot(after) - foot(before)) < 4, `${icon} stood at ${foot(before).toFixed(0)}, now at ${foot(after).toFixed(0)}`);
    }
  });
  it("whoever is there from the start is complete in the first picture after a cut", async () => {
    const { scenes: [, cut, soft], all } = await staged("## title: One\n\nHere we go.\n\n## stage: Kitchen\nenter: cut\n- 🙂 Sam at 30\n- 🐕 Dog at 60\n\nSam waits for the dog.\n\n## stage: Garden\n- 🦊 Fox at 30\n\nThe fox is late.\n");
    const seen = (icon: string, t: number) => all(icon, t).map(({ x, y, w, alpha }) => [Math.round(x), Math.round(y), Math.round(w), alpha])[0];
    for (const icon of ["🙂", "🐕"]) assert.deepEqual(seen(icon, cut.start + 0.001), seen(icon, cut.start + 0.8), icon);
    assert.notDeepEqual(seen("🦊", soft.start + 0.001), seen("🦊", soft.start + 0.8), "without a cut they arrive");
  });
  it("houses and trees stand there from the first frame on", async () => {
    // icons that nothing else in this file uses, because the first look at one is what counts
    await loadIcons(["🧱", "🛒"], "#000");
    for (const icon of ["🧱", "🛒"]) {
      const first = bottomOf(icon);
      assert.ok(first > 0.5 && first < 1, `${icon} ends at ${first} of its height`);
      assert.equal(bottomOf(icon), first);
    }
  });
  it("the picture behind them is there, whatever its file is called", async () => {
    const folder = temporary();
    const picture = createSurface(64, 36);
    const g = picture.getContext("2d");
    g.fillStyle = "#C81E1E";
    g.fillRect(0, 0, 64, 36);
    const file = await picture.encode("png");
    for (const name of ["photo", "dim room", "clear sky", "stars over the sea", "rooms to let", "titled page", "floor plan", "behind 0 doors"]) {
      writeFileSync(join(folder, `${name}.png`), file);
      const { video, plan } = planned(`---\nvoice: none\n---\n## stage\nbg: ${name}.png\n- 🙂 Sam at 20\n\nHere is Sam, with a picture behind them.\n`, join(folder, "film.md"));
      const composer = await Composer.open(video, plan, 320, 180);
      composer.draw(2);
      assert.deepEqual([...composer.surface.data().subarray((60 * 320 + 250) * 4, (60 * 320 + 250) * 4 + 3)], [200, 30, 30], name);
    }
  });
  it("everybody stands on the ground, in every place, and inside the picture", async () => {
    const places = Object.keys(BACKDROPS);
    const { scenes, where, codes, video } = await staged(places.map((place) => `## stage: ${place}\nbg: ${place}\n- 🙂 Sam at 0\n- 🐘 Ella at 50\n- 🔑 Key at 100\n\nSam and Ella have a key.\n`).join("\n"));
    assert.deepEqual(codes.filter((code) => code === "option" || code === "outside" || code === "overlap"), []);
    scenes.forEach((scene, i) => {
      const [sam, ella, key] = ["🙂", "🐘", "🔑"].map((actor) => where(actor, scene.end - 0.7)!);
      for (const actor of [sam, ella, key]) assert.ok(actor.x - actor.w / 2 >= -5 && actor.x + actor.w / 2 <= video.width + 5, `${places[i]}: ${actor.text} from ${actor.x - actor.w / 2} to ${actor.x + actor.w / 2}`);
      assert.ok(Math.abs(ella.bottom - key.bottom) < 90, `${places[i]}: the elephant ends at ${ella.bottom.toFixed(0)}, the key at ${key.bottom.toFixed(0)}`);
    });
  });
});

describe("a picture in code", drawing, () => {
  it("is drawn as a picture, two letters wide", async () => {
    const { scenes, composer } = await staged('## code: A cast\n```md\n- 🧑‍🍳 Cook at 18\n- xx Cook at 18\n```\n\nThis line has a cook in it. And this one has two letters.\n');
    composer.draw(scenes[0].end - 0.1);
    const written = composer.pen.drawn.filter((d) => d.kind === "text");
    assert.ok(written.every((d) => d.text.search(PICTURES) < 0), "no font has to know it");
    const [a, b, more] = written.filter((d) => d.text === "18");
    assert.ok(a && b && !more);
    assert.ok(Math.abs(a.x - b.x) < 1, `the numbers are at ${a.x} and ${b.x}`);
  });
});
