// A bare Linux, such as WSL or a container, lacks libraries that every browser needs. Its own package archive has them.
// To install a package takes admin rights; to download one and unpack it into a folder does not.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { HOME } from "./paths.ts";

const ROOT = join(HOME, "browser", "libraries");
/** Packages of Debian and Ubuntu whose names do not follow from the file. */
const PACKAGES: [RegExp, string][] = [[/^lib(nss3|nssutil3|smime3|ssl3)\./, "libnss3"], [/^lib(nspr4|plc4|plds4)\./, "libnspr4"], [/^libatk-1/, "libatk1.0-0"], [/^libatk-bridge/, "libatk-bridge2.0-0"], [/^libatspi/, "libatspi2.0-0"], [/^lib(glib|gobject|gio|gmodule|gthread)-2/, "libglib2.0-0"], [/^libharfbuzz\./, "libharfbuzz0b"]];
/** libXfixes.so.3 is in libxfixes3, and libdbus-1.so.3 in libdbus-1-3. */
export function packageOf(file: string): string {
  const [, name, version = ""] = /^(.*?)\.so\.?(\d*)/.exec(file.toLowerCase().replaceAll("_", "-")) ?? ["", file];
  return PACKAGES.find(([pattern]) => pattern.test(file))?.[1] ?? `${name}${/\d$/.test(name) && version ? "-" : ""}${version}`;
}

const unpacked = () => (existsSync(ROOT) ? (readdirSync(ROOT, { recursive: true }) as string[]).filter((path) => /\.so(\.\d+)*$/.test(path)).map((path) => join(ROOT, path)) : []);
/** What a program is started with, so that it finds the libraries that were unpacked. */
export function withLibraries(): NodeJS.ProcessEnv {
  const folders = [...new Set(unpacked().map((path) => dirname(path)))];
  return folders.length ? { ...process.env, LD_LIBRARY_PATH: [...folders, process.env.LD_LIBRARY_PATH].filter(Boolean).join(":") } : process.env;
}
/** The libraries that are still missing, those of the unpacked ones included. */
export function lacking(program: string): string[] {
  if (process.platform !== "linux") return [];
  const { stdout } = spawnSync("ldd", [program, ...unpacked()], { encoding: "utf8", env: withLibraries() });
  return [...new Set([...(stdout ?? "").matchAll(/^\s*(\S+) => not found/gm)].map(([, name]) => name))];
}

/** Fetches what `program` lacks, if this Linux has the tools of Debian or Ubuntu. Returns what is missing even then. */
export function complete(program: string): string[] {
  const packages = join(ROOT, "packages");
  const run = (command: string, ...args: string[]) => spawnSync(command, args, { cwd: packages, encoding: "utf8" }).status === 0;
  let missing = lacking(program);
  if (!missing.length) return [];
  for (const folder of [packages, join(ROOT, "lists", "partial"), join(ROOT, "cache", "archives", "partial")]) mkdirSync(folder, { recursive: true });
  // containers often come without the lists of what the archive has: then they are fetched as well
  const lists = ["-o", `Dir::State::Lists=${join(ROOT, "lists")}`, "-o", `Dir::Cache=${join(ROOT, "cache")}`];
  let own: string[] | undefined;
  const fetch = (name: string): boolean => {
    // newer releases add "t64" to some names
    if ([`${name}t64`, name].some((each) => run("apt-get", ...(own ?? []), "download", each))) return true;
    if (own || !run("apt-get", ...lists, "update")) return false;
    own = lists;
    return fetch(name);
  };
  const tried = new Set<string>();
  for (let wanted; (wanted = [...new Set(missing.map(packageOf))].filter((name) => !tried.has(name))).length; missing = lacking(program)) {
    for (const name of wanted) {
      tried.add(name);
      fetch(name);
    }
    for (const file of readdirSync(packages)) run("dpkg-deb", "-x", file, ROOT);
  }
  for (const folder of ["packages", "lists", "cache"]) rmSync(join(ROOT, folder), { recursive: true, force: true });
  return missing;
}
