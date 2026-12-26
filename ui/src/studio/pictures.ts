import type {Paint} from "./model";

/** Transfer DDS in the form the graphics card reads, retaining the original mip levels. */
export const DDS="image/vnd-ms.dds";
export type Scans=Record<string,ImageBitmap|ArrayBuffer>;

const patches=new WeakMap<Blob,Uint32Array>();

/** Slice is a second handle on the same Blob. Only the small byte ranges stay in memory. */
export function patchPicture(source:Blob,strips:Uint32Array) {
  const image=source.slice(0,source.size,source.type);
  patches.set(image,strips);
  return image;
}

/** Apply compressed block changes directly in the buffer that goes to the GPU or export.
 * Read the sources first: two disjoint replacements can refer to each other's old pixels. */
export async function pictureBytes(image:Blob) {
  const data=await image.arrayBuffer(), strips=patches.get(image);
  if (!strips) return data;
  const bytes=new Uint8Array(data),saved=new Uint8Array(16*strips.length/3);
  for (let k=0;k<strips.length;k+=3) saved.set(bytes.subarray(strips[k+1],strips[k+1]+strips[k+2]),k/3*16);
  for (let k=0;k<strips.length;k+=3) bytes.set(saved.subarray(k/3*16,k/3*16+strips[k+2]),strips[k]);
  return data;
}

export function previewSheet(image:Blob,sky=false) {
  return image.type===DDS ? pictureBytes(image) : createImageBitmap(image,{premultiplyAlpha:"none",imageOrientation:sky ? "flipY" : "none"});
}

/** Every sheet a placed model needs in the view, including when night falls. Pure. */
export function previewKeys({texture,normalMap,night}:Paint) {
  return [texture,normalMap,night?.mask].filter((key):key is string=>!!key);
}
