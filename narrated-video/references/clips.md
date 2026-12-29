# Screens, sounds and recordings

Everything that exists somewhere else (a page, an app, a sound, a film) comes into the video in two steps: capture it
into a file, then show the file in a scene.

| you want to show | capture it with | show it in |
|---|---|---|
| a page or web app, standing still | `nv shot URL a.png` | `## shot` |
| a page where something moves, plays or makes a sound | `nv record URL click=Play wait=8000 demo.mp4` | `## clip` |
| only the sound that a page plays | `nv record URL click=Play wait=8000 demo.wav` | `## clip` |
| a film, GIF or sound that exists as a file | nothing: `nv look FILE` tells what is in it | `## clip` |
| a program on the desktop, a call, a game | the user's own recorder, or `nv record screen` (both below) | `## clip` |

Take a still wherever nothing moves: it is sharper, smaller, and the narration can take its time.

## Pages: pictures, films and sound

`nv shot` and `nv record` drive an installed browser that nobody sees. No window opens, nothing comes out of the speakers,
and nobody is asked for permission; other tabs, programs and messages can never get into the picture.

```
nv record http://localhost:4173 'click="Add plant"' "type=#name=Basil" click=Save wait=1500 add.mp4
add.mp4  6.3 s  1920x1080  silent
  in it: 0.3 click="Add plant", 1.4 type=#name=Basil, 3.3 click=Save, 4.6 wait=1500, 6.3 end
  targets: "Plants", "My plants", #add "Add plant"
```

- The steps are the same for both: `click= type= press= hover= scroll= wait= goto=` (`nv help shot`). In a film they go at
  the pace of a person, with a mouse pointer. `wait=8000` lets eight seconds play. `--seconds 20` is the shortest length.
- The line `in it` is all you need for cutting: seconds for `from:`, `to:` and `{play to 3.3}`. If there is sound, another line
  says when. No need to look at the film.
- Large letters read better: `--size 960x540 --scale 2` for an app with small text.
- An app on this computer may still be starting: the browser waits eight seconds for it.
- **Private data:** `hide=.email` (a selector) or `hide="Ana Lee"` (words) turns it into a grey box before the first picture, on
  every page and in frames, also where it appears later. It works in `nv shot` too. Words inside pictures and drawings are
  not found, so look at the result before anybody else does. Prefer it to `blur`, which in a clip can only cover a fixed area.
- Behind a sign-in: `nv shot URL --login` once (a window opens for the user), then `--signed-in`.
- `nv record again add.mp4` films the same steps anew after the app has changed.
- Black or refused: some sites show protected films only on a real screen, or turn away automated browsers. Do not try to
  get around that; ask the user for a file.

## The desktop

**Ask the user first, every time**, and say what will be visible: open windows, messages that pop up, sound from a call.
Often it is best if they record it themselves. They choose the area, and get sound:

| system | their own recorder |
|---|---|
| Windows 11 | Snipping Tool, Win+Shift+R; look for system audio in its settings. For one program with its sound: Game Bar, Win+Alt+R, saves to `Videos\Captures` |
| macOS | Shift+Command+5. Its options have "Include System Audio" from macOS 27; older ones record the microphone only |
| Linux | GNOME: Print Screen key, without sound. Others have their own |
| any | OBS Studio records picture and sound; what is on a web page is easier with `nv record` |

Then `nv look FILE`, once: it prints the length and where there is sound, and names one sheet of twelve pictures with their
seconds. `nv look FILE 12-18` looks closer. `crop: x,y,w,h` shows only the part that matters.

With the user's consent you can also do it: `nv record screen out.mp4 --seconds 20`, on Windows with `--window "Exact title"`
for one window; `nv shot screen out.png` for a still. Say when it starts. It has sound only if the computer has an input that
carries what it plays (Stereo Mix on Windows, BlackHole on macOS, a monitor source on Linux), and it says so if there is
none. macOS wants the terminal to be allowed under Privacy & Security, Screen Recording. Wayland desktops refuse it. Where
`NV_SCREEN=off` is set, none of this is wanted.

