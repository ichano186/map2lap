import {BLOCK} from "./sculpt/finer";
import {placementRandom} from "./scenerySites";
import {guardPlants} from "./objects/canopy";
import {guardRocks} from "./objects/rocks";
import {populate} from "./placement";
import {moorings,radius} from "./harbour";
import {offshore} from "./coast";
import {generatedTerrain,isEarth,LANDSCAPES,sample} from "./landscape";
import {worlds} from "../designCatalog";
import {roadAt,type Course} from "./designCourse";
import {structures} from "./designStructures";
import {streetCrossings} from "./streetCrossings";
import {streetEquipment,type GuardLink} from "./streetEquipment";
import {designLayers,modelLayers} from "./designLayers";
import {densityBase,DEFAULT_DESIGN,DESIGN_LIMITS,SCENERY_NAMES,type DesignLayer,type FastDesign} from "./fastDesign";
import {COPIES} from "../editor/scene/inspect";
import {EXTRA_PREVIEW_ROWS, STRIPS} from "./pavement";
import type {Kit} from "./model";
import type {ModelSizes} from "./sceneryCatalog";
import type {shapeTerrain, TerrainSites} from "./terrain";
import type {Bounds,GroundPoint} from "./terrainField";
import {soilAt,type RoadTile,type TerrainSkin} from "./terrainSkin";

export type Ground=ReturnType<typeof shapeTerrain>;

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
  for (const scan of [...(skin?.layers ?? []),skin?.cliff,skin?.base,tile,...variants ?? []]) if (scan) {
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
  /** Hidden by the current road or land boundary. Keep the site number for undo and clearings. */
  hidden?:boolean;
  /** Explicit object identity, even when two models stand at the same point. */
  ref?:string;
  /** A clipped or sculpted model for this placement, never written back to the shared bank. */
  fitted?:Kit["models"][string];
  key:string;
  scale:number;
  yaw:number;
  pose?:number[];
  tilt?:number;
  stretch?:number;
  foundation?:number;
  shade?:number; shadeAt?:[x:number,z:number];
  guard?:GuardLink;
}

interface Soil {meadow:number;forest:number;slope:number;rock?:number}

/** Whether a strip beside the road is ground to stand on, and no wall, water or glow. Pure. */
export const solid=({name,surface}:Pick<Ground["verges"][number],"name"|"surface">)=>!!surface || /^(pavement|coping|service)_/.test(name);

/** Include the actual kerbs, runoffs and walks when seating street furniture.
 * The terrain continues outside these bands and the bed is never a plot. Bridges, tunnels and painted ground are no place to stand.
 * painted: the author may put things on painted ground. Pure. */
