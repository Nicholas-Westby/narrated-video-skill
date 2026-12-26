// Busy beavers. Everything here is computed by running the machines: the six steps with two cards, the picture of 47,176,870
// steps with five cards (a line for each moment, a column for each cell of the strip), and the small machines of the gallery,
// each of which really is decided below: it stops, or it repeats itself for ever.
import { type DrawCustom, digits, heading, lots } from "../../narrated-video/scripts/lib/scenes/common.ts";

export const seamless = true;

type Rule = [write: number, move: number, next: number];
/** "1RB1LC_...": for each card what to do on a 0 and on a 1. H is the end. */
const read = (text: string): Rule[][] => text.split("_").map((card) => [card.slice(0, 3), card.slice(3)].map((rule): Rule => [Number(rule[0]), rule[1] === "R" ? 1 : -1, rule.charCodeAt(2) - 65]));
const TWO = read("1RB1LB_1LA1RH");
/** The longest run with five cards. The other machine has the same cards, but where this one says stop, it says: go on with A. */
const CHAMPION = 47_176_870;
const ENDLESS = read("1RB1LC_1RC1RB_1RD0LE_1LA1LD_1RA0LA");

// ---------------------------------------------------------------- forty-seven million steps
/** The strip at many moments: every one of the first 256 steps, then 256 moments for each doubling. */
const LAST = 76_000_000;
const slot = (step: number) => (step < 256 ? Math.floor(step) : 256 + Math.floor(256 * Math.log2(step / 256)));
let strips: { from: number; cells: Uint8Array }[] | undefined;
function history(): NonNullable<typeof strips> {
  if (strips) return strips;
  strips = [];
  const cards = ENDLESS.map((card) => card.map(([write, move, next]) => ({ write, move, next })));
  const tape = new Uint8Array(1 << 16);
  const zero = tape.length - 200;
  let [at, card, low, high] = [zero, 0, zero, zero];
  for (let step = 0, due = 0; step <= LAST; step++) {
    if (step === due) {
      strips.push({ from: low - zero, cells: tape.slice(low, high + 1) });
      // the next moment that has a place of its own
      do due++; while (due > 256 && slot(due) === slot(step));
    }
    const { write, move, next } = cards[card][tape[at]];
    tape[at] = write;
    at += move;
    card = next;
    if (at < low) low = at;
    else if (at > high) high = at;
  }
  return strips;
}
/** The line that is taken out of the picture of the first million steps, where its solid part ends. */
const LINE = 0.62;
const cut = (count: number): number[] => {
  const { cells } = history()[slot(LINE * 1e6)];
  const end = cells.join("").indexOf("00100");
  return [...cells.slice(end - 4, end - 4 + count)];
};
const [WIDE, HIGH] = [560, 400];
/** How much of a dot is ones, on a field that has room for `room` steps from top to bottom. */
const run = (room: number) => {
  const all = history();
  const [from, to] = [-(2.02 * Math.sqrt(room) + 4), Math.max(6, 2 * Math.log2(room) - 4) + 4];
  const each = (to - from) / WIDE;
  return (x: number, y: number): number => {
    const { from: first, cells } = all[Math.min(all.length - 1, slot(((y + 0.5) / HIGH) * room))];
    const a = Math.floor(from + x * each) - first;
    const b = Math.max(a + 1, Math.floor(from + (x + 1) * each) - first);
    if (b <= 0 || a >= cells.length) return 0;
    let ones = 0;
    for (let i = Math.max(0, a); i < Math.min(b, cells.length); i++) ones += cells[i];
    // where the machine has been, there is a faint ground
    return 0.09 + (0.91 * ones) / (b - a);
  };
};

