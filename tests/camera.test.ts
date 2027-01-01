// The camera, which every scene has: what it looks at closely, how it drifts, and what it must not miss.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readCamera } from "../narrated-video/scripts/lib/camera.ts";
import { effectsOf } from "../narrated-video/scripts/lib/effects.ts";
import { KINDS } from "../narrated-video/scripts/lib/kinds.ts";
import { lintPicture } from "../narrated-video/scripts/lib/lint.ts";
import { Log } from "../narrated-video/scripts/lib/log.ts";
import { piecesOf } from "../narrated-video/scripts/lib/pieces.ts";
import { Problems } from "../narrated-video/scripts/lib/problems.ts";
import { drawing, errors, planned, staged } from "./tools.ts";

const FLOW = "- 💻 Browser\n- 📖 Resolver\n- 🌍 Root\n- 🗄️ Archive\n- Browser -> Resolver: asks\n- Resolver -> Root: asks\n- Root -> Archive: keeps\n";
const flow = (said: string, more = "") => `## flow: Who knows the address?\n${more}${FLOW}\n${said}\n`;
const NEAR = flow("The browser asks a resolver, that one asks the root, and the root has an archive. {zoom Resolver} Now the resolver has a good look at the question, for a long while. {zoom out} And so everybody has done their part in the end.");
const at = (scene: { camera: { t: number }[] }, i: number) => scene.camera[i].t;
/** What the checks say about the picture. */
const seen = async (source: string, top = "") => {
  const { composer } = await staged(source, "1080p", top);
  const problems = new Problems();
  lintPicture(composer, problems);
  return problems.list.map(({ code, message, fix }) => `${code}: ${message} Fix: ${fix}`);
};

describe("camera: in the words of a script", () => {
  it("has one word for each way to move, and knows others for it", () => {
    for (const [text, way, on] of [["push", "push"], ["slow push in on Ana", "push", "Ana"], ["zoom in", "push"], ["dolly in to the Cook", "push", "Cook"], ["pull", "pull"], ["pull back from Ana", "pull", "Ana"], ["zoom out", "pull"], ["pan left", "left"], ["pan to the right", "right"], ["tilt up", "up"], ["drift", "drift"], ["follow", "follow"], ["follow the Cook", "follow", "Cook"], ["still", "still"], ["static", "still"], ["off", "still"]] as const) assert.deepEqual(readCamera(text), { way, ...(on && { on }) }, text);
    const wrong = readCamera("wobble");
    assert.ok("wrong" in wrong && /push, pull, pan left/.test(wrong.fix), JSON.stringify(wrong));
  });
  it("is asked for in a scene, or at the top for all that have none of their own", () => {
    const film = (top: string, own = "") => planned(`---\nvoice: none\n${top}---\n${flow("It is here, all of it.", own)}\n## stat: Nine\n- 9 | lives\n\nA cat has nine.\n\n${flow("And here, too.")}`).video.scenes.map(({ drift }) => drift?.way);
    assert.deepEqual(film(""), [undefined, undefined, undefined]);
    assert.deepEqual(film("camera: push\n"), ["push", "push", "push"]);
    assert.deepEqual(film("camera: push\n", "camera: still\n"), [undefined, "push", "push"]);
    const ways = film("camera: drift\n");
    assert.equal(new Set(ways).size, 3, `no two neighbours move alike: ${ways}`);
    assert.deepEqual(errors(flow("Here.", "camera: wobble\n")).map((x) => x.split(":")[0]), ["option"]);
    assert.match(errors(flow("Here.", "camera: push on Nobody\n"))[0], /option: camera: .*"Nobody".*Fix: .*Browser, Resolver/);
  });
});

