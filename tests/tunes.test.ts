// The free music that the skill knows: what there is, how a piece is chosen, and how it comes to this computer.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { writeWav } from "../narrated-video/scripts/lib/audio.ts";
import { creditsOf } from "../narrated-video/scripts/lib/page.ts";
import { writeWhole } from "../narrated-video/scripts/lib/paths.ts";
import { TUNES, type Tune, fetchTune, fetchTunes, moodsOf, tuneFor } from "../narrated-video/scripts/lib/tunes.ts";
import { SKILL, drawing, errors, planned, temporary } from "./tools.ts";

describe("the free music", () => {
  const folder = temporary();
  before(() => void (process.env.NV_MUSIC = join(folder, "music")));
  after(() => void delete process.env.NV_MUSIC);
  /** Four seconds of a tone, as an address that needs no network. */
  writeWav(join(folder, "tone.wav"), { rate: 8000, samples: new Float32Array(32_000).map((_, i) => Math.sin(i / 3) / 3) });
  const sound = readFileSync(join(folder, "tone.wav"));
  const sum = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");
  const address = `data:audio/wav;base64,${sound.toString("base64")}`;
  const tune = (files: Tune["files"]): Tune => ({ moods: ["calm"], piece: "A Tone", by: "Nobody", played: "a test", free: "public domain", page: "https://example.com/tone", files });

  it("says of each piece who wrote it, who plays it, why it is free, and where it is from", () => {
    const all = Object.entries(TUNES);
    assert.ok(all.length >= 12 && all.length <= 24, `${all.length}`);
    for (const [name, { moods, piece, by, played, free, page, files }] of all) {
      assert.ok(/^[a-z]+$/.test(name) && moods.length && piece && /\d{4}|traditional/.test(by) && played && /^(public domain|CC0)$/.test(free), name);
      assert.ok(/^https:\/\/(archive\.org|commons\.wikimedia\.org)\//.test(page), `${name}: ${page}`);
      assert.ok(files.length && files.every(([from, hash]) => /^https:\/\/(archive\.org\/download|upload\.wikimedia\.org)\/\S+\.(mp3|ogg)$/.test(from) && /^[0-9a-f]{64}$/.test(hash)), name);
    }
    // a name is never a mood, or nobody could tell which one is meant
    assert.deepEqual(moodsOf().filter((mood) => Object.hasOwn(TUNES, mood)), []);
  });
  it("chooses by name or by mood, for one film always the same piece", () => {
    assert.equal(tuneFor("gymnopedie", "a film")?.name, "gymnopedie");
    assert.equal(tuneFor("Gymnopedie", "a film")?.name, "gymnopedie");
    const calm = tuneFor("calm", "a film")!;
    assert.ok(calm.tune.moods.includes("calm"));
    assert.equal(tuneFor("calm", "a film")!.name, calm.name);
    assert.ok(new Set(Array.from({ length: 30 }, (_, i) => tuneFor("calm", `film ${i}`)!.name)).size > 1);
    assert.equal(tuneFor("song.mp3", "a film"), undefined);
  });
  it("is fetched once, and only taken when it is what the skill expects", () => {
    const good = tune([["data:audio/wav;base64,AAAA", sum(sound)], [address, sum(sound)]]);
    const path = fetchTune("tone", good);
    assert.ok(path.startsWith(join(folder, "music")) && readFileSync(path).equals(sound));
    // it is there now, so nobody is asked again
    assert.equal(fetchTune("tone", tune([["data:audio/wav;base64,AAAA", sum(sound)]])), path);
    assert.throws(() => fetchTune("other", tune([["data:audio/wav;base64,AAAA", sum(new Uint8Array(3).fill(1))]])), /^Error: music: other cannot be fetched: .*another file.*https:\/\/example\.com\/tone/s);
    assert.deepEqual(readdirSync(join(folder, "music")).filter((name) => /part|other/.test(name)), []);
  });
  it("leaves nothing half done behind, and takes no file that is far too large", () => {
    const old = join(folder, "music", "gone-12345678.mp3.4711.part");
    writeFileSync(old, "half of it");
    utimesSync(old, new Date(0), new Date(0));
    const large = Buffer.alloc(41_000_000, 7);
    writeFileSync(join(folder, "large.mp3"), large);
    const server = spawn(process.execPath, ["-e", `require("http").createServer((_, to) => require("fs").createReadStream(${JSON.stringify(join(folder, "large.mp3"))}).pipe(to)).listen(0, "127.0.0.1", function () { console.log(this.address().port); })`], { stdio: ["ignore", "pipe", "ignore"] });
    return new Promise<void>((done, failed) => server.stdout.once("data", (port: Buffer) => {
      try {
        assert.throws(() => fetchTune("huge", tune([[`http://127.0.0.1:${String(port).trim()}/x.mp3`, sum(large)]])), /has \d+ MB there now|far too large/);
        assert.ok(!existsSync(old), "what a process left behind that was stopped long ago");
        done();
      } catch (error) {
        failed(error as Error);
      } finally {
        server.kill();
      }
    }));
  });
  it("is left alone when another film has fetched it meanwhile and may be reading it", () => {
    const path = join(folder, "music", "quick-12345678.wav");
    writeFileSync(path, sound);
    utimesSync(path, new Date(0), new Date(0));
    const fetched = spawnSync(process.execPath, [join(SKILL, "scripts/lib/fetch.ts")], { input: JSON.stringify({ address, sum: sum(sound), path }), encoding: "utf8" });
    assert.deepEqual([fetched.status, fetched.stderr, statSync(path).mtimeMs], [0, "", 0]);
    // and where a file cannot be put in its place, what was written for it goes away
    mkdirSync(join(folder, "taken/by"), { recursive: true });
    assert.throws(() => writeWhole(join(folder, "taken"), "a folder is in the way"));
    assert.deepEqual(readdirSync(folder).filter((name) => name.endsWith(".part")), []);
  });
  it("needs no network until the film is made", drawing, () => {
    const from = tune([["data:audio/wav;base64,AAAA", sum(new Uint8Array(3).fill(9))], [address, sum(sound)]]);
    Object.assign(TUNES, { testing: from, missing: tune([["data:audio/wav;base64,AAAA", sum(new Uint8Array(3).fill(9))]]) });
    try {
      const { video, problems } = planned(film("testing from 0:02", scene("One")), join(folder, "c.md"));
      assert.deepEqual(problems.filter(({ code }) => /file|option/.test(code)), []);
      assert.ok(!existsSync(video.tunes[0].path), "only its place is known");
      const told: string[] = [];
      fetchTunes([...video.tunes, ...video.tunes], (line) => told.push(line));
      // whoever waits for the first film with this piece knows for what
      assert.deepEqual(told, ["music: fetching A Tone from example.com, this once"]);
      const { video: again } = planned(film("testing from 0:02", scene("One")), join(folder, "c.md"));
      fetchTunes(again.tunes, (line) => told.push(line));
      assert.equal(told.length, 1);
      assert.ok(readFileSync(again.tunes[0].path).equals(sound));
      assert.match(errors(film("testing from 0:09", scene("One")), join(folder, "c.md")).join(), /has no second 0:09/);
      const { video: other } = planned(film("missing", scene("One")), join(folder, "d.md"));
      assert.throws(() => fetchTunes(other.tunes), /music: missing cannot be fetched/);
    } finally {
      for (const name of ["testing", "missing"]) delete TUNES[name];
    }
  });

  const scene = (title: string, option = "") => `## title: ${title}\n${option}\nOne two three four five.\n`;
  const film = (music: string, ...scenes: string[]) => `---\nvoice: calm-narrator\nmusic: ${music}\n---\n${scenes.join("\n")}`;
  it("is asked for by its name, from a moment, softer, or in pauses only", drawing, () => {
    const { files: [[from, hash]] } = TUNES.gymnopedie;
    // what stands there for the recording
    fetchTune("tone", tune([[address, sum(sound)]]));
    const kept = join(folder, "music", `gymnopedie-${hash.slice(0, 8)}${/\.\w+$/.exec(from)![0]}`);
    assert.ok(!existsSync(kept));
    writeFileSync(kept, sound);
    writeFileSync(join(folder, "own.wav"), sound);
    const { video } = planned(film("gymnopedie", scene("One"), scene("Two", "music: own.wav from 0:01, -6dB, in pauses\n"), scene("Three", "music: gymnopedie from 0:01\n")), join(folder, "a.md"));
    assert.deepEqual(video.tunes.map(({ tune, at, db, pauses }) => [tune, at, db, pauses]), [["gymnopedie", TUNES.gymnopedie.from ?? 0, 0, false], [undefined, 1, -6, true], ["gymnopedie", 1, 0, false]]);
    // whoever plays it is named on the page, once
    const [credit, ...more] = creditsOf(video).split("Recording: ");
    assert.ok(more.length === 1 && /Gymnopédie No\. 1<\/a>, Erik Satie, 1888\. $/.test(credit) && more[0].startsWith("Robin Alciatore, piano (public domain)"), credit);
    assert.equal(creditsOf({ ...video, tunes: video.tunes.filter(({ tune }) => !tune) }), "");
    const wrong = (music: string) => errors(film(music, scene("One")), join(folder, "b.md")).join();
    assert.match(wrong("sleepy"), /^file: music: there is no piece and no mood called sleepy, and no such file Fix: Moods: .*calm.*; or a file next to the script/);
    assert.match(wrong("clam"), /Fix: music: calm\? Moods: /, "a slip of the finger");
    assert.match(wrong("gymnopedie -60dB"), /-60dB: nobody would hear that/);
  });
});
