// Films pages with the browser of this computer. Nobody sees or hears any of it: there is no window, and the page is
// recorded from the inside.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { before, describe, it } from "node:test";
import { findBrowser } from "../narrated-video/scripts/lib/browser.ts";
import { probe } from "../narrated-video/scripts/lib/clips.ts";
import { ffmpegPath } from "../narrated-video/scripts/lib/ffmpeg.ts";
import { fits } from "../narrated-video/scripts/lib/record.ts";
import { commands, ready, temporary } from "./tools.ts";

const BEEPER = `<!DOCTYPE html><title>Beeper</title>
<style>body{margin:0;background:#224;font:600 24px sans-serif;color:#fff} #light{height:100px;background:#000} #light.on{background:#fff}
svg{width:340px;height:340px;transform:rotate(-90deg)} path,circle{fill:lime;stroke:lime}
button,p,input{position:fixed;left:40px;margin:0} button{top:140px;width:160px;height:60px} p{left:400px;top:240px} input{top:300px}</style>
<div id="light"></div><button>Go</button><p id="who">ana.lee@example.com</p><input id="code" type="password">
<script>document.querySelector("button").onclick = () => {
  const sound = new AudioContext(), light = document.getElementById("light");
  for (const at of [0.5, 1.5]) {
    const tone = sound.createOscillator();
    tone.connect(sound.destination);
    tone.start(at);
    tone.stop(at + 0.2);
    const wait = () => sound.getOutputTimestamp().contextTime >= at ? (light.className = "on", setTimeout(() => light.className = "", 200)) : requestAnimationFrame(wait);
    wait();
  }
};</script>`;

/** A name in every way that a page can show one. All of it starts at the left edge; what is public does not. */
const PRIVATE = `<!DOCTYPE html><title>Ana Lee's page</title>
<style>body{margin:0;background:#fff;font:20px sans-serif;color:#000} body>*{position:absolute;left:10px;margin:0;height:30px;border:0} input,select{border:1px solid #bbb;font:inherit;width:300px}</style>
<p style="top:0;left:200px">Everybody may read this</p>
<p style="top:0">Ana <b>Lee</b></p><p id="late" style="top:40px"></p><input id="name" style="top:80px">
<svg style="top:120px" width="150"><text x="0" y="20">ANA LEE</text></svg><x-name style="top:160px"></x-name>
<iframe style="top:200px" srcdoc="<body style='margin:0;font:20px sans-serif'>Ana Lee"></iframe><select style="top:240px"><option>Ana Lee</option></select>
<script>customElements.define("x-name", class extends HTMLElement { connectedCallback() { this.attachShadow({ mode: "open" }).innerHTML = "<span>Ana Lee</span>"; } });
setTimeout(() => document.getElementById("late").textContent = "Dear Ana  Lee, hello", 700);</script>`;

/** White, with a blue square in the last corner and lines of one pixel beside it, which a picture of another size would blur. All black, if it is told of a screen that is not as large as the page. */
const CORNER = `<!DOCTYPE html><title>Corner</title><meta name="viewport" content="width=device-width"><script>if (screen.width !== innerWidth || screen.height !== innerHeight) document.documentElement.innerHTML = "<body style='background:#000'>"</script><style>body{margin:0;background:#fff} i{position:fixed;right:0;bottom:0;width:100px;height:100px;background:#00f}
b{position:fixed;right:100px;bottom:0;width:100px;height:100px;background:repeating-linear-gradient(90deg,#000 0 1px,#fff 1px 2px)}</style><i></i><b></b>`;