describe("a closer look", drawing, () => {
  it("brings something of a scene into the middle, and shows all of it again", async () => {
    const { where, scenes: [scene] } = await staged(NEAR);
    const [before, near, after] = [at(scene, 0) - 0.1, at(scene, 0) + 1.6, at(scene, 1) + 1.6].map((t) => where("Resolver", t)!);
    assert.ok(near.w > before.w * 1.3, `${near.w} is not much more than ${before.w}`);
    assert.ok(Math.abs(near.x - 960) < 60 && Math.abs(near.y - 470) < 160, `${near.x},${near.y}`);
    assert.ok(Math.abs(after.x - before.x) < 1 && Math.abs(after.w - before.w) < 1);
  });
  it("finds what an item shows, in every kind of scene that has names", async () => {
    // a screen, photos and one's own code have places of their own
    const kinds = Object.entries(KINDS).filter(([kind, { items }]) => items !== "none" && !/^(shot|clip|photos|custom|drawing|atlas|dots|day|code|formula|know)$/.test(kind));
    for (const [kind, { example }] of kinds) {
      const source = example.startsWith("## ") ? example : `## ${kind}: A title\n${example}\n${/\n\n[A-Z]/.test(example) ? "" : "\nHere they are, one after the other, for as long as it takes to say all of this, and then a little more.\n"}`;
      const { composer, scenes: [scene] } = await staged(source);
      for (const item of scene.items.filter(({ label, from }) => label && !from).slice(0, 4)) {
        const r = composer.where(scene, item, Math.max(scene.start + 1, Math.min(scene.end - 0.3, item.cue + 1)));
        assert.ok(r && r.w > 20 && r.x > -5 && r.x + r.w < 1925 && r.y > -5 && r.y + r.h < 1085, `${kind}: ${item.label} is at ${JSON.stringify(r)}`);
      }
    }
  });
  it("sees two things at once when the script names both", async () => {
    const { composer, scenes: [scene] } = await staged(flow("The browser asks a resolver, that one asks the root, and the root has an archive. {zoom Browser, Resolver} These two have been friends for a very long time."));
    composer.draw(at(scene, 0) + 1.8);
    for (const name of ["Browser", "Resolver"]) {
      const d = composer.pen.drawn.find(({ text }) => text === name)!;
      assert.ok(d.x > 0 && d.x + d.w < 1920, `${name} is at ${d.x}`);
    }
  });
  it("means both on a stage, too, and one that is called like two", () => {
    const looks = (mark: string) => planned(`## stage: Supper\nbg: kitchen\n- 👩‍🍳 Cook at 20\n- 🙂 Guest at 50\n- 🧂 Salt and pepper at 80\n\nHere is the cook, there is the guest, and here are salt and pepper. {zoom ${mark}} All is well.\n`).video.scenes[0].camera.map(({ item, also = [] }) => [item, ...also].map((one) => one?.label));
    assert.deepEqual(["Cook, Guest", "Guest and Cook", "Salt and pepper", "the Cook"].map((mark) => looks(mark)[0]), [["Cook", "Guest"], ["Guest", "Cook"], ["Salt and pepper"], ["Cook"]]);
  });
  it("takes the title away for as long as it is near, and leaves the captions as they are", async () => {
    const { composer, scenes: [scene] } = await staged(NEAR);
    const look = (t: number) => {
      composer.draw(t);
      const { drawn } = composer.pen;
      return { title: drawn.some(({ layer, alpha }) => layer === "heading" && alpha > 0.1), caption: drawn.find(({ layer }) => layer === "caption")?.size };
    };
    const [before, near] = [look(at(scene, 0) - 0.2), look(at(scene, 0) + 1.6)];
    assert.deepEqual([before.title, near.title], [true, false]);
    assert.equal(before.caption, near.caption);
  });
  it("can be heard", () => {
    const { video } = planned(`---\nvoice: none\nsounds: on\n---\n${NEAR}`);
    assert.equal(effectsOf(video).filter(({ name, t }) => name === "slide" && video.scenes[0].camera.some((look) => Math.abs(look.t - t) < 0.01)).length, 2);
  });
  it("goes from where the scene before left off, when that one goes on", async () => {
    const stage = (said: string, more = "") => `## stage: Ana\nbg: beach\n- 🙂 Ana at 20\n- 🐈 Cat at 80\n${more}\n${said}\n\n`;
    // it is the same place, also when the moon has come out
    for (const more of ["", "- 🌙 at 50,20\n"]) {
      const { where, scenes } = await staged(`${stage("Here is Ana, and her cat. {zoom Cat} It is a very old cat, and it sleeps.")}${stage("And Ana looks at it for a while, in the evening.", more)}`);
      const [last, first, later] = [scenes[1].start - 0.05, scenes[1].start + 0.05, scenes[1].start + 2].map((t) => where("Cat", t)!);
      assert.ok(Math.abs(last.x - first.x) < 25 && Math.abs(last.w - first.w) < 8, `${last.x},${last.w} becomes ${first.x},${first.w}`);
      assert.ok(later.w < last.w * 0.8, "and then it sees both");
    }
  });
});

