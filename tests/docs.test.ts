import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import { arrangements } from "../narrated-video/scripts/lib/arrange.ts";
import { characterOptions } from "../narrated-video/scripts/lib/characters.ts";
import { styles } from "../narrated-video/scripts/lib/finishes.ts";
import { help } from "../narrated-video/scripts/lib/help.ts";
import { KINDS } from "../narrated-video/scripts/lib/kinds.ts";
import { Pen } from "../narrated-video/scripts/lib/pen.ts";
import { objects, patterns } from "../narrated-video/scripts/lib/recipes.ts";
import { cast } from "../narrated-video/scripts/lib/roles.ts";
import { APPROACHES, BACKDROPS, LOOKS, TYPES } from "../narrated-video/scripts/lib/styles.ts";
import { subjectGroups } from "../narrated-video/scripts/lib/subjects.ts";
import { ROOT, SKILL, commands, drawing, errors, planned } from "./tools.ts";

const read = (path: string) => readFileSync(join(SKILL, path), "utf8");
const skill = read("SKILL.md");
const references = readdirSync(join(SKILL, "references"));
const documents = new Map([["SKILL.md", skill], ...references.map((name) => [name, read(`references/${name}`)] as [string, string])]);
const example = /```markdown\n([\s\S]*?)\n```\n/.exec(skill)![1];

describe("SKILL.md", () => {
  it("says what the skill is for within the limits of the format", () => {
    const [, head] = /^---\n([\s\S]*?)\n---\n/.exec(skill)!;
    const description = /description: >-\n((?: {2}.*\n?)+)/.exec(head)![1].replace(/\s+/g, " ").trim();
    assert.match(head, /^name: narrated-video$/m);
    assert.ok(description.length <= 1024, `${description.length} characters`);
  });
  it("stays short, because every session pays for it", () => {
    assert.ok(skill.split(/\s+/).length <= 1950, `${skill.split(/\s+/).length} words`);
  });
  it("has an example without a single problem", () => assert.deepEqual(planned(example).problems, []));
  it("has an example that also fits on the screen", drawing, () => assert.match(commands({ "x.md": example }).nv("check", "x.md").out, /^ok /));
  it("names everything there is to choose from", () => {
    for (const kind of Object.keys(KINDS)) assert.match(skill, new RegExp(`^(?:\\w+, )*${kind}(?:, \\w+)* \\| .* \\| `, "m"), kind);
    for (const type of Object.keys(TYPES)) assert.match(skill, new RegExp(`^${type} \\| ${TYPES[type].seconds.join("-")} \\| `, "m"), type);
    for (const name of [...Object.keys(APPROACHES), ...Object.keys(LOOKS)]) assert.ok(skill.includes(name), name);
  });
});

