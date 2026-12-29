// `nv page`: a folder with a web page around one or more videos, ready to be published as a Claude artifact or
// opened from disk. The transcript is plain text that no script ever touches, so readers can select it and
// comment on it while the video plays; the spoken word is marked with a highlight range, which leaves the page alone.
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { basename, join, resolve } from "node:path";
import { createSurface } from "./canvas.ts";
import { Composer, lookOf } from "./compose.ts";
import { goalOf, rests } from "./dial.ts";
import { pageMayGo, signed } from "./keep.ts";
import { moments } from "./lint.ts";
import { clean } from "./script.ts";
import { thinkOf } from "./scenes/question.ts";
import { turns } from "./scenes/race.ts";
import type { Plan } from "./timeline.ts";
import type { Bet, Rect, Scene, Video } from "./types.ts";
import { type Look, looksOf } from "./views.ts";
import { wayOf, waysOf } from "./ways.ts";

const part = (name: string) => readFileSync(join(import.meta.dirname, "..", "page", name), "utf8").trim();
/** The player's script as browsers read it: types and the gaps they leave are gone, comments stay. */
function script(): string {
  const { emitWarning } = process;
  process.emitWarning = () => {}; // "experimental": it has been the same since Node 22.13
  const code = stripTypeScriptTypes(part("player.ts"));
  process.emitWarning = emitWarning;
  return code.replace(/(\S) {2,}/g, "$1 ").replace(/ +([,;)=])/g, (_, c: string) => (c === "=" ? " =" : c)).replace(/[ \t]+$/gm, "");
}

export interface Made { video: Video; plan: Plan; file: string }
const SPEEDS = [1, 1.25, 1.5, 1.75, 2, 2.5];
const esc = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
const THUMB = 320;
/** Text in which [words](https://...) are links. */
const rich = (text: string) => esc(text).replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>');

interface Shown { label: string; url: string; from: number; to: number; corner: string }
/** A question at which the film waits, with its answers where they are drawn. Places are percentages of the picture. */
interface Ask { title: string; ways: string; stop: number; go: number; end: number; hint: [x: number, y: number]; options: { label: string; right: boolean; place: Rect }[] }

/** Where the film goes on for each answer, if that is not the same for all. */
const waysAt = (scene: Scene, { video, plan }: Made): string => {
  const ways = waysOf(scene, video, plan);
  return ways.length ? ` data-ways="${JSON.stringify(ways.map((way) => way.map((pair) => pair.map((t) => +t.toFixed(2)))))}"` : "";
};

/** The questions of a video, from the frame in which somebody has time to think. */
async function placeAsks(made: Made): Promise<Ask[]> {
  const { video, plan } = made;
  const scenes = video.scenes.filter((scene) => scene.kind === "question" && thinkOf(scene) >= 1);
  if (!scenes.length) return [];
  const composer = await Composer.open(video, plan, Math.round(video.width / 4), Math.round(video.height / 4));
  return scenes.map((scene) => {
    // when the voice has just ended, before the ring is there
    const [go, stop] = [scene.answer!, scene.answer! - thinkOf(scene) + 0.12];
    composer.draw(stop + 0.4);
    const { drawn, W, H } = composer.pen;
    const place = ({ x, y, w, h }: Rect) => ({ x: (x / W) * 100, y: (y / H) * 100, w: (w / W) * 100, h: (h / H) * 100 });
    const ring = drawn.find(({ kind, layer }) => kind === "text" && layer === "scenery");
    return {
      title: scene.title, ways: waysAt(scene, made), stop, go, end: scene.end, hint: ring ? [((ring.x + ring.w / 2) / W) * 100, ((ring.y + ring.h / 2) / H) * 100] : [50, 90],
      options: scene.items.map((item, i) => ({ label: `${"ABCDEF"[i]}: ${item.label || item.icon}`, right: Boolean(item.correct), place: place(drawn.find(({ kind, layer }) => kind === "box" && layer === `option ${i + 1}`)!) })),
    };
  });
}

