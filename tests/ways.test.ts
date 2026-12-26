// Scenes for those who gave a certain answer (`if:`), and silences in which viewers do something themselves ({your turn}).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { after, before, describe, it } from "node:test";
import { Browser, findBrowser, sleep } from "../narrated-video/scripts/lib/browser.ts";
import { Composer } from "../narrated-video/scripts/lib/compose.ts";
import { ffmpegPath } from "../narrated-video/scripts/lib/ffmpeg.ts";
import { moments } from "../narrated-video/scripts/lib/lint.ts";
import { writePage } from "../narrated-video/scripts/lib/page.ts";
import type { Plan } from "../narrated-video/scripts/lib/timeline.ts";
import type { Video } from "../narrated-video/scripts/lib/types.ts";
import { ARRIVES, seenBefore, wayOf, waysOf } from "../narrated-video/scripts/lib/ways.ts";
import { drawing, planned, ready, temporary } from "./tools.ts";

const ASKS = "## dots: How much more area?\nbet: How much more is it? 20 %, 40 %, 44 % | 44 %\n- 25 tiles\n\nTwenty-five tiles, and each side grows by a fifth. How much more area is that? {pause 1.5}\n\n";
const TWENTY = "## title: One more column\nif: 20 %\n\nFive more tiles would make one more column. The rows have to grow, too.\n\n";
const FORTY = "## title: Two more strips\nif: 40 %\n\nA column and a row make ten more tiles. One corner is still empty.\n\n";
const ALL = "## title: And the corner\n\n{answer} Ten tiles, and one more for the corner. That makes forty-four percent.\n\n## title: The end\n\nBoth sides grow, and so does the corner.\n";
const film = (source = ASKS + TWENTY + FORTY + ALL) => planned(source);
const wrong = (source: string) => planned(source).problems.filter(({ message }) => /if:|\{answer\}/.test(message)).map(({ level, message, fix }) => `${level[0].toUpperCase()} ${message}. ${fix}`).join("\n");

