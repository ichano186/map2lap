import {fetchBytes, fetchJson} from "../../editor/scene/requests";
import type {ObjectList} from "../../editor/scene/inspect";

/** One file of a track, read in pieces. A Blob is one too. */
export interface TrackFile {
  readonly size:number;
  slice(from?:number,to?:number):TrackFile;
  arrayBuffer():Promise<ArrayBuffer>;
}
/** A finished track as Studio reads it. objects: the build's list of single objects, by KN5 mesh number and triangle. */
export interface TrackSource {name:string; files:Map<string,TrackFile>; objects:Record<string,ObjectList>}

export const readText=async(file:TrackFile|undefined)=>file ? new TextDecoder().decode(await file.arrayBuffer()) : "";
/** Large files travel in pieces, so an export never holds a whole KN5 twice. */
const PIECE=8<<20;
export async function* pieces(file:TrackFile) {
  for (let at=0;at<file.size;at+=PIECE) yield new Uint8Array(await file.slice(at,Math.min(file.size,at+PIECE)).arrayBuffer());
}

/** A file of an installed track on this computer's server. The revision refuses bytes of a track rebuilt in the meantime. */
class InstalledFile implements TrackFile {
  constructor(private readonly url:string,private readonly signal:AbortSignal,private readonly from:number,private readonly to:number) {}
  get size() { return this.to-this.from; }
  slice(from=0,to=this.size) {
    const at=(n:number)=>this.from+Math.min(this.size,Math.max(0,n));
    return new InstalledFile(this.url,this.signal,at(from),Math.max(at(from),at(to)));
  }
  arrayBuffer() { return this.size ? fetchBytes(`${this.url}&from=${this.from}&to=${this.to}`,this.signal) : Promise.resolve(new ArrayBuffer(0)); }
}

/** What Assetto Corsa has installed of a track. Its files are only read. */
export async function installedTrack(name:string,signal:AbortSignal=new AbortController().signal):Promise<TrackSource> {
  const url="/api/studio/track/"+encodeURIComponent(name);
  const {files,objects}=await fetchJson<{files:{path:string; size:number; revision:string}[]; objects:Record<string,ObjectList>}>(url,signal);
  return {name,objects,files:new Map(files.map(({path,size,revision})=>
    [path,new InstalledFile(`${url}/file?path=${encodeURIComponent(path)}&r=${revision}`,signal,0,size)]))};
}
