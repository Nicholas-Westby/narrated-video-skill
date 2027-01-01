// Takes pictures of the example app with the browser of this computer, and draws on them.
import assert from "node:assert/strict";
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { type Server, createServer } from "node:http";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import { findBrowser } from "../narrated-video/scripts/lib/browser.ts";
import { createSurface, loadPictureFile } from "../narrated-video/scripts/lib/canvas.ts";
import { ffmpegPath } from "../narrated-video/scripts/lib/ffmpeg.ts";
import type { ShotInfo } from "../narrated-video/scripts/lib/shotinfo.ts";
import { ROOT, SKILL, commands, ready, temporary } from "./tools.ts";

/** A port that nobody uses, below those that a system hands out by itself: the browsers in these tests listen on some, too. */
async function free(): Promise<number> {
  const port = 20_000 + Math.floor(Math.random() * 10_000);
  const server = createServer();
  const taken = await new Promise<boolean>((done) => server.once("error", () => done(true)).listen(port, () => server.close(() => done(false))));
  return taken ? free() : port;
}

/** How dark the darkest point of an area is, 0 to 255, in a picture with `scale` pixels for each of the page. */
async function darkest(file: string, [x, y, w, h]: number[], scale = 2): Promise<number> {
  const surface = createSurface(w, h);
  const g = surface.getContext("2d");
  g.drawImage(await loadPictureFile(file), x * scale, y * scale, w * scale, h * scale, 0, 0, w, h);
  return surface.data().filter((_, i) => i % 4 === 0).reduce((a, b) => Math.min(a, b), 255);
}

/** One name in all the ways in which a page can spread it. Every row is 40 px high; what is private begins at the left. */
const people = (frame: string) => `<!DOCTYPE html><title>People</title>
<style>body{margin:0;font:20px sans-serif;background:#fff;color:#000} body>*{position:absolute;left:10px;margin:0;height:30px;border:0;padding:0;white-space:nowrap}</style>
<h1 style="top:0;font-size:20px">Welcome, Ana Lee</h1>
<table style="top:40px;border-spacing:0"><tr><td style="padding:0">Ana<td style="padding:0 0 0 9px">Lee</table>
<div style="top:80px">ana.lee@example.com</div>
<div style="top:120px" class="who">ANA <b>LEE</b></div>
<iframe style="top:160px" width="300" height="30" src="${frame}"></iframe>
<div style="top:200px;left:400px" id="free">Everybody may read this</div>
<x-card style="top:240px"></x-card>
<script>customElements.define("x-card", class extends HTMLElement { connectedCallback() { this.attachShadow({ mode: "closed" }).innerHTML = "<span>Ana Lee</span>"; } });</script>`;

