// The film shows its own script: left the file that it was made from, read from the disk, with the word in it that is being said. Right what
// that does. Below the file the last build of this very film, in real time: seconds and steps are those of its report.
import { readFileSync } from "node:fs";
import type { DrawCustom, View } from "../../narrated-video/scripts/lib/scenes/common.ts";
import { shownOf } from "../../narrated-video/scripts/lib/scenes/common.ts";

type Pen = Parameters<DrawCustom>[0];
type Rect = { x: number; y: number; w: number; h: number };

export const seamless = true;

const FILE = readFileSync(new URL("skill.md", import.meta.url), "utf8").replaceAll("\r", "").trimEnd().split("\n");
const BUILD = JSON.parse(readFileSync(new URL("build.json", import.meta.url), "utf8")) as { icon: string; says: string; to: number }[];
const DONE = BUILD.at(-1)!.to;

const INK = { page: "#15181F", edge: "#1C1A22", text: "#E9ECF2", dim: "#7B8495", head: "#FFD93D", key: "#8ADCFF", mark: "#FF9DB6", who: "#A2EBBB", bad: "#FF6B6B", good: "#5BE49B" };
const MONO = "JetBrains Mono";
const EDITOR: Rect = { x: 56, y: 56, w: 884, h: 704 };
const BELOW: Rect = { x: 56, y: 782, w: 884, h: 118 };
const PRINT: Rect = { x: 984, y: 56, w: 880, h: 406 };
const DETAIL: Rect = { x: 984, y: 500, w: 880, h: 400 };
const [SIZE, PITCH, LETTER, HEAD, ROWS] = [25, 35.6, 15, 50, 18];

const parts = new Intl.Segmenter("en", { granularity: "grapheme" });
/** A line in letters of one width; an emoji is as wide as two. */
const lettersOf = (line: string) => {
  let cell = 0;
  return [...parts.segment(line)].map(({ segment, index }) => {
    const emoji = /\p{Extended_Pictographic}/u.test(segment);
    const at = { text: segment, index, cell, emoji };
    cell += emoji ? 2 : 1;
    return at;
  });
};

/** What of each line is spoken: the rest is blank. */
const SPOKEN = (() => {
  let part = "top";
  return FILE.map((line, i) => {
    if (part === "top") {
      if (i && line === "---") part = "between";
      return " ".repeat(line.length);
    }
    if (line.startsWith("## ")) part = "options";
    else if (!line && part === "options") part = "said";
    if (part !== "said" || line.startsWith("## ")) return " ".repeat(line.length);
    const blank = (found: string) => " ".repeat(found.length);
    return line.replace(/\]\([^)]*\)/g, blank).replace(/\[/g, " ").replace(/\{[^}]*\}/g, blank).replace(/^\w+: /, blank);
  });
})();

interface Said { row: number; from: number; to: number; s: number; e: number }
const found = new WeakMap<View["plan"], Said[]>();
/** Where each spoken word stands in the file. */
function saidIn({ plan }: View): Said[] {
  let all = found.get(plan);
  if (!all) {
    let [row, col] = [0, 0];
    all = plan.words.filter(({ w }) => w).map(({ w, s, e }) => {
      for (let r = row, c = col; r < SPOKEN.length; r++, c = 0) {
        const at = SPOKEN[r].indexOf(w, c);
        if (at < 0) continue;
        [row, col] = [r, at + w.length];
        return { row: r, from: at, to: at + w.length, s, e };
      }
      throw new Error(`"${w}" stands nowhere in the file after line ${row + 1}`);
    });
    found.set(plan, all);
  }
  return all;
}

const lineOf = (start: string) => FILE.findIndex((line) => line.startsWith(start));
const [COOK, DINO, WALK] = [lineOf("- 👩‍🍳 Cook"), lineOf("- 🦖 Dinosaur"), lineOf("This is a cook.")];
/** The first line that is seen when `row` is in the middle. */
const topOf = (row: number) => Math.max(0, Math.min(FILE.length - ROWS + 1, row - 8));

