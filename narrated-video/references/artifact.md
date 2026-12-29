# A video in a Claude artifact

`nv page NAME.md` makes the folder `NAME-page` from the finished video and prints the arguments to publish it with. Do not
write a player by hand. `--title "..."` and `--note "..."` are its headline and the line under that; the page keeps them when it is made again. In the script, for the page alone:

- `note:` in the front matter stands under the video: its source, its date, what in it is invented. `[words](https://...)` work there;
- `before: Have a sheet of paper at hand.` stands beside the play button until somebody presses it;
- `{poster}` in the narration: the picture there stands for the video until it is played. Choose one that asks and does not tell the
  answer. Without it, that is the first scene when all of it is there.

## More than a film

The rest of the page stands in the script, too, below the scenes or above them, and changes nothing in the film:

```markdown
## page: What we did not measure
Nobody has asked the people who did **not** write to us.[^?] Their number is in no report.

## terms
- Ticket | a question that somebody has sent to the support team
- SLA (service level agreement) | how soon we promise to answer

## versions
- 2 | Says what nobody has measured
- 1 | The first one
```

- `## page: Heading` is a section to read, with a button **"Listen to this section"**: the voice of the film reads it, the words light up, and it has
  the controls of the film (position, speeds). Put there what a viewer wants to look up or to go into: method, details, a table, what is open.
  Do not repeat the film. Sections before the first scene stand above it: at most one, two or three sentences long, for those who will
  not watch. `nv help page` lists what a section can hold.
- `## terms` explains every word that a newcomer would ask about, each in a few everyday words. Where the film and the sections say it
  first, it is underlined and shows its meaning; the list leads back to that moment.
- `## versions` says which version this is, in large type at the top, so that somebody who comes back knows whether to look again. **Every update that
  somebody asked for is a new version:** put a line on top that says what is different for them, not what you did ("Shorter, and the chart
  names its source", not "Edited scene 3"). `nv page` adds the date, marks the scenes and sections that have changed, shows returning
  viewers what they have missed, and unticks "Watched" when the film is another one. It warns if a published page has changed and its number has not.
  Several films count up together.

The first `nv page` reads the sections aloud, which takes about as long as speaking the film; later only changed paragraphs are read again.

The page has:

- the `idea:` of the film below it, in one sentence, for those who do not watch;
- play and pause, a position bar, **speeds 1x 1.25x 1.5x 1.75x 2x 2.5x** (remembered), and a button that lets the video
  **fill the window**, not the screen;
- **what was watched, and where one stopped**: a film left in the middle opens there, with "Start over"; one seen to its end is
  ticked "Watched" (a click changes that), and a list of three or more shows both. Kept in each viewer's own browser under the
  script's file name: keep that name, and it outlasts updates;
- **the transcript as plain text, right at the video**: a small panel under it that goes along with the voice, so the
  words just spoken are always in view to be selected and commented on. Selecting pauses the video. In the filled window
  the text stays, under the picture or beside it, whichever leaves the picture larger; a button hides it. "Show all
  of the text" opens the whole of it, and a click on a scene's picture plays from there. No script ever changes the text,
  so comments keep their places;
- **step by step**: a button lets the film stop where it is the viewer's turn: at every `{your turn 8}` in the narration, and in a
  `type: tutorial` also after each scene that shows what to do. "Your turn: Click Save" stays until they have done it ("Done" skips
  the rest of the silence), and the step can be seen again. So a scene's title says what to do. Code and commands stand in the
  transcript as text with a button that copies them, without the prompt;
- **another view of the same moment**: `views: App left | Log right` puts a switch under the film that shows one part of the
  picture as large as all of it, while time and sound go on. A `know` scene has one for each of its people by itself: the story
  through their eyes. `nv help views`;
- **values to turn**: a scene with `dial:` has a slider under its text, and a `race` has one for its clock. Each stop is a
  moment of the film at which the picture has come to rest, "Back to the film" returns to where the viewer was, and
  `try: Find the angle with the most room | 45` gives them something to find. `nv help dial`;
- **its sources**: a number behind each fact in the transcript, and a list of all of them, each with the moments that rest on it (a click
  plays that moment); then what was worked out and is from no source. Of a file, the page shows the name and the line, never the
  text. `nv help sources`;
- **slips that lead ahead:** where the film says "at 2:45 moving from CSV to SQL Server" (`{later: ...}`), the slip is a button. It leads
  there, and "Back to 0:14" (or the key B) leads back to the words before the click;
- **links** that appear on the video while they matter, in a corner where nothing is drawn at that moment, and stay in a
  row under the text.

## Several videos on one page

`nv page A.md B.md C.md --title "..." --note "..." --credits "..."` puts them below each other, `--credits` last of all. With `--scripts`,
the text of each script can be opened below its video, for people who want to make some themselves: all of it, so read it through first. From three on they
are numbered, and a list with their pictures can be opened. When one is over, its picture offers the next one with title and
length: one click, also in the filled window. `next: Why is it blue, then?` in the front matter replaces that title, and in the last video
it leads back to the first.

People go on when the next one is the natural next thing to want. So order them by what a viewer has just done: count the rings of a
tree, then the knots in a cord. Let the second one be short, so that going on costs nothing. After one that asks a lot of the eyes, one
for the ears. The longest comes last, when they trust you with some minutes, and ends where the first one began. Leave out a good one that asks
for the same as its neighbour.

## Links

Link every page, ticket or document that the video names, in one of two ways:

```markdown
## flow: How a request travels
link: https://example.com/architecture | Architecture notes

The gateway checks [the rate limits](https://example.com/limits) first.
```

`link:` shows during the whole scene; it does not change the video, so after adding one run only `nv page`. A link in the
narration is spoken as its words and appears with them; its scene is spoken anew, so run `nv build` first.

## Publishing

1. Call `guide` of the artifacts server once per session, as it asks. Then call `publish_files` with the arguments that
   `nv page` printed: `index.html`, the MP4 and two pictures. The files do not pass through you.
2. Give the user the link. A new artifact is private until they share it on claude.ai.
3. Add `artifact: URL` to the front matter. `nv page` then prints the arguments for an update; get `slug` and `base_version` from
   `get_artifact`, which takes that URL, and pass `shared_live` if it says that the page is shared.

Limits: 32 MB per file (about ten minutes at 1080p; else `--size 720p`), 64 MB per call. Artifacts play MP4 and WebM from their
own files only, never from another site. If there is no tool that publishes files from disk, give the user the
folder: `index.html` also works when it is opened from disk or put on any web server.

Everybody who can open the page can read all of the transcript and the names of the files. Look for names of people,
customers and internal addresses in the words, the links and the screenshots (`blur` hides them) before you publish.

## Comments become edits

Readers select words in the transcript and comment. Read all comments in one call, find each place with
`nv at NAME.md "the words they marked"`, make all edits at once, then `nv build`, `nv page`, and publish the update. Answer each
comment with what changed. More in `references/iterate.md`.

## Inside a page of your own

A report or guide can hold the player: from the generated `index.html` copy the second `<style>`, the
`<section class="nv">` and the last `<script>` into your page, and publish the other files of the folder with it. For a
section that can be listened to, copy its `<section class="nv-part">` and the `<audio class="nv-voice">`, too. All its names start with `nv-`.
Copy with a script, without reading them.
Put a video where it replaces text, not on top of the same text, with one sentence that says what it shows and how
long it is.
