// A statement: on a colour field, as a poster beside its icon or picture, or over the picture that comes next.
import { inOutCubic, linear, outBack } from "../clock.ts";
import type { BlockStyle, Pen } from "../pen.ts";
import { chosenFor } from "../styles.ts";
import type { Rect, Scene, Video } from "../types.ts";
import { type View, badge, upright, wide } from "./common.ts";

/** How a film arranges its titles, all of them alike: the icon in a disc, on a panel that reaches the edge, or so large that the
 *  picture cannot hold it. */
export const standOf = (video: Pick<Video, "dir">): "disc" | "panel" | "large" => (["disc", "panel", "large"] as const)[chosenFor(video, "titles", 3)];

/** When the further sentences of a scene begin. */
const sentences = new WeakMap<Scene, number[]>();
function sentencesOf(scene: Scene, view: View): number[] {
  let found = sentences.get(scene);
  if (!found) {
    const said = view.plan.words.filter(({ s }) => s >= scene.start && s < scene.end);
    found = said.filter((_, i) => i > 0 && /[.!?…]["”’)]*$/.test(said[i - 1].w)).map(({ s }) => s);
    sentences.set(scene, found);
  }
  return found;
}

export function title(pen: Pen, scene: Scene, area: Rect, view: View): void {
  const { look } = pen;
  const { behind, calls = [] } = scene;
  const picture = view.pictures.get(scene.opts.image ?? "");
  const point = calls.find(({ n }) => n);
  const art = !behind && (scene.opts.icon || picture || point);
  const tall = !wide(pen);
  const text: Rect = !art ? { x: area.x + area.w * 0.04, y: area.y, w: area.w * 0.92, h: area.h } : tall ? { x: area.x, y: area.y + area.h * 0.5, w: area.w, h: area.h * 0.48 } : { x: area.x, y: area.y, w: area.w * 0.56, h: area.h };
  const align = art && !tall ? ("left" as const) : ("center" as const);
  // the very first frame is what a chat or a file browser shows, so the opening title is simply there
  const arrive = (delay: number) => (scene.index ? pen.enter(scene.start + delay) : {});
  if (art) poster(pen, scene, area, view);
  const words = look.caps ? scene.title.toUpperCase() : scene.title;
  // over a picture, its icon is only a sign above the words
  const sign = behind && scene.opts.icon ? (tall ? 210 : 180) : 0;
  const style: BlockStyle = { size: art ? 118 : behind ? 156 : 140, min: 60, weight: look.headWeight, family: look.head, color: look.fieldInk, lines: tall ? 6 : 4, lh: 1.06, align, balance: true };
  const sub: BlockStyle = { size: tall ? 58 : behind ? 54 : 46, min: 32, weight: behind ? 600 : 500, color: look.fieldInk, lines: 3, lh: 1.25, align, balance: true, alpha: behind ? 1 : 0.9 };
  const high = (text.h - sign) * 0.72;
  const [a, b] = [pen.fit(words, { w: text.w, h: high }, style), scene.sub ? pen.fit(scene.sub, { w: text.w, h: text.h * 0.3 }, sub) : { height: 0 }];
  const top = text.y + (text.h - a.height - sign - (b.height ? b.height + 34 : 0)) / (tall && art ? 4 : 2) + sign;
  if (sign) {
    pen.layer = "sign";
    const t = pen.motion === "calm" ? 0 : pen.clock.live() - scene.start;
    const push = sentencesOf(scene, view).reduce((sum, t) => sum + Math.sin(Math.PI * pen.p(t - 0.05, 0.5, linear)), 0);
    pen.put(pen.W / 2, top - sign * 0.56, arrive(0.05), () => pen.put(pen.W / 2, top - sign * 0.56, { rot: Math.sin(t * 1.1) * 0.04, k: 1 + 0.12 * push }, () => pen.icon(scene.opts.icon, pen.W / 2, top - sign * 0.56, sign * 0.88)));
  }
  pen.layer = "title";
  pen.put(text.x, top, arrive(0.05), () => pen.block(words, { ...text, y: top, h: high }, style));
  if (scene.sub) pen.put(text.x, top, arrive(0.25), () => pen.block(scene.sub, { ...text, y: top + a.height + 34, h: text.h * 0.3 }, sub));
}

/** The icon or the picture, and beside it what the voice speaks of. */
function poster(pen: Pen, scene: Scene, area: Rect, view: View): void {
  const { look } = pen;
  const { calls = [] } = scene;
  const picture = view.pictures.get(scene.opts.image ?? "");
  const [x, y, r] = !wide(pen) ? [pen.W / 2, area.y + area.h * 0.25, Math.min(area.w, area.h * 0.48) * 0.48] : [area.x + area.w * 0.8, area.y + area.h * 0.52, area.h * 0.46];
  const [point, other] = [calls.find(({ n }) => n), calls.find(({ n }) => !n)];
  const [called, joined] = [point ? pen.p(point.t, 0.6, inOutCubic) : 0, other ? pen.p(other.t, 0.5, inOutCubic) : 0];
  // some looks have a frame of their own, a logo must not be cut, and a card needs quiet behind it
  const wanted = pen.hand ? "disc" : standOf(view.video);
  const stand = wanted === "large" && (picture || calls.length) ? "panel" : wanted;
  if (stand === "panel") {
    const p = scene.index ? pen.p(scene.start + 0.05, 0.6) : 1;
    pen.g.fillStyle = `rgba(255,255,255,${0.15 * p})`;
    if (wide(pen)) pen.g.fillRect(pen.W * (0.72 - 0.1 * p), 0, pen.W, pen.H);
    else pen.g.fillRect(0, 0, pen.W, (area.y + area.h * 0.5) * (0.85 + 0.15 * p));
  }
  if (stand === "large") {
    const below = area.y + area.h * 0.5;
    const size = wide(pen) ? pen.H * 0.96 : Math.min(pen.W * 0.86, below * 1.15);
    const [cx, cy] = wide(pen) ? [pen.W * 0.84, pen.H * 0.54] : [pen.W * 0.66, below - size * 0.56];
    const push = sentencesOf(scene, view).reduce((sum, t) => sum + Math.sin(Math.PI * pen.p(t - 0.05, 0.6, linear)), 0);
    const t = pen.motion === "calm" ? 0 : pen.clock.live() - scene.start;
    pen.layer = "scenery";
    pen.put(cx, cy, scene.index ? { a: pen.p(scene.start + 0.1, 0.4, linear), k: 0.9 + 0.1 * pen.p(scene.start + 0.1, 0.8) } : {}, () =>
      pen.put(cx, cy, { rot: -0.14 + Math.sin(t * 0.9) * 0.02, k: 1 + (pen.motion === "calm" ? 0.02 : 0.05) * push }, () => pen.icon(scene.opts.icon, cx, cy, size)));
    return;
  }
  pen.layer = "poster";
  pen.put(x, y, scene.index ? { a: pen.p(scene.start + 0.1, 0.4, linear), k: 0.85 + 0.15 * pen.p(scene.start + 0.1, 0.7) } : {}, () => {
    // each further sentence gives it a little push, so that a card is never a still picture
    const pushes = sentencesOf(scene, view).map((t) => pen.p(t - 0.05, 0.7, linear)).filter((p) => p > 0 && p < 1);
    const push = pushes.reduce((sum, p) => sum + Math.sin(Math.PI * Math.min(1, p * 1.6)), 0);
    if (pen.hand) pen.put(0, 0, { dx: x, dy: y, k: r / 100 }, () => pen.hand!.hero(pen, Math.min(1, push)));
    else if (stand === "disc") for (const [k, a] of [[1, 0.1], [0.76, 0.12], ...pushes.map((p) => [0.76 + 0.34 * p, 0.2 * (1 - p)])]) pen.disc(x, y, r * k, { fill: `rgba(255,255,255,${a})` });
    const pushed = (1 + (pen.motion === "calm" ? 0.03 : 0.08) * push) * (1 - 0.5 * called - 0.26 * joined);
    const aside = { dx: -r * 0.26 * joined, dy: -r * 0.62 * called - r * 0.12 * joined };
    if (picture) {
      const k = Math.min((r * 1.9) / picture.width, (r * 1.5) / picture.height);
      pen.put(x, y, aside, () => pen.picture(picture, { x: x - (picture.width * k) / 2, y: y - (picture.height * k) / 2, w: picture.width * k, h: picture.height * k }, 20));
    } else if (scene.opts.icon) {
      // a slow drift keeps a still picture alive
      const t = pen.motion === "calm" ? 0 : pen.clock.live() - scene.start;
      pen.put(x, y, { ...aside, dy: aside.dy + Math.sin(t * 1.5) * 9, rot: Math.sin(t * 1.1) * 0.03, k: pushed }, () => pen.icon(scene.opts.icon, x, y, r * (stand === "panel" ? 1.3 : 1.12)));
    }
    if (joined) pen.put(x + r * 0.42, y + r * 0.34, { a: pen.p(other!.t, 0.2, linear), k: 0.4 + 0.6 * pen.p(other!.t, 0.5, outBack) }, () => pen.icon(other!.icon, x + r * 0.42, y + r * 0.34, r * 0.72));
  });
  if (!point || !called) return;
  // the point that is meant, as it stood in the list
  const card = { x: x - r * 0.98, y: y - r * 0.22, w: r * 1.96, h: r * (point.detail ? 0.98 : 0.8) };
  const style = { size: 62, min: 34, weight: 800, lines: 3, lh: 1.1, align: "center" as const, valign: "middle" as const, balance: true };
  pen.layer = "called";
  pen.put(x, card.y + card.h / 2, { a: called, dy: 60 * (1 - called) }, () => {
    pen.card(card);
    const low = point.detail ? card.h * 0.26 : 0;
    pen.block(point.label, { x: card.x + 44, y: card.y + 20, w: card.w - 88, h: card.h - 40 - low }, style);
    if (point.detail) pen.block(point.detail, { x: card.x + 30, y: card.y + card.h - 24 - low, w: card.w - 60, h: low }, { size: 42, min: 28, weight: 500, lines: 2, align: "center", valign: "middle", color: look.sub });
    pen.layer = "called badge";
    if (point.icon) pen.icon(point.icon, card.x + 6, card.y + 6, upright(pen) ? 104 : 92);
    else badge(pen, card.x + 6, card.y + 6, upright(pen) ? 92 : 80, look.hi, look.hiInk, String(point.n));
  });
}
