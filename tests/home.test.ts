// What a film settles first: its one idea, a format, and the drawn scene that it keeps coming back to.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { Composer, groundOf, lookOf } from "../narrated-video/scripts/lib/compose.ts";
import { effectsOf } from "../narrated-video/scripts/lib/effects.ts";
import { homeOf } from "../narrated-video/scripts/lib/home.ts";
import { help } from "../narrated-video/scripts/lib/help.ts";
import { lintPicture } from "../narrated-video/scripts/lib/lint.ts";
import { Log } from "../narrated-video/scripts/lib/log.ts";
import { piecesOf } from "../narrated-video/scripts/lib/pieces.ts";
import { Problems } from "../narrated-video/scripts/lib/problems.ts";
import { FORMATS } from "../narrated-video/scripts/lib/styles.ts";
import { drawing, errors, planned, staged, temporary } from "./tools.ts";

const ELSEWHERE = "## stat: Nine\n- 9 | lives\n\nA cat has nine lives, as people say, and nobody knows why it is nine.\n\n";
const FIRST = `## home: Who lives here?
bg: room
- 🙂 Ana at 20
- 🐈 Cat at 70
- 🔑 Key on Ana hidden

Here is Ana, and there is her cat. {Cat: to 40} The cat walks over to her. {Key: show} And here is her key, for the door.

`;
const film = (again: string, between = ELSEWHERE, first = FIRST) => `${first}${between}## home: ${again}\n`;

describe("the home of a film", () => {
  it("is a drawing, a picture, code, or a kind of scene that can go on", () => {
    assert.deepEqual(homeOf("kitchen.svg"), { kind: "drawing", opts: { file: "kitchen.svg" } });
    assert.deepEqual(homeOf("kitchen.ts#room"), { kind: "custom", opts: { module: "kitchen.ts#room" } });
    assert.deepEqual(homeOf("app.png"), { kind: "shot", opts: { image: "app.png" } });
    assert.deepEqual(homeOf("Board"), { kind: "board", opts: {} });
    assert.equal(homeOf("chart"), undefined);
  });
  it("is found from its first scene where the top says nothing", () => {
    const kinds = (first: string) => planned(`---\nvoice: none\n---\n${first}`).video.scenes.map(({ kind, home }) => [kind, home]);
    assert.deepEqual(kinds(film("Again\n\nWe are back.")), [["stage", true], ["stat", undefined], ["stage", true]]);
    assert.deepEqual(kinds('## home: One\n```svg\n<svg viewBox="0 0 10 10"><rect width="9" height="9"/></svg>\n```\n\nHere it is.\n\n## home\n\nHere it is again.\n'), [["drawing", true], ["drawing", true]]);
    assert.deepEqual(kinds("---\n---\n## home: One\n- 🧠 Memory\n- 💾 Disk\n\nHere it is.\n").length, 1);
  });
  const wrong: Record<string, RegExp> = {
    "home: chart\n---\n## home: One\n- A: 3\n\nHere.": /^setting: home: "chart" is no scene that a film can come back to Fix: a drawing of your own \(kitchen\.svg\)/,
    "home: none.svg\n---\n## home: One\n\nHere.": /^file: .*none\.svg/,
    "---\n## home: One\nimage: none.png\n\nHere.": /^file: .*none\.png/,
  };
  for (const [source, says] of Object.entries(wrong)) it(`says what is wrong with ${source.split("\n")[0]}`, () => assert.match(errors(`---\n${source}\n`)[0] ?? "", says));
});

