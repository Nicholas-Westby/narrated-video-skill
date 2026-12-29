// The ordinary scenes as a film tells them: one point at a time, with what belongs to it, and in the end all of them.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Composer } from "../narrated-video/scripts/lib/compose.ts";
import { Log } from "../narrated-video/scripts/lib/log.ts";
import { kinship } from "../narrated-video/scripts/lib/match.ts";
import { piecesOf } from "../narrated-video/scripts/lib/pieces.ts";
import { moments } from "../narrated-video/scripts/lib/lint.ts";
import { gathering } from "../narrated-video/scripts/lib/scenes/montage.ts";
import { sizeOf } from "../narrated-video/scripts/lib/scenes/size.ts";
import { drawing, planned, staged } from "./tools.ts";

const film = (body: string, more = "") => `---\ntitle: A film\n${more}---\n${body}`;
/** A script with a voice, which can be asked what is on screen. */
async function shown(body: string, more = "") {
  const made = planned(film(body, more));
  const { video, plan } = made;
  const composer = await Composer.open(video, plan, Math.round(video.width / 4), Math.round(video.height / 4));
  const seen = async (t: number) => {
    await composer.show(t);
    composer.draw(t);
    return composer.pen.drawn.filter((d) => d.alpha > 0.5 && d.layer !== "caption");
  };
  return { ...made, composer, seen, texts: async (t: number) => (await seen(t)).filter((d) => d.kind === "text") };
}
const [WAIT, MORE] = ["Before we begin, one word about why this matters to all of us today.", "All of that together is what makes the difference in the end, every single day."];
const THREE = `- 🔑 Lock the door | twice\n- 📱 Take the phone\n- 🔥 Turn off the stove\n\nLock the door twice before you go. Then take the phone with you, as always. And turn off the stove in the kitchen.`;

describe("How much a number is", () => {
  const drawn = (written: string, label: string) => {
    const { form, value, was, before, of, stars, wrong } = sizeOf(written, label) ?? {};
    const round = (x?: number) => (x === undefined ? undefined : Math.round(x * 1000) / 1000);
    return [form, round(value), round(was), before, of, stars || undefined, wrong].filter((x) => x !== undefined);
  };
  it("is read out of the words beside it", () => {
    assert.deepEqual(drawn("3 h 20 min", "median first answer, down from 9 h").slice(0, 1), ["bars"]);
    const { value, was } = sizeOf("3 h 20 min", "median first answer, down from 9 h")!;
    assert.ok(Math.abs(value / was! - 200 / 540) < 1e-6);
    assert.deepEqual(drawn("4.4 / 5", "customer rating, up from 3.9"), ["part", 0.88, 0.78, "3.9", 5, true]);
    assert.deepEqual(drawn("7 of 10", "people agree"), ["part", 0.7, 10]);
    assert.deepEqual(drawn("17%", "fewer tickets, 4,180 in Q3"), ["less", 0.17]);
    assert.deepEqual(drawn("-17%", "tickets"), ["less", 0.17]);
    assert.deepEqual(drawn("+12%", "sign-ups"), ["more", 0.12]);
    assert.deepEqual(drawn("12%", "more sign-ups"), ["more", 0.12]);
    assert.deepEqual(drawn("62%", "of all tickets"), ["part", 0.62]);
    assert.deepEqual(drawn("45%", "adults with high pressure, was 32%"), ["part", 0.45, 0.32, "32%"]);
    assert.deepEqual(drawn("3x", "as fast"), ["times", 3]);
    assert.deepEqual(drawn("€40", "a month instead of €55"), ["bars", 40, 55, "€55"]);
  });
  it("is not made up", () => {
    for (const [written, label] of [["3", "million users"], ["42", "from 12 countries"], ["2026", "the year it began"], ["4,180", "tickets"], ["5 h", "from 9 to 2"], ["100x", "as fast"], ["250%", "of the plan"]]) assert.deepEqual(drawn(written, label), [], `${written} ${label}`);
  });
  it("tells when the word between two numbers is wrong", () => {
    assert.match(sizeOf("12 h", "down from 9 h")!.wrong!, /12 h is not down from 9 h/);
    const { problems } = planned(film("## stat: Speed\n- 12 h | first answer, down from 9 h\n\nThe first answer takes twelve hours, down from nine.\n"));
    assert.deepEqual(problems.filter(({ code }) => code === "sum").map(({ line, message }) => [line, message]), [[5, "12 h is not down from 9 h"]]);
  });
  it("is there with its word, and does not count up to it", drawing, async () => {
    const { video, texts } = await shown("## stat: Speed\n- 4,180 | tickets\n- 35 | people\n\nWe had 4,180 tickets this quarter, which is a lot. And only thirty-five people answered them all.\n");
    const [{ cue }] = video.scenes[0].items;
    for (const later of [0.35, 0.5, 0.9]) assert.deepEqual((await texts(cue + later)).filter(({ layer }) => layer === "item 1").map(({ text }) => text), ["4,180", "tickets"]);
  });
});

