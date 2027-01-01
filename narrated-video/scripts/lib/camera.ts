// The camera, which every scene has. It goes to what the script names, {zoom Cook} and {zoom out}, and with `camera: push` it moves
// slowly all the while, as in a documentary, so that a picture lives in which nothing else happens. {cut Cook}, {whip Cook} and
// `camera: cuts` are for several cameras, as in a studio.
import { inOutCubic, outCubic } from "./clock.ts";
import type { Pen, Point } from "./pen.ts";
import { floorOf } from "./scenes/common.ts";
import type { Cut, Item, Rect, Scene } from "./types.ts";

/** What is in the middle, where that is in the picture, and how large. */
export interface Aim { c: Point; s: Point; k: number }
/** Where the camera comes to rest, and when it sets out for that. */
export interface Stop { t: number; aim: Aim; near: boolean; how?: Cut }
/** How the camera moves while a scene goes on, and what it is about. */
export interface Drift { way: NonNullable<Scene["drift"]>["way"]; on?: string }

/** How long the camera takes from one place to the next. */
export const TRAVEL = 1.25;
/** The same where it does not travel: nobody sees a cut happen, and a whip or a snap is over before one has looked. */
export const QUICK: Record<Cut, number> = { cut: 0, whip: 0.34, snap: 0.26 };
/** Seconds that the camera stays somewhere, at least: nobody can look at anything on a ride. */
const REST = 2.3;
/** The same with several cameras: of the first picture, in which one finds one's way, and of any other. */
const [FIRST, SHOT] = [2.3, 1.7];

const WAYS: [RegExp, Drift["way"]][] = [
  [/^(?:still|static|fixed|steady|off|none|no)\b/, "still"], [/\b(?:cuts?|cutting|multi-? ?cam(?:era)?s?|cameras|studio|sitcom)\b/, "cuts"], [/^(?:drift|documentary|on|yes|slow|alive)$/, "drift"],
  [/\b(?:pull|zoom(?:ing)? out|dolly (?:out|back)|away|back)\b|^out$/, "pull"], [/\b(?:push|zoom|dolly|closer|nearer|creep)\b|^in$/, "push"],
];

/** `camera: push on Cook`, in any words that are used for it. */
export function readCamera(text: string): Drift | { wrong: string; fix: string } {
  const said = text.trim().replace(/^(?:a\s+)?(?:slow(?:ly)?|gentle|gently|soft(?:ly)?)\s+(?=\S)/i, "");
  const [, whom] = /^(?:follow|track|tour|guide)(?:s|ing)?\b\s*(?:along\s*)?(?:with\s+)?(?:the\s+)?(.*)$/i.exec(said) ?? [];
  if (whom !== undefined) return { way: "follow", ...(whom && !/^(?:voice|narration|everything|all|items?|words?)$/i.test(whom) && { on: whom }) };
  const [, side] = /^(?:pan|tilt|truck|slide|move|go)\w*\s+(?:to\s+(?:the\s+)?)?(left|right|up|down)(?:wards?)?$/i.exec(said) ?? /^(left|right|up|down)$/i.exec(said) ?? [];
  if (side) return { way: side.toLowerCase() as "left" };
  const [, how, on] = /^(.*?)(?:\s+(?:on|onto|to|towards?|from|at)\s+(?:the\s+)?(.+))?$/i.exec(said)!;
  const way = WAYS.find(([test]) => test.test(how.toLowerCase()))?.[1];
  if (!way) return { wrong: `camera: ${text}?`, fix: "push, pull, pan left, pan right, pan up, pan down, drift (a little of each), follow (what the voice names), cuts (several cameras: whoever speaks); push on Cook, pull from Cook, follow Cook; or still" };
  return { way, ...(on && { on }) };
}

