import type {footprint} from "../footprint";
import {placeOf,TILE,type Relief} from "../sculpt/relief";
import type {Bounds,Edge,Field,GroundPoint} from "../terrainField";
import type {HeightTile} from "./map";

type Limit=ReturnType<typeof footprint>;
export interface Bed {
  coords:number[];edgeHeight:number[];distances:number[];indices:number[];bed:number;
}
export interface Inputs {edges:Edge[];outlines:Edge[];bed:Bed;limit?:Limit;brush:Set<string>;fields:number}

/** Record ranges in the assembled buffers. Interior vertices are consecutive, while cuts
 * shared across tile boundaries also need the key by which the first tile entered them. */
export interface Piece {
  from:number;to:number;first:number;end:number;
  extent:Bounds;reach:number;bounds:Bounds;span?:number;
  added?:Map<string,number>;shared?:Map<number,string>;
}

const same=(a:GroundPoint,b:GroundPoint)=>a.x===b.x && a.z===b.z && a.h===b.h;
const equal=(a:number[],b:number[])=>a.length===b.length && a.every((v,i)=>v===b[i]);
const identical=(a:Bed,b:Bed)=>a.bed===b.bed && equal(a.coords,b.coords) && equal(a.distances,b.distances) &&
  equal(a.edgeHeight,b.edgeHeight) && equal(a.indices,b.indices);

/** Neither the number nor the order of the changed sections is fixed. Keep both the
 * former and the current extents, so a road leaving a tile also uncovers the land. Pure. */
export function changes(old:Edge[],now:Edge[]) {
  const changed:Bounds[]=[];
  const match=(a:Edge,b:Edge)=>a.cap===b.cap && same(a.a,b.a) && same(a.b,b.b);
  // Caps at bridges and tunnel mouths come after the two kerbs, often
  // thousands of rows away from the adjacent edges. Compare entire runs.
  const [short,long]=old.length<=now.length ? [old,now] : [now,old];
  const delta=long.length-short.length;
  const include=(edges:Edge[],i:number,end:number)=>{
    for (;i<end;) {
      const {a,b,cap}=edges[i++];
      let x0=Math.min(a.x,b.x),x1=Math.max(a.x,b.x),z0=Math.min(a.z,b.z),z1=Math.max(a.z,b.z);
      // Short blocks make the rejection test cheaper. Adjacent caps need not be near each other.
      for (let n=1;n<32 && !cap && i<end && !edges[i].cap;n++) {
        const {a,b}=edges[i++];
        x0=Math.min(x0,a.x,b.x); x1=Math.max(x1,a.x,b.x);
        z0=Math.min(z0,a.z,b.z); z1=Math.max(z1,a.z,b.z);
      }
      changed.push({x0,x1,z0,z1});
    }
  };
  let i=0,j=0;
  while (i<short.length) {
    if (match(short[i],long[j])) { i++;j++;continue; }
    const first=i,begin=j;
    do {
      if (j===i && delta && match(short[i],long[i+delta])) { j+=delta;break; }
      i++;j++;
    } while (i<short.length && !match(short[i],long[j]));
    include(short,first,i);
    include(long,begin,j);
  }
  include(long,j,long.length);
  return changed;
}

/** A cell with one unoccupied half, or a tile holding only extra rock faces,
 * still has to see edits touching any of its visible vertices. Pure. */
export function extent({x,z,across,down,step,edges}:HeightTile) {
  // A standalone face has no grid. Its placeholder origin is not a vertex.
  let x0=across ? x : edges[0],z0=down ? z : edges[2],x1=x0+across*step,z1=z0+down*step;
  for (let i=0;i<edges.length;i+=3) {
    x0=Math.min(x0,edges[i]);x1=Math.max(x1,edges[i]);
    z0=Math.min(z0,edges[i+2]);z1=Math.max(z1,edges[i+2]);
  }
  return {x0,x1,z0,z1};
}

/** The closest road to the centre is an upper bound everywhere in the box after
 * adding the half-diagonal. A farther road cannot change any vertex distance. Pure. */
export function reach({x0,x1,z0,z1}:Bounds,field:Field) {
  return Math.abs(field((x0+x1)/2,(z0+z1)/2).d)+Math.hypot(x1-x0,z1-z0)/2;
}

/** Whether a changed edge can be within r metres of a vertex in e. Pure. */
export function reaches(edges:Bounds[],e:Bounds,r:number) {
  return edges.some(s=>Math.max(0,s.x0-e.x1,e.x0-s.x1)**2+Math.max(0,s.z0-e.z1,e.z0-s.z1)**2<=r*r);
}

