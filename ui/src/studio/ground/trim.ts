import type {Footprint} from "../footprint";
import type {Part} from "../model";

// A vertical edge of the footprint can lean in the local frame of a tilted model.
export type Plane=Footprint["planes"][number] & {h?:number};
export interface Vertex {x:number; z:number; values:number[]; out?:number; original?:boolean}

/** Clip a face against one supporting line, interpolating the full vertex at a cut. Pure. */
export function trim(face:Vertex[],plane:Plane,other?:Vertex[]) {
  const distance=(v:Vertex)=>{
    const x=v.x*plane.x,z=v.z*plane.z,h=v.values[0]*(plane.h ?? 0),d=x+z+h-plane.d;
    // Successive cuts on the shared diagonal of a pair of asphalt faces must meet.
    // Allow round-off in the projection and interpolation, well below float vertex precision.
    return other && Math.abs(d)<=32*Number.EPSILON*(Math.abs(x)+Math.abs(z)+Math.abs(h)+Math.abs(plane.d)+1) ? 0 : d;
  };
  const next:Vertex[]=[];
  let a=face.at(-1)!,da=distance(a),removed=false;
  for (const b of face) {
    const db=distance(b);
    if (da*db<0) {
      const t=da/(da-db);
      const cut={x:a.x+t*(b.x-a.x),z:a.z+t*(b.z-a.z),values:a.values.map((v,i)=>v+t*(b.values[i]-v))};
      next.push(cut);
      other?.push(cut);
    }
    if (db<=0) next.push(b);
    else removed=true;
    if (db>=0) other?.push(b);
    a=b; da=db;
  }
  return removed ? next : face;
}

/** Cut pavement and its markings at the same polygon as the terrain. A face may cross the
 * boundary even when none of its corners lies inside. Keep the texture phase across the cut. Pure. */
export function withinLand(part:Part,{planes}:{planes:Plane[]}):Part[] {
  const {position:p}=part;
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
  return cutFaces(part,face=>{
    for (const plane of sides) {
      face=trim(face,plane);
      if (face.length<3) return [];
    }
    return [face];
  });
}

/** A cut narrower than one Float32 step collapses along a seam. A wall may be vertical,
 * so reject a new triangle only if it has exactly zero area in all three dimensions. Pure. */
function collapsed(a:Vertex,b:Vertex,c:Vertex) {
  const x=Math.fround(a.x),y=Math.fround(a.values[0]),z=Math.fround(a.z);
  const u=Math.fround(b.x)-x,v=Math.fround(b.values[0])-y,w=Math.fround(b.z)-z;
  const r=Math.fround(c.x)-x,s=Math.fround(c.values[0])-y,t=Math.fround(c.z)-z;
  return u*s===v*r && u*t===w*r && v*t===w*s;
}

/** Rebuild only parts touched by a cut. Reuse shared original corners and interpolate all new attributes. Pure. */
export function cutFaces(part:Part,clip:(face:Vertex[])=>Vertex[][]):Part[] {
  const {position:p,normal:n,uv,indices:t,material}=part;
  let changed=false;
  const cache:Vertex[]=[],points:number[]=[],normals:number[]=[],coords:number[]=[],faces:number[]=[];
  const at=(i:number)=>cache[i] ??= {x:p[3*i],z:p[3*i+2],original:true,
    values:[p[3*i+1],n[3*i],n[3*i+1],n[3*i+2],uv[2*i],uv[2*i+1]]};
  const emit=(v:Vertex)=>{
    if (v.out!==undefined) return v.out;
    const [y,a,b,c,u,w]=v.values,length=v.original ? 1 : Math.hypot(a,b,c)||1;
    v.out=points.length/3;
    points.push(v.x,y,v.z); normals.push(a/length,b/length,c/length); coords.push(u,w);
    return v.out;
  };
  for (let i=0;i<t.length;i+=3) {
    const input=[at(t[i]),at(t[i+1]),at(t[i+2])],pieces=clip(input);
    changed ||= pieces.length!==1 || pieces[0]!==input;
    for (const face of pieces) for (let j=2;j<face.length;j++) {
      if (face!==input && collapsed(face[0],face[j-1],face[j])) continue;
      faces.push(emit(face[0]),emit(face[j-1]),emit(face[j]));
    }
  }
  if (!changed) return [part];
  return faces.length ? [{material,position:new Float32Array(points),normal:new Float32Array(normals),
    uv:new Float32Array(coords),indices:new Uint32Array(faces)}] : [];
}
