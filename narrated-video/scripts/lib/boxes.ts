// The names of the sound tracks in an MP4, as they stand in the menu of a player. ffmpeg writes them where most players look for them, but
// those of a Mac and of an iPhone want them in a box called `titl`, and list three nameless tracks without it.
import { readFileSync, writeFileSync } from "node:fs";

interface Box { at: number; size: number; kind: string }

/** The boxes between two places of a file, one after the other. */
function boxesIn(data: Buffer, from: number, to: number): Box[] {
  const all: Box[] = [];
  for (let at = from; at + 8 <= to;) {
    const short = data.readUInt32BE(at);
    const size = short === 1 ? Number(data.readBigUInt64BE(at + 8)) : short || to - at;
    if (size < 8 || at + size > to) break;
    all.push({ at, size, kind: data.toString("latin1", at + 4, at + 8) });
    at += size;
  }
  return all;
}
const inside = (data: Buffer, { at, size }: Box) => boxesIn(data, at + 8, at + size);
const cut = (data: Buffer, { at, size }: Box) => data.subarray(at, at + size);

function box(kind: string, ...parts: Buffer[]): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(8 + parts.reduce((sum, part) => sum + part.length, 0));
  head.write(kind, 4, "latin1");
  return Buffer.concat([head, ...parts]);
}

/** Writes a name for each sound track, in their order. A file of another make stays as it is. */
export function nameTracks(path: string, names: string[]): void {
  const data = readFileSync(path);
  const top = boxesIn(data, 0, data.length);
  const moov = top.find(({ kind }) => kind === "moov");
  if (!moov) return;
  let n = 0;
  const parts = inside(data, moov).map((part) => {
    if (part.kind !== "trak") return cut(data, part);
    const own = inside(data, part);
    const media = own.find(({ kind }) => kind === "mdia");
    const handler = media && inside(data, media).find(({ kind }) => kind === "hdlr");
    if (!handler || data.toString("latin1", handler.at + 16, handler.at + 20) !== "soun" || n >= names.length) return cut(data, part);
    // no version, no flags; English, in three times five bits; the name, and a zero behind it
    const title = box("titl", Buffer.from([0, 0, 0, 0, 0x15, 0xc7]), Buffer.from(`${names[n++]}\0`));
    const extra = own.find(({ kind }) => kind === "udta");
    return box("trak", ...own.filter((one) => one !== extra).map((one) => cut(data, one)), box("udta", ...(extra ? inside(data, extra).filter(({ kind }) => kind !== "titl").map((one) => cut(data, one)) : []), title));
  });
  const fresh = box("moov", ...parts);
  const more = fresh.length - moov.size;
  // what lies behind the list of contents has moved, and that list says where it is
  const shift = (from: number, to: number) => {
    for (const one of boxesIn(fresh, from, to)) {
      if (/^(?:trak|mdia|minf|stbl)$/.test(one.kind)) shift(one.at + 8, one.at + one.size);
      if (one.kind !== "stco" && one.kind !== "co64") continue;
      const wide = one.kind === "co64" ? 8 : 4;
      for (let i = 0, at = one.at + 16; i < fresh.readUInt32BE(one.at + 12); i++, at += wide) {
        const place = wide === 8 ? Number(fresh.readBigUInt64BE(at)) : fresh.readUInt32BE(at);
        if (place < moov.at) continue;
        if (wide === 8) fresh.writeBigUInt64BE(BigInt(place + more), at);
        else fresh.writeUInt32BE(place + more, at);
      }
    }
  };
  shift(8, fresh.length);
  writeFileSync(path, Buffer.concat([data.subarray(0, moov.at), fresh, data.subarray(moov.at + moov.size)]));
}
