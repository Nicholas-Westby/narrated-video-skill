// Counts that come out of a printer: how their lines are read, that the last mark comes with the spoken number, and that nothing stays empty
// until the voice says so.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type Effect, effectsOf, mix } from "../narrated-video/scripts/lib/effects.ts";
import { marksOf, printing, rowsOf, slipsOf } from "../narrated-video/scripts/lib/scenes/receipt.ts";
import { drawing, errors, planned, staged } from "./tools.ts";

const SAID = "These are the orders that failed. {pause 0.4} Twelve hundred. And here are all the alerts that arrived before. {pause 1.1} None. At nine, a certificate expired. Payments rejected it. For forty-seven minutes. Now renewal is automatic.";
const LINES = "- 1200 Failed orders\n- 0 Advance alerts\n- 09:00 Certificate expired > Payments rejected it | 47 minutes\n- Now: Automatic renewal";
const receipt = (lines = LINES, said = SAID) => `## receipt: What never arrived\n${lines}\n\n${said}\n`;
const scene = (lines?: string, said?: string) => planned(`---\ntype: tldr\n---\n${receipt(lines, said)}`);
const slips = (lines: string) => slipsOf(scene(lines, "Here it is.").video.scenes[0]);

describe("The lines of a receipt", () => {
  it("are counts, or a head with steps and a stamp", () => {
    const { items } = scene().video.scenes[0];
    assert.deepEqual(items.map(({ verb, label, value, slip }) => `${slip ? "  " : ""}${verb} ${value ?? "-"} ${label}`), [
      "slip 1200 Failed orders", "slip 0 Advance alerts", "slip - 09:00", "  line - Certificate expired", "  line - Payments rejected it", "  seal - 47 minutes", "slip - Now", "  line - Automatic renewal",
    ]);
  });
  it("may be written as in a chart or a table", () => {
    assert.deepEqual(slips("- 48,250 Loans\n- Fees: 0\n- No complaints\n- 📦 84 Boxes | in one day").map(({ value, written, label, icon, detail }) => [value, written, label, icon, detail]), [
      [48250, "48,250", "Loans", "", ""], [0, "0", "Fees", "", ""], [0, "0", "complaints", "", ""], [84, "84", "Boxes", "📦", "in one day"],
    ]);
  });
  it("say what they cannot be", () => {
    assert.match(errors(receipt("- 82% of users", "Users.")).join(), /whole things, not a share.*for a share: a stat/);
    assert.match(errors(receipt("- Failed orders", "Orders.")).join(), /no number, and no lines/);
    assert.match(errors(receipt("- 1200", "Orders.")).join(), /a number without a name/);
  });
});

describe("A count", () => {
  it("has one mark for each, of the same size for all", () => {
    const [one] = scene("- 1200 Failed orders\n- 30 Refunds", "Failed orders, twelve hundred. Refunds, thirty.").video.scenes;
    const [failed, refunds] = slipsOf(one);
    const { cols, unit } = marksOf(one);
    assert.equal(unit, 1);
    assert.ok(rowsOf(one, failed) * cols >= 1200 && (rowsOf(one, failed) - 1) * cols < 1200);
    assert.equal(rowsOf(one, refunds), 1);
  });
  it("is told in tens, hundreds and so on when there are too many", () => {
    for (const [most, unit] of [[1200, 1], [1201, 10], [48250, 100], [15e6, 1e5]] as const) assert.equal(marksOf(scene(`- ${most} Things`, "Things.").video.scenes[0]).unit, unit, String(most));
  });
  it("is complete when the voice says it, whether before or after its name", () => {
    const { video, plan, codes } = scene();
    assert.deepEqual(codes, []);
    const [failed, alerts] = slipsOf(video.scenes[0]);
    const word = (w: string) => plan.words.find((x) => x.w === w)!;
    assert.ok(Math.abs(failed.counted! - word("Twelve").s) < 0.2, `${failed.counted} ${word("Twelve").s}`);
    assert.ok(Math.abs(alerts.counted! - word("None.").s) < 0.2, `${alerts.counted} ${word("None.").s}`);
    const [from, seconds] = printing(failed);
    assert.ok(from > failed.cue && from + seconds < failed.counted!);
    const before = scene("- 84 Boxes delivered\n- 0 Lost boxes", "Eighty-four boxes were delivered. No box was lost.").video.scenes[0];
    for (const { cue, counted } of slipsOf(before)) assert.ok(counted! >= cue + 0.8, "there is time to see it come");
  });
  it("is over before the next paper comes, also when its name is said before", () => {
    const LETTERS = "- 4,096 Letters posted\n- 0 Replies\n- Closing: Mailbag sealed > Clerk goes home";
    const { video, codes, plan } = scene(LETTERS, "These are the letters posted. {pause 0.4} Four thousand and ninety six. These are the replies at closing time. {pause 1} None. At closing, the mailbag is sealed. The clerk goes home.");
    assert.deepEqual(codes, []);
    const [, replies, closing] = slipsOf(video.scenes[0]);
    assert.ok(closing.cue > replies.counted! && Math.abs(closing.cue - plan.words.findLast(({ w }) => /^closing/.test(w))!.s) < 0.3);
  });
  it("is taken from the sentence that names it, before the name or after it", () => {
    const { video, plan } = scene("- 12 Left gloves\n- 12 Right gloves", "Twelve left gloves were found. {pause 0.5} Twelve right gloves were found.");
    const twelves = plan.words.filter(({ w }) => w === "Twelve").map(({ s }) => s);
    const cues = slipsOf(video.scenes[0]).map(({ cue }) => cue);
    assert.ok(cues.every((cue, i) => Math.abs(cue - twelves[i]) < 0.4), `${cues} ${twelves}`);
  });
  it("that nobody says is reported", () => {
    const { problems } = scene("- 1200 Failed orders\n- 0 Advance alerts", "These are the failed orders. And these are the advance alerts.");
    assert.deepEqual(problems.map(({ code, message }) => [code, /1,200|no "Advance alerts"/.test(message)]), [["unsaid", true], ["unsaid", true]]);
    assert.match(problems[1].fix!, /\{pause 1\} None/);
  });
});