/** Two machines side by side. They do the same, until one of them stops. */
export const pair: DrawCustom = (pen, scene, area) => {
  const { look } = pen;
  const box = heading(pen, scene, area);
  const stop = pen.past("stop");
  const room = Math.round(pen.through({ two: 300, million: 1e6, wait: 1e6, e7: 1e7, stop: CHAMPION }, { log: true }));
  // only the right one goes on
  const further = stop ? Math.round(CHAMPION * (75e6 / CHAMPION) ** pen.p("stop", 9, "linear")) : room;
  const [w, h] = [box.w * 0.47, box.h - 120];
  for (const [i, steps] of [room, further].entries()) {
    const stopped = stop && !i;
    const [x, y] = [box.x + (i ? box.w - w : 0), box.y + h + 62];
    const color = i ? look.alt : look.hi;
    pen.layer = "scenery";
    pen.box({ x, y: box.y, w, h }, 4, look.card, stopped ? look.bad : look.line, stopped ? 7 : 3);
    pen.pixels({ x: x + 4, y: box.y + 4, w: w - 8, h: h - 8 }, WIDE, HIGH, run(steps), { color, key: String(steps), crisp: steps < 500 });
    pen.layer = `count ${i}`;
    pen.text(`${digits(steps)} steps`, x, y, { size: 58, weight: 750, color: stopped ? look.bad : look.ink });
    const says = stopped ? "stopped" : pen.past("never") ? "never stops" : "running";
    pen.text(says, x + w, y, { size: 48, weight: 650, align: "right", color: stopped ? look.bad : says === "running" ? look.sub : look.alt });
    // the only difference between the two
    pen.layer = `card ${i}`;
    if (pen.past("card")) pen.put(x + w / 2, box.y + h / 2, pen.enter(pen.when("card") + i * 0.5), () => {
      const plate = { x: x + w * 0.05, y: box.y + h / 2 - 85, w: w * 0.9, h: 170 };
      const middle = plate.y + 86;
      pen.box(plate, 8, look.bg[0], i ? look.alt : look.bad, 6);
      pen.text("E", plate.x + 70, middle, { size: 110, weight: 800, align: "center", color: i ? look.alt : look.bad });
      const right = plate.x + 140 + pen.text("0: write 1, go right,", plate.x + 140, middle, { size: 42, weight: 600 }) + 12;
      pen.text(i ? "then A" : "stop", right, middle, { size: 42, weight: 850, color: i ? look.alt : look.bad });
    });
  }
  // one line of the picture, which the next scene takes apart
  if (!scene.index && pen.past("line")) pen.box({ x: box.x - 6, y: box.y + h * LINE - 7, w: w + 12, h: 14 }, 5, undefined, look.ink, 5);
};

// ---------------------------------------------------------------- how to read one line: a machine with two cards
interface Moment { at: number; card: number; tape: Map<number, number> }
const small: Moment[] = [{ at: 0, card: 0, tape: new Map() }];
while (small.at(-1)!.card < 2) {
  const { at, card, tape } = small.at(-1)!;
  const [write, move, next] = TWO[card][tape.get(at) ?? 0];
  small.push({ at: at + move, card: next, tape: new Map(tape).set(at, write) });
}

const tick = (t: number, hertz: number, fade: number) => (t < 0 ? 0 : Math.sin(2 * Math.PI * hertz * t) * Math.exp(-t * fade));
/** The clicks of its last five steps: the fifth one stops it. */
export const clicks = {
  seconds: 3,
  wave: (t: number) => [0, 1, 2, 3].reduce((sum, i) => sum + tick(t - 0.25 - i * 0.55, 1250, 60), 0) * 0.5 + tick(t - 2.45, 196, 9) * 0.7 + tick(t - 2.45, 392, 14) * 0.3,
};

