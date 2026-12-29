// `nv page`: a folder with a web page around one or more videos, ready to be published as a Claude artifact or
// opened from disk. The transcript is plain text that no script ever touches, so readers can select it and
// comment on it while the video plays; the spoken word is marked with a highlight range, which leaves the page alone.
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { basename, join, resolve } from "node:path";
import { createSurface } from "./canvas.ts";
import { Composer, lookOf } from "./compose.ts";
import { goalOf, rests } from "./dial.ts";
import type { Layer } from "./effects.ts";
import { run } from "./ffmpeg.ts";
import { MADE, pageMayGo, signed } from "./keep.ts";
import { moments } from "./lint.ts";
import { TRACKS, tracksIn } from "./music.ts";
import { clean } from "./script.ts";
import { turns } from "./scenes/race.ts";
import { type Listed, lettersIn, listSources, marksBehind, numberOf } from "./sources.ts";
import { type Given, type Part, type Place, type Shown as Picture, clock, esc, explain, firstSaid, goOn, historyIn, idsOf, newsHtml, partHtml, sectionParts, sourcesPart, termsPart, versionHtml } from "./parts.ts";
import type { Reading, Recital } from "./recite.ts";
import { historyOf, spoken } from "./sections.ts";
import type { Plan } from "./timeline.ts";
import { slipsOf } from "./later.ts";
import { stays } from "./overlay.ts";
import { TUNES } from "./tunes.ts";
import type { Rect, Scene, Term, Video } from "./types.ts";
import { type Look, looksOf } from "./views.ts";

const part = (name: string) => readFileSync(join(import.meta.dirname, "..", "page", name), "utf8").trim();
/** The player's script as browsers read it: types and the gaps they leave are gone, comments stay. */
function script(): string {
  const { emitWarning } = process;
  process.emitWarning = () => {}; // "experimental": it has been the same since Node 22.13
  const code = stripTypeScriptTypes(part("player.ts"));
  process.emitWarning = emitWarning;
  return code.replace(/(\S) {2,}/g, "$1 ").replace(/ +([,;)=])/g, (_, c: string) => (c === "=" ? " =" : c)).replace(/[ \t]+$/gm, "");
}

/** A finished film. `own`: what each of its scenes looks like, as the build names it. */
export interface Made { video: Video; plan: Plan; file: string; own?: string[] }
const SPEEDS = [1, 1.25, 1.5, 1.75, 2, 2.5];
const THUMB = 320;
/** Text in which [words](https://...) are links. */
const rich = (text: string) => esc(text).replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>');

interface Shown { label: string; url: string; from: number; to: number; corner: string }

/** What viewers do themselves before a tutorial goes on. */
interface Step { title: string; from: number; stop: number; /** Where it goes on afterwards, if not right there. */ go?: number; listing: number }
const listed = ({ kind }: Scene) => kind === "code" || kind === "terminal";

/** The steps of a film: the silences that belong to the viewers. In a tutorial, every other scene that shows what to do is one, too, or
 *  else, without any screen, the steps of its lists: each stops when all of it has been said. */
function stepsOf({ video, plan }: Made): Step[] {
  const listings = video.scenes.filter(listed);
  const own = video.scenes.flatMap((scene) => (scene.yours ?? []).map(({ t, end, label }, i, all) => ({ title: label || scene.title, from: i ? all[i - 1].end : scene.start, stop: t + 0.1, go: end, listing: listings.indexOf(scene) })));
  if (video.settings.type !== "tutorial") return own;
  return [...own, ...stopsOf(video.scenes.filter(({ yours }) => !yours), listings, plan)].sort((a, b) => a.stop - b.stop);
}

