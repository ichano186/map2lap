import {crc32} from "../crc";

// Standard ZIP, stored without compression: the browser can assemble and reopen even a large
// project out of File slices. Only the next checksum block needs to be in the JS heap.
const LOCAL=0x04034b50, MAX32=0xffffffff, BLOCK=1024**2;
const damaged=()=>new Error("This blueprint ZIP is incomplete or damaged.");
async function checksum(file:Blob,signal?:AbortSignal) {
  let crc=0;
  for (let at=0;at<file.size;at+=BLOCK) {
    signal?.throwIfAborted();
    crc=crc32(new Uint8Array(await file.slice(at,at+BLOCK).arrayBuffer()),crc);
  }
  return crc;
}

/** A local header or directory record. ASCII names only. Offset and sizes can need a ZIP64 extra field. Pure. */
function header(name:string,size:number,crc:number,offset?:number) {
  const directory=offset!==undefined, large=size===MAX32, far=directory && offset>=MAX32;
  const extra=(large ? 16 : 0)+(far ? 8 : 0), version=extra ? 45 : 20;
  const fixed=directory ? 46 : 30, end=fixed+name.length, shift=directory ? 2 : 0;
  const bytes=new Uint8Array(end+(extra ? extra+4 : 0)), view=new DataView(bytes.buffer);
  view.setUint32(0,directory ? 0x02014b50 : LOCAL,true);
  view.setUint16(4,version,true);
  if (directory) {
    view.setUint16(6,version,true);
    view.setUint32(42,Math.min(offset,MAX32),true);
  }
  view.setUint16(12+shift,33,true); // 1980-01-01, the first representable DOS date
  view.setUint32(14+shift,crc,true);
  view.setUint32(18+shift,size,true);
  view.setUint32(22+shift,size,true);
  view.setUint16(26+shift,name.length,true);
  bytes.set(new TextEncoder().encode(name),fixed);
  if (extra) {
    view.setUint16(28+shift,extra+4,true);
    view.setUint16(end,1,true);
    view.setUint16(end+2,extra,true);
    if (large) for (const at of [end+4,end+12]) view.setBigUint64(at,BigInt(size),true);
    if (far) view.setBigUint64(bytes.length-8,BigInt(offset),true);
  }
  return bytes;
}

/** End records. Each pack fits the server's 32-bit upload limit but two together can exceed it. Pure. */
function directory(entries:Uint8Array<ArrayBuffer>[],offset:number) {
  const size=entries.reduce((n,entry)=>n+entry.length,0), at=offset>=MAX32 ? 76 : 0;
  const bytes=new Uint8Array(at+22), view=new DataView(bytes.buffer);
  if (at) {
    view.setUint32(0,0x06064b50,true);
    view.setBigUint64(4,44n,true);
    view.setUint16(12,45,true);
    view.setUint16(14,45,true);
    for (const i of [24,32]) view.setBigUint64(i,BigInt(entries.length),true);
    view.setBigUint64(40,BigInt(size),true);
    view.setBigUint64(48,BigInt(offset),true);
    view.setUint32(56,0x07064b50,true);
    view.setBigUint64(64,BigInt(offset+size),true);
    view.setUint32(72,1,true);
  }
  view.setUint32(at,0x06054b50,true);
  for (const i of [8,10]) view.setUint16(at+i,entries.length,true);
  view.setUint32(at+12,size,true);
  view.setUint32(at+16,Math.min(offset,MAX32),true);
  return new Blob([...entries,bytes]);
}

export async function makeZip(parts:Map<string,Blob>,signal?:AbortSignal) {
  const files:BlobPart[]=[], records=[];
  let offset=0;
  for (const [name,blob] of parts) {
    if (blob.size>MAX32) throw new Error("A project resource exceeds the library's upload limit.");
    const crc=await checksum(blob,signal), local=header(name,blob.size,crc);
    records.push(header(name,blob.size,crc,offset));
    files.push(local,blob);
    offset+=local.length+blob.size;
  }
  return new Blob([...files,directory(records,offset)],{type:"application/zip"});
}

/** Read only the entries the blueprint requests. Recreate both headers from the expected names
 * so a file cannot introduce extra paths, compression, redirects, overlaps or duplicate entries. */
export async function readZip(file:Blob,signal?:AbortSignal) {
  signal?.throwIfAborted();
  const prefix=await file.slice(0,4).arrayBuffer();
  if (prefix.byteLength<4 || new DataView(prefix).getUint32(0,true)!==LOCAL) return;
  const records:Uint8Array<ArrayBuffer>[]=[];
  let offset=0;
  async function check(expected:Uint8Array) {
    const data=new Uint8Array(await file.slice(offset,offset+expected.length).arrayBuffer());
    if (data.length!==expected.length || expected.some((b,i)=>data[i]!==b)) throw damaged();
    offset+=data.length;
  }
  async function take(name:string,max=MAX32) {
    if (offset+30>file.size) throw damaged();
    const view=new DataView(await file.slice(offset,offset+30).arrayBuffer());
    const size=view.getUint32(22,true), crc=view.getUint32(14,true);
    if (size>max || size>file.size-offset) throw damaged();
    records.push(header(name,size,crc,offset));
    await check(header(name,size,crc));
    const blob=file.slice(offset,offset+size);
    if (blob.size!==size || await checksum(blob,signal)!==crc) throw damaged();
    offset+=size;
    return blob;
  }
  async function finish() {
    const end=directory(records,offset);
    if (file.size!==offset+end.size) throw damaged();
    await check(new Uint8Array(await end.arrayBuffer()));
  }
  return {take,finish};
}
