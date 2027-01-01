# A picture in a few words

Use `:art/database:` wherever an icon goes. To give it a face and a finish, write
`:art/database,face=curious,style=chrome:`. Keep it one word, with commas between options and a colon at each end.
Give the item a short spoken name. That name is how you move it.

Preview a group with `nv gallery heads`, `nv gallery machines` or `nv gallery subjects`. Compare one design with
`nv gallery styles spy`, `nv gallery palettes airship` or `nv gallery arrange leaf`. Run `nv gallery` for all groups.
Sheets go under `.nv/_gallery` unless you give a path such as `--out cast.jpg`.

For a recurring actor, put `art name: ...` between the two `---` lines at the start of the script.
Here is a complete silent teaser.

```markdown
---
title: Where did the key go?
type: teaser
voice: none
idea: The key was hiding in plain sight
format: cutaway
home: stage
art vera: detective body=octopus palette=lagoon hold=none
art dot: black-hole style=realistic face=happy
---

## home: One missing key
bg: :art/nebula,seed=18:
- :art/vera: Vera at 24
- :art/dot: Dot at 74,42
- :art/key: Key at 51,44 hidden

Vera has searched every pocket. Dot looks suspiciously pleased.
{Dot: face wink} {Key: show} The key was hiding in plain sight!
{Key: rotate -90 in 1 s} {Vera: art face=grin pose=wave} Now we can open the door.
```

A picture stands alone or in front of a name, not among the words of a sentence. In text that shows a recipe to viewers
or readers, put it between backticks.

An art name begins with a lower-case letter and can include digits and hyphens. It may be one from the library, as in
`art cat: person head=cat hat=cap`. Yours then comes first. Build on earlier definitions, e.g.
`art twin: vera hat=beret palette=rose`, or change just one appearance with `:art/vera,gaze=left:`. Each definition saves a
starting picture. The changes that happen to Vera leave her twin alone.

## Cast and props

Start with `person` or a role from `nv help roles`. A role just sets options you can change. For the choices see
`nv help characters`. For a myth, start with `:art/icarus:` or `:art/medusa:` and check the version of the story you are telling.

- Combine `head`, `body` and `wings` freely. Try `:art/person,head=jackal,body=centaur,wings=feather,outfit=armor:`.
  `build`, `shape`, `age`, `gender` and `pose` change the figure. `age=elder` shows on human, oni and horse heads only.
- `framing=portrait` is a close-up of head and shoulders. Wings, a cape and the lower body are not in it, so that
  most bodies look the same there.
- Human heads take `hair`, `dye`, `beard` and `ears`. Other heads come with their own features.
  `dye` also colours the mane of a lion or horse, the snakes of a gorgon, the hair of an oni and the tail of a centaur.
  `skin` colours the head and hands, but not the hands of a robot or in `style=rubber-hose`.
  Add `outfit`, `hat`, `accessory` or `glasses`.
- `hold=apple` puts an object in the picture itself. Try a still (`hold=photo-apple`) or stock icon (`hold=🔑`).
  Clear a role's prop with `hold=none`. For a key that changes hands, use a separate stage item
  `- :art/key: Key on Vera` and then `{Key: to Sam}`.
- Objects (`nv help objects`), patterns and photos can have expressions. Set `face=wink gaze=right` or
  remove the added expression with `face=none`. To move it, give the centre `x=50 y=42` and `width=30`
  in percent of the icon square, before turns and flips. Its lines are light on a dark area and dark on a light one.
  `lines=light` or `lines=dark` decides it for you.

## Colour, texture and style

`palette=film` picks up the film's highlight and second colour. For a particular scheme start with
`palette=lagoon` or set `color=#18668C accent=#FAB654 dark=#102740 light=#FFF7DF`. Each drawing uses the colours
it needs. Use `detail=high` where fine marks matter in a figure, a pattern or a finish. Objects have no finer marks.
`detail=low` leaves the small ones out, which helps small symbols.

Choose the shape as well as the surface. Try `:art/split-face:` for a portrait seen from two angles or
`:art/wire-cat:` for a cat drawn in one bent line. A texture lies inside the outline. `texture=linen amount=0.35` mixes in 35% linen. Any pattern can be a texture.
For finishes see `nv help styles`. Chain up to four styles with `+`, a drawing style first if you use one.

