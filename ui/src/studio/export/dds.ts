import type {Textures} from "./scene";

const DDS = [0x44, 0x44, 0x53, 0x20];
/** The name of a picture in a track file, with the ending of what it holds. Pure. */
export const pictureName = (key: string, data: Uint8Array | undefined) => "studio_"+key+(DDS.every((v, i) => data?.[i] === v) ? ".dds" : ".png");

/** A graphics card takes compressed pictures only in whole blocks of 4 × 4. Pure. */
function blocks(png: Uint8Array) {
  const {buffer, byteOffset, length} = png, view = new DataView(buffer, byteOffset, length);
  return length > 24 && view.getUint32(0) === 0x89504e47 && view.getUint32(16)%4 === 0 && view.getUint32(20)%4 === 0;
}

/** Let Map2Lap compress the pictures of a track for AC (src/app/studiotextures.py), to a quarter of the graphics memory. Studio also exports
 * without a connection. A failed request keeps the original PNGs and explains why in the export result. */
export async function compressed(images: Textures): Promise<{images: Textures; warning?: string}> {
  const keys = [...images.keys()].filter(key => blocks(images.get(key)!)), files = keys.map(key => images.get(key)!);
  if (!keys.length) return {images};
  const fallback = (reason: string) => ({images, warning: "Textures kept as PNG. "+reason});
  // A worker from a blob has no address of its own to start from.
  const address = (globalThis.location?.origin ?? "")+"/api/studio/textures";
  try {
    const response = await fetch(address, {method: "POST", headers: {"Content-Type": "application/x-map2lap-textures"},
      body: new Blob([Uint32Array.from([files.length, ...files.map(f => f.length)]), ...files])});
    if (!response.ok) {
      const problem = await response.json().catch(() => null);
      return fallback(typeof problem?.error === "string" ? problem.error : `Map2Lap returned HTTP ${response.status}.`);
    }
    const answer = await response.arrayBuffer(), offset = 4*(keys.length+1);
    const invalid = "The compressed pictures were incomplete.";
    if (answer.byteLength < offset) return fallback(invalid);
    const sizes = new Uint32Array(answer, 0, keys.length+1);
    if (sizes[0] !== keys.length || offset+sizes.subarray(1).reduce((n, v) => n+v, 0) !== answer.byteLength) return fallback(invalid);
    const result = new Map(images);
    let at = offset;
    keys.forEach((key, i) => { result.set(key, new Uint8Array(answer, at, sizes[i+1])); at += sizes[i+1]; });
    return {images: result};
  } catch { return fallback("Map2Lap could not be reached."); }
}
