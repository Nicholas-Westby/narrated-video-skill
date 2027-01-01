// Six colours with different jobs. Moving a company colour or changing a coat needn't change a complexion.
export interface Swatches { main: string; accent: string; dark: string; light: string; skin: string; hair: string }

export const palettes: Record<string, string[]> = {
  harbor: ["#297EA8", "#FFB347", "#192C46", "#FFF6DB"],
  lagoon: ["#129D93", "#FFC14F", "#10304A", "#DFFFF0"],
  orchard: ["#5D9848", "#F8934D", "#253F3C", "#FCF6CF"],
  ember: ["#E3563F", "#FBD271", "#3F2334", "#FFF3D1"],
  candy: ["#E75A91", "#53DBD3", "#422753", "#FFF4EF"],
  dusk: ["#8062CC", "#FF946F", "#282351", "#FFF2D6"],
  glacier: ["#4CAFC9", "#BDEFFF", "#173454", "#EFFCFF"],
  copper: ["#B86132", "#E0B46A", "#282326", "#F8EACF"],
  neon: ["#14DCD1", "#FF578D", "#181538", "#F2F6FE"],
  ink: ["#596177", "#A8AFB6", "#161B26", "#F6F3E9"],
  sorbet: ["#F69781", "#A8DAD0", "#59395A", "#FFFAE9"],
  meadow: ["#68966A", "#ECAA74", "#2C3D36", "#F5F2D9"],
  arctic: ["#82BAD6", "#FF775A", "#263857", "#ECFCFF"],
  desert: ["#BD6954", "#ECBB55", "#342442", "#FFF0CB"],
  royal: ["#3A3690", "#D3AD57", "#121029", "#FFF7D4"],
  graphite: ["#4D535D", "#EB5031", "#201E21", "#F7F7EF"],
  rose: ["#D26B90", "#F8BDA4", "#492842", "#FFF6F1"],
  arcade: ["#5054EF", "#ED3267", "#160C33", "#E8FFF9"],
  citrus: ["#D99A14", "#428E6C", "#17393B", "#FFFFD6"],
  indigo: ["#334F8F", "#D5815F", "#152744", "#FFFBF1"],
};

export const tones: Record<string, string> = { porcelain: "#FFDEBD", peach: "#F6B988", honey: "#D89054", bronze: "#AA6041", umber: "#754332", espresso: "#4B2B25" };
export const hairColors: Record<string, string> = { black: "#231F31", chestnut: "#65372F", gold: "#DF9F43", auburn: "#A0432C", silver: "#B2B8CD", white: "#E6E1D5" };

export function swatches(o: Record<string, string>, film?: { hi: string; alt: string }): Swatches {
  const [main, accent, dark, light] = palettes[o.palette] ?? palettes.harbor;
  const match = o.palette === "film" && film;
  return {
    main: o.color || (match ? match.hi : main), accent: o.accent || (match ? match.alt : accent), dark: o.dark || dark, light: o.light || light,
    skin: tones[o.skin] ?? o.skin ?? tones.peach,
    hair: hairColors[o.dye] ?? o.dye ?? (o.age === "elder" ? hairColors.silver : hairColors.black),
  };
}
