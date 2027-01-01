// Looks at the video so that Claude need not: every moment at which something has just appeared is laid out in
// memory, and the geometry and the timing are checked against what viewers can follow.
import { existsSync, readdirSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { brightness, createSurface } from "./canvas.ts";
import { happens } from "./camera.ts";
import { namesIn } from "./cinema.ts";
import { type Composer, captioned, iconsIn } from "./compose.ts";
import { rests } from "./dial.ts";
import { hasIcon, iconLike } from "./icons.ts";
import { recipeOf, shortArt, stockOf } from "./recipes.ts";
import { drawingIn, ownPicture } from "./own.ts";
import type { Drawn, Pen } from "./pen.ts";
import { nameOf as name, says, written } from "./match.ts";
import type { Problems } from "./problems.ts";
import { heardIn } from "./clips.ts";
import { misplaced } from "./change.ts";
import { misjudged, shortly } from "./choose.ts";
import { misinformed, replayed, whatIsKnown } from "./know.ts";
import { meanwhile, miscounted, reached, timesFor, totalAt } from "./rate.ts";
import { sentence } from "./edit.ts";
import { lengthOf } from "./loose.ts";
import { leaves } from "./scenes/note.ts";
import { misread } from "./facts.ts";
import { lintSettled } from "./home.ts";
import { findItem } from "./script.ts";
import { floorOf } from "./scenes/common.ts";
import { astray, wayOf } from "./scenes/diagram.ts";
import { CARRIED, alike, alive, fits } from "./scenes/figure.ts";
import { texOf } from "./scenes/formula.ts";
import { thinkOf } from "./scenes/question.ts";
import { finishes, runOf } from "./scenes/race.ts";
import { TYPES } from "./styles.ts";
import { lintLater } from "./later.ts";
import { rerun } from "./tv.ts";
import type { Item, Rect, Scene, Video, Word } from "./types.ts";
import type { Plan } from "./timeline.ts";
import { sharesOf } from "./scenes/dots.ts";
import { sizeOf } from "./scenes/size.ts";
import { lintSources } from "./sources.ts";
import type { Part } from "./svg.ts";
import { formulaOf } from "./tex.ts";
import { clock } from "./numbers.ts";
import { type Mark, type Seen, Watch, crossing, outside, place, within } from "./watch.ts";

const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}'’]+/gu) ?? [];
/** The words that carry the meaning. */
const telling = (text: string) => words(text).filter((word) => !/^(a|an|the|my|your|our|his|her|their|its|of|to|in|on|and|or|new)$/.test(word));
const quote = (text: string) => `"${text.length > 38 ? `${text.slice(0, 36)}…` : text}"`;

/** What every lint means, for `nv help lints`. */
export const LINTS: Record<string, string> = {
  idea: "the film does not say at its top what it settles first (idea:, format:, home:), or nobody ever says the idea",
  home: "the film does not come back to its home, does not end there, or is away for so long that it is forgotten",
  unsaid: "an item that the narration never speaks of, so it is timed by guess: give it a sentence, delete it, or mark the word with {Label}",
  order: "items are listed in another order than they are said",
  len: "longer or shorter than this type of video should be",
  hook: "the opening is a greeting, or a card that stands still while the voice tells what should be seen",
  ground: "a metaphor that is never mapped to the real thing, whose limits are not named, or that is not played out before it is explained",
  still: "nothing on screen changes for so long that eyes wander",
  empty: "a scene shows only its title for so long that it looks as if something were missing",
  float: "something that people carry hangs in the air: put it into somebody's hand",
  mute: "a scene has things to explain, and nobody speaks",
  say: "a word in say: that the narration does not have",
  silent: "narration that nobody hears or reads (voice: none, captions: off): leave it out, then every scene lasts as long as reading it takes",
  rush: "too much appears at once, or a scene is over before it is understood",
  read: "an item leaves before its text can be read",
  dup: "the screen repeats a whole spoken sentence: show two to four words instead",
  dense: "more words or items on screen than can be taken in",
  pace: "the voice is too fast or too slow to follow",
  speaker: "a line begins with a name that has no voice, so the name is read aloud; or somebody has a voice and says nothing",
  overlap: "two things are drawn on top of each other",
  unseen: "something comes or happens while the picture is frozen, or is seen a second time",
  camera: "something comes or happens outside of what the camera looks at",
  crossed: "a line runs through a word",
  spill: "words stand out of the box or the shape that they are written on",
  faint: "words that can hardly be told from what is behind them",
  small: "letters too small to read on a phone",
  cut: "text that did not fit, even at the smallest size, and lost its end",
  outside: "something leaves the picture or runs under the captions",
  place: "something that hovers is far from where the script puts it, since it would hide somebody there, or they it",
  borders: "a map shows a border that not everybody agrees with: say whose view it is, in source:",
  icon: "an emoji or a :name: that is in no set of pictures here, so it looks different on every computer, or is not there at all",
  proof: "a sentence is corrected, and nobody learns who or what says so",
  page: "the voice says another number than the marked place on the screenshot shows",
  blur: "a frame or a drawing in the picture may show what you blur: nobody could read the words in it",
  clip: "a recording plays too long on its own, or the voice and the recording wait for each other",
  change: "a new rule that moves nobody, or everybody: it shows best beside somebody for whom nothing changes",
  choose: "an offer that is the best in every case, so that there is nothing to choose",
  source: "a fact and nobody knows where it is from: name the source behind it, [^name]",
  hedge: "something that was worked out, [^?], and is said as if it were known: probably, it seems",
  later: "a slip about something that comes later is not worth the look: its answer comes soon anyway, there is one after the other, or it is too long",
  sum: "the voice has worked out something else than the picture: another winner, another amount, another outcome",
};

/** The photos beside this one that the video does not show. */
function unseen({ scenes, dir }: Video, name: string): string {
  const shown = new Set(scenes.flatMap((s) => s.items.map((item) => basename(item.target ?? ""))));
  const others = readdirSync(dirname(resolve(dir, name))).filter((file) => /\.(?:jpe?g|png|webp)$/i.test(file) && !shown.has(file));
  return others.length ? `, take another photo (not shown yet: ${others.slice(0, 4).join(", ")}${others.length > 4 ? ", ..." : ""})` : "";
}

/** How long somebody speaks in a scene: from the first word to the last, without the pauses that the script asks for and
 *  the clips in between. */
const talks = ({ spoken: [from, to], clip, prose }: Scene) => to - from - [...prose.join(" ").matchAll(/\{pause:([\d.]+)\}/g)].reduce((sum, [, long]) => sum + Math.max(0, Number(long) - 0.4), 0) - (clip?.sound === "on" ? clip.parts.reduce((sum, part) => sum + (part.start > from && part.start < to ? (part.to - part.from) / clip.speed : 0), 0) : 0);

/** Problems of time and content, which need no picture. The real voice takes a little longer or shorter than it was
 *  expected to: with `leeway`, what has just passed the check is not found wanting after the build. */
