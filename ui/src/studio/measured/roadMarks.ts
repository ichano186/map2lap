import {rowAt,type BandLine} from "../band";
import type {TrackShape} from "../layout";
import {readRoad,type RoadFacets,type RoadPiece} from "./road";

const known=new WeakMap<RoadFacets,{cuts:number[];facets:RoadFacets}>();

/** Share one set of elevation cuts between the road and its contact with the ground. Pure. */
export function markedRoad(piece:RoadPiece,line:BandLine,plan:TrackShape,section:number) {
  const data=readRoad(piece);
  if (!plan.levels.length) return data;
  const cuts:number[]=[];
  for (const mark of plan.levels) if (mark.node===plan.nodes[section].id) {
    const [i,t]=rowAt(line,line.length*mark.t),q=i+t;
    if (q>piece.from && q<piece.to) cuts.push(q-piece.from);
  }
  if (!cuts.length) return data;
  cuts.sort((a,b)=>a-b);
  const hit=known.get(data);
  if (hit && cuts.length===hit.cuts.length && cuts.every((q,i)=>q===hit.cuts[i])) return hit.facets;
  const facets=atMarks(data,cuts);
  known.set(data,{cuts,facets});
  return facets;
}

/** Split only faces crossed by a new elevation mark. Retain the original height
 * above the banked plane on both sides. A long source face can span many guide rows. Pure. */
export function atMarks(facets:RoadFacets,marks:number[]):RoadFacets {
  if (!marks.length) return facets;
  const {indices:t,grip:g,picture}=facets,v=Array.from(facets.vertices),indices:number[]=[],grip:number[]=[];
  const materials:number[]=[],uv=picture ? Array.from(picture.uv) : undefined;
  const known=new Map<string,number>();
  const vertex=(a:number,b:number,q:number)=>{
    if (b<a) [a,b]=[b,a];
    const key=a+","+b+","+q,old=known.get(key);
    if (old!==undefined) return old;
    const k=3*a,j=3*b,u=(q-v[k])/(v[j]-v[k]),id=v.length/3;
    v.push(q,v[k+1]+u*(v[j+1]-v[k+1]),v[k+2]+u*(v[j+2]-v[k+2]));
    if (uv) for (let i=0;i<2;i++) uv.push(uv[2*a+i]*(1-u)+uv[2*b+i]*u);
    known.set(key,id);
    return id;
  };
  function emit(polygon:number[],face:number) {
    for (let j=2;j<polygon.length;j++) {
      indices.push(polygon[0],polygon[j-1],polygon[j]);
      grip.push(g[face]);
      if (picture) materials.push(picture.materials[face]);
    }
  }
  for (let i=0;i<t.length;i+=3) {
    let tail=[t[i],t[i+1],t[i+2]];
    const a=v[3*t[i]],b=v[3*t[i+1]],c=v[3*t[i+2]],min=Math.min(a,b,c),max=Math.max(a,b,c);
    for (const q of marks) {
      if (q<=min) continue;
      if (q>=max) break;
      const before:number[]=[],after:number[]=[];
      let prev=tail.at(-1)!;
      for (const k of tail) {
        const from=v[prev*3]-q,to=v[k*3]-q;
        if (from*to<0) {
          const hit=vertex(prev,k,q);
          before.push(hit); after.push(hit);
        }
        if (to<=0) before.push(k);
        if (to>=0) after.push(k);
        prev=k;
      }
      emit(before,i/3);
      tail=after;
    }
    emit(tail,i/3);
  }
  const result:RoadFacets={vertices:Float64Array.from(v),indices:Uint32Array.from(indices),grip:Uint8Array.from(grip)};
  if (uv) result.picture={uv:Float32Array.from(uv),materials:Uint16Array.from(materials)};
  if (facets.paint) result.paint=atMarks(facets.paint,marks);
  return result;
}
