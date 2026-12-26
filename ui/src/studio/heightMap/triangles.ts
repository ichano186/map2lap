import type {HeightTile} from "./map";

/** Unfold the occupied cells of a measured surface. Counter-clockwise seen from above.
 * The two halves of a cell may use different pictures or there may be only one of them. Pure. */
export function heightTriangles({across,down,x,z,step,values,faces,edges,triangles}:HeightTile) {
  const count=values.length, position=new Float32Array(count*3+edges.length);
  for (let j=0,k=0;count && j<=down;j++) for (let i=0;i<=across;i++,k++) {
    position[k*3]=x+step*i;
    position[k*3+1]=values[k];
    position[k*3+2]=z+step*j;
  }
  position.set(edges,count*3);
  const indices=new Uint32Array(faces.length*6+triangles.length);
  let p=0;
  for (let j=0,f=0;j<down;j++) for (let i=0;i<across;i++,f++) {
    const mask=faces[f],a=f+j,b=a+1,c=a+across+1,d=c+1;
    if (mask&1) { indices[p++]=a; indices[p++]=c; indices[p++]=b; }
    if (mask&2) { indices[p++]=d; indices[p++]=b; indices[p++]=c; }
    if (mask&4) { indices[p++]=a; indices[p++]=d; indices[p++]=b; }
    if (mask&8) { indices[p++]=a; indices[p++]=c; indices[p++]=d; }
  }
  for (let i=0;i<triangles.length;i++) indices[p++]=count+triangles[i];
  return {position,indices:indices.subarray(0,p)};
}
