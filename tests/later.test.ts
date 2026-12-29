// Where viewers would ask or object now, and the film gets to it later, a slip at the upper edge says when: {later: SQL Server | moving from CSV
// to SQL Server}. On the page it is a button that leads there, and another one leads back.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import { Browser, findBrowser, sleep } from "../narrated-video/scripts/lib/browser.ts";
import { clock } from "../narrated-video/scripts/lib/parts.ts";
import { Log } from "../narrated-video/scripts/lib/log.ts";
import { piecesOf } from "../narrated-video/scripts/lib/pieces.ts";
import { commands, drawing, errors, planned, ready, staged, temporary } from "./tools.ts";

const film = (mark: string, more = "", top = "") => `---
title: From a file to a database
${top}---
## list: What is a CSV file?
- 📄 Rows | one line each
- 🔤 Columns | commas between them

A CSV file is a table as plain text. Every one of its rows is a line. ${mark} Commas stand between the columns. Any program can read such a file, and nobody needs a server for it.

## list: Where it gets slow
- 🐢 Search | reads all of it
- 🔒 Writing | one at a time

For a hundred lines that is enough. With a million of them, a search reads the whole file from its first line to its last one, every single time. And while one program is writing, all others have to wait until it is done, or they read half a line.${more}

## flow: Moving to SQL Server
- 📄 File
- 🗄️ Database
- File -> Database: import

An import reads the file once, line by line. After that the database finds a line without reading the others. The smallest edition costs nothing. Keep the old file until the numbers agree.
`;
const slips = (source: string) => {
  const { video, plan, codes, problems } = planned(source);
  return { video, plan, codes, problems, all: video.scenes.flatMap(({ directions }) => directions.filter(({ verb }) => verb === "later")) };
};

describe("an answer that comes later", () => {
  it("is announced with the time at which its scene begins", () => {
    const { video, plan, codes, all } = slips(film("{later: SQL Server | moving from CSV to SQL Server}"));
    const [, , scene] = video.scenes;
    assert.deepEqual(all.map(({ says }) => says), [["moving from CSV to SQL Server", clock(scene.start)]]);
    assert.equal(all[0].leads!.t, scene.start);
    const commas = plan.words.find(({ w }) => w === "Commas")!;
    assert.ok(Math.abs(all[0].t - commas.s) < 0.3, `${all[0].t}, ${commas.s}`);
    assert.ok(!codes.includes("later"), codes.join());
    // and nobody waits for it: it is only to be read
    assert.ok(Math.abs(plan.duration - planned(film("")).plan.duration) < 0.05);
  });
  it("or, when no scene is called that, with the time of the sentence that says it", () => {
    const { video, plan, all } = slips(film("{later: costs nothing | what it costs}"));
    const said = plan.words.findLast(({ w }, i) => w === "The" && plan.words[i + 1].w === "smallest")!;
    assert.ok(said.s - all[0].leads!.t! >= 0 && said.s - all[0].leads!.t! < 0.4, `${all[0].leads!.t}, ${said.s}`);
    assert.ok(all[0].leads!.t! > video.scenes[2].start);
    assert.deepEqual(all[0].says, ["what it costs", clock(all[0].leads!.t!)]);
  });
  it("is called what its scene is called, unless the script says something else", () => {
    for (const mark of ["{later: SQL Server}", "{later moving to sql server}", "{ahead: Moving to SQL Server}", "{answered later: SQL Server}"]) assert.equal(slips(film(mark)).all[0].says![0], "Moving to SQL Server", mark);
    assert.equal(slips(film("{later: the smallest edition}")).all[0].says![0], "the smallest edition");
  });
  it("can be given in a few words at once, without a time", () => {
    const { all, codes } = slips(film("{aside: Excel can read it, too}"));
    assert.deepEqual([all[0].says, all[0].leads!.t], [["Excel can read it, too", ""], undefined]);
    assert.ok(!codes.includes("later"));
  });
  it("has to come, and to come later", () => {
    const wrong = (mark: string, more = "") => errors(film(mark, more)).join("\n");
    assert.match(wrong("{later: Oracle}"), /^mark: \{later: Oracle\}: no later scene is called that, and none says it Fix: .*"Where it gets slow", "Moving to SQL Server"/);
    assert.match(wrong("", " {later: What is a CSV file | what a CSV file is}"), /comes before this/);
    assert.match(wrong("{later}"), /what comes later\? Fix: \{later: TITLE OF A LATER SCENE \| what one learns there\}/);
    assert.match(wrong("{aside:}"), /what does it say\?/);
    assert.equal(wrong("{later: SQL Server}"), "");
  });
  it("leaves an item its name", () => {
    const { all, video } = slips(film("{Later}").replace("🔤 Columns", "🔤 Later"));
    assert.deepEqual([all.length, video.scenes[0].items[1].marked], [0, true]);
  });
  it("is worth it only for those who would wait long, and only now and then", () => {
    const told = (source: string) => slips(source).problems.filter(({ code }) => code === "later").map(({ message }) => message);
    // the answer comes with the next breath
    assert.match(told(film("", " {later: SQL Server}")).join(), /comes \d+ s later anyway/);
    // one after the other
    assert.match(told(film("{later: SQL Server} Lines end with a line break. {aside: Excel can read it, too}")).join(), /\d+ s after the one before/);
    // nobody can read that while they listen
    assert.match(told(film("{later: SQL Server | how all of these lines get from a file into the tables of a database}")).join(), /too long to be read in passing/);
    assert.deepEqual(told(film("{later: SQL Server}")), []);
  });
});