/** One line, coloured by what it is. */
function write(pen: Pen, line: string, x: number, y: number, kind: { front: boolean; option: boolean }, now?: [number, number], lit = 1): void {
  const letters = lettersOf(line);
  const marks = [...line.matchAll(/\{[^}]*\}?|\]\([^)]*\)/g)].map(({ 0: all, index }) => [index, index + all.length]);
  const colon = kind.front || kind.option ? line.indexOf(":") : -1;
  const speaker = /^[A-Z]\w+: /.exec(line)?.[0].length ?? 0;
  const color = (i: number) => line.startsWith("##") ? INK.head : line === "---" ? INK.dim : colon > 0 ? (i <= colon ? INK.key : INK.text) : line.startsWith("- ") ? INK.text : marks.some(([a, b]) => i >= a && i < b) ? INK.mark : i < speaker ? INK.who : INK.text;
  if (now) {
    const [a, b] = now.map((i) => letters.find(({ index }) => index >= i)?.cell ?? (letters.at(-1)?.cell ?? 0) + 1);
    pen.box({ x: x + a * LETTER - 5, y: y - 16, w: (b - a) * LETTER + 10, h: 33 }, 7, pen.look.hi);
  }
  // letters of one colour are written together
  let run = { text: "", cell: 0, color: "" };
  const close = () => run.text.trim() && pen.text(run.text, x + run.cell * LETTER, y, { size: SIZE, weight: 600, family: MONO, color: run.color, alpha: lit });
  for (const { text, index, cell, emoji } of letters) {
    const own = now && index >= now[0] && index < now[1] ? "#FFFFFF" : color(index);
    if (emoji || own !== run.color) {
      close();
      run = { text: "", cell, color: own };
    }
    if (emoji) {
      pen.icon(text, x + (cell + 1) * LETTER, y, 29, true, false);
      run = { text: "", cell: cell + 2, color: own };
    } else run.text += text;
  }
  close();
}

/** Something that is typed, or typed over, letter by letter. */
const typed = (pen: Pen, text: string, from: number, every = 0.05) => text.slice(0, Math.floor(pen.steps(from, text.length, every, 0.001) + 1e-6));

