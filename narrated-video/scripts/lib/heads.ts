// The same eye line, neck and room for a hat as a human head. These colours are defaults for
// the bare hands too, so a robot picking something up has fingers to match its face.
import { brightness, mix, type Ctx } from "./canvas.ts";
import { drawFace, tools } from "./faces.ts";
import type { Swatches } from "./swatches.ts";

type Options = Record<string, string>;
const skins: Record<string, string> = {
  cat: "#EDA242", fox: "#E56531", owl: "#9559C1", frog: "#71BF56", bull: "#A5674A",
  dragon: "#1BB995", octopus: "#DB6095", bird: "#43A7D6", android: "#B9CDD4", alien: "#8BE3B7",
  skull: "#F9E8CB", pumpkin: "#FA8833", tv: "#7553A9", rabbit: "#FFF0EA", lion: "#FFC24D", shark: "#6394BA",
  gorgon: "#91C799", jackal: "#243054", falcon: "#699AB6", ibis: "#F5F2DF", scarab: "#0C8E96",
  ram: "#F8D6B6", stag: "#C47F49", wolf: "#8292B0", elephant: "#879ACC", monkey: "#95624C",
  phoenix: "#E84335", oni: "#DE483A", cyclops: "#D99157", serpent: "#2A9C65", crocodile: "#8EB252",
  horse: "#BE754C", raven: "#313964", qilin: "#5DD7BB", jaguar: "#EFAC41",
};
export const headNames = ["human", ...Object.keys(skins)];
export const headSkin = (o: Options, c: Swatches) => o.skin ? c.skin : skins[o.head] ?? c.skin;

