import {fetchBytes, fetchJson} from "../../editor/scene/requests";
import type {ObjectList} from "../../editor/scene/inspect";
import type {Layout} from "../layout";
import {localBlueprint} from "../files/resources";
import {checkProjectSize,decode} from "../project";

/** One file of a track, read in pieces. A Blob is one too. */
export interface TrackFile {
  readonly size:number;
  slice(from?:number,to?:number):TrackFile;
  arrayBuffer():Promise<ArrayBuffer>;
}
/** A finished track as Studio reads it. handedOn: the files that its export takes along. objects: the build's list of single objects, by KN5 mesh number and triangle. */
export interface TrackSource {name:string; files:Map<string,TrackFile>; handedOn:Set<string>; objects:Record<string,ObjectList>; licenses?:string[]}

export const readText=async(file:TrackFile|undefined)=>file ? new TextDecoder().decode(await file.arrayBuffer()) : "";

/** The drawing that Studio made a track from, or null: a track from the map has none, and that of an opened one does not hold its land. Neither
 * does a drawing know what the Editor saved later. */
export async function drawingOf({files}:TrackSource,missingGround?:()=>void):Promise<Layout|null> {
  if ([...files.keys()].some(path=>path.startsWith("data/map2lap_editor/"))) return null;
  let plan:Layout;
  try {
    const file=files.get("data/studio.m2l.json");
    if (!file) return null;
    checkProjectSize(file.size);
    plan=decode(await readText(file));
  } catch { return null; }
  if ("source" in plan) return null;
  // A valid embedded Blueprint with missing files must never fall back to another conversion.
  return localBlueprint(plan,undefined,missingGround);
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
  const {files,objects,licenses}=await fetchJson<{files:{path:string; size:number; revision:string; handed_on:boolean}[]; objects:Record<string,ObjectList>; licenses?:string[]}>(url,signal);
  return {name,objects,licenses,handedOn:new Set(files.filter(f=>f.handed_on).map(f=>f.path)),files:new Map(files.map(({path,size,revision})=>
    [path,new InstalledFile(`${url}/file?path=${encodeURIComponent(path)}&r=${revision}`,signal,0,size)]))};
}