describe("A list, one point at a time", () => {
  for (const kind of ["list", "steps", "recap"]) it(`has room for what is spoken about: ${kind}`, drawing, async () => {
    const { video, texts } = await shown(`## ${kind}: Before you leave\n${THREE} ${MORE}\n`);
    const [scene] = video.scenes;
    const all = gathering(scene)!;
    assert.ok(all > scene.items[2].cue + 1);
    const size = (list: { text: string; size: number }[], text: string) => list.find((d) => d.text.startsWith(text))?.size ?? 0;
    const labels = ["Lock", "Take", "Turn"];
    const large = [];
    for (const [i, { cue }] of scene.items.entries()) {
      const now = await texts(cue + 0.8);
      assert.deepEqual(labels.filter((label) => size(now, label)), [labels[i]], `while the voice speaks about ${labels[i]}`);
      large.push(size(now, labels[i]));
    }
    const together = await texts(all + 1);
    assert.deepEqual(labels.filter((label) => size(together, label)), labels, "and then all of them");
    assert.ok(Math.min(...large) > Math.max(...labels.map((label) => size(together, label))), "each was larger before");
  });
  it("comes together with the sentence that is about all of them", () => {
    const { video, plan } = planned(film(`## list: Before you leave\n${THREE} ${MORE}\n`));
    const after = plan.words.find(({ w }) => w === "All")!.s;
    assert.ok(Math.abs(gathering(video.scenes[0])! - after) < 0.3);
    // without one, the last point shares its time with them
    const [scene] = planned(film(`## list: Before you leave\n${THREE}\n`)).video.scenes;
    const all = gathering(scene)!;
    assert.ok(all > scene.items[2].cue + 0.8 && all < scene.end - 0.8);
  });
  it("stays where it is if there is no time, or if everything is there from the start", () => {
    const quick = planned(film("## list: Colours\n- Red\n- Green\n- Blue\n\nRed, green, blue.\n")).video.scenes[0];
    assert.equal(gathering(quick), undefined);
    for (const show of ["all", "build"]) assert.equal(gathering(planned(film(`## list: Before you leave\nshow: ${show}\n${THREE}\n`)).video.scenes[0]), undefined);
    assert.equal(gathering(planned(film("## list: One\n- Only this\n\nThere is only this one thing to say about it.\n")).video.scenes[0]), undefined);
    // nobody speaks: then the time that it takes to read them decides
    assert.equal(typeof gathering(planned(film("## list: Harbour\n- 🏊 Try a lane for free, as long as you like\n- 👩‍🏫 Meet the coaches of the club in the hall\n", "voice: none\n")).video.scenes[0]), "number");
  });
  it("shows everything from the start if it is told so, and what is spoken about stands out", drawing, async () => {
    const { video, seen } = await shown(`## list: Before you leave\nshow: all\n${THREE}\n`, "look: daylight\n");
    const [scene] = video.scenes;
    assert.equal((await seen(1.2)).filter((d) => d.kind === "text" && /^(Lock|Take|Turn)/.test(d.text)).length, 3);
    assert.deepEqual(scene.items.map(({ heard }) => heard > scene.start), [true, true, true]);
  });
  it("gives the title the picture as long as nothing else is there", drawing, async () => {
    const { video, texts } = await shown(`## list: Before you leave\n${THREE.replace("Lock the door twice", `${WAIT} Lock the door twice`)}\n`);
    const [scene] = video.scenes;
    const [early, late] = [await texts(1.2), await texts(scene.items[0].cue + 0.9)].map((list) => Math.max(...list.filter((d) => d.layer === "heading").map(({ size }) => size)));
    assert.ok(early > late * 1.6, `${early} and then ${late}`);
  });
  it("ticks a step off only where the viewer follows along", drawing, async () => {
    const pixels = async (type: string) => {
      const { video, composer } = await shown(`## steps: Before you leave\n${THREE}\n`, `type: ${type}\nlook: daylight\n`);
      composer.draw(video.scenes[0].items[2].cue + 0.5);
      const { width, height } = composer.surface;
      const { data } = composer.surface.getContext("2d").getImageData(0, Math.round(height * 0.7), Math.round(width * 0.4), Math.round(height * 0.2));
      let green = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i + 1] > data[i] + 40 && data[i + 1] > data[i + 2] + 30) green++;
      return green;
    };
    assert.ok((await pixels("tutorial")) > 20);
    assert.equal(await pixels("overview"), 0);
  });
});

