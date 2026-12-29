---
title: Will either of them ever stop?
type: explainer
approach: technical
idea: You can't just wait and see, you need a proof
format: mystery
home: none
look: scope
note: Every picture is computed by running the machines. The number of steps with five cards is proven, the one with six is a lower bound of June 2025. After an idea of Codex, the film begins with the race.
---

## custom: Will either of them ever stop?
module: beaver.ts#pair
- two
- million
- line

{two} These two machines have done exactly the same thing, a {million} million times.[^run] Will either of them ever stop?
{pause 1} Take one line of the picture. {line} {pause 0.5}

## custom: How to read one line
module: beaver.ts#machine
- two cards
- reads
- writes
- moves
- next
- go

It is a strip of zeros and ones, and a machine works on it. {two cards} Here is a small one, with just two cards.
{reads} It reads a zero, {writes} writes a one, {moves} takes a step, {next} and turns to the next card.
{go} {sound: beaver.ts#clicks} {pause 3} This card says stop. Six steps.[^run] No machine with two cards runs longer and still stops.[^proof]

## custom: Will either of them ever stop?
module: beaver.ts#pair
- wait
- e7
- stop
- never
- card

Our two have five cards each. A million steps, and both are running.[^run] {wait} Let's wait. {pause 1.2} {e7} Ten million.
{pause 1.4} {stop} There. After forty-seven million steps, the left one stops.[^run] {never} The right one never will. {card} Its cards
are the same, but where the left one says stop, this one says go on.

## custom
module: beaver.ts#all
- proof
- all
- done
- winner

So you can't just wait and see. {proof} You need a proof, for every machine there is, that it stops or that it never will.
{all} With five cards, that's a hundred and eighty-one million machines.[^proof] {done} In 2024, an online community decided the last
one, and a computer checked the proof.[^news] {winner} Nothing with five cards runs longer than the one you have just seen, and
still stops.[^proof]

## custom
module: beaver.ts#tower
link: https://arxiv.org/abs/2509.12337 | The proof
source: six
- tower
- high

And with six cards? Nobody knows. The best one so far takes more steps than anybody could ever write down.
{tower} Ten to the power of ten, to the power of ten, and so on, {high} for eleven million tens. {pause 1}

[^run]: beaver.ts | Both machines, run step by step
[^proof]: https://arxiv.org/abs/2509.12337 | Determination of the fifth Busy Beaver value | "The proof enumerates 181,385,789 Turing machines with 5 states and, for each machine, decides whether it halts or not."
[^news]: https://discuss.bbchallenge.org/t/july-2nd-2024-we-have-proved-bb-5-47-176-870/237 | July 2nd 2024: We have proved BB(5) = 47,176,870, The Busy Beaver Challenge
[^six]: https://wiki.bbchallenge.org/wiki/BB(6) | BB(6), the Busy Beaver wiki | "> 10↑↑11,010,000", June 2025
