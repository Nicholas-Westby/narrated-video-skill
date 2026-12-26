import assert from "node:assert/strict";
import { resolve } from "node:path";
import { describe, it } from "node:test";
import { check, refused } from "../dev/ts-only.ts";

const why = (path: string, text = "") => refused([path], () => text, ["src"]);

describe("TypeScript only", () => {
  it("holds for this repository", () => {
    assert.deepEqual(check(resolve(import.meta.dirname, "..")), []);
  });
  it("lets TypeScript and data through", () => {
    for (const path of ["src/a.ts", "README.md", "a/style.css", "LICENSE", ".gitignore", "x/picture.png"]) assert.deepEqual(why(path), [], path);
  });
  it("refuses other languages, pages with scripts, and files that do not say what they are", () => {
    for (const path of ["src/a.js", "src/a.mjs", "a.py", "run.sh", "run.ps1", "a.html", "src/a.tsx", "tool", "Makefile"]) assert.equal(why(path).length, 1, path);
  });
  it("refuses programs in disguise and code that is not checked", () => {
    assert.equal(why("notes.txt", "#!/bin/sh\nrm x").length, 1);
    assert.equal(why("src/a.ts", "// @ts-nocheck\n").length, 1);
    assert.equal(why("elsewhere/a.ts").length, 1);
  });
  it("lets package.json start node and the compiler only", () => {
    const scripts = (command: string) => why("package.json", JSON.stringify({ scripts: { x: command } })).length;
    assert.equal(scripts("tsc && node --test tests/*.test.ts"), 0);
    assert.equal(scripts("python build.py"), 1);
    assert.equal(scripts("node -e 1"), 1);
  });
});
