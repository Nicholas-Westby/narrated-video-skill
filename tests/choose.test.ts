// Offers of which one has to be taken before anybody knows what will be: how much too much each may cost.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { effectsOf } from "../narrated-video/scripts/lib/effects.ts";
import { drawing, errors, planned, staged } from "./tools.ts";

const CINEMA = `## choose: Cinema under the stars
cases: 🌧️ Rain, 2 films | ☀️ Sun, 10 films
unit: $
- Singles | 6 each
- Club | 12 + 3 each
- Pass | 36
`;
const SAID = "Singles, the club or the pass? Rain, and singles win. Sun, and the pass wins. Which one limits what you can lose? The club does. At worst, it costs six dollars too much.";
const film = (source: string, narration = SAID) => planned(`${source}\n${narration}\n`);
/** What each offer costs in each case, and how much too much at worst. */
const costs = (body: string) => {
  const { video, codes } = film(`## choose: Offers\n${body}\n`, "Something is said here.");
  const [{ items, choice }] = video.scenes;
  return { totals: items.map(({ totals }) => totals), worst: items.map(({ worst }) => worst), winners: choice!.winners.map(({ label }) => label), word: choice!.word, says: items.map(({ worst }) => choice!.say(worst!)), codes };
};

describe("what an offer costs", () => {
  it("is worked out from its price and the number in the name of the case", () => {
    const { totals, worst, winners, word, says } = costs(CINEMA.split("\n").slice(1).join("\n"));
    assert.deepEqual(totals, [[12, 60], [18, 42], [36, 36]]);
    assert.deepEqual([worst, winners, word, says], [[24, 6, 24], ["Club"], "cheapest", ["$24", "$6", "$24"]]);
  });
  it("can be written in many ways", () => {
    const plan = (price: string) => costs(`cases: One, 1 GB | Ten, 10 GB\n- A | ${price}\n- B | €20`).totals[0];
    for (const price of ["€5 + €2 each", "€5 + €2 per GB", "€5 + €2 a GB", "5 € + 2 € each", "€5 + €2 / GB"]) assert.deepEqual(plan(price), [7, 25], price);
    assert.deepEqual([plan("€3 per GB"), plan("€12"), plan("€7 | €25"), plan("€10 + €2")], [[3, 30], [12, 12], [7, 25], [12, 12]]);
    const listed = costs("cases: Clear | Jam\nunit: min\n- Taxi: 25, 70\n- Train: 45, 45");
    assert.deepEqual([listed.totals, listed.worst, listed.word], [[[25, 70], [45, 45]], [25, 20], "fastest"]);
  });
  it("may also be what it brings: then the most is the best", () => {
    const { worst, winners, word } = costs("cases: Dry summer | Wet summer\nbest: high\nunit: tons\n- Corn | 20 | 90\n- Wheat | 50 | 60\n- Rice | 5 | 100\n- Potatoes | 45 | 75");
    assert.deepEqual([worst, winners, word], [[30, 40, 45, 25], ["Potatoes"], "best"]);
  });
  it("is exact, and a tie stays a tie", () => {
    const { totals, worst, winners } = costs("cases: Few, 1 | Many, 3\nunit: €\n- A | 0.1 + 0.2 each\n- B | 0.3 | 0.7\n- C | 0.5 | 0.5");
    assert.deepEqual([totals, worst, winners], [[[0.3, 0.7], [0.3, 0.7], [0.5, 0.5]], [0.2, 0.2, 0.2], ["A", "B", "C"]]);
  });
});

describe("a choice that cannot be shown", () => {
  const wrong = (body: string) => errors(`## choose: Offers\n${body}\n\nSomething is said here.\n`).join("\n");
  it("says what is missing", () => {
    assert.match(wrong("- A | 3\n- B | 4"), /nothing says what may happen.*cases: Rain, 2 films \| Sun, 10 films/);
    assert.match(wrong("cases: Rain\n- A | 3\n- B | 4"), /with one case, the best is simply the best/);
    assert.match(wrong("cases: Rain | Sun\n- A | 3 | 4"), /only one offer/);
    assert.match(wrong("cases: Rain | Sun\n- A\n- B | 3 | 4"), /"A" has no price/);
    assert.match(wrong("cases: Rain | Sun, 10 films\n- A | 3 each\n- B | 4"), /"Rain" does not say how many it is/);
    assert.match(wrong("cases: Rain | Sun\n- A | cheap | 4\n- B | 4"), /"cheap" is no number/);
    assert.match(wrong("cases: Rain | Sun | Snow\n- A | 3 | 4\n- B | 4"), /neither a total for each of the 3 cases nor a price/);
    assert.match(wrong("cases: Rain | Sun\n- A | 3 kg | 4 kg\n- B | 4 min"), /kg.*min|min.*kg/);
  });
  it("is doubted where one is the best in every case", () => {
    const { problems } = film("## choose: Offers\ncases: Rain | Sun\n- A | 3 | 4\n- B | 5 | 6\n");
    assert.match(problems.find(({ code }) => code === "choose")!.message, /"A" is the best in every case, so there is nothing to choose/);
  });
});

