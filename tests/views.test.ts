// The same moment, seen another way: which parts of the picture the page can show alone, and where they are.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { after, before, describe, it } from "node:test";
import { Browser, findBrowser, sleep } from "../narrated-video/scripts/lib/browser.ts";
import { ffmpegPath } from "../narrated-video/scripts/lib/ffmpeg.ts";
import { writePage } from "../narrated-video/scripts/lib/page.ts";
import { pick } from "../narrated-video/scripts/lib/sheet.ts";
import { boxAt, looksOf } from "../narrated-video/scripts/lib/views.ts";
import { drawing, planned, ready, temporary } from "./tools.ts";

const folder = temporary();
writeFileSync(join(folder, "two.ts"), "export const draw = () => {};\n");
const film = (source: string) => planned(source, join(folder, "film.md"));
const custom = (views: string, more = "", top = "") => film(`${top}## custom: Two rooms\nmodule: two.ts\nviews: ${views}\n${more}\nHere are two rooms, and the same thing happens in both of them.\n`);
const places = (views: string, more = "", top = "") => custom(views, more, top).video.scenes[0].views?.map(({ name, place }) => [name, ...(place ? [place.x, place.y, place.w, place.h].map((x) => +x.toFixed(3)) : [])]);
const wrong = (source: string) => film(source).problems.filter(({ message }) => message.startsWith("views")).map(({ message, fix }) => `${message}. ${fix}`).join();

describe("what can be looked at alone", () => {
  it("is written by its place, in words or in percent", () => {
    assert.deepEqual(places("Window left | Stage right"), [["Window", 0, 0, 0.5, 1], ["Stage", 0.5, 0, 0.5, 1]]);
    assert.deepEqual(places("Hands 40,55,30,40 | Face top left"), [["Hands", 0.4, 0.55, 0.3, 0.4], ["Face", 0, 0, 0.5, 0.5]]);
    for (const same of ["Hands: 40, 55, 30, 40", "Hands 40% 55% 30% 40%", "Hands (40,55,30,40)", "Hands 40,55 30x40"]) assert.deepEqual(places(same), [["Hands", 0.4, 0.55, 0.3, 0.4]], same);
    assert.deepEqual(places("Door (on the right) | Clock in the middle")!.map((x) => x.slice(1)), [[0.5, 0, 0.5, 1], [0.25, 0.25, 0.5, 0.5]]);
  });
  it("stands side by side in a drawing of one's own, or in rows, or above each other", () => {
    assert.deepEqual(places("Window | Stage"), [["Window", 0, 0, 0.5, 1], ["Stage", 0.5, 0, 0.5, 1]]);
    assert.deepEqual(places("Window | Stage", "", "---\nsize: vertical\n---\n"), [["Window", 0, 0, 1, 0.5], ["Stage", 0, 0.5, 1, 0.5]]);
    assert.deepEqual(places("A | B | C | D", "focus: 2 x 2\n")!.map((x) => x.slice(1, 3)), [[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5]]);
    const [scene] = custom("Window | Stage").video.scenes;
    assert.deepEqual(scene.parts!.map(({ x, w }) => [x, w]), [[0, 960], [960, 960]], "and the drawing knows where");
  });
  it("says what is not there", () => {
    const board = (views: string) => wrong(`## board: Where is it?\nviews: ${views}\n- Memory\n- Disk\n- Ana: 5 in Disk\n\nAna is on the disk, and not in memory.\n`);
    assert.equal(board("Memory | Disk"), "");
    assert.match(board("Memory | Tape"), /nothing here is called "Tape"\. one of: Memory, Disk, or say where it is/);
    assert.match(wrong("## custom: Two\nmodule: two.ts\nviews: A | B | C | D | E\n\nHere are five of them.\n"), /5 are too many/);
    assert.match(wrong("## custom: Two\nmodule: two.ts\nviews: A 80,0,40,50\n\nHere is one.\n"), /"A" does not lie in the picture/);
    assert.match(wrong("## custom: Two\nmodule: two.ts\nviews: 10,0,40,50\n\nHere is one.\n"), /each needs a name/);
    assert.match(wrong("## custom: Two\nmodule: two.ts\nviews: A\n\nHere is one.\n"), /one view alone is the whole picture/);
    assert.match(wrong("## custom: Two\nmodule: two.ts\nviews: A | B\nbet: Which one? A, B | B\nfocus: 2 x 1\n\nWhich one? It is B. {answer} Yes.\n"), /already lets everybody look at the picture that they chose/);
  });
  it("comes by itself where people know different things, unless nobody wants it", () => {
    const scene = (more: string) => film(`## know: Which pier?\nwhat: Pier 1 | Pier 2\n${more}- June sees Pier 2\n- June -> Kit | Pier 2\n\nJune sees it. She radios Kit.\n`).video.scenes[0];
    assert.deepEqual([scene("").views, scene("views: off\n").views], [[{ name: "June" }, { name: "Kit" }], undefined]);
  });
  it("changes nothing in the film", async () => {
    const [with_, without] = ["Window | Stage", "off"].map((views) => custom(views).video);
    assert.equal(with_.scenes[0].opts.views ?? without.scenes[0].opts.views, undefined);
  });
});

