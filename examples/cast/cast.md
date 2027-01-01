---
title: Cast by midnight
type: teaser
length: 85 s
approach: entertaining
idea: A few words are enough to cast a film
format: countdown
home: stage
voices: Nora = bf_emma, Gus = am_puck
note: Made with the narrated-video skill. Every picture in this film comes from a few words in its script. The people who look real are generated, and none of them exists.
art nora: director hold=megaphone pose=point gender=female hair=bob flip=horizontal
art gus: camera-operator hold=pencil skin=umber gender=male hair=crop
art pip: spy hold=none glasses=none accessory=none head=fox face=worried
art vic: supervillain hold=none body=octopus wings=bat hat=crown
---

<!-- The five sheets come from the skill: nv gallery roles --out roles.jpg, and the same for heads, patterns and subjects;
nv gallery styles fox --out styles-fox.jpg -->

## home: Nine o'clock, and no actors
bg: theater
source: made
- :art/nora: Nora at 13
- :art/gus: Gus at 87
- :art/spy,hold=none,glasses=none,accessory=none: Pip at 38 hidden

Nora: The film opens at midnight, and I have no actors. Not one. {crickets}

Gus: Just say who you need.

Nora: A spy. {Gus: say "spy"} {Pip: show} {pause 0.8} With the head {Gus: say "head=fox"} {Pip: art head=fox} of a fox.

Gus: Like this?

Nora: Less smug. {Gus: say "face=worried"} {Pip: face worried} {pause 0.5} Somebody has robbed him.

## stage: The thief
bg: :art/synthwave:
source: made
- :art/supervillain,hold=none,body=human: Vic at 46 size 1.4
- :art/key: Key on Vic size 1.7 hidden
- :art/gus: Gus at 87

Nora: So I need a thief. Eight arms. {Gus: say "body=octopus"} {Vic: art body=octopus} {pause 0.6} And wings. {Gus: say "wings=bat"} {Vic: art wings=bat} {pause 0.6} And a crown! {Gus: say "hat=crown"} {Vic: art hat=crown} {pause 0.6}

Gus: What {poster} has he stolen?

Nora: {Key: show} {zoom Key} A key. Just a key.

Gus: {Key: face scared} Not any more. {pause 0.8}

## photos: 203 roles to pick from
source: lists
- roles.jpg down

Gus: There are two hundred and three roles to start from. Pirates, professors, a few gods. And each of them can have another head, another body, or another mood.

## home: Ten o'clock, and a second opinion
source: made
- :art/vic: Vic at 62

Nora: They look like cartoons.

Gus: Old {Gus: say "style=rubber-hose+noir"} {Pip: art style=rubber-hose+noir} {Vic: art style=rubber-hose+noir} ones, then? {pause 0.9} Or in {Gus: say "style=expressionist"} {Pip: art style=expressionist} {Vic: art style=expressionist} oil? {pause 0.9} As a {Gus: say "style=blueprint"} {Pip: art style=blueprint} {Vic: art style=blueprint} blueprint? {pause 0.9} In {Gus: say "style=gold"} {Pip: art style=gold} {Vic: art style=gold} gold? {pause 1}

Nora: {Pip: swap :art/pip:} {Vic: swap :art/vic:} Cartoons are fine.

## stage: Where are we?
bg: :art/nebula,seed=18:
source: made
- :art/pip: Pip at 28
- :art/planet,style=realistic: Planet at 56,42 size 1.2
- :art/moon,style=realistic: Moon at 71,42 size 0.6
- :art/gus: Gus at 87

Gus: So, where are we? In space? {Gus: say "orbit Planet"} {Moon: orbit Planet in 3 s} {pause 2.4}

Nora: Too far.

## stage: Under water
bg: :art/fish,arrange=ring,copies=9,scale=0.7,field=water:
source: made
- :art/pip: Pip at 50
- :art/gus: Gus at 87

Gus: Under water? {Gus: say "arrange=ring"} {phase 120 in 3 s} {pause 2.4}

Nora: Too wet.