export function lintStory(video: Video, plan: Plan, problems: Problems, leeway = 1): void {
  lintSources(video, problems);
  lintSettled(video, plan.duration, leeway, problems);
  for (const { kind, items, end, phases = [] } of video.scenes) for (const { t, long = 0, line, what } of [
    ...items.flatMap((item) => item.acts.map((act) => ({ ...act, what: `${(kind === "drawing" && item.target) || shortArt(name(item))}: ${act.verb}` }))),
    ...phases.map((act) => ({ ...act, what: `phase ${act.arg}` })),
  ]) {
    // the end of a film is held, and that of a scene fades into the next one
    const left = end - t;
    if (long * leeway > left + 0.3) problems.warn("rush", line, `"${what}" takes ${long} s, and the scene is over ${left.toFixed(1)} s after it`, "put the mark at an earlier word, give it less time, or hold the scene with hold: 2");
  }
  lintLater(video, problems, leeway);
  const { scenes, settings } = video;
  const { duration } = plan;
  const range = TYPES[settings.type]?.seconds;
  const goal = settings.length ? lengthOf(settings.length) : undefined;
  if (goal) {
    // in words, because that is what can be changed
    const said = plan.words.filter(({ w }) => w).length;
    const middle = goal[0] ? (goal[0] + goal[1]) / 2 : goal[1] * 0.96;
    const off = Math.max(5, Math.round((Math.abs(duration - middle) * said) / duration / 5) * 5);
    if (duration > goal[1] * leeway) problems.warn("len", 1, `${Math.round(duration)} s, and it should be ${settings.length}`, said ? `cut about ${off} words: first what the viewer knows, or sees anyway` : "leave out a scene, or make some shorter with hold:");
    else if (duration * leeway < goal[0]) problems.warn("len", 1, `only ${Math.round(duration)} s, and it should be ${settings.length}`, said ? `there is room for about ${off} words: what would the viewer ask next?` : "add a scene, or make some longer with hold:");
  } else if (range && duration > range[1] * 1.2 * leeway) problems.warn("len", 1, `${Math.round(duration)} s is long for type ${settings.type} (${range[0]} to ${range[1]} s)`, "cut what the viewer can do without, or split it in two");
  else if (!range && duration > 180 * leeway) problems.warn("len", 1, `${Math.round(duration)} s: most viewers leave a video this long`, "cut it, or split it into parts of one idea each");
  const opening = scenes[0];
  const first = words(opening?.prose.join(" ") ?? "").join(" ");
  if (/^(hi|hello|hey|welcome|in this video|today (we|i|you)|this video)\b/.test(first)) problems.warn("hook", opening.line, "it opens with a greeting or an announcement", "open with the question, the result or the surprise itself");
  else if (opening) {
    // in a conversation the first one to speak has to get there
    const next = opening.turns.find((t) => t > opening.spoken[0] + 0.1);
    const long = next ? next - opening.spoken[0] : opening.items.length ? 0 : talks(opening);
    const card = opening.kind === "title" && scenes.length > 2 && opening.end - opening.start;
    if (long > 11 * leeway) problems.warn("hook", opening.line, `the first ${next ? "speaker" : "scene"} talks for ${Math.round(long)} s`, "get to the point within 8 s");
    else if (card && card > 6.5 * leeway) problems.warn("hook", opening.line, `the film begins with a card that stands still for ${card.toFixed(1)} s`, `keep one short sentence there and say the rest over scene 2${scenes[1].kind === "stage" ? ", or drop the card and make its title the title of the stage" : ""}`);
  }
  // people who talk with each other on the stage are no metaphor, unless the script says so
  const talk = scenes.some((s) => s.kind === "stage" && s.items.some((item) => isSpeaker(video, item)));
  if (settings.metaphor || (settings.approach === "entertaining" && !talk && scenes.some((s) => s.kind === "stage" && !/^(real|none)$/.test(s.opts.world ?? "")))) {
    const map = scenes.find((s) => s.kind === "map");
    // or the actors become what they stand for, before the eyes of the viewer
    const turned = scenes.findLast((s) => s.items.some(({ acts }) => acts.some(({ verb }) => verb === "becomes")));
    const stage = scenes.find((s) => s.kind === "stage" && s.opts.world !== "real");
    const add = 'add "## map: What it stands for" with lines like "- 👩‍🍳 Cook = ⚙️ CPU core"';
    const story = scenes.slice(0, map?.index).filter((s) => s.kind === "stage" && s.opts.world !== "real");
    const cast = story.flatMap((s) => s.items).filter((item) => item.label);
    // diagrams show the real parts, so whoever has a name from there is no character of a story
    const parts = scenes.filter((s) => /^(flow|board)$/.test(s.kind) && s.opts.world !== "metaphor").flatMap((s) => s.items.filter((item) => item.verb !== "arrow").map((item) => telling(item.label))).filter((words) => words.length);
    const known = (label = "") => parts.some((words) => words.every((word) => telling(label).includes(word)));
    const most = (list: Item[]) => list.filter((item) => known(item.label)).length > Math.max(1, list.length * 0.4);
    const named = (list: Item[]) => [...new Set(list.filter((item) => known(item.label)).map((item) => quote(item.label)))].slice(0, 3).join(" and ");
    if (!map && turned) {
      if (!turned.opts.limit) problems.warn("ground", turned.line, "it does not say where the metaphor stops being true", 'add "limit: ..." under the title of this stage, and say it');
      else if (settings.voice !== "none" && !says([...turned.prose, ...(scenes[turned.index + 1]?.prose ?? [])].join(" "), turned.opts.limit, 0.3)) problems.warn("ground", turned.line, "the voice never says where the metaphor stops being true", "say it in this scene, once everybody is what they stand for");
      const kept = turned.items.filter(({ label, from, acts }) => label && !from && !acts.some(({ verb }) => verb === "becomes" || verb === "hide"));
      if (kept.length > turned.items.filter(({ label, from }) => label && !from).length / 2) problems.warn("ground", turned.line, `nobody learns what ${kept.slice(0, 3).map((item) => quote(item.label)).join(", ")} ${kept.length > 1 ? "stand" : "stands"} for`, `let them become it, too: {${kept[0].label}: becomes 🌐 Browser}`);
    } else if (!map && most(cast)) problems.warn("ground", story[0].line, `${named(cast)} are real parts, so this scene is no metaphor`, `write "world: real" under its title${settings.metaphor ? ' and delete "metaphor:" at the top' : ""}. Or tell it with everyday things (a clerk, a tray of letters), and ${add}`);
    else if (!map && settings.metaphor) problems.warn("ground", stage?.line ?? 1, "the metaphor is never tied to the real thing", add);
    else if (!map) problems.warn("ground", stage!.line, "does this scene show the real thing, or a metaphor for it?", `the real thing: write "world: real" under its title; neither, such as a joke: "world: none". A metaphor: ${add}`);
    else if (most(map.items) && !map.items.some((item) => known(item.right?.label))) problems.warn("ground", map.line, `the map is the wrong way round: ${named(map.items)} are the real parts`, 'the story comes first, as in "- 👩‍🍳 Cook = ⚙️ CPU core"; and let the everyday things act on the stage, not the real parts');
    else {
      if (!map.opts.limit) problems.warn("ground", map.line, "it does not say where the metaphor stops being true", 'add "limit: ..." to the map scene, and say it');
      else if (settings.voice !== "none" && !says([...map.prose, ...(scenes[map.index + 1]?.prose ?? [])].join(" "), map.opts.limit, 0.3)) problems.warn("ground", map.line, "the voice never says where the metaphor stops being true, so the limit is on screen for a moment only", "say it in the last sentence of this scene");
      const played = new Set(cast.flatMap((item) => [...telling(item.label), item.icon]));
      const strangers = map.items.filter((item) => item.label && ![...telling(item.label), item.icon].some((word) => played.has(word)));
      if (cast.length && strangers.length) problems.warn("ground", map.line, `${strangers.map((item) => quote(item.label)).join(", ")} ${strangers.length > 1 ? "are" : "is"} explained but never seen in the story`, "let each one act in a stage scene before the map, under the same name");
      const real = map.items.flatMap((item) => (item.right ? [telling(item.right.label)] : [])).filter((words) => words.length);
      const early = cast.find((item) => real.some((words) => words.every((word) => telling(item.label).includes(word))));
      if (early) problems.warn("ground", early.line, `${quote(early.label)} is a real name in the middle of the story`, "call it what it is there (a door, a shelf); the map gives the real name");
    }
  }
  const mute = settings.voice === "none" ? [] : scenes.filter((scene) => scene.items.length && !scene.prose.length && !scene.clip && !scene.postcard);
  if (mute.length) problems.warn("mute", mute[0].line, `nobody speaks in scene ${mute.map((scene) => `${scene.index + 1} (${scene.kind})`).join(", ")}`, "write the narration after the items, with an empty line before it");
  const lost = settings.voice === "none" && settings.captions === "off" ? scenes.filter((s) => plan.words.some(({ s: t }) => t >= s.start && t < s.end)) : [];
  if (lost.length) problems.warn("silent", lost[0].line, `voice: none and captions: off, so nobody hears or reads the narration of scene ${lost.map((s) => s.index + 1).join(", ")}`, "delete it: a scene then lasts as long as reading it takes. For a stage, {marks} and {pause 1} are enough");
  for (const scene of scenes) if (scene.choice?.views.length || scene.change?.t || scene.know) {
    const spoken = plan.words.filter(({ s, w }) => w && s >= scene.start && s < scene.end);
    const wrong = scene.choice ? misjudged(scene, spoken) : scene.know ? misinformed(scene, spoken) : misplaced(scene, spoken);
    if (wrong) problems.warn("sum", scene.line, `the voice says "${wrong.said}", but ${wrong.shown}`, "say what the picture has worked out, or put the numbers right");
  }
  for (const { kind, items } of scenes) for (const { written, label, line } of kind === "stat" ? items : []) {
    const wrong = written && sizeOf(written, label)?.wrong;
    if (wrong) problems.warn("sum", line, wrong, "put the numbers right, or the word between them");
  }
  for (const scene of scenes) {
    const wrong = miscounted(scene, plan.words.filter(({ w }) => w));
    if (wrong) problems.warn("sum", scene.line, `the voice says "${wrong.said}" at ${clock(wrong.t)}, but it is at ${wrong.there} by then`, "say how far it is, or put the sentence where the number is right");
    for (const { rate, label, line, cue } of scene.items) if (rate && Math.floor(rate.per * 10 ** rate.places * scene.end) - Math.floor(rate.per * 10 ** rate.places * cue) < 2) problems.warn("still", line, `"${label}" hardly moves while it is on screen: ${totalAt(rate, cue)} to ${totalAt(rate, scene.end)}`, "take what happens in a larger place, or a smaller unit");
  }
  for (const scene of scenes) if (scene.edit && scene.items.length && !scene.items.some(({ detail }) => detail)) problems.warn("proof", scene.items[0].line, "nobody learns who or what says so", `add it behind the evidence: - ${scene.items[0].label.slice(0, 40)} | the organiser`);
  for (const scene of scenes) if (scene.kind === "words") {
    const long = scene.spoken[1] - scene.spoken[0];
    if (long > 22 * leeway) problems.warn("len", scene.line, `large type for ${Math.round(long)} s tires the eyes`, "keep the strongest sentences, and show the rest: a list, a flow, a stat");
    if (!scene.verses?.length) problems.warn("empty", scene.line, "there are no words to show", "write the narration below it, with an empty line before it");
  }
  for (const scene of scenes) lintScene(scene, plan, settings.motion === "calm" ? 13 : 10, problems, scene.items.some((item) => isSpeaker(video, item)), leeway);
  for (const scene of scenes) if (scene.kind === "photos") {
    const order = scene.items.toSorted((a, b) => a.cue - b.cue);
    const twice = order.find((item, i) => i && [item.target, item.verb, item.size, item.at].join() === [order[i - 1].target, order[i - 1].verb, order[i - 1].size, order[i - 1].at].join());
    if (twice) problems.warn("still", twice.line, `${twice.target} comes twice in a row and looks the same`, `move in on what is said (${twice.target} 60,40 x3)${unseen(video, twice.target!)}, or leave one out`);
  }
  const pace = plan.words.length / (scenes.reduce((sum, s) => sum + talks(s), 0) / 60 || Infinity);
  if (plan.words.length > 30 && (pace > 228 || pace < 100)) problems.warn("pace", 1, `${Math.round(pace)} words a minute is ${pace > 200 ? "fast" : "slow"}`, `set speed: ${pace > 200 ? "0.92" : "1.1"}, or another voice`);
}

