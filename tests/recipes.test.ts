import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { arrangements } from "../narrated-video/scripts/lib/arrange.ts";
import { illustrate } from "../narrated-video/scripts/lib/artwork.ts";
import { createSurface, loadPictureFile, type Picture } from "../narrated-video/scripts/lib/canvas.ts";
import { Composer, groundOf, iconsIn, lookOf } from "../narrated-video/scripts/lib/compose.ts";
import { styles } from "../narrated-video/scripts/lib/finishes.ts";
import { help } from "../narrated-video/scripts/lib/help.ts";
import { icon } from "../narrated-video/scripts/lib/icons.ts";
import { Log } from "../narrated-video/scripts/lib/log.ts";
import { takeSides } from "../narrated-video/scripts/lib/loose.ts";
import { still } from "../narrated-video/scripts/lib/patterns.ts";
import { piecesOf } from "../narrated-video/scripts/lib/pieces.ts";
import { Problems } from "../narrated-video/scripts/lib/problems.ts";
import { Recipes, objects, patterns, recipeOf, stockOf } from "../narrated-video/scripts/lib/recipes.ts";
import { cast, roles } from "../narrated-video/scripts/lib/roles.ts";
import { parse } from "../narrated-video/scripts/lib/script.ts";
import { atlasOf, subjectGroups } from "../narrated-video/scripts/lib/subjects.ts";
import type { Item } from "../narrated-video/scripts/lib/types.ts";
import { drawing, errors, planned, staged, temporary } from "./tools.ts";

const subjects = Object.values(subjectGroups).flat();

