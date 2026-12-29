// Music that may be used for anything: the pieces are old, and whoever recorded them has given the recording away. None of it is in this
// folder. A piece is fetched when a script asks for it for the first time, and stays on this computer.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { HOME, UserError } from "./paths.ts";
import { nearest } from "./problems.ts";

export interface Tune {
  /** What it sounds like. */
  moods: string[];
  piece: string;
  by: string;
  played: string;
  free: "public domain" | "CC0";
  /** The second at which it begins to be heard. */
  from?: number;
  /** Where it was given away, and what that page says about it. */
  page: string;
  files: [address: string, sha256: string][];
}

export const TUNES: Record<string, Tune> = {
  gymnopedie: { moods: ["calm"], piece: "Gymnopédie No. 1", by: "Erik Satie, 1888", played: "Robin Alciatore, piano", free: "public domain", from: 2.1, page: "https://commons.wikimedia.org/wiki/File:Erik_Satie_-_gymnopedies_-_la_1_ere._lent_et_douloureux.ogg",
    files: [["https://upload.wikimedia.org/wikipedia/commons/9/90/Erik_Satie_-_gymnopedies_-_la_1_ere._lent_et_douloureux.ogg", "419e37656856224227086df32d6d481a00a738961e08fca9f6147e472beea53e"]] },
  prelude: { moods: ["calm", "focus"], piece: "Prelude in C major", by: "Johann Sebastian Bach, 1722", played: "Kimiko Ishizaka, piano", free: "public domain", from: 1.4, page: "https://archive.org/details/bach-well-tempered-clavier-book-1",
    files: [["https://archive.org/download/bach-well-tempered-clavier-book-1/Kimiko%20Ishizaka%20-%20Bach-%20Well-Tempered%20Clavier%2C%20Book%201%20-%2001%20Prelude%20No.%201%20in%20C%20major%2C%20BWV%20846.mp3", "f32cfcadf7c2e200013dc411d85255d7e29fe54fc2b3cf7ee343b8b70d56fe9f"]] },
  goldberg: { moods: ["calm", "focus", "solemn"], piece: "Aria of the Goldberg Variations", by: "Johann Sebastian Bach, 1741", played: "Kimiko Ishizaka, piano", free: "CC0", from: 1.6, page: "https://archive.org/details/OpenGoldbergVariations",
    files: [["https://archive.org/download/OpenGoldbergVariations/Kimiko%20Ishizaka%20-%20J.S.%20Bach-%20-Open-%20Goldberg%20Variations%2C%20BWV%20988%20%28Piano%29%20-%2001%20Aria.mp3", "a36593c51a4afb80f6494abf975cb7b51e35f9fa6903f456edf53a31106b3749"]] },
  nocturne: { moods: ["warm"], piece: "Nocturne in E flat major, Op. 9 No. 2", by: "Frédéric Chopin, 1832", played: "piano, for Musopen", free: "CC0", from: 0.4, page: "https://archive.org/details/musopen-chopin",
    files: [["https://archive.org/download/musopen-chopin/Nocturne%20Op.%209%20no.%202%20in%20E%20flat%20major.mp3", "d6a289cd51123f0033fb6e4014277495340c6d3afa3a4e42e7cd89bcf634d917"]] },
  morning: { moods: ["warm", "hopeful"], piece: "Morning Mood", by: "Edvard Grieg, 1875", played: "orchestra, for Musopen", free: "public domain", from: 0.3, page: "https://archive.org/details/MusopenCollectionAsFlac",
    files: [["https://archive.org/download/MusopenCollectionAsFlac/Greig_PeerGynt/EdvardGrieg-PeerGyntSuiteNo.1Op.46-01-Morning.mp3", "cb4009301088289ac3282c458bf1f192cc5d5b0693f30cadc8067122caa6efe3"]] },
  air: { moods: ["warm", "solemn"], piece: "Air from the Orchestral Suite No. 3", by: "Johann Sebastian Bach, 1731", played: "United States Air Force Band, strings", free: "public domain", from: 4.2, page: "https://archive.org/details/AirSuiteNo.3InDMajor",
    files: [["https://archive.org/download/AirSuiteNo.3InDMajor/johann_sebastian_bach_air.mp3", "c89aac30483606fa4c367e3e65414669b5d1ad1815d58f0fe303f8fc22f04a86"]] },
  lark: { moods: ["cheerful", "hopeful", "busy"], piece: "Finale of the Lark Quartet", by: "Joseph Haydn, 1790", played: "string quartet, for Musopen", free: "public domain", from: 0.3, page: "https://archive.org/details/MusopenCollectionAsFlac",
    files: [["https://archive.org/download/MusopenCollectionAsFlac/Haydn_StringQuartetInDMajorOp.64/JosephHaydn-StringQuartetInDOp.645H363Lark-04-FinaleVivace.mp3", "d41f5f592a5292248bdb55c4f9e8e0967433551e572a4770cff8eb208c9b6d67"]] },
  figaro: { moods: ["cheerful", "busy"], piece: "Overture to The Marriage of Figaro", by: "Wolfgang Amadeus Mozart, 1786", played: "orchestra, for Musopen", free: "public domain", from: 0.3, page: "https://archive.org/details/MusopenCollectionAsFlac",
    files: [["https://archive.org/download/MusopenCollectionAsFlac/Mozart_MarriageOfFigaro/WolfgangAmadeusMozart-MarriageOfFigaro.mp3", "4782ca7f278ded284ce8f8ad7c11328e9b1878a518c5a740c2f9c60dee47198b"]] },
  minute: { moods: ["cheerful", "busy"], piece: "Minute Waltz, Op. 64 No. 1", by: "Frédéric Chopin, 1847", played: "piano, for Musopen", free: "CC0", from: 0.2, page: "https://archive.org/details/musopen-chopin",
    files: [["https://archive.org/download/musopen-chopin/Waltz%20Op.%2064%20no.%201%20in%20D%20flat%20major.mp3", "ed8f1a5354f3888dfad7e550f7672c973ed5799cc7815a4e8ee892d386b415b0"]] },
  entertainer: { moods: ["playful"], piece: "The Entertainer", by: "Scott Joplin, 1902", played: "Dilbrent, piano", free: "public domain", from: 0.3, page: "https://archive.org/details/TheEntertainerJoplin",
    files: [["https://archive.org/download/TheEntertainerJoplin/The%20Entertainer.mp3", "20fbd6586a1289af89e25ddbb879ea199dfd67f577852f162f459dc6725675fc"]] },
  maple: { moods: ["playful", "lively"], piece: "Maple Leaf Rag", by: "Scott Joplin, 1899", played: "United States Air Force Band, strings", free: "public domain", from: 0.5, page: "https://commons.wikimedia.org/wiki/File:Maple_Leaf_Rag_-_Strolling_Strings_-_United_States_Air_Force_Band.mp3",
    files: [["https://upload.wikimedia.org/wikipedia/commons/5/57/Maple_Leaf_Rag_-_Strolling_Strings_-_United_States_Air_Force_Band.mp3", "2ccda15323fe37e61c35506c7248fb946953993acc5f9653bf55644e328b2b0f"]] },
  turkey: { moods: ["playful", "lively"], piece: "Turkey in the Straw", by: "traditional, about 1830", played: "United States Air Force Band", free: "public domain", from: 1.8, page: "https://archive.org/details/TurkeyInTheStraw",
    files: [["https://archive.org/download/TurkeyInTheStraw/turkey_in_the_straw.mp3", "60960711eb8f5d1d5e5324912c36935e94976b97d6a4c101866a208ce0d3c4ff"]] },
  tarantella: { moods: ["lively", "rush"], piece: "Tarantella", by: "traditional, before 1700", played: "United States Air Force Band", free: "public domain", from: 0.3, page: "https://archive.org/details/Tarantella_738",
    files: [["https://archive.org/download/Tarantella_738/usafb_tarantella.mp3", "8407b64bc6eee2d4a087994ae7fa22a3660ba7347262490a89e7f86849cc799f"]] },
  bumblebee: { moods: ["rush"], piece: "Flight of the Bumblebee", by: "Nikolai Rimsky-Korsakov, 1900", played: "United States Army Band", free: "public domain", from: 0.5, page: "https://archive.org/details/FlightOfTheBumblebee",
    files: [["https://archive.org/download/FlightOfTheBumblebee/flight_of_the_bumblebee_2.mp3", "c04e5e0ec939cb3ede973f02d800434c25c321c7ad06d707dfcc1da577180e16"]] },
  winter: { moods: ["tense"], piece: "Winter, from The Four Seasons", by: "Antonio Vivaldi, 1725", played: "United States Air Force Band", free: "public domain", from: 1.6, page: "https://archive.org/details/TheFourSeasonsWinter",
    files: [["https://archive.org/download/TheFourSeasonsWinter/USAFB_Winter.mp3", "6ae40350af0ca7458b66711478a47cb1acc793adb338c51f11f4ee8f4da37438"], ["https://upload.wikimedia.org/wikipedia/commons/0/0e/Vivaldi_-_Four_Seasons_4_Winter_Air_Force_Strings_-_United_States_Air_Force_Band.mp3", "a9fd69c3843705193300695d4a5259e3047bf8b25297652eaac0bae37d38e30d"]] },
  mountain: { moods: ["tense", "mystery"], piece: "In the Hall of the Mountain King", by: "Edvard Grieg, 1875", played: "orchestra, for Musopen", free: "public domain", from: 0.8, page: "https://archive.org/details/MusopenCollectionAsFlac",
    files: [["https://archive.org/download/MusopenCollectionAsFlac/Greig_PeerGynt/EdvardGrieg-PeerGyntSuiteNo.1Op.46-04-InTheHallOfTheMountainKing.mp3", "4f9b31aa9b7699847127711af927a20cf89a2049e43a3361dc756255b5f66266"]] },
  gnossienne: { moods: ["mystery", "sad"], piece: "Gnossienne No. 1", by: "Erik Satie, 1890", played: "La Pianista, piano", free: "public domain", from: 1.2, page: "https://commons.wikimedia.org/wiki/File:Satie_-_Gnossienne_1.ogg",
    files: [["https://upload.wikimedia.org/wikipedia/commons/9/91/Satie_-_Gnossienne_1.ogg", "05a57d53d115f0220dc2e73545f12d896f34650107e264a380a4204ca85c02e9"]] },
  raindrop: { moods: ["sad"], piece: "Raindrop Prelude, Op. 28 No. 15", by: "Frédéric Chopin, 1839", played: "piano, for Musopen", free: "CC0", from: 0.9, page: "https://archive.org/details/musopen-chopin",
    files: [["https://archive.org/download/musopen-chopin/Prelude%20Op.%2028%20no.%2015.mp3", "25500f881fd4c9e1de5bd82f1c79a9e8b7b8f8ae574296db2c407ba706b0731e"]] },
  liberty: { moods: ["proud"], piece: "The Liberty Bell", by: "John Philip Sousa, 1893", played: "United States Army Field Band", free: "public domain", from: 0.3, page: "https://archive.org/details/LibertyBellMarch_747",
    files: [["https://archive.org/download/LibertyBellMarch_747/liberty_bell_march.mp3", "da315ddc75105e058cb43694a2fd9913c9f322a982c6aaf72c0745142bab8cf3"]] },
};

