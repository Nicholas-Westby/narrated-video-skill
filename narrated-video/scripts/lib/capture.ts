// Goes through a page step by step, as a person would, and takes pictures on the way. `record.ts` films the same steps.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { Browser, type Size, type Tab, sleep } from "./browser.ts";
import { captureMayGo } from "./keep.ts";
import { UserError } from "./paths.ts";
import { type Card, type Element, type Read, type ShotInfo, TYPED, findTarget, infoPath, wherever } from "./shotinfo.ts";

/** What the page finds under a target, before it is typed into. */
type Field = { kind: "text" | "secret" | "set"; covered?: boolean } | { kind: "none"; options: string[] };
type Point = { x: number; y: number };

/** The code that calls a function in the page. An argument that is a function goes along. */
const call = <T extends unknown[]>(run: (...args: T) => unknown, ...args: NoInfer<T>) => `(${run})(${args.map((arg) => (typeof arg === "function" ? String(arg) : JSON.stringify(arg))).join()})`;

/** Runs in the page: all that a selector finds, also inside of web components. */
function every(selector: string): HTMLElement[] {
  const roots: (Document | ShadowRoot)[] = [document];
  for (const root of roots) for (const node of root.querySelectorAll("*")) if (node.shadowRoot) roots.push(node.shadowRoot);
  return roots.flatMap((root) => [...root.querySelectorAll<HTMLElement>(selector)]);
}

/** Runs in the page: what is on top at a point, also inside of web components. */
function topmost(x: number, y: number): globalThis.Element | null {
  let top = document.elementFromPoint(x, y);
  for (let next; (next = top?.shadowRoot?.elementFromPoint(x, y)) && next !== top; ) top = next;
  return top;
}