describe("the slip on the picture", drawing, () => {
  const top = async (size: string, mark = "{later: SQL Server | moving from CSV to SQL Server}") => {
    const { video, composer } = await staged(film(mark).replace(/^---\n[^]*?---\n/, ""), size);
    const [slip] = video.scenes[0].directions;
    const at = (t: number) => {
      composer.draw(t);
      return composer.pen.drawn.filter(({ alpha }) => alpha > 0.05).map((d) => ({ ...d }));
    };
    return { video, composer, slip, at, shown: (t: number) => at(t).filter(({ layer }) => layer === "slip") };
  };
  for (const size of ["1080p", "square", "vertical"]) it(`lies where nothing else is, at ${size}`, async () => {
    const { slip, at, shown } = await top(size);
    const all = shown(slip.t + 1.5);
    const texts = all.filter(({ kind }) => kind === "text").map(({ text }) => text);
    assert.ok(texts.includes(`at ${slip.says![1]}`) && texts.includes("moving from CSV to SQL Server"), texts.join("|"));
    for (const other of at(slip.t + 1.5).filter(({ layer, kind }) => layer !== "slip" && kind !== "box")) for (const one of all) {
      assert.ok(one.x + one.w <= other.x || other.x + other.w <= one.x || one.y + one.h <= other.y + 2 || other.y + other.h <= one.y, `${one.text} on ${other.text}`);
    }
    assert.ok(all.every(({ x, y, w, size: letters, kind }) => x >= 0 && y >= 0 && x + w <= 1920 && (kind !== "text" || letters >= 26)));
  });
  it("comes with its word, stays long enough to be read, and goes by itself", async () => {
    const { slip, video, shown } = await top("1080p");
    assert.equal(shown(slip.t - 0.05).length, 0);
    assert.ok(shown(slip.t + 4).length > 1);
    assert.equal(shown(Math.min(slip.t + 8.5, video.scenes[0].end - 0.01)).length, 0);
  });
  it("is drawn again when its time changes, and no other scene is", () => {
    const keys = (more: string) => {
      const { video, plan } = planned(film("{later: SQL Server}", more));
      return piecesOf(video, plan, new Log(join(temporary(), "a.md"))).map(({ own }) => own);
    };
    const [first, , last] = keys("");
    const [again, , end] = keys(" That is how it has always been, and it will never be any other way.");
    assert.notEqual(again, first);
    assert.equal(end, last);
  });
});