/** Other words for the moods. */
const SAME_MOOD: Record<string, string> = {
  quiet: "calm", peaceful: "calm", relaxed: "calm", soft: "calm", ambient: "calm", gentle: "calm", thoughtful: "focus", study: "focus", work: "focus", romantic: "warm", tender: "warm", hope: "hopeful", happy: "cheerful", bright: "cheerful", light: "cheerful",
  funny: "playful", comic: "playful", comedy: "playful", silly: "playful", ragtime: "playful", country: "lively", folk: "lively", dance: "lively", fast: "rush", hurry: "rush", quick: "busy", dramatic: "tense", suspense: "tense", epic: "tense", exciting: "tense",
  dark: "mystery", mysterious: "mystery", spooky: "mystery", strange: "mystery", melancholy: "sad", lonely: "sad", noble: "solemn", serious: "solemn", grand: "solemn", march: "proud", sports: "proud", parade: "proud", triumphant: "proud",
};
export const moodsOf = (): string[] => [...new Set(Object.values(TUNES).flatMap(({ moods }) => moods))];
/** The mood that somebody may have meant. */
export const moodLike = (word: string): string => nearest(word.toLowerCase(), [...moodsOf(), ...Object.keys(SAME_MOOD)]);

/** The pieces of each mood, as a list to choose from. */
export const byMood = (): string => moodsOf().map((mood) => `  ${mood.padEnd(12)} ${Object.entries(TUNES).filter(([, { moods }]) => moods.includes(mood)).map(([name, { by, played }]) => `${name} (${by.split(",")[0].split(" ").at(-1)}, ${/piano|string|orchestra/i.exec(played)?.[0].toLowerCase().replace("string", "strings") ?? "band"})`).join(", ")}`).join("\n");