describe("a slow move", drawing, () => {
  const wideOf = async (more: string, text = "Resolver") => {
    const { where, scenes: [scene] } = await staged(flow("The browser asks a resolver, that one asks the root, and the root has an archive, where all of it is kept for a very long time.", more));
    const [a, b] = [scene.end - 3, scene.end - 0.1].map((t) => where(text, t)!);
    return { grows: b.w / a.w, goes: b.x - a.x };
  };
  it("comes nearer, goes away, or passes by", async () => {
    assert.ok(Math.abs((await wideOf("")).grows - 1) < 1e-6);
    const [push, pull, left, right, on] = [await wideOf("camera: push\n"), await wideOf("camera: pull\n"), await wideOf("camera: pan left\n"), await wideOf("camera: pan right\n"), await wideOf("camera: push on Resolver\n")];
    assert.ok(push.grows > 1.005 && push.grows < 1.06, `${push.grows}`);
    assert.ok(pull.grows < 0.995);
    // the camera goes left, so what it sees goes right
    assert.ok(left.goes > 5 && right.goes < -5, `${left.goes} ${right.goes}`);
    assert.ok(on.grows > push.grows * 1.02, "nearer to one thing than to all of them");
  });
  it("goes the nearer to something the smaller it is", async () => {
    const grown = async (size: number, way = "push") => {
      const picture = `## drawing: One\ncamera: ${way} on it\n\`\`\`svg\n<svg viewBox="0 0 1920 1080"><rect width="1920" height="1080" fill="sky"/><text id="it" x="900" y="560" font-size="${size}">HERE</text></svg>\n\`\`\`\n\nThis is about something, and it takes a while until all of it has been said.\n`;
      const { where, scenes: [scene] } = await staged(picture);
      const [a, b] = [scene.start + 0.05, scene.end - 0.1].map((t) => where("HERE", t)!);
      return b.w / a.w;
    };
    const [small, large, back] = [await grown(24), await grown(200), await grown(24, "pull")];
    assert.ok(small > 1.75 && small < 2.3, `something small: ${small}`);
    assert.ok(large > 1.2 && large < 1.36, `something large: ${large}`);
    assert.ok(back < 0.6, `and away from it: ${back}`);
  });
  it("draws a still picture once, and moves over it", async () => {
    const { composer, scenes: [scene] } = await staged(flow("The browser asks a resolver, that one asks the root, and the root has an archive, where all of it is kept.", "camera: push\n"));
    const t = scene.end - 1.4;
    composer.draw(t);
    const count = composer.plates;
    for (let i = 1; i < 8; i++) composer.draw(t + i / 30);
    assert.ok(composer.plates - count <= 1, `${composer.plates - count} times in 7 pictures`);
    assert.ok(composer.clock.next <= composer.clock.t, "and yet each picture is another one");
  });
  it("never shows what is beyond the edge of a place", async () => {
    for (const way of ["push", "pull", "pan left", "pan right", "pan up", "pan down", "push on Ana"]) {
      const { composer, scenes: [scene] } = await staged(`## stage: Ana\nbg: room\ncamera: ${way}\n- 🙂 Ana at 20\n- 🐈 Cat at 80\n\nHere is Ana, and there is her cat, and it is evening.\n`);
      for (const t of [scene.start + 0.8, scene.end - 0.1]) {
        composer.draw(t);
        const { width, height } = composer.surface;
        const data = composer.surface.data();
        for (const [x, y] of [[0, 0], [width - 1, 0], [0, height - 1], [width - 1, height - 1]]) assert.equal(data[(y * width + x) * 4 + 3], 255, `${way}: the corner ${x},${y} is empty`);
      }
    }
  });
});

describe("camera: follow", drawing, () => {
  it("goes to each thing when the voice names it, and in the end sees all of them", async () => {
    const { composer, scenes: [scene] } = await staged(flow("First there is the browser, on the desk of whoever wants to know something. It has never heard of that address, and so it goes to the resolver, which has a longer memory than most of us. If that one does not know either, there is always the root, where all of the names begin. And that is all of it, as far as anybody can tell.", "camera: follow\nshow: all\n"));
    const names = scene.camera.map(({ item }) => item?.label ?? "all");
    assert.deepEqual([names[0], names.at(-1)], ["Browser", "all"], names.join());
    assert.ok(names.includes("Resolver") && names.includes("Root"), names.join());
    const gaps = scene.camera.slice(1).map(({ t }, i) => t - scene.camera[i].t);
    assert.ok(Math.min(...gaps) >= 2, `it rests everywhere: ${gaps}`);
    composer.draw(scene.camera.at(-1)!.t + 1.5);
    assert.ok(["Browser", "Resolver", "Root", "Archive"].every((name) => composer.pen.drawn.some(({ text, x, w }) => text === name && x > 0 && x + w < 1920)));
  });
  it("keeps with somebody who walks", async () => {
    const { where, scenes: [scene] } = await staged("## stage: Ana\nbg: street\ncamera: follow Ana\n- 🙂 Ana at 10\n- 🏠 House at 90\n\nHere is Ana, on her way home. {Ana: to 80} She walks along the whole street, and nobody stops her on the way. There she is.\n");
    const walk = scene.items[0].acts[0].t;
    for (const t of [walk + 0.5, walk + 1.2, walk + 3]) assert.ok(Math.abs(where("Ana", t)!.x - 960) < 560, `at ${t} she is at ${where("Ana", t)!.x}`);
    assert.ok(where("Ana", walk + 3)!.w > 0);
  });
});