describe("the documents", () => {
  it("lead to each other", () => {
    const all = [...documents.values()].join("\n");
    for (const [name, text] of documents) for (const [, target] of text.matchAll(/`references\/([\w-]+\.md)`/g)) assert.ok(references.includes(target), `${name} names ${target}`);
    for (const name of references) assert.ok(all.includes(`references/${name}`), `nothing leads to ${name}`);
  });
  it("only use commands and options that exist", () => {
    const code = read("scripts/nv.ts");
    const names = new Set([...code.matchAll(/^ {2}(\w+): (?:async )?\(\) =>/gm)].map(([, name]) => name));
    const options = new Set([...code.matchAll(/"?([\w-]+)"?: \{ type: "(?:string|boolean)"/g)].map(([, name]) => `--${name}`));
    for (const [name, text] of documents) {
      for (const [, command] of text.matchAll(/(?:`|^)nv ([a-z]+)/gm)) assert.ok(names.has(command), `${name}: nv ${command}`);
      for (const [line] of text.matchAll(/(?:`|^)nv [^`\n]*/gm)) for (const [option] of line.matchAll(/--[a-z][\w-]*/g)) assert.ok(options.has(option), `${name}: ${line}`);
    }
  });
  it("say the same as the help", () => {
    for (const topic of ["", "settings", "marks", "voices", "sounds", "backdrops", "shot", "record", "lints", "looks", "dial", "views", "sources", "page", ...Object.keys(KINDS), ...Object.keys(LOOKS)]) {
      const text = help(topic);
      assert.ok(text.length > 20 && !/undefined|NaN|\[object/.test(text), `nv help ${topic}: ${text.slice(0, 200)}`);
    }
    for (const name of Object.keys(BACKDROPS)) assert.ok(help("backdrops").includes(name), name);
    // whatever the checks can warn of is explained
    const checks = readFileSync(join(SKILL, "scripts", "lib", "lint.ts"), "utf8");
    for (const [, code] of checks.matchAll(/problems\.warn\(\s*"([a-z-]+)"/g)) assert.match(help("lints"), new RegExp(`^ {2}${code} `, "m"), code);
    assert.ok(help("clips").endsWith(help("clip")), "a near miss is answered, not only corrected");
    assert.equal(commands({}).nv("help", "stage").out.trim(), help("stage").trim());
    assert.match(help("page"), /^ {2}nv page SCRIPT\.md .*transcript/);
    assert.match(help("build"), /^ {2}nv build .*\n.*--only/);
    assert.match(help("look"), /nv look FILE/);
    // any word leads to where it is explained
    assert.match(help("keep"), /^nv help shot\n {2}keep TARGET \| Name/);
    assert.match(help("check"), /^ {2}nv check SCRIPT[^]*nv help shot\n {2}check TARGET \| Name/);
    assert.match(help("claim"), /^nv help edit\n.*\{claim\}/);
    assert.match(help("show"), /^nv help list\n[^]*\n {2}show: build [^]*\nalso in: .*\bcompare\b/, "every kind that has the option");
    assert.match(help("outcomes"), /^nv help change\n[^]*outcomes: Friday/);
    assert.match(help("hold"), /^nv help settings\n.*hold: 2 {3}extra seconds/);
    assert.match(help("qwertz"), /^nothing about "qwertz"\n/);
  });
});

describe("the guide for drawings of one's own", drawing, () => {
  const guide = documents.get("custom.md")!;
  it("has an example that works as it stands", () => {
    const [script, code] = ["markdown", "ts"].map((kind) => new RegExp(`\`\`\`${kind}\n([\\s\\S]*?)\n\`\`\`\n`).exec(guide)![1]);
    assert.match(commands({ "x.md": script, "fall.ts": code.replace("file:///SKILL_DIR", pathToFileURL(SKILL).href) }).nv("check", "x.md").out, /^ok /);
  });
  it("names only what the pen can do, and all that is meant for it", () => {
    const can = Object.getOwnPropertyNames(Pen.prototype).filter((name) => typeof Object.getOwnPropertyDescriptor(Pen.prototype, name)!.value === "function");
    for (const [, name] of guide.matchAll(/\bpen\.(\w+)\(/g)) assert.ok(can.includes(name), `pen.${name}`);
    const inside = new Set(["constructor", "begin", "note", "framed", "wrap", "even", "balloon", "bubbleRect", "fit", "width", "words"]);
    for (const name of can) assert.ok(inside.has(name) || new RegExp(`\\b${name}\\(`).test(guide), `${name} is not in the guide`);
  });
});

describe("the guide for pictures of one's own", drawing, () => {
  const guide = documents.get("picture.md")!;
  it("has an example that works as it stands", () => {
    const [, script] = /````markdown\n([\s\S]*?)\n````\n/.exec(guide)!;
    assert.match(commands({ "x.md": script }).nv("check", "x.md").out, /^ok /);
  });
  it("films only in ways that there are", () => {
    // what stands in the second column, in a scene of a stage
    const [, table] = /what happens \| how it is seen\n---\|---\n([\s\S]*?)\n\n/.exec(guide)!;
    const ways = table.split("\n").flatMap((line) => [...line.split(" | ").slice(1).join(" | ").matchAll(/`([^`]+)`/g)].map(([, way]) => way));
    assert.ok(ways.length > 15);
    const first = "## stage: Before\nbg: sea\n- ⛵ boat at 30\n- 🙂 Sam at 60\n\nHere is the boat, and here is Sam.\n\n";
    for (const way of ways) {
      const scene = (options: string, mark = "") => `${first}## stage: One\nbg: kitchen\n${options}- 🙂 Sam at 40\n- ⛵ boat at 60\n\n${mark} Here is Sam, and here is the boat.\n`;
      const written = way.startsWith("## ") ? `${way.replace("\\|", "|")}\n\nHere we are.\n\n${scene("")}` : way.startsWith("{") ? scene("", way) : scene(`${way}\n`);
      assert.deepEqual(errors(written), [], way);
    }
  });
});

describe("the examples of the kinds", () => {
  for (const [kind, { example: lines }] of Object.entries(KINDS)) {
    // these need a file next to the script
    if (/^(shot|clip|photos|custom)$/.test(kind)) continue;
    it(kind, () => assert.deepEqual(errors(`${lines.startsWith("## ") ? "" : `## ${kind}: A title\n`}${lines}\n\nSomething is said here.\n`), []));
  }
});

it("the films about the skill and about the QR code say what is so", async () => {
  const lines = readFileSync(join(ROOT, "examples/skill/skill.md"), "utf8").split(/\r?\n/);
  for (const [start, said] of [["- 👩‍🍳 Cook", 15], ["- 🦖 Dinosaur", 17], ["{self} That is line forty-three", 43]] as const) assert.equal(lines.findIndex((line) => line.startsWith(start)) + 1, said, start);
  const { CODE, DOTS, SIZE, wrongBytes } = await import("../examples/qr/code.ts");
  const wrong = (covered: (r: number, c: number) => boolean) => wrongBytes((r, c) => (covered(r, c) ? 0 : CODE.dark[r][c])).length;
  const tape = (columns: number) => wrong((r, c) => r > 8 && r < 16 && c >= SIZE - columns);
  assert.equal(CODE.values.length, 44);
  assert.deepEqual([tape(14), tape(15)], [14, 17], "one more column is too many");
  assert.equal(wrong((r, c) => DOTS.some(([a, b]) => a === r && b === c)), 15, "fifteen squares, fifteen numbers");
  assert.equal(wrong((r, c) => (r > 1 && r < 5 && c > 1 && c < 5) || (r === 18 && c === 18)), 0, "the eyes hold no number");
  assert.equal(wrong((r, c) => r > 8 && r < 16 && c > 8 && c < 16), 9, "a picture in the middle");
});

it("the film about the library counts right", () => {
  const film = readFileSync(join(ROOT, "examples/cast/cast.md"), "utf8");
  const moods = characterOptions.face.filter((face) => face !== "none");
  const all: [string, string[]][] = [["Roles", [...cast.keys()]], ["Heads", characterOptions.head], ["Bodies", characterOptions.body], ["Moods", moods], ["Things", objects], ["Backdrops", patterns], ["Styles", styles], ["Arrangements", arrangements], ["Generated stills", Object.values(subjectGroups).flat()]];
  for (const [what, names] of all) {
    const [, count, some] = new RegExp(`^\\| ${what} \\| (\\d+) \\| (.+) \\|$`, "m").exec(film)!;
    assert.equal(+count, names.length, what);
    for (const name of some.split(", ")) assert.ok(names.includes(name), `${what}: ${name}`);
  }
  assert.ok(film.includes(`## photos: ${cast.size} roles`) && film.includes("There are two hundred and three roles") && cast.size === 203);
});

it("the example scripts have no problems", drawing, () => {
  const folder = join(ROOT, "examples");
  const scripts = (readdirSync(folder, { recursive: true }) as string[]).filter((name) => name.endsWith(".md") && !/README/i.test(name));
  for (const name of scripts) assert.ok(existsSync(join(folder, name)) && !errors(readFileSync(join(folder, name), "utf8")).filter((text) => !/no file|not found|does not exist/.test(text)).length, name);
});
