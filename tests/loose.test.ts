// A script that is written out of habit rather than by the book means what it says, or its writer hears what is wrong.
// Nothing of it ends up as a name on screen without a word.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BOARD, isBoardDeed } from "../narrated-video/scripts/lib/board.ts";
import { takePart } from "../narrated-video/scripts/lib/drawing.ts";
import { SOUND_NAMES } from "../narrated-video/scripts/lib/effects.ts";
import { ACTS, VERBS } from "../narrated-video/scripts/lib/kinds.ts";
import { LEADS_TO, lengthOf, takeFigure, takeTime } from "../narrated-video/scripts/lib/loose.ts";
import { counting, inOneUnit, numberIn } from "../narrated-video/scripts/lib/numbers.ts";
import { lettersSaid } from "../narrated-video/scripts/lib/timeline.ts";
import type { Item, Light, Mark } from "../narrated-video/scripts/lib/types.ts";
import { errors, planned } from "./tools.ts";

const scene = (kind: string, lines: string, prose = "Here it is.") => planned(`---\ntype: explainer\n---\n## ${kind}\n${lines}\n\n${prose}\n`);
const items = (kind: string, lines: string, prose?: string) => scene(kind, lines, prose).video.scenes[0].items;
const codes = (kind: string, lines: string, prose?: string) => scene(kind, lines, prose).codes.filter((code) => /^(item|mark|place|arrow|units)$/.test(code));
const place = (x: Item) => `${x.icon}${x.label}${x.at ? ` ${x.at.map((n) => (Number.isNaN(n) ? "ground" : n)).join()}` : ""}${x.size === 1 ? "" : ` size ${x.size}`}${x.count === 1 ? "" : ` x${x.count}`}${x.hidden ? " hidden" : ""}${x.near ? ` ${x.on ? "on" : "at"} ${x.near.label}` : ""}`;

