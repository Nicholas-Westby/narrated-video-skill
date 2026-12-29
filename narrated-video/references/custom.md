# Drawing a scene yourself

The best pictures are made here: a thing that nobody has seen moving yet. It costs 20 to 150 lines of TypeScript, so
first look whether a kind can show it (`nv help KIND`): a picture whose parts move, open, fill or light up is a `drawing`,
without any code (`references/picture.md`), values that change are a `board`, many alike things `dots`, times a
`race`, places an `atlas`, a formula is a `formula`. Captions, timing, lints and caching work as in every other scene.

```markdown
## custom: Which ball lands first?
module: fall.ts
- go
- lines

One ball is dropped. The other is shot sideways, at the same moment. Which one lands first? {pause 1.2}
{go} Watch. {pause 1.6} {lines} Both together. At every moment they are at the same height. {pause 1}
```

```ts
// fall.ts: called for every frame; draws the scene as it is at that moment
import { type DrawCustom, heading } from "file:///SKILL_DIR/scripts/lib/scenes/common.ts";

export const draw: DrawCustom = (pen, scene, area) => {
  const { look } = pen;
  const box = heading(pen, scene, area); // draws the title and returns the room below it
  const [top, ground] = [box.y + 60, box.y + box.h - 40];
  // 0 to 1 from the word {go} to the word {lines}: the balls keep step with the voice
  const now = pen.between("go", "lines");
  const at = (side: number, p: number): [number, number] => [box.x + box.w * (0.16 + side * (0.1 + 0.66 * p)), top + (ground - top) * p * p];
  pen.line([[box.x, ground + 34], [box.x + box.w, ground + 34]], { color: look.line });
  // the evidence stays on screen
  for (let i = 0; i <= 5; i++) pen.line([at(0, i / 5), at(1, i / 5)], { p: pen.p(pen.when("lines") + i * 0.15, 0.5), color: look.alt, width: 4 });
  for (const side of [0, 1]) {
    const color = side ? look.mark : look.ink;
    for (let i = 0; i <= 5; i++) if (now >= i / 5) pen.disc(...at(side, i / 5), 26, { stroke: color, width: 3 });
    pen.disc(...at(side, now), 26, { fill: color });
  }
};
```

## What makes such a film good

1. **A question in the first ten seconds.** Show the thing at work, ask what will happen, be silent for a second, let it happen. How
   it works comes after that: nobody listens to an answer before there is a question.
2. **One picture that goes on.** The thing of the first frame is still there in the last one, turned, opened, measured.
   `export const seamless = true` lets scenes of one file run into each other without a transition.
3. **Evidence stays.** Traces, marks and measured lines are not wiped away: the viewer compares them.
4. **A second look that overturns the first answer.** Which other measurement gives it away? Show both on the same clock.
5. **The voice does not announce.** Cut "now let us look at"; the picture does it. Say only what the eye cannot see.
6. **Computed, not sketched.** Take positions from the formula itself, check it in a few lines, and say what is simplified. A
   sound computed from the same numbers can be the evidence. What viewers can try themselves (scan a code, count, measure) has
   to be true in the finished picture: test frames of the MP4, not the numbers behind them.

`examples/coin.md` with `examples/coin.ts` in this skill is a whole film like that: 36 seconds, one picture, 80 lines.

Look at what is there anyway, too: the caption, the voice, the time that the film has been running can be the thing you
show. A film about repetition may cut the very caption into letters; one about echoes lets the viewer hear one and measure it.

## One thing, many uses

Write the thing itself once, around (0, 0): `const wheel = () => { pen.disc(0, 0, 90); ... }`. All the rest is arranging it:

| it is | call |
|---|---|
| a part | `pen.place(x, y, wheel, { scale, angle, alpha })`, `angle` in radians |
| one of many | `pen.cells(box, 6, 2, 10).forEach(({ cx, cy, col, row }) => ...)`: 6 x 2 boxes, 10 apart |
| on its way | `pen.trail(now, 0.7, (at) => ...)` draws it for `now` and, fainter and fainter, for moments up to 0.7 before: motion that a still picture shows, too |
| a detail | `pen.lens([x, y], [x2, y2], radius, 5, (zoom) => ...)` draws it again, five times as large, in a round window at x2, y2 |
| in a window | `const spot = pen.frame(from, to, draw)`: the box `from` of the drawing fills the box `to`; two of them on one clock compare. `spot(x, y)` is where a point of the drawing is now |
| on a large sheet | `pen.camera(area, { start: [x, y, wide], wheel: [x, y, wide] }, draw)` travels to another view at each word |
| two at the same time | `views: Window \| Stage` under the title. On the page, viewers switch between all of it and one of the two in the middle of a sentence; time and sound go on (`nv help views`). They stand in `scene.parts` (`focus: 2 x 2` puts four in rows), or where `pen.area("Window", box)` says: `scene.parts!.forEach((part, i) => pen.frame({ x: 0, y: 0, w: part.w, h: part.h }, part, () => game(i)))`. There is one voice, so the same has to happen in each at the same moment |
| a scene of the film, once more | `replay(pen, view, "In the kitchen", t, box)` (import it like `heading`; `draw` gets `view` as its fourth argument) shows it in a box as it is at second `t` of the film, by its title or by its number on the sheet. The story left and the real thing right, on one clock: `t` is then `view.video.scenes[0].start + pen.clock.live() - scene.start`. It returns where things are: `const at = replay(...)`, `at("Cook")`. Not for photos and recordings |
| in space | `pen.space([[x, y, z], ...], { at: [x, y], size, spin, tilt })` gives `x`, `y` and `near` (0 to 1) of each point; `spin` 1 is once around |

