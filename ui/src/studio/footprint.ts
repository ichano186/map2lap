import type {GroundPoint} from "./terrainField";

/** Offset the convex footprint, including circuit interiors. Supporting lines keep the width
 * measured from the road edges. A 64-sided circle adds at most 0.13% at a rounded corner. Pure. */
export function footprint(points:GroundPoint[],width:number) {
  const sides=64;
  const planes=Array.from({length:sides},(_,i)=>{
    const angle=i*2*Math.PI/sides, x=Math.cos(angle), z=Math.sin(angle);
    let d=-Infinity;
    for (const p of points) d=Math.max(d,p.x*x+p.z*z);
    return {x,z,d:d+width};
  });
  const corners=planes.map((a,i)=>{
    const b=planes[(i+1)%sides], det=a.x*b.z-b.x*a.z;
    return {x:(a.d*b.z-b.d*a.z)/det,z:(a.x*b.d-b.x*a.d)/det};
  });
  const bounds={x0:-planes[sides/2].d,z0:-planes[sides*3/4].d,x1:planes[0].d,z1:planes[sides/4].d};
  return {corners,bounds,inside:(x:number,z:number)=>planes.every(p=>p.x*x+p.z*z<p.d-1)};
}