describe("a scene for one answer", () => {
  it("knows its question and its answers", () => {
    const { video, problems } = film();
    assert.deepEqual(problems.map(({ message }) => message), []);
    assert.deepEqual(video.scenes.map(({ way }) => way), [undefined, { asked: 0, of: [0] }, { asked: 0, of: [1] }, undefined, undefined]);
    assert.deepEqual(video.scenes.map((scene) => wayOf(scene, video.scenes)), ["", "If you said 20 %", "If you said 40 %", "", ""]);
    assert.ok(video.scenes.every(({ opts }) => opts.if === undefined), "it is nothing that a picture could show");
    for (const [same, of] of [["20%", [0]], ["20 %, 40 %", [0, 1]], ["20 % or 40 %", [0, 1]], ["20%,40%", [0, 1]]] as const) assert.deepEqual(film(ASKS + TWENTY.replace("20 %", same) + ALL).video.scenes[1].way!.of, of, same);
  });
  it("says what is wrong with it", () => {
    assert.match(wrong(TWENTY + ALL), /^E if: 20 % comes after no question\. put it right behind the scene with the bet:/);
    assert.match(wrong(ASKS + TWENTY.replace("20 %", "25 %") + ALL), /^E if: 25 % is none of the answers; perhaps 20 %\. write one of: 20 %, 40 %, 44 %$/);
    assert.match(wrong(ASKS + TWENTY), /^E the film ends with a scene that only some see/);
    assert.match(wrong(ASKS + TWENTY.replace("20 %\n", "20 %\nbet: Really? Yes, No | No\n") + ALL), /asks something itself/);
    assert.match(wrong(ASKS + TWENTY.replace("Five", "{answer} Five") + ALL.replace("{answer} ", "")), /^E \{answer\}: not everybody sees this scene/);
    assert.match(wrong(ASKS + TWENTY.replace("20 %", "44 %") + ALL), /^W if: 44 % is right\. whoever knew it goes straight on/);
  });
  it("is not where the answer is told, whatever it says", () => {
    const { video } = film(ASKS + TWENTY.replace("Five more", "It is not forty-four percent. Five more") + FORTY + ALL.replace("{answer} ", ""));
    const { bet } = video.scenes[0];
    assert.ok(bet!.told! > video.scenes[3].start && bet!.told! < video.scenes[3].end, `${bet!.told}`);
  });
  it("leaves those who come from elsewhere time to arrive", () => {
    const { video: { scenes }, plan } = film();
    const lead = scenes.map(({ start }) => plan.words.find(({ w, s }) => w && s >= start)!.s - start);
    assert.ok(lead[1] < 0.5, "the first one comes right behind the question");
    assert.ok(lead[2] >= ARRIVES + 0.1 && lead[3] >= ARRIVES + 0.1, lead.join(" "));
    assert.ok(lead[4] < 0.5, "and here everybody comes from the scene before");
  });
  it("has nothing to do with those who said something else", () => {
    const { video, plan } = film();
    const [asks, twenty, forty, all] = video.scenes;
    const near = (a: number[][], b: number[][], what: string) => assert.ok(a.length === b.length && a.flat().every((t, i) => Math.abs(t - b.flat()[i]) < 0.011), `${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`);
    const ways = waysOf(asks, video, plan);
    near(ways[0], [[asks.bet!.stop, twenty.start], [twenty.end - 0.05, all.start + ARRIVES]], "20 %: without the rest of the silence to the first one, then past the second one");
    near(ways[1], [[asks.bet!.stop, forty.start + ARRIVES]], "40 %: past the first one, and then it goes on by itself");
    near(ways[2], [[asks.bet!.stop, all.start + ARRIVES]], "44 %: straight on");
    // what is said behind the question is for everybody
    const more = film(ASKS.replace("{pause 1.5}", "{pause 1.5} Take your time.") + TWENTY + ALL);
    near(waysOf(more.video.scenes[0], more.video, more.plan)[2], [[more.video.scenes[0].end - 0.05, more.video.scenes[2].start + ARRIVES]], "after the last word");
    const two = film(ASKS + TWENTY + TWENTY.replace("20 %", "20 %, 40 %") + ALL);
    assert.deepEqual(waysOf(two.video.scenes[0], two.video, two.plan).map((way) => way.length), [1, 1, 1], "two scenes for one answer follow each other");
    assert.deepEqual(waysOf(all, video, plan), []);
  });
  it("can explain a wrong answer of a quiz", () => {
    const { video, plan, codes } = film("## question: Which planet is the hottest?\n- Mercury\n- [x] Venus | thick clouds\n- Mars\n\nWhich planet is the hottest? {answer} It is Venus.\n\n## title: Closest to the sun\nif: A\n\nMercury is closest, but nothing keeps its warmth in the night.\n\n## title: Next one\n\nOn to the next question.\n");
    assert.deepEqual([codes, video.scenes[1].way], [[], { asked: 0, of: [0] }]);
    assert.equal(wayOf(video.scenes[1], video.scenes), "If you said Mercury");
    assert.deepEqual(waysOf(video.scenes[0], video, plan).map((way) => way.length), [0, 1, 1], "for Mercury, the film simply goes on");
  });
  it("happens only there: a board goes on from what everybody has seen", () => {
    const board = (more: string, said: string) => `## board: Where is it?\n${more}\n${said}\n\n`;
    const { video, codes } = film(`${board("bet: Where is it afterwards? Memory, Disk | Disk\n- 🧠 Memory\n- 💾 Disk\n- Ana: 500 in Memory", "Memory and disk. Ana is in memory. Where is she after a power cut? {pause 1}")}${board("if: Memory\n- ...", "{Ana: 900} If memory could keep it, she could even change it.")}${board("- ...", "{answer} {Ana: strike} Memory forgets, and only the disk remembers.")}`);
    assert.deepEqual(codes, []);
    assert.deepEqual(video.scenes[2].items.filter(({ label }) => label === "Ana").map(({ detail }) => detail), ["500"]);
    assert.deepEqual(seenBefore(video.scenes[2], video.scenes).map(({ index }) => index), [0]);
    assert.deepEqual(seenBefore(video.scenes[1], video.scenes).map(({ index }) => index), [0]);
  });
});

