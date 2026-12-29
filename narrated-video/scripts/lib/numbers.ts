// Numbers as people write them: "$1.2M", "−5%", "16,400", "16 400", "4,5", "½", "1 h 30 min".

/** In turn: 1 200 or 1 200,5 / 1.200,50 / 1.234.567 / 16,400.5 or 4,5 / .50 */
const NUMBER = /\d{1,3}(?:[ \u00A0\u202F]\d{3})+(?!\d)(?:[.,]\d+)?|\d{1,3}(?:\.\d{3})+,\d+|\d{1,3}(?:\.\d{3}){2,}(?!\d)|\d[\d,]*(?:\.\d+)?|\.\d+/;
/** One comma, and not three digits behind it, is how much of the world writes 4.5. */
const COMMA = /^\d+,(?:\d{1,2}|\d{4,})$/;
const PARTS: Record<string, number> = { "½": 1 / 2, "¼": 1 / 4, "¾": 3 / 4, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 1 / 8, "⅜": 3 / 8, "⅝": 5 / 8, "⅞": 7 / 8 };

function plain(digits: string): number {
  const tight = digits.replace(/[ \u00A0\u202F]/g, "");
  if (tight !== digits) return Number(tight.replace(",", "."));
  if (/^\d{1,3}(?:(?:\.\d{3})+,\d+|(?:\.\d{3}){2,})$/.test(digits)) return Number(digits.replaceAll(".", "").replace(",", "."));
  return Number(COMMA.test(digits) ? digits.replace(",", ".") : digits.replaceAll(",", ""));
}

interface Amount { value: number; unit: string; /** As it is written. */ said: string }
/** All that a text says about a number: its sign, the amounts in it, or a time such as 1:30. */
function read(text: string): { sign: number; amounts: Amount[]; clock?: { parts: number[]; said: string; unit: string } } {
  const amounts: Amount[] = [];
  const start = text.search(/\d|[½¼¾⅓⅔⅛⅜⅝⅞]/);
  const sign = /(?:^|[\s(])[-−–]\s?[$€£¥]?\.?$|^[$€£¥][-−–]\.?$/.test(text.slice(0, Math.max(0, start))) ? -1 : 1;
  const clock = /(\d+):(\d\d)(?::(\d\d))?(?!\d)\s?([a-z]*)/i.exec(text);
  if (clock) return { sign, amounts, clock: { parts: clock.slice(1, 4).filter(Boolean).map(Number), said: clock[0].trim(), unit: clock[4].toLowerCase() } };
  // "3/4", "3 of 4" and "3 out of 4" are one number, "1½" is, too
  for (const found of text.matchAll(new RegExp(`(?:(${NUMBER.source})(?:\\s?/\\s?(\\d+)(?![\\d/])|\\s(?:out\\s)?of\\s(\\d[\\d,]*))?)?\\s?([½¼¾⅓⅔⅛⅜⅝⅞])?\\s?([a-zµμ]*)`, "gi"))) {
    const [said, number = "", below = "", of = "", part = "", unit] = found;
    if (!number && !part) continue;
    const under = plain(below || of || "1");
    amounts.push({ value: (number ? plain(number) : 0) / (under || 1) + (part ? PARTS[part] : 0), unit: unit.toLowerCase().replace("μ", "µ").replace(/^(\w{2,}[^s])s$/, "$1"), said: said.trim() });
  }
  return { sign, amounts };
}

/** The first number of a text: "-$1.2M" -> -1.2, "16,400" -> 16400, "1:30" -> 1.5; NaN if there is none. */
export function numberIn(text: string): number {
  const { sign, amounts, clock } = read(text);
  if (clock) return sign * clock.parts.reduce((sum, part, i) => sum + part / 60 ** i, 0);
  return amounts.length ? sign * amounts[0].value : NaN;
}

/** "$1.2M" while it counts up: the number moves, what is written around it does not. */
export function counting(written: string, p: number): string {
  if (p >= 1) return written;
  return written.replace(NUMBER, (digits) => {
    const gap = /[ \u00A0\u202F]/.exec(digits)?.[0];
    const comma = COMMA.test(digits) || /[. \u00A0\u202F]\d{3},\d+$/.test(digits);
    const decimals = comma ? digits.split(",")[1].length : /^\d{1,3}(?:\.\d{3}){2,}$/.test(digits) ? 0 : (/\.(\d+)$/.exec(digits)?.[1].length ?? 0);
    const [whole, rest] = (plain(digits) * p).toFixed(decimals).split(".");
    const between = gap ?? (comma && digits.includes(".") ? "." : /^\d{1,3}(?:\.\d{3}){2,}$/.test(digits) ? "." : digits.includes(",") && !comma ? "," : "");
    return [between ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, between) : whole, ...(rest ? [comma ? "," : ".", rest] : [])].join("");
  });
}

