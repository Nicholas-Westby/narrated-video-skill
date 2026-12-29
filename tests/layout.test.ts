// Where things stand in a picture: diagrams, the labels on their arrows, and code with its notes.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Composer } from "../narrated-video/scripts/lib/compose.ts";
import type { Drawn } from "../narrated-video/scripts/lib/pen.ts";
import { LOOKS } from "../narrated-video/scripts/lib/styles.ts";
import type { Rect } from "../narrated-video/scripts/lib/types.ts";
import { commands, drawing, planned } from "./tools.ts";

/** Everything that is in the picture at the end of each scene. */
async function pictures(source: string, width = 320, height = 180): Promise<Drawn[][]> {
  const { video, plan } = planned(source);
  const composer = await Composer.open(video, plan, width, height);
  return video.scenes.map((scene) => {
    composer.draw(scene.end - 0.7);
    return composer.pen.drawn.map((d) => ({ ...d }));
  });
}
/** The room that things take together. */
function around(things: Drawn[]): Rect {
  const [x, y] = [Math.min(...things.map((d) => d.x)), Math.min(...things.map((d) => d.y))];
  return { x, y, w: Math.max(...things.map((d) => d.x + d.w)) - x, h: Math.max(...things.map((d) => d.y + d.h)) - y };
}
/** Where a text is, which may be broken into two lines. */
function text(seen: Drawn[], words: string): Rect {
  const texts = seen.filter((d) => d.kind === "text");
  const first = texts.findIndex((d, i) => d.text.trim() === words || `${d.text.trim()} ${texts[i + 1]?.text.trim()}` === words);
  if (first < 0) assert.fail(`no "${words}" in ${texts.map((d) => d.text).join("|")}`);
  return around(texts.slice(first, first + (texts[first].text.trim() === words ? 1 : 2)));
}
const middle = (d: Rect) => [d.x + d.w / 2, d.y + d.h / 2];

describe("lines of text", drawing, () => {
  it("no word is left alone on the last line", async () => {
    const [seen] = await pictures("---\nsize: vertical\n---\n## list: What the plant does\n- 🪨 Sieve out the big things\n- 🦠 Feed the rest to bacteria\n\nSieves sieve out the big things. Then feed the rest to bacteria.\n", 180, 320);
    const lines = seen.filter((d) => d.kind === "text").map((d) => d.text.trim());
    assert.ok(lines.includes("the big things") && lines.includes("to bacteria"), lines.join("|"));
  });
});

describe("a hub", drawing, () => {
  const hub = (size: string, turn = false) => `---
size: ${size}
---
## flow: Around it
layout: hub
- 💻 Laptop
- 📱 Phone
- 🗄️ Server
- 🖨️ Printer
- 📷 Camera
- 🚪 Door
- Laptop -> Server: files
- Phone -> Server: photos
- Server -> Printer: pages
- ${turn ? "Camera -> Server" : "Server -> Camera"}: settings
- Server -> Door: open or closed

The laptop sends files. The phone sends photos. The printer gets pages. The camera has its settings. The door is told to be open or closed.
`;
  it("has what most arrows meet in its middle, what sends on the left and what receives on the right", async () => {
    const [seen] = await pictures(hub("1080p"));
    const at = (words: string) => Math.round(middle(text(seen, words))[0]);
    assert.equal(at("Server"), 960);
    assert.ok(at("Laptop") === at("Phone") && at("Laptop") < 400);
    assert.ok(at("Printer") === at("Door") && at("Camera") > 1500);
  });
  for (const size of ["1080p", "vertical", "square"]) it(`has labels that stay clear of boxes and of the other arrows (${size})`, async () => {
    const source = hub(size);
    const { video } = planned(source);
    const [seen] = await pictures(source, ...((size === "1080p" ? [320, 180] : size === "vertical" ? [180, 320] : [240, 240]) as [number, number]));
    // a box is found by its icon and its name, which are both in the middle of it
    const box = (name: string) => {
      const [x, y] = middle(text(seen, name));
      return seen.filter((d) => d.kind === "box" && d.x < x && d.x + d.w > x && d.y < y && d.y + d.h > y).sort((a, b) => a.w * a.h - b.w * b.h)[0];
    };
    const lines = video.scenes[0].items.filter((x) => x.from).map((x) => ({ label: x.label, from: middle(box(x.from!.label)), to: middle(box(x.to!.label)) }));
    for (const { label } of lines) {
      const d = text(seen, label);
      const inside = (x: number, y: number) => x > d.x && x < d.x + d.w && y > d.y && y < d.y + d.h;
      for (const other of ["Laptop", "Phone", "Server", "Printer", "Camera", "Door"].map(box)) assert.ok(d.x >= other.x + other.w || d.x + d.w <= other.x || d.y >= other.y + other.h || d.y + d.h <= other.y, `"${label}" lies on a box`);
      for (const line of lines) for (let k = 0; k <= 1; k += 0.01) assert.ok(!inside(line.from[0] + (line.to[0] - line.from[0]) * k, line.from[1] + (line.to[1] - line.from[1]) * k), `"${label}" lies on the arrow "${line.label}"`);
    }
  });
});

