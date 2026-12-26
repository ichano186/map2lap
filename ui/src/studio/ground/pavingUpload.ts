import type {PavingAtlas} from "./pavingMask";

/** The terrain shader already uses fifteen texture units. The last sampler holds both the
 * two-byte tile index and the signed distances. Pack several tiles per layer on large
 * maps to stay within WebGL2's guaranteed 256 layers. Pure. */
export function pavingUpload({index,tiles,size,left,top,across,down}:PavingAtlas) {
  const count=tiles.length/(size*size);
  let acrossLayer=1,width=size,header=0,depth=0;
  for (;;) {
    width=acrossLayer*size;
    header=Math.ceil(index.byteLength/(width*width));
    depth=header+Math.ceil(count/(acrossLayer*acrossLayer));
    if (depth<=256) break;
    acrossLayer++;
  }
  const pixels=new Uint8Array(width*width*depth);
  for (let k=0;k<index.length;k++) {
    pixels[2*k]=index[k]&255;
    pixels[2*k+1]=index[k]>>>8;
  }
  if (acrossLayer===1) pixels.set(tiles,header*width*width);
  else for (let n=0;n<count;n++) {
    const start=header*width*width+Math.floor(n/acrossLayer)*size*width+n%acrossLayer*size;
    for (let j=0;j<size;j++) {
      const source=(n*size+j)*size;
      pixels.set(tiles.subarray(source,source+size),start+j*width);
    }
  }
  return {pixels,left,top,across,down,width,depth,header,size};
}

export type PavingUpload=ReturnType<typeof pavingUpload>;
