---
title: How much can you cover?
idea: Every mistake costs two spares.
format: experiment
home: qr.ts
type: explainer
approach: engaging
length: under 4 min
voices: Ana = af_bella
before: To try this, have a phone, a little paper and another screen handy.
note: What the phone in the film sees was tested with two readers, jsQR and ZXing. Yours may do better.
next: Still hungry?
---

## home: How much can you cover?
- reads
- tape
- more

This code says: {reads} still readable. Your own phone can check that. {pause 0.4}
{tape} Now I put some tape on it. {more} A bit more. How much of it can I cover, before a phone gives up? {pause 1.2}

## home: Column by column
dial: Columns under the tape: 4 {five}, 9 {ten}, 14 {most}, 15 {gone}
try: Find the widest tape that still works | 14

{five} Five percent: no problem.[^tried] {ten} Ten: no problem. {most} Almost sixteen, and it is still readable.[^tried] {pause 0.3}
{gone} {sound: wrong} One more column. Nothing.[^tried]

Ana: I know why. Everything is in there twice.

## home: Copies
- two
- which
- three
- dirt
- vote

{two} Twice? Then dirt falls on one of the two. One copy says seven, the other says nine. {which} Which one is right?

Ana: {three} Then three copies. And they vote.

{dirt} {sound: puff} Until dirt hits the same number twice. {vote} Nine wins. And nine is wrong.

## home: The trick, in small
- sent
- line
- extra

Here is the trick. {sent} I want to send you two numbers: three, and five. {line} Through two points there is exactly one straight line. {extra} So I add four more points of that line. They tell you nothing new. They are spares.

## home: Now you are the phone
- fresh
- arrives
- limit

Now you are the phone. {fresh} This is a new message. {arrives} Six numbers arrive. {limit} At most two of them are wrong.[^small] Which ones? {pause 2}

## home: The line that goes down
- down

{down} There is a line through B, D and F. Three points. But then A, C and E would all be wrong. And at most two are.[^small]

## home: Four against three
- up
- fix
- once
- votes
- rule

{up} B and F. The other four agree on one line. {fix} So you can repair them: B was no eleven. It was a five.

Ana: That was just luck. Some other line could have won.

{once} No. Two lines meet only once. So a false line gets one good point, at most, and the two bad ones. {votes} Three votes, against four. {rule} Every mistake costs two spares.

## home: Forty-four numbers
- back
- block
- blocks
- message
- spare
- curve
- pairs

{back} Back to the real one. {block} Eight little squares make one number. {blocks} Forty-four numbers in all.[^tried] {message} Sixteen are the message. {spare} Twenty-eight are spares.[^table]

{curve} Sixteen points need a curve instead of a line. {pairs} The price is the same: two spares for every mistake.[^rs] So how many may be wrong? {pause 1.6}

## home: If somebody tells you where
- hole
- lie

Twenty-eight? {hole} Only if you knew which ones. Then the other sixteen would be enough.[^rs] {lie} But tape does not say that it is tape. It says: white, white, white. And a lie costs two.

## home: Fourteen
- repairs
- spoil
- full
- over
- third

{repairs} Fourteen. {spoil} The tape again. Count the numbers that it spoils. {pause 1} {full} Fourteen. All repaired. {over} One more column: seventeen.[^tried] Too many.

{third} Fourteen out of forty-four:[^tried] that is about thirty percent, and that is what you can read everywhere.[^qr] Thirty percent of the numbers.[^qr] Not of the picture.

## home: How few?
- clean

Ana: So it takes about a hundred squares to break it.[^tried]

{clean} If they are in one piece. How few are enough, if I choose the places? {pause 1.4}

## home: Fifteen
- dots
- dead
- both
- piece
- spoils

{dots} Fifteen. One in each number. {pause 1.4} {dead} And it is gone.

{both} Ninety-eight squares in one piece: still readable.[^tried] Fifteen, spread out: nothing.[^tried]

Ana: The menu at my café has a coffee stain on its code. And it still works.

{piece} A stain is one piece, and so is every number. {spoils} It spoils a few of them completely. And a wrong number cannot get any more wrong.

## home: Try it
- whole
- eyes
- scan

{whole} Now you. Hold a small piece of paper on your screen, over any part except {eyes} the four eyes, {scan} and scan it. {your turn 9: cover a part, and scan it}

Ana: Why not the eyes?

## home: The eyes
- corner
- zero
- blind
- one
- here
- none
- pic
- logo
- again

{corner} I cover nine squares, in the middle of one eye. {zero} Wrong numbers: zero. {blind} And my two readers see nothing at all. {one} In the small eye, a single square is enough.[^tried]

{here} The eyes say: here I am, and this way is up.[^qr] {none} But they have no spares. Only what has been found can be repaired.

And the {pic} picture that some codes have in the middle? {logo} Usually, that is just a hole. {again} And the code is still readable. {pause 2}

[^tried]: Counted on the code of this film, and tried with two readers, jsQR and ZXing
[^small]: The small example, three plus two for every step, was made up for this film
[^table]: https://www.thonky.com/qr-code-tutorial/error-correction-table | Error correction table, Thonky | "2-H: 16, 28, 1, 16"
[^rs]: https://en.wikipedia.org/wiki/Reed%E2%80%93Solomon_error_correction | Reed–Solomon error correction, Wikipedia | "locate and correct up to ⌊t/2⌋ erroneous symbols at unknown locations"
[^qr]: https://en.wikipedia.org/wiki/QR_code | QR code, Wikipedia | "can theoretically lose up to 30% of its total codewords and still scan"
