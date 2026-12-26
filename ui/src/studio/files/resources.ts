/** A blueprint references immutable packs of models or pictures by the digest of their bytes. */
export interface Resources {scenery?:string; ground?:string; road?:string}
const idOf=(value:unknown):value is string=>typeof value==="string" && /^[a-f0-9]{64}$/.test(value);
export function validResources(value:unknown):value is Resources {
  if (!value || typeof value!=="object" || Array.isArray(value)) return false;
  const entries=Object.entries(value);
  return entries.length>0 && entries.every(([name,id])=>(name==="scenery" || name==="ground" || name==="road") && idOf(id));
}

// Blob workers have no base URL for a relative fetch.
const address=()=>(globalThis.location?.origin ?? "")+"/api/studio/resources";
const headers={"Content-Type":"application/x-map2lap-resource"};
const invalid=()=>new Error("This blueprint has a damaged project resource.");

async function request(path:string,options:RequestInit) {
  const response=await fetch(address()+path,{...options,headers:{...headers,...options.headers}});
  if (!response.ok) {
    if (path && response.status===404) throw new Error("A project file is missing from this computer. To edit this track, open its Blueprint file (.m2l.zip).");
    const {error}=await response.json().catch(()=>({})) as {error?:string};
    throw new Error(error ?? "Map2Lap could not open the project resource.");
  }
  return response;
}

/** Store a complete pack atomically. The server hashes during the write to avoid a second copy in the worker. */
export async function putResource(blob:Blob,signal?:AbortSignal,expected?:string):Promise<string> {
  if (expected!==undefined && !idOf(expected)) throw invalid();
  const headers=expected ? {"X-Studio-Resource":expected} : undefined;
  const {id}=await (await request("",{method:"POST",body:blob,signal,headers})).json();
  if (!idOf(id) || expected && id!==expected) throw invalid();
  return id;
}

/** Load one of the blueprint's packs without copying it into the JavaScript heap. */
export async function getResource(id:string,signal?:AbortSignal):Promise<Blob> {
  if (!idOf(id)) throw invalid();
  return (await request("/"+id,{signal})).blob();
}

/** Before opening a loose JSON or exporting a scene, check the local packs without transferring
 * their contents. An ordinary drawing without external files can still be used offline. */
export async function requireResources(resources?:Resources,signal?:AbortSignal) {
  if (!resources) return;
  await Promise.all([...new Set(Object.values(resources))].map(async id=>{
    if (!idOf(id)) throw invalid();
    await request("/"+id+"/status",{cache:"no-store",signal});
  }));
}

// "M2R1", followed by the byte length of the UTF-8 table. Keep the table itself bounded on damaged files.
// The large binary geometry, matrices and pictures follow the table in order.
const MAGIC=0x3152324d, LIMIT=64*1024**2;
export function packResource<T>(info:T,parts:readonly Blob[]):Blob {
  const table=new Blob([JSON.stringify({info,parts:parts.map(p=>[p.size,p.type])})]);
  if (table.size>LIMIT) throw new Error("Too many entries in a project resource.");
  return new Blob([new Uint32Array([MAGIC,table.size]),table,...parts],{type:"application/octet-stream"});
}

/** Read the table once. Each slice remains a Blob until its owner needs pixels or geometry. */
export async function unpackResource<T>(blob:Blob):Promise<{info:T;parts:Blob[]}> {
  if (blob.size<8) throw invalid();
  const [signature,length]=new Uint32Array(await blob.slice(0,8).arrayBuffer());
  let at=8+length;
  if (signature!==MAGIC || length>LIMIT || at>blob.size) throw invalid();
  const table=JSON.parse(await blob.slice(8,at).text()) as {info:T;parts:unknown[]};
  if (!Array.isArray(table?.parts)) throw invalid();
  const parts=table.parts.map(entry=>{
    if (!Array.isArray(entry) || entry.length!==2) throw invalid();
    const [size,type]=entry;
    if (!Number.isSafeInteger(size) || size<0 || at+size>blob.size || typeof type!=="string") throw invalid();
    const part=blob.slice(at,at+size,type);
    at+=size;
    // Some Blob implementations inherit the outer MIME type for an empty type.
    return part.type===type ? part : new Blob([part],{type});
  });
  if (at!==blob.size) throw invalid();
  return {info:table.info,parts};
}
