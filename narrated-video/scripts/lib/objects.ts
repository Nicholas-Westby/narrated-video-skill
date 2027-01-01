// Small pictures with room for a face. The same recipe works as a prop, on a card, or in a hand.
// Coordinates are in hundredths of the square. Each drawing returns the centre and width of the
// part where eyes and a mouth belong. A fourth value requests light lines on a dark surface.
import { brightness, mix, shapeOf, type Ctx } from "./canvas.ts";
import { blackHole, shadedBall } from "./spheres.ts";
import type { Swatches } from "./swatches.ts";
import { props } from "./props.ts";
import { myth } from "./myth.ts";
import { forms } from "./forms.ts";
import { machines } from "./machines.ts";

type Paint = string | CanvasGradient;
type Face = [x: number, y: number, w: number, light?: boolean];
export type SetOfPictures = Record<string, (tools: ReturnType<typeof brush>) => Face>;
const white = "#FFFFFF";
const shade = (base: string, amount = 0.35) => mix(base, "#181632", amount);
const shine = (base: string, amount = 0.5) => mix(base, white, amount);
const dark = (base: string) => brightness(base) < 0.18;
const tau = 2 * Math.PI;
const paths = new Map<string, Path2D>();

export function brush(g: Ctx, o: Record<string, string>, c: Swatches) {
  const face = !!o.face && o.face !== "none";
  const fine = o.detail !== "low";
  const primary = (own: string) => o.palette || o.color ? c.main : own;
  const secondary = (own: string) => o.palette || o.accent ? c.accent : own;
  const path = (d: string) => {
    if (!paths.has(d)) paths.set(d, shapeOf(d));
    return paths.get(d)!;
  };
  const fill = (color: Paint, d?: string) => {
    g.fillStyle = color;
    if (d) g.fill(path(d));
    else g.fill();
  };
  const p = (d: string, color: Paint) => fill(color, d);
  const line = (d: string, color: Paint, width = 3) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke(path(d));
  };
  const oval = (x: number, y: number, rx: number, ry: number, color: Paint, turn = 0) => {
    g.beginPath();
    g.ellipse(x, y, rx, ry, turn, 0, tau);
    fill(color);
  };
  const dot = (x: number, y: number, r: number, color: Paint) => oval(x, y, r, r, color);
  const box = (x: number, y: number, w: number, h: number, r: number, color: Paint) => {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    fill(color);
  };
  const stops = (gradient: CanvasGradient, colors: string[]) => {
    colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
    return gradient;
  };
  const gradient = (...colors: string[]) => stops(g.createLinearGradient(23, 12, 70, 94), colors);
  const volume = (base: string, x = 34, y = 33, r = 68) => stops(g.createRadialGradient(x, y, 0, x, y, r), [shine(base, 0.32), base, shade(base, 0.46)]);
  const at = (x: number, y: number, turn: number, draw: () => void) => {
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    draw();
    g.restore();
  };
  const spin = (x: number, y: number, count: number, draw: () => void) => {
    for (let i = 0; i < count; i++) at(x, y, i * tau / count, draw);
  };
  const both = (draw: () => void) => {
    draw();
    g.save();
    g.translate(100, 0);
    g.scale(-1, 1);
    draw();
    g.restore();
  };
  const clip = (d: string, draw: () => void) => {
    g.save();
    g.clip(path(d));
    draw();
    g.restore();
  };
  const sparkle = (x: number, y: number, r: number, color = white) => at(x, y, 0, () => {
    g.scale(r, r);
    p("M0 -1Q0 0 0.86 0Q0 0 0 1Q0 0 -0.86 0Q0 0 0 -1Z", color);
  });
  const green = secondary("#4DB877");
  const leaf = (x: number, y: number, turn: number, size = 1) => at(x, y, turn, () => {
    g.scale(size, size);
    const upper = "M0 0Q-3 -19 24 -13Q20 7 0 0", lower = "M0 0Q10 -8 24 -13Q20 7 0 0";
    if (o.style === "realistic") {
      p(upper, stops(g.createLinearGradient(0, 0, 15, -17), [shade(green, 0.72), green, shade(green)]));
      p(lower, stops(g.createLinearGradient(6, -7, 13, 0), [shade(green, 0.73), shade(green, 0.4), shade(green, 0.8)]));
      line("M0 0Q10 -8 24 -13", shine(green, 0.26), 0.22);
      line("M2 -2Q1 -6 4 -10M5 -3Q4 -9 8 -12M9 -6Q8 -12 13 -14M14 -9Q14 -12 18 -13M6 -4Q8 -2 14 -3M10 -6Q13 -5 17 -6M14 -8Q17 -8 20 -10", "#DFF5B94D", 0.21);
    } else {
      p(upper, green);
      p(lower, shade(green, 0.28));
    }
  });
  const ball = (kind: "moon" | "orange" | "planet" | "sphere", base: string, x: number, y: number, r: number) => {
    if (o.style === "realistic") shadedBall(g, kind, base, x, y, r);
    else dot(x, y, r, volume(base, x - r * 0.39, y - r * 0.5, r * 1.54));
  };
  return { g, ...c, face, fine, held: o.held, realistic: o.style === "realistic", primary, secondary, p, line, oval, dot, box, stops, gradient, volume, at, spin, both, clip, sparkle, green, leaf, ball };
}

const fruit: SetOfPictures = {
  apple({ primary, p, line, leaf, volume, dot, fine }) {
    const a = primary("#FA4053");
    line("M49 34Q47 15 36 9", "#744235", 5);
    leaf(49, 23, 0.05, 1.2);
    p("M50 29C17 10 0 43 19 78C28 99 41 91 50 91C62 91 75 100 85 71C100 31 75 13 50 29", volume(a));
    line("M25 49Q26 37 36 36", "#FFFFFFA9", 5);
    if (fine) dot(25, 57, 1.9, "#FFFFFF80");
    return [51, 60, 41, dark(a)];
  },
  pear({ primary, p, line, leaf, volume, oval }) {
    const a = primary("#B3D339");
    line("M49 30Q48 12 61 7", "#72452B", 4.5);
    leaf(49, 23, -2.27);
    p("M49 20C31 20 36 38 22 51C-10 106 108 110 79 53C60 35 70 20 49 20", volume(a, 34, 49));
    oval(28, 62, 3, 7, "#FFFFFF9B", 0.4);
    return [51, 65, 39, dark(a)];
  },
  orange({ primary, ball, leaf, oval, realistic, fine, dot }) {
    const a = primary("#FF930F");
    ball("orange", a, 50, 55, 39);
    oval(46, 19, 6, 1.9, shade(a), -0.18);
    leaf(45, 20, 0.2, 1.27);
    if (!realistic) {
      oval(28, 35, 4, 9, "#FFFFFF7F", 0.77);
      if (fine) for (const [x, y] of [[65, 78], [72, 74], [70, 82]]) dot(x, y, 1.6, shade(a));
    }
    return [50, 57, 45, dark(a)];
  },
  lemon({ primary, p, line, leaf, volume }) {
    const a = primary("#FFD433");
    leaf(48, 31, -2.28, 1.3);
    p("M17 65C9 44 38 16 71 24C81 28 85 17 91 25C96 31 87 36 88 42C90 74 55 92 29 82C17 78 13 91 7 81C4 75 17 72 17 65", volume(a));
    line("M28 54Q30 42 47 36", "#FFFFFFAC", 5);
    return [52, 57, 44, dark(a)];
  },
  cherry({ primary, p, line, leaf, volume, dot }) {
    const a = primary("#DE185A");
    line("M31 62Q53 43 56 9Q65 25 68 57", "#714738", 4);
    leaf(55, 16, 0.49, 1.28);
    p("M57 12L47 16L51 9Z", "#714738");
    for (const [x, y] of [[69, 66], [30, 70]]) {
      dot(x, y, 22, volume(a, x - 10, y - 11, 35));
      dot(x - 10, y - 11, 4, "#FFFFFF9D");
    }
    return [30, 70, 29, dark(a)];
  },
  strawberry({ primary, green, p, volume, oval, face, fine }) {
    const a = primary("#FB3952");
    p("M50 22C-21 12 25 94 50 94C74 94 122 14 50 22", volume(a));
    p("M51 27Q37 5 18 17L36 26Q23 28 22 40L43 32L50 44L57 32L76 40Q75 30 64 26L82 15Q62 10 57 20L62 6L49 7Z", green);
    for (const [x, y] of [[24, 48], [31, 64], [76, 48], [69, 64], [44, 78], [56, 78], ...(!face && fine ? [[41, 48], [59, 48], [44, 63], [56, 63]] : [])]) oval(x, y, 1.8, 3, "#FFE7A1", (50 - x) / 65);
    return [50, 56, 35, dark(a)];
  },
  watermelon({ primary, green, p, oval, face, gradient }) {
    const a = primary("#FF4860");
    p("M4 31H96A46 55 0 0 1 4 31", green);
    p("M8 31H92A42 50 0 0 1 8 31", "#F0F6BD");
    p("M12 31H88A38 45 0 0 1 12 31", gradient(shine(a, 0.32), a, shade(a)));
    for (const x of [22, 36, 50, 64, 78]) if (!face || Math.abs(x - 50) > 15) oval(x, 42, 2, 3.5, "#462038", (50 - x) / 44);
    return [50, 49, 43, dark(a)];
  },
  banana({ primary, p, line, gradient, face }) {
    const a = primary("#FFD533");
    p(face ? "M8 65Q51 65 70 30Q74 18 66 10L78 6L85 26C105 69 55 109 8 73Z" : "M8 65Q54 76 70 30Q74 18 66 10L78 6L85 26C99 65 55 107 8 73Z", gradient(shine(a), a, shade(a, 0.22)));
    p("M8 71Q57 97 82 41Q69 98 8 73", shade(a, 0.27));
    line("M67 11L78 7M8 66L8 72", "#553039", 5);
    return [64, 62, 22, dark(a)];
  },
  pineapple({ primary, p, green, gradient, line, face, clip }) {
    const a = primary("#FFB42A");
    p("M43 39Q40 21 23 15Q41 14 45 24L50 4Q59 13 56 24Q65 12 78 12Q64 23 58 39Z", green);
    const d = "M50 31C13 29 8 96 50 95C91 95 86 29 50 31";
    p(d, gradient(shine(a), a, shade(a)));
    clip(d, () => line("M10 50L55 95M16 40L70 94M23 31L80 88M37 29L85 77M52 28L85 61M69 30L85 46M90 50L45 95M84 40L30 94M77 31L20 88M63 29L15 77M48 28L15 61M31 30L15 46", face ? "#54241C22" : "#54241C55", 2));
    return [50, 61, 37, dark(a)];
  },
  avocado({ primary, secondary, p, dot, volume, face }) {
    const a = primary("#ADC93B");
    p("M52 6C34 6 15 48 15 65C15 104 85 105 85 65C85 49 73 6 52 6Z", shade(a, 0.6));
    p("M52 11C38 11 20 50 20 65C20 98 80 98 80 65C80 50 69 11 52 11Z", volume(shine(a, 0.27)));
    dot(50, face ? 69 : 63, face ? 15 : 19, volume(secondary("#A3492B"), 43, 58, 27));
    return [50, 40, 25, dark(shine(a, 0.27))];
  },
};

