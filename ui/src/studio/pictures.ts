import type {Paint} from "./model";

/** Transfer DDS in the form the graphics card reads, retaining the original mip levels. */
export const DDS="image/vnd-ms.dds";
export type Scans=Record<string,ImageBitmap|ArrayBuffer>;

export function previewSheet(image:Blob,sky=false) {
  return image.type===DDS ? image.arrayBuffer() : createImageBitmap(image,{premultiplyAlpha:"none",imageOrientation:sky ? "flipY" : "none"});
}

/** Every sheet a placed model needs in the view, including when night falls. Pure. */
export function previewKeys({texture,normalMap,night}:Paint) {
  return [texture,normalMap,night?.mask].filter((key):key is string=>!!key);
}
