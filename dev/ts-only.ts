// This repository holds TypeScript and no other code. Refuses every file that git tracks or would add which is neither
// TypeScript nor known to be data, so a new kind of file is a decision made here and never an accident.
//   node dev/ts-only.ts
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { gunzipSync } from "node:zlib";

/** Text, settings, pictures, sounds and numbers (f16: voice data of local-tts). Style sheets are data too: they run nothing. */
const DATA = /\.(md|txt|json|css|yml|png|jpg|webp|mp3|tgz|f16)$|(^|\/)(LICENSE|\.gitignore|\.gitattributes)$/;
/** Ways around the compiler. An error that is expected says so with @ts-expect-error, which the compiler checks. */
const UNCHECKED = /^\s*(\/\/|\/\*)+\s*@ts-(nocheck|ignore)\b/m;
/** What starts a program. Everything here is started by naming node. */
const SHEBANG = /^#!/;

/** Why each of the files is refused. `read` gives a file's content. */
export function refused(paths: string[], read: (path: string) => string, checked: string[]): string[] {
  return paths.flatMap((path) => {
    if (path.endsWith(".ts")) {
      const why = [
        ...(UNCHECKED.test(read(path)) ? ["turns the compiler off (@ts-nocheck or @ts-ignore)"] : []),
        ...(checked.some((folder) => path.startsWith(`${folder}/`)) ? [] : [`is outside the folders that tsconfig.json includes (${checked.join(", ")})`]),
      ];
      return why.map((reason) => `${path} ${reason}`);
    }
    if (!DATA.test(path)) return [`${path} is no TypeScript. Write it in TypeScript, or add its kind to DATA in dev/ts-only.ts if it is no code`];
    if (/\.(md|txt|css|yml|json)$/.test(path) && SHEBANG.test(read(path))) return [`${path} is a program in disguise`];
    if (path.endsWith("package.json")) return scripts(path, read(path));
    return [];
  });
}

/** The commands of a package.json may only start node and the compiler. */
function scripts(path: string, text: string): string[] {
  const { scripts = {} } = JSON.parse(text) as { scripts?: Record<string, string> };
  return Object.entries(scripts).flatMap(([name, command]) => (command.split(/&&|\|\||[;|]/).every((part) => /^\s*(node|tsc|npm run)\b/.test(part)) && !/node\s+(-e|--eval|-p|--print)\b/.test(command) ? [] : [`${path}: the script "${name}" runs more than node and tsc`]));
}

/** The names in a tar archive. */
export function names(archive: Buffer): string[] {
  const tar = gunzipSync(archive);
  const found: string[] = [];
  for (let at = 0; at + 512 <= tar.length && tar[at]; ) {
    const field = (from: number, size: number) => tar.toString("utf8", at + from, at + from + size).split("\0")[0];
    const kind = field(156, 1);
    if (kind === "0" || kind === "") found.push([field(345, 155), field(0, 100)].filter(Boolean).join("/"));
    at += 512 + Math.ceil(parseInt(field(124, 12), 8) / 512) * 512;
  }
  return found;
}

export function check(root: string): string[] {
  const listed = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], { cwd: root, maxBuffer: 2 ** 28 }).toString();
  const paths = listed.split("\0").filter((path) => path && existsSync(join(root, path)));
  const { include } = JSON.parse(readFileSync(join(root, "tsconfig.json"), "utf8")) as { include: string[] };
  const inside = paths.filter((path) => path.endsWith(".tgz")).flatMap((path) => names(readFileSync(join(root, path))).filter((name) => !name.endsWith(".ts") && !DATA.test(name)).map((name) => `${path} holds ${name}, which is no TypeScript`));
  return [...refused(paths, (path) => readFileSync(join(root, path), "utf8"), include), ...inside];
}

if (import.meta.main) {
  const found = check(resolve(import.meta.dirname, ".."));
  for (const line of found) console.error(line);
  process.exitCode = found.length ? 1 : 0;
}
