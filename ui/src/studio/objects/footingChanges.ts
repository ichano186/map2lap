import {solid,type Ground} from "../scenery";
import {BLOCK} from "../sculpt/finer";
import type {TerrainSites} from "../terrain";

/** The exact surfaces that an object's foot, foundation and walls can touch.
 * Reordered or carved triangles and separate walkable strips have no stable
 * tile correspondence, so take their measurements afresh. Pure. */
export function support(sites:TerrainSites,mesh:Ground) {
  const {pieces}=sites,blocks=mesh.sculpted?.bounds?.faces;
  if (!pieces || !blocks || mesh.triangles!==sites.triangles || mesh.distances!==sites.distances ||
      mesh.bay || mesh.sea!==undefined || mesh.verges.some(m=>!/^(pit_\d+_)?(bridge|tunnel)_/.test(m.name) && solid(m))) return;
  return {pieces,blocks,positions:mesh.positions,triangles:mesh.triangles,bed:mesh.bedStart,
    roads:[sites.points,...sites.lanes.map(l=>l.own)]};
}
type Surface=NonNullable<ReturnType<typeof support>>;

/** Preserve an unchanged prefix and suffix even when a new cut shifts the rest
 * of the face indices. A changed row also affects the segments either side. */
function difference(a:number,b:number,c:number,d:number,same:(i:number,j:number)=>boolean) {
  while (a<b && c<d && same(a,c)) { a++; c++; }
  while (a<b && c<d && same(b-1,d-1)) { b--; d--; }
  return {a,b,c,d};
}

/** Mark both former and current positions. Only the exact ordered triangles
 * may reuse a foot. Bridges and tunnels can change above or below a plot
 * without touching the faces of the ground itself. Pure. */
export function changedSupport(old:Surface,next:Surface) {
  if (old.pieces.length!==next.pieces.length || old.roads.length!==next.roads.length) return;
  // A square roughly the length of a small house. A broad change is cheaper
  // to remeasure outright than to index across the whole drawing.
  const cells=new Set<number>(),col=(x:number)=>Math.floor(x/16);
  // Two signed cell columns in the supported ±10 million metres fit exactly.
  const key=(i:number,j:number)=>i*2**21+j;
  const budget=65536,large=(x0:number,z0:number,x1:number,z1:number)=>
    (col(x1)-col(x0)+1)*(col(z1)-col(z0)+1)>budget;
  let whole=false;
  function add(x0:number,z0:number,x1:number,z1:number) {
    if (whole) return;
    if (large(x0,z0,x1,z1) || cells.size>budget) { whole=true; return; }
    for (let i=col(x0);i<=col(x1);i++) for (let j=col(z0);j<=col(z1);j++) cells.add(key(i,j));
  }
  function mark({blocks,triangles,positions}:Surface,from:number,to:number) {
    // At a tile boundary one block can straddle two unrelated parts of the map.
    while (from<to && !whole) {
      if (from%BLOCK===0 && from+BLOCK<=to) {
        const i=from/BLOCK*4;
        add(blocks[i],blocks[i+1],blocks[i+2],blocks[i+3]);
        from+=BLOCK;
      } else {
        const i=3*from++,a=3*triangles[i],b=3*triangles[i+1],c=3*triangles[i+2],p=positions;
        add(Math.min(p[a],p[b],p[c]),Math.min(p[a+2],p[b+2],p[c+2]),
          Math.max(p[a],p[b],p[c]),Math.max(p[a+2],p[b+2],p[c+2]));
      }
    }
  }
  const p=old.positions,q=next.positions;
  function same(i:number,j:number) {
    for (let k=0;k<3;k++) {
      const a=3*old.triangles[3*i+k],b=3*next.triangles[3*j+k];
      if (p[a]!==q[b] || p[a+1]!==q[b+1] || p[a+2]!==q[b+2]) return false;
    }
    return true;
  }
  function faces(start:number,end:number,from:number,to:number) {
    const {a,b,c,d}=difference(start/3,end/3,from/3,to/3,same);
    mark(old,a,b); mark(next,c,d);
  }
  for (const [j,part] of next.pieces.entries()) {
    if (whole) return;
    const before=old.pieces[j];
    // An appended tile retains its faces in order. Only the heights can change.
    if (before.bounds===part.bounds && !part.shared) {
      let i=part.from;
      for (;i<part.to;i++) if (p[3*(before.from+i-part.from)+1]!==q[3*i+1]) break;
      if (i===part.to) continue;
    }
    faces(before.first,before.end,part.first,part.end);
  }
  faces(old.bed,old.triangles.length,next.bed,next.triangles.length);
  for (const [k,right] of next.roads.entries()) {
    const left=old.roads[k];
    const {a,b,c,d}=difference(0,left.length,0,right.length,(i,j)=>
      left[i].x===right[j].x && left[i].h===right[j].h && left[i].z===right[j].z);
    if (a===b && c===d) continue;
    function rows(points:typeof left,start:number,end:number) {
      for (let i=Math.max(0,2*Math.floor(start/2)-2);i<end && i+3<points.length;i+=2) {
        const a=points[i],b=points[i+1],c=points[i+2],d=points[i+3];
        add(Math.min(a.x,b.x,c.x,d.x),Math.min(a.z,b.z,c.z,d.z),Math.max(a.x,b.x,c.x,d.x),Math.max(a.z,b.z,c.z,d.z));
      }
    }
    rows(left,a,b); rows(right,c,d);
  }
  if (whole) return;
  return (x:number,z:number,r:number)=>{
    if (!r) return cells.has(key(col(x),col(z)));
    if (large(x-r,z-r,x+r,z+r)) return true;
    for (let i=col(x-r);i<=col(x+r);i++) for (let j=col(z-r);j<=col(z+r);j++) if (cells.has(key(i,j))) return true;
    return false;
  };
}