const nature: SetOfPictures = {
  tree({ primary, secondary, line, dot, p, volume, face }) {
    const a = primary("#48AF68"), wood = secondary("#8A4C3C");
    p("M39 94Q46 87 45 45H55Q54 87 61 94Z", wood);
    line("M50 82L64 57M50 74L34 53", wood, 5);
    dot(31, 48, 24, volume(a, 22, 38, 34));
    dot(69, 48, 24, volume(a, 58, 42, 44));
    dot(50, 35, 30, volume(a, 40, 22, 51));
    if (!face) line("M42 53L36 46M64 36L69 31M26 37L30 33", "#FFFFFF55", 4);
    return [50, 39, 39, dark(a)];
  },
  pine({ primary, secondary, p, gradient, at }) {
    const a = primary("#168373");
    p("M44 72H56L58 95H42Z", secondary("#814938"));
    for (let i = 0; i < 3; i++) at(50, 79 - 17 * i, 0, () => {
      const w = 40 - i * 7;
      p(`M${-w} 0Q-14 -20 0 -42Q13 -20 ${w} 0Q0 9 ${-w} 0`, gradient(shine(a, 0.18), shade(a)));
    });
    return [50, 50, 31, dark(a)];
  },
  cactus({ primary, secondary, p, line, oval, spin, dot, volume }) {
    const a = primary("#3BB784");
    line("M16 42V56Q16 65 39 65M84 28V43Q84 54 62 54", shade(a, 0.15), 17);
    p("M33 93V31A17 17 0 0 1 67 31V93Q51 97 33 93", volume(a));
    line("M39 85V31M14 42V50", "#FFFFFF55", 2.6);
    line("M60 32V86M87 34V44", "#072F3C44", 2.6);
    spin(41, 17, 5, () => oval(0, -6, 4, 7, secondary("#FA587D")));
    dot(41, 17, 4, "#FFEEAA");
    return [50, 51, 25, dark(a)];
  },
  leaf({ primary, p, line, gradient, face }) {
    const a = primary("#49BA68");
    p("M17 80Q-3 15 88 9Q90 89 17 80", gradient(shine(a, 0.18), a, shade(a)));
    line("M9 91Q27 65 79 21", face ? "#17352424" : shade(a), 4);
    line("M9 91Q12.4 86 17 80.5", shade(a), 4);
    if (!face) line("M33 63L33 39M52 45L52 28M33 63L57 64M52 45L70 45", shade(a));
    return [51, 49, 39, dark(a)];
  },
  flower({ primary, secondary, line, leaf, spin, oval, dot, volume, green }) {
    const a = primary("#F94E82"), b = secondary("#FFD43E");
    line("M49 54Q45 69 51 93", green, 5);
    leaf(50, 87, -2.18);
    leaf(49, 84, -0.18, 1.14);
    spin(50, 39, 9, () => oval(0, -23, 10, 14, volume(a, -4, -32, 26)));
    dot(50, 39, 21, volume(b, 44, 32, 35));
    return [50, 39, 27, dark(b)];
  },
  mushroom({ primary, p, dot, volume, gradient, face }) {
    const a = primary("#F25238");
    p("M36 49C40 64 11 95 50 95C87 95 62 63 64 49Z", gradient("#B59074", "#FFEDD5", "#FFE6B5"));
    p("M7 49C21 -8 79 -8 93 49C96 65 3 65 7 49", volume(a, 38, 23, 55));
    dot(28, 39, 7, "#FFF3DB");
    dot(51, 23, 9, "#FFF3DB");
    dot(74, 41, 6, "#FFF3DB");
    if (!face) dot(48, 48, 4, "#FFF3DB");
    return [50, 75, 26];
  },
  mountain({ primary, p, gradient }) {
    const a = primary("#678FB9");
    p("M4 84L31 31L62 84Z", shade(a));
    p("M18 84L58 10L96 84Z", gradient(shine(a), a, shade(a)));
    p("M58 10L96 84H62Z", "#1A245433");
    p("M38 47L58 10L77 47L62 40L55 52L51 39Z", "#F3FCFF");
    return [56, 66, 33, dark(a)];
  },
  cloud({ primary, p, gradient }) {
    const a = primary("#ABDBFA");
    p("M26 79C-7 79 1 35 24 38C30 9 69 9 74 43C101 39 103 79 75 79Z", gradient(shine(a, 0.8), a, shade(a, 0.13)));
    return [50, 54, 47, dark(a)];
  },
  rainbow({ primary, secondary, p, dot, box }) {
    for (const [i, color] of [primary("#EE4965"), "#FF9F3A", "#FDE16D", "#63CE96", secondary("#4984F3"), "#8566E8"].entries()) {
      const r = 43 - i * 4.8;
      p(`M${50 - r} 66a${r} ${r} 0 0 1 ${2 * r} 0h-5a${r - 5} ${r - 5} 0 0 0 ${10 - 2 * r} 0Z`, color);
    }
    for (const x of [21, 79]) {
      dot(x, 64, 13, "#DAECFD");
      box(x - 18, 61, 36, 18, 9, "#DAECFD");
    }
    return [21, 67, 20];
  },
  lightning({ primary, p, gradient }) {
    const a = primary("#FFD447");
    p("M45 5H80L60 37H86L30 96L39 59H13Z", gradient(shine(a), a, shade(a, 0.24)));
    p("M45 5H80L51 12L13 59Z", "#FFFFFF66");
    return [49, 47, 28, dark(a)];
  },
  wave({ primary, p, line, gradient }) {
    const a = primary("#138ECB");
    p("M4 73C38 70 23 -10 90 25C61 14 46 68 96 73C86 96 16 96 4 73", gradient(shine(a, 0.5), a, shade(a)));
    p("M23 58Q43 -11 91 26Q84 21 75 32Q69 25 61 38Q49 31 39 47Q31 38 23 58", "#C9F9FF");
    line("M23 78Q14 81 9 75M66 79Q83 85 94 74", "#FFFFFF88");
    return [43, 64, 28, dark(a)];
  },
  drop({ primary, p, line, volume }) {
    const a = primary("#33B7F5");
    p("M50 4C44 19 16 38 16 61A34 33 0 0 0 84 61C84 37 58 20 50 4", volume(a, 34, 41));
    line("M27 59Q26 50 35 40", "#FFFFFF99", 5);
    return [51, 61, 39, dark(a)];
  },
  flame({ primary, secondary, p, gradient, face }) {
    const a = primary("#FF542F"), b = secondary("#FFCB3C");
    p("M49 96Q7 90 20 37L32 51Q52 34 39 4Q66 13 68 44L79 30Q101 85 49 96", gradient(shade(a), a, b));
    if (!face) p("M48 94Q16 83 53 48Q48 61 67 70Q72 88 48 94", "#FFEE91");
    return [52, 68, 39, dark(a)];
  },
};

