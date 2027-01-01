// Props for the cast and for close-ups. A face, when requested, takes the place of small markings.
import { brightness, mix } from "./canvas.ts";
import type { SetOfPictures } from "./objects.ts";

const ink = "#202337";
const glint = "#FFFFFFB5";
const steel = "#B5D1E0";
const gold = "#F4B749";
const shade = (color: string, amount = 0.4) => mix(color, "#12102B", amount);
const shine = (color: string, amount = 0.5) => mix(color, "#FFFFFF", amount);
const dark = (color: string) => brightness(color) < 0.19;

export const props: SetOfPictures = {
  magnifier({ primary, secondary, dot, line, volume, sparkle, fine }) {
    const brass = secondary(gold), lens = primary("#9EEBF0");
    line("M57 57L86 86", ink, 14);
    line("M61 61L85 85", "#7D4935", 10);
    line("M55 65L65 55M78 88L88 78", brass, 5);
    dot(38, 38, 32, shade(brass));
    dot(38, 37, 31, volume(brass));
    dot(38, 37, 26, ink);
    dot(38, 37, 23.5, volume(lens, 29, 28, 47));
    line("M21 34Q23 23 34 20", glint, 4);
    if (fine) sparkle(54, 17, 7);
    return [39, 39, 29, dark(lens)];
  },
  briefcase({ primary, secondary, line, p, box, gradient, face, fine }) {
    const hide = primary("#AC5530"), clasp = secondary(gold);
    line("M33 29V21Q33 15 39 15H61Q67 15 67 21V29", shade(hide), 7);
    box(7, 26, 86, 60, 8, shade(hide));
    box(8, 25, 84, 57, 8, gradient(hide, shade(hide, 0.23)));
    p("M7 33Q7 25 15 25H85Q93 25 93 33V49Q50 61 7 49Z", shine(hide, 0.13));
    if (fine) line("M13 32V46Q50 55 87 46V32", "#FFE7BD88", 1.2);
    for (const x of [19, 70]) {
      box(x, 26, 11, 57, 3, shade(hide, 0.36));
      box(x - 1, 46, 13, 14, 2, clasp);
      box(x + 3, 49, 5, 7, 1, shade(clasp));
    }
    if (!face) box(42, 44, 16, 6, 2, clasp);
    return [50, 56, 32, dark(hide)];
  },
  watch({ primary, secondary, box, p, dot, spin, line, volume, face }) {
    const band = primary("#7A3623"), rim = secondary(gold);
    p("M29 6H71L76 34V66L71 94H29L24 66V34Z", band);
    line("M35 9V91M65 9V91", "#FFE8B659", 2);
    box(79, 43, 9, 14, 3, shade(rim));
    dot(50, 50, 34, shade(rim));
    dot(50, 49, 32, volume(rim));
    dot(50, 49, 26, "#FFFAE4");
    spin(50, 49, 12, () => box(-1.2, -24, 2.4, 5, 1, band));
    if (!face) {
      line("M39 42L50 49 64 37", ink, 4);
      line("M50 49L57 66", "#E34136", 1.4);
      dot(50, 49, 3, rim);
    }
    return [50, 50, 33];
  },
  binoculars({ primary, secondary, box, p, dot, line, volume, both }) {
    const shell = primary("#465267"), glass = secondary("#5DC6E6");
    box(18, 28, 64, 33, 13, shade(shell));
    both(() => {
      box(24, 14, 20, 22, 5, ink);
      p("M20 26H44L49 59H5Z", shell);
      line("M13 46L20 31", shine(shell, 0.31), 4);
      dot(27, 62, 22, ink);
      dot(27, 62, 18, glass);
      dot(27, 62, 15, volume(shade(glass, 0.5), 24, 65, 24));
      line("M17 59Q19 53 25 52", glint, 3);
    });
    dot(50, 39, 7, ink);
    dot(50, 39, 4, shine(shell));
    return [27, 63, 20, true];
  },
  fedora({ primary, secondary, oval, p, line, volume }) {
    const felt = primary("#77544A"), ribbon = secondary("#292030");
    oval(50, 67, 46, 15, shade(felt, 0.52));
    p("M6 64Q50 79 94 59Q97 80 55 79Q9 79 6 64", felt);
    p("M18 62L24 28Q26 15 40 19Q52 24 62 18Q74 14 77 28L83 60Q55 76 18 62Z", volume(felt));
    line("M34 27Q53 32 68 24", shade(felt), 5);
    p("M20 51Q55 63 81 49L83 61Q57 76 18 63Z", ribbon);
    p("M65 57L79 49L80 64L65 61Z", shine(ribbon, 0.19));
    return [50, 43, 32, dark(felt)];
  },
  badge({ primary, secondary, p, dot, spin, volume, line, face }) {
    const brass = primary(gold), enamel = secondary("#11689E");
    spin(50, 50, 6, () => {
      p("M0 -42L-25 -4H25Z", brass);
      p("M0 -42L25 -4H0Z", shade(brass, 0.21));
      dot(0, -41, 5, brass);
      dot(-1, -42, 2, glint);
    });
    dot(50, 50, 26, shade(brass));
    dot(50, 50, 23, enamel);
    dot(50, 50, 18, volume(brass));
    if (!face) {
      p("M50 36L54 46 65 46 56 53 59 64 50 57 41 64 44 53 35 46 46 46Z", enamel);
      line("M48 44L50 40 52 44", glint, 1.3);
    }
    return [50, 50, 26, dark(brass)];
  },

  sword({ primary, secondary, p, line, dot, volume, sparkle, face }) {
    const blade = primary(steel), guard = secondary(gold);
    p("M36 54L76 14 94 6 86 26 46 66Z", blade);
    p("M40 60L94 6 86 26 46 66Z", shade(blade, 0.26));
    line("M37 55L78 14", glint, 2.5);
    line("M42 58L15 85", "#763630", 11);
    line("M26 69L31 78M20 75L25 84", "#BC8861", 2);
    dot(14, 86, 8, guard);
    line("M20 49Q24 38 34 53L48 67Q61 76 50 81", shade(guard), 10);
    line("M19 47Q24 37 34 51L48 65Q61 74 50 79", guard, 8);
    dot(41, 59, face ? 14 : 9, volume(guard));
    if (!face) dot(41, 59, 5, "#BB1951");
    sparkle(80, 17, 10);
    return [41, 59, 19, dark(guard)];
  },
  spyglass({ primary, secondary, at, box, oval, gradient, volume }) {
    const brass = secondary(gold), tube = primary("#80392D");
    at(50, 50, -0.51, () => {
      const golds = gradient(shine(brass), brass, shade(brass));
      for (const [x, y, w] of [[-42, 9, 28], [-21, 13, 30], [1, 18, 39]]) {
        box(x, -y, w, 2 * y, 3, golds);
        box(x + 3, -y, w - 6, 2 * y, 1, tube);
        box(x + 3, 0.51 * y, w - 6, y * 0.48, 1, shade(tube));
        box(x + 5, -0.75 * y, w - 10, 2, 1, glint);
      }
      box(-47, -11, 8, 22, 3, brass);
      oval(40, 0, 9, 19, brass);
      oval(42, 0, 6.5, 15, volume("#4EC4DF", 42, -8, 23));
      oval(43, -7, 2, 4, glint);
    });
    return [67, 42, 21, dark(tube)];
  },
  lantern({ primary, secondary, p, line, box, oval, gradient, face, both }) {
    const frame = primary("#BA4535"), light = secondary("#FFD64F");
    line("M26 48C13 -6 87 -6 74 48", shade(frame), 4);
    box(39, 19, 22, 12, 4, shade(frame));
    p("M29 37C21 64 22 71 37 80H63Q83 74 71 37Z", gradient(shine(light), light, "#F48823"));
    if (!face) {
      p("M50 49C43 59 33 72 50 76C68 73 57 61 50 49", "#F45B21");
      oval(50, 69, 4, 6, "#FFF9CC");
    }
    both(() => line("M31 34Q13 61 31 83", shade(frame), 6));
    p("M21 39Q24 26 49 26Q77 26 79 39Z", frame);
    box(20, 37, 60, 6, 3, shade(frame));
    box(23, 78, 54, 15, 5, frame);
    line("M30 83H69", glint, 2.5);
    return [50, 60, 34, dark(light)];
  },
  compass({ primary, secondary, dot, line, spin, box, p, gradient, face }) {
    const brass = primary(gold), needle = secondary("#C93D40");
    dot(50, 16, 13, brass);
    dot(50, 16, 8, shade(brass));
    box(43, 16, 14, 12, 3, brass);
    dot(50, 56, 40, shade(brass));
    dot(50, 55, 39, gradient(shine(brass), brass, shade(brass)));
    dot(50, 55, 33, ink);
    dot(50, 55, 30, "#FFF3DA");
    spin(50, 55, 16, () => line("M0 -28V-24", shade(brass), 2));
    if (!face) {
      spin(50, 55, 4, () => p("M0 -23L5 0H-5Z", "#C19A56"));
      p("M31 77L44 50 56 60Z", ink);
      p("M69 33L44 50 56 60Z", needle);
      dot(50, 55, 5, brass);
      dot(50, 55, 2, ink);
    }
    return [50, 55, 38];
  },
  "map-scroll"({ primary, secondary, p, line, oval, dot, gradient, face }) {
    const page = primary("#F8D599"), trail = secondary("#B1382B");
    p("M11 29L31 13H90Q98 14 90 27L80 71Q77 89 63 89H12Z", gradient(shine(page), page, shade(page, 0.18)));
    oval(22, 51, 15, 39, shade(page), 0.23);
    line("M11 55L19 21Q23 10 35 16L25 65", page, 10);
    oval(15, 75, 11, 14, page, 0.12);
    oval(15, 76, 6, 8, shade(page, 0.7));
    p("M37 27L54 20 63 31 59 42 42 39ZM45 62L75 50 73 69 63 77 37 75Z", "#6B985E");
    if (!face) {
      line("M36 69L42 65M49 62L56 55M55 48L53 45M57 40L63 35", trail, 3);
      dot(34, 69, 4, trail);
    }
    line("M66 22L78 34M78 22L66 34", trail, 4);
    return [56, 51, 36, dark(page)];
  },
  anchor({ primary, secondary, p, dot, line, box, face }) {
    const iron = primary("#31567D"), rope = secondary(gold);
    dot(50, 20, 16, iron);
    dot(50, 20, 8, rope);
    box(44, 29, 12, 58, 4, iron);
    line("M22 39H78", iron, 9);
    p("M8 52L30 63 21 67Q50 90 79 67L70 63 92 52 90 79 84 73Q69 89 50 96Q30 89 16 73L10 79Z", iron);
    if (face) dot(50, 43, 16, iron);
    else line("M42 44L58 49M42 50L58 55M42 56L58 61", rope, 3.7);
    return [50, 43, 24, dark(iron)];
  },

  potion({ primary, secondary, box, p, line, dot, sparkle, gradient, face }) {
    const liquid = primary("#9241D7"), cork = secondary("#C3753D");
    box(35, 6, 30, 23, 4, cork);
    line("M40 12H57", glint, 2);
    const glass = "M33 25H67V38C106 55 88 94 51 94C8 94 -3 54 33 38Z";
    p(glass, "#C1E5F1");
    line(glass, "#86B3C8", 3);
    box(27, 19, 46, 10, 5, "#D3F2FF");
    p("M19 54C38 46 54 66 82 52C107 100 -5 101 19 54", gradient(shine(liquid, 0.3), liquid, shade(liquid)));
    line("M24 64Q23 70 29 75", glint, 4);
    dot(42, 43, 4, liquid);
    if (!face) dot(58, 65, 6, glint);
    sparkle(79, 48, 10);
    return [53, 70, 39, dark(liquid)];
  },
  "crystal-ball"({ primary, secondary, dot, line, p, sparkle, volume, gradient, face }) {
    const crystal = primary("#7A4BE5"), base = secondary(gold);
    dot(50, 44, 39, volume(crystal, 60, 58, 50));
    if (!face) {
      p("M15 55Q29 40 56 50T87 28C90 69 37 42 23 71Z", "#86F6F598");
      sparkle(60, 46, 14);
      sparkle(40, 59, 7);
    }
    sparkle(71, 25, 9);
    line("M21 37Q25 19 43 15", glint, 5);
    p("M18 69Q50 86 82 69L71 84L84 94H16L29 84Z", gradient(shine(base), base, shade(base)));
    line("M29 83H71", shade(base), 3);
    dot(50, 84, 6, shade(crystal));
    return [50, 46, 49, dark(crystal)];
  },
  crown({ primary, secondary, p, dot, line, gradient, face }) {
    const metal = primary(gold), ruby = secondary("#C7335A");
    p("M8 32L31 48 50 17 69 48 92 32 80 83H20Z", gradient(shine(metal), metal, shade(metal, 0.21)));
    for (const [x, y] of [[9, 31], [50, 16], [91, 31]]) {
      dot(x, y, 6, metal);
      dot(x - 1, y - 2, 2, glint);
    }
    line("M19 76H81", shade(metal), 4);
    line("M20 81H80", metal, 7);
    for (const x of [24, 76]) dot(x, 59, 5, ruby);
    if (!face) {
      p("M50 36L63 52 50 68 37 52Z", ruby);
      p("M50 39V64L41 52Z", shine(ruby, 0.43));
    }
    return [50, 57, 36, dark(metal)];
  },
  bow({ primary, secondary, line, p, dot, face }) {
    const wood = primary("#974A2C"), arrow = secondary(gold);
    line("M19 13L20 87 88 80", ink, 2);
    line("M13 13C68 11 89 34 89 87", shade(wood), 9);
    line("M13 12C68 10 89 33 89 86", wood, 6);
    line("M12 92L80 22", arrow, 5);
    p("M62 21L91 10 80 40 76 25Z", shade(arrow));
    p("M27 73L10 77 7 91 20 91Z", wood);
    line("M62 21L80 40", arrow, 3);
    if (face) dot(56, 47, 17, arrow);
    return [56, 47, 26, dark(arrow)];
  },
  torch({ primary, secondary, p, box, line, gradient, face }) {
    const fire = primary("#FF6817"), handle = secondary("#8F492A");
    p("M34 50H66L57 94H43Z", handle);
    line("M43 63L58 67M44 72L57 76M46 81L55 85", shade(handle), 3);
    p("M51 5Q55 22 64 24L70 16C98 65 4 75 27 24L35 32Q37 18 51 5", gradient("#FFF18A", fire, shade(fire)));
    if (!face) p("M50 25Q72 48 51 54Q34 53 50 25", "#FFF174");
    box(27, 52, 46, 10, 4, ink);
    line("M32 55H67", shine(handle), 2);
    return [51, 38, 33, dark(fire)];
  },
  axe({ primary, secondary, p, line, gradient, dot }) {
    const head = primary(steel), wood = secondary("#A95728");
    line("M23 83L76 17", shade(wood), 15);
    line("M24 81L75 18", wood, 11);
    p("M34 7L73 20 92 47 77 61 61 41 25 51Z", gradient(shine(head), head, shade(head)));
    p("M34 7Q14 15 13 48L25 51Q22 21 34 7Z", shine(head));
    line("M14 48Q13 21 34 7", shade(head), 2);
    dot(65, 30, 4.5, shade(head));
    return [43, 30, 26, dark(head)];
  },

  "diamond-ring"({ primary, secondary, p, line, sparkle, gradient, face }) {
    const jewel = primary("#78D9F1"), metal = secondary(gold);
    line("M49 32A30 29 0 1 1 48 32", shade(metal), 13);
    line("M49 33A30 28 0 1 1 48 33", metal, 9);
    line("M26 49Q19 62 28 75", glint, 3);
    p("M18 20L30 7H70L82 20 50 48Z", gradient(shine(jewel), jewel, shade(jewel)));
    p("M18 20H82L70 7H30Z", shine(jewel, 0.42));
    if (!face) p("M37 20L50 7 63 20 50 48Z", jewel);
    sparkle(77, 14, 9);
    return [50, 23, 33, dark(jewel)];
  },
  rose({ primary, p, line, leaf, green, volume, face }) {
    const red = primary("#DE2153");
    line("M48 44Q42 66 56 93", shade(green), 5);
    leaf(49, 72, -0.07, 1.4);
    leaf(50, 81, -2.09, 1.4);
    p("M21 40Q34 49 48 43L81 39Q62 61 50 61Q35 60 21 40", green);
    p("M22 31Q15 13 34 16Q49 -5 65 14Q87 10 76 32L83 26Q79 56 50 56Q21 50 16 25Z", volume(red));
    p("M17 24Q56 31 57 54Q28 59 17 24", shade(red, 0.21));
    p("M83 24Q46 31 41 54Q72 62 83 24", shade(red, 0.39));
    if (!face) line("M28 24Q39 8 64 19C81 37 26 37 44 21Q52 17 57 23", shade(red), 4);
    return [49, 33, 38, dark(red)];
  },
  fan({ primary, secondary, p, line, at, dot, face, oval }) {
    const silk = primary("#DE4E4F"), wood = secondary("#EDB558");
    for (let i = -5; i <= 5; i++) at(50, 82, i * 0.152, () => {
      p("M0 0L-5.6 -60 0 -64 5.6 -60Z", i % 2 ? silk : shade(silk, 0.16));
      line("M0 0V-59", wood, 1.6);
      dot(0, -54, 2.1, wood);
    });
    if (face) oval(50, 48, 21, 14, silk);
    dot(50, 82, 6, shade(wood));
    dot(50, 82, 3, wood);
    return [50, 48, 31, dark(silk)];
  },
  letter({ primary, secondary, box, p, line, dot, face }) {
    const paper = primary("#FFEBBE"), wax = secondary("#C33A40");
    p("M8 40L50 8 92 40V84H8Z", shade(paper, 0.28));
    box(18, 15, 64, 57, 4, shine(paper, 0.29));
    if (!face) line("M29 25H71M29 34H60M29 43H70", shade(paper, 0.34), 3);
    p("M8 39L50 65 92 39V87H8Z", shade(paper, 0.17));
    p("M8 87L50 56 92 87Z", paper);
    dot(50, 64, 11, wax);
    dot(50, 64, 7, shade(wax));
    p("M50 68C35 56 50 58 50 62C52 57 63 58 50 68", shine(wax));
    return [50, 34, 36, dark(paper)];
  },
  umbrella({ primary, secondary, p, line, both }) {
    const canopy = primary("#FB5558"), trim = secondary("#343651");
    line("M50 10V81Q50 94 37 91Q31 89 31 81", trim, 6);
    p("M5 56C10 1 90 1 95 56Q84 45 73 56Q50 44 27 56Q17 45 5 56", canopy);
    both(() => p("M5 56Q5 24 49 15Q30 25 27 56Q17 45 5 56", shade(canopy, 0.23)));
    return [50, 36, 32, dark(canopy)];
  },
  ticket({ primary, secondary, p, line, box, at, face }) {
    const stock = primary("#FD944E"), stamp = secondary("#962841");
    at(50, 50, -0.29, () => {
      p("M-44 -23H44V-9C33 -9 33 9 44 9V23H-44V9C-33 9 -33 -9 -44 -9Z", stock);
      line("M-34 -17H33M-34 17H33M19 -20V-16M19 -10V-6M19 0V4M19 10V14M19 19V21", stamp, 2);
      for (const x of [23, 27, 31]) box(x, -11, 2, 22, 0, stamp);
      if (!face) p("M-8 -14L-4 -4 7 -4 -2 3 1 13 -8 7 -17 13 -14 3 -23 -4 -12 -4Z", stamp);
    });
    return [42, 52, 32, dark(stock)];
  },

  clapperboard({ primary, secondary, box, at, p, dot, line, face }) {
    const slate = primary("#30394B"), chalk = secondary("#FFF8DC");
    box(8, 35, 84, 54, 5, slate);
    for (const angle of [0, -0.29]) at(8, 36, angle, () => {
      box(0, 0, 84, 13, 2, shade(slate));
      for (const x of [11, 28, 45, 62]) at(x, 0, 0, () => p("M0 0H10L18 13H8Z", chalk));
    });
    dot(13, 42, 3, chalk);
    if (!face) line("M16 59H84M16 72H84M35 72V82M64 72V82", chalk, 2.1);
    return [50, 68, 45, dark(slate)];
  },
  microphone({ primary, secondary, box, line, gradient, face, dot }) {
    const shell = primary("#495271"), bronze = secondary(gold);
    box(43, 61, 14, 26, 4, shade(shell));
    box(23, 85, 54, 9, 4, shell);
    line("M19 41V48C19 86 81 86 81 48V41", shell, 6);
    box(26, 6, 48, 59, 22, gradient(shine(bronze), bronze, shade(bronze, 0.15)));
    for (const x of [29, 55]) for (const y of [21, 30, 39, 48]) {
      if (!face || y === 21 || y === 48) box(x, y, 16, 4, 2, shade(shell));
    }
    for (const x of [19, 81]) dot(x, 42, 5, bronze);
    return [50, 37, 32, dark(bronze)];
  },
  "film-camera"({ primary, secondary, box, p, dot, spin, line, gradient, face }) {
    const body = primary("#394666"), lens = secondary("#EE734B");
    for (const x of [26, 62]) {
      dot(x, 24, 18, shade(body));
      dot(x, 24, 15, steel);
      spin(x, 24, 5, () => dot(0, -9, 4, body));
      dot(x, 24, 3, body);
    }
    line("M24 92L42 66 60 92M42 68V92", shade(body), 6);
    p("M63 52L94 37V78L63 65Z", body);
    box(88, 36, 7, 43, 3, lens);
    box(7, 39, 64, 38, 7, gradient(body, shade(body)));
    if (!face) {
      dot(20, 52, 6, lens);
      line("M17 67H53", steel, 2.5);
    }
    return [39, 58, 37, dark(body)];
  },
  megaphone({ primary, secondary, p, box, line, oval, gradient }) {
    const horn = primary("#EC5148"), grip = secondary("#354565");
    p("M19 54H37L47 86Q39 94 29 88Z", grip);
    line("M32 69L43 68", horn, 5);
    box(6, 31, 31, 31, 7, grip);
    p("M24 31L78 10V81L24 62Z", gradient(shine(horn, 0.24), horn, shade(horn)));
    oval(78, 46, 16, 36, shine(horn));
    oval(79, 46, 12.5, 31, shade(horn));
    oval(75, 46, 8, 14, grip);
    line("M30 37L57 27", glint, 3);
    return [46, 47, 30, dark(horn)];
  },
  trophy({ primary, secondary, box, line, p, volume, both, sparkle, face }) {
    const cup = primary(gold), base = secondary("#483149");
    both(() => line("M26 22H9Q10 50 33 49", shade(cup, 0.19), 8));
    p("M44 47H56Q55 66 70 74H30Q46 66 44 47Z", shade(cup, 0.24));
    p("M19 15H81Q81 61 50 61Q19 61 19 15", volume(cup));
    box(15, 10, 70, 9, 4, cup);
    box(24, 73, 52, 19, 4, base);
    box(34, 78, 32, 8, 2, cup);
    if (!face) p("M50 21L54 31 65 31 56 38 59 49 50 42 41 49 44 38 35 31 46 31Z", shade(cup, 0.32));
    sparkle(71, 18, 10);
    return [50, 36, 35, dark(cup)];
  },
  guitar({ primary, secondary, at, p, box, line, dot, face }) {
    const wood = primary("#C87338"), neck = secondary("#6E3626");
    at(50, 50, 0.76, () => {
      p("M0 -11C-18 -12 -19 1 -18 12C-19 20 -30 21 -28 36C-23 59 23 59 28 36C30 20 17 20 18 12C19 1 16 -12 0 -11", wood);
      line("M-14 21Q-31 34 -13 43", glint, 2.4);
      box(-5, -46, 10, 54, 1, neck);
      box(-8, -56, 16, 16, 2, neck);
      for (const y of [-51, -46]) box(-11, y, 22, 2, 1, gold);
      for (let i = 0; i < 5; i++) box(-5, -34 + i * 7, 10, 1, 0, steel);
      if (!face) {
        dot(0, 15, 10, neck);
        dot(0, 15, 7, ink);
        line("M-3 -45V35M0 -45V35M3 -45V35", "#FCE6B4", 0.8);
      }
      box(-10, 34, 20, 4, 1, neck);
    });
    return [33, 68, 25, dark(wood)];
  },
  popcorn({ primary, secondary, p, dot, box, face, clip }) {
    const stripe = primary("#E4444C"), corn = secondary("#FDE183");
    for (let j = 0; j < 3; j++) for (let i = -1 - j; i <= 1 + j; i++) {
      const x = 50 + i * 10, y = 13 + 11 * j + 4 * Math.sin(i * 2 + j);
      dot(x, y + 1.8, 9, shade(corn, 0.2));
      dot(x, y, 8.8, corn);
      dot(x - 2, y - 3, 4, shine(corn));
    }
    const tub = "M14 34H86L78 92H22Z";
    p(tub, "#FFF6DF");
    clip(tub, () => {
      for (let i = -2; i <= 2; i++) {
        const x = 50 + i * 16;
        p("M" + (x - 4) + " 34h8l" + (-3 * i - 1) + " 60h-6Z", stripe);
      }
    });
    box(12, 33, 76, 6, 2, shade(stripe, 0.14));
    dot(50, 64, 22, stripe);
    dot(50, 64, 19, "#FFF6DF");
    if (!face) p("M50 50L54 60 65 60 56 67 59 78 50 71 41 78 44 67 35 60 46 60Z", stripe);
    return [50, 63, 27];
  },
  "film-reel"({ primary, secondary, dot, spin, line, gradient, face }) {
    const metal = primary(steel), strip = secondary("#34425F");
    line("M15 60Q26 93 70 78L91 84", strip, 15);
    line("M31 72L46 80M55 80L70 78M79 80L89 83", shine(strip), 5);
    dot(44, 45, 41, strip);
    dot(44, 44, 39, gradient(shine(metal), metal, shade(metal)));
    spin(44, 44, 6, () => {
      dot(0, -25, 10.5, shine(metal));
      dot(0, -26, 10, strip);
    });
    if (!face) {
      dot(44, 44, 11, strip);
      dot(44, 44, 7, metal);
      dot(44, 44, 4, strip);
    }
    return [44, 44, 24, dark(metal)];
  },
  lasso({ primary, secondary, line, p, dot, face }) {
    const fiber = primary("#D39B52"), band = secondary("#9E432C");
    const rope = "M9 85C23 65 61 85 80 63C103 35 74 7 46 12C12 17 7 48 30 55C47 60 78 19 85 43C94 76 46 91 28 63";
    line(rope, shade(fiber), 9);
    line(rope, fiber, 6);
    line(rope, shine(fiber), 1.1);
    p("M17 62L30 53 42 69 28 75Z", band);
    line("M23 62L31 73M28 59L37 70", fiber, 2);
    if (face) dot(48, 32, 17, fiber);
    return [48, 32, 25, dark(fiber)];
  },
  "cowboy-hat"({ primary, secondary, p, line, dot, gradient, face }) {
    const felt = primary("#CE8749"), band = secondary("#793821");
    p("M5 43Q27 52 50 37Q73 52 95 43Q92 85 51 85Q8 85 5 43", shade(felt));
    p("M19 71L25 24Q26 6 50 22Q73 6 75 24L81 71Z", gradient(shine(felt, 0.24), felt, shade(felt)));
    p("M20 53Q50 62 80 53V66H20Z", band);
    if (!face) dot(50, 61, 8, gold);
    p("M5 43Q14 76 28 61Q50 77 72 61Q86 76 95 43Q95 90 50 86Q5 90 5 43", felt);
    line("M13 65Q21 85 50 80", glint, 2);
    return [50, 40, 35, dark(felt)];
  },
  flask({ primary, secondary, p, line, box, oval, dot, face }) {
    const liquid = primary("#00BC98"), glass = secondary("#ADD8E7");
    const outline = "M38 13H62V37L89 79Q92 91 82 91H18Q7 91 11 79L38 37Z";
    p(outline, shine(glass));
    line(outline, glass, 4);
    box(31, 7, 38, 9, 4, glass);
    p("M31 55Q43 61 69 55L84 80Q86 86 80 86H20Q14 86 16 80Z", liquid);
    oval(50, 55, 19, 3.5, shine(liquid));
    line("M44 21V38L38 48", "#FFFFFF", 3);
    dot(56, 40, 4, liquid);
    if (!face) {
      dot(42, 66, 6, shine(liquid, 0.4));
      dot(54, 76, 3, shine(liquid));
      dot(60, 63, 4, shine(liquid, 0.4));
    }
    return [50, 70, 37, dark(liquid)];
  },
  suitcase({ primary, secondary, line, box, p, dot, both, gradient, face }) {
    const leather = primary("#D79545"), trim = secondary("#734030");
    line("M35 29V17H65V29", trim, 6);
    box(5, 25, 90, 59, 9, shade(leather));
    box(5, 23, 90, 57, 9, gradient(shine(leather, 0.22), leather, shade(leather, 0.26)));
    both(() => {
      p("M5 39Q4 22 20 23Q20 39 5 39M5 65Q5 81 20 81Q20 65 5 65", trim);
      box(24, 23, 8, 61, 1, trim);
      box(22, 32, 12, 13, 2, gold);
      box(26, 35, 4, 7, 1, trim);
    });
    if (!face) {
      dot(49, 43, 11, "#F9E8BF");
      p("M39 47L46 36 52 43 57 39 60 48Z", "#188683");
      p("M40 61L61 54 64 65 43 72Z", "#AC4235");
    }
    return [50, 52, 30, dark(leather)];
  },
};
