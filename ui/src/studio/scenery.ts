import type {FastDesign} from "./fastDesign";
import {COPIES} from "../editor/scene/inspect";
import {EXTRA_PREVIEW_ROWS, STRIPS} from "./pavement";
import {SCENERY, type Layer, type ModelBank} from "./sceneryCatalog";
import type {shapeTerrain, TerrainSites} from "./terrain";
import type {GroundPoint} from "./terrainField";

type Ground=ReturnType<typeof shapeTerrain>;

/** Leave space for the ground, asphalt and shared model bank, including the graphics card's copies.
 * The estimate includes a second set of matrices while a worker result replaces the current one. Pure. */
export function previewCapacity(memoryGb:number,sites:TerrainSites,mesh:Ground) {
  const rows=sites.points.length/2+EXTRA_PREVIEW_ROWS;
  // XYZ, normals, UVs and three colour bytes per road vertex. Six 32-bit indices per strip.
  const road=rows*((STRIPS+1)*35+STRIPS*24)*COPIES;
  const land=mesh.positions.byteLength*2+mesh.distances.byteLength+mesh.triangles.byteLength;
  const worker=sites.coords.byteLength+sites.base.byteLength+sites.edgeHeight.byteLength;
  // Room for the decoded kits, foliage atlases and shader textures. Each placement uses a source
  // matrix, two draw buffers, a spatial index entry and temporary JS records during regeneration.
  const available=memoryGb*1024**3-road-land*(1+COPIES)-worker-32*1024**2;
  return Math.max(0,Math.floor(available/1024));
}
export interface Placement extends GroundPoint {
  key:string;
  scale:number;
  yaw:number;
  tilt?:number;
  stretch?:number;
  foundation?:number;
  shade?:number;
}

/** Query the exact, piecewise linear surface in the preview. Index the road bed too, since
 * the nearest edge of a crossing can belong to a different leg than the road underneath. Pure. */
export function terrainSampler({positions:p,triangles:t,distances}:Ground) {
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
  for (let i=0;i<p.length;i+=3) {
    x0=Math.min(x0,p[i]); x1=Math.max(x1,p[i]);
    z0=Math.min(z0,p[i+2]); z1=Math.max(z1,p[i+2]);
  }
  // Keep the index near 48k cells even on long narrow stages. A square grid with a fixed
  // column count puts both sides of kilometres of road in the same few buckets.
  const cell=Math.max(9,Math.sqrt((x1-x0)*(z1-z0)/48000),Math.max(x1-x0,z1-z0)/2048);
  const col=(x:number)=>Math.floor((x-x0)/cell), row=(z:number)=>Math.floor((z-z0)/cell);
  const stride=col(x1)+1;
  const buckets:number[][]=Array.from({length:stride*(row(z1)+1)},()=>[]);
  for (let i=0;i<t.length;i+=3) {
    const a=3*t[i],b=3*t[i+1],c=3*t[i+2];
    const left=col(Math.min(p[a],p[b],p[c])),right=col(Math.max(p[a],p[b],p[c]));
    const near=row(Math.min(p[a+2],p[b+2],p[c+2])),far=row(Math.max(p[a+2],p[b+2],p[c+2]));
    for (let z=near;z<=far;z++) for (let x=left;x<=right;x++) buckets[z*stride+x].push(i);
  }
  return (x:number,z:number)=>{
    if (x<x0 || x>x1 || z<z0 || z>z1) return null;
    let height:number|null=null;
    for (const i of buckets[row(z)*stride+col(x)]) {
      const a=3*t[i],b=3*t[i+1],c=3*t[i+2];
      const dx=p[b]-p[a],dz=p[b+2]-p[a+2],ex=p[c]-p[a],ez=p[c+2]-p[a+2];
      const det=dx*ez-dz*ex;
      if (!det) continue;
      const u=((x-p[a])*ez-(z-p[a+2])*ex)/det;
      const v=((z-p[a+2])*dx-(x-p[a])*dz)/det;
      if (u<0 || v<0 || u+v>1) continue;
      if (distances[t[i]]<0 || distances[t[i+1]]<0 || distances[t[i+2]]<0) return null;
      height=(1-u-v)*p[a+1]+u*p[b+1]+v*p[c+1];
    }
    return height;
  };
}

