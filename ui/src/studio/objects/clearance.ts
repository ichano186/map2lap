import type {Placement} from "../scenery";
import type {TerrainSites} from "../terrain";
import type {GroundPoint} from "../terrainField";
import type {ModelSize} from "../sceneryCatalog";
import type {Hulls} from "../model";
import {around, frame} from "./frame";

/** Metres above the asphalt that stay free for a truck, and what a bridge takes below its asphalt. */
export const HEADROOM = 4.5;
const DECK = 1.2;
/** Side of a cell of the asphalt index in metres. */
const CELL = 24;

/** Heights of all asphalt at a place: on the ground, on bridges, in tunnels and of the pits. Pure. */
export function asphalt({points, lanes}: Pick<TerrainSites, "points"|"lanes">) {
  const cells = new Map<string, GroundPoint[][]>();
  const long:GroundPoint[][]=[];
  for (const edge of [points, ...lanes.map(l => l.own)]) for (let i = 0; i+3 < edge.length; i += 2) {
    const [a, b, c, d] = edge.slice(i, i+4), xs = [a.x, b.x, c.x, d.x], zs = [a.z, b.z, c.z, d.z];
    const left=Math.floor(Math.min(...xs)/CELL),right=Math.floor(Math.max(...xs)/CELL);
    const near=Math.floor(Math.min(...zs)/CELL),far=Math.floor(Math.max(...zs)/CELL);
    // Normal road rows touch one to four cells. Indexing the entire bounding box of an
    // exceptionally long diagonal would take more memory than testing its two faces directly.
    if ((right-left+1)*(far-near+1)>64) {
      long.push([a,b,c],[b,d,c]);
      continue;
    }
    for (let x=left;x<=right;x++) for (let z=near;z<=far;z++) {
      const key = x+"/"+z;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key)!.push([a, b, c], [b, d, c]);
    }
  }
  const near = (x: number, z: number) => cells.get(Math.floor(x/CELL)+"/"+Math.floor(z/CELL));
  return (x: number, z: number) => {
    const found: number[] = [];
    const local=near(x,z);
    for (const [a, b, c] of local ? long.length ? local.concat(long) : local : long) {
      const dx = b.x-a.x, dz = b.z-a.z, ex = c.x-a.x, ez = c.z-a.z, det = dx*ez-dz*ex;
      if (!det) continue;
      const u = ((x-a.x)*ez-(z-a.z)*ex)/det, v = ((z-a.z)*dx-(x-a.x)*dz)/det;
      if (u >= 0 && v >= 0 && u+v <= 1) found.push((1-u-v)*a.h+u*b.h+v*c.h);
    }
    return found;
  };
}

/** Visit places all over a rectangle, given by its middle and half its sides before the turn. Three metres find the narrowest road below a
 * hall, and a house needs its corners and the middle of its walls. */
export function cover({x,z,yaw}: Pick<Placement,"x"|"z"|"yaw">, mx: number, mz: number, w: number, d: number, visit: (u: number, v: number) => void) {
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const across = Math.min(24, 2*Math.ceil(w/3)), along = Math.min(24, 2*Math.ceil(d/3));
  for (let j = 0; j <= across; j++) for (let k = 0; k <= along; k++) {
    const a = mx+(across ? 2*j/across-1 : 0)*w, b = mz+(along ? 2*k/along-1 : 0)*d;
    visit(x+c*a+s*b, z-s*a+c*b);
  }
}

/** A tall enough arch and a house below a viaduct both clear the road. Pure. */
export const obstructs=(base:number,top:number,road:number)=>base<road+HEADROOM && top>road-DECK;

/** A tree stands on its trunk. A house needs the full rectangle, even with its centre off the street. Pure. */
export function occupied(p:Placement,model:ModelSize & {hulls?:Hulls},at:(x:number,z:number,base:number,top:number)=>boolean,tilt=0,lean=0) {
  const {middle:[mx,my,mz],half:[w,tall,d]}=around(model,p.scale,tilt,lean);
  const base=p.h+my-tall,top=p.h+my+tall;
  const walls=model.hulls?.wall;
  if (walls?.length) {
    // The box of a row of shops can span a courtyard. Test the actual collision edges
    // with the same three metre spacing as the rectangular footprint.
    const m=frame(p.yaw,tilt,lean).map(v=>v*p.scale);
    for (const {position:v,indices:t} of walls) {
      const x=(i:number)=>p.x+v[i]*m[0]+v[i+1]*m[3]+v[i+2]*m[6];
      const z=(i:number)=>p.z+v[i]*m[2]+v[i+1]*m[5]+v[i+2]*m[8];
      for (let k=0;k<t.length;k++) {
        const i=3*t[k],j=3*t[k%3===2 ? k-2 : k+1];
        const a=x(i),b=z(i),dx=x(j)-a,dz=z(j)-b;
        const count=Math.max(1,Math.min(24,Math.ceil(Math.hypot(dx,dz)/3)));
        for (let n=0;n<count;n++) if (at(a+dx*n/count,b+dz*n/count,base,top)) return true;
      }
    }
    return false;
  }
  if (at(p.x,p.z,base,top)) return true;
  if (model.tree || p.layer==="vegetation") return false;
  let hit=false;
  cover(p,mx,mz,w,d,(x,z)=>{if (!hit) hit=at(x,z,base,top);});
  return hit;
}

type Road=ReturnType<typeof asphalt>;
const initial=new WeakMap<Float32Array,Road>();

/** Compare the actual sides, so changing a name, a design or a brush need not visit the objects. Pure. */
function unchanged({points,lanes}:TerrainSites,row:Float32Array) {
  if (lanes.length || 3*points.length!==row.length) return false;
  for (let i=0;i<points.length;i++) {
    const {x,h,z}=points[i];
    if (Math.fround(x)!==row[3*i] || Math.fround(h)!==row[3*i+1] || Math.fround(z)!==row[3*i+2]) return false;
  }
  return true;
}

/** Baseline overlaps are part of the authored scene. Only a new road contact hides the object.
 * The old survey uses the same precision as placements and the exported surface. Pure. */
export function newAsphalt(sites:TerrainSites,row?:Float32Array) {
  if (!row || unchanged(sites,row)) return;
  if (!initial.has(row)) {
    const points=Array.from({length:row.length/3},(_,i)=>({x:row[3*i],h:row[3*i+1],z:row[3*i+2]}));
    initial.set(row,asphalt({points,lanes:[]}));
  }
  const current=asphalt(sites),before=initial.get(row)!;
  return (x:number,z:number,base:number,top:number)=>{
    const hit=(h:number)=>obstructs(base,top,h);
    return current(x,z).some(hit) && !before(x,z).some(hit);
  };
}
