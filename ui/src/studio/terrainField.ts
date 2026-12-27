import {clamp} from "./curves";
import {smooth, TERRAIN_LIMITS} from "./landscape";
import {pitEdge,pitSide,type Pit} from "./designCourse";
import type {Edges} from "./edges";
import type {RoadGuide, Row} from "./road";

export interface GroundPoint {
  x:number; z:number; h:number;
  /** Intermediate contacts from the previous row and across an open end. */
  previous?:GroundPoint[]; capCuts?:GroundPoint[];
}
export interface Bounds {x0:number; z0:number; x1:number; z1:number}
export interface Edge {a:GroundPoint; b:GroundPoint; dx:number; dz:number; length2:number; row:number; cap?:boolean; pitch?:number}
interface Branch extends Bounds {from:number; to:number; left?:Branch; right?:Branch}

/** One edge between two corners, with the road on its right, and the guide row where it starts. Pure. */
export function link(a:GroundPoint,b:GroundPoint,row=0):Edge {
  const dx=b.x-a.x,dz=b.z-a.z;
  return {a,b,dx,dz,length2:dx*dx+dz*dz,row};
}

/** A pit apron replaces the road contact on its side. Pure. */
function pair(row:Row,pit?:Pit):GroundPoint[] {
  const {left,right,h,rise,rim}=row;
  const edge=pit && pitEdge(pit,row),at=pit && pitSide(pit);
  return [edge && at===0 ? edge : {x:left.x,z:left.y,h:rim?.left ?? h+rise,
    ...rim && {previous:rim.leftCuts,capCuts:!edge ? rim.across : undefined}},
  edge && at===1 ? edge : {x:right.x,z:right.y,h:rim?.right ?? h-rise,...rim && {previous:rim.rightCuts}}];
}

/** One pair per row. Walk both sides with the pavement to the right, and cap open routes.
 * `beside` holds the entered road edges of the stretch that starts at each row, `bridge` and `tunnel` whether that
 * stretch is one, `clear` the free height of its tunnels, and `off` whether it is either and leaves the ground alone. The edges are those of the whole road. Pure. */
export function roadBoundary(surface:RoadGuide,pit?:Pit) {
  const points:GroundPoint[]=[], guide:Row[]=[], beside:(Edges|undefined)[]=[],bridge:boolean[]=[],tunnel:boolean[]=[],clear:number[]=[];
  for (const {rows,edges,bridge:deck,tunnel:tube,clear:free} of surface.parts) {
    // Two sections share the row at their joint. The stretch from there on belongs to the second.
    const joint=points.length-2,over=bridge.at(-1) || tunnel.at(-1);
    const transition=joint>=0 && rows[0].rim && guide.at(-1)?.rim && !!over!==!!(deck || tube);
    if (guide.length) { beside[guide.length-1]=edges; bridge[guide.length-1]=deck; tunnel[guide.length-1]=tube; clear[guide.length-1]=free; }
    for (let j=points.length ? 1 : 0;j<rows.length;j++) {
      guide.push(rows[j]);
      beside.push(edges);
      bridge.push(deck);
      tunnel.push(tube);
      clear.push(free);
      const ends=pair(rows[j],pit);
      points.push(ends[0],ends[1]);
    }
    // At an abutment two surfaces can meet in plan at different heights. The
    // transverse cap is the deck. Each side still ends at its own last contact.
    if (transition && rows.length>1) for (const [k,p] of pair(rows[0],pit).entries()) {
      const i=joint+k,q=points[i];
      if (over) {
        const next=points[i+2];
        if (p.h!==q.h) points[i+2]={...next,previous:[p,...next.previous ?? []]};
      } else {
        points[i]={...p,previous:p.h!==q.h ? [...q.previous ?? [],{x:q.x,z:q.z,h:q.h}] : q.previous};
      }
    }
  }
  return {points,guide,beside:beside.some(Boolean) ? beside : undefined,
    bridge:bridge.some(Boolean) ? bridge : undefined,tunnel:tunnel.some(Boolean) ? tunnel : undefined,clear,
    off:bridge.some(Boolean) || tunnel.some(Boolean) ? bridge.map((on,i)=>on || tunnel[i]) : undefined,...boundary(points)};
}

/** Reuse the same winding and end caps for the road, pit and outside of the verges. Stretches named by `off` are left
 * out, and the road is capped on both sides of them like at the end of a route. Pure. */