/** Sample either edge by distance. Its outward direction includes width and banking changes. Pure. */
function roadside(points:GroundPoint[],side:number) {
  const edge=points.filter((_,i)=>i%2===side);
  const s=new Float64Array(edge.length);
  for (let i=1;i<edge.length;i++) s[i]=s[i-1]+Math.hypot(edge[i].x-edge[i-1].x,edge[i].z-edge[i-1].z);
  function at(station:number,offset:number) {
    let a=0,b=s.length-1;
    while (b-a>1) {
      const i=(a+b)>>1;
      if (s[i]<=station) a=i;
      else b=i;
    }
    const t=(station-s[a])/(s[b]-s[a] || 1);
    const l=edge[a],r=edge[b],op=points[2*a+1-side],oq=points[2*b+1-side];
    const x=l.x+(r.x-l.x)*t,z=l.z+(r.z-l.z)*t;
    const dx=x-op.x-(oq.x-op.x)*t,dz=z-op.z-(oq.z-op.z)*t;
    const norm=Math.hypot(dx,dz)||1;
    return {x:x+dx/norm*offset,z:z+dz/norm*offset,yaw:Math.atan2(dx,dz)};
  }
  return {at,length:s[s.length-1]};
}

function random(seed:number) {
  let state=Math.imul(seed,0x9e3779b1);
  return ()=>{
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return state/4294967296;
  };
}

/** Neighbour queries for a mixture of small plants and large landmarks. Pure. */
function footprints() {
  const size=20;
  const cells=new Map<string,{x:number;z:number;r:number}[]>();
  return (x:number,z:number,r:number)=>{
    const keys:string[]=[];
    for (let i=Math.floor((x-r)/size);i<=Math.floor((x+r)/size);i++) {
      for (let j=Math.floor((z-r)/size);j<=Math.floor((z+r)/size);j++) {
        const key=i+"/"+j;
        const nearby=cells.get(key);
        if (nearby?.some(p=>(p.x-x)**2+(p.z-z)**2<(p.r+r)**2)) return false;
        keys.push(key);
      }
    }
    const p={x,z,r};
    for (const key of keys) {
      if (!cells.has(key)) cells.set(key,[]);
      cells.get(key)!.push(p);
    }
    return true;
  };
}

type Sample=ReturnType<typeof terrainSampler>;
type Lane=ReturnType<typeof roadside>;
type Add=(p:Placement)=>void;

/** Pitch each rail from its own two contact points. Gaps along the verges leave
 * stretches of the road open to the scenery, even on a closed loop. */
function equipment(lane:Lane,ground:Sample,sites:TerrainSites,bank:ModelBank,
                   {world,seed}:FastDesign,side:number,room:number,add:Add) {
  const {rail,lamp}=SCENERY[world];
  const [length,,depth]=bank[rail].size;
  const offset=.72+depth/2;
  const contact=(s:number,d:number)=>{
    const p=lane.at(s,d),h=ground(p.x,p.z);
    if (h===null || sites.nearest(p.x,p.z).d<d*.65) return null;
    return {...p,h};
  };
  // Sample whole runs on long routes. A sparse preview still uses true module widths.
  const run=10*length, stride=Math.max(1,Math.ceil(lane.length/(length*room)));
  const roll=random(seed+side*339);
  for (let start=0;start<lane.length;start+=run*stride) {
    if (start>0 && roll()<.3) continue;
    const stop=Math.min(lane.length,start+run*(.55+.45*roll()));
    let a=contact(start,offset);
    for (let s=start+length;s<=stop;s+=length) {
      const b=contact(s,offset);
      if (a && b) {
        const x=(a.x+b.x)/2,z=(a.z+b.z)/2;
        const dx=b.x-a.x,dz=b.z-a.z,dh=b.h-a.h,span=Math.hypot(dx,dz);
        if (span>length*.58 && span<length*1.5 && sites.nearest(x,z).d>depth/2+.27 && ground(x,z)!==null) {
          add({key:rail,x,z,h:(a.h+b.h)/2-.025,scale:1,yaw:Math.atan2(-dz,dx)+(side ? 0 : Math.PI),
            tilt:Math.atan2(side ? dh : -dh,span),stretch:Math.hypot(span,dh)/length});
        }
      }
      a=b;
    }
  }
  if (!lamp) return;
  // Stagger posts across the road so the two rows light alternate sections.
  const step=Math.max(24,lane.length/room);
  for (let s=step*(side ? .75 : .25);s<lane.length;s+=step) {
    const p=contact(s,2);
    if (p) add({...p,key:lamp,scale:1});
  }
}