describe("what the camera misses", drawing, () => {
  it("is told, with the word at which it happens", async () => {
    const film = (mark: string) => flow(`The browser asks a resolver, that one asks the root. {zoom Browser} The browser waits for a while, and drums its fingers. ${mark}Then there is the archive, which is far away.`);
    const [told] = (await seen(film(""))).filter((x) => x.startsWith("camera"));
    assert.match(told, /camera: "Archive" comes at \d+:\d+.*the camera looks at Browser.*Fix: .*\{zoom out\}.*\{zoom Archive\}/);
    assert.deepEqual((await seen(film("{zoom out} "))).filter((x) => x.startsWith("camera")), []);
  });
  it("does not make the checks see things at the edge that are only far from the camera", async () => {
    assert.deepEqual((await seen(NEAR)).filter((x) => /^(outside|cut|overlap|small)/.test(x)), []);
  });
  it("is drawn again when only the camera has changed", () => {
    const key = (more: string) => {
      const { video, plan } = planned(`---\nvoice: none\n---\n${flow("The browser asks a resolver, and that one asks the root.", more)}`);
      return piecesOf(video, plan, new Log(video.file))[0].own;
    };
    assert.equal(new Set(["", "camera: push\n", "camera: pull\n", "camera: push on Root\n"].map(key)).size, 4);
  });
});

describe("what somebody says", drawing, () => {
  const stage = (said: string, more = "") => `## stage: The late order\nbg: kitchen\n${more}- 👩‍🍳 Cook at 25\n- 🙂 Guest at 75\n\n${said}\n`;
  const SAYS = "Here is the cook, and there is the guest, who waits and waits. {Guest: say \"I have waited for an hour\"} He is not happy, and he tells her so, in front of everybody else.";
  const words = "I have waited for an hour";
  const inside = (r?: { x: number; y: number; w: number; h: number }) => r && r.x - r.w / 2 > 10 && r.x + r.w / 2 < 1910 && r.y - r.h / 2 > 10 && r.y + r.h / 2 < 1070;
  it("stays in the picture while the camera goes nearer", async () => {
    for (const [more, said] of [["camera: push on Guest\n", SAYS], ["camera: push on Cook\n", SAYS], ["", SAYS.replace("{Guest: say", "{zoom Guest} {Guest: say")], ["camera: push on Guest\n", `${SAYS} And then it is quiet, for quite a while, and nobody looks at anybody.`]]) {
      const { scenes: [scene], where } = await staged(stage(said, more));
      const { t } = scene.items[1].acts.find(({ verb }) => verb === "say")!;
      for (const after of [0.5, 1.2, 1.9]) assert.ok(inside(where(words, t + after)), `${more}${JSON.stringify(where(words, t + after))}`);
    }
  });
  it("can be read, whoever is in focus", async () => {
    const colours = async (said: string) => {
      const { scenes: [scene], where, composer } = await staged(stage(said));
      const { t } = scene.items[1].acts.find(({ verb }) => verb === "say")!;
      const r = where(words, t + 1.2)!;
      const { width } = composer.surface;
      const data = composer.surface.data();
      // how sharp: the difference between neighbours, along the middle of the words
      let sum = 0;
      for (let x = Math.round((r.x - r.w / 2) / 3); x < (r.x + r.w / 2) / 3; x++) sum += Math.abs(data[(Math.round(r.y / 3) * width + x) * 4] - data[(Math.round(r.y / 3) * width + x + 1) * 4]);
      return sum;
    };
    const plain = await colours(SAYS);
    for (const who of ["Guest", "Cook"]) assert.ok(await colours(SAYS.replace("{Guest: say", `{focus ${who}} {Guest: say`)) > plain * 0.8, who);
  });
});