/** Runs in the page: everything visible that a viewer could be pointed at, and every word. What is hidden is not even named. */
function survey(all: typeof every, at: typeof topmost, marks: string[], hidden: string, words: string[]): Required<Pick<ShotInfo, "elements" | "words" | "unread" | "cards">> {
  const up = (node: globalThis.Element) => node.parentElement ?? (node.getRootNode() as ShadowRoot).host ?? null;
  const within = (node: globalThis.Element | null, test: (node: globalThis.Element) => boolean): boolean => !!node && (test(node) || within(up(node), test));
  const covered = (node: globalThis.Element) => !!hidden && within(node, (x) => x.matches(hidden));
  const visible = (node: globalThis.Element, r: DOMRect) => r.width > 1 && r.height > 1 && r.right > 1 && r.bottom > 1 && r.left < innerWidth && r.top < innerHeight && node.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && !covered(node);
  const place = (r: DOMRect) => ({ x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) });
  const plain = (text?: string | null) => (text ?? "").replace(/\s+/g, " ").trim();
  const veiled = (hidden ? all(hidden) : []).map((node) => ({ node, text: plain(node.innerText) })).filter(({ text }) => text);
  // longer ones first, because one can be a part of another
  const secrets = [...words, ...veiled.map(({ text }) => text).filter((text) => text.length > 2 && text.length < 200).map((text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))].sort((a, b) => b.length - a.length);
  const secret = secrets.length ? new RegExp(secrets.join("|"), "giu") : undefined;
  const own = (node: HTMLElement) => veiled.reduce((text, x) => (node.contains(x.node) ? text.replace(x.text, "***") : text), plain(node.innerText));
  const found = new Map<HTMLElement, { mark: string; inner?: boolean }>();
  for (const mark of marks) for (const node of all(mark)) found.set(node, { mark });
  for (const node of all("a,button,input,select,textarea,summary,label,h1,h2,h3,h4,th,td,li,p,img,[role],[id],[aria-label],[data-testid]")) if (!found.has(node)) found.set(node, { mark: "" });
  for (const node of all("[class]")) if (!found.has(node) && [...node.childNodes].some((child) => child instanceof Text && child.data.trim())) found.set(node, { mark: "", inner: true });
  const modal = !!document.querySelector("dialog:modal");
  const elements: Element[] = [];
  for (const [node, { mark, inner }] of found) {
    const r = node.getBoundingClientRect();
    if (r.width < 4 || r.height < 4 || !visible(node, r)) continue;
    // what lies behind an open dialog cannot be pointed at, only blurred
    const top = getComputedStyle(node).pointerEvents === "none" ? null : at(Math.min(innerWidth - 1, Math.max(0, r.x + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.y + r.height / 2)));
    const behind = !!top && ((!within(top, (x) => x === node) && !within(node, (x) => x === top)) || (top !== node && modal && !within(node, (x) => x.matches("dialog:modal"))));
    const field = node as HTMLInputElement;
    const text = plain(node.getAttribute("aria-label")) || own(node) || plain(field.placeholder || (field.type === "password" ? "" : field.value) || node.getAttribute("alt") || node.getAttribute("title"));
    if (!text && !node.id && !mark) continue;
    elements.push({ tag: node.tagName.toLowerCase(), id: node.id, classes: [...node.classList], text: (secret ? text.slice(0, 2000).replace(secret, "***") : text).slice(0, 90), mark, ...place(r), ...(behind ? { behind } : {}), ...(inner ? { inner } : {}), ...(field.placeholder && !field.value ? { empty: true } : {}) });
  }
  const read: Read[] = [];
  const keep = (text: string, r: DOMRect) => read.push([text, ...(Object.values(place(r)) as [number, number, number, number])]);
  const range = document.createRange();
  // a list that scrolls has words above and below what one sees of it. Behind a dialog nothing can be hit, but read
  const inert = modal || !!document.querySelector("[inert]");
  const shows = (node: globalThis.Element, r: DOMRect) => inert || getComputedStyle(node).pointerEvents === "none" || [[0.5, 0.5], [0.1, 0.5], [0.9, 0.5], [0.5, 0.1], [0.5, 0.9]].some(([a, b]) => (node.getRootNode() as Document | ShadowRoot).elementsFromPoint(r.x + r.width * a, r.y + r.height * b).includes(node));
  for (const root of new Set([document, ...all("*").map((node) => node.shadowRoot).filter((root) => !!root)])) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      const parent = node.parentElement ?? (root as ShadowRoot).host;
      if (!/^(script|style|noscript|template|option)$/i.test(parent.tagName)) for (const { index, 0: word } of node.data.matchAll(/\S+/g)) {
        range.setStart(node, index);
        range.setEnd(node, index + word.length);
        const r = range.getBoundingClientRect();
        if (visible(parent, r) && shows(parent, r)) keep(word, r);
      }
    }
  }
  for (const field of all("input,textarea,select") as HTMLInputElement[]) {
    const text = field instanceof HTMLSelectElement ? field.selectedOptions[0]?.text : field.type === "password" ? "" : field.value || field.placeholder;
    const r = field.getBoundingClientRect();
    if (text && visible(field, r)) keep(plain(text), r);
  }
  const unread = all("iframe,frame,object,embed,canvas").map((node) => ({ node, r: node.getBoundingClientRect() })).filter(({ node, r }) => r.width > 40 && r.height > 16 && visible(node, r)).map(({ r }) => place(r));
  // what is built alike and lies side by side: the notices on a board, the rows of a table. What belongs together stands on the same one
  const cards: Card[] = [];
  let [group, written] = [0, 0];
  for (const parent of new Set(all("*").map((node) => node.parentNode as ParentNode))) {
    if (!parent || parent.childElementCount < 2 || written > 1500) continue;
    const alike = new Map<string, globalThis.Element[]>();
    for (const child of parent.children) {
      const kind = /^(?:article|li|tr)$/i.test(child.tagName) ? child.tagName : `${child.tagName} ${child.classList[0] ?? [...child.children].map((x) => x.tagName).join()}`;
      alike.set(kind, [...(alike.get(kind) ?? []), child]);
    }
    for (const same of alike.values()) {
      const seen = same.length < 2 ? [] : same.filter((card) => visible(card, card.getBoundingClientRect())).map((card): Card => {
        const path = (node: globalThis.Element): string => (node === card ? "" : `${path(node.parentElement!)}/${node.tagName.toLowerCase()}${[...node.parentElement!.children].filter((x) => x.tagName === node.tagName).indexOf(node)}`);
        const says = (node: globalThis.Element) => /^(?:input|select|textarea)$/i.test(node.tagName) || [...node.childNodes].some((child) => child instanceof Text && child.data.trim());
        const fields = [card, ...card.querySelectorAll("*")].filter((node) => says(node) && visible(node, node.getBoundingClientRect())).map((node) => ({ path: path(node), ...place(node.getBoundingClientRect()) }));
        return { ...place(card.getBoundingClientRect()), group, fields };
      });
      if (seen.length < 2 || !seen.some(({ fields }) => fields.length > 1)) continue;
      cards.push(...seen);
      group++;
      written += seen.reduce((sum, { fields }) => sum + fields.length, 0);
    }
  }
  return { elements, words: read, unread, cards };
}

