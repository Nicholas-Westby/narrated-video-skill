// How much memory there is, which decides how many processes draw and speak at once.
import assert from "node:assert/strict";
import { it } from "node:test";
import { freeMemory, fromTable } from "../narrated-video/scripts/lib/memory.ts";

it("on a Mac, memory that would be given away at once counts as free", () => {
  const table = `Mach Virtual Memory Statistics: (page size of 16384 bytes)
Pages free:                               35428.
Pages active:                            386411.
Pages inactive:                          384029.
Pages speculative:                         1236.
Pages throttled:                              0.
Pages wired down:                        105733.
Pages purgeable:                           6374.
"Translation faults":                1052034312.
File-backed pages:                       151212.
`;
  assert.equal(fromTable(table), (35428 + 384029 + 1236) * 16384);
  assert.equal(fromTable(""), 0);
});

it("there is some", () => assert.ok(freeMemory() > 1e8));