const space: SetOfPictures = {
  sun({ primary, dot, spin, box, volume }) {
    const a = primary("#FFB42E");
    spin(50, 50, 12, () => box(-3, -47, 6, 13, 3, a));
    dot(50, 50, 30, volume(a, 40, 37, 50));
    return [50, 50, 42, dark(a)];
  },
  star({ primary, p, line, volume }) {
    const a = primary("#FFCA36");
    p("M45 10Q50 0 55 10L66 33L90 36Q101 38 93 46L75 64L79 87Q81 98 70 93L50 82L28 93Q18 97 20 86L24 64L6 46Q-1 38 10 36L34 33Z", volume(a));
    line("M41 35L49 18", "#FFFFFF87", 4);
    return [50, 54, 43, dark(a)];
  },
  moon({ primary, ball, dot, realistic, fine, face }) {
    const a = primary("#C5CBDA");
    ball("moon", a, 50, 50, 42);
    if (!realistic) for (const [x, y, r] of [[26, 34, 8], [38, 24, 4], [73, 70, 7], [60, 78, 3], ...(!face && fine ? [[47, 61, 9], [71, 34, 5], [30, 69, 3]] : [])]) {
      dot(x, y + 1.5, r, "#F7FFFF66");
      dot(x, y, r, shade(a, 0.24));
    }
    return [50, 51, 47, dark(a)];
  },
  crescent({ primary, p, sparkle, volume }) {
    const a = primary("#FFCA65");
    p("M66 8C35 24 39 81 93 70C62 118 0 84 9 41Q17 3 66 8", volume(a));
    sparkle(69, 37, 17, a);
    sparkle(87, 18, 7, a);
    return [28, 50, 24, dark(a)];
  },
  earth({ primary, secondary, dot, p, line, volume, fine, face }) {
    const a = primary("#1497E5"), b = secondary("#77D379");
    dot(50, 50, 42, volume(a));
    p("M16 26Q26 11 51 9L49 14L34 19L36 24L26 26L28 31L38 29L40 35L32 36L33 42L41 45L60 44L66 54L58 55L59 66L49 79L42 77L39 61L31 53L23 52L18 43L23 36Z", volume(b));
    p("M48 18L58 10Q81 13 90 39L79 41L77 51L67 39L58 40L57 34L46 29L40 30L45 21L53 25Z", b);
    p("M68 67L77 58L87 62Q82 74 74 77L74 73L67 74Z", shade(b, 0.2));
    if (fine && !face) line("M17 41L29 43M48 57L61 55M56 24L75 27", "#FFFFFF98", 2.6);
    return [50, 50, 51, dark(a)];
  },
  planet({ primary, secondary, p, ball, line, realistic, at, g, stops }) {
    const a = primary("#EB996A"), b = secondary("#FFC64F");
    at(50, 50, -0.38, () => {
      // Narrow rings seen nearly edge on. The planet hides the middle of the far side.
      const rings = (far: boolean) => {
        g.save();
        g.scale(1, far ? -0.32 : 0.32);
        g.lineCap = "butt";
        for (let i = 0; i < 38; i++) {
          const r = 36 + i / 3;
          if (i === 26 || i === 27 || i === 34) continue;
          const lit = shine(b, 0.51 + 0.17 * Math.sin(i * 12) + 0.13 * Math.sin(i * 3));
          g.globalAlpha = i < 6 ? (i + 1) / 10 : i > 28 ? 0.69 : 0.94;
          g.strokeStyle = stops(g.createLinearGradient(-42, 0, 42, 0), [shade(lit, 0.27), lit, shade(lit, far ? 0.84 : 0.47)]);
          g.lineWidth = 0.6;
          g.beginPath();
          g.arc(0, 0, r, 0, Math.PI);
          g.stroke();
        }
        g.restore();
      };
      if (realistic) rings(true);
      else p("M-49 0C-48 -19 48 -19 49 0H43C42 -11 -42 -11 -43 0Z", shade(b, 0.44));
      ball("planet", a, 0, 0, 32);
      if (realistic) rings(false);
      else {
        g.save();
        g.beginPath();
        g.arc(0, 0, 32, 0, tau);
        g.clip();
        line("M-35 -23Q0 -14 35 -23M-35 17Q0 25 35 19", "#FFF3CD77", 5);
        line("M-35 -16Q0 -7 35 -16", "#642E3940", 2);
        g.restore();
        p("M-49 0C-48 24 48 24 49 0H43C42 14 -42 14 -43 0Z", b);
        line("M-49 3C-38 24 38 24 49 3", shine(b, 0.7), 1);
      }
    });
    return [49, 46, 33, dark(a)];
  },
  comet({ primary, secondary, p, dot, volume, gradient, sparkle }) {
    const a = primary("#624FCD"), b = secondary("#20CFE8");
    p("M10 47L91 6L73 29L96 19L48 89Z", gradient(b, a));
    p("M16 46L69 21L60 33L91 6L20 57Z", shine(b));
    dot(34, 66, 28, volume(a, 21, 50, 44));
    sparkle(73, 73, 9, b);
    sparkle(32, 18, 6, b);
    return [34, 66, 36, dark(a)];
  },
  "black-hole"({ g, primary, secondary, dot, p, line, gradient, at, sparkle, realistic }) {
    const a = primary("#FF7040"), b = secondary("#FFD977");
    if (realistic) {
      blackHole(g, a, b);
      return [49, 47, 29, true];
    }
    at(50, 50, -0.24, () => {
      dot(0, 0, 33, shade(a, 0.52));
      dot(0, 0, 31, a);
      dot(0, 0, 29, b);
      dot(0, 0, 27, "#0B0719");
      p("M-49 4C-43 -12 -33 -7 -25 -20Q0 -52 25 -20C34 -7 44 -13 49 4Q33 -2 25 -15C11 -38 -15 -38 -26 -14Q-33 -2 -49 4", shine(b, 0.72));
      p("M-49 4C-40 11 34 15 49 4C39 22 -37 24 -49 4", gradient(b, a));
      line("M-44 8C-21 15 28 15 45 7", "#FFF2C5", 1.7);
      line("M-35 15C-12 25 25 21 38 13", b, 1.5);
    });
    sparkle(14, 30, 6, b);
    sparkle(88, 68, 8, a);
    return [49, 45, 30, true];
  },
  galaxy({ primary, secondary, p, dot, spin, sparkle, volume, at }) {
    const a = primary("#725FE5"), b = secondary("#E274C5");
    at(50, 50, -0.42, () => {
      spin(0, 0, 2, () => {
        p("M-3 -9C40 -40 71 1 25 16Q50 3 34 -6Q12 -17 3 11Z", b);
        p("M-14 -5C13 -43 58 -31 42 -9Q28 -31 7 5Z", a);
      });
      dot(0, 0, 19, volume(shine(a, 0.45), -7, -6, 34));
    });
    sparkle(73, 78, 7, b);
    sparkle(23, 23, 8, a);
    return [50, 50, 26];
  },
};

