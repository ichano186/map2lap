import Delaunator from "delaunator";
import {terrainGrid} from "./alpine";
import {generatedHeights} from "./worldRelief";
import {planetColours} from "./planetColours";
import {deckRing,spaceDeck} from "./spaceDeck";
import {designCourse} from "./designCourse";
import type {FastDesign} from "./fastDesign";
import {clamp} from "./curves";
import type {SongDesign} from "../designCatalog";
import {generatedTerrain,isEarth,reliefAt,smooth,type TerrainOptions} from "./landscape";
import type {RoadGuide} from "./road";
import {carveCliffs} from "./terrainCliffs";
import {edgeField, regionalHeight, roadBoundary, type GroundPoint} from "./terrainField";
import {layerWeights,normals,type TerrainSkin} from "./terrainSkin";

/** Offset the convex footprint, including circuit interiors. Supporting lines keep the width
 * measured from the road edges. A 64-sided circle adds at most 0.13% at a rounded corner. Pure. */
function footprint(points:GroundPoint[],width:number) {
  const sides=64;
  const planes=Array.from({length:sides},(_,i)=>{
    const angle=i*2*Math.PI/sides, x=Math.cos(angle), z=Math.sin(angle);
    let d=-Infinity;
    for (const p of points) d=Math.max(d,p.x*x+p.z*z);
    return {x,z,d:d+width};
  });
  const corners=planes.map((a,i)=>{
    const b=planes[(i+1)%sides], det=a.x*b.z-b.x*a.z;
    return {x:(a.d*b.z-b.d*a.z)/det,z:(a.x*b.d-b.x*a.d)/det};
  });
  const bounds={x0:-planes[sides/2].d,z0:-planes[sides*3/4].d,x1:planes[0].d,z1:planes[sides/4].d};
  return {corners,bounds};
}

/** Distribute a staggered lattice inside the outer ring. Keep density bounded for imported tracks. Pure. */
function landscapePoints(points:GroundPoint[],width:number,detailed:boolean,add:(x:number,z:number,rim:boolean)=>void) {
  const {corners,bounds}=footprint(points,width);
  const {x0,z0,x1,z1}=bounds, w=x1-x0, h=z1-z0;
  // The limestone steps need two samples per 10 m riser. Bound the interactive mesh
  // on long passes while keeping the existing spacing of manual terrain unchanged.
  const step=detailed ? Math.max(5,Math.ceil(Math.sqrt(w*h/120000)),Math.ceil(Math.max(w,h)/1000))
    : Math.max(4,Math.ceil(Math.sqrt(w*h/32000)),Math.ceil(Math.max(w,h)/400));
  // Keep the staggered rows clear of horizontal wall segments just as we do on the left and right.
  const first=Math.ceil(z0/step+.4), last=Math.floor(z1/step-.4);
  // Keep sampling the rim even when no complete grid row fits beside a long straight.
  const rows=Math.max(0,last-first+1);
  const left=new Float64Array(rows).fill(Infinity);
  const right=new Float64Array(rows).fill(-Infinity);
  for (let i=0;i<corners.length;i++) {
    const a=corners[i], b=corners[(i+1)%corners.length], dx=b.x-a.x, dz=b.z-a.z;
    const count=Math.ceil(Math.hypot(dx,dz)/step);
    for (let j=0;j<count;j++) add(a.x+dx*j/count,a.z+dz*j/count,true);
    if (!dz) continue;
    const start=Math.max(first,Math.ceil(Math.min(a.z,b.z)/step));
    const end=Math.min(last,Math.floor(Math.max(a.z,b.z)/step));
    for (let j=start;j<=end;j++) {
      const x=a.x+dx*(j*step-a.z)/dz;
      left[j-first]=Math.min(left[j-first],x);
      right[j-first]=Math.max(right[j-first],x);
    }
  }
  for (let j=first;j<=last;j++) {
    const shift=(j&1)*.5;
    const from=Math.ceil(left[j-first]/step-shift+.4), to=Math.floor(right[j-first]/step-shift-.4);
    for (let i=from;i<=to;i++) add((i+shift)*step,j*step,false);
  }
  return bounds;
}

