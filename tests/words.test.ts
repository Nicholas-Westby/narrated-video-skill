import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { isPhrase, parts, split } from "../dev/split.ts";
import { WordLists } from "../dev/words.ts";

const read = (text: string, escapes = true) => {
  const { words, phrases } = split(text, escapes);
  return { words: [...words].sort(), phrases: [...phrases].sort() };
};
const words = (text: string) => read(text).words;

describe("words", () => {
  it("are in lower case and joined by single hyphens", () => {
    assert.deepEqual(words("Zebra apple Apple"), ["apple", "zebra"]);
    assert.deepEqual(words("a one-time thing"), ["a", "one-time", "thing"]);
    assert.deepEqual(words("--dest -x a--b trailing-"), ["a", "b", "dest", "trailing", "x"]);
    assert.deepEqual(words("default_root src/ui/theme.rs"), ["default", "root", "rs", "src", "theme", "ui"]);
    assert.deepEqual(words("café naïve"), ["café", "naïve"]);
  });
  it("keep their digits, but plain numbers are none", () => {
    assert.deepEqual(words("player1 blake3 u64 x86_64"), ["blake3", "player1", "u64", "x86"]);
    assert.deepEqual(words("2024 0.1.62 2026-10-06"), []);
    assert.deepEqual(words("4b96 #1f2937 fbfd86e 0xEE6B5D"), ["0xee6b5d", "1f2937", "4b96", "fbfd86e"]);
    assert.deepEqual(words("127ca604-f3cd-4b96-b52e-71c8d06fabe3"), ["127ca604-f3cd-4b96-b52e-71c8d06fabe3"]);
  });
  it("keep the usual endings after an apostrophe", () => {
    assert.deepEqual(words("doesn't it’s 'static b'x'"), ["b", "doesn't", "it's", "static", "x"]);
  });
  it("have no letters of escapes, where there are escapes", () => {
    assert.deepEqual(words(String.raw`"a\nedition\tb \\target \u{2192} \u00e9 /\bword\w+/"`), ["a", "b", "edition", "target", "word"]);
    assert.deepEqual(read(String.raw`C:\Users\tester`, false).words, ["c", "tester", "users"]);
    assert.deepEqual(words("String.raw`C:\\Users\\tester` '\\nedition'"), ["c", "edition", "raw", "string", "tester", "users"]);
  });
});

describe("phrases", () => {
  it("mix cases, with a capital inside", () => {
    for (const phrase of ["ActivityKind", "macOS", "iOS", "aB3xQ9zK", "GardenPlanner-web"]) assert.ok(isPhrase(phrase), phrase);
    for (const word of ["Hello", "TLS", "4B96", "Vec2", "Content-Type", "one-time", "0xEE6B5D", "0xFF"]) assert.ok(!isPhrase(word), word);
  });
  it("are listed as written, and their parts as words", () => {
    assert.deepEqual(read("Hello, WorldPeeps, it's a day."), { words: ["a", "day", "hello", "it's", "peeps", "world"], phrases: ["WorldPeeps"] });
    assert.deepEqual(parts("ClientCertVerifier"), ["Client", "Cert", "Verifier"]);
    assert.deepEqual(parts("TLSConfig"), ["TLS", "Config"]);
    assert.deepEqual(parts("Color32Image"), ["Color32", "Image"]);
    assert.deepEqual(parts("macOS"), ["mac", "OS"]);
    assert.deepEqual(parts("GardenPlanner-web"), ["Garden", "Planner", "web"]);
  });
  it("that look random, such as keys, stay whole", () => {
    assert.deepEqual(read("aB3xQ9zK sk-proj-Xy7Qa9Lm aBxQzK iOS"), { words: [], phrases: ["aB3xQ9zK", "aBxQzK", "iOS", "sk-proj-Xy7Qa9Lm"] });
  });
  it("include the addresses of computers", () => {
    const { words, phrases } = read("Dial 192.168.1.20:47820, [fd00::5]:47820 or ::1. Not fc00::/7 or 127.0.0.1.", false);
    assert.deepEqual(phrases, ["127.0.0.1", "192.168.1.20", "::1", "fc00::", "fd00::5"]);
    assert.deepEqual(words, ["dial", "not", "or"]);
    assert.deepEqual(read("fe80::4721:9d4c:2f7a:b09c and 2001:db8:0:0:0:0:0:1").phrases, ["2001:db8:0:0:0:0:0:1", "fe80::4721:9d4c:2f7a:b09c"]);
  });
  it("include no versions, paths and times", () => {
    const text = "0.1.78 1.2.3.4.5 v1.2.3.4 300.1.1.1 1.2.3.4a vec2::new cafe::babe 12:30:45 std::fs ::";
    assert.deepEqual(read(text).phrases, []);
  });
});