/** Runs in the page: readies the field at a point for typing. What no keyboard can fill in one go, such as a list of
 *  options or a date, is set right away. Tells as well whether `hidden` covers it. */
function ready(at: typeof topmost, x: number, y: number, text: string, hidden: string): Field {
  const node = at(x, y);
  const field = (node?.closest("select,input,textarea,[contenteditable]") ?? node?.closest("label")?.control ?? null) as HTMLInputElement | HTMLSelectElement | null;
  if (!field) return { kind: "text" };
  let covered = false;
  for (let node: globalThis.Element | null = hidden ? field : null; node && !covered; node = node.parentElement ?? (node.getRootNode() as ShadowRoot).host ?? null) covered = node.matches(hidden);
  field.focus();
  const tell = () => ["input", "change"].forEach((name) => field.dispatchEvent(new Event(name, { bubbles: true })));
  if (field instanceof HTMLSelectElement) {
    const wanted = text.trim().toLowerCase();
    const options = [...field.options];
    const option = options.find((o) => o.text.trim().toLowerCase() === wanted || o.value.toLowerCase() === wanted) ?? options.find((o) => o.text.toLowerCase().includes(wanted));
    if (!option) return { kind: "none", options: options.map((o) => o.text.trim()).slice(0, 15) };
    option.selected = true;
    tell();
    return { kind: "set", covered };
  }
  if (/^(date|time|datetime-local|month|week|color|range)$/.test(field.type)) {
    // through the prototype, because frameworks replace the setter of the element itself
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, text);
    tell();
    return { kind: "set", covered };
  }
  field.select?.();
  return { kind: field.type === "password" ? "secret" : "text", covered };
}

/** Runs in the page: scrolls to what a selector or a text names, if it is not in view yet. */
async function bring(every: (selector: string) => HTMLElement[], target: string, smooth: boolean): Promise<void> {
  const wanted = target.replace(/^["“]|["”]$/g, "").replace(/\s+/g, " ").trim().toLowerCase();
  const text = (node: globalThis.Element) => (node.getAttribute("aria-label") || (node as HTMLElement).innerText || "").replace(/\s+/g, " ").trim().toLowerCase();
  const find = () => {
    try {
      const [node] = every(target);
      if (node) return node;
    } catch {}
    const all = every("a,button,input,select,textarea,summary,label,h1,h2,h3,h4,th,td,li,p,[role]");
    return all.find((node) => text(node) === wanted) ?? all.find((node) => text(node).startsWith(wanted));
  };
  const node = find();
  const r = node?.getBoundingClientRect();
  if (!node || !r || (r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth)) return;
  node.scrollIntoView({ block: "center", behavior: smooth ? "smooth" : "instant" });
  for (let i = 0, before = NaN; smooth && i < 60; i++) {
    await new Promise((done) => setTimeout(done, 50));
    const now = node.getBoundingClientRect().top;
    if (now === before) break;
    before = now;
  }
}

/** Runs in every page and frame before anything of it is seen: whatever matches the selector, or shows the words, is a grey
 *  box, also when it comes later, is typed, or is spread over several elements. Those with the words get the attribute
 *  `mark`, and `nvHidden` is told that there was something. */
