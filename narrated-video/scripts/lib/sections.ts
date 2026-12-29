// What a page has besides its films: sections to read and to listen to (`## page: Heading`), its terms (`## terms`) and its versions
// (`## versions`). They stand in the script of a film, and the film knows nothing of them.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { absent } from "./paths.ts";
import type { Problems } from "./problems.ts";
import { lettersIn } from "./sources.ts";
import type { Aside, Block, Cite, Scene, Section, Term, Version, Video } from "./types.ts";

/** What a heading may be called, and what it opens. */
export const ASIDES: Record<string, "page" | "terms" | "versions"> = { page: "page", section: "page", terms: "terms", glossary: "terms", versions: "versions", changes: "versions" };

const BULLET = /^\s*(?:([-*•])|\d{1,3}[.)])\s+(.*)$/;
const cells = (row: string) => row.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());

/** The text of a section, piece by piece. */
export function readBlocks(lines: string[]): Block[] {
  const blocks: Block[] = [];
  let open: string[] = [];
  const close = () => {
    if (open.length) blocks.push({ kind: "p", text: open.join(" ") });
    open = [];
  };
  for (let at = 0; at < lines.length; at++) {
    const line = lines[at];
    const text = line.trim();
    const fence = /^(`{3,}|~{3,})\s*([\w+#-]*)/.exec(text);
    if (fence) {
      close();
      const body: string[] = [];
      for (at++; at < lines.length && !lines[at].trim().startsWith(fence[1]); at++) body.push(lines[at]);
      blocks.push(fence[2] === "html" ? { kind: "html", text: body.join("\n") } : { kind: "code", lines: body });
      continue;
    }
    if (!text || /^-{3,}$/.test(text)) {
      close();
      continue;
    }
    const heading = /^#{3,}\s+(.*)$/.exec(text)?.[1];
    const image = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(text);
    const quote = /^>\s?(.*)$/.exec(text)?.[1];
    const bullet = BULLET.exec(line);
    const last = blocks.at(-1);
    if (heading !== undefined) {
      close();
      blocks.push({ kind: "h3", text: heading });
    } else if (image) {
      close();
      blocks.push({ kind: "image", text: image[1], file: image[2] });
    } else if (quote !== undefined) {
      close();
      if (last?.kind === "quote" && /^\s*>/.test(lines[at - 1])) last.text += ` ${quote}`;
      else blocks.push({ kind: "quote", text: quote });
    } else if (bullet) {
      close();
      const kind = bullet[1] ? "ul" : "ol";
      if (last?.kind === kind && lines[at - 1].trim()) last.items.push(bullet[2]);
      else blocks.push({ kind, items: [bullet[2]] });
    } else if (/^\|.*\|$/.test(text)) {
      close();
      if (last?.kind !== "table" || !/^\s*\|/.test(lines[at - 1])) blocks.push({ kind: "table", head: /^\|[\s:|-]+\|$/.test(lines[at + 1]?.trim() ?? "") ? cells(text) : [], rows: [] });
      const table = blocks.at(-1) as Extract<Block, { kind: "table" }>;
      if (!/^\|[\s:|-]+\|$/.test(text) && !(table.head.length && !table.rows.length && table.head.join() === cells(text).join())) table.rows.push(cells(text));
    } else if (/^\s{2,}\S/.test(line) && !open.length && (last?.kind === "ul" || last?.kind === "ol") && lines[at - 1].trim()) last.items.push(`${last.items.pop()} ${text}`);
    else open.push(text);
  }
  close();
  return blocks;
}

/** One line of a list: "Name | text", "**Name**: text" or "Name = text". */
const pair = (text: string): [string, string] => {
  const [, name = text, about = ""] = /^(.+?)\s*(?:\||=|:|\s[–—-]\s)\s*(.*)$/.exec(text.replace(/\*\*(.+?)\*\*/g, "$1")) ?? [];
  return [name.trim(), about.trim()];
};

export const nothing = (): Aside => ({ sections: [], terms: [], versions: [] });
/** A scene in which nothing is yet. */
export const newScene = (index: number, line: number, kind: string, title = "", sub = ""): Scene => ({ index, line, kind, title, sub, opts: {}, items: [], code: { lang: "", lines: [] }, prose: [], who: [], turns: [], camera: [], directions: [], pins: [], links: [], cites: [], sounds: [], rests: [], start: 0, end: 0, spoken: [0, 0] });

/** A mark of a source; between backticks it is only quoted. */
const CITED = /`[^`]+`|\s*\[\^(\?|[\w-][\w.-]*)\]/g;
/** What a section says, as a scene: so its facts are asked where they are from like all others. */
function tellingOf(title: string, line: number, blocks: Block[]): Scene {
  const scene = newScene(-1, line, "page", title);
  let before = 0;
  for (const text of blocks.flatMap((block) => ("items" in block ? block.items : "text" in block && block.kind !== "html" && block.kind !== "image" ? [block.text] : block.kind === "table" ? block.rows.flat() : []))) {
    const cites: Cite[] = [];
    const bare = text.replace(CITED, (all, id: string | undefined, at: number) => {
      if (!id) return all;
      cites.push({ id, line, after: before + lettersIn(aloud(text.slice(0, at))) });
      return "";
    });
    scene.cites.push(...cites);
    const words = aloud(bare);
    before += lettersIn(words);
    if (words) scene.prose.push(stop(words));
  }
  return scene;
}

/** Reads what stands under a heading that is no scene. */
export function readAside(aside: Aside, kind: "page" | "terms" | "versions", title: string, line: number, lines: { text: string; line: number }[], above: boolean, dir: string, problems: Problems): void {
  if (kind === "page") {
    if (!title) problems.error("item", line, "a section without a heading", "write: ## page: What we measured");
    const blocks = readBlocks(lines.map(({ text }) => text));
    if (!blocks.length) problems.warn("item", line, `the section "${title}" is empty`);
    aside.sections.push({ title, line, above, blocks, scene: tellingOf(title, line, blocks) });
    for (const { text, line } of lines) for (const [, file] of text.matchAll(/^\s*!\[[^\]]*\]\(([^)\s]+)\)\s*$/g)) if (!existsSync(resolve(dir, file))) problems.error("file", line, absent(dir, file), "a page shows pictures that lie next to its script");
    return;
  }
  for (const { text, line } of lines) {
    if (!text.trim()) continue;
    const found = BULLET.exec(text)?.[2];
    const example = kind === "terms" ? "- Resolver | the server that looks names up" : "- 2 | what has changed";
    if (kind === "versions") {
      const [, n, date = "", about] = /^(?:version\s*|v)?(\d+)\s*(?:\(([^)]*)\))?\s*(?:[|:=–—-]\s*(.+))$/i.exec(found?.replace(/\*\*/g, "") ?? "") ?? [];
      if (!n) problems.error("item", line, `"${text.trim()}" is no version`, `write: ${example}`);
      else if (aside.versions.some((x) => x.n === Number(n))) problems.error("item", line, `versions: ${n} is there twice`, "a new version has a higher number, and stands at the top");
      else aside.versions.push({ n: Number(n), date, about: about.trim(), line });
      continue;
    }
    const [name, about] = pair(found ?? "");
    const [, short = name, long = ""] = /^(.*\S)\s*\(([^)]+)\)$/.exec(name) ?? [];
    if (!name || !about) problems.error("item", line, `"${text.trim()}" explains no term`, `write: ${found && !about ? `- ${name} | what it is, in a few everyday words` : example}`);
    else if (!aside.terms.some((x) => x.name.toLowerCase() === short.toLowerCase())) aside.terms.push({ name: short, long, about, line });
  }
  aside.versions.sort((a, b) => b.n - a.n);
}

