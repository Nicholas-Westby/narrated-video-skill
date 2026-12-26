// Actors of a metaphor that become what they stand for, before the eyes of the viewer.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { effectsOf } from "../narrated-video/scripts/lib/effects.ts";
import { lintPicture } from "../narrated-video/scripts/lib/lint.ts";
import { Problems } from "../narrated-video/scripts/lib/problems.ts";
import { drawing, errors, planned, staged } from "./tools.ts";

const LIMIT = "limit: bread goes stale by itself, a page does not";
const TURNS = `The cook is your {Cook: becomes 🗄️ Database} database, careful and slow. The shelf is the {Shelf: becomes ⚡ Cache} cache. And the
customer is your {Customer: becomes 🌐 Browser} browser. One difference: bread goes stale by itself, and a page does not.`;
const shop = (says: string, more = LIMIT) => `## stage: One counter\n${more}\n- 👩‍🍳 Cook at 20\n- 🧺 Shelf at 50\n- 🙂 Customer at 80\n\nThe cook bakes, the shelf keeps it, and the customer waits. ${says}\n`;
const REAL = "\n## flow: For real\n- 🌐 Browser\n- ⚡ Cache\n- Browser -> Cache: asks\n\nThe browser asks the cache.\n";
const film = (source: string) => planned(`---\ntitle: Twice as fast\ntype: explainer\nmetaphor: a sandwich shop\n---\n${source}`);
const ground = (source: string) => film(source).problems.filter(({ code }) => code === "ground").map(({ message, fix }) => `${message} | ${fix}`).join("\n");