```markdown
art lead: movie-star framing=portrait style=fashion+comic
art flyer: paper-crane palette=ember texture=paper style=paper-cutout
art signal: icon name=radio style=led
art print: photo file=images/harbour.jpg style=aged
```

Use a local PNG, JPEG or WebP path relative to the script, without spaces. The picture fits inside a square.
Use a real photo for someone's likeness. `style=realistic` adds shading to selected illustrations such as the moon
and orange. A drawn Earth, orbit or Chladni figure is illustrative. Use sourced material for exact geography,
measurements and historical details.

## Photographic and painted subjects

Try `:art/film-detective:`, `:art/film-dragon:`, `:art/photo-fox:` or `:art/painted-dancer:`. See `nv help subjects`.
These transparent stills are AI-generated illustrations. People are fictional. Never use them as evidence.
Their shapes and clothing are fixed. They take finishes, transforms, textures, repetitions and added faces.
Keep them small enough for the detail in a roughly 500-pixel cutout.

For custom expressions in any medium, put your pictures in equal cells of one transparent PNG.
`art crew: photo file=crew.png grid=3x2 cell=1` takes the first of three columns and two rows.
Place `- :art/crew: Pilot`, then `{Pilot: art cell=4}` to switch to the first pose in the second row.
Keep the eyes and feet at the same positions in each cell. The grid is optional and the first cell is the default.
A face that you add sits on the head of the cutouts above, but in the middle of your own picture. Put it in place with
`x`, `y` and `width`.

## Movement and patterns

On a stage a drawing behaves like the emoji that it resembles. The head of a fox, cat, dog, rabbit or bear gets a body.
`- :art/crown: Crown on Vera` sits on the head, a badge on the chest, and a key lies in a hand. A locomotive, a boat or a
runner faces the way it goes.

On `stage`, `flow` and `board`, `{Vera: face surprised}` and `{Vera: art hat=cap hold=book}` keep earlier changes.
`{Vera: looks sad}` and `{Vera: hat=cap}` work, too. `{Vera: waves}`, `{Vera: cheers}` and `{Vera: winks}` are over by themselves; `{Vera: pose wave}` stays.
`{Vera: swap :art/vera:}` restores the starting picture. Use `rotate=30 flip=vertical` for a fixed view.
Somebody without a name tag goes by the name of the picture: after `- :art/thief: at 60`, write `{thief: to 80 in 3 s}` or `light: dark, lamp thief`.
On `stage` and `flow`, put `{Key: rotate 90 in 1 s}` or `{Key: flip horizontal}` just before the word it goes with.
Positive angles go clockwise. A turn can take up to 60 seconds, and `slowly` means 4. A fixed flip can be `horizontal`,
`vertical`, `both` or `none`. On stage, `{Moon: orbit Earth in 3 s}` makes one circle around Earth's position at that word.
Leave room on all sides.

Use a pattern (`nv help patterns`) or repeated pictures (`nv help arrange`) as a backdrop.

```markdown
## stage: Follow one fish
bg: :art/fish,arrange=ring,copies=7,scale=0.7,field=water:
- :art/fish,face=wink: Scout at 50,50

Scout stays in the middle. The others {phase 180 in 3 s} swim halfway around.
```

`copies` takes 1 to 144 (default 12). `field` fills the space behind the copies. Set its colours independently
with `fieldpalette=lagoon`. The size of the copies, `scale`, runs from 0.25 to 4.
The repeated picture acts as a unit. List actors separately when they need individual cues.
With about 40 copies or more, `ring`, `wave` and `flock` shrink to a dotted line. Take `sunflower`, `scatter` or `wallpaper`
for so many. The last two fill their last row, so that a few more copies may appear.

For a changing fractal try `bg: :art/julia,phase=20:` and then `{phase 80 in 3 s}`.
Phase moves to the given angle. Its effect depends on the design, and paper, terrazzo and chalkboard have none. A moving backdrop
is drawn anew for every picture of the film, which takes up to half a second each for nebula, marble, clouds, aurora and wood.
Keep `seed=17` for the same random details or change the integer for another version. Regular patterns, such as `dots`,
`plaid`, `julia` and `deco`, have no random details. Check the composition with `nv check NAME.md --sheet`.