/** `[words](https://...)`, `[word](=sound)`, **strong**, *slanted*, `code` and [^source]. */
const INLINE = /\[\^(\?|[\w-][\w.-]*)\]|\[([^\]]+)\]\(([^)\s]+(?:\s[^)]*)?)\)|\*\*(.+?)\*\*|`([^`]+)`|(?<![\p{L}\p{N}*])\*(?=\S)(.+?)(?<=\S)\*(?![\p{L}\p{N}*])/u;

/** A text for the eye, as HTML. `mark`: what stands for a source. */
export function markup(text: string, esc: (text: string) => string, mark: (id: string) => string): string {
  const found = INLINE.exec(text);
  if (!found) return esc(text);
  const [all, id, words, to, strong, code, slanted] = found;
  const [before, rest] = [text.slice(0, found.index), text.slice(found.index + all.length)];
  const inside = (words: string) => markup(words, esc, mark);
  const own = id ? mark(id) : words ? (/^https?:|^#/.test(to) ? `<a href="${esc(to)}">${inside(words)}</a>` : inside(words)) : strong ? `<strong>${inside(strong)}</strong>` : code ? `<code>${esc(code)}</code>` : `<em>${inside(slanted)}</em>`;
  return `${esc(id ? before.replace(/\s+$/, "") : before)}${own}${markup(rest, esc, mark)}`;
}
/** The same for the ear. How a word sounds stays with it. */
export const aloud = (text: string): string => text.replace(CITED, (all, id?: string) => (id ? "" : all)).replace(/\[([^\]]+)\]\((?![=/])[^)]*\)/g, "$1").replace(/\*\*(.+?)\*\*/g, "$1").replace(/`([^`]+)`/g, "$1").replace(/(?<![\p{L}\p{N}*])\*(?=\S)(.+?)(?<=\S)\*(?![\p{L}\p{N}*])/gu, "$1").replace(/[{}]/g, "").trim();
/** What can be seen of it, word by word. */
export const wordsOf = (text: string): string[] => aloud(text).replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").split(/\s+/).filter(Boolean);

/** A line that has no point at its end is a sentence all the same. */
const stop = (text: string) => (/[.!?…:;]["”’)]*$/.test(text) ? text : `${text.replace(/,$/, "")}.`);

/** What a section says aloud: its heading, and all but tables, pictures and code. Each text ends with a point, so that the voice does. */
export const heard = ({ title, blocks }: Pick<Section, "title" | "blocks">): string[][] => [[title], ...blocks.flatMap((block) => (block.kind === "p" || block.kind === "h3" || block.kind === "quote" ? [[block.text]] : "items" in block ? [block.items] : []))];
/** The same as paragraphs for the voice. */
export const spoken = (texts: string[][]): string[] => texts.map((some) => some.map((text) => stop(aloud(text))).filter(lettersIn).join(" "));
/** All that is spoken of the sections of a page, as scenes: each paragraph is one. */
export const readOut = ({ aside }: Pick<Video, "aside">): Scene[] => aside.sections.flatMap((section) => spoken(heard(section)).map((text) => ({ ...section.scene, prose: [text], who: [""] })));

/** When each word that can be seen is spoken: however a voice counts its words, the letters are the same. */
export function startsOf(shown: string[], words: { w: string; s: number }[]): number[] {
  let [at, i] = [0, 0];
  let end = words.length ? lettersIn(words[0].w) : 0;
  return shown.map((word) => {
    while (i < words.length - 1 && end <= at) end += lettersIn(words[++i].w);
    at += lettersIn(word);
    return words[i]?.s ?? 0;
  });
}

const bare = (word: string) => word.toLowerCase().replaceAll("’", "'").replace(/[^\p{L}\p{N}'-]/gu, "").replace(/'s$/, "");
const alike = (a: string, b: string) => a === b || a === `${b}s` || b === `${a}s` || a === `${b}es` || (b.endsWith("y") && a === `${b.slice(0, -1)}ies`);
/** Where a term stands among words: the first of its words, or -1. */
export function findTerm({ name, long }: Term, words: string[]): { at: number; count: number } {
  const all = words.map(bare);
  for (const some of [name, long]) {
    const wanted = some.split(/\s+/).map(bare).filter(Boolean);
    if (!wanted.length) continue;
    const at = all.findIndex((_, i) => wanted.every((word, k) => all[i + k] !== undefined && (k === wanted.length - 1 ? alike(all[i + k], word) : all[i + k] === word)));
    if (at >= 0) return { at, count: wanted.length };
  }
  return { at: -1, count: 0 };
}

/** Letters that everybody reads as a word, or that explain themselves. */
const KNOWN = /^(?:OK|TV|PC|USA?|UK|EU|UN|AM|PM|ID|DIY|FAQ|PDF|CD|DVD|USB|GPS|SMS|AI|IT|NO|YES|I+|IV|VI*|IX|XI*|A|AB|B|C|ABC|DNA|ATM|CEO|KG|KM|CM|MM|GB|MB|KB|TB|KWH|[A-F])$/;
const words = (scenes: Scene[]) => scenes.flatMap(({ prose, items, title, sub }) => [title, sub, ...items.flatMap(({ label, detail }) => [label, detail]), ...prose]).join(" ").replace(/\{[^{}]*\}/g, " ").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").split(/\s+/).filter(Boolean);

/** Whether a page explains the words that need it. Only asked when a page is made: a film alone has no list. */
export function lintAsides(videos: Video[]): { code: string; message: string; fix: string }[] {
  const all = videos.flatMap(({ scenes, aside }) => [...words(scenes), ...aside.sections.flatMap(({ title, scene }) => wordsOf([title, ...scene.prose].join(" ")))]);
  const terms = videos.flatMap(({ aside }) => aside.terms);
  const short = [...new Set(all.map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$|['’]s$/gu, "").replace(/(?<=[A-Z]{2})s$/, "")).filter((word) => /^[A-Z][A-Z0-9]{1,5}$/.test(word) && !KNOWN.test(word)))];
  const open = short.filter((word) => !terms.some((term) => findTerm(term, [word]).at >= 0 || term.name.split(/[\s/]+/).includes(word)));
  const told: { code: string; message: string; fix: string }[] = [];
  const list = (words: string[]) => `${words.slice(0, 6).join(", ")}${words.length > 6 ? ", ..." : ""}`;
  if (!terms.length) told.push({ code: "terms", message: `the page does not explain its terms${open.length ? `, such as ${list(open)}` : ""}`, fix: `## terms, then a line for each: - ${open[0] ?? "Resolver"} | what it is, in a few everyday words. All words that a newcomer would ask about` });
  else if (open.length) told.push({ code: "terms", message: `${list(open)} ${open.length > 1 ? "are" : "is"} said, and not explained`, fix: `a line under ## terms: - ${open[0]} | what it is` });
  const unsaid = terms.filter((term) => findTerm(term, all).at < 0).map(({ name }) => `"${name}"`);
  if (unsaid.length) told.push({ code: "terms", message: `nobody says ${list(unsaid)}`, fix: "take the line out, or write the term as the film and the sections do" });
  return told;
}

/** All that has been written down about the versions of a page, the newest first. Of several films, each line is a version of the page, in the order in
 *  which they came: `dates` knows those that were there before. */
export function historyOf(videos: Video[], titles: string[], dates: Record<string, string>): (Version & { key: string })[] {
  if (videos.length === 1) return videos[0].aside.versions.map((version) => ({ ...version, key: String(version.n) }));
  const known = Object.keys(dates);
  const all = videos.flatMap(({ aside, name }, i) => aside.versions.filter(({ n }) => n > 1).reverse().map((version) => ({ ...version, about: `${titles[i]}: ${version.about}`, key: `${name} ${version.n}` })));
  const [old, fresh] = [all.filter(({ key }) => known.includes(key)).sort((a, b) => known.indexOf(a.key) - known.indexOf(b.key)), all.filter(({ key }) => !known.includes(key))];
  return [...old, ...fresh].map((version, i) => ({ ...version, n: i + 2 })).reverse();
}