const STAGE = `## stage: One key is not enough
bg: room
- 🧑 Sam at 20
- 🚪 Door at 50
- 🦹 Thief at 80
- 🗝️ Copied key hidden near Thief

Sam sleeps. {Copied key: show} A stranger has copied the key. {Door: stamp OPEN} The door opens at once.
`;
const LATER = `## stage: A doorman
bg: city
- 📱 Phone at 30,40
- 🤵 Doorman at 60

Now a doorman asks for a code. {Phone: glow} The code appears on the phone.
`;

describe("A recap", () => {
  it("goes by the title of a scene that means the same, and shows its end; one common word is chance", () => {
    const { video } = planned(film("## stat: Fill it in\n- 2 min | to press Save\n\nType a name, and press Save.\n\n## stat: Check the new card\n- 7 days | between two waterings\n\nThis one is Basil. And below the name, it says how often.\n\n## recap: That is all\n- Save, and check the card\n- The archive needs no new rights\n\nSave, and check the card. The archive needs no new rights.\n"));
    const [saved, other] = video.scenes.at(-1)!.items;
    const card = video.scenes.find(({ title }) => title === "Check the new card")!;
    assert.equal(saved.echo?.of, card.index);
    assert.ok(saved.echo!.t > card.end - 1.5, `${saved.echo!.t} of ${card.end}`);
    assert.equal(other.echo, undefined);
  });
  const recap = (points: string, more = "") => planned(film(`${STAGE}\n${LATER}\n## recap: Remember\n${points}\n\nHere is what counts in the end, once more and slowly. A copied key opens the door. The code comes to the phone. And drink some water.\n${more}`));
  it("shows the moment that each point is about", () => {
    const { video } = recap("- A copied key opens the door\n- The code comes to your phone\n- Drink water");
    const [one, two, three] = video.scenes[2].items.map(({ echo }) => echo);
    assert.deepEqual([one?.of, two?.of, three], [0, 1, undefined]);
    const { items } = video.scenes[0];
    assert.ok(one!.t > items[3].cue && one!.t < video.scenes[0].end, "when the key is there");
    assert.ok(one!.from < one!.t && one!.t - one!.from <= 2.5);
  });
  it("finds it by its icon, too", () => {
    const { video } = recap("- 📱 Keep it with you\n- 🗝️ Never enough");
    assert.deepEqual(video.scenes[2].items.map(({ echo }) => echo?.of), [1, 0]);
  });
  it("draws it as a picture, whose words nobody has to read again", drawing, async () => {
    const { video, codes, seen, composer } = await shown(`${STAGE}\n${LATER}\n## recap: Remember\n- A copied key opens the door\n- The code comes to your phone\n\nA copied key opens the door at once, as we have seen. And the code comes to your phone.\n`, "look: daylight\n");
    const { cue } = video.scenes[2].items[0];
    assert.ok(!(await seen(cue + 1)).some(({ text }) => text === "Thief"));
    // where the print is, there are the colours of the room and no white wall
    const { width, height } = composer.surface;
    const { data } = composer.surface.getContext("2d").getImageData(Math.round(width * 0.12), Math.round(height * 0.3), Math.round(width * 0.36), Math.round(height * 0.3));
    let white = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] > 750) white++;
    assert.ok(white < data.length / 4 / 5, `${white} of ${data.length / 4}`);
    assert.ok(!codes.includes("small"));
  });
  it("knows which words tell texts apart", () => {
    const [door, phone] = kinship("The key opens the door", ["the door opens at once with the key", "the code appears on the phone"]);
    assert.ok(door > 0.5 && phone < 0.1);
    // what is found everywhere says little
    const [a, b] = kinship("the queue is full", ["the queue takes a job", "the queue is full of jobs"]);
    assert.ok(b > a);
  });
});