## stage: Northern lights
bg: :art/aurora:
source: made
- :art/pip: Pip at 50
- :art/gus: Gus at 87

Gus: Or here? {Gus: say "aurora"} {phase 90 in 3 s} {pause 2.6}

Nora: Oh.

## stage: Almost real
bg: :art/bokeh,palette=ink:
source: made
- :art/film-detective: Ada at 28,46 size 1.9
- :art/photo-fox: Rex at 58,50 size 1.5
- :art/gus: Gus at 87

Nora: And can I have somebody real?

Gus: Somebody who looks real. {Ada} Ada has never lived. {Rex} Her fox hasn't either. {pause 0.4} They are generated.

## code: What Gus has typed
source: made
```yaml
art pip: spy head=fox face=worried
art vic: supervillain body=octopus wings=bat hat=crown

bg: :art/aurora:
{Key: face scared}
```
- 1 | the fox
- 2 | the thief
- 4 | the sky
- 5 | the key

Gus: Here is what I typed. One line for the fox. One line for the thief. One for the sky. And one for the poor key.

## home: Midnight
source: made
- :art/key,face=scared: Key on Vic size 1.3

Nora: Midnight. {confetti} {Key: to Pip} {Key: face happy} The fox gets his key {Pip: face grin} back, {Vic: face cry} and the thief gets what he deserves.

{applause}

Nora: {Nora: face happy} A few words are enough to cast a film.

Gus: So, who do you need? {pause 1}

## page: How to ask for a picture
A picture goes wherever an icon goes. Its first word says what it is, and every word after that changes something.[^lists]

| In the script | In the film |
|---|---|
| `:art/spy:` | a role, one of 203 |
| `:art/spy,head=fox,face=worried:` | the same spy with another head and another mood |
| `:art/key,face=scared:` | a thing with a face |
| `:art/fox,style=blueprint:` | the same picture, drawn in another way |
| `bg: :art/nebula,seed=18:` | a backdrop; another number makes another sky |

Whoever comes back gets a name at the top of the script. From then on, the name is enough.

```
art pip: spy head=fox face=worried
art vic: supervillain body=octopus wings=bat hat=crown
```

While the voice speaks, a mark changes them at the next word.

```
{Pip: face grin}
{Vic: art hat=crown}
{Key: rotate 90 in 1 s}
{Moon: orbit Planet in 3 s}
```

## page: What there is to pick from
Roles, heads, bodies, moods and styles can be combined freely. These sheets show some of the groups, and the skill makes one for any group with a single command.[^lists]

```
nv gallery heads
```

| What | How many | For example |
|---|---|---|
| Roles | 203 | spy, pirate, medusa, time-traveler |
| Heads | 36 | fox, tv, skull, dragon |
| Bodies | 14 | octopus, centaur, mermaid |
| Moods | 21 | grin, worried, wink |
| Things | 206 | key, database, airship |
| Backdrops | 56 | nebula, aurora, water |
| Styles | 45 | blueprint, gold, comic |
| Arrangements | 12 | ring, spiral, wave |
| Generated stills | 24 | film-detective, photo-fox |

![Heads for any role](heads.jpg)

![One fox in many styles](styles-fox.jpg)

![Backdrops, most of which can move](patterns.jpg)

![Generated stills](subjects.jpg)

## page: Your own pictures
A photo or a drawing of your own works the same way. It takes the same styles, faces and moves. If one file holds several poses side by side, a mark switches from one to the next.

```
art crew: photo file=crew.png grid=3x2 cell=1
- :art/crew: Pilot
{Pilot: art cell=4}
```

## terms
- Script | the text file that the film is made from
- Role | somebody with clothes, a mood and something in the hand, ready to be changed
- Mark | a few words in curly brackets, which change the picture at the next word that is spoken
- Backdrop | the picture behind everybody
- Arrangement | many copies of one picture, in a ring or a spiral, for example
- Generated still | a picture that an image model has made; nobody in it is real

[^made]: Invented for this film
[^lists]: The lists of the skill itself (nv help art), counted on 1 January 2027
