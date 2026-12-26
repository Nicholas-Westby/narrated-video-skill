// Several films on one page: what stands around each of them, and how one goes on from one to the next.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import { Browser, findBrowser } from "../narrated-video/scripts/lib/browser.ts";
import { ffmpegPath } from "../narrated-video/scripts/lib/ffmpeg.ts";
import { Log } from "../narrated-video/scripts/lib/log.ts";
import { type Made, posterOf, riddlesOf, stillOf, writePage } from "../narrated-video/scripts/lib/page.ts";
import { piecesOf } from "../narrated-video/scripts/lib/pieces.ts";
import { drawing, planned, ready, temporary } from "./tools.ts";

const TWO = (mark: string) => `---\ntitle: A film\n---\n## list: Things\n- One\n- Two\n\nHere is one. ${mark}And there is two.\n\n## list: More\n- Three\n\nAnd three.\n`;

describe("The picture that stands for a film", () => {
  it("is its first scene when that is complete, or what is there at {poster}", () => {
    const { video: plain, plan: whole } = planned(TWO(""));
    assert.equal(posterOf(plain, whole), stillOf(plain.scenes[0]));
    const { video, plan, problems } = planned(TWO("{poster} "));
    const [one, two] = video.scenes[0].items;
    assert.deepEqual(problems.filter(({ code }) => code === "mark"), []);
    const poster = posterOf(video, plan);
    assert.ok(poster > one.cue + 0.5 && poster < two.cue, `${one.cue} ${poster} ${two.cue}`);
  });
  it("is the question with which a film begins, and not its answer", () => {
    const riddle = (pause: string, before = "") => {
      const { video, plan } = planned(`---\ntitle: A film\n---\n## list: Things\n- Six\n- Nine\n\n${before}Which number fits? Keep it to yourself. ${pause} Six does. And nine does, too. Whoever said seven has to look again, and count from the other side of the table.\n`);
      return { riddles: riddlesOf(video, plan), poster: posterOf(video, plan), plan, words: plan.words };
    };
    const { riddles, poster, plan, words } = riddle("{pause 1.5}");
    const [asked, told] = ["yourself.", "Six"].map((said) => words.find(({ w }) => w === said)!);
    assert.deepEqual(riddles, [[asked.e, plan.duration]], "all that follows is the answer");
    assert.ok(poster >= asked.e && poster < told.s, `${asked.e} ${poster} ${told.s}`);
    assert.deepEqual(riddle("").riddles, [], "nobody has time to think there");
    const late = "Here is a table with two chairs, and a paper on it with a number in ink. People sit down on both sides, look at it for a while, and say what they see. ";
    assert.deepEqual(riddle("{pause 1.5}", late.repeat(2)).riddles, [], "a question in the middle does not hide half of the text");
  });
  it("can be chosen without drawing anything again", () => {
    const [a, b] = ["", "{poster} "].map((mark) => {
      const { video, plan } = planned(TWO(mark));
      return piecesOf(video, plan, new Log(video.file)).map(({ own }) => own);
    });
    assert.deepEqual(a, b);
  });
});

