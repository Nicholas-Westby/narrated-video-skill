// What a viewer can turn: how it is read, and what it does on the page. A film asks nobody anything, and stops nowhere by itself.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import { Browser, findBrowser, sleep } from "../narrated-video/scripts/lib/browser.ts";
import { goalOf, rests } from "../narrated-video/scripts/lib/dial.ts";
import { ffmpegPath } from "../narrated-video/scripts/lib/ffmpeg.ts";
import { stillOf, writePage } from "../narrated-video/scripts/lib/page.ts";
import { errors, planned, ready, temporary } from "./tools.ts";

const list = (options: string, prose: string) => `## list: Three things\n${options}\n- One\n- Two\n- Three\n\n${prose}\n`;
const of = (source: string) => planned(`---\ntitle: A film\ntype: explainer\n---\n${source}`).video.scenes[0];
const ANGLES = list("dial: Angle: 20, 30 {steeper}, 45 {half}, 60\ntry: Find the half | 45", "Here is one. {steeper} Steeper now, and there is two. {half} That was half of it. And then comes three, at last.");

describe("A dial", () => {
  it("stops at every item, or at values with marks of their own", () => {
    const items = of(list("dial: Thing", "Here is one. Then there is two. And then comes three, at last."));
    assert.deepEqual(items.dial!.stops.map(({ says, t }) => [says, t]), items.items.map(({ label, cue }) => [label, cue]));
    const { dial, spoken } = of(ANGLES);
    assert.deepEqual([dial!.name, dial!.task, dial!.goal, dial!.stops.map(({ says, value }) => [says, value])], ["Angle", "Find the half", "45", [["20", 20], ["30", 30], ["45", 45], ["60", 60]]]);
    const times = dial!.stops.map(({ t }) => t);
    assert.ok(times.every((t, i) => !i || t > times[i - 1] + 0.4) && times.at(-1)! <= spoken[1], `the last one comes with the last words: ${times}`);
  });
  it("shares the time between marks among the stops without one", () => {
    const { dial } = of(list("dial: Year: 1900, 1910, 1920, 1930 {thirty}", "Here is one, and there is two, and then comes three, in the year {thirty} nineteen thirty."));
    const [a, b, c, d] = dial!.stops.map(({ t }) => t);
    assert.ok(Math.abs(c - b - (d - c)) < 0.02 && b > a, String([a, b, c, d]));
  });
  it("goes to moments at which the picture has come to rest", () => {
    const scene = of(ANGLES);
    const all = rests(scene);
    all.forEach(({ t }, i) => {
      assert.ok(t > scene.dial!.stops[i].t && t < (scene.dial!.stops[i + 1]?.t ?? scene.end), "after its own change and before the next one");
    });
  });
  it("says what cannot be turned", () => {
    const wrong = (options: string, prose = "Here is one, and two, and three.") => errors(list(options, prose)).join("\n");
    assert.match(wrong("dial: Angle: 20, 30 {steeper}", "Here is {steper} one, and two, and three."), /\{steeper\} is nowhere in the narration.*did you mean \{steper\}/);
    assert.match(wrong("dial: Angle: 20"), /has one stop/);
    assert.match(wrong("dial: Angle: 20, 30\ntry: Find it | 31"), /never stops at "31" Fix: stops: 20, 30/);
    assert.match(wrong("try: Find it | 31"), /needs a dial/);
  });
  it("finds the goal in other units, too", () => {
    const says = ["0.0 min", "7.9 min", "8.1 min", "10.0 min"];
    assert.equal(goalOf(says, "8.1 min"), 2);
    assert.equal(goalOf(says, "480 s"), 1);
    assert.equal(goalOf(says, undefined), -1);
    assert.equal(goalOf(says, "3 km"), -1);
  });
});

const FILM = `---
title: "Turn <it>"
type: explainer
voice: none
size: 640x360
---
## race: One printer
unit: min
try: When is it your turn? | 8 min
- First come, first served: Report 8, You 1
- Shortest first: You 1, Report 8

In the first office you wait for the report. In the second one, the shortest job goes first.

## question: How many people <share> a birthday?
think: 4
- 183
- [x] 23 | "fewer" than <you> think

How many people does it take? Twenty three are enough.

## list: Three things
dial: Thing
- One
- Two
- Three

Here is one. Then there is two. And then comes three, at last.

`;

describe("A question", () => {
  it("has a small picture that does not tell the answer", () => {
    const { video } = planned(FILM);
    assert.ok(stillOf(video.scenes[1]) < video.scenes[1].answer!);
    assert.ok(stillOf(video.scenes[0]) > video.scenes[0].end - 2, "any other scene is seen when all of it is there");
  });
  it("is asked by the voice alone: what stopped the page is gone, and an old script says what to do", () => {
    const wrong = (options: string, prose: string) => planned(`## title: One\n${options}\n\n${prose}\n`).problems.map(({ level, code, message, fix }) => `${level} ${code} ${message}. ${fix}`);
    assert.deepEqual(wrong("bet: How long will you wait at the station, on average? 4 s, 5 s, 6 s | 5 s", "How long is it?"), ["error option bet: is gone: a film no longer stops to ask. take the line out; let the voice ask, {pause 1.5}, and answer"]);
    assert.deepEqual(wrong("if: 4 s", "That is four."), ["error option if: is gone: everybody sees the same film. take the line out, or the scene"]);
    assert.match(wrong("", "How long is it? {bet} Five.").join(), /^error mark \{bet\}: is gone: a film no longer stops to ask\. take it out; \{pause 1\.5\} leaves time to think$/);
    assert.match(wrong("", "How long is it? {answer} Five.").join(), /^error mark \{answer\} belongs to a question scene/);
  });
});

