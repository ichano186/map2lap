import type {ObjectList} from "../../editor/scene/inspect";
import type {Hulls,Paint,Part} from "../model";
import {transformedParts,type Member} from "../transformParts";
import {guardKind,type SceneModel} from "../objects/sceneryResource";
import {STRIDE,type Kn5Mesh} from "./kn5Read";
import type {SceneBuild} from "./sceneBuild";
import {walkPieces} from "./sceneWalks";

export interface SceneMesh {source:Kn5Mesh;vertices:Float32Array;indices:Uint16Array;shown:boolean}
type Spot=[number,number,number];
export type Face=[mesh:number,first:number,count:number];
type Mount=(at:Spot,yaw:number)=>Member;
export type Fittings=Map<string,Map<number,Mount[]>>;
interface Item {kind:string;sort:string;at?:Spot;faces:Face[];role?:SceneModel["role"]; fittings?:Mount[]}
const step=STRIDE/4;
const invalid=()=>new Error("The object list does not match the model geometry.");
const label=(s:string)=>s[0].toUpperCase()+s.slice(1).replaceAll("_"," ");

/** Doors, shop signs and mounted lights belong to the same transform as the building or pole. */
function listed({kinds,sorts,at,parents,faces}:ObjectList,fittings?:Map<number,Mount[]>):Item[] {
  const count=kinds.length, roots=new Map<number,Item>();
  if (at.length!==count || parents.length!==count || faces.length!==count) throw invalid();
  for (let i=0;i<count;i++) if (parents[i]<0) roots.set(i,{kind:kinds[i],sort:sorts?.[i] || kinds[i],at:at[i],faces:[]});
  for (let k=0;k<count;k++) {
    let n=k;
    for (let hops=0;parents[n]>=0;hops++) {
      if (hops>=count) throw invalid();
      n=parents[n];
    }
    const root=roots.get(n);
    if (!root) throw invalid();
    for (const piece of faces[k]) root.faces.push(piece);
    const mounted=fittings?.get(k);
    if (mounted) (root.fittings ??= []).push(...mounted);
  }
  return [...roots.values()];
}

/** Meshes without a picking entry. The start arch, its banner, feet and stripe move together.
 * Walk and rail surfaces share a tile with their hidden physical counterparts. */
function standalone(name:string) {
  // The paint is part of the grid and follows the road independently of the gantry.
  if (name.startsWith("nocol_gate_band_")) return;
  const gate=/^(?:nocol|\d*WALL)_gate_[a-z]+_(start|finish|circuit)/.exec(name);
  if (gate) return {role:"gate",kind:gate[1]+" gate",group:gate[1]};
  const tile=/_(-?\d+)_(-?\d+)(?:_\d+)?$/.exec(name);
  const group=tile ? tile[1]+","+tile[2] : name;
  if (/^(?:nocol|\d*KERB)_walk(?:col)?_/.test(name)) return {role:"walk",kind:"sidewalk",group};
  if (/^nocol_(water|foam)_/.test(name)) return {role:"water",kind:"water",group};
  if (/^(?:nocol|\d*(?:WALL|GRAVEL))_rail(?:col)?_/.test(name)) return {role:"rail",kind:"railway",group};
  if (/^(?:nocol|\d*WALL)_guardrail(?:col)?_/.test(name)) return {role:"guard",kind:"guardrail",group};
  if (/^nocol_fence_sub_/.test(name)) return {role:"guard",kind:"fence",group};
}
function others(meshes:readonly SceneMesh[],used:Set<number>):Item[] {
  const groups=new Map<string,Item>();
  meshes.forEach(({source,indices},index)=>{
    if (used.has(index)) return;
    const match=standalone(source.name);
    if (!match) return;
    const key=match.kind+"/"+match.group;
    if (!groups.has(key)) groups.set(key,{kind:match.kind,sort:match.kind,role:match.role as Item["role"],faces:[]});
    groups.get(key)!.faces.push([index,0,indices.length/3]);
  });
  return [...groups.values()].flatMap(item=>item.role==="walk" ? walkPieces(meshes,item.faces).map(faces=>({...item,faces})) : item);
}

