import type {ObjectList} from "../../editor/scene/inspect";
import type {BandRow} from "../band";
import type {Shell} from "../designShells";
import {generatedTerrain, terrainFor} from "../landscape";
import type {Textures} from "../export/scene";
import type {Paint} from "../model";
import {distance, unit, minus, type Vec} from "../curves";
import {isLap, trace, type Layout} from "../layout";
import type {ObjectRow} from "../objects/objects";
import {projectFile, validate} from "../project";
import {WIDTH} from "../layout";
import {profile} from "../profile";
import {ribbon, type Ribbon, type RoadGuide, type Row} from "../road";
import {acMap, routeText} from "../export/acMap";
import {acFolder, archive} from "../export/archive";
import type {Dress} from "../export/dress";
import type {Dressing} from "../export/scene";
import {CONFIG} from "../export/assetto";
import {LIST} from "../export/trees";
import {kn5Size, type Kn5Track} from "../export/kn5Pack";
import {clearing, standing} from "./clearing";
import {blenderParts, type TreeSource} from "./blender";
import {convertKn5} from "./convert";
import {joinDesign} from "./design";
import {middleOf, regate, timingOf, type Gates} from "./gates";
import {ends, frameOf, layStrips, locator, missing, moved, origins, ROW, rowsBetween, shift, strayed, comparison, type Course, type Frame} from "./deform";
import {readText, type TrackFile, type TrackSource} from "./files";
import {FLAT, readLines, relayingLines, type Lines} from "./lines";
import {hillsOf, type Box} from "./hills";
import {calmHeights, distances, roundLine} from "./line";
import {readKn5, STRIDE, type Kn5, type Kn5Mesh} from "./kn5Read";
import {partsOf} from "./parts";
import {groundOf, groundPictures, Raster, tileAt, type Cover, type Part} from "./cutting";
import {sameRoad,type Built} from "./same";
import {finish,type Slices} from "./slices";
import {FURNITURE, removingRoad, type Placed} from "./removal";
import {layingRoad, pave, UNTOUCHED, type Bed, type Look} from "./roadbed";
import {besideRoads, mappedRoads, structuresAlong, widthOf, widthsAlong, withStructures, type Beside, type MappedRoad, type Stretch} from "./roads";
import {addShells, paintShells, paintsOf, roadShells} from "./shells";
import {brushing, builtBoxes, flooring, floorSpots, roadBoxes, surveying, type Floor, type FloorSpots, type Loose, type Surroundings} from "./surroundings";
import {worksOf, type Works} from "./works";
import {carryModels, carryObjects, carryRows, carryTrees, rowPlaces, treePlaces, type Carry} from "./places";

interface Placement {
  rows:Float64Array|null;
  lift:Bed["carry"];
  taken:Bed["taken"];
  lost:ReadonlySet<string>;
}

const FLOATS=STRIDE/4;
/** Between its saved points the driven line follows an edited road in steps of this many metres. */
const ROUTE_M=4;
/** These lie on the terrain and bend with it. Everything else is an object: it moves whole, so a house stays a house. */
const GROUND=/^(\d*(ROAD|GRASS|GRAVEL|KERB|SAND|PIT)|nocol_(road|walk|water|foam|far|grid|deck|wire))/;
/** The ground itself stays where it is and only follows in height. */
const LAND=/^\d*(ROAD|GRASS|GRAVEL)_ground/;
/** These belong to the road and move with it. What lies flat on the asphalt is laid onto it anew instead. */
const RIDES=/^(nocol_(walk|gate|guardrail)|\d*(KERB_walk|WALL_(guardrail|gate)))/;
/** Parts of a bridge or tunnel. Where the road runs on one, they move with it. */
const STRUCTURE=/^(nocol_deck|\d*(ROAD|WALL)_deck|\d*WALL_(tunnel|railcol))/;
/** The guard rails along the road stand this close to its edge, in metres. */
const RAIL=/^(nocol|\d*WALL)_guardrail/, RAIL_M=3;
/** An object longer than this (retaining wall, fence, power line) follows the road instead of staying straight. */
const RIGID_M=30;
/** Buildings stay straight at any length. */
const BUILDING=/^(house|gas station)$/;
/** No road leans more than this. */
const STEEPEST=.12;
/** A starting slot this close to the driven line stands on it (GRID_XZ_TOL of track/fastlane.py). */
const ON_ROUTE_M=.02;
/** The room that a tree or a parked car of the track needs, in metres around its middle. */
const TREE_M=1.2, CAR_M=2.5;
const SIGNAL=/^KS_START_LIGHT_/;
const TREES=/^extension\/trees\/[a-z_]+\.txt$/, SCRIPTS=/^extension\/map2lap_(parked_cars|scenery|windows)\.lua$/;

/** The vertices of one mesh that can move. place: per vertex x, z, road row and distance its shift is read at. runs: these vertices in
 * short stretches that lie close together. rides: per vertex, whether it moves with the road. The others stay and only follow the height of the land. */
interface Bound {ids:Uint32Array; place:Float32Array; base:Float32Array; rows:[number,number]; runs:Run[]; rides:Uint8Array}
/** Vertices from..to of a bound, the box around their places, and the first and last of their rows. away: an edit may have moved some of them. */
interface Run {from:number; to:number; box:[x0:number,x1:number,z0:number,z1:number]; rows:[number,number]; away:boolean}
/** Vertices in one run. */
const RUN=96;
/** cuts: how often triangles were taken out of it or put back. Those taken out are empty in indices, so that all others keep their numbers. */
export interface ImportedMesh {source:Kn5Mesh; vertices:Float32Array; indices:Uint16Array; bound:Bound|null; shown:boolean; cuts:number}
/** Triangles from..end of a mesh belong to an object that moves whole, by the shift at its anchor x, z. rides: with the road. */
interface Piece {from:number; end:number; anchor:[number,number]; rides:boolean}
interface Building {box:[number,number,number,number]; anchor:[number,number]}

function routeOf(text:string):Vec[] {
  return text.split("\n").filter(l=>l && !l.startsWith("anchor")).map(l=>l.trim().split(/\s+/).map(Number))
    .filter(([x,y])=>Number.isFinite(x) && Number.isFinite(y)).map(([x,y])=>({x,y}));
}

/** Heights of the built road at plan points: per point the road surface nearest to the point before it, so a bridge over
    the route is never taken for the road. NaN where no road lies. Pure. */