describe("the viewer's turn", () => {
  const said = (mark: string, more = " Then we go on with the second fold.") => film(`## list: Fold it\n- 📄 One fold\n- ✂️ Two folds\n\nMake one fold in the middle. ${mark}${more} That makes two folds.\n`);
  it("is a silence of a few seconds, with what there is to do", () => {
    for (const [mark, long, label] of [["{your turn}", 6, ""], ["{your turn 8}", 8, ""], ["{your turn: 8 s}", 8, ""], ["{Your turn 8: fold it once}", 8, "fold it once"], ["{now you: fold it once}", 6, "fold it once"], ["{your turn: 3 folds}", 6, "3 folds"]] as const) {
      const { video, plan, problems } = said(mark);
      assert.deepEqual(problems.map(({ message }) => message), [], mark);
      const [{ t, end, label: what }] = video.scenes[0].yours!;
      assert.equal(what, label, mark);
      assert.ok(Math.abs(end - t - long) < 0.9, `${mark}: ${t} to ${end}`);
      assert.ok(!plan.words.some(({ s, e }) => s < end && e > t), "nobody speaks meanwhile");
    }
    assert.match(said("{your turn 90}").problems.map(({ message, fix }) => `${message}. ${fix}`).join(), /too long for a film that nobody can hurry\. from 2 to 30/);
    const last = said("{your turn 5}", "").video.scenes[0];
    assert.equal(last.yours!.length, 1);
  });
  it("may be the end of a scene", () => {
    const { video: { scenes } } = film("## title: Fold it\n\nMake one fold in the middle. {your turn 5}\n\n## title: Good\n\nAnd that was it.\n");
    const [{ t, end }] = scenes[0].yours!;
    assert.ok(end - t > 4.4 && end < scenes[0].end && end > scenes[0].end - 0.1, `${t} to ${end}, the scene ends at ${scenes[0].end}`);
  });
  it("begins where the script has it, though the silence is older", () => {
    const [scene] = film("## title: Fold it\n\nMake one fold in the middle. {pause 3} {your turn 5} {pause 0.5} And then unfold it.\n").video.scenes;
    const [{ t, end }] = scene.yours!;
    const silence = scene.rests[0];
    assert.ok(silence.long > 8.4 && t - silence.t > 2.9 && t - silence.t < 3.4 && end - t > 5 && end - t < 5.7, `silent from ${silence.t} for ${silence.long}, the turn from ${t} to ${end}`);
  });
  it("shows how much of it is left, where the captions are else", drawing, async () => {
    for (const captions of ["on", "off"]) {
      const { video, plan } = film(`---\ncaptions: ${captions}\nvoice: none\nlook: daylight\n---\n## list: Fold it\n- 📄 One fold\n- ✂️ Two folds\n\nMake one fold in the middle. {your turn 8: fold it once} Then we go on with the second one. That makes two folds.\n`);
      const composer = await Composer.open(video, plan, 960, 540);
      const [{ t, end }] = video.scenes[0].yours!;
      const found = (at: number) => {
        composer.draw(at);
        return composer.pen.drawn.filter(({ kind, layer, alpha }) => kind === "text" && layer === "caption" && alpha > 0.5);
      };
      const words = (at: number) => found(at).map(({ text }) => text).join(" ");
      assert.deepEqual([words(t + 1), words(end - 1)], ["Your turn: fold it once", "Your turn: fold it once"], captions);
      assert.doesNotMatch(words(end + 0.1), /turn/);
      /** How much of the line under the words is still bright. */
      const bar = (at: number) => {
        const [{ x, w }] = found(at);
        const { data } = composer.surface.getContext("2d").getImageData(Math.round(x / 2), 508, Math.round(w / 2), 1);
        return Array.from({ length: Math.round(w / 2) }, (_, i) => +(data[i * 4] > 240 && data[i * 4 + 2] > 240)).reduce((a, b) => a + b, 0) / Math.round(w / 2);
      };
      assert.ok(bar(t + 1) > 0.7 && bar(t + 1) < 0.97 && bar(end - 1) < 0.25, `${bar(t + 1)} ${bar(end - 1)}`);
      assert.ok(moments(video.scenes[0]).some((at) => at > t && at < end), "and the sheet shows it");
    }
  });
});