/** Whether an actor has a voice of their own. */
const isSpeaker = ({ cast }: Video, item: Item) => cast.some(({ name }) => name.toLowerCase() === item.label.toLowerCase());

/** What spins or flows in a drawing until it is told to stop. */
const running = ({ drawing, items, end }: Scene) => (drawing ? items : []).flatMap(({ acts }) => acts.flatMap(({ verb, t }) => (verb === "spin" || verb === "flow" ? [{ from: t, long: (acts.find((act) => act.t > t && act.verb === "stop")?.t ?? end) - t }] : [])));

/** Where nothing seems to change in a drawing of somebody's own. Only its pictures tell. */
const doubts = new WeakMap<Scene, { from: number; to: number; longest: number }[]>();
function tellStill(scene: Scene, plan: Plan, from: number, to: number, problems: Problems): void {
  const heard = plan.words.filter(({ s, e }) => s > from - 0.1 && e < to + 0.1).map(({ w }) => w);
  const said = heard.length > 8 ? `${heard.slice(0, 4).join(" ")} ... ${heard.slice(-4).join(" ")}` : heard.join(" ");
  problems.warn("still", scene.line, `nothing changes from ${clock(from)} to ${clock(to)}${said && `, while the voice says "${said}"`}`, scene.items.some((x) => Number.isFinite(x.cue)) || scene.kind !== "title" ? "add an item for these words, cut them, or give them a scene of their own" : "split it, or use a kind that builds up (list, flow, stage)");
}

