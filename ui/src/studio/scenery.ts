import {placementRandom,range} from "./scenerySites";
import {moorings,radius} from "./harbour";
import {offshore} from "./coast";
import {coastalForest,town} from "./townScenery";
import {orbit} from "./orbitScenery";
import {norway} from "./norwayScenery";
import {redwood} from "./redwoodScenery";
import {touge} from "./tougeScenery";
import {ocean} from "./oceanScenery";
import {planetScenery} from "./planetScenery";
import {generatedTerrain,isEarth,worldDefaults} from "./landscape";
import {medina,worlds} from "../designCatalog";
import {alpineScenery} from "./alpineScenery";
import {roadAt,type Course} from "./designCourse";
import {occupied,structures} from "./designStructures";
import {streetEquipment,type GuardLink} from "./streetEquipment";
import {modelLayers} from "./designLayers";
import type {DesignLayer,FastDesign} from "./fastDesign";
import {COPIES} from "../editor/scene/inspect";
import {EXTRA_PREVIEW_ROWS, STRIPS} from "./pavement";
import {railOptions, SCENERY, type Layer, type ModelSizes} from "./sceneryCatalog";
import {PLACE,type Surroundings} from "./import/surroundings";
import type {shapeTerrain, TerrainSites} from "./terrain";
import type {GroundPoint} from "./terrainField";
import type {RoadTile,TerrainSkin} from "./terrainSkin";

/** opened: the finished land of an installed track, on which the design stands beside what is there. */
export type Ground=ReturnType<typeof shapeTerrain> & {opened?:Surroundings};

/** Leave space for the ground, asphalt and shared model bank, including the graphics card's copies.
 * The estimate includes a second set of matrices while a worker result replaces the current one. Pure. */
export function previewCapacity(memoryGb:number,sites:TerrainSites,mesh:Ground,skin?:TerrainSkin,tile?:RoadTile) {
  const rows=sites.points.length/2+EXTRA_PREVIEW_ROWS;
  // XYZ, normals, UVs and three colour bytes per road vertex. Six 32-bit indices per strip.
  const road=rows*((STRIPS+1)*35+STRIPS*24)*COPIES;
  const shell=mesh.hull;
  const deck=shell ? shell.position.byteLength*2+shell.normal.byteLength+shell.indices.byteLength+shell.uv.byteLength : 0;
  const edges=mesh.verges.flatMap(m=>m.parts).reduce((sum,p)=>sum+p.position.byteLength*2+p.indices.byteLength+p.uv.byteLength,0);
  const land=mesh.positions.byteLength*2+mesh.distances.byteLength+mesh.triangles.byteLength+(mesh.tint?.byteLength ?? 0)+deck+edges;
  const worker=sites.coords.byteLength+sites.base.byteLength+sites.edgeHeight.byteLength+
    (sites.grid ? sites.grid.base.byteLength+sites.grid.clear.byteLength+(sites.grid.rows?.byteLength ?? 0) : 0);
  // A 2K RGBA surface scan has one bitmap, one GPU copy and a mip chain. Reserve the full
  // sheet size for smaller tiles too. Several layers may share the same normal map.
  const scans=new Set<string>();
  const variants=sites.streets ? tile?.variants : undefined;
  for (const scan of [...(skin?.layers ?? []),skin?.cliff,tile,...variants ?? []]) if (scan) {
    scans.add(scan.texture);
    if (scan.normal) scans.add(scan.normal);
  }
  const textures=scans.size*2048**2*4*(COPIES+1/3);
  // Allow 64 MiB for the unpacked catalogue and as much again for models and their atlases.
  // A placement has a source matrix, draw buffers, spatial index and temporary worker records.
  const available=memoryGb*1024**3-road-land*(1+COPIES)-worker-textures-128*1024**2;
  return Math.max(0,Math.floor(available/1024));
}
export interface Placement extends GroundPoint {
  layer?:DesignLayer;
  key:string;
  scale:number;
  yaw:number;
  pose?:number[];
  tilt?:number;
  stretch?:number;
  foundation?:number;
  shade?:number;
  guard?:GuardLink;
}

interface Soil {meadow:number;forest:number;slope:number;rock?:number}