/** Triangulate the shared land once for a road footprint and margin. Keep the samples for
 * subsequent hill, scale and slope edits, which only move vertices vertically. Pure. */
export function terrainSites(surface:RoadGuide,width:number,design?:FastDesign) {
  const road=roadBoundary(surface);
  const course=design?.roadside ? designCourse(road.guide,road.open,edgeField(road.edges),design.world,design.hidden) : undefined;
  const {points,edges,open,guide}=course?.pit ? roadBoundary(surface,course.pit) : road;
  const nearest=edgeField(edges);
  const coords:number[]=[], edgeHeight:number[]=[], distances:number[]=[];
  function push(x:number,z:number,h:number,d:number) {
    coords.push(x,z);
    edgeHeight.push(h);
    distances.push(d);
  }
  for (const p of points) push(p.x,p.z,p.h,0);
  // Sample the end caps too. Otherwise the triangulation cuts across wide, banked finishes.
  const spacing=Math.max(3.2,surface.length/20000);
  for (const {a,b,dx,dz,length2} of edges) {
    const n=Math.ceil(Math.sqrt(length2)/spacing);
    for (let j=1;j<n;j++) push(a.x+dx*j/n,a.z+dz*j/n,a.h+(b.h-a.h)*j/n,0);
  }
  const contact=distances.length;
  // A narrow shoulder retains detail along the pavement even on a large, coarse landscape.
  for (let i=0;i<points.length;i+=2) {
    const a=points[i], b=points[i+1], dx=a.x-b.x, dz=a.z-b.z;
    const offset=2/(Math.hypot(dx,dz)||1);
    for (const sign of [-1,1]) {
      const p=sign===1 ? a : b, x=p.x+sign*dx*offset, z=p.z+sign*dz*offset;
      const {d,h}=nearest(x,z,true);
      if (d>1) push(x,z,h,d);
    }
  }
  const rim:number[]=[];
  const generated=generatedTerrain(design);
  const space=generated?.form==="space";
  if (space) deckRing(edges,width,(x,z)=>{
    const {d,h}=nearest(x,z,true);
    if (d>2.5) push(x,z,h,d);
  });
  const bounds=space ? footprint(points,width).bounds : landscapePoints(points,width,!!generated,(x,z,outer)=>{
    const {d,h}=nearest(x,z,true);
    if (outer) rim.push(distances.length);
    if (outer || d>2.5) push(x,z,h,d);
  });
  const grid=generated && generated.form!=="space" ? terrainGrid(bounds,nearest,points) : undefined;
  const datum=generated ? undefined : regionalHeight(bounds,nearest);
  const base=datum ? Float32Array.from(distances,(_,i)=>datum(coords[i*2],coords[i*2+1])) : new Float32Array();
  const mesh=new Delaunator(new Float64Array(coords));
  const indices:number[]=[];
  const t=mesh.triangles;
  for (let i=0;i<t.length;i+=3) {
    const a=t[i], b=t[i+1], c=t[i+2];
    // Interpolation along straight boundaries leaves sub-micrometre rounding errors in plan.
    // Those triangles become tall vertical fins when their vertices are lifted onto hills.
    const dx=coords[2*b]-coords[2*a], dz=coords[2*b+1]-coords[2*a+1];
    const ex=coords[2*c]-coords[2*a], ez=coords[2*c+1]-coords[2*a+1];
    if (Math.abs(dx*ez-dz*ex)<1e-7*Math.max(Math.abs(dx),Math.abs(dz),Math.abs(ex),Math.abs(ez))) continue;
    if (a<contact && b<contact && c<contact) {
      const x=(coords[2*a]+coords[2*b]+coords[2*c])/3;
      const z=(coords[2*a+1]+coords[2*b+1]+coords[2*c+1])/3;
      if (nearest(x,z).d<0) continue;
    }
    indices.push(a,b,c);
  }
  // Keep the bed coarse. A 12 cm pavement normally suffices. For a short dip, bound how
  // far the cubic profile can fall below its chord with t*(1-t) <= 1/4 at both ends.
  const bed=distances.length, bedStart=indices.length;
  const drop=new Float64Array(guide.length).fill(.12);
  for (let j=1;j<guide.length;j++) {
    const a=guide[j-1], b=guide[j], ds=b.s-a.s, dh=b.h-a.h;
    const sag=Math.max(dh-ds*a.grade,ds*b.grade-dh)/4;
    // Leave two centimetres of clearance even at the bottom of the dip.
    drop[j-1]=Math.max(drop[j-1],sag+.02);
    drop[j]=Math.max(drop[j],sag+.02);
  }
  points.forEach((p,i)=>push(p.x,p.z,p.h-drop[i>>1],-1));
  for (let i=0;i<points.length-2;i+=2) {
    const a=bed+i;
    // The lower diagonal of a twisting quad stays below the fine driving surface.
    if (guide[(i>>1)+1].crossSlope>guide[i>>1].crossSlope) indices.push(a,a+1,a+3,a,a+3,a+2);
    else indices.push(a,a+1,a+2,a+2,a+1,a+3);
    indices.push(i,i+2,a,i+2,a+2,a, i+1,a+1,i+3,i+3,a+1,a+3);
  }
  if (open) {
    const i=points.length-2;
    indices.push(0,bed,1,1,bed,bed+1,i,i+1,i+bed,i+1,i+bed+1,i+bed);
  }
  return {course,nearest,points,bounds,coords:new Float64Array(coords),edgeHeight:new Float32Array(edgeHeight),base,grid,bedStart,
    distances:new Float32Array(distances),triangles:new Uint32Array(indices),rim:new Uint32Array(rim)};
}

