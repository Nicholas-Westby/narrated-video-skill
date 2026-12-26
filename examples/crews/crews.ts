// The model of the film: how many parcels of each crew go to flat roads (`pen.dial()`), and what arrives on time.
// Every strip holds ten parcels. A strip that changes sides turns over; the counts belong to whole strips.
import type { DrawCustom } from "../../narrated-video/scripts/lib/scenes/common.ts";

const RATES = { flat: [9, 8], hills: [4, 3] };
const STRIP = 53;

export const draw: DrawCustom = (pen, _scene, area) => {
  const { look } = pen;
  const now = pen.dial() / 10;
  const flat = Math.round(now);
  const scores = [40 + flat * 5, 80 - flat * 5];
  const [wide, top, parcel] = [STRIP * 10, area.y + 150, (area.h - 430) / 10];
  pen.text("Trade the routes", area.x, area.y + 34, { size: 76, weight: 700, family: look.head });

  [area.x, area.x + area.w - wide].forEach((left, crew) => {
    const mine = crew ? 10 - flat : flat;
    pen.layer = crew ? "Heron" : "Finch";
    pen.text(crew ? "Heron" : "Finch", left + wide / 2, top, { size: 60, weight: 700, family: look.head, align: "center" });
    pen.text(`${mine * 10} flat`, left, top + 66, { size: 40, weight: 700, color: look.hi });
    pen.text(`${100 - mine * 10} hills`, left + wide, top + 66, { size: 40, weight: 700, color: look.alt, align: "right" });
    for (let i = 0; i < 10; i++) {
      // the strips of Heron change from the inside, too: what Finch gets is what Heron gives
      const place = crew ? 9 - i : i;
      const turned = Math.min(1, Math.max(0, now - place));
      const isFlat = crew ? turned < 0.5 : turned >= 0.5;
      const onTime = (isFlat ? RATES.flat : RATES.hills)[crew];
      const color = isFlat ? look.hi : look.alt;
      const [x, y] = [left + STRIP * (i + 0.5), top + 124];
      pen.g.save();
      pen.g.translate(x, y - 14 * Math.sin(Math.PI * turned));
      pen.g.scale(Math.max(0.04, Math.abs(Math.cos(Math.PI * turned))), 1);
      for (let n = 0; n < 10; n++) pen.box({ x: -20, y: n * parcel - 14, w: 40, h: parcel - 9 }, 3, n < onTime ? color : look.card, color, 3);
      pen.g.restore();
    }
  });

  const [middle, y] = [area.x + area.w / 2, top + 210];
  const lead = scores[0] - scores[1];
  pen.layer = "score";
  pen.text("on time", middle, top + 66, { size: 40, weight: 600, align: "center", color: look.sub });
  scores.forEach((score, crew) => {
    const wins = crew ? lead < 0 : lead > 0;
    const x = middle + (crew ? 1 : -1) * 122;
    if (wins) pen.box({ x: x - 98, y: y - 82, w: 196, h: 164 }, 8, look.ink);
    pen.text(String(score), x, y, { size: 132, weight: 700, family: look.head, align: "center", color: wins ? look.bg[0] : look.ink });
  });
  pen.text(lead ? `${lead > 0 ? "Finch" : "Heron"} leads` : "Tie", middle, y + 142, { size: 58, weight: 700, align: "center" });
  pen.layer = "key";
  pen.box({ x: middle - 150, y: y + 214, w: 40, h: 27 }, 3, look.ink);
  pen.text("on time", middle - 98, y + 228, { size: 34 });
  pen.box({ x: middle + 50, y: y + 214, w: 40, h: 27 }, 3, look.card, look.ink, 3);
  pen.text("late", middle + 102, y + 228, { size: 34 });

  // where Finch stands between ten and ninety: the same slider as on the page
  pen.layer = "slider";
  const [from, step, line] = [area.x + 330, (area.w - 420) / 8, area.y + area.h - 76];
  pen.text("Finch flat", area.x, line, { size: 42, weight: 700, color: look.hi });
  pen.line([[from, line], [from + step * 8, line]], { color: look.line, width: 5 });
  pen.line([[from, line], [from + step * (now - 1), line]], { color: look.hi, width: 11 });
  for (let k = 1; k < 10; k++) {
    pen.disc(from + step * (k - 1), line, 10, { fill: k <= flat ? look.hi : look.ink });
    pen.text(String(k * 10), from + step * (k - 1), line + 48, { size: 36, weight: 600, align: "center", color: k === flat ? look.hi : look.ink });
  }
  pen.disc(from + step * (now - 1), line, 22, { fill: look.hi, stroke: look.bg[0], width: 5 });
};
