// The shapes that the parser fills, the timeline completes and the scenes draw.

import type { Geo } from "./atlas.ts";
import type { Hours } from "./day.ts";
import type { Sayings } from "./say.ts";
import type { Drawing } from "./svg.ts";

export interface Rect { x: number; y: number; w: number; h: number }

/** `{Cook: hop}` in the narration: something an item does at the next word. */
export interface Act { verb: string; arg: string; t: number; line: number; /** {Thief: into Door}: goes to its middle, and is gone. */ inside?: boolean; /** {Key: to the left of Ana} */ side?: -1 | 1; /** Boards: its place among the marks of the scene, for what happens at the same word. */ n?: number; /** How many seconds it takes, if the mark says so: {boat: by 0,-300 in 4 s}. */ long?: number; /** What it changes of a drawn picture: pose=wave. */ pairs?: string[]; /** A wave, a cheer or a wink: after how many seconds it is over. */ brief?: number; /** Nobody needs to see it: that is such an end. */ over?: boolean }

/** A moment of another scene that is shown again: from `from` on, until it rests at `t`. */
export interface Echo { of: number; from: number; t: number; /** Whom it is about. */ name?: string; icon?: string }

export interface Item {
  line: number;
  icon: string;
  /** What its picture is called in the script. Whoever has no name tag goes by that: "- :art/luna: at 60,20" by {luna: hide}. */
  art?: string;
  label: string;
  detail: string;
  /** Diagrams: where it stands (percent of the stage; y is NaN for "on the ground") or next to whom, how big, how
   *  many, and whether it waits for {Name: show}. */
  at?: [number, number];
  near?: Item;
  /** Boards: `near` is the panel that a thing is in at first (a panel has none), `copy` what it is a copy of, and `was`
   *  the same thing on the board that this one goes on from. */
  copy?: Item;
  was?: Item;
  n?: number;
  /** Other names: what it becomes. */
  also?: string[];
  /** On top of `near`, and carried along with it, rather than beside it. */
  on?: boolean;
  /** "to the left of Ana": on this side of `near`. */
  side?: -1 | 1;
  size: number;
  count: number;
  hidden: boolean;
  /** Stages: how many other people the video has shown before this one, which decides the colour of the shirt; -1 for
   *  a thing. */
  nth: number;
  /** Arrows of a diagram, by the names of two items. */
  from?: Item;
  to?: Item;
  both?: boolean;
  /** What stands before a command in a terminal: "$", "mysql>". */
  prompt?: string;
  /** Arrows of a map: where exactly in a country they begin and end, as latitude and longitude. */
  ends?: ([number, number] | undefined)[];
  /** The right-hand side of a `compare` or `map` row. The other side is the label, unless the row has a name: then
   *  that is the label, and `left` the other side. */
  right?: { icon: string; label: string };
  left?: { icon: string; label: string };
  /** When the voice says one side, and the other. */
  sides?: [number, number];
  /** Questions: a right answer. */
  correct?: boolean;
  /** Tables: what stands in the columns of this row; the label is its name. */
  cells?: { icon: string; label: string }[];
  /** Dots: the group that these are a part of. */
  of?: Item;
  /** Recaps: the moment of the film that this point is about. */
  echo?: Echo;
  /** Numbers that run at their true speed. */
  rate?: Rate;
  /** Races: what runs in this lane, one after the other. An idle one is a gap. */
  legs?: { label: string; written: string; value: number; idle: boolean }[];
  /** Maps: which countries these are, or where it is. */
  geo?: Geo;
  /** Days: when it begins and ends as it is written, and in minutes after midnight. */
  hours?: Hours;
  clock?: { at: number; to?: number; written?: string };
  /** Days: what this has to be done before. */
  gate?: Item;
  /** Days: free time between two appointments. It begins at `at`, written as `since`. When the voice names a step for it, one of its minutes
   *  goes there. */
  gap?: { from: Item; to: Item; at: number; since: string; minutes: number; goes?: { item: Item; t: number } };
  /** Days: when its detail is said, or the number of minutes in a gap. Screenshots: when the voice says the value that is kept. */
  noted?: number;
  /** Receipts: the piece of paper that this is printed on, if it is a line of one. */
  slip?: Item;
  /** Receipts: when the voice says how many there were. */
  counted?: number;
  /** Charts and stats: the number (of a chart, in the same unit as the others), and how it is written ("$1.2M"). */
  value?: number;
  written?: string;
  /** Timelines: "9:00". */
  when?: string;
  /** Screenshots: what to do ("box") and with what ("#save"). Drawings: "name" for a part that gets its name in the picture, "part" for any other. */
  verb?: string;
  target?: string;
  /** Drawings: on which side of it its name stands, if the script says so, and what it does when it is named. */
  place?: string;
  deed?: { verb: string; arg: string; long?: number };
  /** Changes: where the old rule sends it and where the new one does, when it is named under the new rule, and when it goes. */
  move?: { from: number; to: number; lit: number; t: number };
  /** Choices: what it costs in each case, how much too much that is, and the most of that. */
  totals?: number[];
  extra?: number[];
  worst?: number;
  /** Who knows what: whom this step tells what. */
  clue?: Clue;
  /** What stands behind its name in the script, until the whole scene is known. */
  behind?: string[];
  /** Screenshots: what `keep` takes from the page, and what `check` finds again, */
  kept?: Kept;
  /** and where, if these words are on the page more than once. */
  spot?: Rect;
  /** Code: first and last line to light up, from 1. */
  lines?: [number, number];
  /** Clips: from when to when it shows, in seconds of the recording. */
  span?: [number, number?];
  /** When it goes again, if it does so on its own. */
  until?: number;