function lintScene(scene: Scene, plan: Plan, longest: number, problems: Problems, talk: boolean, leeway: number): void {
  doubts.delete(scene);
  const items = scene.items.filter((x) => Number.isFinite(x.cue));
  const { clip } = scene;
  const plays = (clip?.parts ?? []).map((part) => ({ from: part.start, long: (part.to - part.from) / clip!.speed }));
  const alone = clip?.sound === "on" ? Math.max(...plays.map(({ long }) => long)) : 0;
  if (alone > 20) problems.warn("clip", scene.line, `the clip plays for ${Math.round(alone)} s without the narrator`, "show the 5 to 15 s that matter: from: and to:, or {play 12-20} in the narration");
  if (clip?.sound === "on" && existsSync(clip.path)) for (const { from, to } of clip.parts) {
    const first = Math.min(to, Math.max(from, heardIn(clip.path, clip.seconds).find(([a, b]) => b > from + 0.1 && a < to)?.[0] ?? to));
    const wait = (first - from) / clip.speed;
    if (wait > 4) problems.warn("clip", scene.line, `for ${wait.toFixed(1)} s nobody speaks and the recording is silent, too`, first < to ? `begin at second ${(first - 0.8).toFixed(1)}: from: ${(first - 0.8).toFixed(1)}, or {play ${(first - 0.8).toFixed(1)}-${to.toFixed(1)}} in the narration` : "sound: off, then the voice goes on over it");
  }
  // on a stage, another one begins to move with each turn of the talk
  const turns = talk && scene.kind === "stage" ? scene.turns : [];
  // what is given its own time moves for as long as that, in this visit
  const slow = [...scene.items.flatMap(({ acts }) => acts), ...(scene.phases ?? [])].flatMap(({ t, long }) => (long && t >= scene.start ? [{ from: t, long: Math.min(long, scene.end - t) }] : []));
  // while a recording plays, a clock runs, somebody travels at the speed of the number in the corner or has time to think, something changes
  // all the time, and whose turn it is looks at their own hands
  const busy = [...plays, ...slow, ...(scene.yours ?? []).map(({ t, end }) => ({ from: t, long: end - t })), ...(scene.kind === "atlas" ? items.filter(({ to }) => to).flatMap((route) => timesFor(scene, route.label).slice(0, 1).map((t) => ({ from: route.cue, long: Math.min(t, scene.end) - route.cue })).filter(({ long }) => long > 0)) : []), ...(scene.kind === "race" ? runOf(scene) : []), ...(scene.answer ? [{ from: scene.answer - thinkOf(scene), long: thinkOf(scene) }] : []), ...running(scene)];
  const times = [scene.start, ...stirs(scene), ...turns, ...(scene.drawing ? scene.items.map(({ heard }) => heard) : []), ...busy.flatMap(({ from, long }) => Array.from({ length: Math.ceil(long) + 1 }, (_, i) => from + Math.min(i, long))), ...items.map((x) => x.cue), ...scene.items.flatMap((x) => x.acts.map((act) => act.t)), ...[...scene.camera, ...scene.directions].map((x) => x.t), ...(scene.kind === "dots" ? sharesOf(scene, plan.words).map((x) => x.t) : []), ...(scene.dial?.stops.map(({ t }) => t) ?? []), ...(scene.edit ? [scene.edit.t, scene.edit.read] : []), ...(scene.verses ?? []).flatMap((verse) => verse.words.map(({ t }) => t)), scene.end].filter((t) => Number.isFinite(t) && t >= scene.start).sort((a, b) => a - b);
  const quick = scene.dial?.stops.find(({ t }) => scene.dial!.stops.some((other) => other.t > t && other.t - t < 0.45));
  if (quick) problems.warn("rush", scene.line, `the dial hardly rests at ${quick.says}, so viewers cannot turn it to that`, "fewer stops, or more words or a {pause 1} between them");
  for (let i = 1; i < times.length; i++) {
    const [from, to] = [times[i - 1], times[i]];
    // a photo moves by itself, and so do a number that runs, the rain, and a camera that goes slowly
    const alive = scene.kind === "photos" || scene.items.some(({ rate }) => rate) || scene.weather || scene.directions.some(({ weather, t }) => weather && t <= from) || (scene.drift && !/^(?:follow|cuts)$/.test(scene.drift.way));
    if (to - from <= (longest + (alive ? 3 : 0)) * leeway) continue;
    // in a drawing of one's own, things may move that no item names
    if (scene.kind === "custom") doubts.set(scene, [...(doubts.get(scene) ?? []), { from, to, longest: longest * leeway }]);
    else tellStill(scene, plan, from, to, problems);
  }
  // pictures are there from the start, and so are people on a stage and the names in a chart
  const first = Math.min(...items.map((item) => item.cue), ...scene.items.flatMap((item) => item.acts.map((act) => act.t)));
  if (scene.kind === "compare") {
    // the name of a row is no answer yet
    const rows = items.map((item, i) => ({ item, from: i ? item.cue : scene.start, to: Math.min(...(item.sides ?? [item.cue])) }));
    const row = rows.find(({ from, to }) => to < scene.end && to - from > 3 * leeway);
    if (row) {
      const { item, from, to } = row;
      const soon = (item.sides?.[1] ?? Infinity) < (item.sides?.[0] ?? item.cue) ? item.right! : (item.left ?? item);
      problems.warn("empty", item.line, `nothing but ${item.left ? quote(item.label) : "the title"} and empty places for ${(to - from).toFixed(1)} s`, `say ${quote(soon.label || soon.icon)} in the first sentence${item.left ? " about it" : ""}, or say this before`);
    }
  } else if (/^(list|steps|recap|flow|stat)$/.test(scene.kind) && first < scene.end && first - scene.start > 3 * leeway) problems.warn("empty", scene.line, `nothing but the title and empty places for ${(first - scene.start).toFixed(1)} s`, `name ${quote(name(items.reduce((a, b) => (b.cue < a.cue ? b : a))))} in the first sentence, or say this before`);
  // in front of a pattern, such as a sky full of stars, everything floats
  if (scene.kind === "stage" && !scene.opts.bg?.startsWith(":art/")) {
    const people = scene.items.filter((item) => alive(item.icon) && !item.on && !(item.at && Number.isFinite(item.at[1])));
    for (const item of scene.items.filter((item) => CARRIED.test(alike(item.icon)) && !item.on && Number.isFinite(item.at?.[1]) && item.count === 1)) {
      const [x] = item.at!;
      // on a table it is in its place
      if (!people.length || scene.items.some((other) => other !== item && !alive(other.icon) && !other.on && other.at && Number.isNaN(other.at[1]) && Math.abs(other.at[0] - x) < 9)) continue;
      const owner = people.find((one) => one.label && item.label.toLowerCase().startsWith(one.label.toLowerCase())) ?? people.reduce((a, b) => (Math.abs((b.at?.[0] ?? 50) - x) < Math.abs((a.at?.[0] ?? 50) - x) ? b : a));
      problems.warn("float", item.line, `${quote(name(item))} hangs in the air`, `put it into a hand: - ${[shortArt(item.icon), item.label, "on", name(owner), item.hidden && "hidden"].filter(Boolean).join(" ")}`);
      break;
    }
  }
  if (scene.kind === "photos") {
    const order = items.toSorted((a, b) => a.cue - b.cue);
    const short = order.find((item, i) => (order[i + 1]?.cue ?? scene.end) - (i ? item.cue : scene.start) < 1.3 / leeway);
    if (short) problems.warn("rush", short.line, `the photo ${quote(name(short))} is there for ${((order[order.indexOf(short) + 1]?.cue ?? scene.end) - Math.max(scene.start, short.cue)).toFixed(1)} s`, "say more about it, or leave it out");
  }
  // three pages that are loaded together are one thing to see
  const cues = items.filter((x) => x.said && x.said !== "-" && !x.from && !x.copy).map((x) => x.cue).sort((a, b) => a - b);
  for (let i = 0; i + 2 < cues.length; i++) if (cues[i + 2] - cues[i] < 0.9 && cues[i] > scene.start + 0.5) {
    problems.warn("rush", scene.line, `three items appear within a second at ${clock(cues[i])}`, "say a few words about each, or show them in two scenes");
    break;
  }
  if (scene.prose.length && scene.end - scene.start < 1.9 / leeway) problems.warn("rush", scene.line, `the scene lasts ${(scene.end - scene.start).toFixed(1)} s`, "join it with its neighbour or say more");
  for (const item of items) {
    if (scene.kind === "stage" && item.at && (item.at[0] < 0 || item.at[0] > 100) && !item.acts.some((act) => act.verb === "to")) problems.warn("outside", item.line, `${quote(name(item))} waits outside and never comes in`, `write {${name(item)}: to 60} in the narration`);
    const count = words(written(item)).length;
    const needed = 0.4 + count * 0.2;
    if (scene.end - item.cue < needed / leeway) problems.warn("read", item.line, `${quote(name(item))} is on screen for ${(scene.end - item.cue).toFixed(1)} s and needs ${needed.toFixed(1)} s`, "say it earlier, shorten it, or add hold: 2");
    const shown = words(item.label);
    // evidence is quoted word for word
    if (shown.length >= 8 && scene.kind !== "edit" && ` ${words(scene.prose.join(" ")).join(" ")} `.includes(` ${shown.join(" ")} `)) problems.warn("dup", item.line, `${quote(item.label)} is read aloud word for word`, "shorten the label to two to four of these words");
  }
}

const meet = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** When something happens on the boards of those who know something. */
const turns = (scene: Scene): number[] => (scene.know ? [...scene.items.flatMap(({ cue, clue }) => [cue, clue!.come]), ...replayed(scene).map(({ come }) => come), scene.know.told, scene.know.replay, scene.know.cover, scene.know.open, ...scene.know.named.map(({ t }) => t)] : []);
/** When something happens in a rule that changes, or in a choice, or to what somebody knows. */
const stirs = (scene: Scene): number[] => (scene.know ? turns(scene).filter(Number.isFinite) : moves(scene));
const moves = ({ change, choice, items }: Scene): number[] => (change ? [change.t, ...(change.heard ?? []), ...items.flatMap(({ move }) => (move!.from === move!.to ? [move!.lit] : [move!.t, move!.t + 0.5]))] : choice ? [...choice.views.map(({ t }) => t), ...choice.named.map(({ t }) => t), choice.picked] : []).filter(Number.isFinite);

/** When each item is there as it stays: a row waits for its other side, and amounts grow for a while. A second is added to it by `moments`. */
function settled({ items, kind }: Scene): number[] {
  const more = kind === "compare" ? 0.1 : kind === "stat" ? 0.5 : 0;
  return items.map(({ cue, sides }) => {
    // not when the next one is taking its place
    const next = Math.min(...items.map((other) => other.cue).filter((other) => other > cue + 0.01));
    return Math.max(cue, Math.min(Math.max(cue, ...(sides ?? [])) + more, next - 1.3));
  });
}

