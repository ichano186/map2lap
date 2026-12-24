import {expect, test} from "bun:test";
import {unzipSync} from "fflate";
import {crc32} from "../crc";
import {archive} from "./archive";
import {joinedCrc, LAST_BLOCK, squeezed} from "./squeeze";
import {inflateRawSync} from "node:zlib";

const helper = () => new Worker(new URL("../helper.worker.ts", import.meta.url).href);
/** Bytes that repeat now and then, as meshes and pictures do. */
const bytes = (n: number, seed: number) => { const out = new Uint8Array(n); for (let i = 0, v = seed; i < n; i++) { if (i%7 === 0) v = v*48271%2147483647; out[i] = v >> i%3; } return out; };

test("the checksum of two parts in a row comes from those of the parts", () => {
  const all = bytes(100003, 5);
  for (const at of [0, 1, 4096, 70001, 100003]) expect(joinedCrc(crc32(all.subarray(0, at)), crc32(all.subarray(at)), all.length-at)).toBe(crc32(all));
});

test("parts of every kind and length can follow each other", () => {
  const kinds: ((i: number, v: number) => number)[] = [(_, v) => v >> 3, () => 0, i => i%251, (i, v) => i%50000 < 20000 ? 7 : v >> 5, i => 100*Math.sin(i*.37)];
  const parts = kinds.flatMap(kind => [1, 2, 3, 999, 1000, 60000, 65536, 200001, 1 << 20].map(n => {
    const out = new Uint8Array(n);
    for (let i = 0, v = n+1; i < n; i++) { v = v*48271%2147483647; out[i] = kind(i, v); }
    return out;
  }));
  // Each alone, so a broken one is not hidden by the others, and all in a row.
  for (const part of parts) expect(Buffer.compare(inflateRawSync(Buffer.concat([squeezed(part).data, Uint8Array.from(LAST_BLOCK)])), part)).toBe(0);
  expect(Buffer.compare(inflateRawSync(Buffer.concat([...parts.map(p => squeezed(p).data), Uint8Array.from(LAST_BLOCK)])), Buffer.concat(parts))).toBe(0);
});

test("a large file that several workers pack comes out as it went in, between the small ones", async () => {
  const large = bytes((18 << 20)+12345, 9), small = bytes(5000, 3);
  for (const team of [undefined, {start: helper, cores: 3}, {start: () => { throw new Error("blocked"); }, cores: 3}]) {
    const {add, finish} = archive("lap", () => {}, team);
    add("data/a.ini", "first");
    add("lap.kn5", large);
    add("data/b.bin", small);
    const zip = new Uint8Array(await (await finish()).arrayBuffer()), files = unzipSync(zip);
    expect(Object.keys(files)).toEqual(["data/a.ini", "lap.kn5", "data/b.bin"].map(name => "content/tracks/lap/"+name));
    expect(Buffer.compare(files["content/tracks/lap/lap.kn5"], large)).toBe(0);
    expect(files["content/tracks/lap/data/b.bin"]).toEqual(small);
    expect(zip.length).toBeLessThan(large.length);
    await Bun.write(process.env.OUT ? process.env.OUT+"/zip"+(team ? team.start === helper ? 1 : 2 : 0)+".zip" : "/dev/null", zip);
  }
}, 30000);
