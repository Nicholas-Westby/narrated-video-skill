// The same cast of brass, copper, enamel and glass across the airship and its instruments.
import { brightness, mix } from "./canvas.ts";
import type { brush, SetOfPictures } from "./objects.ts";

const iron = "#222736";
const glint = "#FFFFFFB5";
const glass = "#66D6DB";
const shine = "#FFF4BC";
const dark = (color: string) => brightness(color) < 0.2;
const shade = (color: string, amount = 0.42) => mix(color, "#1A1225", amount);

function workshop(b: ReturnType<typeof brush>) {
  const brass = b.secondary("#E7AB4A");
  const copper = b.primary("#BA6037");
  const rim = b.gradient(shine, brass, shade(brass));
  const port = (x: number, y: number, r: number) => {
    b.dot(x, y, r, brass);
    b.dot(x, y, r * 0.83, iron);
    b.dot(x, y, r * 0.64, b.volume(glass, x - 0.2 * r, y - 0.2 * r, r));
    b.dot(x - 0.22 * r, y - 0.27 * r, r * 0.15, shine);
  };
  const cog = (x: number, y: number, r: number, color = brass, teeth = 12) => {
    b.at(x, y, 0, () => {
      b.g.scale(r / 20, r / 20);
      b.spin(0, 0, teeth, () => b.box(-2.35, -20, 4.7, 7, 0.8, color));
      b.dot(0, 0, 16.3, color);
      b.dot(0, 0, 12, iron);
      b.spin(0, 0, 6, () => b.box(-1.55, -13, 3.1, 14, 0.4, color));
      b.dot(0, 0, 6, color);
      b.dot(0, 0, 3, iron);
    });
  };
  return { ...b, brass, copper, rim, cog, port };
}

