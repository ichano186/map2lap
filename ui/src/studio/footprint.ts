import type {GroundPoint} from "./terrainField";

// A 64-sided circle adds at most 0.13% at a rounded corner. Measure and clip along the same axes.
export const directions=Array.from({length:64},(_,i)=>({x:Math.cos(i*Math.PI/32),z:Math.sin(i*Math.PI/32)}));

export function support(points:GroundPoint[]) {
  return directions.map(({x,z})=>{
    let d=-Infinity;
    for (const p of points) d=Math.max(d,p.x*x+p.z*z);
    return d;
  });
}

/** Offset the convex footprint, including circuit interiors. Supporting lines keep the width
 * measured from the road edges. Pure. */
export function footprint(points:GroundPoint[],width:number) {
  const sides=directions.length,edge=support(points);
  const planes=directions.map(({x,z},i)=>({x,z,d:edge[i]+width}));
  const corners=planes.map((a,i)=>{
    const b=planes[(i+1)%sides], det=a.x*b.z-b.x*a.z;
    return {x:(a.d*b.z-b.d*a.z)/det,z:(a.x*b.d-b.x*a.d)/det};
  });
  const bounds={x0:-planes[sides/2].d,z0:-planes[sides*3/4].d,x1:planes[0].d,z1:planes[sides/4].d};
  return {corners,bounds,planes,inside:(x:number,z:number,margin=1)=>planes.every(p=>p.x*x+p.z*z<=p.d-margin)};
}
export type Footprint=ReturnType<typeof footprint>;
