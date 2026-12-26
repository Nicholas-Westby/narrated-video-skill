// Looks at the video so that Claude need not: every moment at which something has just appeared is laid out in
// memory, and the geometry and the timing are checked against what viewers can follow.
import { existsSync, readdirSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { createSurface } from "./canvas.ts";
import { type Composer, captioned, iconsIn } from "./compose.ts";
import { rests } from "./dial.ts";
import { hasIcon, iconLike } from "./icons.ts";
import type { Drawn } from "./pen.ts";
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
import { floorOf } from "./scenes/common.ts";
import { CARRIED, alive } from "./scenes/figure.ts";
import { texOf } from "./scenes/formula.ts";
import { thinkOf } from "./scenes/question.ts";
import { finishes, runOf } from "./scenes/race.ts";
import { TYPES } from "./styles.ts";
import type { Item, Rect, Scene, Video, Word } from "./types.ts";
import type { Plan } from "./timeline.ts";
import { sharesOf } from "./scenes/dots.ts";
import { sizeOf } from "./scenes/size.ts";
import { formulaOf } from "./tex.ts";
import { clock } from "./numbers.ts";

const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}'’]+/gu) ?? [];
/** The words that carry the meaning. */
const telling = (text: string) => words(text).filter((word) => !/^(a|an|the|my|your|our|his|her|their|its|of|to|in|on|and|or|new)$/.test(word));
const quote = (text: string) => `"${text.length > 38 ? `${text.slice(0, 36)}…` : text}"`;