function stopsOf(scenes: Scene[], listings: Scene[], plan: Plan): Step[] {
  const shown = scenes.filter((scene) => listed(scene) || scene.kind === "clip" || (scene.kind === "shot" && scene.items.some(({ verb }) => /^(?:click|keep|check)$/.test(verb!))));
  if (shown.length) return shown.map((scene) => ({ title: scene.title, from: scene.start, stop: scene.end - 0.2, listing: listings.indexOf(scene) }));
  return scenes.filter(({ kind }) => kind === "steps").flatMap((scene) => {
    let from = scene.start;
    return scene.items.map((item, i) => {
      const next = scene.items[i + 1]?.cue;
      const over = next === undefined ? undefined : plan.words.findLast(({ s, e, w }) => s > item.cue && e <= next && /[.!?…]["”’)]*$/.test(w));
      const step = { title: item.label || item.icon, from, stop: next === undefined ? scene.end - 0.2 : over ? over.e + 0.15 : next - 0.1, listing: -1 };
      from = step.stop + 0.1;
      return step;
    });
  });
}

/** The moment of a scene that its small picture shows: the last one, or, where something is asked or to be done, the one before that is solved. */
export const stillOf = (scene: Scene): number => {
  const { edit, answer, end, yours, kind } = scene;
  return yours ? yours[0].t : edit ? edit.t - 0.5 : kind === "question" && answer ? answer - 0.3 : (moments(scene).at(-1) ?? end - 0.1);
};

/** The picture that stands for the film until somebody plays it, and in lists: at {poster}, or when its first scene is complete. */
export const posterOf = ({ scenes }: Video): number => scenes.find(({ poster }) => poster !== undefined)?.poster ?? stillOf(scenes[0]);

/** One stop alone is not worth a button, unless the script asks for it. */
const canWait = (steps: Step[]) => steps.length > 1 || steps.some(({ go }) => go);

/** Over the controls, so that all of the picture can be seen: whoever does it at the same time needs both hands, and no film that runs away. */
const turn = ({ title, from, stop, go, listing }: Step) => `<div class="nv-step" role="group" aria-label="Your turn" data-stop="${stop.toFixed(2)}"${go ? ` data-go="${go.toFixed(2)}"` : ""} data-end="${(stop + 0.9).toFixed(2)}" hidden><b>Your turn${title ? `: ${esc(title)}` : ""}</b>${listing < 0 ? "" : `<button type="button" class="nv-copy" data-listing="${listing}">Copy</button>`}<button type="button" class="nv-again" data-t="${from.toFixed(2)}">Show it again</button><button type="button" class="nv-on-with-it">Done</button></div>`;

/** Code and commands as text, to read, to copy and to comment on. The style sheet draws the prompt, so that nobody copies it. */
function listing(scene: Scene): string {
  if (!listed(scene)) return "";
  const { kind, items, code } = scene;
  const text = kind === "code" ? `<code>${esc(code.lines.join("\n"))}</code>` : items.map(({ label, prompt, lines }) => [`<code data-prompt="${esc((prompt ?? "$").trim())}">${esc(label)}</code>`, ...(lines![1] > lines![0] ? [`<samp>${esc(code.lines.slice(lines![0], lines![1]).join("\n"))}</samp>`] : [])].join("\n")).join("\n");
  return `<div class="nv-code"><pre>${text}</pre><button type="button" class="nv-copy">Copy</button></div>`;
}

/** The switch between all of the picture and one part of it: under the film, where it hides nothing. Before and after its time it leads there. */
const views = ({ from, to, floor, views }: Look) => `<div class="nv-views" role="group" aria-label="View" data-from="${from.toFixed(2)}" data-to="${to.toFixed(2)}" data-floor="${floor.toFixed(4)}" data-views="${esc(JSON.stringify(views.map(({ track, ground }) => [ground, track.map(([t, ...box]) => [+t.toFixed(2), ...box.map((share) => +share.toFixed(4))])])))}"><button type="button" class="nv-soon">From ${clock(from)} on, choose what to look at</button><span class="nv-look">Look at</span>${["All", ...views.map(({ name }) => name)].map((name, i) => `<button type="button" aria-pressed="${!i}">${esc(name)}</button>`).join("")}</div>`;

/** When each link shows, and in which corner of the picture nothing lies under it for all that time; "" if there is
 *  no such corner, and then it only lights up below the video. */
async function placeLinks({ video, plan }: Made): Promise<Shown[]> {
  const links = video.scenes.flatMap((scene) => scene.links.map((link) => ({ label: link.label, url: link.url, from: link.t, to: link.word < 0 ? scene.end : Math.min(plan.duration, Math.max(scene.end, link.t + 6)), corner: "" })));
  if (!links.length) return [];
  const composer = await Composer.open(video, plan, Math.round(video.width / 4), Math.round(video.height / 4));
  const { width: W, height: H } = video;
  const k = W / Math.min(900, W / 2.1); // the picture is about 900 px wide on the page
  for (const link of links) {
    const [w, h] = [Math.min(W * 0.46, (link.label.length * 7.8 + 56) * k), 40 * k];
    const [mx, my] = [W * 0.02, H * 0.03];
    const corners: Record<string, Rect> = { tr: { x: W - w - mx, y: my, w, h }, br: { x: W - w - mx, y: H - h - my, w, h }, tl: { x: mx, y: my, w, h }, bl: { x: mx, y: H - h - my, w, h } };
    const taken = new Set(links.filter((x) => x !== link && x.corner && x.from < link.to && link.from < x.to).map((x) => x.corner));
    for (let i = 0; i <= 24; i++) {
      composer.draw(link.from + ((link.to - link.from - 0.05) * i) / 24);
      for (const d of composer.pen.drawn) for (const [name, r] of Object.entries(corners)) if (d.alpha > 0.15 && d.x < r.x + r.w && d.x + d.w > r.x && d.y < r.y + r.h && d.y + d.h > r.y) taken.add(name);
    }
    link.corner = Object.keys(corners).find((name) => !taken.has(name)) ?? "";
  }
  return links;
}

/** A button exactly over each slip that says when an answer comes. The film shows the slip itself, so the button has no words of its own, but on a telephone,
 *  where those in the film are too small. */
async function placeSlips({ video, plan }: Made): Promise<string> {
  const all = slipsOf(video).filter(({ leads }) => leads.t !== undefined);
  if (!all.length) return "";
  const composer = await Composer.open(video, plan, Math.round(video.width / 4), Math.round(video.height / 4));
  const share = (part: number, whole: number) => `${((part / whole) * 100).toFixed(2)}%`;
  const buttons = all.map(({ t, says: [text, time] = [], leads, scene }) => {
    composer.draw(Math.min(t + 0.5, scene.end - 0.4));
    const { W, H, drawn } = composer.pen;
    const boxes = drawn.filter(({ layer }) => layer === "slip");
    const [x, y, right, bottom] = [Math.min(...boxes.map(({ x }) => x)), Math.max(0, Math.min(...boxes.map(({ y }) => y))), Math.max(...boxes.map(({ x, w }) => x + w)), Math.max(...boxes.map(({ y, h }) => y + h))];
    const to = Math.min(t + stays({ says: [text, time] }), all.find((next) => next.t > t)?.t ?? Infinity, scene.end);
    return `<button type="button" class="nv-slip" data-from="${(t + 0.1).toFixed(2)}" data-to="${(to - 0.1).toFixed(2)}" data-go="${leads.t!.toFixed(2)}" style="--x:${share(x, W)};--y:${share(y, H)};--wide:${share(right - x, W)};--high:${share(bottom - y, H)}" data-when="at ${time}" data-what="${esc(text!)}" aria-label="${esc(`At ${time}: ${text}. Go there`)}" title="Go there. A button leads back"></button>`;
  });
  composer.close();
  return `${buttons.join("")}<div class="nv-return" hidden><button type="button" class="nv-home"></button><button type="button" class="nv-stay" aria-label="Stay here" title="Stay here">×</button></div>`;
}

/** What viewers can turn in a scene: every stop is a moment of the film. Its words are drawn by the style sheet, so that turning
 *  it changes nothing in the text that people comment on. */
function dial(scene: Scene, fps: number): string {
  const race = scene.kind === "race" && scene.dial?.name !== "off";
  const stops = race ? turns(scene, fps) : scene.dial?.stops.length ? rests(scene) : [];
  if (stops.length < 2) return "";
  const goal = goalOf(stops.map(({ says }) => says), scene.dial?.goal, scene.opts.unit);
  const name = scene.dial?.name || (race ? "Time" : scene.title);
  return `<div class="nv-dial" data-stops="${esc(JSON.stringify(stops.map(({ t, says }) => [+t.toFixed(2), says])))}"${goal >= 0 ? ` data-goal="${goal}" data-near="${race ? 2 : 0}"` : ""}><label>${esc(name)} <input class="nv-seek" type="range" min="0" max="${stops.length - 1}" step="1" value="0" aria-valuetext="${esc(stops[0].says)}"></label><output data-says="${esc(stops[0].says)}"></output><button type="button" class="nv-back" disabled>Back to the film</button>${scene.dial?.task ? `<div class="nv-try">${esc(scene.dial.task)}</div>` : ""}</div>`;
}

/** The title of a scene; a corrected sentence with its correction. */
const headline = ({ title, edit }: Scene) => (edit ? `${esc(edit.before)}${edit.old && `<del>${esc(edit.old)}</del>`}${edit.old && edit.now && " "}${edit.now && `<ins>${esc(edit.now)}</ins>`}${esc(edit.tail)}` : esc(title));

/** The number of a source, or a question mark for what was worked out: behind its word, for the eye alone. */
const mark = (id: string, { sources }: Video, list: Listed[]) => {
  const source = sources.find((x) => x.id === id);
  const n = source && numberOf(list, source);
  return n ? `<a href="#source-${n}" aria-label="Source ${n}">${n}</a>` : id === "?" ? '<a href="#worked-out" aria-label="Worked out, not from a source">?</a>' : "";
};

/** What the page knows that a film does not: numbers of sources, words that are explained, and which scenes are new. */
interface Known { list: Listed[]; terms: Term[]; news(scene?: Scene): string }

/** What is said in each scene, as HTML, with links at the words that name them, and the numbers of its sources behind those that need them. */
function transcript({ video, plan }: Made, { list, terms, news }: Known = { list: [], terms: [], news: () => "" }): { html: string; starts: number[]; scenes: Video["scenes"] } {
  const starts: number[] = [];
  const scenes = video.scenes.filter((scene, i) => {
    const next = video.scenes[i + 1]?.start ?? Infinity;
    return scene.clip || plan.words.some((word) => word.s >= scene.start && word.s < next);
  });
  const html = scenes.map((scene, n) => {
    const said = plan.words.map((word, i) => ({ ...word, i })).filter((word) => word.s >= scene.start && word.s < scene.end);
    const behind = marksBehind(scene, said.map(({ w }) => w));
    const [first] = said;
    let [html, text] = ["", ""];
    let until = -1;
    let speaker: string | undefined = "";
    // what a slip says is not spoken: it stands below the words with which it comes
    const slips = slipsOf(video).filter((slip) => slip.scene === scene);
    const close = (t = Infinity) => {
      // the player leaves the name out when it counts the words
      if (text) html += `<p>${speaker ? `<b>${esc(speaker)}:</b> ` : ""}${text}</p>`;
      text = "";
      while (slips.length && slips[0].t < t - 0.2) {
        const { says: [what, time] = [], leads } = slips.shift()!;
        html += `<div class="nv-later">${time ? `<button type="button" data-go="${leads.t!.toFixed(2)}">at ${time}</button> ` : ""}${esc(what)}</div>`;
      }
    };
    // what is heard in a recording is not in <p>: only the narrator's words are counted and lit up there
    const { clip } = scene;
    const told = (parts: NonNullable<typeof clip>["parts"]) => {
      const quotes = clip!.quotes.filter((quote) => parts.some(({ from, to }) => quote.from < to && quote.to > from));
      const seconds = Math.round(parts.reduce((sum, { from, to }) => sum + (to - from) / clip!.speed, 0));
      return `<div class="nv-clip">${quotes.length ? quotes.map((quote) => esc(`“${quote.text}”`)).join(" ") : `${clip!.picture ? "A recording" : "A sound"} plays (${seconds} ${seconds === 1 ? "second" : "seconds"}).`}</div>`;
    };
    const heard = !clip || clip.sound === "off" ? [] : clip.sound === "on" ? clip.parts.map((part) => ({ start: part.start, html: told([part]) })) : [{ start: Infinity, html: told(clip.parts) }];
    for (const { w, s, i, who } of said) {
      while (heard.length && s >= heard[0].start) {
        close(s);
        html += heard.shift()!.html;
      }
      if (who !== speaker) close(s);
      speaker = who;
      const link = scene.links.find((x) => x.word === i);
      starts.push(+s.toFixed(2));
      if (text) text += " ";
      if (link) {
        text += `<a href="${esc(link.url)}">`;
        until = i + clean(link.label).split(/\s+/).length - 1;
      }
      text += esc(w.replace(/\s+/g, "\u00A0"));
      if (i === until) text += "</a>";
      const marks = behind[i - first.i].map((id) => mark(id, video, list)).filter(Boolean);
      if (marks.length) text += `<sup class="nv-src">${marks.join(" ")}</sup>`;
    }
    close();
    html += heard.map((clip) => clip.html).join("");
    // what can be chosen is not spoken, but somebody may want to comment on it
    if (scene.kind === "question") html = `<div class="nv-options">${scene.items.map((item, i) => `<span>${"ABCDEF"[i]}. ${esc(item.label || item.icon)}</span>`).join(" ")}</div>${html}`;
    html += listing(scene) + dial(scene, video.settings.fps);
    return `<li><button type="button" data-t="${scene.start.toFixed(2)}" style="--i:${n}" aria-label="Play from ${clock(scene.start)}"><span>${clock(scene.start)}</span></button><div>${scene.title ? `<h3>${headline(scene)}</h3>` : ""}${news(scene)}${html}</div></li>`;
  }).join("\n");
  return { html: explain(html, terms), starts, scenes };
}

const ICONS = {
  again: '<svg class="nv-i-again" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.500 8.500A7.800 7.800 0 1 1 4.200 13M4.500 3.500v5.500H10" fill="none" stroke="currentColor" stroke-width="2.6"/></svg>',
  play: '<svg class="nv-i-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.500z"/></svg>',
  pause: '<svg class="nv-i-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',
  grow: '<svg class="nv-i-grow" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>',
  text: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>',
  shrink: '<svg class="nv-i-shrink" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>',
};

/** Where one goes from here when a film is over: small, then large. */
interface Onward { name: string; small: string; large: string }
const onward = ({ name, small, large }: Onward) => `<a class="nv-next" href="#${name}"><img src="${name}.jpg" alt="" loading="lazy"><span><small>${esc(small)}</small> <b>${esc(large)}</b></span></a>`;

const speeds = `<div class="nv-speed" role="group" aria-label="Speed">${SPEEDS.map((x) => `<button type="button" data-speed="${x}" aria-pressed="${x === 1}">${x}x</button>`).join("")}</div>`;
/** The controls of something that is only heard: those of a film, as far as there is something to control. */
const bar = (seconds: number) => `<div class="nv-bar" hidden><button type="button" class="nv-round nv-play" aria-label="Play">${ICONS.play}${ICONS.pause}</button><input class="nv-seek" type="range" min="0" max="${seconds.toFixed(2)}" step="0.05" value="0" aria-label="Position"><span class="nv-time">0:00 / ${clock(seconds)}</span>${speeds}</div>`;

/** One video with its controls, links and transcript. It needs STYLE and SCRIPT once per page, and nothing else. */
async function player(made: Made, heading: "h1" | "h2" | "", { note = "", nth = "", next, script = "", since = 1, mixes = [], ...known }: Known & { note?: string; nth?: string; next?: Onward; script?: string; since?: number; mixes?: Mix[] }): Promise<{ html: string; seconds: number }> {
  const { video, plan, file } = made;
  const { hi, hiInk } = lookOf(video);
  const links = await placeLinks(made);
  const slips = await placeSlips(made);
  const { html, starts, scenes } = transcript(made, known);
  const times = ({ from, to }: Shown) => `data-from="${from.toFixed(2)}" data-to="${to.toFixed(2)}"`;
  const unique = links.filter((link, i) => links.findIndex((x) => x.url === link.url) === i);
  const looks = await looksOf(video, plan);
  const steps = stepsOf(made);
  const waits = canWait(steps);
  const title = titleOf(video);
  const { before, note: below, idea } = video.settings;
  return { seconds: plan.duration, html: `<section class="nv${video.height > video.width ? " nv-tall" : ""}" id="${file}" data-changed="${since}" style="--w:${video.width};--h:${video.height};--hi:${hi};--on:${hiInk};--n:${scenes.length};--scenes:url('${file}-scenes.jpg')">
${nth && `<div class="nv-nth">${nth}</div>\n`}${heading && `<${heading}>${esc(title)}</${heading}>${known.news()}`}${note}${before ? `\n<p class="nv-before">${rich(before)}</p>` : ""}
<div class="nv-box">
<div class="nv-view"><video src="${file}.mp4" poster="${file}.jpg" playsinline preload="metadata" aria-label="${esc(title)}"></video>${mixes.length ? '<audio class="nv-apart" preload="none"></audio>' : ""}${slips}<div class="nv-foot"><button type="button" class="nv-big" aria-label="Play">${ICONS.play}${ICONS.again}</button>${before ? `<p class="nv-before">${rich(before)}</p>` : ""}${waits ? '<button type="button" class="nv-waits">Step by step: waits while you do it</button>' : ""}<button type="button" class="nv-over">Start over</button>${next ? onward(next) : ""}</div>${links.filter((x) => x.corner).map((x) => `<a class="nv-pill nv-${x.corner}" ${times(x)} href="${esc(x.url)}">${esc(x.label)}</a>`).join("")}</div>
<div class="nv-bar">${waits ? steps.map(turn).join("") : ""}${next ? onward(next) : ""}<button type="button" class="nv-round nv-play" aria-label="Play">${ICONS.play}${ICONS.pause}</button><input class="nv-seek" type="range" min="0" max="${plan.duration.toFixed(2)}" step="0.05" value="0" aria-label="Position"><span class="nv-time">0:00 / ${clock(plan.duration)}</span>${waits ? '<button type="button" class="nv-steps" aria-pressed="false" title="The film waits after each step until you have done it">Step by step</button>' : ""}${choices(mixes)}${speeds}<button type="button" class="nv-round nv-text" aria-label="Text beside the video" title="Text beside the video" aria-pressed="true">${ICONS.text}</button><button type="button" class="nv-round nv-grow" aria-label="Fill the window" title="Fill the window">${ICONS.grow}${ICONS.shrink}</button>${looks.map(views).join("")}</div>
<ol class="nv-said" tabindex="0" aria-label="What is said">
${html}
</ol>
<button type="button" class="nv-all" aria-expanded="false">Show all of the text</button>
<button type="button" class="nv-watched" aria-pressed="false">Watched</button>
${idea ? `<p class="nv-idea"><b>In one sentence</b> ${rich(idea)}</p>\n` : ""}${unique.length ? `<p class="nv-links"><b>Pages in this video</b> ${unique.map((x) => `<a data-from="${links.filter((y) => y.url === x.url).map((y) => y.from.toFixed(2)).join()}" data-to="${links.filter((y) => y.url === x.url).map((y) => y.to.toFixed(2)).join()}" href="${esc(x.url)}">${esc(x.label)}</a>`).join(" ")}</p>\n` : ""}${creditsOf(video)}</div>${below ? `\n<p class="nv-note">${rich(below)}</p>` : ""}${script}
<script type="application/json">${JSON.stringify(starts)}</script>
</section>` };
}

/** The artifact that this page is, once it is published: its slug, or an address that does not tell it. */
export const artifactOf = ({ settings }: Video): string | undefined => /[\da-f]{8}-[\da-f-]{27}/i.exec(settings.artifact)?.[0] ?? (settings.artifact || undefined);
/** Its title, or that of its first scene; one that is only believed to be true becomes a question. */
export const titleOf = (video: Video) => {
  const [first] = video.scenes;
  return video.settings.title || (first?.edit ? first.title.replace(/[.!…]*$/, "?") : first?.title) || video.name;
};

/** The text file of a film, to be opened below it. */
function scriptOf({ file, scenes }: Video): string {
  const lines = readFileSync(file, "utf8").trim().split(/\r?\n/);
  const drawings = [...new Set(scenes.flatMap(({ opts }) => (opts.module ? [opts.module.split("#")[0]] : [])))];
  return `\n<details class="nv-script"><summary>The text that it was made from: ${lines.length} lines${drawings.length ? `, and a drawing in TypeScript (${drawings.map((name) => esc(basename(name))).join(", ")})` : ""}</summary>\n<pre>${esc(lines.join("\n"))}</pre></details>`;
}

/** When a letter of what a scene says is spoken. */
function whenSaid({ words }: Plan, scene: Scene, letter: number): number {
  let before = 0;
  for (const { w, s } of words) {
    if (s < scene.start || s >= scene.end) continue;
    before += lettersIn(w);
    if (before > letter) return s;
  }
  return scene.start;
}

/** Something that is on the page, to go there: a moment of a film plays, a section is shown. */
const leadTo = (place: Place, names: string[]) => ("section" in place ? `<a class="nv-at" href="#${place.section}">${esc(place.title)}</a>` : `<button type="button" class="nv-at" data-film="${names[place.film]}" data-t="${Math.max(0, place.t - 0.3).toFixed(2)}" aria-label="Play from ${clock(place.t)}">${clock(place.t)}</button>`);

/** A sound that a film can be heard with in place of its own. */
interface Mix { without: Layer[]; path: string }
const CHOICES: Record<Layer, [name: string, about: string]> = { music: ["Music", "The music of this film"], laughs: ["Laughs", "The laughs of the audience"] };
/** The buttons for what a film can be heard without. */
const choices = (mixes: Mix[]) => (mixes.length ? `<span class="nv-mixes" data-files="${esc(JSON.stringify(Object.fromEntries(mixes.map(({ without, path }) => [without.join(" "), basename(path)]))))}">${(Object.keys(CHOICES) as Layer[]).filter((what) => mixes.some(({ without }) => without.includes(what))).map((what) => `<button type="button" data-what="${what}" aria-pressed="true" title="${CHOICES[what][1]}">${CHOICES[what][0]}</button>`).join("")}</span>` : "");
/** The file of such a sound beside the film. */
const mixFile = (to: (suffix: string) => string, without: Layer[]) => to(`-${without.map((what) => `no-${what}`).join("-")}.mp3`);
/** The film for the page, with the sound that is heard at first. No browser can choose between the tracks of a film, so the others go into
 *  files of their own, which are only fetched when somebody asks for them. They are MP3s, because hosts that look into every file before a page may
 *  be shared cannot do that with M4A, and all at one rate, so that a place in them is found exactly. Edge (159) plays one only when all of it has
 *  come: about a second on a usual line, and up to nine on a very slow one. What was heard before goes on until then. */
async function bring(file: string, to: (suffix: string) => string): Promise<Mix[]> {
  const tracks = tracksIn(file);
  const mixes = TRACKS.filter(({ name, without }) => without.length && tracks.includes(name)).map(({ name, without }) => ({ without, path: mixFile(to, without), nth: tracks.indexOf(name) }));
  if (resolve(file) !== resolve(to(".mp4"))) {
    if (mixes.length) await run(["-i", file, "-map", "0:v", "-map", "0:a:0", "-c", "copy", "-metadata", `comment=${MADE}`, "-movflags", "+faststart", to(".mp4")]);
    else copyFileSync(file, to(".mp4"));
  }
  if (mixes.length) await run(["-i", file, ...mixes.flatMap(({ path, nth }) => ["-map", `0:a:${nth}`, "-c:a", "libmp3lame", "-b:a", "112k", "-metadata", `comment=${MADE}`, path])]);
  return mixes;
}

/** Who wrote and who plays the music, where it is a piece that the skill knows. Nobody has to say so, but those who gave it away like it. */
export function creditsOf({ tunes }: Video): string {
  const names = [...new Set(tunes.flatMap(({ tune }) => tune ?? []))];
  return names.length ? `<p class="nv-credit"><b>Music</b> ${names.map((name) => TUNES[name]).map(({ piece, by, played, free, page }) => `<a href="${esc(page)}">${esc(piece)}</a>, ${esc(by)}. Recording: ${esc(played)} (${free})`).join("; ")}</p>\n` : "";
}

/** What the page in a folder was told when it was made. Whoever only changes its film need not know of it. */
export function givenTo(folder: string): Given {
  const index = join(folder, "index.html");
  return (existsSync(index) && historyIn(readFileSync(index, "utf8"))?.given) || {};
}
interface Around { given?: Given; /** Reads texts out into a file, for those who listen. */ read?(texts: Reading[], out: string): Promise<Recital[]> }

/** Writes the folder. Returns its files, index.html first; its version, and which of its parts have changed since that version was made. */
export async function writePage(made: Made[], folder: string, title: string, { given = {}, read }: Around = {}): Promise<{ files: string[]; bytes: number; version: number; about: string; open: string[] }> {
  const { note = "", credits = "", scripts } = given;
  const files = [join(folder, "index.html")];
  // two scripts in different folders may have the same name
  const names: string[] = [];
  for (const { file } of made) {
    // an address of plain letters goes everywhere: "Küche" is Kuche there
    const name = basename(file).replace(/\.\w+$/, "").normalize("NFKD").replace(/\p{M}+/gu, "").replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "") || "film";
    names.push([name, ...Array.from(made, (_, i) => `${name}-${i + 2}`)].find((x) => !names.includes(x))!);
  }
  const videos = made.map(({ video }) => video);
  const own = (path: string) => made.some(({ file }) => resolve(file) === resolve(path));
  const old = historyIn(existsSync(files[0]) ? readFileSync(files[0], "utf8") : "");

  // what stands beside the films: sections above and below them, their terms, their sources
  const ids = idsOf(videos, new Set([...names, "terms", "sources", "worked-out"]));
  const terms = videos.flatMap(({ aside }) => aside.terms).filter((term, i, all) => all.findIndex(({ name }) => name.toLowerCase() === term.name.toLowerCase()) === i);
  const { list, guesses } = listSources(videos, (film, scene, letter) => (scene.kind === "page" ? { section: ids.get(scene)!, title: scene.title } : { film, t: whenSaid(made[film].plan, scene, letter) }));
  const pictures: Picture[] = [];
  const beside: Part[] = videos.flatMap((video, film) => sectionParts(video, film, terms, (id) => (((n) => n && `<sup class="nv-src">${n}</sup>`)(mark(id, video, list))), ids, pictures));
  const go = (place: Place) => leadTo(place, names);
  if (terms.length) beside.push(termsPart(terms, (term) => {
    const film = made.findIndex(({ plan }) => firstSaid(term, plan.words) !== undefined);
    return film < 0 ? "" : ` <small>${go({ film, t: firstSaid(term, made[film].plan.words)! })}</small>`;
  }));
  if (list.length || guesses.length) beside.push(sourcesPart(list, guesses, go));
  const voice = join(folder, "listen.mp3");
  pageMayGo(folder, [...names.flatMap((name) => [...[".mp4", ".jpg", "-scenes.jpg"].map((suffix) => join(folder, `${name}${suffix}`)), ...TRACKS.slice(1).map(({ without }) => mixFile((suffix) => join(folder, `${name}${suffix}`), without))]).filter((path) => !own(path)), ...pictures.map(({ name }) => join(folder, name))]);
  mkdirSync(folder, { recursive: true });
  const aloud = beside.filter(({ film }) => videos[film].settings.voice !== "none");
  const recitals = read && aloud.length ? await read(aloud.map(({ film, texts }) => ({ video: videos[film], texts: spoken(texts) })), voice) : [];
  for (const { path, name } of pictures) copyFileSync(path, join(folder, name));

  // which version this is, and what in it is new
  const entries = historyOf(videos, videos.map(titleOf), old?.dates ?? {});
  const version = entries[0]?.n ?? 1;
  const named = new Map<string, string>();
  const madeOf: Record<string, string> = {};
  for (const [i, { video, plan, own }] of made.entries()) for (const scene of own ? video.scenes : []) {
    const about = scene.title || `scene ${scene.index + 1}`;
    const key = [about, ...video.scenes.map((_, n) => `${about} ${n + 2}`)].map((x) => `${names[i]}: ${x}`).find((x) => !(x in madeOf))!;
    named.set(`${i} ${scene.index}`, key);
    madeOf[key] = `${own![scene.index]} ${plan.words.filter(({ s }) => s >= scene.start && s < scene.end).map(({ w }) => w).join(" ")}`;
  }
  for (const { id, made } of beside) madeOf[`#${id}`] = made;
  const { history, open } = goOn(old, version, entries.length ? entries.map(({ key }) => key) : ["1"], madeOf, new Intl.DateTimeFormat("en-GB", { dateStyle: "long" }).format(new Date()), !!artifactOf(videos[0]));
  const sinceOf = (key?: string) => (key ? (history.now[key]?.[1] ?? 1) : 1);
  /** When the film changed last, and whether that was nearly all of it: then no scene is worth a label. */
  const filmNews = made.map(({ video }, i) => {
    const all = video.scenes.map(({ index }) => sinceOf(named.get(`${i} ${index}`)));
    const since = Math.max(1, ...all);
    return { since, whole: since > 1 && all.filter((x) => x === since).length > all.length * 0.6 };
  });

  const parts: string[] = [];
  const { hi, hiInk } = lookOf(videos[0]);
  const colours = `--hi:${hi};--on:${hiInk}`;
  const show = (part: Part) => partHtml(part, recitals[aloud.indexOf(part)], bar, newsHtml(sinceOf(`#${part.id}`), version, Object.keys(history.before).length && !(`#${part.id}` in history.before) ? "New" : "Changed"), colours);
  const below = note && `\n<p class="note">${rich(note)}</p>`;
  // a title of its own, where the first thing on the page is no film
  const headed = made.length > 1 || beside.some(({ above }) => above);
  /** Of the film after this one; from the last one back to the first, if the script has words for that. */
  const after = (i: number): Onward | undefined => {
    const { settings } = made[i].video;
    const to = made[i + 1];
    if (to) return { name: names[i + 1], small: `Next, ${clock(to.plan.duration)}`, large: settings.next || titleOf(to.video) };
    return settings.next && i ? { name: names[0], small: "Back to the first", large: settings.next } : undefined;
  };
  let seconds = 0;
  // three videos or more: a list to choose from
  const index: string[] = [];
  for (const [i, one] of made.entries()) {
    const { video, plan, file } = one;
    const name = names[i];
    const { scenes } = transcript(one);
    const to = (suffix: string) => join(folder, `${name}${suffix}`);
    const mixes = await bring(file, to);
    const at = (index: number) => Math.min(plan.duration - 0.1, stillOf(video.scenes[index]));
    // without captions: the play button stands where they begin, and nobody can read them in a thumbnail
    const [W, H] = [Math.min(1280, video.width), Math.round((Math.min(1280, video.width) * video.height) / video.width)];
    const composer = await Composer.open(video, plan, W, H);
    composer.bare = true;
    await composer.show(Math.min(plan.duration - 0.1, posterOf(video)));
    writeFileSync(to(".jpg"), signed(await composer.surface.encode("jpeg", 84)));
    const h = Math.round((THUMB * video.height) / video.width);
    const strip = createSurface(THUMB, h * Math.max(1, scenes.length));
    const g = strip.getContext("2d");
    g.imageSmoothingQuality = "high";
    for (const [i, scene] of scenes.entries()) {
      await composer.show(at(scene.index));
      g.drawImage(composer.surface as unknown as CanvasImageSource, 0, i * h, THUMB, h);
    }
    composer.close();
    writeFileSync(to("-scenes.jpg"), signed(await strip.encode("jpeg", 80)));
    files.push(to(".mp4"), to(".jpg"), to("-scenes.jpg"), ...mixes.map(({ path }) => path));
    const { since, whole } = filmNews[i];
    const news = (scene?: Scene) => newsHtml(scene ? (whole ? 1 : sinceOf(named.get(`${i} ${scene.index}`))) : whole ? since : 1, version);
    const { html, seconds: length } = await player({ ...one, file: name }, !headed ? "h1" : made.length > 1 || titleOf(video) !== title ? "h2" : "", { list, terms, news, since, mixes, note: headed ? "" : below, nth: made.length > 2 ? `${i + 1} of ${made.length}` : "", next: after(i), script: scripts ? scriptOf(video) : "" });
    parts.push(...beside.filter(({ film, above }) => film === i && above).map(show), html, ...beside.filter(({ id, film, above }) => film === i && !above && !/^(?:terms|sources)$/.test(id)).map(show));
    seconds += length;
    const { type } = video.settings;
    index.push(`<li><a href="#${name}"><img src="${name}.jpg" alt="" loading="lazy">${esc(titleOf(video))}</a> <span>${type === "tldr" ? "TLDR" : type === "day" ? "day preview" : esc(type)}, ${clock(length)}</span></li>`);
  }
  parts.push(...beside.filter(({ id }) => /^(?:terms|sources)$/.test(id)).map(show));
  if (recitals.length) files.push(voice);
  files.push(...pictures.map(({ name }) => join(folder, name)));
  const scenes = made.flatMap(({ video }) => video.scenes);
  const turns = scenes.some(({ dial }) => dial?.stops.length);
  const looks = scenes.some(({ views }) => views);
  const steps = made.some((one) => canWait(stepsOf(one)));
  const about = `${made.length > 1 ? `${made.length} narrated videos` : "A narrated video"} (${clock(seconds)}) with ${made.length > 1 ? "their transcripts" : "its transcript"}: ${made.map(({ video }) => titleOf(video)).join("; ")}.${made.length === 1 && made[0].video.settings.idea ? ` ${made[0].video.settings.idea.replace(/[.!]?$/, ".")}` : ""} Play it,${steps ? " follow it step by step," : ""}${turns ? " turn its values," : ""}${looks ? " look at one part of it alone," : ""} change the speed, go on where you stopped, let it fill the window, open the pages it mentions, and read or comment on what is said.${beside.length ? ` Sections to read${recitals.length ? " and to listen to" : ""}: ${beside.map(({ title }) => title).join(", ")}.` : ""} Version ${version}.`;
  writeFileSync(files[0], `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="claude:search" content="${esc(about.length > 590 ? `${about.slice(0, 580)}...` : about)}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400..800&display=swap">
<style>
:root{color-scheme:light dark}:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:light-dark(#fff,#0f1115);color:light-dark(#14171c,#eef0f4);font:16px/1.55 Figtree,system-ui,sans-serif}
main{max-width:1040px;margin:auto;padding:28px max(16px,3vw) 72px}
main>h1{font-size:clamp(28px,5vw,44px);line-height:1.05;margin:0 0 28px;text-wrap:balance}
.note{margin:-12px 0 24px;max-width:66ch;color:light-dark(#4c5360,#aeb5c2)}
:is(.note,.credits) a{color:inherit}
.index{margin:0 0 36px}
.index summary{width:fit-content;cursor:pointer;font-weight:600;text-underline-offset:3px}
.index summary:hover{text-decoration:underline}
/* a triangle would look like a button that plays something */
summary{list-style:none}summary::-webkit-details-marker{display:none}
summary::before{content:"+";display:inline-block;width:1.1em}
[open]>summary::before{content:"\\2013"}
.index ol{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:20px 22px;margin:18px 0 0;padding:0;list-style:none;font-size:15px;line-height:1.35}
.index img{display:block;height:88px;max-width:100%;margin:0 0 7px;border-radius:8px;object-fit:contain;object-position:left}
.index a{color:inherit;font-weight:600;text-decoration:none}
.index a:hover{text-decoration:underline;text-underline-offset:3px}
.index span{display:block;color:light-dark(#5b6370,#a3abb9)}
.index [data-mark]:not([data-mark=""])::after{content:" \\B7  " attr(data-mark);font-weight:600}
.contents{display:flex;flex-wrap:wrap;gap:4px 20px;margin:-8px 0 28px;font-size:15px}
.contents a{color:light-dark(#4c5360,#aeb5c2);font-weight:600;text-underline-offset:3px}
.credits{max-width:66ch;margin:0;padding-top:22px;border-top:1px solid light-dark(#dde1e8,#2b303a);color:light-dark(#4c5360,#aeb5c2)}
</style>
<!-- player: this style, section.nv or section.nv-part (which needs audio.nv-voice), and the script at the end can be copied into any other page -->
<style>
${part("player.css")}
</style>
</head>
<body>
<main>
${versionHtml(version, entries.map((entry) => ({ ...entry, date: entry.date || (history.dates[entry.key] ?? "") })), history.dates["1"] ?? "")}
${headed ? `<h1>${esc(title)}</h1>${below}\n` : ""}${headed && beside.length > 2 ? `<nav class="contents" aria-label="On this page">${beside.map(({ id, title }) => `<a href="#${id}">${esc(title)}</a>`).join("")}</nav>\n` : ""}${made.length > 2 ? `<details class="index"${made.length > 12 ? " open" : ""}>\n<summary>Contents: ${made.length} videos, ${clock(seconds)}</summary>\n<ol>\n${index.join("\n")}\n</ol>\n</details>\n` : ""}${parts.join("\n")}${recitals.length ? `\n<audio class="nv-voice" src="listen.mp3" preload="none"></audio>` : ""}${credits && `\n<p class="credits">${rich(credits)}</p>`}
</main>
<script type="application/json" id="nv-history">${JSON.stringify({ ...history, given }).replaceAll("<", "\\u003c")}</script>
<script>
${script()}
</script>
</body>
</html>
`);
  return { files, bytes: files.reduce((n, path) => n + statSync(path).size, 0), version, about: entries.find(({ n }) => n === version)?.about ?? "", open: open.map((key) => key.replace(/^#/, "")).map((key) => `"${beside.find(({ id }) => id === key)?.title ?? key.replace(/^[^:]*: /, "")}"`) };
}
