// Makes real, very small videos: silent, so that they take seconds.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { ffmpegPath } from "../narrated-video/scripts/lib/ffmpeg.ts";
import { Log } from "../narrated-video/scripts/lib/log.ts";
import { prune } from "../narrated-video/scripts/lib/pieces.ts";
import { SKILL, commands, drawing } from "./tools.ts";

const script = (third = "Third") => `---
title: "A test"
voice: none
size: 640x360
fps: 10
---

## title: First
icon: 🐢

The first scene says this.

## flow: Second
- 💻 Browser
- ⚡ Cache
- Browser -> Cache: asks
link: https://example.com/cache | About caches

The browser asks the cache.

## list: ${third}
- 🔒 One thing
- ⚡ Another

There is one thing. And there is another.
`;

/** What ffmpeg says about a file: its size, its length, and a hash of every picture. */
function pictures(file: string): string[] {
  const { stdout } = spawnSync(ffmpegPath(), ["-v", "error", "-i", file, "-map", "0:v", "-f", "framemd5", "-"], { encoding: "utf8", maxBuffer: 2 ** 26 });
  return stdout.split("\n").filter((line) => line && !line.startsWith("#")).map((line) => line.split(",").at(-1)!.trim());
}

it("a build only names the warnings that the check has told in full", drawing, () => {
  const { nv, put } = commands({ "a.md": script().replace("fps: 10", "fps: 10\nsay: Qux = kucks, Quux = kwucks").replace("- ⚡ Another", "- ⚡ Another\n- 🐘 Elephant") });
  const full = /^W unsaid a\.md:\d+ the captions say nothing about "Elephant" Fix: /m;
  assert.match(nv("check", "a.md").out, full);
  const { status, out } = nv("build", "a.md");
  assert.equal(status, 0, out);
  assert.match(out, /^W as in the check: say:1, unsaid:25$/m, "two about the same line are named once");
  assert.doesNotMatch(out, full);
  assert.doesNotMatch(nv("build", "a.md", "--out", "b.mp4").out, full, "whatever the video is called");
  // a script that nobody has checked is told about in full
  put("a.md", script("Last").replace("- ⚡ Another", "- ⚡ Another\n- 🐘 Elephant"));
  assert.match(nv("build", "a.md").out, full);
});

it("a scene is drawn again when what it is made of has changed", drawing, () => {
  const text = (extra = "") => `---\nvoice: none\napproach: engaging\nsize: 640x360\nfps: 10\n${extra}---\n## custom: One\nmodule: one.ts\n\nThis is what the numbers say.\n\n## steps: Two\n- Open it\n- Close it\n\nOpen it. Then close it.\n`;
  const { nv, put } = commands({
    "a.md": text(),
    "data.json": "[1]",
    "size.ts": "export const size = 60;\n",
    "one.ts": `import { readFileSync } from "node:fs";\nimport { size } from "./size.ts";\nimport type { DrawCustom } from "${SKILL.replaceAll("\\", "/")}/scripts/lib/scenes/common.ts";\nconst data = JSON.parse(readFileSync(new URL("data.json", import.meta.url), "utf8"));\nexport const draw: DrawCustom = (pen, scene, area) => pen.text(String(data), area.x, area.y + 90, { size });\n`,
  });
  const changed = () => /^changed.*|^nothing.*|^look once.*/m.exec(nv("build", "a.md").out)?.[0] ?? "";
  assert.match(changed(), /^look once/);
  assert.match(changed(), /^nothing looks different/);
  put("data.json", "[2, 3]");
  assert.match(changed(), /changed\.jpg.*scene 1\b/, "a file that the drawing reads");
  put("size.ts", "export const size = 90;\n");
  assert.match(changed(), /changed\.jpg.*scene 1\b/, "a file that it imports");
  put("a.md", text("type: tutorial\n"));
  assert.match(changed(), /^look once/, "the steps of a tutorial look different");
});

