// Reads a .tar.gz, because Node can unzip but not untar, and `tar` is not on every machine.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { gunzipSync } from "node:zlib";

/** Unpacks the files whose path matches `pick`, whose first group is the path to give them. Returns the commit
 *  that `git archive` (and so GitHub) writes into the archive. */
export function untar(archive: Buffer, into: string, pick: RegExp): { files: number; commit: string } {
  const b = gunzipSync(archive);
  let [files, commit, long] = [0, "", ""];
  for (let p = 0; p + 512 <= b.length && b[p]; ) {
    const field = (from: number, length: number) => b.toString("utf8", p + from, p + from + length).replace(/\0[^]*$/, "");
    const size = parseInt(field(124, 12), 8) || 0;
    const type = field(156, 1);
    const body = b.subarray(p + 512, p + 512 + size);
    p += 512 + Math.ceil(size / 512) * 512;
    if (type === "g" || type === "x") {
      const text = body.toString("utf8");
      commit ||= /comment=([0-9a-f]{40,64})/.exec(text)?.[1] ?? "";
      if (type === "x") long = /\d+ path=(.*)/.exec(text)?.[1] ?? "";
      continue;
    }
    const at = p - 512 - Math.ceil(size / 512) * 512;
    const text = (from: number, length: number) => b.toString("utf8", at + from, at + from + length).replace(/\0[^]*$/, "");
    const name = long || [text(345, 155), text(0, 100)].filter(Boolean).join("/");
    long = "";
    const wanted = pick.exec(name)?.[1];
    if ((type !== "0" && type !== "") || !wanted) continue;
    const path = normalize(wanted);
    if (/^(\.\.|[/\\]|[a-z]:)/i.test(path)) throw new Error(`the archive holds a file outside itself: ${name}`);
    mkdirSync(dirname(join(into, path)), { recursive: true });
    writeFileSync(join(into, path), body);
    files++;
  }
  return { files, commit };
}
