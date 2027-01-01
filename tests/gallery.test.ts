import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { loadPictureFile } from "../narrated-video/scripts/lib/canvas.ts";
import { gallery, galleryGroups } from "../narrated-video/scripts/lib/gallery.ts";
import { MADE } from "../narrated-video/scripts/lib/keep.ts";
import { commands, drawing, temporary } from "./tools.ts";

it("lists galleries and explains mistakes even before setup", async () => {
  const { nv } = commands({});
  const { NARRATED_VIDEO_HOME: home } = process.env;
  const ask = (...words: string[]) => {
    // as on a new computer, where nothing that draws is there yet
    process.env.NARRATED_VIDEO_HOME = temporary("new");
    try {
      return nv("gallery", ...words);
    } finally {
      if (home === undefined) delete process.env.NARRATED_VIDEO_HOME;
      else process.env.NARRATED_VIDEO_HOME = home;
    }
  };
  const list = ask();
  assert.equal(list.status, 0, list.out);
  for (const name of ["styles", "heads", "forms", "machines", "roles", "subjects", "patterns", "arrange"]) {
    assert.ok(galleryGroups.includes(name) && list.out.includes(name), name);
  }
  const [slip, sheet] = [ask("styels"), ask("styles")];
  assert.ok(slip.status && /nv gallery styles/.test(slip.out), slip.out);
  assert.ok(sheet.status && /nv\.ts"? setup/.test(sheet.out), sheet.out);
  await assert.rejects(gallery(["styles", "nosuchperson"]), /unknown subject/);
  await assert.rejects(gallery(["roles", "spy"]), /write: nv gallery roles/);
  await assert.rejects(gallery(["subjects"], "script.md"), /sheet.jpg/);
  await assert.rejects(gallery(["drawing", "film-spy"]), /nv gallery styles film-spy/);
  await assert.rejects(gallery(["palettes", "film-spy"]), /colours/);
});

describe("gallery sheets", drawing, () => {
  it("prints the path of a signed JPEG and keeps it out of the script directory", async () => {
    const { folder, nv } = commands({});
    const { status, out } = nv("gallery", "arrange", "leaf");
    assert.equal(status, 0, out);
    assert.equal(out.trim(), ".nv/_gallery/arrange-leaf.jpg");
    const file = join(folder, out.trim());
    assert.ok(readFileSync(file).subarray(0, 64).includes(MADE));
    const pic = await loadPictureFile(file);
    assert.ok(pic.width > 400 && pic.height > 300);
  });
  it("previews a role, an atlas and a chosen subject, protecting other files", async () => {
    const folder = temporary();
    const png = join(folder, "our actors.png");
    await gallery(["actors"], png);
    assert.equal(readFileSync(png).toString("ascii", 1, 4), "PNG");
    const file = join(folder, "art.jpg");
    await gallery(["styles", "spy"], file);
    const a = readFileSync(file);
    await gallery(["styles", "film-spy"], file);
    assert.ok(!a.equals(readFileSync(file)));
    // a fox without a face of its own looks the same in the six styles of drawing, and the moon has a realistic one
    for (const [name, differs] of [["fox", false], ["moon", true], ["spy", true]] as const) {
      const sheet = join(folder, `${name}.jpg`);
      const made = gallery(["drawing", name], sheet);
      await (differs ? made : assert.rejects(made, /nv gallery styles fox/));
      assert.equal(existsSync(sheet), differs, name);
    }
    writeFileSync(file, "someone else's picture");
    await assert.rejects(gallery(["heads"], file), /already there/);
    assert.equal(readFileSync(file, "utf8"), "someone else's picture");
  });
});