describe("where it is", drawing, () => {
  it("goes along with whoever walks", async () => {
    const { video, plan } = film("## stage: Who runs?\nviews: Thief | Guard\n- 🦹 Thief at 10\n- 👮 Guard at 85\n\nHere is the thief, and there is the guard. {Thief: to 70} Now the thief runs away, as fast as he can. And the guard has seen it.\n");
    const [{ views, floor, from, to }] = await looksOf(video, plan);
    const middle = (i: number, t: number) => ((x, w) => x + w / 2)(...(([x, , w]) => [x, w])(boxAt(views[i].track, t)) as [number, number]);
    const run = video.scenes[0].items[0].acts[0].t;
    assert.ok(middle(0, run - 0.6) < 0.4 && middle(0, to - 0.3) > 0.6, `${middle(0, run - 0.6)} ${middle(0, to - 0.3)}`);
    assert.ok(Math.abs(middle(1, run) - middle(1, to - 0.3)) < 0.02, "who stands still is seen standing still");
    for (let t = from; t < to; t += 0.25) for (const { track } of views) {
      const [x, y, w, h] = boxAt(track, t);
      assert.ok(x >= -0.001 && y >= -0.001 && x + w <= 1.001 && y + h <= floor + 0.001, `${t}: ${[x, y, w, h]}`);
      assert.ok(Math.abs(w / h - 1 / floor) < 0.05, "in the shape of the whole picture");
    }
    assert.ok(views.every(({ track }) => track.length < 24), "with a few points");
  });
  it("is each board of a person, in both stories, and nothing of the others", async () => {
    const { video, plan } = film("## know: Which pier?\nwhat: Pier 1 | Pier 2\n- June sees Pier 2\n- June -> Kit | Pier 2\n- Kit -> June | Got it | lost\nbet: Does June know that Kit knows?\n\nJune sees it first. She radios Kit. Kit answers, but his reply gets lost. Does June know that Kit knows? {pause 2} No. If her own message had got lost, Kit would never have answered. And June would hear exactly the same. For her, both are possible.\n");
    const [{ views, to, asked }] = await looksOf(video, plan);
    const [june, kit] = views.map(({ track }) => boxAt(track, to - 0.3));
    assert.ok(june[0] + june[2] < kit[0], `${june} ${kit}`);
    assert.ok(june[3] > 0.6 && kit[3] > 0.6, "one above the other");
    assert.ok(boxAt(views[0].track, 5)[3] < 0.6, "but only one before the question");
    assert.equal(asked, false);
    assert.ok(pick(video, await looksOf(video, plan)).every(({ part }) => !part), "nobody needs to check what nobody has written");
  });
  it("is where a drawing says that it is, and moves with it", async () => {
    writeFileSync(join(folder, "ball.ts"), `export const draw = (pen: any) => { const x = 200 + 1000 * pen.p("go", 1); pen.disc(x, 400, 90, { fill: "red" }); pen.area("Ball", { x: x - 150, y: 250, w: 300, h: 300 }); };\n`);
    const { video, plan } = film("## custom: One ball\nmodule: ball.ts\nviews: Ball | Rest right\n- go\n\nHere is the ball, and it stays for a while. {go} Now it goes to the right side.\n");
    const [{ views }] = await looksOf(video, plan);
    const box = (i: number, t: number) => boxAt(views[i].track, t).map((x) => +x.toFixed(2));
    assert.deepEqual([box(0, 1), box(0, 99), views[1].track.length], [[0.03, 0.23, 0.16, 0.28], [0.55, 0.23, 0.16, 0.28], 1]);
  });
  it("is one switch for scenes in a row, and is seen once on the sheet", async () => {
    const two = "module: two.ts\nviews: Window | Stage\n\nHere are two rooms, and the same thing happens in both.\n\n";
    const { video, plan } = film(`## custom: One\n${two}## custom: Two\n${two}## title: Now something else\n\nThat was it.\n\n## custom: Three\n${two}`);
    const looks = await looksOf(video, plan);
    const { scenes } = video;
    assert.deepEqual(looks.map(({ from, to }) => [from, to]), [[scenes[0].start, scenes[1].end], [scenes[3].start, scenes[3].end]]);
    const sheet = pick(video, looks);
    assert.deepEqual(sheet.filter(({ part }) => part).map(({ label }) => label), ["on the page: Window", "on the page: Stage", "on the page: Window", "on the page: Stage"]);
    assert.ok(sheet.findIndex(({ part }) => part) > sheet.findLastIndex(({ part }) => !part), "after the film");
  });
  it("shows more moments of a long film", () => {
    const { video } = film(Array.from({ length: 4 }, (_, i) => `## custom: Part ${i}\nmodule: two.ts\n- one ${i}\n- two ${i}\n- three ${i}\n\n${["one", "two", "three"].map((n) => `{${n} ${i}} This is a sentence of about twelve words, so that it takes some time. And here comes another one, which is just as long as that.`).join(" ")}\n`).join("\n"));
    assert.ok(video.scenes.at(-1)!.end > 100, String(video.scenes.at(-1)!.end));
    const seen = pick(video);
    assert.ok(seen.length > 12 && video.scenes.every(({ start, end }) => seen.filter(({ t }) => t > start && t < end).length >= 3), String(seen.length));
  });
});

