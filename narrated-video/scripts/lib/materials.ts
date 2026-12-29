// What the parts of a drawing are made of. `fill="wood"` has the shades, the light and the grain of wood, so that whoever draws needs neither
// gradients nor patterns, and a thick line of copper is a tube.
import type { Rect } from "./types.ts";

export type Shade = [at: number, color: string, alpha?: number];
/** A colour of the material as it is wanted here: darker, lighter or tinted. */
type Tone = (color: string, alpha?: number) => string;
export interface Material {
  /** From where the light comes: from above; along it, as on a rod; or slanted, as on something flat. A rod that is about as high as wide is flat. */
  lit: "above" | "rod" | "slant";
  shades: Shade[];
  /** The one colour for what is too small to have more: letters and thin lines. */
  plain: string;
  /** The light that lies on it where it ends, wherever that is just now. */
  surface?: Shade;
  /** What can be seen on it. `unit`: a pixel of a film that is 1920 wide. The place is cut out already. */
  grain?: (g: CanvasRenderingContext2D, box: Rect, unit: number, tone: Tone) => void;
}

/** The same numbers for the same box each time: a picture must not flicker. */
function dice({ x, y, w, h }: Rect): () => number {
  let seed = Math.round(x * 7 + y * 13 + w * 31 + h * 57) | 0;
  // mulberry32
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let n = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}
const oval = (g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry = rx) => {
  g.moveTo(x + rx, y);
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
};
/** Dots that lie about: `each` is the area for one of them, in units. */
const specks = (each: number, most: number, low: number, high: number, flat: number, colors: [string, number][], top = 0, foot = 1): Material["grain"] => (g, box, unit, tone) => {
  const roll = dice(box);
  const count = Math.min(most, Math.round((box.w * box.h * (foot - top)) / (each * unit * unit)));
  for (const [i, [color, alpha]] of colors.entries()) {
    g.beginPath();
    for (let n = i; n < count; n += colors.length) {
      const r = (low + (high - low) * roll() ** 2) * unit;
      oval(g, box.x + box.w * roll(), box.y + box.h * (top + (foot - top) * roll()), r, r * flat);
    }
    g.fillStyle = tone(color, alpha);
    g.fill();
  }
};
/** Stones or bricks in rows, each row moved by half a stone. */
const rows = (wide: number, high: number, joint: number, round: number, colors: string[]): Material["grain"] => (g, box, unit, tone) => {
  const roll = dice(box);
  // a low wall has small stones
  const k = Math.min(1, Math.max(0.35, box.h / unit / (high * 2.5))) * unit;
  const [w, h, gap] = [wide * k, high * k, joint * k];
  const stones: [number, Rect][] = [];
  for (let row = 0; row * h < box.h && row < 90; row++) for (let col = -1; col * w < box.w && col < 90; col++) {
    const x = box.x + col * w + (row % 2 ? w / 2 : 0);
    stones.push([Math.floor(roll() * colors.length), { x: x + gap / 2, y: box.y + row * h + gap / 2, w: w - gap, h: h - gap }]);
  }
  for (const [i, color] of colors.entries()) {
    g.beginPath();
    for (const [which, r] of stones) if (which === i && r.x + r.w > box.x && r.x < box.x + box.w) g.roundRect(r.x, r.y, r.w, r.h, round * k);
    g.fillStyle = tone(color);
    g.fill();
  }
  // each of them catches some light on its upper edge
  g.beginPath();
  for (const [, r] of stones) if (r.x + r.w > box.x && r.x < box.x + box.w) g.rect(r.x + round * k, r.y, r.w - 2 * round * k, Math.max(unit, 3 * k));
  g.fillStyle = tone("#FFFFFF", 0.16);
  g.fill();
};
/** Two slanted bands of light. */
const glare = (alpha: number): Material["grain"] => (g, { x, y, w, h }, _unit, tone) => {
  g.beginPath();
  const [long, thin] = [Math.max(w, h), Math.min(w, h)];
  const lean = Math.min(thin, long * 0.45);
  for (const [from, wide] of [[0.16, 0.13], [0.34, 0.05]]) {
    const [a, b] = [from * long, (from + wide) * long];
    if (w >= h) for (const [i, [px, py]] of [[x + a + lean, y], [x + b + lean, y], [x + b, y + h], [x + a, y + h]].entries()) i ? g.lineTo(px, py) : g.moveTo(px, py);
    else for (const [i, [px, py]] of [[x, y + a + lean], [x, y + b + lean], [x + w, y + b], [x + w, y + a]].entries()) i ? g.lineTo(px, py) : g.moveTo(px, py);
    g.closePath();
  }
  g.fillStyle = tone("#FFFFFF", alpha);
  g.fill();
};
const rod = (dark: string, middle: string, light: string, deep: string): Pick<Material, "lit" | "shades" | "plain"> => ({ lit: "rod", plain: middle, shades: [[0, dark], [0.24, light], [0.48, middle], [0.82, dark], [1, deep]] });

