// One picture for the whole video: a sound wave, and what is left of it when it is measured now and then.
// Its labels in numbers.md are the moments at which something changes here.
import type { DrawCustom } from "../../narrated-video/scripts/lib/scenes/common.ts";

export const seamless = true;

const TAU = Math.PI * 2;

export const draw: DrawCustom = (pen, scene, area, view) => {
  const { look, g } = pen;
  const cue = (label: string) => view.video.scenes.flatMap((s) => (s.index <= scene.index ? s.items : [])).find((item) => item.label === label)?.cue ?? Infinity;
  /** 0 before a thing is mentioned, 1 after it. */
  const has = (label: string, seconds = 0.6) => pen.p(cue(label), seconds, "inOutSine");
  const [left, right, middle, height] = [area.x + 40, area.x + area.w - 40, area.y + area.h * 0.6, area.h * 0.27];
  const wide = right - left;

  // how many swings there are, and how many measurements: both change while people watch
  const fast = has("whistle", 1.4);
  const swings = 2.5 + 8.5 * fast;
  const wave = (x: number) => Math.sin(TAU * swings * x) * (fast ? 1 : 1 - 0.25 * Math.sin(TAU * 0.7 * x));
  const [many, few, enough] = [27, 12, 34];
  const count = has("rule") > 0.5 ? enough : has("rarely") > 0.5 ? few : many;
  const y = (value: number) => middle - value * height;

  const line = (at: (x: number) => number, to: number, style: { color: string; width: number; alpha: number }) => {
    if (to <= 0 || style.alpha <= 0) return;
    g.save();
    g.globalAlpha *= style.alpha;
    [g.strokeStyle, g.lineWidth, g.lineJoin] = [style.color, style.width, "round"];
    g.beginPath();
    for (let i = 0; i <= 400 * to; i++) g.lineTo(left + (wide * i) / 400, y(at(i / 400)));
    g.stroke();
    g.restore();
  };

  pen.layer = "axis";
  g.strokeStyle = look.line;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(left, middle);
  g.lineTo(right, middle);
  g.stroke();

  // the line of the sound comes from the left; when only the measurements are kept, it goes, until they are joined
  const kept = has("only the dots") * (1 - has("joins them", 1.6)) + has("rarely") * (1 - has("rule"));
  line(wave, pen.p(cue("sound"), 2.4, "linear"), { color: look.mark, width: 9, alpha: 1 - 0.85 * Math.min(1, kept) });

  const dots = pen.p(cue("measures"), 2.6, "linear");
  // the dots go and come back in another number
  const change = ["rarely", "rule"].reduce((sum, label) => sum + pen.p(cue(label), 0.5) * (1 - pen.p(cue(label) + 0.5, 0.5)), 0);
  for (let i = 0; i < count; i++) {
    const x = (i + 0.5) / count;
    if (x > dots) break;
    const value = wave(x);
    const [px, py] = [left + wide * x, y(value)];
    g.save();
    g.globalAlpha *= 1 - change;
    [g.strokeStyle, g.lineWidth] = [look.sub, 3];
    g.beginPath();
    g.moveTo(px, middle);
    g.lineTo(px, py);
    g.stroke();
    g.fillStyle = look.alt;
    g.beginPath();
    g.arc(px, py, count > 30 ? 9 : 13, 0, TAU);
    g.fill();
    g.restore();
  }

  // eleven swings that are measured twelve times look exactly like one slow swing backwards
  const slow = pen.p(cue("slower"), 1.8, "linear");
  line((x) => Math.sin(TAU * (swings - few) * x + Math.PI), slow, { color: look.bad, width: 9, alpha: has("slower", 0.1) * (1 - has("rule")) });

  const chip = (label: string, text: string, color: string, until = "") => {
    const a = has(label, 0.4) * (until ? 1 - has(until, 0.4) : 1);
    pen.layer = "note";
    if (a > 0) pen.put(pen.W / 2, area.y + area.h * 0.2, { a }, () => pen.block(text, { x: area.x, y: area.y + area.h * 0.2 - 50, w: area.w, h: 100 }, { size: 56, min: 34, weight: 700, align: "center", valign: "middle", lines: 1, color }));
  };
  // what the first dots are really worth
  chip("numbers", `${Array.from({ length: 7 }, (_, i) => wave((i + 0.5) / many).toFixed(2)).join("   ")} ...`, look.alt, "only the dots");
  chip("slower", "same dots, wrong sound", look.bad, "rule");
  chip("rule", "more than two dots for every swing", look.good, "20,000");
  chip("20,000", "20,000 swings, so more than 40,000 dots", look.good, "44,100");
  chip("44,100", "44,100 numbers a second", look.mark);

  pen.layer = "heading";
  pen.block(scene.title, { x: area.x, y: area.y, w: area.w, h: 90 }, { size: 62, min: 40, weight: look.headWeight, family: look.head, lines: 1 });
};