// Animals keep their own markings and features when no expression has been requested.
const animals: SetOfPictures = {
  fox({ primary, p, both, dot, line, volume, face }) {
    const a = primary("#F67E39");
    both(() => {
      p("M14 43L9 9Q32 11 41 26Z", a);
      p("M17 35L15 16L34 29Z", shade(a, 0.68));
    });
    p("M5 59Q50 -19 95 59L88 58L94 69Q50 112 6 69L12 58", volume(a));
    both(() => {
      p("M5 59Q22 49 50 74V90Q30 91 6 69L12 58", "#FFF4DA");
      if (!face) line("M24 51Q29 44 35 50", "#351932", 4);
    });
    if (!face) dot(50, 73, 5, "#351932");
    return [50, 55, 47, dark(a)];
  },
  cat({ primary, p, both, line, dot, volume, face }) {
    const a = primary("#FFA442");
    p("M13 43Q10 18 16 9Q32 13 40 26Q50 24 60 26Q68 13 84 9Q90 18 87 43C122 107 -22 107 13 43", volume(a));
    both(() => {
      p("M19 36L19 17L34 29Z", "#FF8F87");
      line("M6 58L19 62M6 70L19 67", "#442639", 2.6);
      line("M37 29L39 36", shade(a), 4);
      if (!face) {
        dot(32, 54, 4.5, "#351932");
        line("M50 67Q47 75 39 70", "#351932");
      }
    });
    if (!face) p("M44 62H56L50 68Z", "#351932");
    return [50, 57, 50, dark(a)];
  },
  dog({ primary, p, both, oval, dot, volume, face }) {
    const a = primary("#E6AC65");
    oval(50, 53, 38, 37, volume(a));
    both(() => {
      p("M36 20Q6 5 5 55Q11 68 23 58Q29 38 36 20", shade(a, 0.55));
      if (!face) dot(34, 49, 4.5, "#351932");
    });
    if (!face) {
      oval(50, 68, 21, 14, "#FFE5C9");
      oval(50, 76, 6, 9, "#FE6976");
      oval(50, 61, 9, 6, "#351932");
    }
    return [50, 56, 45, dark(a)];
  },
  bunny({ primary, oval, both, dot, volume, face }) {
    const a = primary("#ECC6D9");
    both(() => {
      oval(34, 33, 11, 30, a, -0.2);
      oval(34, 32, 6, 23, shade(a, 0.25), -0.2);
    });
    oval(50, 65, 36, 29, volume(a, 34, 52, 55));
    if (!face) {
      both(() => dot(35, 62, 4, "#371D37"));
      oval(50, 72, 4, 3, "#C3516D");
    }
    return [50, 65, 45, dark(a)];
  },
  bear({ primary, oval, both, dot, volume, face }) {
    const a = primary("#BC7544");
    both(() => {
      dot(22, 27, 15, a);
      dot(22, 27, 9, shade(a, 0.48));
    });
    oval(50, 55, 41, 37, volume(a));
    if (!face) {
      both(() => dot(35, 51, 4, "#271936"));
      oval(50, 69, 18, 13, "#FFE0C2");
      oval(50, 63, 7, 5, "#271936");
    }
    return [50, 56, 50, dark(a)];
  },
  owl({ primary, secondary, p, both, oval, dot, volume, face }) {
    const a = primary("#9559C4");
    both(() => p("M16 47L9 12L38 25Z", a));
    oval(50, 56, 39, 37, volume(a));
    both(() => {
      dot(34, 46, 19, "#FFEDC7");
      if (!face) {
        dot(34, 46, 11, "#222242");
        dot(37, 42, 4, white);
      }
    });
    if (!face) p("M42 60L50 56L58 60L50 70Z", secondary("#FFA833"));
    for (const x of [36, 50, 64]) oval(x, 78, 4, 5, "#FFFFFF70");
    return [50, 49, 54];
  },
  octopus({ primary, oval, line, at, dot, volume, face }) {
    const a = primary("#CA59DB");
    for (const j of [3.5, 2.5, 1.5, 0.5]) for (const sign of [-1, 1]) at(50, 50, -sign * j * 0.39, () => {
      const b = j > 2 ? shade(a) : a;
      line("M0 0V30Q0 41 8 38", b, 9.5);
      dot(8, 38, 2, shine(a, 0.6));
    });
    oval(50, 40, 34, 35, volume(a));
    if (!face) {
      for (const x of [35, 65]) dot(x, 44, 4, "#24213A");
      oval(50, 54, 5, 4, shade(a));
    }
    return [50, 41, 47, dark(a)];
  },
  whale({ primary, p, dot, line, volume, face }) {
    const a = primary("#3881D3");
    p("M74 54Q81 44 74 33Q81 32 86 38Q90 32 97 31Q98 44 86 51Q83 74 60 83C43 93 3 91 4 61Q6 29 35 29Q55 27 74 54", volume(a));
    p("M5 68Q33 89 78 68C59 96 9 96 5 68", "#CAFAEF");
    p("M49 62Q58 77 74 69Q65 60 49 62", shade(a));
    line("M33 23Q31 11 21 13M33 23Q37 7 45 10", shine(a, 0.46), 4);
    if (!face) dot(26, 55, 4, "#24213A");
    return [32, 54, 36, dark(a)];
  },
  fish({ primary, secondary, p, oval, dot, volume, face }) {
    const a = primary("#FE9254"), b = secondary("#EE5060");
    p("M66 50Q81 32 95 31Q88 50 95 69Q81 68 66 50M18 39Q27 14 41 13Q67 19 59 35M22 67Q38 90 55 80L56 66", b);
    oval(41, 50, 36, 27, volume(a));
    p("M54 37Q74 49 54 65Q56 44 54 37", b);
    if (!face) {
      dot(25, 46, 9, white);
      dot(23, 46, 5, "#24213A");
    }
    return [33, 49, 39, dark(a)];
  },
  bee({ primary, secondary, line, oval, dot, both, face, volume }) {
    const a = primary("#FFBB17"), b = secondary("#B7E4FF");
    both(() => {
      oval(23, 41, 15, 24, b, -0.57);
      line("M46 40L36 15", "#30253D");
      dot(36, 15, 4, "#30253D");
    });
    oval(50, 63, 32, 30, "#30253D");
    oval(50, 54, 32, 27, volume(a));
    if (!face) both(() => dot(37, 46, 4, "#30253D"));
    line("M27 78Q50 95 73 78", a, 5);
    return [50, 51, 42, dark(a)];
  },
};