/** Include the actual kerbs, runoffs and walks when seating street furniture.
 * The terrain continues outside these bands and the bed is never a plot. Bridges, tunnels and painted ground are no place to stand. Pure. */
export function terrainSampler(mesh:Pick<Ground,"positions"|"triangles"|"distances"|"weights">&Partial<Pick<Ground,"verges">>) {
  const land=sampleFaces(mesh);
  const strips=mesh.verges?.filter(m=>!/^(pit_\d+_)?(bridge|tunnel|painted)_/.test(m.name) && (m.surface || /^(pavement|coping|service)_/.test(m.name)))
    .flatMap(m=>m.parts);
  if (!strips?.length) return land;
  const positions=new Float32Array(strips.reduce((n,p)=>n+p.position.length,0));
  const triangles=new Uint32Array(strips.reduce((n,p)=>n+p.indices.length,0));
  let k=0,j=0;
  for (const {position,indices} of strips) {
    positions.set(position,k);
    for (const i of indices) triangles[j++]=k/3+i;
    k+=position.length;
  }
  const verge=sampleFaces({positions,triangles});
  return (x:number,z:number,soil?:Soil)=>land(x,z,soil) ?? verge(x,z,soil);
}

/** Query the exact, piecewise linear surface in the preview. Index the road bed too, since
 * the nearest edge of a crossing can belong to a different leg than the road underneath. Pure. */
function sampleFaces({positions:p,triangles:t,distances,weights}:Pick<Ground,"positions"|"triangles">&
  Partial<Pick<Ground,"distances"|"weights">>) {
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
  return (x:number,z:number,soil?:Soil)=>{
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
      if (distances && (distances[t[i]]<0 || distances[t[i+1]]<0 || distances[t[i+2]]<0)) return null;
      height=(1-u-v)*p[a+1]+u*p[b+1]+v*p[c+1];
      if (soil) {
        const l=4*t[i],m=4*t[i+1],n=4*t[i+2];
        soil.meadow=weights ? (1-u-v)*weights[l]+u*weights[m]+v*weights[n] : 1;
        soil.rock=weights ? (1-u-v)*weights[l+1]+u*weights[m+1]+v*weights[n+1] : 0;
        soil.forest=weights ? (1-u-v)*weights[l+3]+u*weights[m+3]+v*weights[n+3] : 0;
        // A smoothed vertex normal can disguise a steep cliff at a meadow boundary.
        const dh=p[b+1]-p[a+1],eh=p[c+1]-p[a+1];
        soil.slope=Math.hypot(dh*ez-dz*eh,dx*eh-dh*ex)/Math.abs(det);
      }
    }
    return height;
  };
}

/** Sample either edge by distance. Its outward direction includes width and banking changes. Pure. */
function roadside({points,guide}:TerrainSites,side:number) {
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
    const at=guide[a].s+(guide[b].s-guide[a].s)*t;
    return {x:x+dx/norm*offset,z:z+dz/norm*offset,yaw:Math.atan2(dx,dz),at};
  }
  return {at,length:s[s.length-1]};
}

interface Rectangle {c:number;s:number;w:number;d:number}
interface Parcel {x:number;z:number;r:number;box?:Rectangle}

/** Separate rotated footprints along the four wall normals. Round crowns and
 * street furniture keep their circular clearance from the nearest wall. Pure. */
function overlaps(a:Parcel,b:Parcel) {
  const x=b.x-a.x,z=b.z-a.z;
  if (x*x+z*z>=(a.r+b.r)**2) return false;
  const l=a.box,r=b.box;
  if (!l && !r) return true;
  if (l && r) {
    const c=Math.abs(l.c*r.c+l.s*r.s),s=Math.abs(l.s*r.c-l.c*r.s);
    const separate=(p:Rectangle,q:Rectangle)=>Math.abs(x*p.c-z*p.s)>=p.w+c*q.w+s*q.d ||
      Math.abs(x*p.s+z*p.c)>=p.d+s*q.w+c*q.d;
    return !separate(l,r) && !separate(r,l);
  }
  const {c,s,w,d}=l ?? r!;
  const u=Math.max(0,Math.abs(x*c-z*s)-w),v=Math.max(0,Math.abs(x*s+z*c)-d);
  return u*u+v*v<(l ? b.r : a.r)**2;
}