it("nv at tells how loud a stretch of the finished film is", drawing, () => {
  const { nv, put } = commands({ "a.md": "---\nvoice: none\nsize: 640x360\nfps: 10\n---\n## title: Quiet\n\n{pause 3} {sound: bell} {pause 3}\n" });
  const ask = (time = "1-5") => /^ {2}sound, dB every 0\.2 s: (.*)$/m.exec(nv("at", "a.md", time).out)?.[1].split(" ").map(Number);
  assert.equal(ask(), undefined, "there is no film yet");
  assert.match(nv("build", "a.md").out, /^ok/m);
  const loud = ask()!;
  assert.deepEqual(ask("5-1"), loud);
  assert.match(nv("at", "a.md", "0.5-2").out, /^ {2}sound: silence$/m);
  assert.match(nv("at", "a.md", "50-60").out, /^E 50-60 is no stretch of this video, which lasts \d\.\d s$/m);
  const rings = loud.findIndex((dB) => dB > -50);
  assert.ok(loud.length === 20 && rings > 3 && rings < 17 && loud.slice(0, rings - 1).every((dB) => dB === -90) && Math.max(...loud) > -35, loud.join(" "));
  put("a.md", "---\nvoice: none\nsize: 640x360\nfps: 10\n---\n## title: Quiet\n\n{pause 2} {sound: bell} {pause 4}\n");
  assert.equal(ask(), undefined, "that film is an old one");
});

