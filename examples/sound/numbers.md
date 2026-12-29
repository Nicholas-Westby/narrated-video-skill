---
title: Why sound is 44,100 numbers a second
type: explainer
approach: engaging
idea: It takes more than two measurements for every swing
format: cutaway
home: none
look: blueprint
voice: curious-host
---

## custom: How do you write down a sound?
module: wave.ts
- sound

How do you write down a sound? {sound} A microphone turns it into a line: air that moves forward, and back.

## custom: How do you write down a sound?
module: wave.ts
- measures
- numbers

But a computer stores no lines. {measures} It measures how high the line is. Now, and now, and now. {numbers} What it
keeps is a row of numbers.

## custom: How do you write down a sound?
module: wave.ts
- only the dots
- joins them

{only the dots} The line itself is gone, only the dots are left. To play the sound, a small chip {joins them} joins
them, and the line is back.

## custom: What if you measure too rarely?
module: wave.ts
- whistle
- rarely
- slower

{whistle} Now take a whistle, with many more swings. {sound: whistle.mp3} {pause 1.4} And measure it {rarely} only now
and then. {slower} A much slower wave goes through the very same dots. {sound: hum.mp3} {pause 1.4} That is what you
would hear.

## custom: What if you measure too rarely?
module: wave.ts
- rule
- 20,000
- 44,100

{rule} So there is a rule: more than two measurements for every swing. The best ears hear about twenty thousand
swings a second. {20,000} That makes more than forty thousand numbers. {44,100} A CD takes forty-four thousand one hundred.

[^cd]: https://en.wikipedia.org/wiki/44,100_Hz | 44,100 Hz, Wikipedia | "The selection of the sample rate was based primarily on the need to reproduce the audible frequency range of 20–20,000 Hz (20 Hz–20 kHz)", which takes "greater than 40 kHz"
