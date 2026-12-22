import {strToU8, unzipSync, Zip, ZipPassThrough} from "fflate";
import {distance, sectionAt, type Vec} from "../curves";
import {trace, type Layout, type Level} from "../layout";
import {simplify, validate, WIDTH} from "../project";
import {profile} from "../profile";
import {frameOf, locator, moved, shift, type Course, type Frame} from "./deform";
import {readKn5, STRIDE, type Kn5, type Kn5Mesh} from "./kn5Read";

const FLOATS=STRIDE/4;
/** These lie on the terrain and bend with it. Everything else is an object: it moves whole, so a house stays a house. */
const GROUND=/^(\d*(ROAD|GRASS|GRAVEL|KERB|SAND|PIT)|nocol_(road|walk|water|foam|far|grid|deck|wire))/;
/** A connected part longer than this (guardrail, wall, fence) follows the road instead of staying straight. */
const RIGID_M=30;
/** Heights are read every five metres; what changes the profile by less than this needs no point of its own. */
const LEVEL_M=5, LEVEL_ERROR=.05;

/** The vertices of one mesh that can move. place: per vertex x, z, road row and distance its shift is read at. */
interface Bound {ids:Uint32Array; place:Float32Array; base:Float32Array}
export interface ImportedMesh {source:Kn5Mesh; vertices:Float32Array; indices:Uint16Array; bound:Bound|null; shown:boolean}
export interface Tree {model:string; at:[number,number,number]; size:number; width:number}

const pathOf=(file:File)=>file.webkitRelativePath.split("/").slice(1).join("/");
const read=(file:File|undefined)=>file ? file.text() : Promise.resolve("");

function routeOf(text:string):Vec[] {
  return text.split("\n").filter(l=>l && !l.startsWith("anchor")).map(l=>l.trim().split(/\s+/).map(Number))
    .filter(([x,y])=>Number.isFinite(x) && Number.isFinite(y)).map(([x,y])=>({x,y}));
}

/** The mapped width of the road under the route: the median over the route of the nearest road's built width. */
async function widthOf(files:Map<string,File>,route:Vec[]) {
  const roads:{line:number[][]; width:number}[]=[], seen=new Set<string>();
  for (const [path,file] of files) {
    if (!/^data\/map2lap_editor\/.*\.zip$/.test(path)) continue;
    const tile=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:f=>f.name==="tile.json"})["tile.json"];
    for (const f of JSON.parse(new TextDecoder().decode(tile)).features) {
      if (f.layer!=="roads" || !f.spec?.width || seen.has(f.id)) continue;
      seen.add(f.id);
      roads.push({line:f.geometry[0],width:f.spec.width});
    }
  }
  const widths:number[]=[];
  for (let i=1;i<route.length;i+=Math.max(1,Math.floor(route.length/200))) {
    const x=(route[i-1].x+route[i].x)/2, y=(route[i-1].y+route[i].y)/2;
    let best=4, width=0;
    for (const road of roads) for (let k=1;k<road.line.length;k++) {
      const [ax,ay]=road.line[k-1], bx=road.line[k][0]-ax, by=road.line[k][1]-ay;
      const t=Math.min(1,Math.max(0,((x-ax)*bx+(y-ay)*by)/(bx*bx+by*by || 1))), d=Math.hypot(x-ax-t*bx,y-ay-t*by);
      if (d<best) { best=d; width=road.width; }
    }
    if (width) widths.push(width);
  }
  widths.sort((a,b)=>a-b);
  return Math.min(WIDTH[1],Math.max(WIDTH[0],widths[widths.length>>1] ?? 7));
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