/** The file in its window. */
function editor(pen: Pen, view: View, box: Rect, a = 1): void {
  if (a <= 0) return;
  const { clock } = pen;
  const said = saidIn(view);
  pen.put(box.x + box.w / 2, box.y + box.h / 2, { a, dx: -(1 - a) * 260 }, () => {
    pen.layer = "scenery";
    pen.box({ x: box.x + 8, y: box.y + 9, w: box.w, h: box.h }, 26, INK.edge);
    pen.box(box, 26, INK.page, INK.edge, 5);
    for (const [i, color] of ["#FF6B6B", "#FFD93D", "#5BE49B"].entries()) pen.disc(box.x + 34 + i * 28, box.y + 28, 8, { fill: color });
    pen.text("skill.md", box.x + box.w / 2, box.y + 29, { size: 24, weight: 600, family: MONO, color: INK.dim, align: "center" });
    pen.text(`${FILE.length} lines`, box.x + box.w - 28, box.y + 29, { size: 21, weight: 500, family: MONO, color: INK.dim, align: "right" });

    const [cook, dino, walk, self, danse, hop, big] = ["cook", "dino", "walk", "self", "danse", "hop", "big"].map((name) => pen.when(name));
    // what is pointed at comes into the middle, and from there on the file goes along with the voice
    const lines = said.flatMap((word, i) => (word.s > self - 0.2 && (word.s < danse - 0.5 || word.s > big + 2.4) && word.row !== said[i - 1]?.row ? [{ t: word.s - 0.25, row: word.row }] : []));
    const stops = [{ t: 0, row: COOK }, { t: self - 0.3, row: said.find(({ s }) => s >= self - 0.05)!.row }, ...lines, { t: danse - 0.6, row: WALK }, { t: hop - 0.2, row: WALK }, { t: big - 0.3, row: DINO }].sort((x, y) => x.t - y.t);
    const scroll = stops.reduce((at, { t, row }, i) => (i ? at + (topOf(row) - topOf(stops[i - 1].row)) * pen.p(t, 0.55, "inOutCubic") : at), topOf(stops[0].row));

    const now = said.findLast(({ s }) => clock.past(s - 0.04));
    const lit = now && !clock.past(now.e + 0.5) ? now : undefined;
    // the sentence that Ed puts in
    const extra = pen.p(danse - 0.15, 0.25, "inOutCubic") * (1 - pen.p(big - 0.3, 0.25, "inOutCubic"));
    const word = clock.past(hop) ? typed(pen, "hop", hop + 0.05, 0.09) : "danse";
    const typo = clock.past(hop) ? `{Dinosaur: ${word}}` : typed(pen, "{Dinosaur: danse}", danse, 0.05);
    const x = box.x + 78;
    pen.clip({ x: box.x + 4, y: box.y + HEAD, w: box.w - 8, h: box.h - HEAD - 8 }, () => {
      const y = (row: number) => box.y + HEAD + 8 + (row - scroll + 0.5) * PITCH;
      let part = "top";
      for (const [row, line] of FILE.entries()) {
        if (line.startsWith("## ")) part = "options";
        else if (!line && part === "options") part = "said";
        const at = y(row + (row > WALK ? extra : 0));
        if (row === WALK && extra) {
          const own = y(row + 1);
          pen.put(x, own, { a: extra }, () => {
            pen.box({ x: box.x + 8, y: own - PITCH / 2, w: box.w - 16, h: PITCH }, 0, "rgba(255,255,255,.1)");
            const wrong = pen.past("no") && !clock.past(hop);
            pen.text(typo, x, own, { size: SIZE, weight: 700, family: MONO, color: wrong ? INK.bad : clock.past(hop + 0.5) ? INK.good : INK.mark });
            if (wrong) {
              const [a, b] = [x + 11 * LETTER, x + 16 * LETTER];
              pen.line(Array.from({ length: 21 }, (_, i): [number, number] => [a + ((b - a) * i) / 20, own + 16 + (i % 2 ? 4 : 0)]), { p: pen.p("no", 0.3), color: INK.bad, width: 3 });
            }
          });
        }
        if (at < box.y + HEAD - PITCH || at > box.y + box.h + PITCH) continue;
        const pointed = Math.max(...[[COOK, cook, dino], [DINO, dino, walk], [DINO, big, big + 6]].map(([n, from, to]) => (n === row ? pen.p(from - 0.1, 0.2) * (1 - pen.p(to - 0.1, 0.2)) : 0)));
        if (pointed) pen.put(x, at, { a: pointed }, () => pen.box({ x: box.x + 8, y: at - PITCH / 2, w: box.w - 16, h: PITCH }, 0, "rgba(255,217,61,.24)"));
        pen.text(String(row + 1), box.x + 58, at, { size: 19, weight: 500, family: MONO, color: pointed ? INK.head : "#596273", align: "right" });
        const larger = row === DINO && clock.past(big + 0.5) ? line.replace(/[\d.]+$/, typed(pen, "3.2", big + 0.5, 0.12)) : line;
        write(pen, larger, x, at, { front: part === "top", option: part === "options" }, lit?.row === row ? [lit.from, lit.to] : undefined);
        // the mark that lets him walk
        if (row === WALK) {
          const p = pen.p(walk - 0.1, 0.25) * (1 - pen.p(self - 0.4, 0.25));
          const from = line.indexOf("{Dinosaur");
          if (p) pen.put(x, at, { a: p }, () => pen.box({ x: x + from * LETTER - 6, y: at - 17, w: 16 * LETTER + 14, h: 35 }, 8, undefined, INK.head, 3));
        }
      }
    });
  });
}

/** The last build of this film, second by second. */
function build(pen: Pen): void {
  const from = pen.when("build");
  if (!pen.past(from - 0.1)) return;
  const { clock } = pen;
  // only as often as something can be seen of it
  const t = Math.floor(clock.t * 5 + 1e-6) / 5;
  clock.past(t + 0.2 + 1e-4);
  const done = clock.past(DONE);
  const at = BUILD.findIndex(({ to }) => t < to);
  const { icon, says } = BUILD[at] ?? { icon: "✅", says: "done: voice, pictures, checks" };
  pen.layer = "build";
  pen.put(BELOW.x + BELOW.w / 2, BELOW.y + BELOW.h / 2, { ...pen.enter(from - 0.1), k: pen.enter(from - 0.1).k * (1 + 0.05 * Math.sin(Math.PI * pen.p(DONE, 0.5, "linear"))) }, () => {
    pen.box({ x: BELOW.x + 8, y: BELOW.y + 9, w: BELOW.w, h: BELOW.h }, 22, INK.edge);
    pen.box(BELOW, 22, done ? "#0F3B2A" : "#262B36", INK.edge, 5);
    pen.text("$ nv build skill.md", BELOW.x + 28, BELOW.y + 32, { size: 26, weight: 600, family: MONO, color: INK.dim });
    pen.text(done ? "" : "the last build, in real time", BELOW.x + BELOW.w - 28, BELOW.y + 32, { size: 26, weight: 500, color: INK.dim, align: "right" });
    pen.icon(icon, BELOW.x + 50, BELOW.y + 78, 46, true, false);
    pen.text(says, BELOW.x + 88, BELOW.y + 79, { size: 30, weight: 700, color: done ? INK.good : INK.text });
    const clocked = Math.floor(Math.min(DONE, t));
    pen.text(`0:${String(clocked).padStart(2, "0")}`, BELOW.x + BELOW.w - 28, BELOW.y + 79, { size: 40, weight: 700, family: MONO, color: done ? INK.good : INK.head, align: "right" });
  });
}