describe("a recording of a page", ready && findBrowser() ? {} : { skip: "needs a browser, and nv setup" }, () => {
  const { folder, nv, start } = commands({ "beeper.html": BEEPER, "still.html": "<!DOCTYPE html><title>Still</title><h1>Nothing moves</h1>", "private.html": PRIVATE, "corner.html": CORNER, "wide.html": '<!DOCTYPE html><title>Wide</title><meta name="viewport" content="width=device-width"><table style="width:700px"><tr><td>Boat<td>12</table>', "second.html": "<!DOCTYPE html><title>2</title><body style='margin:0'><h1>Ana Lee</h1><p>Ana Lee" });
  const own = temporary();
  before(() => void Object.assign(process.env, { TEMP: own, TMP: own, TMPDIR: own }));
  const path = (name: string) => join(folder, name);
  /** The first times at which something is on, in seconds: bytes above `limit`, `rate` of them a second. */
  const starts = (bytes: Buffer, limit: number, rate: number, gap: number) => [...bytes].reduce<number[]>((all, x, i) => (x > limit && !(i / rate - (all.at(-1) ?? -9) < gap) ? [...all, i / rate] : all), []);
  const raw = (name: string, ...args: string[]) => spawnSync(ffmpegPath(), ["-v", "error", "-i", path(name), ...args, "-"], { maxBuffer: 2 ** 28 }).stdout;

  it("has picture and sound together, and tells when each step began", () => {
    const { status, out } = nv("record", "beeper.html", "hide=#who", "type=#code=open sesame", "click=Go", "wait=2300", "a.mp4", "--size", "640x360", "--scale", "1");
    assert.equal(status, 0, out);
    assert.match(out, /^a\.mp4 {2}[\d.]+ s {2}640x360 {2}with sound.*\n {2}sound from [\d.]+-[\d.]+, [\d.]+-[\d.]+\n {2}in it: /);
    const media = probe(path("a.mp4"))!;
    assert.deepEqual([media.picture, media.sound, media.width, media.height], [true, true, 640, 360]);
    const lights = starts(raw("a.mp4", "-vf", "crop=200:60:300:20,scale=1:1,format=gray", "-f", "rawvideo"), 128, 30, 0.6);
    const beeps = starts(raw("a.mp4", "-vn", "-ac", "1", "-ar", "1000", "-f", "u8", "-c:a", "pcm_u8"), 170, 1000, 0.6);
    assert.deepEqual([lights.length, beeps.length], [2, 2], out);
    lights.forEach((t, i) => assert.ok(Math.abs(t - beeps[i]) < 0.12, `light at ${t}, beep at ${beeps[i]}`));
    const { steps, states } = JSON.parse(readFileSync(path("a.mp4.json"), "utf8")) as { steps: { t: number; step: string }[]; states: unknown[] };
    const click = steps.find(({ step }) => step === "click=Go")!;
    assert.ok(lights[0] - click.t > 0.4 && lights[0] - click.t < 2, `clicked at ${click.t}, light at ${lights[0]}`);
    assert.ok(states.length > steps.length);
    assert.match(nv("look", "a.mp4").out, /with sound\n {2}sound from [\d.]+-[\d.]+, [\d.]+-[\d.]+\n {2}in it: [\d.]+ type=#code=\*\*\*, [\d.]+ click=Go/);
  });

  it("has a pointer that no style of the page can bend", () => {
    // its tip is in the middle of the button, and it hangs down from there
    const [first, last] = [raw("a.mp4", "-vf", "crop=2:8:122:178,scale=1:1,format=gray", "-f", "rawvideo")].flatMap((bytes) => [bytes[0], bytes[bytes.length - 1]]);
    assert.ok(first > 180 && last < 90, `${first} at first, and ${last} at the end`);
  });

  it("shows nothing of what was hidden, from the first picture to the last", () => {
    const bytes = raw("a.mp4", "-vf", "crop=200:20:404:246,format=gray", "-f", "rawvideo");
    assert.ok(bytes.length > 200 * 20 * 60);
    const [low, high] = bytes.reduce(([a, b], x) => [Math.min(a, x), Math.max(b, x)], [255, 0]);
    assert.ok(high - low < 30, `from ${low} to ${high}`);
  });

  it("is as sharp from a browser that films only what was asked for as from one that films all of its window", () => {
    // 640x360 was asked for, in a window that has to be larger
    for (const [given, sharp] of [[[648, 368], true], [[640, 360], true], [[641, 361], true], [[320, 180], false], [[640, 368], false]] as const) assert.equal(fits([...given], [648, 368], [640, 360]), sharp, given.join("x"));
  });
  it("shows all of the page and nothing else, as sharp as it is", async () => {
    // narrower than any window, smaller than the one that a browser opens by itself, as large as films are by default, for large letters, and as fine as a phone
    const sizes = [["390x844", 1.5], ["641x361", 1], ["1280x720", 1.5], ["960x540", 2], ["412x300", 2.625]] as const;
    const take = async ([size, scale]: (typeof sizes)[number]) => {
      const { status, out } = await start("record", "corner.html", `corner-${size}.mp4`, "--size", size, "--scale", String(scale));
      assert.equal(status, 0, out);
      assert.doesNotMatch(out, /^W (?!slow)/m); // a slow computer films few pictures, but whole ones
    };
    for (const i of [0, 2, 4]) await Promise.all(sizes.slice(i, i + 2).map(take));
    // a page that is wider than its phone is no reason to call this computer slow
    const { out } = await start("record", "wide.html", "wait=1500", "wide.mp4", "--size", "390x844", "--scale", "1");
    assert.doesNotMatch(out, /^[WE]/m);
    for (const [size, scale] of sizes) {
      const name = `corner-${size}.mp4`;
      const [w, h] = size.split("x").map((side) => Math.round(Number(side) * scale) & ~1);
      const all = raw(name, "-frames:v", "1", "-pix_fmt", "gray", "-f", "rawvideo");
      const mean = (x: number, y: number, side: number) => Array.from({ length: side }, (_, i) => all.subarray((y + i) * w + x, (y + i) * w + x + side)).flatMap((row) => [...row]).reduce((a, b) => a + b, 0) / side ** 2;
      const long = Math.round(100 * scale);
      const found = { first: mean(0, 0, 8), last: mean(w - 8 - 4, h - 8 - 4, 8), square: mean(w - long + 2, h - long + 2, 8), above: mean(w - 8, h - long - 10, 8) };
      assert.ok(found.first > 240 && found.above > 240 && found.last < 60 && found.square < 60, `${name}: ${JSON.stringify(found)}`);
      // the page is white up to its edges: not even two pixels of black stand beside it
      const edge = (from: [number, number], to: [number, number]) => {
        const seen: number[] = [];
        for (let y = from[1]; y < to[1]; y++) seen.push(...all.subarray(y * w + from[0], y * w + to[0]));
        return Math.min(...seen);
      };
      const edges = { right: edge([w - 1, 20], [w, h - long - 20]), bottom: edge([20, h - 1], [w - 2 * long - 20, h]) };
      assert.ok(edges.right > 200 && edges.bottom > 200, `${name}: ${JSON.stringify(edges)}`);
      if (scale % 1) continue;
      const line = [...all.subarray((h - 50) * w + w - long - 60, (h - 50) * w + w - long - 20)];
      const steps = line.slice(1).map((x, i) => Math.abs(x - line[i]));
      assert.ok(steps.reduce((a, b) => a + b, 0) / steps.length > 100, `${name} is blurred: ${line.slice(0, 12)}`);
    }
  });

  it("hides words wherever and whenever they appear, and only them", () => {
    const { status, out } = nv("record", "private.html", "hide=Ana Lee", "wait=900", "type=#name=Ana Lee", "goto=second.html", "wait=300", "private.mp4", "--size", "640x360", "--scale", "1");
    assert.equal(status, 0, out);
    const darkest = (crop: string) => {
      const [w, h] = crop.split(":").map(Number);
      const bytes = raw("private.mp4", "-vf", `crop=${crop},format=gray`, "-f", "rawvideo");
      return Array.from({ length: bytes.length / (w * h) }, (_, i) => bytes.subarray(i * w * h, (i + 1) * w * h).reduce((a, b) => Math.min(a, b), 255));
    };
    const left = darkest("130:360:0:0");
    assert.ok(left.length > 60 && left.every((x) => x > 100), `dark at ${left.flatMap((x, i) => (x > 100 ? [] : [`${(i / 30).toFixed(1)} s: ${x}`])).slice(0, 5).join(", ")} of ${left.length}`);
    assert.ok(darkest("200:30:200:0")[10] < 80, "the rest can be read");
    // neither is it named in what is told and kept about the page
    const kept = readFileSync(path("private.mp4.json"), "utf8");
    assert.equal((JSON.parse(kept) as { steps: unknown[] }).steps.length, 4);
    for (const text of [kept, out, readFileSync(path(".nv/_shots.json"), "utf8")]) assert.doesNotMatch(text, /ana\s+lee/i);
    assert.match(nv("record", "again", "private.mp4").out, /not taken again: .* Fill it in: nv record private\.html hide=\*\*\* wait=900 type=#name=\*\*\*/);
  });

  it("repeats nothing that was typed where a selector covers it, whatever goes wrong", () => {
    const secret = "Zebra Quartz";
    const { status, out } = nv("shot", "private.html", "hide=#name", `type=#name=${secret}`, "covered.png");
    assert.equal(status, 0, out);
    // in a message, in an address in all ways to write it, and as something to click
    const wrong = [["hide=Zebra Quartz", "click=Zebra Quartz"], ["hide=Zebra Quartz", "goto=nowhere/zebra%20quartz.html?a=Zebra+Quartz"], ["hide=#name", `type=#name=${secret}`, "click=the Zebra-Quartz"]].map((steps) => nv("shot", "private.html", ...steps, "wrong.png"));
    for (const { status, out } of wrong) assert.equal(status, 2, out);
    const files = (readdirSync(folder, { recursive: true }) as string[]).filter((name) => statSync(path(name)).isFile() && /\.json$/.test(name));
    assert.ok(files.length > 3);
    for (const text of [out, ...wrong.map((x) => x.out), ...files.map((name) => readFileSync(path(name), "utf8"))]) assert.doesNotMatch(text, /zebra|quartz/i);
  });

  it("says when there was nothing to hide", () => {
    const { status, out } = nv("shot", "still.html", "hide=.email", "hide=Mark", "hide=h1", "still.png");
    assert.equal(status, 0, out);
    assert.deepEqual([...out.matchAll(/^W (.+): that was nowhere/gm)].map(([, step]) => step), ["hide=.email", "hide=M*** (hide= number 2)"]);
  });

  it("keeps no password anywhere", () => {
    for (const name of readdirSync(folder, { recursive: true }) as string[]) if (statSync(path(name)).isFile()) assert.ok(!readFileSync(path(name)).includes("sesame"), name);
    assert.match(nv("record", "again", "a.mp4").out, /not taken again: what \*\*\* stands for is secret/);
  });

  it("can be the sound alone", () => {
    const { status, out } = nv("record", "beeper.html", "click=Go", "wait=1200", "a.wav");
    assert.equal(status, 0, out);
    const { picture, sound, seconds } = probe(path("a.wav"))!;
    assert.deepEqual([picture, sound, seconds > 1.5], [false, true, true]);
    const none = nv("record", "still.html", "b.wav");
    assert.equal(none.status, 2);
    assert.match(none.out, /played no sound/);
    assert.ok(!existsSync(path("b.wav")));
  });

  it("can be silent, as long as wanted, and made again", () => {
    const { status, out } = nv("record", "still.html", "still.mp4", "--seconds", "1.5");
    assert.equal(status, 0, out);
    assert.match(out, /silent/);
    const { seconds, sound } = probe(path("still.mp4"))!;
    assert.ok(!sound && seconds > 1.3 && seconds < 2.6, String(seconds));
    const { mtimeMs } = statSync(path("still.mp4"));
    const again = nv("record", "again", "still.mp4");
    assert.equal(again.status, 0, again.out);
    assert.ok(statSync(path("still.mp4")).mtimeMs > mtimeMs);
  });

  it("leaves no browser and no files behind", () => assert.deepEqual(readdirSync(own).filter((name) => name.startsWith("nv-") && !name.startsWith("nv-test-")), []));
});