/** Where the film asks something and gives time to think, up to where it has told the answer. In between, the text below stays covered
 *  from the next word on, so that nobody reads the answer before they have heard the question. */
export function riddlesOf({ scenes }: Video, { words, duration }: Plan): [from: number, to: number][] {
  const asked = scenes.flatMap((scene): [number, number][] => (scene.bet ? [[scene.bet.stop, scene.bet.told ?? scene.end]] : scene.kind === "question" ? [[scene.answer! - thinkOf(scene), scene.end]] : []));
  if (asked.length) return asked;
  // or else a film that begins with a question and then says nothing for a while: "What number fits the gap? Keep it to yourself.
  // {pause 2.5}" All the rest of it is the answer
  const at = (t: number) => scenes.findLastIndex(({ start }) => start <= t);
  const last = words.find(({ w, s, e }, i) => {
    const next = words[i + 1];
    if (!next || s > duration / 4 || next.s - e < (at(s) === at(next.s) ? 1.2 : 2)) return false;
    const before = words.findLast((word, j) => j < i && /[.!?…]["”’)]*$/.test(word.w));
    return `${before?.w} ${w}`.includes("?");
  });
  return last ? [[last.e, duration]] : [];
}

/** What a guess looks like, over the controls below the picture: nothing that helps to find the answer is hidden. The script writes
 *  the chosen one into the reminder. */
const guess = ({ asks, answers, right, stop, told }: Bet, end: number, ways: string) => `<div class="nv-ask nv-bet" role="group" aria-label="${esc(asks)}"${ways} data-stop="${stop.toFixed(2)}" data-end="${(told ?? end).toFixed(2)}" hidden><b>${esc(asks)}</b>${answers.map((answer) => `<button type="button" class="nv-choice${answer === right ? " nv-right" : ""}">${esc(answer)}</button>`).join("")}<button type="button" class="nv-on-with-it">Go on</button></div>`;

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

/** The moment of a scene that its small picture shows: the last one, or, where something is asked, the one before the answer. */
export const stillOf = (scene: Scene, riddles: [from: number, to: number][] = []): number => {
  const { edit, answer, bet, start, end, yours } = scene;
  // what comes after the viewer's turn is what they are to find out
  const asked = yours?.[0].t ?? (bet || answer ? undefined : riddles.find(([from]) => from > start && from < end)?.[0]);
  return asked ? asked : edit ? edit.t - 0.5 : answer ? answer - 0.3 : bet?.told !== undefined && bet.told < end ? bet.stop : (moments(scene).at(-1) ?? end - 0.1);
};

/** The picture that stands for the film until somebody plays it, and in lists: at {poster}, or when its first scene is complete. */
export const posterOf = (video: Video, plan: Plan): number => video.scenes.find(({ poster }) => poster !== undefined)?.poster ?? stillOf(video.scenes[0], riddlesOf(video, plan));

/** One stop alone is not worth a button, unless the script asks for it. */
const canWait = (steps: Step[]) => steps.length > 1 || steps.some(({ go }) => go);

/** Over the controls, like a bet: whoever does it at the same time needs both hands, and no film that runs away. */
const turn = ({ title, from, stop, go, listing }: Step) => `<div class="nv-ask nv-bet nv-step" role="group" aria-label="Your turn" data-stop="${stop.toFixed(2)}"${go ? ` data-go="${go.toFixed(2)}"` : ""} data-end="${(stop + 0.9).toFixed(2)}" hidden><b>Your turn${title ? `: ${esc(title)}` : ""}</b>${listing < 0 ? "" : `<button type="button" class="nv-copy" data-listing="${listing}">Copy</button>`}<button type="button" class="nv-again" data-t="${from.toFixed(2)}">Show it again</button><button type="button" class="nv-on-with-it">Done</button></div>`;

/** Code and commands as text, to read, to copy and to comment on. The style sheet draws the prompt, so that nobody copies it. */
function listing(scene: Scene): string {
  if (!listed(scene)) return "";
  const { kind, items, code } = scene;
  const text = kind === "code" ? `<code>${esc(code.lines.join("\n"))}</code>` : items.map(({ label, prompt, lines }) => [`<code data-prompt="${esc((prompt ?? "$").trim())}">${esc(label)}</code>`, ...(lines![1] > lines![0] ? [`<samp>${esc(code.lines.slice(lines![0], lines![1]).join("\n"))}</samp>`] : [])].join("\n")).join("\n");
  return `<div class="nv-code"><pre>${text}</pre><button type="button" class="nv-copy">Copy</button></div>`;
}

/** One of several pictures is chosen where it stands. From then on the page shows only this one, as large as all of them together,
 *  until the film tells the answer; then another one can be looked at. */
function choice({ asks, answers, stop, told }: Bet, parts: Rect[], scene: Scene, video: Video): string {
  const k = 1080 / Math.min(video.width, video.height);
  const [W, H] = [video.width * k, video.height * k];
  const back = told ?? scene.end;
  const end = Math.min(back + 10, video.scenes.findLast(({ start }) => start <= back)!.end);
  const floor = Math.max(...parts.map(({ y, h }) => y + h)) / H;
  const places = parts.map(({ x, y, w, h }) => [x / W, y / H, w / W, h / H].map((share) => +share.toFixed(5)));
  return `<div class="nv-ask nv-parts" role="group" aria-label="${esc(asks)}" data-stop="${stop.toFixed(2)}" data-back="${back.toFixed(2)}" data-end="${end.toFixed(2)}" data-parts="${esc(JSON.stringify(places))}" hidden>${answers.map((answer, i) => `<button type="button" class="nv-choice" aria-label="${esc(answer)}" style="${["left", "top", "width", "height"].map((side, n) => `${side}:${(places[i][n] * 100 + [0.8, 0.8, -1.6, -1.6][n]).toFixed(2)}%`).join(";")}"></button>`).join("")}<p class="nv-hint" style="top:${(Math.min(floor, 0.9) * 100).toFixed(1)}%">${esc(asks)} <button type="button" class="nv-on-with-it">See all</button></p></div>`;
}

/** The switch between all of the picture and one part of it: under the film, where it hides nothing. Before and after its time it leads there. */
const views = ({ from, to, floor, views }: Look) => `<div class="nv-views" role="group" aria-label="View" data-from="${from.toFixed(2)}" data-to="${to.toFixed(2)}" data-floor="${floor.toFixed(4)}" data-views="${esc(JSON.stringify(views.map(({ track, ground }) => [ground, track.map(([t, ...box]) => [+t.toFixed(2), ...box.map((share) => +share.toFixed(4))])])))}"><button type="button" class="nv-later">From ${clock(from)} on, choose what to look at</button><span class="nv-look">Look at</span>${["All", ...views.map(({ name }) => name)].map((name, i) => `<button type="button" aria-pressed="${!i}">${esc(name)}</button>`).join("")}</div>`;

/** When each link shows, and in which corner of the picture nothing lies under it for all that time; "" if there is
 *  no such corner, and then it only lights up below the video. */
async function placeLinks({ video, plan }: Made): Promise<Shown[]> {
  const links = video.scenes.flatMap((scene) => scene.links.map((link) => ({ label: link.label, url: link.url, from: link.t, to: link.word < 0 ? scene.end : Math.min(plan.duration, Math.max(scene.end, link.t + 6)), corner: "" })));
  // what somebody has guessed comes back with the answer
  for (const { bet } of video.scenes) if (bet?.told !== undefined && !bet.grid) links.push({ label: `You said ${bet.answers.reduce((a, b) => (b.length > a.length ? b : a))}`, url: "", from: bet.told, to: Math.min(plan.duration, bet.told + 5), corner: "" });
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

/** What is said in each scene, as HTML, with links at the words that name them. */
function transcript({ video, plan }: Made): { html: string; starts: number[]; scenes: Video["scenes"] } {
  const starts: number[] = [];
  const scenes = video.scenes.filter((scene, i) => {
    const next = video.scenes[i + 1]?.start ?? Infinity;
    return scene.clip || plan.words.some((word) => word.s >= scene.start && word.s < next);
  });
  const html = scenes.map((scene, n) => {
    const said = plan.words.map((word, i) => ({ ...word, i })).filter((word) => word.s >= scene.start && word.s < scene.end);
    let [html, text] = ["", ""];
    let until = -1;
    let speaker: string | undefined = "";
    const close = () => {
      // the player leaves the name out when it counts the words
      if (text) html += `<p>${speaker ? `<b>${esc(speaker)}:</b> ` : ""}${text}</p>`;
      text = "";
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
        close();
        html += heard.shift()!.html;
      }
      if (who !== speaker) close();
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
    }
    close();
    html += heard.map((clip) => clip.html).join("");
    // what can be chosen is not spoken, but somebody may want to comment on it
    if (scene.bet) html += `<div class="nv-options">${esc(scene.bet.asks)} ${scene.bet.answers.map((answer) => `<span>${esc(answer)}</span>`).join(" ")}</div>`;
    if (scene.kind === "question") html = `<div class="nv-options">${scene.items.map((item, i) => `<span>${"ABCDEF"[i]}. ${esc(item.label || item.icon)}</span>`).join(" ")}</div>${html}`;
    html += listing(scene) + dial(scene, video.settings.fps);
    const way = wayOf(scene, video.scenes);
    return `<li><button type="button" data-t="${scene.start.toFixed(2)}" style="--i:${n}" aria-label="Play from ${clock(scene.start)}"><span>${clock(scene.start)}</span></button><div>${way && `<div class="nv-way">${esc(way)}</div>`}${scene.title ? `<h3>${headline(scene)}</h3>` : ""}${html}</div></li>`;
  }).join("\n");
  return { html, starts, scenes };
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

/** One video with its controls, links and transcript. It needs STYLE and SCRIPT once per page, and nothing else. */
async function player(made: Made, heading: "h1" | "h2", note = "", nth = "", next?: Onward, script = ""): Promise<{ html: string; seconds: number }> {
  const { video, plan, file } = made;
  const { hi, hiInk } = lookOf(video);
  const links = await placeLinks(made);
  const asks = await placeAsks(made);
  const { html, starts, scenes } = transcript(made);
  const riddles = riddlesOf(video, plan).map((pair) => pair.map((t) => +t.toFixed(2)));
  const times = ({ from, to }: Shown) => `data-from="${from.toFixed(2)}" data-to="${to.toFixed(2)}"`;
  const unique = links.filter((link, i) => link.url && links.findIndex((x) => x.url === link.url) === i);
  const bets = video.scenes.flatMap((scene) => (scene.bet && !scene.bet.grid ? [guess(scene.bet, scene.end, waysAt(scene, made))] : []));
  const choices = video.scenes.flatMap((scene) => (scene.bet?.grid ? [choice(scene.bet, scene.parts!, scene, video)] : []));
  const looks = await looksOf(video, plan);
  const steps = stepsOf(made);
  const waits = canWait(steps);
  const title = titleOf(video);
  const { before, note: below } = video.settings;
  return { seconds: plan.duration, html: `<section id="${file}" class="nv${video.height > video.width ? " nv-tall" : ""}" style="--w:${video.width};--h:${video.height};--hi:${hi};--on:${hiInk};--n:${scenes.length};--scenes:url('${file}-scenes.jpg')">
${nth && `<div class="nv-nth">${nth}</div>\n`}<${heading}>${esc(title)}</${heading}>${note}${before ? `\n<p class="nv-before">${rich(before)}</p>` : ""}
<div class="nv-box">
<div class="nv-view"><video src="${file}.mp4" poster="${file}.jpg" playsinline preload="metadata" aria-label="${esc(title)}"></video><div class="nv-foot"><button type="button" class="nv-big" aria-label="Play">${ICONS.play}${ICONS.again}</button>${before ? `<p class="nv-before">${rich(before)}</p>` : ""}${waits ? '<button type="button" class="nv-waits">Step by step: waits while you do it</button>' : ""}<button type="button" class="nv-over">Start over</button>${next ? onward(next) : ""}</div>${links.filter((x) => x.corner || !x.url).map((x) => (x.url ? `<a class="nv-pill nv-${x.corner}" ${times(x)} href="${esc(x.url)}">${esc(x.label)}</a>` : `<span class="nv-pill nv-said-so nv-${x.corner || "tr"}" ${times(x)}></span>`)).join("")}${asks.map((ask) => `<div class="nv-ask" role="group" aria-label="${esc(ask.title)}"${ask.ways} data-stop="${ask.stop.toFixed(2)}" data-go="${ask.go.toFixed(2)}" data-end="${ask.end.toFixed(2)}" hidden>${ask.options.map(({ label, right, place: { x, y, w, h } }) => `<button type="button" class="nv-choice${right ? " nv-right" : ""}" aria-label="${esc(label)}" style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%;width:${w.toFixed(2)}%;height:${h.toFixed(2)}%"></button>`).join("")}<p class="nv-hint" style="left:${ask.hint[0].toFixed(1)}%;top:${ask.hint[1].toFixed(1)}%">Pick an answer, or <button type="button" class="nv-on-with-it">go on</button></p></div>`).join("")}${choices.join("")}</div>
<div class="nv-bar">${bets.join("")}${waits ? steps.map(turn).join("") : ""}${next ? onward(next) : ""}<button type="button" class="nv-round nv-play" aria-label="Play">${ICONS.play}${ICONS.pause}</button><input class="nv-seek" type="range" min="0" max="${plan.duration.toFixed(2)}" step="0.05" value="0" aria-label="Position"><span class="nv-time">0:00 / ${clock(plan.duration)}</span>${waits ? '<button type="button" class="nv-steps" aria-pressed="false" title="The film waits after each step until you have done it">Step by step</button>' : ""}<div class="nv-speed" role="group" aria-label="Speed">${SPEEDS.map((x) => `<button type="button" data-speed="${x}" aria-pressed="${x === 1}">${x}x</button>`).join("")}</div><button type="button" class="nv-round nv-text" aria-label="Text beside the video" title="Text beside the video" aria-pressed="true">${ICONS.text}</button><button type="button" class="nv-round nv-grow" aria-label="Fill the window" title="Fill the window">${ICONS.grow}${ICONS.shrink}</button>${looks.map(views).join("")}</div>
<ol class="nv-said" tabindex="0" aria-label="What is said"${riddles.length ? ` data-riddles="${JSON.stringify(riddles)}"` : ""}>
${html}
</ol>
${riddles.length ? '<button type="button" class="nv-ahead" hidden>Read ahead</button>\n' : ""}<button type="button" class="nv-all" aria-expanded="false">Show all of the text</button>
<button type="button" class="nv-watched" aria-pressed="false">Watched</button>
${unique.length ? `<p class="nv-links"><b>Pages in this video</b> ${unique.map((x) => `<a data-from="${links.filter((y) => y.url === x.url).map((y) => y.from.toFixed(2)).join()}" data-to="${links.filter((y) => y.url === x.url).map((y) => y.to.toFixed(2)).join()}" href="${esc(x.url)}">${esc(x.label)}</a>`).join(" ")}</p>\n` : ""}</div>${below ? `\n<p class="nv-note">${rich(below)}</p>` : ""}${script}
<script type="application/json">${JSON.stringify(starts)}</script>
</section>` };
}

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

/** What a page says besides its films: under its title, at its very end, and whether the script of each film can be read. */
interface Around { note?: string; credits?: string; scripts?: boolean }

/** Writes the folder. Returns its files, index.html first. */
export async function writePage(made: Made[], folder: string, title: string, { note = "", credits = "", scripts }: Around = {}): Promise<{ files: string[]; bytes: number }> {
  const files = [join(folder, "index.html")];
  // two scripts in different folders may have the same name
  const names: string[] = [];
  for (const { file } of made) {
    // an address of plain letters goes everywhere: "Küche" is Kuche there
    const name = basename(file).replace(/\.\w+$/, "").normalize("NFKD").replace(/\p{M}+/gu, "").replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "") || "film";
    names.push([name, ...Array.from(made, (_, i) => `${name}-${i + 2}`)].find((x) => !names.includes(x))!);
  }
  const own = (path: string) => made.some(({ file }) => resolve(file) === resolve(path));
  pageMayGo(folder, names.flatMap((name) => [".mp4", ".jpg", "-scenes.jpg"].map((suffix) => join(folder, `${name}${suffix}`))).filter((path) => !own(path)));
  mkdirSync(folder, { recursive: true });
  const parts: string[] = [];
  const below = note && `\n<p class="note">${rich(note)}</p>`;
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
    if (resolve(file) !== resolve(to(".mp4"))) copyFileSync(file, to(".mp4"));
    const at = (index: number) => Math.min(plan.duration - 0.1, stillOf(video.scenes[index], riddlesOf(video, plan)));
    // without captions: the play button stands where they begin, and nobody can read them in a thumbnail
    const [W, H] = [Math.min(1280, video.width), Math.round((Math.min(1280, video.width) * video.height) / video.width)];
    const composer = await Composer.open(video, plan, W, H);
    composer.bare = true;
    await composer.show(Math.min(plan.duration - 0.1, posterOf(video, plan)));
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
    files.push(to(".mp4"), to(".jpg"), to("-scenes.jpg"));
    const { html, seconds: length } = await player({ ...one, file: name }, made.length > 1 ? "h2" : "h1", made.length > 1 ? "" : below, made.length > 2 ? `${i + 1} of ${made.length}` : "", after(i), scripts ? scriptOf(video) : "");
    parts.push(html);
    seconds += length;
    const { type } = video.settings;
    index.push(`<li><a href="#${name}"><img src="${name}.jpg" alt="" loading="lazy">${esc(titleOf(video))}</a> <span>${type === "tldr" ? "TLDR" : type === "day" ? "day preview" : esc(type)}, ${clock(length)}</span></li>`);
  }
  const scenes = made.flatMap(({ video }) => video.scenes);
  const asks = scenes.some(({ bet, answer }) => bet || answer !== undefined);
  const turns = scenes.some(({ dial }) => dial?.stops.length);
  const looks = scenes.some(({ views }) => views);
  const steps = made.some((one) => canWait(stepsOf(one)));
  const about = `${made.length > 1 ? `${made.length} narrated videos` : "A narrated video"} (${clock(seconds)}) with ${made.length > 1 ? "their transcripts" : "its transcript"}: ${made.map(({ video }) => titleOf(video)).join("; ")}. Play it,${steps ? " follow it step by step," : ""}${asks ? " answer its questions," : ""}${turns ? " turn its values," : ""}${looks ? " look at one part of it alone," : ""} change the speed, go on where you stopped, let it fill the window, open the pages it mentions, and read or comment on what is said.`;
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
.credits{max-width:66ch;margin:0;padding-top:22px;border-top:1px solid light-dark(#dde1e8,#2b303a);color:light-dark(#4c5360,#aeb5c2)}
</style>
<!-- player: this <style>, a <section class="nv">, and the <script> at the end can be copied into any other page -->
<style>
${part("player.css")}
</style>
</head>
<body>
<main>
${made.length > 1 ? `<h1>${esc(title)}</h1>${below}\n` : ""}${made.length > 2 ? `<details class="index"${made.length > 12 ? " open" : ""}>\n<summary>Contents: ${made.length} videos, ${clock(seconds)}</summary>\n<ol>\n${index.join("\n")}\n</ol>\n</details>\n` : ""}${parts.join("\n")}${credits && `\n<p class="credits">${rich(credits)}</p>`}
</main>
<script>
${script()}
</script>
</body>
</html>
`);
  return { files, bytes: files.reduce((n, path) => n + statSync(path).size, 0) };
}