/** The piece with this name, or one of this mood: for one film always the same, for another film perhaps another one. */
export function tuneFor(word: string, film: string): { name: string; tune: Tune } | undefined {
  const wanted = word.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  if (Object.hasOwn(TUNES, wanted)) return { name: wanted, tune: TUNES[wanted] };
  const mood = Object.hasOwn(SAME_MOOD, wanted) ? SAME_MOOD[wanted] : wanted;
  const all = Object.keys(TUNES).filter((name) => TUNES[name].moods.includes(mood));
  if (!all.length) return undefined;
  const name = all[[...film].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)!) >>> 0, 7) % all.length];
  return { name, tune: TUNES[name] };
}

const placesOf = (name: string, { files }: Tune) => files.map(([address, sum]) => ({ address, sum, path: join(process.env.NV_MUSIC || join(HOME, "music"), `${name}-${sum.slice(0, 8)}${/\.(?:mp3|ogg)$/.exec(address)?.[0] ?? ".wav"}`) }));
/** The file of a piece on this computer, or where it will be once somebody has fetched it. */
export function fileOf(name: string, tune: Tune): string {
  const places = placesOf(name, tune);
  return (places.find(({ path }) => existsSync(path)) ?? places[0]).path;
}

type Wanted = { path: string; tune?: string }[];
/** The pieces that a film needs and this computer does not have yet. */
export const missingTunes = (tunes: Wanted): string[] => [...new Set(tunes.flatMap(({ tune, path }) => (tune && !existsSync(path) ? [tune] : [])))];
/** Fetches them, and tells so: that can take a while. Only making a film needs them: a script can be checked anywhere. */
export function fetchTunes(tunes: Wanted, tell = (_line: string): void => {}): void {
  for (const name of missingTunes(tunes)) {
    tell(`music: fetching ${TUNES[name].piece} from ${new URL(TUNES[name].page).host}, this once`);
    fetchTune(name, TUNES[name]);
  }
}

/** The file of a piece on this computer. It is fetched when it is not there, by a process of its own, so that all others can wait for it. */
export function fetchTune(name: string, tune: Tune): string {
  const places = placesOf(name, tune);
  const there = places.find(({ path }) => existsSync(path));
  if (there) return there.path;
  const reasons: string[] = [];
  for (const place of places) {
    const { status, stderr, error } = spawnSync(process.execPath, [join(import.meta.dirname, "fetch.ts")], { input: JSON.stringify(place), encoding: "utf8", timeout: 200_000, windowsHide: true });
    // another process may have been quicker
    if (status === 0 || existsSync(place.path)) return place.path;
    reasons.push(`${place.address.split("/")[2] ?? "that address"} ${error?.message ?? (stderr.trim().split("\n").at(-1) || "did not answer")}`);
  }
  throw new UserError(`music: ${name} cannot be fetched: ${reasons.join("; ")}. Take the line out, or save a recording from ${tune.page} next to the script and write: music: ITS NAME.mp3`);
}
