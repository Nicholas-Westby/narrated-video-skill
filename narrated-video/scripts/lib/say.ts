// Names that the voice cannot know. `say: Tawil = ta-weel` at the top of a script tells it how one is said, wherever it comes;
// and what it would only guess is reported in the signs of a dictionary, for whoever writes the script and cannot listen.

/** How a word is said: in English syllables ("ta-weel") or in phonetic signs ("/təˈwiːl/"). */
export type Sayings = [word: string, sound: string][];

/** The voice has signs of its own for some sounds, and puts the stress right before the vowel. */
const SIGNS: [voice: string, usual: string][] = [["A", "eɪ"], ["I", "aɪ"], ["O", "oʊ"], ["W", "aʊ"], ["Y", "ɔɪ"], ["Q", "əʊ"], ["ʧ", "tʃ"], ["ʤ", "dʒ"], ["ɹ", "r"], ["ɡ", "g"]];
const KNOWN = " AIOQTWYabcdefhijklmnopqrstuvwxyzæçðøŋœɐɑɒɔɕɖəɚɛɜɟɡɣɤɥɨɪɯɰɲɳɴɸɹɻɽɾʁʂʃʈʊʋʌʎʒʔʝʤʧβθχˈˌːʰʲᵊᵻ";
const toSigns = (usual: string) => SIGNS.reduce((text, [voice, sign]) => text.replaceAll(sign, voice), usual).replace(/ɝ/g, "ɜɹ").replace(/ɚ/g, "əɹ").replace(/e/g, "ɛ").replace(/([ˈˌ])([^AIOQWYaiouæɑɐɒɔəɛɜɪɨʊʌᵊᵻ]+)/g, "$2$1");
/** The voice's signs as they stand in a dictionary. */
const toUsual = (signs: string) => SIGNS.reduce((text, [voice, sign]) => text.replaceAll(voice, sign), signs).replace(/T/g, "t").replace(/ᵻ/g, "ɪ").replace(/[ᵊɐ]/g, "ə");
/** What in "/tawil#/" is no sound, or "". */
export const noSound = (sound: string): string => (/^\/.*\/$/.test(sound) ? [...toSigns(sound.slice(1, -1))].filter((sign) => !KNOWN.includes(sign)).join(" ") : "");

/** "Tawil = ta-weel, L'Anse aux Meadows = lance oh meadows" */
export function readSay(setting: string): { say: Sayings; wrong: string } {
  const say: Sayings = [];
  for (const part of setting.split(/\s*[,;]\s*/).filter(Boolean)) {
    const [, word = "", sound = ""] = /^["“]?(.+?)["”]?\s*(?:=|:|[-=]>|→)\s*["“]?(.+?)["”]?$/.exec(part) ?? [];
    if (!/[\p{L}\p{N}]/u.test(word) || !/\p{L}/u.test(sound) || /[[\](){}]/.test(part)) return { say, wrong: `"${part}" does not say how a word sounds` };
    if (noSound(sound)) return { say, wrong: `${sound} has a sign that stands for no sound: ${noSound(sound)}` };
    // "tah-WEEL" tells where the stress is; the voice would spell WEEL letter by letter
    say.push([word, sound.startsWith("/") ? sound : sound.replace(/^=/, "").replace(/\S*-\S*/g, (syllables) => (/\p{Ll}/u.test(syllables) ? syllables.toLowerCase() : syllables))]);
  }
  // of two names that begin alike, the longer one first
  return { say: say.sort((a, b) => b[0].length - a[0].length), wrong: "" };
}

const same = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/['’]/g, "['’]").replace(/\s+/g, "\\s+");
/** The word where it stands alone, as "khipu" also at the beginning of a sentence, and with an s for what it owns. */
const places = (word: string) => `(?<![\\p{L}\\p{N}])(?:${same(word)}|${same(word[0].toUpperCase() + word.slice(1))})(?:['’]s)?(?![\\p{L}\\p{N}])`;
export const isSaid = (word: string, text: string): boolean => new RegExp(places(word), "u").test(text);

/** Writes how it is said behind every such word: "[Tawil](=ta-weel)". Links and marks stay as they are. */
export function respell(text: string, say: Sayings): string {
  return text.replace(new RegExp(["\\[[^\\]]*\\]\\([^)]*\\)", "\\{[^{}]*\\}", ...say.map(([word]) => places(word))].join("|"), "gu"), (found) => {
    const own = /^(\[[^\]]*\])\(\/(.*)\/\)$/.exec(found);
    if (own) return `${own[1]}(/${toSigns(own[2])}/)`;
    if (/^[[{]/.test(found)) return found;
    const [word, sound] = say.find(([word]) => new RegExp(`^${places(word)}$`, "u").test(found))!;
    const owns = found.length > word.length;
    if (!sound.startsWith("/")) return `[${found}](=${sound}${owns ? "'s" : ""})`;
    const signs = toSigns(sound.slice(1, -1));
    return `[${found}](/${signs}${!owns ? "" : /[szʃʒʧʤ]$/.test(signs) ? "ᵻz" : /[ptkfθ]$/.test(signs) ? "s" : "z"}/)`;
  });
}

export interface Rare { word: string; sound: string; /** Where the sound is from: nowhere, the big and careless dictionary, or the script. */ from: "guess" | "list" | "script" }
/** Names and rare words among those that `say.ts --phonemes` prints, with their sounds. */
export function rareIn(list: string, own: (word: string) => boolean): Rare[] {
  const found = [...list.matchAll(/^(\S.*?)\s+\/([^/]+)\/(.*)$/gm)].flatMap(([, word, sound, note]): Rare[] => {
    const from = /guessed:|spelled out:/.test(note) ? "guess" : /second dictionary/.test(note) ? "list" : /read as:/.test(note) && own(word) ? "script" : undefined;
    return from ? [{ word: word.replaceAll("’", "'"), sound: toUsual(sound), from }] : [];
  });
  const first = (word: string) => found.findIndex((x) => x.word.toLowerCase() === word.toLowerCase());
  // "Tawil's" tells nothing new beside "Tawil"
  return found.filter(({ word }, i) => first(word) === i && (!word.endsWith("'s") || first(word.slice(0, -2)) < 0));
}
