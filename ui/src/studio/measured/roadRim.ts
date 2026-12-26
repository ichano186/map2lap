import {rowAt,type BandLine} from "../band";
import type {TrackShape} from "../layout";
import type {Row} from "../road";
import type {RoadFacets,RoadPiece} from "./road";
import {roadPoint} from "./roadFrame";
import {markedRoad} from "./roadMarks";

/** Match guide rows inserted for the pits or an elevation mark to the numbered rows
 * in a measured piece. Ordinary rows have exactly the same numbers on both sides. Pure. */
export function frame(rows:Row[],line:BandLine) {
  const start=rows[0].s;
  const map=rows.length===line.rows.length ? undefined : rows.map(r=>{
    const [i,t]=rowAt(line,r.s-start);
    return i+t;
  });
  const original=(i:number)=>map?.[i] ?? i;
  function current(q:number) {
    if (!map) return q;
    let a=0,b=map.length-1;
    while (b>a+1) {
      const m=(a+b)>>1;
      if (map[m]<=q) a=m; else b=m;
    }
    return a+Math.max(0,Math.min(1,(q-map[a])/(map[b]-map[a] || 1)));
  }
  return {original,current};
}

interface Sample {at:number; h:number}
interface Sides {left:Sample[];right:Sample[];start:Sample[];end:Sample[]}
const known=new WeakMap<RoadPiece,{data:RoadFacets;out:Sides}>();

/** Only vertices on a real road boundary are needed by the land. Pure. */
function sides(part:RoadPiece,data:RoadFacets) {
  const old=known.get(part);
  if (old?.data===data) return old.out;
  const out:Sides={left:[],right:[],start:[],end:[]},v=data.vertices;
  for (let i=0;i<v.length;i+=3) {
    const q=v[i],across=v[i+1],h=v[i+2];
    if (!across || across===1) out[across ? "right" : "left"].push({at:q+part.from,h});
    else if (!q || q===part.to-part.from) out[q ? "end" : "start"].push({at:across,h});
  }
  for (const edge of [out.left,out.right,out.start,out.end]) edge.sort((a,b)=>a.at-b.at);
  known.set(part,{data,out});
  return out;
}

/** Give each new guide row its true edge heights and every intervening cut, so that
 * terrain, driving surface and the sides of a bridge share exactly the same points. */
export function measuredRim(rows:Row[],line:BandLine,plan:TrackShape,section:number) {
  if (!line.surface) return;
  const {original,current}=frame(rows,line);
  for (const part of line.surface) {
    const edges=sides(part,markedRoad(part,line,plan,section)),first=Math.round(current(part.from)),last=Math.round(current(part.to));
    for (const side of ["left","right"] as const) {
      const samples=edges[side],v=side==="left" ? 0 : 1;
      if (!samples.length) continue;
      let j=0;
      for (let i=first;i<=last;i++) {
        const row=rows[i],q=original(i);
        const rim=row.rim ??= {left:row.h+row.rise,right:row.h-row.rise};
        while (j<samples.length && samples[j].at<q-1e-8) {
          const sample=samples[j++];
          if (i===first || sample.at<=original(i-1)+1e-8) continue;
          const cuts=rim[side==="left" ? "leftCuts" : "rightCuts"] ??= [];
          cuts.push(roadPoint(rows,current(sample.at),v,sample.h));
        }
        const a=samples[Math.max(0,j-1)],b=samples[Math.min(j,samples.length-1)];
        // A straight facet edge can span several unevenly spaced guide rows.
        // Interpolate its actual heights in metres, not offsets from the centre.
        const p=roadPoint(rows,current(a.at),v,a.h),r=roadPoint(rows,current(b.at),v,b.h);
        const dx=r.x-p.x,dz=r.z-p.z,span=dx*dx+dz*dz;
        const u=span ? ((row[side].x-p.x)*dx+(row[side].y-p.z)*dz)/span : 0;
        rim[side]=p.h+(r.h-p.h)*Math.max(0,Math.min(1,u));
      }
    }
    for (const [i,list] of [[first,edges.start],[last,edges.end]] as const) {
      const row=rows[i];
      if (list.length && row.rim) row.rim.across=list.map(p=>roadPoint(rows,i,p.at,p.h));
    }
  }
}