describe("The printer", () => {
  it("knocks at every row, and not while the paper is empty", () => {
    const { video } = scene();
    const [one] = video.scenes;
    const [failed, alerts] = slipsOf(one);
    assert.equal(video.settings.sounds, "printer");
    const knocks = effectsOf(video).filter(({ name }) => name === "print").map(({ t }) => t);
    const [from, seconds] = printing(failed);
    assert.equal(knocks.filter((t) => t >= from - 1e-6 && t < from + seconds).length, rowsOf(one, failed));
    assert.deepEqual(knocks.filter((t) => t > alerts.cue + 0.1 && t < alerts.counted! - 0.05), [], "silence");
    assert.equal(effectsOf(video).filter(({ name }) => name === "tear").length, 2, "two pieces are torn off");
    assert.deepEqual(new Set(effectsOf(video).map(({ name }) => name)), new Set(["print", "tear", "thud"]), "nothing else is heard");
  });
  it("is silent where that is wanted", () => {
    const { video } = planned(`---\ntype: tldr\nsounds: off\n---\n${receipt()}`);
    assert.deepEqual(effectsOf(video), []);
  });
});

describe("How loud a sound is", () => {
  const level = (db?: number) => {
    const effect: Effect = { t: 0, name: "horn", pitch: 0, weight: 9, db };
    return Math.max(...mix({ rate: 24_000, samples: new Float32Array(24_000) }, [effect]).samples);
  };
  it("follows the decibels in the script", () => {
    assert.ok(Math.abs(level(-20) / level() - 0.1) < 1e-3 && Math.abs(level(6) / level() - 1.995) < 1e-2);
    const { sounds } = scene("- 3 Things", "Three things. {sound: horn -16dB} Loud. {sound: bell 0.5 -3 dB} And soft. {sound: pop} Pop.").video.scenes[0];
    assert.deepEqual(sounds.map(({ name, seconds, db }) => [name, seconds, db]), [["horn", undefined, -16], ["bell", 0.5, -3], ["pop", undefined, 0]]);
  });
  it("has an end", () => {
    assert.match(errors(receipt("- 3 Things", "{sound: horn 20dB} Three things.")).join(), /nobody would hear the voice/);
    assert.match(errors(receipt("- 3 Things", "{sound: horn -90dB} Three things.")).join(), /nobody would hear that/);
  });
});

describe("The picture of a receipt", drawing, () => {
  it("shows the number only when it is said, and an empty slip until then", async () => {
    const { scenes: [one], where, codes } = await staged(receipt());
    assert.deepEqual(codes, []);
    const [failed, alerts, nine, now] = slipsOf(one);
    assert.equal(where("1,200", failed.counted! - 0.2), undefined);
    assert.ok(where("1,200", failed.counted! + 0.5));
    assert.ok(where("Advance alerts", alerts.counted! - 0.3) && !where("0", alerts.counted! - 0.3), "the paper is there and says nothing");
    assert.ok(where("0", alerts.counted! + 0.5));
    // the first one is torn off for the third, and the empty one stays until the fourth
    assert.ok(!where("1,200", nine.cue + 1) && where("0", nine.cue + 1) && where("09:00", nine.cue + 1));
    assert.ok(!where("0", now.cue + 1) && where("Now", now.cue + 1)!.x > where("09:00", now.cue + 1)!.x, "where nothing was, there is now something");
  });
  it("fits in every shape, with many lines and long names", async () => {
    const long = `- 48250 Loans of the public library of a very small town | in one year\n- 0 Late fees since they were dropped\n- Monday: ${["Label printed", "Parcel picked up", "Wrong truck", "Sent to Bremen instead of Bonn"].join(" > ")} | 412 km off`;
    for (const size of ["1080p", "square", "vertical"]) assert.deepEqual((await staged(receipt(long, "Loans of the library, forty-eight thousand two hundred and fifty. Late fees? None. On Monday the label was printed. The parcel was picked up. It went on the wrong truck. It was sent to Bremen instead of Bonn. Four hundred and twelve kilometres off."), size)).codes, [], size);
  });
});
