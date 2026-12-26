// One QR code from the first picture to the last: covered with tape, taken apart into its 44 numbers, dotted, robbed of a corner. What the phone in
// the film sees is worked out from the squares that are covered, by the rule of the code (14 wrong numbers of 44 can be repaired).
import type { DrawCustom } from "../../narrated-video/scripts/lib/scenes/common.ts";
import { CODE, DOTS, REPAIRS, SIZE, wrongBytes } from "./code.ts";

export const seamless = true;
type Pen = Parameters<DrawCustom>[0];
type Spot = [x: number, y: number];
/** The top left corner of the white card, and the size of one square. */
interface Place { x: number; y: number; u: number }
/** What lies on it: columns under the tape, dots, and whether the middle of one eye, a single square of the small eye, or the middle of the code is covered. */
interface Cover { tape: number; dots: number; corner: number; one: number; logo: number }

const mix = (a: number, b: number, p: number) => a + (b - a) * p;
const move = (a: Place, b: Place, p: number): Place => ({ x: mix(a.x, b.x, p), y: mix(a.y, b.y, p), u: mix(a.u, b.u, p) });
/** With the white rim that a camera needs. */
const WIDE = SIZE + 8;
const [LARGE, SMALL, LEFT, RIGHT]: Place[] = [{ x: 96, y: 66, u: 25 }, { x: 96, y: 66, u: 11 }, { x: 150, y: 60, u: 22 }, { x: 1044, y: 60, u: 22 }];
/** Hardly darker than the paper: a stronger yellow between white squares looks dark to a camera. */
const TAPE = "#FFEFA0";
const DIRT = "#9A6A3F";
const INKS = { message: ["#1C44C2", "#DCE6FF"], spare: ["#955200", "#FFE6B8"], wrong: ["#C2183A", "#FFCCD5"] };
const MESSAGE = 16;
/** A number of which nobody has said yet what it is for. */
const PLAIN = "#66728F";

const NOTHING: Cover = { tape: 0, dots: 0, corner: 0, one: 0, logo: 0 };
const covers = ({ tape, dots, corner, one, logo }: Cover) => (r: number, c: number): boolean =>
  (r > 8 && r < 16 && c + 0.5 >= SIZE - tape) || (corner > 0.9 && r > 1 && r < 5 && c > 1 && c < 5) || (one > 0.9 && r === 18 && c === 18) || (logo > 0.9 && r > 8 && r < 16 && c > 8 && c < 16) || DOTS.slice(0, Math.floor(dots + 0.01)).some(([a, b]) => a === r && b === c);
/** What a camera finds in a square: whatever covers it is bright. */
const seenWith = (cover: Cover) => (r: number, c: number): number => (covers(cover)(r, c) ? 0 : CODE.dark[r][c]);
const squares = (cover: Cover) => Math.min(SIZE, Math.floor(cover.tape + 0.5)) * 7 + Math.floor(cover.dots + 0.01) + (cover.logo > 0.9 ? 49 : 0);
const spoiled = (cover: Cover) => wrongBytes(seenWith(cover));
/** Without its eyes, nobody finds it: tried with both readers. */
const readable = (cover: Cover) => cover.corner < 0.5 && cover.one < 0.5 && spoiled(cover).length <= REPAIRS;

/** The borders between squares of different numbers. */
const BORDERS: [Spot, Spot][] = [];
const byteAt = (r: number, c: number) => CODE.byte[r]?.[c] ?? -1;
for (let r = 0; r <= SIZE; r++) for (let c = 0; c <= SIZE; c++) {
  if (byteAt(r, c) !== byteAt(r - 1, c)) BORDERS.push([[c, r], [c + 1, r]]);
  if (byteAt(r, c) !== byteAt(r, c - 1)) BORDERS.push([[c, r], [c, r + 1]]);
}