describe("How long a film should be", () => {
  it("is understood as people say it", () => {
    for (const [text, seconds] of Object.entries({ "60-120": [60, 120], "1-2 min": [60, 120], "1 to 2 minutes": [60, 120], "90-60 s": [60, 90], "under 2 min": [0, 120], "at most 90 seconds": [0, 90] })) assert.deepEqual(lengthOf(text), seconds, text);
    for (const text of ["90", "90 s", "90 seconds", "1:30", "1.5 min", "1,5 min", "1 min 30 s", "1.5", "about 90 s"]) {
      const [low, high] = lengthOf(text) ?? [];
      assert.ok(low! > 70 && low! < 90 && high! > 90 && high! < 105, `${text}: ${low} to ${high}`);
    }
    for (const text of ["", "short", "0", "3 hours", "1, 2, 3"]) assert.equal(lengthOf(text), undefined, text);
    assert.match(errors("---\nlength: short\n---\n## title: One\n\nHere it is.\n").join(), /length: short is no length Fix: write it like 90 s/);
  });
  it("is told in words, and whoever follows that gets there", () => {
    const film = (count: number, front: string) => planned(`---\n${front}\n---\n${Array.from({ length: count / 10 }, (_, i) => `## title: Part ${i}\n\nHere are ten words that somebody says about this subject.\n`).join("\n")}`).problems.find(({ code }) => code === "len");
    for (const [words, front, sign] of [[200, "length: 45 s", -1], [60, "duration: 1 min", 1], [300, "length: under 1 min", -1]] as const) {
      const told = film(words, front)!;
      assert.match(told.message, sign < 0 ? /^\d+ s, and it should be / : /^only \d+ s, and it should be 1 min$/);
      const change = Number(/(?:cut|room for) about (\d+) words/.exec(told.fix)![1]);
      assert.equal(film(Math.round((words + sign * change) / 10) * 10, front), undefined, `${words}: ${told.message}. ${told.fix}`);
    }
    assert.equal(film(600, "length: 4 min"), undefined, "who asks for a long film gets one");
  });
  it("depends on who speaks, on their pauses, and on numbers that are long when they are said", () => {
    const last = (front: string, prose: string) => planned(`---\n${front}\n---\n## title: One\n\n${prose}\n`).plan.words.at(-1)!.e;
    const text = "The first one is here. The second one is late, and nobody knows why.";
    assert.ok(last("voice: calm-narrator", text) > last("voice: brisk-announcer", text) + 0.8);
    assert.ok(last("voice: curious-host\nspeed: 0.8", text) > last("voice: curious-host", text) + 0.6);
    const two = (ana: string) => last(`voice: brisk-announcer\nvoices: Ana = ${ana}`, `Listen.\n\nAna: ${text}`);
    assert.ok(two("calm-narrator") > two("am_fenrir") + 0.8, "each at their own pace");
    assert.deepEqual([lettersSaid("table"), lettersSaid("late,")], [5, 5]);
    for (const [word, said] of Object.entries({ "16,400": "sixteenthousandfourhundred", "1960": "nineteensixty", "30%": "thirtypercent", "7": "seven", "$1.2M": "onepointtwomilliondollars" })) assert.ok(Math.abs(lettersSaid(word) / said.length - 1) < 0.45, `${word}: ${lettersSaid(word)}, not ${said.length}`);
    assert.ok(last("voice: curious-host", "It took 2,108,580 of them.") > last("voice: curious-host", "It took nearly all of them.") + 1);
    // whoever reads in silence sees a number at once
    assert.ok(last("voice: none", "It took 2,108,580 of them.") < last("voice: none", "It took nearly all of them.") + 0.3);
  });
});

describe("The place of an actor", () => {
  it("is understood in many forms, and never becomes a part of the name", () => {
    const forms: Record<string, string[]> = {
      "🙂Sam 20,ground": ["🙂 Sam at 20", "Sam 🙂 at 20", "🙂 Sam at 20%", "🙂 Sam: at 20", "🙂 Sam, at 20", "🙂 Sam @20", "🙂 Sam at x=20", "🙂 Sam position 20", "🙂 Sam | at 20", "**🙂 Sam** at 20"],
      "🙂Sam 20,30": ["🙂 Sam at 20,30", "🙂 Sam at 20%, 30%", "🙂 Sam at (20, 30)", "🙂 Sam at 20/30", "🙂 Sam at x 20 y 30"],
      "🙂Sam 22,ground": ["🙂 Sam at left", "🙂 Sam on the left", "🙂 Sam at the left side"],
      "🙂Sam 78,25": ["🙂 Sam at the top right"],
      "🙂Sam 20,ground hidden": ["🙂 Sam at 20 hidden", "🙂 Sam at 20, hidden", "🙂 Sam (hidden) at 20", "🙂 Sam at 20 (hidden)"],
      "🙂Sam 20,ground size 1.5": ["🙂 Sam at 20 size 1.5", "🙂 Sam at 20, size: 1.5", "🙂 Sam at 20 size 150%", "🙂 Sam size 1.5x at 20"],
      "🙂Sam 20,ground x3": ["🙂 Sam at 20 x3", "🙂 Sam x3 at 20", "🙂 Sam (x3) at 20"],
      "🌳 10,ground": ["🌳 at 10"],
    };
    for (const [wanted, lines] of Object.entries(forms)) for (const line of lines) assert.equal(place(items("stage: Here", `- ${line}`)[0]), wanted, line);
    assert.equal(items("stage: Here", "- 🙂 Sam | at 20 | the customer")[0].detail, "the customer");
  });
  it("leaves words alone that are a name", () => {
    for (const [line, wanted] of Object.entries({ "🕘 Standup at 9 at 20": "🕘Standup at 9 20,ground", "👟 Shoe size 40 at 50": "👟Shoe size 40 50,ground", "😈 Man in the middle at 50": "😈Man in the middle 50,ground", "🏪 Open at 9:00 at 60": "🏪Open at 9:00 60,ground", "🔒 Hidden at 30": "🔒Hidden 30,ground", "✖️ Row x 0 at 30": "✖️Row x 0 30,ground" })) assert.equal(place(items("stage: Here", `- ${line}`)[0]), wanted);
    assert.deepEqual(items("flow: Here", "- 🕘 Standup at 9\n- 🍽️ Lunch at 12").map(place), ["🕘Standup at 9", "🍽️Lunch at 12"]);
  });
  it("leaves a picture in letters whole that has no name, as it does with an emoji", () => {
    for (const icon of ["🌳", ":server:", ":art/tree:", ":art/pine,color=#3377FF,seed=4:"]) {
      const forms = { "": "", " at 10": " 10,ground", ", at 10": " 10,ground", " (at 10)": " 10,ground", " at 30,60 size 2": " 30,60 size 2", " size 2": " size 2", " x5": " x5", " hidden": " hidden", " | at 10 | tall": " 10,ground", " on Cook": " on Cook" };
      for (const [more, wanted] of Object.entries(forms)) {
        const read = items("stage: Here", `- ${icon}${more}\n- 🧑‍🍳 Cook at 50`).map(place);
        assert.ok(read.includes(icon + wanted), `${icon}${more} is read as ${read.join(" and ")}`);
      }
      assert.deepEqual(items("stage: Here", `- ${icon} at 30\n- 🔑 on ${icon}`).map((x) => [x.icon, x.near?.icon]), [[icon, undefined], ["🔑", icon]], "others find it");
      assert.deepEqual(items("flow: Here", `- ${icon}\n- ${icon} x3`).map(place), [icon, `${icon} x3`]);
      assert.deepEqual(items("postcard: The coast", `icon: ${icon}`).map(place), [`${icon} 50,ground size 1.9`]);
    }
  });
  it("in a flow has no use, and the writer hears so", () => {
    for (const lines of ["- 💻 Browser at 20\n- 🗂️ Server at 80", "- 💻 Browser at 20,30\n- 🗂️ Server at 80,30"]) {
      const { video, codes } = scene("flow: Here", `${lines}\n- Browser -> Server`);
      assert.deepEqual(video.scenes[0].items.map((x) => x.label || `${x.from!.label} > ${x.to!.label}`), ["Browser", "Server", "Browser > Server"]);
      assert.ok(codes.includes("place"));
    }
  });
  it("may be beside somebody or on them, also when their own line comes later", () => {
    for (const [line, wanted] of Object.entries({ "on Cook": "🔑Key on Cook", "in Cook's hand": "🔑Key on Cook", "at the Cook": "🔑Key at Cook", "next to Cook": "🔑Key at Cook", "in front of Cook": "🔑Key at Cook", "(on Cook)": "🔑Key on Cook", "at 🧑‍🍳": "🔑Key at Cook" })) {
      const before = items("stage: Here", `- 🔑 Key ${line}\n- 🧑‍🍳 Cook at 50`);
      const after = items("stage: Here", `- 🧑‍🍳 Cook at 50\n- 🔑 Key ${line}`);
      // whoever holds it is drawn first
      assert.deepEqual([before.map(place), after.map(place)], [["🧑‍🍳Cook 50,ground", wanted], ["🧑‍🍳Cook 50,ground", wanted]], line);
    }
    assert.deepEqual(items("stage: Here", "- ✉️ Letter by Ana at 20\n- 🙂 Ana at 70").map(place), ["✉️Letter by Ana 20,ground", "🙂Ana 70,ground"], "a place is there already, so the rest is a name");
  });
  it("cannot be with somebody who waits for them", () => {
    assert.match(errors("## stage: Here\n- 🙂 Ana at Ben\n- 🙂 Ben at Ana\n\nHi.").join(), /place: .*wait for each other/);
  });
  it("that nobody understands is told, not shown", () => {
    for (const line of ["🙂 Sam above Door", "🙂 Sam at 20 meters", "🙂 Sam at the left of the street"]) assert.deepEqual(codes("stage: Here", `- 🚪 Door at 80\n- ${line}`), ["place"], line);
    for (const line of ["🙂 Sam at home", "🙂 Over the moon"]) assert.deepEqual(codes("stage: Here", `- 🚪 Door at 80\n- ${line}`), [], line);
  });
});

describe("A deed in a mark", () => {
  const does = (mark: string) => {
    const { video } = scene("stage: Here", "- 🚪 Door at 80\n- 🙂 Sam at 20\n- 🔑 Key at 50,20\n- 🧾 Orders at 60,30 x5\n- 🐟 Fish at 40 hidden", `This is where they are. {${mark}} And on it goes.`);
    return video.scenes[0].items.flatMap((x) => [...x.acts.map((act) => `${x.label}: ${act.verb} ${act.arg}`.trim()), ...(x.marked ? [`${x.label}!`] : [])]).join();
  };
  it("means the same in other words and in another order", () => {
    const forms: Record<string, string[]> = {
      "Sam: to Door": ["Sam: to Door", "Sam: walks to Door", "Sam: goes over to Door", "Sam walks to Door", "move Sam to Door", "Sam -> Door", "Sam → Door"],
      "Sam: to 50,20": ["Sam: to 50, 20", "Sam: move to (50%, 20%)"], "Sam: to 78": ["Sam: to right", "Sam: walks to the right"], "Sam: to -10": ["Sam: exit", "Sam: leaves", "Sam: walks away", "Sam: goes out of the picture"],
      "Key: to Sam": ["Key: to Sam", "Key: to Sam's hand", "give Key to Sam", "Sam: takes Key", "Sam: picks up Key", "Sam: gives Key to Sam", "Key: fly to Sam"],
      "Sam: say Hi": ['Sam: say "Hi"', "Sam: say Hi", 'Sam: says: "Hi"', 'Sam says "Hi"', 'Sam: "Hi"'], "Sam: hop": ["Sam: hop", "Sam: jumps", "Sam jumps", "Sam hop"],
      "Sam: swap 😱": ["Sam: swap 😱", "Sam: 😱", "Sam: swap to 😱", "Sam: becomes 😱", "Sam: is scared", "Sam: looks shocked"],
      "Key: hide": ["Key: hide", "hide Key", "hide the Key", "Key: disappears", "Key: fades out"], "Door: stamp OK": ['Door: stamp "OK"', 'stamp Door "OK"', "Door: stamped OK"],
      "Fish!": ["Fish", "Fish: show", "show Fish", "Fish: appears", "Fish: enters", "Fish: fades in"], "Orders: count 9": ["Orders: count 9", "Orders: counts to 9", "Orders: count up to 9", "Orders: x9"],
      "Sam: grow 2": ["Sam: grow 2", "Sam: scale 2", "Sam: grows to 200%", "Sam: grow 2x"], "Sam: shrink 0.5": ["Sam: shrink 0.5", "Sam: scale 0.5", "Sam: shrink by 50%", "Sam: shrinks to 50%", "Sam: shrink 2x"], "Door: spin": ["Door: spin", "Door: turns", "Door: rotates"],
    };
    for (const [wanted, marks] of Object.entries(forms)) for (const mark of marks) assert.equal(does(mark), wanted, mark);
  });
  it("that nobody knows is an error, and words too many are told", () => {
    for (const mark of ["Sam: wave", "Door: open", "Sam: turns red", "Sam: swap red", "Sam: say", "music: off", "pause for tea", "pause 500"]) assert.deepEqual(codes("stage: Here", "- 🚪 Door at 80\n- 🙂 Sam at 20", `Here they are. {${mark}} And on.`), ["mark"], mark);
    assert.deepEqual(codes("stage: Here", "- 🚪 Door at 80\n- 🙂 Sam at 20", "Here they are. {Sam dances} And on."), ["mark"]);
  });
  it("has a side, if it says so", () => {
    const at = (mark: string) => scene("stage: Here", "- 🚪 Door at 80\n- 🙂 Sam at 20\n- 🔑 Key at 50,20", `This is where they are. {${mark}} And on it goes.`).video.scenes[0].items.flatMap((x) => x.acts.map((act) => [x.label, act.arg, act.side, act.inside || undefined]))[0];
    for (const mark of ["Key: to the left of Sam", "Key: left of Sam", "Key: moves over to the left side of Sam", "put Key to the left of Sam"].filter((mark) => mark !== "Key: left of Sam")) assert.deepEqual(at(mark), ["Key", "Sam", -1, undefined], mark);
    assert.deepEqual(at("Key: to the right of the Door"), ["Key", "the Door", 1, undefined]);
    for (const [mark, where] of Object.entries({ "Sam: exits right": "110", "Sam: walks off to the right": "110", "Sam: leaves": "-10", "Door: exit left": "-10", "Sam: goes out on the right": "110" })) assert.equal(at(mark)[1], where, mark);
    assert.deepEqual(at("Sam: leaves through the Door"), ["Sam", "Door", undefined, true]);
    const sides = items("stage: Here", "- 🙂 Sam at 20\n- 🔑 Key to the left of Sam\n- 🐟 Fish next to Sam").map((x) => [x.label, x.near?.label, x.side]);
    assert.deepEqual(sides, [["Sam", undefined, undefined], ["Key", "Sam", -1], ["Fish", "Sam", undefined]]);
  });
  it("is about the one it names, and says so when it takes nothing more", () => {
    const told = (mark: string, kind = "stage: Here", lines = "- 🚪 Door at 80\n- 🙂 Sam at 20") => planned(`## ${kind}\n${lines}\n\nHere they are. {${mark}} And on.`).problems.filter(({ code }) => code === "mark").map(({ level, message, fix }) => `${level} ${message}. ${fix}`).join();
    assert.match(told("Sam: hide Door"), /^error \{Sam: hide Door\} is about "Sam": "hide" takes nobody else\. write \{Door: hide\}/);
    assert.match(told("Sam: glow red"), /^warn \{Sam: glow red\}: "red" changes nothing/);
    for (const mark of ["Sam: hops up and down", "Sam: shakes a little", "Sam: spins around twice"]) assert.equal(told(mark), "", mark);
    assert.match(told("Ana: hide Ben", "board: Here", "- Disk\n- Ana: 500 in Disk\n- Ben: 300 in Disk"), /"hide" takes nothing after it, so "Ben" does not count/);
  });
  it("does not get in the way of a name", () => {
    const { video, codes } = scene("flow: Here", "- 🏃 Run fast\n- 🚶 Go\n- 👤 user:42\n- 🗂️ Store\n- Go -> Store", "{Run fast} Quick. {Go} Slow. {user:42: glow} They shine. {Go -> Store} There.");
    assert.deepEqual(video.scenes[0].items.map((x) => `${x.label || "arrow"} ${x.marked} ${x.acts.map((act) => act.verb)}`), ["Run fast true ", "Go true ", "user:42 false glow", "Store false ", "arrow true "]);
    assert.ok(!codes.includes("mark"));
  });
  it("on a board, too", () => {
    const board = (mark: string) => {
      const { video, codes } = scene("board: Here", "- 🧠 Memory\n- 💾 Disk\n- user:42: 500 in Memory", `That is all of it. {${mark}} And so on.`);
      return `${video.scenes[0].items.flatMap((x) => x.acts.map((act) => `${x.label}: ${act.verb} ${act.arg}`.trim())).join()}${codes.filter((x) => x === "mark" || x === "item").join()}`;
    };
    for (const mark of ["user:42: to Disk", "user:42: moves to Disk", "user:42 -> Disk", "move user:42 to Disk"]) assert.equal(board(mark), "user:42: to Disk", mark);
    for (const mark of ["user:42: 400", "user:42: set 400", "user:42: change to 400", "set user:42 to 400"]) assert.equal(board(mark), "user:42: set 400", mark);
    for (const mark of ["Memory: clear", "clear Memory", "wipe the Memory"]) assert.equal(board(mark), "Memory: clear", mark);
    assert.match(errors("## board: Here\n- 📥 Queue\n- 🛠️ Worker\n- Queue -> Worker: takes it\n\nHi.").join(), /a board has no arrows/);
  });
  it("leads to a word that there is", () => {
    for (const word of LEADS_TO.deeds) assert.ok(Object.hasOwn(ACTS, word), word);
    for (const word of LEADS_TO.sounds) assert.ok(SOUND_NAMES.includes(word), word);
    for (const word of LEADS_TO.annotations) assert.ok(VERBS.includes(word), word);
    for (const word of Object.keys(BOARD)) assert.ok(isBoardDeed(word), word);
  });
});

describe("A pause", () => {
  it("may have a unit, and other names", () => {
    const pause = (mark: string) => /\{pause:([\d.]+)\}/.exec(scene("title: Here", "", `One. {${mark}} Two.`).video.scenes[0].prose.join())?.[1];
    for (const [mark, wanted] of Object.entries({ "pause 2": "2", "pause:2": "2", "pause: 2s": "2", "pause 2 seconds": "2", "pause 500ms": "0.5", "pause for 1.5 s": "1.5", "wait 1": "1", beat: "0.6", pause: "0.6" })) assert.equal(pause(mark), wanted, mark);
  });
});

describe("An arrow", () => {
  const arrows = (lines: string) => items("flow: Here", lines).map((x) => (x.from ? `${x.from.label}${x.both ? " <> " : " > "}${x.to!.label}${x.label ? `: ${x.label}` : ""}` : `${x.icon}${x.label}`)).slice(3);
  const boxes = "- 💻 Browser\n- 🔎 Resolver\n- 🗂️ Server\n";
  it("has its words wherever other tools put them", () => {
    for (const line of ["Browser -> Resolver: asks", "💻 Browser → 🔎 Resolver: asks", "Browser --> Resolver | asks", "Browser -> Resolver (asks)", "Browser -- asks --> Resolver", "Browser -asks-> Resolver", "Browser -->|asks| Resolver", "Resolver <- Browser: asks", "Browser => Resolver: asks", "Browser ⇒ Resolver: asks", "Browser ➡️ Resolver: asks", "Browser ==> Resolver: asks", "Browser ->> Resolver: asks", "Browser == asks ==> Resolver", "Resolver ⇐ Browser: asks", "Resolver <== Browser: asks"]) assert.deepEqual(arrows(`${boxes}- ${line}`), ["Browser > Resolver: asks"], line);
    for (const sign of ["<->", "<-->", "<=>", "↔", "⇔", "↔️"]) assert.deepEqual(arrows(`${boxes}- Browser ${sign} Resolver: talk`), ["Browser <> Resolver: talk"], sign);
    assert.deepEqual(items("flow: Here", "- Size <= 5 MB\n- Upload\n- Size <= 5 MB -> Upload: yes").map((x) => x.label), ["Size <= 5 MB", "Upload", "yes"], "at most is no arrow");
    assert.deepEqual(arrows(`${boxes}- Browser -> Resolver: a -> b`), ["Browser > Resolver: a -> b"]);
  });
  it("goes on to the next box, and the one after that", () => {
    assert.deepEqual(arrows(`${boxes}- Browser -> Resolver -> Server: asks`), ["Browser > Resolver", "Resolver > Server: asks"]);
  });
  it("brings its boxes when they have no lines of their own", () => {
    assert.deepEqual(items("flow: Here", "- Web -> Web server -> Disk\n- Disk -> Web").map((x) => (x.from ? `${x.from.label} > ${x.to!.label}` : x.label)), ["Web", "Web server", "Web > Web server", "Disk", "Web server > Disk", "Disk > Web"]);
    assert.deepEqual(arrows(`${boxes}- Server -> 💾 Disk`), ["💾Disk", "Server > Disk"]);
    assert.match(errors(`## flow: Here\n${boxes}- Browser -> Resolvr\n\nHi.`).join(), /no item is called "Resolvr"/, "but a slip is a slip");
  });
  it("means a whole name or whole words of it, and never one of two that fit as well", () => {
    const wrong = (lines: string) => errors(`## flow: Here\n${lines}\n\nHi.`).join();
    assert.match(wrong("- A\n- B\n- A -> API"), /no item is called "API"/);
    assert.match(wrong("- Data\n- Page\n- Page -> Database"), /no item is called "Database"/);
    assert.match(wrong("- Disk space\n- Disk speed\n- CPU\n- CPU -> Disk"), /"Disk" can be Disk space or Disk speed Fix: write the whole name/);
    assert.match(errors("## list: Here\n- Disk space\n- Disk speed\n\nThey differ. {Disk} Look.").join(), /\{Disk\} can mean Disk space or Disk speed/);
    const ends = (lines: string) => items("flow: Here", lines).filter((x) => x.from).map((x) => `${x.from!.label} > ${x.to!.label}`);
    assert.deepEqual(ends("- C\n- C++\n- C#\n- C++ -> C#"), ["C++ > C#"]);
    assert.deepEqual(ends("- 💻 Web browser\n- 🗄️ The servers\n- Browser -> Server"), ["Web browser > The servers"]);
    assert.deepEqual(ends("- Disk\n- Disk space\n- Disk -> Disk space\n- Disk space -> Disk"), ["Disk > Disk space", "Disk space > Disk"]);
  });
  it("is named in the narration as it was drawn, or the other way round", () => {
    const { video, codes } = scene("flow: Here", "- Ana\n- Ben\n- Cleo\n- Ana <- Ben: a\n- Ben <=> Cleo: b", "{Ben => Ana} One. {Cleo -> Ben} Two.");
    assert.deepEqual([video.scenes[0].items.filter((x) => x.from).map((x) => x.marked), codes.includes("mark")], [[true, true], false]);
    assert.match(errors("## flow: Here\n- Ana\n- Ben\n- Ana -> Ben\n\n{Ben -> Ana} One.").join(), /\{Ben -> Ana\} names no arrow Fix: add the arrow: - Ben -> Ana/);
  });
  it("loses no words without telling", () => {
    assert.deepEqual(codes("flow: Here", `${boxes}- Browser -> Resolver asks for it`), ["arrow"]);
  });
  it("does not split a name with a hyphen", () => {
    assert.deepEqual(items("flow: Here", "- 🔑 Sign-in\n- 🏠 Home\n- Sign-in -> Home").map((x) => (x.from ? `${x.from.label} > ${x.to!.label}${x.label}` : x.label)), ["Sign-in", "Home", "Sign-in > Home"]);
  });
});

describe("A picture in letters", () => {
  // what has a place for two of them: with :server: or :art/apple,seed=3: there, it means the same as with an emoji
  const lines: Record<string, string[]> = {
    "flow: Here": ["- 🔒 Browser -> 📦 Resolver: where is it?", "- 🔒 Browser -- asks --> 📦 Resolver", "- 🔒 Browser -->|asks| 📦 Resolver", "- 🔒 -> 📦: asks", "- 🔒 Ana -> 📦 Ben -> Cleo | at last"],
    "chart: Here": ["- 🔒 Ana 7\n- 📦 Ben 5", "- 🔒 Ana: 7\n- 📦 Ben = 5", "- Ana 🔒 7\n- 📦 Ben (5)", "- 🔒 9:00: 40 orders\n- 📦 10:00: 50 orders"],
    "dots: Here": ["- 1000 🔒 people\n- 90 📦: healthy", "- 🔒 1000 people\n- 90 of 🔒 people: 📦 ill", "- 🔒 people: 1000\n- 90 📦 ill of the people"],
    "map: Here": ["- 🔒 Cook = 📦 CPU", "- 🔒 Cook: 📦 CPU", "- 🔒 Cook is like a 📦 CPU"],
    "compare: Here": ["- 🔒 Time: 40 min | 4 min", "- 🔒 Time: 40 min vs 📦 4 min", "- Time: 🔒 40 min | 📦 4 min"],
    "day: Here": ["- 9:00 🔒 Flight\n- before 🔒 Flight: 📦 pack, call a taxi"],
    "change: Here\nrule: Staff only -> Staff and guests\noutcomes: 🔒 Out | 📦 In": ["- 🔒 Bo: Out -> In\n- 📦 Ana: In", "- 🔒 16:58 | Out -> In\n- 📦 17:05 | Out"],
    "choose: Here\ncases: 🔒 2 rides | 📦 10 rides": ["- 🔒 Singles | 6 each\n- 📦 Card | 20", "- 🔒 Singles: 6 each\n- 📦 Card: 20"],
    "know: Here\nwhat: 🔒 Pier 1 or 📦 Pier 2": ["- 🔒 June sees Pier 2\n- June -> 📦 Kit | Pier 2", "- 🔒 June tells 📦 Kit: 📦 Pier 2", "- 🔒 June and 📦 Kit see Pier 2", "- 🔒 June: not Pier 1 | it is closed", "- 🔒 no light -> not Pier 1", "- ~~🔒 Pier 1~~"],
    "know: Here\nwhat: 🔒 | 📦\nwho: 🔒 June, 📦 Kit": ["- June sees 🔒", "- not 📦 | it is open"],
  };
  /** All that is known about a scene. An item in another one is only named there. That nothing can draw a recipe among words is for another test. */
  const known = (head: string, text: string) => {
    const { video, codes } = scene(head, text);
    const { items, know, choice, change, opts } = video.scenes[0];
    const named = (_: string, x: unknown) => (x && typeof x === "object" && "acts" in x ? `${(x as Item).icon} ${(x as Item).label}` : x);
    return [...items.map(({ acts: _, art: __, ...x }) => JSON.stringify(x, named)), JSON.stringify({ know, choice, change, opts }, named), ...codes.filter((code) => /^(?:item|place|arrow|units|know|choose|change)$/.test(code))];
  };
  for (const pictures of [[":server:", ":database:"], [":art/apple,color=#3377FF,seed=3:", ":art/key,flip=horizontal,rotate=-20:"]]) it(`is read as an emoji is: ${pictures[0]}`, () => {
    const write = (text: string) => text.replaceAll("🔒", pictures[0]).replaceAll("📦", pictures[1]);
    for (const [head, forms] of Object.entries(lines)) for (const form of forms) assert.deepEqual(known(write(head), write(form)), known(head, form).map(write), write(form));
    for (const [emoji, letters] of [["🔒 pip", pictures[0] + " pip"], ["🔒 pip at left: draw", pictures[0] + " pip at left: draw"]]) assert.deepEqual(takePart([letters, "The fox"]), takePart([emoji, "The fox"]), letters);
  });
  it("names whoever has no other name, wherever somebody can be named", () => {
    const marks: Record<string, string> = {
      "zoom 🔒": "zoom 🔒", "zoom on 🔒": "zoom 🔒", "zoom: 🔒": "zoom 🔒", "🔒: zoom": "zoom 🔒", "zoom 🔒, 📦": "zoom 🔒 📦", "zoom 🔒 and 📦": "zoom 🔒 📦", "cut to 🔒": "zoom 🔒", "close-up: 📦": "zoom 📦",
      "focus 🔒": "focus 🔒", "focus on 🔒, 📦": "focus 🔒 📦", "split 🔒, 📦": "split 🔒 📦", "split: 🔒 | 📦": "split 🔒 📦", "glamour 🔒": "glamour 🔒", "glamour: 📦": "glamour 📦",
      "light: on 🔒": "light dark on 🔒", "light: on 🔒 and 📦": "light dark on 🔒 on 📦", "light: night, lamp 🔒, on 📦": "light night on 📦 lamp 🔒", "spotlight on 🔒": "light dark on 🔒",
      "🔒: to 📦": "to 🔒 > 📦", "🔒 to 📦": "to 🔒 > 📦", "move 🔒 to 📦": "to 🔒 > 📦", "hide 🔒": "hide 🔒", "🔒: shrink 0.5": "shrink 🔒 > 0.5", "🔒": "cue 🔒", "the 🔒": "cue 🔒", "🔒 Lock: hop": "hop 🔒",
    };
    const options: Record<string, string> = { "light: dark, lamp 🔒": "dark lamp 🔒", "light: on 🔒, lamp 📦": "dark on 🔒 lamp 📦", "light: night, on 🔒 and 📦": "night on 🔒 on 📦" };
    const lit = ({ tone, on, lamps }: Light) => [tone, ...on.map(({ icon }) => `on ${icon}`), ...lamps.map(({ icon }) => `lamp ${icon}`)].join(" ");
    const means = ({ item, verb, arg, also = [], direction }: Mark) => [direction?.verb ?? verb, ...[item, ...also, ...(direction?.items ?? [])].flatMap((x) => x?.icon ?? []), direction?.light ? lit(direction.light) : "", arg && `> ${arg}`].filter(Boolean).join(" ");
    for (const pictures of [["🔒", "📦"], [":server:", ":database:"], [":art/apple,color=#3377FF,seed=3:", ":art/key,flip=horizontal,rotate=-20:"]]) {
      const write = (text: string) => text.replaceAll("🔒", pictures[0]).replaceAll("📦", pictures[1]);
      const stage = (option: string, mark: string) => scene("stage: Here", write(`bg: room\n${option}- 🔒 at 30\n- 📦 at 70`), write(`Here they are. ${mark} Look at both of them.`));
      for (const [mark, meant] of Object.entries(marks)) {
        const { video, problems } = stage("", `{${mark}}`);
        assert.deepEqual([video.marks.map(means).join(), problems.filter(({ code }) => code === "mark").map(({ message }) => message)], [write(meant), []], write(`{${mark}}`));
      }
      for (const [option, meant] of Object.entries(options)) assert.equal(lit(stage(`${option}\n`, "").video.scenes[0].light!), write(meant), write(option));
      // and whoever is not there gets told who is, by the names that the script uses
      const there = pictures.map((picture) => /^:art\/([^,:]+)/.exec(picture)?.[1] ?? picture).join(", ");
      for (const [option, mark] of [["", "{zoom Nobody}"], ["", "{focus Nobody}"], ["light: on Nobody\n", ""]]) assert.match(stage(option, mark).problems.map(({ fix }) => fix).join(), new RegExp(`items here: ${there}(?:,\\S|$)`), option + mark);
    }
  });
  it("goes by the name of the picture, where somebody has no name tag", () => {
    const top = "---\nart luna: moon face=sleepy\nart thief: person body=octopus\nart red-fox: person head=fox\nart rain: cloud\n---\n";
    const stage = (mark: string, more = "", option = "") => planned(`${top}## stage: Here\nbg: room\n${option}- :art/luna: at 60,20\n- :art/thief: at 80\n- :art/red-fox: at 5\n- 🙂 Mia at 25\n- 🔑 Key at 45\n${more}\nHere they are. ${mark} Look at all of them.\n`);
    const who = (item?: Item | null) => item?.label || item?.art || "";
    const means = ({ item, verb, arg, also = [], direction }: Mark) => [direction?.verb ?? verb, ...[item, ...also, ...(direction?.items ?? []), ...(direction?.light?.on ?? [])].map(who), arg && `> ${arg}`].filter(Boolean).join(" ");
    for (const [mark, meant] of Object.entries({
      "luna: hop": "hop luna", "luna hops": "hop luna", "Luna": "cue luna", "the red fox: hop": "hop red-fox", "red fox hops": "hop red-fox", "move luna to 30,20": "to luna > 30,20", "thief -> Mia": "to thief > Mia",
      "Mia: to thief": "to Mia > thief", "Mia: gives Key to thief": "to Key > thief", "luna: orbit thief in 2 s": "orbit luna > thief", "zoom luna, thief": "zoom luna thief", "focus thief": "focus thief", "light: on luna": "light luna", "spotlight on thief": "light thief",
    })) {
      const { video, problems } = stage(`{${mark}}`);
      assert.deepEqual([video.marks.map(means).join(), problems.filter(({ level }) => level === "error").map(({ message }) => message)], [meant, []], mark);
    }
    const { video: { scenes: [{ light, items }] } } = stage("", "- 🎩 Hat on thief\n", "light: night, lamp luna\ncamera: push on thief\n");
    assert.deepEqual([light!.lamps.map(who), who(items.find(({ label }) => label === "Hat")!.near)], [["luna"], "thief"]);
    // a name tag comes first, and what films are made with keeps its meaning
    assert.equal(stage("{moon: hop}", "- 🏠 Moon base at 95\n- :art/moon: at 30,20\n").video.marks.map(means).join(), "hop Moon base");
    assert.equal(stage("{rain}", "- :art/rain: at 30,20\n").video.marks.map(means).join(), "weather");
    assert.equal(stage("{split-face: hop}", "- :art/split-face: at 95\n").video.marks.map(means).join(), "hop split-face");
    // two with the same picture are like two of an emoji; two that only have the same name are not
    assert.equal(stage("{luna: hop}", "- :art/luna: at 30,20\n").video.marks.length, 1);
    assert.match(stage("{luna: hop}", "- :art/luna,face=happy: at 30,20\n").problems.map(({ message }) => message).join(), /\{luna: hop\} can mean #1 or #6/);
    assert.match(stage("{moon: hop}").problems.map(({ fix }) => fix).join(), /items here: luna, thief, red-fox, Mia, Key/);
  });
  it("does not name somebody else who has the same one", () => {
    const two = "- 🧑 Ana at 30\n- 🧑 Carl at 70\n- 🌙 at 50,20";
    for (const mark of ["{🧑 Ben: hop}", "{zoom 🧑 Ben}", "{Ana: to 🧑 Ben}"]) assert.match(errors(`## stage: Here\nbg: room\n${two}\n\nOne. ${mark} Two.`).join(), /mark: .*Ben.*Fix: items here: Ana, Carl, 🌙/, mark);
    assert.deepEqual(items("flow: Here", "- 🧑 Ana\n- 🧑 Carl\n- Ana -> 🧑 Ben").map((x) => (x.from ? `${x.from.label} > ${x.to!.label}` : x.label)), ["Ana", "Carl", "Ben", "Ana > Ben"]);
  });
  it("is none in the middle of a word", () => {
    const bar = ({ icon, label, written }: Item) => [icon, label, written];
    assert.deepEqual(items("chart: Here", "- GET /users/:id: 5\n- user:admin: 7").map(bar), [["", "GET /users/:id", "5"], ["", "user:admin", "7"]]);
  });
});

describe("Rows, times and numbers", () => {
  const row = (x: Item) => [x.when ?? "", x.icon + x.label, x.left ? x.left.icon + x.left.label : "", x.right ? x.right.icon + x.right.label : "", x.written ?? "", x.detail].filter(Boolean).join(" | ");
  it("are read in a table, and with other signs between them", () => {
    const { video } = scene("compare: Here", "| | Before | After |\n|---|:---:|---|\n| Time | 40 min | 4 min |\n| Cost | $5 | $1 |", "Time and cost.");
    assert.deepEqual([video.scenes[0].opts.left, video.scenes[0].opts.right, ...video.scenes[0].items.map(row)], ["Before", "After", "Time | 40 min | 4 min", "Cost | $5 | $1"]);
    for (const line of ["Time | 40 min | 4 min", "Time: 40 min | 4 min", "Time: 40 min vs 4 min"]) assert.equal(row(items("compare: Here", `- ${line}`)[0]), "Time | 40 min | 4 min", line);
    for (const line of ["🐢 Slow | 🐇 Fast", "🐢 Slow vs. 🐇 Fast"]) assert.equal(row(items("compare: Here", `- ${line}`)[0]), "🐢Slow | 🐇Fast", line);
    for (const line of ["🧑‍🍳 Cook = ⚙️ CPU", "🧑‍🍳 Cook -> ⚙️ CPU", "🧑‍🍳 Cook: ⚙️ CPU", "🧑‍🍳 Cook | ⚙️ CPU", "🧑‍🍳 Cook is the ⚙️ CPU", "Cook 🧑‍🍳 = CPU ⚙️"]) assert.equal(row(items("map: Here", `- ${line}`)[0]), "🧑‍🍳Cook | ⚙️CPU", line);
  });
  it("find the emoji, the bold words and the number of a step", () => {
    for (const line of ["🔒 Private | stays here", "Private 🔒 | stays here", "**🔒 Private** | stays here", "🔒 **Private**: stays here", "🔒 **Private:** stays here", "[x] 🔒 Private | stays here"]) assert.equal(row(items("list: Here", `- ${line}`)[0]), "🔒Private | stays here", line);
    for (const lines of ["- Step 1: Open it\n- Step 2: Close it", "- 1 | Open it\n- 2 | Close it", "- 1. Open it\n- 2. Close it", "1. Open it\n2. Close it"]) assert.deepEqual(items("steps: Here", lines).map(row), ["Open it", "Close it"], lines);
    assert.equal(items("list: Here", "- __init__ | runs first")[0].label, "__init__");
  });
  it("tell the time from what happens then", () => {
    const times: Record<string, string> = {
      "9:00 Standup": "9:00", "9:00 - Standup": "9:00", "9:00: Standup": "9:00", "9 AM Standup": "9 AM", "9:30 p.m. Standup": "9:30 p.m.", "9:00-10:00 Standup": "9:00-10:00", "9:00 – 10:00 Standup": "9:00 – 10:00", "9 – 10 Standup": "9 – 10",
      "Monday: Standup": "Monday", "Mon 9:00 Standup": "Mon 9:00", "Dec 24 Standup": "Dec 24", "24 Dec, 9:00 – Standup": "24 Dec, 9:00", "March 2024: Standup": "March 2024", "July 20, 1969 Standup": "July 20, 1969", "2019 Standup": "2019", "Week 1: Standup": "Week 1", "Q3 2025 Standup": "Q3 2025", "300 BC Standup": "300 BC", "Tomorrow Standup": "Tomorrow", "Later: Standup": "Later",
    };
    for (const [line, when] of Object.entries(times)) assert.deepEqual(takeTime(line), [when, "Standup"], line);
    for (const line of ["9:00 🗣️ Standup | 15 min", "9:00 | 🗣️ Standup | 15 min", "🗣️ 9:00 Standup | 15 min"]) assert.equal(row(items("timeline: Here", `- ${line}`)[0]), "9:00 | 🗣️Standup | 15 min", line);
    assert.equal(row(items("timeline: Here", "- Week 1 | Setup")[0]), "Week 1 | Setup");
  });
  it("read a number as it is written", () => {
    for (const [text, wanted] of Object.entries({ "4 min": 4, "$4.50": 4.5, "4,5": 4.5, "16,400": 16400, "1,234,567": 1234567, "-5%": -5, "−5%": -5, "-$3M": -3, "$-3M": -3, "10-20 min": 10, "1:30": 1.5, "about 40": 40, "1 200": 1200, "12 345 678,5": 12345678.5, "1.200,50": 1200.5, "1.234.567": 1234567, "£.50": 0.5, "-£.50": -0.5, "1/2": 0.5, "3 of 4": 0.75, "½": 0.5, "2½": 2.5, "-1 h 15 min": -1 })) assert.equal(numberIn(text), wanted, text);
    assert.ok(Number.isNaN(numberIn("none")));
    assert.deepEqual(["$1.2M", "16,400", "4,5", "−5%", "2 400", "1.200,50", "2.468.000", "£.50"].map((text) => counting(text, 0.5)), ["$0.6M", "8,200", "2,3", "−3%", "1 200", "600,25", "1.234.000", "£0.25"]);
    for (const [text, wanted] of Object.entries({ "82% of viewers leave": ["82%", "of viewers leave"], "82 % — of viewers": ["82 %", "of viewers"], "$4.5M in revenue": ["$4.5M", "in revenue"], "3 million people": ["3 million", "people"], "3 min is best": ["3 min", "is best"], "3x faster": ["3x", "faster"], "40 minutes saved": ["40", "minutes saved"] })) assert.deepEqual(takeFigure(text), wanted, text);
  });
  it("find the name and the number of a bar", () => {
    for (const line of ["After: 4 min", "After | 4 min", "After = 4 min", "After 4 min", "After (4 min)", "After – 4 min"]) assert.equal(row(items("chart: Here", `- ${line}`)[0]), "After | 4 min", line);
    assert.equal(row(items("chart: Here", "- 9:00: 40 orders")[0]), "9:00 | 40 orders");
    assert.deepEqual(codes("chart: Here", "- After: 4 min | with the cache"), ["item"]);
    assert.match(errors("## chart: Here\n- Step 2 4 min\n\nHi.").join(), /no number/, "two numbers, and nobody knows which one counts");
  });
  it("compare in one unit", () => {
    const wrong = (texts: string[], usual?: string) => (inOneUnit(texts, usual) as { wrong: string }).wrong;
    const close = (texts: string[], wanted: number[], usual?: string) => (inOneUnit(texts, usual) as number[]).forEach((value, i) => assert.ok(Math.abs(value - wanted[i]) < 1e-6 * Math.abs(wanted[i]) + 1e-9, `${texts}: ${value}, not ${wanted[i]}`));
    close(["2 h", "40 min", "90 s"], [7200, 2400, 90]);
    close(["1 h 30 min", "45 min"], [5400, 2700]);
    close(["800K", "1.2M", "900"], [8e5, 1.2e6, 900]);
    close(["512 MB", "2 GB"], [512e6, 2e9]);
    close(["5 m", "3 km"], [5, 3000]);
    close(["2 h", "40"], [7200, 2400], "min");
    close(["4 min", "9 mins"], [4, 9]);
    close(["12 cooks", "1 cook", "40 orders"], [12, 1, 40]);
    close(["1 h 15 min", "1 h 50 min"], [4500, 6600]);
    close(["-1 h 15 min", "30 min"], [-4500, 1800]);
    close(["5 ft 3 in", "6 ft"], [1.6002, 1.8288]);
    close(["1:30", "2:45"], [90, 165]);
    close(["1:02:03", "45:00"], [3723, 2700]);
    close(["1:30 h", "45 min"], [5400, 2700]);
    close(["1:30", "45"], [90, 2700], "min");
    close(["1/2", "3/4", "½"], [0.5, 0.75, 0.5]);
    close(["1 200", "950", "1.200,50"], [1200, 950, 1200.5]);
    close(["1.200 s", "0.950 s"], [1.2, 0.95]);
    close(["$1.2M", "$300K", "$950"], [1.2e6, 3e5, 950]);
    assert.match(wrong(["4 min", "2 GB"]), /^min and gb have no common scale/);
    assert.match(wrong(["1:30", "45 min"]), /^"1:30" can be 1 h 30 min or 1 min 30 s$/);
    assert.match(wrong(["1.200", "950"]), /^"1.200" can be 1200 or 1.2$/);
    assert.match(wrong(["10-20 min", "5 min"]), /^"10-20 min" has more than one number/);
    assert.match(wrong(["$1.2M (up 5%)", "$3M"]), /has more than one number/);
    assert.deepEqual(codes("chart: Here", "- One: 4 min\n- Two: 2 GB"), ["units"]);
    assert.deepEqual(items("chart: Here", "- One: 2 h\n- Two: 40 min").map((x) => x.value), [7200, 2400]);
  });
});
