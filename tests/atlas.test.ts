import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type Vector, apart, between, country, countryCalled, disputed, fit, flagOf, flat, geoOf, landsOf, mainland, onSphere, onTheWay, partNames, partOfWorld, placeOf, takePoints } from "../narrated-video/scripts/lib/atlas.ts";
import { wantedView } from "../narrated-video/scripts/lib/scenes/atlas.ts";
import { Composer } from "../narrated-video/scripts/lib/compose.ts";
import { lintPicture, moments } from "../narrated-video/scripts/lib/lint.ts";
import { Problems } from "../narrated-video/scripts/lib/problems.ts";
import { drawing, planned } from "./tools.ts";

const script = (source: string, more = "") => `---\ntitle: A map\ntype: overview\nvoice: none\n${more}---\n${source}`;
const codes = (source: string) => planned(source).codes;
/** What the checks find in the pictures. */
async function pictured(source: string) {
  const { video, plan } = planned(source);
  const composer = await Composer.open(video, plan, Math.round(video.width / 3), Math.round(video.height / 3));
  const problems = new Problems();
  lintPicture(composer, problems);
  return problems.list.map(({ code, message }) => `${code}: ${message}`);
}

const km = (radians: number) => radians * 6371;

describe("the map", drawing, () => {
  it("knows countries by name, by what people call them, by letters and by flag", () => {
    for (const [name, code] of [["Egypt", "EG"], ["USA", "US"], ["United States of America", "US"], ["America", "US"], ["UK", "GB"], ["Great Britain", "GB"], ["Czech Republic", "CZ"], ["Czechia", "CZ"], ["Ivory Coast", "CI"], ["Côte d'Ivoire", "CI"], ["Türkiye", "TR"], ["Turkey", "TR"], ["DR Congo", "CD"], ["Congo-Brazzaville", "CG"], ["South Korea", "KR"], ["North Korea", "KP"], ["the Netherlands", "NL"], ["Bosnia and Herzegovina", "BA"], ["Bosnia & Herzegovina", "BA"], ["Western Sahara", "EH"], ["Vatican", "VA"], ["Palestine", "PS"], ["Kosovo", "XK"], ["North Macedonia", "MK"], ["Myanmar", "MM"], ["Burma", "MM"], ["DE", "DE"], ["🇯🇵", "JP"], ["🇬🇧", "GB"], ["South Sudan", "SS"], ["Eswatini", "SZ"], ["Hong Kong", "HK"]] as const) assert.equal(countryCalled(name)?.code, code, name);
    for (const name of ["Lisbon", "Atlantis", "", "Europe", "me", "no"]) assert.equal(countryCalled(name), undefined, name);
    assert.equal(flagOf("EG"), "🇪🇬");
  });

  it("has every country of the coarse map in the fine one, and all have land", () => {
    for (const detail of ["50m", "10m"] as const) for (const { name, shapes } of landsOf(detail).countries) assert.ok(shapes.length && shapes[0].rings[0].length >= 9, `${name} in ${detail}`);
    assert.ok(landsOf("50m").countries.filter(({ code }) => code).length > 230);
    // areas within a few percent of the real ones: 1,010,000 and 357,000 square kilometres
    for (const [name, real] of [["Egypt", 1_002_000], ["Germany", 357_000], ["Australia", 7_690_000]] as const) {
      const all = country(name, "50m").shapes.reduce((sum, { area }) => sum + area, 0) * 6371 ** 2;
      assert.ok(Math.abs(all / real - 1) < 0.04, `${name}: ${Math.round(all)}`);
    }
  });

  it("goes by the land that people think of, not by territories far away", () => {
    const reach = (name: string) => {
      const points = mainland(country(name, "50m")).flatMap(({ rings }) => Array.from({ length: rings[0].length / 3 }, (_, i): Vector => [rings[0][i * 3], rings[0][i * 3 + 1], rings[0][i * 3 + 2]]));
      return km(fit(points, { w: 1000, h: 1000 }, 100).reach);
    };
    assert.ok(reach("France") < 800, "without Guiana");
    assert.ok(reach("Norway") < 1000, "without Svalbard");
    assert.ok(reach("United States of America") < 2700, "without Hawaii and Alaska");
    assert.ok(reach("United Kingdom") > 450 && reach("United Kingdom") < 800, "with Northern Ireland and Scotland");
    assert.ok(mainland(country("New Zealand", "50m")).length >= 2);
    assert.ok(mainland(country("Malaysia", "50m")).length >= 2);
    assert.ok(reach("Russia") > 2500 && reach("Russia") < 4500, "across the date line");
  });

  it("lays the ball flat with the right distances around the middle", () => {
    const middle = onSphere([48, 11]);
    const at = flat({ mid: middle, k: 6371, ball: 0 });
    for (const [lat, lon] of [[52.52, 13.4], [41.9, 12.5], [38.72, -9.14], [60, 25]] as const) {
      const [x, y] = at(...onSphere([lat, lon]));
      assert.ok(Math.abs(Math.hypot(x, y) / km(apart(middle, onSphere([lat, lon]))) - 1) < 0.03);
      assert.equal(y < 0, lat > 48, "north is up");
    }
    // a globe has nothing beyond its edge
    const ball = flat({ mid: middle, k: 100, ball: 1 });
    for (const [lat, lon] of [[-48, -169], [-30, 11], [0, 101], [0, 150]] as const) assert.ok(Math.hypot(...ball(...onSphere([lat, lon]))) <= 100.001);
    const back = placeOf(between(onSphere([0, 0]), onSphere([0, 90]), 0.5));
    assert.ok(Math.abs(back[1] - 45) < 1e-9);
  });

  it("travels so that what it goes to never leaves the picture", () => {
    const far = { mid: onSphere([25, 30]), k: 2000, ball: 0 };
    const near = { mid: onSphere([21.9, 33.7]), k: 60_000, ball: 0 };
    let last = Infinity;
    for (let p = 0; p <= 1; p += 0.05) {
      const [x, y] = flat(onTheWay(far, near, p, 1920))(...near.mid);
      assert.ok(Math.hypot(x, y) <= last + 1, `at ${p.toFixed(2)}`);
      last = Math.hypot(x, y);
    }
    // a long way is seen from further up
    const there = { mid: onSphere([35.7, 139.7]), k: 60_000, ball: 0 };
    assert.ok(onTheWay(near, there, 0.5, 1920).k < 20_000);
  });

  it("reads places in the ways people write them", () => {
    for (const text of ["Lisbon 38.72,-9.14", "Lisbon 38.72, -9.14", "Lisbon: 38.72,-9.14", "Lisbon at 38.72,-9.14", "Lisbon (38.72, -9.14)", "Lisbon 38.72N 9.14W", "Lisbon 38.72° N, 9.14° W", "Lisbon 9.14W 38.72N", "Lisbon 38°43.2'N 9°8.4'W"]) {
      const [name, [[lat, lon]]] = takePoints(text) as [string, [number, number][]];
      assert.equal(name, "Lisbon", text);
      assert.ok(Math.abs(lat - 38.72) < 1e-6 && Math.abs(lon + 9.14) < 1e-6, `${text}: ${lat},${lon}`);
    }
    assert.deepEqual(takePoints("Bus 42 10,20"), ["Bus 42", [[10, 20]]]);
    for (const text of ["Berlin", "Berlin 1989", "Route 66", "Apollo 11, the landing", "Section 4 South"]) assert.deepEqual(takePoints(text), [text, []]);
    assert.equal(takePoints("Bir Tawil: 22,33.17 22,34.09 21.75,33.85 21.75,33.4")[1].length, 4);
  });

  it("tells countries, groups, areas, lines and places apart", () => {
    const kind = (text: string) => {
      const found = geoOf(text);
      return "wrong" in found ? found.wrong : [found.geo.kind, found.label, found.geo.names?.length ?? found.geo.points?.length];
    };
    assert.deepEqual(kind("Egypt"), ["country", "Egypt", 1]);
    assert.deepEqual(kind("In the euro: Germany, France and Spain"), ["group", "In the euro", 3]);
    assert.deepEqual(kind("Neighbours: Bosnia and Herzegovina, Serbia"), ["group", "Neighbours", 2]);
    assert.deepEqual(kind("area Bir Tawil: 22,33.17 22,34.09 21.75,33.85"), ["area", "Bir Tawil", 3]);
    assert.deepEqual(kind("Square: 1,1 1,2 2,2 1,1"), ["area", "Square", 4]);
    assert.deepEqual(kind("line Nile: 15.6,32.5 24.1,32.9 30.1,31.2"), ["line", "Nile", 3]);
    assert.deepEqual(kind("River Nile 15.6,32.5 24.1,32.9 30.1,31.2"), ["line", "River Nile", 3]);
    assert.deepEqual(kind("Lisbon 38.72,-9.14"), ["place", "Lisbon", 1]);
    assert.match(String(kind("Nile: 15.6,32.5 24.1,32.9 30.1,31.2")), /an area or a line/);
    assert.match(String(kind("Lisbon -109.14,38.72")), /nowhere on earth/);
    assert.match(String(kind("Lisbon")), /no country/);
    assert.match(String(kind("Euro: Germany, Franconia")), /"Franconia" is no country/);
    const egypt = geoOf("Egypt: wants Hala'ib");
    assert.ok(!("wrong" in egypt) && egypt.detail === "wants Hala'ib");
  });

  it("says whose borders are drawn, until the picture says so itself", () => {
    assert.match(disputed(["UA"]).join(), /Crimea/);
    assert.deepEqual(disputed(["FR", "DE"]), []);
    const map = (more: string) => codes(script(`## atlas: Here\n${more}- Ukraine\n\nThis is Ukraine, seen from above.`));
    assert.ok(map("").includes("borders"));
    assert.ok(!map("source: Natural Earth, borders as controlled\n").includes("borders"));
  });
});

