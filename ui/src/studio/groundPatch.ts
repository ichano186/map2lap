import type {Photo} from "./ground/pictures";
import {lighting,previewBounds,type ViewBox} from "./previewGround";
import {cutter} from "./sculpt/finer";
import type {Sculpted} from "./sculpt/painter";
import type {ShapedLand} from "./terrainCliffs";

type Surface=Pick<ShapedLand,"positions"|"triangles"|"distances"|"rim"|"tileEnds"|"cliffStart"|"bedStart"> & {
  sculpted?:Sculpted;normal?:Float32Array;weights?:Float32Array;tint?:Uint8Array;
};
export interface HeightPatch {
  indices:Uint32Array; heights:Float32Array; normal:Float32Array; weights?:Float32Array; tint?:Uint8Array;
}

// Compare float bits including signed zero, without boxing every read.
const words=(a:Uint32Array|Float32Array)=>new Uint32Array(a.buffer,a.byteOffset,a.length);

function same(a?:Float32Array|Uint32Array,b?:Float32Array|Uint32Array) {
  if (a===b) return true;
  if (!a || !b || a.length!==b.length) return false;
  const x=words(a),y=words(b);
  for (let i=0;i<x.length;i++) if (x[i]!==y[i]) return false;
  return true;
}

/** The live brush keeps its bank limits and the pre-cliff surface. A sorted cliff
 * may share the same points with that surface. A newly carved one cannot. Pure. */
function compatible(a:Surface,b:Surface) {
  const x=a.sculpted,y=b.sculpted;
  return x && y && a.cliffStart===b.cliffStart && a.bedStart===b.bedStart &&
    a.positions.length===b.positions.length && !!a.normal===!!b.normal &&
    !!a.weights===!!b.weights && !!a.tint===!!b.tint && same(a.tileEnds,b.tileEnds) &&
    same(a.triangles,b.triangles) && same(a.distances,b.distances) && same(a.rim,b.rim) &&
    same(x.banks,y.banks) && same(x.base,y.base) && same(x.floor,y.floor) && same(x.roof,y.roof) &&
    (!x.cut && !y.cut || x.cut?.positions===a.positions && y.cut?.positions===b.positions &&
      same(x.cut.triangles,y.cut.triangles) && same(x.cut.banks,y.cut.banks) && same(x.cut.base,y.cut.base));
}

/** The one-ring normals need every incident triangle, including the ones beyond
 * the stroke. Evaluate them in original face order for identical float sums. Pure. */
function localLight({positions,triangles}:Surface,indices:Uint32Array,adjacent:(i:number)=>number[]) {
  const slots=new Map<number,number>(),faces=new Set<number>();
  for (const i of indices) {
    slots.set(i,slots.size);
    for (const k of adjacent(i)) faces.add(k);
  }
  const compact=new Uint32Array(3*faces.size);
  let at=0;
  for (const k of Uint32Array.from(faces).sort()) for (let j=k;j<k+3;j++) {
    const i=triangles[j];
    if (!slots.has(i)) slots.set(i,slots.size);
    compact[at++]=slots.get(i)!;
  }
  return lighting(rows(positions,[...slots.keys()],3),compact).slice(0,indices.length*3);
}

function rows<T extends Float32Array|Uint8Array>(a:T,indices:ArrayLike<number>,width:number) {
  const out=new (a.constructor as new(n:number)=>T)(indices.length*width);
  for (let j=0;j<indices.length;j++) for (let k=0;k<width;k++) out[width*j+k]=a[width*indices[j]+k];
  return out;
}

// Large edits are cheaper to upload as a new mesh than to keep the sets of
// adjacent faces for a whole landscape. A 200 m brush on 1 m ground fits twice.
const MAX_ROWS=65536;

/** Commit a change of height to an existing surface. Include temporary live
 * edits, even where a later dab returned to the old height. A different cut,
 * tile boundary or vertex layout needs a new mesh. Pure. */
export function groundPatch(before:Surface,after:Surface,live:Iterable<number>,photos?:(Photo|null)[],ends?:Uint32Array,previous?:Record<number,ViewBox>) {
  if (!compatible(before,after)) return;
  const {positions:p,triangles:t,normal,weights,tint}=after,q=before.positions;
  const moved=new Set(live),a=words(p),b=words(q);
  for (let k=0;k<p.length;k+=3) {
    if (a[k]!==b[k] || a[k+2]!==b[k+2]) return;
    if (a[k+1]!==b[k+1]) {
      moved.add(k/3);
      if (moved.size>MAX_ROWS) return;
    }
  }
  if (moved.size>MAX_ROWS) return;
  const {adjacent}=cutter(p,t,()=>true,before.sculpted!.bounds?.faces),changed=new Set(moved);
  const dirty=new Set<number>();
  for (const i of moved) for (const k of adjacent(i)) {
    if (previous && ends) {
      // A shared vertex can raise a peak in more than one picture.
      let lo=0,hi=ends.length;
      while (lo<hi) {
        const mid=(lo+hi)>>>1;
        if (ends[mid]<=k) lo=mid+1; else hi=mid;
      }
      dirty.add(ends[lo-1] ?? 0);
    }
    changed.add(t[k]); changed.add(t[k+1]); changed.add(t[k+2]);
  }
  // Design layers can blend several rows beyond the directly relit ring.
  const include=(a:Uint32Array|Uint8Array,b:Uint32Array|Uint8Array,width:number)=>{
    for (let i=0;i<a.length;i++) if (a[i]!==b[i]) {
      changed.add(Math.floor(i/width));
      if (changed.size>MAX_ROWS) return false;
    }
    return true;
  };
  if (changed.size>MAX_ROWS || normal && !include(words(normal),words(before.normal!),3) ||
      weights && !include(words(weights),words(before.weights!),4) || tint && !include(tint,before.tint!,4)) return;
  const indices=Uint32Array.from(changed).sort();
  const patch:HeightPatch={
    indices,heights:Float32Array.from(indices,i=>p[3*i+1]),
    normal:normal ? rows(normal,indices,3) : localLight(after,indices,adjacent),
    weights:weights && rows(weights,indices,4),tint:tint && rows(tint,indices,4),
  };
  return {patch,...previewBounds(after,photos,ends,previous,dirty)};
}