/** What the lines do: the first scene once more, or the one with the larger dinosaur. `k` is 1 when it fills the picture. */
function print(pen: Pen, view: View): (name: string) => Rect | undefined {
  const { clock } = pen;
  const [first, large] = view.video.scenes.filter(({ kind }) => kind === "stage");
  const dinosaur = first.items.find(({ label }) => label === "Dinosaur")!;
  const [walks, hops] = ["to", "hop"].map((verb) => dinosaur.acts.find((act) => act.verb === verb)!.t);
  const [out, cook, walk, track, come, hop, big, only, race] = ["out", "cook", "walk", "track", "come", "hop", "big", "only", "race"].map((name) => pen.when(name));
  // he comes at the very word
  const word = saidIn(view).filter(({ s }) => s > come).find(({ row, from }) => FILE[row].slice(from).startsWith("dinosaur."))!.s;
  /** Which second of the first scene is seen from when on; it goes on up to `end`. */
  const takes = [
    { t: 0, from: first.end - 0.05, end: first.end - 0.05 },
    { t: cook - 0.1, from: first.start + 0.1, end: first.start + 0.1 },
    { t: walk + 0.1, from: walks - 0.1, end: first.end - 0.05 },
    { t: track - 0.2, from: first.start + 0.1, end: first.start + 0.1 },
    { t: word - 0.12, from: walks, end: hops - 0.1 },
    { t: hop + 0.45, from: hops - 0.05, end: first.end - 0.05 },
  ];
  const i = takes.findLastIndex(({ t }) => clock.past(t));
  const at = ({ t, from, end }: (typeof takes)[number]) => {
    if (clock.past(t + end - from)) return end;
    clock.live();
    return Math.min(end, from + clock.t - t);
  };
  const shown = shownOf(pen);
  const late = clock.past(large.end - 0.5);
  // out of the full picture, and into it again
  const k = late ? 1 - pen.p(only + 0.05, 0.9, "inOutCubic") : 1 - pen.p(out - 0.05, 1.1, "inOutCubic") + pen.p(big + 1.4, large.start - big - 1.6, "inOutCubic");
  const mix = (a: number, b: number) => a + (b - a) * k;
  const r = { x: mix(PRINT.x, 0), y: mix(PRINT.y, 0), w: mix(PRINT.w, pen.W), h: mix(PRINT.h, pen.H) };
  const cut = { y: mix(shown.y, 0), h: mix(shown.h, pen.H) };
  let drawn: ReturnType<View["still"]>["drawn"] = [];
  const lay = (scene: typeof first, t: number, a: number) => {
    if (a <= 0) return;
    const still = view.still({ of: scene.index, from: scene.start, t }, t, k > 0.4 ? 1 : 0.5, false);
    const s = still.picture.width / pen.W;
    drawn = still.drawn;
    pen.g.save();
    pen.g.globalAlpha *= a;
    pen.g.imageSmoothingQuality = "high";
    pen.g.drawImage(still.picture as unknown as CanvasImageSource, 0, cut.y * s, pen.W * s, cut.h * s, r.x, r.y, r.w, r.h);
    pen.g.restore();
  };
  const gone = pen.p(race - 0.1, 0.35);
  if (gone === 1) return () => undefined;
  pen.layer = "print";
  pen.put(r.x + r.w / 2, r.y + r.h / 2, { a: 1 - gone, k: 1 - gone * 0.1 }, () => {
    if (k < 1) pen.box({ x: r.x + 8, y: r.y + 9, w: r.w, h: r.h }, 26, INK.edge);
    pen.clip(r, () => {
      if (late) return lay(large, large.end - 0.05, 1);
      const grown = pen.p(big + 1, 0.35, "inOutSine");
      const fresh = i ? pen.p(takes[i].t, 0.25, "linear") : 1;
      if (fresh < 1) lay(first, takes[i - 1].end, 1);
      if (grown < 1) lay(first, at(takes[i]), fresh);
      lay(large, large.start + 0.1, grown);
    });
    if (k < 1) pen.box(r, 0, undefined, INK.edge, 5 * (1 - k) + 0.01);
  });
  return (name) => {
    const it = drawn.find(({ text, alpha }) => text === name && alpha > 0.05);
    const s = r.w / pen.W;
    return it && { x: r.x + it.x * s, y: r.y + (it.y - cut.y) * (r.h / cut.h), w: it.w * s, h: it.h * s };
  };
}