export function drawHead(g: Ctx, o: Options, c: Swatches) {
  const { path, line, oval, both, gradient } = tools(g);
  const { skin, dark, accent, light } = c;
  const fur = gradient(-18, 18, mix(skin, light, 0.28), skin);
  const shade = mix(skin, dark, 0.39);
  const pale = mix(skin, light, 0.63);
  const ink = mix(dark, "#180C20", 0.37);
  const cap = o.hat && o.hat !== "none" && o.hat !== "flower";
  const fine = o.detail !== "low";
  const nose = o.face !== "none" && o.style !== "rubber-hose";
  const muzzle = () => {
    oval(0, 6, 9.3, 7.9, pale);
    if (nose) path("M-2.5 0Q0 -1 2.5 0Q2 2 0 2.8Q-2 2-2.5 0", ink);
  };
  let base = skin;
  switch (o.head) {
    case "cat":
      both(() => {
        path("M9-13Q13-21 22-25Q24-11 19-2Z", fur, dark, 1.2);
        path("M12-12L20-21L18-7Z", "#FF968F");
      });
      path("M-20-4Q-17-18 0-17Q17-18 20-4C26 22-26 22-20-4Z", fur, dark, 1.25);
      muzzle();
      both(() => {
        line("M14 4L24 2M14 7L23 9", ink, 1.1);
        if (fine) {
          path("M15-3L20-5V-1ZM13 0L20-1L20 2Z", shade);
          line("M4-15L3-11", shade, 2.6);
        }
      });
      break;
    case "fox":
      both(() => {
        path("M4-12Q10-22 23-24Q25-7 19-3Z", skin, dark, 1.3);
        path("M8-12Q13-18 20-20L19-7Z", shade);
      });
      path("M0-18Q15-18 23 2L20 1L24 6L5 16Q0 19-5 16L-24 6L-20 1L-23 2Q-15-18 0-18Z", fur, dark, 1.28);
      both(() => {
        path("M0 16Q-2 11 0 4Q15 0 22 6L5 15L0 16", light);
        if (fine) line("M15-2L17 0", pale, 1.4);
      });
      if (nose) path("M-3 0Q0-1.5 3 0Q2 3 0 3Q-2 3-3 0", ink);
      base = light;
      break;
    case "owl":
      path("M-18-8L-24-21L-7-15Q0-19 7-15L24-21L18-8C31 25-31 25-18-8", fur, dark, 1.4);
      path("M0-9C14-22 27 1 13 9Q8 12 0 10Q-8 12-13 9C-27 1-14-22 0-9", light, shade, 1.2);
      if (fine) both(() => {
        line("M19-16L13-13M16-15L10-13", pale, 1.1);
        path("M3 12Q6 10 8 11Q5 15 3 12", pale);
      });
      if (nose) path("M-2.4-.6Q0-2 2.4-.6L0 2.9Z", accent, dark, 0.65);
      base = light;
      break;
    case "frog":
      path("M-18-4C-20-19-6-18 0-12C6-18 20-19 18-4C32 21-32 21-18-4", fur, dark, 1.23);
      both(() => {
        oval(8.5, -3.4, 7.3, 8, pale);
        if (fine) {
          oval(16, 4.2, 1.7, 1.3, shade);
          oval(13.8, 6.9, 1, 0.9, shade);
        }
        if (nose) oval(1.6, 0.6, 0.6, 0.89, dark);
      });
      path("M-16 8Q0 14 16 8Q1 21-16 8", pale);
      break;
    case "bull":
      both(() => {
        path("M13-15Q22-12 27-25Q30-10 17-7Z", light, dark, 1.3);
        path("M17-6Q24-11 28-4Q26 4 15 3Z", skin, dark, 1.1);
        path("M17-4L25-4Q22 1 17 0Z", shade);
      });
      path("M-17 4Q-23-18 0-18Q23-18 17 4L13 14Q0 22-13 14Z", fur, dark, 1.3);
      oval(0, 8, 13.6, 9.4, pale, dark, 0.87);
      both(() => {
        if (nose) oval(4, 2.3, 1.42, 1.1, shade);
        if (fine) line("M4-11L8-15", shade, 2);
      });
      base = pale;
      break;
    case "dragon":
      both(() => {
        path("M7-14Q21-19 18-28Q27-20 16-8Z", gradient(-23, -9, light, accent), dark, 1.13);
        path("M11-7L28-16L25-6L28-7L22 1L27 2L16 8Z", shade, dark, 1.16);
        path("M17-6L24-11L19-4L23-5L18 0Z", pale);
      });
      path("M-17 4Q-23-18-5-16L0-22L5-16Q23-18 17 4Q17 17 0 17Q-17 17-17 4", fur, dark, 1.35);
      oval(0, 7.8, 13.5, 8.7, pale);
      if (fine) line("M4-12L0-10L-4-12", shade, 1.38);
      both(() => {
        path("M7 8L11 6L10 12Z", light, dark, 0.75);
        if (nose) oval(3.8, 1.6, 1.18, 0.95, shade);
        if (fine) oval(15, 2, 1.2, 1.7, shade);
      });
      base = pale;
      break;
    case "octopus":
      both(() => {
        for (const [x, y, turn] of [[16, 4, -0.95], [13, 6, -0.28], [10, 7, 0], [6, 7, 0.39]]) {
          g.save();
          g.translate(x, y);
          g.rotate(turn);
          path("M-3 0C-3 18 10 12 7 8Q4 12 3 0Z", skin, dark, 1.05);
          if (fine) oval(1.1, 7.5, 0.95, 1.2, pale);
          g.restore();
        }
      });
      oval(0, -4, 19, 18.9, fur, dark, 1.27);
      if (fine) {
        line("M-14-12Q-11-18-7-18", pale, 2.5);
        oval(8, -14, 2, 2, shade);
        oval(13, -11, 1.15, 1.15, shade);
      }
      break;
    case "bird":
      path("M-19-2Q-17-14-6-14Q-10-21-3-26Q-3-20 4-17L13-23L10-13Q22-10 19 3C14 23-24 21-19-2", fur, dark, 1.32);
      path("M0-6C-17-19-26 12 0 16C26 12 17-19 0-6", light);
      if (nose) path("M-4 1Q0-4 4 1L0 3Z", accent, ink, 0.74);
      if (fine) both(() => line("M17 4L19 2M15 7L18 5", shade, 1));
      base = light;
      break;
    case "android":
      both(() => {
        path("M16-7H22L24-4V5L21 8H16Z", shade, dark, 1.34);
        line("M21-4V4", accent, 1.89);
      });
      path("M-19-8L-12-18H12L19-8V9L11 17H-11L-19 9Z", fur, dark, 1.39);
      path("M-16-7L-10-12H10L16-7V5L11 11H-11L-16 5Z", ink);
      line("M-7-15H7M-4 14H4", accent, 1.7);
      base = ink;
      break;
    case "alien":
      if (!cap) both(() => {
        line("M9-13L17-24", shade, 2.4);
        oval(17, -24, 3.3, 3.3, accent, dark, 1.12);
      });
      both(() => path("M16-5L27-8Q27 1 14 5Z", shade, dark, 1.2));
      path("M-19-5C-18-26 18-26 19-5C18 8 4 18 0 18C-4 18-18 8-19-5Z", fur, dark, 1.28);
      if (fine) for (const x of [-6, 0, 6]) oval(x, x ? -11 : -13, x ? 1.3 : 2, x ? 1.3 : 2, pale);
      break;
    case "skull":
      path("M-16 7Q-19 5-19-4C-19-26 19-26 19-4Q19 5 16 7L11 8L10 16Q0 20-10 16L-11 8Z", fur, dark, 1.34);
      both(() => {
        oval(7.7, -2.5, 6.2, 6.2, mix(shade, dark, 0.51), dark, 0.98);
        line("M2 13V17M6 12V16", dark, 0.97);
        if (fine) line("M11 7L15 5", shade);
      });
      if (nose) path("M-1.9 2L0-1L1.9 2Z", dark);
      if (fine) line("M-5-17L-2-14L-5-13L-3-10", shade, 0.95);
      break;
    case "pumpkin":
      if (!cap) {
        path("M-4-14Q1-22-6-26L1-28Q6-23 4-14Z", "#538944", dark, 1.14);
        path("M1-19Q6-28 18-23Q11-15 1-19Z", "#71B255", dark);
      }
      both(() => {
        oval(12, 0, 10, 15, skin, dark, 1.14);
        oval(6, 0, 12, 17, fur, shade, 1.1);
      });
      oval(0, 0, 9, 18, fur, shade, 0.78);
      if (nose) path("M-2 2L0-1L2 2Z", shade);
      break;
    case "tv":
      if (!cap) both(() => {
        line("M0-13L13-25", dark, 1.65);
        oval(13, -25, 1.9, 1.9, accent, dark, 0.83);
      });
      path("M-17-17H17Q23-17 23-11V11Q23 17 17 17H-17Q-23 17-23 11V-11Q-23-17-17-17", fur, dark, 1.36);
      path("M-15-11Q0-15 15-11Q18 0 15 11Q0 15-15 11Q-18 0-15-11Z", gradient(-12, 12, mix(ink, c.main, 0.31), ink), dark);
      for (const y of [-7, 0, 7]) oval(19.5, y, 1.74, 1.74, accent, dark, 0.87);
      if (fine) line("M-20-6H-18M-20-3H-18M-20 0H-18M-20 3H-18M-20 6H-18", ink, 1.18);
      base = ink;
      break;
    case "rabbit":
      both(() => {
        g.translate(11, -16);
        g.rotate(0.35);
        oval(0, 0, 6.7, 15.1, skin, dark, 1.2);
        oval(0, 0, 3.8, 11.7, "#FB94A7");
      });
      oval(0, 1, 19.3, 15.8, fur, dark, 1.3);
      if (nose) path("M-2.5 0Q0-1 2.5 0L0 2.5Z", "#F36490", ink, 0.66);
      both(() => {
        line("M14 4L22 2M14 6L21 8", shade, 0.85);
        if (fine) oval(13, 1, 0.85, 0.78, shade);
      });
      break;
    case "lion": {
      const mane = o.dye ? c.hair : mix(skin, "#A42113", 0.66);
      // a lioness has none
      if (o.gender !== "female") for (let i = 0; i < 12; i++) {
        g.save();
        g.rotate(i * Math.PI / 6);
        path("M-9-14Q-12-23 0-26Q11-22 9-14L0 0Z", mane, dark, 1.2);
        if (fine) line("M-1-19L-3-22", "#FFFFFF59", 1.6);
        g.restore();
      }
      both(() => {
        oval(13.4, -11.4, 5.4, 5.1, skin, dark, 1.2);
        oval(13.4, -11.4, 3.3, 3.2, shade);
      });
      oval(0, 0, 17, 15.9, fur, dark, 1.2);
      muzzle();
      break;
    }
    case "shark":
      path("M-15-7Q-8-16-1-17L-6-29Q9-26 13-10Q29 3 14 13Q0 22-14 13Q-29 3-15-7Z", fur, dark, 1.35);
      path("M-18 5Q0-2 18 5Q12 16 0 16Q-12 16-18 5Z", light);
      both(() => {
        path("M7 5L12 4L10 9Z", "#FFFFFF", dark, 0.81);
        if (fine) line("M14 0L16-3M15 3L18 0", shade, 1);
      });
      base = light;
      break;
    case "gorgon": {
      // The curls behind the cheeks double back and end in little snakes.
      const scales = o.dye ? c.hair : "#268567";
      both(() => {
        const coil = (d: string, x: number, y: number) => {
          line(d, dark, 6.4);
          line(d, scales, 4.4);
          line(`M${x + 2} ${y}l3 1m-1 0l1 -1`, "#CA4447", 0.76);
          oval(x, y, 3.7, 3.1, scales, dark, 1.07);
          oval(x + 0.6, y - 0.8, 0.9, 1.1, light);
        };
        coil("M5-13C11-30 28-9 13-9C9-9 9-19 15-25", 15, -25);
        coil("M15-5C27-5 21 5 16 8Q25 13 24 2", 24, 2);
        coil("M16-9C31-4 9-31 5-15Q3-9 8-13", 24, -11);
      });
      oval(0, -21, 6.3, 6.6, scales, dark, 1.23);
      path("M-17-4Q-16-24 0-15Q16-24 17-4C19 19 0 17 0 17C-4 17-20 11-17-4", fur, dark, 1.32);
      path("M-17-8Q-14-18 0-15Q14-18 17-8L14-4Q8-16 0-10Q-8-16-14-4Z", scales, dark, 1);
      path("M-4-14L0-18L4-14L0-9Z", accent, dark, 0.85);
      if (fine) both(() => line("M13 5L14 3M11 7L12 5", shade, 1.07));
      break;
    }
    case "jackal":
      both(() => {
        path("M6-12Q12-27 20-30L21-17L15-5Z", fur, dark, 1.3);
        path("M10-14L18-26L15-11Z", accent);
        path("M13-8L23 14L12 13L9 4Z", skin, dark);
        line("M14 1L19 3M15 5L20 7M16 9L21 11", accent, 1.7);
      });
      path("M-18-5L-12-15L0-18L12-15L18-5L16 3L6 15L0 18L-6 15L-16 3Z", gradient(-14, 15, skin, shade), dark, 1.42);
      path("M-8-14L0-11L8-14L0-16Z", accent);
      if (nose) path("M-3-.5H3L0 2.7Z", accent);
      both(() => line("M11 1L14-2M5 8L3 12", accent, 1.1));
      break;
    case "falcon":
      path("M-18-1Q-19-19 0-19Q19-19 18-1L22 10L16 8L16 14L8 10L0 18L-8 10L-16 14L-16 8L-22 10Z", fur, dark, 1.35);
      path("M-17-7L0-4L17-7Q16 14 0 16Q-16 14-17-7", light);
      both(() => {
        path("M9 2L17-4L13 5L9 11Z", ink);
        path("M1-5L7-12L18-10L9-9Z", accent);
        if (fine) line("M17 3L19 7", dark, 1.3);
      });
      if (nose) path("M-4 1Q2-6 4 0L0 3Q1 .5-4 1", accent, dark, 0.7);
      base = light;
      break;
    case "ibis":
      oval(0, -1, 17.7, 18.1, fur, dark, 1.3);
      both(() => {
        path("M13-8L18-14Q21-1 16 6L20 12L12 9L7 13Z", skin, dark, 1.04);
        if (fine) line("M14-5L16-10", shade, 0.97);
      });
      path("M-15-3Q-8-15 0-8Q8-15 15-3L11 3L0 4L-11 3Z", pale);
      // the beak below the mouth, so that every expression can be read
      path("M-8 15Q-3 10.5 4 13C16 12 25 16 27 27Q22 18.5 7 18.5Q-6 21-8 15Z", ink, dark, 1.26);
      line("M-3 15.6Q5 14 15 16.6", accent, 1.15);
      break;
    case "scarab":
      both(() => {
        path("M10-1Q21-5 28-20L29-1L24 8L16 12Z", accent, dark, 1.27);
        for (let i = 0; i < 3; i++) line(`M17 ${2 + i * 4}l10 -9`, shade, 1.4);
        line("M4-12Q9-25 13-24", dark, 2.55);
        oval(14, -25, 2.2, 2.3, accent, dark);
      });
      oval(0, -1, 17.8, 19, gradient(-16, 14, skin, shade), dark, 1.34);
      path("M-16-10L0-6L16-10L13-14L0-11L-13-14Z", accent, ink, 0.8);
      line("M0-17V-10M-10 10Q0 14 10 10", accent, 1.24);
      base = shade;
      break;
    case "ram":
      both(() => {
        oval(17, -4, 11.1, 14, gradient(-17, 7, pale, accent), dark, 1.35);
        line("M18 5C28 2 27-17 18-15Q11-14 13-4C14 2 22 0 20-5", shade, 2.1);
        if (fine) line("M23 5L25 7M25-1L28 0M24-8L27-9M21-14L22-16", dark, 0.9);
      });
      path("M-15-4Q-15-18 0-17Q15-18 15-4L11 14Q0 21-11 14Z", fur, dark, 1.22);
      for (let i = -2; i <= 2; i++) oval(5.4 * i, -16 + 1.35 * Math.abs(i), 4.6, 4.8, light, shade, 0.79);
      muzzle();
      break;
    case "stag":
      both(() => {
        line("M7-11Q21-16 22-29M14-15L12-23M20-20Q26-21 27-25", dark, 3.94);
        line("M7-11Q21-16 22-29M14-15L12-23M20-20Q26-21 27-25", accent, 1.98);
        path("M10-10Q22-17 26-10Q22-2 13-4Z", skin, dark, 1.15);
        path("M13-8Q21-13 23-10Q20-6 13-8Z", pale);
      });
      path("M-16-4Q-14-18 0-17Q14-18 16-4Q15 15 0 18Q-15 15-16-4", fur, dark, 1.23);
      path("M-6-13L0-10L6-13L0 2Z", pale);
      muzzle();
      both(() => {
        oval(11, 6.3, 1.2, 1.1, light);
        oval(12.4, 3.7, 0.86, 0.86, light);
      });
      break;
    case "wolf":
      both(() => {
        path("M4-11L20-26L19-1Z", skin, dark, 1.32);
        path("M12-11L18-20L17-8Z", shade);
      });
      path("M0-20L5-16L9-18L18-9L25 0L19-2L24 6L17 4L19 11L0 19L-19 11L-17 4L-24 6L-19-2L-25 0L-18-9L-9-18L-5-16Z", fur, dark, 1.2);
      both(() => {
        path("M0 17L16 9L13 5L19 4L15 1L17-4L6 2L4-5L0 2", light);
        path("M3-10L8-13L15-11L8-11Z", shade);
      });
      if (nose) path("M-3 0Q0-1 3 0L0 3Z", ink);
      base = light;
      break;
    case "elephant":
      both(() => {
        path("M10-6C15-23 31-19 28-5Q26 12 20 12Q11 9 10-6Z", skin, dark, 1.24);
        path("M14-5Q21-19 25-11Q27-2 20 8Z", mix(skin, "#FF9DA9", 0.7));
      });
      oval(0, -1, 16.4, 17.1, fur, dark, 1.21);
      both(() => path("M8 7Q14 8 19 4Q18 14 8 13Z", light, dark, 1.04));
      path("M-6 9C-4 25 18 27 20 16L15 15Q11 21 6 9", skin, dark, 1.17);
      line("M-1 12L5 11M2 16L7 14M6 19L9 17", shade);
      break;
    case "monkey":
      both(() => {
        oval(18, 1, 8.3, 7.8, skin, dark, 1.32);
        oval(18, 1, 5, 4.6, pale);
        line("M20-1L18 1L20 3", shade, 1.45);
      });
      path("M-17-6Q-17-17-5-17L-7-23L0-20L7-23L5-17Q17-17 17-6C23 22-23 22-17-6", fur, dark, 1.33);
      path("M0-7C-9-17-17-8-13 2Q-19 15 0 17Q19 15 13 2C17-8 9-17 0-7", pale, shade, 0.91);
      if (nose) both(() => oval(1.4, 1.2, 0.62, 0.89, shade));
      base = pale;
      break;
    case "phoenix":
      both(() => {
        path("M8-6Q21-9 26-26Q27-12 21-6L28-12Q26-2 20 1L25-1Q18 13 9 8Z", skin, dark, 1.28);
        path("M12 0L23-14L19-5L24-7L16 3Z", accent);
      });
      path("M-16 4Q-21-11-7-16L-10-25L-4-22L0-30L4-22L10-25L7-16Q21-11 16 4Q9 15 0 18Q-9 15-16 4Z", gradient(-22, 19, accent, skin), dark, 1.13);
      path("M0 16L-10 7L-15 0L-7 3L0 0L7 3L15 0L10 7Z", light);
      path("M0-10L-3-15L0-24L3-15Z", skin);
      if (nose) path("M-3 0L0-2L3 0L0 3Z", accent, dark, 0.73);
      base = light;
      break;
    case "oni":
      both(() => {
        path("M7-14L15-29L17-9Z", gradient(-28, -9, light, accent), ink, 1.14);
        line("M12-21L15-19M10-17L16-14", ink, 0.78);
        path("M15-8L27-12L22-1L24 4L19 3L15 9Z", skin, dark, 1.18);
      });
      path("M-19-8L-10-17Q0-21 10-17L19-8L18 10L10 17H-10L-18 10Z", fur, dark, 1.45);
      for (const x of [-12, -4, 4, 12]) oval(x, x * x / 38 - 18, 5.3, 5.1, c.hair, dark, 1.04);
      both(() => {
        path("M6 9Q10 7 11 2Q15 11 6 12Z", light, dark, 0.98);
        if (fine) line("M11-10L16-8L12-6M14 2L16 0", shade, 1.42);
      });
      break;
    case "cyclops":
      both(() => {
        path("M14-6L25-11L18 5Z", skin, dark, 1.34);
        line("M16-3L21-7", shade, 1.7);
      });
      path("M-18-3Q-19-18-6-18L0-29L6-18Q19-18 18-3L15 11Q0 24-15 11Z", fur, dark, 1.33);
      path("M-5-17L0-29L5-17Z", light, dark, 1.1);
      oval(0, -4.5, 9, 8.7, pale, shade, 1.23);
      break;
    case "serpent":
      path("M0 18C-14 18-30-2-25-14C-22-22-10-20 0-16C10-20 22-22 25-14C30-2 14 18 0 18", shade, dark, 1.34);
      both(() => {
        line("M16 6Q24 0 22-13L15-15", accent, 2.25);
        oval(19, -9, 2.1, 3.1, light);
      });
      path("M-16-6Q-14-14 0-17Q14-14 16-6L11 12L0 17L-11 12Z", fur, dark, 1.1);
      both(() => {
        path("M7 5L11 4L9 12Z", light, ink, 0.75);
        if (nose) oval(2, 0.5, 0.61, 1.05, ink);
      });
      break;
    case "crocodile":
      path("M-18 1C-20-14-14-17-7-13L-4-16L0-13L4-16L7-13C14-17 20-14 18 1L16 12H-16Z", fur, dark, 1.12);
      path("M-18 1Q0-2 18 1L21 9Q21 17 0 17Q-21 17-21 9Z", skin, dark, 1.15);
      line("M-18 10Q0 18 18 10", pale, 3.2);
      both(() => {
        if (nose) oval(3, 1.9, 1.21, 0.94, shade);
        path("M8 8L13 8L10 13ZM13 7L18 7L16 11Z", light, dark, 0.72);
      });
      break;
    case "horse":
      both(() => path("M9-10L12-26Q20-23 15-5Z", skin, dark, 1.4));
      path("M-15-9Q0-26 15-9L13 6L11 16Q0 22-11 16L-13 6Z", fur, dark, 1.35);
      path("M-10-14L0 2L6-16Z", light);
      path("M-14-7Q-12-22 6-21L3-18L14-17L10-13L4-14L7-10L-4-13Z", c.hair, dark, 1.14);
      oval(0, 9, 12.2, 9.5, pale, shade, 0.83);
      both(() => oval(6, 3.6, 1.4, 1.1, shade));
      base = pale;
      break;
    case "raven":
      path("M-20-7L-26-17L-12-14L-17-20L-4-18L0-25L5-18L17-21L14-15L25-18L20-5L23 8L16 6L17 12L10 10L0 18L-10 10L-17 12L-16 6L-23 8Z", gradient(-21, 14, mix(skin, c.main, 0.44), skin), ink, 1.36);
      path("M-8 6L0-1L8 6L0 17Z", shade, dark, 1.14);
      if (fine) {
        both(() => line("M10-12L17-14L12-9M15 3L19 4", mix(skin, light, 0.31), 1.1));
        line("M-5 6L0 13", pale, 0.78);
      }
      base = shade;
      break;
    case "qilin":
      both(() => {
        path("M9-16L19-24L16-13L27-18L22-8L27-4L19 0L22 9L11 5Z", shade, dark, 1.34);
        path("M12-13L26-23L23-15L19-10Z", skin, dark, 1.13);
        line("M12 6Q19-1 23 5Q26 14 17 17", dark, 2.8);
        line("M12 6Q19-1 23 5Q26 14 17 17", accent, 1.48);
      });
      path("M-17-6Q-15-15-5-16L0-31L5-16Q15-15 17-6L14 9Q0 24-14 9Z", fur, dark, 1.42);
      path("M-5-16L0-31L5-16L0-11Z", gradient(-30, -14, light, accent), dark, 1.21);
      oval(0, 8, 11, 7.8, pale);
      both(() => {
        if (nose) oval(4, 1.25, 0.9, 0.8, dark);
        if (fine) line("M4-13L8-11L14-12M10 10L15 14", shade, 1.44);
      });
      base = pale;
      break;
    case "jaguar":
      both(() => {
        oval(16, -12, 7, 7.4, skin, dark, 1.29);
        oval(16, -12, 4, 4.2, ink);
      });
      path("M-20 0C-20-24 20-24 20 0Q23 17 0 17Q-23 17-20 0", fur, dark, 1.34);
      muzzle();
      both(() => {
        path("M7 7L10 5L9 10Z", light, dark, 0.66);
        for (const [x, y, r] of [[4, -14, 1.7], [15, -7, 1.54], [17, 0, 1.3], [15, 7, 1.7], [11, 12, 1.2]]) oval(x, y, r, r * 0.86, fine ? shade : ink, ink, 1.29);
        if (fine) line("M11-12L13-11M11 9L12 9", ink, 1.3);
      });
      break;
  }
  drawFace(g, o, c, 0, o.head === "ibis" ? -1 : 0, 28, brightness(base) < 0.15);
}