interface Shown { message?: number; spare?: number; wrong?: number; borders?: number; /** The picture in the middle steps back. */ hollow?: number; raw?: boolean }
function drawCode(pen: Pen, { x, y, u }: Place, cover: Cover, { message = 0, spare = 0, wrong = 0, borders = 0, hollow = 0, raw = false }: Shown = {}): void {
  const { g } = pen;
  const at = (r: number, c: number): Spot => [x + (c + 4) * u, y + (r + 4) * u];
  const seen = raw ? seenWith(cover) : (r: number, c: number) => CODE.dark[r][c];
  const fill = (color: string, alpha: number, which: (r: number, c: number) => boolean) => {
    if (alpha <= 0) return;
    g.save();
    g.globalAlpha *= alpha;
    g.fillStyle = color;
    g.beginPath();
    for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (which(r, c)) g.rect(...at(r, c), u, u);
    g.fill();
    g.restore();
  };
  pen.box({ x, y, w: WIDE * u, h: WIDE * u }, u, "#FFFFFF");
  fill("#12141C", 1, (r, c) => Boolean(seen(r, c)));
  const bad = new Set(wrong ? spoiled(cover) : []);
  for (const [name, alpha] of [["message", message], ["spare", spare], ["wrong", wrong]] as const) for (const dark of [0, 1]) fill(INKS[name][dark ? 0 : 1], alpha, (r, c) => {
    const byte = byteAt(r, c);
    return byte >= 0 && seen(r, c) === dark && (name === "wrong" ? bad.has(byte) : byte < MESSAGE === (name === "message"));
  });
  const hidden = covers(cover);
  const outline = (color: string, width: number, only?: (r: number, c: number) => boolean) => {
    if (borders <= 0) return;
    g.save();
    g.globalAlpha *= borders;
    [g.strokeStyle, g.lineWidth, g.lineCap] = [color, u * width, "square"];
    g.beginPath();
    for (const [[a, b], [c, d]] of BORDERS) {
      if (only && !only(Math.min(b, SIZE - 1), Math.min(a, SIZE - 1)) && !only(d > b ? b : Math.max(0, b - 1), d > b ? Math.max(0, a - 1) : a)) continue;
      g.moveTo(x + (a + 4) * u, y + (b + 4) * u);
      g.lineTo(x + (c + 4) * u, y + (d + 4) * u);
    }
    g.stroke();
    g.restore();
  };
  outline("#FFFFFF", 0.17);
  if (raw) return;
  const paper = (left: number, top: number, w: number, h: number, dx = 0, dy = 0, flat = false) => {
    const box = { x: x + (left + 4) * u + dx, y: y + (top + 4) * u + dy, w: w * u, h: h * u };
    if (!flat) pen.box({ ...box, x: box.x + 3, y: box.y + 5 }, u * 0.12, "rgba(0,0,0,0.18)");
    pen.box(box, u * 0.12, TAPE);
    return box;
  };
  pen.put(0, 0, {}, () => {
    if (cover.tape > 0.02) paper(SIZE - cover.tape, 9, cover.tape + 5.2, 7);
    if (cover.corner > 0) paper(1.92, 1.92, 3.16, 3.16, -(1 - cover.corner) * 11 * u, 0, true);
    const spots = [...DOTS.slice(0, Math.ceil(cover.dots)).map((spot, i) => ({ spot, k: Math.min(1, cover.dots - i) })), ...(cover.one > 0 ? [{ spot: [18, 18] as Spot, k: cover.one }] : [])];
    for (const { spot, k } of spots) {
      const [px, py] = at(...spot);
      pen.place(px + u / 2, py + u / 2, () => pen.box({ x: -u / 2, y: -u / 2, w: u, h: u }, u * 0.16, TAPE), { scale: 2 - k, alpha: k });
    }
    // which numbers lie under it: as bright as the tape, so that a camera sees no more than before
    if (cover.dots) return;
    fill("#FFDCE2", wrong, (r, c) => hidden(r, c) && bad.has(byteAt(r, c)));
    outline("#D98A9A", 0.09, hidden);
  });
  if (cover.logo > 0) {
    const [px, py] = at(9, 9);
    pen.put(px + 3.5 * u, py + 3.5 * u, { k: mix(1.8, 1, cover.logo), a: cover.logo }, () => {
      pen.box({ x: px, y: py, w: 7 * u, h: 7 * u }, u * 0.9, "#FFFFFF");
      if (hollow > 0) pen.put(0, 0, { a: hollow }, () => pen.box({ x: px, y: py, w: 7 * u, h: 7 * u }, u * 0.9, undefined, pen.look.bad, 6));
      pen.put(px + 3.5 * u, py + 3.5 * u, { a: 1 - 0.88 * hollow }, () => pen.icon("🦖", px + 3.5 * u, py + 3.5 * u, 6 * u, true));
    });
  }
}

