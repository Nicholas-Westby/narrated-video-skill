// The captions as files, for players that show their own.
import type { Plan } from "./timeline.ts";

const stamp = (t: number, comma: string) => {
  const ms = Math.max(0, Math.round(t * 1000));
  const two = (n: number) => String(n).padStart(2, "0");
  return `${two(Math.floor(ms / 3_600_000))}:${two(Math.floor(ms / 60_000) % 60)}:${two(Math.floor(ms / 1000) % 60)}${comma}${String(ms % 1000).padStart(3, "0")}`;
};
const text = (words: { w: string }[]) => words.map((word) => word.w).join(" ");
/** Whoever speaks is named where their turn begins; the narrator only after somebody else. */
const turn = ({ captions }: Plan, i: number): string => {
  // words from a recording have no time of their own, and are nobody's turn
  const spoken = captions.slice(0, i + 1).filter(({ words }) => Number.isFinite(words[0]?.s));
  if (spoken.at(-1) !== captions[i]) return "";
  const [who, before] = [spoken.at(-1), spoken.at(-2)].map((caption) => caption?.words[0].who);
  return who === before ? "" : `${who ?? "Narrator"}: `;
};

/** What is said between two times, counted from the first one: for a film of some scenes only. */
export const partOf = (plan: Plan, from: number, to: number): Plan => ({
  ...plan,
  duration: to - from,
  captions: plan.captions.filter((c) => c.start > from - 0.01 && c.start < to - 0.01).map((c) => ({ ...c, start: c.start - from, end: Math.min(c.end, to) - from })),
});

export const toSrt = (plan: Plan) => plan.captions.map((c, i) => `${i + 1}\n${stamp(c.start, ",")} --> ${stamp(c.end, ",")}\n${turn(plan, i)}${text(c.words)}\n`).join("\n");
export const toVtt = (plan: Plan) => `WEBVTT\n\n${plan.captions.map((c, i) => `${stamp(c.start, ".")} --> ${stamp(c.end, ".")}\n${turn(plan, i)}${text(c.words)}\n`).join("\n")}`;
