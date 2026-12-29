// What a page has besides its films: sections to read and to listen to, its terms, and its versions.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import { Browser, findBrowser, sleep } from "../narrated-video/scripts/lib/browser.ts";
import { historyIn } from "../narrated-video/scripts/lib/parts.ts";
import { Problems } from "../narrated-video/scripts/lib/problems.ts";
import { parse } from "../narrated-video/scripts/lib/script.ts";
import { heard, lintAsides, spoken, wordsOf } from "../narrated-video/scripts/lib/sections.ts";
import { commands, drawing, errors, humming, ready, temporary } from "./tools.ts";

const FILM = "## title: Fewer calls\n\nTickets fell from 1204 to 998.\n\n## list: Two reasons\n- A shorter form\n- Faster answers\n\nThere is a shorter form. And there are faster answers.\n";
const ABOVE = "## page: In short\nWe counted **every** ticket, for [a year](https://example.com/year).[^r]\n\n";
const BELOW = "\n## page: What we did\nFirst we asked. Then we `counted`.\n\n### In detail\n- One form less\n- Two people more\n\n| Month | Tickets |\n|---|---|\n| June | 1204 |\n\n```ts\n## no heading\nconst a = 1;\n```\n\n## terms\n- Ticket | a question that somebody has sent us\n- SLA (service level agreement) | how soon we promise to answer\n\n## versions\n- 2 | Counts July, too\n- 1 | The first one\n\n[^r]: The support team\n";
const read = (source: string) => {
  const problems = new Problems();
  return { video: parse(join(temporary(), "calls.md"), source, problems), problems: problems.list };
};

