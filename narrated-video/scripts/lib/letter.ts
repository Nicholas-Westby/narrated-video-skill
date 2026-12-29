import type { Word } from "./types.ts";

/** The letter A, where it is the name of something: "client A", "A waits for B".
 *
 *  A voice takes an A before any word for the article. So "A waits" is heard as "awaits", "A counts" as "accounts" and "plan A works" as "planner works". Before a
 *  quote it is the other way round, and "a 'smart' fridge" becomes "ay smart fridge". And any single capital with a full stop is an initial to it, as in "John F. Kennedy":
 *  "The winner is A. B is second." is heard as "The winner is A B is second." */

const list = (words: string) => new Set(words.split(" "));
const HELPS = /^(?:is|was|has|had|does|did|will|would|can|could|should|must|may|might)(?:n't)?$/;
/** Never after the article: an A before one of these is a name, whatever the film is about. */
const NEVER_ARTICLE = /^(?:(?:is|was|has|had|does|did)(?:n't)?|and|or|can't|cannot|won't)$/;
/** Nor before these, unless there are more words between the article and its noun, as in "a to the point answer". */
const AFTER_NAME = list("but nor as are aren't were weren't have haven't would wouldn't could couldn't should shouldn't shall might mustn't to from of in on at by for with into onto than that which who whom whose when where if because the a an this these those its itself his himself her herself their themselves my our your it he she they we you them us me versus vs equals both neither therefore alone here there");
/** What somebody did. No article stands before these, either. */
const DID = list("went took gave came began wrote knew grew met told said became chose drove spoke threw got ran ate slept woke stole blew flew shook stood forgot rode sat froze drew sang swam sank shrank swore tore wore withdrew meant looked seemed stayed remained happened sounded waited listened smiled laughed cried replied talked walked noticed hoped believed disappeared hid drank rang fled clung crept shone appeared arose awoke forbade forgave sought spat sprang stank wept wove slid flung leapt knelt sped rewrote undid withheld withstood mistook");
/** But there is "a for loop", "a where clause", "a from scratch rewrite" and "a where to stay guide". */
const COMPOUND = /^(?:(?:for|with|where|when|from|this|that|which|by) (?:loop|each|statement|clause|block|keyword|expression|condition|pointer|operator|binding|filter|command)|from scratch|for (?:sale|rent|hire|profit)|to (?:do|go|scale)|(?:when|where) to|left to right)$/;
/** What may stand between a name and what it does, besides words in -ly. */
const BETWEEN = list("not never now thus hence also always often sometimes still just only then soon first later again once twice too even instead");
/** These end as "slowly" does, and stand before things: "a family games night". */
const NO_ADVERB = /^(?:dai|week|month|year|hour|night|friend|love|lone|like|fami|supp|rep|assemb|jel|bel|ral|f|hol|sil|ug|cost|dead|live|order|time|cur|anoma)ly$/;
const adverb = (word: string) => BETWEEN.has(word) || (/ly$/.test(word) && !NO_ADVERB.test(word));
/** These end as "waits" does, and are things: "a settings page". */
const THINGS = list("series species lens news crossroads headquarters scissors thousands sales sports savings goods customs clothes systems settings options permissions parameters templates members requirements standards bookings favorites favourites properties tools departures communications operations devices docs skills modules sessions contents characters directories resources credentials patterns units users windows events photos jobs careers yes perhaps besides biceps triceps blues corps forceps pros cons terms thanks tips diabetes finals measles mumps rabies shingles bowls pieces cookies glasses pants jeans shorts days hours minutes weeks months years lots goals yards bells bits odds gallows shambles always sideways");
/** Nor does anybody do something to one of these without an article: "a notes file", "a drinks machine". */
const COUNTED = list("page file list table queue service store app server team folder menu tab button screen field row column manager company market department desk counter guide report log dashboard view section panel bar box shop machine card feed map library database class object array function method link icon editor player window dialog widget package module directory collection catalog reader writer handler parser bucket pool cache key label tag number value rate chart graph sheet book bag cup test group course school teacher coach game match race festival show party image photo picture video film song story message email letter note document project program site website step stop rule account user engine council assessment analysis count round system banner vaccine console office based client customer person API URL ID UI");
const PAST = list("kept won made left lost paid saw held led fell broke sent brought bought caught taught fought found sold lent built heard felt thought understood quit fed hung stuck struck swept bent dealt dug laid lit spent rebuilt");
/** These are never things, so "A sends small files" is no "a students union meets". */
const DOES = list("sends gets gives makes takes receives wants brings puts sees tells owns buys sells eats writes fetches creates deletes copies holds");
/** What somebody does something to: "A asked B", "A needs the key", "A lost it". */
const OBJECT = list("the a an its his her their my our your this that these those some any no more most all both each every another two three four five six seven eight nine ten");
const PRONOUN = list("it him her them us me none nothing everything something");
const NUMBER = list("one two three four five six seven eight nine ten twelve twenty hundred");
/** What needs no article even as one thing, and how something is done or turns out: "A sent data", "A returned true", "A turned left". */
const BARE = list("data money time traffic gold food water peace none true false null zero yes no left right red green blue hard fast long well fine better worse late quiet ill sick sad happy friends");
/** Where to, when or why: "A left for the station". */
const WHITHER = list("to for from at with without within into through across around against behind near past about under toward towards during home away late early yesterday today because when while if until before after since as");
/** The other half of a verb, "A backed up the file", or of what somebody has done to a thing: "a backed up file". */
const PARTICLE = list("up out on off over back down in");
/** Not what somebody did to that many: "a combined 30 points". */
const ROUGHLY = list("combined mixed reported projected recorded planned proposed limited supposed");
/** Words that begin a sentence. Before these the voice hears by itself that a letter ended the last one: "It is B. The others wait." */
export const HEARD = list("The A An I We You He She They It This That These Those There Then But And So Or Our My Your His Her Its Their In On At After Before When While If As For From To With Now Next Later Today Tonight Tomorrow Yesterday Here What Why How Who Where Which Once Because Since Although Unless Until Finally However Meanwhile Instead Still Also Each Every Some Most Many Both Please Let Turn Go Take Under Over By About Into During Without Within Through Across Above Below Inside Outside");
/** These begin one as well, and are nobody's name. */
const OPENS = list("no not none nobody nothing everybody everyone everything somebody someone something anybody anyone all any more few one two three though of is are was were does did has have had can could would should might must first second last only even yet just let's whose");
/** What has a letter for a name, or stands before one: "vitamin C. Drink water.", "Press B. Release it." */
const CALLED = list("war chapter volume act scene episode article vitamin plan option client server thread process step group team class grade type phase node cell path batch part variant version point line room gate hall terminal platform building block zone section appendix figure exhibit track side key letter button column row machine computer drive port channel hepatitis size note chord string product model sample lane exit table set sector level answer press hit choose pick");

const alone = (word: string) => /^(?:(?!I$)\p{Lu}|\d+)$/u.test(word);
/** Whether a word may be what somebody does: "waits", but not "bus", "address", "physics" or "women's". */
const acts = (word: string) => (/[^suiao]s$/.test(word) && !/'|ics$/.test(word) && !THINGS.has(word)) || /^(?:mimics|panics)$/.test(word);

const past = (word: string) => PAST.has(word) || (/^[a-z]+[^e]ed$/.test(word) && !/(?:^sh|^sl|b|infrar|hundr|mop|bip|quadrup)ed$/.test(word));
const over = (word: string) => !word || /^[.!?…;:—–-]/.test(word);

/** Whether a sentence may go on with this word after what somebody did: "the file", "to B", "and", but not "request". */
const goesOn = (word: string) => over(word) || /^(?:,|and|or)$/.test(word) || [OBJECT, NUMBER, PRONOUN, WHITHER, AFTER_NAME].some((words) => words.has(word)) || adverb(word) || alone(word);

/** Whether these words tell what somebody does or did: "waits for B" and "opened the door", but not "settings page" or "opened letter". "" stands for the end. */
function isDeed([one, two, three = "", four = ""]: string[]): boolean {
  // "a will is a paper", "a can of paint", "a can holds more", "a can opener is handy"
  if (/^(?:will|can|must|may)$/.test(one)) return adverb(two) || (!over(two) && !/^(?:,|of|for|is|was|that|and|or|opener)$/.test(two) && !acts(two));
  if (one === "means") return !/^(?:to|of|by)$/.test(two);
  if (acts(one)) {
    // "a blues is twelve bars long", "a beats per minute count", "a rules of thumb list", "a terms and conditions page"
    if (COUNTED.has(two) || HELPS.test(two) || two === "per" || (/^(?:and|or)$/.test(two) && COUNTED.has(four))) return false;
    if (two === "of") return /^(?:consists|thinks|dreams|knows|hears|speaks|disposes|dies)$/.test(one);
    // "a students union meets"
    return goesOn(two) || DOES.has(one) || !(HELPS.test(three) || (acts(three) && !adverb(three)));
  }
  if ((one === "let" && two === "go") || (one === "shut" && two === "down" && goesOn(three))) return true;
  // "A cost ten dollars", but "a cost of ten dollars"; "A rose to the top", but "a rose by the door"
  const many = (word: string) => /^\d/.test(word) || NUMBER.has(word);
  if (one === "cost") return many(two) || /^(?:more|less|nothing)$/.test(two);
  if (one === "rose") return (/^(?:to|by|from)$/.test(two) && many(three)) || (two === "to" && OBJECT.has(three)) || /ly$/.test(two);
  if (/^(?:bit|bet)$/.test(one)) return alone(two);
  // "a hit song", "a read from the disk", "a set of keys" and "a set that is open" are things again
  if (/^(?:beat|hit|let|put|read|cut|shut|set|split|reset|shot)$/.test(one)) return ((OBJECT.has(two) || PRONOUN.has(two)) && two !== "that") || (one !== "set" && alone(two));
  if (!past(one)) return false;
  // "A started writing"
  if (/^(?:started|stopped|kept|continued|tried)$/.test(one) && /ing$/.test(two)) return true;
  if (over(two) || WHITHER.has(two) || HELPS.test(two)) return true;
  if (alone(two)) return !/^\d/.test(two) || !ROUGHLY.has(one);
  if (two === "by" && (many(three) || /^(?:an?|half)$/.test(three))) return true;
  if (/^(?:and|or|by)$/.test(two)) return alone(three);
  // "A lost packets" and "A sent data to B", but "a used clothes shop"
  if ((BARE.has(two) || acts(two)) && goesOn(three) && !/^(?:and|or)$/.test(three)) return true;
  // "a timed out request", "a shared nothing design", "a planned first stop"
  if (PARTICLE.has(two) || PRONOUN.has(two)) return goesOn(three) || PARTICLE.has(three) || HELPS.test(three);
  // "A crashed, and B took over", but "a tired, hungry guest"
  if (two === ",") return /^(?:and|but|so|then|or|because|while|since|when|which)$/.test(three);
  if (/^(?:first|second|third|last)$/.test(two)) return !/^\p{L}/u.test(three) || AFTER_NAME.has(three) || /^(?:and|or)$/.test(three);
  return OBJECT.has(two) || adverb(two);
}

/** Whether the A that a sentence begins with is a name. What follows tells: words and the signs between them, "" at the end. Where the film calls nothing else by a
 *  letter, only what leaves no doubt does: there is "a would be thief", and "a waits and measures list". */
function isName([one, two, three, four]: string[], named: boolean): boolean {
  // "A (blue)." has nothing that the article could belong to
  if (!/^[\p{L}\p{N}]/u.test(one) || NEVER_ARTICLE.test(one)) return true;
  if (!named) return false;
  // "A done, B next", and in earnest nobody writes "a idle room"
  if ((two === "," && /^[B-HJ-Z]$/.test(three)) || (/^[aeio]/.test(one) && !/^(?:eu|ewe|onc?e)/.test(one))) return true;
  if (one === "B") return over(two) || /^(?:,|C|and|or|tests?|testing)$/.test(two);
  if (/^(?:plus|minus|times|dot|cross|given|union|through|before|after)$/.test(one)) return alone(two) || (one !== "plus" && NUMBER.has(two));
  if (one === "next" && two === "to") return alone(three);
  // "A minor is the saddest key", but "a minor is a person under eighteen"
  if (/^(?:major|minor)$/.test(one)) return HELPS.test(two) && !/^(?:an?|not|someone|anyone|under)$/.test(three);
  if (COMPOUND.test(`${one} ${two}`) || COMPOUND.test(`${one} ${two} ${three}`)) return false;
  if (AFTER_NAME.has(one) || DID.has(one) || `${one} ${two}` === "no longer" || isDeed([one, two, three, four])) return true;
  // "A never waits", but "a later results page", "a later or better one", "a still to come item" and "a first for the team"
  if (!adverb(one) || (one === "first" && (over(two) || HELPS.test(two) || AFTER_NAME.has(two)))) return false;
  if (over(two) || (two === "," && /^(?:then|and|but|so)$/.test(three))) return true;
  const [next, after, last] = adverb(two) || two === "more" ? [three, four, ""] : [two, three, four];
  return (acts(next) && !COUNTED.has(after)) || HELPS.test(next) || DID.has(next) || alone(next) || (/^\p{L}/u.test(next) && isDeed([next, after, last]));
}

/** Whether the full stop after a letter ends the sentence, "The winner is A. B is second.", and is not the one of an initial, as in "John F. Kennedy". `before` and `next` are
 *  the words around it, "" at the beginning, with the signs that are joined to them. `names` are the letters that the film calls things by. */
function stops(before: string, letter: string, next: string, names: string): boolean {
  // "J. S. Bach"; and before "B is second" and "4 of them", and in "4K. Press it", nobody is called by an initial
  if (/^\p{Lu}\./u.test(next) || !/^["“‘'(]?(?:\p{Lu}|\d)/u.test(next) || /^\(\d/.test(next)) return false;
  const word = next.replace(/[^\p{L}'’].*$/u, "");
  if (/\d/.test(letter) || /^(?:\p{Lu}|\d+)(?![\p{L}\p{N}])/u.test(next) || HEARD.has(word)) return true;
  const last = /[.!?…:]["”’)]*$/.test(before) ? "" : before.replace(/[^\p{L}\p{N}]/gu, "");
  if (CALLED.has(last.toLowerCase()) || /^(?:in C|an X)$/.test(`${last} ${letter}`)) return true;
  // 'It was B. "Good," she said.', but 'John F. "Jack" Kennedy'
  if (/^["“‘'(]/.test(next) || OPENS.has(word.toLowerCase())) return !/^\p{Lu}\p{Ll}/u.test(last);
  // "Send it to B. Everybody waits.", but "the poet A. Pope" and "by A. Winter". A and B go together: where one is a name, so is the other
  return (names.includes(letter) && /^(?!by$)\p{Ll}/u.test(last)) || (/[AB]/.test(names) && /[AB]/.test(letter) && /^(?:to|from|of|on|in|at|with|for|is|was|are|and|or|than|after|before)$/.test(last));
}

/** Marks the initials among these words: their full stop ends no sentence. */
export const initials = (words: Word[], names = ""): Word[] => words.map((word, i) => {
  const letter = /^["“‘(]*(\p{L})\.$/u.exec(word.w)?.[1];
  return letter && words[i + 1] && !stops(words[i - 1]?.w ?? "", letter, words[i + 1].w, names) ? { ...word, initial: true } : word;
});

/** The letters that things are called by in these texts: "B waits", "in C major", and an A that is alone or inside of a sentence, as in "client A". The B of
 *  "Susan B. Anthony" is none. */
export function lettered(texts: string[]): string {
  const names = new Set<string>();
  for (const text of texts.map((some) => some.replace(/\{[^{}]*\} ?/g, ""))) {
    for (const { 0: letter, index } of text.matchAll(/(?<![\p{L}\p{N}'’.&/-])[A-HJ-Z](?![\p{L}\p{N}&/-]|\.\p{L})/gu)) {
      const [before, after] = [text.slice(0, index), text.slice(index + 1)];
      const next = /^\.\s+(\S+)/.exec(after)?.[1];
      if (next && !stops(/\S*(?=\s*$)/.exec(before)![0], letter, next, "")) continue;
      // at the beginning, and in "We watched A Quiet Place", it is the article
      if (letter !== "A" || text === "A" || (/[\p{L}\p{N}][,;]? $/u.test(before) && /^(?:$|[\s,;:!?).])/.test(after) && !/^ \p{Lu}\p{L}/u.test(after))) names.add(letter);
      if (/^ (?:major|minor|sharp|flat)\b/.test(after) && /[C-G]/.test(letter)) names.add("A");
    }
  }
  return [...names].join("");
}

/** A link, a mark, a word with what is joined to it, or any other sign. */
const PIECE = /\[([^\]]*)\]\([^)]*\)|\{[^{}]*\}|[\p{L}\p{N}](?:[\p{L}\p{N}]|[-'’.&/](?=[\p{L}\p{N}]))*|\s+|[=!<>]+|[^]/gu;
const QUOTES = /^["“”‘’'()]$/;

interface Told { /** Where in the text it begins. */ at: number; /** What the voice is given for it. */ said: string; /** Whether it is an "a" that is only the article. */ article?: boolean }

/** Goes through a paragraph piece by piece and settles what the voice is given for each letter that it would take for the wrong thing. */
function tell(text: string, names: string): Told[] {
  const named = /[AB]/.test(names);
  const pieces = [...text.matchAll(PIECE)].map(({ 0: whole, 1: linked, index }) => ({
    whole,
    at: index,
    linked: linked !== undefined,
    word: (linked ?? (/^[\p{L}\p{N}]/u.test(whole) ? whole : "")).replaceAll("’", "'"),
    unheard: /^(?:\s|\{)/.test(whole),
  }));
  /** The place of what is heard next, or before. */
  const from = (i: number, step: 1 | -1) => {
    do i += step;
    while (pieces[i]?.unheard);
    return i;
  };
  const wordAt = (i: number) => pieces[i]?.word ?? "";
  const quoteAt = (i: number) => QUOTES.test(pieces[i]?.whole ?? "");

  /** Whether the full stop after this letter ends the sentence, where the voice would hear an initial. */
  const ends = (i: number): boolean => {
    if (pieces[i + 1]?.whole !== "." || !/^\s/.test(pieces[i + 2]?.whole ?? "")) return false;
    const next = from(i + 1, 1);
    const before = wordAt(from(i, -1));
    // in "World War I." and "Part V." it reads a number, and hears the full stop as well
    if (HEARD.has(wordAt(next)) || (/^[IVX]$/.test(wordAt(i)) && /^(?:War|Chapter|Part|Book|Volume|Act|Scene|Phase|Episode|Section|Article|Type)$/.test(before))) return false;
    return stops(before, wordAt(i), (wordAt(next) || (pieces[next]?.whole ?? "")) + (pieces[next + 1]?.word || (pieces[next + 1]?.whole ?? "")), names);
  };

  return pieces.map(({ whole, at, word, linked }, i): Told => {
    const as = (said: string, article = false): Told => ({ at, said, article });
    if (linked) return as(whole);
    // joined to it, the A of "A=B" and "A>=B" is an "uh" again
    if (/^(?:[=<>]|[=!<>]{2,3})$/.test(whole) && /^a$/i.test(wordAt(i - 1)) && wordAt(i + 1)) return as(` ${whole} `);
    if (/^\d*\p{Lu}$/u.test(word) && ends(i)) return as(`[${whole}](=${whole})`);
    // a compound has the letter, "an A-B test", but for "Rent-A-Car"
    if (/^A-(?!ha$)./.test(word)) return as(`[A](/ˈA/)${whole.slice(1)}`);
    if (/^[^-]+-A$/.test(word)) return as(`${whole.slice(0, -1)}[A](/ˈA/)`);
    const [, end] = /^a'(s|ll|d)$/i.exec(word) ?? [];
    if (end) return as(`[${whole}](/ˈA${{ s: "z", ll: "əl", d: "d" }[end]}/)`);
    if (word !== "A" && word !== "a") return as(whole);

    let next = from(i, 1);
    const quoted = quoteAt(next) && next > i + 1;
    // "A - B", but "a -v option"
    if (next > i + 1 && pieces[next]?.whole === "-" && /^\s/.test(pieces[next + 1]?.whole ?? "")) return as(`[${whole}](/ˈˈA/)`);
    // at the end of a phrase the voice knows the letter by itself, and so it does in "A+" and "A > B"
    if (next === i + 1 || !(quoted || wordAt(next))) return as(whole);
    // "A (blue) is faster", but "a (small) dog"
    const closed = pieces[next].whole === "(" ? pieces.findIndex(({ whole }, k) => k > next && whole === ")") : -1;
    if (quoted) next = from(closed > 0 ? closed : next, 1);
    const before = from(i, -1);
    // after a bracket or a time, "(Laughs) A good one", only the next words tell; but not in "if B > A then"
    const sign = pieces[before]?.whole ?? "";
    const starts = !/^\p{L}/u.test(wordAt(before)) && !/^[,;]$/.test(sign) && !(/^(?:\+|[=!<>]*[=<>])$/.test(sign) && wordAt(from(before, -1)));
    const ahead = [next, from(next, 1), from(from(next, 1), 1), from(from(from(next, 1), 1), 1)].map((k) => wordAt(k) || (pieces[k]?.whole ?? ""));
    const [one, two] = ahead;
    // in "A Quiet Place" and "THIS IS A TEST" it is the article, in "class A IP addresses" the letter
    const titled = /^\p{Lu}[\p{L}\p{N}]/u.test(one) && !CALLED.has(wordAt(before).toLowerCase()) && (starts || !/^[\p{Lu}\p{N}]+s?$/u.test(one) || /^[\p{Lu}\p{N}]+$/u.test(wordAt(before)));
    const letter = word === "A" ? !titled && (!starts || ((!quoted || closed > 0) && isName(ahead, named)))
      // in small letters only where no article can be
      : !quoted && (/^(?:and|or|is|was|equals|be)$/.test(one) || (/^(?:squared|cubed)$/.test(one) && /^(?:plus|minus|equals|is|times|over)$/.test(two)) || (/^(?:plus|minus|to|times|over)$/.test(one) && /^\p{L}$/u.test(two)) || (/^(?:times|over)$/.test(one) && /^\d+$/.test(two)));
    return letter ? as(`[${whole}](/ˈˈA/)`) : as(quoted ? `[${whole}](/ɐ/)` : whole, true);
  });
}

/** Writes the sound behind every A of a paragraph that the voice would take for the wrong one: "[A](/ˈˈA/) waits". The letter is stressed twice, or it would still run
 *  into the next word. And behind any letter that ends a sentence, for its full stop: "It is [B](=B). Press Enter." Links and marks stay as they are. `names` are the
 *  letters that the film calls things by. */
export const spellLetters = (text: string, names: string): string => tell(text, names).map(({ said }) => said).join("");

const known = new Map<string, number[]>();
/** Where in the narration an "a" is only the article. Who says "a server" does not speak of client A. Every item asks this of its scene. */
export function articles(text: string): number[] {
  const places = known.get(text) ?? tell(text, "AB").flatMap(({ at, article }) => (article ? [at] : []));
  known.set(text, places);
  return places;
}