describe("A title", () => {
  const behind = (source: string, more = "") => planned(film(source, more)).video.scenes.map(({ behind, there }) => [behind?.of, there].filter((x) => x !== undefined));
  const TITLE = "## title: Two locks\n\nTwo locks are better than one.\n\n";
  it("lies over the picture that comes next, and the last one over what was seen last", () => {
    assert.deepEqual(behind(`${TITLE}${STAGE}\n## title: Good night\n\nSleep well.\n`), [[1], [true], [1]]);
    assert.deepEqual(behind(`${TITLE}${STAGE}\n## list: Three\n${THREE}\n\n## title: Good night\n\nSleep well.\n`), [[1], [true], [], [1]]);
  });
  it("keeps to its colour if it is told so, or has nothing to show", () => {
    assert.deepEqual(behind(`${TITLE.replace("\n\nTwo", "\nbg: none\n\nTwo")}${STAGE}`), [[], []]);
    assert.deepEqual(behind(`${TITLE}${STAGE.replace("bg: room", "bg: room\nenter: cut")}`), [[], []]);
    assert.deepEqual(behind(`${TITLE}## list: Three\n${THREE}\n`), [[], []]);
  });
  it("does not give away what it asks", () => {
    const asks = (kind: string, body: string) => behind(`## title: Which country is this?\n\nHave a look.\n\n## ${kind}: There\n${body}\n\nIt is Norway, of course.\n`)[0];
    assert.deepEqual(asks("atlas", "- Norway"), []);
    assert.deepEqual(behind("## title: The far north\n\nHave a look.\n\n## atlas: There\n- Norway\n\nIt is Norway, of course.\n")[0], [1]);
  });
  it("is complete in the very first picture, and the scene after it is there at once", drawing, async () => {
    const { video, texts } = await shown(`${TITLE}${STAGE}`);
    assert.deepEqual((await texts(0)).filter((d) => d.layer === "title").map(({ text }) => text).join(" "), "Two locks");
    assert.ok((await texts(video.scenes[1].start + 0.9)).some(({ text }) => text === "Sam"));
  });
  it("brings back the one point that the voice speaks of", () => {
    const calls = (end: string) => planned(film(`## list: What we propose\n- Approve small corrections | under 50 euros\n- Train a second author\n- Review the numbers\n\nWe approve small corrections. We train a second author. We review the numbers in January.\n\n## title: Decide today\n\n${end}\n`)).video.scenes[1].calls?.map(({ n, label }) => [n, label]);
    assert.deepEqual(calls("Please decide on the first point today."), [[1, "Approve small corrections"]]);
    assert.deepEqual(calls("Only the last step can wait."), [[3, "Review the numbers"]]);
    assert.deepEqual(calls("Please train a second author now."), [[2, "Train a second author"]]);
    // nobody knows which one is meant
    assert.equal(calls("Not the first point, but the second point."), undefined);
    assert.equal(calls("Please decide today."), undefined);
  });
});