describe("short names for pictures", () => {
  it("all roles expand to valid, editable figures with real props and unique names", () => {
    const issues = new Problems();
    const recipes = new Recipes(".", issues);
    const names = [...Object.values(roles).flatMap(Object.keys), ...objects, ...patterns, ...subjects, "person", "photo", "icon"];
    assert.equal(names.length, new Set(names).size);
    for (const name of cast.keys()) {
      const r = recipeOf(recipes.expand(`:art/${name},face=wink:`, 1))!;
      assert.equal(r.subject, "person");
      assert.equal(r.o.face, "wink");
      assert.equal(stockOf(r), "", name);
      assert.deepEqual(r, recipeOf(`:art/${name},face=wink:`));
    }
    assert.deepEqual(issues.list, []);
  });

  it("teaches the same choices the renderer supports", () => {
    for (const [topic, choices] of Object.entries({ roles: [...cast.keys()], subjects, objects, patterns, styles, arrange: arrangements })) {
      const text = help(topic);
      for (const name of choices) assert.ok(text.includes(name), name);
    }
    assert.match(help("myths"), /anubis/);
    assert.match(help("characters"), /octopus/);
  });

  it("keeps pictures intact in mappings, without changing named icons", () => {
    assert.deepEqual(takeSides(":art/spy,face=wink: Sam = :art/database,color=#3377FF: Records"),
      [":art/spy,face=wink: Sam", ":art/database,color=#3377FF: Records"]);
    assert.equal(recipeOf(":database:"), undefined);
    assert.equal(recipeOf(":art/leaf: :art/key:"), undefined);
    assert.equal(stockOf(recipeOf(":art/icon,name=server:")!), ":server:");
    assert.equal(stockOf(recipeOf(":art/person,hold=🍌:")!), "🍌");
  });

  it("rejects bad pictures and impossible moves on the line where they occur", () => {
    const told = (source: string) => {
      const problems = new Problems();
      parse(join(temporary(), "test.md"), source, problems);
      return problems.errors.map(({ line, code, message, fix }) => `line ${line}, ${code}: ${message} Fix: ${fix}`).join("\n");
    };
    // the picture stands in line 2 and the move in line 4
    const scene = (icon: string, action = "") => told(`## stage: A test\n- ${icon} Sam at 50\n\nSam is here. ${action} Look at Sam.\n`);
    for (const bad of ["apple,face=hapy", "ghostly-pine", "spy,hai=bob", "spy,hat=cap,hat=chef", "spy,skin=12", "leaf,arrange=wave,copies=0", "leaf,copies=10",
      "person,style=aged+anime", "photo", "icon", "icon,name=../bird", "apple,hold=plum", "water,seed=1.2", "water,scale=100", "key,scale=2", "key,amount=1", "key,flip=left"]) {
      assert.match(scene(`:art/${bad}:`), /^(?:line 2, art: .*\n?)+$/, bad);
    }
    for (const bad of ["flip up", "orbit", "orbit Sam", "orbit Sue", "rotate 10 in 0 s", "rotate 4000", "rotate to 90"]) assert.match(scene(":art/spy:", `{Sam: ${bad}}`), /^line 4, mark: .*$/, bad);
    assert.match(scene(":art/spy:", "{phase 90}"), /^line 4, .*backdrop/);
    assert.match(told("---\nlook: pop\nart sam: person hai=bob\n---\n## stage: A test\n- :art/sam: Sam\n\nSam is here."), /^line 3, art: person hai=bob: unknown option/);
    assert.match(scene("🙂", "{Sam: face wink}"), /Sam is no drawn picture Fix: - :art\/person: Sam/);
    assert.deepEqual(errors("## stage: A test\n- 🙂 Sam\n\nSam is here. {Sam: face 😱} Look at Sam."), []);
    assert.match(errors("## list: A test\n- :art/spy: Sam\n\nSam is here. {Sam: face wink} Look at Sam.").join(), /only what is on a stage, a flow or a board changes/);
    assert.match(errors("## stage: Where?\nbg: :art/apple:\n- :art/key: Key\n\nA key.").join(), /pattern or arrangement/);
  });

  it("leaves a recipe between backticks as it is written, since it is there to be read", () => {
    const { video, codes } = planned("---\nart pip: spy head=fox\n---\n## stage: A test\n- :art/pip: Pip at 50\n\nPip is `:art/pip:`, and nothing else.\n\n## page: More\nWrite `:art/pip:`, or `:art/nobody:`.\n");
    assert.deepEqual(codes, []);
    assert.equal(recipeOf(video.scenes[0].items[0].icon)!.o.head, "fox");
    assert.match(video.scenes[0].prose[0], /^Pip is .{0,2}:art\/pip:/);
    assert.match((video.aside.sections[0].blocks[0] as { text: string }).text, /^Write .{0,2}:art\/pip:.*:art\/nobody:/);
  });

  it("tells of a picture that stands among words, where nothing can draw it", () => {
    const told = (text: string) => errors(`---\nart sam: person hair=bob\n---\n${text}`).join();
    const scene = (title: string, item: string, said: string, page = "") => told(`## stage: ${title}\n- :art/sam: ${item}\n\n${said}${page && `\n\n## page: More\n${page}`}`);
    for (const wrong of [scene("The :art/sam: story", "Sam", "Sam."), scene("A story", "Sam", "This is :art/sam: himself."), scene("A story", "Sam and :art/key: his key", "Sam.")]) assert.match(wrong, /art: :art\/\S+ stands among words/);
    assert.match(scene("A story", "Sam", "Sam.", "Write :art/sam: there."), /a page cannot draw :art\/sam:/);
    assert.match(errors("## chart: Here\n- Ana | :art/apple,seed=3: 7\n- Ben | 5\n\nAna and Ben.").join(), /art: :art\/apple…: stands among words/);
    // what is in a mark, in a listing or part of another word is no such thing
    assert.equal(scene("A story", "Sam of docs:art/readme.txt", "Sam. {Sam: swap :art/spy:} He is a spy, as in docs:art/readme.", "In `:art/sam:`, and:\n\n```\n- :art/sam: Sam\n```"), "");
  });

  it("has names of one's own, which come before those of the library", () => {
    const named = (top: string) => `---\n${top}\n---\n## list: A test\n- :art/pilot: Pia\n\nPia is here.`;
    const [{ icon }] = planned(named("art pilot: pilot hat=cap")).video.scenes[0].items;
    assert.deepEqual([recipeOf(icon)!.o.hat, recipeOf(icon)!.o.outfit], ["cap", recipeOf(":art/pilot:")!.o.outfit]);
    assert.match(errors(named("art pilot: spy\nart pilot: person")).join(), /there is an art pilot: already/);
    assert.match(errors(named("art Big_pilot: spy")).join(), /cannot name a picture "Big_pilot"/);
    // in another order the same options are the same picture, which is not drawn again
    const expand = (text: string) => new Recipes(".", new Problems()).expand(text, 1);
    assert.equal(expand(":art/person,hair=bob,hat=cap:"), expand(":art/person,hat=cap,hair=bob:"));
  });

  it("changes somebody in the words that come to mind", () => {
    const changed = (mark: string, who = ":art/person,hair=bob:") => {
      const source = `## stage: A test\n- ${who} Sam at 50\n\nSam is here. {Sam: ${mark}} Look at Sam.`;
      const { o } = recipeOf(planned(source).video.scenes[0].items[0].acts[0]?.arg ?? "") ?? { o: {} as Record<string, string> };
      return [errors(source).length, ...["face", "pose", "hat", "hold"].map((key) => o[key]).filter(Boolean)].join(" ");
    };
    for (const [mark, means] of Object.entries({
      "face sad": "0 sad", "face=sad": "0 sad", "looks Sad": "0 sad", sad: "0 sad", winks: "0 wink", cries: "0 cry", waves: "0 wave", "pose wave": "0 wave", "hold key": "0 key",
      "hat=cap": "0 cap", "art hat=cap hold=key": "0 cap key", "art: hat = cap, pose=cheer": "0 cheer cap", "face hapy": "1", "hat=cop": "1", glow: "0",
    })) assert.equal(changed(mark), means, mark);
    assert.equal(changed("winks", ":art/key:"), "0 wink");
    assert.equal(changed("waves", ":art/key:"), "1", "a key has no arms");
    assert.match(errors("## stage: A test\n- :art/spy: Sam\n\nSam is here. {Sam: nods} Look at Sam.").join(), /actions: .* face sad art hat=cap/);
  });

  it("ends a wave, a cheer and a wink by itself, and keeps what else has been changed until then", () => {
    const words = "and the birds sing, and nobody is in a hurry today, because it is a Sunday by the sea.";
    /** What somebody looks like from change to change, and how long after the first one. */
    const looks = ({ acts }: Item) => acts.map(({ arg, t }) => `${+(t - acts[0].t).toFixed(1)} ${Object.entries(recipeOf(arg)?.o ?? { [arg]: "" }).map(([key, value]) => `${key}=${value}`).join(" ") || "as before"}`).join(", ");
    const stage = (marks: string, later = "") => planned(`## stage: A test\nbg: beach\n- :art/person: Mia at 30\n\nHere is Mia. ${marks} The sun is up, and the water is warm, ${later} ${words}`).video.scenes[0].items[0];
    for (const [marks, meant] of Object.entries({
      "{Mia: waves}": "0 pose=wave, 2.4 as before", "{Mia: cheers}": "0 pose=cheer, 2.4 as before", "{Mia: winks}": "0 face=wink, 1 as before", "{Mia: pose wave}": "0 pose=wave", "{Mia: pose=wave}": "0 pose=wave", "{Mia: face wink}": "0 face=wink",
      "{Mia: waves} {Mia: face sad}": "0 pose=wave, 0 face=sad pose=wave, 2.4 face=sad", "{Mia: waves} {Mia: winks}": "0 pose=wave, 0 face=wink pose=wave, 1 pose=wave, 2.4 as before",
      "{Mia: waves} {Mia: art pose=point}": "0 pose=wave, 0 pose=point", "{Mia: waves} {Mia: cheers}": "0 pose=wave, 0 pose=cheer, 2.4 as before", "{Mia: waves} {Mia: becomes 🪑 Chair}": "0 pose=wave, 0 🪑 Chair=",
    })) assert.equal(looks(stage(marks)), meant, marks);
    assert.match(looks(stage("{Mia: waves}", "{Mia: face sad}")), /^0 pose=wave, 2\.4 as before, [.\d]+ face=sad$/, "what comes later does not bring the wave back");
    // on the next visit, and on the next board, nobody is still waving
    const home = `## home: Here\nbg: beach\n- :art/person: Mia at 30\n\nHere is Mia, ${words} {Mia: waves} Bye.\n\n## stage: Away\n- 🔑 Key at 50\n\nHere is a key, ${words}\n\n## home: Back\n\nAnd here we are again, ${words}\n`;
    assert.deepEqual(recipeOf(planned(home).video.scenes[2].items[0].acts.at(-1)!.arg)!.o, {});
    const board = (mark: string) => planned(`## board: Who\n- 💾 Disk\n- :art/person: Mia in Disk\n\nHere is the disk. ${mark} And here is Mia, ${words}\n\n## board: Who else\n- 🔑 Key in Disk\n\nAnd here is the key, ${words}\n`).video.scenes;
    for (const [mark, meant] of [["{Mia: waves}", ["0 pose=wave, 2.4 as before", ":art/person:"]], ["{Mia: pose wave}", ["0 pose=wave", ":art/person,pose=wave:"]]] as const) {
      const [first, next] = board(mark).map(({ items }) => items.find(({ label }) => label === "Mia")!);
      assert.deepEqual([looks(first), next.icon], meant, mark);
    }
  });
  it("leaves things alone that are called Phase", () => {
    const source = (marks: string, top = "") => `## flow: A plan\n${top}- 🧪 Phase 1\n- 🧪 Phase 2\n- Phase 1 -> Phase 2\n\nIt begins. ${marks} It ends.`;
    const { video, codes } = planned(source('{Phase 1: glow} And {Phase 1 -> Phase 2} then {Phase 2: stamp "Done"} it is done.'));
    assert.ok(!codes.includes("mark"));
    assert.deepEqual(video.scenes[0].items.slice(0, 2).map(({ acts }) => acts.map(({ verb }) => verb).join()), ["glow", "stamp"]);
    assert.deepEqual(planned(source("{phase: 40 in 2 s} And {Phase 2: glow} so on.", "bg: :art/julia:\n")).video.scenes[0].phases?.map(({ arg }) => arg), ["40"]);
  });

  it("turns and flips a picture in the words that come to mind, and for as long as they say", () => {
    const acts = (mark: string) => {
      const source = `## stage: A test\nbg: :art/julia:\n- :art/key: Key at 30\n- :art/gear: Gear at 70\n\nA key. A gear. ${mark} Look at both.`;
      assert.deepEqual(errors(source), [], mark);
      const [scene] = planned(source).video.scenes;
      return [...scene.items[0].acts, ...(scene.phases ?? [])].map(({ verb, arg, long }) => `${verb} ${arg} ${long}`).join();
    };
    for (const [mark, means] of Object.entries({
      "{Key: rotate 90}": "rotate 90 0.7", "{Key: rotate -90° in 2 seconds}": "rotate -90 2", "{Key: turn by 45 degrees over 3s}": "rotate 45 3", "{Key: rotate 90 slowly}": "rotate 90 4",
      "{Key: flip}": "flip horizontal 0.7", "{Key: flip vertically in 1 s}": "flip vertical 1", "{Key: orbit around the gear in 5 secs}": "orbit Gear 5", "{phase to 90 in 3 s}": "phase 90 3",
    })) assert.equal(acts(mark), means, mark);
  });

  it("tells of a slow change that the scene is too short for, and takes none for a standstill", () => {
    const boat = '```svg\n<svg viewBox="0 0 1920 1080"><rect id="boat" x="100" y="700" width="200" height="100" fill="wood"/></svg>\n```\n';
    const stage = "## stage: A test\nbg: :art/julia:\n- :art/planet: Earth at 50,50\n- :art/moon,seed=2: at 67,50 size 0.5\n";
    const told = (scene: string, mark: string, words: string) => planned(`${scene}\nHere it goes. ${mark} ${words}\n\n## title: The end\n\nIt is over.\n`).problems.filter(({ code }) => /^(?:rush|still)$/.test(code));
    const long = "These words go on and on for quite a while, and whoever looks at the picture would never say that nothing happens in it, because something moves all the time, from the first of them to the very last one.";
    for (const [scene, mark, what] of [
      [stage, "{Earth: rotate 90 in 20 s}", "Earth: rotate"], [stage, "{:art/moon,seed=2:: orbit Earth in 20 s}", "moon: orbit"], [stage, "{moon: to 20 in 20 s}", "moon: to"], [stage, "{phase 90 in 20 s}", "phase 90"], [`## drawing: A test\n${boat}`, "{boat: by 1400,0 in 20 s}", "boat: by"],
    ]) {
      const short = told(scene, mark, "That was it.");
      assert.deepEqual(short.map(({ code, line }) => [code, line]), [["rush", scene.split("\n").length + 1]], mark);
      assert.match(short[0].message, new RegExp(`^"${what}" takes 20 s, and the scene is over [\\d.]+ s after it$`));
      assert.deepEqual(told(scene, mark.replace("20 s", "12 s"), long), [], mark);
      assert.match(told(scene, mark.replace("20 s", "1 s"), long).map(({ message }) => message).join(), /^nothing changes from/, `${mark} in 1 s`);
    }
  });

  it("says so if nothing in a backdrop can move", () => {
    const told = (bg: string) => planned(`## stage: A test\nbg: ${bg}\n- :art/spy: Sam at 50\n\nSam is here. {phase 90 in 2 s} Look at Sam.`).problems.filter(({ code }) => code === "mark").map(({ message }) => message);
    for (const bg of [...still, "apple"]) assert.match(told(`:art/${bg}:`).join(), /nothing in :art\/\w+: moves with the phase/, bg);
    for (const bg of ["water", "apple,arrange=ring", "apple,arrange=ring,field=paper", "apple,texture=water", "apple,style=aged+water"]) assert.deepEqual(told(`:art/${bg}:`), [], bg);
    // and the others do
    const print = (name: string, phase: number) => {
      const g = createSurface(64, 36).getContext("2d");
      g.drawImage(illustrate({ subject: name, o: { phase: String(phase) } }, 64, 36, undefined, undefined, true), 0, 0);
      return Buffer.from(g.getImageData(0, 0, 64, 36).data).toString("base64");
    };
    assert.deepEqual(patterns.filter((name) => print(name, 20) === print(name, 65)), still);
  });

  it("changes on a board, too", () => {
    const board = (mark: string) => `## board: Who is where?\n- 💾 Disk\n- 🧠 Memory\n- :art/spy: Sam: 500 in Disk\n\nHere are the disk and the memory. Sam is on the disk. ${mark} Look at Sam.`;
    assert.deepEqual(errors(board("{Sam: face wink} {Sam: art hat=cap}")), []);
    const { o } = recipeOf(planned(board("{Sam: face wink} {Sam: art hat=cap}")).video.scenes[0].items[2].acts.at(-1)!.arg)!;
    assert.deepEqual([o.face, o.hat, o.outfit], ["wink", "cap", "tux"]);
    assert.match(errors(board("{Sam: swap wink}")).join(), /"wink" is no picture/);
  });

  it("inherits recipes and carries changes across visits home without editing the original", () => {
    const script = `---
art pip: spy head=fox
art twin: pip hair=bob
---
## home: A visitor
- :art/pip: Pip at 25
- :art/twin: Twin at 75

Pip is here. Twin is here too. {Pip: face worried} Pip lost the key.

## stage: Elsewhere
- :art/key: Key at 60

Here is the key.

## home: Solved

{Pip: art pose=wave hold=key} Pip has the key now.
`;
    const { video, codes } = planned(script);
    assert.ok(!codes.includes("art"));
    const [pip, twin] = video.scenes[0].items;
    const last = video.scenes[2].items[0].acts.findLast(({ verb }) => verb === "swap")!;
    const { o } = recipeOf(last.arg)!;
    assert.deepEqual([o.head, o.hold, o.face, o.pose], ["fox", "key", "worried", "wave"]);
    assert.notEqual(recipeOf(pip.icon)!.o.face, "worried");
    assert.equal(recipeOf(twin.icon)!.o.hair, "bob");
    const keys = (text: string) => {
      const { video, plan } = planned(text);
      return piecesOf(video, plan, new Log(video.file)).map(({ own }) => own);
    };
    const before = keys(script), after = keys(script.replace("fox", "cat"));
    assert.notEqual(before[0], after[0]);
    assert.equal(before[1], after[1]);
    assert.notEqual(before[2], after[2]);
  });
});

function pixels(pic: Picture) {
  const g = createSurface(pic.width, pic.height).getContext("2d");
  g.drawImage(pic, 0, 0);
  return Buffer.from(g.getImageData(0, 0, pic.width, pic.height).data);
}

describe("pictures in a film", drawing, () => {
  it("keeps the props of a floating character in hand through a flip and a clockwise turn", async () => {
    const { where, scenes } = await staged(`## stage: The key
- :art/person,pose=present: Sam at 50,45
- :art/key: Key on Sam

Sam has a key. {Sam: flip horizontal in 1 s} The key goes to the other side. {Sam: rotate 90 in 1 s} Now the world spins. {pause 3}`, "720p");
    const { acts, icon } = scenes[0].items[0];
    const offset = (t: number) => {
      const body = where(icon, t)!, key = where(":art/key:", t)!;
      return [key.x - body.x, key.y - body.y];
    };
    const [x, y] = offset(acts[0].t - 0.2);
    assert.ok(x > 50);
    const [a, b] = offset(acts[0].t + 1.1);
    const [u, v] = offset(acts[1].t + 1.1);
    assert.ok(Math.hypot(a + x, b - y) < 1 && Math.hypot(u + b, v - a) < 1);
  });

  it("keeps its pictures while somebody else looks at the same film, and no longer", async () => {
    const name = ":art/apple,face=wink:";
    const { composer, video, plan } = await staged(`## stage: A test\n- ${name} Apple at 50\n\nAn apple winks.`);
    const before = pixels(icon(name, 160)!);
    const other = await Composer.open(video, plan, 320, 180);
    other.close();
    assert.ok(icon(name, 160) && pixels(icon(name, 160)!).equals(before));
    const later = await Composer.open(video, plan, 320, 180);
    composer.close();
    assert.ok(icon(name, 160), "the one that came later still needs it");
    later.close();
    assert.equal(icon(name, 160), undefined);
  });

  it("draws what stands in the options of a scene, too", () => {
    const { scenes } = planned(`## choose: Ticket?
cases: :art/rainbow: Rain, 2 films | :art/sun: Sun, 10 films
- Singles | 6 each
- Pass | 36

Singles or a pass? {Rain} In the rain you see two films. {Sun} In the sun you see ten.

## change: The rule
rule: Dogs stay out -> Dogs may come in
outcomes: :art/castle: In | :art/tree: Out
- Bo | Out -> In
- Mia | In -> In

Dogs stayed out. {new} Now they may come in. Bo is in, and Mia is in.

## know: Who knows?
who: :art/june: June, :art/spy: Kit
what: :art/longship: Pier 1 | :art/windmill: Pier 2
- June sees Pier 2

June sees pier two.`.replace("## choose", "---\nart june: person hair=bob\n---\n## choose")).video;
    const names = scenes.map((scene) => iconsIn(scene).map(({ name }) => name));
    assert.deepEqual(names[0], [":art/rainbow:", ":art/sun:"]);
    assert.deepEqual(names[1], [":art/castle:", ":art/tree:"]);
    assert.deepEqual(names[2].map((name) => recipeOf(name)!.subject), ["longship", "windmill", "person", "person"]);
  });

  it("reuses the same motif and still field while the arrangement moves", () => {
    const cache = new Map<string, Picture>();
    const frame = (phase: string, fieldpalette = "copper") => pixels(illustrate({
      subject: "leaf", o: { arrange: "wave", phase, field: "water", fieldpalette },
    }, 160, 90, undefined, undefined, true, cache));
    const first = frame("0");
    assert.ok(!first.equals(frame("60")));
    assert.equal(cache.size, 2);
    assert.ok(!first.equals(frame("0", "arctic")));
    assert.ok(first.equals(frame("0")));
  });

  it("renders each named role with a distinct silhouette, colouring or accessory", () => {
    const pictures = new Set<string>();
    for (const name of cast.keys()) {
      const data = pixels(illustrate(recipeOf(`:art/${name}:`)!, 90, 90));
      const key = data.toString("base64");
      assert.ok(!pictures.has(key), name);
      pictures.add(key);
    }
  });

  it("every surface treatment and arrangement draws a distinct, repeatable picture", () => {
    for (const [key, names] of Object.entries({ style: styles, arrange: arrangements })) {
      const painted = new Set<string>();
      for (const name of names) {
        const picture = () => pixels(illustrate(recipeOf(`:art/spy,${key}=${name},seed=17:`)!, 92, 92));
        const first = picture();
        assert.ok(first.equals(picture()), name);
        assert.ok(first.some((v) => v > 120), name);
        assert.ok(!painted.has(first.toString("base64")), name);
        painted.add(first.toString("base64"));
      }
    }
  });

  it("reads independent transparent tiles, including when one goes into a hand", async () => {
    const files = new Map<string, Picture>();
    const seen = new Set<string>();
    for (const subject of subjects) {
      const path = atlasOf(subject)!;
      if (!files.has(path)) files.set(path, await loadPictureFile(path));
      const sheet = files.get(path)!;
      assert.deepEqual([sheet.width, sheet.height], [1536, 1024]);
      const data = pixels(illustrate({ subject, o: {} }, 100, 100, undefined, sheet));
      const alpha = data.filter((_, i) => i % 4 === 3);
      assert.ok(alpha.filter((v) => v > 200).length > 500 && alpha.filter((v) => v < 30).length > 500, subject);
      seen.add(data.toString("base64"));
    }
    assert.equal(seen.size, subjects.length);
    const { scenes } = await staged("## stage: A butterfly\n- :art/person,hold=photo-butterfly: Sue\n- :art/film-aeronaut: Flo\n\nSue met Flo.");
    for (const item of scenes[0].items) assert.ok(icon(item.icon, 120));
  });

  it("selects a row-major cell from a local file and invalidates the cache on edits", async () => {
    const dir = temporary(), file = join(dir, "sheet.md"), photo = join(dir, "sprites.png");
    const sheet = createSurface(80, 80), g = sheet.getContext("2d");
    g.fillStyle = "#ff0000";
    g.fillRect(0, 0, 80, 80);
    g.fillStyle = "#0000ff";
    g.fillRect(0, 40, 40, 40);
    writeFileSync(photo, await sheet.encode("png"));
    const script = "## stage: A face\n- :art/photo,file=sprites.png,grid=2x2: Sam at 50\n\nSam smiles. {Sam: art cell=3} Sam looks away.";
    assert.deepEqual(errors(script, file), []);
    assert.match(errors(script.replace("cell=3", "cell=5"), file).join(), /outside/);
    const { video, plan } = planned(script, file);
    const key = () => piecesOf(video, plan, new Log(file))[0].own;
    const before = key();
    const recipe = recipeOf(video.scenes[0].items[0].acts.at(-1)!.arg)!;
    const data = pixels(illustrate(recipe, 12, 12, undefined, await loadPictureFile(photo)));
    assert.deepEqual([...data.subarray(312, 316)], [0, 0, 255, 255]);
    // a drawing in code may ask for it, too
    writeFileSync(join(dir, "own.ts"), 'export function draw(pen) { pen.icon(":art/photo,file=sprites.png,grid=2x2,cell=2:", 400, 400, 300); }\n');
    const own = planned("## custom: My own\nmodule: own.ts\n\nSam smiles, and looks away.", file);
    const ownKey = () => piecesOf(own.video, own.plan, new Log(file))[0].own;
    const first = ownKey();
    g.clearRect(0, 0, 80, 80);
    writeFileSync(photo, await sheet.encode("png"));
    assert.notEqual(before, key());
    assert.notEqual(first, ownKey());
  });

  it("animates the background and an orbit, including when frames are drawn out of order", async () => {
    const { composer, video, scenes, where } = await staged(`## stage: The moon
bg: :art/leaf,arrange=ring,field=water:
- :art/planet: Earth at 50,50
- :art/moon: Moon at 67,50 size 0.5

Earth has a moon. {Moon: orbit Earth in 4 s} {phase 180 in 4 s} Follow it all the way around. {pause 4}`, "720p");
    const scene = scenes[0];
    const t = scene.phases![0].t;
    const ground = (time: number) => {
      composer.clock.set(time);
      return groundOf(video, lookOf(video), scene, composer.clock);
    };
    assert.match(ground(t + 2), /phase=90:/);
    assert.match(ground(t + 5), /phase=180:/);
    assert.match(ground(t), /phase=0:/);
    const mid = where("Moon", t + 2)!, end = where("Moon", t + 4)!;
    assert.ok(mid.x < where("Earth", t + 2)!.x && mid.x < end.x);
    assert.equal(where("Moon", t + 2)!.x, mid.x);
    assert.ok(composer.clock.next <= t + 2);
  });
});
