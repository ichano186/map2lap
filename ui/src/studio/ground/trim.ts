import type {Footprint} from "../footprint";
import type {Part} from "../model";

// A vertical edge of the footprint can lean in the local frame of a tilted model.
type Plane=Footprint["planes"][number] & {h?:number};
interface Vertex {x:number; z:number; values:number[]; out?:number}

/** Clip a face against one supporting line, interpolating the full vertex at a cut. Pure. */
function trim(face:Vertex[],plane:Plane) {
  const distance=(v:Vertex)=>v.x*plane.x+v.z*plane.z+v.values[0]*(plane.h ?? 0)-plane.d;
  const next:Vertex[]=[];
  let a=face.at(-1)!,da=distance(a);
  for (const b of face) {
    const db=distance(b);
    if (da*db<0) {
      const t=da/(da-db);
      next.push({x:a.x+t*(b.x-a.x),z:a.z+t*(b.z-a.z),values:a.values.map((v,i)=>v+t*(b.values[i]-v))});
    }
    if (db<=0) next.push(b);
    a=b; da=db;
  }
  return next;
}

/** Cut pavement and its markings at the same polygon as the terrain. A face may cross the
 * boundary even when none of its corners lies inside. Keep the texture phase across the cut. Pure. */
export function withinLand(part:Part,{planes}:{planes:Plane[]}):Part[] {
  const {position:p,normal:n,uv,indices:t,material}=part;
  // Most tiles are entirely inside or outside. Reject supporting planes against the box
  // before visiting every vertex of a long walkway once per direction.
  let x0=Infinity,h0=Infinity,z0=Infinity,x1=-Infinity,h1=-Infinity,z1=-Infinity;
  for (let i=0;i<p.length;i+=3) {
    x0=Math.min(x0,p[i]); x1=Math.max(x1,p[i]);
    h0=Math.min(h0,p[i+1]); h1=Math.max(h1,p[i+1]);
    z0=Math.min(z0,p[i+2]); z1=Math.max(z1,p[i+2]);
  }
  const sides:Plane[]=[];
  for (const plane of planes) {
    const {x,h=0,z,d}=plane;
    if (x*(x>0 ? x1 : x0)+z*(z>0 ? z1 : z0)+h*(h>0 ? h1 : h0)<=d) continue;
    if (x*(x>0 ? x0 : x1)+z*(z>0 ? z0 : z1)+h*(h>0 ? h0 : h1)>d) return [];
    let low=Infinity,high=-Infinity;
    for (let i=0;i<p.length;i+=3) {
      const d=p[i]*plane.x+p[i+2]*plane.z+p[i+1]*(plane.h ?? 0);
      low=Math.min(low,d); high=Math.max(high,d);
    }
    if (low>plane.d) return [];
    if (high>plane.d) sides.push(plane);
  }
  if (!sides.length) return [part];
  const cache:Vertex[]=[],points:number[]=[],normals:number[]=[],coords:number[]=[],faces:number[]=[];
  const at=(i:number)=>cache[i] ??= {x:p[3*i],z:p[3*i+2],
    values:[p[3*i+1],n[3*i],n[3*i+1],n[3*i+2],uv[2*i],uv[2*i+1]]};
  const emit=(v:Vertex)=>{
    if (v.out!==undefined) return v.out;
    const [y,a,b,c,u,w]=v.values,length=Math.hypot(a,b,c)||1;
    v.out=points.length/3;
    points.push(v.x,y,v.z); normals.push(a/length,b/length,c/length); coords.push(u,w);
    return v.out;
  };
  for (let i=0;i<t.length;i+=3) {
    let face=[at(t[i]),at(t[i+1]),at(t[i+2])];
    for (const plane of sides) {
      face=trim(face,plane);
      if (face.length<3) break;
    }
    for (let j=2;j<face.length;j++) faces.push(emit(face[0]),emit(face[j-1]),emit(face[j]));
  }
  return faces.length ? [{material,position:new Float32Array(points),normal:new Float32Array(normals),
    uv:new Float32Array(coords),indices:new Uint32Array(faces)}] : [];
}
