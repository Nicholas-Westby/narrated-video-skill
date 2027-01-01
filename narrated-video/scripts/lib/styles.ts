// Two independent choices shape a video. Its type says what it is for: length and beats. Its approach says how
// it feels: voice, look, motion and tone. Both are data, so `nv help NAME` can print one of them and nothing else.

import { createHash } from "node:crypto";
import { basename } from "node:path";
import type { Art } from "./art.ts";
import { recipeOf } from "./recipes.ts";

/** The plain voice behind each persona of local-tts that has only one. */
const BEHIND: Record<string, string> = {
  "confident-presenter": "af_heart", "confident-presenter-sarah": "af_sarah", "excited-explainer": "am_fenrir", "excited-explainer-michael": "am_michael", "documentary-guide": "bf_emma",
  "calm-narrator": "bm_george", "warm-storyteller": "af_sarah", "warm-storyteller-kore": "af_kore", "brisk-announcer": "bm_fable",
};
export const voiceBehind = (voice: string): string => (Object.hasOwn(BEHIND, voice) ? BEHIND[voice] : voice);
/** Voices that are easy to tell apart, without the ones that are taken. */
export const freeVoices = (taken: string[]): string[] => ["af_bella", "bm_george", "am_fenrir", "bf_emma", "am_michael", "af_sarah"].filter((voice) => !taken.map(voiceBehind).includes(voice));

/** `gap` is the silence between scenes: the time to take in a new picture before the voice goes on. */
export interface Approach { voice: string; look: string; motion: string; gap: number; /** How fast its voice speaks, against its usual speed. */ speed?: number; /** Whether what happens on screen can be heard. */ sounds?: boolean; about: string; tone: string }

/** Voices are personas of the local-tts skill (or any of its voice names). */
export const APPROACHES: Record<string, Approach> = {
  straightforward: { voice: "confident-presenter", look: "daylight", motion: "calm", gap: 0.6, about: "clear and quick, no decoration", tone: "Say the point, then the proof. Short declarative sentences. No jokes, no metaphor unless one saves words." },
  engaging: { voice: "curious-host", look: "midnight", motion: "lively", gap: 0.6, about: "curious; a question pulls the viewer along", tone: "Open with a question or a surprise the viewer cares about, and hold the answer back for a few seconds. Speak to 'you'. One idea per scene; end a scene on something the next one answers." },
  entertaining: { voice: "excited-explainer", look: "pop", motion: "bouncy", gap: 0.6, speed: 0.9, sounds: true, about: "playful; a running metaphor with characters", tone: "Build one world (a kitchen, a harbour) and stay in it: the same characters return, want something, and get into trouble. Jokes come from the subject, never beside it, and the picture tells them: a face that changes, a stamp, somebody who walks into it. Then map every character to the real thing." },
  story: { voice: "documentary-guide", look: "storybook", motion: "calm", gap: 0.95, about: "unhurried; events in order, with a turn", tone: "Someone wants something, something is in the way, something changes. Concrete places, dates and objects. Let one quiet sentence stand alone after the turn." },
  brisk: { voice: "brisk-announcer", look: "broadcast", motion: "lively", gap: 0.45, speed: 0.93, about: "a news desk: headline first, then facts", tone: "Headline in the first five seconds. Numbers and names, no adjectives. Every sentence could be the last one." },
  technical: { voice: "patient-teacher", look: "blueprint", motion: "calm", gap: 0.7, about: "precise; diagrams, code and exact terms", tone: "Name a thing, show it, then use the name. Exact terms, defined once. Say what fails and how you would notice." },
};

export interface Type { approach: string; voice?: string; seconds: [number, number]; about: string; beats: string }