export function roadHeights(meshes:ImportedMesh[],points:Vec[],first:number) {
  const cell=8, grid=new Map<string,number[]>(), found=points.map(():number[]=>[]);
  points.forEach((p,i)=>{
    const key=Math.floor(p.x/cell)+"/"+Math.floor(p.y/cell);
    grid.set(key,[...(grid.get(key) ?? []),i]);
  });
  for (const {source,vertices:v,indices} of meshes) {
    if (!/^\d*(ROAD|GRAVEL)/.test(source.name)) continue;
    for (let k=0;k<indices.length;k+=3) {
      const [a,b,c]=[indices[k]*FLOATS,indices[k+1]*FLOATS,indices[k+2]*FLOATS];
      const x0=Math.min(v[a],v[b],v[c]), x1=Math.max(v[a],v[b],v[c]), z0=Math.min(v[a+2],v[b+2],v[c+2]), z1=Math.max(v[a+2],v[b+2],v[c+2]);
      const area=(v[b]-v[a])*(v[c+2]-v[a+2])-(v[c]-v[a])*(v[b+2]-v[a+2]);
      if (Math.abs(area)<1e-6) continue;
      for (let i=Math.floor(x0/cell);i<=Math.floor(x1/cell);i++) for (let j=Math.floor(z0/cell);j<=Math.floor(z1/cell);j++) {
        for (const n of grid.get(i+"/"+j) ?? []) {
          const x=points[n].x-v[a], z=points[n].y-v[a+2];
          const s=(x*(v[c+2]-v[a+2])-(v[c]-v[a])*z)/area, t=((v[b]-v[a])*z-x*(v[b+2]-v[a+2]))/area;
          if (s>=-1e-4 && t>=-1e-4 && s+t<=1.0002) found[n].push(v[a+1]+s*(v[b+1]-v[a+1])+t*(v[c+1]-v[a+1]));
        }
      }
    }
  }
  let last=first;
  return found.map(levels=>{
    if (!levels.length) return NaN;
    return last=levels.reduce((a,b)=>Math.abs(b-last)<Math.abs(a-last) ? b : a);
  });
}

/** The objects that move whole, by mesh number. A door, sign or window belongs to its house and takes the house's anchor,
    so walls, roof and door in different meshes stay together. anchors: by tile, that place per object, null for one that bends.
    riding: the places of those that stand there for the road and move with it. Pure. */
export function wholeObjects(meshes:Omit<ImportedMesh,"bound">[],lists:Record<string,ObjectList>) {
  const whole=new Map<number,Piece[]>(), buildings:Building[]=[], anchors:Record<string,([number,number]|null)[]>={}, riding=new Set<string>();
  for (const [tile,{kinds,at,parents,faces}] of Object.entries(lists)) {
    anchors[tile]=faces.map(()=>null);
    const root=(k:number)=>{ while (parents[k]>=0) k=parents[k]; return k; };
    const boxes=faces.map((parts):Building["box"]=>{
      const box:Building["box"]=[Infinity,-Infinity,Infinity,-Infinity];
      for (const [mesh,from,count] of parts) {
        const {vertices:v,indices}=meshes[mesh];
        for (let i=from*3;i<(from+count)*3;i++) {
          const x=v[indices[i]*FLOATS], z=v[indices[i]*FLOATS+2];
          box[0]=Math.min(box[0],x); box[1]=Math.max(box[1],x); box[2]=Math.min(box[2],z); box[3]=Math.max(box[3],z);
        }
      }
      return box;
    });
    faces.forEach((parts,k)=>{
      const top=root(k), [x0,x1,z0,z1]=boxes[top], building=BUILDING.test(kinds[top]);
      if (!building && Math.hypot(x1-x0,z1-z0)>RIGID_M) return;
      const anchor:[number,number]=[at[top][0],at[top][2]];
      anchors[tile][k]=anchor;
      const rides=FURNITURE.test(kinds[top]);
      if (rides) riding.add(anchor.join("/"));
      if (building && top===k) buildings.push({box:boxes[k],anchor});
      for (const [mesh,from,count] of parts) {
        if (!whole.has(mesh)) whole.set(mesh,[]);
        whole.get(mesh)!.push({from,end:from+count,anchor,rides});
      }
    });
  }
  return {whole,buildings,anchors,riding};
}

const to=(digits:number)=>(v:number)=>Number(v.toFixed(digits)), millimetres=to(3);
/** Where across the road its height is read, as shares of half its width. */
const ACROSS=[-.85,-.65,-.45,-.25,0,.25,.45,.65,.85];
/** The cross slope at every row: the middle one of the slopes between all pairs of heights across the road, so a bank or a wall that stands on
 * its edge does not tilt it. shares: where across; heights: for each of these the height per row, NaN where none is known; halves: half
 * the width per row. Positive where the left edge is the higher one, NaN without heights. Pure. */
export function crossSlopes(shares:readonly number[],heights:number[][],halves:readonly number[]) {
  return halves.map((half,i)=>{
    const slopes=shares.flatMap((a,j)=>shares.slice(j+1).map((b,k)=>(heights[j][i]-heights[j+1+k][i])/((b-a)*half))).filter(Number.isFinite).sort((a,b)=>a-b);
    return slopes.length ? slopes[slopes.length>>1] : NaN;
  });
}

/** The road's own width and cross slope at every point of its line: mapped widths, and the slope of the built surface,
 * both even over some metres. The slope is positive where the left edge is the higher one. Null for a road without a map. Pure. */
function ownSections(meshes:ImportedMesh[],roads:MappedRoad[],line:Vec[],first:number,closed:boolean) {
  const s=distances(line), widths=calmHeights(widthsAlong(roads,line).map(w=>w ?? NaN),s,closed);
  if (!widths) return null;
  const heights=ACROSS.map(share=>roadHeights(meshes,line.map((p,i)=>{
    const a=line[Math.max(0,i-1)], b=line[Math.min(line.length-1,i+1)], d=Math.hypot(b.x-a.x,b.y-a.y) || 1, o=share*widths[i]/2;
    return {x:p.x-(b.y-a.y)/d*o,y:p.y+(b.x-a.x)/d*o};
  }),first));
  const slopes=crossSlopes(ACROSS,heights,widths.map(w=>w/2)).map(v=>Math.abs(v)<=STEEPEST ? v : NaN);
  const even=calmHeights(calmHeights(slopes,s,closed) ?? line.map(()=>0),s,closed)!;
  return line.map((_,i)=>({width:Math.min(WIDTH[1],Math.max(WIDTH[0],widths[i])),slope:Math.max(-STEEPEST,Math.min(STEEPEST,even[i]))}));
}

/** The road as a single band. A route has a point at either end and a lap one. Every row keeps its distance along the track. Pure. */
export function bandLayout(name:string,line:Vec[],heights:number[],closed:boolean,width:number,own:{width:number; slope:number}[]|null=null):Layout {
  const places=line.map(({x,y})=>({x:millimetres(x),y:millimetres(y)})), n=places.length;
  let s=0;
  const rows=places.map(({x,y},i):BandRow=>{
    const row=[x,y,millimetres(heights[i]),to(5)(s+=i ? distance(places[i-1],places[i]) : 0)] as const;
    return own ? [...row,millimetres(own[i].width),to(5)(own[i].slope)] : row;
  });
  const seam=closed ? unit(minus(places[1],places[n-2])) : null;
  const start={...places[0],id:1,curve:{kind:"band" as const,rows,...seam && {ends:[seam,seam] as [Vec,Vec]}}};
  return {version:1,name,closed,width,nextId:closed ? 2 : 3,levels:[],
    nodes:closed ? [start] : [start,{...places[n-1],id:2,curve:{kind:"auto"}}]};
}

