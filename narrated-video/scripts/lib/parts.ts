// The HTML of what a page has besides its films: sections with "Listen to this section", the terms, the sources, and which version it is.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import type { Recital } from "./recite.ts";
import { aloud, findTerm, heard, markup, startsOf, wordsOf } from "./sections.ts";
import type { Listed } from "./sources.ts";
import type { Scene, Term, Video } from "./types.ts";

export const esc = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
const slug = (text: string) => text.toLowerCase().replace(/['’]/g, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "part";

/** A part of the page. `texts`: what is read out, in the order in which it stands in `html`, where each has the attribute data-read. */
export interface Part { id: string; film: number; above: boolean; title: string; texts: string[][]; html: string; /** What it is made of: another one is a change. */ made: string }
/** A picture that a section shows, and what it is called in the folder of the page. */
export interface Shown { path: string; name: string }

export const termId = ({ name }: Term) => `term-${slug(name)}`;
/** The words behind which a reader finds what they mean: each at its first place in a text. Links and code stay what they are. */
export function explain(html: string, terms: Term[]): string {
  const parts = html.split(/(<[^>]+>)/);
  let inside = 0;
  for (const term of terms) {
    inside = 0;
    for (const [i, part] of parts.entries()) {
      const tag = /^<(\/?)(a|code|b|sup|h2|h3|button)\b/.exec(part);
      if (tag) inside += tag[1] ? -1 : 1;
      if (inside || part.startsWith("<")) continue;
      const name = esc(term.name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
      const found = new RegExp(`(?<![\\p{L}\\p{N}#&-])(${name.endsWith("y") ? `${name}|${name.slice(0, -1)}ies` : `${name}(?:e?s)?`})(?![\\p{L}\\p{N}-])`, /^[A-Z\d]+$/.test(term.name) ? "u" : "iu").exec(part);
      if (!found) continue;
      parts.splice(i, 1, part.slice(0, found.index), `<a class="nv-term" href="#${termId(term)}" title="${esc(term.about)}">`, found[0], "</a>", part.slice(found.index + found[0].length));
      break;
    }
  }
  return parts.join("");
}

/** What the sections of a page are called in its addresses. */
export function idsOf(videos: Video[], taken: Set<string>): Map<Scene, string> {
  const ids = new Map<Scene, string>();
  for (const { title, scene } of videos.flatMap(({ aside }) => aside.sections)) {
    const id = [slug(title), ...Array.from(taken, (_, i) => `${slug(title)}-${i + 2}`)].find((x) => !taken.has(x))!;
    taken.add(id);
    ids.set(scene, id);
  }
  return ids;
}
/** The sections of a film, ready for the page. `mark`: the number of a source. */
export function sectionParts(video: Video, film: number, terms: Term[], mark: (id: string) => string, ids: Map<Scene, string>, pictures: Shown[]): Part[] {
  const text = (words: string) => markup(words, esc, mark);
  const picture = (file: string) => {
    const path = resolve(video.dir, file);
    const known = pictures.find((x) => x.path === path);
    if (known) return known.name;
    const own = basename(file).replace(/[^\w.-]+/g, "-");
    const name = [own, ...pictures.map((_, i) => own.replace(/(\.\w+)$/, `-${i + 2}$1`))].find((x) => !pictures.some(({ name }) => name === x))!;
    pictures.push({ path, name });
    return name;
  };
  return video.aside.sections.map((section) => {
    const body = section.blocks.map((block) => {
      if (block.kind === "html") return block.text;
      if (block.kind === "code") return `<div class="nv-code"><pre><code>${esc(block.lines.join("\n"))}</code></pre><button type="button" class="nv-copy">Copy</button></div>`;
      if (block.kind === "image") return `<figure><img src="${picture(block.file)}" alt="${esc(block.text)}" loading="lazy">${block.text ? `<figcaption>${text(block.text)}</figcaption>` : ""}</figure>`;
      if (block.kind === "table") return `<div class="nv-wide"><table>${block.head.length ? `<thead><tr>${block.head.map((cell) => `<th>${text(cell)}</th>`).join("")}</tr></thead>` : ""}<tbody>${block.rows.map((row) => `<tr>${row.map((cell) => `<td${/^[^\p{L}]*\d[\d.,:]*\s*\S{0,3}$/u.test(aloud(cell)) ? ' class="nv-num"' : ""}>${text(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
      if ("items" in block) return `<${block.kind}>${block.items.map((item) => `<li data-read>${text(item)}</li>`).join("")}</${block.kind}>`;
      return block.kind === "quote" ? `<blockquote data-read>${text(block.text)}</blockquote>` : `<${block.kind} data-read>${text(block.text)}</${block.kind}>`;
    }).join("\n");
    const made = JSON.stringify([section.title, section.blocks, section.blocks.flatMap((block) => (block.kind === "image" ? [createHash("sha256").update(readFileSync(resolve(video.dir, block.file))).digest("hex")] : []))]);
    return { id: ids.get(section.scene)!, film, above: section.above, title: section.title, texts: heard(section), html: explain(body, terms), made };
  });
}

/** The words of the films that need it, explained, with the first moment at which each is said. */
export function termsPart(terms: Term[], moment: (term: Term) => string): Part {
  const sorted = [...terms].sort((a, b) => a.name.localeCompare(b.name, "en"));
  const html = `<dl>\n${sorted.map((term) => `<dt id="${termId(term)}" data-read>${esc(term.name)}${term.long && ` <span>${esc(term.long)}</span>`}</dt>\n<dd><span data-read>${markup(term.about, esc, () => "")}</span>${moment(term)}</dd>`).join("\n")}\n</dl>`;
  return { id: "terms", film: 0, above: false, title: "Terms", texts: [["Terms"], ...sorted.map(({ name, long, about }) => [`${name}${long && ` ${long}`}`, about])], html, made: JSON.stringify(sorted.map(({ name, long, about }) => [name, long, about])) };
}
/** Where a term is said for the first time, among the words of a film. */
export const firstSaid = (term: Term, words: { w: string; s: number }[]): number | undefined => {
  const { at } = findTerm(term, words.map(({ w }) => w));
  return at < 0 ? undefined : words[at].s;
};

/** Where a fact stands: in a film, or in a section. */
export type Place = { film: number; t: number } | { section: string; title: string };
/** Where the facts come from, by number, and what is not from anywhere. Of a file only its name is shown: what is in it may not be for everybody. */
export function sourcesPart(list: Listed[], guesses: { text: string; place: Place }[], moment: (place: Place) => string): Part {
  const items = list.map(({ n, source: { kind, to, title }, quotes, lines, uses }) => {
    const file = to.replace(/:\d+(?:-\d+)?$/, "");
    const more = kind === "web" ? new URL(to).hostname.replace(/^www\./, "") : kind === "file" ? [title === basename(file) ? "" : basename(file), lines.length ? `line${lines.length > 1 ? "s" : ""} ${[...lines].sort((a, b) => a - b).join(", ")}` : ""].filter(Boolean).join(", ") : "";
    return `<li id="source-${n}">${kind === "web" ? `<a href="${esc(to)}" data-read>${esc(title)}</a>` : `<b data-read>${esc(title)}</b>`}${more && `${kind === "file" && title === basename(file) ? ", " : " "}<span>${esc(more)}</span>`}${uses.length ? ` <small>${uses.map(moment).join(" ")}</small>` : ""}${quotes.map((quote) => `<q>${esc(quote)}</q>`).join("")}</li>`;
  });
  const worked = "Worked out, not from a source";
  return {
    id: "sources", film: 0, above: false, title: "Sources",
    texts: [["Sources"], ...list.map(({ source }) => [source.title]), ...(guesses.length ? [[worked], ...guesses.map(({ text }) => [text])] : [])],
    html: `${items.length ? `<ol class="nv-sources">\n${items.join("\n")}\n</ol>` : ""}${guesses.length ? `\n<h3 id="worked-out" data-read>${worked}</h3>\n<ul>\n${guesses.map(({ text, place }) => `<li><span data-read>${esc(text)}</span> <small>${moment(place)}</small></li>`).join("\n")}\n</ul>` : ""}`,
    made: JSON.stringify([list.map(({ source: { to, title }, quotes }) => [to, title, quotes]), guesses.map(({ text }) => text)]),
  };
}

/** A part of the page as it stands there. With a recital, it can be listened to. `news`: what is new about it. */
export function partHtml({ id, title, texts, html }: Part, recital: Recital | undefined, bar: (seconds: number) => string, news: string, style: string): string {
  const starts = recital ? texts.flatMap((some, i) => startsOf(some.flatMap(wordsOf), recital.words[i] ?? [])) : [];
  const seconds = recital ? recital.to - recital.from : 0;
  return `<section class="nv-part" id="${id}" style="${style}"${recital ? ` data-from="${recital.from.toFixed(2)}" data-to="${recital.to.toFixed(2)}"` : ""}>
<div class="nv-top"><h2 data-read>${markup(title, esc, () => "")}</h2>${news}${recital ? `<button type="button" class="nv-listen">Listen to this section <span>${clock(seconds)}</span></button>` : ""}</div>${recital ? `\n${bar(seconds)}` : ""}
${html}${recital ? `\n<script type="application/json">${JSON.stringify(starts.map((t) => +t.toFixed(2)))}</script>` : ""}
</section>`;
}

/** What is known of a page that was made before: when its versions came, and what each of its parts was like. */
export interface History {
  version: number;
  dates: Record<string, string>;
  /** Every part, by its name: a hash, and the version that brought it. In the version before this one, and now. */
  before: Record<string, [hash: string, since: number]>;
  now: Record<string, [hash: string, since: number]>;
  /** What was there when this version was made for the first time. */
  first: Record<string, string>;
  /** What the page was told when it was made. */
  given?: Given;
}
/** What a page can be told besides its films: its headline, the lines at its top and at its end, and whether their scripts can be read there. */
export interface Given { title?: string; note?: string; credits?: string; scripts?: boolean }
const short = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 10);

/** What people have seen of a version: how it was when it was published, whatever has been changed since then. */
const seenOf = ({ version, before, now, first }: History): History["now"] => Object.fromEntries(Object.entries(first).map(([name, hash]) => {
  const since = [now, before].find((parts) => parts[name]?.[0] === hash)?.[name][1];
  return [name, [hash, since ?? (Object.keys(before).length ? version : 1)]];
}));

/** Goes on with that history. `keys`: its versions, the newest first. `parts`: what each part is made of now. `out`: somebody may have seen this version;
 *  before that it is a draft. `open`: what has changed since. */
export function goOn(old: History | undefined, version: number, keys: string[], parts: Record<string, string>, today: string, out: boolean): { history: History; open: string[] } {
  const raised = !old || version > old.version;
  const before = !old ? {} : raised ? seenOf(old) : old.before;
  const known = Object.keys(before).length > 0;
  const now = Object.fromEntries(Object.entries(parts).map(([name, made]): [string, [string, number]] => {
    const hash = short(made);
    return [name, before[name]?.[0] === hash ? before[name] : [hash, known ? version : 1]];
  }));
  const first = raised || !out ? Object.fromEntries(Object.entries(now).map(([name, [hash]]) => [name, hash])) : old.first;
  const open = [...Object.keys(now).filter((name) => first[name] !== now[name][0]), ...Object.keys(first).filter((name) => !(name in now))];
  // of what came before the first page that is known, nobody knows when it was
  const dates = Object.fromEntries([...keys].reverse().map((key) => [key, old?.dates[key] ?? (old || key === keys[0] ? today : "")]));
  return { history: { version, dates, before, now, first }, open };
}
/** Reads it from a page that is there. */
export function historyIn(html: string): History | undefined {
  try {
    const found = JSON.parse(/<script type="application\/json" id="nv-history">(.*?)<\/script>/s.exec(html)?.[1] ?? "null") as History | null;
    return found?.now ? found : undefined;
  } catch {
    return undefined;
  }
}

/** Which version this is, large: whoever comes back sees at once that there is something new, and what. */
export function versionHtml(version: number, entries: { n: number; about: string; date: string }[], today: string): string {
  const date = (text: string) => (text ? ` <time>${esc(text)}</time>` : "");
  const [first, ...rest] = [...entries, ...(entries.some(({ n }) => n === version) ? [] : [{ n: version, about: "", date: today }])].sort((a, b) => b.n - a.n);
  return `<header class="nv-version" data-version="${version}"><b>Version ${first.n}</b>${date(first.date)}${first.about && ` <p>${markup(first.about, esc, () => "")}</p>`}${rest.length ? `\n<details><summary>Earlier versions</summary><ol>${rest.map(({ n, about, date: day }) => `<li data-n="${n}"><b>Version ${n}</b>${date(day)} <span>${markup(about, esc, () => "")}</span></li>`).join("")}</ol></details>` : ""}</header>`;
}
/** The label of something that a version has brought. Those of older versions wait for somebody who has not seen them. */
export const newsHtml = (since: number, version: number, word = "Changed"): string => (since > 1 ? ` <span class="nv-new" data-since="${since}"${since === version ? "" : " hidden"}>${word} in version ${since}</span>` : "");