export const TYPES: Record<string, Type> = {
  tutorial: { approach: "straightforward", voice: "patient-teacher", seconds: [45, 180], about: "how to do something", beats: "the finished result (shot, or a title of one sentence) > what you need > one scene per step (shot, code, terminal) > how to tell it worked (title)" },
  overview: { approach: "engaging", seconds: [50, 130], about: "what something is and how its parts fit", beats: "the question, asked over the first picture of the thing (flow, shot, stage) > the answer in one sentence > the parts, one by one > the parts working together (flow, board) > why it matters (stat, compare) > the one thing to remember (title)" },
  tldr: { approach: "brisk", seconds: [15, 50], about: "the point of something long", beats: "the conclusion in one sentence (title), or if a decision is wanted, a case from the source that shows what is wrong > two or three reasons (list, stat, chart) > what to do now (title), and that case put right" },
  teaser: { approach: "engaging", seconds: [10, 30], about: "makes people come, try or read something; often upright and without sound", beats: "what it is, in one sentence, with the logo (title) > two or three things they get (list, shot, stage) > when and where (stat) > what to do (title)" },
  day: { approach: "straightforward", voice: "confident-presenter-sarah", seconds: [25, 80], about: "a preview of the day or week ahead", beats: "one scene of the kind day: the appointment that decides everything > backwards from it to what must be done first > the free {gap} for that > what is left > {all}. A week: a timeline" },
  explainer: { approach: "entertaining", seconds: [50, 150], about: "how or why something works", beats: "a question over a picture > the thing itself at work, and what would happen without it (drawing, board, race, compare, chart, code) > the one thing to keep (title; a recap only from about 90 s). For what nobody can picture, first the metaphor at work (stage, with the question as its title) > trouble in it (stage) > what each part really is, and where the comparison breaks (becomes, or map, with limit) > then the real thing" },
};