/** The phone sees the code as a camera does, and says what it makes of it. */
function drawPhone(pen: Pen, x: number, y: number, cover: Cover, waits = false): void {
  const { look } = pen;
  const [w, h] = [330, 660];
  const works = readable(cover);
  const color = waits ? look.sub : works ? look.good : look.bad;
  pen.box({ x, y, w, h }, 46, "#05070C", "#6B7894", 5);
  pen.box({ x: x + 16, y: y + 16, w: w - 32, h: h - 32 }, 32, "#26304A");
  const u = 7.6;
  const [cx, cy] = [x + (w - WIDE * u) / 2, y + 62];
  drawCode(pen, { x: cx, y: cy, u }, cover, { raw: true });
  // the frame that says: I have got it
  const s = WIDE * u;
  for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const [px, py, dx, dy] = [cx - 8 + a * (s + 16), cy - 8 + b * (s + 16), a ? -46 : 46, b ? -46 : 46];
    pen.line([[px + dx, py], [px, py], [px, py + dy]], { color, width: 8 });
  }
  const box = { x: x + 30, y: y + 372, w: w - 60, h: 200 };
  pen.box(box, 22, waits ? "#1A2236" : works ? "#0F3B2A" : "#46151F");
  pen.block(waits ? "looking ..." : works ? "STILL READABLE" : "no code found", { x: box.x + 14, y: box.y + 10, w: box.w - 28, h: box.h - 20 }, { size: 46, min: 34, lines: 2, align: "center", valign: "middle", weight: 700, color: "#FFFFFF" });
}

const SLIP = "4712";
/** The eight squares of the first number, from top to bottom. */
const FIRST: Spot[] = [];
for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (CODE.byte[r][c] === 0) FIRST.push([r, c]);
const [ROW, COL] = [Math.min(...FIRST.map(([r]) => r)), Math.min(...FIRST.map(([, c]) => c))];
/** They come out of the code, large enough to be counted, and what they make goes to its place among the 44. */
function drawBlock(pen: Pen, { x, y, u }: Place): void {
  const { look } = pen;
  const from = pen.when("block");
  const away = pen.p(pen.when("blocks") + 0.05, 0.6, "inOutCubic");
  if (!pen.past(from) || away === 1) return;
  const out = pen.p(from + 0.45, 0.9, "inOutCubic");
  const [size, left, top] = [mix(u, 84, out), mix(x + (COL + 4) * u, 1010, out), mix(y + (ROW + 4) * u, 150, out)];
  pen.layer = "block";
  pen.put(0, 0, { a: pen.p(from, 0.25) * (1 - away) }, () => {
    const home = { x: x + (COL + 4) * u, y: y + (ROW + 4) * u, w: 2 * u, h: 4 * u };
    pen.box({ x: home.x - 7, y: home.y - 7, w: home.w + 14, h: home.h + 14 }, 8, undefined, look.bad, 9);
    if (!out) return;
    for (const [r, c] of FIRST) pen.box({ x: left + (c - COL) * size, y: top + (r - ROW) * size, w: size, h: size }, 0, CODE.dark[r][c] ? "#12141C" : "#FFFFFF");
    pen.box({ x: left - 7, y: top - 7, w: 2 * size + 14, h: 4 * size + 14 }, 8, undefined, look.bad, 9);
    pen.arrow([1210, 318], [1310, 318], { p: pen.p(from + 1.35, 0.3), color: look.sub, width: 10 });
  });
  const made = pen.enter(from + 1.55);
  if (pen.past(from + 1.55)) pen.put(1420, 318, made, () => {
    // where drawNumbers has the first of them
    const s = mix(168, 33 * 1.55, away);
    const [cx, cy] = [mix(1420, 960 + 16.5 * 1.55, away), mix(318, 50 + 66.5 * 1.55, away)];
    pen.box({ x: cx - s / 2, y: cy - s / 2, w: s, h: s }, mix(26, 11, away), PLAIN);
    pen.put(0, 0, { a: 1 - away }, () => pen.text(String(CODE.values[0]), cx, cy, { size: 84 * (s / 168), weight: 700, family: look.head, color: "#FFFFFF", align: "center" }));
  });
}

