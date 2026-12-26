// What a viewer can turn, and the questions at which the film waits: how they are read, and what they do on the page.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import { Browser, findBrowser, sleep } from "../narrated-video/scripts/lib/browser.ts";
import { goalOf, rests } from "../narrated-video/scripts/lib/dial.ts";
import { ffmpegPath } from "../narrated-video/scripts/lib/ffmpeg.ts";
import { Log } from "../narrated-video/scripts/lib/log.ts";
import { riddlesOf, stillOf, writePage } from "../narrated-video/scripts/lib/page.ts";
import { piecesOf } from "../narrated-video/scripts/lib/pieces.ts";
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

## title: Football
bet: How long is a <game>? 60 minutes, 90 minutes, 120 minutes | 90 minutes

How long is a game of football? {pause 1} It takes ninety minutes, and then some more.

## custom: Four at once
module: four.ts
bet: Which one is yours? Red, Green, Blue, Yellow
focus: 2 x 2

Which one is yours? {bet} {pause 1} Keep it, and see what comes of it in the end. {answer} And now look at the other ones, for they are all the same.
`;

describe("A bet", () => {
  const film = (first: string, second = "") => planned(`## title: One\n${first}\n${second && `\n## title: Two\n\n${second}\n`}`);
  it("waits behind the question, and hears the answer in words", () => {
    const { video, plan, codes } = film("bet: How long is it, on average? 4 s, 5 s, 6 s | 5 s\n\nTrains come all day. How long is the wait? Half of eight is four seconds, says he.", "Now count them. Five seconds!");
    const [{ bet }] = video.scenes;
    assert.deepEqual([bet!.asks, bet!.answers, bet!.right, codes], ["How long is it, on average?", ["4 s", "5 s", "6 s"], "5 s", []]);
    const [wait, half, five] = ["wait?", "Half", "Five"].map((w) => plan.words.find((word) => word.w === w)!);
    assert.ok(bet!.stop > wait.e && bet!.stop < half.s, `in the silence between ${wait.e} and ${half.s}: ${bet!.stop}`);
    assert.ok(bet!.told! > five.s && bet!.told! < five.s + 1, String(bet!.told));
  });
  it("waits behind the question that it asks, wherever that is, else behind the last real one", () => {
    const stops = (bet: string, narration: string) => {
      const { video, plan } = film(`bet: ${bet}\n\n${narration}`);
      return plan.words.filter(({ s }) => s < video.scenes[0].bet!.stop).at(-1)!.w;
    };
    assert.equal(stops("Which one is the cheapest? Club, Pass | Club", "Two offers. Which one is the cheapest? Think about it. Are you ready? The club? It is."), "cheapest?");
    // "The club?" asks nothing, it only calls a name
    assert.equal(stops("Who wins? Club, Pass | Club", "Two offers. What will it be for you? The club? Just six. So the club."), "you?");
    assert.equal(stops("Who wins? Club, Pass | Club", "Two offers. Really? The club."), "Really?");
    assert.equal(stops("Who wins? Club, Pass | Club", "Two offers, and one of them is the club."), "club.");
  });
  it("needs no {bet} for its {answer} in the same scene", () => {
    const { video, plan, problems } = planned("## title: How long?\nbet: How long will it take? 4 s, 5 s | 5 s\n\nHow long will it take? {pause 1} Let us see. {answer} It takes some more than four.\n");
    const { bet } = video.scenes[0];
    const at = (text: string) => plan.words.find(({ w }) => w === text)!;
    assert.deepEqual(problems.map(({ code }) => code), []);
    assert.ok(bet!.stop > at("take?").s && bet!.stop < at("Let").s && Math.abs(bet!.told! - at("It").s) < 0.4);
  });
  it("waits at {bet} and is answered at {answer}, if these are there", () => {
    const { video, plan } = film("bet: Who is it? Ana, Ben | Ben\n\nSomebody rings. {bet} Who may that be? It is late.", "The door opens, {answer} and there he stands.");
    const at = (w: string) => plan.words.find((word) => word.w === w)!.s;
    assert.ok(video.scenes[0].bet!.stop < at("Who") && video.scenes[0].bet!.stop > at("rings."));
    assert.ok(Math.abs(video.scenes[0].bet!.told! - at("and")) < 0.1);
  });
  it("needs no right answer, but one of those that are there", () => {
    assert.deepEqual(film("bet: Coffee, tea or milk\n\nWhat would you like? Here it comes.").video.scenes[0].bet!.answers, ["Coffee", "tea", "milk"]);
    const wrong = (bet: string) => errors(`## title: One\nbet: ${bet}\n\nWhat is it? Here it comes.\n`).join("\n");
    assert.match(wrong("How long? 4 s, 6 s | 5 s"), /"5 s" is none of the answers Fix: write it like: bet: /);
    assert.equal(film("bet: Can you? Yes, no | yes\n\nCan you? Yes, you can.").video.scenes[0].bet!.right, "Yes");
    assert.equal(errors("## title: One\nbet: How long? 4 s, 6 s | 5 s\n\nHow long is it? {bet} Here it comes.\n").length, 1, "one mistake, one message");
    assert.match(wrong("How long?"), /has 0 answers/);
    assert.deepEqual(film("bet: Who? Ana, Ben | Ben\n\nWho is it? Here somebody comes.").codes, ["unsaid"]);
  });
  it("can be about pictures side by side, of which viewers choose one", () => {
    const folder = temporary();
    writeFileSync(join(folder, "four.ts"), "export const draw = () => {};\n");
    const file = join(folder, "film.md");
    const pick = (focus: string, more = "", size = "1080p") => planned(`---\nsize: ${size}\n---\n## custom: One\nmodule: four.ts\nbet: Which one? Sun, Leaf, Star, Moon\nfocus: ${focus}\n\nWhich one is yours? {bet} Keep it.\n\n## list: Three\n- One\n\nHere is one, and nobody has to be in a hurry. ${more}\n\n## custom: Four\nmodule: four.ts\n\nThat is all.\n`, file);
    const { video, codes } = pick("2 x 2", "{answer} Look at the others.");
    const [one, two, three] = video.scenes;
    assert.deepEqual([one.bet!.grid, one.opts.focus, codes], [[2, 2], undefined, []]);
    // all of the sheet but the captions, and the same boxes in every drawing from there on
    assert.deepEqual(one.parts!.map(({ x, y, w }) => [x, y, w]), [[0, 0, 960], [960, 0, 960], [0, 471, 960], [960, 471, 960]]);
    assert.deepEqual([two.parts, three.parts], [undefined, one.parts]);
    for (const same of ["2x2", "2 by 2", "2 × 2"]) assert.deepEqual(pick(same).video.scenes[0].bet!.grid, [2, 2], same);
    assert.deepEqual(pick("4").video.scenes[0].bet!.grid, [4, 1]);
    const tall = pick("1 x 4", "", "vertical").video.scenes[0].parts!;
    assert.ok(tall.every(({ x, w }) => !x && w === 1080) && tall[3].y + tall[3].h < 1920 * 0.8, JSON.stringify(tall));
    assert.deepEqual(pick("2 x 2").codes, ["unsaid"], "nothing says when all of them are seen again");
    const wrong = (focus: string) => errors(`## custom: One\nmodule: four.ts\nbet: Which one? Sun, Leaf, Star, Moon\nfocus: ${focus}\n\nWhich one? Keep it.\n`, file).join();
    assert.match(wrong("3 x 1"), /focus: 3 x 1 has fewer pictures than there are answers Fix: .*focus: 2 x 2/);
    assert.match(wrong("the left one"), /focus: the left one is no number of pictures/);
  });
  it("has a small picture that does not tell the answer", () => {
    const folder = temporary();
    writeFileSync(join(folder, "four.ts"), "export const draw = () => {};\n");
    const { video } = planned(FILM, join(folder, "film.md"));
    const [bet] = video.scenes.filter((scene) => scene.bet?.told);
    assert.equal(stillOf(bet), bet.bet!.stop);
    assert.ok(stillOf(video.scenes[1]) < video.scenes[1].answer!);
    assert.ok(stillOf(video.scenes[0]) > video.scenes[0].end - 2, "any other scene is seen when all of it is there");
  });
  it("tells the page what gives its answer away", () => {
    const folder = temporary();
    writeFileSync(join(folder, "four.ts"), "export const draw = () => {};\n");
    const { video, plan } = planned(FILM, join(folder, "film.md"));
    const [, question, , bet, four] = video.scenes;
    assert.deepEqual(riddlesOf(video, plan), [[question.answer! - 4, question.end], [bet.bet!.stop, bet.bet!.told], [four.bet!.stop, four.bet!.told]]);
  });
  it("changes nothing in the picture", () => {
    const [plain, bet] = ["", "bet: Who? Ana, Ben | Ben\n"].map((line) => {
      const { video, plan } = film(`${line}\nWho is it? It is Ben.`);
      return piecesOf(video, plan, new Log(video.file)).map(({ own }) => own);
    });
    assert.deepEqual(plain, bet);
  });
});

