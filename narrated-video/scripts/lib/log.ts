// What happened and how long it took. Each video gets a folder .nv/NAME next to its script: events.jsonl holds one line
// per step as it happens (so a crash leaves its trace), report.json the whole result.
import { createHash, randomUUID } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { UserError, readJson, writeWhole } from "./paths.ts";
import { drop, running } from "./temp.ts";

const bare = (path: string) => basename(path).replace(/\.\w+$/, "");
/** "film", or "en_film" for a video in the folder "en": two videos never share a folder, whatever they are called. */
const folderOf = (script: string, out: string) => [relative(dirname(resolve(script)), dirname(resolve(out))).replace(/[^\p{L}\p{N}]+/gu, "_"), bare(out)].filter(Boolean).join("_");
/** Says which build makes a video: a file for each place that a video can go to, whoever writes there and from where. */
function turnOf(out: string): string {
  const folder = existsSync(dirname(out)) ? realpathSync.native(dirname(out)) : dirname(out);
  const place = join(folder, basename(out));
  return join(tmpdir(), `nv-turn-${createHash("sha256").update(process.platform === "linux" ? place : place.toLowerCase()).digest("hex").slice(0, 16)}.txt`);
}

export class Log {
  dir: string;
  /** The folder .nv itself. What scripts next to each other can share lies in its _voice and _pieces. */
  root: string;
  private file: string;
  private start = performance.now();
  /** Seconds each step took. */
  took: Record<string, number> = {};

  /** `out`: a video with a name of its own, such as the upright one, has a folder of its own. */
  constructor(script: string, out = script) {
    const root = (this.root = join(dirname(resolve(script)), ".nv"));
    this.dir = join(root, folderOf(script, out));
    mkdirSync(this.dir, { recursive: true });
    if (!existsSync(join(root, ".gitignore"))) writeFileSync(join(root, ".gitignore"), "*\n");
    this.file = join(this.dir, "events.jsonl");
  }

  path = (name: string): string => join(this.dir, name);
  shared = (name: string): string => join(this.root, name);

  private id = `${process.pid} ${randomUUID()}`;
  private turn = "";
  private name = "";
  /** A build begins: with a new events.jsonl, and as the one that has the say over the video `out` from now on. */
  begin(out: string): void {
    writeFileSync(this.file, "");
    mkdirSync((this.desk = this.path(`work-${process.pid}`)), { recursive: true });
    // what builds left that were stopped from outside; one that names nobody is just being written
    for (const name of readdirSync(tmpdir())) if (/^nv-turn-[\da-f]{16}\.txt$/.test(name)) try {
      const owner = Number.parseInt(readFileSync(join(tmpdir(), name), "utf8"));
      if (owner && !running(owner)) rmSync(join(tmpdir(), name), { force: true });
    } catch {}
    [this.turn, this.name] = [turnOf(resolve(out)), basename(out)];
    writeWhole(this.turn, this.id);
  }
  /** Files that this build is going to need: no other build may delete them meanwhile. */
  claim(files: string[]): void {
    writeWhole(this.work("claims.json"), JSON.stringify(files.map((file) => basename(file))));
    const now = new Date();
    for (const file of files) if (existsSync(file)) utimesSync(file, now, now);
  }
  /** What the builds that are running now have claimed. */
  claims(): string[] {
    const desks = readdirSync(this.root, { withFileTypes: true }).filter((entry) => entry.isDirectory()).flatMap(({ name }) => readdirSync(this.shared(name)).filter((desk) => /^work-\d+$/.test(desk) && running(Number(desk.slice(5)))).map((desk) => join(this.root, name, desk)));
    return desks.flatMap((desk) => readJson<string[]>(join(desk, "claims.json")) ?? []);
  }
  /** Whether a build that started later makes the same video. What this one still does would be thrown away. */
  outdated = (): boolean => {
    try {
      return this.turn !== "" && readFileSync(this.turn, "utf8") !== this.id;
    } catch (error) {
      // it is gone when the other one is done already; one that cannot be read just now says nothing
      return (error as NodeJS.ErrnoException).code === "ENOENT";
    }
  };
  /** Stops an outdated build. */
  goOn(): void {
    if (this.outdated()) throw new UserError(`stopped, because a newer build of ${this.name} has started. That one makes the video`, 1);
  }
  /** What only this process uses while it builds. Two builds of one script never meet here. */
  private desk = "";
  /** A file that nobody needs afterwards. Without a build there is no desk, and it must not land where the user works. */
  work = (name: string): string => join(this.desk || this.dir, name);
  end(): void {
    if (this.desk) drop(this.desk);
    if (!this.outdated()) rmSync(this.turn, { force: true });
  }

  event(event: string, data: object = {}): void {
    appendFileSync(this.file, `${JSON.stringify({ at: +((performance.now() - this.start) / 1000).toFixed(2), event, ...data })}\n`);
  }

  /** Runs a step, and records how long it took or what stopped it. */
  async step<T>(name: string, work: () => T | Promise<T>): Promise<T> {
    const from = performance.now();
    this.event(`${name} starts`);
    const seconds = () => +((performance.now() - from) / 1000).toFixed(2);
    try {
      const result = await work();
      this.took[name] = seconds();
      this.event(name, { seconds: seconds(), memoryMB: Math.round(process.memoryUsage().rss / 1e6) });
      return result;
    } catch (error) {
      this.event(`${name} FAILED`, { seconds: seconds(), error: (error as Error).stack ?? String(error) });
      throw error;
    }
  }

  save(report: object): void {
    writeWhole(this.path("report.json"), JSON.stringify(report, null, 1));
  }
}
