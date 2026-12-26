import {unzlibSync} from "fflate";
import {trim,type Vertex} from "../ground/trim";
import {decode,decodeBytes,type Kit,type Part} from "../model";
import type {Placement} from "../scenery";
import type {ModelSize,ModelSizes} from "../sceneryCatalog";
import type {TerrainSites} from "../terrain";
import {boundary,edgeField,joinedField,type GroundPoint} from "../terrainField";
import {volume} from "./carve";
import {asphalt,HEADROOM} from "./clearance";
import {frame} from "./frame";

type Road=Pick<TerrainSites,"points"|"lanes"|"tunnel"|"clear">;
type Plant=ModelSize & Partial<Pick<Kit["models"][string],"ready"|"parts">>;
type Mask=NonNullable<Kit["cutouts"]>[string];

const masks=new WeakMap<Mask,Uint8Array>();
/** The clipped leaf polygon in texture coordinates. Check every texel row that it
 * crosses, including opaque leaves between three transparent corners. Pure. */
function opaque(face:Vertex[],mask:Mask) {
  const {width:w,height:h}=mask;
  let bits=masks.get(mask);
  if (!bits) {
    bits=unzlibSync(decodeBytes(mask.data));
    if (!(Number.isSafeInteger(w) && w>0 && Number.isSafeInteger(h) && h>0 && bits.length===Math.ceil(w*h/8)))
      throw new Error("Invalid Studio leaf mask");
    masks.set(mask,bits);
  }
  const uv=face.map(({values:[,u,v]})=>({x:Math.fround(u)*w,y:Math.fround(v)*h}));
  const rows=uv.map(p=>Math.floor(p.y));
  for (let y=Math.min(...rows);y<=Math.max(...rows);y++) {
    let lo=Infinity,hi=-Infinity;
    for (let i=0;i<uv.length;i++) {
      const a=uv[i],b=uv[(i+1)%uv.length];
      if (a.y>=y && a.y<y+1) {lo=Math.min(lo,a.x); hi=Math.max(hi,a.x);}
      for (let row=y;row<=y+1;row++) if ((a.y<row)!==(b.y<row)) {
        const x=a.x+(b.x-a.x)*(row-a.y)/(b.y-a.y);
        lo=Math.min(lo,x); hi=Math.max(hi,x);
      }
    }
    const start=((y%h+h)%h)*w;
    for (let x=Math.floor(lo);x<=Math.floor(hi);x++) {
      const k=start+(x%w+w)%w;
      if (bits[k>>3] & (1<<(k&7))) return true;
    }
  }
  return false;
}

/** Index one shared mesh from the outer leaves inward. Most instances are out
 * of reach, and on a roadside slope only a few branches need clipping. Pure. */
function index({position:p,indices,uv,material}:Part) {
  // A decoded index can be a view into the entire interleaved model. Keep just the indices.
  const t=indices.byteOffset ? indices.slice() : indices;
  const radius=new Float32Array(t.length/3),low=radius.slice(),high=radius.slice();
  for (let i=0;i<t.length;i+=3) {
    const a=3*t[i],b=3*t[i+1],c=3*t[i+2];
    radius[i/3]=Math.max(p[a]**2+p[a+2]**2,p[b]**2+p[b+2]**2,p[c]**2+p[c+2]**2);
    low[i/3]=Math.min(p[a+1],p[b+1],p[c+1]); high[i/3]=Math.max(p[a+1],p[b+1],p[c+1]);
  }
  const order=Uint32Array.from(radius,(_,i)=>i).sort((a,b)=>radius[b]-radius[a]);
  const corner=(k:number):Vertex=>({x:p[k*3],z:p[k*3+2],values:[p[k*3+1],uv[k*2],uv[k*2+1]]});
  return {p,t,material,radius,low,high,order,corner};
}
const shapes=new WeakMap<Plant,{parts:ReturnType<typeof index>[];reach:number}>();
function branches(model:Plant) {
  let shape=shapes.get(model);
  if (!shape) {
    const parts=(model.ready ?? model.parts!.map(decode)).map(index);
    // Measure reach from the pivot, even if the crown is entirely on one side of the trunk.
    const reach=Math.sqrt(parts.reduce((r,p)=>Math.max(r,p.radius[p.order[0]] ?? 0),0));
    shapes.set(model,shape={parts,reach});
  }
  return shape;
}

/** The space above one banked asphalt triangle, in the plant's local frame.
 * Stop at the road surface so that a crown just below a bridge stays there. Pure. */
