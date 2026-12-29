// Silences in which viewers do something themselves ({your turn}): what the film shows meanwhile, and how the page waits, for those who want it.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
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
import { drawing, planned, ready, temporary } from "./tools.ts";

const film = (source: string) => planned(source);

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
  type State = { t: number; paused: boolean; asks: string };
  const state = async (tab: Tab) => (await tab.run(`(() => { const v = document.querySelector("video");
    return { t: v.currentTime, paused: v.paused, asks: [...document.querySelectorAll(".nv-step:not([hidden])")].map((x) => x.getAttribute("aria-label")).join() }; })()`, true)) as State;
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
  const press = (tab: Tab, text: string) => run(tab, `[...document.querySelectorAll(".nv-step:not([hidden]) button")].find((x) => x.textContent === ${JSON.stringify(text)}).click()`);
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