/** Moments worth looking at: a little after each arrival, and the end of every scene. Of a photo, one is enough. */
export function moments(scene: Scene): number[] {
  // of large type, each verse just before the next one comes
  if (scene.verses?.length) return scene.verses.map((_, i, all) => +((all[i + 1]?.t ?? scene.end) - 0.3).toFixed(2));
  const { clip } = scene;
  const played = clip ? clip.parts.flatMap((part) => [0.3, 0.7].map((k) => part.start + ((part.to - part.from) / clip.speed) * k - 0.95)) : [];
  // the camera takes its time to get where it is going on a photo
  const photos = scene.kind === "photos" ? scene.items.map((x) => x.cue).sort((a, b) => a - b).map((cue, i, all) => cue + ((all[i + 1] ?? scene.end) - cue) * 0.85 - 0.95) : settled(scene);
  // in a drawing of one's own, something goes on from one word to the next: its middle tells more than its ends
  const told = [...scene.items.flatMap((item) => (item.verb === "keep" ? [leaves(item) - 0.1] : [])), ...scene.items.flatMap(({ counted }) => (counted === undefined ? [] : [counted - 1.15, counted])), ...(scene.focus ?? []).flatMap(({ t, item }) => [t, ...(item?.gap?.goes ? [item.gap.goes.t] : []), ...(item?.noted ? [item.noted] : [])])];
  // a rule before it changes, after it has, and when everybody is where it sends them
  const { change, choice, know } = scene;
  if (know) told.push(...turns(scene).filter((t) => t > scene.start).map((t) => t - 0.2));
  if (change) told.push(change.t - 1.3, change.t + 0.3, ...scene.items.flatMap(({ move }) => (move!.from === move!.to ? [] : [move!.t + 0.6])));
  if (choice) told.push(...choice.views.map(({ t }) => t + 0.5), choice.picked);
  const steps = scene.kind === "custom" ? [scene.start, ...scene.items.map((x) => x.cue).filter(Number.isFinite).sort((a, b) => a - b), scene.end] : [];
  const middles = steps.slice(1).flatMap((to, i) => (to - steps[i] > 2.4 ? [(steps[i] + to) / 2 - 0.95] : []));
  // where the script falls silent, there is something to look at
  const quiet = scene.rests.map(({ t, long }) => t + long * 0.6 - 0.95);
  const ends = scene.kind === "race" ? finishes(scene).map(({ t }) => t - 0.6) : scene.answer ? [scene.answer] : scene.edit ? [scene.edit.t - 1.2, scene.edit.read - 1.05] : [];
  // where viewers can turn a dial, all that they can turn it to
  const turned = scene.dial?.stops.length ? rests(scene).map(({ t }) => t - 0.95) : [];
  // a blow is over in no time, and light takes its time
  const filmed = scene.directions.map(({ verb, t }) => (verb === "shake" ? t - 0.85 : t + 0.5));
  const all = [...told, ...filmed, ...ends, ...turned, ...middles, ...quiet, ...played, ...photos, ...scene.items.flatMap((x) => x.acts.flatMap((act) => (act.verb === "to" ? [act.t, act.t + wayOf(act) + 0.05] : act.verb === "becomes" ? [act.t - 0.35, act.t + 0.5] : scene.drawing && /^(?:along|draw)$/.test(act.verb) ? [act.t, act.t + wayOf(act) + 0.05] : [act.t]))), ...scene.camera.map((x, i, all) => (scene.drawing ? x.t + 0.4 : scene.kind === "atlas" ? Math.min(x.t + 1.9, (all[i + 1]?.t ?? Infinity) - 1.4) : x.t)), ...(scene.kind === "stage" ? scene.turns : [])].filter(Number.isFinite).map((t) => t + 0.95);
  return [...new Set([...all, ...(scene.kind === "photos" ? [] : [scene.end - 0.06])].filter((t) => t > scene.start + 0.55 && t < scene.end).map((t) => +t.toFixed(2)))].sort((a, b) => a - b);
}

/** What the scene has understood from the narration, where that decides about everything in the picture: whoever sees it can put the sentence
 *  right. */
export function understood(scene: Scene, words: Word[]): string {
  // one word alone may come several times
  const said = (t: number) => {
    const at = words.findLastIndex(({ s, w }) => w && s <= t + 0.2);
    if (at < 0) return clock(t);
    return `${clock(Math.max(0, words[at].s))} "${words.slice(at, at + 3).filter(({ s }) => s < scene.end).map(({ w }) => w).join(" ").replace(/[.,!?;:]+$/, "")}"`;
  };
  if (scene.kind === "receipt") return `paper: ${scene.items.filter(({ slip }) => !slip).map((slip) => `${slip.label || slip.when} comes at ${said(slip.cue)}${slip.counted === undefined ? "" : `, ${slip.written} at ${said(slip.counted)}`}`).join("; ")}`;
  if (scene.edit) return `pencil: comes at ${said(scene.edit.t)}, "${sentence(scene.edit, true)}" is there at ${said(scene.edit.read)}`;
  if (scene.items.some(({ kept }) => kept)) return `note: ${scene.items.filter(({ kept }) => kept).map((item) => `${item.verb === "keep" ? "keeps" : "ticks"} ${[item.kept!.label, item.kept!.value && `"${item.kept!.value}"`].filter(Boolean).join(" ")} at ${said(item.verb === "keep" ? leaves(item) : item.cue)}`).join(", ")}`;
  if (scene.items.some(({ rate }) => rate)) return `runs: ${reached(scene.items, scene.end, clock)}`;
  // whatever else a scene shows may be about the number in the corner
  if (scene.runs && scene.items.some(({ written, label, detail }) => /\d/.test(`${written ?? ""}${label}${detail}`))) return `corner: ${meanwhile(scene, clock)}`;
  const { change, choice } = scene;
  if (scene.know) return `knows: ${whatIsKnown(scene, said)}`;
  if (change) return `rule: the new one comes at ${said(change.t)}${scene.items.filter(({ move }) => move!.from !== move!.to).map((item) => `, ${name(item)} goes to ${change.sides[item.move!.to].label} at ${said(item.move!.t)}`).join("")}`;
  if (choice) return `cases: ${choice.views.map(({ t, at }) => `${at < choice.cases.length ? shortly(choice.cases[at].label) : "the worst of each"} at ${said(t)}`).join(", ")}; ${choice.winners.map(name).join(" and ")} at ${said(choice.picked)}`;
  if (scene.kind !== "day") return "";
  return `hand: ${(scene.focus ?? []).map(({ item, over }) => (!item ? "all of the day" : item.gap ? `${item.gap.since} to ${item.gap.to.when} = ${item.label}${item.gap.goes ? ` for "${item.gap.goes.item.label}"` : ""}` : item.clock ? `${over ? `end of ${item.label}, ${item.clock.written}` : `${item.when} ${item.label}`}` : item.label)).join(" > ")}`;
}

/** What each of these moments looks like, very small and without the captions. */
const prints = new WeakMap<Scene, Map<number, Uint8ClampedArray>>();

/** Whether nothing has changed in a scene from one of its moments to another, as far as anybody has looked. */
export function same(scene: Scene, a: number, b: number): boolean {
  const [x, y] = [a, b].map((t) => prints.get(scene)?.get(t));
  return !!x && !!y && x.reduce((sum, value, i) => sum + Math.abs(value - y[i]), 0) / x.length < 0.35;
}

/** Problems of the picture. The composer may be a small one: positions are the same at every size. */
export function lintPicture(composer: Composer, problems: Problems): void {
  const watch = new Watch(composer.pen);
  // whatever the camera looks at, each thing has a place of its own, and that is what can be wrong
  composer.plain = true;
  try {
    lintScenes(composer, watch, problems);
  } finally {
    watch.end();
    composer.plain = false;
  }
  lintCamera(composer, problems);
  const { scenes } = composer.view.video;
  for (const scene of scenes) {
    const { entry } = scene;
    const before = scenes[scene.index - 1];
    if (entry?.text && !composer.finds(scene)) {
      if (entry.on) problems.warn("unseen", scene.line, `enter: "${entry.text}" is not in the picture yet when the scene begins`, "name something that is there from the start");
      else problems.error("option", scene.line, `enter: nothing is called "${entry.text}"`, [before && `in the scene before: ${namesIn(before)}`, entry.way !== "zoom" && `in this one: ${namesIn(scene)}`, "or a word that can be read there"].filter(Boolean).join("; "));
    }
    lintStopped(scene, problems);
  }
}

/** What comes or happens while the picture stands still, or while something else is shown again. */
function lintStopped(scene: Scene, problems: Problems): void {
  const { directions, start, end } = scene;
  for (const one of directions) if (one.seconds !== 0 && /^(?:freeze|replay)$/.test(one.verb)) {
    const frozen = one.verb === "freeze";
    const next = directions.find(({ verb, t }) => verb === one.verb && t > one.t)?.t ?? end;
    const until = frozen ? next : Math.min(next, one.t + rerun(one, start));
    // what has just begun is seen when the picture goes on
    const lost = happens(scene).find(({ t }) => t > one.t + 0.05 && t < until - (frozen ? 0.3 : 0.6));
    if (lost) problems.warn("unseen", lost.item.line, `"${name(lost.item)}" ${lost.comes ? "comes" : "does something"} at ${clock(lost.t)}, and nobody sees it: the picture ${frozen ? "is frozen" : "goes back"} from ${clock(one.t)} to ${clock(until)}`, frozen ? "{freeze off} before that word" : "a shorter {replay 2}, or more words before it");
  }
}