function obstructs(part:ReturnType<typeof index>,tree:Placement,m:number[],face:GroundPoint[],top:number,d2:number,mask?:Mask) {
  const {p,t,radius,low,high,order,corner}=part;
  const {x,h,z,scale}=tree,[a,b,e]=face;
  const x0=Math.min(a.x,b.x,e.x),x1=Math.max(a.x,b.x,e.x);
  const z0=Math.min(a.z,b.z,e.z),z1=Math.max(a.z,b.z,e.z);
  const gap=Math.max(x0-x,0,x-x1)**2+Math.max(z0-z,0,z-z1)**2;
  const nearest=Math.max(gap/(scale*scale),d2);
  if (radius[order[0]]<nearest) return false;
  const y0=(Math.min(a.h,b.h,e.h)-h)/scale,y1=(Math.max(a.h,b.h,e.h)+top-h)/scale;
  let planes:ReturnType<typeof volume>|undefined;
  const c=m[0],s=m[6];
  for (let n=0;n<order.length;n++) {
    const k=order[n];
    if (radius[k]<nearest) break;
    if (high[k]<=y0 || low[k]>=y1) continue;
    const i=t[3*k],j=t[3*k+1],l=t[3*k+2];
    const xi=x+c*p[3*i]+s*p[3*i+2],xj=x+c*p[3*j]+s*p[3*j+2],xl=x+c*p[3*l]+s*p[3*l+2];
    if (Math.min(xi,xj,xl)>x1 || Math.max(xi,xj,xl)<x0) continue;
    const zi=z-s*p[3*i]+c*p[3*i+2],zj=z-s*p[3*j]+c*p[3*j+2],zl=z-s*p[3*l]+c*p[3*l+2];
    if (Math.min(zi,zj,zl)>z1 || Math.max(zi,zj,zl)<z0) continue;
    planes ??= volume(face,tree,m,top,0);
    if (!planes.length) return false;
    let ring=[corner(i),corner(j),corner(l)];
    for (const plane of planes) {
      ring=trim(ring,plane);
      if (ring.length<3) break;
    }
    // A vertical card can lie exactly along the boundary without entering the lane.
    if (ring.length<3 || planes.some(side=>ring.every(v=>
      v.x*side.x+v.z*side.z+v.values[0]*side.h>=side.d))) continue;
    if (!mask || opaque(ring,mask)) return true;
  }
  return false;
}

/** Test all lanes at the foot, including the road under a viaduct and inside
 * a tunnel. A mountain above it can still carry a forest. Pure. */
function passage(sites:Road,cutouts?:Kit["cutouts"]) {
  const edges=(points:GroundPoint[])=>edgeField(boundary(points).edges);
  const field=joinedField(edges(sites.points),sites.lanes.map(l=>edges(l.own)));
  let width=0;
  const road=asphalt(sites),tubes=new Map<GroundPoint,number>();
  for (const {points,tunnel,clear} of [sites,...sites.lanes.map(l=>({...l,points:l.own}))]) {
    // Bound a query for a distant plant but still find the banks from underneath a wide deck.
    for (let i=0;i<points.length;i+=2)
      width=Math.max(width,Math.hypot(points[i].x-points[i+1].x,points[i].z-points[i+1].z));
    // The first corner of either triangle lies on the row where its stretch begins.
    tunnel?.forEach((on,i)=>{
      if (on) for (const k of [2*i,2*i+1]) tubes.set(points[k],clear[i]);
    });
  }
  return (tree:Placement,model:Plant)=>{
    const {x,z,scale,yaw}=tree,shape=branches(model);
    const d=Math.max(0,field(x,z,false,width+shape.reach*scale).d)/scale;
    if (d>shape.reach) return false;
    for (const part of shape.parts) {
      const {material,radius,order}=part;
      if (!order.length || radius[order[0]]<d*d) continue;
      const mask=material.cutout && material.texture ? cutouts?.[material.texture] : undefined;
      if (material.cutout && material.texture && !mask) continue;
      const reach=scale*Math.sqrt(radius[order[0]]),m=frame(yaw).map(v=>v*scale);
      for (const face of road.over(x-reach,z-reach,x+reach,z+reach))
        if (obstructs(part,tree,m,face,tubes.get(face[0]) ?? HEADROOM,d*d,mask)) return true;
    }
    return false;
  };
}

/** After the last random roll, hide only the obstructing sites. Keep their place in the sequence
 * for density, undo and saved clearings. A separate trunk and crown share the same foot. */
export function guardPlants(items:Placement[],sites:Road,bank:ModelSizes,cutouts?:Kit["cutouts"]) {
  let hits:ReturnType<typeof passage>|undefined;
  for (let i=0;i<items.length;i++) {
    const p=items[i],model:Plant=bank[p.key];
    if (p.layer!=="vegetation" || p.hidden || !(model?.ready || model?.parts?.length)) continue;
    if (!(hits ??= passage(sites,cutouts))(p,model)) continue;
    const same=(q:Placement)=>q.layer===p.layer && q.x===p.x && q.z===p.z;
    for (let j=i;j>=0 && same(items[j]);j--) items[j].hidden=true;
    for (let j=i+1;j<items.length && same(items[j]);j++) items[j].hidden=true;
  }
}
