---
name: narrated-video
description: >-
  Makes MP4 videos from one short Markdown script, narrated or silent: free local English voices, captions that
  highlight the spoken word, animated drawings and diagrams, cartoon scenes, charts, maps, formulas, quizzes, code, terminals,
  annotated screenshots, photos, recordings with sound. Use it whenever the user wants any video: explainer, tutorial,
  demo, TLDR, summary, teaser, promo, reel, upright story for social media, preview of a day or week, slideshow,
  dialogue, screencast, a recording inside a video, or "explain this in a video".
license: MIT (LICENSE.txt)
---

# Narrated video

You write one Markdown file. `nv` speaks it, times pictures to words, draws, checks, and shows you one sheet.
Write no frame, ffmpeg or timing code.

`nv` below means `node "${CLAUDE_SKILL_DIR}/scripts/nv.ts"` (in PowerShell `nv` is taken).
Needs Node 22.18, else see `references/node.md`. Run `nv setup` (0.6 GB) only when it asks.

## Steps

1. Collect facts and screenshots. Never invent them. Start with `idea:` (one memorable sentence), `format:` (`nv help formats`)
   and `home:` (recurring scene, `nv help home`). Take type, approach and `length: 90 s` from the request.
   Source every fact with `[^report]`. Mark inferences `[^?]` and say "probably".
2. Write `NAME.md`. `nv check NAME.md`: a second, no voice. Fix all `E` and `W` in one edit.
3. `nv build NAME.md` with a 10 minute timeout (if cut off, run it again). `E` stops it. After one
   round a `W` you disagree with may stay.
4. Look at the sheet it names, once: do the pictures show what is said, and tell the story alone? Fix, build, done.
   `nv at NAME.md 12.4` shows a moment full size.
5. Give the user the MP4 path, its length and your assumptions.

**Changing it later:** edit the script, build again: only what changed is made (keep `.nv`).
`nv at NAME.md "words somebody quoted"` finds the script line. More: `references/iterate.md`.

**Web page or Claude artifact:** `nv page NAME.md` adds a player, transcript, sources and version.
Use `## page: Heading` for sections, `## terms` for definitions and `## versions` for changes. See `references/artifact.md`.

## The script

```markdown
---
title: Why DNS feels instant
type: explainer
idea: Somebody close to you already knows the way
format: cutaway
metaphor: a hotel reception
---

## home: How does a name find a computer?
bg: room
light: night, lamp Guest book
- 🙂 Guest at -10
- 💁 Receptionist at 50
- 📖 Guest book at 82
- 🔑 Key on Receptionist hidden

{Guest: to 18} You type a name, and a page appears. Who looks it up? {Guest: say "Where is Ms. Lee?"} Picture a hotel.
The receptionist {Receptionist: to Guest book} checks the guest book. {Key: show} Room twelve! {Key: to Guest}
{Guest: swap 😃} That took a while.

## flow: The real lookup
camera: follow
- 💻 Browser
- 🔎 Resolver
- 🗂️ Name server
- Browser -> Resolver: where is it?
- Resolver -> Name server: who knows?
- Resolver -> Browser: an address

Your browser asks a resolver. If that does not know, it asks a name server. Then the browser gets an address, and the
resolver keeps a copy.[^rfc]

## home: And the next guest?
limit: a hotel has one book, the internet has millions of them

{focus Receptionist} The next one with that question probably does not wait at all:[^?] somebody close already knows.
{focus off} The guest is {Guest: becomes 💻 Browser} your browser, the receptionist {Receptionist: becomes 🔎 Resolver} the
resolver, and the book {Guest book: becomes 🗂️ Name server} a name server. A hotel has just one book, though. The internet
has millions.

[^rfc]: https://www.rfc-editor.org/rfc/rfc1034 | RFC 1034, Domain names
```

