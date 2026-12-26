---
title: How much can you cover?
type: explainer
approach: engaging
length: under 4 min
voices: Ana = af_bella
before: To try this, have a phone, a little paper and another screen handy.
note: What the phone in the film sees was tested with two readers, jsQR and ZXing. Yours may do better. How such a code is built: [the error correction table](https://www.thonky.com/qr-code-tutorial/error-correction-table), [the level H](https://www.keyence.com/resources/types-of-2d-codes_689112002.jsp), [the eyes](https://www.mdpi.com/2076-3417/10/21/7814/html), [Reed and Solomon](https://simple.wikipedia.com/wiki/Reed%E2%80%93Solomon_error_correction).
next: Still hungry?
---

## custom: How much can you cover?
module: qr.ts
bet: How much can I cover? 5 %, 16 %, 30 % | 16 %
- reads
- tape
- more

This code says: {reads} still readable. Your own phone can check that. {pause 0.4}
{tape} Now I put some tape on it. {more} A bit more. How much of it can I cover, before a phone gives up? {bet} {pause 1.2}

## custom: Column by column
module: qr.ts
dial: Columns under the tape: 4 {five}, 9 {ten}, 14 {most}, 15 {gone}
try: Find the widest tape that still works | 14

{five} Five percent: no problem. {ten} Ten: no problem. {answer} {most} Almost sixteen, and it is still readable. {pause 0.3}
{gone} {sound: wrong} One more column. Nothing.

Ana: I know why. Everything is in there twice.

## custom: Copies
module: qr.ts
- two
- which
- three
- dirt
- vote

{two} Twice? Then dirt falls on one of the two. One copy says seven, the other says nine. {which} Which one is right?

Ana: {three} Then three copies. And they vote.

{dirt} {sound: puff} Until dirt hits the same number twice. {vote} Nine wins. And nine is wrong.

## custom: The trick, in small
module: qr.ts
- sent
- line
- extra

Here is the trick. {sent} I want to send you two numbers: three, and five. {line} Through two points there is exactly one straight line. {extra} So I add four more points of that line. They tell you nothing new. They are spares.

## custom: Now you are the phone
module: qr.ts
bet: Which ones are wrong? B and F, A and C and E | B and F
- fresh
- arrives
- limit

Now you are the phone. {fresh} This is a new message. {arrives} Six numbers arrive. {limit} At most two of them are wrong. Which ones? {bet} {pause 2}

## custom: The line that goes down
module: qr.ts
if: A and C and E
- down

{down} There is a line through B, D and F. Three points. But then A, C and E would all be wrong. And at most two are.

## custom: Four against three
module: qr.ts
- up
- fix
- once
- votes
- rule

{answer} {up} B and F. The other four agree on one line. {fix} So you can repair them: B was no eleven. It was a five.

Ana: That was just luck. Some other line could have won.

{once} No. Two lines meet only once. So a false line gets one good point, at most, and the two bad ones. {votes} Three votes, against four. {rule} Every mistake costs two spares.

## custom: Forty-four numbers
module: qr.ts
bet: How many of the 44 may be wrong? 14, 28 | 14
- back
- block
- blocks
- message
- spare
- curve
- pairs

{back} Back to the real one. {block} Eight little squares make one number. {blocks} Forty-four numbers in all. {message} Sixteen are the message. {spare} Twenty-eight are spares.

{curve} Sixteen points need a curve instead of a line. {pairs} The price is the same: two spares for every mistake. So how many may be wrong? {bet} {pause 1.6}

## custom: If somebody tells you where
module: qr.ts
if: 28
- hole
- lie

Twenty-eight? {hole} Only if you knew which ones. Then the other sixteen would be enough. {lie} But tape does not say that it is tape. It says: white, white, white. And a lie costs two.

## custom: Fourteen
module: qr.ts
- repairs
- spoil
- full
- over
- third

{answer} {repairs} Fourteen. {spoil} The tape again. Count the numbers that it spoils. {pause 1} {full} Fourteen. All repaired. {over} One more column: seventeen. Too many.

{third} Fourteen out of forty-four: that is about thirty percent, and that is what you can read everywhere. Thirty percent of the numbers. Not of the picture.

## custom: How few?
module: qr.ts
bet: How few are enough, if I choose the places? 15, 99, 300 | 15
- clean

Ana: So it takes about a hundred squares to break it.

{clean} If they are in one piece. How few are enough, if I choose the places? {bet} {pause 1.4}

## custom: Fifteen
module: qr.ts
- dots
- dead
- both
- piece
- spoils

{answer} {dots} Fifteen. One in each number. {pause 1.4} {dead} And it is gone.

{both} Ninety-eight squares in one piece: still readable. Fifteen, spread out: nothing.

Ana: The menu at my café has a coffee stain on its code. And it still works.

{piece} A stain is one piece, and so is every number. {spoils} It spoils a few of them completely. And a wrong number cannot get any more wrong.

## custom: Try it
module: qr.ts
- whole
- eyes
- scan

{whole} Now you. Hold a small piece of paper on your screen, over any part except {eyes} the four eyes, {scan} and scan it. {your turn 9: cover a part, and scan it}

Ana: Why not the eyes?

## custom: The eyes
module: qr.ts
- corner
- zero
- blind
- one
- here
- none
- pic
- logo
- again

{corner} I cover nine squares, in the middle of one eye. {zero} Wrong numbers: zero. {blind} And my two readers see nothing at all. {one} In the small eye, a single square is enough.

{here} The eyes say: here I am, and this way is up. {none} But they have no spares. Only what has been found can be repaired.

And the {pic} picture that some codes have in the middle? {logo} Usually, that is just a hole. {again} And the code is still readable. {pause 2}