export function boundary(points:GroundPoint[],off?:boolean[]) {
  const edges:Edge[]=[];
  const join=(i:number,j:number)=>{
    const cap=(i>>1)===(j>>1);
    const cuts=cap ? points[Math.min(i,j)].capCuts : points[Math.max(i,j)].previous;
    let a=points[i];
    for (let k=0,n=cuts?.length ?? 0;k<=n;k++) {
      const b=k===n ? points[j] : cuts![i<j ? k : n-1-k];
      const edge=link(a,b,i>>1);
      if (cap) edge.cap=true;
      if (edge.length2) edges.push(edge);
      a=b;
    }
  };
  for (let i=2;i<points.length;i+=2) {
    if (off?.[i/2-1]) continue;
    join(i-2,i);
    join(i+1,i-1);
  }
  const last=points.length-2;
  const open=last>0 && (points[0].x!==points[last].x || points[0].z!==points[last].z ||
      points[1].x!==points[last+1].x || points[1].z!==points[last+1].z);
  // Whether a stretch leaves or reaches each row. A lap has its first and last row at the same place.
  const n=points.length/2,missing=(i:number)=>i<0 || i>n-2 ? open || !!off?.[i<0 ? n-2 : 0] : !!off?.[i];
  if (open || off) for (let i=0;i<(open ? n : n-1);i++) {
    const before=missing(i-1),after=missing(i);
    if (before && !after) join(2*i+1,2*i);
    if (after && !before) join(2*i,2*i+1);
  }
  return {edges,open};
}

/** A hierarchy over successive stretches prunes distant bends even on very long, narrow routes. Pure. */
function tree(edges:Edge[],from:number,to:number):Branch {
  if (to-from>12) {
    const mid=(from+to)>>>1, left=tree(edges,from,mid), right=tree(edges,mid,to);
    return {from,to,left,right,x0:Math.min(left.x0,right.x0),z0:Math.min(left.z0,right.z0),
      x1:Math.max(left.x1,right.x1),z1:Math.max(left.z1,right.z1)};
  }
  let x0=Infinity, x1=-Infinity, z0=Infinity, z1=-Infinity;
  for (let i=from;i<to;i++) {
    const {a,b}=edges[i];
    x0=Math.min(x0,a.x,b.x); x1=Math.max(x1,a.x,b.x);
    z0=Math.min(z0,a.z,b.z); z1=Math.max(z1,a.z,b.z);
  }
  return {from,to,x0,z0,x1,z1};
}

// Shared by the full field and distance-only sampling. At a corner the more
// lateral of two equally near edges determines the side of the road.
const TIE=1e-12;

function boxDistance(b:Bounds,x:number,z:number) {
  const dx=Math.max(0,b.x0-x,x-b.x1), dz=Math.max(0,b.z0-z,z-b.z1);
  return dx*dx+dz*dz;
}

/** Exact distance and interpolated height on the closest banked edge. Negative is under the asphalt. reach: farther edges are not looked
 * for, and the distance is infinite then. Pure. */
export function edgeField(edges:Edge[]) {
  const root=tree(edges,0,edges.length);
  let best=Infinity, height=0, inside=false, nearX=0, nearZ=0;
  let oppositeX=0, oppositeZ=0, closest=0, across=0;
  function visit(branch:Branch,x:number,z:number) {
    // On the second pass only a bank on the far side of the query can contribute.
    if (oppositeX || oppositeZ) {
      const farX=oppositeX>0 ? branch.x1 : branch.x0;
      const farZ=oppositeZ>0 ? branch.z1 : branch.z0;
      if ((farX-x)*oppositeX+(farZ-z)*oppositeZ<=0) return;
    }
    const {left,right,from,to}=branch;
    if (left && right) {
      const a=boxDistance(left,x,z), b=boxDistance(right,x,z);
      if (Math.min(a,b)<=best) visit(a<b ? left : right,x,z);
      if (Math.max(a,b)<=best) visit(a<b ? right : left,x,z);
      return;
    }
    for (let i=from;i<to;i++) {
      const {a,b,dx,dz,length2}=edges[i], px=x-a.x, pz=z-a.z;
      const t=clamp((px*dx+pz*dz)/length2,0,1);
      const ux=px-t*dx, uz=pz-t*dz, d=ux*ux+uz*uz;
      if (d>best*(1+TIE)) continue;
      // Two edges meet in the nearest corner. The one that the place lies further beside tells its side.
      const beside=Math.abs(dx*pz-dz*px)/Math.sqrt(length2);
      if (d>=best*(1-TIE) && beside<=across) continue;
      if ((oppositeX || oppositeZ) && (ux*oppositeX+uz*oppositeZ>=0 || dx*pz>dz*px)) continue;
      best=d;
      across=beside;
      closest=edges[i].row;
      nearX=ux;
      nearZ=uz;
      height=a.h+(b.h-a.h)*t;
      inside=dx*pz>dz*px;
    }
  }
  const field=(x:number,z:number,blend=false,reach=Infinity)=>{
    best=reach*reach;
    across=0;
    inside=false;
    oppositeX=oppositeZ=0;
    visit(root,x,z);
    if (reach<Infinity && best===reach*reach) return {d:Infinity,h:0,row:0};
    const d=Math.sqrt(best)*(inside ? -1 : 1), h=height,row=closest;
    if (!blend || d<=0 || d>TERRAIN_LIMITS.blend[1]+2) return {d,h,row};
    // Interpolate across the middle three quarters of a narrow gap. At its centre the
    // two banks contribute equally, so changing which one is nearest cannot leave a step.
    oppositeX=nearX;
    oppositeZ=nearZ;
    best=(7*d)**2;
    across=0;
    visit(root,x,z);
    const weight=smooth(clamp((d/(d+Math.sqrt(best))-.125)/.75,0,.5));
    return {d,h:h+(height-h)*weight,row};
  };
  searches.set(field,()=>distanceIndex(root,edges,field));
  return field;
}

