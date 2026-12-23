import type {ObjectList} from "../../editor/scene/inspect";
import type {BandRow} from "../band";
import {distance, unit, minus, type Vec} from "../curves";
import {trace, type Layout} from "../layout";
import {validate} from "../project";
import {profile} from "../profile";
import type {Ribbon} from "../road";
import {acMap, routeText} from "../export/acMap";
import {acFolder, archive} from "../export/archive";
import {kn5Size, type Kn5Track} from "../export/kn5Pack";
import {convertKn5} from "./convert";
import {changedRows, frameOf, locator, missing, moved, shift, type Course, type Frame} from "./deform";
import {readText, type TrackFile, type TrackSource} from "./files";
import {calmHeights, distances, roundLine} from "./line";
import {readKn5, STRIDE, type Kn5, type Kn5Mesh} from "./kn5Read";
import {partsOf} from "./parts";
import {removeRoad, type Part, type Placed} from "./removal";
import {mappedRoads, widthOf, type MappedRoad} from "./roads";
import {carryModels, carryObjects, carryRows, carryTrees, type Carry} from "./places";

const FLOATS=STRIDE/4;
/** These lie on the terrain and bend with it. Everything else is an object: it moves whole, so a house stays a house. */
const GROUND=/^(\d*(ROAD|GRASS|GRAVEL|KERB|SAND|PIT)|nocol_(road|walk|water|foam|far|grid|deck|wire))/;
/** An object longer than this (retaining wall, fence, power line) follows the road instead of staying straight. */
const RIGID_M=30;
/** Buildings stay straight at any length. */
const BUILDING=/^(house|gas station)$/;
/** A starting slot this close to the driven line stands on it (GRID_XZ_TOL of track/fastlane.py). */
const ON_ROUTE_M=.02;

/** The vertices of one mesh that can move. place: per vertex x, z, road row and distance its shift is read at. rows: the first and last of these rows. */
interface Bound {ids:Uint32Array; place:Float32Array; base:Float32Array; rows:[number,number]}
/** cuts: how often triangles were taken out of it or put back. Those taken out are empty in indices, so that all others keep their numbers. */
export interface ImportedMesh {source:Kn5Mesh; vertices:Float32Array; indices:Uint16Array; bound:Bound|null; shown:boolean; cuts:number}
/** Triangles from..end of a mesh belong to an object that moves whole, by the shift at its anchor x, z. */
interface Piece {from:number; end:number; anchor:[number,number]}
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
    so walls, roof and door in different meshes stay together. anchors: by tile, that place per object, null for one that bends. Pure. */
export function wholeObjects(meshes:Omit<ImportedMesh,"bound">[],lists:Record<string,ObjectList>) {
  const whole=new Map<number,Piece[]>(), buildings:Building[]=[], anchors:Record<string,([number,number]|null)[]>={};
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
      if (building && top===k) buildings.push({box:boxes[k],anchor});
      for (const [mesh,from,count] of parts) {
        if (!whole.has(mesh)) whole.set(mesh,[]);
        whole.get(mesh)!.push({from,end:from+count,anchor});
      }
    });
  }
  return {whole,buildings,anchors};
}

const to=(digits:number)=>(v:number)=>Number(v.toFixed(digits)), millimetres=to(3);
/** The road as a single band. A route has a point at either end and a lap one. Every row keeps its distance along the track. Pure. */
export function bandLayout(name:string,line:Vec[],heights:number[],closed:boolean,width:number,first:number):Layout {
  const places=line.map(({x,y})=>({x:millimetres(x),y:millimetres(y)})), n=places.length;
  let s=0;
  const rows=places.map(({x,y},i):BandRow=>[x,y,millimetres(heights[i]),to(5)(s+=i ? distance(places[i-1],places[i]) : 0)]);
  const seam=closed ? unit(minus(places[1],places[n-2])) : null;
  const start={...places[0],id:first,curve:{kind:"band" as const,rows,...seam && {ends:[seam,seam] as [Vec,Vec]}}};
  return {version:1,name,closed,width,nextId:first+(closed ? 1 : 2),levels:[],
    nodes:closed ? [start] : [start,{...places[n-1],id:first+1,curve:{kind:"auto"}}]};
}