## A recording in the video

```markdown
## clip: The new alarm
file: alarm.mp4
from: 2
to: 9
- 3.1-5 box "Snooze" | Stops it for a minute
- 5.5-8 "Wake up, Sam. It is seven."

This is what your guests will hear. Watch the button on the left. {play} It gets louder every ten seconds, until
somebody presses snooze.
```

- **With sound the voice waits.** The clip starts where `{play}` stands, or after the narration if there is none. The voice
  goes on when it is over. Its loudness is matched to the voice, music steps back, ends are faded: do not edit sound yourself.
- `sound: low` keeps it far below while the voice talks over it; `sound: off` is the usual screencast. Both start with the
  scene, or at `{play}`.
- **Let picture and words meet.** Stop and go on: `Press add plant. {play to 1.4} A form opens. {play to 3.3} Give it a name.
  {play} Save it.` In between, the picture stands still. If the voice gets to a `{play}` too early, it waits where that
  sentence begins, or after a comma. With neither it stops between two words, and `W clip` tells. So put `{play}` where a
  sentence begins: nobody notices the wait there.
- `{play 12-15}` jumps. The next `clip` scene with the same `file:` goes on where this one stopped.
- `speed: 2` for waiting times (sound is then off unless you ask for it).
- Items take the same verbs and targets as on a `shot`. With seconds of the file in front they show at that time
  (`- 3.1-5 box #play`), without them when the voice says them. Seconds and quotes together, `- 5.5-8 "words"`, are captions
  for what is said in the clip.
- In a film made by `nv record`, the camera moves in on clicks and typing by itself. `zoom: off` keeps the whole page.
- `frame: full` fills the picture, without title. A sound file shows as a moving waveform.
- For a short sound that needs no picture, a mark in any scene is enough: `{sound: bark.wav}`.

## What makes it work

- Say what to look or listen for *before* it plays, and what it means after. Never talk over speech.
- 5 to 15 seconds per clip. Cut to the moment: nobody misses the loading screen.
- Captions for speech in a clip are for everybody without sound. You cannot hear the file, so take the words from the page,
  a transcript or the user; do not guess them.
- Films, music and voices belong to somebody. Use what the user may use, and name the source with `link:`.

## Music

`music: calm` takes one of the free pieces that the skill knows (`nv help music`). For anything else, look here first. The
work **and** the recording must be free: Bach is, last year's concert is not.

where | what | free because
---|---|---
[Musopen on the Internet Archive](https://archive.org/details/MusopenCollectionAsFlac) | symphonies, overtures, quartets, Schubert's sonatas | public domain, made to be given away
[all of Chopin](https://archive.org/details/musopen-chopin), [Bach's Goldberg Variations](https://archive.org/details/OpenGoldbergVariations), [Well-Tempered Clavier](https://archive.org/details/bach-well-tempered-clavier-book-1) | piano | CC0, public domain
[marches of the US Navy Band](https://archive.org/details/WorldClassMarches), [Richard Strauss by the US Marine Band](https://archive.org/details/MusicOfRichardStrauss); search for more by `creator:"United States Marine Band"` | marches, waltzes, folk tunes | the bands record for the US government. Their old records on commercial labels are something else
[Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Audio_files_of_classical_music) | single pieces | it stands on the page of each file

- An address: `https://archive.org/download/ITEM/FILE.mp3`. Save it next to the script, and check with `nv look FILE.mp3`.
- Read the licence on the page of the recording itself. CC0 and public domain need nothing, CC BY needs the name (`note:` or
  `link:`), and with NC or ND leave it. Not every "CC0" is true: nobody gives a famous record of 1950 away.
- A piece with a steady pace lies best under a voice: a piano, a small ensemble, no singing.