/** {cut Cook}, {whip to the Guest}, {snap zoom on Cook}, {wide}: whom another camera shows, and how the picture gets there. */
export function cutIn(mark: string): { how: Cut; whom: string } | undefined {
  if (/^(?:(?:the\s+)?(?:wide|long|master|establishing)(?:\s+(?:shot|angle|view))?)$/i.test(mark)) return { how: "cut", whom: "" };
  const [, cut, whip, whom] = /^(?:((?:(?:hard|jump|smash|quick)\s+)?cut|close[- ]?up)|(whip(?:[- ]?pan)?|swish(?:[- ]?pan)?)|(?:snap|crash|quick|whip)(?:[- ]?zoom)?)\b(?:\s*:|\s+(?:back\s+)?(?:to|on|onto|of|in\s+on|into|in)\b)?\s*(?:the\s+)?(.*)$/i.exec(mark) ?? [];
  if (whom === undefined) return undefined;
  return { how: cut ? "cut" : whip ? "whip" : "snap", whom: /^(?:back|out|away|wide(?:\s+shot)?|all|everything|everybody|everyone|room|whole\s+\w+|both)$/i.test(whom) ? "" : whom };
}

/** With `drift`, no scene moves like the one before it. */
export const wayOf = ({ way }: Drift, index: number): Drift["way"] => (way === "drift" ? (["push", "left", "pull", "right"] as const)[index % 4] : way);

/** What suits a whole film, from its front matter: a screen has to be read, photos move by themselves, and one's own code does what it wants. */
export const suits = (scene: Scene, way: Drift["way"]): boolean => !/^(?:shot|clip|photos|custom)$/.test(scene.kind) && (way !== "follow" || /^(?:flow|stage|board|drawing|timeline|atlas)$/.test(scene.kind)) && (way !== "cuts" || /^(?:stage|drawing)$/.test(scene.kind));

/** Goes to each thing when the voice names it, and in the end sees all of them. */
export function tour(scene: Scene): Scene["camera"] {
  const all = scene.opts.show === "all";
  const said = scene.items.filter(({ label, icon, from, on }) => (label || icon || from) && !on).map((item) => ({ item, t: (all || item.was) && Number.isFinite(item.heard) ? item.heard : item.cue }));
  const looks: Scene["camera"] = [];
  for (const { item, t } of said.filter(({ t }) => t > scene.start + 0.6 && t < scene.end - REST * 1.4).sort((a, b) => a.t - b.t)) {
    const last = looks.at(-1);
    // what comes too soon is looked at together with the thing before
    if (last && t - last.t < REST) (last.also ??= []).push(item);
    else looks.push({ item, t: t - 0.15 });
  }
  // with fewer than two there is nowhere to go
  if (looks.length < 2) return [];
  return [...looks, { item: null, t: Math.max(looks.at(-1)!.t + REST, scene.end - 2.6) }];
}

/** Several cameras, as in a studio: all of it first, then whoever speaks, is named or does something, now and then all of it again, and all of it
 *  at the end. Whoever comes or walks is seen with the room around them. What the script asks for itself stays as it is. */
export function cutsOf(scene: Scene, speaks: { item: Item; t: number }[]): Scene["camera"] {
  const own = new Set(scene.camera);
  const wishes: { item: Item | null; t: number; must?: boolean; look?: Scene["camera"][number] }[] = [
    ...scene.camera.map((look) => ({ item: look.item, t: look.t, look })),
    ...speaks, ...scene.items.filter(({ label, icon, heard }) => (label || icon) && Number.isFinite(heard)).map((item) => ({ item, t: item.heard })),
    ...happens(scene).filter(({ item }) => !item.from).map(({ item, t, comes }) => ({ item: comes ? null : item, t, must: true })),
    ...scene.items.flatMap(({ acts }) => acts.filter(({ verb }) => /^(?:to|show|hide)$/.test(verb)).flatMap(({ t, verb, long = SHOT }) => (verb === "to" ? [t, t + long] : [t]).map((t) => ({ item: null, t, must: true })))),
  ];
  const looks: Scene["camera"] = [];
  let close = 0;
  for (const { item, t, must, look } of wishes.filter(({ t }) => t > scene.start && t < scene.end - 0.4).sort((a, b) => a.t - b.t || +Boolean(a.item) - +Boolean(b.item))) {
    const last = looks.at(-1);
    if (look) {
      if (last && !own.has(last) && t - last.t < SHOT) looks.pop();
      close = looks.push(look) && item ? 1 : 0;
      continue;
    }
    if (item === (last?.item ?? null)) continue;
    if (t - (last?.t ?? scene.start) < (last ? SHOT : FIRST)) {
      // what has to be seen is seen with all of the room, from the last cut on
      if (must && last?.item && !own.has(last)) [last.item, close] = [null, 0];
    } else if (item && t > scene.end - SHOT) continue;
    // after three of them one wants to know again where everybody is
    else if (item && close === 3) close = looks.push({ item: null, t: t - 0.1, how: "cut" }) * 0;
    else close = looks.push({ item, t: t - 0.1, how: "cut" }) && item ? close + 1 : 0;
  }
  const last = looks.at(-1);
  // unless the script wants to end on something
  if (last?.item && !(own.has(last) && scene.end - last.t < SHOT * 3)) looks.push({ item: null, t: Math.max(last.t + SHOT, scene.end - 2.2), how: "cut" });
  return looks.filter((look, i) => own.has(look) || (look.t < scene.end - 0.3 && look.item !== (looks[i - 1]?.item ?? null)));
}