describe("Several films on a page", drawing, () => {
  const folder = temporary();
  /** Two seconds of colour, with these lines in its front matter. */
  const film = (name: string, settings = "", said = "One, <two>."): Made => {
    const file = join(folder, `${name}.mp4`);
    spawnSync(ffmpegPath(), ["-f", "lavfi", "-i", "color=c=teal:s=320x180:r=10:d=2", "-g", "2", "-y", file], { windowsHide: true });
    const script = `---\ntitle: The ${name}\nvoice: none\nsize: 640x360\n${settings}---\n## title: The ${name}\n\n${said}\n`;
    writeFileSync(join(folder, `${name}.md`), script);
    const { video, plan } = planned(script, join(folder, `${name}.md`));
    return { video: { ...video, name }, plan: { ...plan, duration: 2 }, file };
  };
  const paged = async (films: Made[], title: string, around: Parameters<typeof writePage>[3] = {}) => {
    const page = join(folder, title.replaceAll(" ", "-"));
    await writePage(films, page, title, around);
    return join(page, "index.html");
  };
  let html = "";
  before(async () => {
    const all = [film("first", "note: From [here](https://example.com/a)\n"), film("second"), film("third", "before: Sound on, please.\nnext: Once more?\n")];
    html = readFileSync(await paged(all, "Three films", { note: "All [three](https://example.com/b)", credits: "Made <here>" }), "utf8");
  });
  const section = (name: string) => new RegExp(`<section id="${name}".*?</section>`, "s").exec(html)![0];

  it("are numbered, and each leads to the one after it", () => {
    assert.deepEqual([...html.matchAll(/class="nv-nth">(.*?)</g)].map(([, nth]) => nth), ["1 of 3", "2 of 3", "3 of 3"]);
    assert.match(section("first"), /<a class="nv-next" href="#second"><img src="second\.jpg"[^>]*><span><small>Next, 0:02<\/small> <b>The second<\/b>/);
    assert.match(section("second"), /href="#third".*?<b>The third<\/b>/);
    assert.match(section("third"), /href="#first".*?<b>Once more\?<\/b>/, "the last one goes back only because its script has words for that");
  });
  it("have what one needs before in the picture, and sources below it", () => {
    assert.match(section("third"), /<\/h2>\n<p class="nv-before">Sound on, please\.<\/p>\n<div class="nv-box">/);
    assert.ok(section("first").indexOf('class="nv-note"') > section("first").indexOf('class="nv-said"'));
    assert.match(section("first"), /class="nv-note">From <a href="https:\/\/example\.com\/a">here<\/a>/);
    assert.match(html, /<p class="note">All <a href="https:\/\/example\.com\/b">three<\/a><\/p>/);
    assert.match(html, /<p class="credits">Made &#60;here&#62;<\/p>\s*<\/main>/);
  });
  it("show the text of a film only when they are asked to", async () => {
    assert.ok(!html.includes("nv-script\""));
    const page = readFileSync(await paged([film("first")], "With its text", { scripts: true }), "utf8");
    assert.match(page, /<summary>The text that it was made from: 8 lines<\/summary>\n<pre>---\ntitle: The first\n.*One, &#60;two&#62;\.<\/pre>/s);
  });
  it("need no numbers and no way back when there are only two, or one", async () => {
    const two = readFileSync(await paged([film("first"), film("second")], "Two films"), "utf8");
    assert.deepEqual([two.match(/class="nv-nth"/g), two.match(/class="nv-next"/g)?.length, two.includes('class="index"')], [null, 2, false], "one for the picture, and one below it for small pictures");
    assert.ok(!readFileSync(await paged([film("first", "next: Once more?\n")], "One film"), "utf8").includes('class="nv-next"'));
  });

  describe("in a browser", ready && findBrowser() ? {} : { skip: "needs a browser, and nv setup" }, () => {
    type Film = { t: number; paused: boolean; ended: boolean; full: boolean; bare: boolean; next: boolean; small: boolean; before: boolean; top: number; cut: boolean };
    const STATE = `[...document.querySelectorAll(".nv")].map((x) => { const v = x.querySelector("video"); const seen = (what) => Boolean(x.querySelector(what)?.checkVisibility());
      return { t: v.currentTime, paused: v.paused, ended: v.ended, full: Boolean(x.querySelector(".nv-full")), bare: Boolean(x.querySelector(".nv-bare")), next: seen(".nv-next"), small: seen(".nv-bar .nv-next"), before: seen(".nv-foot .nv-before"), cut: [...x.children].some((line) => line.localName !== "script" && !line.matches(".nv-box") && line.getBoundingClientRect().top < -4 && line.getBoundingClientRect().bottom > 4), top: x.getBoundingClientRect().top }; })`;
    let browser: Browser;
    let tab: Awaited<ReturnType<Browser["tab"]>>;
    let page = "";
    const until = async (fits: (now: Film[]) => boolean, what: string): Promise<Film[]> => {
      for (const end = Date.now() + 20_000; ; ) {
        const now = (await tab.run(STATE, true)) as Film[];
        if (fits(now)) return now;
        assert.ok(Date.now() < end, `${what}: ${JSON.stringify(now)}`);
      }
    };
    const click = (what: string, n: number) => tab.run(`document.querySelectorAll(".nv")[${n}].querySelector("${what}").click()`, true);
    before(async () => {
      page = await paged([film("first"), film("second", "", "Here is one more thing to say about it, and then another. ".repeat(9)), film("third", "before: Sound on, please.\nnext: Once more?\n")], "To click");
      browser = await Browser.start(["--mute-audio", "--autoplay-policy=no-user-gesture-required", "--allow-file-access-from-files"]);
      tab = await browser.tab({ width: 1000, height: 800, scale: 1 });
      await tab.goto(pathToFileURL(page).href);
      await tab.settle();
    });
    after(() => browser?.close());

    it("offers the next film when one is over, and plays it", async () => {
      assert.ok((await until(() => true, "")).every(({ next }) => !next), "not before");
      await click(".nv-big", 0);
      const over = await until(([first]) => first.ended && first.next, "the way on is there at the end");
      assert.ok(!over[0].small, "in the picture, and not twice");
      await click(".nv-next", 0);
      const now = await until(([, second]) => second.t > 0.2 && !second.paused && second.top < 400, "the second one plays, in view");
      assert.ok(now[0].paused && !now[1].full);
      const [, second] = await until(([, second]) => second.t > 1.2, "the page has come to rest");
      assert.ok(second.top < 0 && !second.cut, `the title is out of the way, and not half of it: ${JSON.stringify(second)}`);
    });
    it("stays in the filled window, with the text as it was, and lets people get ready", async () => {
      await click(".nv-grow", 1);
      await click(".nv-text", 1);
      await until(([, second]) => second.full && second.bare && second.ended && second.next, "the second one is over");
      await click(".nv-next", 1);
      const [, second, third] = await until(([, , third]) => third.full, "the third one fills the window");
      assert.ok(third.bare && third.before && third.paused && !second.full, JSON.stringify([second, third]));
      assert.equal(await tab.run(`document.activeElement.className`, true), "nv-big");
      await click(".nv-big", 2);
      await until(([, , third]) => !third.before && third.t > 0.2, "it plays when they are ready");
      await until(([, , third]) => third.ended && third.next && !third.before, "nothing to get ready for afterwards");
      await click(".nv-next", 2);
      await until(([first]) => first.full && first.t < 1.9 && first.t > 0.1 && !first.ended, "from the last one back to the first, from its beginning");
      await tab.run(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))`, true);
      await until(([first]) => !first.full && Math.abs(first.top) < 500, "whoever leaves the filled window is where this film is");
    });
    // the last one: its page comes to the front, and a film on a page behind is paused by the browser
    it("hides nothing of a small picture", async () => {
      const phone = await browser.tab({ width: 390, height: 780, scale: 1 });
      await phone.goto(pathToFileURL(page).href);
      await phone.settle();
      await phone.run(`(() => { const v = document.querySelector(".nv video"); v.currentTime = 1.8; document.querySelector(".nv-play").click(); })()`, true);
      for (const end = Date.now() + 20_000; ; ) {
        const [first] = (await phone.run(STATE, true)) as Film[];
        if (first.ended && first.small && !first.next) break;
        assert.ok(Date.now() < end, JSON.stringify(first));
      }
      assert.ok(await phone.run(`document.querySelector(".nv-bar .nv-next").getBoundingClientRect().top > document.querySelector(".nv-view").getBoundingClientRect().bottom`, true));
    });
    it("shows no half line at the top of the text, also at its end", async () => {
      const long = await paged([film("long one, of which the title takes two lines", "", "Here is one more thing to say about it, and then another. ".repeat(6))], "Long text");
      const phone = await browser.tab({ width: 390, height: 780, scale: 1 });
      await phone.goto(pathToFileURL(long).href);
      await phone.settle();
      const cut = await phone.run(`(() => { const said = document.querySelector(".nv-said"); said.scrollTop = 1e6; const { top } = said.getBoundingClientRect(); const all = document.createRange(); all.selectNodeContents(said);
        return { down: said.scrollTop, cut: [...all.getClientRects()].filter((line) => line.height < 30 && line.top < top - 3 && line.bottom > top + 3).length }; })()`, true) as { down: number; cut: number };
      assert.ok(cut.down > 20 && !cut.cut, JSON.stringify(cut));
    });
  });
});
