import {strToU8, Zip, ZipDeflate, ZipPassThrough} from "fflate";
import type {TrackFile} from "../import/files";
import {kn5Pieces, type Kn5Track} from "./kn5Pack";

/** An ordinary ZIP counts its bytes in 32 bits. */
const LIMIT=2**32-1;
/** Files of an installed track are read in pieces of this size. */
const PIECE=8<<20;

/** The name of a drawing as a file name. Pure. */
export const slug=(name:string)=>name.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
  .replace(/[^a-z0-9]+/g,"_").slice(0,48).replace(/^_+|_+$/g,"") || "track";
/** The folder in Assetto Corsa of a track that Studio exports. Pure. */
export const acFolder=(name:string)=>"m2l_studio_"+slug(name);

/** The ZIP of one track folder. Finished pieces go straight into the browser's blob store, so a long track never lies in memory twice.
 * progress: hears how many bytes went in. */
export function archive(name:string,progress:(bytes:number)=>void=()=>{}) {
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
  const entry=(path:string,packed:boolean)=>{
    const filename="content/tracks/"+name+"/"+path, made=packed ? new ZipDeflate(filename,{level:1}) : new ZipPassThrough(filename);
    zip.add(made);
    return made;
  };
  function add(path:string,data:string|Uint8Array) {
    const bytes=typeof data==="string" ? strToU8(data) : data, step=1024**2, file=entry(path,!path.endsWith(".png"));
    for (let i=0;i<bytes.length;i+=step) { file.push(bytes.subarray(i,i+step),i+step>=bytes.length); }
    if (!bytes.length) file.push(bytes,true);
    progress(bytes.length);
  }
  /** Files that already lie on this computer, or a KN5 with their pictures in it. They go in as they are. */
  async function stream(path:string,parts:Iterable<Uint8Array|TrackFile>) {
    const file=entry(path,false);
    for (const part of parts) for (let at=0, n=part instanceof Uint8Array ? 1 : part.size;at<n;at+=PIECE) {
      const piece=part instanceof Uint8Array ? part : new Uint8Array(await part.slice(at,Math.min(n,at+PIECE)).arrayBuffer());
      file.push(piece);
      progress(piece.length);
    }
    file.push(new Uint8Array(0),true);
  }
  return {add,stream,kn5:(path:string,track:Kn5Track)=>stream(path,kn5Pieces(track)),
    finish:()=>{ zip.end(); flush(); return new Blob(chunks,{type:"application/zip"}); }};
}
