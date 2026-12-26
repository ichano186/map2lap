import type {Part} from "../model";
import {originalAsphalt} from "../objects/clearance";

/** Older pavement packs used the source gravel material name, including for
 * individual pieces that were cut out of a longer shoulder. Pure. */
export const edgeMaterial=(name?:string)=>name==="edge_dirt" || !!name?.startsWith("map2lap_verge_");

/** Barycentric steps along U at constant V from the triangle centre. A decal
 * runs inwards, from 0 to 1. Sample another width into its own lane on bends. Pure. */
export function vergeSamples(uv:Float32Array,a:number,b:number,c:number,owner:(s:number,t:number,ds:number,dt:number)=>"main"|"side"|undefined) {
  const u=uv[a],du=uv[b]-u,eu=uv[c]-u,dv=uv[b+1]-uv[a+1],ev=uv[c+1]-uv[a+1];
  const det=du*ev-eu*dv;
  if (!det) return owner(0,0,0,0)==="main";
  const f=1-u-(du+eu)/3,ds=ev/det,dt=-dv/det;
  return (owner(ds*f,dt*f,ds,dt) ?? owner(ds*(f+1),dt*(f+1),ds,dt))==="main";
}

const known=new WeakMap<Part[],{original:Float32Array;parts:Part[]}>();

/** Earlier Blueprints may still contain fragments of a main-road shoulder.
 * Only the saved original boundary can identify them after a layout change.
 * Keep crossings at other heights, as for the generator's deck tolerance. Pure. */
export function sideDetails(parts:Part[],original:Float32Array) {
  const hit=known.get(parts);
  if (hit?.original===original) return hit.parts;
  const result=parts.flatMap(part=>{
    if (!edgeMaterial(part.material.name)) return part;
    const road=originalAsphalt(original),{indices:t,position:p,uv}=part;
    const kept:number[]=[];
    for (let i=0;i<t.length;i+=3) {
      const a=t[i],b=t[i+1],c=t[i+2];
      const main=vergeSamples(uv,2*a,2*b,2*c,(u,v)=>{
        const at=(k:number)=>p[3*a+k]*(1/3-u-v)+p[3*b+k]*(1/3+u)+p[3*c+k]*(1/3+v);
        const h=at(1);
        return road(at(0),at(2)).some(y=>Math.abs(h-y)<=.3) ? "main" : undefined;
      });
      if (!main) kept.push(a,b,c);
    }
    if (kept.length===t.length) return part;
    return kept.length ? {...part,indices:Uint32Array.from(kept)} : [];
  });
  known.set(parts,{original,parts:result});
  return result;
}
