import type {Mesh,Paint,Part} from "./model";
import {writeTangent} from "./export/kn5";

/** The columns of the normal matrix, up to a common scale. A reflected model keeps
 * its original frame and face order. Pure. */
export function axes(m:ArrayLike<number>) {
  const n:number[]=[];
  for (const [a,b] of [[4,8],[8,0],[0,4]]) {
    n.push(m[a+1]*m[b+2]-m[a+2]*m[b+1],m[a+2]*m[b]-m[a]*m[b+2],m[a]*m[b+1]-m[a+1]*m[b],0);
  }
  return m[0]*n[0]+m[1]*n[1]+m[2]*n[2]>0 ? n : undefined;
}

/** Transform one normal or tangent to the shared frame, preserving its original length. */
function direction(out:Float32Array,i:number,m:ArrayLike<number>,x:number,h:number,z:number) {
  const a=m[0]*x+m[4]*h+m[8]*z,b=m[1]*x+m[5]*h+m[9]*z,c=m[2]*x+m[6]*h+m[10]*z;
  const length=Math.sqrt((x*x+h*h+z*z)/(a*a+b*b+c*c)) || 0;
  out[i]=a*length; out[i+1]=b*length; out[i+2]=c*length;
}

export interface Member {model:Pick<Mesh,"parts">;m:ArrayLike<number>;n:number[]}
interface Source {part:Part;member:Member}

/** Bring model parts with a common finish into a single frame, without joining their physics. Pure. */
function combined(material:Paint,sources:Source[]):Part {
  const vertices=sources.reduce((sum,s)=>sum+s.part.position.length/3,0);
  const position=new Float32Array(3*vertices),normal=new Float32Array(3*vertices),uv=new Float32Array(2*vertices);
  const tangent=material.normalMap || sources.some(s=>s.part.tangent) ? new Float32Array(4*vertices) : undefined;
  const indices=new Uint32Array(sources.reduce((sum,s)=>sum+s.part.indices.length,0)), axis=new Float32Array(3);
  let start=0,next=0;
  for (const {part,member:{m,n}} of sources) {
    const {position:p,normal:q}=part;
    uv.set(part.uv,2*start);
    for (let i=0;i<p.length;i+=3) {
      const row=start+i/3;
      for (let k=0;k<3;k++) position[3*row+k]=m[k]*p[i]+m[4+k]*p[i+1]+m[8+k]*p[i+2]+m[12+k];
      direction(normal,3*row,n,q[i],q[i+1],q[i+2]);
      if (tangent) {
        // Derive a missing tangent before rotation so a normal map keeps its local axes.
        writeTangent(axis,0,q[i],q[i+1],part.tangent,i/3);
        direction(tangent,4*row,m,axis[0],axis[1],axis[2]);
        tangent[4*row+3]=part.tangent?.[4*i/3+3] ?? 1;
      }
    }
    for (const index of part.indices) indices[next++]=start+index;
    start+=p.length/3;
  }
  return {position,normal,uv,indices,tangent,material};
}

/** One visual part per material, with each source transformed into the shared frame. Pure. */
export function transformedParts(members:readonly Member[]):Part[] {
  const pieces=new Map<Paint,Source[]>();
  for (const member of members) for (const part of member.model.parts) {
    if (!pieces.has(part.material)) pieces.set(part.material,[]);
    pieces.get(part.material)!.push({member,part});
  }
  return Array.from(pieces,([paint,sources])=>combined(paint,sources));
}
