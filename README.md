# narrated-video

A skill for Claude that turns one short Markdown file into a narrated video. Each film settles three things first: one idea,
a format that suits it, and one drawn scene that it keeps coming back to. It can speak with one voice or several, and show
drawings whose parts move, cartoon scenes, diagrams, charts, maps, formulas, code, terminals, annotated screenshots, photos,
recordings with their sound, and scenes that Claude programs for this one film.

On its web page, viewers can listen to a section, look up terms and sources, see that a new version is there, jump to an
answer that comes later and back again, switch music and laughter off, turn the values of a drawing, and comment on its words.

Everything runs on your own computer. It is free, needs no API key and no admin rights, and is made for Windows, macOS and
Linux. It is tested on Windows 11, Ubuntu and macOS 27.

![Frames from thirteen videos made with this skill](examples/frames.jpg)

Claude writes the script. The skill does the rest: it speaks the text, finds the time of every word, lets each picture
appear when the voice mentions it, checks the result, and shows Claude one sheet of frames to look at. That keeps the
number of tokens small.

## Install

You need Node 22.18 or newer ([without admin rights](narrated-video/references/node.md)) and 0.6 GB of disk.

```bash
mkdir -p ~/.claude/skills && cp -R narrated-video ~/.claude/skills/        # in a clone of this repository
node ~/.claude/skills/narrated-video/scripts/nv.ts setup
```

In PowerShell:

```powershell
New-Item -ItemType Directory -Force "$HOME\.claude\skills"; Copy-Item -Recurse -Force narrated-video "$HOME\.claude\skills\"
node "$HOME\.claude\skills\narrated-video\scripts\nv.ts" setup
```

The last line is optional: Claude runs it when it makes the first video. For one project only, copy the folder to
`.claude/skills/` in that project.

## Ask for a video

- "Make a two minute video that shows new users how to add a plant. The app runs on localhost:4173."
- "Turn this report into a TLDR video for people who will not read it."
- "Explain two-factor authentication to our non-technical colleagues, and make it fun."
- "Give me a video preview of my Thursday."
- "Record the new alarm sound in our app, and show it in a short video for the team."
- "Make a silent 15 second teaser for our open evening, upright, with our logo and our colour."
- "Let two people talk about it: one asks what everybody asks, the other one knows."
- "Turn the photos in this folder into a one minute video about our trip. Ask me who is on them."
- "Put the video on a page where my team can comment on it."
- "The part about the cache is too fast, and the button is called Save now."

| type | for |
|---|---|
| tutorial | how to do something, with screenshots, code or a terminal |
| overview | what something is and how its parts fit |
| tldr | the point of something long |
| day | a preview of a day or week |
| explainer | how something works, through a metaphor that is marked as one |
| teaser | a few seconds that make people come, try or read something |

Each can be `straightforward`, `engaging`, `entertaining`, `story`, `brisk` or `technical`; wide, upright or square; with a
voice or silent; in your own colour and with your logo.

## What goes into a film

| | |
|---|---|
| one idea | `idea:`, `format:` and `home:` stand at the top. The film ends where it began, and there the idea can be seen |
| sources | `[^report]` behind a sentence names the file, the page or the person it is from. What was only worked out says "probably", and the check listens for that |
| drawings | an SVG whose parts have names: the voice moves, lights, opens, fills and turns them, without any code |
| a camera | it pushes in, pulls out, follows, blurs what does not matter; there is night, rain, fog and split pictures |
| television | formats from a newscast to a game show, with several cameras, whip pans, captions for names, stings, postcards, a soft lens, and an audience of real people that laughs |
| music | old recordings that are free to use, fetched when a film asks for one. No music lies in this repository |
| questions | `{later: What it costs}` tells viewers when their question is answered |
| checks | lines that run through a label, words that spill out of their box, facts without a source: some forty kinds of faults, found in a second and before anybody looks at a picture |

## Cast and art direction

![Sample of characters, creatures, objects and patterns drawn by the renderer](examples/gallery.jpg)

Use a short name for a recurring design. For example, define `art pip: steampunk head=fox hold=watchworks` in the
script header and put `- :art/pip: Pip at 25` on stage. Put `{Pip: face worried}` or
`{Pip: art pose=wave hold=none}` at the word where the picture changes.

