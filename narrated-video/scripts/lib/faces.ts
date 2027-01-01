// The eyes, brows and mouth together fit a space 28 units across, on a head or on a prop.
import { type Ctx, mix, shapeOf } from "./canvas.ts";
import type { Swatches } from "./swatches.ts";

type Fill = string | CanvasGradient;

/** Small shapes in the local coordinates of a figure. */
export function tools(g: Ctx) {
  g.lineCap = g.lineJoin = "round";
  const paint = (p: Path2D | undefined, fill: Fill, ink?: string, width = 1) => {
    if (fill) {
      g.fillStyle = fill;
      if (p) g.fill(p);
      else g.fill();
    }
    if (ink) {
      [g.strokeStyle, g.lineWidth] = [ink, width];
      if (p) g.stroke(p);
      else g.stroke();
    }
  };
  const path = (d: string, fill: Fill, ink?: string, width?: number) => paint(shapeOf(d), fill, ink, width);
  const line = (d: string, ink: string, width = 1) => path(d, "", ink, width);
  const oval = (x: number, y: number, rx: number, ry: number, fill: Fill, ink?: string, width?: number) => {
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
    paint(undefined, fill, ink, width);
  };
  const gradient = (top: number, bottom: number, a: string, b: string) => {
    const ramp = g.createLinearGradient(0, top, 0, bottom);
    ramp.addColorStop(0, a);
    ramp.addColorStop(1, b);
    return ramp;
  };
  const both = (draw: (side: number) => void) => {
    for (const side of [-1, 1]) {
      g.save();
      g.scale(side, 1);
      draw(side);
      g.restore();
    }
  };
  return { path, line, oval, gradient, both };
}

export const faceOptions = {
  face: ["smile", "happy", "laugh", "sad", "cry", "angry", "worried", "surprised", "curious", "tired", "proud", "wink", "neutral", "grin", "excited", "love", "scared", "sleepy", "skeptical", "shy", "smirk", "none"],
  gaze: ["center", "left", "right", "up", "down"],
  glasses: ["none", "round", "square", "shades"],
};

