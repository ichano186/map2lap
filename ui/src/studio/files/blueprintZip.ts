import {crc32} from "../crc";

// ZIP uses the raw DEFLATE stream, without a zlib header. The browser can spill a large
// response to disk instead of building a single JavaScript array for a mountain pass.
const LOCAL=0x04034b50, MAX32=0xffffffff, DEFLATE=8;
const damaged=()=>new Error("This blueprint ZIP is incomplete or damaged.");
interface Entry {name:string; size:number; packed:number; method:number; crc:number}

/** Check uncompressed bytes in transit. Stop expansion at the declared length, before buffering a surplus. */
function checked(size:number,signal?:AbortSignal) {
  let bytes=0,crc=0;
  const pipe=new TransformStream<Uint8Array<ArrayBuffer>,Uint8Array<ArrayBuffer>>({
    transform(block,out) {
      signal?.throwIfAborted();
      bytes+=block.byteLength;
      if (bytes>size) throw damaged();
      crc=crc32(block,crc);
      out.enqueue(block);
    },
    flush() { if (bytes!==size) throw damaged(); },
  });
  return {pipe,checksum:()=>crc};
}

async function inflate(part:Blob,{method,size,crc}:Entry,signal?:AbortSignal) {
  const check=checked(size,signal);
  try {
    const stream=method===DEFLATE ? part.stream().pipeThrough(new DecompressionStream("deflate-raw")) : part.stream();
    const result=await new Response(stream.pipeThrough(check.pipe,{signal})).blob();
    if (check.checksum()!==crc) throw damaged();
    return result;
  } catch {
    signal?.throwIfAborted();
    throw damaged();
  }
}

/** A local header or directory record. ASCII names only. Offset and sizes can need a ZIP64 extra field. Pure. */
function header({name,size,packed,crc,method}:Entry,offset?:number) {
  const directory=offset!==undefined, big=[size,packed,offset ?? 0].filter(value=>value>=MAX32);
  const extra=8*big.length, version=extra ? 45 : 20;
  const fixed=directory ? 46 : 30, end=fixed+name.length, shift=directory ? 2 : 0;
  const bytes=new Uint8Array(end+(extra ? extra+4 : 0)), view=new DataView(bytes.buffer);
  view.setUint32(0,directory ? 0x02014b50 : LOCAL,true);
  view.setUint16(4,version,true);
  if (directory) {
    view.setUint16(6,version,true);
    view.setUint32(42,Math.min(offset,MAX32),true);
  }
  view.setUint16(8+shift,method,true);
  view.setUint16(12+shift,33,true); // 1980-01-01, the first representable DOS date
  view.setUint32(14+shift,crc,true);
  view.setUint32(18+shift,packed,true);
  view.setUint32(22+shift,size,true);
  view.setUint16(26+shift,name.length,true);
  bytes.set(new TextEncoder().encode(name),fixed);
  if (extra) {
    view.setUint16(28+shift,extra+4,true);
    view.setUint16(end,1,true);
    view.setUint16(end+2,extra,true);
    big.forEach((value,i)=>view.setBigUint64(end+4+8*i,BigInt(value),true));
  }
  return bytes;
}

/** End records. Each pack fits the server's 32-bit upload limit but two together can exceed it. Pure. */
function directory(entries:Uint8Array<ArrayBuffer>[],offset:number) {
  const size=entries.reduce((n,entry)=>n+entry.length,0), at=offset>=MAX32 || entries.length>=65535 ? 76 : 0;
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
  for (const i of [8,10]) view.setUint16(at+i,Math.min(entries.length,65535),true);
  view.setUint32(at+12,size,true);
  view.setUint32(at+16,Math.min(offset,MAX32),true);
  return new Blob([...entries,bytes]);
}

export async function makeZip(parts:Map<string,Blob>,signal?:AbortSignal) {
  const files:BlobPart[]=[], records=[];
  let offset=0;
  for (const [name,blob] of parts) {
    if (blob.size>MAX32) throw new Error("A project resource exceeds the library's upload limit.");
    signal?.throwIfAborted();
    const check=checked(blob.size,signal);
    const stream=blob.stream().pipeThrough(check.pipe).pipeThrough(new CompressionStream("deflate-raw"),{signal});
    const compressed=await new Response(stream).blob();
    // At the per-entry limit DEFLATE can grow incompressible data beyond 32 bits.
    const packed=compressed.size<=MAX32 ? compressed : blob;
    const entry={name,size:blob.size,packed:packed.size,method:packed===blob ? 0 : DEFLATE,crc:check.checksum()};
    const local=header(entry);
    records.push(header(entry,offset));
    files.push(local,packed);
    offset+=local.length+packed.size;
  }
  return new Blob([...files,directory(records,offset)],{type:"application/zip"});
}

/** Read only the entries the blueprint requests. Recreate both headers from the expected names
 * so a file cannot introduce extra paths, redirects, overlaps or duplicate entries. */
export async function readZip(file:Blob,signal?:AbortSignal) {
  signal?.throwIfAborted();
  const prefix=await file.slice(0,10).arrayBuffer();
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
    const method=view.getUint16(8,true),size=view.getUint32(22,true),packed=view.getUint32(18,true),crc=view.getUint32(14,true);
    if (size>max || packed>file.size-offset || (method===0 ? size!==packed : method!==DEFLATE)) throw damaged();
    const entry={name,size,packed,method,crc};
    records.push(header(entry,offset));
    await check(header(entry));
    if (offset+packed>file.size) throw damaged();
    const part=file.slice(offset,offset+packed);
    offset+=packed;
    return inflate(part,entry,signal);
  }
  async function next(name:string) {
    return (await file.slice(offset+30,offset+30+name.length).text())===name;
  }
  async function finish() {
    const end=directory(records,offset);
    if (file.size!==offset+end.size) throw damaged();
    await check(new Uint8Array(await end.arrayBuffer()));
  }
  // The earlier stored format predates portable user models. Keep those references readable.
  const legacy=prefix.byteLength>=10 && new DataView(prefix).getUint16(8,true)===0;
  return {take,finish,next,legacy};
}