/** Neighbour queries for a mixture of small plants and large landmarks. Pure. */
function footprints() {
  const size=20;
  const cells=new Map<string,Parcel[]>();
  const reserve=(x:number,z:number,r:number,box?:Rectangle,fixed=false)=>{
    const p={x,z,r,box};
    const keys:string[]=[];
    for (let i=Math.floor((x-r)/size);i<=Math.floor((x+r)/size);i++) {
      for (let j=Math.floor((z-r)/size);j<=Math.floor((z+r)/size);j++) {
        const key=i+"/"+j;
        const nearby=cells.get(key);
        if (!fixed && nearby?.some(q=>overlaps(p,q))) return false;
        keys.push(key);
      }
    }
    for (const key of keys) {
      if (!cells.has(key)) cells.set(key,[]);
      cells.get(key)!.push(p);
    }
    return true;
  };
  /** Whether nothing is reserved at a place yet. */
  const free=(x:number,z:number,r:number)=>{
    for (let i=Math.floor((x-r)/size);i<=Math.floor((x+r)/size);i++) for (let j=Math.floor((z-r)/size);j<=Math.floor((z+r)/size);j++) {
      if (cells.get(i+"/"+j)?.some(q=>overlaps({x,z,r},q))) return false;
    }
    return true;
  };
  return Object.assign(reserve,{free});
}

/** The houses, trees, walls and roads that an opened track already has. Nothing new is placed on them. */
function standing({taken}:Surroundings,...lists:ReturnType<typeof footprints>[]) {
  for (let i=0;i<taken.length;i+=PLACE) {
    const [x,z,w,d,c,s]=taken.subarray(i,i+PLACE);
    for (const reserve of lists) reserve(x,z,w ? Math.hypot(w,d) : d,w ? {w,d,c,s} : undefined,true);
  }
}

/** The ground without the lakes and rivers that lie over it. Pure. */
function dry(ground:Sample,{water}:Surroundings):Sample {
  if (!water.triangles.length) return ground;
  const surface=sampleFaces(water);
  return (x,z,soil)=>{
    const y=ground(x,z,soil), level=y===null ? null : surface(x,z);
    return level!==null && level>=y! ? null : y;
  };
}

/** A fitted City overpass has no individual placement. Reserve both apartment
 * wings plus their projecting signs (16 m past the kerb, as in songfrontages).
 * Adjacent half-bays overlap on the inside of a turn and must all be recorded. */
function overpasses({guide,spans}:Course,reserve:ReturnType<typeof footprints>) {
  for (const {from,to,bays} of spans) {
    let a=roadAt(guide,from);
    for (let i=1;i<=2*bays;i++) {
      const b=roadAt(guide,from+(to-from)*i/(2*bays));
      const dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);
      if (length>0) {
        // One metre covers the chord error at the minimum permitted tunnel radius.
        const w=length/2+1,d=Math.max(4,a.half,b.half)+16;
        reserve((a.x+b.x)/2,(a.z+b.z)/2,Math.hypot(w,d),{w,d,c:dx/length,s:-dz/length},true);
      }
      a=b;
    }
  }
}

/** A rail or lamp needs this much free ground around its foot, in metres. */
const RAIL_ROOM=.4, STAND_ROOM=3;
type Sample=ReturnType<typeof terrainSampler>;
type Lane=ReturnType<typeof roadside>;
type Add=(p:Placement,fixture?:boolean)=>void;

