// Reads a .zip, because Node can inflate but not unzip, and `unzip` is not on every machine.
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { inflateRawSync } from "node:zlib";

/** Unpacks every file, and lets programs stay programs. Returns the paths. */
export function unzip(archive: Buffer, into: string): string[] {
  // the table of contents is at the end
  const end = archive.lastIndexOf("PK\x05\x06", undefined, "latin1");
  if (end < 0) throw new Error("this is no complete zip archive");
  const [two, four] = [(at: number) => archive.readUInt16LE(at), (at: number) => archive.readUInt32LE(at)];
  const files: string[] = [];
  let p = four(end + 16);
  for (let left = two(end + 10); left > 0; left--) {
    const [method, size, name, mode, start] = [two(p + 10), four(p + 20), two(p + 28), two(p + 40), four(p + 42)];
    const path = normalize(archive.toString("utf8", p + 46, p + 46 + name));
    p += 46 + name + two(p + 30) + two(p + 32);
    if (/^(\.\.|[/\\]|[a-z]:)/i.test(path)) throw new Error(`the archive holds a file outside itself: ${path}`);
    if (/[/\\]$/.test(path)) continue;
    if (method !== 0 && method !== 8) throw new Error(`${path} is packed in a way (${method}) that is not known here`);
    const from = start + 30 + two(start + 26) + two(start + 28);
    const body = archive.subarray(from, from + size);
    const to = join(into, path);
    const content = method ? inflateRawSync(body) : body;
    mkdirSync(dirname(to), { recursive: true });
    // programs for macOS are folders with links inside; a link is packed as a file that holds its goal
    if ((mode & 0o170000) === 0o120000) {
      const goal = content.toString("utf8");
      if (/^[/\\]|^[a-z]:/i.test(goal) || normalize(join(dirname(path), goal)).startsWith("..")) throw new Error(`the archive holds a link that leaves it: ${path}`);
      symlinkSync(goal, to);
    } else writeFileSync(to, content, { mode: mode & 0o777 || 0o644 });
    files.push(to);
  }
  return files;
}