/** What comes or happens where the camera is not looking. */
function lintCamera(composer: Composer, problems: Problems): void {
  const { pen, view } = composer;
  for (const scene of view.video.scenes) {
    const looks = scene.camera.filter(({ item }) => item);
    if (!looks.length || /^(?:shot|clip|dots|custom)$/.test(scene.kind)) continue;
    let told = 0;
    for (const { item, t, comes } of happens(scene)) {
      const look = scene.camera.findLast((look) => look.t < t + 0.1);
      const next = scene.camera.find((other) => other.t > t);
      // on its way there it is seen, or the next look brings it in time
      if (!look?.item || t < look.t + (look.how ? 0 : 0.5) || (next && next.t < t + 0.7) || look.item === item || look.also?.includes(item) || told > 1) continue;
      const r = composer.seen(scene, item, Math.min(t + 0.7, scene.end - 0.05));
      if (!r) continue;
      const inside = Math.max(0, Math.min(r.x + r.w, pen.W) - Math.max(r.x, 0)) * Math.max(0, Math.min(r.y + r.h, pen.H) - Math.max(r.y, 0));
      if (inside > r.w * r.h * 0.6) continue;
      told++;
      const [what, where] = [name(item), name(look.item)];
      problems.warn("camera", item.line, `"${what}" ${comes ? "comes" : "does something"} at ${clock(t)}, and nobody sees it: the camera looks at ${where}`, `{zoom out} before that word, or {zoom ${what}}`);
    }
  }
}

function lintScenes(composer: Composer, watch: Watch, problems: Problems): void {
  const { pen, view, surface } = composer;
  const small = createSurface(96, 54).getContext("2d");
  const floor = floorOf(pen);
  const read = new Set<string>();
  /** What was wrong at home is wrong on every visit. */
  const there = new Set<string>();
  for (const { name, line } of view.video.scenes.flatMap(iconsIn).filter(({ name }, i, all) => all.findIndex((x) => x.name === name) === i)) {
    const recipe = recipeOf(name);
    if (recipe) {
      const stock = stockOf(recipe);
      if (stock && !hasIcon(stock) && !ownPicture(view.video, stock)) problems.error("art", line, `no picture ${stock}`, "use an emoji, a named icon or an object from nv help objects");
      continue;
    }
    const own = ownPicture(view.video, name);
    if (own) {
      const { file = "" } = own;
      if (file && file !== "home" && !read.has(file)) for (const slip of drawingIn(resolve(view.video.dir, file)).slips) problems.error("drawing", line, `${file}:${slip.line}: ${slip.what}`, slip.fix);
      read.add(file);
      if ("missing" in own) problems.error("icon", line, `${name}: ${file} has no part "${own.missing}"`, `its parts: ${own.parts.join(", ") || "none with an id"}`);
      continue;
    }
    if (hasIcon(name)) continue;
    if (name.includes("#")) {
      problems.error("icon", line, `${name}: there is no ${name.slice(1).split("#")[0]}.svg beside the script`, ":kitchen#pot: is the part with the id pot in kitchen.svg; :home#pot: one of the scene that the film comes back to");
      continue;
    }
    const like = name.startsWith(":") && iconLike(name);
    problems.warn("icon", line, name.startsWith(":") ? `there is no icon ${name}` : `${name} is not among the pictures here, so not every computer can draw it`, `${like ? `:${like}:, or an emoji` : "take another emoji"}${like ? "" : ", or a name from lucide.dev/icons, such as :server:"}`);
  }
  for (const scene of view.video.scenes) {
    const captions = captioned(view.video, scene);
    const wrong = scene.kind === "formula" && formulaOf(texOf(scene).tex, texOf(scene).terms)?.wrong;
    if (wrong) problems.error("tex", scene.line, `the formula cannot be set: ${wrong}`);
    const places = view.screens.get(scene)?.places;
    const slip = places && misread(scene, (item) => item.kept?.value ?? (places.get(item)?.at as { text?: string } | undefined)?.text ?? "");
    if (slip) problems.warn("page", slip.item.line, `the voice says "${slip.said}", but ${slip.item.target} shows "${slip.there}"`, "say what stands there, or mark the place that you mean");
    const told = scene.home ? there : new Set<string>();
    /** `text`: the words that it is about, for whoever wants to find them. */
    const tell = (code: string, key: string, t: number, message: string, fix: string, text = "") => {
      if (known(code, key)) return;
      told.add(code + key);
      const { line, file } = writtenAt(scene, text);
      problems.warn(code, line, `${message} at ${clock(t)}${file ? ` (${file})` : ""}`, fix);
    };
    /** Whether it has been told, or as much has been told of its kind as anybody wants to hear. */
    const known = (code: string, key: string) => told.has(code + key) || [...told].filter((x) => x.startsWith(code)).length >= 3;
    const print = (t: number) => {
      composer.draw(t);
      small.drawImage(surface as unknown as CanvasImageSource, 0, 0, surface.width, (surface.height * (captions ? floor : pen.H)) / pen.H, 0, 0, 96, 54);
      return small.getImageData(0, 0, 96, 54).data;
    };
    for (const { from, to, longest } of doubts.get(scene) ?? []) {
      let [since, last] = [from, print(from + 0.02)];
      const count = Math.ceil(to - from);
      for (let i = 1; i <= count; i++) {
        const t = from + ((to - from - 0.04) * i) / count;
        const now = print(t);
        if (i < count && now.every((x, n) => Math.abs(x - last[n]) < 16)) continue;
        if (t - since > longest) tellStill(scene, view.plan, since, t, problems);
        [since, last] = [t, now];
      }
    }
    doubts.delete(scene);
    const boxes = scene.items.filter((x) => !x.from);
    /** A picture by the name that the script gives it. */
    const called = (d: Drawn) => {
      const box = d.text.startsWith(":art/") && /^(?:stage|flow)$/.test(scene.kind) ? boxes[Number(/^box (\d+)$/.exec(d.layer)?.[1]) - 1] : undefined;
      return shortArt(box ? name(box) : d.text);
    };
    const seenAt = new Map<number, Uint8ClampedArray>();
    prints.set(scene, seenAt);
    /** Words of which it has been told that they lie on something, or something on them. */
    const clash = new Set<string>();
    for (const t of moments(scene)) {
      seenAt.set(t, print(t));
      // a drawing of one's own may call something scenery: a sign by the road need not be read
      const seen = watch.drawn.filter((d) => d.alpha > 0.45 && d.layer !== "scenery" && !d.plain);
      // whoever walks past somebody hides them for a moment, and may
      const walking = new Set(scene.kind === "stage" ? boxes.flatMap((x, i) => (x.acts.some((act) => act.verb === "to" && t > act.t && t < act.t + wayOf(act) + 0.05) ? [`box ${i + 1}`] : [])) : []);
      // and so may what flies across a board
      walking.add("moving");
      // what somebody has been given is in their hand from then on, and its name with it
      const given = new Map(scene.kind !== "stage" ? [] : boxes.flatMap((x) => {
        const last = x.acts.findLast((act) => act.verb === "to" && act.t <= t);
        const by = last && !last.inside && fits(x.icon) ? findItem(scene, last.arg, boxes) : undefined;
        return by && alive(by.icon) ? [[x.label, `box ${boxes.indexOf(by) + 1}`] as const] : [];
      }));
      const texts = seen.filter((d) => d.kind === "text" && d.layer !== "caption");
      for (const d of texts) {
        const least = /^(code|terminal)$/.test(d.layer) ? 23 : 25.5;
        if (d.cut) tell("cut", d.layer, t, `${quote(d.text)} does not fit its place`, "shorten it", d.text);
        if (d.size < least && d.layer !== "address" && /\p{L}/u.test(d.text)) tell("small", d.layer, t, `${quote(d.text)} is ${Math.round(d.size)} px high`, /^(code|terminal)$/.test(d.layer) ? "show fewer or shorter lines" : "fewer items or shorter text", d.text);
        if (walking.has(d.layer)) continue;
        if (d.x < 4 || d.y < 4 || d.x + d.w > pen.W - 4 || d.y + d.h > (captions ? floor : pen.H - 4)) tell("outside", d.text, t, `${quote(d.text)} ${captions && d.y + d.h > floor ? "runs under the caption" : "leaves the picture"}`, "move it, or make it smaller", d.text);
        for (const other of seen) {
          if (other === d || other.layer === d.layer || `${other.layer} badge` === d.layer || walking.has(other.layer) || given.get(d.text) === other.layer || other.layer === "caption" || (other.kind === "text" && other.text < d.text)) continue;
          // a word on a card that belongs to something else, or two words on each other
          const share = meet(d, other) / Math.min(d.w * d.h, other.w * other.h || 1);
          // a picture behind a word leaves it readable, and for one in front of it there is a closer look
          if (other.kind === "icon" && other.after > d.after) continue;
          const limit = other.kind === "text" ? 0.1 : other.kind === "icon" ? 0.3 : d.layer.startsWith("arrow") ? 0.04 : 0.25;
          if (!(share > limit) || nested(d, other)) continue;
          clash.add(d.text).add(other.text);
          tell("overlap", [d.layer, other.layer].sort().join(), t, `${quote(d.text)} lies on ${other.text ? quote(called(other)) : `the box of ${other.layer}`}`, "move one of them, or shorten the text", d.text);
        }
      }
      // what only passes by is seen at one of two moments
      const found = slips(composer, watch, scene, t, walking).filter(({ code, key, text }) => !known(code, key) && !(code === "overlap" && clash.has(text)));
      const later = Math.min(scene.end - 0.06, t + 0.45);
      const still = found.length ? slips(composer, watch, scene, later > t + 0.2 ? later : t - 0.45, walking) : [];
      for (const { code, key, message, fix, text } of found) if (still.some((x) => x.code === code && x.key === key)) tell(code, key, t, message, fix, text);
      const read = texts.filter((d) => !/^(code|terminal|address|source)$/.test(d.layer));
      // of several pictures that a viewer chooses from, one is read
      const each = scene.parts?.map((part) => read.filter((d) => meet(d, part) > d.w * d.h * 0.5)) ?? [read];
      // the same word twice is read once, and a field of numbers is looked at
      const many = (scene.know?.facts.length ?? 0) > 8;
      const count = Math.max(...each.map((some) => [...new Set(some.filter(({ layer }) => !many || !layer.startsWith("fact")).map(({ text }) => text))].reduce((n, text) => n + words(text).length, 0)));
      // a day is a plan to be looked at, and what matters of it stands large
      if (count > (scene.kind === "day" ? 90 : scene.know ? 70 : 55)) tell("dense", "words", t, `${count} words on screen`, "show key words only, or split the scene");
    }
    for (const { item, at, of, front, larger, later } of scene.kind === "stage" ? astray(pen, scene) : []) {
      const who = of && quote(shortArt(name(of)));
      const stay = later ? `, or keep it there with {${item.label || item.art || `#${scene.items.indexOf(item) + 1}`}: to ${item.at![0]}}` : "";
      problems.warn("place", item.line, `${quote(shortArt(name(item)))} hovers at ${at.map(Math.round).join()} and not at ${item.at!.join()}, where ${!who ? "it would hide the title" : front ? `${who} would hide ${larger ? "its name" : "it"}` : `it would hide ${who}`}`, `${!who ? "give it another place" : !larger ? "give one of them another place" : front ? "leave its name out, or give one of them another place" : `list it before ${who}, who then stands in front of it`}${stay}`);
    }
  }
}