/** From a line of the file to what it has made. */
function pointers(pen: Pen, at: (name: string) => Rect | undefined): void {
  const [cook, dino, walk] = ["cook", "dino", "walk"].map((name) => pen.when(name));
  const row = (n: number) => EDITOR.y + HEAD + 8 + (n - topOf(COOK) + 0.5) * PITCH;
  const one = (n: number, x: number, from: number, to: number, end: [number, number], bend: number) => {
    const a = 1 - pen.p(to - 0.1, 0.25);
    if (!pen.past(from) || !a) return;
    pen.put(end[0], end[1], { a }, () => pen.arrow([EDITOR.x + 78 + x * LETTER, row(n)], end, { p: pen.p(from, 0.5), bend, color: pen.look.hi, width: 8 }));
  };
  pen.layer = "scenery";
  const her = at("Cook");
  if (her) one(COOK, 16, cook + 0.1, dino, [her.x - 26, her.y - 70], -0.16);
  one(DINO, 33, dino + 0.1, walk + 0.2, [PRINT.x + PRINT.w - 336, PRINT.y + PRINT.h + 42], 0.05);
  const waits = pen.p(dino + 0.6, 0.25) * (1 - pen.p(walk, 0.2));
  if (waits) pen.put(PRINT.x + PRINT.w - 150, PRINT.y + PRINT.h + 38, { a: waits }, () => pen.chip("still outside, at 115", PRINT.x + PRINT.w - 10, PRINT.y + PRINT.h + 40, { size: 26, align: "right" }));
}

/** The words of the voice as they run past the present moment: each as long as it was spoken. */
function track(pen: Pen, view: View): void {
  const [from, come, danse] = ["track", "come", "danse"].map((name) => pen.when(name));
  const [comes, goes] = [pen.p(from - 0.1, 0.4), pen.p(danse - 0.9, 0.3)];
  if (!comes || goes === 1) return;
  const t = pen.clock.live();
  const [fast, box] = [330, { x: DETAIL.x, y: DETAIL.y + 60, w: DETAIL.w, h: 190 }];
  const now = box.x + box.w * 0.36;
  const x = (s: number) => now + (s - t) * fast;
  pen.layer = "track";
  pen.put(box.x + box.w / 2, box.y + box.h / 2, { a: comes * (1 - goes), dy: 40 * (1 - comes) }, () => {
    pen.box({ x: box.x + 8, y: box.y + 9, w: box.w, h: box.h }, 22, INK.edge);
    pen.box(box, 22, "#FFFFFF", INK.edge, 5);
    pen.layer = "scenery";
    pen.clip({ x: box.x + 4, y: box.y - 90, w: box.w - 8, h: box.h + 86 }, () => {
      for (let s = Math.ceil((t - 1.4) * 10) / 10; x(s) < box.x + box.w; s += 0.1) {
        const whole = Math.abs(s - Math.round(s)) < 0.01;
        pen.line([[x(s), box.y + box.h - (whole ? 66 : 20)], [x(s), box.y + box.h - 6]], { color: whole ? INK.edge : "#C9CDD6", width: whole ? 4 : 2 });
        if (whole) pen.text(`0:${String(Math.round(s)).padStart(2, "0")}`, x(s) + 12, box.y + box.h - 44, { size: 32, weight: 700, family: MONO });
      }
      for (const { row, from, to, s, e } of saidIn(view)) {
        if (x(e) < box.x - 60 || x(s) > box.x + box.w + 60) continue;
        const own = t >= s - 0.02 && t < e;
        const r = { x: x(s) + 2, y: box.y + 26, w: (e - s) * fast - 4, h: 74 };
        pen.box(r, 12, own ? pen.look.hi : t >= e ? "#FFE48A" : "#EEF0F5", INK.edge, 3);
        const text = FILE[row].slice(from, to);
        pen.label(text, r.x + r.w / 2, r.y + r.h / 2, 32, { fit: r.w - 12, color: own ? "#FFFFFF" : INK.edge });
        if (text === "dinosaur." && s > come) pen.icon("🦖", x(s) + 26, box.y - 24, 84, true);
      }
    });
    pen.line([[now, box.y - 16], [now, box.y + box.h + 16]], { color: pen.look.hi, width: 6 });
    pen.chip("now", now, box.y + box.h + 36, { size: 26, align: "center" });
  });
}

