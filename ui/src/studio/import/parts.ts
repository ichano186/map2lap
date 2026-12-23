import {STRIDE} from "./kn5Read";

const FLOATS=STRIDE/4;
/** Connected parts of a mesh, joined where vertices share a place: per vertex the number of its part's first vertex. Pure. */
export function partsOf(v:Float32Array,indices:Uint16Array) {
  const n=v.length/FLOATS, parent=Uint32Array.from({length:n},(_,i)=>i), same=new Map<string,number>();
  const root=(i:number)=>{ while (parent[i]!==i) i=parent[i]=parent[parent[i]]; return i; };
  const join=(a:number,b:number)=>{ a=root(a); b=root(b); if (a!==b) parent[Math.max(a,b)]=Math.min(a,b); };
  for (let i=0;i<n;i++) {
    const key=v[i*FLOATS].toFixed(2)+","+v[i*FLOATS+1].toFixed(2)+","+v[i*FLOATS+2].toFixed(2), other=same.get(key);
    if (other===undefined) same.set(key,i);
    else join(i,other);
  }
  for (let k=0;k<indices.length;k+=3) { join(indices[k],indices[k+1]); join(indices[k],indices[k+2]); }
  return parent.map((_,i)=>root(i));
}