function bind({source,vertices:v,indices}:Omit<ImportedMesh,"bound">,find:ReturnType<typeof locator>,whole:Piece[]=[],rides:(name:string,row:number,distance:number)=>boolean=()=>true,all=false):Bound|null {
  const ids:number[]=[], place:number[]=[], moving:number[]=[], n=v.length/FLOATS;
  let centre:Map<number,[number,number]>|null=null, part:Uint32Array|null=null;
  if (!GROUND.test(source.name)) {
    part=partsOf(v,indices);
    const box=new Map<number,number[]>();
    for (let i=0;i<n;i++) {
      const x=v[i*FLOATS], z=v[i*FLOATS+2], b=box.get(part[i]);
      if (!b) box.set(part[i],[x,x,z,z]);
      else { b[0]=Math.min(b[0],x); b[1]=Math.max(b[1],x); b[2]=Math.min(b[2],z); b[3]=Math.max(b[3],z); }
    }
    centre=new Map([...box].filter(([,b])=>Math.hypot(b[1]-b[0],b[3]-b[2])<=RIGID_M).map(([k,b])=>[k,[(b[0]+b[1])/2,(b[2]+b[3])/2]]));
  }
  const anchors=new Map<number,[number,number]>();
  const riding=new Set<number>();
  for (const {from,end,anchor,rides} of whole) for (let k=from*3;k<end*3;k++) { anchors.set(indices[k],anchor); if (rides) riding.add(indices[k]); }
  for (let i=0;i<n;i++) {
    const [x,z]=anchors.get(i) ?? (part && centre!.get(part[i])) ?? [v[i*FLOATS],v[i*FLOATS+2]], hit=find(x,z);
    // Away from the road land and objects still follow the height of new road.
    if (hit || all) { ids.push(i); place.push(x,z,hit?.[0] ?? -1,hit?.[1] ?? Infinity); moving.push(Number(!!hit && (riding.has(i) || rides(source.name,...hit)))); }
  }
  if (!ids.length) return null;
  const base=new Float32Array(ids.length*6);
  ids.forEach((i,k)=>base.set(v.subarray(i*FLOATS,i*FLOATS+6),k*6));
  const runs:Run[]=[];
  for (let from=0;from<ids.length;from+=RUN) {
    const to=Math.min(ids.length,from+RUN), box:Run["box"]=[Infinity,-Infinity,Infinity,-Infinity], rows:Run["rows"]=[Infinity,-Infinity];
    for (let k=from*4;k<to*4;k+=4) {
      box[0]=Math.min(box[0],place[k]); box[1]=Math.max(box[1],place[k]); box[2]=Math.min(box[2],place[k+1]); box[3]=Math.max(box[3],place[k+1]);
      if (place[k+2]>=0) { rows[0]=Math.min(rows[0],place[k+2]); rows[1]=Math.max(rows[1],place[k+2]); }
    }
    runs.push({from,to,box,rows,away:false});
  }
  const low=Math.min(...runs.map(r=>r.rows[0])), high=Math.max(...runs.map(r=>r.rows[1]));
  return {ids:Uint32Array.from(ids),place:Float32Array.from(place),base,rows:[low,high],runs,rides:Uint8Array.from(moving)};
}

/** The trees and parked cars of a track, which its files place one by one. */
async function looseOn(files:TrackSource["files"]) {
  const out:{at:number[]; r:number}[]=[];
  for (const [path,file] of files) {
    const trees=TREES.test(path), cars=path==="extension/map2lap_parked_cars.lua";
    if (trees || cars) for (const at of (trees ? treePlaces : rowPlaces)(await readText(file))) out.push({at,r:trees ? TREE_M : CAR_M});
  }
  return out;
}

/** The triangles without the empty ones, but at least one: no mesh of a KN5 is empty. Pure. */
function filled(indices:Uint16Array) {
  const some=indices.filter((_,k)=>indices[k-k%3]!==indices[k-k%3+1]);
  return some.length ? some : indices.slice(0,3);
}

/** Tells the road of one build from that of another by its files: the size of the KN5 and a checksum (FNV-1a) of the saved route. Pure. */
function buildMark(size:number,route:string) {
  let sum=0x811c9dc5;
  for (let i=0;i<route.length;i++) sum=Math.imul(sum^route.charCodeAt(i),0x01000193);
  return size+"/"+(sum>>>0).toString(16);
}

/** A finished track from its installed files: the road as an editable layout, its geometry bound to that road. The installed files are only read. */
export class ImportedTrack {
  readonly meshes:ImportedMesh[];
  /** The land that closes over removed road. Another list whenever the removed stretches change. */
  covers:readonly ImportedMesh[]=[];
  /** The mesh each cover takes its settings from, and whether the land's slope still has to go into its normals. */
  private likes:{mesh:number; land:boolean}[]=[];
  /** The stretches that hidden and land stand for: what removed or moved road takes out of the build, and the land that closes over it. */
  private removed="";
  private hidden=new Map<number,Set<number>>();
  private land:Cover[]=[];
  private others:Beside[]|undefined;
  /** What needs level land, once a landform asks for it. */
  private fixed:Box[]|undefined;
  /** The edited road with the places of the timing lines, as the design of the drawing sees it. */
  guide:RoadGuide={parts:[],length:0};
  private around:{width:number; land:Surroundings}|undefined;
  private floored:{spots:FloorSpots; land:Floor}|undefined;
  private brushed:{spots:FloorSpots; land:Surroundings}|undefined;
  /** Counts the edits. unseen: what changed for those that were not finished. */
  private turn=0;
  private unseen=new Set<ImportedMesh>();
  /** The drawing that the geometry stands for now. */
  private built:Built|null=null;
  /** How far the land rises to meet the road. */
  private rise:Bed["rise"]=()=>0;
  // Every follow replaces these together. A running export keeps the previous rows and placement rules.
  private placement:Placement={rows:null,lift:()=>0,taken:()=>false,lost:new Set()};
  private readonly standing:ReturnType<typeof standing>;
  /** What Studio builds along the edited road, as on a drawn track: strips, bridges and tunnels. Another list after every edit of them. */
  shells:readonly Shell[]=[];
  /** The ground as it was installed. */
  private readonly own=new Map<ImportedMesh,Float32Array>();
  /** The stretches on the track's own bridges and in its tunnels. */
  private readonly structures:readonly Stretch[];
  /** The asphalt's material and the first ground mesh. Without them, as on a song track, everything moves with the road. */
  private readonly asphalt:number;
  private readonly ground:number;
  private readonly lines:Lines;
  private gates:Gates;
  /** Places of the objects that move with the road. */
  private readonly riding:Set<string>;
  private readonly opened:Course;
  /** The full triangles of the meshes that lost some. */
  private readonly full=new Map<ImportedMesh,Uint16Array>();
  private readonly objects:Placed[];
  readonly layout:Layout;
  private frame:Frame;
  private find:ReturnType<typeof locator>;
  private readonly buildings:Building[];
  private readonly anchors:Record<string,([number,number]|null)[]>;
  private half:number;

