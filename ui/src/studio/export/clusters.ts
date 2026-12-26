import {CELL_M} from "../../editor/scene/instanceCells";
import {effect} from "../designEffects";
import type {Mesh,Paint,Part} from "../model";
import type {InstanceCell} from "../sceneryBatches";
import {writeTangent} from "./kn5";

// A quarter of a visibility cell keeps the extra streamed fringe small, especially
// along a steep road where several switchbacks can lie in the same horizontal cell.
const SIZE=CELL_M/4;

/** A tall landmark stays visible at a greater distance than a roadside prop. Pure. */
export function viewRange({radius,minRange,extent}:InstanceCell) {
  return radius+Math.max(minRange ?? 0,Math.min(2200,Math.max(300,extent*22)));
}

/** The columns of the normal matrix, up to a common scale. A reflected model keeps
 * its original frame and face order. Pure. */
function axes(m:Float32Array) {
  const n:number[]=[];
  for (const [a,b] of [[4,8],[8,0],[0,4]]) {
    n.push(m[a+1]*m[b+2]-m[a+2]*m[b+1],m[a+2]*m[b]-m[a]*m[b+2],m[a]*m[b+1]-m[a+1]*m[b],0);
  }
  return m[0]*n[0]+m[1]*n[1]+m[2]*n[2]>0 ? n : undefined;
}

/** Transform one normal or tangent to the shared frame, preserving its original length. */
function direction(out:Float32Array,i:number,m:ArrayLike<number>,x:number,h:number,z:number) {
  const a=m[0]*x+m[4]*h+m[8]*z,b=m[1]*x+m[5]*h+m[9]*z,c=m[2]*x+m[6]*h+m[10]*z;
  const length=Math.sqrt((x*x+h*h+z*z)/(a*a+b*b+c*c)) || 0;
  out[i]=a*length; out[i+1]=b*length; out[i+2]=c*length;
}

interface Member {model:Mesh;cell:InstanceCell;m:Float32Array;n:number[]}
interface Source {part:Part;member:Member}

/** Bring opaque surfaces with one common finish into a single display mesh. The physical
 * shells are written separately from the original, unmodified model list. Pure. */
function combined(material:Paint,sources:Source[]):Part {
  const vertices=sources.reduce((sum,s)=>sum+s.part.position.length/3,0);
  const position=new Float32Array(3*vertices),normal=new Float32Array(3*vertices),uv=new Float32Array(2*vertices);
  const tangent=material.normalMap || sources.some(s=>s.part.tangent) ? new Float32Array(4*vertices) : undefined;
  const indices=new Uint32Array(sources.reduce((sum,s)=>sum+s.part.indices.length,0)), axis=new Float32Array(3);
  let start=0,next=0;
  for (const {part,member:{m,n}} of sources) {
    const {position:p,normal:q}=part;
    uv.set(part.uv,2*start);
    for (let i=0;i<p.length;i+=3) {
      const row=start+i/3;
      for (let k=0;k<3;k++) position[3*row+k]=m[k]*p[i]+m[4+k]*p[i+1]+m[8+k]*p[i+2]+m[12+k];
      direction(normal,3*row,n,q[i],q[i+1],q[i+2]);
      if (tangent) {
        // Derive a missing tangent before rotation so a normal map keeps its local axes.
        writeTangent(axis,0,q[i],q[i+1],part.tangent,i/3);
        direction(tangent,4*row,m,axis[0],axis[1],axis[2]);
        tangent[4*row+3]=part.tangent?.[4*i/3+3] ?? 1;
      }
    }
    for (const index of part.indices) indices[next++]=start+index;
    start+=p.length/3;
  }
  return {position,normal,uv,indices,tangent,material};
}

/** Choose a nearby whole-metre origin on each axis. Subtract towards zero so the
 * local float32 positions can still represent every original world coordinate. Pure. */
function origin(parts:Part[]) {
  const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
  for (const {position:p} of parts) for (let i=0;i<p.length;i++) {
    low[i%3]=Math.min(low[i%3],p[i]);
    high[i%3]=Math.max(high[i%3],p[i]);
  }
  return low.map((x,i)=>x>0 ? Math.floor(x) : high[i]<0 ? Math.ceil(high[i]) : 0);
}

function joined(members:Member[]):Mesh {
  const pieces=new Map<Paint,Source[]>();
  for (const member of members) for (const part of member.model.parts) {
    if (!pieces.has(part.material)) pieces.set(part.material,[]);
    pieces.get(part.material)!.push({member,part});
  }
  const parts=Array.from(pieces,([paint,sources])=>combined(paint,sources)), at=origin(parts);
  for (const {position:p} of parts) for (let i=0;i<p.length;i++) p[i]-=at[i%3];
  const matrices=Float32Array.of(1,0,0,0,0,1,0,0,0,0,1,0,...at,1);
  const mid=(k:"x"|"h"|"z")=>{
    const values=members.map(({cell})=>cell[k]);
    return (Math.min(...values)+Math.max(...values))/2;
  };
  const x=mid("x"),h=mid("h"),z=mid("z");
  let radius=0,extent=0,minRange=0;
  // Enclose every original visibility sphere, including minimum distances of landmarks.
  for (const {cell:c} of members) {
    radius=Math.max(radius,c.radius+Math.hypot(c.x-x,c.h-h,c.z-z));
    extent=Math.max(extent,c.extent);
    minRange=Math.max(minRange,c.minRange ?? 0);
  }
  return {name:"Scenery",parts,matrices,cells:[{x,h,z,radius,extent,minRange,start:0,count:1}]};
}

/** Merge nearby, once-used static visuals at export only. Animated meshes, rooms,
 * lights, transparent faces and instanced assets retain their independent frames. Pure. */
export function* cluster(models:Mesh[]):Generator<Mesh> {
  const groups=new Map<string,Member[]>();
  for (const model of models) {
    const {parts,matrices:m,cells}=model;
    if (m?.length!==16 || cells?.length!==1 || cells[0].count!==1 || cells[0].extent>SIZE || !parts.length ||
        model.windows || model.reflections || model.collision || model.invisible || effect(model.name,parts) ||
        parts.some(({material:p,tint})=>tint || p.transparent || p.windows || p.wet || p.sea)) continue;
    const n=axes(m);
    if (!n) continue;
    const cell=cells[0],key=[cell.x,cell.h,cell.z,viewRange(cell)].map(v=>Math.floor(v/SIZE)).join("/");
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key)!.push({model,cell,m,n});
  }
  const replaced=new Set<Mesh>(),clusters:Member[][]=[];
  for (const group of groups.values()) if (group.length>1) {
    const counts=new Map<Paint,number>();
    for (const {model} of group) for (const paint of new Set(model.parts.map(p=>p.material))) {
      counts.set(paint,(counts.get(paint) ?? 0)+1);
    }
    const shared=group.filter(({model})=>model.parts.some(p=>counts.get(p.material)!>1));
    if (!shared.length) continue;
    for (const {model} of shared) replaced.add(model);
    clusters.push(shared);
  }
  for (const model of models) if (!replaced.has(model)) yield model;
  for (const members of clusters) yield joined(members);
}