describe("the voice and the choice", () => {
  const times = (narration: string, source = CINEMA) => {
    const { video, plan, codes, problems } = film(source, narration);
    const [scene] = video.scenes;
    const word = (t: number) => plan.words.filter(({ s, w }) => w && s <= t + 0.2).at(-1)?.w;
    return { scene, plan, choice: scene.choice!, codes, problems, word, views: scene.choice!.views.map(({ t, at }) => `${at} ${word(t)}`) };
  };
  it("each case is shown when it is said, and the worst of them behind the question", () => {
    const { choice, views, word, codes, scene } = times(SAID);
    assert.deepEqual(views, ["0 Rain,", "1 Sun,", "2 The"]);
    assert.ok(choice.picked >= choice.views[2].t + 1 && word(choice.picked)! !== "The");
    assert.deepEqual(scene.items.map(({ cue }) => word(cue)), ["Singles,", "club", "pass?"]);
    assert.deepEqual(codes, []);
  });
  it("without a question, the worst comes with the sentence that is about it", () => {
    assert.deepEqual(times("Singles, club, pass. In the rain, singles win. In the sun, the pass wins. Guess wrong, and you lose twenty-four dollars. With the club, six.").views, ["0 rain,", "1 sun,", "2 Guess"]);
  });
  it("{Rain}, {Sun} and {worst} say it where no word does", () => {
    const { views, codes } = times("Singles, club, pass. {Rain} Two films, and singles win. {Sun} Ten films, and the pass wins. {worst} Now look at the club. It costs six dollars too much.");
    assert.deepEqual([views, codes], [["0 Two", "1 Ten", "2 Now"], []]);
  });
  it("what is left unsaid is reported", () => {
    const { problems } = times("Singles, club, pass. In the rain, singles win. With the club, you never lose much.");
    assert.match(problems.map(({ message, fix }) => `${message} ${fix}`).join("\n"), /the voice does not say "Sun".*\{Sun\}/);
  });
  it("shows the worst case behind the question, and the winner at {answer}", () => {
    const { choice, plan, codes } = times("Singles, club, pass. In the rain, singles win. In the sun, the pass wins. Which one limits what you can lose? {pause 1} Look at the worst. {answer} That one there.");
    const [asked, there] = ["lose?", "That"].map((text) => plan.words.find(({ w }) => w === text)!);
    assert.ok(choice.views[2].t > asked.e && Math.abs(choice.picked - there.s) < 0.6, `${choice.views[2].t} ${choice.picked} ${there.s}`);
    assert.deepEqual(codes, []);
  });
  it("has to work out the same as the picture", () => {
    const sums = (narration: string, source?: string) => times(narration, source).problems.filter(({ code }) => code === "sum").map(({ message }) => message).join("\n");
    assert.equal(sums(SAID), "");
    assert.match(sums(SAID.replace("singles win", "the club wins")), /in the case "Rain", Singles is the cheapest/);
    assert.match(sums(SAID.replace("six dollars", "eight dollars")), /"eight \(Club\)", but at worst it is \$6 more than the cheapest one/);
    assert.match(sums(SAID.replace("six dollars", "two dollars")), /"two \(Club\)"/, "two films are no two dollars");
    for (const right of ["The club does. At worst, you see ten films and pay six dollars too much.", "The club does. The others may cost you twenty-four.", "The club does. It never costs more than forty-two dollars.", "The club does, with one card for two people."]) assert.equal(sums(SAID.replace(/The club does.*/, right)), "", right);
    assert.equal(sums("Singles, club, pass. In the rain, the pass is not the cheapest. In the sun, singles cost the most. Which one limits what you can lose? The club."), "");
  });
  it("knows the number in a name from an amount, and a part from a whole", () => {
    const squeeze = "## choose: How hard should a server squeeze?\ncases: 🔁 New every time | 🗃️ Same for weeks\nunit: s\n- gzip | 2.75 | 2.71\n- Brotli 5 | 2.41 | 2.36\n- Brotli 11 | 5.15 | 2.07\n";
    const sums = (end: string) => times(`gzip, Brotli 5 and Brotli 11. New every time? Brotli 5 wins. Same for weeks? Brotli 11 wins. Which one limits what you can lose? ${end}`, squeeze).problems.filter(({ code }) => code === "sum").map(({ message }) => message).join("\n");
    for (const right of ["Brotli 5. It is never more than three tenths of a second behind.", "Brotli 5. It is never more than 0.3 seconds behind.", "Brotli 5, of three offers."]) assert.equal(sums(right), "", right);
    assert.match(sums("Brotli 5. It is never more than five tenths of a second behind."), /at worst it is 0.29 s more/);
    assert.match(sums("Brotli 5. It is never more than five seconds behind."), /at worst it is 0.29 s more/);
  });
  it("can be heard", () => {
    const heard = effectsOf(film(`---\nsounds: on\n---\n${CINEMA}`).video).map(({ name }) => name);
    assert.deepEqual([heard.filter((name) => name === "slide").length, heard.filter((name) => name === "right").length], [3, 1], "three views, one winner");
  });
  it("lets the page compare the cases", () => {
    const { dial } = times(SAID).scene;
    assert.deepEqual(dial!.stops.map(({ says }) => says), ["Rain, 2 films", "Sun, 10 films", "Worst case"]);
    assert.ok(dial!.stops.every(({ t }, i, all) => !i || t > all[i - 1].t));
  });
});