it("an upright video keeps its words away from where phones put their buttons", drawing, async () => {
  const seen = await pictures(`---
voice: none
captions: off
size: vertical
metaphor: a shop
accent: "#0A7E8C"
---
## title: A longer title that takes two lines | And a subtitle

## stage: The shop on the corner
bg: shop
- 🙂 Sam at 25
- 🍞 Bread at 70

## map: Who is who
- 🙂 Sam = 💻 Browser
- 🍞 Bread = 📄 Page
limit: bread gets old

## list: What you get
- 🏊 A lane | for free
- 🧑‍🏫 The coaches | all four of them
- 🍲 Hot soup
- 🎁 A present

## stat: When
- 6 to 9 pm | Old Harbour Pool

## flow: The way
- 💻 Browser
- ⚡ Cache
- 📦 Shop
- Browser -> Cache: asks
- Cache -> Shop: asks

## timeline: The day
- 9:00 Doors open
- 10:00 First lane
- 12:00 Soup

## compare: Two ways
left: Before
right: After
- 40 min | 4 min
`, 180, 320);
  for (const [i, scene] of seen.entries()) {
    const words = scene.filter((d) => d.kind === "text");
    assert.ok(words.length, `scene ${i + 1} has words`);
    for (const d of words) assert.ok(d.y >= 1920 * 0.135 && d.y + d.h <= 1920 * 0.805, `scene ${i + 1}: "${d.text}" is at ${Math.round(d.y)} to ${Math.round(d.y + d.h)}`);
  }
});

describe("a bubble", drawing, () => {
  it("covers neither the title nor somebody else", async () => {
    const source = "---\nsize: vertical\n---\n## stage: Sunlight and air\nbg: garden\n- ☀️ Sun at 20,20\n- 🙂 Kid at 25\n- 👵 Ada at 75\n\nThis is the sun. {Sun: say \"I am a rainbow!\"} And it talks. {Kid: say \"Hm?\"} So does the kid. {Ada: say \"Not now, dear\"} And Ada.\n";
    const { video, plan } = planned(source);
    const composer = await Composer.open(video, plan, 180, 320);
    for (const { label, acts } of video.scenes[0].items) {
      composer.draw(acts[0].t + 0.6);
      const seen = composer.pen.drawn.map((d) => ({ ...d }));
      const bubble = around(seen.filter((d) => d.layer.startsWith("bubble")));
      const others = [around(seen.filter((d) => d.layer === "heading")), ...["☀️", "🙂", "👵"].flatMap((face) => seen.filter((d) => d.kind === "icon" && d.text === face))];
      for (const d of others) assert.ok(bubble.x >= d.x + d.w || bubble.x + bubble.w <= d.x || bubble.y >= d.y + d.h || bubble.y + bubble.h <= d.y, `what ${label} says covers something`);
    }
  });
});