  /** Filled by the timeline, in seconds from the start of the video. */
  cue: number;
  /** The spoken word it appears with; "" when no word matched and the time is a guess. */
  said: string;
  /** When its label is first spoken, if ever: things that are on stage from the start light up then. */
  heard: number;
  /** Set by a {Name} mark, so the timeline need not guess. */
  marked: boolean;
  acts: Act[];
}

/** A page the video refers to: `[the guide](https://...)` in the narration, or `link:` for a whole scene. The page
 *  made by `nv page` shows it while it matters. */
export interface Link { label: string; url: string; /** When it is mentioned; the start of the scene for `link:`. */ t: number; /** The first word of the label, or -1. */ word: number }

/** A recording that plays in a scene. */
export interface Clip {
  path: string;
  /** Its length and size; the size is what `crop` leaves. */
  seconds: number;
  width: number;
  height: number;
  /** False for a sound file. */
  picture: boolean;
  crop?: Rect;
  /** The voice waits for it, speaks over it, or it is silent. */
  sound: "on" | "low" | "off";
  speed: number;
  /** What `from` and `to` leave of the file. */
  range: [number, number];
  /** What plays, one after the other. In between, the last picture stands still. `start` is in seconds of the video,
   *  the rest in seconds of the file. */
  parts: { start: number; from: number; to: number }[];
  /** What is said in it, for the captions. */
  quotes: { from: number; to: number; text: string; line: number }[];
}

/** A value that viewers can turn on the page, and when the film shows each of its stops. */
export interface Dial { name: string; stops: { says: string; value: number; /** {mark}, a word of the narration, */ mark: string; /** or the item with which it comes. */ item?: Item; t: number }[]; /** `try:` what to find with it, and at which stop it is found. */ task?: string; goal?: string }

/** Something that a page has shown: what it is called, what the page said, and in which picture and where, in CSS pixels. */
export interface Kept { label: string; value: string; image: string; at: Rect; scale: number; field: boolean }

/** A sentence and its change: "The picnic is [called off -> in the greenhouse]." */
export interface Edit { before: string; old: string; now: string; tail: string; /** When the pencil begins, */ t: number; /** and when the sentence closes up again and can be read. */ read: number }

/** A rule that becomes another one, and the places where it sends somebody or something. */
export interface Change {
  old: string;
  now: string;
  /** What follows from it, the first for whoever meets the rule. */
  sides: { icon: string; label: string }[];
  /** A rule with a limit that moves: how it is written, before and after, how many of the cases stand before it, and how far it has moved. */
  limit?: { written: [string, string]; left: [number, number]; apart: string; /** Those above it meet the rule. */ up: boolean };
  /** When the old rule is told, */ told: number;
  /** when the new one comes, */ t: number;
  /** and when the first case goes elsewhere. */ shown: number;
  /** A rule in words: when each of them is said. Those that the old rule has, too, are NaN. */
  heard?: number[];
}