/** The real answer of the checks. */
function inspector(pen: Pen): void {
  const [no, hop, big] = ["no", "hop", "big"].map((name) => pen.when(name));
  const a = pen.p(no, 0.2) * (1 - pen.p(big - 0.1, 0.3));
  if (!a) return;
  const right = pen.clock.past(hop + 0.45);
  const box = { x: DETAIL.x, y: DETAIL.y + 10, w: DETAIL.w, h: 340 };
  pen.layer = "scenery";
  pen.put(box.x + box.w / 2, box.y + box.h / 2, { ...pen.enter(no), a }, () => {
    pen.box({ x: box.x + 8, y: box.y + 9, w: box.w, h: box.h }, 22, INK.edge);
    pen.box(box, 22, INK.page, right ? INK.good : INK.bad, 6);
    const line = (text: string, x: number, y: number, color: string) => pen.text(text, box.x + x, box.y + y, { size: 26, weight: 600, family: MONO, color });
    if (right) {
      line("ok", 40, 60, INK.good);
      line("0 errors", 88, 60, INK.text);
    } else {
      line(`E mark skill.md:${WALK + 2}`, 40, 56, INK.bad);
      line('{Dinosaur: danse}: no action "danse"', 40, 100, INK.text);
    }
    line("Fix: actions:", 40, 152, right ? "#596273" : INK.key);
    const all = ["to into say swap becomes count", "stamp hop shake pulse spin", "glow dim grow shrink show hide"];
    all.forEach((text, i) => line(text, 40, 198 + i * 46, right ? "#596273" : INK.text));
    // the one that Ed takes
    const lit = pen.p(hop - 0.1, 0.25);
    if (lit) {
      const [x, y] = [box.x + 40 + 6 * 15.6, box.y + 198 + 46];
      pen.put(x + 23, y, { a: lit, k: 1 + 0.2 * Math.sin(Math.PI * pen.p(hop, 0.4)) }, () => {
        pen.box({ x: x - 9, y: y - 20, w: 65, h: 40 }, 9, INK.good);
        pen.text("hop", x, y, { size: 26, weight: 800, family: MONO, color: INK.page });
      });
    }
    pen.icon(right ? "😌" : "🧐", box.x + box.w - 96, box.y + box.h - 86, 130, true);
  });
}

/** Two who began at the same time, as far as they are now. */
function lanes(pen: Pen, view: View, top: number, from: number): void {
  const { look } = pen;
  pen.layer = "lanes";
  const t = Math.floor(pen.clock.t * 10 + 1e-6) / 10;
  pen.clock.past(t + 0.1 + 1e-4);
  const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  for (const [i, [icon, name, s, color]] of ([["🖥️", "making me (last build)", Math.min(t, DONE), look.good], ["👀", "watching me", t, look.hi]] as const).entries()) {
    const y = top + 46 + i * 156;
    pen.icon(icon, PRINT.x + 34, y, 58, true);
    pen.text(name, PRINT.x + 78, y, { size: 42, weight: 700 });
    const told = i ? 0 : Math.sin(Math.PI * pen.p(pen.when("took") + 0.3, 0.6, "linear"));
    pen.place(PRINT.x + 870 - 50, y, () => pen.text(time(s), 50, 0, { size: 46, weight: 700, align: "right" }), { scale: 1 + 0.3 * told });
    pen.box({ x: PRINT.x + 10, y: y + 40, w: Math.max(44, 860 * (s / view.plan.duration) * pen.p(from, 0.7)), h: 44 }, 22, color, INK.edge, 4);
    // whoever looks at the two clocks sees there which one has stopped
    if (!i && pen.past("bell")) pen.put(PRINT.x + 640, y, pen.enter("bell"), () => pen.chip("done", PRINT.x + 640, y, { size: 40, icon: "✅", fill: look.good, ink: "#FFFFFF", align: "center" }));
  }
}