export type Field=ReturnType<typeof edgeField> & {outlines?:number};
type Distance=(x:number,z:number)=>number;
const searches=new WeakMap<Field,()=>Distance>();

/** The same signed distance as a scalar field query. Build the packed index only
 * for sustained sampling, and let it go as soon as the cut is complete. Pure. */
export function distanceTo(field:Field):Distance {
  return searches.get(field)?.() ?? ((x,z)=>field(x,z).d);
}

/** A runoff narrows the space available for planting but the road still determines the
 * height and the station. A distance-only search can use the same road index. Pure. */
export function paintedField(road:Field,paint:(x:number,z:number)=>{d:number}):Field {
  const field:Field=(x,z,blend,reach)=>{
    const at=road(x,z,blend,reach);
    return {...at,d:Math.min(at.d,paint(x,z).d)};
  };
  searches.set(field,()=>{
    const distance=distanceTo(road);
    return (x,z)=>Math.min(distance(x,z),paint(x,z).d);
  });
  return field;
}

/** The distance to the nearest of several outlines that lie beside each other. Across a narrow gap the heights of two of them blend as within
 * one field. The row belongs to the first field, whose guide is the road. Pure. */
export function joinedField(first:Field,others:Field[]):Field {
  if (!others.length) return first;
  const field:Field=(x,z,blend=false,reach=Infinity)=>{
    let at=first(x,z,blend,reach);
    for (const field of others) {
      const b=field(x,z,blend,reach),[near,far]=b.d<at.d ? [b,at] : [at,b];
      let {h}=near;
      if (blend && near.d>0 && near.d<=TERRAIN_LIMITS.blend[1]+2 && far.d<Infinity)
        h+=(far.h-h)*smooth(clamp((near.d/(near.d+far.d)-.125)/.75,0,.5));
      at={d:near.d,h,row:at.row};
    }
    return at;
  };
  // The minimum of signed distances may belong to a more distant edge
  // if that outline encloses the sample. Keep this distinction when reusing cuts.
  field.outlines=others.length+1;
  searches.set(field,()=>{
    const parts=[first,...others].map(distanceTo);
    return (x,z)=>{
      let d=parts[0](x,z);
      for (let i=1;i<parts.length;i++) {
        const other=parts[i](x,z);
        if (other<d) d=other;
      }
      return d;
    };
  });
  return field;
}

/** Blur the road levels over roughly a city block. The surrounding land follows long climbs
 * while a short dip cuts into it and a crest needs a fill. Pure. */
export function regionalHeight(bounds:Bounds, nearest:ReturnType<typeof edgeField>) {
  const {x0,z0,x1,z1}=bounds;
  const cell=Math.max(48,(x1-x0)/64,(z1-z0)/64);
  const xStart=Math.floor(x0/cell)-3, zStart=Math.floor(z0/cell)-3;
  const w=Math.ceil(x1/cell)-xStart+4, h=Math.ceil(z1/cell)-zStart+4;
  let values=new Float64Array(w*h);
  for (let j=0;j<h;j++) for (let i=0;i<w;i++) {
    values[j*w+i]=nearest((xStart+i)*cell,(zStart+j)*cell).h;
  }
  for (const step of [1,w,1,w]) {
    const next=values.slice();
    for (let i=step;i<values.length-step;i++) next[i]=(values[i-step]+2*values[i]+values[i+step])/4;
    values=next;
  }
  return (x:number,z:number)=>{
    const u=x/cell-xStart, v=z/cell-zStart, i=Math.floor(u), j=Math.floor(v), k=j*w+i;
    const f=smooth(u-i), g=smooth(v-j);
    return (values[k]*(1-f)+values[k+1]*f)*(1-g)+(values[k+w]*(1-f)+values[k+w+1]*f)*g;
  };
}