describe("The bridge from a story to what it means", () => {
  const MAP = `## map: What it stands for
limit: a real thief is far away
- 🗝️ Key = 🔐 Password
- 🦹 Thief = 🕵️ Somebody who has it
- 🧱 Wall = 🔥 Firewall

The key is your password. The thief is anyone who has it. And the wall is a firewall. But a real thief is far away.
`;
  it("shows whom it means where they were last seen", () => {
    const { video, plan } = planned(film(`${STAGE}\n${MAP}`));
    const [stage, map] = video.scenes;
    const [key, thief, wall] = map.items.map(({ echo }) => echo);
    assert.deepEqual([key?.name, thief?.name, wall], ["Copied key", "Thief", undefined]);
    assert.ok(key!.of === 0 && key!.t > stage.items[3].cue && key!.t <= stage.end);
    assert.ok(Math.abs(gathering(map)! - plan.words.find(({ w }) => w === "But")!.s) < 0.3, "and all of it with the limit");
  });
  it("shows them before they leave", () => {
    const { video } = planned(film(`${STAGE.replace("The door opens at once.", "The door opens at once. {Thief: hide} And then the thief is gone, for good and for ever.")}\n${MAP}`));
    const [stage, map] = video.scenes;
    const gone = stage.items[2].acts.find(({ verb }) => verb === "hide")!.t;
    assert.ok(map.items[1].echo!.t < gone && map.items[1].echo!.t > gone - 0.5);
  });
  it("does not guess between two who look alike", () => {
    const { video } = planned(film(`## stage: Two\n- 🧑 Ann at 20\n- 🧑 Bob at 80\n\nAnn and Bob wait.\n\n## map: Who they are\nlimit: nobody waits that long\n- 🧑 Somebody = 💻 Client\n- 🧑 Bob = 🗄️ Server\n\nSomebody is the client. And Bob is the server. But nobody waits that long.\n`));
    assert.deepEqual(video.scenes[1].items.map(({ echo }) => echo?.name), [undefined, "Bob"]);
  });
  it("points at them in the picture", drawing, async () => {
    const { video, seen } = await shown(`${STAGE}\n${MAP}`);
    const { cue, sides } = video.scenes[1].items[1];
    const names = (await seen(Math.max(cue, sides![1]) + 0.9)).filter((d) => d.kind === "text").map(({ text }) => text);
    assert.ok(names.includes("Thief") && names.some((name) => name.startsWith("Somebody")) && !names.includes("Password"), names.join());
  });
});