/** What every lint means, for `nv help lints`. */
export const LINTS: Record<string, string> = {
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
  small: "letters too small to read on a phone",
  cut: "text that did not fit, even at the smallest size, and lost its end",
  outside: "something leaves the picture or runs under the captions",
  borders: "a map shows a border that not everybody agrees with: say whose view it is, in source:",
  icon: "an emoji or a :name: that is in no set of pictures here, so it looks different on every computer, or is not there at all",
  proof: "a sentence is corrected, and nobody learns who or what says so",
  page: "the voice says another number than the marked place on the screenshot shows",
  blur: "a frame or a drawing in the picture may show what you blur: nobody could read the words in it",
  clip: "a recording plays too long on its own, or the voice and the recording wait for each other",
  change: "a new rule that moves nobody, or everybody: it shows best beside somebody for whom nothing changes",
  choose: "an offer that is the best in every case, so that there is nothing to choose",
  sum: "the voice has worked out something else than the picture: another winner, another amount, another outcome",
  way: "a scene for one answer (if:) that whoever gave it does not need",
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
  const { scenes, settings } = video;
  const { duration } = plan;
  const range = TYPES[settings.type]?.seconds;
  const goal = settings.length ? lengthOf(settings.length) : undefined;
  if (goal) {
    // in words, because that is what can be changed
    const said = plan.words.filter(({ w }) => w).length;
    const middle = goal[0] ? (goal[0] + goal[1]) / 2 : goal[1] * 0.9;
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
  const mute = settings.voice === "none" ? [] : scenes.filter((scene) => scene.items.length && !scene.prose.length && !scene.clip);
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

/** What people have in their hands. */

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
  // while a recording plays, a clock runs, somebody travels at the speed of the number in the corner or has time to think, something changes
  // all the time, and whose turn it is looks at their own hands
  const busy = [...plays, ...(scene.yours ?? []).map(({ t, end }) => ({ from: t, long: end - t })), ...(scene.kind === "atlas" ? items.filter(({ to }) => to).flatMap((route) => timesFor(scene, route.label).slice(0, 1).map((t) => ({ from: route.cue, long: Math.min(t, scene.end) - route.cue })).filter(({ long }) => long > 0)) : []), ...(scene.kind === "race" ? runOf(scene) : []), ...(scene.answer ? [{ from: scene.answer - thinkOf(scene), long: thinkOf(scene) }] : [])];
  const times = [scene.start, ...stirs(scene), ...turns, ...busy.flatMap(({ from, long }) => Array.from({ length: Math.ceil(long) + 1 }, (_, i) => from + Math.min(i, long))), ...items.map((x) => x.cue), ...scene.items.flatMap((x) => x.acts.map((act) => act.t)), ...scene.camera.map((x) => x.t), ...(scene.kind === "dots" ? sharesOf(scene, plan.words).map((x) => x.t) : []), ...(scene.dial?.stops.map(({ t }) => t) ?? []), ...(scene.edit ? [scene.edit.t, scene.edit.read] : []), ...(scene.verses ?? []).flatMap((verse) => verse.words.map(({ t }) => t)), scene.end].filter(Number.isFinite).sort((a, b) => a - b);
  const quick = scene.dial?.stops.find(({ t }) => scene.dial!.stops.some((other) => other.t > t && other.t - t < 0.45));
  if (quick) problems.warn("rush", scene.line, `the dial hardly rests at ${quick.says}, so viewers cannot turn it to that`, "fewer stops, or more words or a {pause 1} between them");
  for (let i = 1; i < times.length; i++) {
    const [from, to] = [times[i - 1], times[i]];
    // a photo moves by itself, and so does a number that runs
    if (to - from <= (longest + (scene.kind === "photos" || scene.items.some(({ rate }) => rate) ? 3 : 0)) * leeway) continue;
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
  if (scene.kind === "stage") {
    const people = scene.items.filter((item) => alive(item.icon) && !item.on && !(item.at && Number.isFinite(item.at[1])));
    for (const item of scene.items.filter((item) => CARRIED.test(item.icon) && !item.on && Number.isFinite(item.at?.[1]) && item.count === 1)) {
      const [x] = item.at!;
      // on a table it is in its place
      if (!people.length || scene.items.some((other) => other !== item && !alive(other.icon) && !other.on && other.at && Number.isNaN(other.at[1]) && Math.abs(other.at[0] - x) < 9)) continue;
      const owner = people.find((one) => one.label && item.label.toLowerCase().startsWith(one.label.toLowerCase())) ?? people.reduce((a, b) => (Math.abs((b.at?.[0] ?? 50) - x) < Math.abs((a.at?.[0] ?? 50) - x) ? b : a));
      problems.warn("float", item.line, `${quote(name(item))} hangs in the air`, `put it into a hand: - ${item.icon} ${item.label} on ${owner.label || owner.icon}${item.hidden ? " hidden" : ""}`);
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

/** The longest that a way across the stage takes. */
const WALK = 1.75;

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
  const all = [...told, ...ends, ...turned, ...middles, ...quiet, ...played, ...photos, ...scene.items.flatMap((x) => x.acts.flatMap((act) => (act.verb === "to" ? [act.t, act.t + WALK] : act.verb === "becomes" ? [act.t - 0.35, act.t + 0.5] : [act.t]))), ...scene.camera.map((x, i, all) => (scene.kind === "atlas" ? Math.min(x.t + 1.9, (all[i + 1]?.t ?? Infinity) - 1.4) : x.t)), ...(scene.kind === "stage" ? scene.turns : [])].filter(Number.isFinite).map((t) => t + 0.95);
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
  const { pen, view, surface } = composer;
  const small = createSurface(96, 54).getContext("2d");
  const floor = floorOf(pen);
  for (const { name, line } of view.video.scenes.flatMap(iconsIn).filter(({ name }, i, all) => all.findIndex((x) => x.name === name) === i && !hasIcon(name))) {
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
    const told = new Set<string>();
    const tell = (code: string, key: string, t: number, message: string, fix: string) => {
      if (told.has(code + key) || [...told].filter((x) => x.startsWith(code)).length >= 3) return;
      told.add(code + key);
      problems.warn(code, scene.line, `${message} at ${clock(t)}`, fix);
    };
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
    const seenAt = new Map<number, Uint8ClampedArray>();
    prints.set(scene, seenAt);
    for (const t of moments(scene)) {
      seenAt.set(t, print(t));
      // a drawing of one's own may call something scenery: a sign by the road need not be read
      const seen = pen.drawn.filter((d) => d.alpha > 0.45 && d.layer !== "scenery");
      // whoever walks past somebody hides them for a moment, and may
      const walking = new Set(scene.kind === "stage" ? scene.items.filter((x) => !x.from).flatMap((x, i) => (x.acts.some((act) => act.verb === "to" && t > act.t && t < act.t + WALK) ? [`box ${i + 1}`] : [])) : []);
      // and so may what flies across a board
      walking.add("moving");
      const texts = seen.filter((d) => d.kind === "text" && d.layer !== "caption");
      for (const d of texts) {
        const least = /^(code|terminal)$/.test(d.layer) ? 23 : 25.5;
        if (d.cut) tell("cut", d.layer, t, `${quote(d.text)} does not fit its place`, "shorten it");
        if (d.size < least && d.layer !== "address" && /\p{L}/u.test(d.text)) tell("small", d.layer, t, `${quote(d.text)} is ${Math.round(d.size)} px high`, /^(code|terminal)$/.test(d.layer) ? "show fewer or shorter lines" : "fewer items or shorter text");
        if (walking.has(d.layer)) continue;
        const card = seen.find((other) => other.kind === "box" && other.layer === d.layer && meet(d, other) > d.w * d.h * 0.4);
        if (card && meet(d, card) < d.w * d.h * 0.97) tell("overlap", `${d.layer} edge`, t, `${quote(d.text)} runs over the edge of its card`, "shorten it");
        if (d.x < 4 || d.y < 4 || d.x + d.w > pen.W - 4 || d.y + d.h > (captions ? floor : pen.H - 4)) tell("outside", d.text, t, `${quote(d.text)} ${captions && d.y + d.h > floor ? "runs under the caption" : "leaves the picture"}`, "move it, or make it smaller");
        for (const other of seen) {
          if (other === d || other.layer === d.layer || `${other.layer} badge` === d.layer || walking.has(other.layer) || other.layer === "caption" || (other.kind === "text" && other.text < d.text)) continue;
          // a word on a card that belongs to something else, or two words on each other
          const share = meet(d, other) / Math.min(d.w * d.h, other.w * other.h || 1);
          // a picture behind a word leaves it readable, one in front of it does not
          const hidden = other.kind === "icon" && seen.indexOf(other) > seen.indexOf(d);
          const limit = other.kind === "text" || hidden ? 0.1 : other.kind === "icon" ? 0.3 : d.layer.startsWith("arrow") ? 0.04 : 0.25;
          if (share > limit && !nested(d, other)) tell("overlap", [d.layer, other.layer].sort().join(), t, `${quote(d.text)} lies on ${other.text ? quote(other.text) : `the box of ${other.layer}`}`, "move one of them, or shorten the text");
        }
      }
      const read = texts.filter((d) => !/^(code|terminal|address|source)$/.test(d.layer));
      // of several pictures that a viewer chooses from, one is read
      const each = scene.parts?.map((part) => read.filter((d) => meet(d, part) > d.w * d.h * 0.5)) ?? [read];
      // the same word twice is read once, and a field of numbers is looked at
      const many = (scene.know?.facts.length ?? 0) > 8;
      const count = Math.max(...each.map((some) => [...new Set(some.filter(({ layer }) => !many || !layer.startsWith("fact")).map(({ text }) => text))].reduce((n, text) => n + words(text).length, 0)));
      // a day is a plan to be looked at, and what matters of it stands large
      if (count > (scene.kind === "day" ? 90 : scene.know ? 70 : 55)) tell("dense", "words", t, `${count} words on screen`, "show key words only, or split the scene");
    }
  }
}

/** A chip or a bubble brings its own background, so it may lie on a picture. */
const nested = (d: Drawn, other: Drawn) => /^(bubble|label|world|heading)/.test(d.layer) && other.kind !== "text" && /^bubble/.test(d.layer);