describe("On the page", ready && findBrowser() ? {} : { skip: "needs a browser, and nv setup" }, () => {
  type State = { t: number; paused: boolean; dials: { value: string; says: string; found: boolean; stuck: boolean }[]; asked: number; said: string; chosen: string };
  const STATE = `(() => { const v = document.querySelector("video"); return { t: v.currentTime, paused: v.paused,
    dials: [...document.querySelectorAll(".nv-dial")].map((x) => ({ value: x.querySelector("input").value, says: x.querySelector("output").dataset.says, found: x.classList.contains("nv-found"), stuck: x.querySelector(".nv-back").disabled })),
    asked: [...document.querySelectorAll(".nv-ask")].filter((x) => !x.hidden).length, said: document.querySelector(".nv-ask")?.textContent ?? "", chosen: document.querySelector(".nv-chosen")?.getAttribute("aria-label") ?? document.querySelector(".nv-chosen")?.textContent ?? "" }; })()`;
  let browser: Browser;
  let tab: Awaited<ReturnType<Browser["tab"]>>;
  const folder = temporary();
  writeFileSync(join(folder, "four.ts"), "export const draw = () => {};\n");
  const { video, plan } = planned(FILM, join(folder, "film.md"));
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
    // red, green, blue and yellow above a dark strip for the captions
    const boxes = ["red", "lime", "blue", "yellow"].map((color, i) => {
      const { x, y, w, h } = video.scenes[4].parts![i];
      return `drawbox=x=${x / 6}:y=${Math.round(y / 6)}:w=${w / 6}:h=${Math.floor(h / 6)}:color=${color}:t=fill`;
    });
    spawnSync(ffmpegPath(), ["-f", "lavfi", "-i", `color=c=black:s=320x180:r=15:d=${plan.duration},${boxes.join(",")}`, "-g", "5", "-y", file], { windowsHide: true });
    const [first, ...others] = video.scenes;
    const links = [{ url: "https://example.com/guide", label: "A page with a title that needs more than one row where there is little room", t: -1, word: -1 }];
    await writePage([{ video: { ...video, name: "film", scenes: [{ ...first, links }, ...others] }, plan, file }], join(folder, "page"), "A film");
    browser = await Browser.start(["--mute-audio", "--autoplay-policy=no-user-gesture-required", "--allow-file-access-from-files"]);
    tab = await browser.tab({ width: 1280, height: 860, scale: 1 });
    await tab.goto(pathToFileURL(join(folder, "page/index.html")).href);
    await tab.settle();
  });
  after(() => browser?.close());
  const covered = async () => (await tab.run(`[[...(CSS.highlights.get("nv-later") ?? [])].join(""), ...[...document.querySelectorAll(".nv-later h3")].map((x) => x.textContent)]`, true)) as string[];
  const ahead = async () => (await tab.run(`(() => { const button = document.querySelector(".nv-ahead"); return button.checkVisibility({ visibilityProperty: true }) && button.getBoundingClientRect().toJSON(); })()`, true)) as DOMRect | false;

  it("what follows the first question is covered from the start, and a button stands on it", async () => {
    const [text, ...titles] = await covered();
    assert.match(text, /^Twenty three are enough\..*look at the other ones/s);
    assert.deepEqual(titles, ["Three things", "Football", "Four at once"]);
    const button = await ahead();
    const word = (await tab.run(`(() => { const { startContainer, startOffset } = [...CSS.highlights.get("nv-later")][0]; const word = document.createRange(); word.setStart(startContainer, startOffset); word.setEnd(startContainer, startOffset + 6); return word.getBoundingClientRect().toJSON(); })()`, true)) as DOMRect;
    assert.ok(button && button.left >= word.left && button.left < word.left + 12 && Math.abs(button.top + button.height / 2 - word.top - word.height / 2) < 3, JSON.stringify([button, word]));
  });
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
  it("a question waits for a guess, and does not tell the answer", async () => {
    const question = video.scenes[1];
    const stop = question.answer! - 4 + 0.12;
    await run(`document.querySelector("video").currentTime = ${stop - 0.7}; document.querySelector("video").play()`);
    const asked = await until(({ asked, paused }) => asked === 1 && paused, "it waits");
    assert.ok(asked.t >= stop - 0.05 && asked.t < question.answer! - 3, JSON.stringify([asked.t, stop]));
    assert.ok(!/fewer/.test(asked.said), "the reason is not in the buttons");
    await sleep(400);
    assert.ok((await run("0")).paused, "as long as it takes");
    await run(`document.querySelectorAll(".nv-ask button")[1].click()`);
    const on = await until(({ paused, t }) => !paused && t > question.answer! - 0.3, "it goes on at the answer");
    assert.ok(on.t < question.answer! + 3);
  });
  it("a bet waits below the picture, and comes back with the answer", async () => {
    const { bet } = video.scenes[3];
    await run(`document.querySelector("video").currentTime = ${bet!.stop - 0.4}; document.querySelector("video").play()`);
    const waits = await until(({ asked, paused }) => asked === 1 && paused, "the film waits");
    assert.ok(waits.t >= bet!.stop - 0.05 && waits.t < bet!.told!, JSON.stringify([waits.t, bet]));
    const below = await tab.run(`document.querySelector(".nv-bet").getBoundingClientRect().top - document.querySelector(".nv-view").getBoundingClientRect().bottom`, true);
    assert.ok(Number(below) > -1, "nothing of the picture is hidden");
    // nor of the text, also where the answers need several rows
    const rows = async (what: string) => {
      const [view, panel, end, text, high, low] = (await tab.run(`(() => { ${what}; const [view, panel, text] = [".nv-view", ".nv-bet", ".nv-said"].map((x) => document.querySelector(x).getBoundingClientRect()); return [view.bottom, panel.top, panel.bottom, text.top, panel.height, parseFloat(document.querySelector(".nv-box").style.getPropertyValue("--bar"))]; })()`, true)) as number[];
      assert.ok(low < high, "the picture keeps its size");
      assert.ok(high > 80 && panel >= view - 1 && end <= text + 1, `${what}: ${JSON.stringify([view, panel, end, text])}`);
    };
    await tab.run(`document.querySelector(".nv-box").style.width = "250px"`, true);
    await sleep(300);
    await rows("0");
    assert.ok(Number(await tab.run(`document.querySelector(".nv-links a").scrollWidth - document.querySelector(".nv-links a").clientWidth`, true)) < 2, "a long link stays inside of its button");
    await run(`document.querySelector(".nv-grow").click()`);
    await sleep(300);
    await rows("1");
    await run(`document.querySelector(".nv-grow").click(); document.querySelector(".nv-box").style.width = ""`);
    await sleep(300);
    assert.equal(await ahead(), false, "nobody is led to the answer now");
    const [text, ...titles] = await covered();
    assert.match(text, /^It takes ninety minutes.*Four at once.*look at the other ones/s, "neither the answer nor what comes after it can be read");
    assert.deepEqual(titles, ["Four at once"], "nor the pictures of later scenes be seen");
    await run(`document.querySelector(".nv-bet .nv-choice").click()`);
    await until(({ t, paused, asked }) => !paused && !asked && t > waits.t + 0.1 && t < waits.t + 3, "the film goes on from there");
    assert.ok(Number(await tab.run(`document.querySelector(".nv-bar").offsetHeight`, true)) < 60, "and the controls are as low as before");
    const [t, rest] = (await tab.run(`[document.querySelector("video").currentTime, [...CSS.highlights.get("nv-later")].join("")]`, true)) as [number, string];
    const unsaid = "It takes ninety minutes, and then some more.".endsWith(`${rest.split(".")[0]}.`) && rest.includes("Four at once");
    assert.ok(unsaid || t > bet!.told! - 0.1, `what is said can be read, and nothing before that: ${t} ${rest}`);
    const reminder = async () => String(await tab.run(`(() => { const pill = document.querySelector(".nv-said-so"); return pill.classList.contains("nv-on") ? pill.dataset.says : ""; })()`, true));
    await until(({ t }) => t > bet!.told! + 0.1, "the answer");
    assert.match((await covered())[0], /^Keep it, and see/, "from the answer on, all can be read up to the next question");
    assert.equal(await reminder(), "You said 60 minutes");
  });
  it("of several pictures, viewers see the one that they have chosen, until the answer", async () => {
    const { bet } = video.scenes[4];
    /** What is seen of the film: the colours in the four corners above the captions, or nothing if it is seen as it is. */
    const seen = async () => String(await tab.run(`(() => { const near = document.querySelector(".nv-near"); if (near.hidden) return "all"; const g = near.getContext("2d");
      return [[0.04, 0.05], [0.96, 0.05], [0.04, 0.8], [0.96, 0.8]].map(([x, y]) => [...g.getImageData(x * near.width, y * near.height, 1, 1).data].slice(0, 3).map((c) => (c > 120 ? 1 : 0)).join("")).join(" "); })()`, true));
    const YELLOW = "110 110 110 110";
    await run(`document.querySelector("video").currentTime = ${bet!.stop - 0.4}; document.querySelector("video").play()`);
    const waits = await until(({ asked, paused }) => asked === 1 && paused, "the film waits");
    assert.ok(waits.t >= bet!.stop - 0.05 && waits.t < bet!.stop + 0.4, JSON.stringify([waits.t, bet]));
    assert.equal(await seen(), "all");
    const covered = await tab.run(`(() => { const view = document.querySelector(".nv-view").getBoundingClientRect(); return [...document.querySelectorAll(".nv-parts .nv-choice")].map((x) => { const { left, top, width, height } = x.getBoundingClientRect(); return [(left - view.left) / view.width, (top - view.top) / view.height, width / view.width, height / view.height].map((share) => Math.round(share * 10) / 10); }); })()`, true);
    assert.deepEqual(covered, [[0, 0, 0.5, 0.4], [0.5, 0, 0.5, 0.4], [0, 0.4, 0.5, 0.4], [0.5, 0.4, 0.5, 0.4]], "each button lies on its picture");
    await run(`document.querySelectorAll(".nv-parts .nv-choice")[3].click()`);
    await until(({ t, paused, asked }) => !paused && !asked && t > bet!.stop + 1.3 && t < bet!.told!, "the film goes on");
    assert.equal(await seen(), YELLOW);
    await run(`document.querySelector("video").currentTime = ${bet!.told! + 0.9}`);
    await until(({ t, asked }) => t > bet!.told! + 1.2 && asked === 1, "all of them again, and another choice");
    assert.equal(await seen(), "all");
    // another one: the film shows it from the question on
    await run(`document.querySelectorAll(".nv-parts .nv-choice")[0].click()`);
    await until(({ t, asked }) => !asked && t > bet!.stop + 1.3 && t < bet!.told!, "once more");
    assert.equal(await seen(), "100 100 100 100");
    await run(`document.querySelector("video").pause(); document.querySelector("video").currentTime = ${bet!.stop - 2}`);
    await until(({ t }) => t < bet!.stop - 1, "back before the question");
    await sleep(200);
    assert.equal(await seen(), "all");
  });
  it("whoever wants to read ahead can do so, and it stays so", async () => {
    // a second viewer, who has not heard the answers
    await tab.run("localStorage.clear()", true);
    await tab.goto(pathToFileURL(join(folder, "page/index.html")).href);
    await tab.settle();
    assert.match((await covered())[0], /^Twenty three/);
    await run(`document.querySelector(".nv-ahead").click()`);
    assert.deepEqual([await covered(), await ahead()], [[""], false]);
    await tab.goto(pathToFileURL(join(folder, "page/index.html")).href);
    await tab.settle();
    assert.deepEqual(await covered(), [""], "also when they come back to comment on it");
  });
  it("text is text, whatever is in it", () => {
    const page = readFileSync(join(folder, "page/index.html"), "utf8");
    assert.ok(!/<it>|<share>|<you>/.test(page));
  });
});