/** Sample the corners and side midpoints of the actual rotated footprint. Tall buildings
 * often fit on a narrow terrace that would fail a test on the whole bounding circle. Pure. */
function range(ground:Sample,x:number,z:number,h:number,w:number,d:number,yaw:number) {
  let low=h,high=h;
  const c=Math.cos(yaw),s=Math.sin(yaw);
  for (let i=-1;i<=1;i++) for (let j=-1;j<=1;j++) {
    const a=i*w,b=j*d;
    if (!a && !b) continue;
    const y=ground(x+c*a+s*b,z-s*a+c*b);
    if (y===null) return null;
    low=Math.min(low,y);
    high=Math.max(high,y);
  }
  return {low,high};
}

interface Landscape {
  sites:TerrainSites;
  design:FastDesign;
  bank:ModelBank;
  lanes:Lane[];
  ground:Sample;
  reserve:ReturnType<typeof footprints>;
  add:Add;
}

/** Keep grazing animals together on walkable patches like the Alpine farms. */
function herd({ground,sites,reserve,add}:Landscape,p:Placement,radius:number,roll:()=>number) {
  const n=6+Math.floor(roll()*8);
  for (let j=0;j<n;j++) {
    const x=p.x+18*(roll()-.5),z=p.z+18*(roll()-.5),h=ground(x,z);
    if (h===null || sites.nearest(x,z).d<radius+2) continue;
    const pad=range(ground,x,z,h,radius,radius,p.yaw);
    if (pad && pad.high-pad.low<.29*2*radius && reserve(x,z,radius)) {
      add({...p,x,z,h,yaw:roll()*Math.PI*2,shade:radius});
    }
  }
}

function place(scene:Landscape,kind:Layer["kind"],p:Placement,radius:number,roll:()=>number) {
  const {bank,ground,design,reserve,add}=scene;
  const {x,z,h,scale,key,yaw}=p;
  if (kind==="pasture") return herd(scene,p,radius,roll);
  if (kind==="grove") {
    // Break up woodland into stands and clearings. Allow overlapping crowns, keep trunks apart.
    if (Math.sin(x/34+design.seed)+Math.cos(z/29)+Math.cos((x+z)/53)<-.52) return;
    if (reserve(x,z,radius*.61)) add({...p,shade:radius*.89});
    return;
  }
  const {size:[width,,depth],bottom}=bank[key];
  const pad=range(ground,x,z,h,width*scale/2,depth*scale/2,yaw);
  if (!pad) return;
  if (kind==="air") {
    if (reserve(x,z,radius)) add({...p,h:pad.high+16+26*roll()-bottom*scale});
    return;
  }
  if (kind==="stone") {
    if (reserve(x,z,radius*.75)) add({...p,shade:radius*.82});
    return;
  }
  // Alpine walls have a 2 m foundation. Deeper hillside houses can span a steeper site.
  // City blocks can stand on a concrete podium up to two storeys high. Limit it to
  // roughly a 23% grade on smaller buildings to avoid skinny towers of foundation.
  const rise=pad.high-pad.low;
  const limit=design.world==="city" ? Math.min(8,.46*radius) : Math.max(1.9,-bottom*scale*.75);
  if (rise>limit || !reserve(x,z,radius)) return;
  add({...p,h:pad.high,shade:radius,foundation:rise> -bottom*scale ? rise+.3 : undefined});
}