/** `tv`: a format of television, and what it sets where the top of a script says nothing else. */
export interface Format { about: string; home: string; beats: string; tv?: Partial<Record<"camera" | "grade" | "enter" | "overlay", string>> }
/** Ways to tell a film around one idea. Each says what its home is, the scene that it keeps coming back to, and what may be different there every time. */
export const FORMATS: Record<string, Format> = {
  mystery: { about: "something does not add up, and clue by clue it does", home: "the scene of the case, with the thing that does not fit in plain sight", beats: "home: the odd thing happens > a clue, looked at closely > home: the clue lies there, and the odd thing is odder > the clue that turns it around > home: the same thing happens again, and now it makes sense" },
  experiment: { about: "somebody makes a guess and tests it", home: "the bench with everything on it", beats: "home: the question and the guess > the test, and what came out > home: the guess gets a line through it, or a tick > what else it could have been, tested, too > home: what one may believe now" },
  cutaway: { about: "a thing is opened up, one part at a time", home: "the thing itself, drawn open", beats: "home: it runs, and nobody sees why > near: the first part, and what it does > home: that part stays lit > the next part > home: all of them at work, one after the other" },
  journey: { about: "one small thing is followed all the way", home: "a map of the way, with the traveller on it", beats: "home: where it starts and where it has to be > the first stop > home: the traveller has moved on > the stop where it could go wrong > home: it arrives, and the whole way lights up" },
  duel: { about: "two ways to do the same job, round by round", home: "both side by side, with the score", beats: "home: the job, and who thinks what > a round > home: who is ahead > the round that the other one wins > home: when to take which" },
  trial: { about: "something that everybody believes is accused", home: "the claim on the wall", beats: "home: the claim > what speaks for it > what speaks against it > home: the words that cannot stay go > the best case for it > home: what is left of the claim, and it is true" },
  assembly: { about: "something grows from nothing until it works", home: "the thing as far as it is", beats: "home: an empty place, and what it should do > the first part, and why > home: it is in, and what still fails > the part that is missing > home: it runs" },
  rescue: { about: "something breaks and is put right", home: "the place where it breaks", beats: "home: it runs, and it breaks > what the first look says, and why that is not it > home: the break again, slower, with the cause in sight > the repair > home: the same trouble comes, and nothing happens" },
  countdown: { about: "a deadline comes closer", home: "the clock, with all that has to be done before", beats: "home: the deadline, and what it is for > the thing that takes longest > home: what is left of the time > the thing that nobody thought of > home: done, with minutes to spare or not" },
  "before and after": { about: "the same place twice, and what made the difference", home: "that place", beats: "home: a day before > the one thing that changed > home: the same day after it > what it costs > home: both days at once" },
  sitcom: { about: "one room, one misunderstanding, and an audience that sees it coming", home: "the room in which everybody comes and goes", tv: { camera: "cuts" }, beats: "## postcard: the house, sting: scene > home: somebody wants something small, and says it badly {laugh} > home, hours later: it has got worse, because nobody asks {cut Ana} {ooh} {cut Ben} > the two who should have talked, alone {pause 1} {crickets} > home: it is cleared up {aww}, and the last line turns it around {freeze Ana}" },
  newscast: { about: "the news of one thing: a desk, a reporter on the spot, and what nobody knows yet", home: "the desk, with a ticker: at the top of the script", tv: { enter: "wipe" }, beats: "sting: news, and the headline in one sentence > home: what has happened {name: Ana Lee | News desk} > overlay: live | Harbour: who saw what {name: Ben Cole | Reporter} > the numbers (stat, chart) > home: what is certain, and what only probably > something light to end with" },
  "crime series": { about: "a case, a wall full of clues, and a suspect who did not do it", home: "the wall, with the clues and the threads between them (flow, or a drawing)", tv: { grade: "cold" }, beats: "## postcard: the place at night, sting: suspense > home: what is known, and the one thing that does not fit > that clue, close {snap Key} {flash} {gasp} > home: the threads lead to the wrong one {doom} > enter: ripple, grade: faded: how it really was > home: one thread moves, and all of it fits" },
  "nature film": { about: "a quiet voice watches somebody go about their life", home: "the place where they live, at another time of day whenever one sees it", tv: { camera: "drift" }, beats: "## postcard: the place, light: dawn > home: who lives here, and what they need today > overlay: binoculars: it begins, and the voice drops > what goes wrong {replay 3} > home, light: dusk: what has come of it > home, light: night: and tomorrow again" },
  "game show": { about: "two players, three questions, and a score that turns in the last one", home: "the studio, with both at their desks {score: Ana 0, Ben 0}", tv: { camera: "cuts" }, beats: "sting: win {applause}: who plays {name: Ana | Baker} > home: the first question {timer 10} {suspense}, both answers {split Ana, Ben}, and which is true {sound: right} > the second one, which everybody gets wrong {fail} > home: the last one counts double {sound: drum} > {win} {cheer} {confetti}: its answer is the idea" },
  "reality show": { about: "they tell the camera what they would never tell each other", home: "the room that they share", tv: { camera: "cuts" }, beats: "home: it happens, and nobody says a word {ooh} > one of them, alone with the camera, says what she thinks {name: Ana | Cleans the kitchen} > home, overlay: cctv | Kitchen, 23:14: what really happened {replay 3} > the other one, alone > home: all of them, and the one sentence that had to be said {freeze Ben}" },
  "soap opera": { about: "everybody has a secret, and a look says more than a sentence", home: "the drawing room, with the fire on", tv: { grade: "glamour", enter: "dissolve" }, beats: "home: a letter comes {soap} > she knows, and says nothing {glamour Ana} > somewhere else: who wrote it > home: it comes out {zoom Ben} {gasp} {freeze Ben} > home: and one more thing that nobody asked about {doom}" },
  infomercial: { about: "everybody fails at something simple, until there is a thing for it", home: "the kitchen table where it goes wrong", tv: { enter: "star" }, beats: "home, grade: noir: it goes wrong, and again {fail} > there must be a better way! {win}: the thing, in colour > how it works, in three steps > and that is not all: a second use {ooh} > before | after (compare) > home: the same table, and nobody fails {timer 1:00}" },
  "sports broadcast": { about: "two commentators, a match, and the moment that decided it", home: "the field {score: Ana 0, Ben 0}", tv: { overlay: "live" }, beats: "## postcard: the stadium {cheer} > home: who plays, and what each of them wants > the first goal {cheer} {replay 3} > half time: why it went like that (flow, stat) > home: the last minute {timer 60} > the goal that counts, once more and slowly > home: what one learns from it" },
  "talk show": { about: "a host, a sofa, and a guest who sees it differently", home: "the desk and the sofa", tv: { camera: "cuts" }, beats: "sting: win {applause}: the host says it as a joke {laugh} > home: the guest {name: Ben | Has counted bees for 30 years} > what the guest has brought (clip, or a drawing) > home: a second guest does not agree {ooh} {split Ana, Ben} > home: the last question, and an answer in one sentence {applause}" },
  "cooking show": { about: "something is made on one counter, and a part of it was prepared earlier", home: "the counter, with all that is needed on it", tv: { camera: "follow" }, beats: "home: how it will look, and what it takes > the first step, close > home: and here is one that was prepared earlier {laugh} > the step where it goes wrong, and how one sees that > home: the last step {timer 20} > home: somebody tastes it {applause}" },
};
const CALLED: [RegExp, string][] = [
  [/^(?:sit ?-?com(?:edy)?|situation comedy|comedy)$/, "sitcom"], [/^(?:(?:tv|evening) )?news(?: ?cast| show| ?reel| ?room| broadcast| report)?$/, "newscast"], [/^(?:true )?crime(?: (?:show|drama|film|story))?$|^(?:police|detective) (?:series|show|drama|story)$|^whodunn?it$/, "crime series"],
  [/^(?:nature|wildlife|animal) (?:documentary|show|programme|program)$/, "nature film"], [/^(?:game|quiz) ?-?show$/, "game show"], [/^reality(?: ?tv)?$/, "reality show"], [/^(?:soap|telenovela|melodrama)$/, "soap opera"], [/^(?:tele ?-?shopping|shopping channel|commercial)$/, "infomercial"],
  [/^sports?(?: show| cast| ?cast| match)?$/, "sports broadcast"], [/^(?:late[- ]?night(?: show)?|chat ?show|talk ?show)$/, "talk show"], [/^(?:cookery|baking|cooking)(?: ?show)?$/, "cooking show"], [/^before (?:&|\/|\+) after$/, "before and after"],
];
/** The format that somebody means, if it is one of these. */
export function formatOf(text: string): string | undefined {
  const plain = text.trim().toLowerCase().replace(/^(?:an?|the)\s+/, "");
  return Object.hasOwn(FORMATS, plain) ? plain : CALLED.find(([test]) => test.test(plain))?.[1];
}