const things: SetOfPictures = {
  rocket({ main, dark: ink, accent, p, both, dot, gradient, face }) {
    both(() => p("M35 48Q12 59 16 85L38 71Z", accent));
    p("M38 72Q40 91 50 97Q61 90 62 72", "#FF9645");
    p("M44 78L50 92L56 78Z", "#FFF5A7");
    p("M30 76Q21 22 50 4Q79 22 70 76Z", gradient(white, shine(main, 0.73), shine(main)));
    p("M33 24Q37 12 50 4Q63 12 67 24Z", main);
    p("M30 68H70V77H30Z", main);
    if (!face) {
      dot(50, 44, 13, main);
      dot(50, 44, 9, ink);
      dot(47, 41, 3, white);
    }
    return [50, 45, 33];
  },
  robot({ main, light, accent, dark: ink, box, line, dot, face, gradient }) {
    line("M50 31V13", main, 5);
    dot(50, 13, 7, accent);
    box(4, 43, 92, 24, 7, shade(main));
    box(12, 24, 76, 63, 16, gradient(shine(main), main, shade(main)));
    box(19, 34, 62, 41, 12, ink);
    if (!face) for (const x of [35, 65]) box(x - 4, 44, 8, 19, 4, light);
    return [50, 55, 46, true];
  },
  cup({ main, p, line, oval, gradient }) {
    line("M62 40C103 20 103 70 62 66", shade(main), 8);
    p("M9 35H74Q74 88 54 89H31Q10 85 9 35", gradient(shine(main), main, shade(main)));
    oval(41.5, 35, 32.5, 8, shine(main));
    oval(41.5, 36, 27.5, 5, "#6D3421");
    line("M32 25C22 16 39 14 31 6M49 23C39 17 57 15 49 7", shine(main, 0.42), 3.4);
    return [42, 62, 39, dark(main)];
  },
  book({ main, light, accent, p, line, box, face }) {
    box(16, 10, 68, 82, 9, shade(main));
    box(20, 72, 63, 16, 7, light);
    p("M17 78V17Q17 8 27 8H84V73H27Q17 72 17 78", main);
    line("M26 14V66", "#FFFFFF77");
    p("M62 73H75V96L68 89L62 96Z", accent);
    if (!face) line("M40 30H70M40 39H58", light, 4);
    return [55, 41, 38, dark(main)];
  },
  wand({ main, accent, light, line, p, sparkle }) {
    line("M14 89L66 35", shade(main), 10);
    line("M14 87L65 35", main, 5);
    line("M25 78L30 73", accent, 10);
    p("M65 4L74 21L94 25L79 39L82 58L65 49L47 58L50 39L36 25L56 21Z", accent);
    sparkle(25, 35, 10, main);
    sparkle(65, 74, 8, light);
    return [65, 32, 26, dark(accent)];
  },
  key({ accent, main, p, dot, face, gradient }) {
    p("M9 78L53 34L67 47L49 65L43 60L37 66L42 71L35 78L30 74L24 80L29 85L22 92H9Z", gradient(shine(main), accent, shade(accent)));
    dot(66, 34, 27, accent);
    if (!face) dot(75, 25, 8, shade(accent, 0.63));
    return [66, 35, 36, dark(accent)];
  },
  pencil({ main, accent, p, line, face }) {
    p("M9 91L16 61L69 8Q74 2 85 13Q98 26 91 31L39 84Z", "#F0CCA3");
    p("M16 61L70 7L93 30L39 84Z", accent);
    p("M9 91L13 75L25 87Z", shade(main));
    p("M61 16L70 7Q76 1 87 12Q99 24 93 30L85 38Z", main);
    if (!face) line("M30 72L70 32", shade(accent), 5);
    return [52, 48, 22, dark(accent)];
  },
  clock({ main, accent, light, dot, spin, box, line, face }) {
    dot(50, 50, 44, shade(main));
    dot(50, 49, 42, main);
    dot(50, 49, 36, light);
    spin(50, 49, 12, () => box(-1.3, -33, 2.6, 6, 1, main));
    if (!face) {
      line("M50 27V49L65 57", shade(main), 5);
      dot(50, 49, 4, accent);
    }
    return [50, 49, 43];
  },
  bottle({ main, accent, light, box, p, gradient }) {
    p("M36 18H64Q60 34 71 39Q77 43 77 51V85Q77 93 68 93H32Q23 93 23 85V51Q23 43 29 39Q40 34 36 18", gradient(shine(main), main, shade(main)));
    box(33, 6, 34, 13, 4, accent);
    box(23, 45, 54, 35, 3, light);
    return [50, 62, 37];
  },
  gift({ main, accent, line, box, face }) {
    line("M50 31C12 31 24 -13 50 31C76 -13 88 31 50 31", accent, 7);
    box(14, 32, 72, 60, 5, main);
    box(14, 38, 72, 15, 1, shade(main));
    box(8, 29, 84, 18, 4, shine(main, 0.24));
    box(43, 29, 14, face ? 18 : 63, 1, accent);
    return [50, 71, 42, dark(main)];
  },
};

// Diagram glyphs share a palette and a heavier weight than line icons, so they still read in a row.
const glyphs: SetOfPictures = {
  database({ g, main, light, accent, p, oval, dot, stops, face }) {
    const ramp = stops(g.createLinearGradient(12, 0, 88, 0), [shade(main, 0.18), shine(main, 0.19), main, shade(main, 0.38)]);
    for (const y of [61, 40, 19]) {
      p(`M12 ${y}H88v17c0 17 -76 17 -76 0Z`, ramp);
      oval(50, y, 38, 14, shade(main, 0.5));
      if (!face) dot(24, y + 19, 2.5, y === 61 ? accent : light);
    }
    oval(50, 18, 38, 12, shine(main, 0.48));
    if (face) oval(50, 55, 25, 21, main);
    return [50, 55, 43, dark(main)];
  },
  server({ main, dark: ink, accent, light, box, dot, face }) {
    box(17, 17, 66, 68, 8, ink);
    for (const y of [9, 38, 67]) {
      box(10, y, 80, 25, 6, main);
      dot(23, y + 12, 4, accent);
      if (!face || y !== 38) box(39, y + 10, 40, 4, 2, light);
    }
    return [55, 50, 29, dark(main)];
  },
  chip({ main, dark: ink, accent, light, spin, box, line, face }) {
    spin(50, 50, 4, () => {
      for (const x of [-21, -7, 7, 21]) box(x - 3, -45, 6, 14, 2, main);
    });
    box(17, 17, 66, 66, 8, ink);
    box(23, 23, 54, 54, 6, main);
    if (!face) {
      box(36, 36, 28, 28, 4, accent);
      line("M30 42V31H42", light);
    }
    return [50, 50, 42, dark(main)];
  },
  folder({ main, accent, p, box, gradient }) {
    p("M8 74V22Q8 15 15 15H39L50 25H82Q90 25 90 32V74Z", shade(main, 0.39));
    box(16, 31, 66, 29, 3, accent);
    p("M8 39H91Q96 39 95 44L89 79Q88 85 82 85H15Q9 85 8 79L4 44Q3 39 8 39", gradient(shine(main, 0.45), main));
    return [50, 61, 48, dark(main)];
  },
  file({ main, light, p, line, face }) {
    p("M18 7H60L82 29V93H18Z", main);
    p("M60 7L82 29H60Z", shine(main, 0.55));
    if (!face) line("M32 43H68M32 56H68M32 69H53", light, 5);
    return [50, 56, 45, dark(main)];
  },
  lock({ main, dark: ink, accent, line, box, dot, face }) {
    line("M29 50V33C29 4 71 4 71 33V50", ink, 10);
    box(14, 39, 72, 53, 9, main);
    if (!face) {
      line("M50 60V77", accent, 8);
      dot(50, 60, 9, accent);
    }
    return [50, 65, 47, dark(main)];
  },
  shield({ main, accent, p, line, dot, gradient, face, held }) {
    p("M50 5Q65 17 89 18Q94 74 50 95Q6 74 11 18Q34 17 50 5", gradient(shine(main, 0.24), main, shade(main)));
    p("M50 5Q65 17 89 18Q94 74 50 95Z", "#13254B24");
    // a tick is for a computer, and arms are for an arm
    if (held) {
      line("M24 56L50 35 76 56", accent, 9);
      dot(50, 67, 7, accent);
    } else if (!face) line("M31 48L44 61L68 35", accent, 9);
    return [50, 48, 47, dark(main)];
  },
  envelope({ main, accent, p, box, line, face }) {
    box(7, 20, 86, 61, 8, main);
    if (face) line("M14 25L50 35L86 25", shine(main, 0.6), 4);
    else {
      p("M10 23L50 55L90 23Z", shine(main, 0.42));
      line("M10 24L50 56L90 24", accent, 5);
    }
    return [50, 56, 47, dark(main)];
  },
  laptop({ main, dark: ink, light, box, line, face }) {
    box(11, 15, 78, 60, 6, main);
    box(16, 20, 68, 48, 3, ink);
    box(4, 75, 92, 10, 5, shade(main));
    if (!face) line("M32 34L44 44L32 54M50 54H64", light, 4);
    return [50, 44, 48, true];
  },
  phone({ main, dark: ink, light, box, dot }) {
    box(23, 5, 54, 90, 10, ink);
    box(27, 10, 46, 72, 6, main);
    box(41, 9, 18, 5, 2.5, ink);
    dot(50, 88, 3, light);
    return [50, 46, 34, dark(main)];
  },
  browser({ main, light, accent, box, dot, line, face }) {
    box(6, 14, 88, 72, 8, main);
    box(11, 33, 78, 48, 4, light);
    for (const x of [17, 27, 37]) dot(x, 24, 3, accent);
    if (!face) line("M30 48L20 57L30 66M70 48L80 57L70 66M55 43L45 71", main, 5);
    return [50, 57, 49];
  },
  gear({ main, accent, spin, box, dot, face }) {
    spin(50, 50, 8, () => box(-8, -45, 16, 19, 3, main));
    dot(50, 50, 34, main);
    if (!face) {
      dot(50, 50, 20, shade(main));
      dot(50, 50, 13, accent);
    }
    return [50, 50, 44, dark(main)];
  },
  network({ main, accent, dark: ink, dot, line, spin }) {
    spin(50, 50, 6, () => {
      line("M0 -35V0", ink, 5);
      dot(0, -35, 10, accent);
    });
    dot(50, 50, 20, main);
    return [50, 50, 28, dark(main)];
  },
  battery({ main, accent, box, p, face }) {
    box(83, 40, 13, 20, 4, shade(main));
    box(5, 24, 83, 52, 9, shade(main));
    box(10, 29, 72, 42, 5, main);
    if (!face) p("M50 31L30 52H45L40 70L63 46H47Z", accent);
    return [46, 50, 43, dark(main)];
  },
  bulb({ main, accent, dot, box, line, face, volume }) {
    box(37, 61, 26, 31, 7, shade(main));
    dot(50, 39, 32, volume(accent));
    box(34, 57, 32, 16, 5, accent);
    if (!face) line("M45 65L39 41L50 48L61 41L55 65", shade(accent));
    line("M39 80H61M40 86H60", shine(main));
    return [50, 39, 41, dark(accent)];
  },
  search({ main, accent, dot, line }) {
    line("M59 59L88 88", shade(main), 14);
    dot(41, 41, 35, main);
    dot(41, 41, 27, shine(accent, 0.64));
    line("M22 39Q23 27 34 24", white, 4);
    return [42, 42, 35];
  },
  pin({ main, accent, dot, p, face }) {
    p("M50 95C44 89 14 64 14 41A36 36 0 0 1 86 41Q86 62 50 95", main);
    if (!face) dot(50, 41, 16, accent);
    return [50, 42, 44, dark(main)];
  },
  decision({ main, accent, p, line, dot, face }) {
    p("M50 4L96 50L50 96L4 50Z", main);
    if (!face) {
      line("M39 40C39 24 63 25 62 40Q62 46 50 52V56", accent, 6);
      dot(50, 67, 4, accent);
    }
    return [50, 50, 43, dark(main)];
  },
  process({ main, box }) {
    box(5, 20, 90, 60, 4, shade(main));
    box(9, 24, 82, 52, 2, main);
    return [50, 50, 52, dark(main)];
  },
  terminal({ main, box }) {
    box(4, 24, 92, 52, 26, shade(main));
    box(8, 28, 84, 44, 22, main);
    return [50, 50, 45, dark(main)];
  },
  queue({ main, accent, box, line, face }) {
    line("M8 26H92M8 74H92", shade(main), 5);
    for (const x of [9, 37, 65]) box(x, 34, 25, 32, 4, x === 65 && !face ? accent : main);
    return [49, 50, 20, dark(main)];
  },
  stack({ main, accent, p }) {
    for (const y of [61, 42, 23]) p(`M6 ${y + 6}l44 -22l44 22v5l-44 22l-44 -22Z`, y === 23 ? accent : y === 42 ? main : shade(main));
    return [50, 30, 30, dark(accent)];
  },
};

