import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import { Browser, findBrowser, sleep } from "../narrated-video/scripts/lib/browser.ts";
import { Composer } from "../narrated-video/scripts/lib/compose.ts";
import { ffmpegPath } from "../narrated-video/scripts/lib/ffmpeg.ts";
import { type Made, writePage } from "../narrated-video/scripts/lib/page.ts";
import { commands, drawing, planned, ready, temporary } from "./tools.ts";

describe("a page", drawing, () => {
  const folder = temporary();
  const made = (name: string, title: string, type = "overview"): Made => {
    const file = join(folder, `${name}.mp4`);
    spawnSync(ffmpegPath(), ["-f", "lavfi", "-i", "color=c=teal:s=64x36:r=5:d=20", "-y", file], { windowsHide: true });
    const { video, plan } = planned(`---\ntitle: "${title}"\ntype: ${type}\nvoice: none\nsize: 640x360\n---\n## title: ${title}\nlink: https://example.com/?a=1&b="2" | More <here>\n\nWater & "soap" <b>help</b>. Read [the guide](https://example.com/guide) first.\n`);
    return { video: { ...video, name }, plan, file };
  };
  const html = async (videos: Made[], title = "All of them") => {
    const out = join(folder, `page-${videos.map(({ video }) => video.name).join("-")}`);
    await writePage(videos, out, title);
    return readFileSync(join(out, "index.html"), "utf8");
  };

  it("lists its videos when there are three or more", async () => {
    const few = await html([made("one", "First"), made("two", "Second")]);
    assert.ok(!few.includes('class="index"'));
    const many = await html([made("one", "First"), made("two", "Second", "tldr"), made("three", "Third")]);
    const list = /<details class="index">.*?<\/details>/s.exec(many)![0];
    for (const [name, title] of [["one", "First"], ["two", "Second"], ["three", "Third"]]) {
      assert.match(list, new RegExp(`href="#${name}"[^>]*><img src="${name}\\.jpg"[^>]*>${title}<`));
      assert.ok(many.includes(`id="${name}"`), name);
    }
    assert.match(list, /tldr/i);
  });
  it("has files with plain names, each film its own, whatever its script is called", async () => {
    const page = await html([made("Küche", "First"), made("Кот", "Second"), made("Пёс", "Third"), made("two words", "Fourth")]);
    assert.deepEqual([...page.matchAll(/<video[^>]* src="([^"]+)\.mp4/g)].map(([, name]) => name), ["Kuche", "film", "film-2", "two-words"]);
  });
  it("has a line under a video that brings one", async () => {
    const one = made("one", "First");
    one.video.settings.note = 'From <the> [report](https://example.com/r?a=1&b=2), "Q3"';
    const page = await html([one, made("two", "Second")]);
    assert.deepEqual(page.match(/<p class="nv-note">.*?<\/p>/g), ['<p class="nv-note">From &#60;the&#62; <a href="https://example.com/r?a=1&#38;b=2">report</a>, &#34;Q3&#34;</p>']);
  });
  it("has the idea of the film in one sentence below it, for those who do not watch", async () => {
    const one = made("one", "First");
    one.video.settings.idea = "Water & soap are enough";
    const page = await html([one]);
    assert.match(page, /<p class="nv-idea"><b>In one sentence<\/b> Water &#38; soap are enough<\/p>/);
    assert.match(page, /claude:search" content="[^"]*First\. Water &#38; soap are enough\. Play it/);
    assert.ok(page.indexOf('class="nv-idea"') > page.indexOf('class="nv-said"'), "it gives nothing away before the film");
    assert.ok(!(await html([made("two", "Second")])).includes('class="nv-idea"'));
  });
  it("shows text as text, whatever is in it", async () => {
    const page = await html([made("one", "Soap & <water>")]);
    assert.ok(!/<water>|<here>|<b>help/.test(page));
    assert.match(page, /href="https:\/\/example\.com\/guide"/);
    assert.ok(!/href="[^"]*"2/.test(page), "a quote does not end a link early");
  });
  it("needs nothing from anywhere else but a font, and does without that too", async () => {
    const page = await html([made("one", "First")]);
    const fetched = [...page.matchAll(/<(?:script|link|img|iframe|video|source)\b[^>]*?(?:src|href)="((?:https?:)?\/\/[^"]*)"/g)].map(([, url]) => url);
    assert.deepEqual(fetched.filter((url) => !url.startsWith("https://fonts.googleapis.com/")), []);
    assert.match(page, /font:[^;]*system-ui/);
    assert.match(page, /^<!DOCTYPE html>/);
    assert.match(page, /<title>All of them<\/title>/);
  });

  /** A film of colour alone, for a script. */
  const filmed = (name: string, source: string, type = "tutorial"): Made => {
    const file = join(folder, `${name}.mp4`);
    spawnSync(ffmpegPath(), ["-f", "lavfi", "-i", "color=c=teal:s=64x36:r=5:d=40", "-y", file], { windowsHide: true });
    const { video, plan } = planned(`---\ntitle: ${name}\ntype: ${type}\nsize: 640x360\n---\n${source}`);
    return { video: { ...video, name }, plan, file };
  };
  const CODE = "## title: Two steps\n\nTwo steps, and it runs.\n\n## terminal: Unpack <it>\n```\n$ tar -xf node.zip\n$ ls & echo \"done\"\nbin <lib>\n```\n\nFirst unpack it with tar. Then list what is there.\n\n## code: Write one file\n```ts\nconst a = 1 < 2;\n\nconsole.log(a);\n```\n\nThen write one file, with a constant in it.\n\n## recap: Done\n- Unpack\n- Write\n\nUnpack, and write.\n";
  it("stops a tutorial at each of its steps, when all has been said", async () => {
    const one = filmed("steps", CODE);
    const page = await html([one]);
    const panels = [...page.matchAll(/class="nv-step"[^>]*data-stop="([\d.]+)"[^>]*><b>(.*?)<\/b>/g)];
    assert.deepEqual(panels.map(([, , title]) => title), ["Your turn: Unpack &#60;it&#62;", "Your turn: Write one file"]);
    for (const [i, [, stop]] of panels.entries()) {
      const { spoken, end } = one.video.scenes[i + 1];
      assert.ok(+stop >= spoken[1] - 0.05 && +stop < end, `${spoken[1]} ${stop} ${end}`);
    }
    assert.match(page, /class="nv-steps"/);
    assert.ok(!(await html([filmed("steps", CODE, "overview")])).includes('class="nv-step"'), "only a tutorial does");
  });
  it("has code and commands as text to copy, without the prompt", async () => {
    const page = await html([filmed("steps", CODE)]);
    const [terminal, code] = [...page.matchAll(/<div class="nv-code"><pre>(.*?)<\/pre>/gs)].map(([, text]) => text);
    assert.equal(terminal, '<code data-prompt="$">tar -xf node.zip</code>\n<code data-prompt="$">ls &#38; echo &#34;done&#34;</code>\n<samp>bin &#60;lib&#62;</samp>');
    assert.equal(code, "<code>const a = 1 &#60; 2;\n\nconsole.log(a);</code>");
    assert.ok((page.match(/class="nv-copy"/g) ?? []).length >= 3);
  });
  it("shows a corrected sentence with its correction", async () => {
    const page = await html([filmed("edit", "## edit: It is [off -> on].\n- It moved | the organiser\n\n{claim} But it moved. {edit} So. {corrected}\n", "overview")]);
    assert.ok(page.includes("<h3>It is <del>off</del> <ins>on</ins>.</h3>"));
    // the title of a film must not say what is wrong
    const plain = filmed("wrong", "## edit: It is [off -> on].\n- It moved | the organiser\n\n{claim} But it moved. {edit} So. {corrected}\n", "overview");
    plain.video.settings.title = "";
    assert.match(await html([plain]), />It is off\?</);
  });
  it("has covers without captions, and nothing else is missing there", async () => {
    const { video, plan } = planned("---\nsize: 640x360\n---\n## list: Three things\n- One\n- Two\n\nThere is one, and there is two.\n");
    const composer = await Composer.open(video, plan);
    const texts = (bare: boolean) => {
      composer.bare = bare;
      composer.draw(plan.words[3].s + 0.1);
      return composer.pen.drawn.filter(({ kind }) => kind === "text").map(({ layer, text, x, y }) => `${layer} ${text} ${x} ${y}`);
    };
    const [all, without] = [texts(false), texts(true)];
    assert.ok(all.some((text) => text.startsWith("caption")));
    assert.deepEqual(without, all.filter((text) => !text.startsWith("caption")));
    composer.close();
  });

  describe("comes back to where its viewer was", ready && findBrowser() ? {} : { skip: "needs a browser, and nv setup" }, () => {
    type State = { t: number; paused: boolean; ended: boolean; idle: boolean; over: boolean; place: string; ticked: string[]; marks: string[]; count: string; text: string };
    const STATE = `(() => { const root = document.querySelector("#quiz"), v = root.querySelector("video"); return { t: v.currentTime, paused: v.paused, ended: v.ended, idle: root.classList.contains("nv-idle"),
      over: root.querySelector(".nv-over").checkVisibility(), place: root.querySelector(".nv-big").getAttribute("aria-label"), ticked: [...document.querySelectorAll(".nv-watched")].map((x) => x.getAttribute("aria-pressed")),
      marks: [...document.querySelectorAll(".index span")].map((x) => x.dataset.mark), count: document.querySelector(".index summary").dataset.mark, text: [...document.querySelectorAll(".index, .nv-said")].map((x) => x.textContent).join() }; })()`;
    let browser: Browser;
    let tab: Awaited<ReturnType<Browser["tab"]>>;
    let [length, stop] = [0, 0];
    const run = async (what = "0") => {
      await tab.run(what, true);
      return (await tab.run(STATE, true)) as State;
    };
    const until = async (fits: (now: State) => boolean, what: string) => {
      let now = await run();
      for (const end = Date.now() + 20_000; !fits(now); now = await run()) {
        assert.ok(Date.now() < end, `${what}: ${JSON.stringify({ ...now, text: "" })}`);
        await sleep(60);
      }
      return now;
    };
    const visit = async () => {
      await tab.goto(pathToFileURL(join(folder, "page-quiz-two-three/index.html")).href);
      await tab.settle();
      return run();
    };
    const video = 'document.querySelector("#quiz video")';
    before(async () => {
      const quiz = filmed("quiz", "## title: One moment\n\nThis film begins with some words that take their time, so that somebody can leave.\n\n## title: Fold it\n\nFold it once in the middle. {your turn 4} And that is all there is to it.\n", "overview");
      length = quiz.plan.duration;
      // as long as its plan, so that it can come to its end
      spawnSync(ffmpegPath(), ["-f", "lavfi", "-i", `color=c=teal:s=64x36:r=5:d=${length}`, "-g", "5", "-y", quiz.file], { windowsHide: true });
      const page = await html([quiz, made("two", "Second"), made("three", "Third")]);
      stop = Number(/data-stop="([\d.]+)"/.exec(page)![1]);
      browser = await Browser.start(["--mute-audio", "--autoplay-policy=no-user-gesture-required", "--allow-file-access-from-files"]);
      tab = await browser.tab({ width: 1280, height: 860, scale: 1 });
    });
    after(() => browser?.close());

    it("starts at the beginning, with nothing marked", async () => {
      const { t, over, ticked, marks, count } = await visit();
      assert.deepEqual([t, over, ticked, marks, count], [0, false, ["false", "false", "false"], ["", "", ""], ""]);
    });
    it("opens a film where it was left, and changes no text", async () => {
      const { text } = await run(`${video}.currentTime = 4`);
      await until(({ marks }) => / left$/.test(marks[0]), "the place is kept");
      const back = await visit();
      assert.ok(Math.abs(back.t - 4) < 0.2 && back.paused && back.idle && back.over, JSON.stringify({ ...back, text: "" }));
      assert.equal(back.place, "Go on from 0:04");
      assert.equal(back.text, text);
      await run('document.querySelector("#quiz .nv-big").click()');
      assert.ok((await until(({ t, paused }) => !paused && t > 4.1, "it goes on")).t < 7);
      await run(`${video}.pause()`);
      await visit();
      await run('document.querySelector("#quiz .nv-over").click()');
      const again = await until(({ t, paused }) => !paused && t > 0.1, "it starts over");
      assert.ok(again.t < 3 && !again.over);
    });
    it("comes back before a step that was still to be done", async () => {
      await run(`document.querySelector("#quiz .nv-steps").click(); ${video}.currentTime = ${stop - 0.4}; ${video}.play()`);
      await until(({ paused, t }) => paused && t >= stop - 0.05, "it waits");
      const back = await visit();
      assert.ok(back.t < stop, `${back.t} ${stop}`);
      await run('document.querySelector("#quiz .nv-steps").click(); document.querySelector("#quiz .nv-big").click()');
      await until(({ paused, t }) => paused && t >= stop - 0.05, "it waits again");
    });
    it("ticks a film that has been seen to its end, or that somebody ticks", async () => {
      await run(`document.querySelector("#quiz .nv-on-with-it").click(); ${video}.currentTime = ${length - 1.5}`);
      await until(({ ended }) => ended, "the end");
      await run('document.querySelector("#two .nv-watched").click()');
      const back = await visit();
      assert.deepEqual([back.t, back.ticked, back.marks, back.count], [0, ["true", "true", "false"], ["watched", "watched", ""], "2 watched"]);
      const { ticked, count } = await run('document.querySelector("#two .nv-watched").click()');
      assert.deepEqual([ticked, count], [["true", "false", "false"], "1 watched"]);
    });
  });

  // so that a viewer can select what was just said, and comment on it
  describe("in a browser", ready && findBrowser() ? {} : { skip: "needs a browser, and nv setup" }, () => {
    const { folder: pictures, nv } = commands({});
    type Box = { mark: string; text: string; x: number; y: number; w: number; h: number; behind?: boolean };
    const look = async (size: string) => {
      await html([made("one", "First")]);
      const { status, out } = nv("shot", join(folder, "page-one/index.html"), "--size", size, "--scale", "1", "mark=.nv-view", "mark=.nv-said", "mark=.nv-said p", "page.png", "click=.nv-grow", "wait=200", "full.png");
      assert.equal(status, 0, out);
      const [, height] = size.split("x").map(Number);
      return (["page", "full"] as const).map((name) => {
        const { elements } = JSON.parse(readFileSync(join(pictures, `${name}.json`), "utf8")) as { elements: Box[] };
        const [view, said, words] = [".nv-view", ".nv-said", ".nv-said p"].map((mark) => elements.find((e) => e.mark === mark)!);
        assert.ok(words && !words.behind && words.y >= said.y - 1 && words.y + 20 <= height, `${name} at ${size}: the text can be reached`);
        return { view, said, words };
      });
    };
    for (const size of ["1000x830", "1280x720", "390x760"]) it(`has the words right under the picture, at ${size}`, async () => {
      for (const { view, said, words } of await look(size)) {
        assert.ok(words.y - (view.y + view.h) < (size.startsWith("390") ? 130 : 90), `${words.y - (view.y + view.h)} px`);
        assert.ok(said.h >= 70, `${said.h} px of text`);
      }
    });
    it("has them beside the picture when that leaves it larger", async () => {
      const [, { view, said }] = await look("1700x800");
      assert.ok(said.x >= view.x + view.w && said.h > 700 && view.w > 1300, JSON.stringify({ view, said }));
    });
  });
});
