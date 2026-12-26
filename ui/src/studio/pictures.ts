import type {Paint} from "./model";

/** Transfer DDS in the form the graphics card reads, retaining the original mip levels. */
export const DDS="image/vnd-ms.dds";
export const STREET_BLOCKS="application/x-map2lap-dds-blocks";
export type Scans=Record<string,ImageBitmap|ArrayBuffer>;

const patches=new WeakMap<Blob,Uint32Array>();
const streets=new WeakSet<Blob>();

/** A road can carry selected ranges of a larger DDS. Keep them packed until drawing or export. */
export function streetSheet(source:Blob) {
  if (source.type!==STREET_BLOCKS) return source;
  const image=source.slice(0,source.size,DDS);
  streets.add(image);
  return image;
}

/** Validate every range before expanding. A square 16k BC7 sheet with all its mipmaps
 * is the largest tiled image the importer accepts, including the 148-byte header. Pure. */
function expand(data:ArrayBuffer) {
  const damaged=()=>new Error("This Blueprint has damaged road pictures.");
  if (data.byteLength<16) throw damaged();
  const [size,count]=new Uint32Array(data,0,2);
  const head=8+8*count;
  if (!count || head>=data.byteLength || size>16384**2*4/3+256) throw damaged();
  const spans=new Uint32Array(data,8,2*count);
  let pos=head,end=0;
  for (let i=0;i<spans.length;i+=2) {
    const to=spans[i],n=spans[i+1];
    if (to<end || !n || to+n>size || !i && (to!==0 || n<128)) throw damaged();
    pos+=n;
    end=to+n;
  }
  if (pos!==data.byteLength || new DataView(data).getUint32(head,true)!==0x20534444) throw damaged();
  const result=new Uint8Array(size);
  pos=head;
  for (let i=0;i<spans.length;i+=2) {
    result.set(new Uint8Array(data,pos,spans[i+1]),spans[i]);
    pos+=spans[i+1];
  }
  return result.buffer;
}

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
  if (streets.has(image)) return expand(data);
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
export function previewKeys({texture,normalMap,night,flow}:Paint) {
  return [texture,normalMap,night?.mask,flow?.waves].filter((key):key is string=>!!key);
}