describe("the picture of a choice", drawing, () => {
  for (const size of ["1080p", "vertical", "square"]) it(`${size}: every ticket stands as far from the best one as it costs more`, async () => {
    const { scenes: [{ choice, end }], where, all, codes } = await staged(CINEMA, size);
    const times = [...choice!.views.slice(1).map(({ t }) => t - 0.3), end - 0.4];
    const x = (name: string, t: number) => where(name, t)!.x;
    const [rain, sun, worst] = times;
    const [zero, far] = [x("Singles", rain), x("Pass", rain)];
    assert.ok(zero < far);
    // one scale for all of it: 6 of 24 dollars are a quarter of the way
    for (const t of times) assert.ok(Math.abs(x("Club", t) - (zero + (far - zero) / 4)) < 4, `${x("Club", t)} ${zero} ${far}`);
    assert.ok(Math.abs(x("Pass", sun) - zero) < 4 && Math.abs(x("Singles", sun) - far) < 4, "in the other case, they change places");
    for (const name of ["Singles", "Pass"]) assert.ok(Math.abs(x(name, worst) - far) < 4, name);
    assert.ok(Math.abs(where("Singles", worst)!.y - where("Pass", worst)!.y) > 80, "two at the same place are stacked");
    assert.deepEqual(["$12", "$18", "$36"].map((text) => all(text, rain).length > 0), [true, true, true]);
    assert.equal(all("either way", worst).length, 1);
    assert.deepEqual(codes, []);
  });
  it("four offers and three cases do not cover each other, and the best one stands on the line", async () => {
    for (const size of ["1080p", "vertical", "square"]) {
      const { scenes: [{ choice, items, end }], where } = await staged("## choose: Four\ncases: 🟢 Clear | 🚧 Jam | ❄️ Snow\nunit: min\n- 🚕 Taxi | 25 | 70 | 80\n- 🚆 Train | 45 | 45 | 60\n- 🚌 Bus | 40 | 85 | 95\n- 🚲 Bike | 50 | 50 | 120\n", size);
      for (const t of [...choice!.views.slice(1).map(({ t }) => t - 0.3), end - 0.4]) {
        const boxes = items.map(({ label }) => where(label, t)!);
        for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) >= 150 || Math.abs(a.y - b.y) >= 100, `${size} ${t}`);
        const low = Math.max(...boxes.map(({ y }) => y));
        const best = boxes.toSorted((a, b) => a.x - b.x)[0];
        assert.ok(low - best.y < 12, `${size} ${t}: ${best.text}`);
      }
    }
  });
});