function bind({source,vertices:v,indices}:Omit<ImportedMesh,"bound">,find:ReturnType<typeof locator>,whole:Piece[]=[]):Bound|null {
  const ids:number[]=[], place:number[]=[], n=v.length/FLOATS;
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
  for (const {from,end,anchor} of whole) for (let k=from*3;k<end*3;k++) anchors.set(indices[k],anchor);
  for (let i=0;i<n;i++) {
    const [x,z]=anchors.get(i) ?? (part && centre!.get(part[i])) ?? [v[i*FLOATS],v[i*FLOATS+2]], hit=find(x,z);
    if (hit) { ids.push(i); place.push(x,z,...hit); }
  }
  if (!ids.length) return null;
  const base=new Float32Array(ids.length*6);
  ids.forEach((i,k)=>base.set(v.subarray(i*FLOATS,i*FLOATS+6),k*6));
  let low=Infinity, high=-Infinity;
  for (let k=2;k<place.length;k+=4) { low=Math.min(low,place[k]); high=Math.max(high,place[k]); }
  return {ids:Uint32Array.from(ids),place:Float32Array.from(place),base,rows:[low,high]};
}

/** Tells the road of one build from that of another by its files: the size of the KN5 and a checksum (FNV-1a) of the saved route. Pure. */
function buildMark(size:number,route:string) {
  let sum=0x811c9dc5;
  for (let i=0;i<route.length;i++) sum=Math.imul(sum^route.charCodeAt(i),0x01000193);
  return size+"/"+(sum>>>0).toString(16);
}

/** Point numbers that one opening can hand out. */
const NUMBERS=1_000_000;
/** Whether any point of a drawing comes from the opening that began at this number, cuts made since included. Pure. */
export const ownsPoint=(first:number,plan:Pick<Layout,"nodes">)=>plan.nodes.some(p=>p.id>=first && p.id<first+NUMBERS);

/** A finished track from its installed files: the road as an editable layout, its geometry bound to that road. The installed files are only read. */
export class ImportedTrack {
  readonly meshes:ImportedMesh[];
  /** The land that closes over removed road. Another list whenever the removed stretches change. */
  covers:readonly ImportedMesh[]=[];
  /** The stretches that covers stands for, and the full triangles of the meshes that lost some to them. */
  private removed="";
  private readonly full=new Map<ImportedMesh,Uint16Array>();
  private readonly objects:Placed[];
  readonly layout:Layout;
  private frame:Frame;
  private find:ReturnType<typeof locator>;
  private rows:Float64Array|null=null;
  /** The road that the vertices lie at now, also while another drawing is open. */
  private shown:Float64Array;
  private readonly buildings:Building[];
  private readonly anchors:Record<string,([number,number]|null)[]>;
  private half:number;

  private constructor(readonly source:TrackSource,private readonly kn5File:TrackFile,private readonly kn5:Kn5,layout:Layout,readonly road:string,private readonly roads:MappedRoad[],meshes:Omit<ImportedMesh,"bound">[]) {
    this.layout=layout;
    this.half=layout.width/2;
    this.frame=frameOf(ImportedTrack.course(layout));
    this.shown=this.frame.rows;
    this.find=locator(this.frame);
    const {whole,buildings,anchors}=wholeObjects(meshes,source.objects);
    this.buildings=buildings;
    this.objects=Object.values(source.objects).flatMap(({kinds,at,faces})=>kinds.map((kind,i)=>({kind,at:at[i],faces:faces[i]})));
    this.anchors=anchors;
    this.meshes=meshes.map((m,i)=>({...m,bound:bind(m,this.find,whole.get(i))}));
  }

  private static course(plan:Layout):Course { const road=trace(plan); return {plan,road,elevation:profile(plan,road)}; }

