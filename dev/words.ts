// Keeps words.txt (every word in the repository's text files) and word-changes.txt (the words added or removed since the
// last push) up to date, and likewise phrases.txt and phrase-changes.txt. Odd terms, misspellings, secrets and private
// addresses stand out there before a push, without reading the whole diff. The pre-commit hook runs this (see hooks.ts).
//   node dev/words.ts           writes the four lists from what is staged, and stages them
//   node dev/words.ts --check   only says whether they are up to date
// Git runs no pre-commit hook for a revert, a cherry-pick, a rebase or a merge without conflicts, and does not say when a
// commit replaces the last one. After those: node dev/words.ts, then git commit --amend --no-edit --no-verify.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { type Found, split } from "./split.ts";

/** A file's content by its git id, and whether backslashes in it are escapes. */
interface Blob {
  id: string;
  escapes: boolean;
}
interface Commit {
  id: string;
  parents: string[];
}
/** An entry that came (+) or went (-). One that came and went since the last push has both. */
type Changes = Set<string>;

const KINDS = ["words", "phrases"] as const;
const LISTS = ["words.txt", "word-changes.txt", "phrases.txt", "phrase-changes.txt"] as const;
/** Generated files are not looked at. What git does not track is out already. */
const SKIPPED = new RegExp(`^(${LISTS.join("|").replaceAll(".", "\\.")})$|(^|/)package-lock\\.json$`);
const NO_FILE = "000000";
const SUBMODULE = "160000";

export class WordLists {
  private found = new Map<string, Found>();
  readonly root: string;
  constructor(root: string) {
    this.root = root;
  }

  /** What the four files should hold, and whether anything in them is not pushed yet. */
  read(): { lists: Record<(typeof LISTS)[number], string>; pending: boolean } {
    const staged = this.files(["ls-files", "--stage", "-z"]);
    const tips = this.parents();
    const commits = this.unpushed(tips);
    const wanted = new Set([...tips, ...commits.flatMap(({ id, parents }) => [id, ...parents])]);
    const files = new Map([...wanted].map((id) => [id, this.files(["ls-tree", "-r", "-z", id])]));
    this.load([staged, ...files.values()].flat());

    const known = new Map([...files].map(([id, blobs]) => [id, this.lists(blobs)]));
    const now = this.lists(staged);
    const changes = { words: new Set<string>(), phrases: new Set<string>() };
    // A push publishes every commit, so what one adds and the next takes out again counts as well.
    for (const [parents, after] of [...commits.map(({ id, parents }) => [parents, known.get(id)!] as const), [tips, now] as const]) {
      for (const kind of KINDS) step(changes[kind], parents.map((id) => known.get(id)![kind]), after[kind]);
    }
    const lines = (entries: Iterable<string>, order: (a: string, b: string) => number) => [...entries].sort(order).map((entry) => `${entry}\n`).join("");
    return {
      lists: {
        "words.txt": lines(now.words, byText), "word-changes.txt": lines(changes.words, bySignedText),
        "phrases.txt": lines(now.phrases, byText), "phrase-changes.txt": lines(changes.phrases, bySignedText),
      },
      pending: commits.length > 0 || changes.words.size + changes.phrases.size > 0,
    };
  }

  /** Writes the lists and stages them. Those of the changes are written even when empty: what they held is pushed. */
  refresh(): string {
    const { lists } = this.read();
    for (const name of LISTS) {
      const path = join(this.root, name);
      writeFileSync(`${path}.tmp`, lists[name]);
      renameSync(`${path}.tmp`, path);
    }
    this.git(["add", "--", ...LISTS]);
    const count = (name: (typeof LISTS)[number], sign: string) => lists[name].split("\n").filter((line) => line.startsWith(sign)).length;
    return ["word", "phrase"].map((kind) => `${kind}s +${count(`${kind}-changes.txt` as "word-changes.txt", "+")} -${count(`${kind}-changes.txt` as "word-changes.txt", "-")}`).join(", ");
  }

  /** The lists that are not as they should be. After a push, those of the changes still hold what it brought, as they
   *  should: the next commit starts them anew. */
  stale(): string[] {
    const { lists, pending } = this.read();
    return LISTS.filter((name) => {
      if (name.includes("changes") && !pending) return false;
      const path = join(this.root, name);
      return !existsSync(path) || readFileSync(path, "utf8").replaceAll("\r\n", "\n") !== lists[name];
    });
  }

