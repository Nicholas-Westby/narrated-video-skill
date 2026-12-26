// A day on a clock: how its times are read, how long a gap is, and that the hand is where the voice is.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { appointments, longSaid, takeHours } from "../narrated-video/scripts/lib/day.ts";
import { drawing, errors, planned, staged } from "./tools.ts";

const ITEMS = `- 9:00-9:15 Standup
- 10:30 Design review | Bring the mockups
- 12:00 Code freeze
- before Code freeze: Merge the login fix > Write the release notes > Tell support
- 14:00 Release
free: Evening`;
const SAID = "The release is at two. But the code freezes at noon. Before noon, tell support. Before that, write the release notes. And first of all, merge the login fix. Standup starts at nine. That leaves you {gap} before the ten thirty design review. Bring the mockups. Your evening is free. {all}";
const day = (items = ITEMS, said = SAID) => `## day: Thursday\n${items}\n\n${said}\n`;
const scene = (items?: string, said?: string) => planned(`---\ntype: day\n---\n${day(items, said)}`);
/** What stands large, one after the other. */
const told = (made: ReturnType<typeof planned>) => made.video.scenes[0].focus!.map(({ item }) => item?.label ?? "all");
const times = (items: string) => appointments(scene(items, "This is the day.").video.scenes[0]).map(({ when, clock }) => (clock!.written ? `${when}-${clock!.written}` : when));

describe("The times of a day", () => {
  it("are read as people write them", () => {
    assert.deepEqual(times("- 9:00-9:15 Standup\n- 10:30 Review\n- 14:00 Release"), ["9:00-9:15", "10:30", "14:00"]);
    assert.deepEqual(times("- 9-9:15am Standup\n- noon Lunch\n- 1:30 PM Dentist\n- 7 p.m. Choir"), ["9:00 AM-9:15 AM", "12:00 PM", "1:30 PM", "7:00 PM"]);
    assert.deepEqual(times("- 9:00 +15 Standup\n- 10:30 Review | 45 min\n- 12:00 Lunch (1 h)"), ["9:00-9:15", "10:30-11:15", "12:00-1:00"]);
    assert.deepEqual(times("- 11:30 - 1 Workshop\n- 2:00 Release\n- 4:15 Call"), ["11:30-1:00", "2:00", "4:15"]);
    assert.deepEqual(times("- 22:00 Deploy\n- 23:30 +60 Watch the graphs"), ["22:00", "23:30-0:30"]);
  });
  it("stand on one line, also those after noon on a clock with twelve hours", () => {
    const { video } = scene("- 9:00 Standup\n- 12:00 Freeze\n- 2:00 Release\n- 4:30 Call", "This is the day.");
    assert.deepEqual(appointments(video.scenes[0]).map(({ clock }) => clock!.at / 60), [9, 12, 14, 16.5]);
  });
  it("go on after midnight in a night shift, and only there", () => {
    const at = (items: string) => appointments(scene(items, "This is the day.").video.scenes[0]).map(({ when, clock }) => `${when} ${clock!.at / 60}`);
    assert.deepEqual(at("- 23:35-0:05 Last train\n- 0:45 Inspection\n- 1:30 Repairs\n- 3:00 Doors shut"), ["23:35 23.583333333333332", "0:45 24.75", "1:30 25.5", "3:00 27"]);
    assert.deepEqual(at("- 11 pm Boarding\n- 6:30 am Landing"), ["11:00 PM 23", "6:30 AM 30.5"]);
    assert.deepEqual(at("- 18:00 Dinner\n- 9:00 Standup\n- 14:00 Release"), ["9:00 9", "14:00 14", "18:00 18"], "told from the evening back");
  });
  it("are no names", () => {
    assert.equal(takeHours("Standup"), undefined);
    assert.equal(takeHours("25:00 Standup"), undefined);
    assert.equal(takeHours("9:15 Standup")!.rest, "Standup");
    assert.match(errors(day("- Standup", "Standup is first.")).join(), /Standup/);
    assert.match(errors(day("- 9:00", "Nine.")).join(), /a time without a name/);
  });
});