export function terrainSampler(mesh:Pick<Ground,"positions"|"triangles">&Partial<Pick<Ground,"distances"|"weights"|"verges"|"grip">>,painted=false,land=sampleFaces(mesh)) {
  const strips=mesh.verges?.filter(m=>!/^(pit_\d+_)?(bridge|tunnel|painted)_/.test(m.name) || painted && m.name.startsWith("painted_")).filter(solid)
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

export type HeightChange=((x:number,z:number)=>number|null) & {area?:Bounds};

/** Vertical change from the stored terrain, using the same triangles as the brush.
 * The top before cliff decoration also includes the road, bridge and tunnel limits. Pure. */
export function heightChange(sites:TerrainSites,land:Ground):HeightChange|undefined {
  if (!sites.measured) return;
  const {triangles,base,bedStart,pieces}=sites;
  const positions=land.sculpted?.cut?.positions ?? land.positions;
  for (let i=0;i<base.length;i++) if (base[i]!==positions[3*i+1]) {
    const area={x0:Infinity,z0:Infinity,x1:-Infinity,z1:-Infinity};
    // A changed seam vertex also belongs to tiles recorded after the one that owns it.
    const touched=pieces?.filter(({from,to,shared})=>{
      for (let k=from;k<to;k++) if (base[k]!==positions[3*k+1]) return true;
      if (shared) for (const k of shared.keys()) if (base[k]!==positions[3*k+1]) return true;
      return false;
    });
    return Object.assign(sampleFaces({positions,triangles:triangles.subarray(0,bedStart)},{base,area,ranges:touched}),{area});
  }
}

/** A broad cell on a mountain stage can contain several thousand small triangles.
 * Split just the dense, visited cells. Preserve the order for overlaps and inclusive edges. Pure. */
function localFaces(p:Float32Array,t:Uint32Array,faces:number[],x0:number,z0:number,cell:number) {
  // Aim for a few dozen candidates. Cap the fan-out for walls and large faces spanning a whole cell.
  const side=Math.min(16,Math.ceil(Math.sqrt(faces.length/32))),factor=side/cell;
  const col=(x:number)=>Math.max(0,Math.min(side-1,Math.floor((x-x0)*factor)));
  const row=(z:number)=>Math.max(0,Math.min(side-1,Math.floor((z-z0)*factor)));
  const cells:number[][]=Array.from({length:side*side},()=>[]);
  let remaining=4*faces.length;
  for (const i of faces) {
    const a=3*t[i],b=3*t[i+1],c=3*t[i+2];
    const left=col(Math.min(p[a],p[b],p[c])),right=col(Math.max(p[a],p[b],p[c]));
    const near=row(Math.min(p[a+2],p[b+2],p[c+2])),far=row(Math.max(p[a+2],p[b+2],p[c+2]));
    // Faces mostly spanning more than two rows and columns are cheaper to keep in one bucket.
    remaining-=(right-left+1)*(far-near+1);
    if (remaining<0) return;
    for (let r=near;r<=far;r++) for (let s=left;s<=right;s++) cells[r*side+s].push(i);
  }
  return (x:number,z:number)=>cells[row(z)*side+col(x)];
}

// Planning and seating read the same horizontal mesh in one worker turn.
// A weak reference lets the masks go after that turn even while the preview
// stays loaded. Never cache heights, weights, grip or the list of hits.
interface BlockIndex {p:Float32Array; t:Uint32Array; masks:Uint32Array[]}
const indexed=new WeakMap<Float32Array,WeakRef<BlockIndex>>();

/** Index a shared block only on first contact. Consecutive triangles often share
 * a square of ground. One bit per pair doubles the resolution for the same space.
 * Test both even for unrelated neighbours, preserving exact face order. Pure. */
function blockFaces(p:Float32Array,t:Uint32Array,bounds:Float32Array) {
  let shared=indexed.get(bounds)?.deref();
  if (shared?.p!==p || shared.t!==t) {
    shared={p,t,masks:[]};
    indexed.set(bounds,new WeakRef(shared));
  }
  const {masks}=shared,hits:number[]=[];
  // Two sets of sixteen masks cost two bytes per face. Subdividing a narrow block
  // below the usual one-metre terrain spacing only duplicates more triangles.
  const width=Math.ceil(BLOCK/64),side=16;
  const scale=(span:number)=>(side-1)/Math.max(span,side-1);
  function index(start:number,end:number,x0:number,z0:number,dx:number,dz:number) {
    const mask=new Uint32Array(2*side*width);
    for (let i=start,k=0;i<end;i+=3,k++) {
      const a=3*t[i],b=3*t[i+1],c=3*t[i+2];
      const bit=1<<((k>>1)%32),word=k>>6;
      const left=Math.floor((Math.min(p[a],p[b],p[c])-x0)*dx),right=Math.floor((Math.max(p[a],p[b],p[c])-x0)*dx);
      const near=Math.floor((Math.min(p[a+2],p[b+2],p[c+2])-z0)*dz),far=Math.floor((Math.max(p[a+2],p[b+2],p[c+2])-z0)*dz);
      for (let s=left;s<=right;s++) mask[s*width+word]|=bit;
      for (let s=near;s<=far;s++) mask[(s+side)*width+word]|=bit;
    }
    return mask;
  }
  return (list:number[],x:number,z:number,X=x,Z=z)=>{
    let count=0;
    for (const block of list) {
      const j=block*4,x0=bounds[j],z0=bounds[j+1],x1=bounds[j+2],z1=bounds[j+3];
      if (x>x1 || z>z1 || X<x0 || Z<z0) continue;
      const start=block*BLOCK*3,end=Math.min(t.length,start+BLOCK*3);
      if (x!==X || z!==Z) {
        // A guard rail can touch a street between its posts.
        for (let i=start;i<end;i+=3) hits[count++]=i;
        continue;
      }
      const dx=scale(x1-x0),dz=scale(z1-z0);
      const mask=masks[block] ??= index(start,end,x0,z0,dx,dz);
      const col=Math.floor((x-x0)*dx)*width,row=(side+Math.floor((z-z0)*dz))*width;
      for (let k=0;k<width;k++) {
        let m=mask[col+k]&mask[row+k];
        // Take the lowest set bit first. The last overlapping face supplies the height.
        while (m) {
          const first=start+6*(k*32+31-Math.clz32(m&-m));
          hits[count++]=first;
          if (first+3<end) hits[count++]=first+3;
          m&=m-1;
        }
      }
    }
    hits.length=count;
    return hits;
  };
}

interface FaceOptions {
  base?:Float32Array; streets?:Uint8Array; area?:Bounds;
  ranges?:{first:number;end:number}[]; blocks?:Float32Array;
}

/** Query the exact, piecewise linear surface in the preview. Index the road bed too, since
 * the nearest edge of a crossing can belong to a different leg than the road underneath. Pure. */
function sampleFaces({positions:p,triangles:t,distances,weights}:Pick<Ground,"positions"|"triangles">&
  Partial<Pick<Ground,"distances"|"weights">>,options:FaceOptions={}) {
  const {base,streets,area,ranges=[{first:0,end:t.length}]}=options;
  let blocks=options.blocks;
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
  if (blocks?.length) for (let i=0;i<blocks.length;i+=4) {
    x0=Math.min(x0,blocks[i]); x1=Math.max(x1,blocks[i+2]);
    z0=Math.min(z0,blocks[i+1]); z1=Math.max(z1,blocks[i+3]);
  } else for (let i=0;i<p.length;i+=3) {
    x0=Math.min(x0,p[i]); x1=Math.max(x1,p[i]);
    z0=Math.min(z0,p[i+2]); z1=Math.max(z1,p[i+2]);
  }
  // Keep the index near 48k cells even on long narrow stages. A square grid with a fixed
  // column count puts both sides of kilometres of road in the same few buckets.
  // The brush groups nearby faces by 64 m tile. Finer cells multiply those groups.
  const cell=Math.max(blocks ? 64 : 9,Math.sqrt((x1-x0)*(z1-z0)/48000),Math.max(x1-x0,z1-z0)/2048);
  const col=(x:number)=>Math.floor((x-x0)/cell), row=(z:number)=>Math.floor((z-z0)/cell);
  const stride=col(x1)+1;
  const buckets:number[][]=Array.from({length:stride*(row(z1)+1)},()=>[]);
  // Scattered triangles can span most of the map in each block. Prefer
  // indexing their individual faces before the broad index grows larger.
  // A block entry costs at least four bytes and its masks two per face.
  // At one entry per two faces the index already costs a full list of faces.
  if (blocks) {
    let count=0;
    for (let j=0;j<blocks.length;j+=4) {
      count+=(col(blocks[j+2])-col(blocks[j])+1)*(row(blocks[j+3])-row(blocks[j+1])+1);
      if (count>t.length/6) { blocks=undefined; break; }
    }
  }
  // Keep the original order at overlaps. Several faces of one block can touch
  // a cell, but only its first entry is needed for the detailed search.
  function enter(block:number,left:number,right:number,near:number,far:number) {
    for (let z=near;z<=far;z++) for (let x=left;x<=right;x++) {
      const bucket=buckets[z*stride+x];
      if (bucket[bucket.length-1]!==block) bucket.push(block);
    }
  }
  // Cliff faces and tile seams can put two ends of a pass in the same block.
  // Leave the intervening valley empty. If a lot of large faces overlap,
  // stop after two cells per triangle plus the cost of the whole block box.
  function scattered(block:number,budget:number) {
    const start=block*BLOCK*3,end=Math.min(t.length,start+BLOCK*3);
    for (let i=start;i<end;i+=3) {
      const a=3*t[i],b=3*t[i+1],c=3*t[i+2];
      const left=col(Math.min(p[a],p[b],p[c])),right=col(Math.max(p[a],p[b],p[c]));
      const near=row(Math.min(p[a+2],p[b+2],p[c+2])),far=row(Math.max(p[a+2],p[b+2],p[c+2]));
      budget-=(right-left+1)*(far-near+1);
      if (budget<0) return false;
      enter(block,left,right,near,far);
    }
    return true;
  }
  if (blocks) for (let j=0;j<blocks.length;j+=4) {
    const left=col(blocks[j]),right=col(blocks[j+2]),near=row(blocks[j+1]),far=row(blocks[j+3]);
    const span=(right-left+1)*(far-near+1);
    // Dense blocks average at least eight faces per cell. Keep those lazy
    // so a single foot or brush dab only expands the blocks it reaches.
    if (span>BLOCK/8 && scattered(j/4,2*BLOCK+span)) continue;
    enter(j/4,left,right,near,far);
  }
  else for (const {first,end} of ranges) for (let i=first;i<end;i+=3) {
    const a=3*t[i],b=3*t[i+1],c=3*t[i+2];
    // A small brush stroke needs only its incident faces in the height change index.
    if (base && p[a+1]===base[t[i]] && p[b+1]===base[t[i+1]] && p[c+1]===base[t[i+2]]) continue;
    const left=col(Math.min(p[a],p[b],p[c])),right=col(Math.max(p[a],p[b],p[c]));
    const near=row(Math.min(p[a+2],p[b+2],p[c+2])),far=row(Math.max(p[a+2],p[b+2],p[c+2]));
    if (area) {
      // The brush affects incident faces as far as the opposite edge, including coarse tiles.
      area.x0=Math.min(area.x0,p[a],p[b],p[c]); area.x1=Math.max(area.x1,p[a],p[b],p[c]);
      area.z0=Math.min(area.z0,p[a+2],p[b+2],p[c+2]); area.z1=Math.max(area.z1,p[a+2],p[b+2],p[c+2]);
    }
    for (let z=near;z<=far;z++) for (let x=left;x<=right;x++) buckets[z*stride+x].push(i);
  }
  const prepared=blocks && blockFaces(p,t,blocks);
  const segment=(list:number[],x:number,z:number,X:number,Z:number)=>prepared ? prepared(list,x,z,X,Z) : list;
  const fine=new Map<number,NonNullable<ReturnType<typeof localFaces>>>();
  function candidates(x:number,z:number) {
    const c=col(x),r=row(z),k=r*stride+c;
    if (prepared) return prepared(buckets[k],x,z);
    let local=fine.get(k);
    if (!local) {
      // Small buckets are cheap to scan and need no extra index. Keep road faces for segment checks.
      const faces=buckets[k];
      if (faces.length<=256) return faces;
      local=localFaces(p,t,faces,x0+c*cell,z0+r*cell,cell) ?? (()=>faces);
      fine.set(k,local);
      buckets[k]=streets ? faces.filter(i=>streets[i/3]===1) : [];
    }
    return local(x,z);
  }
  const sample=(x:number,z:number,soil?:Soil)=>{
    if (x<x0 || x>x1 || z<z0 || z>z1) return null;
    let height:number|null=null;
    for (const i of candidates(x,z)) {
      const a=3*t[i],b=3*t[i+1],c=3*t[i+2];
      const dx=p[b]-p[a],dz=p[b+2]-p[a+2],ex=p[c]-p[a],ez=p[c+2]-p[a+2];
      const det=dx*ez-dz*ex;
      if (!det) continue;
      const u=((x-p[a])*ez-(z-p[a+2])*ex)/det;
      const v=((z-p[a+2])*dx-(x-p[a])*dz)/det;
      if (u<0 || v<0 || u+v>1) continue;
      if (streets?.[i/3]===1) return null;
      if (distances && (distances[t[i]]<0 || distances[t[i+1]]<0 || distances[t[i+2]]<0)) return null;
      height=(1-u-v)*p[a+1]+u*p[b+1]+v*p[c+1];
      if (base) height-=(1-u-v)*base[t[i]]+u*base[t[i+1]]+v*base[t[i+2]];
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
  // A guard panel can cross a lane between its posts. Clip the entire segment against
  // the three triangle sides, in the same spatial index as the plot height query.
  function crosses(a:{x:number;z:number},b=a) {
    const x=Math.min(a.x,b.x),z=Math.min(a.z,b.z),X=Math.max(a.x,b.x),Z=Math.max(a.z,b.z);
    const left=Math.max(0,col(x)),right=Math.min(stride-1,col(X));
    const near=Math.max(0,row(z)),far=Math.min(row(z1),row(Z));
    for (let r=near;r<=far;r++) for (let s=left;s<=right;s++) for (const i of segment(buckets[r*stride+s],x,z,X,Z)) {
      if (streets![i/3]!==1) continue;
      const j=3*t[i],k=3*t[i+1],l=3*t[i+2];
      const sign=Math.sign((p[k]-p[j])*(p[l+2]-p[j+2])-(p[l]-p[j])*(p[k+2]-p[j+2]));
      if (!sign) continue;
      let from=0,to=1;
      for (let e=0;e<3;e++) {
        const u=3*t[i+e],v=3*t[i+(e+1)%3],dx=sign*(p[v]-p[u]),dz=sign*(p[v+2]-p[u+2]);
        const start=(a.z-p[u+2])*dx-(a.x-p[u])*dz,end=(b.z-p[u+2])*dx-(b.x-p[u])*dz;
        if (start<0 && end<0) {from=2;break;}
        if (start<0) from=Math.max(from,start/(start-end));
        if (end<0) to=Math.min(to,start/(start-end));
      }
      if (from<=to) return true;
    }
    return false;
  }
  return Object.assign(sample,{crosses:streets ? crosses : undefined});
}

/** Sample either edge by distance. Its outward direction includes width and banking changes. Pure. */
function roadside({points,guide,verges}:TerrainSites,side:number) {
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
    const rim=verges ? (1-t)*verges.rows[2*a+side].rim+t*verges.rows[2*b+side].rim : 0;
    return {x:x+dx/norm*offset,z:z+dz/norm*offset,yaw:Math.atan2(dx,dz),at,rim};
  }
  // Transfer centreline districts to the actual edge. The two sides of a
  // hairpin and the two edges along a pit have different running lengths.
  const station=(distance:number)=>{
    const {row,t}=roadAt(guide,distance);
    return s[row]+(s[row+1]-s[row])*t;
  };
  return {at,station,length:s[s.length-1]};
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
function footprints(size=20) {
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
  const free=(x:number,z:number,r:number,box?:Rectangle)=>{
    for (let i=Math.floor((x-r)/size);i<=Math.floor((x+r)/size);i++) for (let j=Math.floor((z-r)/size);j<=Math.floor((z+r)/size);j++) {
      if (cells.get(i+"/"+j)?.some(q=>overlaps({x,z,r,box},q))) return false;
    }
    return true;
  };
  return Object.assign(reserve,{free});
}

/** A coastal rock rests at the waterline over submerged ground. Beyond the mesh it has no footing. Pure. */
export function landOf(mesh:Ground) {
  const {bay,sea}=mesh,floor=terrainSampler(mesh,true,sampleFaces(mesh,{blocks:mesh.sculpted?.bounds?.faces}));
  return (x:number,z:number,islet=false)=>{
    if (bay && radius(bay,x,z)<1) return null;
    const y=floor(x,z);
    if (y!==null && sea!==undefined && y<=sea) return islet ? sea : null;
    return y;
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

/** Metres around a grandstand without plants, houses or stalls: as far as the road in front of it (standSite), which is also the reach of a crown behind it. */
const STAND_CLEAR=5;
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

export interface Landscape {
  sites:TerrainSites;
  design:FastDesign;
  bank:ModelSizes;
  lanes:Lane[];
  ground:Sample;
  reserve:ReturnType<typeof footprints>;
  add:Add;
}

/** Restore moving parts in the assembly's local frame after centring each original mesh.
 * Only the base casts a contact shadow and receives a foundation. Pure. */
export function assembly(base:Placement,bank:ModelSizes,parts:string[]) {
  const {x,h,z,scale,yaw,layer,pose:m}=base,c=Math.cos(yaw),s=Math.sin(yaw);
  return parts.map((key):Placement=>{
    const [dx,dy,dz]=bank[key].origin ?? [0,0,0];
    if (m) {
      const [px,py,pz]=[0,1,2].map(k=>m[12+k]+m[k]*dx+m[4+k]*dy+m[8+k]*dz);
      return {key,scale,yaw,layer,x:px,h:py,z:pz,pose:[...m.slice(0,12),px,py,pz,1]};
    }
    return {key,scale,yaw,layer,x:x+scale*(c*dx+s*dz),h:h+scale*dy,z:z+scale*(c*dz-s*dx)};
  });
}

/** Scatter the original population first, then fill free plots with an independent sequence.
 * The two passes share all reservations, including objects hidden by a switch or a slider. Pure. */
function plots(sites:TerrainSites,mesh:Ground,bank:ModelSizes,design:FastDesign,capacity:number,room:number,base:number,upper:number,cutouts?:Kit["cutouts"]) {
  const {world}=design,items:Placement[]=[],ranks:number[]=[];
  if (!capacity || !upper && !design.roadside) return {items,ranks};
  const groups=modelLayers(world);
  const passes=upper ? [{from:0,density:base,seed:design.seed}] : [];
  // Offset by the size of the variation range to avoid reusing a selectable seed.
  if (upper>base) passes.push({from:base,density:upper-base,seed:design.seed+DESIGN_LIMITS.seed[1]});
  const land=generatedTerrain(design),{scale,relief}=land ?? LANDSCAPES[world];
  const seed=mesh.seed;
  const settings={form:world,width:sites.width,seed,scale,relief};
  // Asphalt in the ground is a street even without a ground picture. Hand placements
  // and terrain editing still use the real height on every surface.
  // A start gate follows the road. Only the first object that touches the land
  // needs a triangle index, whether this is a preview or a one-off export.
  let plots:ReturnType<typeof sampleFaces>|undefined,landAt:Sample|undefined;
  const index=()=>plots ??= sampleFaces(mesh,{streets:mesh.grip,blocks:mesh.sculpted?.bounds?.faces});
  const {bay,sea}=mesh;
  const floor:Sample=(x,z,soil)=>(landAt ??= terrainSampler(mesh,false,index()))(x,z,soil);
  const reserve=footprints();
  const solid:Sample=bay ? (x,z,soil)=>radius(bay,x,z)<(soil ? 1.14 : 1) ? null : floor(x,z,soil)
    : sea===undefined ? floor : (x,z,soil)=>{
      const y=floor(x,z,soil);
      return y!==null && y>sea ? y : null;
    };
  const ground:Sample=mesh.weights || !isEarth(world) ? solid : (x,z,soil)=>{
    const y=solid(x,z,soil);
    if (soil && y!==null) {
      const {d,h}=sites.nearest(x,z);
      const [meadow,rock,,forest]=soilAt(world,x,z,d,y-h,1/Math.hypot(1,soil.slope),seed);
      Object.assign(soil,{meadow,rock,forest});
    }
    return y;
  };
  const lanes=[roadside(sites,0),roadside(sites,1)];
  // Count hidden models against the same quotas and reserve their footprints. This way
  // toggling a row never moves an unrelated house or changes which tree wins the last slot.
  const {assemblies}=worlds[world];
  let used=0;
  const add=(p:Placement,fixture=false,pass?:typeof passes[number])=>{
    const parts=assemblies?.[p.key];
    const count=(parts?.length ?? 0)+1;
    if (used+count>capacity) return;
    used+=count;
    // An anchored assembly can reuse a loose prop, e.g. a pier on the Favelas start gate.
    const light=p.key.startsWith("lamp_") || p.key==="streets:work" || p.key==="streets:sconce";
    const layer=fixture ? (light ? "lights" : undefined) : p.guard ? "barriers" : groups.get(p.key);
    if (mesh.grip && (p.guard ? index().crosses?.(p.guard.a,p.guard.b) : layer==="lights" && index().crosses?.(p))) return;
    // Give each anchor a stable threshold without consuming a planner's random roll.
    // Centimetre coordinates keep a redwood crown and its separate lower trunk together.
    const rank=pass && layer && Object.hasOwn(SCENERY_NAMES,layer)
      ? pass.from+pass.density*(.5+.5*sample(Math.round(p.x*100),Math.round(p.z*100),pass.seed)) : -1;
    if (pass?.from && rank<0) return;
    if (layer) p.layer=layer;
    items.push(p);
    if (parts) items.push(...assembly(p,bank,parts));
    for (let i=0;i<count;i++) ranks.push(rank);
  };
  // Distant silhouettes can span the whole landscape. Size their cells to the sky
  // and track them separately so they never take a building plot on the ground.
  const scene={sites,design,bank,lanes,ground,reserve,sky:footprints(scale),add,settings,
    roll:placementRandom(design.seed),left:()=>capacity-used};
  let standWidth=0;
  if (sites.facilities && design.roadside) {
    for (const p of structures(sites,design,bank,ground)) {
      add(p,true);
      const [width,,depth]=bank[p.key].size;
      if (p.key===sites.facilities.stand) {
        standWidth=width;
        // Its own rectangle, held in any case. A circle of its length would reach the garages across the road and be refused.
        const w=width/2+STAND_CLEAR,d=depth/2+STAND_CLEAR;
        reserve(p.x,p.z,Math.hypot(w,d),{w,d,c:Math.cos(p.yaw),s:Math.sin(p.yaw)},true);
      } else reserve(p.x,p.z,Math.max(width,depth)*p.scale/2);
    }
    // Reserve the entire span before placing posts and shopfronts. The
    // opening itself straddles the marked road and both runoff strips.
    if (sites.course) streetCrossings(scene);
  }
  runoffs(sites,reserve);
  if (sites.sockets && design.roadside) streetEquipment(scene,room,standWidth,items);
  if (!passes.length) return {items,ranks};
  if (worlds[world].structures.type==="city" && sites.course) overpasses(sites.course,reserve);
  for (const pass of passes) {
    if (scene.left()<=0) break;
    const {density,seed}=pass;
    const group={...scene,design:{...design,density,seed},roll:placementRandom(seed),
      add:(p:Placement)=>add(p,false,pass)};
    if (sea!==undefined) offshore({...group,roll:placementRandom(seed+79)},sea,floor);
    if (bay) moorings(group,bay,floor);
    populate(group,sea);
  }
  guardPlants(items,sites,bank,cutouts);
  guardRocks(items,sites,bank);
  return {items,ranks};
}

/** What stands on a drawing without a design: only its start and its pits. Their styles come with the course. */
const BARE:FastDesign={...DEFAULT_DESIGN,world:"grandprix",density:0};
/** The design whose objects are placed on a road, or null where nothing is. Pure. */
export const placedDesign=(sites:TerrainSites,design?:FastDesign)=>design ?? (sites.facilities ? BARE : null);

/** Cache one set of plots for the current ground. Dragging a slider only filters
 * the list once the extra plots above the original density have been planned. */
export function sceneryPreview(sites:TerrainSites,mesh:Ground,bank:ModelSizes,cutouts?:Kit["cutouts"]) {
  let cached:({key:string;upper:number} & ReturnType<typeof plots>)|undefined;
  return (design:FastDesign,capacity=Infinity)=>{
    const {world,seed,roadside,density,layerDensity,hidden,edges}=design,base=densityBase(design);
    const levels=new Map<DesignLayer,number>();
    for (const layer of designLayers(world).scenery) levels.set(layer,layerDensity?.[layer] ?? density);
    const highest=Math.max(0,...levels.values());
    const upper=highest>base ? DESIGN_LIMITS.density[1] : highest ? base : 0;
    // Leave three quarters for objects beyond the verges even if only one group is pinned.
    const room=Math.ceil(capacity/(density || layerDensity || design.densityBase ? 4 : 1));
    const key=JSON.stringify([world,seed,roadside,capacity,room,base,edges?.barrier]);
    if (cached?.key!==key || cached.upper<upper) {
      cached=undefined;
      cached={key,upper,...plots(sites,mesh,bank,design,capacity,room,base,upper,cutouts)};
    }
    const {items,ranks}=cached;
    if (!hidden && !layerDensity && density===cached.upper) return items;
    return items.filter(({layer},i)=>!layer || !hidden?.includes(layer) && ranks[i]<(levels.get(layer) ?? 0));
  };
}

/** Use the same reservations and selection for a one-off export as in the preview. Pure. */
export function scenery(sites:TerrainSites,mesh:Ground,design:FastDesign,bank:ModelSizes,capacity=Infinity,cutouts?:Kit["cutouts"]) {
  return sceneryPreview(sites,mesh,bank,cutouts)(design,capacity);
}