- `## kind: Title | Subtitle` starts a scene. Then options (`key: value`), items (`- `), a blank line, narration.
- `## home: Title`: the first lists what is in it; later ones go on as it was left and list only what is new.
- **An item appears when the voice speaks of it.** So give each its own sentence, in the order listed, with a word or two
  of its label. When a sentence cannot name it, write `{Label}` before the word it belongs to.
  Say a number where it shall be seen.
- Labels: 1 to 4 words. Narration: short sentences, everyday words, "you".
- Same name in the next scene: it stays or walks over.

The kinds are shortcuts, not the menu: what makes this film unlike any other, draw yourself (`drawing`). Its parts are
icons everywhere: `- :home#pump: Pump`. `references/picture.md`

**Characters, things and backdrops from a few words:** `- :art/spy,head=fox: Pip`, `{Pip: face curious}`,
`bg: :art/starry-night:`. `nv help art` lists them, `nv gallery styles spy` shows them on a sheet. `references/art.md`

kind | shows | items and options
---|---|---
title, words | one sentence. `words`: the narration itself, in large type | none; `icon: 🐢` or `image: a.png`; `**marked**` words
list, steps, recap | one point at a time, then all; `recap` replays each one's moment | `- 🔒 Private \| stays on your laptop`
flow | boxes and arrows | as above; `layout: row, column, circle, hub`
stage | a cartoon, for metaphor and story | `- 🙂 Sam at 20` (on the ground), `at 30,20` (x,y in %, in the air), `at -10` (still outside), `- 🔑 Key on Sam` (in hand), `size 1.5`, `x5`, `hidden`; `bg: kitchen`; `limit:`
postcard | a place from outside, before what happens there | `## postcard: Lisbon \| 6:40 am`
board | inside a system: things move and change in panels | `- 💾 Disk \| slow`, `- Ana: 500 in Disk`; `{Ana: copy to Memory}`, `{Ana: 400}`; `nv help board`
question | a quiz, if one is wanted: time to think, then the answer | `- Two`, `- [x] Three \| why`; `{answer}`, `think: 5`
race | lanes on one clock: who waits, how far apart | `- First come: Report 8, You 1`; `unit: min`
dots | a share or a risk, one dot each | `- 1000 people`, `- 10 ill`, `- 9 of ill: positive`
atlas | a map or globe | `- Egypt`, `- Aswan 24.09,32.9`, `- Aswan -> Sudan: 🚢 2 days`
formula | its parts light up with their meaning | a `$$ E = mc^2 $$` block, then `- m \| the mass`
compare, table | two columns; three or more | `- Time \| 40 min \| 4 min`; `left: Before`, `right: After`, `win: right`; a Markdown table
map | metaphor = reality | `- 👩‍🍳 Cook = ⚙️ CPU`; `limit:`
chart, stat | bars, columns, line; 1 to 3 big numbers | `- After: 4 min`; `type: line`, `unit:`, `source:`, `highlight: After`; `- 3 h \| to answer, down from 9 h` is drawn to scale
receipt | a count, above all 0: its paper stays empty until "none" | `- 1200 Failed orders`, `- 0 Alerts`
edit | a mistaken belief, the evidence, a pencil that corrects it | `## edit: The picnic is [off -> indoors].`; `nv help edit`
change | a new rule: only those move whose outcome changes | `rule: by 17:00 -> 16:55`; `nv help change`
choose | what to take before you know what comes: the worst of each | `nv help choose`
know | who can know what; what evidence leaves | `nv help know`
timeline | a week, a plan, a history | `- Monday: 🛠️ Repair \| 2 days`
day | one day on a clock, backwards from what decides it | `- 9:00-9:15 🗣️ Standup`; `nv help day`
code | lines light up | a ``` block, then `- 3-5 \| the loop`; `file:`
terminal | commands are typed, then their output | a ``` block, `$ ` before commands; no `- ` lines
shot | annotated screenshot | `image: a.png`; `- click "Save" \| Then save`, also box circle arrow underline spotlight zoom blur
photos | photos fill the picture | `- beach.jpg \| Cascais, Friday`; `style: prints`; first `nv look FOLDER`
clip | a recording, with its sound | `file: a.mp4` or `.wav`; `from: 2`, `to: 9`; `{play}` says when
drawing | your own SVG, whose parts move | a ```svg block; `{fan: spin}`, `{pipe: draw}`, `{zoom tank}`; `nv help drawing`
custom | the same, but in code | `module: x.ts`; `references/custom.md`

On stage, people and animals walk: `{Thief: to Door}`. `{Sam: swap 😱}` changes the face of a smiley, `{Thief: say 😡}` opens a
bubble. `{Door: stamp "Access denied"}`. A mark acts at the next word; on stage and flow also
`count 9`, `show`, `hide`, `hop`, `shake`, `glow`, `dim`, `grow`.
Every scene takes `bg:` and `hold: 2` (seconds). `{pause 0.5}` waits where viewers should look or think,
`{your turn 8}` where they try it.

**Film it.** Scenes take `camera: push on Sam`, `light: night`, `weather: rain`, `grade: noir`, `enter: wipe`,
and the narration `{zoom Sam}`, `{focus Sam}`, `{shake}`, `{night}`: `nv help cinema`. Television adds `{laugh}`, `{doom}`,
`{cut Sam}`, `{freeze Sam}`, `overlay: cctv`, `format: sitcom`: `nv help tv`. One where the story turns, not
all everywhere.

**Anticipate.** Where viewers would ask or object now, `{later: SCENE TITLE | what one learns there}` says
when that comes; on the page it leads there and back. One a minute: `nv help later`.

`say: SQL = sequel, Xi = shee` at the top fixes how words are spoken.
`{sound: cash}` plays at the next word, `music: calm` under everything (`nv help music`).

**Several speakers:** `voices: Ana = af_bella, Ben = bm_george` at the top; then `Ana:` begins her turn.

`nv help KIND` shows what a kind can do, `nv help WORD` any option, mark, sound or look.

**Screenshots:** `nv shot URL a.png click="Sign in" b.png type="#email=me@example.com" c.png` drives an installed browser
and prints targets. Never open the picture for pixels. `blur "Ana"` hides private data.

**Recordings:** `nv record URL click=Play wait=8000 a.mp4` films a page with its sound, `nv look FILE` tells what any
recording holds, and a `clip` scene plays it. Never record the user's desktop without asking. More: `references/clips.md`.

## Settings

type | aim for (s) | beats
---|---|---
tutorial | 45-180 | the result, one scene per step (`shot`, `code`, `terminal`), how to tell it worked
overview | 50-130 | a question, its answer, the parts, the parts together
tldr | 15-50 | the conclusion (`receipt`, `stat`, `change`), two or three reasons, what to do
teaser | 10-30 | what it is (`words`), what one gets, when and where
day | 25-80 | one `day` scene; for a week, a `timeline`
explainer | 50-150 | a question, the thing itself at work (`drawing`, `board`, `race`), the idea

`approach` sets voice, look and motion: `straightforward` (plain), `engaging` (curious),
`entertaining` (playful), `story` (unhurried), `brisk` (news desk), `technical`
(exact). Override: `look: daylight, midnight, pop, storybook, blueprint, broadcast, print, brass, scope`,
`voice:` (`none`: silent), `motion: calm, lively, bouncy`, `sounds: on, off`, `size: 1080p, 720p, vertical,
square, cinema`, `captions: on, off, file`.

## What makes it good

- **Shorter wins.** 160 words are a minute. Two to four sentences per scene.
- **Let viewers find out.** Open with a question about a picture that is already there. Show what settles it before you
  say it. No greeting, no announcements. End at home, with the idea.
- **Show, do not decorate.** Something changes every 5 to 8 seconds, always the thing being said: the thing itself, not an
  icon of its kind.
- **A metaphor must work, and must end.** One world, everyday names; trouble, until the thing you explain comes to the
  rescue. Then each `becomes` its real part, and you say where the comparison breaks (`limit:`). None for what is short,
  serious or concrete.

More: `references/craft.md`. Trouble: `references/trouble.md`.
