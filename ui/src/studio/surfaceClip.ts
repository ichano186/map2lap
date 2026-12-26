import {Earcut} from "three/src/extras/Earcut.js";
import {squares} from "./sculpt/finer";
import type {Edge,GroundPoint} from "./terrainField";

export type Face=[GroundPoint,GroundPoint,GroundPoint];
const cross=(a:GroundPoint,b:GroundPoint,c:GroundPoint)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
// Join roundoff from intersecting the same edge from opposite sides. A tenth of
// a micrometre is smaller than the spacing of Float32 positions one metre out.
const JOIN=1e-7;
const same=(a:GroundPoint,b:GroundPoint,join:number)=>Math.abs(a.x-b.x)<=join && Math.abs(a.z-b.z)<=join;

/** A bend and both intersections may share a line in plan but not in height.
 * Use the winding at the actual precision of WebGL and AC on both sides. Pure. */
export function upward(face:Face):Face {
  const [a,b,c]=face,r=Math.fround,x=r(a.x),z=r(a.z);
  const turn=(r(b.z)-z)*(r(c.x)-x)-(r(b.x)-x)*(r(c.z)-z);
  return turn<0 ? [a,c,b] : face;
}

/** Spatial lookup for the oriented boundary, including the caps of an open road. Pure. */
export function faceEdges(edges:readonly Edge[]) {
  const cells=squares(edges.length,i=>{
    const {a,b}=edges[i];
    return [Math.min(a.x,b.x),Math.min(a.z,b.z),Math.max(a.x,b.x),Math.max(a.z,b.z)];
  });
  return ([a,b,c]:Face)=>{
    const x0=Math.min(a.x,b.x,c.x),z0=Math.min(a.z,b.z,c.z),x1=Math.max(a.x,b.x,c.x),z1=Math.max(a.z,b.z,c.z);
    const near:Edge[]=[];
    for (const i of cells.find([x0,z0,x1,z1])) {
      const {a,b}=edges[i];
      if (Math.max(a.x,b.x)>=x0 && Math.max(a.z,b.z)>=z0 &&
          Math.min(a.x,b.x)<=x1 && Math.min(a.z,b.z)<=z1) near.push(edges[i]);
    }
    return near;
  };
}

/** The portion of an edge inside a clockwise triangle in the XZ plane. Pure. */
function portion(face:Face,{a,b}:Edge,join:number) {
  let low=0,high=1;
  for (let i=0;i<3;i++) {
    const p=face[i],q=face[(i+1)%3],u=cross(p,q,a),v=cross(p,q,b);
    if (u>0 && v>0) return;
    if (u>0) low=Math.max(low,u/(u-v));
    if (v>0) high=Math.min(high,u/(u-v));
    if (low>=high) return;
  }
  const point=(t:number)=>t===0 ? a : t===1 ? b :
    {x:a.x+t*(b.x-a.x),z:a.z+t*(b.z-a.z),h:a.h+t*(b.h-a.h)};
  const start=point(low),end=point(high);
  if (!same(start,end,join)) return [start,end] as const;
}

interface Arc {from:number; to:number; inside?:boolean; used?:boolean}
interface Loop {points:GroundPoint[]; inside?:boolean; area:number}

/** Follow the next directed side of a polygon with its interior on the right. Pure. */
function nextSide(nodes:GroundPoint[],sides:Arc[],from:number,to:number) {
  const a=nodes[from],b=nodes[to];
  let best=Infinity,chosen:Arc|undefined;
  for (const arc of sides) {
    if (arc.to===from) continue;
    const c=nodes[arc.to];
    const angle=Math.atan2(cross(b,a,c),(a.x-b.x)*(c.x-b.x)+(a.z-b.z)*(c.z-b.z));
    const turn=angle>0 ? angle : angle+2*Math.PI;
    if (turn<best) { best=turn; chosen=arc; }
  }
  return chosen;
}

/** Each cut is shared by the road and the terrain, with opposite winding. */
function rings(nodes:GroundPoint[],sides:Arc[][]) {
  const loops:Loop[]=[];
  for (const list of sides) for (const start of list) {
    if (start.used) continue;
    let arc:Arc|undefined=start,inside:boolean|undefined;
    const points:GroundPoint[]=[];
    do {
      if (!arc || arc.used) return;
      points.push(nodes[arc.from]);
      inside ??= arc.inside;
      arc.used=true;
      arc=nextSide(nodes,sides[arc.to],arc.from,arc.to);
    } while (arc!==start);
    let area=0;
    for (let i=2;i<points.length;i++) area+=cross(points[0],points[i-1],points[i]);
    if (area) loops.push({points,inside,area});
  }
  return loops;
}

