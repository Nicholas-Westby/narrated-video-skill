---
title: Who ate the soup?
type: explainer
approach: entertaining
idea: Change a line, and only that part is made again
format: a film that makes itself
home: none
voice: af_bella
voices: Ed = bm_george
---

## stage
bg: kitchen
world: none
- 👩‍🍳 Cook at 24
- 🍲 Soup at 46
- 🦖 Dinosaur at 115 size 1.8

This is a cook. {poster} {Dinosaur: to 74} This
is a dinosaur. {pause 0.2} {Soup: to Dinosaur}
And this {Soup: hide} was the soup. {Cook: say 😱}
{pause 0.6} {Dinosaur: hop} {pause 0.7}

## custom: What it was a minute ago
module: skill.ts
enter: cut
bg: #FFD93D
<!-- each of these comes at its word -->
- out
- cook
- dino
- walk
- self
- build

{out} A minute ago, I was a text file. {cook}
Line fifteen: a cook. {dino} Line seventeen:
a dinosaur. {walk} And here, he walks in.
{pause 0.8}

Ed: And who writes what you say?

{self} That is line forty-three. {pause 0.6}

{build} Down here is my last build, in real
time. Who will be done first: it, or you?
{pause 2.4}

## custom: Every word has its second
module: skill.ts
bg: #FFD93D
- track
- second
- come

Ed: How does he know when to walk in?

{track} I measure every word I say. {second}
This is second thirty. {come} So he comes
at the word dinosaur.

## custom: The inspector
module: skill.ts
bg: #FFD93D
- danse
- no
- hop
- big

Ed: Let me try. {danse} {sound: keys} Dinosaur,
dance!

{no} {sound: wrong} My inspector says no.
{pause 1.2}

Ed: {hop} {sound: keys} Hop, then. {pause 0.5}
{big} {sound: keys} And now, make him bigger.
{pause 0.4}

## stage
bg: kitchen
world: none
enter: cut
- 👩‍🍳 Cook at 12
- 🦖 Dinosaur at 60 size 3.2

There. {Cook: say 😱} Change a line, {Dinosaur:
to 140} and only that part is made again.

## custom: Done
module: skill.ts
enter: cut
bg: #FFD93D
- only
- one
- two
- three
- four
- race
- bell
- took

{only} He eats tokens, too. {sound: tear} One,
{pause 0.3} {sound: tear} two, {pause 0.3}
{sound: tear} three, {pause 0.3} {sound: tear}
four out of five.

Ed: {race} Is the computer done yet?

Nearly.

Ed: And now?

Nearly.

Ed: And now?

{bell} {sound: bell} Now! {took}
Fifty-six seconds. And you are still watching.

## custom: The key
module: skill.ts
bg: #FFD93D
- key
- gone
- prompt
- back
- soup

Ed: And what does {key} this key do?

No, wait! I haven't [fin—](/fˈɪn/) {gone}
{sound: puff} {pause 1.4} {prompt} {sound: keys}
{pause 2.1} {back} {sound: steps} {pause 1.6}
{soup} {sound: pop} {pause 3}

[^self]: skill.md | This script, line by line
