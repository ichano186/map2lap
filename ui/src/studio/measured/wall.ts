import type {Face} from "../surfaceClip";
import type {Edge,GroundPoint} from "../terrainField";

/** Slice an upright terrain face along its horizontal extent. In plan it is a
 * segment, so an ordinary polygon cut cannot retain the two contact heights. Pure. */
export function wallSlices(face:Face,edges:Edge[]) {
  const [a,b,c]=face;
  if ((b.x-a.x)*(c.z-a.z)!==(c.x-a.x)*(b.z-a.z)) return;
  const p=a.x===b.x && a.z===b.z ? c : b,dx=p.x-a.x,dz=p.z-a.z;
  if (!dx && !dz) return;
  const axis=Math.abs(dx)>Math.abs(dz) ? "x" : "z";
  const low=Math.min(a[axis],b[axis],c[axis]),high=Math.max(a[axis],b[axis],c[axis]);
  const side=(q:GroundPoint)=>dx*(q.z-a.z)-dz*(q.x-a.x);
  const cuts:number[]=[];
  for (const {a:r,b:s} of edges) {
    const u=side(r),v=side(s);
    if (u===v || u*v>0) continue;
    const at=r[axis]+u/(u-v)*(s[axis]-r[axis]);
    // Intersections at a shared corner differ by roundoff. Use the same
    // tenth of a micrometre as the ordinary surface cut.
    if (at>low+1e-7 && at<high-1e-7 && !cuts.some(q=>Math.abs(q-at)<1e-7)) cuts.push(at);
  }
  if (!cuts.length) return [face];
  const result:Face[]=[];
  const add=(points:GroundPoint[])=>{
    for (let i=2;i<points.length;i++) result.push([points[0],points[i-1],points[i]]);
  };
  let rest:GroundPoint[]=face;
  for (const at of cuts.sort((u,v)=>u-v)) {
    const left:GroundPoint[]=[],right:GroundPoint[]=[];
    let r=rest.at(-1)!;
    for (const s of rest) {
      const u=r[axis]-at,v=s[axis]-at;
      if (u*v<0) {
        const t=u/(u-v),q={x:r.x+t*(s.x-r.x),z:r.z+t*(s.z-r.z),h:r.h+t*(s.h-r.h)};
        left.push(q); right.push(q);
      }
      if (v<=0) left.push(s);
      if (v>=0) right.push(s);
      r=s;
    }
    add(left);
    rest=right;
  }
  add(rest);
  return result;
}