export type TerrainSites=ReturnType<typeof terrainSites>;

/** Smoothly cut down or fill up from the undisturbed landscape to each banked shoulder. Pure. */
export function shapeTerrain(sites:TerrainSites,settings:TerrainOptions,skin?:TerrainSkin) {
  if (settings.form==="space") return spaceDeck(sites,settings.width,settings.blend);
  const {coords,edgeHeight,base,distances,triangles,rim,bedStart}=sites;
  const positions=new Float32Array(distances.length*3);
  const {height,crest}="enabled" in settings ? generatedHeights(sites.grid!,settings)
    : {height:(x:number,z:number,_d:number,i:number)=>base[i]+reliefAt(x,z,settings),crest:undefined};
  for (let i=0;i<distances.length;i++) {
    const x=coords[i*2], z=coords[i*2+1], d=distances[i];
    let h=edgeHeight[i];
    if (d>0) {
      const natural=height(x,z,d,i);
      // The first two metres slope gently away, then grade the bank into the surrounding hills.
      h-=Math.min(2,d)*.025;
      const reach=sites.grid ? settings.blend : Math.max(settings.blend,Math.abs(natural-h)*1.25);
      h+=(natural-h)*smooth(clamp((d-2)/reach,0,1));
    }
    positions[3*i]=x;
    positions[3*i+1]=h;
    positions[3*i+2]=z;
  }
  const top={positions,triangles,distances,rim,bedStart,cliffStart:bedStart};
  const land=skin?.cliff ? carveCliffs(top,settings.seed) : top;
  // Sample the finished triangles once. Farms, trees, the renderer and both exporters
  // read the very same surface and meadow, rock, scree and forest proportions.
  const normal=skin || sites.grid ? normals(land.positions,land.triangles.subarray(0,land.bedStart)) : undefined;
  const earth="enabled" in settings && isEarth(settings.form);
  const weights=normal && (earth || skin?.layers.length===4) ? layerWeights(land,normal,settings.seed,crest,
    earth ? settings.form as SongDesign : undefined) : undefined;
  const tint=normal && "enabled" in settings && skin?.layers.length===1 ? planetColours(land,normal,settings) : undefined;
  return {...land,normal,weights,tint,hull:undefined};
}