/** Copies of a number, and what a vote among them says. */
function drawCopies(pen: Pen): void {
  const { look } = pen;
  const [x, w, h] = [560, 900, 210];
  const gone = pen.p("sent", 0.4);
  const third = pen.enter("three");
  const down = pen.p("three", 0.6, "inOutCubic");
  const splat = (cx: number, cy: number, p: number) => {
    for (const [dx, dy, r] of [[0, 0, 78], [46, -44, 34], [-56, 38, 38], [62, 40, 26], [-50, -50, 24], [84, -8, 14], [-92, -4, 12]]) pen.disc(cx + dx * p, cy + dy * p, r * p, { fill: DIRT });
  };
  const slip = (n: number, y: number, dirty: number) => {
    pen.layer = `copy ${n}`;
    pen.box({ x, y, w, h }, 20, "#FFFFFF");
    pen.text(`copy ${n}`, x + 34, y + h / 2, { size: 38, weight: 600, color: "#5B6478" });
    [...SLIP].forEach((digit, i) => {
      const cx = x + 330 + i * 150;
      if (i === 1 && dirty > 0) splat(cx, y + h / 2, dirty);
      pen.text(i === 1 && dirty > 0.5 ? "9" : digit, cx, y + h / 2 + 4, { size: 140, weight: 700, family: look.head, color: i === 1 && dirty > 0.5 ? "#FFFFFF" : "#12141C", align: "center" });
    });
  };
  const top = (n: number) => mix(230 + n * 260, 90 + n * 260, down);
  pen.put(0, 0, { a: 1 - gone }, () => {
    pen.put(0, 0, pen.enter("two"), () => slip(1, top(0), 0));
    pen.put(0, 0, pen.enter("two"), () => slip(2, top(1), pen.p(pen.when("two") + 1.1, 0.35)));
    pen.put(0, 0, third, () => slip(3, top(2), pen.p("dirt", 0.35)));
    pen.layer = "verdict";
    const [vx, vy] = [1660, 480];
    const verdict = (from: string, until: string, text: string, under: string, color: string) => pen.past(from) && pen.put(vx, vy, { ...pen.enter(from), a: pen.enter(from).a * (1 - pen.p(until, 0.25)) }, () => {
      pen.text(text, vx, vy - 30, { size: 230, weight: 700, family: look.head, color, align: "center" });
      pen.text(under, vx, vy + 130, { size: 46, weight: 600, align: "center" });
    });
    verdict("which", "three", "?", "7 or 9", look.alt);
    const ayes = pen.when("three") + 1.2;
    if (pen.past(ayes)) pen.put(vx, vy, { ...pen.enter(ayes), a: pen.enter(ayes).a * (1 - pen.p("dirt", 0.25)) }, () => {
      pen.text("7", vx, vy - 30, { size: 230, weight: 700, family: look.head, color: look.good, align: "center" });
      pen.text("2 votes to 1", vx, vy + 130, { size: 46, weight: 600, align: "center" });
    });
    verdict("vote", "sent", "9", "2 votes to 1", look.bad);
  });
}

