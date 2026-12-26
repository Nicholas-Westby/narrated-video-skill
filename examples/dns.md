---
title: Why DNS feels instant
type: explainer
metaphor: a hotel reception
---

## stage: How does a name find a computer?
bg: room
limit: a hotel has one book, the internet has millions of them
- 🙂 Guest at -10
- 💁 Receptionist at 50
- 📖 Guest book at 82
- 🔑 Room 12 on Receptionist hidden

{Guest: to 18} You type a name, and a page appears. Who looks it up? {Guest: say "Where is Ms. Lee?"} Picture a hotel.
The receptionist {Receptionist: to Guest book} checks the guest book. {Room 12: show} Room twelve. {Room 12: to Guest}
{Guest: swap 😃} And next time, it goes faster.

Now the real thing. The guest is {Guest: becomes 💻 Browser} your browser. The receptionist is {Receptionist: becomes 🔎 Resolver}
a [resolver](https://en.wikipedia.org/wiki/Domain_Name_System#DNS_resolvers). And the book is {Guest book: becomes 🗂️ Name
server} a name server. A hotel has just one book, though. The internet has millions.

## flow: The real lookup
link: https://www.rfc-editor.org/rfc/rfc1034 | RFC 1034: the design
- 💻 Browser
- 🔎 Resolver
- 🗂️ Name server
- Browser -> Resolver: where is it?
- Resolver -> Name server: who knows?
- Resolver -> Browser: an address

Your browser asks the resolver. If it does not know, it asks a name server. Then the browser gets an address, and
keeps it for the next time.