const middle = (r: Rect): Point => [r.x + r.w / 2, r.y + r.h / 2];
const between = (a: number, b: number, p: number) => a + (b - a) * p;
/** All of the picture, as it is. */
export const whole = ({ W, H }: Pick<Pen, "W" | "H">): Aim => ({ c: [W / 2, H / 2], s: [W / 2, H / 2], k: 1 });
/** What can be seen above the captions when the camera is near. */
export const freeOf = (pen: Pick<Pen, "W" | "H">): Rect => ({ x: 44, y: 44, w: pen.W - 88, h: floorOf(pen) - 84 });

/** The edge of a place that fills the picture never comes into it, or into the part of it that is a `frame` of its own. */
export function held({ c, s, k }: Aim, { W, H }: Pick<Pen, "W" | "H">, view: Rect = { x: 0, y: 0, w: W, h: H }, frame: Rect = { x: 0, y: 0, w: W, h: H }): Aim {
  const hold = (c: number, s: number, from: number, long: number, low: number, size: number) => Math.max(from + (s - low) / k, Math.min(from + long - (low + size - s) / k, c));
  return { c: [hold(c[0], s[0], view.x, view.w, frame.x, frame.w), hold(c[1], s[1], view.y, view.h, frame.y, frame.h)], s, k };
}

/** What the camera sees of `box`: that, and something of what is around it. As it is, if that is large already. */
export function closeUp(pen: Pick<Pen, "W" | "H">, box: Rect, most = 2.2, high = 0.66): Aim {
  const free = freeOf(pen);
  const fills = (wide: number, high: number) => Math.min((free.w * wide) / box.w, (free.h * high) / box.h);
  const k = Math.min(most, Math.max(fills(0.5, high), Math.min(1.25, fills(0.94, 0.94))));
  return k < 1.03 ? whole(pen) : { c: middle(box), s: middle(free), k };
}

/** How fast the camera is thrown around right now, and whether sideways: 1 is about the width of the picture in half a second. */
export function thrown({ clock, W, H }: Pick<Pen, "clock" | "W" | "H">, all: Stop[]): { fast: number; sideways: boolean } | undefined {
  const i = all.findLastIndex(({ t, how }) => how === "whip" && clock.t >= t && clock.t < t + QUICK.whip);
  if (i < 1) return undefined;
  const [from, to] = [all[i - 1].aim, all[i].aim];
  const p = (clock.t - all[i].t) / QUICK.whip;
  const [dx, dy] = [((to.c[0] - from.c[0]) * to.k) / W, ((to.c[1] - from.c[1]) * to.k) / H].map(Math.abs);
  return { fast: 9 * Math.min(p, 1 - p) ** 2 * Math.min(1.4, Math.max(dx, dy)), sideways: dx >= dy };
}

/** What the camera sees at a moment, on its way from one stop to the next. */
export function aimAt({ clock }: Pick<Pen, "clock">, all: Stop[]): Aim & { near: number } {
  let now = all[0].aim;
  let near = +all[0].near;
  for (const { t, aim, near: close, how } of all.slice(1)) {
    const p = how === "cut" ? +clock.past(t) : clock.p(t, how ? QUICK[how] : TRAVEL, how === "snap" ? outCubic : inOutCubic);
    if (!p) break;
    // a zoom looks even if the share of the size is, not the size
    const k = Math.exp(between(Math.log(now.k), Math.log(aim.k), p));
    // what is looked at stays in sight on the way: the middle moves with the size
    const share = Math.abs(aim.k - now.k) < 1e-6 ? p : (1 / k - 1 / now.k) / (1 / aim.k - 1 / now.k);
    now = { c: [between(now.c[0], aim.c[0], share), between(now.c[1], aim.c[1], share)], s: [between(now.s[0], aim.s[0], share), between(now.s[1], aim.s[1], share)], k };
    near = between(near, +close, p);
  }
  return { ...now, near };
}

