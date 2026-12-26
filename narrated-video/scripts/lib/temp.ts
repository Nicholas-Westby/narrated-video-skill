// Folders for what is needed only for a moment. They can hold private things, such as the film of a page, so what a
// process that was killed has left behind goes when the next one starts.
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const OWNER = "nv-owner.txt";

/** Whether a process is still there; one of another user is, too. */
export function running(pid: number): boolean {
  try {
    return process.kill(pid, 0);
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** Deletes a folder. Windows holds on to files for a moment after the program that used them has ended, and on a busy
 *  computer for some seconds; each try waits 50 ms longer than the last one, seven seconds in all. */
export function drop(folder: string): void {
  try {
    rmSync(folder, { recursive: true, force: true, maxRetries: 16, retryDelay: 50 });
  } catch {} // the next start tries it again
}

/** A new folder with a name of its own. */
export function tempFolder(kind: string): string {
  const prefix = `nv-${kind}-`;
  for (const name of readdirSync(tmpdir()).filter((name) => name.startsWith(prefix))) {
    let owner = 0;
    try {
      owner = Number(readFileSync(join(tmpdir(), name, OWNER), "utf8"));
    } catch {}
    if (owner && !running(owner)) drop(join(tmpdir(), name));
  }
  const folder = mkdtempSync(join(tmpdir(), prefix));
  writeFileSync(join(folder, OWNER), String(process.pid));
  return folder;
}