/** Keep collinear points along the boundary. Their heights may be different on a crest. Pure. */
function faces(points:GroundPoint[],holes:GroundPoint[][],out:Face[]) {
  if (points.length===3 && !holes.length) { out.push(points as Face); return; }
  const flat=points.slice(),starts:number[]=[];
  for (const hole of holes) { starts.push(flat.length); flat.push(...hole); }
  const t=Earcut.triangulate(flat.flatMap(p=>[p.x,p.z]),starts);
  for (let i=0;i<t.length;i+=3) {
    const a=flat[t[i]],b=flat[t[i+1]],c=flat[t[i+2]];
    if (cross(a,b,c)>0) out.push([a,c,b]);
    else if (cross(a,b,c)<0) out.push([a,b,c]);
  }
}

/** Divide one ground triangle along the actual road edges, including bends and two
 * disjoint verges on one face. In a survey read the height on the measured plane.
 * When fitting terrain to a drawing use the height delivered by the road. Pure. */
export function splitFace(input:Face,edges:readonly Edge[],measure=false,roundoff?:number) {
  const det=cross(...input),join=roundoff ?? JOIN;
  if (!det || !edges.length) return null;
  const face:Face=det<0 ? input : [input[0],input[2],input[1]];
  const nodes=face.slice(),sides:Arc[][]=[[],[],[]],border=[[0,1],[1,2],[2,0]];
  const index=(p:GroundPoint)=>{
    for (let i=0;i<nodes.length;i++) if (same(nodes[i],p,join)) {
      if (!measure && i<3) nodes[i]=p;
      return i;
    }
    const k=nodes.length;
    let side=-1;
    for (let i=0;i<3;i++) {
      const a=face[i],b=face[(i+1)%3];
      if (Math.abs(cross(a,b,p))>join*Math.hypot(b.x-a.x,b.z-a.z)) continue;
      // A repeated cut can reach both sides of an acute corner. Reuse
      // their common vertex. Two opposite arcs here would break the ring.
      if (roundoff && side>=0) return i===side+1 ? i : 0;
      if (roundoff) side=i;
      else border[i].push(k);
    }
    if (side>=0) border[side].push(k);
    if (measure) {
      const [a,b,c]=face;
      const h=a.h-(cross(a,p,c)*(b.h-a.h)+cross(a,b,p)*(c.h-a.h))/Math.abs(det);
      nodes.push({x:p.x,z:p.z,h});
    } else nodes.push(p);
    sides.push([]);
    return k;
  };
  let cut=false;
  for (const edge of edges) {
    const clipped=portion(face,edge,join);
    if (!clipped) continue;
    const a=index(clipped[0]),b=index(clipped[1]);
    if (a===b || border.some(ids=>ids.includes(a) && ids.includes(b)) || sides[a].some(arc=>arc.to===b)) continue;
    sides[a].push({from:a,to:b,inside:false});
    sides[b].push({from:b,to:a,inside:true});
    cut=true;
  }
  if (!cut) return null;
  for (let i=0;i<3;i++) {
    const edge=border[i],a=face[i],b=face[(i+1)%3];
    const along=(j:number)=>(nodes[j].x-a.x)*(b.x-a.x)+(nodes[j].z-a.z)*(b.z-a.z);
    if (edge.length>2) edge.sort((u,v)=>along(u)-along(v));
    for (let j=1;j<edge.length;j++) sides[edge[j-1]].push({from:edge[j-1],to:edge[j]});
  }
  const loops=rings(nodes,sides);
  if (!loops?.length) return null;
  const inside:Face[]=[],outside:Face[]=[];
  const holes=loops.filter(l=>l.area>0);
  for (const loop of loops) if (loop.area<0) {
    const own=loop.inside ?? holes[0]?.inside;
    faces(loop.points,holes.filter(h=>h.inside===own).map(h=>h.points),own ? inside : outside);
  }
  return {inside,outside};
}
