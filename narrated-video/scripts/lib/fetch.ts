// Fetches one file and keeps it only if it is the one that is expected. A process of its own, told by its input, so that whoever needs the file
// can simply wait for it.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { writeWhole } from "./paths.ts";

/** No piece of music that the skill knows is nearly as large. */
const MOST = 40e6;

const { address, sum, path } = JSON.parse(readFileSync(0, "utf8")) as { address: string; sum: string; path: string };
// what another process has left behind that was stopped halfway, at least an hour ago
try {
  const folder = dirname(path);
  for (const name of readdirSync(folder)) if (name.endsWith(".part") && statSync(join(folder, name)).mtimeMs < Date.now() - 3_600_000) rmSync(join(folder, name), { force: true });
} catch {}
try {
  const answer = await fetch(address, { signal: AbortSignal.timeout(180_000), headers: { "user-agent": "narrated-video" } });
  if (!answer.ok) throw new Error(`says HTTP ${answer.status}`);
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of answer.body!) {
    size += part.length;
    if (size > MOST) throw new Error("has a file there now that is far too large");
    parts.push(part);
  }
  const data = Buffer.concat(parts);
  const isRight = (file: Uint8Array) => createHash("sha256").update(file).digest("hex") === sum;
  if (!isRight(data)) throw new Error("has another file there now");
  // another process may have been quicker, and Windows replaces no file that somebody is reading
  if (!existsSync(path) || !isRight(readFileSync(path))) writeWhole(path, data);
} catch (error) {
  const { message, cause } = error as Error & { cause?: { code?: string } };
  console.error(cause?.code ? `cannot be reached (${cause.code})` : message);
  process.exitCode = 1;
}
