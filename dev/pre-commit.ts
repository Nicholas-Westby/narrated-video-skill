// What happens before each commit: no other code than TypeScript, and fresh word lists. Turned on by hooks.ts.
import { resolve } from "node:path";
import { check } from "./ts-only.ts";
import { WordLists } from "./words.ts";

const root = resolve(import.meta.dirname, "..");
const found = check(root);
if (found.length) {
  console.error(`${found.join("\n")}\nnothing was committed`);
  process.exitCode = 1;
} else console.log(`${new WordLists(root).refresh()} since the last push: see word-changes.txt and phrase-changes.txt`);
