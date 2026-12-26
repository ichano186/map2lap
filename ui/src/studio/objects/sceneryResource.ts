import {getResource,packResource,unpackResource} from "../files/resources";
import {SCENERY_NAMES,type SceneryLayer} from "../fastDesign";
import type {Hulls,Kit,Paint,Part} from "../model";
import type {Placement} from "../scenery";
import type {ModelSize} from "../sceneryCatalog";
import type {GroundPoint} from "../terrainField";
import {frame} from "./frame";
import {admit,guestKey} from "./glbModel";
import {fetchGuest} from "./modelStore";
import {shapeWriter,shapeReader,type Shapes,type Piece} from "./shapeBank";
import type {Origin} from "./shapeParts";
import type {ModelRef} from "./objects";

/** Semantic generator categories. Earlier project packs stored these in the variant. */
export const guardKind=(kind?:string)=>kind==="fence" || kind==="retaining wall" || kind==="guardrail" || kind==="parapet";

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
export interface SceneResource extends Instances,Pick<Kit,"models"|"sheets"> {refs:SceneRef[];road?:Float32Array}

interface Item extends Omit<SceneModel,"parts"|"hulls"> {parts?:Piece[];wall?:Piece[];kerb?:Piece[];gravel?:Piece[]}
interface Table {format:"scenery";version:1|2|3;shapes?:Shapes;items:Item[];sheets:string[];paints:Paint[]}

const broken=()=>new Error("This blueprint has damaged scenery.");
const id=/^(?:[0-9a-f]{64}|map2lap\/[a-zA-Z0-9_][\w.-]*)$/;

/** The largest instance loses the least relative precision to a fixed grid. Use it as the
 * template for smaller copies, preserving the original model and placement indices. Pure. */
function largestFirst(models:SceneModel[]) {
  return models.map(({parts},i)=>{
    let radius=0;
    for (const {position:v} of parts ?? []) for (let j=0;j<v.length;j+=3) {
      radius=Math.max(radius,v[j]*v[j]+v[j+1]*v[j+1]+v[j+2]*v[j+2]);
    }
    return {i,radius};
  }).sort((a,b)=>b.radius-a.radius);
}

/** One indexed geometry bank and one picture per material sheet. Parts are in model-local metres. */
export function packScene({models,sheets,keys,poses}:Instances & {models:SceneModel[];sheets:Kit["sheets"]},points?:GroundPoint[]) {
  const bank=shapeWriter(),paints=new Map<Paint,number>();
  const origins:Origin[]=[];
  keys.forEach((id,i)=>{
    const at=i*POSE_SIZE;
    origins[id] ??= [poses[at],poses[at+1],poses[at+2],poses[at+3]];
  });
  const piece=(part:Part,origin:Origin|undefined,family:string):Piece=>{
    const {material}=part;
    if (!paints.has(material)) paints.set(material,paints.size);
    return bank.write(part,paints.get(material)!,origin,family);
  };
  const items:Item[]=[];
  for (const {i} of largestFirst(models)) {
    const {parts,hulls,...meta}=models[i], write=(part:Part)=>piece(part,origins[i],meta.variant ?? meta.name);
    items[i]={...meta,parts:parts?.map(write),wall:hulls?.wall?.map(write),kerb:hulls?.kerb?.map(write),gravel:hulls?.gravel?.map(write)};
  }
  const {blocks,shapes}=bank.finish();
  // Only the two road edges at each row are needed to distinguish new intrusions from existing ones.
  if (points) {
    const road=new Float32Array(3*points.length);
    points.forEach(({x,h,z},i)=>road.set([x,h,z],3*i));
    blocks.push(new Blob([road]));
  }
  const table:Table={format:"scenery",version:points ? 3 : 2,shapes,items,sheets:Object.keys(sheets).sort(),paints:[...paints.keys()]};
  return packResource(table,[new Blob([keys as Uint32Array<ArrayBuffer>,poses as Float32Array<ArrayBuffer>]),...table.sheets.map(name=>sheets[name]),...blocks]);
}