describe("what is private on a page", ready && findBrowser() ? {} : { skip: "needs a browser, and nv setup" }, () => {
  const { folder, nv, start, put } = commands({
    "pin.html": "<!DOCTYPE html><title>Pin</title><p class=pin>***<p>The code is ***",
    "order.html": "<!DOCTYPE html><title>Order</title><input id=email placeholder='Your address'><ul><li><b>Basil</b> <i>2 €</i><li><b>Mint</b> <i>3 €</i><li><b>Thyme</b> <i>4 €</i></ul><p>Thank you",
  });
  const own = temporary();
  const usual = { TEMP: process.env.TEMP, TMP: process.env.TMP, TMPDIR: process.env.TMPDIR };
  const servers: Server[] = [];
  let url = "";
  const path = (name: string) => join(folder, name);
  before(async () => {
    Object.assign(process.env, { TEMP: own, TMP: own, TMPDIR: own });
    const serve = async (page: string) => {
      const port = await free();
      servers.push(createServer((_, answer) => void answer.setHeader("content-type", "text/html").end(page)).listen(port));
      return port;
    };
    // for a browser, 127.0.0.1 and localhost are two sites
    const inner = await serve("<!DOCTYPE html><body style='margin:0;font:20px sans-serif'><p style='margin:0' class=who>Ana Lee");
    url = `http://localhost:${await serve(people(`http://127.0.0.1:${inner}/`))}`;
  });
  after(() => {
    for (const server of servers) server.close();
    for (const [key, value] of Object.entries(usual)) if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  });
  const rows = { heading: 0, cells: 40, address: 80, "two elements": 120, frame: 160, component: 240 };

  it("is hidden in every form, in frames of other sites, and in pictures that come before the step", async () => {
    const { status, out } = await start("shot", url, "one.png", "hide=Ana Lee", "two.png");
    assert.equal(status, 0, out);
    assert.doesNotMatch(out.replaceAll("hide=Ana Lee", ""), /ana|nowhere/i);
    for (const file of ["one.png", "two.png"]) {
      for (const [name, y] of Object.entries(rows)) assert.ok(await darkest(path(file), [10, y, 90, 26]) > 100, `${name} can be read in ${file}`);
      assert.ok(await darkest(path(file), [400, 200, 200, 26]) < 60, "the rest can be read");
      assert.doesNotMatch(readFileSync(path(file.replace("png", "json")), "utf8"), /ana\W*lee/i);
    }
    const byClass = await start("shot", url, "class.png", "hide=.who");
    assert.equal(byClass.status, 0, byClass.out);
    assert.ok(await darkest(path("class.png"), [10, 160, 90, 26]) > 100, "a selector counts in frames, too");
    assert.ok(await darkest(path("class.png"), [10, 0, 180, 26]) < 60, "the heading has another class");
  });

  it("does not stop a picture from telling what stands in a field now, and what is built alike", () => {
    const { status, out } = nv("shot", "order.html", "empty.png", "type=#email=me@example.com", "filled.png");
    assert.equal(status, 0, out);
    assert.deepEqual(out.match(/now: .*/g), ['now: #email "me@example.com"'], out);
    const { cards = [] } = JSON.parse(readFileSync(path("filled.json"), "utf8")) as ShotInfo;
    assert.deepEqual([cards.length, new Set(cards.map(({ group }) => group)).size], [3, 1]);
    // the same place has the same name in each of them, so that it can be found in all
    assert.deepEqual([...new Set(cards.map(({ fields }) => fields.map(({ path: name }) => name).join()))].length, 1);
    for (const { x, y, w, h, fields } of cards) assert.ok(fields.length === 2 && fields.every((f) => f.x >= x && f.y >= y - 1 && f.x + f.w <= x + w + 1 && f.y + f.h <= y + h + 1), JSON.stringify(fields));
  });
  it("may look like what covers it", () => assert.match(nv("shot", "pin.html", "hide=.pin", "pin.png").out, /^pin\.png/m));

  it("leaves no browser and no profile behind, not even that of a run that was killed", () => {
    // the owner of this one has ended long ago
    mkdirSync(join(own, "nv-browser-killed"));
    writeFileSync(join(own, "nv-browser-killed", "nv-owner.txt"), "999999999");
    mkdirSync(join(own, "nv-browser-not-ours"));
    assert.equal(nv("shot", "pin.html", "again.png").status, 0);
    assert.deepEqual(readdirSync(own).filter((name) => /^nv-(browser|film)/.test(name)), ["nv-browser-not-ours"]);
  });

  it("is blurred at every place where it stands, and in every scene with the picture", async () => {
    assert.equal((await start("shot", url, "all.png", "--scale", "1")).status, 0);
    const script = (blur = "") => `---\nvoice: none\nsize: 1280x720\nfps: 10\n---\n## shot: One\nimage: all.png\nzoom: off\n\nThis is one.\n\n## shot: Two\nimage: ./all.png\nzoom: off\n${blur}\nThis is two.\n\n## photos\n- ${process.platform === "win32" ? "ALL.png" : "all.png"} still\n\nThis is a photo.\n`;
    put("a.md", script());
    assert.equal(nv("build", "a.md").status, 0);
    put("a.md", script('- blur "Ana Lee"\n'));
    const { out } = nv("build", "a.md");
    // the name can still be in the frame, which nobody could read
    assert.match(out, /^W blur a\.md:15 .*a frame or a drawing at 10,160,300,30 whose words nobody could read/m);
    assert.match(out, /\(\d+ s\)/, "all scenes are drawn again");
    // the same file as a photo, and under another name
    spawnSync(ffmpegPath(), ["-v", "error", "-y", "-sseof", "-0.3", "-i", path("a.mp4"), "-frames:v", "1", path("last.png")], { windowsHide: true });
    for (const [name, y] of Object.entries({ cells: 40, address: 80, "two elements": 120 })) assert.ok(await darkest(path("last.png"), [10, y, 90, 26], 1) > 90, `${name} can be read in the photo`);
    assert.ok(await darkest(path("last.png"), [400, 200, 200, 26], 1) < 90, "the rest can be read");
    const info = JSON.parse(readFileSync(path("all.json"), "utf8"));
    const { findAll } = await import("../narrated-video/scripts/lib/shotinfo.ts");
    const found = findAll(info, '"Ana Lee"') as { y: number }[];
    assert.deepEqual([...new Set(found.map(({ y }) => Math.floor(y / 40) * 40))], [0, 40, 80, 120], "all but the frame and what a component keeps to itself");
    assert.equal((findAll(info, ".who") as unknown[]).length, 1);
  });
});