/** A diagonal road can occupy a tiny strip of its axis-aligned box. Enclose
 * both edges in a second box along their mean direction. It can only reject
 * distant branches, so equal distances still resolve in field traversal order. */
function distanceIndex(root:Branch,edges:Edge[],field:Field):Distance {
  if (!edges.length) return ()=>Infinity;
  const segments=new Float64Array(edges.length*5);
  for (let i=0,k=0;i<edges.length;i++) {
    const {a,dx,dz,length2}=edges[i];
    if (!length2) return (x,z)=>field(x,z).d;
    segments[k++]=a.x; segments[k++]=a.z; segments[k++]=dx; segments[k++]=dz; segments[k++]=length2;
  }
  interface Slab extends Bounds {
    left?:Slab;right?:Slab;first:number;end:number;
    ux:number;uz:number;cx:number;cz:number;rx:number;rz:number;
  }
  function build({left,right,x0,x1,z0,z1,from,to}:Branch):Slab {
    const first=from*5,end=to*5;
    // The two kerbs face in opposite directions. A winding road can have
    // any direction here, since every endpoint participates in the bounds.
    let u=0,v=0;
    for (let i=first;i<end;i+=5) {
      const dx=segments[i+2],dz=segments[i+3];
      if (u*dx+v*dz<0) {u-=dx;v-=dz;} else {u+=dx;v+=dz;}
    }
    const length=Math.hypot(u,v)||1,ux=u/length,uz=v/length;
    let xMin=Infinity,xMax=-Infinity,zMin=Infinity,zMax=-Infinity;
    for (let i=first;i<end;i+=5) {
      const x=segments[i],z=segments[i+1],dx=segments[i+2],dz=segments[i+3],a=ux*x+uz*z,b=ux*z-uz*x;
      const c=a+ux*dx+uz*dz,d=b+ux*dz-uz*dx;
      xMin=Math.min(xMin,a,c);xMax=Math.max(xMax,a,c);
      zMin=Math.min(zMin,b,d);zMax=Math.max(zMax,b,d);
    }
    // A tenth of a micrometre covers projection roundoff at survey coordinates.
    return {x0,x1,z0,z1,left:left && build(left),right:right && build(right),first,end,ux,uz,
      cx:(xMin+xMax)/2,cz:(zMin+zMax)/2,rx:(xMax-xMin)/2+1e-7,rz:(zMax-zMin)/2+1e-7};
  }
  const start=build(root);
  // Allow for one near tie per edge, even if they all meet at a corner.
  const margin=1+2*TIE*(edges.length+1);
  let best=Infinity,inside=false,across=0,near=0;
  function visit(branch:Slab,x:number,z:number) {
    const {left,right,first,end,ux,uz,cx,cz,rx,rz}=branch;
    const sx=Math.max(0,Math.abs(ux*x+uz*z-cx)-rx),sz=Math.max(0,Math.abs(ux*z-uz*x-cz)-rz);
    if (sx*sx+sz*sz>best*(1+TIE)) return;
    if (left && right) {
      const a=boxDistance(left,x,z), b=boxDistance(right,x,z);
      if (Math.min(a,b)<=best) visit(a<b ? left : right,x,z);
      if (Math.max(a,b)<=best) visit(a<b ? right : left,x,z);
      return;
    }
    for (let i=first;i<end;i+=5) {
      const px=x-segments[i],pz=z-segments[i+1],dx=segments[i+2],dz=segments[i+3],length2=segments[i+4];
      const t=clamp((px*dx+pz*dz)/length2,0,1);
      const ax=px-t*dx,az=pz-t*dz,d=ax*ax+az*az;
      if (d>best*(1+TIE)) continue;
      const beside=Math.abs(dx*pz-dz*px)/Math.sqrt(length2);
      if (d>=best*(1-TIE) && beside<=across) continue;
      near=i; best=d; across=beside; inside=dx*pz>dz*px;
    }
  }
  return (x,z)=>{
    inside=false;
    across=0;
    // The last winner is a real segment and bounds the next search even on
    // the other side of a bend. Leave room for ties and for a point exactly
    // on the edge. The winning distance is always measured afresh.
    const px=x-segments[near],pz=z-segments[near+1],dx=segments[near+2],dz=segments[near+3],length2=segments[near+4];
    const t=clamp((px*dx+pz*dz)/length2,0,1);
    const ax=px-t*dx,az=pz-t*dz;
    best=(ax*ax+az*az)*margin+1e-12;
    visit(start,x,z);
    return Math.sqrt(best)*(inside ? -1 : 1);
  };
}