function scatter(scene:Landscape,{kind,keys,scale:base}:Layer,index:number,target:number,full:()=>boolean) {
  const {sites,design,lanes,ground,bank}=scene;
  const {x0,x1,z0,z1}=sites.bounds;
  const roll=random(design.seed+index*521);
  const along=kind==="front" || kind==="verge";
  const structure=along || kind==="building";
  // A building may need several attempts to find a site with a gentle enough grade.
  const attempts=target*(structure ? 3 : 1);
  for (let i=0;i<attempts && !full();i++) {
    const key=keys[Math.floor(roll()*keys.length)];
    const {size:[width,,depth]}=bank[key];
    const scale=base*(structure ? .91+.18*roll() : .7+.62*roll());
    const radius=.5*Math.hypot(width,depth)*scale;
    const lane=lanes[i%2];
    const p=along ? lane.at(lane.length*roll(),radius+(kind==="front" ? 4+4*roll() : 2.6+roll())) :
      {x:x0+(x1-x0)*roll(),z:z0+(z1-z0)*roll(),yaw:2*Math.PI*roll()};
    const h=ground(p.x,p.z);
    if (h===null || sites.nearest(p.x,p.z).d<radius+2) continue;
    place(scene,kind,{...p,h,scale,key},radius,roll);
  }
}

/** Scatter repeatably in plan, then anchor to the final triangle heights, never to the raw hill noise.
 * Only placement transforms leave the worker. The original profiles and topography stay untouched. Pure. */
export function scenery(sites:TerrainSites,mesh:Ground,design:FastDesign,bank:ModelBank,capacity=Infinity) {
  const {world,density}=design, items:Placement[]=[];
  if ((!density && !design.roadside) || !capacity) return items;
  const ground=terrainSampler(mesh),reserve=footprints();
  const lanes=[roadside(sites.points,0),roadside(sites.points,1)];
  const add=(p:Placement)=>{ if (items.length<capacity) items.push(p); };
  if (design.roadside) {
    // On memory-constrained views leave at least three quarters for objects beyond the verges.
    const room=Math.ceil(capacity/(density ? 8 : 2));
    lanes.forEach((lane,i)=>{
      const end=items.length+room;
      equipment(lane,ground,sites,bank,design,i,room,p=>{if (items.length<end) add(p);});
    });
  }
  if (!density) return items;
  const {x0,x1,z0,z1}=sites.bounds,w=x1-x0,d=z1-z0;
  // Apportion memory by requested area and spacing. A long street of houses cannot displace
  // every forest, and a dense grove cannot use up the space reserved for the other layers.
  const layers=SCENERY[world].layers;
  const requests=layers.map(({kind,spacing})=>{
    const along=kind==="front" || kind==="verge";
    const count=along ? (lanes[0].length+lanes[1].length)/spacing : w*d/(spacing*spacing);
    return Math.ceil(count*density/100)*(kind==="pasture" ? 10 : 1);
  });
  const ratio=Math.min(1,(capacity-items.length)/requests.reduce((n,k)=>n+k,0));
  const scene={sites,design,bank,lanes,ground,reserve,add};
  layers.forEach((layer,index)=>{
    const amount=Math.ceil(requests[index]*ratio);
    const target=layer.kind==="pasture" ? Math.ceil(amount/10) : amount;
    const stop=Math.min(capacity,items.length+amount);
    scatter(scene,layer,index,target,()=>items.length>=stop);
  });
  return items;
}