/** 16400 is read as 16,400, once a number has that many digits. */
export const grouped = (text: string, digits: number): string => text.replace(new RegExp(`(?<![\\d.,])\\d{${digits},}(?!,\\d)`), (number) => number.replace(/\B(?=(\d{3})+(?!\d))/g, ","));

/** 65.2 seconds as 1:05 */
export const minutes = (t: number): string => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
/** 65.2 seconds as 1:05.2 */
export const clock = (t: number): string => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;

/** What one of each unit is worth among its kind. */
const UNITS: Record<string, number>[] = [
  { ns: 1e-9, nanosecond: 1e-9, "µs": 1e-6, us: 1e-6, microsecond: 1e-6, ms: 0.001, millisecond: 0.001, s: 1, sec: 1, second: 1, m: 60, min: 60, minute: 60, h: 3600, hr: 3600, hour: 3600, d: 86400, day: 86400, wk: 604800, week: 604800, month: 2629800, yr: 31557600, year: 31557600 },
  { "": 1, k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9, t: 1e12, trillion: 1e12 },
  { b: 1, byte: 1, kb: 1e3, mb: 1e6, gb: 1e9, tb: 1e12, pb: 1e15 },
  { nm: 1e-9, "µm": 1e-6, mm: 0.001, cm: 0.01, m: 1, meter: 1, metre: 1, ly: 9.4607e15, au: 1.495979e11, km: 1e3, in: 0.0254, inch: 0.0254, ft: 0.3048, feet: 0.3048, foot: 0.3048, yd: 0.9144, yard: 0.9144, mi: 1609.344, mile: 1609.344 },
  { mg: 0.001, g: 1, kg: 1e3, t: 1e6, oz: 28.3495, ounce: 28.3495, lb: 453.592, pound: 453.592 },
];
/** How amounts are written that are far apart, from the largest unit down. */
const STEPS = [["years", "days", "h", "min", "s", "ms", "µs", "ns"], ["trillion", "billion", "million", "thousand", ""], ["PB", "TB", "GB", "MB", "KB", "B"], ["ly", "km", "m", "cm", "mm", "µm", "nm"], ["t", "kg", "g", "mg"]];
/** Round times in seconds, from a second up. */
const ROUND = [1, 2, 5, 10, 15, 30, ...[1, 2, 5, 10, 15, 30].map((x) => x * 60), ...[1, 2, 3, 6, 12].map((x) => x * 3600), ...[1, 2, 5, 10, 20, 50, 100].map((x) => x * 86400), ...[0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].map((x) => x * UNITS[0].year)];
const known = (unit: string) => UNITS.some((table) => unit && Object.hasOwn(table, unit));
/** Whether a word is a unit or a power of ten, and not what is counted: "km", "miles", "million". */
export const isUnit = (word: string): boolean => known(word.toLowerCase().replace(/[.,]$/, "")) || known(word.toLowerCase().replace(/s$/, ""));
const [HOUR, MINUTE] = [/^(?:h|hr|hour)$/, /^(?:m|min|minute)$/];

/** Amounts on one scale, and how to write any other amount on it: in their own unit, or, if they have several, in the one that
 *  fits. `places` are the digits behind the point. */