/** On a dark object use light marks. Pupils look the same way even though one eye is drawn in a mirror. */
export function drawFace(g: Ctx, o: Record<string, string>, c: Swatches, x: number, y: number, w: number, light = false): void {
  const { face = "smile", glasses, gaze } = o;
  if (face === "none") return;
  g.save();
  g.translate(x, y);
  g.scale(w / 28, w / 28);
  const { path, line, oval, both, gradient } = tools(g);
  const chibi = o.style === "chibi", fashion = o.style === "fashion", vintage = o.style === "rubber-hose";
  const anime = o.style === "anime" || chibi, shaded = o.style === "realistic", detail = o.detail !== "low";
  const white = "#FFFCF4", dark = mix(c.dark, "#170C1F", 0.48), ink = light ? white : dark;
  const blush = face === "shy" || face === "love";
  const anxious = ["worried", "sad", "scared", "cry"].includes(face);
  const wide = ["surprised", "excited", "scared"].includes(face);
  const turned = ["skeptical", "smirk", "curious"].includes(face);
  const single = o.head === "cyclops";

  both((side) => {
    const raised = turned && side > 0;
    if (blush || !shaded && detail && ["smile", "wink", "happy", "grin", "laugh", "excited"].includes(face)) {
      oval(10.5, 2.5, 2.9, blush ? 1.9 : 1.28, blush ? "#FF6379BB" : "#FF646760");
      if (blush) line("M9 3l.75-1.1m.6 1.2.75-1.1m.6 1.1.75-1.1", "#FFF3CBCC", 0.5);
    }
    if (single) {
      // Two cheeks, but one large eye and brow for the giant. Keep the same gaze and wink.
      if (side < 0) return;
      g.translate(0, -4.5);
      g.scale(1.47, 1.47);
    } else g.translate(vintage ? 4.7 : 7, -1.7);
    const closed = face === "wink" && side > 0 || ["laugh", "happy", "sleepy", "cry", "proud"].includes(face);
    const squint = face === "tired" || face === "skeptical" && !raised;
    if (closed) {
      line(face === "cry" ? "M3-2L-3 0L3 1" : face === "sleepy" || face === "proud" ? "M-3 0Q0 3.6 3.5-.6" : "M-3 .5Q0-4 3.5.4", o.head === "skull" ? white : ink, 1.55); // in dark sockets
      if (face === "cry") path("M.5 1C-.6 3-2.8 5.9.5 6.2C3.6 6 1.9 3.7.5 1Z", "#73DFFF", white, 0.55);
    } else if (face === "love") {
      path("M0 4C-9-2-2-7 0-3C2-7 9-2 0 4Z", "#E31B53", white, 0.65);
      oval(1.8, -2.2, 0.75, 0.5, white);
    } else if (vintage) {
      // A wedge cut out of each pupil, both catching the light on the left.
      g.translate((gaze === "right" ? 1 : gaze === "left" ? -1 : 0) * side, gaze === "up" ? -1 : gaze === "down" ? 1 : 0);
      g.scale(side * (wide ? 1.18 : 1), squint ? 0.56 : 1);
      oval(0, 0, 3.36, 4.58, white, dark, 0.72);
      path("M0 0L-1.9-2.4C-.4-4.8 2.5-3.9 2.5 0C2.5 4.8-2.5 4.8-2.5 0Z", dark);
    } else if (fashion && !wide) {
      g.scale(1, squint ? 0.68 : 1);
      path("M-4 .6Q-.2-3.8 4.2-1.4Q.2 3.6-4 .6Z", white, ink, 0.58);
      const dx = (gaze === "right" ? 1 : gaze === "left" ? -1 : 0) * side - 0.5;
      const dy = gaze === "up" ? -1 : gaze === "down" ? 0.58 : -0.2;
      oval(dx, dy, 1.84, 1.81, dark);
      oval(dx - side * 0.55, dy - 0.3, 0.5, 0.5, white);
      path("M-4 .8Q-1-3.1 3.3-2.8L6.2-3.6L3.4-1Q.4-2.6-4 .8Z", ink);
    } else {
      const r = chibi ? 4.2 : wide ? 4 : anime ? 3.9 : 3.4;
      const h = squint ? 1.95 : chibi ? 4.75 : wide || anime ? 4 : shaded ? 2.53 : 3.25;
      if (shaded) {
        oval(0, -0.13, r + 0.9, h + 0.73, gradient(-h - 0.5, h + 0.8, "#43211D60", "#FFFFED99"));
        line("M-2.8 2.5Q0 4.5 3.2 2", "#57281C3A", 0.7);
      }
      oval(0, 0, r, h, white, dark, 0.47);
      const dx = (gaze === "right" ? 1 : gaze === "left" ? -1 : 0) * side - 0.18;
      const dy = gaze === "up" ? -0.67 : gaze === "down" ? 0.75 : 0;
      const pupil = wide && face !== "excited" ? 1.57 : chibi ? 3.64 : anime ? 2.9 : 2.33;
      const ph = Math.min(pupil * 1.2, h * 0.93);
      oval(dx, dy, pupil, ph, anime || shaded ? gradient(-1, 3.3, dark, c.main) : dark);
      if (anime || shaded) oval(dx, dy - 0.46, pupil * 0.62, ph * 0.64, dark);
      oval(dx - 0.68 * side, dy - 0.87, anime ? 0.98 : 0.77, anime ? 0.98 : 0.77, white);
      if (detail && !squint) oval(dx + side, dy + 1.1, 0.39, 0.39, white);
      if (chibi && !squint) path("M.9-.5L1.3.7L2.6 1.1L1.3 1.5L.9 2.9L.5 1.5L-.7 1.1L.5.7Z", white);
      if (squint) line("M-3.2-2.3L3.4-1.3", ink, 1.3);
      else if (anime || shaded || o.gender === "female") line(`M-3.5-1Q0 ${-h * 1.8} 3.4-2L4.8-2.6`, dark, anime ? 1.45 : 0.93);
      if (face === "sad") oval(2.2, 3.1, 1.1, 0.8, "#8EDDFB", white, 0.35);
    }
    if (vintage || chibi) g.translate(0, -1.25);
    const brow = face === "angry" ? "M-3.7-2L3.4-6.2" : anxious ? "M-3.6-6.2Q-.8-3.6 3.4-4"
      : wide || raised ? "M-3.2-5.9Q0-9 3.6-5.8" : turned || face === "tired" ? "M-3.5-3.8L3.1-4.3"
      : "M-2.9-4.8Q0-6.5 3.1-5";
    if (detail || wide || anxious || turned || face === "angry") line(brow, ink, o.gender === "male" || face === "angry" ? 1.66 : 1.06);
  });
  if (vintage && !single) {
    oval(0, 2.25, 2.61, 1.56, dark, white, 0.48);
    oval(-0.72, 1.78, 0.71, 0.34, white);
  }
  if (fashion && detail) oval(-10.8, 4.4, 0.57, 0.57, ink);
  g.save();
  if (single) g.translate(0, 1.4);
  if (chibi) {
    g.translate(0, 2.7);
    g.scale(0.66, 0.68);
  }
  if (face === "surprised" || face === "scared" || face === "curious") {
    const r = face === "curious" ? 1.4 : face === "scared" ? 3.4 : 2.45;
    oval(0, 5.5, r, r * 1.1, dark, ink, 0.68);
    oval(0, 5.5 + r * 0.55, r * 0.62, r * 0.38, "#F98088");
  } else if (face === "laugh" || face === "excited") {
    path("M-5.8 3.5Q0 4.9 5.8 3.5C4.2 12-4.1 12-5.8 3.5Z", dark, ink, 0.75);
    path("M-3.2 8Q0 5.1 3.2 8Q0 11-3.2 8", "#FF748A");
    path("M-5.1 4Q0 5.2 5.1 4L4.4 5.4Q0 6.7-4.4 5.4Z", white);
  } else if (face === "grin") path("M-6.4 3.6Q0 5.5 6.4 3.6C4.2 11-4.2 11-6.4 3.6Z", white, dark, 0.95);
  else if (face === "cry") path("M-4.4 8C-4 1 4 1 4.4 8Q0 6.7-4.4 8Z", dark, ink, 0.78);
  else {
    const mouth: Record<string, string> = {
      neutral: "M-3 5.4H3", tired: "M-3.5 6L3.5 5.3", sleepy: "M-1 6Q0 7.3 1 6", worried: "M-4 6Q-2.1 3.4 0 5.3T4 5",
      shy: "M-2.8 5.5Q0 8 2.8 5.5", skeptical: "M-3 6Q1 4.8 4 6.2", proud: "M-3 5Q0 8 4 4",
      smirk: "M-3.3 6Q2.2 7.6 4.8 3.4", angry: "M-4.3 6.6Q-1 3.1 4 6", sad: "M-4 7.3Q0 2 4 7.3",
    };
    const shape = mouth[face] ?? "M-4.7 4.3Q0 9.6 4.7 4.3";
    if (fashion || shaded) line(shape, fashion ? "#C83F60" : "#CD585977", fashion ? 3.1 : 2.41);
    line(shape, ink, shaded || fashion ? 0.95 : 1.49);
  }
  g.restore();
  if (single && glasses && glasses !== "none") {
    line("M-17-5H-9M9-5H17", ink, 1.5);
    if (glasses === "round") oval(0, -4, 8.8, 8, "#DCF6FF44", ink, 1.35);
    else path("M-9-10H9L8 2Q0 5-8 2Z", glasses === "shades" ? dark : "#A7E9FF33", ink, 1.4);
    line("M2-8L-3-3M5-8L1-4", "#FFFFFFA0", 1.2);
  } else if (glasses && glasses !== "none") {
    const rim = light ? c.accent : dark;
    line("M-2.4-1.5Q0-3.5 2.4-1.5", rim, 1.32);
    both(() => {
      const shade = glasses === "shades";
      if (glasses === "round") oval(7.4, -1.5, 5.36, 5.05, "#81DCFF20", rim, 1.12);
      else path("M1.9-4.6Q7-6 13-5.1L12.3.2Q11.8 3 7.5 2.8Q2.4 3 1.9-4.6Z", shade ? gradient(-5, 5, dark, mix(c.main, dark, 0.26)) : "#81DCFF20", rim, 1.32);
      line("M12.7-3L16-4.2", rim, 1.08);
      line("M7.5-4L4.2-1", "#FFFFFFAA", 0.85);
      if (shade) line("M10-4L5.9-.2", "#FFFFFF66", 0.65);
    });
  }
  g.restore();
}