export interface Look {
  about: string;
  /** Draws frames, rules and arrows in a manner of its own. */
  art?: Art;
  /** The colour of its ornaments on a colour field. */
  trim?: string;
  /** One colour, or two for a gradient. */
  bg: string[];
  /** Scenes take turns with these instead. */
  cycle?: string[];
  grid?: string;
  ink: string; sub: string; card: string; line: string;
  hi: string; hiInk: string; alt: string; good: string; bad: string;
  /** Colour fields behind big statements, in turn; their text is `fieldInk`. */
  field: string[]; fieldInk: string;
  /** `hi` for numbers, lines and arrows: the same colour, or a shade of it that can be seen on the background. */
  mark: string;
  head: string; headWeight: number; body: string; caps?: boolean;
  radius: number; edge: number; shadow: "soft" | "solid" | "none";
}

export const LOOKS: Record<string, Omit<Look, "mark">> = {
  daylight: { about: "white, with nothing in the way", bg: ["#FFFFFF"], ink: "#10151C", sub: "#566070", card: "#F2F5FA", line: "#D5DDE8", hi: "#1757FF", hiInk: "#FFFFFF", alt: "#FF5C39", good: "#0A8F5B", bad: "#D4332B", field: ["#1757FF", "#0B2F94", "#0B7A5C"], fieldInk: "#FFFFFF", head: "Figtree", headWeight: 800, body: "Figtree", radius: 26, edge: 0, shadow: "none" },
  midnight: { about: "dark blue with one bright colour, as in an editor", bg: ["#0C111D", "#151E34"], ink: "#F1F4FC", sub: "#A9B4CD", card: "#1D2743", line: "#394767", hi: "#4FE3C1", hiInk: "#04231C", alt: "#FF9E7A", good: "#4FE38F", bad: "#FF8585", field: ["#0E6B63", "#3444B8", "#8C3159"], fieldInk: "#FFFFFF", head: "Figtree", headWeight: 800, body: "Figtree", radius: 26, edge: 0, shadow: "soft" },
  pop: { about: "another bright colour in every scene, thick outlines", bg: ["#FFD93D"], cycle: ["#FFD93D", "#8ADCFF", "#FFBDAA", "#D3C4FF", "#A2EBBB"], ink: "#1C1A22", sub: "#47424F", card: "#FFFFFF", line: "#1C1A22", hi: "#D81B50", hiInk: "#FFFFFF", alt: "#3D5AFE", good: "#0B7A43", bad: "#C2182B", field: ["#D81B50", "#3D3BD6", "#0B6E5B"], fieldInk: "#FFFFFF", head: "Fredoka", headWeight: 700, body: "Fredoka", radius: 34, edge: 5, shadow: "solid" },
  storybook: { about: "dark green and gold with the letters of a book", bg: ["#17332E", "#21483F"], ink: "#FBF1DC", sub: "#C6D3C4", card: "#2B584D", line: "#4C7D70", hi: "#F7BE4F", hiInk: "#2A1C02", alt: "#EE8A6B", good: "#9BDB8F", bad: "#FF9B8A", field: ["#7A2E3A", "#274B7A", "#6B4A12"], fieldInk: "#FFF7E6", head: "Fraunces", headWeight: 700, body: "Figtree", radius: 18, edge: 0, shadow: "soft" },
  blueprint: { about: "white lines on blue paper with a grid", bg: ["#0F4396"], grid: "rgba(255,255,255,0.09)", ink: "#FFFFFF", sub: "#CFDEFA", card: "#1650AC", line: "#A9C5F5", hi: "#FFE45C", hiInk: "#13305F", alt: "#8CF2D2", good: "#8CF2B0", bad: "#FFB3A8", field: ["#0A2F6B", "#0A2F6B", "#0A2F6B"], fieldInk: "#FFFFFF", head: "JetBrains Mono", headWeight: 700, body: "Figtree", radius: 8, edge: 3, shadow: "none" },
  broadcast: { about: "black with one strong colour, headlines in capitals", bg: ["#13161B"], ink: "#FFFFFF", sub: "#BEC4CE", card: "#252A32", line: "#434A56", hi: "#E5202B", hiInk: "#FFFFFF", alt: "#FFC53D", good: "#4CD787", bad: "#FF8A80", field: ["#C9141F", "#1B49C9", "#0A6E53"], fieldInk: "#FFFFFF", head: "Oswald", headWeight: 700, body: "Figtree", caps: true, radius: 6, edge: 0, shadow: "none" },
  print: { about: "a poster on cream paper with a masthead and printer's marks: one sharp question, history, opinion", art: "print", trim: "#FFF8E2", bg: ["#FAF3DD"], ink: "#101E34", sub: "#494F56", card: "#FFFBEE", line: "#998F78", hi: "#154CB0", hiInk: "#FFFFFF", alt: "#B52F19", good: "#076149", bad: "#AA2618", field: ["#132343", "#9F301D", "#1648A0"], fieldInk: "#FFF8E2", head: "Oswald", headWeight: 700, body: "Figtree", caps: true, radius: 0, edge: 0, shadow: "none" },
  brass: { about: "an old instrument, engraved rules on deep green: patient stories, crafts, music, the sky", art: "brass", trim: "#FFCE80", bg: ["#153A3C", "#081D24"], ink: "#FFF4D9", sub: "#E0D9BD", card: "#17393A", line: "#8C836D", hi: "#FFCC76", hiInk: "#151F24", alt: "#7FE7D5", good: "#93E2B7", bad: "#FFAB98", field: ["#143637", "#362328", "#0E2A32"], fieldInk: "#FFF1D4", head: "Fraunces", headWeight: 700, body: "Figtree", radius: 3, edge: 0, shadow: "none" },
  scope: { about: "a screen for measuring with grid, cursors and reticles: signals, systems, anything that can be measured", art: "scope", trim: "#70EBF4", bg: ["#080E18"], ink: "#FBFCFF", sub: "#BCD0DF", card: "#111F30", line: "#526477", hi: "#73E9EF", hiInk: "#07161F", alt: "#FFD064", good: "#85F7C5", bad: "#FFA792", field: ["#0C1727", "#0F2833", "#1C1A2D"], fieldInk: "#FAFCFF", head: "Figtree", headWeight: 800, body: "Figtree", radius: 0, edge: 0, shadow: "none" },
};
export const LOOK_NAMES = Object.keys(LOOKS);

