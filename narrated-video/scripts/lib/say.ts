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
/** A sign that makes one word of what is on both sides of it, as in "khipu.org". A dash, a comma, a bracket or a slash does not. */
const JOINT = "[^\\s\\p{L}\\p{N}/…—–,\"“”'‘’()[\\]{}-]";
/** The word where it stands alone, as "khipu" also at the beginning of a sentence, and with an s for what it owns. Not in "khipu.org": a voice takes all of
 *  that for one word, and would say no more than this part of it. `joint` is another such sign. */
const places = (word: string, joint = JOINT) => `(?<![\\p{L}\\p{N}_@]|[\\p{L}\\p{N}](?:${joint}))(?:${same(word)}|${same(word[0].toUpperCase() + word.slice(1))})(?:['’]s)?(?![\\p{L}\\p{N}_@]|(?:${joint})[\\p{L}\\p{N}])`;
export const isSaid = (word: string, text: string): boolean => new RegExp(places(word), "u").test(text);

/** Writes how it is said behind every such word: "[Tawil](=ta-weel)". Links and marks stay as they are. */
export function respell(text: string, say: Sayings, joint?: string): string {
  return text.replace(new RegExp(["\\[[^\\]]*\\]\\([^)]*\\)", "\\{[^{}]*\\}", ...say.map(([word]) => places(word, joint))].join("|"), "gu"), (found) => {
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

/** Ordinary words and well-known names that a dictionary of the voice has wrong, or that it guesses wrong: a walk-throw, a dee-moss, a face-TIME. Of many it
 *  says nothing, and nobody who writes a script would suspect them. How they are said in America, and how in Britain; "" where it is right already. */
export const MISSAID: Record<string, [american: string, british: string]> = {
  walkthrough: ["ˈwɔkˌθru", "ˈwɔːkθruː"], walkthroughs: ["ˈwɔkˌθruz", "ˈwɔːkθruːz"], "walk-through": ["ˈwɔkˌθru", ""], "walk-throughs": ["ˈwɔkˌθruz", ""],
  webpage: ["ˈwɛbˌpeɪdʒ", "ˈwɛbpeɪdʒ"], webpages: ["ˈwɛbˌpeɪdʒɪz", "ˈwɛbpeɪdʒɪz"],
  callout: ["ˈkɔlˌaʊt", "ˈkɔːlaʊt"], callouts: ["ˈkɔlˌaʊts", "ˈkɔːlaʊts"],
  demos: ["ˈdɛmoʊz", "ˈdɛməʊz"], logos: ["ˈloʊˌɡoʊz", "ˈləʊɡəʊz"],
  coworking: ["ˈkoʊˌwɜrkɪŋ", "ˌkəʊˈwɜːkɪŋ"],
  ebike: ["ˈiˌbaɪk", "ˈiːbaɪk"], ebikes: ["ˈiˌbaɪks", "ˈiːbaɪks"], eSIM: ["ˈiˌsɪm", "ˈiːsɪm"], eSIMs: ["ˈiˌsɪmz", "ˈiːsɪmz"],
  iframe: ["ˈaɪˌfreɪm", "ˈaɪfreɪm"], iframes: ["ˈaɪˌfreɪmz", "ˈaɪfreɪmz"],
  inode: ["ˈaɪˌnoʊd", "ˈaɪnəʊd"], inodes: ["ˈaɪˌnoʊdz", "ˈaɪnəʊdz"],
  heredoc: ["ˈhɪrˌdɑk", "ˈhɪədɒk"], heredocs: ["ˈhɪrˌdɑks", "ˈhɪədɒks"],
  cmdlet: ["kəˈmændlət", "kəˈmɑːndlət"], cmdlets: ["kəˈmændləts", "kəˈmɑːndləts"],
  debounce: ["diˈbaʊns", "diːˈbaʊns"], debounces: ["diˈbaʊnsɪz", "diːˈbaʊnsɪz"], debounced: ["diˈbaʊnst", "diːˈbaʊnst"], debouncing: ["diˈbaʊnsɪŋ", "diːˈbaʊnsɪŋ"],
  retime: ["riˈtaɪm", ""], retimes: ["riˈtaɪmz", ""], retimed: ["riˈtaɪmd", ""], retiming: ["riˈtaɪmɪŋ", "riːˈtaɪmɪŋ"],
  automating: ["ˈɔtəˌmeɪtɪŋ", "ˈɔːtəmeɪtɪŋ"], resending: ["riˈsɛndɪŋ", "riːˈsɛndɪŋ"], interpolated: ["ɪnˈtɜrpəˌleɪtɪd", "ɪnˈtɜːpəleɪtɪd"],
  idempotence: ["ˌaɪdɛmˈpoʊtəns", "ˌɪdɛmˈpəʊtəns"], idempotency: ["ˌaɪdɛmˈpoʊtənsi", "ˌɪdɛmˈpəʊtənsi"],
  denied: ["", "dɪˈnaɪd"], routed: ["", "ˈruːtɪd"], routing: ["", "ˈruːtɪŋ"], transported: ["", "tranˈspɔːtɪd"], consult: ["", "kənˈsʌlt"], consults: ["", "kənˈsʌlts"], consulted: ["", "kənˈsʌltɪd"],
  terminate: ["ˈtɜrməˌneɪt", ""], terminates: ["ˈtɜrməˌneɪts", ""], terminated: ["ˈtɜrməˌneɪtɪd", ""], stipulated: ["ˈstɪpjəˌleɪtɪd", ""], superposition: ["ˌsupərpəˈzɪʃən", ""],
  imagines: ["ɪˈmædʒɪnz", "ɪˈmadʒɪnz"], breathed: ["ˈbriðd", ""], skied: ["ˈskid", ""], dives: ["ˈdaɪvz", "ˈdaɪvz"], hypothermia: ["ˌhaɪpəˈθɜrmiə", ""], derby: ["ˈdɜrbi", ""],
  tours: ["ˈtʊrz", "ˈtʊəz"], "en suite": ["ˌɑn ˈswit", "ˌɒn ˈswiːt"], "en-suite": ["ˌɑnˈswit", "ˌɒnˈswiːt"], chalets: ["", "ˈʃaleɪz"], valets: ["væˈleɪz", ""], ballets: ["bæˈleɪz", "ˈbaleɪz"], berets: ["bəˈreɪz", "ˈbɛreɪz"],
  "mahi-mahi": ["ˌmɑhiˈmɑhi", "ˌmɑːhiˈmɑːhi"], soles: ["", "ˈsəʊlz"], combs: ["", "ˈkəʊmz"], graves: ["", "ˈɡreɪvz"], bros: ["", "ˈbrəʊz"], scariest: ["", "ˈskɛːriɪst"],
  labourer: ["", "ˈleɪbərə"], labourers: ["", "ˈleɪbərəz"], laborer: ["", "ˈleɪbərə"], laborers: ["", "ˈleɪbərəz"],
  IDE: ["", "ˌaɪdiːˈiː"], IDEs: ["", "ˌaɪdiːˈiːz"], GUID: ["", "ˈɡuːɪd"], LAX: ["ˌɛlˌeɪˈɛks", "ˌɛleɪˈɛks"], PO: ["ˌpiˈoʊ", "ˌpiːˈəʊ"], TOEFL: ["ˈtoʊfəl", "ˈtəʊfəl"],
  vitest: ["ˈviˌtɛst", "ˈviːtɛst"], airtable: ["ˈɛrˌteɪbəl", "ˈɛːteɪbəl"], zapier: ["ˈzæpiər", "ˈzapiə"], ethereum: ["ɪˈθɪriəm", "ɪˈθɪəriəm"], tripadvisor: ["ˌtrɪpədˈvaɪzər", "ˌtrɪpədˈvaɪzə"],
  SharePoint: ["ˈʃɛrˌpɔɪnt", "ˈʃɛːpɔɪnt"], OneDrive: ["ˈwʌnˌdraɪv", "ˈwʌndraɪv"], OneNote: ["ˈwʌnˌnoʊt", "ˈwʌnnəʊt"], QuickBooks: ["ˈkwɪkˌbʊks", "ˈkwɪkbʊks"], HubSpot: ["ˈhʌbˌspɑt", "ˈhʌbspɒt"],
  FaceTime: ["ˈfeɪsˌtaɪm", "ˈfeɪstaɪm"], CarPlay: ["ˈkɑrˌpleɪ", "ˈkɑːpleɪ"], AirPlay: ["ˈɛrˌpleɪ", "ˈɛːpleɪ"], AirPod: ["ˈɛrˌpɑd", "ˈɛːpɒd"], AirPods: ["ˈɛrˌpɑdz", "ˈɛːpɒdz"], AirPrint: ["ˈɛrˌprɪnt", "ˈɛːprɪnt"], AirTag: ["ˈɛrˌtæɡ", "ˈɛːtaɡ"], AirTags: ["ˈɛrˌtæɡz", "ˈɛːtaɡz"],
  TestFlight: ["ˈtɛstˌflaɪt", "ˈtɛstflaɪt"], WebKit: ["ˈwɛbˌkɪt", "ˈwɛbkɪt"], DevOps: ["ˈdɛvˌɑps", "ˈdɛvɒps"], devops: ["ˈdɛvˌɑps", "ˈdɛvɒps"], DevTools: ["ˈdɛvˌtulz", "ˈdɛvtuːlz"], DoorDash: ["ˈdɔrˌdæʃ", "ˈdɔːdaʃ"], SoundCloud: ["ˈsaʊndˌklaʊd", "ˈsaʊndklaʊd"],
  WeChat: ["ˈwiˌtʃæt", "ˈwiːtʃat"], WeWork: ["ˈwiˌwɜrk", "ˈwiːwɜːk"], CloudFront: ["ˈklaʊdˌfrʌnt", "ˈklaʊdfrʌnt"], CrowdStrike: ["ˈkraʊdˌstraɪk", "ˈkraʊdstraɪk"], TeamViewer: ["ˈtimˌvjuər", "ˈtiːmvjuːə"],
  MapKit: ["ˈmæpˌkɪt", "ˈmapkɪt"], AppKit: ["ˈæpˌkɪt", "ˈapkɪt"], WebView: ["ˈwɛbˌvju", "ˈwɛbvjuː"], WebViews: ["ˈwɛbˌvjuz", "ˈwɛbvjuːz"], AppleScript: ["ˈæpəlˌskrɪpt", "ˈapəlskrɪpt"], BitLocker: ["ˈbɪtˌlɑkər", "ˈbɪtlɒkə"], FileMaker: ["ˈfaɪlˌmeɪkər", "ˈfaɪlmeɪkə"],
  LeetCode: ["ˈlitˌkoʊd", "ˈliːtkəʊd"], AdSense: ["ˈædˌsɛns", "ˈadsɛns"], easyJet: ["ˈiziˌdʒɛt", "ˈiːzidʒɛt"], OpenTable: ["ˈoʊpənˌteɪbəl", "ˈəʊpənteɪbəl"], TaskRabbit: ["ˈtæskˌræbɪt", "ˈtɑːskrabɪt"],
  Anna: ["ˈænə", ""], Barry: ["ˈbæri", "ˈbari"], Caleb: ["ˈkeɪləb", "ˈkeɪləb"], Karen: ["ˈkærən", "ˈkarən"], Kris: ["ˈkrɪs", ""], Logan: ["", "ˈləʊɡən"], Margaux: ["mɑrˈɡoʊ", "ˈmɑːɡəʊ"], Maria: ["məˈriə", "məˈriːə"],
  Pauline: ["pɔˈlin", "ˈpɔːliːn"], Pierre: ["piˈɛr", "piˈɛː"], Reginald: ["ˈrɛdʒɪnəld", "ˈrɛdʒɪnəld"], Roberto: ["rəˈbɛrtoʊ", "rəˈbɛːtəʊ"], Amman: ["ɑˈmɑn", ""], Loa: ["ˈloʊə", ""], Viva: ["ˈvivə", "ˈviːvə"],
};
/** Puts them right, also in capitals. What the film's lexicon says of such a word goes for every way to write it, while the voice itself looks for the very same
 *  letters. A path or an address, "docs/walkthrough", is left to the voice as a whole. */
export function correct(text: string, british: boolean, lexicon: Record<string, string> = {}): string {
  const own = new Map(Object.entries(lexicon).map(([word, sound]) => [word.toLowerCase(), sound]));
  const small = text.toLowerCase().replace(/\s+/g, " ");
  const say = Object.entries(MISSAID).filter(([word]) => small.includes(word.toLowerCase())).flatMap(([word, sounds]): Sayings => {
    const sound = own.get(word.toLowerCase()) ?? (sounds[Number(british)] && `/${sounds[Number(british)]}/`);
    return sound ? [[word, sound], [word.toUpperCase(), sound]] : [];
  });
  return respell(text, say, `${JOINT}|/`);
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