  /** first: the number of the road's first point. Fresh per opening, so undoing to an earlier drawing never binds this track to
      that drawing's points; the same one again finds the points of a draft kept over a reload. */
  static async open(source:TrackSource,first=1_000_000+Math.floor(Math.random()*1e12)) {
    const {files,name}=source, main=files.get(name+".kn5"), route=files.get("data/map2lap_route.txt");
    if (!main) throw new Error("This track has no KN5 file.");
    if (!route) throw new Error("This track has no saved route. Track Studio can open Map2Lap routes and circuits.");
    const kn5=await readKn5(main), {body,bodyAt}=kn5, bytes=new Uint8Array(body);
    const meshes=kn5.meshes.map(source=>({source,cuts:0,shown:bytes[source.radiusAt-bodyAt+4]===1,
      vertices:new Float32Array(body.slice(source.at-bodyAt,source.at-bodyAt+source.vertices*STRIDE)),
      indices:new Uint16Array(body.slice(source.indexAt-bodyAt,source.indexAt-bodyAt+source.indices*2))}));
    const saved=await readText(route), mapped=routeOf(saved), closed=mapped.length>3 && distance(mapped[0],mapped.at(-1)!)<1;
    const info=JSON.parse(await readText(files.get("data/map2lap.json")) || "{}"), roads=await mappedRoads(files), width=widthOf(roads,mapped);
    const line=roundLine(mapped,closed);
    if (line.length<2) throw new Error("The saved route of this track is empty.");
    const start=kn5.points.find(p=>p.name==="AC_START_0")?.matrix[13] ?? 0;
    const heights=calmHeights(roadHeights(meshes.map(m=>({...m,bound:null})),line,start),distances(line),closed) ?? line.map(()=>start);
    const layout=validate(bandLayout(String(info.title ?? name).slice(0,120),line,heights,closed,width,first));
    return new ImportedTrack(source,main,kn5,layout,buildMark(main.size,saved),roads,meshes);
  }

  owns(plan:Pick<Layout,"nodes">) { return ownsPoint(this.layout.nodes[0].id,plan); }

  /** Where something placed on its own (a window, a parked car) reads its shift: at its building's anchor, else at its own place. */
  anchorOf(x:number,z:number):[number,number] {
    const on=this.buildings.find(({box:[x0,x1,z0,z1]})=>x>=x0-.5 && x<=x1+.5 && z>=z0-.5 && z<=z1+.5);
    return on?.anchor ?? [x,z];
  }

  /** How far the last follow moves what stands at x, z, into out. False when it stays. */
  at(x:number,z:number,out:number[]) {
    const hit=this.find(x,z);
    return !!hit && !!this.rows && shift(this.frame.rows,this.rows,hit[0],hit[1],x,z,this.half,out);
  }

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

  /** Take the road out along these stretches and put back what an earlier edit took out elsewhere. Returns the meshes that changed. */
  private remove(stretches:[number,number][]) {
    const {hidden,covers}=removeRoad({frame:this.frame,parts:stretches.length ? this.meshes.map(m=>this.installed(m,stretches)) : [],
      materials:this.kn5.materials.map(m=>m.name),roads:this.roads,objects:this.objects,find:this.find},stretches);
    const changed=new Set<ImportedMesh>();
    this.meshes.forEach((mesh,i)=>{
      const gone=hidden.get(i), full=this.full.get(mesh);
      if (!gone && !full) return;
      if (full) mesh.indices.set(full);
      else this.full.set(mesh,mesh.indices.slice());
      if (!gone) this.full.delete(mesh);
      for (const face of gone ?? []) mesh.indices.fill(0,face*3,face*3+3);
      mesh.cuts++;
      changed.add(mesh);
    });
    this.covers=covers.map(({name,material,like,vertices,indices}):ImportedMesh=>{
      const mesh={source:{...this.meshes[like].source,name,material,vertices:vertices.length/FLOATS,indices:indices.length},vertices,indices,shown:true,cuts:0};
      return {...mesh,bound:bind(mesh,this.find)};
    });
    return changed;
  }

  /** Whether road of the track was deleted. Its gates and starting slots do not move to the new ends yet, so it cannot be exported. */
  shortened(course:Course) { return this.owns(course.plan) && missing(this.frame,course).length>0; }