export function onOneScale(texts: string[], usual = ""): { values: number[]; say: (value: number, places?: number) => string; /** Less of it is better. */ time: boolean; /** Round amounts, where tens are not round: 6 h, 30 min. */ round?: number[] } | { wrong: string; fix: string } {
  const values = inOneUnit(texts, usual);
  if ("wrong" in values) return values;
  const units = [...new Set(texts.flatMap((text) => read(text).amounts.map(({ unit }) => unit)))];
  const time = units.every((unit) => Object.hasOwn(UNITS[0], unit || usual.toLowerCase())) || texts.some((text) => read(text).clock);
  const digits = (value: number, places?: number) => (places === undefined ? String(+value.toPrecision(value >= 100 ? Math.ceil(Math.log10(value + 1)) : 3)) : value.toFixed(places)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const steps = STEPS.map((names, i) => names.map((name) => [name, UNITS[i][name.toLowerCase().replace(/s$/, (s) => (Object.hasOwn(UNITS[i], name.toLowerCase()) ? s : ""))]] as const));
  const table = units.filter(Boolean).length > 1 ? UNITS.findIndex((kind) => units.every((unit) => !unit || Object.hasOwn(kind, unit))) : -1;
  if (table < 0) {
    // as the script writes it: "8 min", "$8", "8%"
    const [, before = "", after = usual] = /^([^\d.]*)[\d.,\s]*\d\s*(\S.*)?$/.exec(texts.find((text) => /[^\d.,\s]/.test(text)) ?? "") ?? [];
    const unit = after ? `${/^[%°"']/.test(after) ? "" : " "}${after}` : "";
    return { values, time, say: (value, places) => `${before}${digits(value, places)}${unit}` };
  }
  return { values, time, round: table === 0 ? ROUND : undefined, say: (value) => {
    const [name, worth] = steps[table].find(([, worth]) => value >= worth * 0.9995) ?? steps[table].at(-1)!;
    const amount = value / worth;
    const [large, times] = amount >= 1e7 ? (["trillion", "billion", "million"] as const).map((word, i) => [word, 1e12 / 1e3 ** i] as const).find(([, times]) => amount >= times)! : ["", 1];
    if (large) return `${digits(amount / times, amount / times < 9.95 ? 1 : 0)} ${large} ${name}`;
    const said = digits(amount, amount < 9.95 && !Number.isInteger(+amount.toFixed(2)) ? 1 : 0);
    return `${said} ${said === "1" ? name.replace(/^(year|day)s$/, "$1") : name}`.trim();
  } };
}

/** The numbers of a chart in one unit, so that "2 h" gets a longer bar than "40 min"; or what about them cannot be known. */
export function inOneUnit(texts: string[], usual = ""): number[] | { wrong: string; fix: string } {
  const all = texts.map(read);
  const common = usual.toLowerCase().replace(/^(\w{2,}[^s])s$/, "$1");
  // 1:02:03 beside 45:00 says that the latter are minutes. Otherwise 1:30 can be a minute and a half, or an hour and a half
  const [clocks, long] = [all.filter((x) => x.clock), all.some((x) => x.clock?.parts.length === 3)];
  const scale = (x: (typeof all)[number]) => {
    const { parts, unit } = x.clock!;
    const first = parts.length === 3 || HOUR.test(unit || common) ? 3600 : long || MINUTE.test(unit || common) ? 60 : clocks.length === texts.length ? 60 : NaN;
    return parts.reduce((sum, part, i) => sum + (part * first) / 60 ** i, 0);
  };
  if (clocks.length) {
    const vague = clocks.find((x) => Number.isNaN(scale(x)));
    const [h, m] = vague?.clock!.parts ?? [];
    if (vague) return { wrong: `"${vague.clock!.said}" can be ${h} h ${m} min or ${h} min ${m} s`, fix: "write it like the others, with units" };
  }
  // "1.200" beside "950" may be 1200, but beside "0.95" it is not
  const numbers = texts.map((text) => NUMBER.exec(text)?.[0] ?? "");
  const dotted = numbers.filter((x) => /^[1-9]\d{0,2}\.\d{3}$/.test(x));
  if (dotted.length && dotted.length < texts.length && !numbers.some((x) => !dotted.includes(x) && /\.\d/.test(x))) return { wrong: `"${dotted[0]}" can be ${dotted[0].replace(".", "")} or ${Number(dotted[0])}`, fix: `write ${dotted[0].replace(".", ",")} or ${+Number(dotted[0]).toFixed(2)}` };

  const units = [...new Set([...all.flatMap(({ amounts }) => amounts.map(({ unit }) => unit || common)), ...(clocks.length && clocks.length < texts.length ? ["s"] : [])])];
  const kind = UNITS.find((table) => units.every((unit) => Object.hasOwn(table, unit)));
  for (const [i, { amounts }] of all.entries()) {
    // "1 h 30 min" is all of it, "10-20 min" is two numbers
    const parts = amounts.map(({ unit }) => (kind && unit ? kind[unit] : NaN));
    if (amounts.length > 1 && !parts.every((worth, j) => worth < (parts[j - 1] ?? Infinity))) return { wrong: `"${texts[i]}" has more than one number, and a bar has one length`, fix: `write one: ${amounts[0].said}` };
  }
  if (units.length < 2 && !clocks.length) return all.map(({ sign, amounts }) => sign * amounts[0].value);
  if (!kind) {
    const [one, other] = units.filter(known);
    return other ? { wrong: `${one} and ${other} have no common scale, so the bars mean nothing`, fix: "give all numbers in one unit, or make it a list" } : all.map(({ sign, amounts }) => sign * amounts[0].value);
  }
  return all.map((x) => x.sign * (x.clock ? scale(x) : x.amounts.reduce((sum, { value, unit }) => sum + value * kind[unit || common], 0)));
}
