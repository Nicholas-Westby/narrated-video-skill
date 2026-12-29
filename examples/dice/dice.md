---
title: You pick first
type: explainer
approach: engaging
voice: bm_fable
look: midnight
sounds: off
note: The odds are exact. Every table has all 36 pairs. A film by Codex.
---

## custom: You pick first
module: dice.ts
views: Sun | Leaf | Star | Moon
focus: 2 x 2
- spin

{spin} I'll give you first pick. Each die has six equally likely faces. We roll once each, independently. Higher number wins.
Which one is yours? {pause 1.6}

## custom: All thirty-six outcomes
module: dice.ts
views: Sun | Leaf | Star | Moon
focus: 2 x 2
- keep
- mine
- across
- side
- blue
- gold
- count
- odds

{keep} Keep it. {mine} I'll take this one. {pause 0.6}
{across} Across the top, your six faces.
{side} Down the side, mine.
Thirty six pairs. Each has the same chance.
{blue} You get a blue dot wherever you win.
{gold} I get a gold star wherever my number is higher. {pause 0.7}
{count} I get twenty four stars out of thirty six.
{odds} That's two chances in three.
Want to change your mind? {pause 0.9}
Look at the other tables. The odds are exactly the same.

## custom: All the way around
module: dice.ts
- loop
- sun
- leaf
- moon
- star

{loop} Follow the arrows. {sun} Sun beats leaf more often than it loses.
{leaf} Leaf beats moon. {moon} Moon beats star.
{star} And star beats sun. {pause 0.65}
The only thing I kept for myself was second pick. {pause .9}

[^pairs]: dice.ts | All 36 pairs of each two dice, counted