/** An open height profile as few level keys as keep it within LEVEL_ERROR. */
function levelsOf(plan:Layout,stations:number[],heights:number[]):Level[] {
  const road=trace(plan), known=stations.map((s,i)=>({x:s,y:heights[i]})).filter(p=>Number.isFinite(p.y));
  if (known.length<2) return [];
  if (known[0].x>0) known.unshift({x:0,y:known[0].y});
  if (known.at(-1)!.x<road.length) known.push({x:road.length,y:known.at(-1)!.y});
  const kept=simplify(known,LEVEL_ERROR), levels=new Map<string,Level>();
  for (const {x,y} of kept) {
    const end=x>=road.length-1e-6, {i,t}=end ? {i:plan.nodes.length-1,t:0} : sectionAt(road,x);
    if (end && plan.closed) continue;
    const near=t<1e-3 ? 0 : t>.999 ? 1 : t;
    const node=plan.nodes[near===1 ? (i+1)%plan.nodes.length : i].id, key={node,t:near===1 ? 0 : near,h:y};
    levels.set(key.node+"/"+key.t,key);
  }
  return [...levels.values()];
}

/** Connected parts of a mesh, joined where vertices share a place: per vertex the number of its part's first vertex. Pure. */
function partsOf(v:Float32Array,indices:Uint16Array) {
  const n=v.length/FLOATS, parent=Uint32Array.from({length:n},(_,i)=>i), same=new Map<string,number>();
  const root=(i:number)=>{ while (parent[i]!==i) i=parent[i]=parent[parent[i]]; return i; };
  const join=(a:number,b:number)=>{ a=root(a); b=root(b); if (a!==b) parent[Math.max(a,b)]=Math.min(a,b); };
  for (let i=0;i<n;i++) {
    const key=v[i*FLOATS].toFixed(2)+","+v[i*FLOATS+1].toFixed(2)+","+v[i*FLOATS+2].toFixed(2), other=same.get(key);
    if (other===undefined) same.set(key,i);
    else join(i,other);
  }
  for (let k=0;k<indices.length;k+=3) { join(indices[k],indices[k+1]); join(indices[k],indices[k+2]); }
  return parent.map((_,i)=>root(i));
}

function bind({source,vertices:v,indices}:Omit<ImportedMesh,"bound">,find:ReturnType<typeof locator>):Bound|null {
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
  for (let i=0;i<n;i++) {
    const [x,z]=(part && centre!.get(part[i])) ?? [v[i*FLOATS],v[i*FLOATS+2]], hit=find(x,z);
    if (hit) { ids.push(i); place.push(x,z,...hit); }
  }
  if (!ids.length) return null;
  const base=new Float32Array(ids.length*6);
  ids.forEach((i,k)=>base.set(v.subarray(i*FLOATS,i*FLOATS+6),k*6));
  return {ids:Uint32Array.from(ids),place:Float32Array.from(place),base};
}

const TREE=/^tree: (\S+?); pos=([-\d.]+), ([-\d.]+), ([-\d.]+);(.*)$/;

/** A finished track from its folder: the road as an editable layout, its geometry bound to that road. Nothing leaves the browser. */
export class ImportedTrack {
  readonly meshes:ImportedMesh[];
  readonly trees:Tree[]=[];
  readonly layout:Layout;
  private frame:Frame;
  private find:ReturnType<typeof locator>;
  private rows:Float64Array|null=null;
  private treeBase:[number,number,number][];
  private half:number;

  private constructor(readonly files:Map<string,File>,readonly folder:string,readonly kn5File:File,readonly kn5:Kn5,layout:Layout,meshes:Omit<ImportedMesh,"bound">[],trees:Tree[]) {
    this.layout=layout;
    this.half=layout.width/2;
    this.frame=frameOf(ImportedTrack.course(layout));
    this.find=locator(this.frame);
    this.meshes=meshes.map(m=>({...m,bound:bind(m,this.find)}));
    this.trees=trees;
    this.treeBase=trees.map(t=>[...t.at]);
  }

  private static course(plan:Layout):Course { const road=trace(plan); return {plan,road,elevation:profile(plan,road)}; }

