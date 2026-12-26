import type {Footprint} from "../footprint";
import type {Part} from "../model";

type Plane=Footprint["planes"][number];
interface Vertex {x:number; z:number; values:number[]; out?:number}

/** Clip a face against one supporting line, interpolating the full vertex at a cut. Pure. */
function trim(face:Vertex[],plane:Plane) {
  const distance=(v:Vertex)=>v.x*plane.x+v.z*plane.z-plane.d;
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
export function withinLand(part:Part,{planes}:Footprint):Part[] {
  const {position:p,normal:n,uv,indices:t,material}=part;
  const sides:Plane[]=[];
  for (const plane of planes) {
    let low=Infinity,high=-Infinity;
    for (let i=0;i<p.length;i+=3) {
      const d=p[i]*plane.x+p[i+2]*plane.z;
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
