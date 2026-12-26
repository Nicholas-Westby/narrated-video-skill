// A correction, as an editor writes it: "The picnic is [called off -> in the greenhouse]."
import { ARROW } from "./loose.ts";
import type { Edit, Word } from "./types.ts";

const EXAMPLE = "write it into the title: ## edit: The picnic is [called off -> in the greenhouse].";

/** The sentence with its change, or what is wrong with it. */
export function readEdit(title: string): Edit | { wrong: string; fix: string } {
  const changes = title.match(/\[[^[\]]*\]/g) ?? [];
  if (changes.length > 1) return { wrong: `${changes.length} changes in one sentence`, fix: "one for each scene: the next edit scene can begin with the corrected sentence" };
  const [, before = "", inner, tail = ""] = /^([^[\]]*)\[([^[\]]*)\]([^[\]]*)$/.exec(title) ?? [];
  const [, old, now] = new RegExp(`^(.*?)\\s*(?:${ARROW}|>)\\s*(.*)$`, "u").exec(inner ?? "") ?? [];
  if (inner === undefined) return { wrong: `nothing changes in "${title}"`, fix: EXAMPLE };
  if (old === undefined) return { wrong: `[${inner}] does not say what is right instead`, fix: EXAMPLE };
  if (old.trim() === now.trim()) return { wrong: `[${inner}] changes nothing`, fix: EXAMPLE };
  return { before, old: old.trim(), now: now.trim(), tail, t: NaN, read: NaN };
}

/** The words without the sentence itself, as it is said first and as it is said last: what speaks against it is not said by it. */
export function besides(edit: Edit, words: Word[]): Word[] {
  const bare = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  const left = [...words];
  for (const right of [false, true]) {
    const said = sentence(edit, right).split(/\s+/).map(bare);
    const at = words[right ? "findLastIndex" : "findIndex"]((_, i) => said.every((word, k) => bare(words[i + k]?.w ?? "") === word));
    if (at >= 0) for (let k = at; k < at + said.length; k++) left[k] = { ...words[k], w: "." };
  }
  return left;
}

/** The whole sentence, as it was believed or as it is right. */
export function sentence({ before, old, now, tail }: Edit, right: boolean): string {
  const all = `${before}${right ? now : old}${tail}`.replace(/\s+/g, " ").replace(/ (?=[.,;:!?]$)/, "").trim();
  return /[.!?…]["”’)]*$/.test(all) ? all : `${all}.`;
}