describe("Two sides", () => {
  it("comes with a row that nobody speaks of, before the first word of its scene", () => {
    const { video } = planned("---\nvoice: none\n---\n## list: One\n- Disk\n\nHere is the disk\n\n## compare: Two\nleft: A\nright: B\n- Noise | loud | quiet\n- Price | low | high\n\nPrice is what they differ in, as you can see for yourself in here.\n");
    const [noise, price] = video.scenes[1].items;
    assert.ok(noise.cue <= price.cue && price.sides!.every(Number.isFinite), JSON.stringify([noise.cue, price.cue, price.sides]));
  });
  const RIVALS = `## compare: Blue or red?
left: Blue
right: Red
win: left
- Waves: Short | Long
- Bounces: A lot | Hardly at all

Red has long waves, while blue ones are short. Blue bounces a lot when it hits the air, and red hardly at all. So blue wins this one, by far and every day.
`;
  it("come each with its own words, whichever is said first", () => {
    const { video, plan } = planned(film(RIVALS));
    const at = (word: string) => plan.words.find(({ w }) => w.startsWith(word))!.s;
    const [waves, bounces] = video.scenes[0].items;
    assert.ok(waves.sides![1] < waves.sides![0], "the right one is named first");
    assert.ok(Math.abs(waves.sides![0] - at("short")) < 0.3 && Math.abs(bounces.sides![1] - at("hardly")) < 0.3);
  });
  it("change together with the question, and end beside each other", drawing, async () => {
    const { video, texts } = await shown(RIVALS);
    const [scene] = video.scenes;
    const [, second] = scene.items;
    const names = async (t: number) => (await texts(t)).map(({ text }) => text);
    const [now, later] = [await names(second.sides![1] + 0.8), await names(gathering(scene)! + 1)];
    assert.ok(now.includes("Hardly at") || now.includes("Hardly at all") || now.includes("Hardly"), now.join());
    assert.ok(!now.includes("Short") && later.includes("Short") && later.includes("A lot"), later.join());
  });
  it("are drawn to one scale if they are amounts", drawing, async () => {
    const bar = async (right: string) => {
      const { video, composer } = await shown(`## compare: Waiting\nleft: Before\nright: Now\n- Page: 200 ms | ${right}\n- Search: 900 ms | 90 ms\n\nThe page took 200 milliseconds before, and now it takes only a part of that. The search took 900 milliseconds and now 90.\n`, "look: daylight\n");
      composer.draw(video.scenes[0].items[1].cue - 0.5);
      const { width, height } = composer.surface;
      const { data } = composer.surface.getContext("2d").getImageData(Math.round(width / 2), Math.round(height * 0.74), Math.round(width / 2), 1);
      let blue = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i + 2] > 200 && data[i] < 80) blue++;
      return blue;
    };
    const [half, tenth] = [await bar("100 ms"), await bar("20 ms")];
    assert.ok(half > tenth * 3.5 && half < tenth * 6.5, `${half} and ${tenth}`);
  });
  const DRYING = `## compare: Two backdrops
left: Forest
right: Sunset
win: none
- Dry | 2 minutes | 6 minutes
- Paint | 1 minute | 1 minute

They have to dry. Allow two minutes for the forest, which is thin, and then six whole minutes for the sunset. And each takes one minute to paint.
`;
  it("never show the smaller amount as the longer one, not even while they grow", drawing, async () => {
    const { video, composer } = await shown(DRYING, "look: daylight\n");
    const [{ sides, cue }, next] = video.scenes[0].items;
    assert.ok(sides![1] - sides![0] > 1, "one is said well before the other");
    const { width, height } = composer.surface;
    const long = (t: number) => {
      composer.draw(t);
      return [0, 1].map((side) => {
        const { data } = composer.surface.getContext("2d").getImageData(Math.round((side * width) / 2), Math.round(height * 0.74), Math.round(width / 2), 1);
        return data.reduce((sum, _, i) => sum + (i % 4 === 0 && data[i + 2] > 200 && data[i] < 80 ? 1 : 0), 0);
      });
    };
    let grown = 0;
    for (let t = cue; t < next.cue - 0.3; t += 0.1) {
      const [two, six] = long(t);
      if (t < sides![1]) assert.equal(two, 0, "one alone has no length yet");
      else assert.ok(Math.abs(two * 3 - six) <= 8, `${two} and ${six} at ${(t - sides![1]).toFixed(1)} s after the second`);
      grown = Math.max(grown, six);
    }
    assert.ok(grown > width / 4);
  });
  it("are looked at when they have come to rest", () => {
    const { video } = planned(film(DRYING));
    const [scene] = video.scenes;
    const [first, second] = scene.items;
    const at = moments(scene).filter((t) => t > first.cue && t < second.cue);
    assert.deepEqual([at.length, at[0] > first.sides![1] + 0.95], [1, true]);
    const [number] = planned(film("## stat: Speed\n- 3 h | first answer, down from 9 h\n\nThe first answer takes three hours, down from nine, and that is good news.\n")).video.scenes;
    assert.ok(moments(number)[0] > number.items[0].cue + 1.4);
  });
  it("do not leave their places empty for long", () => {
    const empty = (said: string) => planned(film(`## compare: Two backdrops\nleft: Forest\nright: Sunset\n- Paint | 2 minutes | 3 minutes\n\n${said}\n`)).problems.find(({ code }) => code === "empty");
    assert.equal(empty("{Paint} Two minutes to paint the forest, and three for the sunset."), undefined);
    const late = empty("{Paint} You have one brush, eight minutes, and nobody at all who could help you. Two minutes to paint the forest, and three for the sunset.")!;
    assert.match(late.message, /nothing but "Paint" and empty places for [3-9]\.\d s/);
    assert.match(late.fix, /say "2 minutes" in the first sentence about it/);
  });
});