/** A chip or a bubble brings its own background, so it may lie on a picture. */
const nested = (d: Drawn, other: Drawn) => /^(bubble|label|world|heading)/.test(d.layer) && other.kind !== "text" && /^bubble/.test(d.layer);

interface Slip { code: string; key: string; message: string; fix: string; text: string }

/** Where the author has written some words that are seen in the picture: in the drawing, or as an item, or else somewhere in the scene. */
function writtenAt({ drawing, opts, items, line }: Scene, text: string): { line: number; file?: string } {
  const same = (words: string) => Boolean(text.trim()) && words.replace(/\s+/g, " ").trim() === text.trim();
  const texts = (part: Part): Part[] => (part.kind === "text" ? [part] : part.parts.flatMap(texts));
  const drawn = drawing && texts(drawing.root).find(({ lines }) => lines.some((one) => same(one.text)));
  if (drawn) return opts.file ? { line, file: `${opts.file}:${drawn.line}` } : { line: drawn.line };
  return { line: items.find(({ label, detail }) => same(label) || same(detail))?.line ?? line };
}

/** From here on the edge of a box is seen: the largest difference in red, green or blue. */
const SEEN = 20;
/** Words with less contrast than that are lost on somebody. */
const FAINT = 1.6;
/** Lines with less than that, such as those of a grid, trouble nobody. */
const LOUD = 2;

/** What is wrong with the words in the picture at `t`, as a viewer would see it: a line runs through one, one stands out of its box, one lies on
 *  another, or is covered, or has nearly the colour of what is behind it. */
