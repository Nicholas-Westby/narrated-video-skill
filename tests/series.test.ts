// Many films at once: their voices in one go, one line for each, and one sheet for those that look new.
import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { Log } from "../narrated-video/scripts/lib/log.ts";
import { Problems } from "../narrated-video/scripts/lib/problems.ts";
import { Room } from "../narrated-video/scripts/lib/render.ts";
import { parse } from "../narrated-video/scripts/lib/script.ts";
import { asOne, assemble } from "../narrated-video/scripts/lib/voice.ts";
import { commands, drawing, humming, temporary } from "./tools.ts";

const film = (title: string, words: string, more = "") => `---\nsize: 320x320\ncaptions: off\n${more}---\n## title: ${title}\n\n${words}\n\n## words: What to do\n\nThen we *go* home.\n`;

describe("a series of films", drawing, () => {
  const voice = temporary();
  before(() => void (process.env.NV_TTS = humming(voice)));
  after(() => void delete process.env.NV_TTS);
  const said = () => readFileSync(join(voice, "voice/scripts/said.txt"), "utf8").trim().split("\n");

  it("is spoken in one go, with one voice after the other, and each film says its names its own way", () => {
    const { folder, nv, put } = commands({
      "one.md": film("One", "This is Zerlina.", "say: Zerlina = tser-leena\n"),
      "two.md": film("Two", "Here is Zerlina."),
      "three.md": film("Three", "Somebody else speaks.", "voice: am_puck\n"),
      "README.md": "# Films\n\n## Usage\n\nNo film.\n",
    });
    const events = (name: string) => readFileSync(join(folder, `.nv/${name}/events.jsonl`), "utf8").trim().split("\n").map((line) => JSON.parse(line) as { event: string });
    const { status, out } = nv("build", "*.md");
    assert.equal(status, 0, out);
    for (const name of ["one", "two", "three"]) {
      assert.ok(statSync(join(folder, `${name}.mp4`)).size > 1000, out);
      assert.match(out, new RegExp(`^ok  ${name}\\.mp4  0:0\\d\\.\\d  320x320`, "m"));
      assert.ok(!events(name).some(({ event }) => event === "say.ts"), "the voice was started for one film alone");
    }
    // two voices, and so two takes; what two films say in the same words is spoken once
    assert.equal(events("_films").filter(({ event }) => event === "say.ts").length, 2);
    assert.equal(said().length, 5);
    assert.ok(said().some((line) => line.endsWith("This is [Zerlina](=tser-leena).")) && said().some((line) => line.endsWith("Here is Zerlina.")), said().join("\n"));
    assert.match(out, /^3 films in \d+ s\nlook once: \.nv\/_films\/sheet\.jpg /m);
    assert.ok(existsSync(join(folder, ".nv/_films/sheet.jpg")) && existsSync(join(folder, ".nv/two/sheet.jpg")));

    // those that are finished are left alone, unless the file is gone
    const stamp = (name: string) => statSync(join(folder, `${name}.mp4`)).mtimeMs;
    const made = stamp("one");
    rmSync(join(folder, "three.mp4"));
    const again = nv("build", "one.md", "two.md", "three.md");
    assert.match(again.out, /^3 films in \d+ s, 3 look like the last time$/m);
    assert.deepEqual([stamp("one"), again.out.match(/^ok .*/gm)?.length], [made, 1], again.out);
    assert.ok(statSync(join(folder, "three.mp4")).size > 1000);
    assert.ok(!again.out.includes("look once"), again.out);
    // another word that is as long as the last one: the film looks the same, and is made again all the same
    put("two.md", film("Two", "Here is somebody."));
    assert.match(nv("build", "*.md").out, /^ok  two\.mp4 .*\n3 films in \d+ s, 3 look like the last time$/m);
    put("two.md", film("Two, changed", "Here is somebody."));
    const changed = nv("build", "*.md");
    assert.match(changed.out, /, 2 look like the last time\nlook once/);
    assert.equal(said().length, 6);
    const page = nv("page", "*.md", "--title", "Three films", "--out", "page");
    assert.equal(page.status, 0, page.out);
    assert.ok(["one", "two", "three"].every((name) => existsSync(join(folder, `page/${name}.mp4`))), page.out);
  });

  it("goes on without the film that has a mistake in it", () => {
    const { folder, nv } = commands({ "good.md": film("Good", "All is well."), "bad.md": film("Bad", "It {Dog: hop} hops."), "fine.md": film("Fine", "This is fine, too.") });
    const check = nv("check", "good.md", "bad.md", "fine.md", "--sheet");
    assert.equal(check.status, 2);
    assert.match(check.out, /^E mark bad\.md:\d+ /m);
    assert.match(check.out, /^(ok  )?good\.md  2 scenes, /m);
    assert.match(check.out, /^2 of 3 films checked\nlook once: \.nv\/_films\/draft\.jpg/m);
    const build = nv("build", "good.md", "bad.md", "fine.md");
    assert.equal(build.status, 2);
    assert.match(build.out, /^2 of 3 films in /m);
    assert.deepEqual(["good", "bad", "fine"].map((name) => existsSync(join(folder, `${name}.mp4`))), [true, false, true]);
    assert.match(nv("build", "good.md", "fine.md", "--out", "x.mp4").out, /^E --out is for one film, and here are 2/);
    assert.match(nv("check", "clips/*.md").out, /^E clips\/\*\.md: no script is called like that/);
  });

  it("finds for every film the clips that were spoken for all of them", () => {
    const folder = temporary();
    const open = (name: string, source: string) => parse(join(folder, name), source, new Problems());
    const videos = [open("a.md", film("A", "Zerlina and [Kew](/kj'u/) meet, {pause 0.5} and two Ms.\n\nZerlina goes.", "say: Zerlina = tser-leena\n")), open("b.md", film("B", "Zerlina again."))];
    const [all, ...rest] = asOne(videos);
    assert.equal(rest.length, 0);
    assert.deepEqual(all.scenes.map(({ index }) => index), [0, 1, 2, 3]);
    /** The names of the clips, which stand for what is said and how. */
    const keys = (video: typeof all) => assemble(video, new Log(join(folder, "a.md")), false).track;
    const words = (video: typeof all) => keys(video).words.map(({ w }) => w);
    assert.deepEqual(words(all), videos.flatMap(words));
  });
});

describe("the room for drawing", () => {
  it("is shared: whoever comes gets what is free, and waits while nothing is", async () => {
    process.env.NV_JOBS = "3";
    const room = new Room();
    delete process.env.NV_JOBS;
    assert.equal(room.size, 3);
    assert.deepEqual([await room.take(2), await room.take(4)], [2, 1]);
    let got = 0;
    const third = room.take(2).then((some) => (got = some));
    await new Promise((done) => setTimeout(done, 5));
    assert.equal(got, 0);
    room.give(1);
    await third;
    assert.equal(got, 1);
  });
});
