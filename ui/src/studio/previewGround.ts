import type {Sculpted} from "./sculpt/painter";
import type {Photo} from "./ground/pictures";

export type ViewBox=[number,number,number,number,number,number];
interface Mesh {positions:Float32Array; triangles:Uint32Array; normal?:Float32Array<ArrayBuffer>}

/** Bounds of the whole position buffer, or of just the faces sharing one picture. Pure. */
function bounds(p:Float32Array,t?:Uint32Array,start=0,end=p.length/3):ViewBox {
  let x=Infinity,y=Infinity,z=Infinity,X=-Infinity,Y=-Infinity,Z=-Infinity;
  for (let k=start;k<end;k++) {
    const i=3*(t ? t[k] : k),a=p[i],b=p[i+1],c=p[i+2];
    x=Math.min(x,a); X=Math.max(X,a);
    y=Math.min(y,b); Y=Math.max(Y,b);
    z=Math.min(z,c); Z=Math.max(Z,c);
  }
  return [x,y,z,X,Y,Z];
}

/** Three.js indexed vertex normals, including the preview bed. Match the renderer's
 * subtraction and rounding order exactly. Unused and zero-area points keep a zero
 * vector, unlike the up direction used by the soil and placement rules. Pure. */
export function lighting(p:Float32Array,t:Uint32Array) {
  const n=new Float32Array(p.length);
  for (let i=0;i<t.length;i+=3) {
    const a=3*t[i],b=3*t[i+1],c=3*t[i+2];
    const x=p[c]-p[b],y=p[c+1]-p[b+1],z=p[c+2]-p[b+2];
    const u=p[a]-p[b],v=p[a+1]-p[b+1],w=p[a+2]-p[b+2];
    const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
    n[a]+=nx; n[a+1]+=ny; n[a+2]+=nz;
    n[b]+=nx; n[b+1]+=ny; n[b+2]+=nz;
    n[c]+=nx; n[c+1]+=ny; n[c+2]+=nz;
  }
  for (let i=0;i<n.length;i+=3) {
    const x=n[i],y=n[i+1],z=n[i+2],scale=1/(Math.sqrt(x*x+y*y+z*z) || 1);
    n[i]=x*scale; n[i+1]=y*scale; n[i+2]=z*scale;
  }
  return n;
}

/** Complete the surface in the terrain worker. Key pictures by their first index
 * so empty tiles and groups with no picture cannot shift the bounds. Pure. */
export function previewBounds({positions,triangles}:Pick<Mesh,"positions"|"triangles">,photos?:(Photo|null)[],ends?:Uint32Array,
  previous?:Record<number,ViewBox>,dirty?:Set<number>) {
  const photoBounds:Record<number,ViewBox>={};
  if (photos && ends) for (let j=0,start=0;j<ends.length;start=ends[j++]) {
    if (photos[j] && ends[j]>start) photoBounds[start]=
      previous?.[start] && !dirty?.has(start) ? previous[start] : bounds(positions,triangles,start,ends[j]);
  }
  return {box:bounds(positions),photoBounds};
}

export function previewGround(mesh:Mesh,photos?:(Photo|null)[],ends?:Uint32Array) {
  return {normal:mesh.normal ?? lighting(mesh.positions,mesh.triangles),...previewBounds(mesh,photos,ends)};
}

interface Cut extends Mesh {distances:Float32Array;grip?:Uint8Array;sculpted?:Sculpted}
type Values=Float32Array|Uint32Array|Uint8Array;

/** Keep the worker's cut for subsequent edits. Structured cloning would also copy
 * the unused capacity of every tile buffer. Transfer only the occupied ranges,
 * preserving shared positions and brush limits when cliffs kept the same vertices. */
export function carryGround<T extends Cut>(mesh:T,transfer:Transferable[]):T {
  const sent=new Map<Values,Values>();
  function copy<A extends Values>(values:A):A {
    const known=sent.get(values);
    if (known) return known as A;
    const out=values.slice();
    sent.set(values,out);
    transfer.push(out.buffer);
    return out as A;
  }
  const {positions,triangles,distances,grip,sculpted}=mesh,cut=sculpted?.cut;
  return {...mesh,positions:copy(positions),triangles:copy(triangles),distances:copy(distances),
    ...grip && {grip:copy(grip)},
    ...sculpted && {sculpted:{...sculpted,banks:copy(sculpted.banks),base:copy(sculpted.base),
      ...sculpted.floor && {floor:copy(sculpted.floor)},...sculpted.roof && {roof:copy(sculpted.roof)},
      ...cut && {cut:{positions:copy(cut.positions),triangles:copy(cut.triangles),base:copy(cut.base),banks:copy(cut.banks)}}}}};
}