it("what several commands note in the same file at the same moment is all there", async () => {
  const file = join(temporary(), "known.json");
  const code = `const { inTurn, readJson, writeWhole } = await import(process.argv[1]);
    for (let i = 0; i < 30; i++) inTurn(process.argv[2], () => writeWhole(process.argv[2], JSON.stringify({ ...readJson(process.argv[2]), [process.argv[3] + i]: i })));`;
  const noted = (who: string) => new Promise((done) => spawn(process.execPath, ["--input-type=module", "-e", code, pathToFileURL(join(SKILL, "scripts/lib/paths.ts")).href, file, who], { stdio: "inherit", windowsHide: true }).on("close", done));
  assert.deepEqual(await Promise.all(["a", "b", "c"].map(noted)), [0, 0, 0]);
  assert.equal(Object.keys(JSON.parse(readFileSync(file, "utf8"))).length, 90);
  // one that was stopped in the middle does not keep the others out for ever
  mkdirSync(`${file}.turn`);
  assert.equal(await noted("d"), 0);
  assert.deepEqual([Object.keys(JSON.parse(readFileSync(file, "utf8"))).length, existsSync(`${file}.turn`)], [120, false]);
});

describe("pictures of a web page", ready && findBrowser() ? {} : { skip: "needs a browser, and nv setup" }, () => {
  const { folder, nv, start } = commands({});
  let app: ChildProcess;
  let url = "";
  before(async () => {
    const port = await free();
    url = `http://localhost:${port}`;
    app = spawn(process.execPath, [join(ROOT, "examples/plants/app.ts")], { env: { ...process.env, PORT: String(port) }, stdio: ["ignore", "pipe", "inherit"], windowsHide: true });
    await new Promise((done) => app.stdout!.once("data", done));
  });
  after(() => void app.kill());
  const texts = (name: string) => (JSON.parse(readFileSync(join(folder, name), "utf8")).elements as { text: string }[]).map(({ text }) => text);

  it("are taken along the way through an app, also when a click loads another page", () => {
    const { status, out } = nv("shot", url, "list.png", "click=Add plant", "type=#name=Basil", "type=#days=7 days", "form.png", "click=Save", "done.png");
    assert.equal(status, 0, out);
    assert.ok(texts("list.json").includes("Add plant"));
    assert.ok(texts("form.json").some((text) => /Save/.test(text)));
    assert.ok(texts("done.json").includes("🌻 Basil Water every 7 days"), texts("done.json").join(" | "));
  });

  it("are taken again with the same steps", () => {
    unlinkSync(join(folder, "list.png"));
    const { status, out } = nv("shot", "again", "list.png");
    assert.equal(status, 0, out);
    assert.ok(statSync(join(folder, "list.png")).size > 10_000);
    assert.ok(texts("list.json").some((text) => text.includes("Basil")), "the page as it is now");
  });

  it("say what there is when a target is not there", () => {
    const { status, out } = nv("shot", url, "click=Add a flower", "never.png");
    assert.equal(status, 2, out);
    assert.match(out, /Add a flower/);
    assert.match(out, /Add plant/);
    assert.ok(!existsSync(join(folder, "never.png")));
  });

  it("wait for an app that is just starting, and say so when none does", async () => {
    const [late, never] = [await free(), await free()];
    const slow = createServer((_, answer) => void answer.setHeader("content-type", "text/html").end("<title>Late</title><button>Here now</button>"));
    setTimeout(() => slow.listen(late), 2500);
    const shoot = (port: number, file: string) => start("shot", `http://localhost:${port}`, file);
    try {
      const [came, missing] = await Promise.all([shoot(late, "late.png"), shoot(never, "never.png")]);
      assert.equal(came.status, 0, came.out);
      assert.match(came.out, /Here now/);
      assert.equal(missing.status, 2, missing.out);
      assert.match(missing.out, /Is the app running/);
    } finally {
      slow.close();
      slow.closeAllConnections();
    }
  });

  it("do not replace somebody else's file that would be their description", () => {
    writeFileSync(join(folder, "settings.json"), '{"mine": true}');
    const { status, out } = nv("shot", url, "settings.png");
    assert.equal(status, 2, out);
    assert.match(out, /settings\.json is already there and was not made by nv/);
    assert.deepEqual([readFileSync(join(folder, "settings.json"), "utf8"), existsSync(join(folder, "settings.png"))], ['{"mine": true}', false]);
  });

  it("are all known afterwards when two are taken at once", async () => {
    await Promise.all([start("shot", url, "left.png"), start("shot", url, "right.png")]);
    const known = Object.keys(JSON.parse(readFileSync(join(folder, ".nv/_shots.json"), "utf8")));
    assert.ok(known.includes("left.png") && known.includes("right.png"), known.join());
  });

  it("carry annotations that find their targets by name", () => {
    writeFileSync(join(folder, "a.md"), `---\ntitle: A\ntype: tutorial\n---\n## shot: Add a plant\nimage: list.png\n- click "Add plant"\n- blur "Fern"\n\nPress add plant. The fern is a secret here.\n`);
    const { status, out } = nv("check", "a.md");
    assert.equal(status, 0, out);
    writeFileSync(join(folder, "b.md"), `## shot: Add a plant\nimage: list.png\n- click "Add flower"\n\nPress add flower.\n`);
    const wrong = nv("check", "b.md");
    assert.equal(wrong.status, 2, wrong.out);
    assert.match(wrong.out, /^E target b\.md:3 click "Add flower": no element matches; closest: Add plant/);
  });
});