describe("a page", drawing, () => {
  const wait = "Here is something that takes a while to say before the first of them is named.";
  const kinds: Record<string, string> = {
    list: `- 🍎 Apples\n- 🍐 Pears\n\n${wait} Apples. And pears.`,
    steps: `- Apples\n- Pears\n\n${wait} Apples. And pears.`,
    recap: `- Apples\n- Pears\n\n${wait} Apples. And pears.`,
    flow: `- 🍎 Apples\n- 🍐 Pears\n- Apples -> Pears\n\n${wait} Apples. And pears.`,
    compare: `- Apples | Pears\n- Plums | Figs\n\n${wait} Apples or pears. Plums or figs.`,
    map: `- 🍎 Apples = 🍐 Pears\n- 🍇 Grapes = 🥝 Kiwis\n\n${wait} Apples are pears. Grapes are kiwis.`,
    stat: `- 5 | apples\n- 7 | pears\n\n${wait} 5 apples. And 7 pears.`,
    chart: `- Apples: 5\n- Pears: 7\n\n${wait} Apples, 5. Pears, 7.`,
    timeline: `- 9:00 Apples\n- 10:00 Pears\n\n${wait} Apples. And pears.`,
  };
  for (const size of ["1080p", "vertical"]) it(`shows from the start where its things will be (${size})`, async () => {
    const { video, plan } = planned(`---\nlook: daylight\nsize: ${size}\n---\n${Object.entries(kinds).map(([kind, body]) => `## ${kind}: Fruit\n${body}\n`).join("\n")}`);
    const [w, h] = [video.width / 5, video.height / 5];
    const composer = await Composer.open(video, plan, w, h);
    for (const scene of video.scenes) {
      const t = scene.start + 1.2;
      assert.ok(Math.min(...scene.items.map((item) => item.cue)) > t + 0.5, `${scene.kind}: nothing has been named yet`);
      composer.draw(t);
      // below the title and above the caption, everything that is not white: places that wait, or the stops on a rail
      const data = composer.surface.getContext("2d").getImageData(0, Math.round(h * 0.28), w, Math.round(h * 0.56)).data;
      let marks = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] < 755) marks++;
      assert.ok(marks > w * 0.3, `${scene.kind}: ${marks} points`);
      // and it does not say what the voice has not said, except where the names help to follow
      const words = composer.pen.drawn.filter((d) => d.kind === "text" && d.layer !== "caption" && d.alpha > 0.05).map((d) => d.text).filter((text) => /Pears|pears|Kiwis/.test(text));
      assert.equal(words.length > 0, scene.kind === "chart", `${scene.kind}: ${words}`);
    }
  });
  it("has one size for letters that stand beside each other, and only much longer ones are smaller", async () => {
    const sizes = async (rows: string) => new Set((await pictures(`## compare: Two\n${rows}\n\nOne, two, three.\n`))[0].filter((d) => /side/.test(d.layer) && d.kind === "text").map((d) => Math.round(d.size)));
    assert.equal((await sizes("- One | Two\n- A sentence that is a little longer | Three")).size, 1);
    assert.equal((await sizes(`- One | Two\n- ${"This one goes on and on. ".repeat(9)} | Three`)).size, 2);
  });
  it("sets a long title in lines of about the same length, none of which ends with a little word", async () => {
    const [seen] = await pictures("---\nsize: square\n---\n## title: What we learned from moving forty thousand customers to the new billing system in one weekend\n\nIt went well.\n", 240, 240);
    const lines = seen.filter((d) => d.layer === "title");
    assert.ok(lines.length > 3 && Math.min(...lines.map((d) => d.w)) > Math.max(...lines.map((d) => d.w)) * 0.55, lines.map((d) => d.text).join(" / "));
    const [short] = await pictures("---\nsize: square\n---\n## title: Everybody in the team gets an alert\n\nIt went well.\n", 240, 240);
    for (const { text } of short.filter((d) => d.layer === "title").slice(0, -1)) assert.doesNotMatch(text, / (in|the|an)$/);
  });
});

describe("a flow that is all there from the start", drawing, () => {
  it("lights up what the voice names, and nothing before", async () => {
    const { video, plan } = planned("---\nlook: pop\ncaptions: off\n---\n## flow: A letter\nshow: all\n- Writer\n- Mailbox\n- Friend\n- Writer -> Mailbox\n- Mailbox -> Friend\n\nThis is about how a letter gets to somebody who lives far away. The writer has a stamp. Then there is the mailbox at the corner. And the friend waits.\n");
    const composer = await Composer.open(video, plan, 960, 540);
    const [scene] = video.scenes;
    const wanted = [1, 3, 5].map((at) => parseInt(LOOKS.pop.hi.slice(at, at + 2), 16));
    /** Those with a line around them in the colour of what is important. */
    const lit = (t: number) => {
      composer.draw(t);
      const { drawn } = composer.pen;
      return scene.items.filter(({ label, from }) => label && !from).filter(({ label }) => {
        const card = drawn.find((d) => d.kind === "box" && d.layer === drawn.find(({ text }) => text === label)?.layer)!;
        const across = Array.from({ length: 24 }, (_, i) => [...composer.surface.data().slice((Math.round((card.y + card.h / 2) / 2) * 960 + Math.round(card.x / 2) - 12 + i) * 4)].slice(0, 3));
        return across.some((color) => color.reduce((sum, x, i) => sum + Math.abs(x - wanted[i]), 0) < 40);
      }).map(({ label }) => label);
    };
    const heard = scene.items.map(({ heard }) => heard);
    assert.deepEqual([lit(1.5), lit(heard[0] + 0.8), lit(heard[1] + 0.8), lit(heard[2] + 0.8)], [[], ["Writer"], ["Mailbox"], ["Friend"]]);
  });
});