export const machine: DrawCustom = (pen, scene, area, view) => {
  const { look } = pen;
  const box = heading(pen, scene, area);
  // the line comes down out of the picture and becomes a strip that can be read
  const open = pen.p("start", 1.1, "inOutCubic");
  if (open < 1) pen.put(box.x + box.w / 2, box.y + box.h / 2, { a: 1 - open }, () => pair(pen, { ...scene, title: "" }, { ...box }, view));
  const [cell, y] = [132, box.y + 128];
  const middle = box.x + box.w / 2;
  // the first step goes with the words, the others follow in a row
  const steps = (pen.past("next") ? 1 : 0) + pen.steps(pen.when("go") + 0.25, 5, 0.55, 0.2);
  const step = Math.ceil(steps);
  const [now, before] = [small[step], small[Math.max(0, step - 1)]];
  const first = !step;
  const head = first ? pen.p("moves", 0.35) : before.at + (now.at - before.at) * (step === 1 ? 1 : 1 - (step - steps));
  const halted = step === small.length - 1;
  pen.layer = "strip";
  const old = cut(11);
  const [wide, tall] = [((box.w * 0.47) / 11) * (1 - open) + cell * open, 14 + (cell - 14) * open];
  const [from, left] = [box.y + (box.h - 120) * LINE, box.x + box.w * 0.235];
  for (let i = -5; i <= 5; i++) {
    const [x, at] = [left + (middle - left) * open + i * wide, from + (y - from) * open];
    // before the small machine begins, there is whatever was in the line
    const bit = !pen.past(pen.when("two cards") + Math.abs(i) * 0.05) ? old[i + 5] : first ? Number(i === 0 && pen.past("writes")) : (now.tape.get(i) ?? 0);
    pen.put(x, at, { a: Math.abs(i) === 5 ? 0.35 : 1 }, () => {
      const gap = 8 * open;
      pen.box({ x: x - wide / 2 + gap / 2, y: at - tall / 2 + gap / 2, w: wide - gap, h: tall - gap }, 4 * open, bit ? look.hi : look.card, look.line, 2);
      if (open > 0.8) pen.text(String(bit), x, at + 2, { size: 64, weight: 700, align: "center", color: bit ? look.hiInk : look.sub });
    });
  }
  const seen = pen.p("two cards", 0.4);
  if (!seen) return;
  pen.layer = "head";
  const hx = middle + head * cell;
  pen.put(hx, y, { a: seen }, () => {
    pen.box({ x: hx - cell / 2 - 6, y: y - cell / 2 - 6, w: cell + 12, h: cell + 12 }, 8, undefined, halted ? look.bad : look.alt, 9);
    pen.shape([[hx - 20, y + cell / 2 + 8], [hx + 20, y + cell / 2 + 8], [hx, y + cell / 2 + 38]], halted ? look.bad : look.alt);
  });
  // the line of a card that is about to be used, or was used last
  const used = step < 2 ? small[step] : before;
  const line = used.tape.get(used.at) ?? 0;
  const [w, h] = [box.w * 0.44, Math.min(320, box.h - 300)];
  TWO.forEach((rules, i) => {
    const [x, top] = [box.x + (i ? box.w - w : 0), box.y + 285];
    pen.layer = `card ${"AB"[i]}`;
    pen.put(x + w / 2, top + h / 2, pen.enter(pen.when("two cards") + i * 0.2), () => {
      pen.card({ x, y: top, w, h }, { active: used.card === i ? 1 : 0 });
      pen.text("AB"[i], x + 86, top + h / 2, { size: 150, weight: 800, family: look.head, align: "center", color: used.card === i ? look.hi : look.sub });
      rules.forEach(([write, move, next], bit) => {
        const at = top + h * (bit ? 0.72 : 0.3);
        if (used.card === i && line === bit && pen.past("reads")) pen.box({ x: x + 175, y: at - 46, w: w - 200, h: 92 }, 6, undefined, look.alt, 5);
        const right = x + 196 + pen.text(`${bit}: write ${write}, go ${move > 0 ? "right" : "left"},`, x + 196, at, { size: 42, weight: 600 }) + 13;
        pen.text(next < 2 ? `then ${"AB"[next]}` : "stop", right, at, { size: 42, weight: next < 2 ? 600 : 850, color: next < 2 ? look.ink : look.bad });
      });
    });
  });
  pen.layer = "count";
  if (step) pen.text(`${step} ${step === 1 ? "step" : "steps"}`, box.x + box.w, box.y + 20, { size: 60, weight: 800, align: "right", color: halted ? look.bad : look.mark });
};

