---
title: When will the next train come?
type: explainer
approach: story
voice: curious-host
voices: Mae = af_heart, Gus = bm_george
look: brass
captions: file
sounds: off
note: A film by Codex. Ideal periodic timetable with instantaneous boarding at the signal. Arrival time uniform over the first 48 seconds of playback. The dial offers examples, not the probability distribution.
---

## custom: A bet at the station
module: beat.ts
sound: punch.ts#pass
- clock
- paper
- late
- twelve
- again
- average
- ask
- even
- gus
- sure
- wait

Mae: {clock} There's our train. Watch the clock on this film. {pause 1.52}

Gus: Another one! Four seconds apart.

Mae: {paper} Each time a train reaches the signal, it punches your ticket.

Gus: {late} So where's the next one? {pause 4.55}

Mae: {twelve} Twelve seconds that time. {pause 2.64}

Gus: {again} Four again!

Mae: Four, twelve, four, twelve. All day long.

Gus: {average} That's eight seconds between trains, on average.

Mae: {ask} Pick an instant in the first forty eight seconds of this film. {even} Every instant has an equal chance. How long would you wait for the next train, on average?

Gus: {gus} Half of eight. Four seconds.

Mae: {sure} Would you bet a cup of coffee on it?

Gus: {wait} You're on. {pause 1.2}

Mae: One more punch. {pause 1}

Gus: Now you're making me nervous. {pause 2.65}

## custom: The ticket keeps time
module: beat.ts
- down
- tally
- space
- stretch
- small
- long
- chance
- total
- result
- lesson

Mae: {down} Let's see your ticket.

Gus: {tally} Three short gaps. Three long ones.

Mae: {space} And how much paper do the long ones take up?

Gus: {stretch} Oh. Three quarters of it.

Mae: {small} In a four second gap, the wait runs from four down to zero. Two seconds on average.

Gus: {long} And in a twelve second gap, it's six.

Mae: {chance} So the two gets one vote. The six gets three.

Gus: {total} Two, six, six, six. Twenty divided by four. {result} Five seconds!

Mae: {lesson} You counted gaps. Your ticket counted time.

Gus: How do you take your coffee? {pause .4}

## custom: Try one trip
module: beat.ts
dial: Arrive at second: 1, 3, 5, 7, 9, 11, 13, 15
try: Find a five-second wait | 11

Gus: Hang on. When would I actually wait five seconds?

Mae: Pick a time on the ticket. Count until the next punch. {pause 1.3}

[^table]: beat.ts | The timetable of this film, counted out second by second