  static async open(list:File[]) {
    const files=new Map(list.map(f=>[pathOf(f),f])), folder=list[0]?.webkitRelativePath.split("/")[0] ?? "";
    const main=files.get(folder+".kn5"), route=files.get("data/map2lap_route.txt");
    if (!main) throw new Error("Choose the folder of one track, with its KN5 file inside.");
    if (!route) throw new Error("This track has no saved route. Track Studio can open Map2Lap routes and circuits.");
    const kn5=await readKn5(main), {body,bodyAt}=kn5, bytes=new Uint8Array(body);
    const meshes=kn5.meshes.map(source=>({source,shown:bytes[source.radiusAt-bodyAt+4]===1,
      vertices:new Float32Array(body.slice(source.at-bodyAt,source.at-bodyAt+source.vertices*STRIDE)),
      indices:new Uint16Array(body.slice(source.indexAt-bodyAt,source.indexAt-bodyAt+source.indices*2))}));
    let line=routeOf(await read(route));
    const closed=line.length>3 && distance(line[0],line.at(-1)!)<1;
    if (closed) line.pop();
    line=simplify(line,.03);
    // One layout holds 2,048 points. Leave room to add some.
    for (let error=.06;line.length>1500;error*=2) line=simplify(line,error);
    const info=JSON.parse(await read(files.get("data/map2lap.json")) || "{}");
    // Fresh IDs per import: undoing to an earlier drawing must never bind this track to that drawing's points.
    const first=1_000_000+Math.floor(Math.random()*1e12);
    let layout:Layout={version:1,name:String(info.title ?? folder).slice(0,120),closed,width:await widthOf(files,line),nextId:first+line.length,
      nodes:line.map(({x,y},i)=>({x,y,id:first+i,curve:{kind:"line"}})),levels:[]};
    const road=trace(layout), count=Math.ceil(road.length/LEVEL_M), stations=Array.from({length:count+1},(_,i)=>i*road.length/count);
    const start=kn5.points.find(p=>p.name==="AC_START_0")?.matrix[13] ?? 0;
    const heights=roadHeights(meshes.map(m=>({...m,bound:null})),stations.map(s=>sectionAt(road,s).position),start);
    layout=validate({...layout,levels:levelsOf(layout,stations,heights)});
    const trees=(await read(files.get("extension/trees/trees.txt"))).split("\n").flatMap(l=>{
      const m=TREE.exec(l), n=(key:string)=>Number(new RegExp(key+"=([\\d.]+)").exec(m?.[5] ?? "")?.[1] ?? 1);
      return m ? [{model:m[1],at:[+m[2],+m[3],+m[4]] as [number,number,number],size:n("size"),width:n("width")}] : [];
    });
    return new ImportedTrack(files,folder,main,kn5,layout,meshes,trees);
  }

  private at(x:number,z:number,out:number[]) {
    const hit=this.find(x,z);
    return !!hit && !!this.rows && shift(this.frame.rows,this.rows,hit[0],hit[1],x,z,this.half,out);
  }

