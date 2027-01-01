---
title: The missing moon
voice: none
fps: 12
size: 720p
look: midnight
idea: A moon can hide in plain sight
format: mystery
art pip: spy head=fox palette=desert glasses=none
art io: octopus-person hat=beret palette=candy
art dot: black-hole style=realistic face=happy
---

## home: Who took the moon?
bg: :art/starry-night:
- :art/pip: Pip at 20
- :art/dot: Dot at 50,31 size 1.28
- :art/io: Io at 79

Pip has a case. {Pip: face curious} The moon is missing. Dot looks happy. {Dot: face worried} Io saw something.

## stage: Look behind the planet
bg: :art/star,arrange=scatter,copies=45,scale=0.25,field=nebula:
- :art/planet,style=realistic: Planet at 50,50 size 1.25
- :art/moon,style=realistic: Moon at 67,50 size 0.53

The planet has a moon. {Moon: orbit Planet in 3 s} Follow it round, all the way to the other side. {pause 1}

## home: Found it!
- :art/moon,style=realistic: Moon at 51,78 size 0.68

There is the moon. {Pip: art face=wink hold=magnifier} Pip can close the case. {Io: flip horizontal} Io knew it. {Dot: face laugh} So did Dot. A moon can hide in plain sight.
