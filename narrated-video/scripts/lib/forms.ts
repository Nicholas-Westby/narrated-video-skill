// Figurative and abstract cut-outs. A portrait can start with two different views at once,
// a horse with a handful of planes, a cat with one bent wire. The same colour and face
// controls still apply, and the interior of a loop can stay transparent.
import { brightness, mix } from "./canvas.ts";
import type { SetOfPictures } from "./objects.ts";

const ink = "#182032";
const bone = "#FFF2D6";
const lit = (color: string) => brightness(color) < 0.18;

export const forms: SetOfPictures = {
  "split-face"({ primary, secondary, p, line, dot, oval, face }) {
    const blue = primary("#248799"), orange = secondary("#F78045");
    p("M9 36L18 12L48 5L86 16L93 61L70 89L38 94L13 69Z", ink);
    p("M12 39L41 14L54 24L44 87L19 66Z", orange);
    p("M53 12L82 20L91 58L60 75L48 50Z", blue);
    p("M19 66L48 50L66 86L39 90Z", "#F5BC50");
    p("M77 67L87 64L62 89L42 84Z", orange);
    p("M20 16L49 8L35 20L17 31Z", bone);
    if (!face) {
      p("M39 16L57 19L48 49L61 59L39 64L46 41Z", bone);
      p("M17 40L40 28L38 47Z", bone);
      p("M54 35Q64 16 82 35Q74 48 54 35", "#F6CE63");
      line("M17 40L41 27M56 33Q70 16 82 35M50 29L47 48L61 59L42 64", ink, 2.4);
      dot(32, 38, 4.7, ink);
      oval(66, 33, 4.6, 7, ink, -0.12);
      p("M31 73L48 68L64 72L47 81Z", "#B72440");
      line("M34 73L61 72", ink, 1.7);
    } else p("M25 28L69 26L76 54L56 74L27 60Z", mix(orange, bone, 0.51));
    return [50, 49, 51];
  },
  dreamer({ primary, secondary, p, line, dot, sparkle, gradient, face }) {
    const night = primary("#303176"), skin = secondary("#F3B494");
    p("M11 89Q1 73 14 54C-1 32 19 7 50 5C88 3 98 43 84 60Q101 88 72 95Q32 100 11 89", gradient(night, mix(night, ink, 0.75)));
    p("M20 91Q54 77 36 55L59 43Q53 74 72 82L81 93Z", mix(skin, "#822F63", 0.54));
    p("M30 48Q33 24 67 28L76 46L83 54L74 56L70 70Q52 79 37 66Z", skin);
    p("M18 65Q1 11 67 28Q49 28 45 45Q40 64 18 65", night);
    if (!face) {
      line("M53 45Q59 52 69 44M60 63Q66 60 72 63", ink, 2.2);
      line("M63 48L65 51M67 46L70 48", ink, 1.45);
    }
    p("M31 19Q20 35 38 39C19 48 12 22 31 19", "#FFD761");
    for (const [x, y, r] of [[46, 17, 4], [21, 76, 6], [86, 69, 4], [74, 24, 5]]) sparkle(x, y, r, bone);
    dot(24, 51, 1.38, bone);
    dot(78, 81, 2.1, "#FFD761");
    return [57, 51, 29, lit(skin)];
  },
  dancer({ primary, secondary, p, line, dot, face }) {
    const body = primary("#161C47"), skirt = secondary("#EC4353");
    p("M42 48C40 23 18 14 20 5Q7 16 33 42L35 57L11 77Q40 69 49 58L75 94Q81 98 86 91Q68 80 59 51Z", body);
    p("M36 32C58 26 76 36 88 12Q81 36 61 37L53 55L42 54Z", body);
    p("M37 44Q18 65 5 53Q12 75 49 66Q76 55 95 74Q82 42 60 39Q40 39 37 44", skirt);
    p("M32 47Q23 61 11 58Q35 67 55 48Q70 34 91 68Q84 50 60 41Z", mix(skirt, bone, 0.46));
    p("M44 60Q56 42 78 57Q59 55 48 70L26 71Z", mix(skirt, ink, 0.31));
    line("M6 39Q21 51 32 37M63 21Q77 19 78 7", skirt, 1.8);
    dot(47, 18, 11.7, face ? mix(skirt, bone, 0.52) : body);
    dot(36, 13, 3.7, skirt);
    return [47, 18, 17];
  },
  thinker({ primary, secondary, p, line, oval, face, fine }) {
    const clay = primary("#B8543E"), sleeve = secondary("#46595E");
    p("M8 90L44 75L89 86L95 94L28 95Z", ink);
    p("M18 78L23 38Q32 20 53 24L69 45L57 48L40 74Z", sleeve);
    p("M14 72L67 54L86 63L78 91L65 90L63 75L31 85L21 82Z", clay);
    p("M20 75L66 60L77 65L70 68L64 67L27 82Z", mix(clay, bone, 0.36));
    p("M37 29L52 63L74 37L81 43L59 73L45 67L29 40Z", ink);
    p("M37 37L50 63L55 65L68 50L55 59L44 35Z", clay);
    oval(66, 23, 16, 18, clay, 0.54);
    p("M50 27L43 18L55 7L75 4L84 13L66 10Z", ink);
    if (!face) line("M65 20L74 23L68 27L72 28M60 27L64 31", ink, 2.5);
    if (fine) line("M15 55L28 29M17 62L23 51M27 51L32 35M24 65L30 58M79 69L76 77M59 13L67 9", bone, 1.12);
    return [66, 23, 21, lit(clay)];
  },
  runner({ primary, secondary, p, dot, at, g, face }) {
    const lap = primary("#2359CE"), rush = secondary("#FE4A34");
    // Three strides in the same instant.
    for (const [x, y, size, color] of [[-4, 13, 0.71, mix(lap, bone, 0.48)], [0, 5, 0.87, lap], [5, 0, 1, rush]] as const) at(x, y, 0, () => {
      g.scale(size, size);
      p("M15 32L53 22L67 27L79 42L90 29L84 51L74 55L61 38L50 54L70 58L58 89L58 94L48 89L58 65L39 62L29 76L7 82L28 66L44 40L26 50L12 50L36 32Z", color);
      dot(70, 16, 10, face && size === 1 ? bone : color);
    });
    return [75, 16, 14];
  },
  embrace({ primary, secondary, p, line, dot, face }) {
    const a = primary("#852F66"), b = secondary("#F09A63");
    p("M52 23C14 5-19 91 50 94Q86 96 93 53C81 78 44 66 37 53Q27 35 52 23", a);
    p("M51 27C97 7 111 83 53 88Q23 90 13 59C34 77 72 72 68 48Q67 35 51 27", b);
    p("M18 49C20 21 34 22 47 26C65 30 65 49 76 54Q58 60 46 45Q25 26 18 49", a);
    dot(38, 19, 13, a);
    dot(66, 21, 12, b);
    if (!face) line("M36 21L42 23M61 24L67 22", bone, 1.8);
    return [38, 19, 18, lit(a)];
  },
  scream({ primary, secondary, p, line, oval, face, fine }) {
    const cry = primary("#C42D26"), flash = secondary("#FBE15F");
    p("M4 34L22 42L8 18L31 28L21 5L50 26L75 6L70 29L94 20L76 48L95 54L69 71L78 94L28 90L29 74L6 76L19 57Z", cry);
    p("M10 39L33 55L19 22L37 42L32 21L51 34L81 16L62 54L85 49L69 71L38 87L21 64L36 68Z", flash);
    p("M29 42L32 16L45 27L67 11L59 30L75 35L62 63L72 94L34 93L39 63Z", ink);
    p("M33 41Q42 25 63 30L66 46L52 79L38 68Z", bone);
    if (!face) {
      p("M34 40L48 45L37 47ZM52 45L65 37L60 46Z", ink);
      oval(48, 60, 7.3, 12, ink, 0.22);
      line("M43 67L49 63L52 67", cry, 2.1);
    }
    if (fine) line("M15 66L22 59L10 51M80 33L88 24M76 74L91 69M8 29L15 33M35 5L46 21", ink, 1.64);
    return [48, 48, 28];
  },
  "blue-horse"({ primary, secondary, p, line, dot, face }) {
    const blue = primary("#1C50D2"), mane = secondary("#F2403B"), ice = mix(blue, bone, 0.48);
    p("M8 70Q0 32 34 32L19 45L17 50L11 49Z", mane);
    p("M21 36L55 42L68 12L80 9L93 37L87 45L69 33L68 56L85 74L70 84L76 73L60 63L46 53L30 61L12 88L6 84L24 54Z", blue);
    p("M30 47L42 59L28 72L38 89L30 93L18 70ZM55 55L65 45L62 78L74 91H62L51 78Z", mix(blue, ink, 0.53));
    p("M20 36L54 42L46 52L31 45L21 53ZM54 42L68 12L61 51ZM69 33L79 11L91 36Z", ice);
    p("M50 39L46 24L54 28L54 17L69 12Z", mane);
    p("M68 16L70 5L76 12L81 5L80 18Z", blue);
    if (!face) {
      dot(79, 23, 2.7, ink);
      line("M81 35L89 38", ink, 1.3);
    } else dot(78, 26, 9.8, ice);
    return [78, 26, 14, lit(ice)];
  },
  sunbird({ primary, secondary, p, line, dot, face }) {
    const wing = primary("#074850"), sun = secondary("#E8992D");
    dot(57, 44, 38, sun);
    p("M8 88L38 53L6 11L36 23L60 47L68 28L81 23L95 32L79 35L66 56L35 75Z", wing);
    p("M12 19L35 34L47 52L26 33ZM26 20L41 30L59 48L42 39Z", "#EFE4A9");
    p("M47 59L29 44L14 45L37 68L16 92L47 71L73 52Z", "#E55330");
    p("M19 82L46 64L65 56L43 71Z", bone);
    if (!face) dot(75, 30, 2.4, sun);
    else dot(74, 31, 10.8, wing);
    line("M74 61L67 72M81 59L76 67", bone, 1.4);
    return [74, 31, 15, lit(wing)];
  },
  "wire-cat"({ primary, secondary, line, oval, dot, face }) {
    const wire = primary("#191C32"), yarn = secondary("#ED5C46");
    dot(77, 68, 17.3, yarn);
    line("M65 60Q81 68 83 82M68 55Q86 65 89 79M70 83Q72 65 89 59", bone, 1.18);
    line("M8 92C45 91 33 74 30 48C13 45 9 28 15 8L30 19L48 8L52 27C54 47 25 44 22 56C17 75 40 92 56 86C98 71 47 50 67 26C80 8 96 19 87 31C82 38 71 34 76 27", wire, 2.54);
    if (face) oval(32, 30, 16, 12, mix(yarn, bone, 0.65));
    else line("M19 26Q23 32 27 26M36 26Q41 32 46 25M30 32H34L32 36L29 38", wire, 1.88);
    line("M6 32L19 34M6 41L21 38M43 34L60 31M42 37L59 42M28 71L23 89H35M35 70L39 91H52", wire, 1.72);
    return [32, 30, 24];
  },
  "paper-crane"({ primary, secondary, p, line, dot, face }) {
    const silk = primary("#9570BD"), fold = secondary("#F27670"), back = mix(silk, ink, 0.38);
    p("M5 24L23 18L35 41L61 9L56 48L96 21L70 66L42 86L27 62L19 28Z", back);
    p("M12 25L23 18L29 60L37 74L27 62L19 28Z", fold);
    p("M23 18L43 54L36 71L29 60Z", mix(fold, bone, 0.45));
    p("M36 71L42 86L70 66L95 43L55 48Z", silk);
    p("M36 71L55 48L95 43Z", mix(silk, bone, 0.52));
    p("M55 48L96 21L83 47L70 49ZM36 71L42 86L66 58Z", fold);
    p("M34 41L61 9L49 51Z", silk);
    line("M36 71L66 58", bone, 0.8);
    if (face) dot(22, 25, 8.3, mix(fold, bone, 0.55));
    else dot(21, 24, 1.45, ink);
    return [22, 25, 13];
  },
  mobile({ primary, secondary, line, p, oval, dot }) {
    const leaf = primary("#26538A"), berry = secondary("#E65743");
    line("M48 5V23M13 19L80 27M18 19V59M54 23V37M76 27V45M50 49L91 42M57 48V61M86 43V79M41 65L64 60M43 65V83M60 61V79", ink, 1.7);
    p("M17 47Q48 43 31 75Q23 87 5 72Q6 58 17 47", berry);
    oval(53, 38, 10, 5.3, leaf, 0.57);
    p("M65 48Q68 30 94 52Q76 61 65 48", "#F4BF32");
    oval(84, 80, 8, 15, leaf, 0.46);
    oval(46, 84, 12, 5.7, ink, -0.45);
    dot(61, 80, 6.6, berry);
    return [20, 62, 20, lit(berry)];
  },
  ribbon({ primary, secondary, gradient, p, line, face, dot, volume }) {
    const a = primary("#007897"), b = secondary("#ED5986");
    p("M22 15Q35 3 52 10L81 33L83 75L55 56L56 43L22 22Z", gradient(b, mix(b, ink, 0.68)));
    p("M22 15C8 20 1 58 17 73L29 84Q18 58 41 34Q48 21 65 20L52 10Q36 3 22 15", gradient(mix(a, bone, 0.48), a, mix(a, ink, 0.81)));
    p("M75 30L92 48Q100 78 72 91L50 91Q81 78 75 30", gradient(b, mix(b, ink, 0.5)));
    p("M17 73Q27 92 54 92C75 90 92 73 92 48Q68 82 30 46Q18 61 17 73", gradient(b, mix(b, bone, 0.53), b, mix(b, ink, 0.46)));
    p("M75 30L91 46L75 60Q66 40 44 24L63 21Z", gradient(a, mix(a, bone, 0.57), a));
    line("M14 60Q13 20 40 14M22 73Q61 102 84 67", "#FFFFFF58", 1.7);
    if (face) dot(49, 48, 20, volume(a, 42, 38, 32));
    return [49, 48, 27, lit(a)];
  },
  vortex({ primary, secondary, p, dot, spin, gradient, face }) {
    const a = primary("#3255AC"), b = secondary("#FF6940");
    spin(50, 50, 15, () => {
      p("M0-12Q26-16 0-47Q32-25 17-11Q4-3 0-12", gradient(a, b));
      p("M6-12Q20-22 7-37Q23-26 16-17Z", mix(b, bone, 0.35));
      dot(6, -42, 1.6, b);
    });
    dot(50, 50, 17, mix(a, ink, 0.61));
    if (!face) {
      spin(50, 50, 9, () => p("M0-14Q8-6 2-3Q4-8 0-14", b));
      dot(50, 50, 4.5, bone);
    }
    return [50, 50, 23, true];
  },
  "floating-eye"({ primary, secondary, p, dot, at, line, oval, face, volume }) {
    const iris = primary("#2E819D"), sun = secondary("#FF943E");
    dot(34, 39, 28, sun);
    for (let i = 0; i < 13; i++) at(50, 49, (i - 6) * 0.204, () => line("M0-30L0-41", ink, i % 2 ? 1.57 : 2.66));
    p("M5 50Q46-9 95 50Q50 93 5 50", bone);
    dot(50, 46, 21.7, volume(iris, 44, 35, 35));
    if (!face) {
      dot(50, 46, 11, ink);
      dot(43, 41, 4, bone);
      oval(50, 47, 35, 5.4, "#FF977733", -0.31);
      line("M16 55Q30 56 50 48Q73 40 83 32", sun, 1.8);
    }
    line("M5 50Q46-9 95 50Q50 93 5 50M50 68V91M35 69V80M65 69V84", ink, 2.51);
    dot(50, 91, 4.6, iris);
    dot(35, 81, 3, sun);
    dot(65, 85, 3.5, sun);
    return [50, 46, 29, lit(iris)];
  },
  portal({ primary, secondary, p, line, box, dot, gradient, face }) {
    const arch = primary("#273C7D"), sun = secondary("#F16D56");
    p("M12 79V40A32 32 0 0 1 76 40V79Z", gradient(mix(arch, bone, 0.58), arch, ink));
    p("M25 79V41A26 26 0 0 1 77 41V79Z", ink);
    p("M32 79V44A22 22 0 0 1 76 44V79Z", gradient(arch, sun, bone));
    dot(51, 41, 13, bone);
    p("M32 68L55 56L68 64L76 59V79H32Z", arch);
    for (let i = 0; i < 6; i++) {
      box(39 - i * 4, 61 + i * 5, 26 + i * 5, 7, 0, ink);
      box(39 - i * 4, 61 + i * 5, 26 + i * 5, 3, 0, mix(bone, sun, i * 0.15));
    }
    line("M18 69V39Q21 13 49 12", "#FFF9DD87", 1.2);
    if (!face) dot(82, 31, 10, sun);
    return [51, 41, 18];
  },
};