  private constructor(readonly source:TrackSource,private readonly kn5File:TrackFile,private readonly kn5:Kn5,layout:Layout,readonly road:string,private readonly roads:MappedRoad[],meshes:Omit<ImportedMesh,"bound">[],private readonly loose:readonly {at:number[]; r:number}[]) {
    this.layout=layout;
    this.half=layout.width/2;
    this.opened=ImportedTrack.course(layout);
    this.frame=frameOf(this.opened);
    this.find=locator(this.frame);
    const {whole,buildings,anchors,riding}=wholeObjects(meshes,source.objects);
    this.buildings=buildings;
    this.riding=riding;
    this.objects=Object.values(source.objects).flatMap(({kinds,at,faces})=>kinds.map((kind,i)=>({kind,at:at[i],faces:faces[i]})));
    this.anchors=anchors;
    this.standing=standing(meshes,source.objects);
    this.structures=this.opened.road.sections.flatMap(({s,length},i):Stretch[]=>{ const {structure}=layout.nodes[i]; return structure ? [[s,s+length,structure]] : []; });
    this.asphalt=kn5.materials.findIndex(m=>/^(studio_\d+_)?asphalt$/.test(m.name));
    this.ground=meshes.findIndex(m=>LAND.test(m.source.name));
    const rides=(name:string,row:number,distance:number)=>!this.lays || RIDES.test(name) ||
      (STRUCTURE.test(name) || FLAT.test(name)) && this.onStructure(row) && distance<=this.half+4;
    this.meshes=meshes.map((m,i)=>({...m,bound:bind(m,this.find,whole.get(i),rides,this.lays)}));
    this.gates=this.regated(this.opened);
    this.lines=readLines(this.meshes.map(({source:{name,material},vertices,indices})=>({name,material,vertices,indices})),this.frame,this.find);
  }

  /** Whether edited road is laid into the land anew. */
  private get lays() { return this.asphalt>=0 && this.ground>=0; }

  private onStructure(row:number) { const s=row*this.frame.step; return this.structures.some(([from,to])=>s>=from && s<=to); }

  /** Guard rails of the build where the drawing says whether there is a barrier, by mesh number. */
  private rails(surface:Ribbon,from:ReturnType<typeof origins>) {
    const out=new Map<number,Set<number>>(), {step,count,rows}=this.frame, flags=new Uint8Array(count);
    for (const {rows:own,edges} of surface.parts) for (const [side,edge] of [[1,edges?.left],[2,edges?.right]] as const) {
      if (edge?.barrier===undefined) continue;
      const a=from(own[0].s+.01), b=from(own.at(-1)!.s-.01);
      if (!a.own || !b.own || a.turn!==b.turn) continue;
      for (let i=Math.ceil(Math.min(a.s,b.s)/step);i<=Math.max(a.s,b.s)/step;i++) flags[i]|=a.turn>0 ? side : 3-side;
    }
    if (flags.some(Boolean)) this.meshes.forEach(({source,bound,indices},mesh)=>{
      if (!bound || !RAIL.test(source.name)) return;
      const at=new Map([...bound.ids].map((id,k)=>[id,k])), all=this.full.get(this.meshes[mesh]) ?? indices;
      for (let k=0;k<all.length;k+=3) {
        const p=at.get(all[k]);
        if (p===undefined || bound.place[p*4+2]<0) continue;
        const r=Math.round(bound.place[p*4+2]), c=Math.min(count-1,r)*ROW, across=(bound.base[p*6]-rows[c])*rows[c+3]+(bound.base[p*6+2]-rows[c+2])*rows[c+4];
        if (!(flags[r] & (across<0 ? 1 : 2)) || Math.abs(across)>rows[c+5]+RAIL_M) continue;
        if (!out.has(mesh)) out.set(mesh,new Set());
        out.get(mesh)!.add(k/3);
      }
    });
    return out;
  }

  /** The asphalt of an edited road looks like the ground where it lay before. On the track's own bridges and in tunnels none is painted. */
  private look(course:Course):Look {
    const from=origins(this.frame,course), {rows,step,count}=this.frame, pictures=groundPictures(this.kn5.materials.map(m=>m.name));
    return s=>{
      const {s:old,turn}=from(s), row=Math.min(count-1,Math.max(0,old/step)), k=Math.min(Math.floor(row),count-2)*ROW, t=row-k/ROW;
      const v=(c:number)=>rows[k+c]*(1-t)+rows[k+ROW+c]*t, x=v(0), z=v(2), half=v(5), material=pictures.get(tileAt(x,z));
      if (material===undefined || this.onStructure(row)) return null;
      return {material,at:share=>({x:x+turn*v(3)*half*(2*share-1),y:z+turn*v(4)*half*(2*share-1)})};
    };
  }

  /** The ground near the road as it was installed, without what removed road takes out, and the land that closed over that. */
  private parts():Part[] {
    return [...this.meshes.map((mesh,i):Part=>{
      const {source:{name,material},bound}=mesh, all=this.full.get(mesh) ?? mesh.indices, gone=this.hidden.get(i);
      if (!bound || !LAND.test(name)) return {name,material,vertices:new Float32Array(),indices:new Uint16Array()};
      let own=this.own.get(mesh);
      if (!own) this.own.set(mesh,own=mesh.vertices.slice());
      const indices=gone ? all.slice() : all;
      for (const face of gone ?? []) indices.fill(0,face*3,face*3+3);
      return {name,material,vertices:own,indices};
    }),...this.land];
  }

  private static course(plan:Layout):Course { const road=trace(plan); return {plan,road,elevation:profile(plan,road)}; }

  static async open(source:TrackSource) {
    const {files,name}=source, main=files.get(name+".kn5"), route=files.get("data/map2lap_route.txt");
    if (!main) throw new Error("This track has no KN5 file.");
    if (!route) throw new Error("This track has no saved route. Track Studio can open Map2Lap routes and circuits.");
    const kn5=await readKn5(main), {body,bodyAt}=kn5, bytes=new Uint8Array(body);
    const meshes=kn5.meshes.map(source=>({source,cuts:0,shown:bytes[source.radiusAt-bodyAt+4]===1,
      vertices:new Float32Array(body.slice(source.at-bodyAt,source.at-bodyAt+source.vertices*STRIDE)),
      indices:new Uint16Array(body.slice(source.indexAt-bodyAt,source.indexAt-bodyAt+source.indices*2))}));
    const saved=await readText(route), mapped=routeOf(saved), info=JSON.parse(await readText(files.get("data/map2lap.json")) || "{}");
    // A route can end where it begins. Studio tells it from a circuit.
    const closed=mapped.length>3 && distance(mapped[0],mapped.at(-1)!)<1 && !(info.studio && info.kind==="route");
    const roads=await mappedRoads(files), width=widthOf(roads,mapped);
    const line=roundLine(mapped,closed);
    if (line.length<2) throw new Error("The saved route of this track is empty.");
    const start=kn5.points.find(p=>p.name==="AC_START_0")?.matrix[13] ?? 0;
    const unbound=meshes.map(m=>({...m,bound:null})), heights=calmHeights(roadHeights(unbound,line,start),distances(line),closed) ?? line.map(()=>start);
    const road=buildMark(main.size,saved), band=bandLayout(String(info.title ?? name).slice(0,120),line,heights,closed,width,ownSections(unbound,roads,line,heights[0],closed));
    const row=frameOf(ImportedTrack.course(band)), drawn=withStructures(band,structuresAlong(roads,row.rows,ROW,row.step,locator(row)));
    return new ImportedTrack(source,main,kn5,validate({...drawn,land:{track:name,road}}),road,roads,meshes,await looseOn(files));
  }

  /** Whether this is the land under a drawing. */
  owns({land}:Pick<Layout,"land">) { return land?.track===this.source.name && land.road===this.road; }

  /** Where something placed on its own (a window, a parked car) reads its shift: at its building's anchor, else at its own place. */
  anchorOf(x:number,z:number):[number,number] {
    const on=this.buildings.find(({box:[x0,x1,z0,z1]})=>x>=x0-.5 && x<=x1+.5 && z>=z0-.5 && z<=z1+.5);
    return on?.anchor ?? [x,z];
  }

