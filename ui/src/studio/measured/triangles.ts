import {gripShift,type HeightTile} from "./map";

/** Unfold the occupied cells of a measured surface. Counter-clockwise seen from above.
 * The two halves of a cell may use different pictures or there may be only one of them. Pure. */
export function heightTriangles({across,down,x,z,step,values,faces,edges,triangles,edgeGrip}:HeightTile) {
  const count=values.length, position=new Float32Array(count*3+edges.length);
  for (let j=0,k=0;count && j<=down;j++) for (let i=0;i<=across;i++,k++) {
    position[k*3]=x+step*i;
    position[k*3+1]=values[k];
    position[k*3+2]=z+step*j;
  }
  position.set(edges,count*3);
  const indices=new Uint32Array(faces.length*6+triangles.length);
  const grip=new Uint8Array(indices.length/3);
  let p=0;
  for (let j=0,f=0;j<down;j++) for (let i=0;i<across;i++,f++) {
    const mask=faces[f],a=f+j,b=a+1,c=a+across+1,d=c+1;
    if (mask&1) { grip[p/3]=(mask>>gripShift(1))&3; indices[p++]=a; indices[p++]=c; indices[p++]=b; }
    if (mask&2) { grip[p/3]=(mask>>gripShift(2))&3; indices[p++]=d; indices[p++]=b; indices[p++]=c; }
    if (mask&4) { grip[p/3]=(mask>>gripShift(4))&3; indices[p++]=a; indices[p++]=d; indices[p++]=b; }
    if (mask&8) { grip[p/3]=(mask>>gripShift(8))&3; indices[p++]=a; indices[p++]=c; indices[p++]=d; }
  }
  if (edgeGrip) grip.set(edgeGrip,p/3);
  for (let i=0;i<triangles.length;i++) indices[p++]=count+triangles[i];
  return {position,indices:indices.subarray(0,p),grip:grip.subarray(0,p/3)};
}