describe("a home that the film comes back to", drawing, () => {
  it("is as it was left, from its first picture on", async () => {
    const { scenes, where } = await staged(film("Again\n\nWe are back with Ana and the cat, and nothing has changed since then."));
    const [first, , last] = scenes;
    assert.deepEqual(last.items.map(({ label }) => label), ["Ana", "Cat", "Key"]);
    for (const name of ["Ana", "Cat", "Key"]) {
      const [before, after] = [where(name, first.end - 0.05)!, where(name, last.start + 0.7)!];
      assert.deepEqual([after.x, after.y].map(Math.round), [before.x, before.y].map(Math.round), name);
    }
  });
  it("keeps its colours, but not the light of a star, which is for a moment", () => {
    const again = (more: string, mark: string) => planned(`---\nvoice: none\n---\n${film("Again\n\nWe are back with Ana and the cat.", ELSEWHERE, FIRST.replace("bg: room\n", `bg: room\n${more}`).replace("And here is her key", `${mark} And here is her key`))}`).video.scenes.at(-1)!.grade;
    assert.deepEqual([again("", "{glamour Cat}"), again("grade: noir\n", "{glamour Cat}"), again("", "{grade: noir}"), again("grade: glamour\n", ""), again("", "{glamour}")], [undefined, "noir", "noir", "glamour", undefined]);
  });
  it("has the same colour behind it on every visit, also in a look with another one for each scene", async () => {
    const source = (kind: string) => `---\nlook: pop\nvoice: none\nhome: ${kind}\n---\n${kind === "stage" ? film("Again\n\nWe are back.", ELSEWHERE, FIRST.replace("bg: room\n", "")) : `## home: One\n\`\`\`svg\n<svg viewBox="0 0 900 900"><rect id="box" width="900" height="900" fill="wood"/></svg>\n\`\`\`\n\nHere is a box.\n\n${ELSEWHERE}## home: Again\n\nHere it is again.\n`}`;
    for (const kind of ["stage", "drawing"]) {
      const { video, plan } = planned(source(kind));
      const composer = await Composer.open(video, plan, 640, 360);
      const colour = (i: number) => {
        composer.draw(video.scenes[i].start + 1.5);
        return composer.surface.data().subarray(0, 3).toString("hex");
      };
      assert.equal(colour(2), colour(0), kind);
      assert.notEqual(colour(1), colour(0), `${kind}: elsewhere it is another one`);
    }
  });
  it("goes on from there", async () => {
    const { scenes, where } = await staged(film("Again\n- 🐕 Dog at 90\n\nWe are back with Ana. {Dog: to 70} A dog walks in, {Cat: to 5} and the cat runs away. {Ana: hide} Ana goes as well, and that is all of it."));
    const [first, , last] = scenes;
    const at = (name: string, t: number) => Math.round(where(name, t)?.x ?? NaN);
    assert.equal(at("Cat", last.start + 0.7), at("Cat", first.end - 0.05));
    assert.ok(at("Cat", last.end - 0.1) < at("Cat", first.end - 0.05) - 300);
    assert.ok(Number.isFinite(at("Dog", last.end - 0.1)) && Number.isNaN(at("Ana", last.end - 0.1)));
  });
  it("knows its actors by what they have become", async () => {
    const { scenes, where } = await staged(`${FIRST.replace("{Key: show}", "{Cat: becomes 💾 Disk}")}${ELSEWHERE}## home: Again\n\nWe are back. {Disk: hop} The disk is still there, and it hops a little for all of us.\n`);
    const last = scenes.at(-1)!;
    assert.ok(where("Disk", last.start + 0.7) && !where("Cat", last.start + 0.7));
    assert.deepEqual(last.items[1].acts.map(({ verb }) => verb), ["to", "becomes", "hop"]);
  });
  it("keeps its place and its title, and what belonged to one visit only does not come back", () => {
    const { video, codes } = planned(film("\n\nWe are back.", ELSEWHERE, FIRST.replace("bg: room\n", "bg: room\nhold: 3\nlimit: a cat is no disk\n")));
    const last = video.scenes.at(-1)!;
    assert.deepEqual([last.title, last.opts.bg, last.opts.hold, last.opts.limit], ["Who lives here?", "room", undefined, undefined]);
    assert.deepEqual(codes, []);
  });
  it("needs no line for what is there already", () => {
    const { video, problems } = planned(film("Again\n- 🐈 Cat at 90\n- 🐕 Dog at 10\n\nWe are back, and there is a dog."));
    assert.deepEqual(video.scenes.at(-1)!.items.map(({ label }) => label), ["Ana", "Cat", "Key", "Dog"]);
    const [slip] = problems.filter(({ code }) => code === "home");
    assert.match(`${slip.message} Fix: ${slip.fix}`, /^"Cat" is there already: home goes on as it was left Fix: leave this line out; \{Cat: to 90\}/);
  });
  it("can be a flow, whose boxes make room for new ones", async () => {
    const first = "## home: The way\nlayout: row\n- 💻 Browser\n- 🔎 Resolver\n- Browser -> Resolver: where is it?\n\nThe browser asks the resolver where it is, and then it waits for the answer.\n\n";
    const { scenes, where, codes } = await staged(`${first}${ELSEWHERE}## home: Again\n- 🗂️ Server\n- Resolver -> Server: who knows?\n\nWe are back at the resolver, and it asks a server, which knows more than anybody else.\n`, "1080p", "home: flow\n");
    const [one, , last] = scenes;
    const at = (name: string, t: number) => Math.round(where(name, t)!.x);
    assert.ok(Math.abs(at("Resolver", last.start + 0.05) - at("Resolver", one.end - 0.05)) < 12, "it begins where it was");
    assert.ok(at("Resolver", last.end - 0.1) < at("Resolver", one.end - 0.05) - 100, "and makes room for the server");
    assert.ok(where("where is it?", last.start + 1), "the arrow is still there");
    assert.ok(at("Server", last.end - 0.1) > at("Resolver", last.end - 0.1));
    assert.deepEqual(codes, []);
  });
  it("can be a board", async () => {
    const source = `---\nhome: board\nvoice: none\n---\n## home: Two places\n- 🧠 Memory\n- 💾 Disk\n- Anna: 500 in Disk\n\n{Anna: copy to Memory} The page goes into memory, {Anna: 400} and it is changed there.\n\n${ELSEWHERE}## home: Again\n\nWe are back, and the disk still has the old number.\n`;
    const { video, codes } = planned(source);
    assert.deepEqual(video.scenes.map(({ kind }) => kind), ["board", "stat", "board"]);
    assert.deepEqual(video.scenes[2].items.map(({ label, detail }) => `${label} ${detail}`.trim()), ["Memory", "Disk", "Anna 500", "Anna 400"]);
    assert.deepEqual(codes, []);
  });
  it("is drawn anew only when something in it changes", () => {
    const own = (first: string, last: string) => {
      const file = join(temporary(), "a.md");
      const { video, plan } = planned(`---\nvoice: none\n---\n${film(last, ELSEWHERE, first)}`, file);
      return piecesOf(video, plan, new Log(file)).at(-1)!.own;
    };
    const last = "Again\n\nWe are back with Ana.";
    assert.equal(own(FIRST, last), own(FIRST.replace("Here is Ana", "Look, here is somebody by the name of Ana"), last), "the first visit only lasts longer");
    assert.notEqual(own(FIRST, last), own(FIRST.replace("{Cat: to 40}", "{Cat: to 50}"), last), "the cat has gone elsewhere");
  });
  it("has come to rest, however slow its moves were", async () => {
    const { scenes, where } = await staged(`## home: Turning
- :art/person,pose=present: Sam at 50
- :art/key: Key on Sam

Sam has a key. {Sam: rotate 180 in 40 s} Sam turns around, very slowly.

${ELSEWHERE}## home: Again

We are back with Sam. {pause 5}`);
    const last = scenes.at(-1)!;
    const at = (t: number) => Math.round(where(":art/key:", last.start + t)!.x);
    assert.equal(at(5), at(1));
  });
  it("shows everybody turned, flipped and with the face that they were left with", async () => {
    const first = `## home: Turning
- :art/person,pose=present: Sam at 20
- :art/key: Key on Sam
- :art/person,pose=present,outfit=suit: Ana at 45
- :art/apple: Apple on Ana
- :art/planet: Earth at 70,50
- :art/moon: Moon at 82,50 size 0.5

Here are two people. {Sam: rotate 90 in 1 s} Sam lies down, {Ana: flip} and Ana looks the other way. {Sam: face sad} This is no fun for Sam. {Moon: orbit Earth in 30 s} And the moon goes around.

`;
    const { scenes, composer, codes } = await staged(film("Again\n\nWe are back with Sam and Ana, and with the moon, which has come back to its place by now.", ELSEWHERE, first));
    const [one, , last] = scenes;
    const places = (t: number) => {
      composer.draw(t);
      return composer.pen.drawn.filter(({ kind, text, layer }) => kind === "icon" && text.startsWith(":art/") && /^box \d/.test(layer)).map(({ text, x, y }) => `${text} ${Math.round(x)},${Math.round(y)}`);
    };
    const [before, after, back, later] = [one.start + 1, one.end - 0.01, last.start + 0.01, last.end - 0.01].map(places);
    assert.equal(before.length, 6);
    // only the moon was on its way, and that is over
    for (const [i, name] of ["Sam", "Key", "Ana", "Apple", "Earth"].entries()) assert.equal(back[i], after[i], name);
    for (const i of [0, 1, 3]) assert.notEqual(after[i], before[i], "something has happened to it");
    assert.deepEqual([back[5], later[5]], [before[5], before[5]], "the moon");
    assert.notEqual(after[5], before[5]);
    assert.deepEqual(codes, ["rush"]);
  });
  it("has the pattern behind it as it was left, on a board and in a flow, too", async () => {
    for (const kind of ["stage", "flow", "board"]) {
      const first = "## home: Two places\nbg: :art/julia,phase=20:\n- 🧠 Memory\n- 💾 Disk\n\nHere is the memory, {phase 140 in 1 s} and there is the disk, and both of them are large.\n\n";
      const { video, scenes, composer } = await staged(film("Again\n\nWe are back. {phase 60 in 1 s} The disk is still there, and so is the memory.", ELSEWHERE, first), "720p", `home: ${kind}\n`);
      const [one, , last] = scenes;
      const behind = (t: number) => {
        composer.clock.set(t);
        return /phase=([\d.]+)/.exec(groundOf(video, lookOf(video), scenes.findLast((scene) => scene.start <= t)!, composer.clock))?.[1];
      };
      assert.deepEqual([one.start + 0.5, one.end - 0.1, last.start + 0.1, last.phases!.at(-1)!.t, last.end - 0.1].map(behind), ["20", "140", "140", "140", "60"], kind);
    }
  });
  it("makes no sound for what has happened before", () => {
    const { video } = planned(`---\nvoice: none\nsounds: on\n---\n${film("Again\n\nWe are back with Ana and the cat, and nothing has changed since then.")}`);
    const last = video.scenes.at(-1)!;
    assert.deepEqual(effectsOf(video).filter(({ t }) => t < 0 || t > last.start), []);
  });
});

