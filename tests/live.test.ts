// Numbers that run at their true speed since the film began: 44 per second is 880 after twenty seconds.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { effectsOf } from "../narrated-video/scripts/lib/effects.ts";
import { understood } from "../narrated-video/scripts/lib/lint.ts";
import { pointedAt, readRate, timesFor, totalAt } from "../narrated-video/scripts/lib/rate.ts";
import { digitsAt } from "../narrated-video/scripts/lib/scenes/live.ts";
import { drawing, errors, planned, staged } from "./tools.ts";

const round = (x: number) => Number(x.toPrecision(4));

describe("a rate", () => {
  const read = (written: string, label = "of something") => {
    const { rate, label: left } = readRate(written, label) ?? {};
    return rate && [round(rate.per), rate.head, rate.tail, rate.places, left];
  };
  it("is read from the number, or from the words beside it", () => {
    assert.deepEqual(read("44 per second", "lightning flashes"), [44, "", "", 0, "lightning flashes"]);
    assert.deepEqual(read("44", "lightning flashes per second"), [44, "", "", 0, "lightning flashes"]);
    assert.deepEqual(read("29.8 km/s"), [29.8, "", " km", 0, "of something"]);
    assert.deepEqual(read("$5,600 a minute", "spent on pets"), [93.33, "$", "", 0, "spent on pets"]);
    assert.deepEqual(read("€90 per hour"), [0.025, "€", "", 2, "of something"]);
    assert.deepEqual(read("1.4 m/s"), [1.4, "", " m", 1, "of something"]);
    assert.deepEqual(read("every 7 minutes", "a train leaves"), [0.002381, "", "", 0, "a train leaves"]);
    assert.deepEqual(read("twice a day", "the tide comes in"), [round(2 / 86400), "", "", 0, "the tide comes in"]);
    assert.deepEqual(read("8 every 2 hours"), [round(8 / 7200), "", "", 0, "of something"]);
    assert.deepEqual(read("4.2 billion per day", "searches"), [round(4.2 / 86400), "", " billion", 2, "searches"]);
  });
  it("is none without a time", () => {
    for (const [written, label] of [["82%", "of viewers"], ["3 minutes ago", "it began"], ["5 km", "in a day's walk"], ["200", "seconds old"]] as const) assert.equal(read(written, label), undefined, `${written} | ${label}`);
  });
  it("comes to a total that is written as the rate is", () => {
    const at = (written: string, t: number) => totalAt(readRate(written, "x")!.rate, t);
    assert.deepEqual([at("44 per second", 20), at("29.8 km per second", 29.5), at("$5,600 a minute", 60), at("€90 per hour", 10), at("1.4 m/s", 10), at("44 per second", 0)], ["880", "879 km", "$5,600", "€0.25", "14.0 m", "0"]);
  });
});

describe("a running number", () => {
  it("shows the right digits in every frame, whatever its speed", () => {
    for (const written of ["0.7 per second", "2 per second", "29.8 km per second", "44 per second", "230 km per second", "€90 per hour", "1.4 m/s", "$5,600 a minute"]) {
      const { rate } = readRate(written, "x")!;
      for (let frame = 0; frame < 1800; frame++) {
        const t = frame / 30;
        for (const { k, digit, way, there } of digitsAt(rate, t, 60)) {
          const right = Math.floor((rate.per * t) / 10 ** k + 1e-6);
          assert.ok(way < 0.5 + 1e-6 ? digit === right || (way > 0.499 && digit === right - 1) : digit === right - 1, `${written} at ${t}: ${digit} (${way}) in place ${k}, not ${right}`);
          assert.ok(there === 1 || (k > 0 && right <= 1), `${written} at ${t}: a digit of the number is missing`);
          if (k > 0 && right > 1) assert.equal(there, 1);
        }
      }
    }
  });
});

const FILM = `## words: Look

What is that number up there?

## stat: Every second
live: early
- ⚡ 44 per second | lightning flashes, all over the world
- 5 | continents

Lightning flashes, forty-four of them in every second.

## list: Where
- Congo
- Venezuela

Most of them in the Congo, and in Venezuela.
`.replace("- 5 | continents\n", "");

describe("live: early", () => {
  it("runs in the corner from the first second, is explained, and runs on", drawing, async () => {
    const { scenes, composer, codes } = await staged(FILM);
    const [, { items: [item] }] = scenes;
    const seen = (t: number) => {
      composer.draw(t);
      const corner = composer.pen.drawn.filter(({ layer, alpha }) => layer === "corner" && alpha > 0.5);
      return { corner: corner.filter(({ kind }) => kind === "text").sort((a, b) => a.x - b.x).map(({ text }) => text).join(""), large: composer.pen.drawn.filter(({ kind, layer, size }) => kind === "text" && layer === "item 1" && size > 100).map(({ text }) => text) };
    };
    assert.deepEqual(seen(1.0), { corner: "44", large: [] });
    assert.deepEqual(seen(item.cue - 0.2).large, []);
    const after = item.cue + 1.2;
    assert.deepEqual(seen(after), { corner: "", large: [String(Math.floor(44 * after + 1e-6))] });
    const late = scenes[2].start + 1;
    assert.equal(Number(seen(late).corner.replace(",", "")), Math.floor(44 * Math.floor(late * 10 + 1e-6) / 10 + 1e-6));
    assert.deepEqual(codes.filter((code) => !/^(?:len|pace|short|hook)$/.test(code)), []);
  });
  it("makes room for the sign of a metaphor", () => {
    const { video } = planned(FILM.replace("## list: Where\n", "## list: Where\nworld: real\n"));
    assert.deepEqual(video.scenes.map(({ runs }) => !!runs), [true, true, false]);
    assert.equal(video.scenes[1].sub, "Since this film began");
  });
  it("answers when the voice points at it", () => {
    const words = (text: string) => {
      const { video, plan } = planned(FILM.replace("What is that number up there?", text));
      return pointedAt(video.scenes[0], plan.words).map((t) => plan.words.findLast(({ s }) => s <= t + 0.2)!.w);
    };
    assert.deepEqual(words("What is that number up there?"), ["there?"]);
    assert.deepEqual(words("Do you see that number? It grows."), ["number?"]);
    assert.deepEqual(words("Keep an eye on the corner."), ["corner."]);
    assert.deepEqual(words("There are many of them in this world."), []);
  });
});