describe("lists of a repository", () => {
  const folders: string[] = [];
  after(() => folders.forEach((folder) => rmSync(folder, { recursive: true, force: true })));

  /** A repository of its own in the temporary folder, away from whatever repository the tests run in. */
  function repository() {
    const folder = mkdtempSync(join(tmpdir(), "word-lists-"));
    folders.push(folder);
    const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")));
    const who = { GIT_AUTHOR_NAME: "Test", GIT_AUTHOR_EMAIL: "test@example.com", GIT_COMMITTER_NAME: "Test", GIT_COMMITTER_EMAIL: "test@example.com" };
    const git = (...args: string[]) => execFileSync("git", args, { cwd: folder, env: { ...env, ...who }, stdio: "pipe" }).toString();
    git("init", "-q", "-b", "main");
    git("config", "core.autocrlf", "false");
    const lists = new WordLists(folder);
    const put = (name: string, text: string) => {
      writeFileSync(join(folder, name), text);
      git("add", name);
    };
    const commit = (name: string, text: string) => {
      put(name, text);
      git("commit", "-q", "--no-verify", "-m", "x");
    };
    const changes = () => lists.read().lists["word-changes.txt"].split("\n").filter(Boolean);
    const push = () => {
      const remote = mkdtempSync(join(tmpdir(), "word-lists-remote-"));
      folders.push(remote);
      git("init", "-q", "--bare", remote);
      git("remote", "add", "origin", remote);
      git("push", "-q", "origin", "main");
    };
    return { folder, git, lists, put, commit, changes, push };
  }

  it("say that everything is new before the first commit, and read what is staged", () => {
    const { folder, lists, put } = repository();
    put("a.md", "CoolThings and coolthings");
    writeFileSync(join(folder, "a.md"), "not staged");
    assert.deepEqual(lists.read().lists, { "words.txt": "and\ncool\nthings\n", "word-changes.txt": "+and\n+cool\n+things\n", "phrases.txt": "CoolThings\n", "phrase-changes.txt": "+CoolThings\n" });
  });

  it("count every commit since the last push, also a word that came and went", () => {
    const { lists, put, commit, changes, push } = repository();
    commit("a.md", "apple");
    push();
    commit("a.md", "apple secret");
    commit("a.md", "apple pear");
    put("b.md", "fig");
    assert.deepEqual(changes(), ["+fig", "+pear", "+secret", "-secret"]);
    assert.equal(lists.read().pending, true);
  });

  it("know what a merge with conflicts brings", () => {
    const { git, put, commit, changes, push } = repository();
    commit("a.md", "apple");
    push();
    git("checkout", "-q", "-b", "side");
    commit("a.md", "plum");
    git("checkout", "-q", "main");
    commit("a.md", "pear");
    assert.throws(() => git("merge", "side"));
    put("a.md", "pear plum cherry");
    assert.deepEqual(changes(), ["-apple", "+cherry", "+pear", "+plum"]);
  });

  it("are stale only when a commit is on its way", () => {
    const { git, lists, put, commit, push } = repository();
    put("a.md", "apple");
    lists.refresh();
    git("commit", "-q", "--no-verify", "-m", "x");
    push();
    assert.deepEqual(lists.stale(), [], "the changes of the last push stay listed");
    put("a.md", "pear");
    assert.deepEqual(lists.stale(), ["words.txt", "word-changes.txt"]);
    lists.refresh();
    assert.deepEqual(lists.stale(), []);
    commit("a.md", "plum");
    assert.deepEqual(lists.stale(), ["words.txt", "word-changes.txt"], "a commit without the hook");
  });

  it("skip themselves, lock files and what is no text", () => {
    const { folder, git, lists, put } = repository();
    put("package-lock.json", "sha");
    put("words.txt", "old");
    writeFileSync(join(folder, "b.bin"), Buffer.from([0, 97, 98]));
    writeFileSync(join(folder, "c.bin"), Buffer.from([255, 97, 98]));
    git("add", ".");
    assert.equal(lists.read().lists["words.txt"], "");
  });
});
