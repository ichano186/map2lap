import {CELL_M} from "../../editor/scene/instanceCells";
import {effect} from "../designEffects";
import type {Mesh,Paint,Part} from "../model";
import type {InstanceCell} from "../sceneryBatches";
import {axes,transformedParts} from "../transformParts";

// A quarter of a visibility cell keeps the extra streamed fringe small, especially
// along a steep road where several switchbacks can lie in the same horizontal cell.
const SIZE=CELL_M/4;

/** A tall landmark stays visible at a greater distance than a roadside prop. Pure. */
export function viewRange({radius,minRange,extent}:InstanceCell) {
  return radius+Math.max(minRange ?? 0,Math.min(2200,Math.max(300,extent*22)));
}

interface Member {model:Mesh;cell:InstanceCell;m:Float32Array;n:number[]}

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
  const parts=transformedParts(members), at=origin(parts);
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