describe("on the page", ready && findBrowser() ? {} : { skip: "needs a browser, and nv setup" }, () => {
  let browser: Browser;
  let tab: Awaited<ReturnType<Browser["tab"]>>;
  const source = "## title: Two rooms\n\nThere are two rooms in this house.\n\n## custom: Both\nmodule: two.ts\nviews: Kitchen | Hall\n\nLook at both of them for a while, at one of them, or at the other one. It is the same moment. Nobody has to hurry.\n\n## title: That was it\n\nAnd so it ends, with a few more words.\n";
  const { video, plan } = film(source);
  const [, scene] = video.scenes;
  const at = scene.start + 2;
  type State = { t: number; paused: boolean; seen: string; pressed: string; open: boolean };
  const state = async () => (await tab.run(`(() => { const v = document.querySelector("video"), near = document.querySelector(".nv-near"), panel = document.querySelector(".nv-views");
    const color = () => { const { data } = near.getContext("2d").getImageData(near.width / 2, near.height / 2, 1, 1); return data[0] > 120 ? "red" : data[2] > 120 ? "blue" : "none"; };
    return { t: v.currentTime, paused: v.paused, seen: near.hidden ? "all" : color(), pressed: panel.querySelector("[aria-pressed=true]").textContent, open: panel.classList.contains("nv-open-now") }; })()`, true)) as State;
  const run = (what: string) => tab.run(what, true);
  const press = (i: number) => run(`document.querySelectorAll(".nv-views [aria-pressed]")[${i}].click()`);
  const until = async (fits: (now: State) => boolean, what: string) => {
    let now = await state();
    for (const end = Date.now() + 15_000; !fits(now); now = await state()) {
      assert.ok(Date.now() < end, `${what}: ${JSON.stringify(now)}`);
      await sleep(50);
    }
    return now;
  };
  before(async () => {
    const file = join(folder, "film.mp4");
    spawnSync(ffmpegPath(), ["-f", "lavfi", "-i", `color=c=black:s=320x180:r=15:d=${plan.duration},drawbox=x=0:y=0:w=160:h=145:color=red:t=fill,drawbox=x=160:y=0:w=160:h=145:color=blue:t=fill`, "-g", "5", "-y", file], { windowsHide: true });
    await writePage([{ video: { ...video, name: "film" }, plan, file }], join(folder, "page"), "A film");
    browser = await Browser.start(["--mute-audio", "--autoplay-policy=no-user-gesture-required", "--allow-file-access-from-files"]);
    tab = await browser.tab({ width: 1280, height: 860, scale: 1 });
    await tab.goto(pathToFileURL(join(folder, "page/index.html")).href);
    await tab.settle();
  });
  after(() => browser?.close());

  it("is not there before its time, and does not tell what there will be", async () => {
    const there = () => tab.run(`document.querySelector(".nv-views [aria-pressed]").checkVisibility()`, true);
    assert.equal(await there(), false);
    assert.match(await tab.run(`document.querySelector(".nv-views").innerText`, true) as string, /^From \d:\d\d on, choose what to look at$/);
    await run(`document.querySelector("video").currentTime = ${at}`);
    await until(({ open }) => open, "its time");
    assert.equal(await there(), true);
    await run(`document.querySelector("video").currentTime = 0`);
    await until(({ t }) => t < 0.1, "at the beginning");
    assert.equal(await there(), true, "whoever knows it can go there again");
  });
  it("shows another part of the same moment, also while the film stands still", async () => {
    await run(`document.querySelector("video").currentTime = ${at}`);
    await until(({ t, open }) => open && Math.abs(t - at) < 0.1, "there");
    await press(1);
    await until(({ seen, pressed }) => seen === "red" && pressed === "Kitchen", "the kitchen");
    await press(2);
    const hall = await until(({ seen, pressed }) => seen === "blue" && pressed === "Hall", "the hall");
    assert.ok(hall.paused && Math.abs(hall.t - at) < 0.1, "not a moment later");
    await press(0);
    await until(({ seen, pressed }) => seen === "all" && pressed === "All", "both");
  });
  it("lets the film go on, and is over when its scene is", async () => {
    await run(`document.querySelector("video").currentTime = ${at}; document.querySelector("video").play()`);
    await until(({ paused, t }) => !paused && t > at + 0.1, "it plays");
    await press(2);
    const now = await until(({ seen }) => seen === "blue", "the hall");
    assert.ok(!now.paused && now.t < at + 6);
    await run(`document.querySelector("video").currentTime = ${scene.end - 1}`);
    await until(({ t, seen, pressed, open }) => t > scene.end && seen === "all" && pressed === "All" && !open, "all of it again");
  });
  it("leads to its scene from everywhere else", async () => {
    await run(`document.querySelector("video").pause(); document.querySelector("video").currentTime = 0`);
    await until(({ t }) => t < 0.1, "at the beginning");
    await press(1);
    await until(({ t, seen, paused }) => t >= scene.start && t < scene.end && seen === "red" && !paused, "in the kitchen");
  });
  it("can be reached with a key, and is named on the page", async () => {
    await run(`document.querySelector("video").pause(); document.querySelector("video").currentTime = ${at}`);
    await until(({ seen, t }) => Math.abs(t - at) < 0.1 && seen !== "none", "there");
    const before = (await state()).pressed;
    await run(`document.querySelector(".nv-play").focus(); document.querySelector(".nv-play").dispatchEvent(new KeyboardEvent("keydown", { key: "v", bubbles: true }))`);
    await until(({ pressed }) => pressed !== before, "another one");
    const page = readFileSync(join(folder, "page/index.html"), "utf8");
    assert.match(page, /look at one part of it alone/);
  });
});
