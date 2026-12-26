import {getResource,packResource,unpackResource} from "../files/resources";
import {SCENERY_NAMES,type SceneryLayer} from "../fastDesign";
import type {Hulls,Kit,Paint,Part} from "../model";
import type {Placement} from "../scenery";
import type {ModelSize} from "../sceneryCatalog";
import {frame} from "./frame";
import {admit,guestKey} from "./glbModel";
import {fetchGuest} from "./modelStore";
import type {ModelRef} from "./objects";

interface Description {
  name:string; layer:SceneryLayer; variant?:string;
  role?:"gate"|"water"|"walk"|"rail"|"guard";
}
/** The first distribution of a project. A model comes from the library or carries local geometry once. */
export interface SceneModel extends Description {
  library?:string; tree?:ModelSize["tree"]; vehicle?:boolean; building?:boolean; solid?:boolean; parts?:Part[]; hulls?:Hulls;
}
export interface SceneRef extends ModelRef,Description {key:string;tree?:string}
/** The model index, then x, height, z, turn, scale, tilt, lean and relative width. Angles in radians. */
interface Instances {keys:Uint32Array;poses:Float32Array}
export const POSE_SIZE=8;
export interface SceneResource extends Instances,Pick<Kit,"models"|"sheets"> {refs:SceneRef[]}

type Piece=[block:number,offset:number,vertices:number,indices:number,material:number];
interface Item extends Omit<SceneModel,"parts"|"hulls"> {parts?:Piece[];wall?:Piece[];kerb?:Piece[];gravel?:Piece[]}
interface Table {format:"scenery";version:1;items:Item[];sheets:string[];paints:Paint[]}

// Limit the largest allocation while unpacking many small models. A larger part gets its own block.
const BLOCK=8*1024**2;
const broken=()=>new Error("This blueprint has damaged scenery.");
const id=/^(?:[0-9a-f]{64}|map2lap\/[a-zA-Z0-9_][\w.-]*)$/;

/** One indexed geometry bank and one picture per material sheet. Parts are in model-local metres. */
export function packScene({models,sheets,keys,poses}:Instances & {models:SceneModel[];sheets:Kit["sheets"]}) {
  const blocks:Blob[]=[], paints=new Map<Paint,number>();
  let group:BlobPart[]=[], length=0;
  const flush=()=>{ if (length) blocks.push(new Blob(group)); group=[]; length=0; };
  const write=({position,normal,uv,indices,material}:Part):Piece=>{
    const bytes=position.byteLength+normal.byteLength+uv.byteLength+indices.byteLength;
    if (length+bytes>BLOCK) flush();
    if (!paints.has(material)) paints.set(material,paints.size);
    const piece:Piece=[blocks.length,length,position.length/3,indices.length,paints.get(material)!];
    group.push(position as Float32Array<ArrayBuffer>,normal as Float32Array<ArrayBuffer>,
      uv as Float32Array<ArrayBuffer>,indices as Uint32Array<ArrayBuffer>);
    length+=bytes;
    return piece;
  };
  const items=models.map(({parts,hulls,...meta}):Item=>({...meta,parts:parts?.map(write),wall:hulls?.wall?.map(write),kerb:hulls?.kerb?.map(write),gravel:hulls?.gravel?.map(write)}));
  flush();
  const table:Table={format:"scenery",version:1,items,sheets:Object.keys(sheets).sort(),paints:[...paints.keys()]};
  return packResource(table,[new Blob([keys as Uint32Array<ArrayBuffer>,poses as Float32Array<ArrayBuffer>]),...table.sheets.map(name=>sheets[name]),...blocks]);
}

/** A straight box around the local mesh including its foot below ground. Pure. */
function bounds(parts:Part[]):ModelSize {
  const low=[Infinity,Infinity,Infinity], high=[-Infinity,-Infinity,-Infinity];
  for (const {position,indices} of parts) {
    for (let k=0;k<indices.length;k++) if (indices[k]*3>=position.length) throw broken();
    for (let i=0;i<position.length;i+=3) for (let j=0;j<3;j++) {
      low[j]=Math.min(low[j],position[i+j]);
      high[j]=Math.max(high[j],position[i+j]);
    }
  }
  if (![...low,...high].every(Number.isFinite)) throw broken();
  return {bottom:low[1],size:low.map((v,k)=>high[k]-v) as ModelSize["size"],middle:low.map((v,k)=>(high[k]+v)/2)};
}

/** Resource-relative names are private to the pack, including the night masks and normal maps. Pure. */
function paintOf(paint:Paint,files:Map<string,string>):Paint {
  const sheet=(key:string)=>{
    const value=files.get(key);
    if (!value) throw broken();
    return value;
  };
  const {texture,normalMap,night,facade}=paint;
  return {...paint,...texture && {texture:sheet(texture)},...normalMap && {normalMap:sheet(normalMap)},
    ...night?.mask && {night:{...night,mask:sheet(night.mask)}},...facade && {facade:{...facade,chip:sheet(facade.chip),matte:sheet(facade.matte)}}};
}