function slips(composer: Composer, watch: Watch, scene: Scene, t: number, moving: Set<string>): Slip[] {
  const { pen, surface } = composer;
  const { width, height } = surface;
  const shot = (...without: Watch["without"]) => {
    watch.without = without;
    composer.draw(t);
    watch.without = [];
    return surface.getContext("2d").getImageData(0, 0, width, height).data;
  };
  const picture = shot();
  const { marks, drawn } = watch;
  const own = scene.kind === "custom";
  // behind the edge of a window nobody looks for a word
  const open = (d: Drawn) => !d.window || meet(d, d.window) > d.w * d.h * 0.6;
  const texts = drawn.filter((d) => d.kind === "text" && d.alpha > 0.45 && open(d) && !/^(scenery|caption)$/.test(d.layer) && !moving.has(d.layer) && /[\p{L}\p{N}]/u.test(d.text));
  const found: Slip[] = [];
  const add = (code: string, d: Drawn, message: string, fix: string) => found.push({ code, key: d.text.replace(/\d+/g, "#"), message, fix, text: d.text });
  /** The dots of the picture on a part of a text. */
  const dots = (d: Drawn, from: number, to: number, top: number, foot: number): number[] => {
    const [cols, rows] = [Math.max(2, Math.ceil(d.w * (to - from) * pen.S)), Math.max(2, Math.ceil(d.h * (foot - top) * pen.S))];
    return Array.from({ length: cols * rows }, (_, i) => place(d, from + ((to - from) * ((i % cols) + 0.5)) / cols, top + ((foot - top) * (Math.floor(i / cols) + 0.5)) / rows)).flatMap(([x, y]) => {
      const [u, v] = [Math.floor(x * pen.S), Math.floor(y * pen.S)];
      const { window: w } = d;
      return u < 0 || v < 0 || u >= width || v >= height || (w && (x < w.x || y < w.y || x > w.x + w.w || y > w.y + w.h)) ? [] : [(v * width + u) * 4];
    });
  };
  const contrast = (a: ArrayLike<number>, b: ArrayLike<number>) => {
    const [x, y] = [brightness(a), brightness(b)];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  const apart = (a: ArrayLike<number>, i: number, b: ArrayLike<number>, k: number) => Math.max(Math.abs(a[i] - b[k]), Math.abs(a[i + 1] - b[k + 1]), Math.abs(a[i + 2] - b[k + 2]));
  const bare = texts.length ? shot("words") : picture;
  const cards = drawn.filter((d) => d.kind === "box").map((d): [number, Mark] => [d.after - 1, { fill: true, paths: [d.corners], wide: 0, alpha: d.alpha, layer: d.layer, box: d, window: d.window }]);
  for (const d of texts) {
    // the boxes that it stands in, the smallest one first, and whether it stands in it
    const boxes = (d: Drawn) => [...marks.entries(), ...cards].filter(([i, mark]) => i < d.after && !mark.image && mark.alpha > 0.3 && mark.layer !== "scenery" && !vast(mark, pen) && !marker(mark, d) && !(mark.window && meet(d, mark.window) > d.w * d.h * 0.99) && [0.5, 0.2, 0.8].every((v) => within(place(d, 0.5, v), mark))).sort(([i, a], [k, b]) => a.box.w * a.box.h - b.box.w * b.box.h || k - i);
    const around = boxes(d);
    // the lines above it stand in a box, and there is no room in it for this one
    const { line = d } = d;
    const above = !(line === d ? around : boxes(line)).length && texts.map((x) => x.line ?? x).find((x) => x !== line && follows(x, line));
    const left = above && boxes(above).some(([, mark]) => outside(above, mark) === 0);
    if (left && dots(above, 0, 1, 0, 1).some((at) => apart(picture, at, picture, dots(line, 0, 1, 0, 1)[0] ?? at) >= SEEN)) {
      add("spill", d, `${quote(d.text)} stands below its box`, own ? "make the box higher, or pen.block(text, box, ...), which makes the letters smaller until all fits" : "shorten it");
      continue;
    }
    if (around.some(([, mark]) => outside(d, mark) > 0.04)) {
      const all = dots(d, 0, 1, 0, 1);
      const sofar = found.length;
      for (const [i, mark] of around) {
        // nobody sees this one; a card is seen in every look, if only by its edges
        const without = cards.some(([, card]) => card === mark) ? undefined : shot(i);
        if (without && all.filter((at) => apart(picture, at, without, at) >= SEEN).length < (mark.fill ? all.length * 0.04 : Math.max(0.4, crossing(d, mark)) * d.h * mark.wide * pen.S ** 2 * 0.3)) continue;
        if (outside(d, mark) > 0.04) add("spill", d, `${quote(d.text)} stands out of its box`, own ? `make the box wider, or pen.label(..., { fit: ${Math.round(mark.box.w * 0.88)} }) or pen.block(...)` : "shorten it");
        break;
      }
      if (found.length > sofar) continue;
    }
    // a line through it, if it can be seen there
    for (const [i, mark] of marks.entries()) {
      if (mark.image || mark.alpha < 0.25 || mark.layer === "scenery" || crossing(d, mark) < 0.4) continue;
      const without = shot(i);
      const changed = dots(d, 0, 1, 0.28, 0.8).filter((at) => apart(picture, at, without, at) > 90 || (apart(picture, at, without, at) > SEEN && contrast(picture.subarray(at, at + 3), without.subarray(at, at + 3)) > LOUD)).length / pen.S ** 2;
      if (changed < crossing(d, mark) * d.h * Math.max(mark.wide, 1) * 0.3) continue;
      add("crossed", d, `a line runs through ${quote(d.text)}`, own ? `move one of them, or write it on a plate after the line: pen.chip(text, x, y, { size: ${Math.round(d.size)} })` : "shorten it, or give the things another order");
      break;
    }
    if (d.color?.[0] !== "#" || d.shown < 0.45) continue;
    // a name written over the night is looked at here in broad daylight
    if (scene.postcard && scene.light && d.layer === "title") continue;
    const ink = [1, 3, 5].map((i) => parseInt(d.color!.slice(i, i + 2), 16));
    /** Its colour at a dot, on what is behind it. */
    const mixed = (at: number, behind: ArrayLike<number>) => ink.map((c, i) => c * d.shown + behind[at + i] * (1 - d.shown));
    const covered = () => add("overlap", d, `${quote(d.text)} is covered in part`, own ? "draw it after what covers it, or move one of them" : "move one of them");
    // half a letter by half a letter: whether its colour would be there without what is drawn after it. Between two words it never is, and
    // whoever passes by may hide it
    const later = marks.flatMap(({ box: { x, y, w, h }, wide, layer }, i) => (i >= d.after && !moving.has(layer) && meet(d, { x: x - wide / 2, y: y - wide / 2, w: w + wide, h: h + wide }) ? [i] : []));
    if (later.length) {
      const halves = Math.max(1, Math.round(d.w / (d.h * 0.3)));
      const most = (list: number[]) => Math.max(0, ...list);
      /** The halves in which hardly any of it can be seen. */
      const lost = (among: number[], seen: ArrayLike<number>, behind: ArrayLike<number>) => among.filter((k) => {
        const all = dots(d, k / halves, (k + 1) / halves, 0.12, 0.95);
        return all.length > 5 && most(all.map((at) => apart(seen, at, behind, at))) < 0.25 * most(all.map((at) => apart(mixed(at, behind), 0, behind, at)));
      });
      const gone = lost([...Array(halves).keys()], picture, bare);
      if (gone.length && lost(gone, shot(...later), shot(...later, "words")).length < gone.length) {
        covered();
        continue;
      }
    }
    // letter by letter: whether it stands out from what is behind it
    const parts = Math.max(1, Math.floor(d.w / (d.h * 1.1)));
    for (let k = 0; k < parts; k++) {
      const all = dots(d, k / parts, (k + 1) / parts, 0.12, 0.95);
      if (all.length < 6) continue;
      const contrasts = all.map((at) => contrast(mixed(at, bare), bare.subarray(at, at + 3))).sort((a, b) => a - b);
      const least = contrasts[contrasts.length >> 1];
      if (least >= FAINT) continue;
      const middle = place(d, (k + 0.5) / parts, 0.5);
      if (marks.some((mark, i) => i >= d.after && mark.fill && !mark.image && mark.alpha > 0.5 && within(middle, mark))) covered();
      else add("faint", d, `${quote(d.text)} can hardly be read on what is behind it (contrast ${least.toFixed(1)})`, own ? `another colour (look.ink on light, "#FFFFFF" on dark), or a plate: pen.chip(text, x, y, { size: ${Math.round(d.size)} })` : scene.drawing ? 'give it a fill of its own in the drawing, such as "#1B1F27", or a plate behind it' : "take another look:, bg: or color");
      break;
    }
  }
  // of what belongs together, `lintScenes` leaves it to the drawing how close it is
  const under = (d: Drawn) => marks.some((mark, i) => i >= d.after && mark.fill && !mark.image && mark.alpha > 0.9 && within(place(d, 0.5, 0.5), mark));
  for (const d of texts) for (const other of drawn) {
    if (other === d || other.alpha < 0.45 || other.kind === "box" || meet(d, other) < Math.min(d.w * d.h, other.w * other.h) * 0.1) continue;
    if (other.kind === "text") {
      if (other.layer === d.layer && other.text > d.text && texts.includes(other) && upright(d) && upright(other) && !under(d) && !under(other)) add("overlap", d, `${quote(d.text)} lies on ${quote(other.text)}`, "move one of them, or shorten the text");
    } else if (other.after > d.after && !moving.has(other.layer) && other.layer !== "scenery" && marks[other.after - 1]?.image) {
      // of a picture in front of a word, only what hides its letters counts
      const [open, blank] = [shot(other.after - 1), shot(other.after - 1, "words")];
      const ink = dots(d, 0, 1, 0.1, 0.95).filter((at) => apart(open, at, blank, at) > 60);
      if (ink.filter((at) => apart(open, at, picture, at) > 60).length > ink.length * 0.08) add("overlap", d, `${quote(d.text)} lies under ${quote(other.text)}`, own ? "draw the words after the picture, or move one of them" : "move one of them, or shorten the text");
    }
  }
  return found;
}

/** Whether something stands straight, so that the box around it is no larger than itself. */
const upright = ({ corners: [a, b, , d] }: Drawn) => Math.abs(b[1] - a[1]) < 2 && Math.abs(d[0] - a[0]) < 2;
/** What is so large that nobody takes it for a box: a floor, a sky, the sheet itself. */
const vast = ({ box: { x, y, w, h } }: Mark, { W, H }: Pen) => (w * h > W * H * 0.5) || [x <= 2, y <= 2, x + w >= W - 2, y + h >= H - 2].filter(Boolean).length > 1;
/** Whether a line is the next one of the same text. */
const follows = (a: Drawn, b: Drawn) => /\p{L}{2}/u.test(a.text) && a.layer === b.layer && Math.abs(a.h - b.h) < 1 && a.color === b.color && b.y - a.y > a.h * 0.9 && b.y - a.y < a.h * 1.45 && (Math.abs(a.x - b.x) < 2 || Math.abs(a.x + a.w / 2 - b.x - b.w / 2) < 2);
/** A stroke of a marker behind one of the words of a line. */
const marker = ({ box }: Mark, { h, w, line }: Seen) => box.h < h * 1.35 && box.w < (line?.w ?? w);