describe("On the page", ready && findBrowser() ? {} : { skip: "needs a browser, and nv setup" }, () => {
  type State = { t: number; paused: boolean; dials: { value: string; says: string; found: boolean; stuck: boolean }[] };
  const STATE = `(() => { const v = document.querySelector("video"); return { t: v.currentTime, paused: v.paused,
    dials: [...document.querySelectorAll(".nv-dial")].map((x) => ({ value: x.querySelector("input").value, says: x.querySelector("output").dataset.says, found: x.classList.contains("nv-found"), stuck: x.querySelector(".nv-back").disabled })) }; })()`;
  let browser: Browser;
  let tab: Awaited<ReturnType<Browser["tab"]>>;
  const folder = temporary();
  const { video, plan } = planned(FILM);
  const run = async (what: string, wait = 0): Promise<State> => {
    await tab.run(what, true);
    if (wait) await sleep(wait);
    return (await tab.run(STATE, true)) as State;
  };
  /** Waits until something is so, instead of trusting the clock of a busy machine. */
  const until = async (fits: (now: State) => boolean, what: string, seconds = 15): Promise<State> => {
    let now = await run("0");
    for (const end = Date.now() + seconds * 1000; !fits(now); now = await run("0", 60)) assert.ok(Date.now() < end, `${what}: ${JSON.stringify(now)}`);
    return now;
  };
  const turn = (dial: number, stop: number) => run(`(() => { const input = document.querySelectorAll(".nv-dial input")[${dial}]; input.value = "${stop}"; input.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  const near = (a: number, b: number) => Math.abs(a - b) < 0.12;

  before(async () => {
    const file = join(folder, "film.mp4");
    spawnSync(ffmpegPath(), ["-f", "lavfi", "-i", `color=c=teal:s=320x180:r=15:d=${plan.duration}`, "-g", "5", "-y", file], { windowsHide: true });
    const [first, ...others] = video.scenes;
    const links = [{ url: "https://example.com/guide", label: "A page with a title that needs more than one row where there is little room", t: -1, word: -1 }];
    await writePage([{ video: { ...video, name: "film", scenes: [{ ...first, links }, ...others] }, plan, file }], join(folder, "page"), "A film");
    browser = await Browser.start(["--mute-audio", "--autoplay-policy=no-user-gesture-required", "--allow-file-access-from-files"]);
    tab = await browser.tab({ width: 1280, height: 860, scale: 1 });
    await tab.goto(pathToFileURL(join(folder, "page/index.html")).href);
    await tab.settle();
  });
  after(() => browser?.close());
  it("a race can be turned, and the film goes on where it was", async () => {
    assert.equal((await run("0")).dials.length, 2);
    await run(`document.querySelector("video").currentTime = 1; document.querySelector(".nv-play").click()`);
    const playing = await until(({ t, paused }) => !paused && t > 1.2, "it plays");
    const page = readFileSync(join(folder, "page/index.html"), "utf8");
    const stops = JSON.parse(/data-stops="([^"]*)"/.exec(page)![1].replaceAll("&#34;", '"')) as [number, string][];
    const goal = stops.findIndex(([, says]) => says === "8.0 min");
    const turned = await turn(0, 3);
    assert.ok(turned.paused && turned.dials[0].says === stops[3][1] && !turned.dials[0].found && !turned.dials[0].stuck, JSON.stringify(turned));
    assert.ok(near((await until(({ t }) => near(t, stops[3][0]), "the moment")).t, stops[3][0]));
    assert.ok((await turn(0, goal)).dials[0].found, "that was asked for");
    const back = await run(`document.querySelector(".nv-back").click()`);
    assert.ok(back.t >= playing.t - 0.05 && back.t < playing.t + 3 && back.dials[0].stuck, JSON.stringify([playing, back]));
    await until(({ paused }) => !paused, "it plays on");
  });
  it("a dial goes along while the film plays", async () => {
    const [, , scene] = video.scenes;
    await run(`document.querySelector("video").currentTime = ${scene.start + 0.1}; document.querySelector("video").play()`);
    await until(({ dials }) => dials[1].says === "Three", "the last stop", 25);
  });
  it("a question plays through, and all that is said can be read from the start", async () => {
    const question = video.scenes[1];
    await run(`document.querySelector("video").currentTime = ${question.answer! - 3.4}; document.querySelector("video").play()`);
    await until(({ paused, t }) => !paused && t > question.answer! + 0.3, "it goes on by itself");
    const page = readFileSync(join(folder, "page/index.html"), "utf8");
    assert.ok(!/nv-ask|nv-later"|nv-ahead|data-riddles|nv-said-so/.test(page.slice(page.indexOf("<main>"), page.indexOf("</main>"))), "nothing waits for a guess, and nothing is covered");
    assert.equal(await tab.run('[...CSS.highlights.keys()].join()', true), "nv-word");
  });
  it("a long link stays inside of its button", async () => {
    await tab.run(`document.querySelector(".nv-box").style.width = "250px"`, true);
    await sleep(300);
    assert.ok(Number(await tab.run(`document.querySelector(".nv-links a").scrollWidth - document.querySelector(".nv-links a").clientWidth`, true)) < 2);
    await run(`document.querySelector(".nv-box").style.width = ""`);
  });
  it("text is text, whatever is in it", () => {
    const page = readFileSync(join(folder, "page/index.html"), "utf8");
    assert.ok(!/<it>|<share>|<you>/.test(page));
  });
});