describe("a drawing as the home", drawing, () => {
  const svg = '```svg\n<svg viewBox="0 0 1920 1080">\n<rect id="tank" x="1200" y="400" width="300" height="400" fill="hi"/><g id="drop"><text x="300" y="700" font-size="60">Drop</text></g><path id="pipe" d="M200 900 H1200" stroke="alt" stroke-width="40"/>\n</svg>\n```\n';
  const FILM = `## home: The tank\n${svg}- tank | Hot water\n\nHere is the hot water. {pipe: draw} A pipe leads to it, {drop: to 600,300} and a drop flies up. {zoom tank} This is the tank from near.\n\n${ELSEWHERE}## home: Again\n\nWe are back, and all of it is as it was. {drop: hide} Only the drop goes now, and that is the end of it.\n`;
  it("is as it was left, with its names", async () => {
    const { scenes, where } = await staged(FILM);
    const last = scenes.at(-1)!;
    const drop = where("Drop", last.start + 2)!;
    assert.deepEqual([drop.x, drop.y].map((x) => Math.round(x / 20) * 20), [600, 300]);
    assert.ok(where("Hot water", last.start + 2) && !where("Drop", last.end - 0.1));
    // also when it was still on its way
    const slow = await staged(FILM.replace("to 600,300}", "to 600,300 in 30 s}"));
    const [soon, later] = [2, 3].map((t) => slow.where("Drop", slow.scenes.at(-1)!.start + t)!);
    assert.deepEqual([soon.x, soon.y, later.x, later.y].map(Math.round), [drop.x, drop.y, drop.x, drop.y].map(Math.round));
    assert.equal(last.drawing, scenes[0].drawing);
  });
  it("begins at what was looked at last, and shows all of it again", async () => {
    const { scenes, composer } = await staged(FILM);
    const last = scenes.at(-1)!;
    const wide = (t: number) => {
      composer.draw(t);
      return composer.pen.drawn.find((d) => d.text === "Drop")!.w;
    };
    const [near, far] = [wide(last.start + 0.1), wide(last.start + 2)];
    assert.ok(near > far * 1.1, `${near} and then ${far}`);
    assert.deepEqual(last.camera.map(({ item }) => item?.target), ["tank", undefined]);
  });
  it("does nothing twice", async () => {
    const { scenes } = await staged(FILM.replace("- tank | Hot water", "- tank | Hot water\n- pipe: draw | Pipe"));
    assert.deepEqual(scenes.at(-1)!.items.find(({ target }) => target === "pipe")!.acts.map(({ verb, t }) => [verb, t < scenes.at(-1)!.start]), [["draw", true], ["draw", true]]);
  });
  it("does not show yet what a later visit brings in, and keeps it from then on", async () => {
    const gate = '```svg\n<svg viewBox="0 0 1920 1080">\n<rect id="closed" x="900" y="300" width="100" height="300" fill="#0000ff"/><rect id="open" x="1300" y="300" width="100" height="300" fill="#00ff00"/><rect id="moon" x="300" y="300" width="100" height="100" fill="#ff00ff"/>\n</svg>\n```\n';
    const visit = (text: string, body = "") => `## home: The gate\n${body}\nHere is a gate, and there is not much to say about it at all. ${text}\n\n`;
    const { scenes, composer, codes } = await staged(`${visit("It is shut.", gate)}${ELSEWHERE}${visit("{closed: becomes open} Now it is open. {moon: show} It is late, and it stays like this for some time.")}${ELSEWHERE}${visit("Nothing has changed.")}${ELSEWHERE}${visit("{open: becomes closed} And now it is shut again, until the end of all this.")}`);
    composer.bare = true;
    const seen = (t: number) => {
      composer.draw(t);
      const color = (x: number) => composer.surface.data().subarray((Math.round(350 / 3) * composer.surface.width + Math.round(x / 3)) * 4).subarray(0, 3).toString("hex");
      return [color(950) === "0000ff", color(1350) === "00ff00", color(350) === "ff00ff"].map(Number).join("");
    };
    const homes = scenes.filter(({ home }) => home);
    assert.deepEqual(homes.map(({ start, end }) => `${seen(start + 1)} ${seen(end - 0.2)}`), ["100 100", "100 011", "011 011", "011 101"]);
    assert.deepEqual(codes.filter((code) => code !== "idea"), []);
  });
  it("is told once what is wrong with it", async () => {
    const { composer } = await staged(FILM.replace('<text x="300"', '<text fill="bg" x="300"'));
    const problems = new Problems();
    lintPicture(composer, problems);
    // three lines stand above the film
    const line = 4 + FILM.split("\n").findIndex((text) => text.includes('<text x="300"')) + 1;
    assert.deepEqual(problems.list.map(({ code, line }) => [code, line]), [["faint", line]]);
    assert.match(problems.list[0].fix, /a fill of its own in the drawing/);
  });
  it("has no trouble in its pictures", async () => {
    const { composer } = await staged(FILM);
    const problems = new Problems();
    lintPicture(composer, problems);
    assert.deepEqual(problems.list, []);
  });
  it("is read once, so a slip in it is told once", () => {
    const folder = temporary();
    writeFileSync(join(folder, "a.svg"), '<svg viewBox="0 0 10 10">\n<rect id="a"/>\n</svg>');
    assert.equal(errors("---\nhome: a.svg\n---\n## home: One\n\nHere it is.\n\n## home: Two\n\nHere it is.\n", join(folder, "a.md")).length, 1);
  });
});