it("one file can draw several scenes, each with options of its own", drawing, () => {
  const { nv, put } = commands({
    "a.md": "---\nvoice: none\nsize: 640x360\nfps: 10\n---\n## custom: One\nmodule: two.ts\ntone: quiet\n\nThis is the first of the two.\n\n## custom: Two\nmodule: two.ts#second\ntone: loud\n\nAnd this is the second one.\n",
    "two.ts": `import type { DrawCustom } from "${SKILL.replaceAll("\\", "/")}/scripts/lib/scenes/common.ts";\nexport const draw: DrawCustom = (pen, scene, area) => pen.text(\`first \${scene.opts.tone}\`, area.x, area.y + 90, { size: 60 });\nexport const second: DrawCustom = (pen, scene, area) => pen.text(\`second \${scene.opts.tone}\`, area.x, area.y + 90, { size: 60 });\n`,
  });
  assert.match(nv("check", "a.md").out, /^ok {2}2 scenes/m);
  assert.match(nv("at", "a.md", "0:01", "the second").out, /first quiet@[\s\S]*second loud@/);
  put("a.md", "## custom: One\nmodule: gone.ts#second\n\nThis is one.\n");
  assert.match(nv("check", "a.md").out, /^E file a\.md:1 no file gone\.ts \(looked in /m);
});

const ENDLESS = "\n## custom: Stuck\nmodule: loop.ts\n\nThis one hangs.\n";
const LOOP = `import type { DrawCustom } from "${SKILL.replaceAll("\\", "/")}/scripts/lib/scenes/common.ts";\nexport const draw: DrawCustom = (pen, scene) => {\n  while (pen.p(scene.start + 0.8, 0.1) > 0);\n};\n`;

it("a scene that never gets done is stopped, and named", drawing, () => {
  const { nv } = commands({ "a.md": `---\nvoice: none\nsize: 640x360\nfps: 10\n---\n## title: Fine\n\nThis works.\n${ENDLESS}`, "loop.ts": LOOP });
  process.env.NV_PATIENCE = "8";
  const { status, out } = nv("build", "a.md");
  delete process.env.NV_PATIENCE;
  assert.equal(status, 1, out);
  assert.match(out, /^E drawing scene [\d, ]+ failed: no picture for 8 s after scene 2 at [\d.]+ s\. In a custom scene that is a loop without an end/m);
});

describe("two builds at once", drawing, () => {
  const { folder, start, put } = commands({ "a.md": script() });
  const path = (name: string) => join(folder, name);
  const size = (name: string) => /, (\d+x\d+)/.exec(spawnSync(ffmpegPath(), ["-hide_banner", "-i", path(name)], { encoding: "utf8" }).stderr)?.[1];

  it("of one script, in two sizes, each make their own video", async () => {
    const [wide, tall] = await Promise.all([start("build", "a.md"), start("build", "a.md", "--size", "360x640", "--out", "tall.mp4")]);
    assert.deepEqual([wide.status, tall.status], [0, 0], wide.out + tall.out);
    assert.deepEqual([size("a.mp4"), size("tall.mp4")], ["640x360", "360x640"]);
    assert.match(tall.out, /look once: \.nv\/tall\/sheet\.jpg/);
  });

  it("and a page takes the one with the name of the script, or else the one that is up to date", async () => {
    const film = async () => JSON.parse(/publish_files (\{.*\})/.exec((await start("page", "a.md")).out)![1]).files[1].as;
    assert.equal(await film(), "a.mp4");
    put("a.md", script("Another"));
    assert.equal((await start("build", "a.md", "--out", "tall.mp4")).status, 0);
    assert.equal(await film(), "tall.mp4");
  });

  it("of one video, after a change: the older one stops, and the newer one makes it", async () => {
    put("loop.ts", LOOP);
    put("a.md", script("The old text") + ENDLESS);
    const old = start("build", "a.md");
    while (!readdirSync(path(".nv/a")).some((name) => name.startsWith("work-"))) await new Promise((done) => setTimeout(done, 20));
    put("a.md", script("The new text"));
    const [first, second] = await Promise.all([old, start("build", "a.md")]);
    assert.equal(second.status, 0, second.out);
    assert.equal(first.status, 1, first.out);
    assert.match(first.out, /^E stopped, because a newer build of a\.mp4 has started\. That one makes the video$/m);
    assert.match(JSON.stringify(JSON.parse(readFileSync(path(".nv/a/report.json"), "utf8")).scenes), /The new text/);
  });

  it("leave nothing of their work behind, and clean up after one that was killed", async () => {
    mkdirSync(path(".nv/a/work-999999999"));
    assert.equal((await start("build", "a.md")).status, 0);
    assert.deepEqual((readdirSync(path(".nv"), { recursive: true }) as string[]).filter((name) => /work-|\.part/.test(name)), []);
  });

  it("are stopped by a newer one of the same video only, and not by what cannot be read just then", () => {
    const [mine, other] = [new Log(path("c.md"), path("c.mp4")), new Log(path("d.md"), path("d.mp4"))];
    const turns = () => readdirSync(tmpdir()).filter((name) => /^nv-turn-[\da-f]{16}\.txt$/.test(name));
    const before = new Set(turns());
    mine.begin(path("c.mp4"));
    const turn = join(tmpdir(), turns().find((name) => !before.has(name) && readFileSync(join(tmpdir(), name), "utf8").startsWith(`${process.pid} `))!);
    // another build finds the file just as this one is writing it: there is nothing in it yet
    const id = readFileSync(turn, "utf8");
    writeFileSync(turn, "");
    other.begin(path("d.mp4"));
    assert.ok(existsSync(turn), "taken for one of a build that was stopped");
    writeFileSync(turn, id);
    assert.equal(mine.outdated(), false);
    // a virus scanner holds on to it for a moment: that says nothing about who is newer
    rmSync(turn);
    mkdirSync(turn);
    assert.equal(mine.outdated(), false);
    rmSync(turn, { recursive: true });
    assert.equal(mine.outdated(), true, "the newer one is done already");
    for (const log of [mine, other]) log.end();
  });

  it("know each other by the place of the video, and none takes away what another one needs", () => {
    const [here, there] = [new Log(path("a.md"), path("en/film.mp4")), new Log(path("a.md"), path("de/film.mp4"))];
    assert.notEqual(here.dir, there.dir);
    here.begin(path("en/film.mp4"));
    there.begin(path("de/film.mp4"));
    assert.deepEqual([here.outdated(), there.outdated()], [false, false], "the same name in two folders");
    mkdirSync(path("other"), { recursive: true });
    const elsewhere = new Log(path("other/b.md"), path("de/film.mp4"));
    elsewhere.begin(path(process.platform === "win32" ? "DE/Film.mp4" : "de/film.mp4"));
    assert.deepEqual([here.outdated(), there.outdated(), elsewhere.outdated()], [false, true, false], "the same place from two folders");
    // forty newer pieces of others, and one that a build is just drawing
    const file = (name: string, age: number) => {
      put(`.nv/_pieces/${name}`, name);
      utimesSync(path(`.nv/_pieces/${name}`), new Date(Date.now() - age * 1000), new Date(Date.now() - age * 1000));
      return path(`.nv/_pieces/${name}`);
    };
    const mine = file("mine.mp4", 5000);
    here.claim([mine]);
    utimesSync(mine, new Date(Date.now() - 5e6), new Date(Date.now() - 5e6));
    for (const [name, age] of [[`half.mp4.${process.pid}.part.mp4`, 1200], [`long.mp4.${process.pid}.part.mp4`, 4000], ["dead.mp4.999999999.part.mp4", 5], ["old.mp4", 3000]] as const) file(name, age);
    for (let i = 0; i < 41; i++) file(`new${i}.mp4`, i);
    prune(there);
    const left = readdirSync(path(".nv/_pieces"));
    assert.deepEqual(["mine.mp4", `half.mp4.${process.pid}.part.mp4`, `long.mp4.${process.pid}.part.mp4`, "dead.mp4.999999999.part.mp4", "old.mp4", "new1.mp4"].map((name) => left.includes(name)), [true, true, false, false, false, true]);
    for (const log of [here, there, elsewhere]) log.end();
  });
});

it("what a killed run left half written is made again", drawing, () => {
  const { folder, nv } = commands({ "a.md": script() });
  const first = nv("build", "a.md");
  assert.equal(first.status, 0, first.out);
  for (const name of ["report.json", "draft.json"]) writeFileSync(join(folder, ".nv/a", name), '{"source": "---');
  writeFileSync(join(folder, ".nv/_shots.json"), "{");
  const { status, out } = nv("build", "a.md");
  assert.equal(status, 0, out);
  assert.match(out, /^ok {2}a\.mp4/m);
  assert.match(nv("shot", "again").out, /nothing like that was taken/);
});

it("captions that somebody has corrected by hand are not overwritten", drawing, () => {
  const { folder, nv, put } = commands({ "a.md": script().replace("fps: 10", "fps: 10\ncaptions: file"), "a.vtt": "WEBVTT\n\nmine" });
  const before = nv("build", "a.md");
  assert.equal(before.status, 2);
  assert.match(before.out, /a\.vtt is already there and was not made by nv/);
  assert.equal(readFileSync(join(folder, "a.vtt"), "utf8"), "WEBVTT\n\nmine");
  const { status, out } = nv("build", "a.md", "--out", "b.mp4");
  assert.equal(status, 0, out);
  assert.equal(nv("check", "a.md", "--out", "b.mp4").status, 0, "its own files are no obstacle");
  assert.equal(nv("build", "a.md", "--out", "b.mp4").status, 0, "and may be written anew");
  put("b.srt", "1\n00:00:00,000 --> 00:00:01,000\nBetter words\n");
  assert.match(nv("build", "a.md", "--out", "b.mp4").out, /b\.srt is already there/);
  // of one scene, the files tell no more than its film does
  assert.equal(nv("build", "a.md", "--only", "2").status, 0);
  for (const name of ["scene-2.srt", "scene-2.vtt"]) {
    const text = readFileSync(join(folder, ".nv/a", name), "utf8");
    assert.match(text, /^00:00:00[,.]\d+ --> 00:00:0\d/m, name);
    assert.match(text, /browser asks/);
    assert.doesNotMatch(text, /first/i);
  }
});

it("videos with the same name from two folders stay apart on a page, which leaves the files of others alone", drawing, () => {
  const { folder, nv, put } = commands({});
  for (const name of ["x", "y"]) {
    mkdirSync(join(folder, name));
    put(`${name}/video.md`, script(`In ${name}`).replace('title: "A test"', `title: Film ${name}`));
    assert.equal(nv("build", `${name}/video.md`).status, 0);
  }
  const { status, out } = nv("page", "x/video.md", "y/video.md", "--out", "both");
  assert.equal(status, 0, out);
  const html = readFileSync(join(folder, "both/index.html"), "utf8");
  assert.deepEqual([...html.matchAll(/<video src="([^"]+)".*? aria-label="([^"]+)"/g)].map(([, file, title]) => [file, title]), [["video.mp4", "Film x"], ["video-2.mp4", "Film y"]]);
  assert.notDeepEqual(readFileSync(join(folder, "both/video.mp4")), readFileSync(join(folder, "both/video-2.mp4")));
  // the same folder later has another page in it, and then this one again
  for (const film of ["x", "y", "x"]) assert.equal(nv("page", `${film}/video.md`, "--out", "one").status, 0, film);
  assert.equal(nv("page", "x/video.md", "y/video.md", "--out", "one").status, 0);
  assert.equal(nv("page", "x/video.md", "--out", "one").status, 0);
  assert.equal(nv("page", "y/video.md", "x/video.md", "--out", "one").status, 0, "video-2 is still from here");
  put("x/video.jpg", "a picture of mine");
  const beside = nv("page", "x/video.md", "--out", "x");
  assert.equal(beside.status, 2, beside.out);
  assert.match(beside.out, /video\.jpg is already there and was not made by nv/);
  assert.equal(readFileSync(join(folder, "x/video.jpg"), "utf8"), "a picture of mine");
});

describe("a video", drawing, () => {
  const { folder, nv, put } = commands({ "a.md": script() });
  const report = () => JSON.parse(readFileSync(join(folder, ".nv/a/report.json"), "utf8"));
  let before: string[] = [];

  it("is made from a script, with a sheet to look at and a report", () => {
    const { status, out } = nv("build", "a.md");
    assert.equal(status, 0, out);
    assert.match(out, /^ok {2}a\.mp4/m);
    assert.match(out, /look once: \.nv\/a\/sheet\.jpg/);
    before = pictures(join(folder, "a.mp4"));
    const { seconds, scenes } = report();
    assert.equal(before.length, Math.round(seconds * 10));
    assert.deepEqual(scenes.map((scene: { kind: string }) => scene.kind), ["title", "flow", "list"]);
    assert.ok(new Set(before).size > 10, "something moves");
  });

  it("is not made again when nothing has changed", () => {
    const { out } = nv("build", "a.md");
    assert.match(out, /no scene drawn again/);
    assert.match(out, /nothing looks different/);
    assert.deepEqual(pictures(join(folder, "a.mp4")), before);
  });

  it("is worth another look after an update of the skill, whatever the script says", () => {
    const [path, sheet] = ["report.json", "sheet.jpg"].map((name) => join(folder, ".nv/a", name));
    writeFileSync(path, JSON.stringify({ ...report(), engine: "an older one" }));
    writeFileSync(sheet, "");
    assert.match(nv("build", "a.md").out, /^look once: \.nv\/a\/sheet\.jpg/m);
    assert.ok(readFileSync(sheet).length > 1000, "a new sheet");
    assert.match(nv("build", "a.md").out, /nothing looks different/);
  });

  it("is worth another look only where an edit can be seen", () => {
    const room = (late: string, more = "") => put("room.svg", `<svg viewBox="0 0 640 360">${more}<rect width="640" height="360" fill="#ffffff"/><rect id="shelf" x="40" y="180" width="90" height="60" fill="#333333"/><rect id="late" display="none" x="400" y="180" width="90" height="60" fill="${late}"/></svg>`);
    const look = () => /^(?:look once|nothing).*/m.exec(nv("build", "room.md").out)?.[0] ?? "";
    room("#0000ff");
    put("room.md", "---\nvoice: none\nsize: 640x360\nfps: 10\n---\n## drawing: The room\nfile: room.svg\n\nHere is a room, and there is a shelf in it.\n\n## drawing: Later\nfile: room.svg\n\nHere it is again. {late: show} Now something else is in it, too.\n");
    assert.match(look(), /sheet\.jpg$/);
    room("#0000ff", "<!-- the room -->");
    assert.match(look(), /^nothing looks different/);
    room("#ff0000");
    assert.match(look(), /changed\.jpg {2}\(what looks different: scene 2;/);
  });
  it("is made again only where it has changed, with the same result as from nothing", () => {
    put("a.md", script("Something else"));
    const { out } = nv("build", "a.md");
    assert.match(out, /1 of 3 scenes drawn again/);
    assert.match(out, /changed\.jpg.*scene 3/);
    const reused = pictures(join(folder, "a.mp4"));
    assert.match(nv("build", "a.md", "--fresh").out, /^ok/m);
    assert.deepEqual(pictures(join(folder, "a.mp4")), reused);
  });

  it("can be asked about a moment, by time or by words", () => {
    const trace = () => readFileSync(join(folder, ".nv/a/events.jsonl"), "utf8");
    const built = trace();
    assert.match(built, /"render"/);
    const { out } = nv("at", "a.md", "asks the cache");
    nv("check", "a.md");
    assert.equal(trace(), built, "looking at the video leaves the trace of its build alone");
    assert.match(out, /scene 2/);
    assert.match(out, /\(line 13\)/);
    assert.match(out, /Cache@\d+,\d+/);
  });

  it("without one of its scenes is not called the same", () => {
    const parts = script("Something else").split("\n## ");
    put("a.md", parts.toSpliced(2, 1).join("\n## "));
    assert.match(nv("build", "a.md").out, /^nothing new to look at: the same scenes as before, but fewer or in another order/m);
    put("a.md", script("Something else"));
    assert.match(nv("build", "a.md").out, /changed\.jpg.*scene 2/);
  });

  it("can be made in part", () => {
    assert.match(nv("build", "a.md", "--only", "2").out, /\.nv\/a\/scene-2\.mp4/);
    assert.ok(existsSync(join(folder, ".nv/a/scene-2.mp4")));
  });

  it("gets a page with its words, its links and all speeds", () => {
    const { status, out } = nv("page", "a.md", "--note", "Only a test");
    assert.equal(status, 0, out);
    const files = JSON.parse(/publish_files (\{.*\})/.exec(out)![1]).files as { as: string; path: string }[];
    assert.deepEqual(files.map((file) => file.as), ["index.html", "a.mp4", "a.jpg", "a-scenes.jpg"]);
    for (const { path } of files) assert.ok(statSync(path).size > 500, path);
    const html = readFileSync(files[0].path, "utf8");
    for (const speed of [1, 1.25, 1.5, 1.75, 2, 2.5]) assert.ok(html.includes(`data-speed="${speed}"`), `${speed}x`);
    assert.match(html, /<p>The browser asks the cache\.<\/p>/);
    assert.match(html, /href="https:\/\/example\.com\/cache"/);
    assert.match(html, /<p class="note">Only a test<\/p>/);
    assert.ok(!html.includes(folder) && !/[A-Z]:[\\/]/.test(html), "no paths of this computer");
  });

  it("is not put on a page when the script has moved on", () => {
    put("a.md", script("Changed again"));
    const { status, out } = nv("page", "a.md");
    assert.notEqual(status, 0);
    assert.match(out, /has changed since its video was made/);
    // or the skill has
    put("a.md", report().source);
    writeFileSync(join(folder, ".nv/a/report.json"), JSON.stringify({ ...report(), engine: "an older one", own: ["other colours"] }));
    assert.match(nv("page", "a.md", "--out", "p").out, /a\.md has a video by another version of the skill\. Run first: nv build a\.md/);
  });
});