  private git(args: string[], input = ""): Buffer {
    const { status, stdout, stderr, error } = spawnSync("git", args, { cwd: this.root, input, maxBuffer: 2 ** 30, windowsHide: true });
    if (error) throw error;
    if (status) throw new Error(`git ${args[0]} failed: ${stderr.toString().trim()}`);
    return stdout;
  }

  /** The files of the index or of a commit, not of the folder: a file that is staged in part counts as it will be
   *  committed. */
  private files(command: string[]): Blob[] {
    return this.git(command).toString().split("\0").flatMap((entry) => {
      const [about, path] = entry.split("\t");
      const mode = about.slice(0, 6);
      if (!path || mode === NO_FILE || mode === SUBMODULE || SKIPPED.test(path)) return [];
      return [{ id: /[\da-f]{40,}/.exec(about)![0], escapes: /\.(ts|json)$/.test(path) }];
    });
  }

  private load(blobs: Blob[]): void {
    const missing = [...new Map(blobs.map((blob) => [key(blob), blob])).values()].filter((blob) => !this.found.has(key(blob)));
    const out = this.git(["cat-file", "--batch"], missing.map(({ id }) => `${id}\n`).join(""));
    let at = 0;
    for (const blob of missing) {
      const end = out.indexOf(10, at);
      const size = Number(out.toString("utf8", at, end).split(" ")[2]);
      this.found.set(key(blob), split(text(out.subarray(end + 1, end + 1 + size)), blob.escapes));
      at = end + size + 2;
    }
  }

  /** A word that is a phrase in lower case, as coolthings next to CoolThings, is listed only as the phrase. */
  private lists(blobs: Blob[]): Found {
    const all: Found = { words: new Set(), phrases: new Set() };
    for (const blob of blobs) for (const kind of KINDS) for (const entry of this.found.get(key(blob))![kind]) all[kind].add(entry);
    for (const phrase of all.phrases) all.words.delete(phrase.toLowerCase());
    return all;
  }

  /** The commits that the one being made follows: the last one, and in a merge with conflicts those merged in, which are
   *  only noted until then. */
  private parents(): string[] {
    const { status, stdout } = spawnSync("git", ["rev-parse", "--verify", "--quiet", "HEAD"], { cwd: this.root, windowsHide: true });
    if (status) return [];
    const noted = resolve(this.root, this.git(["rev-parse", "--git-path", "MERGE_HEAD"]).toString().trim());
    return `${stdout}\n${existsSync(noted) ? readFileSync(noted, "utf8") : ""}`.split("\n").filter(Boolean);
  }

  /** The commits that no remote has, oldest first. A clone without a remote cannot tell, so there it is only what is
   *  staged. */
  private unpushed(tips: string[]): Commit[] {
    if (!tips.length || !this.git(["for-each-ref", "--count=1", "refs/remotes"]).length) return [];
    const listed = this.git(["rev-list", "--reverse", "--topo-order", "--parents", ...tips, "--not", "--remotes"]).toString();
    return listed.split("\n").filter(Boolean).map((line) => {
      const [id, ...parents] = line.split(" ");
      return { id, parents };
    });
  }
}

const key = ({ id, escapes }: Blob): string => `${id}${escapes}`;

/** Empty for fonts, pictures and other files that are no text. */
function text(bytes: Buffer): string {
  if (bytes.includes(0)) return "";
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return "";
  }
}

/** What a commit changes. A merge adds what none of its parents has, and removes what all of them had. */
function step(changes: Changes, before: Set<string>[], after: Set<string>): void {
  for (const entry of after) if (!before.some((list) => list.has(entry))) changes.add(`+${entry}`);
  for (const entry of before[0] ?? []) if (!after.has(entry) && before.every((list) => list.has(entry))) changes.add(`-${entry}`);
}

/** The same on every computer: no locale. Entries that differ only in case put capitals first. */
function byText(a: string, b: string): number {
  const [x, y] = [a.toLowerCase(), b.toLowerCase()];
  return x < y ? -1 : x > y ? 1 : a < b ? -1 : a > b ? 1 : 0;
}
const bySignedText = (a: string, b: string): number => byText(a.slice(1), b.slice(1)) || (a < b ? -1 : 1);

if (import.meta.main) {
  const lists = new WordLists(resolve(import.meta.dirname, ".."));
  if (process.argv.includes("--check")) {
    const stale = lists.stale();
    if (stale.length) console.error(`${stale.join(", ")} not up to date. Fix: node dev/words.ts`);
    process.exitCode = stale.length ? 1 : 0;
  } else console.log(`${lists.refresh()} since the last push`);
}