const solids: SetOfPictures = {
  cube({ main, p }) {
    p("M50 5L89 25L50 46L11 25Z", shine(main, 0.42));
    p("M11 25L50 46V95L11 74Z", main);
    p("M89 25L50 46V95L89 74Z", shade(main));
    return [31, 59, 29, dark(main)];
  },
  sphere({ main, ball }) {
    ball("sphere", main, 50, 50, 43);
    return [50, 50, 51, dark(main)];
  },
  cylinder({ main, p, oval, stops, g }) {
    p("M15 19H85V80C85 99 15 99 15 80Z", stops(g.createLinearGradient(15, 0, 85, 0), [main, shine(main, 0.3), main, shade(main)]));
    oval(50, 19, 35, 13, shine(main, 0.5));
    return [50, 58, 47, dark(main)];
  },
  prism({ main, p }) {
    p("M6 80L37 24L70 80Z", main);
    p("M37 24L64 12L95 68L70 80Z", shade(main));
    return [38, 61, 28, dark(main)];
  },
  pyramid({ main, p }) {
    p("M6 75L50 6L64 93Z", main);
    p("M50 6L94 68L64 93Z", shade(main));
    return [40, 61, 30, dark(main)];
  },
  gem({ main, p }) {
    p("M4 37L26 12H74L96 37L50 92Z", main);
    p("M4 37L26 12H74L96 37Z", shine(main, 0.29));
    p("M26 12L36 37L50 12L65 37L74 12Z", shine(main, 0.65));
    p("M4 37L36 37L50 92ZM96 37L65 37L50 92Z", shade(main));
    return [50, 46, 34, dark(main)];
  },
  heart({ primary, p, volume, line }) {
    const a = primary("#F0405C");
    p("M50 91C-30 41 17 -15 50 25C83 -15 130 41 50 91", volume(a));
    line("M18 37Q20 26 29 25", "#FFFFFF88", 5);
    return [50, 50, 46, dark(a)];
  },
};

// A few distinct drawing traditions. Preserve their characteristic colours until the author
// supplies a palette, then let the large shapes and the accents follow it independently.
const motifs: SetOfPictures = {
  "bauhaus-mobile"({ primary, secondary, p, dot, line, box }) {
    const red = primary("#E54127"), yellow = secondary("#F8B810"), ink = "#192829";
    line("M47 5V24M13 26L84 21M20 26V51M74 22V42M52 44L92 39M59 45V77M85 39V57", ink, 2.4);
    dot(47, 24, 4.3, ink);
    dot(20, 58, 16, red);
    box(77, 56, 16, 18, 0, "#245FC0");
    p("M40 75H78A19 19 0 0 1 40 75", yellow);
    p("M49 63L59 52L69 63Z", ink);
    return [20, 58, 22, dark(red)];
  },
  "op-cube"({ primary, secondary, p, at, g, face }) {
    const ink = primary("#171726"), paper = secondary("#FFF7D6");
    // Three copies of a stepped square, each projected onto a different plane.
    for (let side = 0; side < 3; side++) at(50, 50, side * tau / 3, () => {
      g.transform(0.866, -0.5, -0.866, -0.5, 0, 0);
      for (let i = 0; i < 10; i++) {
        const inset = i * 2.1, span = 45 - inset;
        p(`M${inset} ${inset}H${span}V${span}H${inset}Z`, (i + side) % 2 === 1 ? paper : ink);
        if (side === 2 && face && i === 1) break;
      }
    });
    return [30.5, 61, 28, dark(paper)];
  },
  "yin-yang"({ primary, secondary, dot, p, face }) {
    const ink = primary("#171D2B"), paper = secondary("#FFFFF5");
    dot(50, 50, 45, ink);
    dot(50, 50, 42, paper);
    p("M50 8A42 42 0 0 1 50 92A21 21 0 0 1 50 50A21 21 0 0 0 50 8", ink);
    dot(50, 29, 6.5, ink);
    if (!face) dot(50, 71, 6.5, paper);
    return [50, 71, 27, dark(ink)];
  },
  "deco-gem"({ primary, secondary, p, line, both, gradient, face }) {
    const jade = primary("#08756D"), gold = secondary("#E6B659"), ink = shade(jade, 0.84);
    const metal = gradient(shine(gold, 0.87), gold, shine(gold, 0.7), shade(gold));
    const d = "M50 4L66 16V28L94 16V46L80 52V63L66 69L50 95L34 69L20 63V52L6 46V16L34 28V16Z";
    p(d, ink);
    line(d, metal, 2.4);
    both(() => {
      line("M50 10L39 19V33L11 22V42L25 48V59L37 64L50 86M33 42L18 34M33 48L23 44M32 54V56L39 59", metal, 1.8);
      p("M45 19L50 16V35L45 31Z", metal);
    });
    const jewel = "M50 29L67 39V57L50 74L33 57V39Z";
    p(jewel, gradient(shine(jade, 0.65), jade, shade(jade, 0.3)));
    line(jewel, metal, 2.7);
    if (!face) {
      p("M33 39H67L50 29ZM33 57L45 49L50 74Z", "#FFFFFF5C");
      p("M50 74L54 39L67 57Z", shade(jade, 0.44));
    }
    return [50, 49, 25, dark(jade)];
  },
  knot({ primary, secondary, line, spin, dot, face }) {
    const thread = primary("#1F7867"), trim = secondary("#FCCD73");
    // Each strand crosses over one loop and under the next.
    const loop = "M-7 22Q34 -5 0 -40Q-34 -5 7 22";
    for (const [width, color] of [[12, shade(thread)], [8.5, thread], [2, trim]] as const) spin(50, 50, 3, () => line(loop, color, width));
    spin(50, 50, 3, () => {
      line("M-7 22Q4 14 10 6", shade(thread), 12);
      line("M-7 22Q4 14 10 6", thread, 8.5);
      line("M-7 22Q4 14 10 6", trim, 2);
    });
    if (face) dot(50, 50, 17, trim);
    return [50, 50, 25, dark(trim)];
  },
  eye({ primary, secondary, p, line, spin, dot, face, volume, both }) {
    const iris = primary("#2CA6A2"), lashes = secondary("#251A42");
    const d = "M5 51Q49 -7 95 51Q52 103 5 51";
    p(d, "#FFF6E5");
    dot(50, 50, 24, volume(iris));
    if (!face) {
      spin(50, 50, 24, () => line("M0 -15V-21", "#FFFFFF66", 1.5));
      dot(50, 50, 14, lashes);
      dot(44, 43, 4.5, white);
      dot(49, 48, 1.8, white);
    }
    line(d, lashes, 4);
    line("M50 19V7M50 83V93", lashes, 3.6);
    both(() => line("M12 32L5 24M29 23L23 12M12 69L6 75M29 78L24 87", lashes, 3.6));
    return [50, 51, 32, dark(iris)];
  },
  "rose-window"({ primary, secondary, p, line, spin, dot, face }) {
    const blue = primary("#2555BE"), rose = secondary("#C93D71"), lead = "#192338";
    dot(50, 50, 46, lead);
    spin(50, 50, 12, () => {
      p("M0 -15Q-13 -28 0 -43Q13 -28 0 -15", blue);
      line("M0 -19Q-8 -27 0 -36Q8 -27 0 -19", shine(blue, 0.72), 1.2);
      p("M0 -22L-3 -28L0 -34L3 -28Z", rose);
      dot(10, -38, 2.4, "#FFE57E");
    });
    dot(50, 50, 17, lead);
    dot(50, 50, 15, rose);
    if (!face) {
      spin(50, 50, 6, () => dot(0, 9, 3.7, "#FFE57E"));
      dot(50, 50, 4, "#FFF8E4");
    }
    return [50, 50, 22, dark(rose)];
  },
  mandala({ primary, secondary, p, line, spin, dot, face }) {
    const ink = primary("#47336E"), ochre = secondary("#EB8448");
    spin(50, 50, 16, () => {
      p("M0 -25Q-8 -35 0 -47Q8 -35 0 -25", ink);
      p("M0 -31Q-4 -36 0 -44Q4 -36 0 -31", ochre);
      dot(8, -40, 1.8, ink);
    });
    dot(50, 50, 32, ochre);
    spin(50, 50, 8, () => {
      p("M0 -6Q-12 -15 0 -33Q12 -15 0 -6", ink);
      line("M0 -13Q7 -20 0 -28Q-7 -20 0 -13", "#FFE4AE", 1.1);
    });
    dot(50, 50, 15, ink);
    dot(50, 50, 13, "#FFE4AE");
    if (!face) spin(50, 50, 6, () => dot(0, -7, 3, ochre));
    return [50, 50, 20];
  },
  doodle({ primary, secondary, p, line, face }) {
    const ink = primary("#21284C"), daub = secondary("#F4CF29");
    p("M16 41Q-2 9 43 23C91 -16 105 95 63 78C34 112 25 75 9 66Q2 57 16 41", daub);
    line("M21 58C-10 40 33 12 38 28C46 9 87 13 75 38Q106 51 80 70C67 92 59 87 47 76Q5 99 21 58M21 61Q12 50 15 41M8 33L5 28M14 23L9 14M79 20L85 11M86 24L95 21M86 73L93 81M11 77L6 83", ink, 3);
    if (!face) line("M31 45Q31 57 34 45H34M61 45Q63 56 65 44M35 58Q39 71 61 58", ink, 4.4);
    return [48, 52, 41, dark(daub)];
  },
  origami({ primary, secondary, p, face, dot }) {
    const paper = primary("#E15F67"), lining = secondary("#FFD7B1");
    p("M27 47L7 9L60 58L93 36L68 75L38 72Z", shade(paper, 0.26));
    p("M29 49L50 60L78 7L69 65L50 87Z", paper);
    p("M78 7L60 60L50 87L69 65Z", shine(paper, 0.46));
    p("M39 72L13 18L4 43L15 35L28 71L50 87Z", lining);
    p("M15 35L13 18L4 43Z", shade(paper, 0.28));
    if (face) p("M27 48L68 45L57 78L36 75Z", paper);
    else dot(16, 30, 1.4, shade(paper, 0.8));
    return [48, 60, 24, dark(paper)];
  },
};

