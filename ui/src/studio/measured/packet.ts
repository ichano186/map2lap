import {deflateSync,inflateSync} from "fflate";
import {crc32} from "../crc";

/** One independently compressed survey, with its byte count and checksum. Pure. */
export function pack(raw:Uint8Array) {
  const zip=deflateSync(raw,{level:1}),bytes=new Uint8Array(8+zip.length);
  new Uint32Array(bytes.buffer,0,2).set([raw.length,crc32(raw)]);
  bytes.set(zip,8);
  let text="";
  // Stay below the argument limit of String.fromCharCode even on a large tile.
  for (let k=0;k<bytes.length;k+=16384) text+=String.fromCharCode(...bytes.subarray(k,k+16384));
  return btoa(text);
}

/** Check the size before allocating space for an externally supplied survey. Pure. */
export function unpack(text:string,min:number,max:number,invalid:()=>Error) {
  if (typeof text!=="string" || text.length>max*2) throw invalid();
  const raw=atob(text), bytes=new Uint8Array(raw.length);
  for (let i=0;i<raw.length;i++) bytes[i]=raw.charCodeAt(i);
  if (bytes.length<=8) throw invalid();
  const [length,sum]=new Uint32Array(bytes.buffer,0,2);
  if (length<min || length>max) throw invalid();
  const data=inflateSync(bytes.subarray(8),{out:new Uint8Array(length)});
  if (data.length!==length || crc32(data)!==sum) throw invalid();
  return data;
}
