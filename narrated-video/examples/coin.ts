// A coin that rolls around another one of the same size turns twice. First a question, then the count, then the reason: the path of
// its middle is two rims long. All lengths are true to scale in every frame, also while the path curls up.
import type { DrawCustom } from "../scripts/lib/scenes/common.ts";

type Spot = [x: number, y: number];
const TURN = Math.PI * 2;
const mix = (a: number, b: number, p: number) => a + (b - a) * p;
const ARROW = [[0, -0.68], [0.5, -0.1], [0.2, -0.1], [0.2, 0.6], [-0.2, 0.6], [-0.2, -0.1], [-0.5, -0.1]];

export const draw: DrawCustom = (pen, _scene, area) => {
  const { look } = pen;
  const tall = area.h > area.w;
  const r = tall ? Math.min(area.h / 9.6, area.w / 6.4) : Math.min(area.h / 6.3, area.w / 11);
  const [midX, midY] = [area.x + area.w / 2, area.y + area.h / 2];
  // the names are those of the script: between two of them the coin keeps step with the voice
  // before that it is only nudged, there and back, to show what rolling means here
  const lap = (pen.between("release", "midway", "inOutSine") + pen.between("resume", "return", "inOutSine")) / 2 + 0.045 * Math.sin(pen.p("nudge", 3.2, "inOutSine") * TURN);
  const [aside, wide, bend, fits] = [pen.p("track", 0.9, "inOutCubic"), pen.p("wide", 0.6), pen.p("bend", 2.2, "inOutSine"), pen.p("fits", 0.6)];
  const [x, y] = tall ? [midX, mix(midY + r, area.y + r * 3.1, aside)] : [mix(midX, area.x + r * 3.2, aside), midY];
  const at = (turn: number, far: number, [cx, cy]: Spot = [x, y]): Spot => [cx + Math.sin(turn * TURN) * far, cy - Math.cos(turn * TURN) * far];

  const coin = (middle: Spot, fill: string, ink: string, turn: number, a = 1) => pen.put(...middle, { rot: turn * TURN, a }, () => {
    pen.disc(...middle, r - 2, { fill, stroke: ink, width: 4 });
    pen.disc(...middle, r * 0.8, { stroke: ink, width: 3 });
    for (let i = 0; i < 36; i++) pen.line([at(i / 36, r * 0.84, middle), at(i / 36, r * 0.94, middle)], { color: ink, width: 4 });
    // straight up at the start, so that everybody can count its turns
    pen.shape(ARROW.map(([dx, dy]) => [middle[0] + dx * r, middle[1] + dy * r]), ink);
  });

  // the path of its middle: dots at first, then what has been travelled, one colour for each half
  pen.layer = "scenery";
  for (let i = 0; i < 60; i++) pen.disc(...at(i / 60, r * 2), 3, { fill: look.sub });
  const halves = [look.ink, look.alt];
  if (!bend) halves.forEach((stroke, half) => pen.disc(x, y, r * 2, { stroke, width: 10, from: half / 2, to: Math.min(half / 2 + 0.5, Math.max(half / 2, lap)) }));
  coin([x, y], look.sub, look.bg[0], 0, 1 - 0.5 * aside);
  // it turns once by rolling along the rim, and once more by going around: twice as fast as it travels
  coin(at(lap, r * 2), look.hi, look.hiInk, lap * 2, 1 - 0.85 * aside);

  pen.layer = "count";
  const turns = pen.past("return") ? 2 : pen.past("midway") ? 1 : 0;
  const popped = pen.enter(turns === 2 ? "return" : turns ? "midway" : "ask");
  const [countX, countY] = tall ? [midX, area.y + r] : [area.x + (area.w / 2 - r * 3) / 2, midY];
  if (aside < 1) pen.put(countX, countY, { ...popped, a: popped.a * (1 - aside) }, () => {
    pen.text(turns ? String(turns) : "?", countX, countY - 40, { size: 260, weight: 700, family: look.head, color: look.mark, align: "center" });
    pen.text(turns === 1 ? "turn" : "turns", countX, countY + 130, { size: 64, weight: 600, align: "center" });
  });

  // both widths on one picture, so that nobody has to believe it
  pen.layer = "widths";
  if (wide) pen.put(x, y, { a: wide * (1 - bend) }, () => pen.measure([x - r * 2, y], [x + r * 2, y], "2 coins", { size: 44 }));
  if (!bend) return;
  const [endX, endY] = tall ? [midX, area.y + area.h - r * 2] : [area.x + area.w - r * 3, midY];
  halves.forEach((stroke, half) => {
    // half of a large circle becomes the whole of a small one: its radius shrinks as its sweep grows, so its length stays
    const [sweep, radius] = [(1 + bend) / 2, (r * 2) / (1 + bend)];
    const apart = (half ? 1.4 : -1.4) * r;
    const middle: Spot = [mix(x, endX + apart, bend), mix(y, endY, bend)];
    pen.layer = `ring ${half + 1}`;
    if (fits) coin(middle, look.hi, look.hiInk, 0, fits);
    pen.disc(...middle, radius, { stroke, width: 12, from: half / 2, to: half / 2 + sweep });
    if (bend > 0.95) pen.text("1 rim", endX + apart, endY + r + 60, { size: 50, weight: 650, align: "center" });
  });
  pen.layer = "result";
  pen.put(endX, endY - r * 1.75, pen.enter("so"), () => pen.text("2 rims, so 2 turns", endX, endY - r * 1.75, { size: 78, weight: 700, family: look.head, color: look.mark, align: "center" }));
};