  /** Bring the geometry to the edited road. Returns the meshes that changed, or null when the plan is another drawing. */
  follow(course:Course):Set<ImportedMesh>|null {
    this.rows=this.owns(course.plan) ? moved(this.frame,course) : null;
    if (!this.rows) return null;
    const gone=missing(this.frame,course), key=gone.map(ends=>ends.map(s=>s.toFixed(2)).join("-")).join(), fresh=key!==this.removed;
    const changed=fresh ? this.remove(gone) : new Set<ImportedMesh>();
    this.removed=key;
    const out=[0,0,0], stretch=changedRows(this.shown,this.rows);
    this.shown=this.rows;
    const follows=(mesh:ImportedMesh,all:boolean)=>{
      const {bound,vertices:v}=mesh;
      // A drag only reaches the ground beside the road that it changes. The row after a place takes part in its shift.
      if (!bound || !all && (!stretch || bound.rows[0]>stretch[1]+1 || bound.rows[1]+1<stretch[0])) return;
      const {ids,place,base}=bound;
      for (let k=0;k<ids.length;k++) {
        const p=k*4, b=k*6, i=ids[k]*FLOATS;
        if (!shift(this.frame.rows,this.rows!,place[p+2],place[p+3],place[p],place[p+1],this.half,out)) out.fill(0);
        const x=Math.fround(base[b]+out[0]), y=Math.fround(base[b+1]+out[1]), z=Math.fround(base[b+2]+out[2]);
        if (v[i]!==x || v[i+1]!==y || v[i+2]!==z) { v[i]=x; v[i+1]=y; v[i+2]=z; changed.add(mesh); }
      }
    };
    if (stretch) for (const mesh of this.meshes) follows(mesh,false);
    for (const mesh of this.covers) follows(mesh,fresh);
    return changed;
  }

  /** The changed mesh's bytes with normals that follow the new slope of the ground. */
  private written({vertices,bound}:ImportedMesh) {
    const v=vertices.slice(), {ids,base,place}=bound!, a=[0,0,0], b=[0,0,0], c=[0,0,0];
    for (let k=0;k<ids.length;k++) {
      const x=base[k*6], z=base[k*6+2], i=ids[k]*FLOATS;
      if (Math.abs(x-place[k*4])>1e-3 || Math.abs(z-place[k*4+1])>1e-3) continue;    // a rigid object keeps its own
      if (!this.at(x,z,a)) a.fill(0);
      if (!this.at(x+.5,z,b)) b.fill(0);
      if (!this.at(x,z+.5,c)) c.fill(0);
      const n=base.subarray(k*6+3,k*6+6), nx=n[0]-n[1]*(b[1]-a[1])*2, nz=n[2]-n[1]*(c[1]-a[1])*2, d=Math.hypot(nx,n[1],nz) || 1;
      v[i+3]=nx/d; v[i+4]=n[1]/d; v[i+5]=nz/d;
    }
    return v;
  }

  private readonly carry:Carry=([x,y,z],at=[x,z])=>{
    const out=[0,0,0];
    return this.at(at[0],at[1],out) ? [x+out[0],y+out[1],z+out[2]] : null;
  };

  /** The track as the parts that every Studio track is written from. Whatever did not move is the original's own. */
  converted():Kn5Track {
    const track=convertKn5(this.kn5,this.kn5File);
    track.points=track.points.map(({name,matrix})=>{
      const to=this.carry(matrix.slice(12,15));
      return {name,matrix:to ? [...matrix.slice(0,12),...to,1] : matrix};
    });
    track.meshes.forEach((packed,i)=>{
      const mesh=this.meshes[i], {bound,vertices:v}=mesh;
      if (!bound) return;
      let most=0;
      for (let k=0;k<bound.ids.length;k++) {
        const i=bound.ids[k]*FLOATS;
        most=Math.max(most,Math.hypot(v[i]-bound.base[k*6],v[i+1]-bound.base[k*6+1],v[i+2]-bound.base[k*6+2]));
      }
      if (!most) return;
      packed.vertices=this.written(mesh);
      packed.sphere=[...packed.sphere.slice(0,3),packed.sphere[3]+most];
    });
    return track;
  }