Browse thumbnails with `nv gallery`, `nv gallery roles`, `nv gallery forms` or `nv gallery styles spy`.
The [art guide](narrated-video/references/art.md) covers custom sprite sheets, repeat patterns, finishes and
moving a prop between actors. [The missing moon](examples/moon.md) puts a detective, an octopus and a black hole
in one scene. [The shape of time](examples/time.md) moves from a film portrait to clockwork, oil paint and abstraction.
The [built-in stills](dev/subjects.md) are generated illustrations for storytelling.
The library renders locally with the usual setup.

## What it costs

One run each with Claude Code, in December 2026, on a desktop computer with six cores. The time includes speaking, drawing and
checking; the cost includes everything that Claude read.

| request | model | Claude wrote | cost | time |
|---|---|---|---|---|
| Two-factor authentication for colleagues, entertaining, 90 seconds | Sonnet 5.6 **without** the skill | 16,400 tokens | $0.32 | 4.4 min |
| the same | Sonnet 5.6 | 3,300 tokens | $0.13 | 2.6 min |
| the same | Haiku 5.5 | 5,500 tokens | $0.01 | 2.2 min |
| the same, polished over several rounds | Opus 5.6 | 8,500 tokens | $0.72 | 6.1 min |
| How a database survives a power cut, for engineers, 4.5 minutes | Opus 5.6 | 9,500 tokens | $0.54 | 6.5 min |
| A report of two pages as a TLDR | Haiku 5.5 | 3,700 tokens | $0.01 | 1.1 min |
| A silent upright teaser of 17 seconds, with logo and colour | Haiku 5.5 | 6,700 tokens | $0.01 | 0.7 min |
| What a file of code does, on a page with links | Sonnet 5.6 | 4,800 tokens | $0.17 | 1.9 min |
| The new sound of an app, filmed next to the old one | Opus 5.6 | 2,300 tokens | $0.31 | 1.8 min |
| Eight photos, two speakers, music and a page of facts | Haiku 5.5 | 14,600 tokens | $0.02 | 4.3 min |
| How noise-cancelling headphones work, with sound waves drawn by its own code | Opus 5.6 | 11,100 tokens | $0.56 | 6.4 min |
| Why a silent server is not a dead one, on a page | Opus 5.6 | 10,400 tokens | $0.77 | 4.6 min |
| Three changes to a finished video | Haiku 5.5 | 3,300 tokens | $0.01 | 1.1 min |

## What a script looks like

```markdown
---
title: What a cache really does
type: explainer
metaphor: a sandwich shop
idea: The first visit pays for all the others
format: before and after
home: stage
---

## home: The counter shelf
bg: shop
- 🧑‍🍳 Cook at 18
- 🗄️ Shelf at 48
- 🙂 Customer at 80
- 🥪 Spare at Shelf hidden

So the cook gets clever. From now on, {Spare: show} a spare one waits on the shelf. {Customer: say "Cheese, please!"}
The next customer wants the same. {Spare: to Customer} {Customer: swap 🤩} And has it at once.
```

There are no times in it. An item appears when the voice says its name, and marks like `{Spare: to Customer}` act at the
next word. `## home:` is the scene that the film comes back to, and there it goes on as it was left.

Whole scripts to start from:

- [a boat that nobody lifts](examples/lock/lock.md): one drawing whose gates and water move, and what each fact is from
- [a metaphor that explains a cache](examples/cache.md)
- [a day, told backwards from its deadline](examples/thursday.md), and [a report about the alerts that never came](examples/outage.md)
- [a child asks, a grandfather answers](examples/sky.md), and [a game show with three voices](examples/quiz.md)
- [a tutorial with screenshots](examples/plants/plants.md), which keeps what was typed on a note and ticks it off, and [an app
  that is heard](examples/piano/chords.md)
- [a pencil that corrects one word](examples/sum.md)
- [a silent teaser, upright](examples/open-evening/open-evening.md)
- [a director who needs a cast by midnight](examples/cast/cast.md): every actor, backdrop and style in it comes from a few words
- [the film about this skill](examples/skill/skill.md), which shows its own script and marks the word that it is saying
- [how much of a QR code you can cover](examples/qr/qr.md): nearly four minutes, with a code that viewers
  can scan off their screen