describe("The hand", () => {
  it("goes where the voice goes, also back in time", () => {
    assert.deepEqual(told(scene()), ["Release", "Code freeze", "Tell support", "Write the release notes", "Merge the login fix", "Standup", "75 minutes", "Design review", "Evening free", "all"]);
  });
  it("is not misled by numbers and by names inside of names", () => {
    const made = scene("- 9:00 1:1 with the manager\n- 11:00 Release\n- 15:00 Interview\n- before Release: Write the release notes", "One thing matters today, the interview at three. Write the release notes for the release at eleven.");
    assert.deepEqual(told(made), ["Interview", "Write the release notes", "Release"]);
  });
  it("goes to the end when that is what is said", () => {
    const { focus } = scene("- 7:30-9:20 Flight\n- 13:00 Workshop", "The flight leaves at half past seven. You land at nine twenty. The workshop starts at one.").video.scenes[0];
    assert.deepEqual(focus!.map(({ item, over }) => [item!.label, Boolean(over)]), [["Flight", false], ["Flight", true], ["Workshop", false]]);
  });
  it("rests when the whole day is shown, until that sentence is over", () => {
    assert.deepEqual(told(scene(ITEMS, "The release is at two. {all} And your evening is free.")), ["Release", "all"]);
    assert.deepEqual(told(scene(ITEMS, "The release is at two. {all} That is all of it. And your evening is free.")), ["Release", "all", "Evening free"]);
  });
  it("leaves alone what nobody speaks of, and says which step is missing", () => {
    const { codes, problems } = scene("- 9:00 Standup\n- 12:00 Freeze\n- before Freeze: Fix it > Call Ana", "The freeze is at noon. So first of all, fix it.");
    assert.deepEqual(codes, ["unsaid"]);
    assert.match(problems[0].message, /Call Ana/);
  });
});

describe("A gap", () => {
  const gap = (items: string, said: string) => scene(items, said).video.scenes[0].items.find((item) => item.gap)!.gap!;
  it("is worked out, from the end of one appointment to the next one", () => {
    const made = scene();
    assert.match(made.video.scenes[0].prose.join(" "), /leaves you \{cue:m\d+\}75 minutes before/);
    assert.equal(made.codes.length, 0, JSON.stringify(made.problems));
    assert.equal(gap("- 9:00-9:15 Standup\n- 10:30-11:00 Review\n- 14:00 Release", "After the review you have {gap}. Then comes the release.").minutes, 180);
    assert.equal(gap("- 9:00-9:15 Standup\n- 10:30-11:00 Review\n- 14:00 Release", "There are {gap after Standup} of quiet.").minutes, 75);
    assert.equal(gap("- 9:00-9:15 Standup\n- 10:30-11:00 Review\n- 14:00 Release", "There are {gap before Release} of quiet.").minutes, 180);
  });
  it("begins when the longest of several that overlap is over", () => {
    assert.equal(gap("- 9:00-12:00 Workshop\n- 10:00-10:15 Call\n- 13:00 Lunch", "After the call there is {gap} left.").minutes, 60);
  });
  it("knows the night, too", () => {
    assert.equal(gap("- 23:35-0:05 Last train\n- 0:45 Inspection", "After the last train you have {gap}.").minutes, 40);
  });
  it("is never the time after something else than what the voice has just named", () => {
    const wrong = (said: string) => errors(day("- 8:40-9:05 Lamp test\n- 8:55 Fitting\n- 11:00-12:00 Matinee\n- 15:00 Pack up", said)).join("\n");
    for (const said of ["After the lamp test you have {gap}.", "There are {gap after Lamp test}."]) assert.match(wrong(said), /there is no free time after "Lamp test", which ends at 9:05: "Fitting" begins at 8:55 Fix: there is some after Matinee/);
    assert.match(wrong("After the pack up you have {gap after Pack up}."), /when "Pack up" ends|nothing comes after/);
    assert.equal(wrong("The lamp test comes first. Later you have {gap}."), "");
  });
  it("is never guessed", () => {
    const wrong = (items: string, said: string) => errors(day(items, said)).join("\n");
    assert.match(wrong("- 9:00 Standup\n- 10:30 Review", "After the standup you have {gap}."), /nobody knows when "Standup" ends Fix: say how long it takes: - 9:00 \+30 Standup/);
    assert.match(wrong("- 9:00-9:15 Standup\n- 10:00-11:00 Review\n- 12:00 Lunch", "You have {gap}."), /several gaps Fix: say which: \{gap after Standup\} or \{gap after Review\}/);
    assert.match(wrong("- 9:00-10:30 Standup\n- 10:30 Review", "You have {gap after Standup}."), /there is no free time after "Standup", which ends at 10:30: "Review" begins at 10:30/);
    assert.match(wrong("- 9:00 Standup\n- before Lunch: Eat", "Eat."), /no appointment is called that Fix: use one of: Standup/);
  });
  it("is said and written in the same words", () => {
    assert.deepEqual([1, 45, 60, 90, 120, 150, 220].map(longSaid), ["one minute", "45 minutes", "60 minutes", "90 minutes", "two hours", "two and a half hours", "three hours and 40 minutes"]);
  });
});