/** Who was first; and what is left to write. */
function result(pen: Pen, view: View): void {
  const [track, only, race, gone] = ["track", "only", "race", "gone"].map((name) => pen.when(name));
  const { look } = pen;
  // both of them run already while the question is asked
  const asked = pen.when("build") + 1.2;
  const a = 1 - pen.p(track - 0.4, 0.3);
  if (pen.past(asked) && a) pen.put(DETAIL.x, DETAIL.y, { ...pen.enter(asked), a: a * pen.enter(asked).a }, () => lanes(pen, view, DETAIL.y + 24, asked));
  if (!pen.past(only) || pen.past(gone)) return;
  // and once more shortly before one of them gets there
  if (pen.past(race)) pen.put(PRINT.x, PRINT.y, pen.enter(race), () => lanes(pen, view, PRINT.y, race));
  // this one is no film like most
  pen.layer = "note";
  if (pen.past(race)) pen.put(PRINT.x, PRINT.y, pen.enter(race + 0.3), () => pen.text("Most films need only a text. This one also has skill.ts.", PRINT.x + 10, PRINT.y + 372, { size: 30, weight: 600, color: look.sub }));
  meal(pen, only + 0.7);
}

/** Five heaps with a fifth each. One dot stands for a hundred tokens, and whoever counts gives the time for the bites. */
function meal(pen: Pen, from: number): void {
  if (!pen.past(from)) return;
  const { look } = pen;
  const bites = ["one", "two", "three", "four"].map((name) => pen.when(name));
  const [ground, pitch, wide] = [DETAIL.y + 322, 17.5, 152];
  const middle = (heap: number) => DETAIL.x + 78 + heap * wide;
  const gulps = bites.map((t) => pen.p(t - 0.02, 0.16, "linear"));
  // his toes stand on the right of the heap that is next, and he bends down to it over them
  const [size, reach, high] = [250, 175, 70];
  const stops = [{ t: from, x: pen.W + 150 }, ...bites.map((t, i) => ({ t: t - 0.12, x: middle(4 - i) + reach }))];
  const x = stops.slice(1).reduce((at, { t, x }, i) => at + (x - stops[i].x) * pen.p(i ? bites[i - 1] + 0.12 : from, t - (i ? bites[i - 1] + 0.12 : from), "inOutSine"), stops[0].x);
  const bend = Math.max(...bites.map((t) => pen.p(t - 0.14, 0.14, "inOutSine") * (1 - pen.p(t + 0.06, 0.16, "inOutSine"))));
  pen.layer = "scenery";
  pen.put(DETAIL.x + 440, ground, pen.enter(from), () => pen.line([[DETAIL.x + 4, ground], [DETAIL.x + 876, ground]], { color: INK.edge, width: 4 }));
  pen.layer = "tokens";
  const told = gulps.reduce((sum, p) => sum - 3275 * p, 16400);
  const all = gulps[3] === 1;
  pen.put(DETAIL.x, DETAIL.y, pen.enter(from), () => {
    pen.text(`${(Math.round(told / 100) * 100).toLocaleString("en")} tokens`, DETAIL.x + 10, DETAIL.y + 6, { size: 56, weight: 700 });
    pen.text(all ? "to write the same film with this skill" : "to write a film without this skill", DETAIL.x + 10, DETAIL.y + 62, { size: 40, weight: 700 });
    const over = pen.p(pen.when("race") - 0.1, 0.3);
    if (over < 1) pen.text("one test: the same request, the same model, one run each", DETAIL.x + 10, DETAIL.y + 380, { size: 27, weight: 600, color: look.sub, alpha: 1 - over });
    for (let heap = 0; heap < 5; heap++) {
      const p = heap ? gulps[4 - heap] : 0;
      if (p === 1) continue;
      let n = 0;
      for (let row = 0; row < 6; row++) for (let i = 0; i < 8 - row; i++) {
        // 164 of them, not 165
        if (heap === 4 && ++n === 33) continue;
        const [a, b] = [middle(heap) + (i - (7 - row) / 2) * pitch, ground - 12 - row * (pitch - 2)];
        pen.disc(a + (middle(heap) - a) * p, b + (ground - high - b) * p, 8 * (1 - 0.7 * p), { fill: heap ? "#47424F" : look.hi });
      }
    }
  });
  pen.layer = "dinosaur";
  const hops = pen.past(bites[3] + 0.2) ? 0 : Math.abs(Math.sin((x / 58) * Math.PI)) * 9 * (1 - bend);
  pen.place(x, ground - hops, () => pen.icon("🦖", 45, -size * 0.46, size), { angle: -0.95 * bend });
}

