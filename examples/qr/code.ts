// A QR code, version 2 at level H: 25 x 25 squares that hold 44 bytes, 16 with the message and 28 more (ISO/IEC 18004). Made from scratch, so
// that the film knows which square belongs to which byte.
export const SIZE = 25;
export const TEXT = "STILL READABLE";
const [BYTES, MESSAGE] = [44, 16];
export const EXTRA = BYTES - MESSAGE;
/** Two more bytes for every wrong one. */
export const REPAIRS = EXTRA / 2;

// numbers from 0 to 255 that can be added, multiplied and divided without ever leaving that range
const EXP = new Uint8Array(510);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++, x = (x << 1) ^ (x & 128 ? 0x11d : 0)) [EXP[i], EXP[i + 255], LOG[x]] = [x, x, i];
const times = (a: number, b: number) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

/** The message as bytes, with as many more as are asked for. */
function withMore(message: number[], more: number): number[] {
  let divisor = [1];
  for (let i = 0; i < more; i++) divisor = [...divisor, 0].map((x, k) => x ^ times(divisor[k - 1] ?? 0, EXP[i]));
  const rest = [...message, ...Array<number>(more).fill(0)];
  for (let i = 0; i < message.length; i++) {
    const lead = rest[i];
    divisor.forEach((x, k) => (rest[i + k] ^= times(x, lead)));
  }
  return [...message, ...rest.slice(message.length)];
}