/** Unpack the independent models, retaining the shared geometry buffers and blobs. */
export async function decodeScenery(hash:string,blob:Blob,signal?:AbortSignal):Promise<SceneResource> {
  const {info,parts}=await unpackResource<Table>(blob);
  if (info?.format!=="scenery" || info.version!==1 || !Array.isArray(info.items) || !Array.isArray(info.paints)
      || !Array.isArray(info.sheets) || info.sheets.length>=parts.length || parts[0].size%(4*(1+POSE_SIZE))) throw broken();
  const prefix="project/"+hash+"/", refs:SceneRef[]=[], models:Kit["models"]={}, sheets:Kit["sheets"]={};
  const files=new Map<string,string>();
  info.sheets.forEach((name,i)=>{
    const key=prefix+"picture/"+i;
    files.set(name,key);
    sheets[key]=parts[1+i];
  });
  const paints=info.paints.map(p=>paintOf(p,files)), buffers:ArrayBuffer[]=[];
  for (let i=1+info.sheets.length;i<parts.length;i++) {
    signal?.throwIfAborted();
    buffers.push(await parts[i].arrayBuffer());
  }
  const read=([index,offset,n,count,material]:Piece):Part=>{
    const b=buffers[index];
    if (!b || !paints[material] || ![offset,n,count].every(Number.isSafeInteger) || offset<0 || n<1 || count<3 ||
        count%3 || offset+32*n+4*count>b.byteLength) throw broken();
    return {position:new Float32Array(b,offset,3*n),normal:new Float32Array(b,offset+12*n,3*n),uv:new Float32Array(b,offset+24*n,2*n),
      indices:new Uint32Array(b,offset+32*n,count),material:paints[material]};
  };
  info.items.forEach(({library,parts,wall,kerb,gravel,building,vehicle,solid,tree,...meta},i)=>{
    if (!Object.hasOwn(SCENERY_NAMES,meta.layer) || typeof meta.name!=="string") throw broken();
    if (library!==undefined) {
      if (typeof library!=="string" || !id.test(library) || parts) throw broken();
      refs.push({...meta,id:library,key:guestKey(library)});
      return;
    }
    if (!parts?.length || tree && (!/^[a-z][a-z0-9_]*$/.test(tree.name) || !Number.isFinite(tree.width) || tree.width<=0)) throw broken();
    const key=(tree ? "tree/" : "")+prefix+i, ready=parts.map(read);
    refs.push({...meta,id:key,key,...tree && {tree:tree.name}});
    const hulls=wall || kerb || gravel ? {wall:wall?.map(read),kerb:kerb?.map(read),gravel:gravel?.map(read)} : undefined;
    if (hulls) bounds([...(hulls.wall ?? []),...(hulls.kerb ?? []),...(hulls.gravel ?? [])]);
    models[key]={...bounds(ready),tree,parts:[],ready,hulls,
      guest:tree ? undefined : {name:meta.name,solid:!!(solid || wall?.length),building:!!building,vehicle,missing:false}};
  });
  const raw=await parts[0].arrayBuffer(), count=raw.byteLength/(4*(1+POSE_SIZE));
  const keys=new Uint32Array(raw,0,count), poses=new Float32Array(raw,count*4);
  for (let i=0;i<count;i++) if (keys[i]>=refs.length || poses[POSE_SIZE*i+4]<=0 || poses[POSE_SIZE*i+7]<=0) throw broken();
  for (let n=0;n<poses.length;n++) if (!Number.isFinite(poses[n])) throw broken();
  return {models,sheets,refs,keys,poses};
}

/** Resolve ordinary library IDs once using Studio's library model loader. */
export async function readScenery(hash:string,signal?:AbortSignal):Promise<SceneResource> {
  const scene=await decodeScenery(hash,await getResource(hash,signal),signal);
  const library=scene.refs.filter(ref=>ref.key===guestKey(ref.id));
  // Match a browser's six concurrent requests to the local server.
  for (let i=0;i<library.length;i+=6) {
    signal?.throwIfAborted();
    await Promise.all(library.slice(i,i+6).map(async ref=>admit(scene,await fetchGuest(ref))));
  }
  return scene;
}

/** One placement for the normal preview and export. Tree widths belong to the editable model variant. Pure. */
export function scenePlacement({keys,poses,refs}:SceneResource,index:number):Placement {
  const {key,layer}=refs[keys[index]], k=index*POSE_SIZE;
  const x=poses[k], h=poses[k+1], z=poses[k+2], yaw=poses[k+3], scale=poses[k+4], tilt=poses[k+5], lean=poses[k+6];
  const base:Placement={key,layer,x,h,z,yaw,scale};
  if (tilt || lean) base.pose=[...frame(yaw,tilt,lean).flatMap((v,i)=>i%3===2 ? [v*scale,0] : [v*scale]),x,h,z,1];
  return base;
}