const places: SetOfPictures = {
  pagoda({ primary, secondary, p, line, box, at, g, face }) {
    const roof = primary("#253454"), wood = secondary("#CD4639");
    line("M50 5V25", roof, 2.6);
    line("M45 12H55M47 8H53", wood, 2.3);
    for (const i of [2, 1, 0]) at(50, 29 + i * 21, 0, () => {
      g.scale(0.66 + i * 0.17, 1);
      box(-28, 0, 56, 21, 0, wood);
      if (!face || i !== 2) for (const x of [-20, -8, 4, 16]) box(x, 3, 5, 14, 0.5, "#FFD494");
      p("M-46 -7Q-26 0 0 -16Q28 0 46 -7L35 3H-35Z", roof);
      line("M-36 3H36", shade(wood), 2);
    });
    box(15, 91, 70, 4, 1, roof);
    return [50, 83, 22, dark(wood)];
  },
  lighthouse({ primary, secondary, p, line, box, dot, face }) {
    const stripe = primary("#DD4435"), ink = secondary("#1A3856");
    p("M50 27L4 16V39L50 29L96 39V16Z", "#FFD15E");
    p("M40 33L35 91H65L60 33Z", "#FFF4D8");
    p("M38 51H62L63 65H37Z", stripe);
    line("M40 33L35 91H65L60 33", ink, 2.7);
    box(40, 19, 20, 16, 1, ink);
    dot(50, 27, 6, "#FFD15E");
    p("M34 19L50 5L66 19Z", stripe);
    box(33, 34, 34, 5, 1, ink);
    if (!face) box(46, 72, 8, 16, 4, ink);
    p("M10 94Q22 79 42 86L61 86L74 80L94 94Z", ink);
    return [50, 58, 19, dark(stripe)];
  },
  windmill({ primary, secondary, p, line, box, spin, dot, face }) {
    const brick = primary("#CC7444"), sail = secondary("#F1CB8A");
    p("M28 93L37 37H63L72 93Z", brick);
    p("M30 39L50 19L70 39Z", shade(brick, 0.72));
    if (!face) box(43, 73, 14, 21, 6, shade(brick, 0.72));
    spin(50, 40, 4, () => {
      p("M-9 -11L-23 -37L-34 -30L-13 -9Z", sail);
      line("M0 0L-23 -37", shade(brick, 0.53), 2.5);
      line("M-14 -18L-18 -15M-17 -23L-22 -20M-20 -28L-26 -24M-23 -33L-31 -28", "#49221F88", 1.5);
    });
    dot(50, 40, 6, brick);
    return [50, 81, 26, dark(brick)];
  },
  castle({ primary, secondary, p, line, box, both, face }) {
    const stone = primary("#938DD3"), flag = secondary("#EE5678");
    line("M50 6V27", shade(stone), 2);
    p("M51 6L72 12L51 18Z", flag);
    box(33, 42, 34, 48, 1, shade(stone));
    p("M29 43L50 21L71 43Z", flag);
    box(20, 60, 60, 30, 0, stone);
    if (!face) box(41, 66, 18, 24, 7, shade(stone, 0.75));
    both(() => {
      box(10, 43, 20, 48, 1, shine(stone, 0.34));
      p("M6 34H12V40H17V34H23V40H28V34H34V46L30 51H10L6 46Z", stone);
      box(17, 58, 6, 12, 3, shade(stone));
      box(8, 86, 24, 6, 1, shade(stone));
    });
    return [50, 74, 29, dark(stone)];
  },
  skyline({ primary, secondary, p, line, box, face }) {
    const city = primary("#253460"), light = secondary("#FFC04B");
    p("M8 90V51H19V32H31V62H49V30L60 16V52H79V40H91V90Z", shine(city, 0.33));
    p("M5 90V58H26V40H32V28H38V16H45V28H51V40H57V68H66V45H82V59H95V90Z", city);
    line("M41 8V19", city);
    for (const [x, top, n] of [[10, 64, 2], [31, 44, 3], [70, 51, 2]]) {
      if (face && x === 31) continue;
      for (let y = top; y < 83; y += 8) for (let k = 0; k < n; k++) if ((y + k) % 3) box(x + k * 8, y, 4, 4, 0, light);
    }
    return [41, 59, 23, dark(city)];
  },
  temple({ primary, secondary, p, line, box, face }) {
    const stone = primary("#BE885A"), trim = secondary("#643C39");
    box(13, 36, 74, 48, 0, trim);
    for (const x of [13, 34, 55, 76]) {
      box(x, 36, 11, 48, 0, stone);
      line(`M${x + 3} 44v31`, shine(stone, 0.38), 1.8);
      box(x - 2, 39, 15, 4, 0, shine(stone, 0.38));
    }
    p("M5 34L50 7L95 34V39H5Z", stone);
    if (!face) p("M21 31L50 14L79 31Z", trim);
    box(9, 81, 82, 5, 1, stone);
    box(4, 87, 92, 6, 1, shade(stone));
    return [50, 27, 22, dark(stone)];
  },
  observatory({ primary, secondary, p, line, dot, box, gradient, sparkle, face }) {
    const dome = primary("#4859B6"), stars = secondary("#F1B664");
    p("M14 59A33 33 0 0 1 80 59V90H14Z", gradient(shine(dome, 0.6), dome));
    line("M49 33L71 55", shade(dome), 11);
    line("M56 48L83 17", dome, 13);
    line("M76 14L88 24", shade(dome), 6);
    line("M56 42L74 21", shine(dome, 0.5), 3);
    box(10, 55, 74, 7, 2, shade(dome));
    box(7, 88, 80, 6, 1, shade(dome));
    if (!face) for (const x of [26, 47, 68]) dot(x, 75, 5, stars);
    sparkle(22, 16, 10, stars);
    sparkle(87, 45, 6, stars);
    return [47, 75, 32, dark(dome)];
  },
};