/** Six points; two of them lie, and stand on a false line together with one good point. */
const SENT = [3, 5, 7, 9, 11, 13];
const TRUE = [4, 5, 6, 7, 8, 9];
const CAME = [4, 11, 6, 7, 8, 3];
function drawLine(pen: Pen): void {
  const { look } = pen;
  const [left, step, floor, unit] = [660, 150, 850, 53];
  const at = (n: number, value: number): Spot => [left + n * step, floor - value * unit];
  const quiz = pen.p("fresh", 0.45);
  const shown = pen.p("sent", 0.4) * (1 - pen.p("back", 0.4));
  pen.put(0, 0, { a: shown }, () => {
    pen.layer = "grid";
    for (let v = 0; v <= 14; v += 2) pen.line([at(-0.6, v), at(5.6, v)], { color: look.line, width: 2 });
    const through = (from: Spot, to: Spot, p: number, color: string, dash?: number[]) => pen.line([at(...from), at(...to)], { p, color, width: 10, ...(dash && { dash }) });
    // what is sent
    pen.put(0, 0, { a: 1 - quiz }, () => {
      if (pen.past("line")) through([-0.55, 1.9], [5.45, 13.9], pen.p("line", 0.9, "inOutSine"), look.hi);
      SENT.forEach((value, i) => {
        const cue = i < 2 ? pen.when("sent") + 1.7 + i * 0.7 : pen.when("extra") + 0.5 + (i - 2) * 0.35;
        const [x, y] = at(i, value);
        pen.layer = `sent ${i + 1}`;
        pen.put(x, y, pen.enter(cue), () => {
          pen.disc(x, y, 25, { fill: i < 2 ? look.ink : look.alt });
          pen.text(String(value), x + (i < 2 ? 0 : 0), y - 62, { size: 58, weight: 700, family: look.head, color: i < 2 ? look.ink : look.alt, align: "center" });
        });
      });
    });
    if (!pen.past("fresh")) return;
    // what arrives
    pen.layer = "new";
    const fresh = pen.enter("fresh");
    const said = 1 - pen.p(Math.min(pen.when("down"), pen.when("up")), 0.3);
    if (said > 0) pen.put(at(2.5, 0)[0], 96, { ...fresh, a: fresh.a * said }, () => pen.chip("a new message", at(2.5, 0)[0], 96, { size: 44, align: "center" }));
    if (!pen.past("arrives")) return;
    const [down, up, fix] = [pen.p("down", 0.9, "inOutSine"), pen.p("up", 0.9, "inOutSine"), pen.p("fix", 0.8, "inOutCubic")];
    const again = pen.p("once", 0.9, "inOutSine");
    pen.put(0, 0, { a: quiz }, () => {
      const falling = Math.max(down * (1 - pen.p("up", 0.4)), again);
      if (falling > 0) through([-0.3, 13.6], [5.45, 2.1], falling, look.bad, [26, 20]);
      if (up > 0) through([-0.55, 3.45], [5.45, 9.45], up, look.good);
      CAME.forEach((value, i) => {
        const lie = value !== TRUE[i];
        const [x, y] = at(i, value);
        pen.layer = `point ${"ABCDEF"[i]}`;
        const onFalse = i === 1 || i === 3 || i === 5;
        const ring = falling > 0.9 && !up ? onFalse : false;
        pen.put(x, y, pen.enter(pen.when("arrives") + 0.3 + i * 0.12), () => {
          pen.disc(x, y, 27, { fill: up > 0.6 ? (lie ? look.bad : look.good) : ring ? look.bad : look.ink });
          pen.text(String(value), x, y - 62, { size: 54, weight: 700, family: look.head, color: up > 0.6 && lie ? look.bad : look.ink, align: "center" });
          pen.text("ABCDEF"[i], x, floor + 42, { size: 44, weight: 700, color: look.sub, align: "center" });
        });
        if (lie && fix > 0) {
          const [, home] = at(i, TRUE[i]);
          pen.line([[x, y + (home > y ? 34 : -96)], [x, mix(y, home, fix)]], { color: look.good, width: 6, dash: [12, 12] });
          pen.disc(x, mix(y, home, fix), 25, { stroke: look.good, width: 7, fill: look.bg[0] });
          if (fix > 0.95) pen.text(String(TRUE[i]), x + 58, home + (i === 1 ? 40 : -26), { size: 54, weight: 700, family: look.head, color: look.good, align: "center" });
        }
      });
    });
    pen.layer = "votes";
    const [vx, vy] = [1690, 300];
    if (pen.past("votes")) pen.put(vx, vy, pen.enter("votes"), () => {
      pen.text("3 votes", vx, vy + 120, { size: 64, weight: 700, color: look.bad, align: "center" });
      const four = pen.enter(pen.when("votes") + 1.1);
      pen.put(vx, vy, four, () => pen.text("4 votes", vx, vy, { size: 64, weight: 700, color: look.good, align: "center" }));
    });
    pen.layer = "rule";
    if (pen.past("rule")) pen.put(vx, 640, pen.enter("rule"), () => {
      pen.block("each mistake: 2 spares", { x: vx - 150, y: 520, w: 300, h: 240 }, { size: 50, min: 40, lines: 4, align: "center", valign: "middle", weight: 650 });
    });
  });
}

/** Sixteen points fix a curve of this kind (a polynomial of degree 15); the other 28 lie on it, too. */
const BENDS = [0.05, 0.3, -0.28, 0.2, 0.36, -0.22, -0.18, 0.3, 0.1, -0.26, 0.2, 0.14, -0.2, 0.12, 0.16, -0.14];
const curve = (x: number): number => {
  let [sum, a, b] = [0, 1, x];
  for (const bend of BENDS) [sum, a, b] = [sum + bend * a, b, 2 * x * b - a];
  return sum;
};
function drawCurve(pen: Pen, cover: Cover, missing: number): void {
  const { look } = pen;
  const box = { x: 960, y: 520, w: 850, h: 250 };
  const bad = new Set(spoiled(cover));
  const at = (x: number, off = 0): Spot => [box.x + ((x + 1) / 2) * box.w, box.y + box.h * (0.5 - (curve(x) / 1.7 + off) / 2)];
  const p = pen.p("curve", 1.6, "inOutSine");
  pen.line(Array.from({ length: 201 }, (_, i) => at(i / 100 - 1)), { p, color: look.hi, width: 5 });
  // the message is spread over it
  for (let n = 0; n < 44; n++) {
    const spare = n >= MESSAGE;
    const slot = spare ? [...Array(44).keys()].filter((i) => i % 11 !== 1 && i % 11 !== 4 && i % 11 !== 7 && i % 11 !== 10)[n - MESSAGE] : Math.floor(n / 4) * 11 + (n % 4) * 3 + 1;
    const x = ((slot + 0.5) / 44) * 2 - 1;
    const lies = bad.has(n) ? 1 : 0;
    const [px, py] = at(x, lies * (n % 2 ? 0.45 : -0.45));
    const alpha = Math.min(1, Math.max(0, p * 46 - slot)) * (spare ? 1 - missing : 1);
    if (alpha > 0) pen.put(px, py, { a: alpha }, () => pen.disc(px, py, 11, { fill: lies ? look.bad : spare ? "#F0A53A" : "#7C9BFF" }));
  }
  pen.text("drawn with ordinary numbers; the real code calculates with bytes", box.x, box.y + box.h + 40, { size: 27, weight: 500, color: look.sub });
}

