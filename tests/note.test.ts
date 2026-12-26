// What is entered in a form stays on a note beside the window, and is ticked off where the page shows it again.
import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { Composer } from "../narrated-video/scripts/lib/compose.ts";
import { Log } from "../narrated-video/scripts/lib/log.ts";
import { understood } from "../narrated-video/scripts/lib/lint.ts";
import { piecesOf } from "../narrated-video/scripts/lib/pieces.ts";
import { leaves } from "../narrated-video/scripts/lib/scenes/note.ts";
import { within } from "../narrated-video/scripts/lib/shotinfo.ts";
import { ROOT, drawing, errors, planned, temporary } from "./tools.ts";

const HERE = join(ROOT, "examples/plants/test.md");
const FORM = `## shot: Fill it in
image: shots/filled.png
- keep #name | Name
- keep #days | Water every

Type a name. This one is called Basil. Then choose how often to water it: every seven days.
`;
const DONE = `## shot: Check it
image: shots/done.png
- check "Basil" | Name
- check "7 days" | Water every

Back on the list there is Basil. And below the name: seven days.
`;
const LIST = "## shot: The list\nimage: shots/list.png\n- click \"Add plant\"\n\nPress Add plant.\n";
const wrong = (source: string) => errors(source, HERE);

describe("what a page shows in a place", () => {
  const read = [["Water", 10, 10, 30, 10], ["every", 44, 10, 30, 10], ["7", 78, 10, 6, 10], ["days", 88, 10, 26, 10], ["days", 300, 10, 26, 10]] as [string, number, number, number, number][];
  const info = { url: "", title: "", width: 400, height: 100, scale: 1, elements: [], words: read };
  it("is told as words, or as those of them that say something", () => {
    const place = { x: 0, y: 0, w: 200, h: 40 };
    assert.deepEqual(within(info, place).map(([word]) => word), ["Water", "every", "7", "days"]);
    assert.deepEqual(within(info, place, "7 days").map(([, x]) => x), [78, 88]);
    assert.deepEqual(within(info, place, "days")[0][1], 88);
    assert.deepEqual(within(info, place, "17 days"), []);
  });
});

