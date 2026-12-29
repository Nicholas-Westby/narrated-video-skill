// `## postcard: Lisbon harbour | 6:40 in the morning`: where a story goes on, from outside, before anybody says a word. It is a stage of which
// the script need not say more than that: the place and the light are in its words.
import { placeOf } from "./styles.ts";
import type { Scene } from "./types.ts";

/** What time of day these words speak of, if any. */
function toneIn(text: string): string {
  const words = text.toLowerCase();
  const [, h, , half, part] = /\b(\d{1,2})(?:[:.](\d\d))?\s*(?:o'clock\s*)?(?:([ap])\.?m\b|(in the morning|in the afternoon|in the evening|at night))/.exec(words) ?? /\b(\d{1,2}):(\d\d)\b/.exec(words) ?? [];
  if (h) {
    const late = half === "p" || /afternoon|evening|night/.test(part ?? "");
    const hour = (Number(h) % 24) + (late && Number(h) < 12 && !(part === "at night" && Number(h) < 5) ? 12 : 0) - (half === "a" && Number(h) === 12 ? 12 : 0);
    return hour < 5 || hour >= 21 ? "night" : hour < 8 ? "dawn" : hour < 18 ? "day" : "dusk";
  }
  if (/\b(?:midnight|night|moonlight)\b/.test(words)) return "night";
  if (/\b(?:sunset|dusk|evening|twilight)\b/.test(words)) return "dusk";
  return /\b(?:dawn|sunrise|daybreak|early (?:in the )?morning)\b/.test(words) ? "dawn" : "day";
}

/** The house that a place is in, as somebody sees it who stands in front of it. */
const HOUSES: Record<string, string> = {
  kitchen: "🏠", room: "🏠", school: "🏫", shop: "🏪", cafe: "🏪", office: "🏢", lab: "🏢", theater: "🏛️", library: "🏛️", factory: "🏭", warehouse: "🏭",
  hospital: "🏥", clinic: "🏥", hotel: "🏨", bank: "🏦", university: "🏛️", court: "🏛️", parliament: "🏛️", church: "⛪", stadium: "🏟️",
};

/** Settles what a postcard does not say itself. `add` puts something on it, written like a "- " line. */
export function sendCard(scene: Scene, add: (item: string) => void): void {
  const { opts, title, sub, items } = scene;
  const [found] = [title, ...items.map(({ label }) => label), sub].flatMap((text) => text.toLowerCase().split(/[^\p{L}]+/u)).flatMap((word) => {
    const place = placeOf(word);
    const house = HOUSES[word] ?? HOUSES[place ?? ""];
    return house || place ? [{ place, house }] : [];
  });
  const house = opts.icon || (!opts.bg && !items.length && found?.house);
  opts.bg ??= !found?.house ? (found?.place ?? "city") : /🏠|🏫|🏪|⛪/u.test(found.house) ? "street" : "city";
  if (house) add(`${house} at 50 size 1.9`);
  opts.camera ??= "push";
  opts.world ??= "none";
  opts.hold ??= scene.prose.some((text) => text.trim()) ? "0.6" : "3.2";
  const tone = toneIn(`${sub} ${title}`);
  if (tone !== "day") opts.light ??= tone;
}
