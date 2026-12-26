import {STRIDE} from "./kn5Read";
import type {Face,SceneMesh} from "./sceneModels";

/** The generator batches a tile by material. Its lean wheel surface skips intermediate
 * vertices, but shares edges with the slab and kerb. Match both in world coordinates
 * before localising each piece, leaving corner contacts and stacked streets independent. Pure. */
export function walkPieces(meshes:readonly SceneMesh[],faces:Face[]):Face[][] {
  const points=new Map<string,number>(),edges=new Map<string,number>(),parent:number[]=[];
  function root(i:number) {
    while (parent[i]!==i) {
      parent[i]=parent[parent[i]];
      i=parent[i];
    }
    return i;
  }
  function edge(a:number,b:number,i:number) {
    if (a===b) return;
    const key=a<b ? a+"/"+b : b+"/"+a;
    const other=edges.get(key);
    if (other===undefined) edges.set(key,i);
    else parent[root(i)]=root(other);
  }

  for (const [mesh,first,count] of faces) {
    const {indices:t,vertices:v}=meshes[mesh],ids=new Uint32Array(v.length/(STRIDE/4));
    for (let i=0,k=0;i<ids.length;i++,k+=STRIDE/4) {
      const key=v[k]+"/"+v[k+1]+"/"+v[k+2];
      if (!points.has(key)) points.set(key,points.size);
      ids[i]=points.get(key)!;
    }
    for (let k=first*3;k<(first+count)*3;k+=3) {
      const i=parent.length,a=ids[t[k]],b=ids[t[k+1]],c=ids[t[k+2]];
      if (t[k]===t[k+1] || t[k]===t[k+2] || t[k+1]===t[k+2]) { parent.push(-1); continue; }
      parent.push(i);
      edge(a,b,i);edge(b,c,i);edge(c,a,i);
    }
  }

  // Point back into the original index ranges. A UV seam can have distinct vertices
  // at one spot, so the geometry itself must never be welded.
  const groups=new Map<number,Face[]>();
  let i=0;
  for (const [mesh,first,count] of faces) for (let n=first;n<first+count;n++,i++) {
    if (parent[i]<0) continue;
    const id=root(i);
    if (!groups.has(id)) groups.set(id,[]);
    const list=groups.get(id)!,last=list.at(-1);
    if (last && last[0]===mesh && last[1]+last[2]===n) last[2]++;
    else list.push([mesh,n,1]);
  }
  const pieces=[...groups.values()];
  // A separately edited collision may share no edge. Its owner is then ambiguous.
  // Keep the original grouping rather than lose that part on export.
  return pieces.some(piece=>!piece.some(([i])=>meshes[i].shown)) ? [faces] : pieces;
}