/** The 44 numbers, and a plaster for each pair of extra ones. */
function drawNumbers(pen: Pen, cover: Cover): void {
  const { look } = pen;
  const [x, cell, gap] = [960, 33, 5];
  const step = cell + gap;
  const room = mix(1.55, 1, pen.p("spoil", 0.6, "inOutCubic"));
  pen.g.save();
  pen.g.translate(x, 50);
  pen.g.scale(room, room);
  pen.g.translate(-x, -50);
  const bad = new Set(spoiled(cover));
  const missing = pen.p("hole", 0.5) * (1 - pen.p("repairs", 0.3));
  const one = (n: number, cx: number, cy: number, cue: number) => {
    const p = pen.p(pen.when("blocks") + (n ? 0.35 + n * 0.02 : 0.6), n ? 0.3 : 0.05);
    const own = pen.p(cue, 0.25);
    if (!p) return;
    const away = n >= MESSAGE ? missing : 0;
    const color = bad.has(n) ? INKS.wrong[0] : n < MESSAGE ? "#5C82FF" : "#F0A53A";
    pen.put(cx + cell / 2, cy + cell / 2, { a: p, k: mix(1.6, 1, p) }, () => {
      if (own < 1) pen.box({ x: cx, y: cy, w: cell, h: cell }, 7, PLAIN);
      if (own) pen.put(0, 0, { a: own }, () => pen.box({ x: cx, y: cy, w: cell, h: cell }, 7, away > 0.5 ? undefined : color, away > 0.5 ? look.sub : undefined, away > 0.5 ? 3 : 0));
      if (bad.has(n)) pen.text("×", cx + cell / 2, cy + cell / 2 - 1, { size: 36, weight: 700, color: "#FFFFFF", align: "center" });
    });
  };
  pen.layer = "numbers";
  const [m, s] = [pen.when("message"), pen.when("spare")];
  for (let n = 0; n < MESSAGE; n++) one(n, x + (n % 8) * step, 100 + Math.floor(n / 8) * step, m + n * 0.03);
  for (let n = MESSAGE; n < 44; n++) one(n, x + ((n - MESSAGE) >> 1) * step, 262 + ((n - MESSAGE) % 2) * step, s + (n - MESSAGE) * 0.03);
  pen.put(0, 0, { a: pen.p("message", 0.4) }, () => pen.text("16: the message", x, 72, { size: 34, weight: 650 }));
  pen.put(0, 0, { a: pen.p("spare", 0.4) }, () => pen.text("28 spares", x, 234, { size: 34, weight: 650 }));
  pen.layer = "repairs";
  const used = bad.size;
  for (let i = 0; i < REPAIRS; i++) {
    const cue = pen.when("repairs") + 0.15 + i * 0.05;
    const [cx, cy] = [x + i * step + cell / 2, 366];
    if (pen.past(cue)) pen.put(cx, cy, { ...pen.enter(cue), a: pen.enter(cue).a * (i < used ? 0.22 : 1) }, () => pen.icon("🔧", cx, cy, 36, true));
  }
  // two of them for each mistake
  const pairs = pen.p("pairs", 0.4) * (1 - pen.p("hole", 0.3)) * (1 - pen.p("repairs", 0.3));
  if (pairs) for (let i = 0; i < REPAIRS; i++) {
    const p = pen.p(pen.when("pairs") + 1.2 + i * 0.09, 0.25);
    if (p) pen.put(0, 0, { a: pairs * p }, () => pen.box({ x: x + i * step - 2.5, y: 259.5, w: step, h: step * 2 }, 8, undefined, look.ink, 3));
  }
  pen.g.restore();
}

function drawBalance(pen: Pen, cover: Cover, alpha: number): void {
  const { look } = pen;
  if (alpha <= 0) return;
  const wrong = spoiled(cover).length;
  const [x, y] = [960, 560];
  pen.put(0, 0, { a: alpha }, () => {
    pen.layer = "balance";
    pen.text(String(wrong), x, y, { size: 170, weight: 700, family: look.head, color: wrong > REPAIRS ? look.bad : look.ink });
    pen.text("wrong numbers", x + 4, y + 112, { size: 40, weight: 600 });
    pen.text(wrong > REPAIRS ? "only 14 repairs" : `${REPAIRS} repairs`, x + 4, y + 166, { size: 40, weight: 600, color: wrong > REPAIRS ? look.bad : look.sub });
    const few = cover.one > 0.9 ? "1 square covered" : cover.corner > 0.9 ? "9 squares covered" : "";
    if (few) pen.text(few, x + 4, y + 250, { size: 46, weight: 700, color: look.alt });
  });
}