const LETTERS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";
function messageOf(text: string): number[] {
  const bits: number[] = [];
  const put = (value: number, length: number) => { for (let i = length - 1; i >= 0; i--) bits.push((value >> i) & 1); };
  put(0b0010, 4);
  put(text.length, 9);
  for (let i = 0; i < text.length; i += 2) {
    const [a, b] = [LETTERS.indexOf(text[i]), i + 1 < text.length ? LETTERS.indexOf(text[i + 1]) : -1];
    if (b < 0) put(a, 6);
    else put(a * 45 + b, 11);
  }
  put(0, Math.min(4, MESSAGE * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  for (let pad = 0xec; bits.length < MESSAGE * 8; pad ^= 0xec ^ 0x11) put(pad, 8);
  return Array.from({ length: MESSAGE }, (_, i) => Number.parseInt(bits.slice(i * 8, i * 8 + 8).join(""), 2));
}

const MASKS: ((r: number, c: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (_, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0, (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0, (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

export interface Code { /** 1 is dark. */ dark: number[][]; /** Which of the 44 bytes a square belongs to, or -1. */ byte: number[][]; /** What the square is worth in it: 128, 64 ... 1. */ worth: number[][]; values: number[]; mask: number }

export function codeOf(text: string, mask: number): Code {
  const grid = <T>(value: T) => Array.from({ length: SIZE }, () => Array<T>(SIZE).fill(value));
  const dark = grid(-1);
  const byte = grid(-1);
  const worth = grid(0);
  const set = (r: number, c: number, value: boolean) => { if (r >= 0 && c >= 0 && r < SIZE && c < SIZE) dark[r][c] = +value; };
  for (const [top, left] of [[0, 0], [0, SIZE - 7], [SIZE - 7, 0]]) for (let r = -1; r < 8; r++) for (let c = -1; c < 8; c++) {
    const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3));
    set(top + r, left + c, ring !== 2 && ring < 4);
  }
  for (let i = 8; i < SIZE - 8; i++) [dark[6][i], dark[i][6]] = [+(i % 2 === 0), +(i % 2 === 0)];
  for (let r = -2; r < 3; r++) for (let c = -2; c < 3; c++) set(18 + r, 18 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
  // which level and which mask, twice
  let format = (0b10 << 3) | mask;
  let rest = format << 10;
  for (let i = 14; i >= 10; i--) if ((rest >> i) & 1) rest ^= 0x537 << (i - 10);
  format = ((format << 10) | rest) ^ 0x5412;
  for (let i = 0; i < 15; i++) {
    const on = Boolean((format >> i) & 1);
    set(i < 6 ? i : i < 8 ? i + 1 : SIZE - 15 + i, 8, on);
    set(8, i < 8 ? SIZE - 1 - i : i < 9 ? 7 : 14 - i, on);
  }
  set(SIZE - 8, 8, true);
  // two columns at a time, up and down in turns
  const all = withMore(messageOf(text), EXTRA);
  let n = 0;
  for (let right = SIZE - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right--;
    for (let i = 0; i < SIZE; i++) for (const c of [right, right - 1]) {
      const r = up ? SIZE - 1 - i : i;
      if (dark[r][c] !== -1) continue;
      const [which, bit] = [n >> 3, n++ & 7];
      if (which < BYTES) [byte[r][c], worth[r][c]] = [which, 128 >> bit];
      dark[r][c] = +(Boolean(which < BYTES && (all[which] >> (7 - bit)) & 1) !== MASKS[mask](r, c));
    }
  }
  return { dark, byte, worth, values: all, mask };
}

/** How badly a mask suits a camera, by the four rules of the standard. */
function penalty({ dark }: Code): number {
  const lines = [...dark, ...dark.map((_, c) => dark.map((row) => row[c]))].map((line) => line.join(""));
  const runs = lines.flatMap((line) => line.match(/0{5,}|1{5,}/g) ?? []).reduce((sum, run) => sum + run.length - 2, 0);
  let blocks = 0;
  for (let r = 1; r < SIZE; r++) for (let c = 1; c < SIZE; c++) blocks += +(dark[r][c] === dark[r - 1][c] && dark[r][c] === dark[r][c - 1] && dark[r][c] === dark[r - 1][c - 1]);
  const like = lines.reduce((sum, line) => sum + [...line.matchAll(/(?=10111010000|00001011101)/g)].length, 0);
  const share = dark.flat().reduce((a, b) => a + b, 0) / SIZE ** 2;
  return runs + blocks * 3 + like * 40 + Math.floor(Math.abs(share * 100 - 50) / 5) * 10;
}
export const CODE = MASKS.map((_, mask) => codeOf(TEXT, mask)).reduce((a, b) => (penalty(b) < penalty(a) ? b : a));

/** Squares that a camera sees wrongly: under something bright, a dark square is lost. */
export type Damage = (r: number, c: number) => boolean;
/** The 44 bytes as they come out. */
export function valuesOf(seen: (r: number, c: number) => number): number[] {
  const values = [...CODE.values];
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (CODE.byte[r][c] >= 0 && seen(r, c) !== CODE.dark[r][c]) values[CODE.byte[r][c]] ^= CODE.worth[r][c];
  return values;
}
/** Which bytes come out wrong. */
export const wrongBytes = (seen: (r: number, c: number) => number): number[] => valuesOf(seen).flatMap((value, i) => (value === CODE.values[i] ? [] : [i]));

/** Fifteen dark squares, each in another byte and far from the others. */
export const DOTS = ((): [number, number][] => {
  const dark = CODE.dark.flatMap((row, r) => row.flatMap((on, c): [number, number][] => (on && CODE.byte[r][c] >= 0 ? [[r, c]] : [])));
  const chosen = [dark.reduce((a, b) => (Math.hypot(b[0] - 12, b[1] - 12) < Math.hypot(a[0] - 12, a[1] - 12) ? b : a))];
  while (chosen.length <= REPAIRS) {
    const used = new Set(chosen.map(([r, c]) => CODE.byte[r][c]));
    const far = ([r, c]: [number, number]) => Math.min(...chosen.map(([a, b]) => Math.hypot(a - r, b - c)));
    chosen.push(dark.filter(([r, c]) => !used.has(CODE.byte[r][c])).reduce((a, b) => (far(b) > far(a) + 1e-9 ? b : a)));
  }
  return chosen;
})();