/** What gives films a colour of their own within a look. The first one is the look as it stands above. A colour that marks things
 *  stays away from those for right and wrong. */
export const MOODS: Record<string, Partial<Pick<Look, "hi" | "hiInk" | "alt" | "field">>[]> = {
  daylight: [
    {},
    { hi: "#6B3BEB", alt: "#E8590C", field: ["#6B3BEB", "#3A1D8C", "#0B6E8A"] },
    { hi: "#0A6A92", alt: "#E0562B", field: ["#0A6A92", "#083B52", "#3B3FA8"] },
    { hi: "#8A2BA0", alt: "#1D6FE0", field: ["#8A2BA0", "#4A1457", "#1D4E89"] },
  ],
  midnight: [
    {},
    { hi: "#7CC8FF", hiInk: "#06223A", alt: "#FFB86B", field: ["#2546B8", "#16296F", "#0E6B63"] },
    { hi: "#CBB2FF", hiInk: "#22104A", alt: "#7FE7C4", field: ["#5A36B0", "#351D70", "#0E6B63"] },
    { hi: "#FFCB5C", hiInk: "#2E1F00", alt: "#7CC8FF", field: ["#8C3159", "#551B35", "#3444B8"] },
  ],
  pop: [
    {},
    { hi: "#3D3BD6", alt: "#D81B50", field: ["#3D3BD6", "#08604F", "#D81B50"] },
    { hi: "#6A1FB0", alt: "#D81B50", field: ["#6A1FB0", "#08604F", "#D81B50"] },
  ],
  broadcast: [
    {},
    { hi: "#4C8DFF", hiInk: "#04122E", alt: "#FFC53D", field: ["#1B49C9", "#102B7A", "#C9141F"] },
    { hi: "#A78BFF", hiInk: "#170A3D", alt: "#FFC53D", field: ["#5A2FC2", "#34197A", "#1B49C9"] },
  ],
  storybook: [{}, { field: ["#274B7A", "#7A2E3A", "#6B4A12"] }, { field: ["#6B4A12", "#274B7A", "#7A2E3A"] }],
};

