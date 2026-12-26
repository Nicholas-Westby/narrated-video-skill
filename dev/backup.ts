// Refreshes the copy of local-tts that ships inside the skill for people who do not want to contact GitHub.
//
//   node dev/backup.ts              from GitHub's newest commit
//   node dev/backup.ts ../clone     from a local clone's HEAD
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const URL = "https://github.com/Nicholas-Westby/local-tts-skill";
const here = resolve(import.meta.dirname, "..");
const git = (cwd: string, ...args: string[]): Buffer => {
  const run = spawnSync("git", args, { cwd, maxBuffer: 1 << 28 });
  if (run.status !== 0) throw new Error(`git ${args.join(" ")}: ${run.stderr}`);
  return run.stdout;
};

const scratch = process.argv[2] ? "" : mkdtempSync(join(tmpdir(), "nv-backup-"));
try {
  const from = scratch || resolve(process.argv[2]);
  if (scratch) git(here, "clone", "--quiet", "--depth", "1", URL, scratch);
  // the skill folder only, without its evals: they are for its authors
  const archive = git(from, "-c", "tar.tar.gz.command=gzip -9 -n", "archive", "--format=tar.gz", "--prefix=local-tts-skill/", "HEAD", "--", "local-tts", ":(exclude)local-tts/evals");
  const commit = git(from, "rev-parse", "HEAD").toString().trim();
  const sha256 = createHash("sha256").update(archive).digest("hex");
  const folder = join(here, "narrated-video", "backup");
  writeFileSync(join(folder, "local-tts.tgz"), archive);
  writeFileSync(join(folder, "local-tts.json"), `${JSON.stringify({ source: URL, commit, date: git(from, "log", "-1", "--format=%cs").toString().trim(), sha256, bytes: archive.length, license: "MIT; see LICENSE.txt and THIRD_PARTY_NOTICES.md in the archive" }, null, 2)}\n`);
  console.log(`local-tts ${commit.slice(0, 7)}: ${Math.round(archive.length / 1000)} KB`);
} finally {
  if (scratch) rmSync(scratch, { recursive: true, force: true });
}