/** A straight box around the local mesh including its foot below ground. Pure. */
export function bounds(parts:Part[]):ModelSize {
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

/** Conservative distance to any corner, including a separate, wider collision hull. Pure. */
const radius=({size,middle}:ModelSize)=>Math.hypot(...size.map((d,i)=>d/2+Math.abs(middle![i])));

/** Resource-relative names are private to the pack, including the night masks and normal maps. Pure. */
function paintOf(paint:Paint,files:Map<string,string>):Paint {
  const sheet=(key:string)=>{
    const value=files.get(key);
    if (!value) throw broken();
    return value;
  };
  const {texture,normalMap,night,facade,flow}=paint;
  if (flow && (!texture || flow.kind!=="water" && flow.kind!=="foam")) throw broken();
  return {...paint,...texture && {texture:sheet(texture)},...normalMap && {normalMap:sheet(normalMap)},
    ...night?.mask && {night:{...night,mask:sheet(night.mask)}},...flow && {flow:{...flow,waves:sheet(flow.waves)}},
    ...facade && {facade:{...facade,chip:sheet(facade.chip),matte:sheet(facade.matte)}}};
}

/** Unpack the independent models, retaining the shared geometry buffers and blobs. */
export async function decodeScenery(hash:string,blob:Blob,signal?:AbortSignal):Promise<SceneResource> {
  const {info,parts}=await unpackResource<Table>(blob);
  if (info?.format!=="scenery" || ![1,2,3].includes(info.version) || !Array.isArray(info.items) || !Array.isArray(info.paints)
      || !Array.isArray(info.sheets) || info.sheets.length>=parts.length || parts[0].size%(4*(1+POSE_SIZE))) throw broken();
  let road:Float32Array|undefined;
  if (info.version===3) {
    const edges=parts.pop()!;
    // Two XYZ points per row, at least two rows. Four MiB covers over 170,000 rows.
    if (parts.length<=info.sheets.length || edges.size%24 || edges.size<48 || edges.size>4*1024**2) throw broken();
    road=new Float32Array(await edges.arrayBuffer());
    // Keep the same coordinate envelope as a measured road facet. This also keeps spatial cell numbers exact.
    if (!road.every(v=>Math.abs(v)<=1e7)) throw broken();
  }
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
  const current=info.version!==1 && info.shapes && shapeReader(info.shapes,buffers);
  const read=(piece:Piece):Part=>{
    const [index,offset,n,count,material]=piece;
    if (!paints[material]) throw broken();
    if (current) return current(piece,paints[material]);
    if (info.version!==1) throw broken();
    // Version 1 placed all four arrays of a part in one contiguous block.
    const b=buffers[index];
    if (!b || ![offset,n,count].every(Number.isSafeInteger) || offset<0 || n<1 || count<3 ||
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
    const shape=bounds(ready),collision=hulls && bounds([...(hulls.wall ?? []),...(hulls.kerb ?? []),...(hulls.gravel ?? [])]);
    const strip=meta.role==="walk" || meta.role==="rail" || meta.role==="guard"
      || info.version<3 && !tree && !building && !vehicle && !meta.role && guardKind(meta.variant);
    const conform=strip ? {anchors:[],road,radius:Math.max(radius(shape),collision ? radius(collision) : 0)} : undefined;
    models[key]={...shape,tree,parts:[],ready,hulls,conform,
      guest:tree ? undefined : {name:meta.name,solid:!!(solid || wall?.length),building:!!building,vehicle,vegetation:meta.layer==="vegetation",missing:false}};
  });
  const raw=await parts[0].arrayBuffer(), count=raw.byteLength/(4*(1+POSE_SIZE));
  const keys=new Uint32Array(raw,0,count), poses=new Float32Array(raw,count*4);
  for (let i=0;i<count;i++) if (keys[i]>=refs.length || poses[POSE_SIZE*i+4]<=0 || poses[POSE_SIZE*i+7]<=0) throw broken();
  for (let n=0;n<poses.length;n++) if (!Number.isFinite(poses[n])) throw broken();
  const source={models,sheets,refs,keys,poses,road};
  for (let i=0;i<keys.length;i++) models[refs[keys[i]].key]?.conform?.anchors.push(scenePlacement(source,i));
  return source;
}

/** Resolve ordinary library IDs once using Studio's library model loader. */
export async function readScenery(hash:string,signal?:AbortSignal):Promise<SceneResource> {
  const scene=await decodeScenery(hash,await getResource(hash,signal),signal);
  const library=scene.refs.filter(ref=>ref.key===guestKey(ref.id));
  // Match a browser's six concurrent requests to the local server.
  for (let i=0;i<library.length;i+=6) {
    signal?.throwIfAborted();
    await Promise.all(library.slice(i,i+6).map(async ref=>{
      const guest=await fetchGuest(ref);
      if (guest.vegetation) ref.layer="vegetation";
      await admit(scene,guest);
    }));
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