// ---------------------------------------------------------------- all the others
interface Small { rows: Uint8Array[]; stops: boolean }
const [CELLS, ROWS] = [15, 24];
/** Runs a machine until it stops or surely never will: it is in the very same state again, or it does the same again further along. */
function decide(cards: Rule[][]): Small | undefined {
  const tape = new Uint8Array(1200);
  let [at, card, low, high] = [600, 0, 600, 600];
  const [rows, path, seen]: [Uint8Array[], number[], Set<string>] = [[], [], new Set()];
  const records: { side: number; card: number; at: number; step: number; tape: Uint8Array }[] = [];
  // around the cells that it visits first
  const picture = (stops: boolean): Small => {
    const near = path.slice(0, ROWS);
    const left = Math.round((Math.min(...near) + Math.max(...near) - CELLS + 1) / 2);
    return { rows: rows.map((row) => row.slice(left, left + CELLS)), stops };
  };
  for (let step = 0; step < 500; step++) {
    if (rows.length < ROWS) rows.push(tape.slice());
    path.push(at);
    for (const side of [-1, 1]) if (step && (side < 0 ? at < low : at > high)) {
      for (const old of records.toReversed()) {
        if (old.side !== side || old.card !== card) continue;
        // everything that it has touched since then, seen from its place
        const way = path.slice(old.step);
        const reach = side < 0 ? Math.max(...way) - old.at : old.at - Math.min(...way);
        if (Array.from({ length: reach + 1 }, (_, k) => old.tape[old.at - side * k] === tape[at - side * k]).every(Boolean)) return picture(false);
      }
      records.push({ side, card, at, step, tape: tape.slice() });
    }
    [low, high] = [Math.min(low, at), Math.max(high, at)];
    const state = `${card} ${at} ${tape.subarray(low, high + 1).join("")}`;
    if (seen.has(state)) return picture(false);
    seen.add(state);
    const [write, move, next] = cards[card][tape[at]];
    tape[at] = write;
    at += move;
    if (next > 4) return picture(true);
    card = next;
  }
  return undefined;
}
const [ACROSS, DOWN] = [20, 7];
let crowd: Small[] | undefined;
function gallery(): Small[] {
  if (crowd) return crowd;
  const [lot, known, pick]: [() => number, Set<string>, Small[]] = [lots(5), new Set(), []];
  const one = (n: number) => Math.floor(lot() * n);
  while (pick.length < ACROSS * DOWN) {
    const end = one(10);
    const found = decide(Array.from({ length: 5 }, (_, i) => [0, 1].map((bit): Rule => (i * 2 + bit === end ? [1, 1, 7] : [one(2), one(2) * 2 - 1, one(5)]))));
    // those that do something, and no two that look the same
    if (!found || found.rows.length < 18 || found.rows.at(-1)!.reduce((sum, x) => sum + x, 0) < 4) continue;
    const looks = found.rows.join("|");
    if (known.has(looks)) continue;
    known.add(looks);
    pick.push(found);
  }
  return (crowd = pick);
}

