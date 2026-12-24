import {strToU8, Zip, ZipPassThrough, type ZipInputFile} from "fflate";
import type {TrackFile} from "../import/files";
import {share, type Team} from "../team";
import {kn5Pieces, type Kn5Track} from "./kn5Pack";
import {joinedCrc, LAST_BLOCK, squeezed, type Squeezed} from "./squeeze";

/** An ordinary ZIP counts its bytes in 32 bits. */
const LIMIT=2**32-1;
/** Files of an installed track are read in pieces of this size. */
const PIECE=8<<20;
/** A large file is packed in parts of this size, which a team does at once. */
const PART=2<<20;

/** The name of a drawing as a file name. Pure. */
export const slug=(name:string)=>name.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
  .replace(/[^a-z0-9]+/g,"_").slice(0,48).replace(/^_+|_+$/g,"") || "track";
/** The folder in Assetto Corsa of a track that Studio exports. Pure. */
export const acFolder=(name:string)=>"m2l_studio_"+slug(name);

/** The ZIP of one track folder. Finished pieces go straight into the browser's blob store, so a long track never lies in memory twice.
 * progress: hears how many bytes went in. team: packs the parts of large files. */
export function archive(name:string,progress:(bytes:number)=>void=()=>{},team?:Team) {
  const chunks:Blob[]=[];
  let held:Uint8Array<ArrayBuffer>[]=[], size=0, total=0;
  const flush=()=>{ chunks.push(new Blob(held)); held=[]; size=0; };
  const zip=new Zip((error,chunk)=>{
    if (error) throw error;
    held.push(chunk as Uint8Array<ArrayBuffer>);
    total+=chunk.length;
    if (total>LIMIT) throw new Error("This track is larger than the 4 GB that a ZIP can hold.");
    if ((size+=chunk.length)>32<<20) flush();
  });
  const entry=(path:string)=>{
    const made=new ZipPassThrough("content/tracks/"+name+"/"+path);
    zip.add(made);
    return made;
  };
  const large:Promise<void>[]=[];
  /** A packed file, part by part. */
  function packing(path:string) {
    const file={filename:"content/tracks/"+name+"/"+path,compression:8,size:0,crc:0} as ZipInputFile;
    zip.add(file);
    return {
      push({data,crc,size}:Squeezed) {
        file.crc=joinedCrc(file.crc,crc,size);
        file.size+=size;
        file.ondata!(null,data,false);
        progress(size);
      },
      end:()=>file.ondata!(null,Uint8Array.from(LAST_BLOCK),true),
    };
  }
  /** The other files wait in the ZIP until this one is complete. */
  async function spread(path:string,count:number,part:(i:number)=>Uint8Array) {
    const file=packing(path), parts=new Map<number,Squeezed>();
    let next=0;
    await share<Squeezed>(count,{
      task:i=>{ const pack=part(i).slice(); return {message:{pack},transfer:[pack.buffer]}; },
      alone:i=>squeezed(part(i)),
      done:(i,made)=>{
        parts.set(i,made);
        for (let own=parts.get(next);own;own=parts.get(++next)) { parts.delete(next); file.push(own); }
      },
    },team,1);
    file.end();
  }
  function add(path:string,data:string|Uint8Array) {
    const bytes=typeof data==="string" ? strToU8(data) : data;
    if (path.endsWith(".png")) { entry(path).push(bytes,true); progress(bytes.length); return; }
    const count=Math.ceil(bytes.length/PART), part=(i:number)=>bytes.subarray(i*PART,(i+1)*PART);
    if (team && count>4) { large.push(spread(path,count,part)); return; }
    const file=packing(path);
    for (let i=0;i<count;i++) file.push(squeezed(part(i)));
    file.end();
  }
  /** Files that already lie on this computer, or a KN5 with their pictures in it. They go in as they are. */
  async function stream(path:string,parts:Iterable<Uint8Array|TrackFile>) {
    const file=entry(path);
    for (const part of parts) for (let at=0, n=part instanceof Uint8Array ? 1 : part.size;at<n;at+=PIECE) {
      const piece=part instanceof Uint8Array ? part : new Uint8Array(await part.slice(at,Math.min(n,at+PIECE)).arrayBuffer());
      file.push(piece);
      progress(piece.length);
    }
    file.push(new Uint8Array(0),true);
  }
  return {add,stream,kn5:(path:string,track:Kn5Track)=>stream(path,kn5Pieces(track)),
    finish:async()=>{ await Promise.all(large); zip.end(); flush(); return new Blob(chunks,{type:"application/zip"}); }};
}
