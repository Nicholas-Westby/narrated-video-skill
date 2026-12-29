---
name: narrated-video
description: >-
  Makes MP4 videos from one short Markdown script, narrated or silent: free local English voices, captions that
  highlight the spoken word, animated diagrams, cartoon scenes, charts, maps, formulas, quizzes, code, terminals,
  annotated screenshots, photos, recordings with sound. Use it whenever the user wants any video: explainer, tutorial,
  demo, TLDR, summary, teaser, promo, reel, upright story for social media, preview of a day or week, slideshow,
  dialogue, screencast, a recording inside a video, or "explain this in a video".
license: MIT (LICENSE.txt)
---

# Narrated video

You write one Markdown file. `nv` speaks it, times pictures to words, draws, checks, and gives you one sheet to look at.
Never write frame, ffmpeg or timing code.

`nv` below means `node "${CLAUDE_SKILL_DIR}/scripts/nv.ts"` (in PowerShell `nv` is taken).
Needs Node 22.18 or newer; else see `references/node.md`. Run `nv setup` (0.6 GB) only when it asks.

## Steps

1. Collect facts and screenshots; never invent any. Then settle three things, and write them at the top:
   `idea:` the one sentence that stays, `format:` how it is told (mystery, cutaway, journey...: `nv help formats`), and
   `home:` the drawn scene that the film keeps coming back to (`nv help home`).
   Take type, approach and `length: 90 s` from the request. Ask only if the topic is unclear.
   Name the source behind each fact, `...17 percent.[^report]`, and at the end `[^report]: report.txt | Title` (or
   https://...): the page lists them. What you worked out yourself gets `[^?]`, and the voice says "probably".
2. Write `NAME.md`. `nv check NAME.md`: a second, no voice. Fix all `E` and `W` lines in one edit.
3. `nv build NAME.md` with a 10 minute timeout (if cut off, run it again). `E` stops it. After one
   round a `W` you disagree with may stay.
4. Look at the sheet it names, once. Does each picture show what is said? Do they alone tell the story? Fix, build,
   done.
   `nv at NAME.md 12.4` shows one moment full size.
5. Give the user the MP4 path and length, and what you assumed.

**Several films:** `nv build "clips/*.md"` (`check`, `page` too), with one sheet.

**Changing it later:** edit the script, build again: only what changed is made (keep the `.nv` folder).
`nv at NAME.md "words somebody quoted"` finds the script line. More: `references/iterate.md`.

**Web page or Claude artifact:** `nv page NAME.md` adds a player, the transcript to comment on, sources and a version. In the
script, `## page: Heading` is a section to read and to listen to, `## terms` explains words, and after comments `## versions` tells what is
new. Links too: `references/artifact.md`.

## The script

```markdown
---
title: Why DNS feels instant
type: explainer
metaphor: a hotel reception
---

## stage: How does a name find a computer?
bg: room
limit: a hotel has one book, the internet has millions of them
- 🙂 Guest at -10
- 💁 Receptionist at 50
- 📖 Guest book at 82
- 🔑 Room 12 on Receptionist hidden

{Guest: to 18} You type a name, and a page appears. Who looks it up? {Guest: say "Where is Ms. Lee?"} Picture a hotel.
The receptionist {Receptionist: to Guest book} checks the guest book. {Room 12: show} Room twelve. {Room 12: to Guest}
{Guest: swap 😃} And next time, it goes faster.

Now the real thing. The guest is {Guest: becomes 💻 Browser} your browser. The receptionist is {Receptionist: becomes 🔎 Resolver}
a resolver. And the book is {Guest book: becomes 🗂️ Name server} a name server. A hotel has just one book, though. The
internet has millions.

## flow: The real lookup
- 💻 Browser
- 🔎 Resolver
- 🗂️ Name server
- Browser -> Resolver: where is it?
- Resolver -> Name server: who knows?
- Resolver -> Browser: an address

Your browser asks the resolver. If it does not know, it asks a name server. Then the browser gets an address.
```

- `## kind: Title | Subtitle` starts a scene. Then options (`key: value`), items (`- `), a blank line, narration.
- `## home: Title` is the home. The first lists what is in it; later ones go on as it was left, so list only what is new.
- **An item appears when the voice speaks of it.** So give every item and arrow its own sentence, in the order listed,
  with a word or two of its label. When a sentence cannot name it, write `{Label}` before the word it belongs to.
  Say a number where it shall be seen.
- Labels: 1 to 4 words. Narration: short sentences, everyday words, "you".
- Same name in the next scene: it stays or walks over.

kind | shows | items and options
---|---|---
title, words | one sentence. `words`: the narration itself, in large type | none; `icon: 🐢` or `image: a.png`; `**marked**` words
list, steps, recap | one point at a time, then all; `recap` replays each one's moment | `- 🔒 Private \| stays on your laptop`
flow | boxes and arrows | `- 💻 Browser`, `- Browser -> Cache: asks`; `layout: row, column, circle, hub`
stage | a cartoon, for metaphor and story | `- 🙂 Sam at 20` (on the ground), `at 30,20` (x,y in %, in the air), `at -10` (still outside), `- 🔑 Key on Sam` (in their hand), `size 1.5`, `x5`, `hidden`; `bg: kitchen`; `limit:`
board | inside a system: things move and change in panels | `- 💾 Disk \| slow`, `- Ana: 500 in Disk`; `{Ana: copy to Memory}`, `{Ana: 400}`; read `nv help board`
question | a quiz, if one is wanted: time to think, then the answer | `- Two`, `- [x] Three \| why`; `{answer}`, `think: 5`
race | lanes on one clock: who waits, how far apart | `- First come: Report 8, You 1`; `unit: min`
dots | a share or a risk, one dot each | `- 1000 people`, `- 10 ill`, `- 9 of ill: positive`
atlas | a map or globe | `- Egypt`, `- Aswan 24.09,32.9`, `- Aswan -> Sudan: 🚢 2 days`; `{zoom Egypt}`
formula | its parts light up with their meaning | a `$$ E = mc^2 $$` block, then `- m \| the mass`
compare, table | two columns; three or more | `- Time \| 40 min \| 4 min`; `left: Before`, `right: After`, `win: right`; a table as in Markdown
map | metaphor = reality | `- 👩‍🍳 Cook = ⚙️ CPU`; `limit:`
chart, stat | bars, columns, line; 1 to 3 big numbers | `- After: 4 min`; `type: line`, `unit:`, `source:`, `highlight: After`; `- 3 h \| to answer, down from 9 h` is drawn to scale; `live: on` lets a rate run
receipt | a count, above all 0: its paper stays empty until "none" | `- 1200 Failed orders`, `- 0 Alerts`
edit | a mistaken belief, the evidence, a pencil that corrects it | `## edit: The picnic is [off -> indoors].`; read `nv help edit`
change | a new rule: only those move whose outcome changes | `rule: by 17:00 -> 16:55`; read `nv help change`
choose | what to take before you know what comes: the worst of each | read `nv help choose`
know | who can know what; what evidence leaves | read `nv help know`
timeline | a week, a plan, a history | `- Monday: 🛠️ Repair \| 2 days`
day | one day on a clock, backwards from what decides it | `- 9:00-9:15 🗣️ Standup`, `- before Release: Merge the fix > Tell support`; `{gap}`, `{all}`
code, terminal | lines light up; commands are typed | a ``` block, then `- 3-5 \| the loop`; `$ ` before commands; `file:`
shot | annotated screenshot | `image: a.png`; `- click "Save" \| Then save`, also box circle arrow underline spotlight zoom blur; `- keep #name \| Name` takes what was typed along as a note
photos | photos fill the picture | `- beach.jpg \| Cascais, Friday`; `style: prints`; first `nv look FOLDER`
clip | a recording, with its sound | `file: a.mp4` or `.wav`; `from: 2`, `to: 9`; `{play}` says when
drawing | your own picture: an SVG whose parts move | a ```svg block; `{fan: spin}`, `{pipe: draw}`, `{zoom tank}`; read `nv help drawing`
custom | the same, but in code | `module: x.ts`; read `references/custom.md`

On stage, people and animals walk: `{Thief: to Door}`. `{Sam: swap 😱}` changes the face of a smiley, `{Thief: say 😡}` or
`say "Hm?"` opens a bubble. `{Door: stamp "Access denied"}` is a verdict. A mark acts at the next word; on stage and flow also `count 9`, `show`, `hide`, `hop`, `shake`, `glow`, `dim`, `grow`.
Every scene takes `bg:` and `hold: 2` (extra seconds). `{pause 0.5}` waits: put it where the viewer should look or
think; `{your turn 8}` where they try it.
`say: SQL = sequel, Xi = shee` at the top fixes how words are spoken.
`{sound: cash}` plays at the next word, `music: a.mp3` under everything.

**Several speakers:** `voices: Ana = af_bella, Ben = bm_george` at the top; then `Ana: ...` is her turn.

`nv help KIND` shows all that a kind can do, `nv help WORD` any option, mark, voice, sound, backdrop or look.

**Screenshots:** `nv shot URL a.png click="Sign in" b.png type="#email=me@example.com" c.png` drives an installed browser
and prints targets; any words on the page will do. Never open the picture for pixels.
`blur "Ana"` hides private data.

**What moves or makes a sound:** `nv record URL click=Play wait=8000 a.mp4` films a page with its sound, `nv look FILE` tells
what is in any recording, and a `clip` scene plays it. Never record the user's desktop without asking. More:
`references/clips.md`.

## Settings

type | aim for (s) | beats
---|---|---
tutorial | 45-180 | the result, what you need, one scene per step (shot, code, terminal), how to tell it worked
overview | 50-130 | a question, its answer, the parts, the parts together, why it matters
tldr | 15-50 | the conclusion (`receipt`, `stat`, `change`), two or three reasons, what to do
teaser | 10-30 | what it is (`words`), what one gets, when and where
day | 25-80 | one `day` scene; for a week, a `timeline`
explainer | 50-150 | a question, the thing itself at work (`board`, `race`, `drawing`), the idea; or first a metaphor on a `stage` (below)

`approach` sets voice, look and motion: `straightforward` (plain), `engaging` (curious),
`entertaining` (playful, a running metaphor), `story` (unhurried), `brisk` (news desk), `technical`
(exact). Override: `look: daylight, midnight, pop, storybook, blueprint, broadcast, print, brass, scope`
(`nv help looks`), `voice:`, `motion: calm, lively, bouncy`, `sounds: on, off` (effects), `size: 1080p, 720p, vertical,
square`, `captions: on, off, file`.

**Without a voice** (`voice: none`) captions carry the words. With `captions: off` too, write no narration.

## What makes it good

- **Shorter wins.** 160 words are a minute. Two to four sentences per scene.
- **Let viewers find out.** Open with a question about a picture that is already there. Then show what settles it before you
  say it. No greeting, no announcements. End at home, with the idea.
- **Show, do not decorate.** Something changes on screen every 5 to 8 seconds, always the thing being said. Show the thing
  itself, not an icon of its kind.
- **A metaphor must work, and must end.** One world, everyday names. Somebody wants something, gets into trouble, and is
  rescued by exactly the thing you explain. Then each `becomes` its real part, you say where the comparison breaks
  (`limit:`). No metaphor for what is short, serious or concrete.

More: `references/craft.md`. Small machine, no network, trouble: `references/trouble.md`.
