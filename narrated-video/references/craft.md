# Videos that people finish, and learn from

## First: one idea, a format, a home

Settle these three before the first line of narration, and write them at the top of the script. Without them a film is a list of scenes.

- **The idea** is a sentence that a viewer could say to a friend tomorrow: "A heat pump moves heat, it does not make it." Not the topic
  ("how heat pumps work"), and not two of them. Then strike every fact that it can do without.
- **The format** is the way to that sentence (`nv help formats`). Ask what turns in it. Something that looked wrong and makes sense in
  the end is a mystery; a belief that loses half of its words is a trial; what nobody has seen from inside is a cutaway. One of your own
  is as good, if you can say what happens on each visit home.
- **The home** is one drawn scene in which the idea can be seen: the house with its pump and its pipe, the desk with the two parcels. It
  has the parts that will change, and the light and the colours of the film. If no kind of scene has it, draw it yourself
  (`references/picture.md`): 30 lines of SVG are the best spent tokens of a film, for every visit uses them again, and its parts can stand
  in other scenes, too (`:home#pump:`).
- **Plan the visits before you write:** three or four, each with one thing that was not there before. The house is warm, and nobody
  knows why; the pipe is there; heat runs through it; the same morning again, and now one can read it. In between come the detours: a
  number, a close look, a comparison. Each one brings something back.

## Length

