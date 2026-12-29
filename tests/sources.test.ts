// Where the facts of a film come from: marks that nobody hears, what is asked when they are missing, and the list on the page.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { lookUp } from "../narrated-video/scripts/lib/facts.ts";
import { ffmpegPath } from "../narrated-video/scripts/lib/ffmpeg.ts";
import { Log } from "../narrated-video/scripts/lib/log.ts";
import { writePage } from "../narrated-video/scripts/lib/page.ts";
import { piecesOf } from "../narrated-video/scripts/lib/pieces.ts";
import { drawing, errors, planned, temporary } from "./tools.ts";

const folder = temporary();
const file = join(folder, "film.md");
writeFileSync(join(folder, "report.txt"), "Support report, third quarter\n\nTickets fell from 1,204 to 998 a month, which is 17 percent less.\nThe new form went live on 3 July.\n");
/** A film of one scene, or of several. */
const film = (body: string, top = "") => planned(`---\nvoice: none\n${top}---\n${body.startsWith("## ") ? body : `## title: Fewer calls\n\n${body}`}\n`, file, true);
const told = (body: string, top = "") => film(body, top).problems.filter(({ code }) => /^(source|hedge)$/.test(code)).map(({ code, line, message }) => `${code}:${line} ${message}`);

describe("a fact and its source", () => {
  it("is marked where nobody hears it", () => {
    const [with_, without] = [film("Tickets fell by 17 percent.[^report] They fell again [^report], in May[^a][^report].\n\n[^report]: report.txt\n[^a]: Ana Meyer"), film("Tickets fell by 17 percent. They fell again, in May.")];
    assert.deepEqual(with_.video.scenes[0].prose, without.video.scenes[0].prose);
    assert.deepEqual(with_.plan.words, without.plan.words);
    // after how many letters and digits, whatever a voice takes for a word
    assert.deepEqual(with_.video.scenes[0].cites.map(({ id, after }) => [id, after]), [["report", 22], ["report", 35], ["a", 40], ["report", 40]]);
  });
  it("costs no picture that is there already", () => {
    const log = new Log(file);
    const keys = (body: string) => { const { video, plan } = film(body); return piecesOf(video, plan, log).map(({ file }) => file); };
    assert.deepEqual(keys("It fell by 17 percent.[^r] It probably helped.[^?]\n\n[^r]: report.txt"), keys("It fell by 17 percent. It probably helped."));
  });
  it("may stand on what the picture shows, and in a title", () => {
    const { video } = film("## stat: Fewer calls[^report] | in summer\n- 998 | tickets a month [^report]\n- 1,204 | before\n\nFewer calls in July.\n\n[^report]: report.txt");
    const [scene] = video.scenes;
    assert.deepEqual([scene.title, scene.sub, scene.items[0].detail || scene.items[0].label], ["Fewer calls", "in summer", "tickets a month"]);
    assert.deepEqual(scene.cites.map(({ id, after }) => [id, after]), [["report", -1]]);
  });
  it("does not disturb who speaks, or what comes after a sentence", () => {
    const { video } = planned("---\nvoices: Ana = af_bella, Ben = am_fenrir\n---\n## stat: Fewer calls\n- 998 | tickets\n\nAna: Only 998 now.[^r] Ben: That is 17 percent less.[^r]\nunit: a month\n\n[^r]: report.txt\n", file);
    assert.deepEqual([video.scenes[0].who, video.scenes[0].opts.unit ?? "said"], [["Ana", "Ben"], "said"]);
    assert.equal(video.scenes[0].cites.length, 2);
  });
  it("leaves alone what is code", () => {
    const { video } = film("## terminal: Find it\n```\n$ grep '[^abc]' log.txt\nfound\n```\n\nThis finds it.");
    assert.match(video.scenes[0].items[0].label, /\[\^abc\]/);
  });
  it("is an address, a file, or words, with a title and what it says there", () => {
    const { video } = film("It fell.[^a] It fell.[^b] It fell.[^c] It fell.[^d]\n\n[^a]: https://example.com/heat?x=1 | Heat pumps, Example Agency | \"up to 75% less\"\n[^b]: report.txt:3 | Support report\n[^c]: Ana Meyer, 12 May 2026\n[^d]: [The guide](https://example.com/guide)");
    assert.deepEqual(video.sources.map(({ id, kind, to, title, quote }) => [id, kind, to, title, quote]), [
      ["a", "web", "https://example.com/heat?x=1", "Heat pumps, Example Agency", "up to 75% less"],
      ["b", "file", "report.txt:3", "Support report", ""],
      ["c", "words", "Ana Meyer, 12 May 2026", "Ana Meyer, 12 May 2026", ""],
      ["d", "web", "https://example.com/guide", "The guide", ""],
    ]);
  });
  it("tells names with a dot in them apart", () => {
    writeFileSync(join(dirname(file), "our report.txt"), "17 percent");
    const kinds = (to: string) => film(`It fell.[^a]\n\n[^a]: ${to} | Title`).video.sources.map(({ kind, to }) => `${kind} ${to}`).join();
    assert.equal(kinds("Node.js"), "words Node.js");
    assert.equal(kinds("example.com/heat"), "web https://example.com/heat");
    assert.equal(kinds("www.example.com"), "web https://www.example.com");
    assert.equal(kinds("our report.txt"), "file our report.txt", "a name may have a space");
    assert.equal(kinds("report.txt"), "file report.txt");
    assert.equal(kinds("Report No. 12:30"), "words Report No. 12:30");
    const said = (to: string) => errors(`## title: One\n\nIt fell.[^a]\n\n[^a]: ${to}\n`, file).join();
    for (const to of ["lost.txt", "src/lost.js", "lost.js:12"]) assert.match(said(to), /source: \[\^a\]: no file .*lost/, to);
    for (const to of ["https://", "https://exa mple.com/page"]) assert.match(said(to), /source: \[\^a\]: .* is no web address Fix: /, to);
    assert.deepEqual(errors("## stat: One\nsource: https://\n- 3 | cats\n\nThere are three.\n"), []);
  });
  it("is an error when the source is nowhere, or named twice", () => {
    assert.match(errors("## title: One\n\nIt fell.[^nowhere]\n").join(), /source: \[\^nowhere\] is explained nowhere Fix: .*\[\^nowhere\]: https/);
    assert.match(errors("## title: One\n\nIt fell.[^a]\n\n[^a]: lost.txt\n", file).join(), /source: \[\^a\]: .*lost\.txt/);
    assert.match(errors("## title: One\n\nIt fell.[^a]\n\n[^a]: One\n[^a]: Two\n").join(), /source: \[\^a\] is there twice/);
  });
  it("may cover a whole scene, and is then named in the picture", () => {
    const { video } = film("## stat: Fewer calls\nsource: report\n- 998 | tickets a month\n\nIt is 998 now.\n\n[^report]: report.txt | Support report, July");
    assert.equal(video.scenes[0].opts.source, "Support report, July");
    assert.deepEqual(video.scenes[0].cites.map(({ id }) => id), ["report"]);
    const both = film("## stat: Fewer calls\nsource: report, desk\n- 998 | tickets a month\n\nIt is 998 now.\n\n[^report]: report.txt | Support report, July\n[^desk]: The help desk, 12 May");
    assert.equal(both.video.scenes[0].opts.source, "Support report, July; The help desk, 12 May", "a title may have a comma of its own");
    const plain = film("## stat: Fewer calls\nsource: The support team\n- 998 | tickets a month\n\nIt is 998 now.");
    assert.equal(plain.video.scenes[0].opts.source, "The support team");
    assert.deepEqual(plain.video.sources.map(({ title, kind }) => [title, kind]), [["The support team", "words"]]);
    assert.deepEqual(errors("## list: One\nsource: The support team\n- One\n\nThis is one.\n"), [], "in every kind of scene");
  });
});

describe("what the checks ask about facts", () => {
  it("asks once where all of them are from", () => {
    const [only, ...more] = told("Tickets fell by 17 percent. Is that much? It is the largest drop since 2019. Here is why.");
    assert.equal(more.length, 0);
    assert.match(only, /^source:4 2 facts have no source: "Tickets fell by 17 percent", "It is the largest drop since 2019"/);
  });
  it("is content with one source for all, or with facts:", () => {
    assert.deepEqual(told("Tickets fell by 17 percent. It is the largest drop since 2019.\n\n[^r]: report.txt"), []);
    assert.deepEqual(told("Tickets fell by 17 percent.", "facts: report.txt\n"), []);
  });
  it("wants to know which one, when there are several", () => {
    const [only] = told("Tickets fell by 17 percent.[^r] It is the largest drop since 2019. Ana said so in 2021.[^a]\n\n[^r]: report.txt\n[^a]: Ana Meyer");
    assert.match(only, /^source:4 1 fact has no source: "It is the largest drop since 2019"/);
    assert.deepEqual(told("## title: One\nsource: r\n\nTickets fell by 17 percent. It is the largest drop since 2019.\n\n## title: Two\n\nAna said so in 2021.[^a]\n\n[^r]: report.txt\n[^a]: Ana Meyer"), []);
  });
  it("does not ask again about a number that has its source", () => {
    const [cited, own] = ["Tickets fell from 1,204 to 998.[^r] Ana saw it in 2021.[^a]", "\n\n[^r]: report.txt\n[^a]: Ana Meyer"];
    assert.deepEqual(told(`## title: One\n\n${cited}\n\n## title: Two\n\nSo it is 998 now, and no more 1,204.${own}`), []);
    assert.equal(told(`## title: One\n\n${cited}\n\n## title: Two\n\nSo it is 700 now, and no more 1,204.${own}`).length, 1);
    assert.deepEqual(told(`${cited} Nine hundred.${own}`), [], "a few words belong to the sentence before");
  });
  it("names a source that nothing is from", () => {
    assert.match(told("Tickets fell by 17 percent.[^r]\n\n[^r]: report.txt\n[^a]: Ana Meyer").join(), /source:9 nothing is from \[\^a\]/);
  });
  it("asks nothing where nothing is claimed", () => {
    for (const text of ["Do you know why it fell by 17 percent?", "Imagine 100 people in a room. Fifty of them leave.", "Two of them stay. Here is the first one.", "Open the menu, and click Save.", "It probably fell by 17 percent."]) assert.deepEqual(told(text), [], text);
    assert.deepEqual(told("## stage: The kitchen\nworld: metaphor\n- 👩‍🍳 Cook at 20\n\nThe cook makes 40 soups an hour.\n\n## map: What it stands for\nlimit: A cook gets tired\n- 👩‍🍳 Cook = ⚙️ CPU core\n\nThe cook is a core. But a cook gets tired.", "metaphor: a kitchen\n"), []);
  });
  it("hears whether something that was worked out is said as if it were known", () => {
    assert.match(told("Tickets fell because of the new form.[^?]").join(), /^hedge:6 "Tickets fell because of the new form" was worked out, and is said as if it were known/);
    assert.match(told("They fell in May because of the new form.[^?]").join(), /^hedge:6 /, "a month is no doubt");
    for (const text of ["Tickets probably fell because of the new form.[^?]", "The new form may be the reason.[^?]", "It looks like the form helped.[^?]"]) assert.deepEqual(told(text), [], text);
  });
  it("looks up the numbers in the file, or in the words that are quoted from a page", () => {
    const strange = (body: string) => lookUp(film(body).video, readFileSync(file, "utf8"));
    writeFileSync(file, "");
    assert.equal(strange("Tickets fell by 17 percent.[^r]\n\n[^r]: report.txt"), "");
    assert.match(strange("Tickets fell by 23 percent.[^r]\n\n[^r]: report.txt"), /^N facts: not in report\.txt: 23 /);
    const paged = `${"Tickets fell by 17 percent.[^r]"}\n\n## page: More\nIt was 23 percent in the end.[^r]\n\n## terms\n- Rate | 23 of a hundred\n\n## versions\n- 23 | Another count\n\n[^r]: report.txt | Read 23 times`;
    const all = `---\nvoice: none\n---\n## title: Fewer calls\n\n${paged}\n`;
    assert.match(lookUp(planned(all, file, true).video, all), /^N facts: not in report\.txt: 23 \(line 9\)/, "only where it is said");
    assert.equal(strange('It takes 75 percent less.[^a]\n\n[^a]: https://example.com | Agency | "up to 75% less"'), "");
    assert.match(strange('It takes 65 percent less.[^a]\n\n[^a]: https://example.com | Agency | "up to 75% less"'), /^N facts: not in Agency: 65 /);
    assert.equal(strange("It takes 65 percent less.[^a]\n\n[^a]: https://example.com | Agency"), "", "nobody has the page here");
    assert.equal(strange('A disc takes 44,100 numbers a second.[^a]\n\n[^a]: https://example.com | 44,100 Hz | "twice as many as the best ears need"'), "", "the title belongs to it");
    assert.equal(strange('It takes more than forty thousand.[^a]\n\n[^a]: https://example.com | Agency | "greater than 40 kHz"'), "", "40 kHz are 40,000 of them");
    writeFileSync(join(folder, "count.ts"), "export const pairs = 6 * 6;\n");
    assert.equal(strange("There are 36 pairs.[^c]\n\n[^c]: count.ts | All pairs, counted"), "", "what a program finds out does not stand in it");
    assert.equal(strange("Tickets fell by 17 percent.[^r] It will probably be 30 percent.[^?]\n\n[^r]: report.txt"), "", "what was worked out is in no file");
    const long = "---\nvoice: none\n---\n## title: One\n\nTickets fell by 17 percent.[^r]\n\n## page: More\nIt was 17 percent.[^r]\n\nAnd 23 percent in June.[^r]\n\n## title: Two\n\nThat is all.\n\n[^r]: report.txt\n";
    assert.match(lookUp(planned(long, file, true).video, long), /^N facts: not in report\.txt: 23 \(line 11\)/, "in the sections of its page, too");
  });
});

describe("the sources on the page", drawing, () => {
  const page = async (body: string, top = "", scripts = false) => {
    const { video, plan } = film(body, top);
    const movie = join(folder, "film.mp4");
    spawnSync(ffmpegPath(), ["-f", "lavfi", "-i", "color=c=teal:s=64x36:r=5:d=20", "-y", movie], { windowsHide: true });
    await writePage([{ video, plan, file: movie }], join(folder, "page"), "Fewer calls", { given: { scripts } });
    return readFileSync(join(folder, "page/index.html"), "utf8");
  };
  const BODY = "Tickets fell by 17 percent.[^r] Ana said so.[^a] The form was new.[^r] It probably helped.[^?]\n\n[^a]: Ana Meyer, 12 May 2026\n[^r]: report.txt | Support report\n[^b]: https://example.com/a?b=1&c=2 | An <agency> | \"75% <less>\"";
  it("have a number in the order in which they are needed, right behind the word", async () => {
    const html = await page(BODY);
    const said = /<p>(.*?)<\/p>/.exec(/<ol class="nv-said".*?<\/ol>/s.exec(html)![0])![1];
    assert.equal(said.replace(/<sup[^>]*>(.*?)<\/sup>/g, (_, inside: string) => `[${inside.replace(/<[^>]+>/g, "")}]`), "Tickets fell by 17 percent.[1] Ana said so.[2] The form was new.[1] It probably helped.[?]");
    assert.match(said, /<sup class="nv-src"><a href="#source-1"[^>]*>1<\/a><\/sup>/);
  });
  it("are listed with their link, what they say, and where they are used", async () => {
    const html = await page(BODY.replace("The form was new.[^r]", "The form was new.[^b]"));
    const list = /<section[^>]* id="sources".*?<\/section>/s.exec(html)![0];
    const items = [...list.matchAll(/<li id="source-(\d)">(.*?)<\/li>/gs)].map(([, n, text]) => `${n} ${text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()}`);
    assert.equal(items.length, 3);
    assert.match(items[0], /^1 Support report .*report\.txt, line 3.* 0:0\d/);
    assert.match(items[1], /^2 Ana Meyer, 12 May 2026 .*0:0\d/);
    assert.match(items[2], /^3 An &#60;agency&#62; .*example\.com.*75% &#60;less&#62;/);
    assert.match(list, /href="https:\/\/example\.com\/a\?b=1&#38;c=2"/);
    assert.match(list, /Worked out, not from a source.*It probably helped/s);
    assert.match(list, /<button type="button" class="nv-at" data-film="film" data-t="[\d.]+"/);
  });
  it("are those of facts:, too, and there is no list without any", async () => {
    assert.match(await page("Tickets fell by 17 percent.", "facts: report.txt\n"), /id="sources".*report\.txt<\/b>, <span>line 3/s);
    assert.doesNotMatch(await page("Here is the first one."), /id="sources"/);
  });
});
