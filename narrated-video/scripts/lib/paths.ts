// Where things live. The skill folder holds only code and small data, so it can be read-only;
// everything installed or downloaded goes under HOME, which needs no admin rights.
import { createRequire } from "node:module";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const SKILL = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const HOME = resolve(process.env.NARRATED_VIDEO_HOME || join(homedir(), ".cache", "narrated-video"));
export const NV = join(SKILL, "scripts", "nv.ts");

const pasted = (path: string) => (/[^\w@%+=:,./\\-]/.test(path) ? `"${path.replaceAll("\\", "/")}"` : path.replaceAll("\\", "/"));
const onPath = (process.env.PATH ?? "").split(delimiter).some((dir) => dir && existsSync(join(dir, process.platform === "win32" ? "node.exe" : "node")));
/** The command that runs this tool, as it can be pasted into a shell on this machine. */
export const nvCommand = `${onPath ? "node" : pasted(process.execPath)} ${pasted(NV)}`;

/** Something the person or Claude can fix. `nv` prints the message without a stack trace. */
export class UserError extends Error {
  code: number;
  constructor(message: string, code = 2) {
    super(message);
    this.code = code;
  }
}

const inside = (dir: string, folders: boolean): string[] => {
  try {
    return readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory() === folders && !/^\.|^node_modules$/.test(entry.name)).map((entry) => entry.name);
  } catch {
    return [];
  }
};
/** Whether two names lead to the same file, as ./Keys.png and keys.png do on Windows. */
export function sameFile(a: string, b: string): boolean {
  if (resolve(a) === resolve(b)) return true;
  const [x, y] = [a, b].map((path) => statSync(path, { bigint: true, throwIfNoEntry: false }));
  return Boolean(x && y && x.ino && x.ino === y.ino && x.dev === y.dev);
}
/** A file that a script names, as it can be found from the script: beside it, or else in the one folder there that has it. */
export function located(dir: string, name: string): string {
  if (!name || existsSync(resolve(dir, name))) return name;
  const found = inside(dir, true).filter((folder) => existsSync(join(dir, folder, name)));
  return found.length === 1 ? `${found[0]}/${name}` : name;
}
/** That a file is not there, and which ones of its kind are. */
export function absent(dir: string, name: string): string {
  const all = ["", ...inside(dir, true).map((folder) => `${folder}/`)].flatMap((folder) => inside(join(dir, folder), false).map((file) => folder + file)).filter((file) => extname(file).toLowerCase() === extname(name).toLowerCase());
  return `no file ${name} (looked in ${dir} and its folders${all.length ? `; there is ${all.slice(0, 8).join(", ")}${all.length > 8 ? ", ..." : ""}` : ""})`;
}

/** What a file with JSON holds; nothing if it is not there, or was cut off when something was stopped in the middle. */
export function readJson<T>(path: string): T | undefined {
  try {
    return JSON.parse(readFileSync(path, "utf8")) as T;
  } catch {
    return undefined;
  }
}

/** Moves a file to its place. An older one stays whole until the new one is there, also when it comes from another disk or
 *  cannot be replaced. A virus scanner, or somebody who writes the same file, may be in the way for a moment. */
export function moveFile(from: string, to: string): void {
  const move = (a: string, b: string) => {
    for (let tries = 0; ; tries++) {
      try {
        return renameSync(a, b);
      } catch (error) {
        if (tries === 20 || !/^(EPERM|EBUSY|EACCES)$/.test((error as NodeJS.ErrnoException).code ?? "")) throw error;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
      }
    }
  };
  try {
    return move(from, to);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EXDEV") throw error;
  }
  const part = `${to}.${process.pid}.part`;
  try {
    copyFileSync(from, part);
    move(part, to);
  } finally {
    rmSync(part, { force: true });
  }
  rmSync(from, { force: true });
}

/** Puts a folder that is complete in the place of an older one. A virus scanner may hold on to new files for a moment. */
export function moveFolder(from: string, to: string): void {
  rmSync(to, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  for (let tries = 0; ; tries++) {
    try {
      return renameSync(from, to);
    } catch (error) {
      if (tries === 30) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200);
    }
  }
}

/** Writes a file so that nobody ever finds half of it. */
export function writeWhole(path: string, data: string | Uint8Array): void {
  const part = `${path}.${process.pid}.part`;
  mkdirSync(dirname(path), { recursive: true });
  try {
    writeFileSync(part, data);
    moveFile(part, path);
  } catch (error) {
    rmSync(part, { force: true });
    throw error;
  }
}

/** For a file that several nv may change at the same moment: each waits for its turn, so that none undoes what another one has just written. */
export function inTurn(path: string, change: () => void): void {
  const turn = `${path}.turn`;
  mkdirSync(dirname(path), { recursive: true });
  // a change takes milliseconds: what is still there after two seconds was left behind by one that was stopped
  for (const end = Date.now() + 2000; Date.now() < end; ) {
    try {
      mkdirSync(turn);
      break;
    } catch {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
    }
  }
  try {
    change();
  } finally {
    rmSync(turn, { recursive: true, force: true });
  }
}

const requireFromHome = createRequire(join(HOME, "package.json"));

/** Load an npm package that `nv setup` installed under HOME. */
export function dep<T>(name: string): T {
  try {
    return requireFromHome(name) as T;
  } catch (cause) {
    const code = (cause as NodeJS.ErrnoException).code;
    if (code !== "MODULE_NOT_FOUND" && code !== "ERR_MODULE_NOT_FOUND") throw cause;
    throw new UserError(`${name} is not installed in ${HOME}. Run once: ${nvCommand} setup`, 3);
  }
}

/** The path of a file inside an installed package. */
export const depFile = (path: string) => join(HOME, "node_modules", ...path.split("/"));