/** What goes on all the time: how much of it in a second, how it is written around the number, and as the script says it. */
export interface Rate { per: number; head: string; tail: string; places: number; written: string }

/** What a step tells somebody: a message, something that they see, or what speaks against a possibility. */
export interface Clue {
  /** Who sends it, by their place among the people. Without one, those `to` whom it goes find it out themselves. */
  from?: number;
  to: number[];
  /** What cannot be true any more. */
  out: number[];
  /** It says what is true. */
  tells: boolean;
  lost: boolean;
  /** Its words, or the reason. */
  text: string;
  /** When it is there, or lost. */
  come: number;
}

/** What can be true, and what follows from the steps for each of the people. */
export interface Knowing {
  facts: { icon: string; label: string }[];
  /** Which of them it is; NaN if nobody finds out. */
  truth: number;
  people: { icon: string; label: string; detail: string }[];
  /** Any message may get lost on its way, and everybody knows that. */
  lossy: boolean;
  /** "Does June know that Kit knows?" is June and Kit. When it is asked, after which step, and the answer. */
  chain?: number[];
  asked: number;
  step?: number;
  yes?: boolean;
  /** When the answer comes. */
  told: number;
  /** Of whom the voice says whether they know it, and when. */
  named: { t: number; at: number }[];
  /** Another way it could have been that looks the same to the first of them. When it comes, when only that is seen which they see, and when
   *  all of it is there again. */
  other?: number;
  replay: number;
  cover: number;
  open: number;
}

/** Offers of which one has to be taken before anybody knows what comes. */
export interface Choice {
  /** What may come. */
  cases: { icon: string; label: string }[];
  say: (value: number) => string;
  /** What the best offer in a case is called: "cheapest". */
  word: string;
  /** More is better. */
  most: boolean;
  /** Those with the least to regret. */
  winners: Item[];
  /** What is shown, one after the other: a case, by its place, or the worst that can happen: `cases.length`. */
  views: { t: number; at: number }[];
  /** Whom the voice names, and when. */
  named: { t: number; at: number }[];
  /** When the winners are told. */
  picked: number;
}

/** A part of the narration that stands on screen as one block of large type, and when each of its words comes. */
export interface Verse { words: { w: string; t: number; strong: boolean }[]; t: number }