## Moments and values

The names of your items stand, in quotes, wherever a time is asked for; so do "start" and "end" (of the scene) and "go + 0.5".
Names of all scenes that share the file work: what comes in an earlier one has happened (`p` is 1), what comes in a later one has not (0).
Only these calls tell the renderer how long a picture stays the same; for motion that never stops use `pen.clock.live() - scene.start`. No `Date`, no `Math.random` (but `lots(5)` from common.ts: `lot()`).

- `pen.p("go", 0.5)` runs from 0 to 1 in half a second after that word, `pen.between("go", "lines")` from word to word,
  `pen.past("go")` is true from then on, `pen.when("go")` is the second, for sums. Eases: `linear`, `outCubic` (of `p`, if none is
  given), `inOutCubic`, `inOutSine`, `outBack`.
- `pen.through({ start: 1, million: 1e6, stop: 47e6 }, { log: true })` is a value that has reached each number at its word, evenly or
  (`log`) by factors; with `{ in: 0.8 }` it rests, and moves within 0.8 seconds after the word. Lists work: `{ start: [0, 0], go: [9, 4] }`.
- `pen.steps("go", 5, 0.6)` counts five things, one every 0.6 seconds: 2.4 is the third one, on its way.
- `dial: Angle: 20, 30 {steeper}, 45` under the title makes `pen.dial()` the value now, on its way from stop to stop; draw any value, and
  viewers can turn it on the page. {steeper} is then a moment like an item. `nv help dial`.
- `view.plan.words` holds every word with its time (`s`, `e`) and speaker (`who`).

## What the pen draws

`pen.W` x `pen.H` units: 1920 x 1080 when wide, 1080 x 1920 upright, whatever the output size. `area` is the part above the captions; stay
in it.

- **Lines:** `line(points, { p, color, width, dash })` draws itself up to `p` and returns its tip, `arrow(from, to, { p, bend, both })`,
  `measure(from, to, "d")` a distance as on a plan, `plot(box, (x) => y, { p, low, high })` a curve on a grid, drawn as it is measured.
- **Shapes:** `disc(x, y, r, { fill, stroke, width, from, to })` (parts of a turn: 0 is the top, 0.25 the right), `shape(points, fill)`,
  `box(box, radius, fill, stroke, width)`, `bar(x, y, long, thick, color, "up")`, `card(box, { active })`, `fade(from, to, colors)` as a fill.
- **Words:** `label("12 s", x, y, 64, { fit: 180, color })` one bold line around its middle, `text(text, x, y, { size, weight, color, align, family })` (y is
  the middle of the line), `block(text, box, { size, min, lines, align, valign })` wraps and shrinks to fit, `chip(text, x, y, { size: 30, icon, fill, ink })` a word on a plate,
  1.7 times as high as its `size`, `bubble(text, x, y, {})`. `digits(47176870)` from common.ts gives "47,176,870".
- **Pictures:** `icon("🔒", x, y, size)`, `picture(image, box)`, `pixels(box, 560, 400, (x, y) => share, { color, key })` a picture whose every dot is computed.
- **Together:** `put(x, y, { dx, dy, k, rot, a }, () => { ... })` moves, scales, turns and fades what is drawn inside, `enter("go")` gives the
  usual arrival for it, `clip(box, () => { ... })` shows only what lies in a box. `pen.g` is the plain 2D canvas.
- **Colours** from `pen.look`: `ink`, `sub`, `card`, `line`, `hi` with `hiInk` on it, `mark` (`hi` for lines and numbers), `alt`, `good`, `bad`.

**The checks look at every picture for you**, also at what `pen.g` draws: a line that runs through a word, words that stand out of their box, lie
on each other, are covered, or can hardly be told from what is behind them. Something of that is meant? `pen.layer = "scenery"` before it, and back
to `"custom"` after it: for a backdrop, or for words that need not be read. Any other name (`pen.layer = "ball"`) is what the checks call that part.
Look at the motion yourself with `nv at NAME.md 5-11`: twelve frames on one strip.

## Files

- `module: fall.ts#second` uses another export. Any other option is yours: `speed: 3` is `scene.opts.speed` ("3"). A file that it reads is
  named in full (`new URL("data.json", import.meta.url)`), so that a build notices when it changes.
- `export const prepare = async (view, t, scale) => { ... }` runs before every frame, to load photos or the picture of a film. `draw` cannot
  wait and is also called without `prepare` (by the checks).
- A sound that is computed, by the same file and from the same numbers: `export const hum = { seconds: 2, wave: (t: number) => Math.sin(...) }`
  (or `{ rate, samples }`), then `{sound: fall.ts#hum}` in the narration, or `sound: fall.ts#hum` under the title if it starts with the scene. It
  is made as loud as the voice, so only its course matters.