describe("Becoming what one stands for", () => {
  it("is a change of name and face, and not only of face", () => {
    const { video, problems } = film(shop(TURNS) + REAL);
    assert.deepEqual(problems, []);
    assert.deepEqual(video.scenes[0].items.map(({ acts }) => acts.map(({ verb, arg }) => `${verb} ${arg}`)), [["becomes 🗄️ Database"], ["becomes ⚡ Cache"], ["becomes 🌐 Browser"]]);
    const acts = (says: string) => film(shop(says)).video.scenes[0].items[0].acts.map(({ verb, arg }) => `${verb} ${arg}`);
    for (const words of ["becomes 🗄️ Database", "becomes a 🗄️ Database", "become the 🗄️ Database", "turns into 🗄️ Database", "turns into a 🗄️ Database"]) assert.deepEqual(acts(`He {Cook: ${words}} is it.`), ["becomes 🗄️ Database"], words);
    assert.deepEqual(acts("He {Cook: becomes 😱} is {Cook: becomes sad} so {Cook: turns} dizzy."), ["say 😱", "say 😢", "spin "], "a cook has a face already, and shows it in a bubble");
    assert.match(errors(shop("He {Cook: becomes Database} is it.")).join(), /what does it look like\? Fix: with an emoji: \{Cook: becomes 🗄️ Database\}/);
  });
  it("takes the place of a map, if it says where the likeness ends", () => {
    assert.equal(ground(shop(TURNS) + REAL), "");
    assert.match(ground(shop(TURNS, "bg: shop") + REAL), /does not say where the metaphor stops being true \| add "limit: \.\.\." under the title of this stage/);
    assert.match(ground(shop(TURNS.replace(/One difference.*/, "That is all.")) + REAL), /the voice never says where/);
    assert.match(ground(shop("The cook is your {Cook: becomes 🗄️ Database} database. One difference: bread goes stale by itself, and a page does not.") + REAL), /nobody learns what "Shelf", "Customer" stand for/);
  });
  it("shows the limit with the sentence that names it", () => {
    const scene = (source: string) => film(source).video.scenes[0];
    const { limit, items } = scene(shop(TURNS) + REAL);
    const last = items[2].acts[0].t;
    assert.ok(limit! > last && limit! < last + 2.5, `${last} ${limit}`);
    const marked = scene(shop(TURNS.replace("One difference", "Now think about it for a while. {limit} One difference")) + REAL);
    assert.ok(marked.limit! > limit! + 1);
  });
  it("answers to both names from then on", () => {
    const { video, problems } = film(shop(`${TURNS} {Database: hop} So {Cook: shake} there.`) + REAL);
    assert.deepEqual(problems.filter(({ level }) => level === "error"), []);
    assert.deepEqual(video.scenes[0].items[0].acts.map(({ verb }) => verb), ["becomes", "hop", "shake"]);
  });
  it("lets go of what it had in its hands", drawing, async () => {
    const { scenes: [scene], composer, where } = await staged("## stage: Hands\nworld: metaphor\nlimit: a hotel has one book\n- 🙂 Guest at 18\n- 🔑 Room 12 on Porter\n- 🧑‍🌾 King at 60\n- 👑 Crown on King\n- 💁 Porter at 40\n\nThe porter has a key. {Room 12: to Guest} The guest gets it, and is happy about that. {Guest: becomes 💻 Browser} That is the browser. The king {King: becomes 🗄️ Database} is a database. A hotel has just one book. And that is all.\n");
    const place = (icon: string, t: number) => {
      composer.draw(t);
      const { x, y, w, h } = composer.pen.drawn.find((d) => d.kind === "icon" && d.text === icon)!;
      return { x: x + w / 2, y: y + h / 2, bottom: y + h };
    };
    const [first, second] = ["Guest", "King"].map((name) => scene.items.find(({ label }) => label === name)!.acts.find(({ verb }) => verb === "becomes")!.t);
    const [held, fallen, laptop] = [place("🔑", first), place("🔑", first + 1.6), place("💻", first + 1.6)];
    assert.ok(fallen.y > held.y + 20 && Math.abs(fallen.bottom - laptop.bottom) < 40 && fallen.x > laptop.x + 150, JSON.stringify([held, fallen, laptop]));
    const [worn, sunk, cabinet] = [place("👑", second), place("👑", second + 1.6), place("🗄️", second + 1.6)];
    assert.ok(sunk.y > worn.y + 20 && sunk.y < cabinet.y && Math.abs(sunk.x - cabinet.x) < 10, "the crown sits on it");
    assert.ok(where("Room 12", first + 1.6)!.y > fallen.y, "its name stays below it");
  });
  it("can be heard", () => {
    const { video } = film(shop(TURNS) + REAL);
    const slides = effectsOf({ ...video, settings: { ...video.settings, sounds: "on" } }).filter(({ name }) => name === "slide").map(({ t }) => t);
    assert.deepEqual(slides, video.scenes[0].items.map(({ acts }) => acts[0].t));
  });
  it("rolls the old picture up, and ends in the real world", drawing, async () => {
    for (const size of ["1080p", "vertical"]) {
      const { scenes: [scene, next], where, composer } = await staged(`${shop(TURNS, `world: metaphor\n${LIMIT}`)}${REAL.replace("## flow: For real\n", "## stage: For real\nworld: real\n")}`, size);
      const [cook] = scene.items;
      const [{ t }] = cook.acts;
      assert.ok(where("Cook", t - 0.1) && !where("Database", t - 0.1));
      const [before, after] = [where("Cook", t - 0.1)!, where("Database", t + 1.3)!];
      assert.ok(!where("Cook", t + 1.3) && Math.abs(after.x - before.x) < 2 && Math.abs(after.y - before.y) < 2, "the new name stands where the old one was");
      const last = scene.items[2].acts[0].t;
      assert.ok(where("Metaphor", last) && !where("For real", last), "while anybody is still in the story");
      assert.ok(!where("Metaphor", last + 1.4) && where("For real", last + 1.4));
      assert.ok(where("For real", next.start + 1));
      assert.ok(where("Browser", next.start + 0.05), "who has become somebody is known in the next scene");
      const problems = new Problems();
      lintPicture(composer, problems);
      assert.deepEqual(problems.list.map(({ code, message }) => `${code}: ${message}`), [], size);
    }
  });
});