/** A far corner can make the reach of a whole hillside overlap an unrelated
 * bend. Try the same bound on smaller boxes. Both the former and current edges
 * must lie beyond every box, otherwise even one changed distance needs a cut. Pure. */
function clear(roads:Bounds[],e:Bounds,r:number,field:Field,depth=0):boolean {
  if (!reaches(roads,e,r)) return true;
  const {x0,x1,z0,z1}=e,x=(x0+x1)/2,z=(z0+z1)/2;
  // Limit work on ambiguous boxes. At five splits an ordinary 256 m tile
  // is down to 8 m. Remaining uncertainty always falls back to the full cut.
  if (depth>=5 || reaches(roads,{x0:x,x1:x,z0:z,z1:z},r-Math.hypot(x1-x0,z1-z0)/2)) return false;
  const check=(part:Bounds)=>clear(roads,part,reach(part,field),field,depth+1);
  return check({x0,x1:x,z0,z1:z}) && check({x0:x,x1,z0,z1:z}) &&
    check({x0,x1:x,z0:z,z1}) && check({x0:x,x1,z0:z,z1});
}

/** A tile made entirely of uncut faces needs no triangulation while all its
 * points remain farther from the road than the longest face span. Preserve the
 * exact distance bands outside the old and new road's influence. Pure. */
export function updateDistances({from,to,span}:Piece,coords:Float64Array,distances:Float32Array,
    roads:Bounds[],distance:(x:number,z:number)=>number) {
  if (span===undefined || !roads.length) return;
  const updated=distances.slice(from,to);
  // Neighbours arrive in grid or face order. Group a short run to amortise
  // looking up the changed edges, including for tiles with no regular grid.
  for (let first=from;first<to;first+=64) {
    const end=Math.min(to,first+64);
    let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity,r=0;
    for (let i=first;i<end;i++) {
      const x=coords[2*i],z=coords[2*i+1];
      x0=Math.min(x0,x); x1=Math.max(x1,x); z0=Math.min(z0,z); z1=Math.max(z1,z);
      r=Math.max(r,distances[i]);
    }
    // Include a Float32 unit for the stored distances rounding down.
    if (reaches(roads,{x0,x1,z0,z1},r*(1+2**-23))) {
      for (let i=first;i<end;i++) updated[i-from]=distance(coords[2*i],coords[2*i+1]);
    }
    for (let i=first;i<end;i++) if (updated[i-from]<=span) return;
  }
  return updated;
}

function inside({x0,z0,x1,z1}:Bounds,limit?:Limit) {
  // The cut also visits whole triangles within one face-span of a boundary.
  // Those still share the boundary vertex table even if the mask misses them.
  const span=x1-x0+z1-z0;
  return !limit || limit.planes.every(({x,z,d})=>(x>0 ? x1 : x0)*x+(z>0 ? z1 : z0)*z<d-span);
}

/** Compute the geometric dependencies of one edit. Brush heights affect the shape later.
 * An outline changes the cut itself, as does entering a new one-metre grid. Pure. */
export function reuse(previous:Inputs|undefined,bed:Bed,edges:Edge[],field:Field,sculpt?:Relief,limit?:Limit,outlines:Edge[]=[]) {
  const brush=new Set(Object.keys(sculpt?.tiles ?? {})),input={bed,edges,brush,limit,outlines,fields:field.outlines ?? 1};
  if (previous?.fields!==input.fields) return {input,all:false,keep:()=>false,roads:[]};
  const roads=changes(previous.edges,edges);
  const border=limit?.planes.length!==previous.limit?.planes.length ||
    !!limit?.planes.some(({d},i)=>previous.limit!.planes[i].d!==d);
  const strokes=changes(previous.outlines,outlines);
  for (const keys of [previous.brush,brush]) for (const key of keys) {
    if (previous.brush.has(key)===brush.has(key)) continue;
    const [x,z]=placeOf(key);
    // The bilinear brush reads a neighbour one metre beyond each square.
    strokes.push({x0:x-1,z0:z-1,x1:x+TILE+1,z1:z+TILE+1});
  }
  const all=!border && !roads.length && !strokes.length && identical(previous.bed,bed);
  function keep({extent:e,reach:r}:Piece) {
    if (border && !(inside(e,limit) && inside(e,previous!.limit))) return false;
    if (strokes.some(s=>e.x1>=s.x0 && e.x0<=s.x1 && e.z1>=s.z0 && e.z0<=s.z1)) return false;
    // A joining pit lane can cover the tile even when its nearest new edge
    // is farther away than the old main road. Test both signed fields.
    if (input.fields>1 && roads.length) return !reaches(roads,e,Math.max(r,reach(e,field)));
    return clear(roads,e,r,field);
  }
  return {input,all,keep,roads:input.fields===1 ? roads : []};
}
