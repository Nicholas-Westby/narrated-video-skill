// People, animals and vehicles on a stage: bodies that fit, feet and wheels on the ground, things in hands.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { brightness, createSurface } from "../narrated-video/scripts/lib/canvas.ts";
import { Clock } from "../narrated-video/scripts/lib/clock.ts";
import { loadIcons } from "../narrated-video/scripts/lib/icons.ts";
import { Pen } from "../narrated-video/scripts/lib/pen.ts";
import { objects } from "../narrated-video/scripts/lib/recipes.ts";
import { LEFT, LIKE, RIGHT, bodyOf, faceOf, figure, fits, isBadge, isHat, restOn, rolls, tallness, turned, walks } from "../narrated-video/scripts/lib/scenes/figure.ts";
import { LOOKS } from "../narrated-video/scripts/lib/styles.ts";
import { subjectGroups } from "../narrated-video/scripts/lib/subjects.ts";
import { drawing, staged } from "./tools.ts";

/** Every one with clothes of their own that end at the chest. */
const COATS = ["👮", "👷", "💂", "🕵️", "👸", "🤴", "👲", "🧕", "🤵", "👰", "🥷", "🦸", "🦹", "🧙", "🧛", "🧝", "🧟", "🧖", "🧌", "🙅", "🙆", "🙇", "🙍", "🙎", "🤦", "🤷", "👩‍⚕️", "🧑‍🎓", "🧑‍🏫", "🧑‍⚖️", "🧑‍🌾", "👨‍🍳", "🧑‍🔧", "🧑‍🏭", "🧑‍💼", "🧑‍🔬", "🧑‍🎤", "🧑‍🎨", "🧑‍✈️", "🧑‍🚀", "🧑‍🚒", "🧑‍🍼"];

/** Somebody by themselves, 440 high, in the middle of an empty picture. */
function portrait(name: string) {
  const [w, h] = [600, 480];
  const surface = createSurface(w, h);
  const g = surface.getContext("2d");
  const pen = new Pen(g, new Clock(), { ...LOOKS.pop, mark: "#000000" }, 1920, 1080, "calm");
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = "#FF00FF";
  g.fillRect(0, 0, w, h);
  const body = bodyOf(name)!;
  figure(pen, name, body, w / 2, h / 2, 440, 0, { step: 0, left: 0, right: 0, bob: 0, heading: 0 });
  const { data } = g.getImageData(0, 0, w, h);
  const at = (x: number, y: number) => data.subarray((y * w + x) * 4, (y * w + x) * 4 + 3);
  /** From where to where a row has a colour. */
  const span = (y: number, is: (color: Uint8ClampedArray) => boolean) => {
    const xs = Array.from({ length: w }, (_, x) => x).filter((x) => is(at(x, y)));
    return { from: xs[0], to: xs.at(-1)!, middle: (xs[0] + xs.at(-1)!) / 2, count: xs.length };
  };
  return { body, s: 440 / tallness(body), span, at };
}
const something = ([r, g, b]: Uint8ClampedArray) => !(r > 250 && g < 5 && b > 250);
const trousers = ([r, g, b]: Uint8ClampedArray) => Math.abs(r - 0x3a) < 4 && Math.abs(g - 0x42) < 4 && Math.abs(b - 0x60) < 4;