  /** Bring geometry and trees to the edited road. Returns the meshes that changed, or null when the plan is another drawing. */
  follow(course:Course):Set<ImportedMesh>|null {
    this.rows=moved(this.frame,course);
    if (!this.rows) return null;
    const out=[0,0,0], changed=new Set<ImportedMesh>();
    for (const mesh of this.meshes) {
      const {bound,vertices:v}=mesh;
      if (!bound) continue;
      const {ids,place,base}=bound;
      for (let k=0;k<ids.length;k++) {
        const p=k*4, b=k*6, i=ids[k]*FLOATS;
        if (!shift(this.frame.rows,this.rows,place[p+2],place[p+3],place[p],place[p+1],this.half,out)) out.fill(0);
        const x=Math.fround(base[b]+out[0]), y=Math.fround(base[b+1]+out[1]), z=Math.fround(base[b+2]+out[2]);
        if (v[i]!==x || v[i+1]!==y || v[i+2]!==z) { v[i]=x; v[i+1]=y; v[i+2]=z; changed.add(mesh); }
      }
    }
    this.trees.forEach((tree,i)=>{
      const [x,y,z]=this.treeBase[i];
      if (!this.at(x,z,out)) out.fill(0);
      tree.at=[x+out[0],y+out[1],z+out[2]];
    });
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

  /** The original KN5 with only the moved vertices, bounding radii and start places replaced. */
  private patchedKn5() {
    const {kn5,kn5File}=this, patches:[number,ArrayBuffer][]=[], out=[0,0,0];
    for (const mesh of this.meshes) {
      const {source,bound,vertices:v}=mesh;
      if (!bound) continue;
      let most=0;
      for (let k=0;k<bound.ids.length;k++) {
        const i=bound.ids[k]*FLOATS;
        most=Math.max(most,Math.hypot(v[i]-bound.base[k*6],v[i+1]-bound.base[k*6+1],v[i+2]-bound.base[k*6+2]));
      }
      if (!most) continue;
      const radius=new DataView(kn5.body).getFloat32(source.radiusAt-kn5.bodyAt,true);
      patches.push([source.at,this.written(mesh).buffer as ArrayBuffer],[source.radiusAt,Float32Array.of(radius+most).buffer]);
    }
    for (const {at,matrix:m} of kn5.points) if (this.at(m[12],m[14],out)) {
      patches.push([at+48,Float32Array.of(m[12]+out[0],m[13]+out[1],m[14]+out[2]).buffer]);
    }
    patches.sort((a,b)=>a[0]-b[0]);
    const pieces:BlobPart[]=[];
    let from=0;
    for (const [at,bytes] of patches) { pieces.push(kn5File.slice(from,at),bytes); from=at+bytes.byteLength; }
    pieces.push(kn5File.slice(from));
    return new Blob(pieces);
  }

  private async patchedLane(file:File) {
    const data=await file.arrayBuffer(), view=new DataView(data), out=[0,0,0];
    if (view.getInt32(0,true)!==7) return new Blob([data]);
    for (let i=0,n=view.getInt32(4,true);i<n;i++) {
      const at=16+i*20, x=view.getFloat32(at,true), z=view.getFloat32(at+8,true);
      if (!this.at(x,z,out)) continue;
      out.forEach((d,c)=>view.setFloat32(at+c*4,view.getFloat32(at+c*4,true)+d,true));
    }
    return new Blob([data]);
  }

  private patchedTrees(text:string) {
    const out=[0,0,0];
    return text.split("\n").map(line=>line.replace(/pos=([-\d.]+), ([-\d.]+), ([-\d.]+)/,(all,x,y,z)=>
      this.at(+x,+z,out) ? "pos="+[+x+out[0],+y+out[1],+z+out[2]].map(v=>v.toFixed(2)).join(", ") : all)).join("\n");
  }

  /** A new track beside the original: ZIP for Content Manager. The original folder is only read. */
  async export(progress:(share:number)=>void) {
    const name=this.folder+"_studio", chunks:BlobPart[]=[];
    let held:Uint8Array<ArrayBuffer>[]=[], size=0;
    // Hand finished pieces to the browser's blob store, so a long track never lies in memory twice.
    const flush=()=>{ chunks.push(new Blob(held)); held=[]; size=0; };
    const zip=new Zip((error,chunk)=>{
      if (error) throw error;
      held.push(chunk as Uint8Array<ArrayBuffer>);
      if ((size+=chunk.length)>32<<20) flush();
    });
    const total=[...this.files.values()].reduce((n,f)=>n+f.size,0);
    let done=0;
    for (const [path,file] of this.files) {
      let target=path, data:Blob=file;
      if (path===this.folder+".kn5") { target=name+".kn5"; data=this.patchedKn5(); }
      else if (path==="models.ini") data=new Blob([(await file.text()).replaceAll(this.folder+".kn5",name+".kn5")]);
      else if (path==="ai/fast_lane.ai") data=await this.patchedLane(file);
      else if (/^extension\/trees\/.*\.txt$/.test(path)) data=new Blob([this.patchedTrees(await file.text())]);
      const entry=new ZipPassThrough("content/tracks/"+name+"/"+target);
      zip.add(entry);
      const reader=data.stream().getReader();
      for (;;) {
        const next=await reader.read();
        if (next.done) break;
        entry.push(next.value);
        progress(Math.min(1,(done+=next.value.length)/total));
      }
      entry.push(strToU8(""),true);
    }
    zip.end();
    flush();
    return {file:new Blob(chunks,{type:"application/zip"}),name:name+".zip"};
  }
}
