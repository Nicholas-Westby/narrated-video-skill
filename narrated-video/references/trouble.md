# When something is slow, missing or odd

`nv doctor` checks everything the skill relies on and says what to do. Exit codes: 0 done, 1 a crash (please read the
trace), 2 a problem in the script, 3 something is not installed.

## Where to look

`.nv/NAME/` next to the script (NAME is that of the video: with `--out tall.mp4` it is `.nv/tall/`):

| file | tells |
|---|---|
| `events.jsonl` | every step as it happened: seconds, memory, the full output of the voice and of ffmpeg. The last line names what a crash was doing |
| `report.json` | all times: scenes, items with the word that triggered them, actions, captions, warnings, voice notes. Search it, do not read it whole |
| `draft.json` | the same from the last `nv check` |
| `sheet.jpg`, `at-*.png` | pictures |

An item at the wrong moment: search `report.json` for its label; `word` is the spoken word it was tied to, `""` means
nobody says it. Then put `{Label}` before the right word. All warnings and their meaning: `nv help lints`.

## Slow or small machines

The tool looks at free memory and cores and starts fewer processes when there is little. With six cores, a video of one
minute took 45 seconds: 29 for the voice, 16 for the pictures. To help it further:

- Draft with `nv check` (one second, 0.1 GB). Build once, at the end.
- `--size 720p` saves a third of the drawing time and of the memory; `fps: 24` a fifth more. Text stays sharp in both.
- `NV_JOBS=1` draws in one process: 0.8 GB, or 0.5 GB with 720p, and a third slower. The voice needs 1.3 GB for each
  process that makes it, so close the browser meanwhile.
- Run a long build in the background. One that was cut off by a time limit goes on where it stopped when you run it
  again. `--only 1-5` makes a part first.
- Builds run at low priority: while something else keeps the computer busy, they wait for it and take longer.
- "no picture for 120 s": the build stopped a scene that hung. If the computer is only that slow, `NV_PATIENCE=600` waits longer.

## Installing

Everything goes into `~/.cache/narrated-video` and `~/.cache/local-tts`, and copies of downloads into the usual caches of npm;
nothing into system folders. `nv setup` can be run again at any time and goes on where it stopped.

| problem | what helps |
|---|---|
| no Node, or too old | `references/node.md` |
| behind a proxy | set `HTTPS_PROXY` and `NODE_USE_ENV_PROXY=1`; `npm config set proxy URL`; for a company certificate `NODE_EXTRA_CA_CERTS=file.pem` |
| GitHub is blocked | nothing to do: the bundled copy of local-tts is used, and ffmpeg comes from the npm registry. `nv setup --offline` does not even try |
| no network at all | copy both folders from a machine with the same system and processor |
| another place for them | `NARRATED_VIDEO_HOME`, `LOCAL_TTS_HOME` |
| no network for `music: calm` | a file next to the script; or bring the folder `music` of another computer, `NV_MUSIC=/path/music` |
| own ffmpeg | `NV_FFMPEG=/path/ffmpeg` (it must have libx264) |
| no Edge or Chrome for `nv shot` and `nv record` | `nv setup --browser` (210 MB), or `NV_BROWSER=/path`; or use pictures from elsewhere with `x,y,w,h` as targets |
| "this Linux lacks libnss3.so, ..." (WSL, containers) | `nv setup --browser` unpacks them from the archive of Debian or Ubuntu into the skill's own folder; elsewhere ask an administrator |
| "No usable sandbox" (some Linux systems) | `NV_BROWSER_FLAGS=--no-sandbox`, only for pages you trust |
| boxes instead of letters in screenshots | the computer has no fonts: put a `.ttf` into `~/.local/share/fonts` |

## The voice

- It speaks English, American and British. For other languages use `voice: none` and let the text on screen carry the
  video, or say so to the user.
- local-tts is found in this order: `NV_TTS`, the user's or project's skills folder, a copy fetched from GitHub, the
  copy in `backup/`. A newer version that answers differently is tried first and the bundled one takes over.
- Words that `nv check` or `nv build` calls "guessed" are in no dictionary, mostly names; "probably" are those that only a less careful
  dictionary has. Say how they sound at the top of the script: `say: Kalman = kal-man, Xi = shee` (or `Kalman = /kˈælmən/` for exact sounds).
  `[word](=as it sounds)` does it for one place only.
- The voice's dictionaries also have some ordinary words wrong, often without a word about it: "walkthrough" was a walk-throw. The
  known ones are put right in `scripts/lib/say.ts`. When somebody hears another, `say:` puts it right in this film, and a line in
  `MISSAID` there in every film. `lexicon: names.json` with `{"Novalume": "Nova Loom"}` serves all films that name the file.
- An A that is the name of something ("client A", "A waits for B") is said as the letter, any other as the article. Only listening
  tells when it took the wrong one. Then `[A](/ˈˈA/)` is the letter, and stays apart from the next word, and `[A](/ɐ/)` is the article.

## Recordings

- "only N pictures a second": the computer could not keep up. `--scale 1` or a smaller `--size`, and nothing else running.
- "the page played no sound": press play with a step (`click=`), give it time (`wait=4000`), and see with `nv shot` whether
  the step did what you expected. Some sites play only after a cookie question is answered.
- A step that waits for something: `wait=.selector` goes on as soon as it is there (25 s at most).
- A clip that begins too early or too late: `from:` and `to:` take tenths, `nv look FILE 3-6` shows twelve pictures in between.

## Pictures

- An icon that is missing was not in the set: use another emoji, or `:name:` for an icon from lucide.dev (`:git-branch:`).
- Text cut off or small: fewer words. The tool shrinks text to fit, warns when it gets too small, and never lets it
  run out of its box.
- Colours: `accent: "#1757FF"` in the front matter; the text on it turns black or white by itself.