describe("the note beside a window", () => {
  it("knows what was typed and chosen, not what the field asks for", () => {
    const { video, problems } = planned(FORM + DONE, HERE);
    assert.deepEqual(problems, []);
    assert.deepEqual(video.scenes[0].note!.rows.map(({ label, value }) => [label, value]), [["Name", "Basil"], ["Water every", "7 days"]]);
  });
  it("is there from the first screenshot of a row to its last, and nowhere else", () => {
    const { video } = planned(`## title: Plants\nicon: 🌻\n\nA plant.\n\n${LIST}${FORM}${DONE}${LIST}\n## recap: Done\n- Name it\n\nName it.\n\n${LIST}`, HERE);
    assert.deepEqual(video.scenes.map(({ note }) => note?.done), [undefined, [0, 0], [0, 0], [1, 1], [2, 2], undefined, undefined]);
    assert.equal(video.scenes[1].note!.icon, "🌻");
    assert.deepEqual(planned(FORM.replace("shots/filled.png\n", "shots/filled.png\nicon: 🪴\n") + DONE, HERE).video.scenes.map(({ note }) => note!.icon), ["🪴", "🪴"], "without a title scene, that of the first screenshot");
  });
  it("takes a value when it is said, which may be after its name", () => {
    const { video, plan } = planned(FORM + DONE, HERE);
    const [name, days] = video.scenes[0].items;
    const word = (t: number) => plan.words.filter(({ s }) => s <= t + 0.2).at(-1)!.w;
    assert.deepEqual([word(days.cue), word(leaves(days)), days.noted! > days.cue + 1], ["water", "seven", true]);
    assert.ok(leaves(name) >= name.cue + 0.5);
    assert.match(understood(video.scenes[0], plan.words)!, /^note: keeps Name "Basil" at 0:02\.\d "Basil\. Then choose", keeps Water every "7 days" at 0:06\.\d "seven days"$/);
  });
  it("finds a value again without its name", () => assert.deepEqual(planned(FORM + DONE.replace(" | Name", "").replace(" | Water every", ""), HERE).video.scenes[1].items.map(({ kept }) => kept?.label), ["Name", "Water every"]));

  for (const [what, source, message] of [
    ["does not tick off another value", FORM + DONE.replace('"7 days"', '"Water every 3 days"'), /shows "🌿 Fern Water every 3 days", and not the "7 days" that was kept/],
    ["does not tick off what was never kept", FORM + DONE.replace("| Water every", "| Pot size"), /nothing was kept as "Pot size" Fix: use one of: .*Water every/],
    ["needs something to compare with", DONE, /nothing has been kept that could be checked/],
    ["does not show what is blurred", FORM.replace("- keep #days", "- blur #name\n- keep #days"), /#name is blurred, and the note would show it/],
    ["does not show what another scene blurs", `${FORM}## shot: Again\nimage: shots/filled.png\n- blur "Basil"\n\nAgain.\n`, /#name is blurred/],
    ["needs room", FORM.replace("shots/filled.png\n", "shots/filled.png\nframe: full\n"), /frame: full leaves no room for the note/],
    ["has room for five things", FORM.replace("- keep #name | Name\n", ["Add a plant", "Name", "Cancel", "Save", "Leafy"].map((text) => `- keep "${text}" | ${text}\n`).join("")), /6 things do not fit on the note/],
  ] as const) it(what, () => assert.match(wrong(source).join("\n"), message));

  it("does not take a hint for a value, and asks for a new picture if the old one tells nothing", () => {
    const folder = temporary();
    mkdirSync(join(folder, "shots"));
    for (const name of ["filled.png", "filled.json"]) copyFileSync(join(HERE, "../shots", name), join(folder, "shots", name));
    const info = JSON.parse(readFileSync(join(folder, "shots/filled.json"), "utf8"));
    const found = (change: object) => {
      writeFileSync(join(folder, "shots/filled.json"), JSON.stringify({ ...info, ...change }));
      return errors(FORM, join(folder, "test.md")).join("\n");
    };
    assert.match(found({ elements: info.elements.map((e: { id: string }) => (e.id === "name" ? { ...e, empty: true } : e)) }), /the field #name is empty in shots\/filled.png/);
    assert.match(found({ words: undefined }), /does not tell what stands in #name Fix: it was taken with an earlier version/);
  });
});

describe("values that belong together", () => {
  const PINNED = "- check \"Pip\" | Name\n- check \"Gold stars\" | Pattern\n";
  /** A form for a lost sock, and a board with cards, each with a few lines: what nv shot writes next to its pictures. */
  const board = (cards: string[][], checks = PINNED, known = true) => {
    const folder = temporary();
    const page = { url: "", title: "", width: 400, height: 400, scale: 1 };
    const words = (text: string, x: number, y: number) => text.split(" ").map((word, i) => [word, x + i * 50, y, 45, 16]);
    const fields = [["tag", "Pip"], ["pattern", "Gold stars"]].map(([id, text], i) => ({ tag: "input", id, classes: [], text, mark: "", x: 20, y: 20 + i * 40, w: 200, h: 30 }));
    const lines = cards.flatMap((card, i) => card.map((text, k) => ({ tag: ["small", "h2", "strong"][k], id: `c${i}-${k}`, classes: [], text, mark: "", x: 20, y: 10 + i * 100 + k * 25, w: 300, h: 20 })));
    const files = {
      form: { ...page, elements: fields, words: fields.map(({ text, x, y, w, h }) => [text, x, y, w, h]) },
      board: { ...page, elements: lines, words: lines.flatMap(({ text, x, y }) => words(text, x, y)), ...(known && { cards: cards.map((card, i) => ({ x: 10, y: i * 100, w: 380, h: 90, group: 0, fields: card.map((_, k) => ({ path: `/${["small", "h2", "strong"][k]}0`, x: 20, y: 10 + i * 100 + k * 25, w: 300, h: 20 })) })) }) },
    };
    for (const [name, info] of Object.entries(files)) {
      copyFileSync(join(HERE, "../shots/filled.png"), join(folder, `${name}.png`));
      writeFileSync(join(folder, `${name}.json`), JSON.stringify(info));
    }
    const { video, problems } = planned(`## shot: Report it\nimage: form.png\n- keep #tag | Name\n- keep #pattern | Pattern\n\nIts name is Pip. The pattern: gold stars.\n\n## shot: Is it ours?\nimage: board.png\n${checks}\nHere is Pip. With gold stars.\n`, join(folder, "test.md"));
    return { items: video.scenes[1].items, found: problems.filter(({ code }) => code === "check").map(({ level, message, fix }) => `${level[0].toUpperCase()} ${message} Fix: ${fix}`) };
  };
  const [NEW, OLD] = ["YOUR NOTICE", "EARLIER"];
  it("are not ticked off on two cards: the pattern of another sock says nothing about ours", () => {
    const [found, ...more] = board([[NEW, "Pip", "Pink stripes"], [OLD, "Dot", "Gold stars"]]).found;
    assert.match(found, /^E "Gold stars" is not on the card that shows "Pip", but on another one.*it has #c0-0 "YOUR NOTICE", #c0-1 "Pip", #c0-2 "Pink stripes"/);
    assert.deepEqual(more, []);
  });
  it("are found on the same card, even if the same words come earlier on another one", () => {
    const { items, found } = board([[OLD, "Dot", "Gold stars"], [NEW, "Pip", "Gold stars"]]);
    assert.deepEqual([found, items[0].spot, items[1].spot?.y], [[], undefined, 160]);
  });
  it("may stand on several, if the script names the field, or if these are single values", () => {
    const crossed = [[NEW, "Pip", "Pink stripes"], [OLD, "Dot", "Gold stars"]];
    assert.deepEqual(board(crossed, "- check #c0-1 | Name\n- check #c1-2 | Pattern\n").found, []);
    assert.deepEqual(board([["Name", "Pip"], ["Pattern", "Gold stars"]]).found, [], "a list with a value in each line");
    assert.deepEqual(board(crossed, PINNED, false).found, [], "a picture from before cards were known");
  });
  it("are doubted where nobody can tell which card is meant", () => {
    const { found } = board([[OLD, "Pip", "Gold stars"], [NEW, "Pip", "Gold stars"]]);
    assert.equal(found.length, 1);
    assert.match(found[0], /^W "Pip" and "Gold stars" stand on 2 cards, and the first one is ticked Fix: name the fields of the one that is meant/);
  });
});

describe("the note in the picture", () => {
  const open = async (source: string) => {
    const { video, plan } = planned(source, HERE);
    const composer = await Composer.open(video, plan, 960, 540);
    /** The colour at a place, in the pixels of the full picture. */
    const color = (t: number, x: number, y: number) => {
      composer.draw(t);
      return [...composer.surface.getContext("2d").getImageData(Math.round(x / 2), Math.round(y / 2), 1, 1).data.slice(0, 3)];
    };
    return { video, composer, color, note: (t: number) => (composer.draw(t), composer.pen.drawn.filter(({ layer, kind }) => kind === "text" && layer.startsWith("line"))) };
  };
  it("stays where it is when the form goes away", drawing, async () => {
    const { video, composer, note } = await open(`${LIST}${FORM}${DONE}`);
    const places = [0.1, ...video.scenes.slice(1).flatMap(({ start }) => [start + 0.1, start + 0.3, start + 2])].map((t) => note(t).map(({ text, x, y }) => `${text} ${Math.round(x)},${Math.round(y)}`).join());
    assert.equal(new Set(places).size, 1, places.join("\n"));
    assert.match(places[0], /^Name .*Water every /);
    composer.close();
  });
  it("fills one line after the other, and ticks them off", drawing, async () => {
    const { video, composer, color, note } = await open(FORM + DONE);
    const [form, done] = video.scenes;
    const [name] = note(1);
    // inside the line, near its left end, where neither letters nor dots are
    const at = [name.x + 14, name.y + 56] as const;
    assert.deepEqual(color(0.5, ...at), [241, 233, 206]);
    assert.deepEqual(color(leaves(form.items[0]) + 1, ...at), [255, 255, 255]);
    assert.deepEqual(color(done.start + 1, ...at), [255, 255, 255]);
    const border = [name.x + 60, name.y + 23] as const;
    const green = ([r, g, b]: number[]) => Math.abs(r - 19) + Math.abs(g - 128) + Math.abs(b - 90) < 30;
    const near = (t: number) => Array.from({ length: 24 }, (_, i) => color(t, border[0], border[1] + i)).some(green);
    assert.deepEqual([near(done.start + 0.5), near(done.items[0].cue + 1.5)], [false, true]);
    composer.close();
  });
  it("is drawn again when the picture that it comes from changes", drawing, () => {
    const folder = temporary();
    mkdirSync(join(folder, "shots"));
    for (const name of ["filled", "done"]) for (const end of ["png", "json"]) copyFileSync(join(HERE, "../shots", `${name}.${end}`), join(folder, "shots", `${name}.${end}`));
    const keys = () => {
      const { video, plan } = planned(FORM + DONE, join(folder, "test.md"));
      return piecesOf(video, plan, new Log(join(folder, "test.md"))).map(({ own }) => own);
    };
    const before = keys();
    copyFileSync(join(HERE, "../shots/list.png"), join(folder, "shots/filled.png"));
    const after = keys();
    assert.deepEqual(before.map((key, i) => key === after[i]), [false, false]);
  });
});