/** Walk all live indexed faces, omitting collapsed triangles that mark a deleted object. */
function visit(meshes:readonly SceneMesh[],faces:Face[],take:(i:number,v:Float32Array,a:number,b:number,c:number)=>void) {
  for (const [i,first,count] of faces) {
    const mesh=meshes[i];
    if (!mesh || ![first,count].every(Number.isSafeInteger) || first<0 || count<0 || first+count>mesh.indices.length/3) throw invalid();
    const {indices:t,vertices:v}=mesh;
    for (let k=3*first;k<3*(first+count);k+=3) {
      const a=t[k],b=t[k+1],c=t[k+2];
      if (a!==b && a!==c && b!==c) take(i,v,a,b,c);
    }
  }
}

// Subtract a whole metre towards zero to retain the precision of world coordinates
// even for a tile that straddles the origin or sea level.
const wholeMetres=(lo:number,hi:number)=>lo>0 ? Math.floor(lo) : hi<0 ? Math.ceil(hi) : 0;

/** Prefer the middle as a pivot. Near zero that subtraction can cost a wheel contact
 * its last bits, so use a whole-metre offset on any affected axis. Pure. */
function walkOrigin(meshes:readonly SceneMesh[],faces:Face[],lo:Spot,hi:Spot) {
  const at:Spot=[Math.fround((lo[0]+hi[0])/2),lo[1],Math.fround((lo[2]+hi[2])/2)];
  visit(meshes,faces,(_,v,a,b,c)=>{
    for (const i of [a,b,c]) for (let d=0;d<3;d++) {
      const value=v[i*step+d];
      if (Math.fround(Math.fround(value-at[d])+at[d])!==value) at[d]=wholeMetres(lo[d],hi[d]);
    }
  });
  // Keeping the street axes also preserves the original normals.
  return {at,yaw:0};
}

/** Find the common direction of vertical walls. Four times their angle treats perpendicular
 * walls as parallel. A local model keeps the inverse rotation so the world geometry is unchanged. */
function origin(item:Item,meshes:readonly SceneMesh[]) {
  let x=0,z=0;
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity,minH=Infinity,maxH=-Infinity;
  visit(meshes,item.faces,(_,v,ia,ib,ic)=>{
    const a=ia*step,b=ib*step,c=ic*step;
    if (!item.at) {
      minX=Math.min(minX,v[a],v[b],v[c]); maxX=Math.max(maxX,v[a],v[b],v[c]);
      minH=Math.min(minH,v[a+1],v[b+1],v[c+1]);
      minZ=Math.min(minZ,v[a+2],v[b+2],v[c+2]); maxZ=Math.max(maxZ,v[a+2],v[b+2],v[c+2]);
    }
    if (item.role==="water" || item.role==="walk") { maxH=Math.max(maxH,v[a+1],v[b+1],v[c+1]); return; }
    const dx=v[b]-v[a],dy=v[b+1]-v[a+1],dz=v[b+2]-v[a+2];
    const ux=v[c]-v[a],uy=v[c+1]-v[a+1],uz=v[c+2]-v[a+2];
    const nx=dy*uz-dz*uy,nz=dx*uy-dy*ux,ny=dz*ux-dx*uz, flat=Math.hypot(nx,nz);
    // Flat surfaces and pitched roofs carry little information about the walls.
    if (flat<=5*Math.abs(ny)) return;
    const p=(nx*nx-nz*nz)/flat, q=2*nx*nz/flat;
    x+=(p*p-q*q)/flat;
    z+=2*p*q/flat;
  });
  if (item.role==="water") {
    return {at:[(minX+maxX)/2,wholeMetres(minH,maxH),(minZ+maxZ)/2] as Spot,yaw:0};
  }
  if (item.role==="walk") return walkOrigin(meshes,item.faces,[minX,minH,minZ],[maxX,maxH,maxZ]);
  const at:Spot=item.at ?? [(minX+maxX)/2,minH,(minZ+maxZ)/2];
  // Localise against the exact pose Studio stores. Using an unrounded origin would shift a distant
  // model by a fraction of a millimetre when its float32 placement is applied again.
  return {at:at.map(Math.fround) as Spot,yaw:Math.fround(-Math.atan2(z,x)/4) || 0};
}