  /** How far the last follow moves what belongs to the road at x, z, into out. False when it stays. */
  private ride(x:number,z:number,out:number[],{rows}=this.placement) {
    const hit=this.find(x,z);
    return !!hit && !!rows && shift(this.frame.rows,rows,hit[0],hit[1],x,z,this.half,out);
  }

  /** How far the last follow moves what stands at x, z and this height, into out: only in height with the land, unless it stands there for the road.
   * False when it stays. */
  at(x:number,h:number,z:number,out:number[],placement=this.placement) {
    if (!placement.rows) return false;
    if (!this.lays || this.riding.has(x+"/"+z)) return this.ride(x,z,out,placement);
    out[0]=out[2]=0;
    out[1]=placement.lift(x,z,h);
    return Math.abs(out[1])>1e-4;
  }

  /** Whether something that stands on its own had to make room for road. at: its place, or the anchor of the house it hangs on. */
  gone(x:number,z:number,at:readonly [number,number]=[x,z],{lost,taken}=this.placement) { return lost.has(at.join("/")) || at[0]===x && at[1]===z && taken(x,z); }

  /** A mesh as it was installed, as far as a removal needs it: empty where it lies away from the removed stretches. */
  private installed(mesh:ImportedMesh,stretches:[number,number][]):Part {
    const {source:{name,material},bound}=mesh, {step}=this.frame, beside=30/step;
    if (!bound || !stretches.some(([from,to])=>bound.rows[0]<=to/step+beside && bound.rows[1]>=from/step-beside)) {
      return {name,material,vertices:new Float32Array(),indices:new Uint16Array()};
    }
    const vertices=mesh.vertices.slice();
    bound.ids.forEach((id,k)=>vertices.set(bound.base.subarray(k*6,k*6+6),id*FLOATS));
    return {name,material,vertices,indices:this.full.get(mesh) ?? mesh.indices};
  }

  /** Leave out triangles and put back those that an earlier edit left out. Returns the meshes that changed. */
  private leaveOut(...lists:Map<number,Set<number>>[]) {
    const changed=new Set<ImportedMesh>();
    this.meshes.forEach((mesh,i)=>{
      const gone=lists.flatMap(l=>l.get(i) ?? []), full=this.full.get(mesh);
      if (!gone.length && !full) return;
      if (full) mesh.indices.set(full);
      else this.full.set(mesh,mesh.indices.slice());
      if (!gone.length) this.full.delete(mesh);
      for (const faces of gone) for (const face of faces) mesh.indices.fill(0,face*3,face*3+3);
      mesh.cuts++;
      changed.add(mesh);
    });
    return changed;
  }

  /** The height of the track's own land at places on the plan, each time on the level nearest to the place before. first: the height
   * to begin with. Null where there is no land. */
  heightsAt(places:readonly Vec[],first:number) {
    const near=new Raster<true>(8);
    for (const {x,y} of places) near.add(true,x,x,y,y);
    const land=groundOf(this.parts(),near);
    let last=first;
    return places.map(({x,y})=>{ const hit=land(x,y,last); if (hit) last=hit.y; return hit?.y ?? null; });
  }

  /** The land within a width of the edited road, for what a design places on it. The same object as long as nothing moved. */
  surroundings(width:number):Surroundings { return finish(this.surveying(width)); }

  /** The same in slices. */
  *surveying(width:number):Slices<Surroundings> {
    if (this.around?.width===width) return this.around.land;
    const land=yield* surveying(this.finished(),roadBoxes(this.guide),width,this.objects,this.besides,this.standalone());
    this.around={width,land};
    return land;
  }
  /** Its trees and parked cars where they stand now. */
  private standalone() {
    const out=[0,0,0];
    return this.loose.flatMap(({at:[x,y,z],r}):Loose[]=>this.gone(x,z) ? [] : [this.at(x,y,z,out) ? [x+out[0],z+out[2],r] : [x,z,r]]);
  }

  /** The land below the author's objects, wherever they stand. The same object as long as it did not move and holds all of them. */
  *flooring(rows:readonly ObjectRow[]):Slices<Floor> {
    const spots=floorSpots(rows,this.floored?.spots);
    if (this.floored?.spots!==spots) this.floored={spots,land:yield* flooring(this.finished(),spots)};
    return this.floored.land;
  }
  /** The land around the group brush, kept apart so that moving it never reads the land below all objects again. */
  *brushing(rows:readonly ObjectRow[]):Slices<Surroundings> {
    const spots=floorSpots(rows,this.brushed?.spots);
    if (this.brushed?.spots!==spots) this.brushed={spots,land:yield* brushing(this.finished(),spots,this.objects,this.besides,this.standalone())};
    return this.brushed.land;
  }

  /** All meshes of the edited track, those of the original first. */
  private finished() { return [...this.meshes,...this.covers].map(({source:{name,material},vertices,indices}):Part=>({name,material,vertices,indices})); }

  private get besides() { return this.others ??= besideRoads(this.roads,this.frame.rows,ROW,this.find); }

  /** The landform that the drawing lays over the land. */
  private hills({plan}:Course,surface:Ribbon) {
    const settings=terrainFor(plan);
    if ("enabled" in settings || settings.form==="flat" || !settings.relief) return undefined;
    this.fixed ??= builtBoxes(this.meshes.map((mesh,i)=>{
      const {source:{name,material},indices}=mesh, own=this.installedVertices(i);
      return {name,material,vertices:own,indices:this.full.get(mesh) ?? indices};
    }),this.objects,this.besides);
    return hillsOf(settings,roadBoxes(surface),this.fixed);
  }

  /** The corners of a mesh as they were installed. */
  private installedVertices(i:number) {
    const {vertices,bound}=this.meshes[i], v=vertices.slice();
    bound?.ids.forEach((id,k)=>v.set(bound.base.subarray(k*6,k*6+6),id*FLOATS));
    return v;
  }

  private regated(course:Course,surface=ribbon(course.plan,course.road,course.elevation),design?:Works["side"]["course"]) {
    return regate({names:this.meshes.map(m=>m.source.name),corners:i=>this.installedVertices(i),points:this.kn5.points,opened:this.opened,frame:this.frame,find:this.find},course,surface,design);
  }

  /** Bring the geometry to the edited road. Returns the meshes that changed, or null when the plan is another drawing. */
  follow(course:Course):Set<ImportedMesh>|null { return finish(this.following(course)); }

