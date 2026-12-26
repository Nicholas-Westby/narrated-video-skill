---
title: What a cache really does
type: explainer
metaphor: a sandwich shop
---

## title: Why is the second visit faster? | A cache, explained by a sandwich shop
icon: 🥪

Why does a website feel slow the first time, and instant the second? Let's ask a sandwich shop.

## stage: One order at a time
bg: shop
- 🧑‍🍳 Cook at 25
- 🙂 Customer at 78
- 🥪 Sandwich at Cook hidden

{Customer: say "Cheese, please!"} A customer orders a cheese sandwich. {Cook: shake} The cook bakes the bread, and slices the cheese. {Customer: swap 😴} That takes a while. {Sandwich: show} There it is! {Sandwich: to Customer} {Customer: swap 😋} Delicious. And slow.

## stage: The counter shelf
bg: shop
- 🧑‍🍳 Cook at 18
- 🗄️ Shelf at 48
- 🙂 Next customer at 80
- 🥪 Spare at Shelf hidden

So the cook gets clever. {Shelf: pulse} From now on, {Spare: show} a spare one waits on the shelf. {Next customer: say "Cheese, please!"} The next customer wants the same. {Spare: to Next customer} {Next customer: swap 🤩} And has it at once.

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

## recap: Three things to remember
- A cache keeps finished work
- The first visit pays for the rest
- Decide when a copy is too old

So remember three things. A cache keeps finished work. The first visit pays for all the others. And you must decide when a copy is too old.