export const draw: DrawCustom = (pen) => {
  const { look } = pen;
  const end = (name: string) => pen.p(name, 0.45);
  // where the code is
  const small = pen.p("two", 0.9, "inOutCubic") - pen.p("back", 0.9, "inOutCubic");
  const pair = pen.p("both", 0.9, "inOutCubic") - pen.p("whole", 0.9, "inOutCubic");
  const place = move(move(LARGE, SMALL, small), LEFT, pair);
  // what lies on it
  const tape = pen.past("spoil")
    ? (14 * pen.between("spoil", "full", "inOutSine") + pen.p("over", 0.5) - pen.p("third", 0.5)) * (1 - end("clean")) + 14 * (pen.p("both", 0.9, "inOutCubic") - pen.p("whole", 0.5))
    : pen.p("tape", 0.5) * pen.through({ tape: 1, more: 3, five: 4, ten: 9, most: 14, gone: 15 }, { in: 0.45 }) * (1 - pen.p("back", 0.6)) + 4 * (pen.p("lie", 0.8) - pen.p("repairs", 0.3));
  const dots = pen.steps("dots", REPAIRS + 1, 0.11);
  const cover: Cover = { ...NOTHING, tape: Math.max(0, tape), dots: pen.past("both") ? 0 : dots, corner: pen.p("corner", 0.6, "inOutCubic") - pen.p("one", 0.4, "inOutCubic"), one: pen.p(pen.when("one") + 0.4, 0.3) - pen.p("pic", 0.3), logo: pen.p(pen.when("pic") + 0.1, 0.5) };

  const blocks = pen.p("blocks", 0.6) * (1 - end("whole"));
  const inside = end("piece") * (1 - end("whole"));
  const spoils = end("spoils") * (1 - end("whole"));
  const colored = { message: Math.max(Math.min(blocks, end("message")) * (1 - end("both")), inside), spare: Math.max(Math.min(blocks, end("spare")) * (1 - end("both")), inside), borders: Math.max(blocks * (1 - end("both")), inside) };
  drawCode(pen, place, cover, { ...colored, hollow: pen.p(pen.when("logo") + 0.5, 0.4) - pen.p(pen.when("again") - 0.2, 0.4), wrong: Math.max(end("spoil") * (1 - end("both")), spoils) });

  drawBlock(pen, place);

  // the numbers on the right
  const phoneOn = pen.enter("reads");
  const counting = Math.max(0, 1 - end("two"));
  pen.layer = "share";
  if (counting > 0 && pen.past("tape")) pen.put(0, 0, { a: counting * end("tape") }, () => {
    const n = squares(cover);
    pen.text(`${((n / SIZE ** 2) * 100).toFixed(1)} %`, 980, 400, { size: 128, weight: 700, family: look.head, color: readable(cover) ? look.ink : look.bad });
    pen.text(`${n} of 625 squares`, 984, 510, { size: 44, weight: 600, color: look.sub });
  });
  if (pen.past("two") && !pen.past("back")) {
    drawCopies(pen);
    if (pen.past("sent")) drawLine(pen);
  }
  const panel = end("back") * (1 - end("both")) + end("corner");
  if (panel > 0) pen.put(0, 0, { a: Math.min(1, panel) }, () => {
    drawNumbers(pen, cover);
    pen.layer = "curve";
    const bent = pen.p("curve", 0.3) * (1 - pen.p("repairs", 0.3));
    if (bent) pen.put(0, 0, { a: bent }, () => drawCurve(pen, cover, pen.p("hole", 0.5) * (1 - pen.p("lie", 0.4))));
    // which costs what
    pen.layer = "price";
    const price = pen.p("hole", 0.5) * (1 - pen.p("repairs", 0.3));
    if (price) pen.put(0, 0, { a: price }, () => {
      pen.text("missing: costs 1", 960, 866, { size: 46, weight: 650 });
      pen.put(0, 0, { a: pen.p("lie", 0.4) }, () => pen.text("wrong: costs 2", 1420, 866, { size: 46, weight: 650, color: look.alt }));
    });
    drawBalance(pen, cover, end("spoil") * (1 - end("clean")) * (1 - end("third")) + end("dots") + end("zero"));
    pen.layer = "third";
    const third = end("third") * (1 - end("clean"));
    if (third) pen.put(0, 0, { a: third }, () => {
      pen.text("32 %", 960, 500, { size: 110, weight: 700, family: look.head });
      pen.text("of the numbers", 964, 584, { size: 40, weight: 600, color: look.sub });
      pen.text("15.7 %", 960, 710, { size: 110, weight: 700, family: look.head });
      pen.text("of the picture", 964, 794, { size: 40, weight: 600, color: look.sub });
    });
    pen.layer = "few";
    const few = end("clean") * (1 - end("dots"));
    if (few) pen.put(0, 0, { a: few }, () => {
      pen.text("? squares", 960, 560, { size: 110, weight: 700, family: look.head, color: look.alt });
    });
  });

  pen.layer = "phone";
  const phone = Math.max(phoneOn.a * counting, end("spoil") * (1 - end("both")), end("corner"));
  if (phone > 0) pen.put(0, 0, { a: phone, dy: (1 - phone) * 40 }, () => {
    drawPhone(pen, 1494, 110, cover, pen.past("pic") && !pen.past("again"));
    pen.block("as two real readers saw it: jsQR and ZXing", { x: 1494, y: 786, w: 330, h: 80 }, { size: 27, min: 24, lines: 2, align: "center", weight: 550, color: look.sub });
  });
  // what viewers may want to have at hand, before they need it
  pen.layer = "later";
  const later = pen.p(pen.when("reads") + 1.2, 0.5) * (1 - pen.p("five", 0.4));
  if (later) pen.put(0, 0, { a: later }, () => {
    pen.icon("📱", 1010, 690, 62);
    pen.icon("📄", 1084, 690, 62);
    pen.text("to try it later", 1130, 690, { size: 34, weight: 600, color: look.sub });
  });

  // the same code twice: a large piece, and a few dots
  if (pair > 0) {
    pen.put(0, 0, { a: end("both") * (1 - end("whole")) }, () => {
      pen.layer = "second";
      drawCode(pen, RIGHT, { ...NOTHING, dots: REPAIRS + 1 }, { message: inside, spare: inside, borders: inside, wrong: spoils });
      pen.layer = "verdicts";
      const under = pen.enter(pen.when("both") + 0.9);
      for (const [spot, text, color, ink] of [[LEFT, "98 squares: STILL READABLE", look.good, "#04231C"], [RIGHT, "15 squares: nothing", look.bad, "#2A0508"]] as const) {
        const [cx, cy] = [spot.x + (WIDE * spot.u) / 2, 846];
        pen.put(cx, cy, under, () => pen.chip(text, cx, cy, { size: 44, fill: color, ink, align: "center" }));
      }
    });
  }

  // the viewer's own phone
  pen.layer = "you";
  const you = end("whole") * (1 - end("corner"));
  if (you) pen.put(0, 0, { a: you }, () => {
    pen.icon("📄", 1180, 330, 210);
    pen.text("+", 1370, 330, { size: 130, weight: 700, align: "center" });
    pen.icon("📱", 1550, 330, 210);
    pen.block("Cover a small patch, but none of the four eyes", { x: 1010, y: 520, w: 760, h: 220 }, { size: 64, min: 48, lines: 3, align: "center", valign: "middle", weight: 700 });
  });

  // the four that are found first
  pen.layer = "eyes";
  const rings = end("eyes") * (1 - pen.p(pen.when("scan") + 0.2, 0.3)) + end("one") * (1 - end("pic"));
  if (rings) pen.put(0, 0, { a: rings }, () => {
    const u = place.u;
    [[3.5, 3.5, 5.3], [3.5, 21.5, 5.3], [21.5, 3.5, 5.3], [18.5, 18.5, 3.7]].forEach(([r, c, wide], i) => {
      const [cx, cy] = [place.x + (c + 4) * u, place.y + (r + 4) * u];
      if (i < 3 && pen.past("one") && !pen.past("here")) return;
      pen.put(cx, cy, i < 3 && pen.past("one") ? { a: end("here") } : {}, () => pen.disc(cx, cy, wide * u, { stroke: "#0A8F5B", width: 12 }));
      if (i === 3 || !pen.past("here")) return;
      const [here, none] = [pen.enter(pen.when("here") + 0.5 + i * 0.3), pen.enter(pen.when("none") + i * 0.2)];
      if (pen.past("none") && none.a) pen.bubble("No spares!", cx, cy - 3.6 * u, none);
      else if (here.a) pen.bubble("Here!", cx, cy - 3.6 * u, here);
    });
  });
};
