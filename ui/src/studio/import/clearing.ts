import type {ObjectList} from "../../editor/scene/inspect";
import {FLOATS} from "./cutting";
import {FURNITURE} from "./removal";

/** Whether new road, a strip beside it or a tunnel mouth lies at a place where there was no road. */
export type Taken=(x:number,z:number)=>boolean;
/** Long ones lose only the pieces that are in the way. */
const LONG=/^(retaining wall|fence|parapet)$/;
/** They hang over the road. A line goes with the pole that it hangs on, within this distance in metres. */
const ABOVE=/^(power line|cableway)$/, POLE=/^power pole$/, HANGS_M=1.5;

type Face=[mesh:number,face:number];
/** An object with everything that hangs on it. places: its corners on the plan, one after another. */
interface Item {kind:string; at:[number,number]; faces:Face[]; corners:Float32Array; box:[number,number,number,number]}

/** Read what stands on the track, once for all edits. Pure. */
export function standing(meshes:readonly {vertices:Float32Array; indices:Uint16Array}[],lists:Record<string,ObjectList>):Item[] {
  return Object.values(lists).flatMap(({kinds,at,parents,faces})=>{
    const items=new Map<number,Item>(), root=(k:number)=>{ while (parents[k]>=0) k=parents[k]; return k; };
    kinds.forEach((kind,k)=>{ if (parents[k]<0 && !FURNITURE.test(kind) || LONG.test(kind)) items.set(k,{kind,at:[at[k][0],at[k][2]],faces:[],corners:new Float32Array(),box:[Infinity,-Infinity,Infinity,-Infinity]}); });
    faces.forEach((parts,k)=>{ for (const [mesh,from,count] of parts) for (let f=from;f<from+count;f++) items.get(root(k))?.faces.push([mesh,f]); });
    for (const item of items.values()) {
      const {box}=item;
      item.corners=Float32Array.from(item.faces.flatMap(([mesh,face])=>[0,1,2].flatMap(j=>{
        const {vertices:v,indices}=meshes[mesh], i=indices[face*3+j]*FLOATS, x=v[i], z=v[i+2];
        box[0]=Math.min(box[0],x); box[1]=Math.max(box[1],x); box[2]=Math.min(box[2],z); box[3]=Math.max(box[3],z);
        return [x,z];
      })));
    }
    return [...items.values()].filter(item=>item.faces.length);
  });
}

/** What has to go because road is built where it stands, as on a drawn track, where nothing is placed there. near: whether that can
 * concern a box at all. hidden: triangles by mesh number. lost: the places of the objects that are gone as a whole. Pure. */
export function clearing(items:readonly Item[],taken:Taken,near:(x0:number,x1:number,z0:number,z1:number)=>boolean) {
  const hidden=new Map<number,Set<number>>(), lost=new Set<string>(), poles:[number,number][]=[];
  const hide=([mesh,face]:Face)=>{ if (!hidden.has(mesh)) hidden.set(mesh,new Set()); hidden.get(mesh)!.add(face); };
  for (const {kind,at,faces,corners:c,box} of items) {
    if (ABOVE.test(kind) || !near(...box)) continue;
    if (LONG.test(kind)) {
      faces.forEach((face,i)=>{ const k=6*i; if (taken((c[k]+c[k+2]+c[k+4])/3,(c[k+1]+c[k+3]+c[k+5])/3)) hide(face); });
      continue;
    }
    let stands=!taken(...at);
    for (let k=0;stands && k<c.length;k+=2) if (taken(c[k],c[k+1])) stands=false;
    if (stands) continue;
    faces.forEach(hide);
    lost.add(at.join("/"));
    if (POLE.test(kind)) poles.push(at);
  }
  if (poles.length) for (const {kind,faces,corners:c} of items) {
    if (kind!=="power line") continue;
    let hangs=false;
    for (let k=0;!hangs && k<c.length;k+=2) hangs=poles.some(([x,z])=>Math.hypot(c[k]-x,c[k+1]-z)<HANGS_M);
    if (hangs) faces.forEach(hide);
  }
  return {hidden,lost};
}