describe("a section for the page", () => {
  it("is no scene, and leaves the film as it is", () => {
    const [with_, without] = [read(`${ABOVE}${FILM}${BELOW}`), read(FILM)];
    assert.deepEqual(with_.problems, []);
    assert.deepEqual(with_.video.scenes.map(({ kind, title, prose, items }) => [kind, title, prose, items.length]), without.video.scenes.map(({ kind, title, prose, items }) => [kind, title, prose, items.length]));
    assert.deepEqual(with_.video.aside.sections.map(({ title, above }) => [title, above]), [["In short", true], ["What we did", false]]);
  });
  it("ends where the next scene or section begins, but not in a listing", () => {
    const { video } = read(`${FILM}${BELOW}`);
    const [section] = video.aside.sections;
    assert.deepEqual(section.blocks.map(({ kind }) => kind), ["p", "h3", "ul", "table", "code"]);
    const { video: more } = read(`${ABOVE}### Smaller\nMore.\n\n${FILM}`);
    assert.deepEqual([more.scenes.length, more.aside.sections.length], [2, 1]);
  });
  it("has another name, too", () => {
    assert.equal(read(`${FILM}\n## section: More\nIt is so.\n`).video.aside.sections[0].title, "More");
    assert.match(errors(`${FILM}\n## What we did\nIt is so.\n`).join(), /## page: What we did/, "a heading without a kind may be meant for the page");
  });
  it("is read aloud without what only eyes can use", () => {
    const { video } = read(`${FILM}${BELOW}`);
    assert.deepEqual(spoken(heard(video.aside.sections[0])), ["What we did.", "First we asked. Then we counted.", "In detail.", "One form less. Two people more."]);
  });
  it("may say how a word sounds, and names its sources without saying them", () => {
    const { video } = read(`${FILM}\n## page: Names\nAsk [Nguyen](=win) about it.[^r] {Not a mark}\n\n[^r]: The support team\n`);
    assert.deepEqual(spoken(heard(video.aside.sections[0])), ["Names.", "Ask [Nguyen](=win) about it. Not a mark."]);
    assert.match(errors(`${FILM}\n## page: Names\nIt is so.[^nowhere]\n`).join(), /\[\^nowhere\] is explained nowhere/);
  });
  it("leaves a mark alone that is only quoted", () => {
    const { video, problems } = read(FILM + "\n## page: How to\nWrite `[^report]` behind it.[^r] A guess has `[^?]`.\n\n| Mark | For |\n|---|---|\n| `[^report]` | a fact |\n\n[^r]: The support team\n");
    assert.deepEqual(problems.filter(({ code }) => /^(?:source|hedge)$/.test(code)).map(({ message }) => message), []);
    const { scene, blocks } = video.aside.sections[0];
    assert.deepEqual([scene.cites.map(({ id }) => id), scene.prose[0], wordsOf((blocks[0] as { text: string }).text).slice(0, 4)], [["r"], "Write [^report] behind it. A guess has [^?].", ["Write", "[^report]", "behind", "it."]]);
  });
});

describe("the terms of a page", () => {
  it("have a name, a longer one if there is one, and an explanation", () => {
    const { video } = read(`${FILM}${BELOW}`);
    assert.deepEqual(video.aside.terms.map(({ name, long, about }) => [name, long, about]), [["Ticket", "", "a question that somebody has sent us"], ["SLA", "service level agreement", "how soon we promise to answer"]]);
    assert.deepEqual(read(`${FILM}\n## glossary\n- **Ticket**: a question\n- Form = what people fill in\n`).video.aside.terms.map(({ name, about }) => [name, about]), [["Ticket", "a question"], ["Form", "what people fill in"]]);
    assert.match(errors(`${FILM}\n## terms\n- Ticket\n`).join(), /item: .*Ticket.* Fix: .*- Ticket \| /);
  });
  it("are asked for where a page has none, and only those that somebody needs", () => {
    const told = (source: string) => lintAsides([read(source).video]).map(({ code, message, fix }) => `${code} ${message} Fix: ${fix}`);
    assert.match(told(`${FILM}\nThe SLA is kept. The API helps.\n`).join(), /^terms the page does not explain its terms, such as SLA, API Fix: ## terms, then a line for each: - SLA \| /);
    assert.match(told(`${FILM}\n## terms\n- Ticket | a question\n- Resolver | it finds names\n`).join(), /terms nobody says "Resolver"/);
    assert.match(told(`${FILM}\nThe SLA is kept.\n\n## terms\n- Ticket | a question\n`).join(), /terms SLA is said, and not explained/);
    assert.deepEqual(told(`${FILM}\nThe SLA is kept.\n\n## terms\n- Tickets | questions\n- SLA (service level agreement) | a promise\n`), []);
  });
});

describe("the version of a page", () => {
  it("is the highest number, whatever the order", () => {
    const list = (text: string) => read(`${FILM}\n## versions\n${text}\n`).video.aside.versions.map(({ n, about, date }) => [n, about, date]);
    assert.deepEqual(list("- 1 | First\n- 3 | Shorter\n- 2 | Longer"), [[3, "Shorter", ""], [2, "Longer", ""], [1, "First", ""]]);
    assert.deepEqual(list("- Version 2 (12 May 2026): Longer\n- v1: First"), [[2, "Longer", "12 May 2026"], [1, "First", ""]]);
    assert.match(errors(`${FILM}\n## versions\n- 2 | A\n- 2 | B\n`).join(), /versions: 2 is there twice/);
    assert.match(errors(`${FILM}\n## versions\n- Shorter\n`).join(), /item: .* Fix: .*- 2 \| /);
  });
});

describe("a page with sections", drawing, () => {
  const { folder, nv, put } = commands({});
  const voice = humming(folder);
  const said = () => readFileSync(join(voice, "scripts/said.txt"), "utf8").trim().split("\n").map((line) => line.replace(/^\S+: /, ""));
  const script = (above = ABOVE, below = BELOW, top = "") => `---\ntitle: Fewer calls\nvoice: af_heart\nsize: 640x360\nfps: 10\n${top}---\n${above}${FILM}${below}`;
  /** The page that was made last. What it was like before is part of it, so each test about that has its own. */
  let last = "calls-page";
  const html = () => readFileSync(join(folder, last, "index.html"), "utf8");
  const text = (from: string) => from.replace(/<script.*?<\/script>/gs, "").replace(/<[^>]+>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/\s+/g, " ").trim();
  const section = (id: string) => new RegExp(`<section class="nv-part" id="${id}".*?</section>`, "s").exec(html())![0];
  const page = (source: string, to = "calls-page") => {
    put("calls.md", source);
    last = to;
    const { status, out } = nv("page", "calls.md", "--out", to);
    assert.equal(status, 0, out);
    return out;
  };
  before(() => {
    process.env.NV_TTS = voice;
    put("calls.md", script());
    const { status, out } = nv("build", "calls.md");
    assert.equal(status, 0, out);
  });
  after(() => void delete process.env.NV_TTS);

  it("has them above and below the film, in this order", () => {
    page(script());
    const places = ['id="in-short"', "<video", 'id="what-we-did"', 'id="terms"', 'id="sources"'].map((mark) => html().indexOf(mark));
    assert.ok(places.every((at, i) => at > (places[i - 1] ?? 0)), places.join());
    assert.equal(html().match(/<h1>/g)!.length, 1);
    assert.ok(html().indexOf("<h1>") < places[0], "the title comes first");
    assert.match(section("in-short"), /<strong>every<\/strong> <a class="nv-term" href="#term-ticket" title="a question that somebody has sent us">ticket<\/a>, for <a href="https:\/\/example\.com\/year">a year<\/a>\.<sup class="nv-src"><a href="#source-1"/);
    assert.match(section("what-we-did"), /<table>.*<th>Month<\/th>.*<td class="nv-num">1204<\/td>/s);
    assert.match(section("what-we-did"), /<code>## no heading\nconst a = 1;<\/code>/);
  });
  /** Every part has its own stretch of the recording, and a moment in it for each of its words. */
  const heardWhole = () => {
    let end = 0;
    for (const id of ["in-short", "what-we-did", "terms", "sources"]) {
      const part = section(id);
      assert.match(part, /<button type="button" class="nv-listen">Listen to this section/);
      for (const control of ["nv-play", "nv-seek", "nv-time", 'data-speed="1.75"']) assert.ok(part.includes(control), `${id}: ${control}`);
      const [, from, to] = /data-from="([\d.]+)" data-to="([\d.]+)"/.exec(part)!.map(Number);
      assert.ok(from >= end && to > from + 0.5, `${id} ${from} ${to}`);
      end = to;
      const starts = JSON.parse(/<script type="application\/json">(.*?)<\/script>/s.exec(part)![1]) as number[];
      const words = [...part.matchAll(/<(\w+)[^>]* data-read>(.*?)<\/\1>/gs)].flatMap(([, , inside]) => text(inside.replace(/<sup.*?<\/sup>/gs, "").replace(/<\/?(?:a|strong|em|code|span)\b[^>]*>/g, "")).split(" "));
      assert.equal(starts.length, words.length, `${id}: ${words.join(" ")}`);
      assert.ok(starts.every((t, i) => t >= (starts[i - 1] ?? from) && t < to), `${id}: ${starts}`);
    }
  };
  it("can be listened to, section by section, with the controls of the film", () => {
    const out = page(script());
    assert.match(out, /listen\.mp3/);
    assert.ok(existsSync(join(folder, "calls-page/listen.mp3")));
    heardWhole();
  });
  it("can be listened to where a line has nothing to say", () => {
    page(script(ABOVE, BELOW.replace("First we asked.", "\u{1F389} \u{1F389}\n\nFirst we asked.").replace("- Two people more", "- \u2192\n- Two people more")));
    heardWhole();
  });
  it("speaks a paragraph once, and after an edit only that one again", () => {
    page(script());
    const before = said().length;
    page(script());
    assert.equal(said().length, before, "nothing is spoken again");
    page(script(ABOVE, BELOW.replace("Then we `counted`.", "Then we counted again.")));
    assert.deepEqual(said().slice(before), ["First we asked. Then we counted again."]);
  });
  it("has terms that lead to where they are said, and back", () => {
    page(script());
    const terms = section("terms");
    assert.match(terms, /<dt id="term-ticket" data-read>Ticket<\/dt>/);
    assert.match(terms, /<dt id="term-sla" data-read>SLA <span>service level agreement<\/span><\/dt>/);
    assert.match(terms, /<button type="button" class="nv-at" data-film="calls" data-t="0\.\d\d"/);
    assert.match(html(), /<ol class="nv-said".*?<a class="nv-term" href="#term-ticket" title="a question that somebody has sent us">Tickets<\/a>/s);
  });
  it("is silent when the film is", () => {
    put("calm.md", script().replace("voice: af_heart", "voice: none"));
    assert.equal(nv("build", "calm.md").status, 0);
    const { out } = nv("page", "calm.md");
    assert.ok(!out.includes("listen.mp3"), out);
    assert.doesNotMatch(readFileSync(join(folder, "calm-page/index.html"), "utf8"), /class="nv-listen"/);
  });
  it("tells which version this is, when it was made, and what has changed", () => {
    page(script(), "told");
    const banner = () => /<header class="nv-version".*?<\/header>/s.exec(html())![0];
    const today = new Intl.DateTimeFormat("en-GB", { dateStyle: "long" }).format(new Date());
    assert.equal(text(banner()), `Version 2 ${today} Counts July, too Earlier versions Version 1 The first one`);
    assert.ok(html().indexOf("nv-version") < html().indexOf("<h1>"), "before everything else");
    page(script(ABOVE, BELOW.replace(/## versions.*?\n\n/s, "")), "first");
    assert.equal(text(banner()), `Version 1 ${today}`, "a page without a list is the first");
    page(script(ABOVE, BELOW.replace("- 1 | The first one\n", "")), "first");
    assert.equal(text(banner()), `Version 2 ${today} Counts July, too`);
  });
  it("marks what is other than in the version before", () => {
    const again = BELOW.replace("Then we `counted`.", "Then we counted again.");
    page(script(ABOVE, BELOW.replace("- 2 | Counts July, too\n", "")), "marked");
    assert.doesNotMatch(html(), /class="nv-new"/);
    page(script(ABOVE, again), "marked");
    assert.match(section("what-we-did"), /<span class="nv-new" data-since="2">Changed in version 2<\/span>/);
    assert.doesNotMatch(section("in-short"), /nv-new/);
    // looking at it once more does not make it old
    page(script(ABOVE, again), "marked");
    assert.match(section("what-we-did"), /nv-new/);
    // and in the next version it waits for those who have missed one
    page(script(ABOVE.replace("every", "each"), again.replace("- 2 |", "- 3 | Says each\n- 2 |")), "marked");
    assert.match(section("what-we-did"), /<span class="nv-new" data-since="2" hidden>Changed in version 2<\/span>/);
    assert.match(section("in-short"), /<span class="nv-new" data-since="3">Changed in version 3<\/span>/);
  });
  it("asks for a new number when a page that is published has changed, and tells the artifact its version", () => {
    const top = "artifact: https://claude.ai/artifacts/11111111-2222-3333-4444-555555555555\n";
    const each = ABOVE.replace("every", "each");
    assert.doesNotMatch(page(script(ABOVE, BELOW, top), "asked"), /W version/);
    const out = page(script(each, BELOW, top), "asked");
    assert.match(out, /W version the page has changed \("In short"\) and is still version 2 Fix: if version 2 is published, add a line under ## versions: - 3 \| what has changed/);
    assert.match(out, /"label":"Version 2: Counts July, too"/);
    assert.match(page(script(each, BELOW, top), "asked"), /W version/, "it asks until somebody has answered");
    assert.doesNotMatch(page(script(each, BELOW.replace("- 2 |", "- 3 | Says each\n- 2 |"), top), "asked"), /W version/);
    assert.match(section("in-short"), /<span class="nv-new" data-since="3">Changed in version 3<\/span>/, "and then it says what has changed since version 2");
    assert.doesNotMatch(section("what-we-did"), /version 3/);
  });
  it("tells how to update the artifact that its script names, by whichever of its addresses", () => {
    const told = (address: string) => page(script(ABOVE, BELOW, `artifact: ${address}\n`), "known").split("\n").at(-2)!;
    const long = "11111111-2222-3333-4444-555555555555";
    assert.ok(told(`https://claude.ai/artifacts/${long}`).startsWith(`update the artifact (base_version from get_artifact) with publish_files {"slug":"${long}","base_version":"...","label":`));
    // the slug does not stand in the short one, but the server knows it
    const short = "https://claude.ai/artifact/Ab3dEf6hJk8mNp1rStUvWx";
    assert.ok(told(short).startsWith(`update the artifact (slug and base_version from get_artifact {"slug":"${short}"}) with publish_files {"slug":"...","base_version":"...","label":`), told(short));
    assert.match(page(script(ABOVE.replace("every", "each"), BELOW, `artifact: ${short}\n`), "known"), /W version the page has changed/);
  });
  it("keeps what it was given until it is given something else, for whoever only changes its film", () => {
    const head = () => [/<title>(.*?)<\/title>/.exec(html())![1], text(/<h1>.*?<\/h1>(?:\s*<p[^>]*>.*?<\/p>)?/s.exec(html())?.[0] ?? "")];
    last = "given";
    const make = (...more: string[]) => {
      const { status, out } = nv("page", "calls.md", ...more, "--out", "given");
      assert.equal(status, 0, out);
      return out;
    };
    assert.doesNotMatch(make("--title", "For the desk", "--note", "Every Monday", "--scripts"), /as before/);
    const made = head();
    assert.match(made.join(), /^For the desk,For the desk.*Every Monday/);
    assert.match(make(), /^as before: --title "For the desk" --note "Every Monday" --scripts$/m);
    assert.deepEqual(head(), made);
    assert.match(html(), /class="nv-script"/);
    assert.match(make("--note", "", "--no-scripts"), /^as before: --title "For the desk"$/m);
    assert.doesNotMatch(html(), /Every Monday|class="nv-script"/);
    make("--title", "");
    assert.equal(head()[0], "Fewer calls");
  });
  it("keeps its memory, whatever a scene is called", () => {
    put("odd.md", "---\ntitle: Tags\nvoice: none\nsize: 640x360\nfps: 10\n---\n## title: The </script> tag\n\nIt ends a script.\n");
    for (const step of ["build", "page"]) assert.equal(nv(step, "odd.md").status, 0);
    const made = readFileSync(join(folder, "odd-page/index.html"), "utf8");
    assert.deepEqual(Object.keys(historyIn(made)?.now ?? {}), ["odd: The </script> tag"]);
  });
  it("counts from what was published, not from the drafts before it", () => {
    const top = "artifact: https://claude.ai/artifacts/11111111-2222-3333-4444-555555555555\n";
    page(script(), "drafts");
    page(script(ABOVE.replace("every", "each")), "drafts");
    assert.doesNotMatch(page(script(ABOVE.replace("every", "each"), BELOW, top), "drafts"), /W version/);
    assert.match(page(script(ABOVE, BELOW, top), "drafts"), /W version/);
  });
  it("starts anew when a version is taken back", () => {
    page(script(ABOVE, BELOW), "back");
    page(script(ABOVE.replace("every", "each"), BELOW.replace("- 2 |", "- 3 | Says each\n- 2 |")), "back");
    assert.match(section("in-short"), /Changed in version 3/);
    page(script(), "back");
    assert.doesNotMatch(html(), /(?:Changed|New) in version 3/);
  });
  it("counts together what several films have changed", () => {
    put("more.md", script("", "\n## versions\n- 2 | Slower\n").replace("title: Fewer calls", "title: More calls"));
    put("calls.md", script());
    assert.equal(nv("build", "more.md").status, 0);
    last = "both";
    const { status, out } = nv("page", "calls.md", "more.md", "--title", "Both", "--out", "both");
    assert.equal(status, 0, out);
    assert.match(text(/<header class="nv-version".*?<\/header>/s.exec(html())![0]), /^Version 3 .*More calls: Slower Earlier versions Version 2 .*Fewer calls: Counts July, too$/);
  });

  describe("in a browser", ready && findBrowser() ? {} : { skip: "needs a browser, and nv setup" }, () => {
    let browser: Browser;
    let tab: Awaited<ReturnType<Browser["tab"]>>;
    before(async () => {
      page(script());
      browser = await Browser.start(["--mute-audio", "--autoplay-policy=no-user-gesture-required", "--allow-file-access-from-files"]);
      tab = await browser.tab({ width: 1000, height: 800, scale: 1 });
      await tab.goto(pathToFileURL(join(folder, "calls-page/index.html")).href);
      await tab.settle();
    });
    after(() => browser?.close());
    const state = () => tab.run<{ playing: boolean; film: boolean; t: number; word: string; speed: number; bar: boolean; time: string }>(`(() => {
      const part = document.querySelector("#what-we-did"), voice = document.querySelector("audio");
      const [range] = [...(CSS.highlights.get("nv-word") ?? [])];
      return { playing: !voice.paused, film: !document.querySelector("video").paused, t: voice.currentTime - Number(part.dataset.from), word: range?.toString() ?? "", speed: voice.playbackRate, bar: part.querySelector(".nv-bar").checkVisibility(), time: part.querySelector(".nv-time").textContent };
    })()`);
    /** What the page is like once it is so. A busy computer takes longer to begin. */
    const until = async (so: (now: Awaited<ReturnType<typeof state>>) => boolean) => {
      for (let tries = 0; ; tries++) {
        const now = await state();
        if (so(now) || tries === 200) return now;
        await sleep(50);
      }
    };
    it("plays a section, lights up its words, and lets the film wait", async () => {
      assert.equal((await state()).bar, false, "the controls come with the voice");
      await tab.run('document.querySelector("video").play()', true);
      await tab.run('document.querySelector("#what-we-did .nv-listen").click()', true);
      const now = await until(({ playing, t }) => playing && t > 0.2);
      assert.ok(now.playing && !now.film && now.bar && now.t > 0.2 && now.t < 3, JSON.stringify(now));
      assert.match(now.word, /^(?:What|we|did|First)$/, JSON.stringify(now));
      await tab.run('document.querySelector("#what-we-did [data-speed=\'2\']").click()', true);
      assert.equal((await state()).speed, 2);
      assert.equal(await tab.run('document.querySelector("video").playbackRate'), 2, "one speed for all");
      await tab.run('document.querySelector("video").play()', true);
      assert.equal((await until(({ playing }) => !playing)).playing, false, "one voice at a time");
    });
    it("stops at its end, and goes to any place in it", async () => {
      await tab.run(`(() => { const seek = document.querySelector("#what-we-did .nv-seek"); seek.value = Number(seek.max) - 0.6; seek.dispatchEvent(new Event("input")); document.querySelector("#what-we-did .nv-play").click(); })()`, true);
      const now = await until(({ playing }) => !playing);
      const length = await tab.run<number>('Number(document.querySelector("#what-we-did .nv-seek").max)');
      assert.ok(!now.playing && now.t <= length + 0.3, `${JSON.stringify(now)} ${length}`);
      await tab.run('document.querySelector("#what-we-did .nv-play").click()', true);
      assert.ok((await until(({ playing, t }) => playing && t < 2)).t < 2, "and then from its beginning");
    });
    it("works in a page of one's own, with what the guide says to copy", async () => {
      const whole = readFileSync(join(folder, "calls-page/index.html"), "utf8");
      const cut = (found: RegExp) => found.exec(whole)![0];
      const mine = ["<!DOCTYPE html><title>Our report</title><h1>Our report</h1><p>In June, everything was other.</p>", [...whole.matchAll(/<style>.*?<\/style>/gs)][1][0], cut(/<section class="nv".*?<\/section>/s), cut(/<audio class="nv-voice".*?<\/audio>/s), cut(/<section class="nv-part" id="what-we-did".*?<\/section>/s), [...whole.matchAll(/<script>.*?<\/script>/gs)].at(-1)![0]];
      put("calls-page/report.html", mine.join("\n"));
      await tab.goto(pathToFileURL(join(folder, "calls-page/report.html")).href);
      await tab.settle();
      await tab.run('document.querySelector("#what-we-did .nv-listen").click()', true);
      assert.ok((await until(({ playing, t }) => playing && t > 0.2)).playing);
      await tab.run('document.querySelector(".nv .nv-play").click()', true);
      const now = await until(({ playing, film }) => film && !playing);
      assert.ok(now.film && !now.playing, JSON.stringify(now));
    });
    it("tells somebody who was here before what is new, and that a film is another one", async () => {
      const at = async (source: string) => {
        put("again.md", source);
        for (const step of ["build", "page"]) assert.equal(nv(step, "again.md").status, 0);
        await tab.goto(pathToFileURL(join(folder, "again-page/index.html")).href);
        await tab.settle();
        return tab.run<{ fresh: string; labels: string[]; watched: string }>(`(() => ({
          fresh: (/\\d+/.exec(getComputedStyle(document.querySelector(".nv-version"), "::before").content) ?? [""])[0],
          labels: [...document.querySelectorAll(".nv-new")].filter((label) => label.checkVisibility()).map((label) => label.textContent + ": " + label.parentElement.querySelector("h1, h2, h3").textContent),
          watched: document.querySelector(".nv-watched").getAttribute("aria-pressed") + " " + document.querySelector(".nv-watched").classList.contains("nv-another"),
        }))()`);
      };
      const first = BELOW.replace("- 2 | Counts July, too\n", "");
      assert.deepEqual(await at(script(ABOVE, first)), { fresh: "", labels: [], watched: "false false" });
      await tab.run('document.querySelector(".nv-watched").click()', true);
      // the text of a section alone leaves the film watched
      assert.deepEqual(await at(script(ABOVE.replace("every", "each"), first.replace("- 1 |", "- 2 | Says each\n- 1 |"))), { fresh: "1", labels: ["Changed in version 2: In short"], watched: "true false" });
      // whoever has missed a version sees the labels of both
      const both = script(ABOVE.replace("every", "each"), first.replace("- 1 |", "- 3 | Quicker answers\n- 2 | Says each\n- 1 |")).replace("there are faster answers", "there are quicker answers");
      assert.deepEqual(await at(both), { fresh: "1", labels: ["Changed in version 2: In short", "Changed in version 3: Two reasons"], watched: "false true" });
      await tab.run('dispatchEvent(new Event("pointerdown"))');
      assert.deepEqual(await at(both), { fresh: "", labels: ["Changed in version 3: Two reasons"], watched: "false true" });
    });
  });
});
