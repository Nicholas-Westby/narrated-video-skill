import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { illustrate } from "../narrated-video/scripts/lib/artwork.ts";
import { createSurface } from "../narrated-video/scripts/lib/canvas.ts";
import { Composer, lookOf } from "../narrated-video/scripts/lib/compose.ts";
import { EMOJI, PICTURES, hasIcon, iconOn, loadIcons, prepareIcon } from "../narrated-video/scripts/lib/icons.ts";
import { recipeOf } from "../narrated-video/scripts/lib/recipes.ts";
import { takeIcon } from "../narrated-video/scripts/lib/loose.ts";
import { standOf } from "../narrated-video/scripts/lib/scenes/title.ts";
import { CODE, LOOKS, MOODS } from "../narrated-video/scripts/lib/styles.ts";
import { commands, drawing, planned, temporary } from "./tools.ts";

/** How strongly two colours differ, as WCAG 2 measures it. */
function contrast(a: string, b: string): number {
  const light = (color: string) => {
    const [r, g, b] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [x, y] = [light(a), light(b)].sort((x, y) => y - x);
  return (x + 0.05) / (y + 0.05);
}

describe("text can be read", () => {
  for (const [name, plain] of Object.entries(LOOKS)) for (const [i, mood] of (MOODS[name] ?? [{}]).entries()) it(`in the look ${name}${i ? ` with its colours ${i + 1}` : ""}`, () => {
    const look = { ...plain, ...mood };
    const paper = [...look.bg, ...(look.cycle ?? []), look.card];
    const pairs: [string, string, string, number][] = [
      ...paper.flatMap((color): [string, string, string, number][] => [["ink", look.ink, color, 7], ["sub", look.sub, color, 4.5], ["hi", look.hi, color, 3], ["good", look.good, color, 3], ["bad", look.bad, color, 3]]),
      ["text on hi", look.hiInk, look.hi, 4.5],
      ...look.field.map((color): [string, string, string, number] => ["text on a field", look.fieldInk, color, 4.5]),
    ];
    const weak = pairs.filter(([, a, b, least]) => contrast(a, b) < least).map(([what, a, b, least]) => `${what} ${a} on ${b}: ${contrast(a, b).toFixed(2)}, needs ${least}`);
    assert.deepEqual(weak, []);
  });
  for (const accent of ["#0A7E8C", "#FFD400", "#D81B50", "#101010", "#F4F4F4", "#7A7A7A"]) it(`in every look with ${accent} as its own colour`, () => {
    for (const name of Object.keys(LOOKS)) {
      const look = lookOf(planned(`---\nlook: ${name}\naccent: "${accent}"\n---\n## title: A\n\nThis is it.\n`).video);
      assert.equal(look.hi, accent);
      assert.equal(look.field[0], accent);
      for (const ground of [...look.bg, ...(look.cycle ?? []), look.card]) assert.ok(contrast(look.mark, ground) >= 3, `${name}: ${look.mark} on ${ground} is ${contrast(look.mark, ground).toFixed(2)}`);
      for (const field of look.field) assert.ok(contrast(look.fieldInk, field) >= 4, `${name}: ${look.fieldInk} on ${field} is ${contrast(look.fieldInk, field).toFixed(2)}`);
    }
  });
  it("in code", () => {
    for (const [name, color] of Object.entries(CODE)) if (name !== "bg" && name !== "bar") assert.ok(contrast(color, CODE.bg) >= 4.5, `${name}: ${contrast(color, CODE.bg).toFixed(2)}`);
  });
});

describe("no two films are twins", () => {
  const film = (folder: string, scenes: string, head = "", name = "a") => {
    const dir = temporary(folder);
    writeFileSync(join(dir, "own.ts"), "export function draw() {}\n");
    return planned(`---\nlook: daylight\nvoice: none\n${head}---\n${scenes}\n`, join(dir, `${name}.md`));
  };
  const names = Array.from({ length: 12 }, (_, i) => `folder-${i}`);

  it("a colour that marks something does not look like right or wrong", () => {
    // OKLab, where equal distances look equally different
    const lab = (color: string) => {
      const [r, g, b] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      const [l, m, s] = [0.4122 * r + 0.5363 * g + 0.0514 * b, 0.2119 * r + 0.6807 * g + 0.1074 * b, 0.0883 * r + 0.2817 * g + 0.63 * b].map(Math.cbrt);
      return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
    };
    const far = (a: string, b: string) => Math.hypot(...lab(a).map((x, i) => x - lab(b)[i])) * 100;
    for (const [name, moods] of Object.entries(MOODS)) for (const { hi } of moods) if (hi) for (const verdict of ["good", "bad"] as const) assert.ok(far(hi, LOOKS[name][verdict]) >= 15, `${name}: ${hi} is only ${far(hi, LOOKS[name][verdict]).toFixed(1)} from "${verdict}"`);
  });
  it("the name of the folder decides on the colours, so films that lie together look like a series", () => {
    const colours = names.map((name) => lookOf(film(name, "## title: One").video).hi);
    assert.equal(new Set(colours).size, MOODS.daylight.length);
    assert.deepEqual(names.map((name) => lookOf(film(name.toUpperCase(), "## title: Two\n\n## list: More\n- A\n- B", "", "b").video).hi), colours);
  });
  it("a scene of one's own is drawn with the colours that the look is known for", () => {
    for (const name of names) assert.equal(lookOf(film(name, "## title: One\n\n## custom: Two\nmodule: own.ts").video).hi, LOOKS.daylight.hi);
  });
  for (const stand of ["disc", "panel", "large"]) it(`titles do not lie on their icon (${stand})`, drawing, async () => {
    const name = names.find((dir) => standOf({ dir }) === stand)!;
    for (const size of ["1080p", "vertical", "square", "1080x1350"]) {
      const { video, plan } = film(name, "## title: Where does all of the shower water go in the end? | One litre, and one long journey\nicon: 🚿\n\n## title: The river was only borrowing it\nicon: 🌊\n", `size: ${size}\n`);
      const composer = await Composer.open(video, plan, video.width / 6, video.height / 6);
      for (const scene of video.scenes) {
        composer.draw(scene.end - 0.5);
        const [icon, ...others] = composer.pen.drawn.filter(({ kind }) => kind === "icon");
        const texts = composer.pen.drawn.filter(({ kind, layer }) => kind === "text" && layer !== "caption");
        assert.ok(icon && !others.length && texts.length, size);
        for (const { x, y, w, h, text } of texts) assert.ok(x >= icon.x + icon.w || x + w <= icon.x || y >= icon.y + icon.h || y + h <= icon.y, `${size}: "${text}" at ${[x, y, w, h].map(Math.round)}, the icon at ${[icon.x, icon.y, icon.w, icon.h].map(Math.round)}`);
      }
    }
  });
});

describe("an icon", drawing, () => {
  const script = (icon: string) => `---\nvoice: none\n---\n## list: Three\n- ${icon} One\n- 🍎 Two\n`;

  it("is one of the many kinds of emoji, or a name", () => {
    for (const icon of ["🍎", "🇪🇬", "🏴󠁧󠁢󠁳󠁣󠁴󠁿", "1️⃣", "👉", "👉🏽", "👨‍👩‍👧", "👨‍👩‍👧‍👦", "👫", "🧑‍🤝‍🧑", "🏳️‍🌈", ":server:", ":1st-place-medal:"]) {
      assert.deepEqual(takeIcon(`${icon} Name`), [icon, "Name"]);
      assert.deepEqual(`x ${icon} y`.match(EMOJI), [icon]);
      assert.ok(hasIcon(icon), icon);
    }
    assert.deepEqual(takeIcon(":30: late"), ["", ":30: late"]);
    assert.deepEqual("at 9:30:15, © ↔ 1 # 🇪🇬 1️⃣".match(PICTURES), ["🇪🇬", "1️⃣"]);
  });
  it("that no set has is told, with the name that may have been meant", async () => {
    for (const [icon, told] of [[":databse:", "Fix: :database:"], ["🪾", "not among the pictures here"], ["🇪🇬", ""]]) {
      const { folder, nv, put } = commands({});
      put("a.md", script(icon));
      const { out } = nv("check", "a.md");
      assert.equal(/W icon a\.md:5/.test(out), told !== "", `${folder} ${icon}: ${out}`);
      assert.ok(out.includes(told), out);
    }
  });
});

describe("an icon with a name", drawing, () => {
  it("has the colour of its own film, also if several are made in one go", async () => {
    // what is seen most often of the icon, without the edges
    const colorOf = (look: keyof typeof LOOKS) => {
      const g = createSurface(160, 160).getContext("2d");
      g.drawImage(iconOn(LOOKS[look], ":server:", 160)!, 0, 0);
      const { data } = g.getImageData(0, 0, 160, 160);
      const seen = new Map<string, number>();
      for (let i = 0; i < data.length; i += 4) if (data[i + 3] === 255) {
        const color = `#${[...data.subarray(i, i + 3)].map((part) => part.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
        seen.set(color, (seen.get(color) ?? 0) + 1);
      }
      return [...seen].sort((a, b) => b[1] - a[1])[0][0];
    };
    for (const look of ["midnight", "daylight", "midnight"] as const) {
      await loadIcons([":server:"], LOOKS[look].hi);
      assert.equal(colorOf(look), LOOKS[look].hi.toUpperCase(), look);
    }
  });
});

describe("a dark icon", drawing, () => {
  it("gets a light rim on a dark card, and only there", async () => {
    await loadIcons(["🥷", "🍎", "🎵", "♠️"], "#FFFFFF");
    // how much white there is on a line across the head of the ninja
    const rim = (icon: string, look: { card: string; bg: string[] }) => {
      const g = createSurface(160, 160).getContext("2d");
      g.fillStyle = look.bg[0];
      g.fillRect(0, 0, 160, 160);
      g.drawImage(iconOn({ ...look, ink: "#FFFFFF" }, icon, 160)!, 0, 0);
      const { data } = g.getImageData(0, 0, 160, 160);
      return Array.from({ length: 160 }, (_, x) => x).filter((x) => Math.min(...data.subarray((40 * 160 + x) * 4, (40 * 160 + x) * 4 + 3)) > 235).length;
    };
    assert.ok(rim("🥷", LOOKS.midnight) >= 4, "the ninja has a rim at midnight");
    assert.equal(rim("🍎", LOOKS.midnight), 0, "an apple can be seen without one");
    // these stand out from its cards, but not from what is behind them
    for (const icon of ["🎵", "🥷", "♠️"]) assert.ok(rim(icon, LOOKS.storybook) >= 4, `${icon} has a rim in a storybook`);
    const plain = iconOn(LOOKS.daylight, "🥷", 160);
    assert.notEqual(iconOn(LOOKS.midnight, "🥷", 160), plain);
    assert.equal(iconOn(LOOKS.pop, "🥷", 160), plain);
  });
  it("gets one also if it is drawn from a few words: a fine one around people, and none around a photo", () => {
    const [thing, person, photo] = ["fedora", "spy", "film-spy"].map((name) => `:art/${name}:`);
    // how many pixels are neither of the picture nor empty, and how clear the clearest of them is
    const rim = (name: string, kind: "person" | "thing" | "photo", look: keyof typeof LOOKS) => {
      const picture = illustrate(recipeOf(kind === "photo" ? thing : name)!, 160, 160);
      const release = prepareIcon(name, () => picture, kind);
      const [before, after] = [picture, iconOn(LOOKS[look], name, 160)!].map((one) => {
        const g = createSurface(160, 160).getContext("2d");
        g.drawImage(one, 0, 0);
        return g.getImageData(0, 0, 160, 160).data;
      });
      release();
      const edge = Array.from({ length: 160 * 160 }, (_, i) => i * 4 + 3).filter((i) => before[i] === 0 && after[i] > 0);
      return { count: edge.length, most: Math.max(0, ...edge.map((i) => after[i])) };
    };
    const [hat, spy] = [rim(thing, "thing", "midnight"), rim(person, "person", "midnight")];
    assert.ok(hat.count > 200 && hat.most === 255, JSON.stringify(hat));
    assert.ok(spy.count > 200 && spy.most < 200, JSON.stringify(spy));
    assert.equal(rim(photo, "photo", "midnight").count, 0);
    assert.equal(rim(thing, "thing", "daylight").count, 0);
  });
});

describe("nothing jumps", drawing, () => {
  const story = (look: string) => planned(`---
look: ${look}
voice: none
---

## title: Where does it go? | A short trip
icon: 🚿

You turn off the shower, and the water is gone. But where does it go?

## flow: The way
- 🚿 Shower
- 🏭 Plant
- Shower -> Plant: a pipe

From the shower it runs to the plant, through a pipe.

## stage: At the plant
bg: factory
- 🙂 Sam at 25
- 🦠 Bug at 70

Sam looks after the plant. {Bug: hop} The bugs eat the dirt.

## stage: Later
bg: night
- 🙂 Sam at 60
- 💧 Water at 30

Sam goes home. The water is clean.

## stat: In numbers
- 24 h | from tap to river

That takes 24 hours.
`);
  for (const look of Object.keys(LOOKS)) it(`from scene to scene in the look ${look}`, async () => {
    const { video, plan } = story(look);
    const composer = await Composer.open(video, plan, 320, 180);
    const steps: { at: number; change: number }[] = [];
    for (const scene of video.scenes.slice(1)) {
      let before: Uint8ClampedArray | undefined;
      for (let t = scene.start - 0.6; t < scene.start + 1.2; t += 1 / 30) {
        composer.draw(t);
        const now = Uint8ClampedArray.from(composer.surface.data());
        if (before) steps.push({ at: t, change: now.reduce((sum, x, i) => sum + Math.abs(x - before![i]), 0) / (320 * 180 * 3) });
        before = now;
      }
    }
    const worst = steps.reduce((a, b) => (b.change > a.change ? b : a));
    assert.ok(worst.change < 25, `at ${worst.at.toFixed(2)} s the picture changes by ${worst.change.toFixed(1)} of 255 from one frame to the next`);
  });
});