export interface Scene {
  /** Changes in the phase of a procedural background, in degrees. */
  phases?: Act[];
  index: number;
  line: number;
  kind: string;
  title: string;
  sub: string;
  opts: Record<string, string>;
  items: Item[];
  code: { lang: string; lines: string[]; /** The line of its fence. */ line?: number };
  /** What a drawing consists of. */
  drawing?: Drawing;
  /** `## postcard:`: a stage that is seen from outside for a moment, with its title in large letters. */
  postcard?: true;
  /** `## home:`: the scene that the film comes back to. From the second visit on, its items know what they were (`was`). */
  home?: true;
  clip?: Clip;
  /** Narration, one string per paragraph, with marks turned into {cue:mN}. */
  prose: string[];
  /** Whether the film calls things by letters, as in "client A": then an A is less often the article. */
  lettered?: string;
  /** Who says each paragraph; "" is the narrator. */
  who: string[];
  /** When somebody else begins to speak. */
  turns: number[];
  /** {zoom Name} and {zoom out}: where the camera looks. On a map it may be something that is no item: {zoom Europe}. */
  camera: { item: Item | null; t: number; view?: string; /** What is looked at together with it. */ also?: Item[]; how?: Cut; /** A star: the face, and not all of them. */ star?: true }[];
  /** How it is lit when it begins, what falls from its sky, and the colour that lies over all of it. */
  light?: Light;
  weather?: string;
  grade?: string;
  /** What the narration asks of those who film. */
  directions: Direction[];
  /** The time from which it has rained like this: that of an earlier scene, if nothing has changed since. */
  since?: number;
  /** What lies over it: which camera has taken it, or on which channel it is. */
  overlay?: Overlay;
  /** How it takes the place of the scene before. */
  entry?: Turn;
  /** `camera:` how it moves slowly all the while, and what that is about. */
  drift?: { way: "push" | "pull" | "left" | "right" | "up" | "down" | "follow" | "cuts" | "drift" | "still"; on?: Item };
  /** Days: what the voice speaks of, one after the other; of the whole day where there is no item. Marks are `sure`. `over`: of its end. */
  focus?: { item?: Item; t: number; sure?: boolean; over?: boolean }[];
  /** Large type: what is on screen, one after the other. */
  verses?: Verse[];
  /** Tables: what stands above the names of the rows. */
  corner?: string;
  /** What runs in the corner of the picture, by `live: early` in this scene or another one. */
  runs?: { icon: string; label: string; rate: Rate };
  /** Titles: the picture behind the words, large and dim: what comes next, or at the end what was seen last. */
  behind?: Echo;
  /** Points beside each other: when the voice has said the last one, and goes on to something else. */
  after?: number;
  /** Titles: what the voice speaks of there: a point of the list before, with its number, or something of the scene that comes next. */
  calls?: { icon: string; label: string; detail: string; n?: number; t: number }[];
  /** Titles: `bg: none`. */
  plain?: boolean;
  /** The title before has shown this scene already, so what it opens with is simply there. */
  there?: boolean;
  /** Stages: when `limit:` is shown, which says where a metaphor ends. */
  limit?: number;
  /** Screenshots: the note beside the window. For each of its lines, `done` is 1 if it is filled when this scene begins, and 2 if it is
   *  ticked off, too. */
  note?: { rows: Kept[]; done: number[]; /** What the film is about grows on it. */ icon: string };
  /** Corrections: what changes in the title. */
  edit?: Edit;
  change?: Change;
  choice?: Choice;
  know?: Knowing;
  /** Questions: when the right answer is shown. */
  answer?: number;
  /** Races: what the clock shows at a word, by {go} and {clock 8}. */
  pins: { value: number; t: number }[];
  dial?: Dial;
  /** Silences in which viewers do something themselves, and what. */
  yours?: { t: number; end: number; label: string }[];
  /** The moment whose picture stands for the whole film on a page, from {poster}. */
  poster?: number;
  /** Where the pictures of its `views:` stand, in a drawing of one's own. */
  parts?: Rect[];
  /** `views:` what the page can show alone, and where it is, in shares of the picture or of a recording, if that is written down. */
  views?: { name: string; place?: Rect }[];
  links: Link[];
  cites: Cite[];
  /** Maps: what was on the maps before. Its places and areas are known by their names from there on. */
  earlier?: Item[];
  /** {sound: NAME}: a sound of its own, by its name or its file, and how many seconds of it. */
  sounds: { name: string; seconds?: number; /** Decibels above or below the voice. */ db?: number; t: number }[];
  /** Where the script asks for a silence of a second or more, and how long it is. */
  rests: { t: number; long: number }[];
  start: number;
  end: number;
  /** When the narration of this scene starts and ends. */
  spoken: [number, number];
}

/** A `{...}` mark that names an item: its time arrives as the cue `mN`, N being its place in the list. */
/** How a scene is lit: the time of day, who stands in a beam of light, and what gives light itself. */
export interface Light { tone: "day" | "dawn" | "dusk" | "night" | "dark"; on: Item[]; lamps: Item[] }
/** What television lays over a picture, and what is written there: `overlay: cctv | Back door`. */
export interface Overlay { what: string; text?: string; /** When this camera has begun, perhaps in an earlier scene. */ since?: number }
/** Something for the camera, the light, the weather, or for those who write on the picture, at a word. */
export interface Direction {
  verb: "focus" | "shake" | "light" | "weather" | "split" | "overlay" | "grade" | "glamour" | "flash" | "freeze" | "replay" | "name" | "place" | "message" | "timer" | "score" | "later";
  items: Item[]; t: number; light?: Light; weather?: string; overlay?: Overlay; grade?: string;
  /** What is written on the picture, part by part. */
  says?: string[];
  /** How long: what a timer begins with, and how much is seen again. */
  seconds?: number;
  /** Of a slip about an answer that comes later: what the script calls it, the scene where it is, whether it is only said there, and when. */
  leads?: { to?: string; scene?: number; said?: boolean; t?: number; line?: number };
}
/** How the camera gets to what it looks at, where it does not travel there: at once, thrown around, or with a quick zoom. */
export type Cut = "cut" | "whip" | "snap";
/** From one scene to the next. `on`: what it opens on or goes into, and `text`: as the script calls it. */
export interface Turn { way: "cut" | "dissolve" | "black" | "wipe" | "slide" | "iris" | "whip" | "zoom" | "star" | "clock" | "ripple" | "static"; side?: "left" | "right" | "up" | "down"; text?: string; on?: Item }

