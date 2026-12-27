import {cutFaces,trim,type Plane,type Vertex} from "../ground/trim";
import type {Part} from "../model";
import type {GroundPoint} from "../terrainField";
import {DECK,HEADROOM,type RoadChange} from "./clearance";

/** The same vertical interval as the point test in clearance.ts, sloped with the asphalt.
 * Express the three sides, underside and ceiling in the individual model's frame. Pure. */
export function volume(face:GroundPoint[],p:GroundPoint,m:number[],top=HEADROOM,depth=DECK) {
  const [a,b,c]=face;
  const dx=b.x-a.x,dz=b.z-a.z,ex=c.x-a.x,ez=c.z-a.z,det=dx*ez-dz*ex;
  if (!det) return [];
  const plane=(x:number,h:number,z:number,d:number)=>({
    x:x*m[0]+h*m[1]+z*m[2],h:x*m[3]+h*m[4]+z*m[5],z:x*m[6]+h*m[7]+z*m[8],
    d:d-x*p.x-h*p.h-z*p.z,
  });
  const sign=Math.sign(det);
  const sides=face.map((v,i)=>{
    const w=face[(i+1)%3],x=(w.z-v.z)*sign,z=(v.x-w.x)*sign;
    return plane(x,0,z,x*v.x+z*v.z);
  });
  const x=((b.h-a.h)*ez-(c.h-a.h)*dz)/det,z=(dx*(c.h-a.h)-ex*(b.h-a.h))/det;
  const h=a.h-x*a.x-z*a.z;
  return [...sides,plane(-x,1,-z,h+top),plane(x,-1,z,depth-h)];
}

/** Cut one convex polygon into its part in a road prism and disjoint pieces outside. Pure. */
function divide(face:Vertex[],planes:Plane[]) {
  let inside=face;
  const outside:Vertex[][]=[];
  for (const plane of planes) {
    const rest:Vertex[]=[],next=trim(inside,plane,rest);
    if (next.length<3) return;
    if (next!==inside && rest.length>=3) outside.push(rest);
    inside=next;
  }
  return {inside,outside};
}

/** Preserve existing overlaps once, including at the seam of adjacent road triangles.
 * No removal means the original polygon can keep its vertices and winding. Pure. */
function preserved(face:Vertex[],before:Plane[][]) {
  const keep:Vertex[][]=[];
  let pending=[face];
  for (const planes of before) {
    const next:Vertex[][]=[];
    for (const piece of pending) {
      const cut=divide(piece,planes);
      if (!cut) next.push(piece);
      else {
        keep.push(cut.inside);
        next.push(...cut.outside);
      }
    }
    if (!next.length) return;
    pending=next;
  }
  return keep;
}

function cleared(face:Vertex[],current:Plane[][],before:Plane[][]) {
  let pieces=[face];
  const saved:Vertex[][]=[];
  for (const planes of current) {
    const next:Vertex[][]=[];
    for (const piece of pieces) {
      const cut=divide(piece,planes);
      const keep=cut && preserved(cut.inside,before);
      if (!cut || !keep) next.push(piece);
      else {
        next.push(...cut.outside);
        saved.push(...keep);
      }
    }
    pieces=next;
    if (!pieces.length) break;
  }
  return pieces.concat(saved);
}

export type CutRoad=Pick<RoadChange,"current"|"fresh"> & {before?:RoadChange["before"];ceiling?:ReadonlyMap<GroundPoint,number>};

/** Subtract the swept volume of new asphalt or the inside of a tunnel. A horizontal or vertical face may span
 * several lanes with all its corners in the clear. Mesh and collision use the same cuts. Pure. */
export function roadCut({current,before,fresh,ceiling}:CutRoad,p:GroundPoint,m:number[],radius:number) {
  const nearby=current.over(p.x-radius,p.z-radius,p.x+radius,p.z+radius);
  if (![...nearby].some(fresh)) return;
  // Only the buried foot of a tall rock needs a road lookup, including while it moves.
  let highest=ceiling ? -Infinity : Infinity;
  if (ceiling) for (const [a,b,c] of nearby)
    highest=Math.max(highest,Math.max(a.h,b.h,c.h)+(ceiling.get(a) ?? HEADROOM));
  const cache=new Map<GroundPoint[],Plane[]>();
  return (part:Part)=>cutFaces(part,face=>{
    let x0=Infinity,z0=Infinity,h0=Infinity,x1=-Infinity,z1=-Infinity,h1=-Infinity;
    for (const {x:a,z:c,values:[b]} of face) {
      const x=p.x+a*m[0]+b*m[3]+c*m[6],h=p.h+a*m[1]+b*m[4]+c*m[7],z=p.z+a*m[2]+b*m[5]+c*m[8];
      x0=Math.min(x0,x); x1=Math.max(x1,x);
      z0=Math.min(z0,z); z1=Math.max(z1,z);
      h0=Math.min(h0,h); h1=Math.max(h1,h);
    }
    if (h0>=highest) return [face];
    const prisms=(road:typeof current)=>{
      const result:Plane[][]=[];
      for(const tri of road.over(x0,z0,x1,z1)) {
        const [a,b,c]=tri;
        const top=ceiling?.get(a) ?? HEADROOM;
        if (Math.min(a.x,b.x,c.x)>x1 || Math.max(a.x,b.x,c.x)<x0 ||
            Math.min(a.z,b.z,c.z)>z1 || Math.max(a.z,b.z,c.z)<z0 ||
            Math.min(a.h,b.h,c.h)-DECK>=h1 || Math.max(a.h,b.h,c.h)+top<=h0) continue;
        if (road===current && !fresh(tri)) continue;
        let planes=cache.get(tri);
        if (!planes) {planes=volume(tri,p,m,top);cache.set(tri,planes);}
        if (planes.length) result.push(planes);
      }
      return result;
    };
    const nearby=prisms(current);
    return nearby.length ? cleared(face,nearby,before ? prisms(before) : []) : [face];
  })[0];
}