describe("words on arrows", drawing, () => {
  const [row, loop] = ["", "layout: circle\n"].map((layout) => `## flow: The way\n${layout}- 💻 Browser\n- 🔎 Resolver\n- 🗂️ Name server\n- Browser -> Resolver: where is it?\n- Resolver -> Name server: who knows?\n- ${layout ? "Name server -> Browser" : "Resolver -> Browser"}: an address\n\nYour browser asks the resolver. The resolver asks a name server. Then the browser gets an address.\n`);
  for (const [name, source] of [["in a row", row], ["in a loop", loop]]) for (const [size, w, h] of [["1080p", 320, 180], ["square", 240, 240], ["vertical", 180, 320]] as const) it(`${name} stand beside the boxes, large enough to read (${size})`, async () => {
    const [seen] = await pictures(`---\nsize: ${size}\n---\n${source}`, w, h);
    const boxes = seen.filter((d) => d.kind === "box");
    for (const label of ["where is it?", "who knows?", "an address"]) {
      const d = text(seen, label);
      for (const box of boxes) assert.ok(d.x >= box.x + box.w || d.x + d.w <= box.x || d.y >= box.y + box.h || d.y + d.h <= box.y, `"${label}" lies on a box`);
      assert.ok(seen.find((x) => x.layer.startsWith("arrow") && label.startsWith(x.text.trim()))!.size >= 30, label);
    }
  });
});

describe("a comparison", drawing, () => {
  const rows = (more: string) => `---\nlook: pop\n---\n## compare: Which?\nleft: Blue\nright: Red\n${more}- 3 euros | 4 euros\n\nBlue is 3 euros.\n`;
  it("lights up the head of the better side, or of the right one", async () => {
    const { hi } = LOOKS.pop;
    for (const [more, lit] of [["win: left\n", 0], ["win: right\n", 1], ["", 1]] as const) {
      const { video, plan } = planned(rows(more));
      const composer = await Composer.open(video, plan, 192, 108);
      composer.draw(video.scenes[0].end - 0.3);
      const seen = [0, 1].map((side) => composer.pen.drawn.find((d) => d.layer === `head ${side + 1}`)!);
      // a point of the plate, left of its text
      const colours = seen.map((d) => [...composer.surface.data().slice((Math.round((d.y + d.h / 2) / 10) * 192 + Math.round(d.x / 10) - 8) * 4)].slice(0, 3));
      const wanted = [1, 3, 5].map((at) => parseInt(hi.slice(at, at + 2), 16));
      const far = colours.map((color) => color.reduce((sum, x, i) => sum + Math.abs(x - wanted[i]), 0));
      assert.ok(far[lit] < 30 && far[1 - lit] > 100, `${more || "nothing"}: ${far}`);
    }
  });
  it("leaves every row some room below its name, however many there are", async () => {
    const long = "A title that is so long that it needs three whole lines of a square picture, and then a few more words";
    const { video, plan } = planned(`---\nsize: square\n---\n## compare: ${long} | and a line below it that is not short either, so that little is left\nleft: Blue\nright: Red\n${Array.from({ length: 7 }, (_, i) => `- Name ${i} | 💾 three | four\n`).join("")}\nBlue is three.\n`);
    const composer = await Composer.open(video, plan, 270, 270);
    composer.draw(video.scenes[0].end - 0.3);
    const sizes = composer.pen.drawn.filter(({ layer }) => /^row \d side/.test(layer)).map(({ h }) => h);
    assert.ok(sizes.length >= 14 && Math.min(...sizes) > 4, `${sizes}`);
  });
});

describe("code", drawing, () => {
  const long = "const ceiling = Math.min(maxMs, baseMs * 2 ** (attempt - 1)) >= 0 && attempt !== 7;";
  const scenes = `## code: Short\n\`\`\`ts\nlet a = 1;\n\`\`\`\n- 1 | a small number\n\nThis is a small number.\n\n## code: Long\n\`\`\`ts\n${long}\nrun(ceiling);\n\`\`\`\n- 2 | the limit doubles\n\nAnd so the limit doubles.\n`;
  it("has its note beside it when the lines are short, and below it when that makes long lines larger", async () => {
    const [short, wide] = await pictures(scenes);
    const [a, b] = [short, wide].map((seen) => ({ code: around(seen.filter((d) => d.layer === "code")), note: around(seen.filter((d) => d.layer === "note 1")) }));
    assert.ok(a.note.x > a.code.x + a.code.w && a.note.y < a.code.y + a.code.h, "the note of the short line is beside it");
    assert.ok(b.note.y > b.code.y + b.code.h && b.code.w > 1500, "the note of the long line is below it");
    assert.ok(text(wide, "const").h > 28, `long lines are ${text(wide, "const").h} px high`);
  });
  it("shows the signs that one would type, not joined to others", async () => {
    const [, wide] = await pictures(scenes);
    assert.deepEqual(wide.filter((d) => d.layer === "code" && /[>=&!*]{2}/.test(d.text)), []);
  });
  it("is listed line by line, and lines without a note can be named", () => {
    const { nv } = commands({ "a.md": scenes, "b.md": "## code: Two\n```ts\nlet a = 1;\nlet b = 2;\n```\n- 1-2\n\nThat is it.\n" });
    assert.ok(nv("at", "a.md", "6").out.includes(`${long}@`));
    assert.match(nv("check", "b.md").out, /the voice says nothing about "line 1-2" Fix: .* put \{1-2\} into the narration/);
  });
});
