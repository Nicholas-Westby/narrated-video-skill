---
title: Node without admin rights
type: tutorial
approach: technical
idea: The archive needs no admin rights
format: three moves
home: none
---

## title: Run Node without admin rights | On macOS and Linux, in under a minute
icon: 🔓

Your work laptop will not let you install Node? You do not have to.

## steps: Three moves
- 📦 Download the archive | not the installer
- 📂 Unpack it at home | any folder you own
- 🧭 Tell your shell where it is | one line

There are three moves. Download the archive, not the installer. Unpack it in any folder you own. Then tell your shell where it is.
link: https://nodejs.org/en/download | Downloads at nodejs.org

## terminal: Unpack it at home
```
$ mkdir -p ~/.local/node && cd ~/.local/node
$ tar xzf ~/Downloads/node-v24*.tar.gz --strip-components 1
$ export PATH=~/.local/node/bin:$PATH
$ node --version
v24.24.0
```

First make a folder of your own. {2} Unpack the download into it. {3} Put its bin folder at the front of your path. And ask Node for its version. {4} It answers. You are done.

## code: Use it right away
file: hello.ts
```ts
const name: string = "world";

function greet(who: string) {
  return `Hello, ${who}!`;
}

console.log(greet(name));
```
- 1 | Types work out of the box
- 3-5 | A small function
- 7 | And its result

New versions of Node run TypeScript as it is. Types work out of the box. A small function goes in, and its result comes out. No build step.

## recap: Remember
- The archive needs no admin rights
- One PATH line per shell

So the archive needs no admin rights, and one path line makes it yours.