describe("The picture of a day", drawing, () => {
  it("shows large what is spoken of, and everything at the end", async () => {
    const { scenes: [one], where, codes } = await staged(day());
    assert.deepEqual(codes, []);
    const at = (n: number) => one.focus![n].t + 1.2;
    const [release, freeze] = [where("Release", at(0))!, where("Release", at(1))!];
    assert.ok(where("14:00", at(0))!.h > where("14:00", at(1))!.h * 2 && release.h > freeze.h, "the one that is told is large");
    assert.ok(where("Release", at(1))!.y > where("12:00", at(1))!.y, "later is below");
    assert.ok(where("Tell support", at(3))!.y > where("release notes", at(3))!.y, "earlier is above");
    assert.equal(where("Merge the login fix", at(3)), undefined, "what comes first is still open");
    const last = one.end - 0.2;
    for (const label of ["Standup", "75 minutes", "Design review", "Merge the login fix", "Write the release notes", "Tell support", "Code freeze", "Release", "Evening free"]) assert.ok(where(label, last), `${label} is there at the end`);
  });
  /** The minutes that the picture says at some time. */
  const counting = async (said: string) => {
    const { scenes: [one], composer, plan } = await staged(day(ITEMS, said));
    const { item, t } = one.focus!.find((x) => x.item?.gap)!;
    return { one, composer, plan, item: item!, t, number: plan.words.find(({ w }) => w === "75")!, minutes: (time: number) => {
      composer.draw(time);
      return Math.max(0, ...composer.pen.drawn.flatMap(({ text = "", h, alpha }) => (/^\d+ minutes$/.test(text) && h > 20 && alpha > 0.5 ? [parseInt(text)] : [])));
    } };
  };
  it("counts the minutes up to the one that the voice says, and is there with it", async () => {
    const { t, item, number, minutes } = await counting("Release at two. Merge the login fix. After the standup on Thursday morning you have {gap} until the design review.");
    const seen = [0.75, 0.85, 0.95].map((share) => minutes(t + (number.e - t) * share));
    assert.ok(seen[0] < seen[1] && seen[1] < seen[2] && seen[2] < 75, String(seen));
    assert.ok(Math.abs(item.heard - number.e) < 1e-6 && minutes(number.e + 0.05) === 75, "the count is over when the number has been said");
  });
  it("does not run after the voice when that says the number at once", async () => {
    const { number, minutes } = await counting("Release at two. {gap} are free after the standup.");
    assert.deepEqual([minutes(number.s - 0.2), minutes(number.s + 0.4)], [0, 75]);
  });
  it("gives one of the minutes to the work that the voice puts there", async () => {
    const after = (said: string) => counting(`Release at two. First of all, merge the login fix. After standup you have {gap} until the design review. ${said}`);
    const { item, plan, composer } = await after("Start the fix there. At four, take a walk.");
    const goes = item.gap!.goes!;
    assert.equal(goes.item.label, "Merge the login fix");
    assert.ok(Math.abs(goes.t - plan.words.findLast(({ w }) => w === "fix")!.s) < 0.2, "with the word");
    // from its seat among the others to the number of the step, drawn above everything else
    const discs = (time: number) => {
      const seen: [y: number, r: number][] = [];
      const { disc } = composer.pen;
      composer.pen.disc = (x, y, r, style) => {
        if (composer.pen.layer === "line 2" || composer.pen.layer === "line 7") seen.push([y, r]);
        return disc.call(composer.pen, x, y, r, style);
      };
      composer.draw(time);
      composer.pen.disc = disc;
      return seen;
    };
    assert.ok(discs(goes.t - 0.1).length > discs(goes.t + 1).length, "one less is left behind");
    for (const said of ["Then comes the review.", "Relax there. Then the fix is merged."]) assert.equal((await after(said)).item.gap!.goes, undefined, said);
  });
  it("fits upright and square", async () => {
    for (const size of ["vertical", "square"]) {
      const { codes, scenes: [one], where } = await staged(day(), size);
      assert.deepEqual(codes, [], size);
      assert.ok(where("Evening free", one.end - 0.2), size);
    }
  });
});