describe("live: on", () => {
  const film = (body: string, said: string, opts = "live: on") => planned(`## stat: Now\n${opts}\n${body}\n\n${said}\n`);
  it("runs only where it is asked for", () => {
    const rates = (opts: string) => film("- 44 per second | lightning flashes", "Lightning flashes.", opts).video.scenes[0].items.map(({ rate }) => rate?.per);
    assert.deepEqual([rates("live: on"), rates("live: early"), rates("live: off"), rates("source: NASA")], [[44], [44], [undefined], [undefined]]);
  });
  it("says what is missing", () => {
    const wrong = (item: string) => errors(`## stat: Now\nlive: on\n${item}\n\nWords.\n`).join("\n");
    assert.match(wrong("- 82% | of viewers"), /does not say how long that takes, and live: counts it.*44 per second/);
    assert.match(wrong("- 44 per second"), /no number, or no words after \||nobody learns what happens/);
    assert.equal(wrong("- every 7 minutes | a train leaves"), "");
  });
  it("hears when the voice says a wrong number, and only then", () => {
    const sum = (said: string) => film("- 44 per second | lightning flashes", said).problems.filter(({ code }) => code === "sum").map(({ message }) => message);
    const wait = "Lightning flashes all the time, everywhere on this planet, over the land and over the sea, by day and by night, while you are watching this. ";
    assert.deepEqual(sum(`${wait}That is forty-four flashes a second.`), []);
    const { plan } = film("- 44 per second | lightning flashes", `${wait}By now, that is nine flashes.`);
    const now = Math.round((44 * plan.words.find(({ w }) => w === "nine")!.s) / 10) * 10;
    assert.deepEqual(sum(`${wait}By now, that is ${now} flashes.`), []);
    assert.match(sum(`${wait}By now, that is nine thousand flashes.`)[0], /the voice says "nine thousand flashes" at .*, but it is at \d+ by then/);
    assert.deepEqual(sum(`${wait}There are nine countries.`), []);
  });
  it("tells the author how far it is, and warns when it hardly moves", () => {
    const { video, plan, codes } = film("- 44 per second | lightning flashes", "Lightning flashes all the time, everywhere on this planet.");
    assert.match(understood(video.scenes[0], plan.words), /^runs: lightning flashes: \d+ at 0:0\d\.\d, \d+ at 0:0\d\.\d$/);
    assert.ok(!codes.includes("still"));
    assert.ok(film("- 3 per hour | trains", "Trains leave here, and they are on time.").codes.includes("still"));
  });
  it("is heard, if it does not happen too often", () => {
    const times = (rate: string) => effectsOf(planned(`---\nsounds: on\n---\n## stat: Now\nlive: on\n- ${rate} | trains leave\n\nTrains leave all the time, everywhere on this planet.\n`).video).filter(({ name, db }) => name === "plip" && db).map(({ t }) => t);
    const twice = times("2 per second");
    assert.ok(twice.length >= 3 && twice.every((t) => Math.abs(t * 2 - Math.round(t * 2)) < 1e-9), String(twice));
    assert.deepEqual([times("44 per second"), times("1.5 km per second")], [[], []]);
  });
});

describe("a way on the map", () => {
  const MAP = `## stat: Your chair
live: early
- 🪑 29.8 km per second | around the Sun

Your chair.

## atlas: By now
- Berlin 52.52,13.405
- Paris 48.8566,2.3522
- Berlin -> Paris: 🪑 90 km

{Berlin}{Paris}{Berlin -> Paris} From Berlin to Paris, on this map, in no time at all, as you can see here.
`;
  it("is gone at the speed of what runs in the corner", drawing, async () => {
    const { scenes, composer, plan } = await staged(MAP);
    const [, map] = scenes;
    const [takes] = timesFor(map, "🪑 90 km");
    assert.equal(round(takes), round(90 / 29.8));
    assert.deepEqual([timesFor(map, "90 minutes"), timesFor({ ...map, runs: undefined }, "90 km")], [[], []]);
    const chair = (t: number) => {
      composer.draw(t);
      return composer.pen.drawn.find(({ kind, text, layer }) => kind === "icon" && text === "🪑" && layer === "scenery");
    };
    assert.match(understood(map, plan.words), /^corner: \d+ km at .*, it comes to 90 km at 0:03\.0$/);
    if (map.start + 0.6 < takes) assert.ok(chair(takes - 0.1));
    assert.equal(chair(takes + 0.2), undefined);
  });
});