describe("on the page", ready && findBrowser() ? {} : { skip: "needs a browser, and nv setup" }, () => {
  let browser: Browser;
  const folder = temporary();
  type Tab = Awaited<ReturnType<Browser["tab"]>>;
  type State = { t: number; paused: boolean; asks: string; pill: string; was: boolean };
  const state = async (tab: Tab) => (await tab.run(`(() => { const v = document.querySelector("video"), pill = document.querySelector(".nv-said-so.nv-on");
    return { t: v.currentTime, paused: v.paused, asks: [...document.querySelectorAll(".nv-ask:not([hidden]):not(.nv-done)")].map((x) => x.getAttribute("aria-label")).join(), pill: pill?.dataset.says ?? "", was: !document.querySelector(".nv-was").hidden }; })()`, true)) as State;
  const until = async (tab: Tab, fits: (now: State) => boolean, what: string) => {
    let now = await state(tab);
    for (const end = Date.now() + 15_000; !fits(now); now = await state(tab)) {
      assert.ok(Date.now() < end, `${what}: ${JSON.stringify(now)}`);
      await sleep(40);
    }
    return now;
  };
  const run = (tab: Tab, what: string) => tab.run(what, true);
  const from = (tab: Tab, t: number) => run(tab, `(() => { const v = document.querySelector("video"); v.pause(); v.currentTime = ${t}; return new Promise((done) => v.addEventListener("seeked", () => { v.play(); done(true); }, { once: true })); })()`);
  const press = (tab: Tab, text: string) => run(tab, `[...document.querySelectorAll(".nv-ask:not([hidden]) button")].find((x) => x.textContent === ${JSON.stringify(text)}).click()`);
  const open = async (name: string, { video, plan }: { video: Video; plan: Plan }) => {
    const file = join(folder, `${name}.mp4`);
    spawnSync(ffmpegPath(), ["-f", "lavfi", "-i", `color=c=gray:s=320x180:r=15:d=${plan.duration}`, "-g", "5", "-y", file], { windowsHide: true });
    await writePage([{ video: { ...video, name }, plan, file }], join(folder, name), "A film");
    const tab = await browser.tab({ width: 1280, height: 860, scale: 1 });
    await tab.goto(pathToFileURL(join(folder, name, "index.html")).href);
    await tab.settle();
    return tab;
  };
  before(async () => {
    browser = await Browser.start(["--mute-audio", "--autoplay-policy=no-user-gesture-required", "--allow-file-access-from-files"]);
  });
  after(() => browser?.close());

  it("each answer has its own way, and all of them meet again", async () => {
    const made = film();
    const tab = await open("ways", made);
    const [asks, twenty, forty, all] = made.video.scenes;
    const { stop } = asks.bet!;
    const asked = async () => {
      await from(tab, stop - 0.5);
      await until(tab, ({ asks, paused }) => asks === "How much more is it?" && paused, "it waits");
    };
    const inside = ({ start, end }: { start: number; end: number }) => ({ t, paused }: State) => t >= start && t < end && !paused;
    // straight on
    await asked();
    await press(tab, "44 %");
    assert.ok((await until(tab, inside(all), "44 %")).t < all.start + ARRIVES + 1);
    assert.match((await until(tab, ({ pill }) => pill !== "", "the reminder")).pill, /^You said 44 % ✓$/);
    // past the other one
    await asked();
    assert.equal((await state(tab)).pill, "", "asked again, it forgets");
    await press(tab, "40 %");
    assert.ok((await until(tab, inside(forty), "40 %")).t < forty.start + ARRIVES + 1);
    // the first one, and from its end to where everybody is
    await asked();
    await press(tab, "20 %");
    assert.ok((await until(tab, inside(twenty), "20 %")).t < twenty.start + 1);
    await run(tab, `document.querySelector("video").currentTime = ${twenty.end - 0.6}`);
    await until(tab, ({ t }) => t > twenty.end - 0.6 && t < twenty.end, "nearly over");
    const next = await until(tab, ({ t }) => t > twenty.end + 0.3, "and then");
    assert.ok(next.t >= all.start + ARRIVES - 0.1, `it goes on at ${next.t}, not at ${all.start}`);
    // whoever wants to see all of it
    await asked();
    await press(tab, "Go on");
    await until(tab, inside(twenty), "the first one");
    await run(tab, `document.querySelector("video").currentTime = ${twenty.end - 0.5}`);
    await until(tab, ({ t, paused }) => t > forty.start + 0.2 && t < forty.end && !paused, "and the second one");
    await run(tab, `document.querySelector("video").pause()`);
    const page = readFileSync(join(folder, "ways/index.html"), "utf8");
    assert.deepEqual([...page.matchAll(/<div class="nv-way">(.*?)<\/div>/g)].map(([, text]) => text), ["If you said 20 %", "If you said 40 %"]);
  });
  it("the film waits until the viewer has done it, and then nobody has to wait for the rest", async () => {
    const made = film("## title: Fold it\n\nMake one fold in the middle. {your turn 7: fold it once} And now unfold it again. {your turn 7}\n\n## title: Good\n\nThat was all of it, and it was not hard.\n");
    const tab = await open("turn", made);
    const [{ yours: [one, two] = [], title }, last] = made.video.scenes;
    // as a film it just goes on
    await from(tab, one.t - 0.4);
    await until(tab, ({ t, paused, asks }) => t > one.t + 0.8 && !paused && !asks, "it goes on");
    await run(tab, `document.querySelector(".nv-steps").click()`);
    await from(tab, one.t - 0.4);
    const waits = await until(tab, ({ asks, paused }) => asks !== "" && paused, "it waits");
    assert.ok(waits.t < one.t + 0.6);
    const labels = await run(tab, `[...document.querySelectorAll(".nv-step:not([hidden]) :is(b, button)")].map((x) => x.textContent)`);
    assert.deepEqual(labels, ["Your turn: fold it once", "Show it again", "Done"]);
    await press(tab, "Done");
    const on = await until(tab, ({ paused, t }) => !paused && t > one.t + 1, "done");
    assert.ok(on.t >= one.end - 0.1 && on.t < one.end + 1.5, `${on.t} is not ${one.end}`);
    await until(tab, ({ asks, paused, t }) => asks !== "" && paused && t > one.end, "the second one");
    await press(tab, "Show it again");
    const again = await until(tab, ({ paused }) => !paused, "again");
    assert.ok(again.t >= one.end - 0.1 && again.t < two.t - 0.3, `${again.t} is not from ${one.end} on`);
    await until(tab, ({ asks, paused }) => asks !== "" && paused, "the second one again");
    await run(tab, `document.querySelector(".nv-play").click()`);
    const end = await until(tab, ({ paused, t }) => !paused && t > two.t + 1, "the button that plays does the same");
    assert.ok(end.t >= last.start - 0.2, `${end.t} is not ${last.start}`);
    assert.equal(title, "Fold it");
  });
});