function cover(selector: string, words: string, mark: string): void {
  const sheet = new CSSStyleSheet();
  // letters in an SVG have no background that could hide them
  sheet.replaceSync(`${selector} { background: #000 !important; filter: brightness(0) invert(.8) !important; border-radius: 6px } svg :is(${selector}) { visibility: hidden !important }`);
  const wanted = words ? new RegExp(words, "giu") : undefined;
  let told = false;
  const tell = () => {
    if (!told) (globalThis as unknown as { nvHidden?: (mark: string) => void }).nvHidden?.(mark);
    told = true;
  };
  const hide = (node: globalThis.Element | null, text?: Node) => {
    let box = node?.closest("select") ?? node;
    if (text && (box === document.body || box === document.documentElement)) {
      // the page as a whole cannot become a box, but the text can get one of its own
      box = document.createElement("span");
      (text as Text).replaceWith(box);
      box.append(text);
    }
    while (box?.parentElement && getComputedStyle(box).display === "contents") box = box.parentElement;
    if (box && !box.hasAttribute(mark)) box.setAttribute(mark, "");
    tell();
  };
  const search = (root: Document | ShadowRoot) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, (node) => (/^(script|style|noscript|template)$/i.test(node.parentElement?.tagName ?? "") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT));
    const parts: { from: number; to: number; node: Node }[] = [];
    let text = "";
    while (walker.nextNode()) {
      const from = text.length;
      text += walker.currentNode.nodeValue;
      parts.push({ from, to: text.length, node: walker.currentNode });
    }
    for (const { index, 0: found } of text.matchAll(wanted!)) for (const { from, to, node } of parts) if (from < index + found.length && to > index && node.nodeValue!.trim()) hide(node.parentElement, node);
  };
  const roots = new Set<Document | ShadowRoot>();
  const watch = (root: Document | ShadowRoot) => {
    if (roots.has(root)) return;
    roots.add(root);
    const look = () => {
      for (const node of root.querySelectorAll("*")) if (node.shadowRoot) watch(node.shadowRoot);
      if (wanted) search(root);
      else if (root.querySelector(selector)) tell();
    };
    look();
    // this is told before the next picture is drawn
    new MutationObserver(look).observe(root, { childList: true, characterData: true, subtree: true });
  };
  watch(document);
  // some components keep what is in them to themselves
  const attach = globalThis.Element.prototype.attachShadow;
  globalThis.Element.prototype.attachShadow = function (this: globalThis.Element, init) {
    const root = attach.call(this, init);
    watch(root);
    return root;
  };
  const each = () => {
    for (const root of roots) {
      // some pages replace the whole list
      if (!root.adoptedStyleSheets.includes(sheet)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
      if (wanted) for (const field of root.querySelectorAll<HTMLInputElement>("input,textarea")) {
        if ((field.value || field.placeholder).search(wanted) >= 0) hide(field);
        else if (field.getAttribute(mark) === "") field.removeAttribute(mark);
      }
    }
    requestAnimationFrame(each);
  };
  each();
}

/** Runs in any page: whether this is a selector, and not words that happen to read like one. Shells take quotes away, so
 *  a name may well come without them. */
function selects(value: string): boolean {
  try {
    document.createDocumentFragment().querySelector(value);
  } catch {
    return false;
  }
  const tags = value.replace(/\[[^\]]*\]|"[^"]*"/g, "").match(/(?<![\w.#:-])[a-z][\w-]*/gi) ?? [];
  return tags.every((tag) => tag === tag.toLowerCase() && (tag.includes("-") || /^(svg|g|path|text|image|use|circle|rect)$/.test(tag) || !(document.createElement(tag) instanceof HTMLUnknownElement)));
}

/** Runs in the page: a mouse pointer that viewers can see, because a browser without a window has none. It walks from
 *  one point to another, or presses where it stands. */