export const machines: SetOfPictures = {
  airship(b) {
    const { brass, copper, p, line, box, oval, dot, port, face, volume } = workshop(b);
    p("M27 32L7 12V63L27 54Z", shade(copper));
    line("M31 57L39 74M50 58V72M75 55L64 75", iron, 2.5);
    box(34, 68, 35, 17, 5, copper);
    box(30, 68, 43, 5, 2, brass);
    for (const x of [41, 51, 61]) port(x, 78, 4.3);
    oval(53, 38, 43, 27, volume(copper));
    p("M11 38Q52 8 95 38Q55 27 11 38", brass);
    line("M11 39Q52 62 95 39M27 18Q14 37 27 58M78 17Q94 38 78 59", brass, 2);
    line("M25 23Q34 15 51 15", shine, 1.8);
    if (face) oval(52, 39, 23, 18, copper);
    else for (const x of [28, 38, 48, 58, 68, 78]) dot(x, 39, 2, iron);
    return [52, 39, 38, dark(copper)];
  },
  "brass-owl"(b) {
    const { copper, brass, p, oval, both, dot, line, volume, cog, port, face } = workshop(b);
    oval(50, 64, 31, 30, shade(copper));
    both(() => {
      p("M24 43Q6 58 16 88Q33 77 33 54", copper);
      line("M18 76L26 60", brass, 2.3);
      p("M17 35L12 8 45 23", brass);
    });
    oval(50, 38, 37, 25, volume(copper));
    if (!face) {
      both(() => {
        cog(33, 36, 19);
        port(33, 36, 12);
        dot(34, 37, 5, iron);
      });
      p("M44 48H56L50 60Z", brass);
    }
    cog(49, 75, 15);
    cog(67, 79, 7, brass, 8);
    return [50, 38, 48, dark(copper)];
  },
  watchworks(b) {
    const { brass, copper, dot, spin, line, box, face, cog, rim } = workshop(b);
    dot(50, 13, 10, brass);
    dot(50, 13, 6, iron);
    box(40, 11, 20, 10, 2, shade(brass));
    dot(50, 55, 41, rim);
    dot(50, 55, 37, iron);
    spin(50, 55, 24, () => box(-0.8, -35, 1.6, 3, 0, shine));
    cog(39, 44, 17);
    cog(63, 65, 16, copper);
    cog(63, 37, 10, copper, 9);
    cog(35, 67, 9, brass, 8);
    if (face) dot(50, 55, 22, iron);
    else {
      line("M31 53L50 55 68 33", shine, 2.8);
      dot(50, 55, 4.5, brass);
    }
    return [50, 55, 33, true];
  },
  locomotive(b) {
    const { brass, copper, p, line, box, oval, dot, face, cog, port, rim } = workshop(b);
    for (const [x, y, r] of [[50, 13, 10], [60, 16, 8], [72, 19, 5]]) dot(x, y, r, "#A3ACB6");
    box(10, 30, 35, 40, 3, copper);
    box(6, 27, 42, 6, 2, iron);
    box(15, 37, 20, 20, 2, brass);
    box(17, 39, 16, 16, 1, iron);
    box(19, 41, 12, 12, 1, glass);
    p("M67 51V36L62 25H83L78 36V51", iron);
    box(61, 24, 23, 5, 2, brass);
    box(39, 45, 46, 25, 8, rim);
    box(46, 45, 28, 25, 1, copper);
    oval(82, 57, 9, 13, shade(copper));
    port(84, 55, 6);
    box(6, 67, 84, 7, 2, iron);
    p("M84 71L97 87H78Z", copper);
    for (const x of [22, 47, 72]) {
      dot(x, 80, 12.5, iron);
      cog(x, 80, 11, brass, 8);
    }
    line("M20 82H70", "#BEC4CD", 3.2);
    if (face) box(45, 44, 31, 26, 3, copper);
    return [60, 57, 24, dark(copper)];
  },
  "mechanical-heart"(b) {
    const { copper, brass, gradient, p, line, dot, cog, port, face } = workshop(b);
    line("M34 36V15H45M63 32V14H77", iron, 10);
    line("M34 36V15H45M63 32V14H77", brass, 5);
    const shell = "M50 94C-28 41 17 3 50 32C80 3 128 41 50 94Z";
    line(shell, shade(copper), 4);
    p(shell, gradient(copper, shade(copper)));
    line("M12 49L33 45 41 23M56 87L52 67 79 51 90 56", brass, 2.4);
    if (!face) {
      cog(42, 52, 20);
      cog(68, 41, 11, brass, 9);
      port(42, 52, 9);
    }
    for (const [x, y] of [[22, 36], [73, 29], [75, 64], [49, 80]]) dot(x, y, 2.1, shine);
    return [50, 51, 44, true];
  },
  "diving-helmet"(b) {
    const { brass, copper, rim, dot, box, p, both, oval, volume, line, spin, face } = workshop(b);
    p("M22 58Q5 73 7 86Q50 102 93 86Q95 74 78 58", shade(copper));
    box(36, 6, 28, 13, 4, brass);
    dot(50, 46, 38, volume(copper));
    both(() => {
      oval(12, 47, 9, 15, brass);
      oval(11, 47, 4, 11, iron);
      box(20, 74, 11, 14, 2, brass);
    });
    dot(50, 47, 30, rim);
    dot(50, 47, 25, iron);
    dot(50, 47, 22, volume("#106879"));
    spin(50, 47, 12, () => dot(0, -27, 1.4, iron));
    if (!face) {
      line("M39 29V65M50 26V68M61 29V65M32 36H68M29 47H71M32 58H68", brass, 2.1);
      line("M37 38L45 30", glint, 2);
    }
    return [50, 47, 32, true];
  },
  gramophone(b) {
    const { brass, copper, p, line, box, oval, at, dot, rim, gradient, face } = workshop(b);
    box(12, 70, 72, 22, 4, shade(copper));
    box(7, 67, 82, 7, 3, brass);
    box(21, 76, 54, 12, 2, copper);
    oval(48, 66, 31, 7, iron);
    oval(48, 66, 11, 3, brass);
    line("M48 66L72 59Q90 38 65 31", brass, 6);
    p("M73 45Q58 38 65 17L18 52Q46 49 68 55Z", rim);
    at(40, 31, -0.58, () => {
      oval(0, 0, 37, 20, brass);
      oval(0, 0, 33, 16.5, gradient(shade(copper, 0.83), copper));
      if (!face) dot(9, 3, 10, shade(copper, 0.72));
    });
    dot(48, 82, 4, brass);
    return [40, 31, 27, true];
  },
  "clockwork-beetle"(b) {
    const { copper, brass, dot, oval, both, line, cog, port, p, face, volume } = workshop(b);
    both(() => {
      line("M28 50L11 40 7 24M28 57L12 58 6 63M34 75L22 77 19 93M41 25L29 10", iron, 4);
      dot(28, 10, 5, brass);
    });
    oval(50, 28, 21, 18, iron);
    oval(50, 58, 30, 35, volume(copper));
    both(() => {
      p("M49 32Q25 8 9 16Q12 51 36 61Z", "#9EDADCE6");
      line("M49 32Q25 8 9 16Q12 51 36 61ZM12 19L37 59M16 20L42 36", brass, 2.3);
      port(39, 25, 6.5);
    });
    if (!face) {
      cog(50, 55, 17);
      cog(50, 79, 9, brass, 8);
    }
    return [50, 64, 35, dark(copper)];
  },

  "steam-orb"(b) {
    const { brass, copper, dot, line, box, p, port, volume, face } = workshop(b);
    line("M34 26Q20 17 34 10M50 22Q40 16 50 6M65 24Q55 19 68 9", "#A7B8BE", 4);
    box(26, 20, 48, 13, 4, shade(brass));
    dot(50, 57, 38, volume(copper));
    p("M15 42Q50 60 85 42L88 54Q50 70 12 54Z", brass);
    line("M42 22Q11 55 44 93M59 22Q89 55 57 93", brass, 4);
    port(50, 57, 22);
    if (!face) {
      line("M38 59H43L48 50 54 66 57 58H62", shine, 2.1);
      for (const x of [18, 25, 75, 82]) dot(x, x === 18 || x === 82 ? 50 : 53, 2, iron);
    }
    return [50, 57, 21];
  },
  telescope(b) {
    const { brass, copper, at, box, oval, line, face, dot } = workshop(b);
    line("M51 42L24 91M50 45V88M50 42L78 91", iron, 6);
    line("M50 42L22 91M49 45V88M49 42L77 91", brass, 2);
    at(49, 37, -0.45, () => {
      box(-45, -7, 23, 14, 2, iron);
      box(-31, -10, 42, 20, 3, shade(copper));
      box(-11, -15, 51, 30, 2, copper);
      for (const [x, h] of [[-46, 8], [-34, 10], [-14, 16], [32, 16]]) box(x, -h, 6, h * 2, 2, brass);
      box(-6, -11, 34, 2, 1, glint);
      oval(39, 0, 6, 16, brass);
      oval(40, 0, 4, 12, glass);
    });
    dot(49, 51, 8, brass);
    if (!face) dot(49, 51, 4, iron);
    return [60, 32, 22, dark(copper)];
  },
  monitor(b) {
    const { primary, brass, box, dot, gradient, line, face, fine } = workshop(b);
    const enamel = primary("#AFA782");
    box(17, 82, 66, 10, 2, iron);
    box(6, 9, 88, 77, 10, gradient(mix(enamel, shine, 0.65), enamel, shade(enamel)));
    box(12, 16, 62, 62, 9, iron);
    box(16, 20, 54, 54, 10, "#064C48");
    for (const y of [26, 45]) {
      dot(83, y, 8, iron);
      dot(83, y, 5, brass);
      line("M82 " + y + "l3 -5", shine, 1.5);
    }
    for (let i = 0; i < 5; i++) box(78, 57 + 4 * i, 11, 1.7, 1, iron);
    if (fine) for (let i = 0; i < 13; i++) box(20, 24 + 3.7 * i, 46, 0.85, 0, "#70F1D945");
    if (!face) line("M22 46H29L34 40 39 55 46 29 53 65 58 46H65", "#A7FFCB", 2.7);
    return [43, 47, 42, true];
  },
  "tesla-coil"(b) {
    const { brass, copper, line, box, dot, oval, p, rim, face, volume } = workshop(b);
    box(15, 76, 70, 16, 3, iron);
    box(19, 75, 62, 6, 3, brass);
    box(35, 29, 30, 47, 4, shade(copper, 0.7));
    for (let i = 0; i < 9; i++) box(32, 34 + i * 4.6, 36, 3, 1.4, rim);
    oval(50, 25, 30, 11, volume("#8FA5BF"));
    dot(50, 13, 8, brass);
    for (const x of [24, 35, 46]) dot(x, 86, 2, glass);
    for (const d of ["M33 25L9 15 18 39 5 36 22 61 13 44 26 45", "M71 25L95 8 85 34 96 33 78 59 84 42 76 45"]) {
      line(d, "#5D6AE6", 4);
      p(d, "#BCEAFF");
    }
    if (face) box(33, 40, 34, 29, 8, copper);
    return [50, 54, 25, dark(copper)];
  },
  submarine(b) {
    const { brass, copper, p, oval, line, box, dot, port, face, volume } = workshop(b);
    line("M47 36V14H61", iron, 7);
    box(59, 8, 6, 12, 2, brass);
    box(29, 25, 33, 23, 7, copper);
    box(34, 30, 22, 6, 2, glass);
    box(11, 59, 20, 6, 1, shade(copper));
    oval(10, 62, 4.5, 19, brass);
    p("M20 53L21 33 47 46V73L21 87V62", shade(copper));
    oval(56, 60, 40, 24, volume(brass));
    line("M28 75Q60 85 87 72", copper, 3);
    if (!face) for (const x of [35, 56, 77]) port(x, 57, 9);
    for (const [x, y, r] of [[79, 23, 4], [90, 18, 2.6], [80, 9, 2]]) dot(x, y, r, glass);
    return [57, 57, 41, dark(brass)];
  },
  raygun(b) {
    const { brass, copper, p, line, oval, dot, port, box, at, volume, face } = workshop(b);
    at(49, 46, -0.21, () => {
      p("M-26 6H-6Q-18 30 -12 38L-32 35Z", iron);
      line("M-24 15L-15 21M-25 23L-18 28", copper, 3);
      box(8, -6, 36, 12, 3, iron);
      for (const [x, h] of [[19, 16], [28, 13], [37, 10]]) oval(x, 0, 4, h, brass);
      dot(44, 0, 5, glass);
      oval(-12, 0, 32, 20, volume(copper, -18, -10, 32));
      oval(-37, 0, 7, 12, brass);
      line("M-23 -13Q-13 -17 3 -12", glint, 2.4);
      if (!face) port(-10, 0, 10);
    });
    return [39, 48, 29, dark(copper)];
  },
  "flying-saucer"(b) {
    const { brass, copper, oval, dot, line, port, volume, face } = workshop(b);
    oval(50, 62, 35, 16, shade(copper));
    oval(50, 56, 46, 17, brass);
    oval(50, 51, 44, 16, volume(copper));
    line("M50 28V12", iron, 3);
    dot(50, 12, 6, brass);
    oval(50, 41, 26, 22, iron);
    oval(50, 40, 23, 20, volume(glass, 42, 32, 35));
    line("M33 35Q36 28 42 27", glint, 3.4);
    if (!face) {
      oval(50, 42, 12, 10, "#859D3D");
      for (const x of [45, 55]) oval(x, 42, 3.5, 5, iron, x === 45 ? -0.65 : 0.65);
    }
    for (const x of [17, 33, 50, 67, 83]) port(x, 67 - ((x - 50) / 13) ** 2, 4.5);
    return [50, 41, 30];
  },
  "difference-engine"(b) {
    const { brass, copper, box, line, dot, cog, face, rim } = workshop(b);
    box(7, 16, 86, 70, 4, shade(copper));
    box(10, 18, 80, 61, 2, iron);
    box(5, 82, 90, 8, 1, rim);
    for (const x of [17, 39, 61, 83]) {
      box(x - 3, 10, 6, 64, 1, brass);
      for (let j = 0; j < 6; j++) {
        const y = 24 + j * 7.2;
        box(x - 8, y, 16, 5.4, 2, j % 2 ? rim : copper);
        box(x - 5 + (j * x % 8), y + 1, 2, 4, 0.7, iron);
      }
    }
    line("M9 16H91M9 70H91", brass, 4);
    if (face) box(24, 25, 52, 39, 5, iron);
    else {
      cog(39, 55, 16);
      cog(64, 44, 13);
      cog(55, 68, 8, copper, 8);
    }
    for (const x of [15, 85]) dot(x, 77, 3, brass);
    return [50, 43, 42, true];
  },
};
