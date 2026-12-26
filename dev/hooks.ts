// Turns the pre-commit hook on in this clone. `npm install` runs it; by hand: node dev/hooks.ts
// The hook itself is not in the repository: git wants a shell script there, and it has to name the Node of this computer,
// which need not be on the PATH.
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const MINE = "# Written by dev/hooks.ts";
const git = (...args: string[]) => {
  const { status, stdout } = spawnSync("git", args, { cwd: root, encoding: "utf8", windowsHide: true });
  return status === 0 ? stdout.trim() : "";
};

const path = git("rev-parse", "--git-path", "hooks/pre-commit");
const top = git("rev-parse", "--show-toplevel");
if (!path || resolve(top) !== root) console.log("no hook: this folder is not a git repository of its own");
else if (git("config", "core.hooksPath")) console.log(`no hook: core.hooksPath is set to a folder that other repositories may use. Run there: node dev/pre-commit.ts`);
else {
  const hook = resolve(root, path);
  if (existsSync(hook) && !readFileSync(hook, "utf8").includes(MINE)) console.log(`no hook: there is already another one. Add to ${hook}: node dev/pre-commit.ts`);
  else {
    mkdirSync(dirname(hook), { recursive: true });
    writeFileSync(hook, `#!/bin/sh\n${MINE}. Run that again if Node has moved.\nexec "${process.execPath.replaceAll("\\", "/")}" dev/pre-commit.ts\n`);
    chmodSync(hook, 0o755);
    console.log("pre-commit hook on: TypeScript only, and the word lists stay up to date");
  }
}
