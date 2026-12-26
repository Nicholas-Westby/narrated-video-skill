// Photos: which one is on screen when, how much of it can be seen, and one sheet of a whole folder.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { before, describe, it } from "node:test";
import { loadPictureFile } from "../narrated-video/scripts/lib/canvas.ts";
import { Composer } from "../narrated-video/scripts/lib/compose.ts";
import { moments } from "../narrated-video/scripts/lib/lint.ts";
import { ffmpegPath } from "../narrated-video/scripts/lib/ffmpeg.ts";
import { lacking, pick, taken } from "../narrated-video/scripts/lib/sheet.ts";
import { commands, drawing, errors, planned } from "./tools.ts";

describe("photos", drawing, () => {
  const { folder, nv, put } = commands({});
  /** A photo with a left and a right half of different colours. */
  const photo = (name: string, size: string, left: string, right: string) => {
    const [w, h] = size.split("x").map(Number);
    const { status, stderr } = spawnSync(ffmpegPath(), ["-v", "error", "-f", "lavfi", "-i", `color=c=${left}:s=${size},drawbox=x=${w / 2}:y=0:w=${w / 2}:h=${h}:c=${right}:t=fill`, "-frames:v", "1", "-q:v", "2", "-y", name], { cwd: folder, encoding: "utf8", windowsHide: true });
    assert.equal(status, 0, stderr);
  };
  /** What a phone writes into a photo: when it was taken, and that it has to be turned a quarter to the right. */
  const turned = (name: string, date: string) => {
    const text = Buffer.from(`${date}\0`, "latin1");
    const tiff = Buffer.concat([Buffer.from("49492a0008000000" + "0200" + "120103000100000006000000" + "320102001400000026000000" + "00000000", "hex"), text]);
    const size = Buffer.alloc(2);
    size.writeUInt16BE(tiff.length + 8);
    const file = readFileSync(join(folder, name));
    writeFileSync(join(folder, name), Buffer.concat([file.subarray(0, 2), Buffer.from("ffe1", "hex"), size, Buffer.from("Exif\0\0", "latin1"), tiff, file.subarray(2)]));
  };
  before(() => {
    photo("beach.jpg", "1200x800", "red", "blue");
    photo("tram.jpg", "1200x800", "green", "yellow");
    photo("tower.jpg", "600x1200", "white", "white");
    photo("lying.jpg", "1200x600", "red", "blue");
    turned("lying.jpg", "2026:07:14 09:30:00");
  });
  const script = (body: string, head = "voice: none\ncaptions: off\nsize: 640x360\n") => `---\n${head}---\n${body}`;
  const open = async (body: string) => {
    const { video, plan, problems } = planned(script(body), join(folder, "a.md"));
    const composer = await Composer.open(video, plan, 640, 360);
    /** The colour at a place of the picture, in parts of it. */
    const at = async (t: number, x: number, y: number) => {
      await composer.show(t);
      const [r, g, b] = composer.surface.getContext("2d").getImageData(Math.round(x * 639), Math.round(y * 359), 1, 1).data;
      return r > 200 && g > 200 && b > 200 ? "white" : r > 150 && g > 150 ? "yellow" : r > 150 ? "red" : b > 150 ? "blue" : g > 60 && r < 60 && b < 60 ? "green" : "dark";
    };
    return { video, scene: video.scenes[0], composer, at, problems };
  };

  it("come when they are spoken of, the first one at once", async () => {
    const { scene, at, problems } = await open("## photos: Our trip\n- beach.jpg still | The beach\n- tram.jpg still | Tram 28\n\nWe went away for a week in the summer, first of all to the beach. And then we took tram 28 up the hill.\n");
    const [beach, tram] = scene.items;
    assert.deepEqual([beach.label, beach.target, tram.said.toLowerCase()], ["The beach", "beach.jpg", "tram"]);
    assert.deepEqual([await at(scene.start + 0.1, 0.1, 0.6), await at(scene.start + 0.1, 0.9, 0.6)], ["red", "blue"]);
    assert.deepEqual([await at(tram.cue - 0.2, 0.1, 0.6), await at(tram.cue + 1, 0.1, 0.6), await at(tram.cue + 1, 0.9, 0.6)], ["red", "green", "yellow"]);
    assert.deepEqual(problems.filter(({ code }) => /unsaid|still|rush/.test(code)), []);
  });
  it("are known by the name of their file, unless a camera gave it", () => {
    const { video } = planned(script("## photos: Our trip\n- beach.jpg\n- tram.jpg\n- tower.jpg | IMG 1\n\nA week in the summer. We took the tram up the hill, and there it was.\n"), join(folder, "a.md"));
    assert.equal(video.scenes[0].items[1].said.toLowerCase(), "tram");
  });
  it("fill the picture, or are shown whole over a dark copy when too much would be cut off", async () => {
    const { scene, at } = await open("## photos\n- beach.jpg\n- tower.jpg\n\nThe beach is here. And here comes the tower, after a while.\n");
    assert.deepEqual([await at(1, 0.02, 0.02), await at(1, 0.98, 0.5)], ["red", "blue"]);
    const t = scene.items[1].cue + 1.2;
    assert.deepEqual([await at(t, 0.5, 0.08), await at(t, 0.1, 0.5), await at(t, 0.9, 0.5)], ["white", "dark", "dark"]);
  });
  it("that are shown whole stay whole while they move", async () => {
    // a yellow line runs along the edges of a red square
    const { status, stderr } = spawnSync(ffmpegPath(), ["-v", "error", "-f", "lavfi", "-i", "color=c=yellow:s=800x800,drawbox=x=16:y=16:w=768:h=768:c=red:t=fill", "-frames:v", "1", "-q:v", "2", "-y", "edge.jpg"], { cwd: folder, encoding: "utf8", windowsHide: true });
    assert.equal(status, 0, stderr);
    for (const move of ["", " in", " out"]) {
      const { scene, at } = await open(`## photos\n- edge.jpg${move} | One\n\nThis is the one, and it is here for a while.\n`);
      for (const t of [scene.start + 0.1, (scene.start + scene.end) / 2, scene.end - 0.1]) {
        const column = await Promise.all(Array.from({ length: 60 }, async (_, i) => at(t, 0.5, i / 359)));
        assert.ok(column.includes("yellow"), `${move || "by itself"} at ${t.toFixed(1)} s: ${[...new Set(column)].join(" ")}`);
      }
    }
    rmSync(join(folder, "edge.jpg"));
  });
  it("that are narrow stand beside the title", async () => {
    const { scene, at } = await open("## photos: The tower | From below\n- tower.jpg still | One\n\nThis is the one.\n");
    const t = scene.end - 0.2;
    assert.deepEqual([await at(t, 0.8, 0.5), await at(t, 0.45, 0.5)], ["white", "dark"]);
  });
  it("of the next scene dissolve over the whole of the last one", async () => {
    const { video, composer } = await open("## photos\n- beach.jpg still | One\n\nThis is the one.\n\n## photos\n- tram.jpg still | Two\n\nThis is the other.\n");
    await composer.show(video.scenes[1].start + 0.3);
    // half red, half green: nothing dark between the two
    const [r, g] = composer.surface.getContext("2d").getImageData(30, 200, 1, 1).data;
    assert.ok(r > 80 && r < 200 && g > 30, `${r} ${g}`);
  });
  it("from a phone stand upright", async () => {
    // red is on the left in the file, so it is above after the turn
    const { at } = await open("## photos\n- lying.jpg still\n\nHere it is, just as it was.\n");
    assert.deepEqual([await at(1, 0.5, 0.15), await at(1, 0.5, 0.75)], ["red", "blue"]);
    assert.equal((await loadPictureFile(join(folder, "lying.jpg"))).height, 1200);
  });
  it("move the way they are told", async () => {
    /** Where the border between the two colours is, in parts of the width. */
    const border = async (composer: Composer, t: number) => {
      await composer.show(t);
      const { data } = composer.surface.getContext("2d").getImageData(0, 200, 640, 1);
      for (let x = 0; x < 640; x++) if (data[x * 4 + 2] > data[x * 4]) return x / 640;
      return 1;
    };
    for (const [move, way] of [["right", -1], ["left", 1], ["still", 0]] as const) {
      const { composer, scene } = await open(`## photos\n- beach.jpg ${move} | Here\n\nHere is a sentence that takes some time to say.\n`);
      const by = (await border(composer, scene.end - 0.1)) - (await border(composer, 0.1));
      assert.equal(Math.sign(Math.round(by * 100)), way, `${move}: ${by}`);
    }
  });
  it("show a detail from nearby", async () => {
    // a small mark at 80%, 25% of the photo
    const { status } = spawnSync(ffmpegPath(), ["-v", "error", "-f", "lavfi", "-i", "color=c=green:s=1800x1200,drawbox=x=1410:y=270:w=60:h=60:c=yellow:t=fill", "-frames:v", "1", "-q:v", "2", "-y", "mark.jpg"], { cwd: folder, windowsHide: true });
    assert.equal(status, 0);
    /** How much of the picture is the mark, in percent, and where its middle is. */
    const mark = async (item: string, t: (scene: { start: number; end: number }) => number) => {
      const { scene, composer } = await open(`## photos\n- mark.jpg ${item} | Here\n\nHere is a sentence that takes some time to say.\n`);
      await composer.show(t(scene));
      const { data } = composer.surface.getContext("2d").getImageData(0, 0, 640, 300);
      const hits = Array.from({ length: 640 * 300 }, (_, i) => i).filter((i) => data[i * 4] > 150);
      const middle = (of: (i: number) => number) => hits.reduce((sum, i) => sum + of(i), 0) / hits.length;
      return { share: (hits.length / 640 / 360) * 100, x: middle((i) => i % 640) / 640, y: middle((i) => Math.floor(i / 640)) / 360 };
    };
    const [far, near] = [await mark("in 80,25 x4", () => 0.05), await mark("in 80,25 x4", ({ end }) => end - 0.1)];
    assert.ok(near.share / far.share > 14 && near.share / far.share < 18, `${far.share} ${near.share}`);
    assert.ok(Math.abs(near.x - 0.5) < 0.02 && Math.abs(near.y - 0.5) < 0.02, `${near.x} ${near.y}`);
    const out = await mark("out 80,25 x4", () => 0.05);
    assert.ok(Math.abs(out.share - near.share) < 0.5, `${out.share} ${near.share}`);
    rmSync(join(folder, "mark.jpg"));
  });
  it("lie on a table as prints, where the names of older ones need not be read any more", async () => {
    const { scene, composer, problems } = await open("## photos: On the table\nstyle: prints\n- beach.jpg | One\n- tram.jpg | Two\n- tower.jpg | Three\n\nOne is the first. Then there is two. And in the end comes three.\n");
    await composer.show(scene.end - 0.1);
    const layer = (label: string) => composer.pen.drawn.find(({ text }) => text === label)?.layer;
    assert.deepEqual(["One", "Two", "Three"].map(layer), ["scenery", "scenery", "photo 3"]);
    assert.deepEqual(problems.filter(({ code }) => /overlap|small/.test(code)), []);
  });
  it("as prints have room for a long name and what else there is to say", async () => {
    const { scene, composer, problems } = await open("## photos: On the table | August\nstyle: prints\n- tower.jpg | The tower over the old town | It was closed for the day\n- beach.jpg | Two\n\nThe tower stands over the old town. Then there is two.\n");
    await composer.show(scene.items[1].cue - 0.1);
    const read = composer.pen.drawn.filter(({ kind, layer }) => kind === "text" && layer !== "caption").map(({ text }) => text);
    assert.ok(["On the table", "August"].every((text) => read.includes(text)), read.join("|"));
    assert.match(read.join(" "), /The tower over the old town It was closed for the day/);
    assert.deepEqual(problems.filter(({ code }) => /cut|small|outside|overlap/.test(code)), []);
  });
  it("that nobody mentions share the rest of the scene", () => {
    const seconds = (rest: string) => {
      const { video } = planned(script(`## photos: Our trip\n${rest}`), join(folder, "a.md"));
      const { items, start, end } = video.scenes[0];
      return items.map(({ cue }, i) => (items[i + 1]?.cue ?? end) - (i ? cue : start));
    };
    // all of them after the last one that is spoken of
    const tail = seconds("- beach.jpg | The beach\n- tram.jpg\n- tower.jpg\n- tram.jpg\n\nThis is the beach where we went on the first day.\n");
    assert.ok(tail.slice(1).every((long) => long > 2 && Math.abs(long - tail[1]) < 0.1), `${tail}`);
    // also the time that hold: adds
    const held = seconds("hold: 16\n- beach.jpg\n- tram.jpg\n- tower.jpg\n\nWe went away.\n");
    assert.ok(held.every((long) => long > 5 && Math.abs(long - held[0]) < 0.6), `${held}`);
  });
  it("come one after the other with {next}, and the first one is there already", () => {
    const { video } = planned(script("## photos\n- beach.jpg\n- tram.jpg\n- tower.jpg\n\nWe woke up early. {next} Then we rode up the hill. {next} From there we saw it all.\n"), join(folder, "a.md"));
    assert.deepEqual(video.scenes[0].items.map(({ marked }) => Boolean(marked)), [false, true, true]);
    assert.deepEqual(video.scenes[0].items.slice(1).map(({ said }) => said), ["Then", "From"]);
  });
  it("stay long enough when nobody speaks", () => {
    const seconds = (hold: string) => {
      const { scenes } = planned(script(`## photos\n${hold}- beach.jpg\n- tram.jpg\n- tower.jpg\n`), join(folder, "a.md")).video;
      const cues = scenes[0].items.map(({ cue }) => cue);
      return [cues[1] - scenes[0].start, cues[2] - cues[1], scenes[0].end - cues[2]];
    };
    for (const long of seconds("")) assert.ok(long > 2.5 && long < 5, `${seconds("")}`);
    for (const long of seconds("hold: 18\n")) assert.ok(long > 5 && long < 7, `${seconds("hold: 18\n")}`);
  });
  it("are not all kept in memory", async () => {
    const { composer, scene } = await open("## photos\n- beach.jpg | One\n- tram.jpg | Two\n\nOne is here for a while. And then comes two, for a while.\n");
    const { album } = composer["view"];
    await composer.show(1);
    assert.deepEqual(scene.items.map((item) => Boolean(album.get(item))), [true, false]);
    await composer.show(scene.end - 0.2);
    assert.deepEqual(scene.items.map((item) => Boolean(album.get(item))), [false, true]);
  });
  it("are missed at once, and mistakes get an answer", () => {
    const wrong = (item: string) => errors(script(`## photos\n- ${item}\n\nHere it is.\n`), join(folder, "a.md")).join();
    writeFileSync(join(folder, "phone.heic"), "");
    assert.match(wrong("gone.jpg | Here"), /^file: no file gone\.jpg/);
    assert.match(wrong("phone.heic | Here"), /^file: phone\.heic: photos in this format cannot be read Fix: save it as JPEG/);
    assert.match(wrong("beach.jpg sideways | Here"), /"sideways" is none of in, out, left/);
    writeFileSync(join(folder, "broken.jpg"), "Not found");
    assert.match(wrong("broken.jpg | Here"), /^file: broken\.jpg is no picture that can be read/);
    writeFileSync(join(folder, "scan.tif"), "II*");
    assert.match(wrong("scan.tif | Here"), /^file: scan\.tif: photos in this format cannot be read/);
  });

  it("of a folder fit on one sheet, in the order they were taken", async () => {
    for (const [name, day] of [["beach.jpg", 3], ["tram.jpg", 2], ["tower.jpg", 1]] as const) utimesSync(join(folder, name), new Date(2026, 7, day, 12), new Date(2026, 7, day, 12));
    const { status, out } = nv("look", ".");
    assert.equal(status, 0, out);
    assert.match(out, /^W left out, cannot be read: (?=.*phone\.heic)(?=.*broken\.jpg)(?=.*scan\.tif).*Save as JPEG first/m);
    assert.match(out, /^look once: \.nv\/album\.jpg {2}\(4 in the order they were taken, 2026-07-14 09:30 to 2026-08-03 12:00\)$/m);
    const sheet = await loadPictureFile(join(folder, ".nv/album.jpg"));
    assert.ok(sheet.width > 1000 && sheet.width < 1600);
    // one alone, or some of them
    assert.match(nv("look", "tram.jpg", "beach.jpg").out, /\(2 in the order they were taken, 2026-08-02 12:00 to 2026-08-03 12:00\)/);
    assert.match(nv("look", "tower.jpg").out, /\(1 in the order/);
    assert.match(nv("look", "nowhere").out, /no file nowhere/);
  });
  it("keep the day they were taken when somebody edits them", () => {
    const at = (...dates: string[]) => taken(join(folder, "tram.jpg"), Buffer.from(`II*\0${dates.join("\0")}\0`, "latin1"));
    assert.equal(at("2026:09:01 10:00:00", "2026:07:14 09:30:00", "0000:00:00 00:00:00"), "2026-07-14 09:30");
  });
  it("are all on the sheet, or it says which ones are not", () => {
    const sheet = (count: number) => {
      const { video } = planned(script(`## photos: Many\n${"- beach.jpg\n".repeat(count)}`), join(folder, "a.md"));
      return [pick(video).length, lacking(video, pick(video))] as const;
    };
    assert.deepEqual([sheet(20)[0] >= 20, sheet(20)[1]], [true, ""]);
    assert.match(sheet(40)[1], /^, without 1\d of 40 photos: nv at FILE \d+\.\d .* \.\.\.$/);
  });
  it("may lie in a folder beside the script", () => {
    mkdirSync(join(folder, "trip"));
    copyFileSync(join(folder, "tram.jpg"), join(folder, "trip/hill.jpg"));
    const said = "\n\nHere it is.\n";
    const { video } = planned(script(`## photos\n- hill.jpg | The hill${said}\n## title: The hill\nimage: hill.jpg${said}`), join(folder, "a.md"));
    assert.deepEqual([video.scenes[0].items[0].target, video.scenes[1].opts.image], ["trip/hill.jpg", "trip/hill.jpg"]);
    assert.match(errors(script(`## photos\n- hil.jpg | The hill${said}`), join(folder, "a.md")).join(), /^file: no file hil\.jpg \(looked in .* and its folders; there is .*tram\.jpg.*trip\/hill\.jpg\)/);
    // two of that name: which one is meant is not for us to say
    mkdirSync(join(folder, "town"));
    copyFileSync(join(folder, "tram.jpg"), join(folder, "town/hill.jpg"));
    assert.match(errors(script(`## photos\n- hill.jpg | The hill${said}`), join(folder, "a.md")).join(), /no file hill\.jpg .*town\/hill\.jpg, trip\/hill\.jpg/);
  });
  it("are found by the name of their file, also with a label and in another folder", () => {
    mkdirSync(join(folder, "lisbon"));
    for (const name of ["old_bridge.jpg", "tram-28.jpg"]) copyFileSync(join(folder, "beach.jpg"), join(folder, "lisbon", name));
    for (const [first, second] of [["old bridge", "tram"], ["old_bridge.jpg", "tram-28"], ["bridge", "lisbon/tram-28.jpg"]]) {
      const body = script(`## photos\n- old_bridge.jpg | Morning, by the river\n- tram-28.jpg | Up the hill\n\n{${first}} We began early that day. {${second}} Then we took a ride.\n`);
      assert.deepEqual(errors(body, join(folder, "a.md")), [], `{${first}} and {${second}}`);
      const [{ start, end, items: [bridge, tram] }] = planned(body, join(folder, "a.md")).video.scenes;
      assert.ok(tram.cue > start + 0.3 && tram.cue < end - 0.5 && tram.cue > bridge.cue, `{${second}} at ${tram.cue} of ${start} to ${end}`);
    }
  });
  it("that come twice in a row have to show something else", () => {
    const hint = (second: string) => planned(script(`## photos\n- beach.jpg | The beach\n- ${second} | The water\n\nThis is the beach on our first morning there. And this is the water, which was very cold.\n`), join(folder, "a.md")).problems.filter(({ code }) => code === "still").map(({ message, fix }) => `${message}. ${fix}`).join();
    assert.match(hint("beach.jpg"), /^beach\.jpg comes twice in a row and looks the same\. move in on what is said \(beach\.jpg 60,40 x3\), take another photo \(not shown yet: .*tram\.jpg/);
    assert.deepEqual([hint("beach.jpg 60,40 x3"), hint("beach.jpg left"), hint("tram.jpg")], ["", "", ""]);
  });
  it("are looked at once each, however often the speaker changes", () => {
    const { video } = planned(script("## photos\n- beach.jpg | The beach\n- tram.jpg | Tram 28\n\nAna: Is this the beach?\n\nBen: It is.\n\nAna: And where did you go then?\n\nBen: We took tram 28.\n\nAna: How nice!\n", "voices: Ana = af_bella, Ben = bm_george\nsize: 640x360\n"), join(folder, "a.md"));
    assert.equal(moments(video.scenes[0]).length, 2);
  });
  it("make a video, and again only when they have changed", () => {
    put("b.md", script("## photos: A trip\n- beach.jpg | The beach\n- tram.jpg | The tram\n\nFirst the beach, and then the tram.\n\n## title: The end\nbg: none\n\nThat was all.\n", "voice: none\nsize: 640x360\nfps: 10\n"));
    const first = nv("build", "b.md");
    assert.equal(first.status, 0, first.out);
    assert.ok(existsSync(join(folder, "b.mp4")));
    assert.match(nv("build", "b.md").out, /^nothing looks different/m);
    photo("tram.jpg", "1200x800", "blue", "blue");
    assert.match(nv("build", "b.md").out, /changed\.jpg.*scene/);
  });
});
