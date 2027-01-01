// Emblems, creatures and story objects. The linework is drawn for the film, including on the stone
// and scroll; neither inscriptions nor colours are historical evidence.
import { brightness, mix } from "./canvas.ts";
import type { SetOfPictures } from "./objects.ts";

const ink = "#222338";
const yellow = "#F0B738";
const blue = "#136E99";
const glint = "#FFFFFFA6";
const dark = (color: string) => brightness(color) < 0.19;
const shade = (color: string, amount = 0.35) => mix(color, "#10102A", amount);
const pale = (color: string, amount = 0.44) => mix(color, "#FFFBEC", amount);

export const myth: SetOfPictures = {
  ankh({ primary, secondary, p, line, dot, gradient, face }) {
    const metal = primary(yellow), stone = secondary(blue);
    const surface = gradient(pale(metal), metal, shade(metal, 0.14));
    line("M50 51C-12 -6 112 -6 50 51Z", shade(metal), 13);
    line("M50 50C-12 -7 112 -7 50 50Z", surface, 10);
    p("M13 40L50 46 87 40V61L57 56 62 95H38L43 56 13 61Z", surface);
    line("M19 46L47 51 81 46M46 58L44 90", glint, 2.2);
    dot(50, 51, face ? 14 : 9, stone);
    if (!face) dot(47, 49, 3, glint);
    return [50, 51, 22, dark(stone)];
  },
  lotus({ primary, secondary, p, line, both, gradient }) {
    const petal = primary("#ED568D"), pad = secondary("#277C6E");
    p("M50 73Q25 55 5 74Q23 91 50 85Q77 94 95 72Q71 61 50 73", pad);
    both(() => {
      p("M50 79Q18 75 12 22Q48 28 50 79", gradient(pale(petal), petal, shade(petal)));
      p("M50 78Q16 83 4 45Q39 44 50 78", shade(petal, 0.18));
      line("M11 51Q30 63 39 72", glint, 1.6);
    });
    p("M50 7Q10 57 50 79Q90 56 50 7", gradient(pale(petal, 0.72), petal, shade(petal)));
    line("M49 18Q40 31 37 41", glint, 2.4);
    return [50, 51, 30, dark(petal)];
  },
  "sun-disk"({ primary, secondary, dot, p, line, both, volume, sparkle }) {
    const metal = secondary(yellow), sun = primary("#EC6328");
    both(() => {
      p("M48 46Q22 40 4 18C5 54 16 72 48 70Z", shade(blue));
      p("M40 40Q14 37 4 18C4 55 26 61 41 57Z", metal);
      for (let i = 0; i < 4; i++) line("M" + (8 + i * 4.3) + " " + (37 + i * 3.6) + "l6 16", metal, 2);
      line("M8 29Q14 43 33 48", blue, 3);
    });
    dot(50, 49, 29, metal);
    dot(50, 49, 25, volume(sun));
    sparkle(39, 32, 7);
    return [50, 50, 35, dark(sun)];
  },
  scarab({ primary, secondary, dot, oval, line, both, p, volume, face }) {
    const shell = primary("#168B96"), rim = secondary(yellow);
    both(() => {
      line("M31 56L15 67 15 86M30 45L8 43 12 34M37 32L22 21 29 11", shade(shell), 5);
      dot(29, 11, 3, rim);
    });
    dot(50, 15, 11, rim);
    oval(50, 53, 31, 39, rim);
    oval(50, 54, 28, 35, volume(shell));
    p("M23 42Q28 18 50 18Q72 18 77 42Q51 55 23 42", shade(shell));
    line("M25 43Q50 54 75 43M50 49V89", rim, 3);
    if (face) oval(50, 55, 22, 15, shell);
    else both(() => line("M32 53Q30 69 41 80", glint, 2));
    return [50, 56, 36, dark(shell)];
  },

  trident({ primary, secondary, p, line, both, dot, gradient, face }) {
    const gold = primary(yellow), sea = secondary("#139188");
    line("M50 46V92", shade(gold), 11);
    line("M48 51V92", gold, 6);
    const metal = gradient(pale(gold), gold, shade(gold));
    both(() => {
      line("M50 59Q20 57 19 29", gold, 9);
      p("M13 15L32 35 20 31 9 40Z", metal);
    });
    p("M50 4L65 32 55 28 55 60H45V28L35 32Z", metal);
    dot(50, 57, face ? 16 : 10, sea);
    if (!face) p("M50 48L56 57 50 66 44 57Z", glint);
    return [50, 57, 24, dark(sea)];
  },
  lyre({ primary, secondary, line, both, p, dot, box, gradient }) {
    const gold = primary(yellow), wood = secondary("#9A4624");
    for (let i = 0; i < 7; i++) box(31 + i * 6, 26, 1.6, 48, 0, gold);
    line("M15 26H85", shade(wood), 6);
    both(() => {
      line("M46 78C1 72 41 30 15 13", wood, 12);
      line("M39 74C13 64 41 27 14 13", pale(wood), 2);
      dot(15, 13, 8, gold);
      dot(15, 13, 4, shade(gold));
    });
    p("M17 61Q50 69 83 61Q78 89 50 93Q22 89 17 61", gradient(pale(gold), gold, shade(gold)));
    return [50, 76, 32, dark(gold)];
  },
  thunderbolt({ primary, secondary, p, line, dot, face }) {
    const fire = primary("#FFD134"), rim = secondary("#DD6A25");
    const flash = "M27 8H77L56 37H87L25 93 41 57H13Z";
    line(flash, rim, 6);
    p(flash, fire);
    line("M34 17H56M34 17L25 45", glint, 4);
    if (face) dot(48, 42, 18, fire);
    return [48, 42, 28, dark(fire)];
  },
  "winged-sandals"({ primary, secondary, p, line, at, dot }) {
    const hide = primary("#BF6733"), wing = secondary("#ABE4F1");
    for (const [x, y] of [[62, 45], [44, 67]]) at(x, y, -0.27, () => {
      p("M-20 -9Q-36 -28 -29 -46L-12 -26 -15 -38Q5 -22 -10 -8Z", wing);
      line("M-24 -32L-15 -15M-9 -25L-11 -16", pale(wing, 0.9), 3);
      p("M-21 -17H-7L-3 0Q28 -9 29 7Q27 22 -24 11Z", hide);
      line("M-24 10Q14 18 28 9", shade(hide), 6);
      dot(-12, -10, 5, yellow);
    });
    return [51, 69, 21, dark(hide)];
  },
  labyrinth({ primary, secondary, box, line, dot, face }) {
    const rock = primary("#253C63"), wall = secondary("#FFD269");
    box(6, 6, 88, 88, 12, rock);
    line("M44 87H14V14H86V87H53V72H70V47H52V31H32V55H45V67H31V77H23V64", wall, 4.1);
    line("M23 54V23H78V78M63 23V38H43V46H32M14 38H23M14 60H35M70 59H59V72M43 87V78H35M51 56V65M78 43H86", wall, 4.1);
    if (face) dot(49, 49, 24, rock);
    return [49, 49, 36, dark(rock)];
  },
  "olive-wreath"({ primary, secondary, line, at, p, dot, both, face }) {
    const leaves = primary("#628A44"), fruit = secondary("#C09B49");
    both(() => {
      line("M61 92C7 80 5 37 37 16", shade(leaves), 4);
      for (let i = 0; i < 8; i++) {
        const a = 1.12 - i * 0.32;
        at(52 - 34 * Math.cos(a), 52 + 33 * Math.sin(a), -a, () => {
          p("M0 0Q-15 -6 -8 -22Q3 -11 0 0", leaves);
          p("M0 0Q3 -14 18 -12Q12 1 0 0", pale(leaves, 0.25));
          if (i % 2) dot(0, 0, 3, fruit);
        });
      }
    });
    dot(50, 87, 6, fruit);
    if (face) dot(50, 50, 20, fruit);
    return [50, 50, 30, dark(fruit)];
  },

  // Thor's, with a strap and knotwork. A smith holds a plain one, and an oni an iron club.
  hammer({ primary, secondary, p, line, box, dot, gradient, face, both, held }) {
    const iron = primary("#829AAD"), grip = secondary("#AD5331");
    if (held === "club") {
      box(41, 70, 18, 24, 5, grip);
      for (const y of [76, 82, 88]) line(`M42 ${y}l16 3`, shade(grip), 2.6);
      p("M50 3Q68 3 67 18L60 73H40L33 18Q32 3 50 3Z", gradient(shade(iron, 0.3), shade(iron, 0.62)));
      for (let i = 0; i < 4; i++) for (const side of i % 2 ? [-7, 7] : [-11, 0, 11]) dot(50 + side * (1 - i * 0.09), 15 + i * 15, 3.6, pale(iron));
      return [50, 30, 30, true];
    }
    if (held === "plain") {
      box(43, 34, 14, 62, 5, grip);
      box(51, 34, 6, 62, 3, shade(grip));
      p("M12 10H73L90 25V31L73 46H12Q8 28 12 10Z", gradient(pale(iron), iron, shade(iron)));
      line("M24 12V44M62 12V44", shade(iron), 3);
      return [50, 28, 33, dark(iron)];
    }
    line("M46 84Q32 97 25 84Q19 73 45 76", grip, 4);
    box(41, 40, 18, 52, 4, shade(grip));
    for (let i = 0; i < 5; i++) line("M42 " + (53 + i * 7) + "l16 5", grip, 5);
    box(37, 86, 26, 8, 3, iron);
    p("M6 21L18 8H82L94 21V42L82 53H18L6 42Z", gradient(pale(iron), iron, shade(iron)));
    both(() => {
      p("M7 21L20 9V51L7 41Z", shade(iron));
      line("M27 16L21 29 27 44 33 29Z", pale(iron), 2);
    });
    if (!face) line("M39 32L50 15 61 32 50 45ZM37 19L63 43M37 43L63 19", shade(iron), 3);
    return [50, 30, 33, dark(iron)];
  },
  "rune-stone"({ primary, secondary, p, line, gradient, face }) {
    const rock = primary("#596275"), carving = secondary("#99FFDE");
    p("M16 90L22 24 38 7 66 11 78 27 88 85 78 93 19 94Z", gradient(pale(rock), rock, shade(rock)));
    p("M68 15L78 27 88 85 75 92 69 69Z", shade(rock));
    line("M25 84L29 30 43 15 58 18 65 30 68 80 51 87Z", carving, 2.6);
    if (!face) line("M46 70V31L58 41 46 50 59 67M35 38V53L46 59", carving, 4);
    line("M24 74L32 66 35 72M69 69L63 63", shade(rock), 2.4);
    return [47, 50, 32, dark(rock)];
  },
  "world-tree"({ primary, secondary, dot, line, both, p, volume, face }) {
    const leaves = primary("#167E69"), branches = secondary("#CB893D");
    dot(50, 49, 44, shade(leaves, 0.59));
    dot(50, 49, 41, pale(leaves, 0.76));
    dot(50, 49, 38, shade(leaves, 0.59));
    for (const [x, y, r] of [[29, 24, 15], [71, 24, 15], [50, 19, 16], [19, 40, 12], [81, 40, 12]]) dot(x, y, r, volume(leaves, x, y - r / 2, r * 2));
    both(() => {
      p("M49 31Q43 56 32 43Q25 36 17 40Q27 41 33 54Q47 60 40 72Q33 84 21 79Q33 93 50 72Z", branches);
      line("M27 24Q28 46 41 44L50 52M50 70Q46 83 38 89M49 72Q32 73 20 68M43 37L34 30", branches, 3);
      dot(29, 27, 3.6, yellow);
    });
    line("M50 17V91", branches, 6);
    if (face) dot(50, 50, 19, branches);
    return [50, 50, 30, dark(branches)];
  },
  longship({ primary, secondary, p, line, dot, box, clip, face }) {
    const sail = primary("#DA4943"), wood = secondary("#924A30");
    line("M50 7V69", shade(wood), 4);
    p("M51 6L72 12 51 18Z", sail);
    const cloth = "M19 21H75Q64 43 75 58H19Q8 43 19 21";
    p(cloth, "#FFF2CE");
    clip(cloth, () => {
      for (const x of [15, 31, 47, 63]) box(x, 20, 8, 40, 0, sail);
      if (face) box(25, 24, 40, 31, 11, "#FFF2CE");
    });
    p("M6 52C16 73 67 71 80 60Q87 52 81 44L86 35 96 44 90 47Q99 70 71 86H24Q6 73 6 52", wood);
    line("M11 64Q52 85 85 64", shade(wood), 3);
    for (const x of [25, 40, 55, 70]) {
      dot(x, 75, 7.3, yellow);
      dot(x, 75, 4.3, sail);
    }
    return [45, 40, 33];
  },
  harp({ primary, secondary, p, line, dot, gradient }) {
    const frame = primary("#AD5A32"), strings = secondary(yellow);
    for (let i = 0; i < 9; i++) line("M" + (30 + i * 5) + " 26V" + (35 + i * 6), strings, 1.7);
    line("M77 19V86", shade(frame), 13);
    line("M75 19V86", strings, 3);
    p("M19 16Q47 31 62 13Q81 2 85 27Q75 15 58 30Q35 38 26 31Q36 54 81 78L86 90H42Q9 54 19 16", gradient(pale(frame), frame, shade(frame)));
    line("M24 27Q22 47 46 72", strings, 2.5);
    dot(77, 16, 8, strings);
    return [55, 79, 17, dark(frame)];
  },
  spear({ primary, secondary, p, line, gradient, face, dot }) {
    const blade = primary("#94B6C6"), wrap = secondary("#C03642");
    line("M11 89L72 28", "#84503B", 8);
    line("M11 87L70 27", "#E3A55C", 2);
    p("M53 41L65 21 95 5 79 35 59 47Z", gradient(pale(blade), blade, shade(blade)));
    p("M58 43L94 6 79 35 59 47Z", shade(blade, 0.28));
    p("M58 42Q50 64 76 79L76 63 90 68Q69 53 66 41", wrap);
    line("M52 42L60 50M48 46L56 54M44 50L52 58", wrap, 4);
    if (face) dot(66, 33, 15, blade);
    return [66, 33, 21, dark(blade)];
  },

  scroll({ primary, secondary, p, box, line, dot, gradient, face }) {
    const page = primary("#FFDB8D"), ink = secondary("#9C412C");
    p("M17 15H82L77 84H22Z", gradient(page, pale(page), page));
    for (const y of [8, 78]) {
      box(5, y + 3, 90, 10, 4, ink);
      box(13, y, 74, 16, 5, shade(page, 0.2));
      line("M19 " + (y + 5) + "h61", glint, 3);
    }
    if (!face) line("M31 36H68M31 45H60M31 54H68M31 63H53", ink, 3);
    p("M58 72L54 91 65 86 72 93 73 72Z", shade(ink));
    dot(65, 73, 10, ink);
    dot(65, 73, 6, yellow);
    return [50, 48, 42, dark(page)];
  },
  "oil-lamp"({ primary, secondary, p, line, dot, box, gradient, sparkle, face }) {
    const metal = primary(yellow), stone = secondary("#117C80");
    line("M68 42C98 23 103 64 68 63", shade(metal, 0.18), 7);
    p("M6 34Q28 49 43 41H74Q83 68 54 73Q32 72 25 53Q10 48 6 34", gradient(pale(metal), metal, shade(metal, 0.25)));
    p("M35 42Q54 19 74 42M43 70H62L73 82H29Z", metal);
    dot(54, 27, 6, stone);
    box(32, 40, 45, 5, 2, shade(metal));
    if (!face) dot(51, 56, 8, stone);
    line("M12 30Q25 25 16 17Q11 10 27 9", pale(stone), 3);
    sparkle(33, 16, 7, metal);
    return [51, 56, 31, dark(metal)];
  },
  hourglass({ primary, secondary, p, line, box, face, dot }) {
    const sand = primary("#F2AC39"), frame = secondary("#874E37");
    const glass = "M21 19H79Q76 40 53 49Q76 59 79 81H21Q23 59 47 49Q24 40 21 19Z";
    p(glass, "#DCEDF6");
    line(glass, "#87A4BC", 2);
    p("M30 30H70Q63 41 50 48Q37 43 30 30M25 80Q50 58 75 80Z", sand);
    line("M50 47V66", sand, 2.3);
    if (face) dot(50, 32, 15, sand);
    for (const y of [9, 81]) {
      box(13, y, 74, 11, 4, frame);
      line("M18 " + (y + 3) + "h64", glint, 1.8);
    }
    return [50, 32, 21, dark(sand)];
  },
  "magic-carpet"({ primary, secondary, p, line, face, dot, sparkle }) {
    const rug = primary("#9B2663"), weave = secondary(yellow);
    p("M6 34Q54 52 70 21L94 62Q45 95 27 74Z", rug);
    line("M15 41Q47 56 69 30L86 60Q49 84 31 70Z", weave, 3);
    for (let i = 0; i < 6; i++) {
      line("M" + (7 + i * 4) + " " + (35 + i * 8) + "l-3 6", weave, 2.3);
      line("M" + (70 + i * 4) + " " + (21 + i * 8) + "l5 -2", weave, 2.3);
    }
    if (!face) p("M33 57L51 47 70 54 51 67Z", weave);
    else dot(51, 56, 14, rug);
    sparkle(29, 21, 9, weave);
    sparkle(54, 86, 7, weave);
    return [51, 56, 25, dark(rug)];
  },

  "dragon-pearl"({ primary, secondary, p, dot, line, sparkle, volume, face }) {
    const jewel = primary("#F98E2D"), flame = secondary("#DB2741");
    p("M50 5C70 29 72 39 69 45Q80 39 78 24C115 87 50 109 24 84Q12 78 8 56L21 63Q8 39 28 23Q26 42 34 46Q27 26 50 5", flame);
    p("M47 20Q68 38 52 59L78 44Q90 79 52 89Q23 86 25 54Q52 60 47 20", pale(jewel));
    dot(50, 62, 28, shade(jewel));
    dot(50, 61, 26, volume(jewel, 43, 54, 39));
    line("M30 55Q34 44 45 41", glint, 3);
    if (!face) sparkle(52, 60, 14, "#FFF5A8");
    sparkle(69, 44, 7);
    return [51, 62, 34, dark(jewel)];
  },
  "moon-rabbit"({ primary, secondary, dot, oval, line, face, volume }) {
    const moon = primary("#F6B840"), fur = secondary("#FFFBEB");
    dot(50, 50, 45, volume(moon));
    dot(26, 35, 10, shade(moon, 0.18));
    dot(31, 50, 4, shade(moon, 0.18));
    dot(76, 63, 8, shade(moon, 0.18));
    oval(45, 62, 21, 17, fur, -0.5);
    dot(22, 65, 8, fur);
    oval(44, 78, 18, 6, fur);
    oval(67, 69, 6, 12, fur, -0.5);
    for (const [x, a] of [[46, -0.71], [61, -0.18]]) {
      oval(x, 30, 7, 19, fur, a);
      oval(x, 30, 3, 14, "#F5A58A", a);
    }
    dot(61, 48, 19, fur);
    if (!face) {
      dot(68, 45, 3, ink);
      line("M78 49Q78 55 71 55", ink, 1.7);
    }
    return [61, 48, 25, dark(fur)];
  },
  "feathered-serpent"({ primary, secondary, p, line, at, dot, face, oval }) {
    const body = primary("#138466"), plumage = secondary("#E68F2A");
    const tail = "M85 17C33 47 113 62 66 82C17 97 11 55 41 51";
    for (let i = 0; i < 12; i++) {
      const a = (0.04 + i / 12) * Math.PI;
      at(52 + 31 * Math.cos(a), 57 + 25 * Math.sin(a), a + Math.PI / 2, () => {
        p("M-4 0Q-10 -9 0 -16Q10 -9 4 0", i % 2 ? plumage : pale(body));
      });
    }
    line(tail, shade(body), 20);
    line(tail, body, 15);
    line("M86 15L92 9M82 18L79 7", plumage, 4);
    for (let i = -3; i <= 3; i++) at(38, 40, i * 0.39, () => {
      p("M0 -9Q-13 -29 0 -36Q13 -29 0 -9", i % 2 ? plumage : body);
      line("M0 -12V-31", pale(plumage), 1.8);
    });
    oval(39, 43, 22, 20, shade(body, 0.15));
    if (!face) {
      p("M23 46H55L53 58H25Z", ink);
      p("M26 46L31 56 36 46M42 46L47 56 52 46", "#FFF9D4");
      for (const x of [30, 48]) {
        dot(x, 36, 6, plumage);
        dot(x, 36, 3, ink);
      }
    }
    return [39, 43, 36, dark(body)];
  },
  phoenix({ primary, secondary, both, p, dot, gradient, face }) {
    const red = primary("#DD2A32"), flame = secondary("#FFC133");
    both(() => {
      p("M49 51C28 52 9 39 5 6Q30 16 40 40Q33 18 21 10Q52 19 49 51", gradient(red, flame));
      p("M50 46Q26 44 11 29Q12 38 24 45L9 39Q18 55 34 55L18 54Q30 69 50 62", red);
      p("M31 48Q38 47 45 53Q39 43 31 48", pale(flame));
      p("M49 55Q58 72 22 88Q37 65 24 64Q43 67 49 55", red);
    });
    p("M50 96Q65 77 59 58Q49 35 65 32Q66 13 46 11L50 19Q35 14 34 7C28 28 48 24 42 43Q33 62 50 96", gradient(flame, red));
    p("M49 86Q36 57 50 46Q61 60 49 86", flame);
    dot(52, 33, 13, red);
    if (!face) {
      p("M60 27L74 33 61 37Z", flame);
      dot(55, 28, 2.8, ink);
    }
    return [52, 33, 21, dark(red)];
  },
  pegasus({ primary, secondary, p, line, dot, oval, face, volume }) {
    const fur = primary("#D5E4FC"), mane = secondary("#754CBA");
    p("M27 48Q7 38 6 75Q12 62 15 69Q15 76 7 77Q32 82 27 48", mane);
    for (const x of [31, 53]) {
      line("M" + x + " 55l-7 16 -13 8", shade(fur, 0.26), 8);
      line("M" + x + " 60l10 16 -3 11", fur, 9);
      line("M" + (x + 5) + " 88h6", mane, 4);
    }
    oval(42, 55, 25, 16, volume(fur));
    p("M46 57Q44 15 66 18Q49 23 57 38Z", mane);
    p("M50 61Q45 42 62 22L58 10 72 19Q82 18 89 33Q99 51 79 50L69 43Q64 65 50 61", fur);
    p("M64 21L81 8 78 22Q73 27 64 21", mane);
    const wing = "M47 51Q20 55 12 40L25 43Q9 35 9 25L25 33Q13 23 17 7Q38 17 47 51";
    line(wing, shade(fur, 0.28), 2);
    p(wing, pale(fur, 0.55));
    line("M18 9Q36 19 46 50M23 32Q40 38 46 50M20 43L44 50", shade(fur, 0.21), 2);
    if (!face) {
      dot(73, 30, 3.5, ink);
      dot(85, 41, 2, mane);
    }
    return [75, 33, 22, dark(fur)];
  },
  sphinx({ primary, secondary, p, line, box, oval, dot, both, face }) {
    const sand = primary("#E0A154"), stripe = secondary(blue);
    oval(50, 68, 33, 19, shade(sand));
    both(() => {
      box(12, 73, 31, 16, 7, sand);
      line("M19 86V81M27 86V81", shade(sand), 2);
    });
    p("M13 27Q49 -8 87 27L75 52 82 73 50 63 18 73 25 52Z", stripe);
    both(() => {
      for (let j = 0; j < 6; j++) line("M" + (20 + Math.min(j, 5 - j) * 3) + " " + (30 + j * 7) + "h13", sand, 3.7);
    });
    oval(50, 39, 23, 25, sand);
    box(24, 19, 52, 8, 4, stripe);
    dot(50, 20, 6, yellow);
    p("M42 58H58L55 80H45Z", shade(stripe));
    if (!face) {
      both(() => {
        line("M30 36Q38 42 44 36", ink, 2.2);
        dot(38, 37, 2.7, ink);
      });
      line("M44 52Q50 54 56 52", shade(sand), 2.5);
    }
    return [50, 43, 34, dark(sand)];
  },
  "nine-tailed-fox"({ primary, secondary, p, at, line, oval, face, dot }) {
    const fur = primary("#EB6D2C"), light = secondary("#FFF1D6");
    for (let i = -4; i <= 4; i++) at(50, 56, i * 0.391, () => {
      p("M0 0Q-17 -21 0 -47Q17 -31 0 0", i % 2 ? fur : shade(fur, 0.16));
      p("M-6 -34L0 -47Q6 -42 7 -32L2 -35 0 -29Z", light);
    });
    oval(50, 77, 17, 17, fur);
    oval(50, 78, 10, 13, light);
    const head = "M24 32L42 42Q50 39 58 42L76 32 72 54 77 64 50 79 23 64 28 54Z";
    line(head, shade(fur, 0.44), 2);
    p(head, fur);
    p("M24 60Q42 57 50 69Q58 57 76 60L50 79Z", light);
    if (!face) {
      line("M32 53L43 57M68 53L57 57", ink, 3);
      dot(50, 68, 3.8, ink);
    }
    return [50, 59, 38, dark(fur)];
  },
  "thunder-drum"({ primary, secondary, dot, spin, at, p, face, line }) {
    const wood = primary("#BB363A"), skin = secondary("#FFDC99");
    dot(50, 50, 42, shade(wood));
    dot(50, 48, 41, wood);
    dot(50, 48, 34, shade(wood));
    dot(50, 48, 32, skin);
    spin(50, 48, 18, () => dot(0, -37, 1.9, yellow));
    if (!face) spin(50, 48, 3, () => {
      p("M0 -25C18 -21 26 -7 21 8C17 -5 14 -10 0 -9Z", wood);
      dot(0, -17, 8.4, wood);
    });
    for (const [x, a] of [[8, -0.32], [92, 0.32]]) at(x, 54, a, () => {
      line("M0 0V41", "#A8632C", 5);
      dot(0, 0, 6, shade(wood));
      dot(0, -1, 5, wood);
    });
    return [50, 48, 44, dark(skin)];
  },
  conch({ primary, secondary, p, line, gradient, face, dot }) {
    const shell = primary("#FACFAF"), lip = secondary("#D66058");
    const shape = "M8 84Q23 55 21 39Q17 20 39 21L48 9 56 19 71 14 74 25 87 25 81 38L92 48 79 56Q72 80 43 74L17 92Z";
    line(shape, shade(shell, 0.24), 3);
    p(shape, gradient(pale(shell), shell, shade(shell, 0.15)));
    p("M17 85Q54 43 51 29Q90 42 64 61Q53 71 39 68Z", lip);
    p("M25 78Q61 56 54 38Q78 55 38 66Z", shade(lip));
    if (face) dot(51, 45, 22, shell);
    else line("M37 24Q28 47 30 60M46 23Q43 39 36 53M61 25Q74 26 76 39", pale(shell), 3);
    return [51, 45, 32, dark(shell)];
  },
  "peacock-feather"({ primary, secondary, p, line, oval, at, face }) {
    const plume = primary("#157E63"), eye = secondary("#2550BA");
    at(50, 50, 0.46, () => {
      p("M0 33C-50 3 -25 -47 0 -47C25 -47 50 3 0 33", plume);
      line("M-9 48Q0 31 0 -12", yellow, 3);
      for (let i = 0; i < 9; i++) {
        const y = 30 - i * 4;
        const x = 16 + 13 * Math.sin(i * 0.31);
        line("M-" + x + " " + (y - 14) + "Q-12 " + y + " 0 " + y + "Q12 " + y + " " + x + " " + (y - 14), pale(plume, 0.39), 1.6);
      }
      oval(0, -16, 22, 26, yellow);
      oval(0, -16, 18, 21, "#52C4BD");
      oval(0, -17, 15, 16, eye);
      if (!face) oval(1, -20, 9, 11, ink);
    });
    return [58, 35, 23, dark(eye)];
  },
  "dream-boat"({ primary, secondary, p, line, dot, sparkle, face, gradient }) {
    const hull = primary("#4C419E"), moon = secondary(yellow);
    line("M42 19V64", shade(moon), 3);
    p("M43 11Q83 38 71 55H44Q56 33 43 11", gradient(pale(moon), moon, shade(moon)));
    p("M36 30Q17 55 14 57H36Z", pale(hull));
    p("M5 43Q45 90 93 28Q85 85 57 85Q20 90 5 43", hull);
    line("M11 55Q52 94 89 43", moon, 3);
    dot(85, 34, 7, moon);
    sparkle(82, 13, 9, moon);
    sparkle(16, 26, 9, moon);
    if (face) dot(50, 68, 15, hull);
    return [50, 68, 24, dark(hull)];
  },
  serpent({ primary, secondary, line, oval, p, dot, face, both }) {
    const body = primary("#216F58"), belly = secondary("#E0BC5E");
    line("M92 62Q95 84 58 80H28C2 80 7 63 38 67L60 69", shade(body), 11);
    oval(50, 80, 36, 14, body);
    p("M50 85Q17 55 20 27Q22 7 50 7Q78 7 80 27Q83 55 50 85", body);
    p("M50 82Q24 55 50 20Q76 55 50 82", belly);
    for (let i = 0; i < 3; i++) line("M40 " + (53 + i * 7) + "q10 5 20 0", shade(belly), 2);
    oval(50, 32, 22, 19, pale(body, 0.14));
    if (!face) {
      both(() => {
        dot(41, 29, 5, belly);
        oval(41, 29, 1.6, 4, ink);
      });
      line("M50 41V48M46 52L50 48 54 52", "#E74357", 2.5);
    }
    return [50, 33, 33, dark(body)];
  },
};
