import {zlibSync} from "fflate";
import {crc32} from "../crc";

/** PNG with independent RGBA channels. Canvas premultiplies RGB by alpha, which
 * would erase all three other surface weights wherever the forest weight is zero. Pure. */
export function maskPng(width:number,height:number,rgba:Uint8Array,channels:3|4=4) {
  const pitch=width*channels;
  const rows=new Uint8Array((pitch+1)*height);
  for (let y=0;y<height;y++) rows.set(rgba.subarray(pitch*y,pitch*(y+1)),(pitch+1)*y+1);
  const data=zlibSync(rows,{level:3});
  const header=new Uint8Array(13), shape=new DataView(header.buffer);
  shape.setUint32(0,width);
  shape.setUint32(4,height);
  header.set([8,channels===3 ? 2 : 6],8);
  const out=new Uint8Array(8+3*12+header.length+data.length), view=new DataView(out.buffer);
  out.set([137,80,78,71,13,10,26,10]);
  let at=8;
  function chunk(name:string,bytes:Uint8Array) {
    view.setUint32(at,bytes.length);
    out.set(new TextEncoder().encode(name),at+4);
    out.set(bytes,at+8);
    const end=at+8+bytes.length;
    view.setUint32(end,crc32(out.subarray(at+4,end)));
    at=end+4;
  }
  chunk("IHDR",header);
  chunk("IDAT",data);
  chunk("IEND",new Uint8Array());
  return out;
}