describe("what a film settles first", () => {
  const long = (top: string, scenes: string) => planned(`---\nvoice: none\n${top}---\n${scenes}`).problems.filter(({ code }) => /^(?:idea|home)$/.test(code)).map(({ line, message, fix }) => `${line} ${message} Fix: ${fix}`);
  const talk = "There is a cat in this house, and it sleeps all day long. At night it walks around, and nobody knows where it goes. In the morning it is back, and it is hungry. ";
  const visit = (title: string, more = "") => `## home: ${title}\n\n${talk}${more}\n\n`;
  const detail = (title: string) => `## title: ${title}\n\n${talk}\n\n`;
  const settled = "idea: The cat keeps two homes\nformat: mystery\nhome: stage\n";
  const whole = `${FIRST}${detail("One")}${detail("Two")}${visit("Again", "The cat keeps two homes, and now we know it.")}`;
  it("is nothing to complain about if all of it is there", () => assert.deepEqual(long(settled, whole), []));
  it("is asked for where a film is long enough to need it", () => {
    assert.match(long("", whole.replaceAll("## home", "## stage"))[0], /^1 the top does not say what the film settles first: idea:, format: and home: Fix: idea: the one sentence that stays;/);
    assert.match(long("idea: The cat keeps two homes\n", whole)[0], /^1 the top does not say what the film settles first: format: Fix: format: mystery, /);
    assert.deepEqual(long("", FIRST), [], "a short film is one scene anyway");
  });
  it("is an idea that somebody says, in one sentence", () => {
    assert.match(long(settled.replace("two homes", "a diary about every mouse"), whole)[0], /^\d+ nobody says the idea of the film: "The cat keeps a diary about every mouse"/);
    assert.match(long(settled.replace("two homes", "two homes. It also likes fish. Nobody knows"), whole)[0], /^\d+ the idea is 3 sentences/);
  });
  it("is a home that the film comes back to, and ends at", () => {
    assert.match(long(settled, `${FIRST}${detail("One")}${detail("Two")}${detail("Three")}`.replace(/hungry\. \n\n$/, "hungry. The cat keeps two homes."))[0], /^\d+ the film never comes back to its home Fix: ## home: Title/);
    assert.match(long(settled, `${FIRST}${detail("One")}${visit("Again", "The cat keeps two homes.")}${detail("Two")}${detail("Three")}`)[0], /^\d+ the film ends far from its home Fix: end with ## home: Title/);
    assert.match(long(settled, `${FIRST}${Array.from({ length: 6 }, (_, i) => detail(`Part ${i}`)).join("")}${visit("Again", "The cat keeps two homes.")}`)[0], /^\d+ the film is away from its home for \d+ s Fix: /);
    assert.match(long(settled, whole.replaceAll("## home", "## stage"))[0], /^\d+ the film never shows its home, stage Fix: /);
  });
  it("has formats to choose from, or one of its own", () => {
    for (const name of Object.keys(FORMATS)) assert.ok(help("formats").includes(`  ${name}`) && help(name).includes(FORMATS[name].home), name);
    assert.deepEqual(long(settled.replace("mystery", "a cooking show"), whole), []);
    assert.match(long(settled.replace("mystery", "mistery"), whole)[0], /^\d+ there is no format "mistery" Fix: mystery/);
  });
});
