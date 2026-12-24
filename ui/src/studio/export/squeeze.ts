import {Deflate, inflateSync} from "fflate";
import {crc32} from "../crc";

/** A part of a file, packed so that the next one can follow it. crc, size: of what it was made from. */
export interface Squeezed {data: Uint8Array<ArrayBuffer>; crc: number; size: number}
/** The empty last block behind the parts of a file. */
export const LAST_BLOCK = [1, 0, 0, 0xff, 0xff];

/** fflate packs this much without moving its window. Past that, fflate 0.8.3 points to wrong places for some data. */
const WINDOW = 96 << 10;
/** One stored block holds at most this much. */
const STORED = 65535;

/** Up to WINDOW bytes as blocks that end on a whole byte. */
function packed(bytes: Uint8Array): Uint8Array[] {
  const chunks: Uint8Array[] = [], deflate = new Deflate({level: 1}, chunk => chunks.push(chunk));
  deflate.push(bytes);
  deflate.flush();
  // An empty block goes up to the whole byte. flush(true) of fflate 0.8.3 writes it at a wrong place for most data, so it is written here from the
  // bits that still wait for their byte: how many they are (three bits) and then the bits themselves.
  const {r: rest} = (deflate as unknown as {s: {r: number}}).s, used = rest & 7;
  return [...chunks, Uint8Array.from([rest >> 3, ...used > 5 ? [0] : [], 0, 0, 0xff, 0xff])];
}
/** The same bytes as they are. */
function stored(bytes: Uint8Array): Uint8Array[] {
  const out: Uint8Array[] = [];
  for (let i = 0; i < bytes.length; i += STORED) {
    const part = bytes.subarray(i, i+STORED), n = part.length;
    out.push(Uint8Array.from([0, n & 255, n >> 8, ~n & 255, ~n >> 8 & 255]), part);
  }
  return out;
}
const joined = (chunks: readonly Uint8Array[]) => {
  const out = new Uint8Array(chunks.reduce((n, c) => n+c.length, 0));
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
};
/** Whether packed bytes give the ones they were made from. */
function unpacksTo(chunks: readonly Uint8Array[], bytes: Uint8Array) {
  try {
    const back = inflateSync(joined([...chunks, Uint8Array.from(LAST_BLOCK)]), {out: new Uint8Array(bytes.length+1)});
    return back.length === bytes.length && back.every((v, i) => v === bytes[i]);
  } catch { return false; }
}

/** Pack a part on its own. It ends on a whole byte. A track with one wrong byte does not load, so what does not unpack to the same bytes, or gets no
 * smaller, is stored as it is. Pure. */
export function squeezed(bytes: Uint8Array): Squeezed {
  const chunks: Uint8Array[] = [];
  for (let i = 0; i < bytes.length; i += WINDOW) {
    const part = bytes.subarray(i, i+WINDOW), made = packed(part), size = made.reduce((n, c) => n+c.length, 0);
    chunks.push(...size < part.length && unpacksTo(made, part) ? made : stored(part));
  }
  return {data: joined(chunks), crc: crc32(bytes), size: bytes.length};
}

/** A bit pattern after one more step of the checksum, for each of its 32 bits. */
type Step = Uint32Array;
const after = (step: Step, value: number) => { let out = 0; for (let i = 0; value; value >>>= 1, i++) if (value & 1) out ^= step[i]; return out >>> 0; };
const twice = (step: Step): Step => step.map(value => after(step, value));
/** The CRC32 of two parts in a row from those of the parts, as crc32_combine of zlib: behind the first lie as many zeros as the second has bytes,
 * and each doubling of a step takes one bit of that number. Pure. */
export function joinedCrc(first: number, second: number, length: number) {
  let step: Step = Uint32Array.from({length: 32}, (_, i) => i ? 1 << i-1 : 0xedb88320);
  // From one bit to a whole byte.
  for (let k = 0; k < 3; k++) step = twice(step);
  for (; length; length = Math.floor(length/2)) {
    if (length%2) first = after(step, first);
    step = twice(step);
  }
  return (first^second)>>>0;
}
