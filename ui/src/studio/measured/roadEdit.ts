import {packRoad,readRoad,type RoadPiece} from "./road";

type Surface=RoadPiece[]|undefined;
const pieces=(items:RoadPiece[])=>items.length ? items : undefined;

/** Place a run of measured faces after a given number of rows. Pure. */
export function offsetRoad(surface:Surface,by:number) {
  return by ? surface?.map(({from,to,data})=>({from:from+by,to:to+by,data})) : surface;
}

/** A reversal swaps both longitudinal and lateral coordinates. Two swaps preserve winding. Pure. */
export function reverseRoad(surface:Surface,last:number) {
  return surface?.map(part=>{
    const data=readRoad(part),vertices=data.vertices.slice();
    for (let i=0;i<vertices.length;i+=3) {
      vertices[i]=part.to-part.from-vertices[i];
      vertices[i+1]=1-vertices[i+1];
    }
    return packRoad(last-part.to,last-part.from,{...data,vertices});
  }).reverse();
}

/** Reset the height above the banked plane without changing the tyre contacts. Pure. */
export function flatRoad(surface:Surface) {
  return surface?.map(part=>{
    const data=readRoad(part),vertices=data.vertices.slice();
    for (let i=2;i<vertices.length;i+=3) vertices[i]=0;
    return packRoad(part.from,part.to,{...data,vertices});
  });
}

/** New row numbers after inserting a height mark. Map fractions by the original row positions. Pure. */
export function reindexRoad(surface:Surface,rows:number[]) {
  const at=(q:number)=>{
    let lo=0,hi=rows.length-1;
    while (lo+1<hi) {
      const m=(lo+hi)>>1;
      if (rows[m]<=q) lo=m; else hi=m;
    }
    return lo+(q-rows[lo])/(rows[hi]-rows[lo]);
  };
  return surface?.map(part=>{
    const data=readRoad(part),vertices=data.vertices.slice(),from=at(part.from);
    for (let i=0;i<vertices.length;i+=3) vertices[i]=at(vertices[i]+part.from)-from;
    return packRoad(from,at(part.to),{...data,vertices});
  });
}

/** Clip each triangle against a new section joint. Intersections on a shared diagonal
 * use the same two endpoints in both pieces, including their measured height. Pure. */
function half(part:RoadPiece,q:number,before:boolean):RoadPiece|undefined {
  const {vertices:v,indices:t,grip:g}=readRoad(part),n=v.length/3,cut=q-part.from;
  const vertices:number[]=[],indices:number[]=[],grip:number[]=[],known=new Map<number,number>();
  const span=part.to-part.from,end=Math.ceil(cut),start=Math.floor(cut);
  const local=(k:number)=>before ? k<=end-1 ? k : end-1+(k-end+1)/(cut-end+1) :
    k>=start+1 ? k-start : (k-cut)/(start+1-cut);
  function vertex(i:number,j=i) {
    if (j<i) [i,j]=[j,i];
    const key=i*n+j,old=known.get(key);
    if (old!==undefined) return old;
    const id=vertices.length/3,a=3*i,b=3*j;
    if (i===j) vertices.push(local(v[a]),v[a+1],v[a+2]);
    else {
      const u=(cut-v[a])/(v[b]-v[a]);
      vertices.push(before ? end : 0,v[a+1]+u*(v[b+1]-v[a+1]),v[a+2]+u*(v[b+2]-v[a+2]));
    }
    known.set(key,id);
    return id;
  }
  for (let i=0;i<t.length;i+=3) {
    const face:number[]=[];
    let prev=t[i+2];
    for (let j=i;j<i+3;j++) {
      const p=t[j],a=v[3*prev]-cut,b=v[3*p]-cut;
      if (a*b<0) face.push(vertex(p,prev));
      if (before ? b<=0 : b>=0) face.push(vertex(p));
      prev=p;
    }
    for (let j=2;j<face.length;j++) { indices.push(face[0],face[j-1],face[j]); grip.push(g[i/3]); }
  }
  if (!grip.length) return;
  return packRoad(before ? part.from : 0,before ? part.from+end : span-start,
    {vertices:Float64Array.from(vertices),indices:Uint32Array.from(indices),grip:Uint8Array.from(grip)});
}

/** Cut at a fractional row. Retain the compressed measurements of all unaffected pieces. Pure. */
export function cutRoad(surface:Surface,q:number) {
  const left:RoadPiece[]=[],right:RoadPiece[]=[];
  for (const part of surface ?? []) {
    if (part.to<=q) left.push(part);
    else if (part.from>=q) right.push(...offsetRoad([part],-Math.floor(q))!);
    else {
      const a=half(part,q,true),b=half(part,q,false);
      if (a) left.push(a);
      if (b) right.push(b);
    }
  }
  return [pieces(left),pieces(right)] as const;
}