describe("a slip on the page", ready && findBrowser() ? {} : { skip: "needs a browser, and nv setup" }, () => {
  it("leads there and back again", async () => {
    const { folder, nv } = commands({ "a.md": film("{later: SQL Server | moving from CSV to SQL Server}", "", "voice: none\nsize: 640x360\nfps: 10\ncaptions: on\n") });
    for (const step of ["build", "page"]) {
      const { status, out } = nv(step, "a.md");
      assert.equal(status, 0, out);
    }
    const html = readFileSync(join(folder, "a-page/index.html"), "utf8");
    const [, go] = /class="nv-slip"[^>]* data-go="([\d.]+)"/.exec(html)!;
    assert.match(html, new RegExp(`<div class="nv-later"><button type="button" data-go="${go}">at ${clock(Number(go))}</button> moving from CSV to SQL Server</div>`));
    const browser = await Browser.start(["--mute-audio", "--autoplay-policy=no-user-gesture-required", "--allow-file-access-from-files"]);
    try {
      const tab = await browser.tab({ width: 1000, height: 800, scale: 1 });
      await tab.goto(pathToFileURL(join(folder, "a-page/index.html")).href);
      await tab.settle();
      const state = () => tab.run<{ t: number; playing: boolean; slip: boolean; back: string; over: boolean }>(`(() => {
        const [video, slip, back] = ["video", ".nv-slip", ".nv-return"].map((name) => document.querySelector(name));
        const [r, all] = [slip.getBoundingClientRect(), video.getBoundingClientRect()];
        return { t: video.currentTime, playing: !video.paused, slip: slip.checkVisibility(), back: back.checkVisibility() ? back.textContent.trim() : "", over: r.top >= all.top && r.left >= all.left && r.right <= all.right && r.bottom < all.top + all.height * 0.2 };
      })()`);
      const until = async (so: (now: Awaited<ReturnType<typeof state>>) => boolean) => {
        for (let tries = 0; ; tries++) {
          const now = await state();
          if (so(now) || tries === 200) return now;
          await sleep(50);
        }
      };
      const [, from] = /class="nv-slip"[^>]* data-from="([\d.]+)"/.exec(html)!;
      assert.equal((await state()).slip, false, "not before its time");
      await tab.run(`document.querySelector("video").currentTime = ${Number(from) + 1}`);
      const there = await until(({ slip }) => slip);
      assert.ok(there.slip && there.over && !there.back, JSON.stringify(there));
      await tab.run('document.querySelector(".nv-slip").click()', true);
      const gone = await until(({ t, playing }) => playing && t >= Number(go));
      assert.ok(gone.playing && gone.t >= Number(go) - 0.1 && gone.t < Number(go) + 3 && !gone.slip, JSON.stringify(gone));
      assert.match(gone.back, new RegExp(`Back to ${clock(Number(from) + 1)}`));
      // whoever leaves the page now comes back to where they really were
      const kept = await tab.run<string>('Object.entries(localStorage).find(([key]) => key.startsWith("nv-at-"))?.[1] ?? ""');
      assert.ok(Math.abs(Number(kept.split(" ")[0]) - Number(from) - 1) < 1.5, kept);
      await tab.run('document.querySelector(".nv-return button").click()', true);
      const back = await until(({ t }) => t < Number(from) + 2);
      assert.ok(back.playing && back.t > Number(from) - 3 && back.t < Number(from) + 2 && !back.back, JSON.stringify(back));
      // somebody who is past the answer finds it again in the text of the film, and has a way back from there, too
      const late = await tab.run<number>(`(() => {
        window.wrong = [];
        addEventListener("error", ({ message }) => wrong.push(message));
        const video = document.querySelector("video");
        video.pause();
        return video.currentTime = Math.min(video.duration - 1, ${Number(go) + 3});
      })()`);
      await until(({ t }) => Math.abs(t - late) < 0.2);
      await tab.run('document.querySelector(".nv-later button").click()', true);
      const before = await until(({ t, playing }) => playing && t > Number(go) + 0.4 && t < late - 0.6);
      assert.ok(before.t < late - 0.6, JSON.stringify(before));
      assert.match(before.back, new RegExp(`Back to ${clock(late)}`));
      assert.deepEqual(await tab.run("wrong"), []);
    } finally {
      await browser.close();
    }
  });
});