  /** The same in slices. Another edit may begin before this one is through: then it stops, and the other one brings everything to its road. */
  *following(course:Course):Slices<Set<ImportedMesh>|null> {
    const turn=++this.turn, changed=this.unseen, stale=()=>turn!==this.turn;
    if (!this.owns(course.plan)) { this.placement={...this.placement,rows:null}; this.built=null; return null; }
    const {frame}=this, surface=ribbon(course.plan,course.road,course.elevation), {fastDesign,looks}=course.plan;
    if (this.built && sameRoad(this.built,{course,surface},frame)) return new Set();
    yield;
    if (stale()) return null;
    this.built=null;
    const rows=moved(frame,course);
    const was=comparison(frame,this.opened,course), line=timingOf({points:this.kn5.points,frame,find:this.find},course);
    const guide:RoadGuide={...surface,...line && {line},looks}, works=worksOf(guide,was,this.structures,this.lays && !generatedTerrain(fastDesign) ? fastDesign : undefined);
    yield;
    if (stale()) return null;
    const {side:{verges,course:design},bare,kept,piece}=works, from=origins(frame,course), gates=this.gates=this.regated(course,surface,design);
    yield;
    if (stale()) return null;
    this.guide=guide;
    if (verges) this.strips(course,rows,works);
    if (this.lays) yield* this.clear(missing(frame,course),works.gone,strayed(frame,rows));
    const beside=(old:Row)=>{ const at=was(old); return at && !this.onStructure(at.s/frame.step) ? at : null; };
    if (stale()) return null;
    const bed=this.lays ? yield* layingRoad(this.parts(),works,beside,this.besides,{paint:surface.paint,hills:this.hills(course,surface)}) : UNTOUCHED, stays=(a:Row)=>kept[piece.get(a)!];
    if (stale()) return null;
    this.rise=bed.rise;
    // Beside a strip, on a bridge and in a tunnel there is no land of the track to lie on.
    const level=(x:number,z:number,h:number,a:Row)=>{ const i=piece.get(a)!; return bare[i] && !kept[i] || verges?.rows[2*i].outer || verges?.rows[2*i+1].outer ? null : bed.level(x,z,h); };
    const lines=this.lays ? yield* relayingLines(this.lines,surface,frame,from,stays,level,i=>gates.moves.has(i) || gates.gone.has(i)) : {hidden:new Map<number,Set<number>>(),covers:[]};
    if (stale()) return null;
    // Where the old road lay nothing stood in the way.
    const taken:Bed["taken"]=(x,z)=>{ if (!bed.taken(x,z)) return false; const hit=this.find(x,z); return !hit || hit[1]>frame.rows[Math.min(frame.count-1,Math.round(hit[0]))*ROW+5]; };
    const cleared=clearing(this.standing,taken,bed.near);
    this.placement={rows,lift:bed.carry,taken,lost:cleared.lost};
    const shells=[...roadShells(works,bed,this.besides),...paintShells(bed.painted,design?.world)];
    if (shells.length || this.shells.length) this.shells=shells;
    for (const mesh of this.leaveOut(this.hidden,bed.hidden,lines.hidden,this.rails(surface,from),cleared.hidden,new Map([...gates.gone].map(i=>[i,new Set(Array.from({length:this.meshes[i].indices.length/3},(_,k)=>k))])))) changed.add(mesh);
    yield;
    this.cover(bed,this.lays ? [...pave(surface,this.asphalt,this.ground,stays,this.look(course)),...lines.covers] : []);
    const out=[0,0,0], shifted=rowsBetween(frame.rows,rows);
    for (const [number,mesh] of this.meshes.entries()) {
      const {bound,vertices:v}=mesh, gate=gates.moves.get(number);
      if (!bound) continue;
      const {ids,place,base,rides}=bound;
      for (const run of bound.runs) {
        const moves=!!gate || bed.moves(...run.box) || shifted(...run.rows);
        // Most of a track lies far from an edit. What stood still before and does so now needs no look at its corners.
        if (!moves && !run.away) continue;
        yield;
        if (stale()) return null;
        // Until the last of them is in place some may still lie elsewhere.
        run.away=true;
        for (let k=run.from;k<run.to;k++) {
          const p=k*4, b=k*6, i=ids[k]*FLOATS, px=place[p], pz=place[p+1];
          out[0]=out[1]=out[2]=0;
          if (gate) {
            gate.to(base[b],base[b+1],base[b+2],out);
            for (let c=0;c<3;c++) out[c]-=base[b+c];
          } else if (!rides[k]) out[1]=(px===base[b] && pz===base[b+2] ? bed.rise : bed.carry)(px,pz,base[b+1]);
          else if (!shift(frame.rows,rows,place[p+2],place[p+3],px,pz,this.half,out)) out[0]=out[1]=out[2]=0;
          const x=Math.fround(base[b]+out[0]), y=Math.fround(base[b+1]+out[1]), z=Math.fround(base[b+2]+out[2]);
          if (v[i]!==x || v[i+1]!==y || v[i+2]!==z) { v[i]=x; v[i+1]=y; v[i+2]=z; changed.add(mesh); }
        }
        run.away=moves;
      }
    }
    this.unseen=new Set();
    this.around=this.floored=this.brushed=undefined;
    this.built={course,surface};
    return changed;
  }

  /** Enter the strips beside the edited road into the rows that carry what stands along it. */
  private strips(course:Course,rows:Float64Array,{side:{driving:{guide},verges}}:Works) {
    if (!verges!.rows.some(r=>r.outer>0)) return;
    layStrips(this.frame,course,rows,s=>{
      let low=0, high=guide.length-1;
      while (high>low+1) { const mid=(low+high)>>1; if (guide[mid].s<=s) low=mid; else high=mid; }
      const t=Math.min(1,Math.max(0,(s-guide[low].s)/(guide[high].s-guide[low].s || 1))), wide=(side:number)=>verges!.rows[2*low+side].outer*(1-t)+verges!.rows[2*high+side].outer*t;
      return [wide(0),wide(1)];
    });
  }

  /** Take the old road out of the build where it is gone, where something else is built in its place, or where it lies elsewhere now. */
  private *clear(lost:[number,number][],built:[number,number][],away:[number,number][]):Slices<void> {
    const gone=[...lost,...built], key=[lost,built,away].map(all=>all.map(ends=>ends.map(s=>s.toFixed(1)).join("-")).join()).join("/");
    if (key===this.removed) return;
    const turn=this.turn;
    this.removed="";
    const all=[...gone,...away].sort((a,b)=>a[0]-b[0]).reduce<[number,number][]>((all,[from,to])=>{
      const last=all.at(-1);
      if (last && from<=last[1]+.01) last[1]=Math.max(last[1],to);
      else all.push([from,to]);
      return all;
    },[]);
    const remove=(stretches:[number,number][])=>removingRoad({frame:this.frame,parts:stretches.length ? this.meshes.map(m=>this.installed(m,stretches)) : [],
      materials:this.kn5.materials.map(m=>m.name),roads:this.roads,objects:this.objects,opened:built,find:this.find},stretches);
    const {hidden,covers}=yield* remove(all), ground=(i:number)=>LAND.test(this.meshes[i].source.name);
    // Signs and pavements of a road that only moved are still needed, and lines are laid anew in any case.
    const rest=away.length ? (yield* remove(gone)).hidden : hidden;
    if (turn!==this.turn) return;
    this.removed=key;
    this.hidden=new Map([...[...hidden].filter(([i])=>ground(i)),...[...rest].filter(([i])=>!ground(i) && !FLAT.test(this.meshes[i].source.name))]);
    this.land=covers;
  }