export interface Mark { scene: number; item: Item | null; verb: string; arg: string; line: number; long?: number; inside?: boolean; side?: -1 | 1; also?: Item[]; how?: Cut; direction?: Omit<Direction, "t">; pairs?: string[]; brief?: number }

export interface Settings {
  title: string;
  /** The one sentence that stays, how it is told, and the scene that it keeps coming back to. */
  idea: string;
  format: string;
  home: string;
  type: string;
  approach: string;
  look: string;
  voice: string;
  /** Speakers besides the narrator: "Ana = curious-host, Ben = am_fenrir". */
  voices: string;
  speed: number;
  /** What was asked for: "90 s", "1-2 min". */
  length: string;
  size: string;
  fps: number;
  captions: string;
  motion: string;
  metaphor: string;
  /** How the camera moves, which colour lies over the picture, and how one scene follows another, wherever a scene says nothing about it. */
  camera: string;
  grade: string;
  enter: string;
  /** What lies over the picture where a scene says nothing about it, and the news that run below all of them: "Soup sold out | The cook is sorry". */
  overlay: string;
  ticker: string;
  accent: string;
  /** One of the families that are here, or font files. */
  font: string;
  /** How names are said: "Tawil = ta-weel, khipu = key-poo". */
  say: string;
  lexicon: string;
  music: string;
  /** Text files in which every number of the script has to be found. */
  facts: string;
  /** On the page: what viewers should know before they press play, what stands under the film, and what leads to the next one. */
  before: string;
  note: string;
  next: string;
  /** Small effects: "on" or "off". */
  sounds: string;
  /** "off": without the laughs and the other sounds of an audience that the script asks for. */
  laughs: string;
  artifact: string;
}

/** Something that facts are from, by the name that `[^name]` gives it. */
export interface Source {
  id: string;
  kind: "web" | "file" | "words";
  /** Its address, its file ("report.txt:14"), or who said it. */
  to: string;
  title: string;
  /** What it says there, word for word, if the script tells. */
  quote: string;
  line: number;
}
/** `[^name]` in a scene. `after`: how many letters and digits of its narration come before it; -1 if it is for the whole scene. */
export interface Cite { id: string; after: number; line: number }

/** A piece of text on the page. */
export type Block =
  | { kind: "p" | "h3" | "quote" | "html"; text: string }
  | { kind: "ul" | "ol"; items: string[] }
  | { kind: "table"; head: string[]; rows: string[][] }
  | { kind: "code"; lines: string[] }
  | { kind: "image"; text: string; file: string };
/** `## page: Heading`: what only the page has. `above`: before its film. `scene`: what it says, for all that asks scenes about their facts. */
export interface Section { title: string; line: number; above: boolean; blocks: Block[]; scene: Scene }
/** `- SLA (service level agreement) | how soon we promise to answer` */
export interface Term { name: string; long: string; about: string; line: number }
/** `- 3 | what has changed` */
export interface Version { n: number; about: string; /** As the script gives it. */ date: string; line: number }
/** What belongs to the page alone. */
export interface Aside { sections: Section[]; terms: Term[]; versions: Version[] }

export interface Video {
  file: string;
  dir: string;
  name: string;
  settings: Settings;
  /** The speakers besides the narrator, from `voices:`. */
  cast: { name: string; voice: string }[];
  /** From `say:`. */
  say: Sayings;
  /** Music, from one scene to another; `at` is the second of the file at which it begins. */
  tunes: { path: string; at: number; first: number; last: number; /** Decibels above or below what music has anyway. */ db: number; /** Only while nobody speaks. */ pauses: boolean; /** Its name, if it is one that the skill knows. */ tune?: string }[];
  scenes: Scene[];
  marks: Mark[];
  sources: Source[];
  aside: Aside;
  width: number;
  height: number;
}

export interface Word { w: string; s: number; e: number; /** Who says it, unless it is the narrator. */ who?: string; /** A letter whose full stop ends no sentence, as in "John F. Kennedy". */ initial?: true }

/** What a voice delivers: every word with its time, and the time of every {cue:NAME}. */
export interface Track { words: Word[]; cues: Record<string, { t: number; word: number }>; duration: number }

/** One caption line and its words. */
export interface Caption { words: Word[]; start: number; end: number }
