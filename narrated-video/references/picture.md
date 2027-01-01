# Pictures of your own, and how they are filmed

The kinds of scenes are quick, and films made of nothing else look alike. One drawing of your own, used again on every visit home,
costs 20 to 40 lines once and gives a film its face. Draw what the idea needs to be seen: a cut through the lock, the inside of the
oven, the desk with the two parcels. A list, a chart or a flow stays a list, a chart or a flow.

## Compose it

- **Say in one sentence what moves in it, and why that is the idea.** The water runs down, and the boat goes up. If nothing in the
  picture has to move or change, it is a background: `bg:` has those for nothing.
- **From back to front:** the sky, what is far away (`depth="4"`, so that it moves less with the camera), the ground, the thing itself,
  and what lies before it. Water in front of the hull makes the boat swim.
- **Say what it is made of,** and leave shades and gradients to the skill: `fill="stone"`, `fill="water"`, `stroke="copper"` for a pipe,
  `wood-dark` for the older gate, `shadow="16"` for what stands out. `nv help drawing` has all twenty. Colours of the look (`hi`, `alt`) are
  for signs: arrows, numbers, the one part that all of it is about. Things in signal colours look like a chart.
- **Large and few.** What it is all about fills a third of the picture, and one colour in it is strong, the one of what matters. All
  else is quiet.
- **Leave the edges alone.** Titles stand at the top left (above y = 130 of 1080), captions below y = 950.
- **Ids are the words that you say:** `boat`, `upper-canal`. Only what is spoken of or moves gets one. What moves together is one `<g>`.
- **Reuse characters.** Put an emoji or `:art/spy,head=fox:` in a `<text>` to stand on the boat. It stands there alone or
  in front of the words. See `references/art.md`.
- **Two states are two parts:** `gate` and `gate-open`, with `{gate: becomes gate-open}`. The second one waits until then. What only another
  scene shows has `display="none"`.
- **A screen that you draw can show real pictures:** `<image id="old" href="shots/old.png" .../>` on a television, a phone, a poster. Below the
  next title, `enter: zoom old` goes into it, and a `clip` with `frame: full` goes on from there. Two screens side by side compare anything.
- `nv check NAME.md --sheet` shows all of it in seconds. Look once, put right what is wrong in one edit, and go on.

````markdown
## home: What lifts the boat?
camera: push on boat

```svg
<svg viewBox="0 0 1920 1080">
  <rect width="1920" height="1080" fill="sky"/>
  <path depth="4" d="M-100 520 Q200 300 700 430 T1240 520 T2020 600 V900 H-100 Z" fill="grass-light"/>
  <rect x="700" y="400" width="585" height="450" fill="stone"/>
  <rect id="gate-open" x="1130" y="398" width="120" height="452" fill="wood"/>
  <g id="boat">
    <path d="M1390 680 H1830 L1800 756 H1440 Q1400 738 1390 680 Z" fill="#24435C"/>
    <rect x="1470" y="600" width="270" height="82" rx="10" fill="#D9483B"/>
    <text x="1742" y="680" font-size="96">🧑‍🌾</text>
  </g>
  <rect id="upper-canal" x="-20" y="430" width="712" height="132" fill="water"/>
  <rect id="lock" level="29%" x="718" y="430" width="532" height="420" fill="water"/>
  <rect x="1250" y="728" width="700" height="122" fill="water"/>
  <path d="M-20 560 H700 V850 H1940 V1100 H-20 Z" fill="soil"/>
  <path id="sluice" d="M600 566 V700 H716" fill="none" stroke="water" stroke-width="34"/>
  <rect x="690" y="386" width="28" height="176" fill="wood-dark"/>
  <rect id="gate" x="1250" y="386" width="32" height="466" fill="wood-dark"/>
</svg>
```

This boat has to get up to the upper canal, and there is no pump. So what lifts it?

## home: A box of stone

{gate: becomes gate-open} {boat: by -640,0 in 3 s} It goes into a box of stone, the lock, {gate-open: becomes gate} and the gate closes
behind it. Somebody opens the sluice. {sluice: flow} {lock: level 100% in 4 s} {boat: by 0,-300 in 4 s} Water from above runs down into
the lock, and the boat floats up with it. {pause 1}
````

Two movements with the same time stay in step, so the boat rises with the water. In any other scene, `:home#boat:` is this boat as an
icon.

## Film it

A camera, light or weather says something, or it is noise. What happens in the story decides:

what happens | how it is seen
---|---
somebody is alone with a problem | `camera: push on Sam`
one of thousands; it was small all along | `camera: pull`
where am I? | `camera: pan right`, or `## postcard: Lisbon \| 6:40 am`
it goes wrong | `{shake}`, then `light: dark` or `weather: storm`
only one thing matters now | `{focus Sam}`, or `light: on Sam`
into it, and out again | `enter: zoom boat` under the detour; `{zoom boat}`, `{zoom out}`
hours go by | `{dusk}`, `{night}`, `{dawn}` in one shot
long ago, or only thought | `grade: faded`, `enter: ripple`; `grade: dream`
meanwhile, somewhere else | `enter: wipe`
the end of a part | `enter: black`

What television adds has the same measure: a `{laugh}` after what is funny, never after a fact; `{freeze Sam | That is me}` where
somebody has to be explained; `{doom}` once, where it turns; `overlay: cctv` when somebody watches in secret. Two of them are a style,
ten are a mess. `nv help cinema`, `nv help tv` and `nv help drawing` have them all.

## Where to be bold

- Tell it from where nobody has stood: from inside the pipe, as the parcel, as the last file that nobody opens.
- Break the pattern once, at the turn: silence after music, one word on black, a scene upside down, the title only after a minute.
- A picture that means something else at the end: the same drawing, and one part of it is lit differently now.
- If no kind and no drawing can do it, code can: `references/custom.md`.
