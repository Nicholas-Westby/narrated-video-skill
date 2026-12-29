# Third-party notices

**In this folder**

| what | by | licence |
|---|---|---|
| `backup/local-tts.tgz`, a copy of the skill [local-tts](https://github.com/Nicholas-Westby/local-tts-skill) | Nicholas Westby | MIT; its own notices are in the archive |
| `sounds/audience.mp3`, laughs, cheers, boos and gasps | from the [sound collection of the USC film school](https://archive.org/details/GOLD_TAPE_28_29_30_Crowds) and Sunset Editorial | CC0 |
| `sounds/audience.mp3`, applause | [Sandermotions](https://commons.wikimedia.org/wiki/File:277021_sandermotions_applause-2.wav), in a concert hall in Rotterdam | CC0 |

**Not in this folder.** `nv setup` downloads these from the npm registry into the user's cache folder:

| what | used for | licence |
|---|---|---|
| [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas), with Skia | drawing | MIT (Skia: BSD-3-Clause) |
| [Fluent Emoji](https://github.com/microsoft/fluentui-emoji), flat, by Microsoft | pictures of people and things | MIT |
| [Lucide](https://github.com/lucide-icons/lucide) | line icons written as `:name:` | ISC |
| [Circle Flags](https://github.com/HatScripts/circle-flags) | flags | MIT |
| [World Atlas](https://github.com/topojson/world-atlas), made from [Natural Earth](https://www.naturalearthdata.com) | maps | ISC (Natural Earth: public domain) |
| [MathJax](https://github.com/mathjax/MathJax) | formulas | Apache-2.0 |
| Figtree, Fredoka, Fraunces, Oswald, JetBrains Mono, from [Fontsource](https://fontsource.org) | type | SIL Open Font License 1.1 |
| [ffmpeg-static](https://github.com/eugeneware/ffmpeg-static), which downloads a build of FFmpeg | encoding | GPL-3.0-or-later |
| [@ffmpeg-installer/ffmpeg](https://github.com/kribblo/node-ffmpeg-installer), only when the one above cannot be downloaded | encoding | LGPL-2.1 for the package; its FFmpeg builds have their own |
| [@puppeteer/browsers](https://github.com/puppeteer/puppeteer), only with `nv setup --browser` | fetching a browser for screenshots | Apache-2.0 |

FFmpeg runs as a program of its own; nothing here links to it.