export const all: DrawCustom = (pen, _scene, area) => {
  const { look } = pen;
  const [w, h, top] = [area.w / ACROSS, (area.h * 0.76) / DOWN, area.y + area.h * 0.24];
  const [shown, wave, calm] = [pen.between("proof", "all"), pen.between("all", "done"), pen.p("winner", 0.6) * 0.75];
  pen.layer = "scenery";
  const machines = gallery();
  // all of them are one picture for each colour, and the wave shows more and more of it
  const place = (n: number) => ((n % ACROSS) + Math.floor(n / ACROSS) * 0.7) / (ACROSS + DOWN * 0.7);
  machines.forEach(({ rows, stops }, n) => {
    const a = Math.min(1, Math.max(0, shown * 2 - place(n)));
    if (!a) return;
    const [x, y, decided] = [area.x + (n % ACROSS) * w, top + Math.floor(n / ACROSS) * h, wave > place(n)];
    const color = decided ? (stops ? look.bad : look.hi) : look.sub;
    pen.put(x + w / 2, y + h / 2, { a: a * (1 - calm) }, () => {
      pen.box({ x: x + 3, y: y + 3, w: w - 6, h: h - 6 }, 3, look.card, decided ? color : look.line, decided ? 3 : 1);
      pen.pixels({ x: x + 8, y: y + 7, w: w - 16, h: h - 14 }, CELLS, ROWS, (i, j) => rows[j]?.[i] ?? 0, { color, crisp: true });
    });
  });
  pen.layer = "count";
  const y = area.y + area.h * 0.11;
  if (wave && calm < 0.7) pen.put(area.x, y, { a: 1 - calm / 0.75 }, () => {
    const style = { size: 110, weight: 850, family: look.head, color: look.mark };
    pen.text(digits(181_385_789 * wave), area.x, y, style);
    pen.text("machines decided", area.x + pen.width("188,888,888", style) + 40, y + 12, { size: 54, weight: 600 });
    for (const [k, [text, color]] of ([["stops", look.bad], ["never stops", look.hi]] as const).entries()) {
      pen.box({ x: area.x + area.w - 330, y: y - 44 + k * 60, w: 34, h: 34 }, 3, look.card, color, 5);
      pen.text(text, area.x + area.w - 280, y - 26 + k * 60, { size: 42, weight: 600 });
    }
  });
  const crown = pen.p("winner", 0.6, "outBack");
  if (!crown) return;
  pen.layer = "winner";
  const [cx, cy, ch] = [area.x + area.w / 2, area.y + area.h * 0.46, area.h * 0.7];
  const cw = ch * 1.35;
  pen.put(cx, cy, { k: 0.6 + 0.4 * crown, a: Math.min(1, crown) }, () => {
    pen.box({ x: cx - cw / 2, y: cy - ch / 2, w: cw, h: ch }, 6, look.bg[0], look.hi, 8);
    pen.pixels({ x: cx - cw / 2 + 8, y: cy - ch / 2 + 8, w: cw - 16, h: ch - 16 }, WIDE, HIGH, run(CHAMPION), { color: look.hi, key: String(CHAMPION) });
    pen.text(`${digits(CHAMPION)} steps`, cx, cy + ch / 2 + 64, { size: 76, weight: 850, align: "center", color: look.mark });
  });
};

// ---------------------------------------------------------------- six cards
export const tower: DrawCustom = (pen, _scene, area) => {
  const { look } = pen;
  const middle = area.x + area.w / 2;
  const asked = 1 - pen.p(pen.when("tower") - 0.3, 0.4);
  pen.layer = "question";
  if (asked) pen.put(middle, area.y + area.h * 0.45, { a: asked }, () => {
    pen.text("6 cards", middle, area.y + area.h * 0.32, { size: 120, weight: 800, family: look.head, align: "center" });
    pen.text("?", middle, area.y + area.h * 0.62, { size: 330, weight: 800, family: look.head, align: "center", color: look.mark });
  });
  // the first three with the voice, then faster and faster out of the picture
  pen.layer = "scenery";
  const built = pen.steps("tower", 3, 1.05, 0.25) + pen.steps(pen.when("tower") + 3.15, 40, 0.05);
  let [x, y, size] = [area.x + area.w * 0.06, area.y + area.h * 0.8, 230];
  for (let i = 0; i < built && size > 5; i++) {
    const style = { size, weight: 800, family: look.head, color: i % 2 ? look.hi : look.ink };
    pen.put(x, y, { a: Math.min(1, built - i) }, () => pen.text("10", x, y, style));
    x += pen.width("10", style) * 0.98;
    y -= size * 0.52;
    size *= 0.885;
  }
  pen.layer = "high";
  const [tx, ty] = [area.x + area.w * 0.6, area.y + area.h * 0.72];
  if (pen.past("high")) pen.put(tx, ty, pen.enter("high"), () => {
    pen.text("11,010,000", tx, ty, { size: 120, weight: 850, family: look.head, color: look.mark });
    pen.text("tens, one on top of the other", tx, ty + 96, { size: 50, weight: 600 });
  });
};