/** Entered runoff is part of the road. Keep trees, houses and animals off it, right up to its outside. */
function runoffs({verges}:TerrainSites,reserve:ReturnType<typeof footprints>) {
  verges?.rows.forEach((a,k)=>{
    const b=verges.rows[k+2];
    if (a.bridge && b && a.side===0) {
      // Everything below a bridge, across the whole deck.
      const l=verges.outer[k],r=verges.outer[k+1],m=verges.outer[k+2],n=verges.outer[k+3];
      const u=(m.x+n.x-l.x-r.x)/2,v=(m.z+n.z-l.z-r.z)/2,length=Math.hypot(u,v)||1;
      const w=length/2+.2,d=Math.max(Math.hypot(r.x-l.x,r.z-l.z),Math.hypot(n.x-m.x,n.z-m.z))/2+1;
      reserve((l.x+r.x+m.x+n.x)/4,(l.z+r.z+m.z+n.z)/4,Math.hypot(w,d),{w,d,c:u/length,s:-v/length},true);
    }
    if (a.tunnel || !a.edge || !b || Math.max(a.rim,b.rim)<1) return;
    // A rectangle over both ends of the stretch, from the road to the wider rim.
    const d=Math.max(a.rim,b.rim)/2,dx=b.p.x-a.p.x,dz=b.p.z-a.p.z,length=Math.hypot(dx,dz)||1;
    const x=(a.p.x+b.p.x)/2+(a.ux+b.ux)/2*d,z=(a.p.z+b.p.z)/2+(a.uz+b.uz)/2*d,w=length/2+.2;
    reserve(x,z,Math.hypot(w,d),{w,d,c:dx/length,s:-dz/length},true);
  });
}

/** Entered values and the width of the strip at one station beside the road. Pure. */
function beside({verges,guide}:TerrainSites,s:number,side:number) {
  if (!verges) return;
  const {row,t}=roadAt(guide,s),a=verges.rows[2*row+side],b=verges.rows[2*row+side+2];
  return {edge:a.edge,rim:a.rim+(b.rim-a.rim)*t,built:a.bridge || a.tunnel};
}

/** Pitch each rail from its own two contact points. Gaps along the verges leave
 * stretches of the road open to the scenery, even on a closed loop. */