Shorter videos hold people far better: that was the main finding in 6.9 million viewing sessions of online courses
([Guo, Kim, Rubin 2014](https://doi.org/10.1145/2556325.2566239)). A picture that builds while a voice explains also says
more per second than either alone, so most topics need less time than you expect.

- Budget words, not minutes: 160 words are one minute, 20 to 45 words are one scene.
- Cut in this order: the introduction; whatever the viewer knows already; the second example; every sentence that
  only repeats the picture or the sentence before; details that a link can carry (`references/artifact.md`).
- Go longer when steps cannot be left out (a tutorial) or when an idea needs the one before it (a proof, a chain of
  causes). Past two minutes, put a `title` scene before each part, so that people can rest and find their way. Past four,
  make two videos.
- What carries a long film is not a new background in each part, but something new to find out:
  1. The question from the first picture gets its answer before the middle.
  2. That answer makes a better question possible, and somebody asks it: "Maybe you were just lucky?"
  3. The same things are looked at in another way now: not all coins in one weighing, but one coin through all of them. A new question
     gets a new picture, and one object stays that can be read both ways.
  4. When it is proved, the viewer tries another case alone (`{your turn 8}`), without help.
  5. The last case shakes what everybody took for granted: a report that cannot be true. Is it the coin, or the report?

## The first eight seconds

Give a reason to stay before you explain anything. Pick one:

| opening | example |
|---|---|
| question about what is seen | "These two machines have done the same thing a million times. Will either of them ever stop?" |
| question the viewer has | "Why does the second visit load so much faster?" |
| result first | "One command, and the report writes itself." |
| surprise | "The fastest request is the one you never send." |
| cost | "One expired certificate. Forty-seven minutes offline." |
| what is missing | "And here are all the alerts that came before it broke." (An empty sheet of paper, and a second of silence.) |
| mistake | "Most people restart the server here. That makes it worse." |

Not: a greeting, the agenda, "in this video we will look at", the history of the topic, how to read the picture. Explain the
picture when somebody wants to know what it says: after the question.

## Let viewers find out

- **Ask, show, then say.** The picture settles the question, and the voice only names what everybody has just seen. The silence
  before it (`{pause 1}`) is where the viewer thinks. The film goes on by itself: nobody has to click or to answer.
- **Let all choices lead to the same end.** If it does not matter what one picks, show all of the pictures side by side, each with the
  same thing happening to it. On a page, `views:` lets every viewer look at one of them alone (`nv help views`).
- **Hand it over.** What hands or eyes have to learn, the viewer does: `{your turn 8: fold it once}` is eight seconds of silence in the
  film, and on the page it can wait as long as it takes ("Step by step"). Show how it is done before, and not what comes out: that lies
  in front of them. At the end, ask for something that nobody has shown yet. If they will need a phone or a sheet of paper, let it
  stand quietly in a corner of the first scene.
- **Ask two people at once.** On a screen that lies flat between them, a 6 is a 9 for the other one. Both answer aloud at the same
  moment, and the surprise is what the other one says. One picture that is true from both sides, a line for each of them at their own
  edge (`pen.place(x, y, draw, { angle: Math.PI })`), silence to answer; then turn the table on the screen, for those who watch
  alone. `before:` tells them where to sit.
- **Correct one sentence, in front of everybody.** People believe it, something speaks against it, and one word has to go: the
  `edit` scene shows all three. What was right stays where it is, so nobody has to find the difference. Say what the evidence
  proves and no more: "can", not "always".
- **Ask who changes sides.** Of a new rule, people want to know whether it concerns them. Take a few cases, move the rule once, wait,
  and let only those go whose outcome is another one now (`change`). That nothing happens to the others is half of the message. Give the
  cost in a unit that the rule does not mention: five minutes earlier, three days later.
- **Ask which mistake to avoid.** Somebody who must choose before they know what comes needs no points for and against. Show how
  much each offer costs too much in each case, and then the worst of it (`choose`). Whoever does know compares the totals: a chart.
- **Ask what somebody can know.** A lost reply, a blind trial, a request that timed out, a search with four suspects: show what each of
  them has seen and heard, and what can still be true for them (`know`). Nobody's board says "lost": whoever gets no answer only knows
  that there is none. Whether June can know that Kit knows is worked out, and where she cannot, so is the other story that would look
  the same to her.
- **Let a rate run.** "Forty-four a second" is a number; how many there have been since the film began, counting on in the corner, is an
  experience (`stat` with `live: early`). Say what runs there before the viewer has given up guessing.
- **Give a number its neighbour.** "3 hours" says nothing until one knows that it was 9. Write it behind the number, and it is drawn to
  scale: `- 3 h | first answer, down from 9 h`, `- 4.4 / 5 | rating`, `- 17% | fewer tickets`.
- **Let the story do the number.** "Eighty percent less" between two scenes of a story is an advertisement, and people skip it. The
  dinosaur of that story, who eats four of five heaps, one at each number that the voice counts, is the story going on.
- **Show the thing itself, not an icon of its kind.** Headphones on blue could open any report about support. A correction of
  €12 that waits for two days is this one: open on it, and at the end the same correction goes through at once. Such
  a case comes from the report, or is called an example.
- **Look for the second measurement.** One courier is better on every road. Which number turns that around? Who was sent on
  which roads. That turn is the middle of the video.
- **Keep on screen what is to be compared:** before and after, both lanes, the trace of what was.
- **Come back to the first picture** at the end, with only one thing changed. Now the viewer reads it differently.
- **One sentence that must stay** is worth the whole picture: say it in a `words` scene, with the one word marked that carries it.
- **Before you build, follow the story by its pictures alone.** Who stands where at the end, and who got what they wanted? In a film
  about a second lock, the thief must still be outside.
- **Hold the last sentence against the exact one before it.** That is where precision gets lost: "wait longer each time", when only
  the limit grows and the wait is random.
- **No recap.** End with what to remember or to do, or with the one thing that is still open: a question that one can ask
  somebody else is what gets passed on.

## Metaphors that teach

A metaphor is worth its time when the real thing cannot be seen and an everyday scene behaves the same way.

**Find it by behaviour, not by looks.** Write one line about what the real thing *does*, above all when it goes wrong:
"it keeps things near so that it need not walk far, and it runs out of room". Then ask where people do exactly that:
a cook with a small counter and a pantry down the hall. The trouble must exist on both sides; if it does not, look on.

| real thing | scene | trouble that both have |
|---|---|---|
| cache | cook, counter, pantry | the counter is small; old food goes bad |
| queue, backlog | coffee shop line | orders arrive faster than cups leave |
| load balancer | host who seats guests | one table gets everybody |
| index | the index of a book | it must be updated with every new page |
| rate limit | turnstile | a crowd arrives at once |
| public-key encryption | open padlocks that anyone can snap shut | whose padlock is it really? |
| compound interest | snowball on a slope | a small one hardly grows for a long time |
| context window | a desk | a new paper pushes an old one off the edge |

**Play it.** One world for the whole video. Two to four characters, each with one real counterpart. They want something,
something is in the way, something changes. No technical words and no real numbers on stage: the viewer would take
them for facts. Let the picture carry the fun, so that the voice can stay short:

- Cast the viewer as a smiley (`🙂 Sam`): its face can change at the word that matters, `{Sam: swap 😱}`, later `😎`. The
  other side is an animal or a costume with a motive: 🦝 🦹 🧙 🐌 🤖 👮 👩‍🍳.
- Act, then react. `{Thief: to Door}` … `{Door: stamp "Access denied"}` `{pause 0.4}` `{Thief: say 😡}`: three marks are a joke, and
  the sentence next to them only says what happened.
- Show the same scene twice: first without the thing you explain, and it goes wrong; then with it. The viewer
  sees the difference instead of hearing about it.
- What matters is carried: `🔑 Key on Sam` is in Sam's hand, `🎩 Hat on Sam` on the head, `🎫 Badge on Guard` on the chest,
  `🔒 Lock on Door` in the middle. It goes along with its owner until it is given away: `{Key: to Guard}`. Then the guard has it.
- Whoever is not there yet waits outside: `🦝 Raccoon at -10`, then `{Raccoon: to 50}` walks in and `{Raccoon: to 110}` walks
  out. `hidden` and `{Clue: show}` are for things that turn up on the spot.

**End it.** The change from picture to reality must be impossible to miss:

1. `metaphor:` in the front matter puts a "Metaphor" sign on stages and a "For real" sign on what is real.
2. On the stage itself, each character turns into what it stands for: `{Guest: becomes 💻 Browser}`, one in each sentence. With
   more than four of them, or after several stages, a `map` scene lists the pairs instead.
3. `limit:` on that scene says where the comparison stops being true, and the voice says it too. This is the step most
   explanations leave out, and where wrong ideas come from.
4. The real thing follows as `flow`, `board`, `chart` or `code`, in the same order from left to right as on stage, with the icons
   that they have become.

Leave the metaphor out for anything under 40 seconds, for bad news, and for things that can simply be shown.

## Inside a system, without a metaphor

Some things only need a look inside: a database, a cache, a queue, a git repository, a day's tickets. A `board` shows the
places as panels, and what is in them as things that move, are copied, change and vanish.

```markdown
## board: The change happens in memory
- 🧠 Memory | fast, but forgets
- 💾 Disk | slower, but stays
- Anna: 500 in Disk

{Anna: copy to Memory} The database copies the page into memory, {Anna: 400} and changes it there. {Anna in Disk: glow} The
disk still has the old number. Then {Memory: clear} {Memory: off} the power goes, {pause 0.6} and the change is lost.

## board: Write it down first
- ...
- 📒 Log | only ever added to
- 📝 Anna 500 to 400 in Log

{Memory: on} Let's try that again. {Anna: copy to Memory} The page is loaded, {Anna: 400} and changed. But this time
{Anna 500 to 400} a note about it goes to the log.
```

- One board for the whole video, with the same panels in the same places. Every scene goes on where the last one ended and
  asks one question: what if the power goes *here*?
- Two or three panels. One example with two or three small numbers that people can add up themselves.
- One change per sentence, its mark right before the word that says it.
- Let it go wrong first. What you explain is then exactly what was missing.

## People who talk

Two voices are livelier than one if they want different things. One asks what the viewer is about to ask, or believes
something wrong; the other knows, and answers in a sentence or two.

```markdown
---
type: explainer
voice: documentary-guide
voices: Mia = af_bella, Grandpa = bm_george
---

## stage: On the porch
bg: park
- 👧 Mia at 28
- 👴 Grandpa at 72

Mia: Grandpa, why is the sky blue?

Grandpa: Because sunlight is not white at all. It carries every colour there is.

## flow: Light meets air
- ☀️ Sunlight
- 💨 Air
- Sunlight -> Air

Sunlight runs into the air, billions of tiny molecules.
```

- Put them on a `stage` under the names of their voices: whoever speaks moves, and the caption has their name. They can
  walk, change their face and hold things meanwhile. For the explanation itself, leave the stage: the narrator, or one of
  them, speaks over a `flow`, a `board` or a chart.
- Turns of 3 to 20 words. A short "Even green?" is worth more than another fact. Nobody says what both of them know.
- Do not cut one text into two voices. If the lines could be swapped without anybody noticing, use one narrator.
- In a metaphor, the characters may speak too, until they become what they stand for.
- A quiz needs no story: a host, two guests, a question, a wrong answer (`{sound: wrong}`), the right one, and then the
  reason, as a chart or a number. Before the last answer: `{sound: drum} {pause 2}`. End on what is worth keeping.

## Photos

For a trip, a party, a building site, a product: `nv look FOLDER` puts all photos on one sheet, in the order they were
taken. Look once, choose 8 to 15, and leave out what looks alike. Say what the picture does not show: what happened just
before, who is missing, what it smelled like. One or two sentences per photo; the longest for the best one. Start with the
strongest picture, not with the airport. Ask the user for names and places; do not guess them from faces or buildings.

## A video that flows

The tool already times items to their words, leaves a breath between scenes, dissolves backgrounds, lets things with
the same name glide from scene to scene, and keeps the last item until it can be read. The rest is up to the script:

- **Hand over.** End a scene on the word or question that the next one takes up: "…and then the counter is full." /
  "A full counter means a choice."
- **One new thing at a time.** Name it, show it, use it. Three new terms in one scene are lost.
- **One of them first.** Before forty-four of a kind appear, take one out: large, what it is made of, where it goes. Then the others
  can come all at once.
- **Answer the question they have now.** A film tells things in its order, and viewers think in theirs. It shows how a file of
  orders works, and somebody has been waiting since the first sentence for the database; or they object: "we have tried that".
  From there on they listen with one ear. `{later: Moving to SQL Server | moving from CSV to SQL Server}` at that word lets them
  sit back, for it says when their answer comes. `{aside: Excel can read it, too}` settles in eight words what needs no scene.
  Read your narration once as a beginner and once as somebody who disagrees, and take the one or two places where that hurts most.
  If there are more, the order is wrong.
- **Say when the case changes.** Another message, another person, new numbers: clear away the old one and say "This is a new
  message." Else viewers go on comparing with what they have just seen.
- **Keep places.** Before is left and after is right, all the way through. The same thing keeps its icon and its name.
- **Change the picture with the thought**, every 5 to 8 seconds; `nv check` reports longer stills and rushes. Use
  two or three kinds of scenes in turn rather than eight different ones.
- **One point, one picture.** In a `list`, `steps`, `compare` or `map`, each point has the picture to itself while the voice speaks about it.
  Give each a sentence of its own, and end with one about all of them: then they come together.
- **Leave room.** `{pause 0.6}` before a reveal, `hold: 1.5` after a dense picture. A quiet second after the most
  important sentence is not wasted.
- **Do not explain what has just been seen,** least of all a joke.
- Do not switch look, voice or approach in the middle.

## Words for the ear, words for the eye

- Sentences of 5 to 16 words. The important word goes last: that is where the voice puts the weight.
- A scene that begins with two words has said them before anybody listens. Not "Look up.", but "Look. `{pause 0.3}` Up there, Mia."
- Say "about a third", show "34%". Say "the config file", show `config/app.yaml`. Nobody can listen to a path or an address;
  make it a link.
- Labels are the words the voice uses, one to four of them. Never a sentence on screen that is also spoken: the
  captions do that already.
- Abbreviations: say what they stand for once, or leave them out. The build prints which words the voice had to
  guess.

## Without sound, upright, in somebody's own colours

- **A silent video** (`voice: none`, `captions: off`) is read, not heard. Write no narration: every scene stays as long as
  reading it takes, and `hold: 4` makes it stay 4 seconds. On a stage, marks and pauses alone tell the story, also as a
  silent beat in a narrated video: `{Raccoon: to Cake} {pause 1.5} {Cake: hide} {Raccoon: swap 😋} {pause 1}`.
- **Upright** (`size: vertical`) is for phones. Text stays clear of the top 14% and the bottom 20%, where apps lay their own
  names and buttons; some cover more at the bottom, so say what matters above it.
- **Own colours and logo:** `accent: "#0A7E8C"` colours the title fields and highlights, and later fields get darker or
  lighter shades of it; `image: logo.png` on a title. `look: daylight` is the most neutral ground for it. Without an accent, the
  name of the folder decides on the colours within the look and on the layout of the titles: films that lie together look like a
  series, and others are no twins of theirs.

## By type

- **Tutorial:** show the finished result first. One scene per action, in the imperative, with the name of the button
  exactly as on screen. Say what the viewer should see after each step. Real screenshots, real output. What is typed
  into a form goes on the note beside the window (`keep`), and the last picture ticks it off (`check`, `nv help shot`): so viewers
  learn how to see that it worked. Point first at the value that looks right and belongs to something else: "Three days? That is
  the fern." A short `clip` only where something moves or sounds (`references/clips.md`).
- **Overview:** what it is for, before what it consists of. Build one picture up step by step instead of showing five.
- **TLDR:** the first sentence is the summary; somebody who leaves after it has got the point. Look for the one number that
  surprised you, or ask the author what surprised them, and make it the picture. Often it is something that did *not* happen: a
  `receipt` prints the pile first, then the empty slip, waits, and only then says "none". Such a zero must have been counted.
  That nobody looked, or that you do not know, is no zero. Then reasons in order of weight. End with what to do and by when.
- **Teaser:** one promise, two or three things one gets, when and where, what to do. The logo is on the first and the last
  picture. Whoever sees only one scene still knows what it is about.
- **Day ahead:** one scene of the kind `day`, told backwards. Which appointment decides everything? Begin with it, and go
  back from there: what must be done before it, and before that, down to the first thing to do in the morning. Then the free
  time (`{gap}` works it out) in which to start that: "Start the fix there." Do not promise that it will be done by then, for no
  calendar knows how long work takes. Then one thing to bring, and the end of work. Routine is on the clock without a word.
  With one appointment it is a time and one thing to bring. Ask what the day turns on if the calendar does not tell:
  a title like "Sync" says nothing about what it needs. Never call an hour free only because the calendar is empty.
- **Explainer:** what can be seen or counted needs no metaphor: the question, the thing itself at work, one sentence to keep.
  What nobody can picture: hook, metaphor, trouble, everybody becomes what they stand for, the limit, the real thing, the sentence.

Numbers, quotes, names and screens come from the user or from a source you have read. Name it behind the sentence, `[^report]`, and
say at the end what that is: `[^report]: report.txt | Support report, July` (`nv help sources`). `nv check` asks about facts without
one, and names numbers that are not in the file (a PDF or a page: save its text first, or quote the words that count). Work out
differences and totals twice, or leave them out. If a chart shows made-up example data, its title says "Example".

What follows from the facts but stands nowhere is a guess, however good: `[^?]` behind it, and the voice says so. "The form was probably
the reason" is as strong as "the form was the reason", and stays true when somebody finds another one. Say it once, where the guess is made.
Causes, motives and forecasts are guesses more often than numbers are.