/** One of `n` things for a film, by the name of its folder: films that lie together look like a series, others do not look like
 *  the same film with other words, and none of them changes its looks when somebody edits its text. */
export const chosenFor = ({ dir }: { dir: string }, what: string, n: number): number =>
  createHash("sha256").update(`${what} ${basename(dir).normalize().toLowerCase()}`).digest().readUInt32BE() % n;

/** Code colours: every look shows code on the same dark panel, because syntax colours are tuned to it. */
export const CODE = { bg: "#12151F", bar: "#1E2331", ink: "#E8ECF6", dim: "#8791A8", key: "#C4A1FF", str: "#9BE59B", num: "#FFB86B", note: "#8791A8", call: "#7CC7FF" };
/** Captions: one dark plate on every look, so they stay readable over anything. */
export const CAPTION = { bg: "rgba(10,12,18,0.88)", ink: "#FFFFFF" };

/** What writers call these places too. */
const ALSO: Record<string, string> = {
  town: "city", downtown: "city", neighborhood: "street", neighbourhood: "street", village: "street", highway: "road", home: "room", house: "room", livingroom: "room", bedroom: "room", apartment: "room", hotel: "room", lobby: "room",
  park: "garden", yard: "garden", backyard: "garden", field: "farm", meadow: "garden", woods: "forest", jungle: "forest", ocean: "sea", harbor: "sea", harbour: "sea", port: "sea", island: "beach", store: "shop", market: "shop", supermarket: "shop",
  restaurant: "cafe", bar: "cafe", bakery: "cafe", coffeeshop: "cafe", classroom: "school", university: "school", laboratory: "lab", theatre: "theater", stage: "theater", cinema: "theater", station: "airport", datacenter: "warehouse", archive: "library", museum: "library", kingdom: "castle",
};
/** The backdrop somebody means, if there is one. */
export function placeOf(name: string): string | undefined {
  const plain = name.toLowerCase().replace(/^(the|a|an) /, "").replace(/[\s_-]/g, "");
  return Object.hasOwn(BACKDROPS, plain) ? plain : ALSO[plain];
}

/** The places that a stage is in: one, or two beside each other, as in `bg: kitchen | street`. */
export const placesOf = (bg = ""): Backdrop[] => bg.split(" | ").flatMap((name) => BACKDROPS[name] ?? []);