const TRIP = script(`## atlas: From Egypt to Sudan
- Egypt
- Sudan | the south
- Aswan 24.09,32.9
- Aswan -> Sudan: 🚢 2 days
- area Bir Tawil: 22,33.17 22,34.09 21.75,33.85 21.75,33.4

This is Egypt. Here is Aswan. A ship from Aswan to Sudan takes two days. {zoom Bir Tawil} And this is Bir Tawil. {pause 1} {zoom Europe} Europe is far away. {zoom out} That was all.`);

describe("a scene with a map", drawing, () => {
  it("knows by its name what was on a map before", () => {
    const { video, problems } = planned("## atlas: One\n- Sudan\n- area Bir Tawil: 22.0,33.17 22.0,34.09 21.75,33.85 21.75,33.4\n- Aswan 24.09,32.9\n\nHere is Sudan, here is Bir Tawil, and here is Aswan.\n\n## atlas: Two\nview: Aswan, Bir Tawil\n- Bir Tawil\n\nThis is Bir Tawil again.\n");
    assert.deepEqual(problems.filter(({ level }) => level === "error"), []);
    assert.deepEqual(video.scenes[1].items.map(({ label, geo }) => [label, geo!.kind, geo!.points!.length]), [["Bir Tawil", "area", 4]]);
  });
  it("begins a route at a point of a country, or makes a place of it", () => {
    const { video, problems } = planned("## atlas: Across\n- Spain\n- Spain 37.2,-6.9 -> Bahamas 24,-74.5: ⛵ 1492\n\nColumbus sailed from Spain in fourteen ninety-two, and got to the Bahamas.\n");
    assert.deepEqual(problems.filter(({ level }) => level === "error" || level === "warn").map(({ message }) => message), []);
    const [route] = video.scenes[0].items.filter(({ from }) => from);
    assert.deepEqual([route.from!.label, route.to!.label, route.ends], ["Spain", "Bahamas", [[37.2, -6.9], undefined]]);
    assert.equal(video.scenes[0].items.filter(({ label }) => label === "Spain").length, 1);
  });
  it("reads items, arrows and views", () => {
    const { video, plan: { duration }, problems } = planned(TRIP);
    const [scene] = video.scenes;
    assert.deepEqual(problems.filter(({ code }) => !/^(borders|hook|short|unsaid)$/.test(code)), []);
    assert.deepEqual(scene.items.map(({ geo, from }) => geo?.kind ?? (from ? "route" : "?")), ["country", "country", "place", "route", "area"]);
    assert.equal(scene.items[0].icon, "🇪🇬");
    assert.equal(scene.items[3].icon, "🚢");
    assert.equal(scene.items[3].label, "2 days");
    assert.deepEqual(scene.camera.map(({ item, view }) => item?.label ?? view ?? "all"), ["Bir Tawil", "Europe", "all"]);
    assert.ok(scene.items.every(({ cue }) => cue < duration));
    // the view needs time to get there, and is looked at when it has
    for (const { t } of scene.camera.slice(0, 1)) assert.ok(moments(scene).some((moment) => moment > t + 1.5 && moment < t + 3.2));
  });

  it("makes items of what only an arrow names", () => {
    const { video } = planned(script(`## atlas: Trade\n- Norway -> Iceland: fish\n- Bergen 60.39,5.32 -> Iceland\n\nNorway sells to Iceland, and so does Bergen.`));
    assert.deepEqual(video.scenes[0].items.filter(({ geo }) => geo).map(({ label, geo }) => [label, geo!.kind]), [["Norway", "country"], ["Iceland", "country"], ["Bergen", "place"]]);
  });

  it("complains about views and names that do not exist", () => {
    const { problems } = planned(script(`## atlas: Lost\nview: Narnia\n- Egypt\n- Gondor\n\nEgypt. {zoom Mordor} And more.`));
    assert.deepEqual(problems.filter(({ level }) => level === "error").map(({ code }) => code).sort(), ["item", "mark", "option"]);
    const { video } = planned(TRIP);
    for (const view of ["world", "globe", "globe Africa", "Egypt, Sudan", "Europe", "22,33.5 600 km", "Bir Tawil", ...partNames()]) assert.notEqual(typeof wantedView(video.scenes[0], view), "string", view);
    assert.equal(partOfWorld("Europe")?.length, 24);
  });

  it("draws in every look and format, and no name lies on another", async () => {
    for (const [look, size] of [["daylight", "1080p"], ["pop", "vertical"], ["print", "1080p"], ["scope", "square"], ["brass", "1080p"]] as const) {
      assert.deepEqual(await pictured(TRIP.replace("---\n", `---\nlook: ${look}\nsize: ${size}\n`)), [], `${look} ${size}`);
    }
    const whole = script("## atlas: Everywhere\nview: world\n- Far: Russia, New Zealand, Fiji, USA\n- 🇧🇷\n\nThese are far. And this is Brazil.\n\n## atlas: From above\nview: globe Africa\n- Kenya\n\nKenya, from above. {zoom Kenya} And from close up.");
    assert.deepEqual(await pictured(whole), []);
  });
});