describe("figures", drawing, async () => {
  const PEOPLE = ["💁", "💁🏿‍♂️", "💁‍♀️", "🙋", "🧏", "🧑", "👩🏾", "👶🏿", "🧔", "👳", "🎅", "🙂"];
  if (!drawing.skip) await loadIcons([...COATS, ...PEOPLE, ...PEOPLE.map(faceOf), "👩‍🦽", "👨‍🦯", "👨‍🦼", "🧚", "🚶"], "#000");

  it("legs stand under the middle of the body and carry most of its width", () => {
    for (const name of [...COATS, ...PEOPLE]) {
      const { body, s, span } = portrait(name);
      assert.notEqual(body, undefined, name);
      const feet = 460;
      const legs = span(Math.round(feet - s * 0.16), trousers);
      const chest = body.kind === "bust" ? span(Math.round(20 + body.bottom * s - s * 0.02), something) : { middle: 300, from: 300 - s * 0.25, to: 300 + s * 0.25 };
      assert.ok(Math.abs(legs.middle - chest.middle) < s * 0.03, `${name}: the legs are around ${legs.middle}, the body around ${chest.middle}`);
      const share = (legs.to - legs.from) / (chest.to - chest.from);
      assert.ok(share > 0.4 && share < 0.95, `${name}: the legs take ${share.toFixed(2)} of the width`);
      assert.ok(legs.count / 2 > s * 0.11, `${name}: a leg is ${(legs.count / 2 / s).toFixed(2)} wide`);
    }
  });
  it("whoever holds up an arm in the picture gets arms like everybody else", () => {
    assert.deepEqual(["💁", "💁🏿‍♂️", "💁‍♀️", "🙋🏽", "🧏"].map(faceOf), ["🧑", "👨🏿", "👩", "🧑🏽", "🧑"]);
    assert.equal(faceOf("👮"), "👮");
    for (const name of ["💁", "💁🏿‍♂️", "🙋", "🧏"]) assert.equal(bodyOf(name)!.kind, "head", name);
    // the hand of 💁 is out to the right, and nobody else's
    const wide = (name: string) => {
      const { s, span } = portrait(name);
      const row = span(Math.round(20 + bodyOf(name)!.bottom * s + s * 0.05), something);
      return [300 - row.from, row.to - 300].map((x) => x / s);
    };
    const [left, right] = wide("💁");
    assert.ok(right > 0.45 && left < 0.4, `${left} and ${right}`);
    const both = wide("🧑");
    assert.ok(Math.abs(both[0] - both[1]) < 0.02, `${both}`);
  });
  it("hands have the colour of the skin", () => {
    const light = (name: string) => brightness([.../\d+/g[Symbol.match](bodyOf(name)!.hand)!].map(Number));
    assert.ok(light("👶🏿") > 0.02 && light("👶🏿") < 0.4, `${bodyOf("👶🏿")!.hand}`);
    assert.ok(light("👩🏾") < light("🧑"), "a darker skin has darker hands");
    for (const name of ["🎅", "🧔", "👳"]) assert.ok(light(name) > 0.5, `${name}: ${bodyOf(name)!.hand}`);
  });
  it("whoever wears something in the picture wears it on a stage, too", () => {
    /** The colour in the middle of the chest. */
    const shirt = (name: string) => {
      const { body, s, at } = portrait(name);
      return [...at(300, Math.round(20 + body.bottom * s + s * 0.12))];
    };
    const [r, g, b] = shirt("💁");
    assert.ok(r > 200 && g > 60 && g < 140 && b < 90, `orange, not ${[r, g, b]}`);
    assert.notDeepEqual(shirt("💁"), shirt("💁‍♀️"));
    assert.equal(bodyOf("🧑")!.shirt, undefined);
  });
  it("who is complete already gets no second body", () => {
    for (const name of ["👩‍🦽", "👨‍🦯", "👨‍🦼", "🧚", "🚶"]) assert.equal(bodyOf(name), undefined, name);
  });
  it("what is on a portrait leaves the face free, and lies in the middle of a thing", () => {
    for (const name of [":art/person,framing=portrait:", ":art/person,framing=portrait,hold=key:", ":art/film-star:"]) {
      const { down, room } = restOn(name);
      // the chin is a little below the middle, and nothing hangs over the lower edge
      assert.ok(down - room / 2 > 0.1 && down + room / 2 < 0.5, name);
    }
    for (const name of [":art/database:", ":art/photo-apple:", ":art/film-star,arrange=ring:", "📦"]) assert.ok(restOn(name).down < 0.1, name);
  });
  it("whoever is seen from the side looks to where they go", () => {
    for (const name of ["🚗", "🐕", "🚶", "👩‍🦽", "🏎️", "🐴"]) assert.deepEqual([turned(name, 1), turned(name, -1), turned(name, 0)], [-1, 1, 1], name);
    for (const name of ["✈️", "🚀"]) assert.deepEqual([turned(name, 1), turned(name, -1)], [1, -1], name);
    for (const name of ["🙂", "🐧", "🧑", "📦"]) assert.deepEqual([turned(name, 1), turned(name, -1)], [1, 1], name);
    assert.ok(fits("🔑") && fits("✉️") && !fits("☁️") && !fits("🚗"));
  });

  it("wheels and paws stay on the ground, a car drives forwards, and nobody in a wheelchair is a dwarf", async () => {
    const { scenes: [scene], where, composer, codes, video } = await staged("## stage: On the way\nbg: street\nworld: real\n- 🚗 Car at 10\n- 🐕 Dog at 30\n- 🏠 House at 80\n- 👩‍🦽 Ana at 55\n- 🙂 Sam at 95\n\n{Car: to House} The car goes to the house. {Dog: to Sam} The dog goes to Sam. {Ana: to Sam} And Ana goes there, too.\n");
    assert.deepEqual(codes.filter((code) => code !== "overlap"), []);
    const times = Array.from({ length: 40 }, (_, i) => scene.start + 0.6 + ((scene.end - scene.start - 1) * i) / 40);
    for (const [name, hop] of [["🚗", 1], ["🐕", 12], ["👩‍🦽", 1]] as const) {
      const ys = times.map((t) => where(name, t)!.y);
      assert.ok(Math.max(...ys) - Math.min(...ys) <= hop, `${name} is between ${Math.min(...ys)} and ${Math.max(...ys)}`);
      assert.ok(where(name, times.at(-1)!)!.x > where(name, times[0])!.x + 200, `${name} has moved`);
    }
    assert.ok(where("👩‍🦽", scene.start + 1)!.h > where("🙂", scene.start + 1)!.h * 0.8);
    // its rear light is dark red
    const t = times.at(-1)!;
    const car = where("🚗", t)!;
    composer.draw(t);
    const k = composer.surface.width / video.width;
    const [x, y, w, h] = [car.x - car.w / 2, car.y - car.h / 2, car.w, car.h].map((n) => Math.round(n * k));
    const { data } = composer.surface.getContext("2d").getImageData(x, y, w, h);
    const lamps = Array.from({ length: w * h }, (_, i) => i).filter((i) => Math.abs(data[i * 4] - 202) < 14 && data[i * 4 + 1] < 26 && Math.abs(data[i * 4 + 2] - 74) < 14).map((i) => i % w);
    assert.ok(lamps.length > 5, "there is a light");
    assert.ok(lamps.reduce((a, b) => a + b, 0) / lamps.length < w * 0.25, "at the left end of a car that goes to the right");
  });
  it("what somebody is given is in their hand, and goes where they go until it goes on", async () => {
    const { scenes: [scene], where, codes } = await staged('## stage: Give\nbg: room\nworld: real\n- 🙂 Sam at 15\n- 🧑 Mia at 50\n- 👮 Officer at 90\n- 🔑 Key on Mia\n- ☁️ Cloud at 70,15\n\nMia has a key. {Key: to Sam} Sam gets it, and he says thanks to her. {Sam: to 30} Then he takes a walk. {Key: to Officer} And the officer gets it from him. {Sam: to 10} Sam goes back.\n');
    assert.deepEqual(codes.filter((code) => code !== "overlap"), []);
    const act = (i: number) => scene.items.flatMap((item) => item.acts).filter(({ verb }) => verb === "to").map(({ t }) => t).sort((a, b) => a - b)[i];
    const gap = (who: string, t: number) => [where("🔑", t)!.x - where(who, t)!.x, where("🔑", t)!.y - where(who, t)!.y];
    const h = where("🙂", scene.start + 1)!.h;
    const first = gap("🙂", act(0) + 1.6);
    assert.ok(Math.abs(first[0]) < h * 0.85, `the key is ${first[0].toFixed(0)} from the middle of Sam, who is ${h.toFixed(0)} wide`);
    for (const t of [act(1) + 0.5, act(1) + 1, act(2) - 0.1]) {
      const [dx, dy] = gap("🙂", t);
      assert.ok(Math.abs(dx - first[0]) < 45 && Math.abs(dy - first[1]) < 45, `${dx},${dy} and at first ${first}`);
    }
    const last = gap("👮", scene.end - 0.2);
    assert.ok(Math.abs(last[0]) < h * 0.9, "with the officer");
    assert.ok(where("🔑", scene.end - 0.2)!.x > where("🙂", scene.end - 0.2)!.x + 800, "and no longer with Sam");
  });
  it("what is drawn is treated like the emoji that it is like", async () => {
    const library = [...objects, ...Object.values(subjectGroups).flat()];
    for (const name of [...LIKE.keys(), ...LEFT, ...RIGHT]) assert.ok(library.includes(name), name);
    for (const [name, like] of LIKE) for (const is of [rolls, walks, isHat, isBadge]) assert.equal(is(`:art/${name}:`), is(like), `${name}, like ${like}: ${is.name}`);
    for (const name of ["key", "sword", "badge", "crown", "photo-apple", "photo-butterfly", "icon,name=🍐"]) assert.equal(fits(`:art/${name}:`), name !== "photo-butterfly", `${name} in a hand`);
    for (const name of ["tree", "castle", "fox", "moon", "film-elephant", "icon,name=🌳", "key,arrange=ring"]) assert.equal(fits(`:art/${name}:`), name === "key,arrange=ring", `${name} in a hand`);
    // they look where they go, also when they have been turned round
    for (const [name, side] of Object.entries({ whale: -1, "whale,flip=horizontal": 1, locomotive: 1, "locomotive,flip=both": -1, tree: 1, "icon,name=🚗": -1, "icon,name=🚀": 1, spy: 1 })) assert.equal(turned(`:art/${name}:`, 1), side, name);
    const { where, scenes: [scene] } = await staged(`## stage: Here\nbg: room\nworld: real
- :art/person: Ben at 20
- :art/crown: Crown on Ben
- :art/badge: Badge on Ben
- :art/fox: Fox at 45
- :art/tree: Tree at 70
- :art/photo-apple: Apple at 90,20

{Apple: to Ben} Ben gets an apple, and he stands beside a fox and a tree. {pause 1}`);
    const [ben, crown, badge, fox, tree, apple] = ["person", "crown", "badge", "fox", "tree", "photo-apple"].map((name) => where(`:art/${name}:`, scene.end - 0.2)!);
    assert.ok(Math.abs(crown.x - ben.x) < 4 && crown.y < ben.y - ben.h * 0.3 && crown.w > ben.w * 0.3 && crown.w < ben.w * 0.5, "the crown fits the head");
    assert.ok(crown.bottom > ben.y - ben.h * 0.34 && crown.bottom < ben.y - ben.h * 0.16, `it sits on the head, from ${crown.y} to ${crown.bottom}`);
    assert.ok(Math.abs(badge.x - ben.x) < 4 && badge.y > ben.y, "the badge is on the chest");
    assert.ok(tree.h > ben.h * 0.9, `a tree of ${tree.h} beside somebody of ${ben.h}`);
    assert.ok(Math.abs(apple.x - ben.x) < ben.w * 0.5 && apple.y > ben.y, "the apple is in a hand");
    // the head of a fox gets a body with the fur that it has
    const { kind, fur = "" } = bodyOf(":art/fox:")!;
    const [red, green, blue] = fur.match(/\d+/g)!.map(Number);
    assert.ok(kind === "head" && red > green + 60 && green > blue, fur);
    assert.ok(fox.bottom < tree.bottom - 60, "and stands on it");
  });
  it("a verdict about somebody leaves their face free", async () => {
    const { scenes: [scene], where, composer } = await staged('## stage: Verdicts\nbg: room\nworld: real\n- 🐶 Dog at 25\n- 👮 Officer at 75\n\n{Dog: stamp "Nice try"} This is for the dog, {Officer: stamp "Good job"} and this is for the officer.\n');
    for (const [name, words] of [["🐶", "NICE TRY"], ["👮", "GOOD JOB"]]) {
      const [body, who] = [bodyOf(name)!, where(name, scene.end - 0.2)!];
      const verdict = composer.pen.drawn.find((d) => d.kind === "text" && d.text.trim() === words)!;
      // the picture is as large as the head, or the bust
      const [chin, feet] = [body.kind === "bust" ? 0.62 : body.bottom, tallness(body)].map((part) => who.y - who.h / 2 + who.h * part);
      assert.ok(verdict.y > chin - 12 && verdict.y + verdict.h < feet, `${name}: from ${verdict.y} to ${verdict.y + verdict.h}, the chin is at ${chin}, the feet at ${feet}`);
    }
  });
  it("what is handed over next is in the hand towards whoever gets it", async () => {
    for (const [guest, side] of [[10, -1], [90, 1]]) {
      const { scenes: [scene], where } = await staged(`## stage: Give\nbg: room\nworld: real\n- 🙂 Guest at ${guest}\n- 🧑 Mia at 50\n- 🔑 Key on Mia\n\nMia has a key. {Key: to Guest} The guest gets it from her, at last.\n`);
      const [key, mia] = ["🔑", "🧑"].map((name) => where(name, scene.start + 0.8)!);
      assert.equal(Math.sign(key.x - mia.x), side, `the guest stands at ${guest}`);
    }
  });
});