/** The key that ends it all, and what an empty file is good for. */
function ending(pen: Pen): boolean {
  const [key, gone, prompt] = ["key", "gone", "prompt"].map((name) => pen.when(name));
  if (!pen.past(gone)) {
    const p = pen.enter(key);
    if (!pen.past(key)) return false;
    const down = pen.p(gone - 0.12, 0.1);
    const [x, y] = [DETAIL.x + 726, DETAIL.y + 316];
    pen.layer = "key";
    pen.put(x, y, p, () => {
      pen.box({ x: x - 126, y: y - 40, w: 252, h: 112 }, 24, INK.edge);
      pen.box({ x: x - 126, y: y - 54 + down * 13, w: 252, h: 106 }, 24, "#FFFFFF", INK.edge, 6);
      pen.label("Delete", x, y + down * 13, 48, { fit: 216 });
      pen.icon("👇", x + 40, y - 108 + 8 * Math.sin(pen.clock.live() * 5) + down * 34, 92, true);
    });
    return false;
  }
  // nothing is left but the file, and there is nothing in it
  pen.layer = "scenery";
  pen.g.fillStyle = INK.page;
  pen.g.fillRect(0, 0, pen.W, pen.H);
  const puff = pen.p(gone, 0.7);
  if (puff < 1) pen.put(pen.W / 2, pen.H / 2 - 60, { a: 1 - puff, k: 0.7 + puff * 0.8 }, () => pen.icon("💨", pen.W / 2, pen.H / 2 - 60, 320, true));
  pen.layer = "prompt";
  const [size, x, y] = [84, 250, 430];
  const text = typed(pen, "Make me a film about ", prompt, 0.07);
  pen.text("1", x - 70, y, { size: 44, weight: 500, family: MONO, color: "#596273", align: "right" });
  const w = pen.width("M", { size, weight: 700, family: MONO });
  if (text.trim()) pen.text(text, x, y, { size, weight: 700, family: MONO, color: INK.text });
  // the cursor blinks, twice in a second when nobody types
  const beat = Math.floor((pen.clock.t - gone) / 0.5 + 1e-6);
  pen.clock.past(gone + (beat + 1) * 0.5);
  const types = pen.past(prompt) && !pen.clock.past(prompt + 1.6);
  if (types || beat % 2 === 0) pen.box({ x: x + text.length * w + 4, y: y - 54, w: 12, h: 108 }, 3, pen.look.bg[0]);
  // somebody has got away, and knows what the next one should be about
  const [back, soup] = ["back", "soup"].map((name) => pen.when(name));
  if (pen.past(back)) {
    const way = pen.p(back, 1.4, "linear");
    if (way < 1) pen.clock.live();
    const hop = way < 1 ? Math.abs(Math.sin(way * Math.PI * 4)) * 22 : Math.sin(Math.PI * pen.p(soup + 1.9, 0.45, "linear")) * 70;
    pen.layer = "dinosaur";
    pen.icon("🦖", pen.W + 220 - (pen.W + 220 - 1590) * way, 690 - hop, 380);
    if (pen.past(soup)) pen.bubble("Soup? 🍲", 1400, 590 - hop, { ...pen.enter(soup), side: "left" });
  }
  return true;
}

export const draw: DrawCustom = (pen, _scene, _area, view) => {
  if (ending(pen)) return;
  const out = pen.when("out");
  const [large] = view.video.scenes.filter(({ kind }) => kind === "stage").slice(1);
  const late = pen.clock.past(large.end - 0.5);
  const there = late ? pen.p(pen.when("only") + 0.15, 0.7) : pen.p(out + 0.1, 0.9) * (1 - pen.p(pen.when("big") + 1.4, 0.5));
  editor(pen, view, EDITOR, there);
  if (there === 1) build(pen);
  track(pen, view);
  inspector(pen);
  const at = print(pen, view);
  if (!late) pointers(pen, at);
  result(pen, view);
  if (pen.past("key")) ending(pen);
};
