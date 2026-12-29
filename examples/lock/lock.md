---
title: What lifts the boat?
type: explainer
idea: Nothing lifts the boat but water that runs downhill
format: mystery
home: drawing
look: storybook
---
## home: What lifts the boat?
enter: black
camera: push on boat

```svg
<svg viewBox="0 0 1920 1080">
  <rect width="1920" height="1080" fill="sky"/>
  <path depth="5" d="M-100 460 Q260 200 640 380 T1300 360 T2020 430 V900 H-100 Z" fill="#A9CDB0"/>
  <path depth="3" d="M-100 520 Q200 380 560 450 T1240 560 T2020 640 V900 H-100 Z" fill="#7FB08A"/>
  <rect x="700" y="400" width="585" height="450" fill="stone"/>
  <rect id="top-open" x="590" y="398" width="110" height="162" fill="wood"/>
  <rect id="bottom-open" x="1130" y="398" width="120" height="452" fill="wood"/>
  <g id="boat">
    <path d="M1390 680 H1830 L1800 756 H1440 Q1400 738 1390 680 Z" fill="#24435C"/>
    <rect x="1470" y="604" width="270" height="78" rx="10" fill="#D9483B"/>
    <rect x="1458" y="592" width="294" height="16" rx="8" fill="#F6E7CB"/>
    <path d="M1520 643 h1 M1600 643 h1 M1680 643 h1" stroke="#F6E7CB" stroke-width="44" stroke-linecap="round"/>
    <text x="1505" y="594" font-size="74">🐕</text>
    <text x="1742" y="680" font-size="96">🧑‍🌾</text>
  </g>
  <rect id="upper" x="-20" y="430" width="712" height="132" fill="water"/>
  <rect id="lock" level="29%" x="718" y="430" width="532" height="420" fill="water"/>
  <rect id="lower" x="1250" y="728" width="700" height="122" fill="water"/>
  <path d="M-20 560 H700 V850 H1940 V1100 H-20 Z" fill="soil"/>
  <path id="inlet" d="M600 566 V700 H716" fill="none" stroke="water" stroke-width="34"/>
  <path id="outlet" d="M1180 856 V905 H1350 V856" fill="none" stroke="water" stroke-width="34"/>
  <rect id="top-gate" x="690" y="386" width="28" height="176" fill="wood-dark"/>
  <rect id="bottom-gate" x="1250" y="386" width="32" height="466" fill="wood-dark"/>
</svg>
```

This boat has to get up to the upper canal. Nobody has a crane, {later: What it costs | what such a trip costs} and there is no pump.
Water only ever runs downhill. So what lifts the boat?

## home: A box of stone

{bottom gate: becomes bottom open} {boat: by -640,0 in 3 s} It goes into a box of stone, the lock, {bottom open: becomes bottom gate} and the gate closes behind it.
Now somebody opens a sluice. {inlet: flow} Water from the upper canal {lock: level 100% in 4 s} {boat: by 0,-300 in 4 s} runs down into the lock,[^sluice]
and since a boat floats, it goes up with it. {inlet: stop} {pause 1}

## postcard: The Panama Canal | no pump here, either
bg: sea
- 🚢 Ship at 60

Even at the Panama Canal, no pump is used. Gravity alone lifts the ships.[^panama]

## home: What it costs

Once the water is as high as the canal, {top gate: becomes top open} the upper gate opens,[^level] {boat: by -720,0 in 4 s} and off it goes.
But all that water came from above. {top open: becomes top gate} {outlet: flow} {lock: level 29% in 4 s} Next time, it runs out below.
So every trip takes one lock full of water down the hill. Two boats at once would probably need no more than one.[^?]
{outlet: stop} Nothing lifts the boat but water that runs downhill.

[^sluice]: https://parks.canada.ca/lhn-nhs/qc/chambly/culture/ingenierie-engineering/ecluse-fonction-lock | How locks work, Parks Canada | "The upper sluices are then opened, allowing the water to enter the lock by gravity and raise the boat."
[^panama]: https://pancanal.com/en/design-of-the-locks/ | Design of the locks, Panama Canal Authority | "No pumps are used at the Panama Canal, the water does its work by force of gravity alone."
[^level]: https://canalrivertrust.org.uk/canals-and-rivers/how-does-a-canal-lock-work | How does a canal lock work, Canal & River Trust | "When the water in the lock reaches the same level as the next part of the canal, the lock gates in front of the boat are opened"