/** Extract each vertex once per part. Vertices of different parts in the original atlas
 * can occupy exactly the same place with different UVs or normals. */
export function localPart(meshes:readonly SceneMesh[],faces:Face[],material:Paint,[x,h,z]:Spot,yaw:number):Part|null {
  const positions:number[]=[],normals:number[]=[],uv:number[]=[],indices:number[]=[],seen=new Map<number,number>();
  const co=Math.cos(yaw),si=Math.sin(yaw);
  const corner=(mesh:number,v:Float32Array,vertex:number)=>{
    const key=mesh*65536+vertex; // Local KN5 indices have 16 bits.
    let index=seen.get(key);
    if (index===undefined) {
      const a=vertex*step;
      if (a+7>=v.length) throw invalid();
      index=positions.length/3;
      seen.set(key,index);
      const dx=v[a]-x,dz=v[a+2]-z;
      positions.push(co*dx-si*dz,v[a+1]-h,si*dx+co*dz);
      normals.push(co*v[a+3]-si*v[a+5],v[a+4],si*v[a+3]+co*v[a+5]);
      uv.push(v[a+6],v[a+7]);
    }
    indices.push(index);
  };
  visit(meshes,faces,(i,v,a,b,c)=>{ corner(i,v,a);corner(i,v,b);corner(i,v,c); });
  return indices.length ? {position:Float32Array.from(positions),normal:Float32Array.from(normals),uv:Float32Array.from(uv),indices:Uint32Array.from(indices),material} : null;
}

function build(scene:SceneBuild,item:Item,meshes:readonly SceneMesh[],paint:(index:number)=>Paint) {
  const {at,yaw}=origin(item,meshes);
  const groups=new Map<string,Face[]>();
  for (const face of item.faces) {
    const {source,shown}=meshes[face[0]];
    const surface=/^\d*WALL_/.test(source.name) ? "wall" : /^\d*KERB_/.test(source.name) ? "kerb" : /^\d*GRAVEL_/.test(source.name) ? "gravel" : "";
    const key=(shown ? source.material : "")+"/"+surface;
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key)!.push(face);
  }
  const parts:Part[]=[],hulls:Hulls={};
  for (const [key,faces] of groups) {
    const [look,surface]=key.split("/");
    if (!look && !surface) continue;
    const part=localPart(meshes,faces,look ? paint(Number(look)) : {name:"Collision"},at,yaw);
    if (!part) continue;
    if (look) parts.push(part);
    if (surface) (hulls[surface as keyof Hulls] ??= []).push(part);
  }
  if (!parts.length) return;
  if (item.fittings) parts.push(...transformedParts(item.fittings.map(mount=>mount(at,yaw))));
  const {kind,sort}=item,building=kind==="house" || kind==="gas station";
  const role=item.role ?? (guardKind(kind) ? "guard" : undefined);
  const layer=building ? "buildings" : kind==="rock" ? "rocks" : kind==="tree" || kind==="bush" ? "vegetation" : "props";
  const index=scene.model({name:label(sort),layer,variant:sort,building,role,parts,hulls});
  scene.place(index,...at,yaw);
}

/** Convert the full object index on import. Mesh numbers must refer to the unfiltered KN5. */
export function buildModels(scene:SceneBuild,objects:Record<string,ObjectList>,meshes:readonly SceneMesh[],paint:(index:number)=>Paint,fittings?:Fittings) {
  const used=new Set<number>();
  for (const tile of Object.keys(objects)) for (const item of listed(objects[tile],fittings?.get(tile))) {
    for (const [index] of item.faces) used.add(index);
    build(scene,item,meshes,paint);
  }
  for (const item of others(meshes,used)) build(scene,item,meshes,paint);
}
