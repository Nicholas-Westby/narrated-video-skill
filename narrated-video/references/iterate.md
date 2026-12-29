# Changing a video that exists

Everything a build makes is kept in the hidden folder `.nv` next to the script: one voice clip and one piece of
encoded video per scene, each filed under what it was made from. A build makes only what is missing, and joins the
rest without encoding it again. So never start over: edit the script and build again. Keep the script and `.nv`
together, tell the user where they are, and do not delete `.nv` to "clean up" (it is ignored by git; deleting it costs
time, nothing else). A copy of the script under another name in the same folder uses the same clips.

| you change | made again |
|---|---|
| words or pauses of a scene | its voice and picture, and the picture of the next scene, into which it fades |
| a mark, icon, item, option, screenshot or recording of a scene | the picture of that scene and the next; no voice, and every word stays where it was |
| the order of scenes, one scene more or less | the pictures around the change |
| look, motion, accent, size, captions | all pictures; no voice |
| `sounds:`, `music:`, `laughs:`, `{sound: ...}` | only the sound |
| the voice of one speaker in `voices:` | the scenes in which they speak |
| voice, speed, approach | everything |
| `[^sources]`, links, on words or as `link:` lines, `title:`, `note:`, `before:`, `next:`, `{poster}`, `facts:`, `artifact:`, `## terms`, `## versions` | nothing: only `nv page` |
| a `## page:` section | nothing in the film; `nv page` reads the changed paragraph aloud |

## The loop

1. **Find the place.** `nv at NAME.md "words somebody quoted"` prints the time, scene and script line where they are
   spoken, and saves that frame. `nv at NAME.md 0:41` does the same for a time. Then use Grep and Edit on those
   lines; do not read the whole script again, and do not write it anew.
2. **Edit everything at once.** Collect all remarks first: five edits and one build cost a fifth of five rounds.
3. `nv check NAME.md`, then `nv build NAME.md`. It names a picture of **only the scenes that look different**
   (`changed.jpg`; all of them are in `sheet.jpg`). If it says that nothing looks different, there is nothing to look at.
   A build that was cut off goes on where it stopped: run it again. One that is still running stops by itself as soon as you
   start a newer one.
4. Unsure about one scene? `nv build NAME.md --only 4` (or `3-5`) makes `.nv/NAME/scene-4.mp4` in a few seconds. For the
   motion of a moment, `nv at NAME.md 20-21.5` puts twelve frames on one strip. It also prints how loud the finished film
   is meanwhile: whether a sound comes and goes with the picture, without listening.

## What a remark usually needs

| remark | edit |
|---|---|
| "too fast here" | `hold: 1.5` on the scene, `{pause 0.6}` before the word, or fewer words |
| "too slow", "boring" | cut sentences; split a long scene; let items appear one by one |
| "make it one minute" | `length: 1 min` at the top: `nv check` then says how many words are too many. Cut whole sentences, not words |
| "that appears too early or late" | `{Label}` right before the word it belongs to |
| "I did not get it" | one idea less in that scene, or one concrete example; not more text |
| "sounds wrong" | `say: Nguyen = win` at the top |
| "I would like to try that myself" | `dial:` and `try:` on that scene (`nv help dial`), then `nv page` |
| "wrong thing circled" | another target; `nv help shot` |
| "make it more fun" or "more serious" | `approach:`, then adapt the words of the first and last scene |

## Many films at once

`nv check "clips/*.md" --sheet`, then `nv build "clips/*.md"` (or several names) takes every script there that has scenes. The
voice is loaded once for all of them, and the next film is drawn while the last one is being joined, so a series takes
far less time than its films one by one. Each film gets one line. One with a mistake in it is named and left out, and the others are made.

- Look at `.nv/_films/sheet.jpg`, once: every scene of every film **that looks new**. `.nv/NAME/sheet.jpg` shows more of one.
- Correct several scripts, then run the same command again: films that have not changed cost nothing. It also goes on where
  it was cut off, so with more than a few films run it in the background.
- Give all of them the same front matter (look, voice, type), so that they are seen to belong together, and each its own first
  picture. Every one must make sense alone: no "as we saw", no "in the next video".
- `nv page "clips/*.md" --title "..."` puts them all on one page, with a list to choose from.

## Going back, and versions

- Every script that became a video is kept as `.nv/NAME/history/001.md`, `002.md` and so on. Copy one back over
  `NAME.md` and build: seconds, because its clips are still there.
- A version for phones: `nv build NAME.md --size vertical --out NAME-vertical.mp4`. The voice is reused.
- A short cut: copy the script, delete scenes, set `type: tldr`. Scenes that stay are not made again.
- Screenshots of an app that has changed: `nv shot again` takes every picture of the folder again with the steps that
  made it (`nv shot again login.png` only that one). Annotations name their targets, so they move along. Recordings are
  made anew with `nv record again`; then compare the seconds it prints with `from:`, `to:` and `{play to 3.3}` in the script.
- Next week's edition: copy last week's script and change the facts.

## In another session or on another machine

The script is the source and the only thing that must survive; with `.nv` beside it, nothing is made twice. When a
video was published, put `artifact: URL` in its front matter, so that the next session updates the same page
(`references/artifact.md`).