/** Whether one sees the sky from there. */
export const outside = ({ props }: Backdrop): boolean => props.some(([name]) => /^(?:☁|☀|🌲|🌵)/u.test(name));

/** Whether that is a sun or a moon. Where a script puts one on the stage, hidden or not, the place has none of its own: nobody has ever seen two moons. */
export function shining(icon: string): boolean {
  const { subject = "icon", o: { name = icon } = {} } = recipeOf(icon) ?? {};
  return subject === "icon" ? /^(?:[☀🌞\u{1F311}-\u{1F31D}]|:?(?:sun|moon):?$)/u.test(name) : /^(?:sun|moon|crescent)$/.test(subject);
}

export interface Backdrop { sky: [string, string]; ground: string; horizon: number; props: [icon: string, x: number, y: number, size: number][] }

/** Flat, slightly faded places for `stage`: colour fields with a few props, kept to the edges. */
export const BACKDROPS: Record<string, Backdrop> = {
  kitchen: { sky: ["#FFE9C9", "#FFDDB0"], ground: "#D98E5F", horizon: 72, props: [["🍳", 9, 17, 1.1], ["🥄", 17, 16, 0.8], ["🧂", 93, 65, 0.7], ["🪴", 6, 63, 0.9]] },
  office: { sky: ["#DDEBFA", "#C9DDF4"], ground: "#8FA9C8", horizon: 74, props: [["🖼️", 12, 20, 1], ["🕘", 90, 25, 0.9], ["🪴", 95, 62, 1.1], ["🗄️", 5, 63, 1.1]] },
  city: { sky: ["#BFE4FF", "#E7F5FF"], ground: "#7C8AA0", horizon: 76, props: [["🏢", 7, 56, 2], ["🏬", 20, 60, 1.6], ["🏙️", 92, 57, 2], ["☁️", 32, 13, 1], ["☁️", 74, 18, 0.8]] },
  street: { sky: ["#CDEBFF", "#EFF8FF"], ground: "#8B93A3", horizon: 74, props: [["🏠", 7, 57, 1.8], ["🌳", 18, 60, 1.2], ["🏡", 93, 57, 1.8], ["☁️", 36, 13, 1], ["☁️", 70, 12, 0.8]] },
  road: { sky: ["#BDE8FF", "#EAF8FF"], ground: "#5E6675", horizon: 66, props: [["🌳", 5, 53, 1.3], ["🌳", 95, 53, 1.4], ["☁️", 22, 14, 1], ["☁️", 76, 13, 1.1]] },
  sea: { sky: ["#BFEAFF", "#E9F9FF"], ground: "#2C8FC9", horizon: 62, props: [["☁️", 14, 14, 1.1], ["☁️", 92, 27, 0.9], ["☀️", 78, 14, 0.9], ["🏝️", 6, 55, 1]] },
  beach: { sky: ["#BFEAFF", "#FFF6DF"], ground: "#EFD08A", horizon: 70, props: [["🌴", 6, 53, 1.8], ["⛱️", 94, 60, 1.4], ["☀️", 76, 14, 0.9], ["🐚", 86, 78, 0.4]] },
  garden: { sky: ["#C9F0FF", "#F0FBFF"], ground: "#79B957", horizon: 66, props: [["🌳", 5, 53, 1.6], ["🌻", 94, 62, 1], ["🌷", 88, 66, 0.7], ["☁️", 26, 13, 1]] },
  forest: { sky: ["#BFE3CF", "#DDF2E3"], ground: "#4F8A5B", horizon: 70, props: [["🌲", 4, 54, 1.9], ["🌲", 13, 58, 1.4], ["🌲", 96, 54, 1.9], ["🌲", 87, 58, 1.4], ["🍄", 80, 76, 0.5]] },
  farm: { sky: ["#CDEFFF", "#F6FBEB"], ground: "#9CBF5A", horizon: 68, props: [["🌾", 5, 60, 1.2], ["🌾", 12, 62, 0.9], ["🚜", 93, 60, 1.4], ["☁️", 28, 13, 1]] },
  desert: { sky: ["#FFE7B8", "#FFF6E0"], ground: "#E3B567", horizon: 68, props: [["🌵", 6, 55, 1.6], ["🌵", 94, 58, 1.2], ["☀️", 76, 14, 1]] },
  castle: { sky: ["#CFE3FA", "#EEF4FF"], ground: "#8FA37A", horizon: 72, props: [["🏰", 9, 50, 2.4], ["🌲", 95, 56, 1.6], ["🌲", 88, 60, 1.1], ["☁️", 40, 12, 0.9]] },
  space: { sky: ["#141033", "#2B1E5C"], ground: "#3D2E78", horizon: 86, props: [["🪐", 89, 28, 1.5], ["⭐", 14, 14, 0.4], ["⭐", 34, 8, 0.3], ["⭐", 66, 20, 0.35], ["🌍", 7, 30, 1.1]] },
  night: { sky: ["#15224A", "#2F4480"], ground: "#24345F", horizon: 74, props: [["🌙", 78, 14, 1], ["⭐", 12, 13, 0.4], ["⭐", 30, 20, 0.3], ["⭐", 70, 10, 0.35], ["🏠", 6, 62, 1.3]] },
  factory: { sky: ["#F3E3D0", "#E9D2B8"], ground: "#8A7B6E", horizon: 74, props: [["🏭", 8, 56, 1.9], ["⚙️", 91, 27, 1.1], ["⚙️", 84, 36, 0.7]] },
  warehouse: { sky: ["#E9E4DA", "#D9D1C2"], ground: "#A79A86", horizon: 74, props: [["📦", 5, 63, 1.2], ["📦", 12, 66, 0.9], ["📦", 95, 63, 1.3], ["💡", 50, 7, 0.6]] },
  room: { sky: ["#F6E6E0", "#EFD6CC"], ground: "#B98C74", horizon: 74, props: [["🖼️", 12, 19, 1], ["🪟", 89, 28, 1.2], ["🛋️", 7, 64, 1.4], ["🪴", 95, 63, 1.1]] },
  shop: { sky: ["#FFF1D6", "#FFE3B5"], ground: "#B98655", horizon: 74, props: [["🍎", 9, 23, 0.6], ["🥖", 15, 22, 0.7], ["🧀", 21, 23, 0.6], ["🧺", 5, 66, 0.9], ["🛒", 95, 64, 1.2]] },
  cafe: { sky: ["#F6E5D6", "#EAD2BB"], ground: "#8A5A3C", horizon: 74, props: [["☕", 10, 21, 0.9], ["🥐", 17, 23, 0.7], ["🪴", 5, 63, 1], ["🪑", 95, 63, 1.2]] },
  lab: { sky: ["#E3F4F1", "#CDE7E2"], ground: "#7FA3A0", horizon: 74, props: [["🔬", 6, 63, 1.1], ["🧪", 13, 66, 0.7], ["⚗️", 95, 64, 1.1], ["🧬", 90, 28, 0.9]] },
  theater: { sky: ["#7A2436", "#8F3144"], ground: "#4A2A1E", horizon: 76, props: [["🎭", 10, 22, 1], ["🎟️", 95, 66, 0.7], ["🎺", 5, 66, 0.8]] },
  school: { sky: ["#DFF2E6", "#CDE8D7"], ground: "#B58B62", horizon: 76, props: [["🕘", 90, 25, 0.8], ["📚", 5, 65, 1.1], ["🌍", 95, 63, 1]] },
  library: { sky: ["#EFE0C8", "#E3CDA9"], ground: "#8C6239", horizon: 76, props: [["📚", 5, 62, 1.4], ["📚", 95, 62, 1.4], ["🕯️", 14, 64, 0.8], ["🗺️", 88, 28, 1.1]] },
  mountain: { sky: ["#CDE9FF", "#F1F9FF"], ground: "#8FA97A", horizon: 72, props: [["🏔️", 9, 50, 2.3], ["⛰️", 92, 52, 2.1], ["☁️", 40, 12, 0.9]] },
  airport: { sky: ["#CFE8FF", "#EEF7FF"], ground: "#9AA5B5", horizon: 74, props: [["🛫", 78, 15, 1.3], ["🧳", 5, 66, 0.9], ["☁️", 20, 14, 1]] },
};