- [one drawing that goes on for a whole video](examples/sound/numbers.md), with [its code](examples/sound/wave.ts)
- [two machines, of which only one will ever stop](examples/beaver/beaver.md), with a sound that is computed from their steps
- by Codex: [four dice, and whoever picks first loses](examples/dice/dice.md), [why the wait for a train is so
  long](examples/beat/beat.md); and after films by Codex: [who gets the hills?](examples/crews/crews.md) and [once
  around](narrated-video/examples/coin.md)

## Use it directly

```bash
nv() { node ~/.claude/skills/narrated-video/scripts/nv.ts "$@"; }
nv check cache.md            # mistakes, warnings and the length, in a second
nv build cache.md            # cache.mp4, and a sheet of frames to look at
nv build "clips/*.md"        # many videos in one go, and one sheet for all of them
nv at cache.md 0:41          # one moment, or the place where some words are spoken
nv shot URL a.png click="Sign in" b.png     # screenshots that annotations can point into by name
nv record URL click=Play wait=8000 a.mp4    # a page as a film, with the sound it plays; a.wav for the sound alone
nv look a.mp4                # what is in a recording: length, where there is sound, twelve pictures
nv look photos/              # all photos of a folder on one sheet, in the order they were taken
nv page cache.md             # a web page: player that remembers your place, links, and a transcript to comment on
nv help
```

In PowerShell `nv` is taken (it creates a variable, without a word), so choose another name:
`function nvid { node "$HOME\.claude\skills\narrated-video\scripts\nv.ts" @args }`.

After an edit, only the scenes that changed are made again.

## Pictures, films and sound from the screen

Pages are captured by an installed browser that has no window: nothing pops up, nothing comes out of the speakers, and
nothing else on your screen can get into the picture. `hide=.email` or `hide="Ana Lee"` covers private data from the
first picture on. In the video, a `clip` scene plays a recording: the voice waits for its sound or talks over it, marks and
captions follow it, and its loudness is matched to the voice. Programs on the desktop can be recorded too, but Claude asks
you before it does that. That is the least tested part: the way it works was tried on Windows only. All of it is in [`references/clips.md`](narrated-video/references/clips.md).

[`narrated-video/SKILL.md`](narrated-video/SKILL.md) is what Claude reads. The files in
[`narrated-video/references/`](narrated-video/references) are read only when needed: craft, pictures of your own, recordings,
changing a video, pages and artifacts, programming a scene, trouble, and Node without admin rights.

## The voice

The voice comes from another skill, [local-tts](https://github.com/Nicholas-Westby/local-tts-skill). This skill uses the copy
that you already have, or else fetches it from GitHub, or else unpacks the one in `narrated-video/backup/`. If a newer
local-tts answers in a way that this skill does not understand, the bundled copy takes over. English only.

Several people can talk in one video: `voices: Ana = af_bella, Ben = bm_george` at the top, then `Ana: ...` in the
narration. Captions show who speaks, and on a stage that figure moves. `{sound: drum}` plays one of the built-in sounds
or a file of yours. `music: calm` fetches a free recording that fits (or `music: song.mp3` takes yours), and it steps back
whenever somebody speaks. Viewers can switch music and laughter off, on the page and in the sound menu of their player.

## Working on the skill

```bash
npm install        # the compiler; also turns on the pre-commit hook
npm run check      # types
npm test           # three to four minutes; what needs `nv setup` or a browser is skipped without it
```

- **TypeScript only.** `dev/ts-only.ts` refuses any other code, and any way around the compiler. The hook and a test run it.
- `words.txt` and `phrases.txt` list every word and phrase in the repository; `word-changes.txt` and `phrase-changes.txt` show
  which ones are new since the last push, so that a typo or an odd term stands out. The hook keeps them up to date.
- `node dev/backup.ts` refreshes the bundled copy of local-tts.

Claude wrote the skill. Codex reviewed it, and then made films of its own to show what it could not do yet. From these come
the day that is told backwards, the receipt that stays empty, the pencil that corrects a sentence, the note that keeps what
was typed, the pause in which viewers do it themselves, the switch between two views, lists that show one thing at a time, the drawing tools for own
scenes, and the looks `print`, `brass` and `scope`.

## Licence

MIT. What the setup downloads has licences of its own: [`THIRD_PARTY_NOTICES.md`](narrated-video/THIRD_PARTY_NOTICES.md).