  /** Everything new: the land over removed road, the land beside the laid road, and its asphalt with the lines on it. */
  private cover({hidden,pieces,rise}:Bed,asphalt:Cover[]) {
    const n=this.meshes.length, likes:typeof this.likes=[];
    const closed=this.land.map(({indices,vertices,...cover},i)=>{
      const kept=indices.slice(), v=vertices.slice();
      for (const face of hidden.get(n+i) ?? []) kept.fill(0,face*3,face*3+3);
      for (let k=0;k<v.length;k+=FLOATS) v[k+1]+=rise(v[k],v[k+2],v[k+1]);
      return {...cover,vertices:v,indices:kept};
    });
    const mesh=({name,material,like,vertices,indices}:Cover,land:boolean):ImportedMesh=>{
      const from=like<n ? like : this.land[like-n].like;
      likes.push({mesh:from,land});
      return {source:{...this.meshes[from].source,name,material,vertices:vertices.length/FLOATS,indices:indices.length},vertices,indices,shown:true,cuts:0,bound:null};
    };
    const covers=[...[...closed,...pieces].map(c=>mesh(c,true)),...asphalt.map(c=>mesh(c,false))];
    if (covers.length || this.covers.length) this.covers=covers;
    this.likes=likes;
  }

  /** Turn the normal at an offset of v with the slope that a shift gives the ground at x, z. Pure otherwise. */
  private static tilt(v:Float32Array,at:number,n:ArrayLike<number>,x:number,z:number,y:number,height:Bed["rise"]) {
    // The next places lie on the slope that the ground had there.
    const h=height(x,z,y), step=.5/(n[1] || 1), nx=n[0]-n[1]*(height(x+.5,z,y-n[0]*step)-h)*2, nz=n[2]-n[1]*(height(x,z+.5,y-n[2]*step)-h)*2, d=Math.hypot(nx,n[1],nz) || 1;
    v[at]=nx/d; v[at+1]=n[1]/d; v[at+2]=nz/d;
  }

  /** The changed mesh's bytes with normals that follow the new slope of the ground. */
  private written({vertices,bound}:ImportedMesh,yaw?:number) {
    const v=vertices.slice(), {ids,base,place,rides}=bound!, out=[0,0,0];
    const riding=(x:number,z:number)=>this.ride(x,z,out) ? out[1] : 0;
    for (let k=0;k<ids.length;k++) {
      const x=base[k*6], z=base[k*6+2];
      if (yaw!==undefined) {
        const cos=Math.cos(yaw), sin=Math.sin(yaw), nx=base[k*6+3], nz=base[k*6+5], at=ids[k]*FLOATS+3;
        v[at]=nx*cos-nz*sin; v[at+2]=nx*sin+nz*cos;
        continue;
      }
      if (Math.abs(x-place[k*4])>1e-3 || Math.abs(z-place[k*4+1])>1e-3) continue;    // a rigid object keeps its own
      ImportedTrack.tilt(v,ids[k]*FLOATS+3,base.subarray(k*6+3,k*6+6),x,z,base[k*6+1],rides[k] ? riding : this.rise);
    }
    return v;
  }

  /** The new meshes as the export writes them. Their other settings are those of the ground they take the place of. */
  private added(packed:Kn5Track["meshes"]) {
    return this.covers.flatMap(({source:{name,material},vertices,indices:all},i)=>{
      const indices=filled(all), {mesh,land}=this.likes[i];
      if (indices[0]===indices[1]) return [];
      const v=vertices.slice(), box=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
      for (let k=0;k<v.length;k+=FLOATS) {
        if (land) ImportedTrack.tilt(v,k+3,v.slice(k+3,k+6),v[k],v[k+2],v[k+1],this.rise);
        for (let c=0;c<3;c++) { box[c]=Math.min(box[c],v[k+c]); box[c+3]=Math.max(box[c+3],v[k+c]); }
      }
      const sphere=[0,1,2].map(c=>(box[c]+box[c+3])/2);
      return [{...packed[mesh],name,material,vertices:v,indices,sphere:[...sphere,Math.hypot(...sphere.map((m,c)=>box[c+3]-m))]}];
    });
  }

  /** Capture all mutable preview data before the first wait for pictures or file reads. */
  private snapshot(course:Course & {plan:Layout}) {
    this.follow(course);
    const {placement,shells,signals}=this;
    const carry:Carry=([x,y,z],at=[x,z])=>{
      if (this.gone(x,z,at,placement)) return "gone";
      const out=[0,0,0];
      return this.at(at[0],y,at[1],out,placement) ? [x+out[0],y+out[1],z+out[2]] : null;
    };
    return {track:this.converted(),shells,signals,dressing:this.dressing(course.plan),placement,carry};
  }

  /** The track as the parts that every Studio track is written from. Whatever did not move is the original's own. */
  converted():Kn5Track {
    const track=convertKn5(this.kn5,this.kn5File);
    const out=[0,0,0];
    track.points=this.gates.marks(track.points.map(({name,matrix})=>({name,matrix:this.ride(matrix[12],matrix[14],out)
      ? [...matrix.slice(0,12),matrix[12]+out[0],matrix[13]+out[1],matrix[14]+out[2],1] : matrix})));
    const added=this.added(track.meshes), listed=new Set(this.objects.flatMap(o=>o.faces.map(f=>f[0])));
    track.meshes.forEach((packed,i)=>{
      const mesh=this.meshes[i], {bound,vertices:v,indices}=mesh;
      // The list of objects counts triangles. A mesh in it keeps an empty one in place of each that is gone.
      if (this.full.has(mesh)) packed.indices=listed.has(i) ? indices.slice() : filled(indices);
      if (!bound) return;
      let most=0;
      for (let k=0;k<bound.ids.length;k++) {
        const i=bound.ids[k]*FLOATS;
        most=Math.max(most,Math.hypot(v[i]-bound.base[k*6],v[i+1]-bound.base[k*6+1],v[i+2]-bound.base[k*6+2]));
      }
      if (!most) return;
      packed.vertices=this.written(mesh,this.gates.moves.get(i)?.yaw);
      packed.sphere=[...packed.sphere.slice(0,3),packed.sphere[3]+most];
    });
    track.meshes.push(...added);
    return track;
  }

  /** The driven line. After an edit it also passes through the middle of every starting slot, where the AI line looks for them.
   * Where all of the old road is still there, it is the saved line with that road's shift. Otherwise it is the middle of the drawn one. */
  private async route(points:Kn5Track["points"],course:Course,surface:Ribbon,placement:Placement) {
    const text=await readText(this.source.files.get("data/map2lap_route.txt")), saved=routeOf(text), out=[0,0,0], {start,finish}=ends(this.frame,course);
    const old=start && finish && !missing(this.frame,course).length && origins(this.frame,course);
    const same=old && course.road.sections.every(({s,length})=>old(s+length/2).own);
    // A saved segment can be longer than a bend that was drawn into it. s: numbers the saved points, with fractions between them.
    const between=(same ? saved : []).flatMap((a,i)=>{
      const b=saved[i+1] ?? a, n=Math.max(1,Math.ceil(distance(a,b)/ROUTE_M));
      return Array.from({length:n},(_,k)=>{ const t=k/n, x=a.x+t*(b.x-a.x), y=a.y+t*(b.y-a.y), moves=this.ride(x,y,out,placement); return {s:i+t,moves,at:moves ? {x:x+out[0],y:y+out[2]} : {x,y}}; });
    });
    if (same && !between.some(p=>p.moves)) return {text,line:saved};
    const line=same ? saved : middleOf(surface), path=same ? between.filter(({s},i)=>Number.isInteger(s) || between.slice(i-1,i+2).some(p=>p.moves)) : line.map((at,i)=>({s:i,at}));
    // The slots of the saved line were on it to the centimetre. Those on a drawn line can stand a little beside its rows in a bend.
    const guide=same ? saved : line, near=same ? ON_ROUTE_M : .5, own=new Map(this.kn5.points.map(p=>[p.name,p.matrix]));
    for (const {name,matrix} of points) {
      if (!name.startsWith("M2_GRID_")) continue;
      const from=same ? own.get(name)! : matrix, x=from[12], y=from[14];
      for (let i=1;i<guide.length;i++) {
        const a=guide[i-1], b=guide[i], d=(b.x-a.x)**2+(b.y-a.y)**2, t=d ? ((x-a.x)*(b.x-a.x)+(y-a.y)*(b.y-a.y))/d : -1;
        if (t<=0 || t>=1 || Math.hypot(a.x+t*(b.x-a.x)-x,a.y+t*(b.y-a.y)-y)>near) continue;
        path.push({s:i-1+t,at:{x:matrix[12],y:matrix[14]}});
        break;
      }
    }
    const through=path.sort((a,b)=>a.s-b.s).map(p=>p.at);
    return {text:routeText(through,text.slice(0,text.indexOf("\n"))),line:through};
  }

