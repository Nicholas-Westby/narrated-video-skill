---
title: What a cache really does
type: explainer
metaphor: a sandwich shop
idea: The first visit pays for all the others
format: before and after
home: stage
---

## title: Why is the second visit faster? | A cache, explained by a sandwich shop
icon: 🥪

Why is a website slow the first time, and instant the second? Let's ask a sandwich shop.

## home: One order at a time
bg: shop
- 🧑‍🍳 Cook at 25
- 🙂 Customer at 78
- 🥪 Sandwich at Cook hidden

{Customer: say "Cheese, please!"} A customer orders a cheese sandwich. {Cook: shake} The cook bakes the bread, and slices the cheese. {Customer: swap 😴} That takes a while. {Sandwich: show} There it is! {Sandwich: to Customer} {Customer: swap 😋} Delicious. And slow.

## home: The counter shelf
- 🗄️ Shelf at 50
- 🙋 Next customer at 115
- 🥪 Spare at Shelf hidden

{Customer: to -20} So the cook gets clever. {Shelf: pulse} From now on, {Spare: show} a spare one waits on the shelf. {Next customer: to 80} The next customer {Next customer: say "Cheese, please!"} wants the same. {Spare: to Next customer} {Next customer: swap 🤩} And has it at once.

## map: What each part really is
- 🧑‍🍳 Cook = 🗃️ Database
- 🗄️ Shelf = ⚡ Cache
- 🥪 Sandwich = 📄 Web page
limit: a page never goes stale by itself, somebody must decide when it is old

Now the real thing. The cook is your database, careful and slow. The shelf is the cache: small, and right by the door. And the sandwich is the finished page. One difference: bread goes stale by itself. A page does not. Somebody has to decide when it is too old.

## flow: Two ways to get a page
- 💻 Browser
- ⚡ Cache
- 🗃️ Database
- Browser -> Cache: 1. have it?
- Cache -> Database: 2. only if not
- Cache -> Browser: 3. here you go

Your browser asks the cache first. Only if the page is missing does the cache go to the database. Either way, the answer comes back from the cache, and next time it is there.

## home: And who pays?
- 👵 Third customer at 115

{Next customer: to -40} So the first visit pays for all the others, {Third customer: to 80} for a cache keeps finished work. {Shelf: glow} Only one thing is left to you:
say when a copy is too old.