function equipment(lane:Lane,ground:Sample,sites:TerrainSites,bank:ModelSizes,
                   {world,seed}:FastDesign,side:number,room:number,add:Add,clear:(x:number,z:number)=>boolean=()=>true) {
  const {rail,lamp}=SCENERY[world];
  const [length]=bank[rail].size,styles=railOptions(world);
  const contact=(s:number,offset:number,guard=false)=>{
    const strip=beside(sites,lane.at(s,0).at,side),d=offset+(strip?.rim ?? 0);
    if (strip?.built) return null;
    // An entered barrier is a wall of its own here, and a barrier that is off leaves the outside open.
    if (guard && strip?.edge?.barrier!==undefined) return null;
    const p=lane.at(s,d),h=ground(p.x,p.z);
    if (sites.course && occupied(sites.course,p.at,side,length)) return null;
    if (h===null || sites.road(p.x,p.z).d<d*.65 || !clear(p.x,p.z)) return null;
    return {...p,h};
  };
  // Sample whole runs on long routes. A sparse preview still uses true module widths.
  const run=10*length, stride=Math.max(1,Math.ceil(lane.length/(length*room)));
  const roll=placementRandom(seed+side*339);
  for (let start=0;start<lane.length;start+=run*stride) {
    if (start>0 && roll()<.3) continue;
    const stop=Math.min(lane.length,start+run*(.55+.45*roll()));
    const style=styles[Math.floor(roll()*styles.length)];
    const depth=Math.max(...style.map(key=>bank[key].size[2]));
    const offset=.72+depth/2;
    let a=contact(start,offset,true);
    let first=true;
    for (let s=start+length;s<=stop;s+=length) {
      const b=contact(s,offset,true);
      if (a && b) {
        const x=(a.x+b.x)/2,z=(a.z+b.z)/2;
        const dx=b.x-a.x,dz=b.z-a.z,dh=b.h-a.h,span=Math.hypot(dx,dz);
        if (span>length*.58 && span<length*1.5 && sites.road(x,z).d>depth/2+.27 && ground(x,z)!==null) {
          const key=style.length>1 ? style[Math.floor(roll()*3)] : rail;
          const yaw=Math.atan2(-dz,dx)+(side ? 0 : Math.PI);
          const tilt=Math.atan2(side ? dh : -dh,span);
          add({key,x,z,h:(a.h+b.h)/2-.025,scale:1,yaw,tilt,stretch:Math.hypot(span,dh)/bank[key].size[0]});
          if (style.length>1) {
            if (first) add({...a,key:style[3],scale:1,yaw,tilt});
            if (s+length>stop) add({...b,key:style[3],scale:1,yaw:yaw+Math.PI,tilt:-tilt});
          }
          first=false;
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

export interface Landscape {
  sites:TerrainSites;
  design:FastDesign;
  bank:ModelSizes;
  lanes:Lane[];
  ground:Sample;
  reserve:ReturnType<typeof footprints>;
  add:Add;
}

/** Keep grazing animals together on walkable patches like the Alpine farms. */
function herd({ground,sites,reserve,add,design}:Landscape,p:Placement,radius:number,roll:()=>number) {
  const {min,max,maxSlope}=worlds[design.world].herd!;
  const n=min+Math.floor(roll()*(max-min+1));
  for (let j=0;j<n;j++) {
    const x=p.x+18*(roll()-.5),z=p.z+18*(roll()-.5),h=ground(x,z);
    if (h===null || sites.nearest(x,z).d<radius+2) continue;
    const pad=range(ground,x,z,h,radius,radius,p.yaw);
    if (pad && pad.high-pad.low<maxSlope*2*radius && reserve(x,z,radius)) {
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
  const limit=worlds[design.world].terrain.foundations==="concrete" ? Math.min(8,.46*radius) : Math.max(1.9,-bottom*scale*.75);
  if (rise>limit || !reserve(x,z,radius)) return;
  add({...p,h:pad.high,shade:radius,foundation:rise> -bottom*scale ? rise+.3 : undefined});
}

function scatter(scene:Landscape,{kind,keys,scale:base}:Layer,index:number,target:number,full:()=>boolean) {
  const {sites,design,lanes,ground,bank}=scene;
  const {x0,x1,z0,z1}=sites.bounds;
  const roll=placementRandom(design.seed+index*521);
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

/** Restore moving parts in the assembly's local frame after centring each original mesh.
 * Only the base casts a contact shadow and receives a foundation. Pure. */
function assembly(base:Placement,bank:ModelSizes,parts:string[]) {
  const {x,h,z,scale,yaw,layer}=base,c=Math.cos(yaw),s=Math.sin(yaw);
  return parts.map(key=>{
    const [dx,dy,dz]=bank[key].origin ?? [0,0,0];
    return {key,scale,yaw,layer,x:x+scale*(c*dx+s*dz),h:h+scale*dy,z:z+scale*(c*dz-s*dx)};
  });
}

/** Scatter repeatably in plan, then anchor to the final triangle heights, never to the raw hill noise.
 * Only placement transforms leave the worker. The original profiles and topography stay untouched. Pure. */
export function scenery(sites:TerrainSites,mesh:Ground,design:FastDesign,bank:ModelSizes,capacity=Infinity) {
  const {world,density}=design, items:Placement[]=[];
  if ((!density && !design.roadside) || !capacity) return items;
  const {bay,sea,opened}=mesh,sampled=terrainSampler(mesh),floor=opened ? dry(sampled,opened) : sampled;
  const reserve=footprints(),built=footprints();
  if (opened) standing(opened,reserve,built);
  const ground:Sample=bay ? (x,z,soil)=>radius(bay,x,z)<(soil ? 1.14 : 1) ? null : floor(x,z,soil)
    : sea===undefined ? floor : (x,z,soil)=>{
      const y=floor(x,z,soil);
      return y!==null && y>sea ? y : null;
    };
  const lanes=[roadside(sites,0),roadside(sites,1)];
  // Count hidden models against the same quotas and reserve their footprints. This way
  // toggling a row never moves an unrelated house or changes which tree wins the last slot.
  const groups=modelLayers(world),{assemblies}=worlds[world];
  let used=0;
  const add=(p:Placement,fixture=false)=>{
    const parts=assemblies?.[p.key];
    const count=(parts?.length ?? 0)+1;
    if (used+count>capacity) return;
    used+=count;
    // An anchored assembly can reuse a loose prop, e.g. a pier on the Favelas start gate.
    const light=p.key.startsWith("lamp_") || p.key==="streets:work" || p.key==="streets:sconce";
    const layer=fixture ? (light ? "lights" : undefined) : groups.get(p.key);
    if (layer && design.hidden?.includes(layer)) return;
    if (layer) p.layer=layer;
    items.push(p);
    if (parts) items.push(...assembly(p,bank,parts));
  };
  if (design.roadside) {
    let standWidth=0;
    // A grandstand looks at its ground in steps of a few metres, so the free room round each has to reach halfway to the next.
    const site:Sample=opened ? (x,z,soil)=>built.free(x,z,STAND_ROOM) ? ground(x,z,soil) : null : ground;
    for (const p of structures(sites,design,bank,site)) {
      add(p,true);
      const [width,,depth]=bank[p.key].size;
      if (p.key===worlds[world].stand) standWidth=width;
      reserve(p.x,p.z,Math.max(width,depth)*p.scale/2);
    }
    runoffs(sites,reserve);
    // On memory-constrained views leave at least three quarters for objects beyond the verges.
    const room=Math.ceil(capacity/(density ? 8 : 2));
    if (sites.sockets) {
      streetEquipment({sites,design,bank,ground,lanes,reserve,add},room*2,standWidth);
    } else lanes.forEach((lane,i)=>{
      const end=used+room;
      equipment(lane,ground,sites,bank,design,i,room,p=>{if (used<end) add(p);},(x,z)=>built.free(x,z,RAIL_ROOM));
    });
  }
  else runoffs(sites,reserve);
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
  const ratio=Math.min(1,(capacity-used)/requests.reduce((n,k)=>n+k,0));
  const scene={sites,design,bank,lanes,ground,reserve,add};
  const land=generatedTerrain(design);
  if (land && sea!==undefined) {
    offshore({...scene,settings:land,roll:placementRandom(design.seed+79),left:()=>capacity-used},sea,floor);
  }
  if (land?.form==="city" && sites.course) overpasses(sites.course,reserve);
  if (land?.form==="space") {
    orbit({...scene,settings:land,roll:placementRandom(design.seed+land.seed*521),left:()=>capacity-used});
    return items;
  }
  if (world==="touge") {
    const settings=land ?? {...worldDefaults(world),width:sites.width};
    touge({...scene,settings,roll:placementRandom(design.seed),left:()=>capacity-used});
    return items;
  }
  // Mountain worlds without an authored town plan keep their catalogue scatter on generated ground.
  const urban=world==="favelas" || world==="morocco" || world==="city" || world==="jungle";
  const free=isEarth(world) && !urban && world!=="norway";
  layers.forEach((layer,index)=>{
    if (sites.grid && world==="alpine" && layer.kind!=="air") return;
    if (sites.coast && layer.kind==="grove") return;
    if ((land && !free || world==="redwood") && layer.kind!=="verge") return;
    // The medina fits stalls in pairs to their own shopfront. Only loose
    // fittings from that layer still need the independent roadside scatter.
    const keys=land?.form==="morocco" ? layer.keys.filter(k=>!medina.stalls.some(role=>k==="souk:"+role)) : layer.keys;
    if (!keys.length) return;
    const amount=Math.ceil(requests[index]*ratio*(keys.length/layer.keys.length));
    const target=layer.kind==="pasture" ? Math.ceil(amount/10) : amount;
    const stop=Math.min(capacity,used+amount);
    scatter(scene,{...layer,keys},index,target,()=>used>=stop);
  });
  if (world==="redwood" && used<capacity) {
    const settings=land ?? {...worldDefaults(world),width:sites.width};
    redwood({...scene,settings,roll:placementRandom(design.seed),left:()=>capacity-used});
  }
  if (land && sites.coast?.profile.plants.length && used<capacity) {
    coastalForest({...scene,settings:land,roll:placementRandom(design.seed+83),left:()=>capacity-used},sites.coast.sea);
  }
  if (land && !free && used<capacity) {
    const region={...scene,settings:land,roll:placementRandom(design.seed),left:()=>capacity-used};
    if (bay) moorings(region,bay,floor);
    if (urban) town(region);
    else if (world==="ocean") ocean(region);
    else if (world==="norway") norway(region);
    else planetScenery(region);
  }
  if (sites.grid && world==="alpine" && used<capacity) alpineScenery(scene,placementRandom(design.seed),capacity-used);
  return items;
}
