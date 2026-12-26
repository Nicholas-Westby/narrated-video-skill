// How much memory a build may use, so that it neither stops the computer nor waits without need.
import { spawnSync } from "node:child_process";
import { freemem } from "node:os";

/** A Mac calls only that free which nobody uses for anything. What it would give away at once is in the table of vm_stat. */
export function fromTable(table: string): number {
  const size = Number(/page size of (\d+) bytes/.exec(table)?.[1] ?? 0);
  return ["free", "inactive", "speculative"].reduce((sum, name) => sum + Number(new RegExp(`Pages ${name}:\\s+(\\d+)`).exec(table)?.[1] ?? 0), 0) * size;
}

/** The bytes that this process and its children can still have, also inside a container with a limit. */
export function freeMemory(): number {
  const mac = process.platform === "darwin" ? fromTable(spawnSync("vm_stat", { encoding: "utf8" }).stdout ?? "") : 0;
  return mac || process.availableMemory?.() || freemem();
}