/** One look after another: what `first` shows, seen by `then`. */
export const over = (then: Aim, first: Aim): Aim => ({ c: first.c, s: [then.s[0] + (first.s[0] - then.c[0]) * then.k, then.s[1] + (first.s[1] - then.c[1]) * then.k], k: then.k * first.k });
/** Where something is that the camera sees. */
export const seenBy = ({ c, s, k }: Aim, r: Rect): Rect => ({ x: s[0] + (r.x - c[0]) * k, y: s[1] + (r.y - c[1]) * k, w: r.w * k, h: r.h * k });
/** What lies further back moves less. */
export const behind = (pen: Pick<Pen, "W" | "H">, { c, s, k }: Aim, share: number): Aim => {
  const far = { c, s: [c[0] + (s[0] - c[0]) * share, c[1] + (s[1] - c[1]) * share] as Point, k: k ** share };
  return held(far, pen);
};

/** The point that a slow move to something goes to: its foot, so that its name does not get behind the captions, or else its middle. */
export const nearTo = (r: Rect): Point => [r.x + r.w / 2, r.y + r.h - r.h * mostOf("push", r) > 50 ? r.y + r.h : r.y + r.h / 2];

/** How much larger a slow move makes things, at most. It goes nearer to something small, or nobody would see what it is about. */
export const mostOf = (way: Drift["way"], on?: Pick<Rect, "w" | "h">): number => (way !== "push" && way !== "pull" ? 1.045 : on ? Math.max(1.32, Math.min(2.1, 150 / Math.max(on.w, on.h, 1))) : 1.055);

/** Where a slow move has got to, `p` of its way. `on`: what it is about, which stays where it is. */
export function driftAt(pen: Pick<Pen, "W" | "H" | "motion">, way: Drift["way"], p: number, on: Point | undefined, most: number): Aim {
  const { W, H, motion } = pen;
  const much = (most - 1) * (motion === "calm" ? 0.7 : 1);
  if (way === "push" || way === "pull") {
    // the captions keep their distance, and the title does not get to the edge
    const at: Point = on ?? [W / 2, floorOf(pen) * 0.8];
    return { c: at, s: at, k: (1 + much) ** (way === "push" ? p : 1 - p) };
  }
  // whoever looks to the left sees things go to the right
  const [x, y] = { left: [1, 0], right: [-1, 0], up: [0, 1], down: [0, -1] }[way as "left"];
  const far = (2 * p - 1) * much;
  return { c: [W / 2, H / 2], s: [W / 2 + x * far * W * 0.27, H / 2 + y * far * H * 0.36], k: 1 + much };
}

/** A blow: the picture jumps and comes to rest again. Nothing beyond its edge is seen. */
export function jolt(pen: Pick<Pen, "W" | "H" | "clock">, t: number): Aim | undefined {
  const p = pen.clock.p(t, JOLT, (x) => x);
  if (p <= 0 || p >= 1) return undefined;
  const force = 20 * (1 - p) ** 2;
  const s: Point = [pen.W / 2 + force * Math.sin(p * 41), pen.H / 2 + force * 0.8 * Math.cos(p * 53 + 1)];
  return { c: [pen.W / 2, pen.H / 2], s, k: 1 + (force * 2.1) / Math.min(pen.W, pen.H) };
}
const JOLT = 0.55;

/** Everything of a scene that comes or happens, and when. */
export const happens = (scene: Scene): { item: Item; t: number; comes: boolean }[] => scene.items.flatMap((item) => [
  ...(Number.isFinite(item.cue) && item.cue > scene.start + 0.3 && !item.was ? [{ item, t: item.cue, comes: true }] : []),
  ...item.acts.filter(({ t, verb, over }) => t > scene.start + 0.3 && !over && !/^(?:hide|dim|off)$/.test(verb)).map(({ t }) => ({ item, t, comes: false })),
]).sort((a, b) => a.t - b.t);