  /** How a list of placed things follows the edited land, or null for any other file. */
  private mover(path:string,carry:Carry):((text:string)=>string)|null {
    const anchorOf=(x:number,z:number)=>this.anchorOf(x,z);
    return TREES.test(path) ? text=>carryTrees(text,carry) : SCRIPTS.test(path) ? text=>carryRows(text,carry,anchorOf)
      : path==="data/map2lap_objects.json" ? text=>carryObjects(text,carry,this.anchors)
      : path==="data/map2lap_models/compiled.json" ? text=>carryModels(text,carry,anchorOf) : null;
  }

  /** What the design of the drawing and the author's objects need to know about the land, after follow. Null without both. */
  private dressing(plan:Layout):Dressing|null {
    const design=generatedTerrain(plan.fastDesign) ? undefined : plan.fastDesign, {width}=terrainFor(plan), {parts,length,paint,line,looks}=this.guide;
    return (design || plan.objects) && this.lays ? {design,objects:plan.objects,cleared:plan.cleared,noStand:plan.looks?.noStand,guide:{parts,length,paint,line,looks},width,opened:this.surroundings(width),
      floor:plan.objects && finish(this.flooring(plan.objects.rows))} : null;
  }

  private get signals() { return this.meshes.some(m=>SIGNAL.test(m.source.name)); }

  /** The edited track for Blender: its meshes with everything that is placed on them, what Studio built, and what its design needs. */
  async blender(course:Course & {plan:Layout},trees:TreeSource) {
    const {track,shells,dressing,signals,carry}=this.snapshot(course);
    const {files}=this.source, text=new Map<string,string>();
    for (const [path,file] of files) if (path==="extension/trees/trees.txt" || SCRIPTS.test(path)) text.set(path,this.mover(path,carry)!(await readText(file)));
    return {...await blenderParts(track,files,text,trees),shells,dressing,signals};
  }

  /** The same files as of a track drawn in Studio, with everything of the original that Studio does not draw.
   * surface: the road of the edited drawing. pictures: gets those of Studio's own materials. dress: gets what the design adds.
   * The installed folder is only read. */
  async export(plan:Layout,surface:Ribbon,elevation:Course["elevation"],progress:(share:number)=>void,pictures:(paints:Paint[])=>Promise<Textures>,
    dress:(dressing:Dressing,title:string)=>Promise<Dress|null>=()=>Promise.resolve(null)) {
    const {name:source,files,handedOn}=this.source, name=acFolder(plan.name);
    const project=projectFile({...plan,source}), course={plan,road:surface.road,elevation};
    const {track,shells:built,signals,dressing,placement,carry}=this.snapshot(course);
    if (dressing && !files.has(LIST) && (await readText(files.get(CONFIG))).includes("[TREES]")) dressing.otherTrees=true;
    const added=dressing && await dress(dressing,plan.name);
    const paints=paintsOf(built), own=paints.length ? await pictures(paints) : new Map();
    // Two sets of start lights would switch each other. Those of the track stay.
    const shells=[...built,...(added?.shells ?? []).filter(s=>!signals || !SIGNAL.test(s.name))];
    const kn5=addShells(track,shells,new Map([...own,...added?.pictures ?? []]),added?.walls), route=await this.route(kn5.points,course,surface,placement), rows=surface.parts.flatMap(({rows},i)=>i ? rows.slice(1) : rows);
    const drawn=new Set([source+".kn5","data/map2lap.json","data/studio.m2l.json","data/map2lap_route.txt","data/map.ini","map.png",
      "ui/outline.png","ui/preview.png","ui/ui_track.json"]);
    const extra=added ? await joinDesign(files,added,signals,this.mover(LIST,carry)!) : [];
    for (const [path] of extra) drawn.add(path);
    const rest=[...files].filter(([path])=>handedOn.has(path) && !drawn.has(path));
    const total=kn5Size(kn5)+rest.reduce((n,[,file])=>n+file.size,0);
    let done=0;
    const zip=archive(name,bytes=>progress(Math.min(1,(done+=bytes)/total)));
    await zip.kn5(name+".kn5",kn5);
    for (const [path,file] of rest) {
      const change=this.mover(path,carry);
      if (change) zip.add(path,change(await readText(file)));
      else await zip.stream(path,[file]);
    }
    for (const [path,data] of extra) zip.add(path,data);
    const info=JSON.parse(await readText(files.get("data/map2lap.json")) || "{}"), ui=JSON.parse(await readText(files.get("ui/ui_track.json")) || "{}");
    const title=plan.name.trim() || "Untitled track", length=Math.round(surface.length), closed=isLap(plan);
    const middle=(gate:string)=>{
      const ends=["L","R"].map(side=>kn5.points.find(p=>p.name===gate+"_"+side)?.matrix);
      return ends[0] && ends[1] && {x:(ends[0][12]+ends[1][12])/2,y:(ends[0][14]+ends[1][14])/2};
    };
    const slots=kn5.points.filter(p=>p.name.startsWith("AC_START_")).length;
    zip.add("data/studio.m2l.json",project);
    zip.add("data/map2lap.json",JSON.stringify({studio:true,title,version:info.version,track_version:info.track_version,
      built:Date.now()/1000,kind:closed ? "circuit" : "route",length_m:length,width:plan.width,
      points:[],line:null,area:null,area_m:null,tiles:1}));
    // The description names where the map data comes from, so it stays.
    zip.add("ui/ui_track.json",JSON.stringify({...ui,name:title,author:"Map2Lap",run:closed ? "free" : "point-to-point",
      length:String(length),width:String(plan.width),pitboxes:String(slots)}));
    const map=await acMap(rows,middle(closed ? "AC_TIME_0" : "AC_AB_START") ?? rows[0],closed ? undefined : middle("AC_AB_FINISH") ?? rows.at(-1));
    zip.add("data/map.ini",map.ini);
    zip.add("data/map2lap_route.txt",route.text);
    zip.add("map.png",map.map);
    zip.add("ui/preview.png",map.preview);
    zip.add("ui/outline.png",map.outline);
    return {file:await zip.finish(),name:name+".zip"};
  }
}
