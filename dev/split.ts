// What counts as a word, a phrase and an address in the lists that words.ts keeps.
import { isIPv4, isIPv6 } from "node:net";

export interface Found {
  /** In lower case. Plain numbers are left out; hashes and keys stay, since finding a committed secret is one use of the lists. */
  words: Set<string>;
  /** Words that mix cases (`ActivityKind`, `macOS`), random-looking keys and IP addresses, as written. */
  phrases: Set<string>;
}

/** Letters and digits, joined by single hyphens, with the usual endings after an apostrophe: `one-time`, `doesn't`. */
const L = String.raw`[\p{Alphabetic}0-9]`;
const PART = `${L}+(?:['’](?:t|s|re|ve|ll|d|m)(?!${L}))*`;
const WORD = new RegExp(`${PART}(?:-${PART})*`, "giu");
/** Where a part of a phrase begins: garden|Planner, TLS|Config. */
const BEGINS = /(?<=[\p{Lowercase}0-9])(?=\p{Uppercase})|(?<=\p{Uppercase})(?=\p{Uppercase}\p{Lowercase})/u;
/** `"\nfoo"` holds the word foo, not nfoo; in String.raw a backslash is a backslash. */
const ESCAPES = /String\.raw`[^`]*`|\\(?:u\{[\da-f]+\}|u[\da-f]{4}|x[\da-f]{2}|[\s\S])/gi;
const EDGE = String.raw`[\p{Alphabetic}\p{N}_`;
const V6 = new RegExp(`(?<!${EDGE}:])[\\da-f:]*:[\\da-f:]*(?!${EDGE}:])`, "giu");
const V4 = new RegExp(`(?<!${EDGE}.])\\d+(?:\\.\\d+){3}(?!${EDGE}]|\\.\\d)`, "gu");

/** Adds the words and phrases of a text. `escapes` is for TypeScript and JSON. */
export function split(text: string, escapes: boolean, found: Found = { words: new Set(), phrases: new Set() }): Found {
  const take = (address: string, rest = ""): string => {
    found.phrases.add(address);
    return ` ${rest}`;
  };
  if (escapes) text = text.replace(ESCAPES, (all) => (all[0] === "\\" ? " " : all));
  text = text.replace(V6, (run) => {
    const address = /[^:]:$/.test(run) ? run.slice(0, -1) : run; // a colon that ends a sentence
    // cafe::babe is one too, but in code it is far more likely a path, so a digit is needed
    const real = /\d/.test(address) && (address.includes("::") || address.split(":").length === 8) && isIPv6(address);
    return real ? take(address, run.slice(address.length)) : run;
  });
  text = text.replace(V4, (run) => (isIPv4(run) ? take(run) : run));
  for (const [match] of text.matchAll(WORD)) {
    const piece = match.replaceAll("’", "'");
    if (isPhrase(piece)) found.phrases.add(piece);
    for (const word of isPhrase(piece) ? parts(piece) : [piece]) if (/\p{Alphabetic}/u.test(word)) found.words.add(word.toLowerCase());
  }
  return found;
}

/** A word with lower case letters and a capital inside. Not Hello, TLS or 0xEE6B5D. */
export const isPhrase = (word: string): boolean => !/^0x[\da-f]*$/i.test(word) && /\p{Lowercase}/u.test(word) && BEGINS.test(word);

/** The parts of a phrase. A random-looking one, such as a key, gives none: its scraps would be noise among the words. */
export function parts(phrase: string): string[] {
  const found = phrase.split(/-/).flatMap((part) => part.split(BEGINS)).filter(Boolean);
  const letters = found.map((part) => part.replace(/\d+$/, ""));
  const random = letters.some((part) => /\d/.test(part)) || letters.filter((part) => part.length <= 2).length * 2 > found.length;
  return random ? [] : found;
}