export const MATERIALS: Record<string, Material> = {
  glass: { lit: "slant", plain: "#A9D8EA", shades: [[0, "#EAF8FD", 0.74], [0.5, "#BCE1EF", 0.6], [1, "#8FC6DC", 0.76]], grain: glare(0.42) },
  screen: { lit: "slant", plain: "#1A2340", shades: [[0, "#2B3658"], [1, "#0D1325"]], grain: glare(0.045) },
  metal: rod("#76838F", "#AAB6C0", "#EDF2F6", "#56626D"),
  brass: rod("#9C7425", "#DDB04A", "#FFEDB3", "#73541A"),
  copper: rod("#96502F", "#CF7F52", "#FFD3B5", "#6B361D"),
  wood: {
    lit: "above", plain: "#A9744A", shades: [[0, "#BE8959"], [1, "#9A683F"]],
    grain: (g, box, unit, tone) => {
      const roll = dice(box);
      const lying = box.w >= box.h;
      const [long, wide] = lying ? [box.w, box.h] : [box.h, box.w];
      const at = (along: number, across: number): [number, number] => (lying ? [box.x + along, box.y + across] : [box.x + across, box.y + along]);
      const count = Math.max(2, Math.min(26, Math.round(wide / (21 * unit))));
      for (const [color, alpha, thick, every] of [["#6E4526", 0.34, 2.4, 1], ["#E3B98B", 0.3, 2, 2]] as const) {
        g.beginPath();
        for (let i = 0; i < count; i += every) {
          const across = ((i + 0.2 + roll() * 0.6) / count) * wide;
          const [a, b] = [(roll() - 0.5) * 9 * unit, (roll() - 0.5) * 9 * unit];
          const from = roll() < 0.4 ? roll() * long * 0.5 : 0;
          g.moveTo(...at(from, across));
          g.bezierCurveTo(...at(from + (long - from) * 0.33, across + a), ...at(from + (long - from) * 0.66, across + b), ...at(long, across + a));
        }
        g.strokeStyle = tone(color, alpha);
        g.lineWidth = thick * unit;
        g.stroke();
      }
    },
  },
  brick: { lit: "above", plain: "#B0523B", shades: [[0, "#DCCBB8"], [1, "#C9B6A2"]], grain: rows(82, 32, 6, 2, ["#B4553E", "#A64A34", "#C16348"]) },
  stone: { lit: "above", plain: "#ADA596", shades: [[0, "#948B7B"], [1, "#7D7567"]], grain: rows(118, 60, 6, 7, ["#B9B1A1", "#ACA392", "#C5BDAE"]) },
  asphalt: { lit: "above", plain: "#4D5258", shades: [[0, "#5A5F66"], [1, "#43474D"]], grain: specks(900, 700, 0.8, 2.2, 1, [["#7C828A", 0.5], ["#2E3136", 0.5]]) },
  paper: { lit: "slant", plain: "#F7F1E3", shades: [[0, "#FFFDF7"], [1, "#ECE4D2"]] },
  cloud: { lit: "above", plain: "#F2F6FA", shades: [[0, "#FFFFFF"], [0.55, "#F4F8FB"], [1, "#C9D7E4"]] },
  water: {
    lit: "above", plain: "#2F86B8", shades: [[0, "#4FAAD6", 0.86], [1, "#1C5A86", 0.92]], surface: [6, "#DDF3FB", 0.8],
    grain: (g, box, unit, tone) => {
      const roll = dice(box);
      g.beginPath();
      for (let i = 0; i < Math.min(14, Math.round((box.w * box.h) / (26000 * unit * unit))); i++) {
        const long = (26 + 70 * roll()) * unit;
        const [x, y] = [box.x + roll() * box.w, box.y + (0.12 + 0.6 * roll()) * box.h];
        g.moveTo(x - long / 2, y);
        g.lineTo(x + long / 2, y);
      }
      [g.strokeStyle, g.lineWidth, g.lineCap] = [tone("#CDEBF7", 0.3), 3.4 * unit, "round"];
      g.stroke();
    },
  },
  ice: { lit: "slant", plain: "#CFE8F3", shades: [[0, "#F6FCFF"], [1, "#ACD6EA"]], grain: glare(0.6) },
  sky: { lit: "above", plain: "#9CCCE8", shades: [[0, "#6FB3E0"], [0.7, "#CFE7F4"], [1, "#F6ECDA"]] },
  dusk: { lit: "above", plain: "#B0647A", shades: [[0, "#352C60"], [0.45, "#8C4D7E"], [0.76, "#E2835F"], [1, "#F9C67F"]] },
  night: { lit: "above", plain: "#1A2550", shades: [[0, "#0A1029"], [1, "#30477C"]], grain: specks(8500, 130, 0.9, 2.9, 1, [["#FFFFFF", 0.85], ["#FFE9B8", 0.6]], 0, 0.8) },
  grass: {
    lit: "above", plain: "#66A04E", shades: [[0, "#83BA60"], [1, "#4A7F3E"]],
    grain: (g, box, unit, tone) => {
      const roll = dice(box);
      const count = Math.min(420, Math.round((box.w * box.h) / (1500 * unit * unit)));
      for (const [color, alpha] of [["#A6D47F", 0.5], ["#3C6E33", 0.4]] as const) {
        g.beginPath();
        for (let i = 0; i < count / 2; i++) {
          const [x, y, long] = [box.x + roll() * box.w, box.y + roll() * box.h, (7 + 12 * roll()) * unit];
          g.moveTo(x, y);
          g.lineTo(x + (roll() - 0.5) * long * 0.7, y - long);
        }
        [g.strokeStyle, g.lineWidth, g.lineCap] = [tone(color, alpha), 2.6 * unit, "round"];
        g.stroke();
      }
    },
  },
  soil: { lit: "above", plain: "#6B4A37", shades: [[0, "#7F5A44"], [1, "#4E3427"]], grain: specks(2600, 320, 2, 9, 0.66, [["#A37E62", 0.5], ["#3A2519", 0.5]]) },
  sand: { lit: "above", plain: "#E5C98F", shades: [[0, "#F3DEAF"], [1, "#D6B373"]], grain: specks(1100, 600, 1, 2.6, 1, [["#B8935A", 0.5], ["#FFF3D3", 0.7]]) },
  snow: { lit: "above", plain: "#F3F8FC", shades: [[0, "#FFFFFF"], [1, "#CBDDED"]], grain: specks(5200, 160, 1.2, 3, 1, [["#FFFFFF", 0.95], ["#A9C6DD", 0.5]]) },
};

/** "wood-dark" as its material and what is to be done to it; undefined for the name of a colour. */
export function materialOf(name: string): { material: Material; shade?: "light" | "dark" | "soft" } | undefined {
  const [, base, shade] = /^([a-z]+)(?:-(light|dark|soft))?$/i.exec(name.trim())! ?? [];
  const found = base && Object.hasOwn(MATERIALS, base.toLowerCase()) ? MATERIALS[base.toLowerCase()] : undefined;
  return found && { material: found, shade: shade as "light" | "dark" | "soft" | undefined };
}
