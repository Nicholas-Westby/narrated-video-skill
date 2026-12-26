// What is made again after an edit: everything that looks different, and nothing else. A key that forgets something serves an
// old picture, so every kind of scene is changed in every one of its lines.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { KINDS } from "../narrated-video/scripts/lib/kinds.ts";
import { Log } from "../narrated-video/scripts/lib/log.ts";
import { piecesOf } from "../narrated-video/scripts/lib/pieces.ts";
import { planned } from "./tools.ts";

const keys = (source: string) => {
  const { video, plan } = planned(`---\ntitle: A film\ntype: overview\n---\n${source}`);
  return piecesOf(video, plan, new Log(video.file)).map(({ own }) => own);
};
/** One word or number of a line, changed so that it still means something of the same sort. */
const changed = (line: string) => {
  const last = [...line.matchAll(/\d+(?:\.\d+)?|(?<![\w\\{])\p{L}{3,}(?![\w}])/gu)].at(-1);
  if (!last) return undefined;
  const [word] = last;
  return line.slice(0, last.index) + (/\d/.test(word) ? String(Number(word) + 1) : `${word}${word.at(-1)}`) + line.slice(last.index + word.length);
};
// these need files
const HERE = Object.keys(KINDS).filter((kind) => !/^(shot|clip|photos|custom)$/.test(kind));

describe("The key of a scene", () => {
  for (const kind of HERE) it(`${kind}: knows every line`, () => {
    const lines = KINDS[kind].example.split("\n");
    const film = (of: string[]) => keys(`${of[0].startsWith("## ") ? "" : `## ${kind}: Look here\n`}${of.join("\n")}\n\nHere it is, one thing after the other, and nothing is missing.\n`)[0];
    const before = film(lines);
    assert.equal(film(lines), before, "the same script has the same key");
    lines.forEach((line, i) => {
      // what viewers are asked stands on the page, not in the picture
      if (/^(```|\|[-|]+\|$|source:|bet:)/.test(line)) return;
      const other = changed(line);
      if (other) assert.notEqual(film(lines.with(i, other)), before, `"${line}" and "${other}" look different`);
    });
  });
  it("stays when the scene only comes later, or stands in another line", () => {
    const scene = "## race: Who?\nunit: min\n- Ana: 5\n- Ben: 2\n\nHere is Ana, and {clock 2} here is Ben.\n\n## stage: Shop\n- 🙂 Guest at 20\n- 👩‍🍳 Cook at 70\n\n{Guest: to 50} A guest meets {Cook: say \"Hi\"} the cook.\n";
    const [, race, stage] = keys(`## title: One\n\nHere is one.\n\n${scene}`);
    const later = keys(`## title: One\n\nHere is one. And there {pause 0.7} is quite a lot to say {sound: pop} about it.\n\n\n\n${scene}`);
    assert.deepEqual(later.slice(1), [race, stage]);
  });
});