  /** The driven line. After an edit it also passes through the middle of every starting slot, where the AI line looks for them. */
  private async route(points:Kn5Track["points"]) {
    const text=await readText(this.source.files.get("data/map2lap_route.txt")), line=routeOf(text);
    const moved=line.map(p=>{ const to=this.carry([p.x,0,p.y]); return to && {x:to[0],y:to[2]}; });
    if (!moved.some(Boolean)) return {text,line};
    const slots=this.kn5.points.filter(p=>p.name.startsWith("M2_GRID_")), path=line.map((p,i)=>({s:i,at:moved[i] ?? p}));
    for (const {name,matrix} of slots) {
      const x=matrix[12], y=matrix[14];
      for (let i=1;i<line.length;i++) {
        const a=line[i-1], b=line[i], d=(b.x-a.x)**2+(b.y-a.y)**2, t=d ? ((x-a.x)*(b.x-a.x)+(y-a.y)*(b.y-a.y))/d : -1;
        if (t<=0 || t>=1 || Math.hypot(a.x+t*(b.x-a.x)-x,a.y+t*(b.y-a.y)-y)>ON_ROUTE_M) continue;
        const to=points.find(p=>p.name===name)!.matrix;
        path.push({s:i-1+t,at:{x:to[12],y:to[14]}});
        break;
      }
    }
    const through=path.sort((a,b)=>a.s-b.s).map(p=>p.at);
    return {text:routeText(through,text.slice(0,text.indexOf("\n"))),line:through};
  }

  /** The same files as of a track drawn in Studio, with everything of the original that Studio does not draw.
   * surface: the road of the edited drawing. The installed folder is only read. */
  async export(plan:Layout,surface:Ribbon,elevation:Course["elevation"],progress:(share:number)=>void) {
    const {name:source,files,handedOn}=this.source, name=acFolder(plan.name);
    const course={plan,road:surface.road,elevation};
    if (this.shortened(course)) throw new Error("A track with deleted road cannot be exported yet. Undo the deletion to export it.");
    this.follow(course);
    const kn5=this.converted(), route=await this.route(kn5.points), rows=surface.parts.flatMap(({rows},i)=>i ? rows.slice(1) : rows);
    const drawn=new Set([source+".kn5","data/map2lap.json","data/studio.m2l.json","data/map2lap_route.txt","data/map.ini","map.png",
      "ui/outline.png","ui/preview.png","ui/ui_track.json"]);
    const rest=[...files].filter(([path])=>handedOn.has(path) && !drawn.has(path));
    const total=kn5Size(kn5)+rest.reduce((n,[,file])=>n+file.size,0);
    let done=0;
    const zip=archive(name,bytes=>progress(Math.min(1,(done+=bytes)/total)));
    await zip.kn5(name+".kn5",kn5);
    const anchorOf=(x:number,z:number)=>this.anchorOf(x,z);
    for (const [path,file] of rest) {
      const change=/^extension\/trees\/[a-z_]+\.txt$/.test(path) ? (text:string)=>carryTrees(text,this.carry)
        : /^extension\/map2lap_(parked_cars|scenery|windows)\.lua$/.test(path) ? (text:string)=>carryRows(text,this.carry,anchorOf)
        : path==="data/map2lap_objects.json" ? (text:string)=>carryObjects(text,this.carry,this.anchors)
        : path==="data/map2lap_models/compiled.json" ? (text:string)=>carryModels(text,this.carry,anchorOf) : null;
      if (change) zip.add(path,change(await readText(file)));
      else await zip.stream(path,[file]);
    }
    const info=JSON.parse(await readText(files.get("data/map2lap.json")) || "{}"), ui=JSON.parse(await readText(files.get("ui/ui_track.json")) || "{}");
    const title=plan.name.trim() || "Untitled track", length=Math.round(surface.length), closed=plan.closed;
    const middle=(gate:string)=>{
      const ends=["L","R"].map(side=>kn5.points.find(p=>p.name===gate+"_"+side)?.matrix);
      return ends[0] && ends[1] && {x:(ends[0][12]+ends[1][12])/2,y:(ends[0][14]+ends[1][14])/2};
    };
    const slots=kn5.points.filter(p=>p.name.startsWith("AC_START_")).length;
    zip.add("data/studio.m2l.json",JSON.stringify({...plan,source}));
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
    return {file:zip.finish(),name:name+".zip"};
  }
}