async function pointer(from: Point, to: Point, ms: number, press: boolean): Promise<void> {
  const name = "nv-pointer";
  let hand = document.querySelector<HTMLElement>(name);
  const draw = (tag: string, attributes: Record<string, string>) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag) as SVGElement;
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    return node;
  };
  if (!hand) {
    hand = document.createElement(name);
    hand.popover = "manual";
    Object.assign(hand.style, { position: "fixed", inset: "0 auto auto 0", margin: "0", padding: "0", border: "0", width: "0", height: "0", overflow: "visible", background: "none", pointerEvents: "none" });
    const picture = draw("svg", { width: "60", height: "60", viewBox: "-30 -30 60 60" });
    Object.assign(picture.style, { position: "absolute", left: "-30px", top: "-30px", overflow: "visible" });
    picture.append(draw("circle", { r: "20", fill: "none", stroke: "#ff3b6b", "stroke-width": "4", opacity: "0" }), draw("path", { d: "M0 0v25l6-5.500 4 9 4.500-2-4-8.500h8z", fill: "#111", stroke: "#fff", "stroke-width": "2", "stroke-linejoin": "round" }));
    // in a room of its own: what the page says about its pictures is not meant for this one
    hand.attachShadow({ mode: "open" }).append(picture);
    document.documentElement.append(hand);
  }
  // a dialog that has opened meanwhile lies on top of everything but the latest popover
  hand.togglePopover(false);
  hand.togglePopover(true);
  const [ring, arrow] = hand.shadowRoot!.firstElementChild!.children;
  if (press) {
    ring.animate([{ transform: "scale(.3)", opacity: 0.9 }, { transform: "scale(1.5)", opacity: 0 }], { duration: 480, easing: "ease-out" });
    await arrow.animate([{ transform: "scale(1)" }, { transform: "scale(.8)" }, { transform: "scale(1)" }], { duration: 180 }).finished;
    return;
  }
  const at = ({ x, y }: Point) => ({ transform: `translate(${x}px, ${y}px)` });
  await hand.animate([at(from), at(to)], { duration: ms, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" }).finished;
}

export interface CaptureOptions extends Size { signedIn?: boolean }
export type Tell = (line: string) => void;
/** What has to be so before anything of the page is seen, wherever it stands among the steps. */
export const first = (step: string) => /^(hide|mark)=/.test(step);

export const urlOf = (address: string) => (/^[a-z][\w+.-]*:/i.test(address) && !/^[a-z]:[\\/]/i.test(address) ? address : existsSync(address) ? pathToFileURL(resolve(address)).href : `https://${address}`);

/** Opens `address` and goes through the steps in order. Tells one line for each picture as soon as it is taken. Returns what
 *  takes everything out of a text that nobody may read: see `Visit.clean`. */
export async function capture(address: string, steps: string[], options: CaptureOptions, tell: Tell): Promise<Clean> {
  const pictures = steps.filter((step) => /\.png$/i.test(step) && !step.includes("="));
  if (!pictures.length) pictures.push("shot.png");
  pictures.forEach(captureMayGo);
  const browser = await Browser.start(["--mute-audio"], options.signedIn);
  let visit: Visit | undefined;
  try {
    const tab = await browser.tab(options);
    visit = new Visit(tab, options, tell);
    const all = steps.includes(pictures[0]) ? steps : [...steps, ...pictures];
    for (const step of all.filter(first)) await visit.take(step);
    await tab.goto(urlOf(address));
    await tab.settle();
    for (const step of all.filter((step) => !first(step))) await visit.take(step);
    visit.end();
    return visit.clean;
  } catch (error) {
    throw visit?.cleaned(error) ?? error;
  } finally {
    await browser.close();
  }
}

export type Clean = (text: string) => string;
/** `type=#password=secret` without the secret. */
const masked = (step: string) => step.replace(/^(\w+=)(.*)$/s, (_, verb: string, value: string) => `${verb}${value.replace(TYPED, "$1=***")}`);
/** An address as people read it: "Ana%20Lee" and "Ana+Lee" are "Ana Lee". */
const readable = (text: string) => text.replace(/\+/g, " ").replace(/(%[\da-f]{2})+/gi, (code) => Buffer.from(code.replaceAll("%", ""), "hex").toString("utf8"));

/** What a recording knows about its steps: when each one began, in seconds, and where everything was after it. */
export interface Film { t: () => number; steps: { t: number; step: string }[]; states: { t: number; elements: Element[] }[] }

/** One visit to a page: what has been marked, hidden and told so far, and where the pointer is. */
export class Visit {
  private tab: Tab;
  private size: Size;
  private tell: Tell;
  /** Set while the page is being filmed. The steps then take the time that a viewer needs to follow them. */
  film?: Film;
  /** Steps that typed into a password field, or into one that is covered; and patterns of what they typed. */
  private secret = new Set<string>();
  private typed: string[] = [];
  private marks: string[] = [];
  /** `words` is a pattern, or "" where the selector alone says what is meant. */
  private hidden: { step: string; selector: string; words: string; mark: string; seen: boolean }[] = [];
  private told = new Set<string>();
  /** What stood in each field when the last picture was taken. */
  private values = new Map<string, string>();
  private at: Point;
  private pointing = false;

  constructor(tab: Tab, size: Size, tell: Tell) {
    this.tab = tab;
    this.size = size;
    this.tell = tell;
    this.at = { x: size.width * 0.7, y: size.height * 0.8 };
    tab.received = (mark) => {
      for (const each of this.hidden) if (each.mark === mark) each.seen = true;
    };
  }

  /** A step, an address or a message without the words that are hidden and without what was typed in secret: `***`. All that
   *  is printed or kept has to go through here. */
  clean: Clean = (text) => {
    const patterns = [...this.hidden.map(({ words }) => words), ...this.typed].filter(Boolean).sort((a, b) => b.length - a.length);
    const plain = this.secret.has(text) ? masked(text) : text;
    if (!patterns.length) return plain;
    const all = new RegExp(patterns.join("|"), "giu");
    // an address may write them in its own way; then only its beginning stays
    return plain.replace(all, "***").replace(/\S*(?:%[\da-f]{2}|\+)\S*/gi, (part) => (readable(part).search(all) < 0 ? part : `${/^(?:\w+=)?(?:https?:\/\/[^/\s]+\/)?/.exec(part)![0]}***`));
  };

  cleaned(error: unknown): unknown {
    if (error instanceof Error) [error.message, error.stack] = [this.clean(error.message), this.clean(error.stack ?? "")];
    return error;
  }

  async look(): Promise<ShotInfo> {
    const { tab, hidden, size: { width, height, scale } } = this;
    const words = [...hidden.map((x) => x.words), ...this.typed].filter(Boolean);
    const secret = (text: string) => words.some((word) => new RegExp(word, "iu").test(text));
    const [url, title] = [await tab.run<string>("location.href"), await tab.run<string>("document.title")];
    return { url: secret(readable(url)) ? new URL(url).origin : url, title: secret(title) ? "" : title, width, height, scale, ...(await tab.run<ReturnType<typeof survey>>(call(survey, every, topmost, this.marks, hidden.map(({ selector }) => selector).join(), words))) };
  }

  /** Tells what is only known now. */
  end(): void {
    // the words themselves are not repeated: this line may end up in a log
    this.hidden.forEach(({ step, words, seen }, i) => {
      if (!seen) this.tell(`W ${words ? `hide=${step.replace(/^hide=["“']?/, "").slice(0, 1)}***${this.hidden.length > 1 ? ` (hide= number ${i + 1})` : ""}` : step}: that was nowhere on the page, so nothing was hidden. Is it spelled like that?`);
    });
    for (const note of this.tab.notes) this.tell(note);
  }

  /** The names that a script can use for what is on the page: at first what one would point at, later only what was
   *  not there before. */
  names({ elements, words = [] }: ShotInfo, file: string): string {
    const { told, values } = this;
    const first = !told.size;
    const name = (e: Element) => e.mark || (e.id ? `#${e.id}` : "") + (e.text ? `${e.id ? " " : ""}"${e.text.slice(0, 32)}"` : "");
    const useful = elements.filter((e) => !e.behind && !e.inner && (told.size > 0 || e.mark || /^(a|button|input|select|textarea|summary|h1|h2|h3)$/.test(e.tag)));
    const names = [...new Set(useful.map(name))].filter((text) => text && !told.has(text));
    const text = `${told.size ? "new " : ""}targets: ${names.slice(0, 22).join(", ") || "none"}${names.length > 22 ? `, ... ${names.length - 22} more in ${file}` : ""}`;
    for (const e of elements) told.add(name(e));
    // what now stands in a field is no new target, but it is what a script can keep
    const filled = elements.flatMap((e) => {
      const value = /^(?:input|select|textarea)$/.test(e.tag) && !e.empty ? words.find(([, x, y, w, h]) => x === e.x && y === e.y && w === e.w && h === e.h)?.[0] : undefined;
      const field = e.mark || (e.id && `#${e.id}`);
      if (!value || !field || values.get(field) === value) return [];
      values.set(field, value);
      if (names.includes(name(e)) && name(e).includes(`"${value.slice(0, 32)}"`)) return [];
      return [`${field} ${this.clean(`"${value.slice(0, 32)}"`)}`];
    });
    return first || !filled.length ? text : `${text}\n  now: ${filled.slice(0, 12).join(", ")}`;
  }

  /** The middle of what `target` names, scrolled into view when it has to be. */
  private async middle(target: string): Promise<Point> {
    const { tab, film } = this;
    for (let tries = 0; ; tries++) {
      if (!/^\d/.test(target)) await tab.run(call(bring, every, target, Boolean(film)));
      let found = findTarget(await this.look(), target);
      if (typeof found === "string") {
        const exact = await tab.run<{ x: number; y: number; w: number; h: number } | null>(`(() => { try { const r = (${every})(${JSON.stringify(target)})[0]?.getBoundingClientRect(); return r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null; } catch { return null; } })()`);
        // while it is filmed, a page is not given time to settle; so what is not there yet gets up to 8 s
        if (!exact && film && tries < 60) {
          await sleep(100);
          continue;
        }
        if (!exact) throw new UserError(`step "${target}": ${found}`);
        found = exact;
      }
      return { x: found.x + found.w / 2, y: found.y + found.h / 2 };
    }
  }

  private mouse(type: string, at: Point, more = {}): Promise<unknown> {
    return this.tab.send("Input.dispatchMouseEvent", { type, ...at, ...more });
  }

  private async move(to: Point): Promise<void> {
    const { at, film, tab } = this;
    if (film) {
      const distance = Math.hypot(to.x - at.x, to.y - at.y);
      const ms = Math.round(Math.min(900, 280 + distance * 0.8));
      const walk = tab.run(call(pointer, at, to, ms, false));
      // the page is told as well, for whatever lights up on the way
      for (let i = 1; i < ms / 50; i++) {
        const p = (i * 50) / ms;
        const eased = p * p * (3 - 2 * p);
        await this.mouse("mouseMoved", { x: at.x + (to.x - at.x) * eased, y: at.y + (to.y - at.y) * eased });
        await sleep(45);
      }
      await walk;
      this.pointing = true;
    }
    this.at = to;
    await this.mouse("mouseMoved", to);
  }

  private async click(to: Point): Promise<void> {
    await this.move(to);
    if (this.film) await this.tab.run(call(pointer, to, to, 0, true));
    await this.mouse("mousePressed", to, { button: "left", clickCount: 1 });
    await this.mouse("mouseReleased", to, { button: "left", clickCount: 1 });
  }

  private async type(step: string, value: string): Promise<void> {
    const { tab, film } = this;
    const [, target, text] = TYPED.exec(value) ?? [];
    if (!target) throw new UserError(`step "${step}": write type=TARGET=TEXT`);
    const at = await this.middle(target);
    if (film) await this.move(at);
    // letter by letter, a hidden word could be read until it is complete
    for (const { words, mark } of this.hidden) if (words && new RegExp(words, "iu").test(text)) await tab.run(`(${topmost})(${at.x}, ${at.y})?.closest("input,textarea,select,[contenteditable]")?.setAttribute("${mark}", "typed")`);
    const covers = this.hidden.map(({ selector }) => selector).join();
    let field = await tab.run<Field>(call(ready, topmost, at.x, at.y, text, covers));
    if (field.kind === "secret" || (field.kind !== "none" && field.covered)) {
      this.secret.add(step);
      // a single letter is everywhere
      if (text.trim().length > 2) this.typed.push(wherever(text));
    }
    if (field.kind === "none") throw new UserError(`step "${step}": no such option. There are: ${field.options.join(", ")}`);
    if (field.kind === "set") return;
    await this.click(at); // some fields open or change when they are clicked
    field = await tab.run<Field>(call(ready, topmost, at.x, at.y, "", ""));
    if (field.kind === "secret") this.secret.add(step);
    if (!film) return void (await tab.send("Input.insertText", { text }));
    for (const letter of text) {
      await tab.send("Input.insertText", { text: letter });
      await sleep(Math.min(75, 3500 / text.length));
    }
  }

  private async hide(step: string, value: string): Promise<void> {
    const { tab, hidden } = this;
    const words = value.replace(/^["“'](.*)["”']$/, "$1").trim();
    if (!words) throw new UserError(`step "${step}": write hide=SELECTOR or hide=WORDS`);
    const css = words === value && (await tab.run<boolean>(call(selects, value)));
    const mark = `data-nv-hidden${hidden.length}`;
    const each = { step, selector: css ? value : `[${mark}]`, words: css ? "" : wherever(words), mark, seen: false };
    hidden.push(each);
    await tab.everywhere(call(cover, each.selector, each.words, mark), "nvHidden");
  }

  private async scroll(value: string): Promise<void> {
    const { tab, film } = this;
    if (!/^-?\d+$/.test(value)) await this.middle(value);
    else if (!film) await tab.run(`scrollBy({ top: ${value}, behavior: "instant" })`);
    else await tab.run(`(async () => { scrollBy({ top: ${value}, behavior: "smooth" }); for (let i = 0, before = NaN; i < 60 && scrollY !== before; i++) { before = scrollY; await new Promise((done) => setTimeout(done, 60)); } })()`);
  }

  async take(step: string): Promise<void> {
    const { tab, film } = this;
    const [, verb = "", value = ""] = /^(\w+)=(.*)$/s.exec(step) ?? [];
    if (!verb && /\.png$/i.test(step)) {
      const info = await this.look();
      const { data } = await tab.send<{ data: string }>("Page.captureScreenshot", { format: "png" });
      mkdirSync(dirname(resolve(step)), { recursive: true });
      writeFileSync(step, Buffer.from(data, "base64"));
      writeFileSync(infoPath(step), JSON.stringify(info));
      return this.tell(`${step}  ${this.clean(`"${info.title.slice(0, 50)}"  ${this.names(info, infoPath(step))}`)}`);
    }
    if (verb === "mark") return void this.marks.push(value);
    if (verb === "hide") return this.hide(step, value);
    film?.steps.push({ t: film.t(), step });
    if (verb === "click") await this.click(await this.middle(value));
    else if (verb === "hover") await this.move(await this.middle(value));
    else if (verb === "press") {
      const code = { Enter: 13, Tab: 9, Escape: 27, Backspace: 8, " ": 32, ArrowDown: 40, ArrowUp: 38, ArrowLeft: 37, ArrowRight: 39 }[value] ?? 0;
      for (const type of ["keyDown", "keyUp"]) await tab.send("Input.dispatchKeyEvent", { type, key: value, code: value === " " ? "Space" : value, windowsVirtualKeyCode: code, ...(type === "keyDown" && (value === "Enter" || value === " ") ? { text: value === "Enter" ? "\r" : " " } : {}) });
    } else if (verb === "goto") {
      await tab.goto(new URL(value, await tab.run<string>("location.href")).href).catch((error: Error) => {
        throw new UserError(`step "${step}": ${error.message}`);
      });
    } else if (/^(type|fill|select)$/.test(verb)) await this.type(step, value);
    else if (verb === "scroll") await this.scroll(value);
    else if (verb === "wait") {
      if (/^\d+$/.test(value)) await sleep(Math.min(film ? 600_000 : 20_000, +value));
      else if (!(await tab.run(`(async () => { for (let i = 0; i < ${film ? 250 : 100}; i++) { if (document.querySelector(${JSON.stringify(value)})) return true; await new Promise((d) => setTimeout(d, 100)); } return false; })()`))) throw new UserError(`step "${step}": nothing matched within ${film ? 25 : 10} s`);
    } else throw new UserError(`unknown step "${step}": use click= type= press= hover= scroll= wait= goto= mark= hide= or a FILE.png`);
    if (!film) return tab.settle();
    await tab.arrive();
    // another page has come without it
    if (this.pointing) await tab.run(call(pointer, this.at, this.at, 0, false));
    film.states.push({ t: film.t(), elements: (await this.look()).elements });
  }
}