const curiosities: SetOfPictures = {
  shell({ primary, secondary, p, line, gradient, clip, at, face }) {
    const ivory = primary("#FFE5CB"), russet = secondary("#BA6143");
    const d = "M54 85C-7 97 -9 11 48 7C88 3 105 46 83 75L91 89Q74 98 54 85";
    p(d, gradient(ivory, shine(russet, 0.67), russet));
    clip(d, () => {
      for (let i = 0; i < 20; i++) at(49, 48, i * tau / 20, () => {
        p("M-3 -12Q5 -26 -5 -48H2Q9 -25 -3 -12", russet);
        line("M5 -25L4 -45", ivory, 1);
      });
    });
    p("M54 85Q68 72 83 75L91 89Q74 98 54 85", shade(russet, 0.29));
    if (face) p("M48 29A20 20 0 1 0 49 29", ivory);
    else line("M54 85C-3 96 -6 16 43 14C86 9 91 69 54 72C17 75 17 27 46 27C70 26 71 59 50 60C32 61 34 38 47 38C57 38 58 51 49 51", shade(russet), 3);
    return [49, 49, 28, dark(ivory)];
  },
  fossil({ primary, secondary, p, line, gradient, face, dot }) {
    const rock = primary("#7D6055"), bone = secondary("#FFE0A5");
    p("M7 42L19 19L53 8L82 16L95 48L77 87L35 94L9 74Z", gradient(shine(rock, 0.4), rock, shade(rock)));
    line("M16 54Q50 60 79 32M30 54L22 41M30 54L24 69M40 52L27 33M40 52L34 75M50 48L36 28M50 48L45 71M59 43L49 25M59 43L57 66", bone, 3.4);
    p("M8 46L20 54L13 63ZM57 36Q77 4 89 30Q90 47 64 54Z", bone);
    if (!face) dot(74, 29, 5, rock);
    return [73, 35, 20, dark(bone)];
  },
  microbe({ primary, secondary, line, oval, volume, face, dot, at }) {
    const shell = primary("#32BAA4"), nucleus = secondary("#B5EF8C");
    at(50, 50, -0.61, () => {
      line("M32 -4C67 -21 28 30 13 32Q-21 35 3 52", shell, 2.4);
      for (let i = 0; i < 22; i++) {
        const t = tau * i / 22;
        at(36 * Math.cos(t), 19 * Math.sin(t), t, () => line("M0 0Q7 -3 12 1", shade(shell), 2.3));
      }
      oval(0, 0, 40, 23, volume(shell, -10, -16, 47));
      if (!face) line("M-16 4C-37 -10 27 -8 6 4Q-4 10 -2 -6Q3 -17 20 2", nucleus, 4.5);
      dot(27, -5, 5, nucleus);
      dot(20, 6, 3, nucleus);
      dot(-26, -5, 3, nucleus);
    });
    return [50, 50, 30, dark(shell)];
  },
  crystal({ primary, secondary, p, at, g, face }) {
    const a = primary("#7359C6"), b = secondary("#4ABCD0");
    for (const [x, angle, size, color] of [[40, -0.55, 0.68, a], [59, 0.55, 0.64, b], [50, 0, 1, a]] as const) at(x, 90, angle, () => {
      g.scale(size, size);
      p("M-17 0V-61L2 -85L17 -57V0Z", color);
      p("M-17 -61L2 -85L17 -57L-3 -49Z", shine(color));
      p("M2 -85L-3 -49L-17 -61Z", shine(color, 0.8));
      if (!face || size < 1) p("M-3 -49L17 -57V0H-6Z", shade(color));
    });
    return [50, 63, 25, dark(a)];
  },
  coral({ primary, secondary, line, p, face }) {
    const red = primary("#EF554A"), pink = secondary("#FFA58C");
    line("M48 88L43 65L24 58L18 39L9 36M39 82L28 73L14 76M50 70L71 55L75 38L87 26M67 57L88 56L92 44M56 88L72 74L86 77", red, 9);
    line("M46 62L50 38L41 25L43 9M49 40L62 26L62 16M41 23L26 16M29 60L33 43L28 34M71 47L62 41", pink, 8);
    p("M22 94Q36 85 46 54Q57 63 79 94Z", red);
    if (face) p("M28 63H69L64 89H32Z", red);
    return [49, 75, 24, dark(red)];
  },
  orchid({ primary, secondary, p, line, spin, both, gradient, dot, face }) {
    const violet = primary("#B83594"), throat = secondary("#FFD164");
    spin(50, 45, 3, () => p("M0 4Q-32 -28 0 -42Q32 -28 0 4", shine(violet, 0.3)));
    both(() => {
      p("M52 51C42 4 -19 12 14 62Q37 74 52 51", gradient(shine(violet, 0.72), violet));
      line("M41 47Q22 41 15 33M37 53Q24 56 16 46M36 38L24 29", "#FFFFFF66", 1.7);
    });
    p("M50 51Q66 53 69 75Q59 99 50 86Q41 99 31 75Q34 53 50 51", shade(violet, 0.24));
    dot(50, 51, face ? 17 : 11, throat);
    if (!face) p("M50 73L42 53H58Z", throat);
    return [50, 51, 23, dark(throat)];
  },
  atom({ primary, secondary, line, dot, spin, volume }) {
    const orbit = primary("#331B73"), core = secondary("#F36B57");
    spin(50, 50, 3, () => {
      line("M0 -45A18 45 0 1 1 -0.1 -45Z", orbit, 3);
      dot(15, -24, 6, orbit);
    });
    dot(50, 50, 15, volume(core, 44, 42, 25));
    return [50, 50, 20, dark(core)];
  },
  frond({ primary, secondary, p, line, both, at, g, face }) {
    const blade = primary("#286853"), vein = secondary("#9FC871");
    line("M50 95V24", blade, 4);
    both(() => {
      for (let i = 0; i < 6; i++) at(50, 85 - i * 10, 0, () => {
        g.scale(Math.sin(0.78 + i * 0.41), 1);
        p("M0 0Q-33 2 -45 -18Q-12 -19 0 0", i % 2 ? blade : shine(blade, 0.16));
        line("M-2 -1Q-17 -7 -34 -13", vein, 1);
      });
    });
    p("M50 36Q30 16 50 4Q70 16 50 36", blade);
    if (face) p("M36 33H64V56H36Z", blade);
    return [50, 45, 22, dark(blade)];
  },
};

const catalogue = { fruit, nature, space, animals, things, glyphs, solids, motifs, places, curiosities, props, myth, machines, forms };
export const objectGroups: Record<string, string[]> = Object.fromEntries(Object.entries(catalogue).map(([group, pictures]) => [group, Object.keys(pictures)]));
const objects: SetOfPictures = Object.assign({}, ...Object.values(catalogue));

export function drawObject(g: Ctx, name: string, o: Record<string, string>, c: Swatches): Face {
  g.save();
  g.lineCap = g.lineJoin = "round";
  const anchor = objects[name](brush(g, o, c));
  g.restore();
  return anchor;
}