describe("A card that comes", () => {
  it("is never darker than it is in the end", drawing, async () => {
    const { video, composer, seen } = await shown("## list: Colours\nshow: all\n- 🍎 Red\n- 🍏 Green\n\nRed and green.\n", "look: pop\n");
    const t = video.scenes[0].items[0].cue;
    const end = (await seen(t + 1.2)).find((d) => d.kind === "box" && d.layer === "item 1")!;
    const light = (at: number) => {
      composer.draw(at);
      const k = composer.surface.width / video.width;
      const { data } = composer.surface.getContext("2d").getImageData(Math.round((end.x + end.w * 0.12) * k), Math.round((end.y + end.h * 0.12) * k), 1, 1);
      return data[0] + data[1] + data[2];
    };
    const [before, after] = [light(t - 0.05), light(t + 1.2)];
    for (const later of [0.08, 0.14, 0.2, 0.3]) assert.ok(light(t + later) >= Math.min(before, after) - 6, `${light(t + later)} after ${later} s, between ${before} and ${after}`);
  });
});

describe("A scene that is shown again", () => {
  const keys = (body: string) => {
    const { video, plan } = planned(film(body));
    return piecesOf(video, plan, new Log(video.file)).map(({ own }) => own);
  };
  const REST = "## recap: Remember\n- A copied key opens the door\n- Sleep well\n\nA copied key opens the door at once, so be careful. And sleep well tonight.\n";
  const body = (stage: string, first = "Two locks are better than one.") => `## title: Two locks\n\n${first}\n\n${stage}\n${LATER}\n${REST}`;
  it("is drawn anew wherever it is seen, once it changes", () => {
    const [title, stage, later, recap] = keys(body(STAGE));
    const [title2, stage2, later2, recap2] = keys(body(STAGE.replace("🚪 Door", "🧱 Door")));
    assert.deepEqual([title === title2, stage === stage2, later === later2, recap === recap2], [false, false, true, false]);
  });
  it("stays as it was if it only comes later", () => {
    const [, ...before] = keys(body(STAGE));
    const [, ...after] = keys(body(STAGE, "Two locks are better than one, and that is all there is to say about it for now."));
    assert.deepEqual(after, before);
  });
  it("works without a voice", drawing, async () => {
    const { video, where } = await staged(`${STAGE.replace(/\{Copied key: show\} /, "")}\n## recap: Remember\n- A copied key opens the door\n- Sleep well\n`);
    const [, scene] = video.scenes;
    assert.equal(scene.items[0].echo?.of, 0);
    assert.ok(where("Sleep well", scene.end - 0.4));
  });
});
