import {expect,test} from "bun:test";
import {ribbon} from "../road";
import {add,reverse,trace,split,patch,patchSection,type Layout} from "../layout";
import {MAX_FILE,validate} from "../project";
import {pull} from "../bends";
import {cut, drop} from "../cut";
import {troubles} from "../joints";
import {profile,setLevel} from "../profile";
import {comparison,frameOf,locator,moved,shift,type Course} from "./deform";
import {calmHeights, roundLine} from "./line";
import {readKn5} from "./kn5Read";
import {crossSlopes, ImportedTrack} from "./track";
import {drawingOf,type TrackSource} from "./files";
import {unzipSync} from "fflate";
import {setEdge} from "../edges";
import {setStructure} from "../bridges";
import {withStructures,type Stretch} from "./roads";
import {finish} from "./slices";
import {worksOf} from "./works";
import {project} from "../curves";
import {kn5,kn5Track} from "../export/kn5";
import type {Dress} from "../export/dress";
import {DEFAULT_DESIGN,type FastDesign} from "../fastDesign";
import {DEFAULT_TERRAIN} from "../landscape";
import {scenery} from "../scenery";
import {worldModels,type ModelSizes} from "../sceneryCatalog";
import {terrainSites} from "../terrain";
import {joinDesign} from "./design";
import {blenderParts} from "./blender";
import {openedGround} from "./placing";

const plan:Layout={version:1,name:"t",closed:false,width:8,nextId:103,levels:[],nodes:[
  {id:101,x:0,y:0,curve:{kind:"band",rows:Array.from({length:201},(_,i)=>[i*2,0,10+2*Math.sin(i/40),i*2] as const)}},{id:102,x:400,y:0,curve:{kind:"auto"}}]};
const course=(plan:Layout):Course=>{ const road=trace(plan); return {plan,road,elevation:profile(plan,road)}; };
const before=frameOf(course(plan)), find=locator(before);
function at(edited:Layout,x:number,z:number) {
  const out=[0,0,0], hit=find(x,z);
  if (hit) shift(before.rows,moved(before,course(edited))!,hit[0],hit[1],x,z,4,out);
  return out;
}

test("an unedited import and a split leave every point exactly in place",()=>{
  for (const x of [0,37,200,399]) {
    expect(at(plan,x,3)).toEqual([0,0,0]);
    for (const v of at(split(plan,0,.3),x,3)) expect(v).toBeCloseTo(0,2);
  }
});

test("a road whose last row rounds past its end still lies where it was",()=>{
  const past:Layout={...plan,nodes:[{...plan.nodes[0],curve:{kind:"band",rows:Array.from({length:201},(_,i)=>[i*2,0,10,i*2+(i===200 ? 5e-6 : 0)] as const)}},plan.nodes[1]]};
  const frame=frameOf(course(past)), rows=moved(frame,course(cut(past,0,.4)!));
  rows.forEach((v,i)=>expect(v).toBeCloseTo(frame.rows[i],3));
});

test("raising a point lifts the full road width and verge, then the ground runs out",()=>{
  const edited=setLevel(plan,0,.5,profile(plan,trace(plan)).at(200).height+5);
  for (const z of [-5,0,4]) expect(at(edited,200,z)[1]).toBeCloseTo(5,1);
  const beside=at(edited,200,12)[1];
  expect(beside).toBeGreaterThan(0);
  expect(beside).toBeLessThan(5);
  expect(at(edited,200,30)).toEqual([0,0,0]);
  expect(at(edited,0,0)[1]).toBeCloseTo(0,5);
});

test("moving a point carries its cross section sideways",()=>{
  const two=cut(plan,0,.5)!, [x,,z]=at(patch(two,1,{y:6}),200,0);
  expect(x).toBeCloseTo(0,1);
  expect(z).toBeCloseTo(6,1);
});

test("a bend makes the road longer, and still nothing moves beyond it",()=>{
  const bent=pull(plan,0,.25,{x:0,y:8});
  expect(trace(bent).length).toBeGreaterThan(400.4);
  expect(at(bent,100,0)[2]).toBeCloseTo(at(bent,100,3)[2],1);
  expect(at(bent,100,0)[2]).toBeGreaterThan(7.5);
  for (const x of [230,300,399]) expect(at(bent,x,5)).toEqual([0,0,0]);
  // Road that is gone leaves the ground as it was.
  const cutOut=cut(cut(plan,0,.25)!,1,1/3)!, open={...cutOut,nodes:cutOut.nodes.map((p,i)=>i===1 ? {...p,gap:true as const,curve:{kind:"auto" as const}} : p)};
  for (const x of [50,150,300]) expect(at(open,x,5)).toEqual([0,0,0]);
});

test("a wider or banked piece carries the edges and the verge of its asphalt",()=>{
  const wide=patchSection(plan,0,{width:12}), banked=patchSection(plan,0,{bank:5});
  expect(at(wide,200,0)).toEqual([0,0,0]);
  expect(at(wide,200,4)[2]).toBeCloseTo(2,3);
  expect(at(wide,200,-2)[2]).toBeCloseTo(-1,3);
  expect(at(wide,200,5)[2]).toBeCloseTo(2,3);
  // Positive banking raises the left edge, here the one at negative z.
  expect(at(banked,200,-4)[1]).toBeCloseTo(4*Math.tan(Math.PI/36),2);
  expect(at(banked,200,4)[1]).toBeCloseTo(-4*Math.tan(Math.PI/36),2);
});

test("a mapped line gets round corners, and its straights stay straight",()=>{
  const line=roundLine([{x:0,y:0},{x:300,y:0},{x:310,y:3},{x:320,y:20}],false);
  expect(line[0]).toEqual({x:0,y:0});
  expect(line.at(-1)).toEqual({x:320,y:20});
  for (const p of line) if (p.x<290) expect(Math.abs(p.y)).toBeLessThan(1e-9);
  const turns=line.slice(2).map((c,i)=>{ const a=line[i], b=line[i+1]; return Math.abs(Math.atan2((b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x),(b.x-a.x)*(c.x-b.x)+(b.y-a.y)*(c.y-b.y))); });
  expect(Math.max(...turns)).toBeLessThan(.2);
  const ring=roundLine([{x:0,y:0},{x:100,y:0},{x:100,y:100},{x:0,y:100}],true);
  expect(ring.at(-1)).toEqual(ring[0]);
  expect(ring.length).toBeGreaterThan(190);
});

test("an even slope stays even where the rows of a mapped line lie close together",()=>{
  for (const closed of [false,true]) {
    // Map points at uneven distances, so that straights and corners end anywhere.
    const line=roundLine(Array.from({length:60},(_,i)=>{ const a=(i+.37*Math.sin(i*5))*Math.PI/30; return {x:150*Math.cos(a),y:150*Math.sin(a)}; }),closed);
    const s=line.reduce<number[]>((all,p,i)=>[...all,i ? all[i-1]+Math.hypot(p.x-line[i-1].x,p.y-line[i-1].y) : 0],[]), end=s.at(-1)!;
    expect(Math.min(...s.slice(1).map((v,i)=>v-s[i]))).toBeGreaterThan(.45);
    // Ten percent up, and on the lap down again.
    const slope=s.map(v=>.1*(closed ? Math.min(v,end-v) : v)), calm=calmHeights(slope.map((h,i)=>i===40 ? NaN : h),s,closed)!;
    calm.forEach((h,i)=>{ if (!closed || Math.min(s[i],end-s[i],Math.abs(s[i]-end/2))>12) expect(h).toBeCloseTo(slope[i],3); });
    expect(Math.max(...calm.slice(1).map((h,i)=>Math.abs(h-calm[i])/(s[i+1]-s[i])))).toBeLessThan(.102);
    if (closed) expect(calm.at(-1)).toBeCloseTo(calm[0],6);
  }
  expect(calmHeights([NaN,NaN],[0,2],false)).toBeNull();
});

test("a KN5 written by Studio reads back with its geometry in place",async()=>{
  const material={name:"road",colour:[1,1,1]} as never;
  const part={position:new Float32Array([0,1,2,3,4,5,6,7,8]),normal:new Float32Array([0,1,0,0,1,0,0,1,0]),uv:new Float32Array(6),
    indices:new Uint32Array([0,1,2]),material};
  const file=new Blob([kn5([{name:"1ROAD_a",parts:[part]}] as never,new Map([["solid_255_255_255",new Uint8Array([1,2,3])]]))]);
  const read=await readKn5(file), [mesh]=read.meshes;
  expect(mesh.vertices).toBe(3);
  expect(read.textures[0].size).toBe(3);
  expect(read.materials[mesh.material].diffuse).toBe(read.textures[0].name);
  expect([...new Float32Array(read.body.slice(mesh.at-read.bodyAt,mesh.at-read.bodyAt+12))]).toEqual([0,1,2]);
});

/** A straight 200 m road at 50 m with a house beside it, whose roof is a mesh of its own, in the files a Map2Lap build leaves behind. */
function installed(gates=false):TrackSource {
  const material={name:"asphalt",colour:[1,1,1]} as never, position:number[]=[], indices:number[]=[];
  for (let i=0;i<=20;i++) for (const z of [-40,-4,4,40]) position.push(i*10,50,z);
  for (let i=0;i<20;i++) for (let j=0;j<3;j++) { const a=i*4+j; indices.push(a,a+1,a+4,a+4,a+1,a+5); }
  const part=(position:number[],indices:number[])=>({position:new Float32Array(position),indices:new Uint32Array(indices),material,
    normal:new Float32Array(position.map((_,i)=>i%3===1 ? 1 : 0)),uv:new Float32Array(position.length/3*2)});
  const house=part([98,50,8, 104,50,8, 98,56,14],[0,1,2]), roof=part([98,56,8, 104,56,14, 110,56,20],[0,1,2]);
  // A start line at 10 m, a finish line at 190 m and the box of the first car.
  const line=(x:number)=>part([x,50.03,-4, x+.6,50.03,-4, x,50.03,4, x+.6,50.03,4],[0,2,1,1,2,3]);
  const signs=gates ? [{name:"nocol_gate_band_start",parts:[line(10)]},{name:"nocol_gate_band_finish",parts:[line(190)]},{name:"nocol_grid_0",parts:[line(5)]},{name:"nocol_grid_9",parts:[line(2)]}] : [];
  // Driving along x: AC's local +Z looks that way, and +X to the left.
  const mark=(name:string,x:number,z=0)=>({name,matrix:[0,0,-1,0,0,1,0,0,1,0,0,0,x,50,z,1]});
  const marks=gates ? [...["AC_START_0","AC_PIT_0","M2_GRID_0"].map(n=>mark(n,5)),...["AC_START_9","AC_PIT_9","M2_GRID_9"].map(n=>mark(n,2)),mark("AC_HOTLAP_START_0",5),
    mark("AC_AB_START_L",10,-4),mark("AC_AB_START_R",10,4),mark("AC_AB_FINISH_L",190,-4),mark("AC_AB_FINISH_R",190,4)] : [];
  const bytes=kn5([{name:"1ROAD_ground",parts:[part(position,indices)]},{name:"nocol_bld",parts:[house]},{name:"nocol_bld2",parts:[roof]},...signs] as never,
    new Map([["solid_255_255_255",new Uint8Array(4)]]),marks);
  const file=(path:string,data:BlobPart):[string,Blob]=>[path,new Blob([data])];
  const cars="local placements = [[\n3 1 0 0 0 1 0 0 0 1 100 50 6\n]]\nlocal loader = true\n";
  const list={schema:4,kn5:"stamp",objects:{t_0_0:{kinds:["house"],at:[[101,50,10]],parents:[-1],faces:[[[1,0,1],[2,0,1]]],details:[{footprint:[[98,8],[110,20]]}]}},
    treefx:{next:1,trees:{0:{model:"spruce",pos:[100,50,-6],angle:1,size:.5,width:1}}}};
  return {name:"hill",handedOn:new Set(["extension/trees/trees.txt","extension/map2lap_parked_cars.lua","data/map2lap_objects.json","data/surfaces.ini"]),objects:{t_0_0:{kinds:["house"],at:[[101,50,10]],parents:[-1],faces:[[[1,0,1],[2,0,1]]],with:{}}},
    files:new Map([file("hill.kn5",bytes),file("data/map2lap_route.txt","anchor 46.6 14.3\n0 0\n100 0\n200 0\n"),file("models.ini","FILE=hill.kn5"),file("ai/fast_lane.ai","old"),
      file("data/surfaces.ini","[SURFACE_0]"),file("data/map2lap_objects.json",JSON.stringify(list)),file("extension/map2lap_parked_cars.lua",cars),
      file("ui/ui_track.json",'{"name":"Hill","description":"Map data: OpenStreetMap","country":"Austria"}'),
      file("extension/trees/trees.txt","; list\ntree: spruce.bin; pos=100.00, 50.00, -6.00; angle=1; size=0.5; width=1")])};
}

/** The files of an export. The pictures of the map are left blank: Bun has no canvas. */
async function exported(track:ImportedTrack,plan:Layout,dress?:Parameters<ImportedTrack["export"]>[5]) {
  const nothing=()=>{}, before=globalThis.OffscreenCanvas;
  class Canvas {
    constructor(readonly width:number,readonly height:number) {}
    getContext() { return new Proxy({canvas:this} as object,{get:(_,key)=>key==="canvas" ? this : key==="createLinearGradient" ? ()=>({addColorStop:nothing}) : nothing,set:()=>true}); }
    convertToBlob() { return Promise.resolve(new Blob(["png"])); }
  }
  globalThis.OffscreenCanvas=Canvas as never;
  try {
    const {road,elevation}=course(plan), {file,name}=await track.export(plan,ribbon(plan,road,elevation),elevation,nothing,paints=>Promise.resolve(new Map(paints.flatMap(p=>[p.texture,p.normalMap].flatMap(key=>key ? [[key,new Uint8Array(3)] as const] : [])))),dress);
    return {name,out:unzipSync(new Uint8Array(await file.arrayBuffer())),root:"content/tracks/"+name.replace(".zip","")+"/"};
  } finally { globalThis.OffscreenCanvas=before; }
}

test("an opened track exports as it was: the same KN5, route and lists",async()=>{
  const source=installed(), track=await ImportedTrack.open(source), {out,root}=await exported(track,track.layout);
  for (const [from,to] of [["hill.kn5","m2l_studio_hill.kn5"],...["data/map2lap_route.txt","data/map2lap_objects.json","extension/map2lap_parked_cars.lua",
    "extension/trees/trees.txt","data/surfaces.ini"].map(path=>[path,path])]) {
    expect(Buffer.from(out[root+to]).equals(Buffer.from(await source.files.get(from)!.arrayBuffer()))).toBe(true);
  }
});

test("an installed track becomes an editable road, and an edit moves ground, whole objects and trees into the exported copy",async()=>{
  const source=installed(), track=await ImportedTrack.open(source);
  const {layout}=track, road=trace(layout);
  expect(layout.closed).toBe(false);
  // One band between start and finish, without a point or a mark of its own.
  expect(layout.nodes.map(p=>p.curve.kind)).toEqual(["band","auto"]);
  expect(layout.levels).toEqual([]);
  expect(troubles(layout)).toEqual([]);
  expect(road.length).toBeCloseTo(200);
  expect(profile(layout,road).at(100).height).toBeCloseTo(50,2);
  expect(track.follow(course(layout))!.size).toBe(0);
  const raised=setLevel(layout,0,.5,56);
  expect(track.follow(course(raised))!.size).toBe(3);
  const {out,root,name}=await exported(track,raised);
  expect(name).toBe("m2l_studio_hill.zip");
  const saved=out[root+"m2l_studio_hill.kn5"], text=(path:string)=>new TextDecoder().decode(out[root+path]);
  const read=await readKn5(new Blob([saved as Uint8Array<ArrayBuffer>]));
  // The road that was laid anew comes after the meshes of the build, which keep their numbers.
  expect(read.meshes.slice(0,3).map(m=>m.name)).toEqual(["1ROAD_ground_0","nocol_bld_0","nocol_bld2_0"]);
  expect(read.meshes.slice(3).map(m=>m.name)).toContain("1ROAD_ground_studio_0");
  const heights=(i:number)=>{ const m=read.meshes[i], v=new Float32Array(read.body.slice(m.at-read.bodyAt,m.at-read.bodyAt+m.vertices*44));
    return Array.from({length:m.vertices},(_,k)=>v[k*11+1]); };
  expect(Math.max(...heights(0))).toBeCloseTo(56,1);
  const [a,b,c]=heights(1);
  expect(a).toBeGreaterThan(51);
  expect(b).toBeCloseTo(a,3);
  expect(c-a).toBeCloseTo(6,3);
  // The roof is another mesh and reaches further from the road. It rises exactly as far as the walls below it.
  for (const height of heights(2)) expect(height-56).toBeCloseTo(a-50,3);
  // A window in the wall reads its shift at the house as well.
  const out3=[0,0,0];
  const [ax,az]=track.anchorOf(103,13);
  track.at(ax,50,az,out3);
  expect(out3[1]).toBeCloseTo(a-50,3);
  const tree=/pos=\S+ ([\d.]+)/.exec(text("extension/trees/trees.txt"))!;
  expect(Number(tree[1])).toBeGreaterThan(54);
  const car=text("extension/map2lap_parked_cars.lua").split("\n");
  expect(Number(car[1].split(" ")[11])).toBeGreaterThan(54);
  expect(car.slice(2)).toEqual(["]]","local loader = true",""]);
  const list=JSON.parse(text("data/map2lap_objects.json"));
  expect(list.objects.t_0_0.at[0][1]).toBeCloseTo(a,2);
  expect(list.treefx.trees[0].pos[1]).toBeCloseTo(Number(tree[1]),2);
  // The files of every Studio track, what the original adds to them, and nothing bound to the old road.
  expect(Object.keys(out).map(path=>path.slice(root.length)).sort()).toEqual(["data/map.ini","data/map2lap.json","data/map2lap_objects.json","data/map2lap_route.txt",
    "data/studio.m2l.json","data/surfaces.ini","extension/map2lap_parked_cars.lua","extension/trees/trees.txt","m2l_studio_hill.kn5","map.png",
    "ui/outline.png","ui/preview.png","ui/ui_track.json"]);
  expect(JSON.parse(text("data/studio.m2l.json"))).toMatchObject({name:raised.name,source:"hill"});
  expect(JSON.parse(text("data/map2lap.json"))).toMatchObject({studio:true,kind:"route",length_m:200});
  expect(JSON.parse(text("ui/ui_track.json"))).toMatchObject({description:"Map data: OpenStreetMap",country:"Austria",run:"point-to-point"});
  expect(track.follow(course(layout))!.size).toBe(3);
  // Undo past the opening and redo to another state: the ground still finds back from where it was left.
  track.follow(course(raised));
  expect(track.follow({...course(plan)})).toBeNull();
  expect(track.follow(course(layout))!.size).toBe(3);
});

test("the opened land is a part of the layout, whatever road is drawn on it",async()=>{
  const track=await ImportedTrack.open(installed()), {layout}=track;
  expect(layout.land).toEqual({track:"hill",road:track.road});
  expect(validate(JSON.parse(JSON.stringify(layout)))).toEqual(layout);
  expect(()=>validate({...layout,land:{track:"../hill",road:track.road}})).toThrow();
  // The mark of the build comes from its files. A computed length differs in its last digits between two browsers, and another road
  // can be just as long.
  const other=installed(), text="anchor 46.6 14.3\n0 0\n0 100\n0 200\n";
  other.files.set("data/map2lap_route.txt",new Blob([text]) as never);
  const rebuilt=await ImportedTrack.open(other);
  expect(rebuilt.owns(layout)).toBe(false);
  expect((await ImportedTrack.open(installed())).owns(layout)).toBe(true);
  expect(track.owns(plan)).toBe(false);

  // Without any of the old road the land is closed, and a road drawn there from nothing lies on it.
  const bare:Layout={...layout,nodes:[],levels:[]};
  track.follow(course(bare));
  expect(track.covers.some(m=>m.source.name.startsWith("1GRASS_"))).toBe(true);
  expect(track.covers.some(m=>m.source.name.includes("_studio"))).toBe(false);
  const [height]=track.heightsAt([{x:20,y:-20}],0);
  expect(height).toBeCloseTo(50,3);
  const drawn=setLevel(setLevel(add(bare,[{x:20,y:-20},{x:180,y:20}]),0,0,50),1,0,50);
  track.follow(course(drawn));
  expect(track.covers.some(m=>m.source.name.startsWith("1ROAD_ground_studio"))).toBe(true);
});

/** The meshes of an exported track by name, with their corners as [x, height, z]. */
async function meshesOf(bytes:Uint8Array) {
  const {meshes,body,bodyAt}=await readKn5(new Blob([bytes as Uint8Array<ArrayBuffer>]));
  return meshes.map(m=>{
    const v=new Float32Array(body.slice(m.at-bodyAt,m.at-bodyAt+m.vertices*44)), t=new Uint16Array(body.slice(m.indexAt-bodyAt,m.indexAt-bodyAt+m.indices*2));
    return {name:m.name,corners:[...t].map(i=>[v[i*11],v[i*11+1],v[i*11+2]] as const)};
  });
}

test("a stretch laid elsewhere gets new asphalt there and land in its old place, the rest of the road stays the build's own",async()=>{
  const track=await ImportedTrack.open(installed()), {layout}=track, edited=pull(layout,0,.7,{x:0,y:14});
  track.follow(course(edited));
  const asphalt=track.covers.filter(m=>m.source.name.startsWith("1ROAD_ground_studio"));
  expect(asphalt.length).toBeGreaterThan(0);
  const xs=asphalt.flatMap(({vertices:v,indices})=>[...indices].map(i=>v[i*11]));
  // The pull ends well before the start. Nothing is built there.
  const first=Math.min(...xs);
  expect(first).toBeGreaterThan(1.5);
  const {out,root}=await exported(track,edited), meshes=await meshesOf(out[root+"m2l_studio_hill.kn5"]);
  /** Names of the ground meshes over a place. */
  const over=(x:number,z:number)=>meshes.filter(m=>/^1(ROAD|GRASS)/.test(m.name)).flatMap(({name,corners:c})=>{
    for (let k=0;k<c.length;k+=3) {
      const [a,b,d]=[c[k],c[k+1],c[k+2]], area=(b[0]-a[0])*(d[2]-a[2])-(d[0]-a[0])*(b[2]-a[2]);
      const s=((x-a[0])*(d[2]-a[2])-(d[0]-a[0])*(z-a[2]))/area, t=((b[0]-a[0])*(z-a[2])-(x-a[0])*(b[2]-a[2]))/area;
      if (s>=0 && t>=0 && s+t<=1) return [name];
    }
    return [];
  });
  const middle=trace(edited).sections.flatMap(p=>p.samples).reduce((a,b)=>Math.abs(b.x-140)<Math.abs(a.x-140) ? b : a);
  expect(middle.y).toBeGreaterThan(10);
  expect(over(middle.x+.13,middle.y+.17)).toEqual([expect.stringContaining("1ROAD_ground_studio")]);
  expect(over(1.13,.17)).toEqual([expect.stringMatching(/^1ROAD_ground_0/)]);
  expect(over(140.13,-20.2)).toHaveLength(1);
  expect(over(140.13,-1.2)).toHaveLength(1);
  // The driven line follows.
  const route=new TextDecoder().decode(out[root+"data/map2lap_route.txt"]).trim().split("\n").slice(1).map(l=>l.split(" ").map(Number));
  expect(Math.max(...route.map(p=>p[1]))).toBeGreaterThan(5);
  // The house stands where it stood.
  expect(track.at(101,50,10,[0,0,0])).toBe(false);
});

test("a cut leaves what was built as it is, and the next real edit builds anew",async()=>{
  const track=await ImportedTrack.open(installed()), plan=setEdge(thirds(track.layout),1,"left",{shoulder:2,surface:"gravel",width:5});
  for (const start of [plan,pull(track.layout,0,.7,{x:0,y:14}),setStructure(thirds(track.layout),1,"bridge")]) {
    track.follow(course(start));
    const {covers,shells,guide}=track;
    expect(covers.length).toBeGreaterThan(0);
    // Halfway between two samples of the road, too.
    for (const t of [.5,.4137]) {
      const parted=cut(start,0,t)!;
      expect(track.follow(course(parted))!.size).toBe(0);
      expect([track.covers===covers,track.shells===shells,track.guide===guide]).toEqual([true,true,true]);
    }
    for (const next of [setEdge(cut(start,0,.5)!,0,"right",{shoulder:2}),setLevel(start,0,.5,53),patchSection(cut(start,0,.5)!,0,{width:9}),{...start,terrain:{...DEFAULT_TERRAIN,relief:20}},drop(cut(start,0,.5)!,0)]) {
      track.follow(course(next as Layout));
      expect(track.covers===covers).toBe(false);
      track.follow(course(start));
    }
  }
});

test("an edit that another one overtakes leaves nothing behind, wherever it stood",async()=>{
  const track=await ImportedTrack.open(installed()), fresh=await ImportedTrack.open(installed()), {layout}=track;
  const first=course(pull(layout,0,.7,{x:0,y:14})), next=course(setStructure(thirds(layout),1,"bridge"));
  const state=({meshes,covers,shells}:ImportedTrack)=>[...meshes,...covers].map(m=>[m.source.name,m.vertices.map(v=>v+0),m.indices.slice()] as unknown).concat(shells.map(s=>s.name));
  fresh.follow(next);
  const wanted=state(fresh), untouched=track.meshes.map(m=>[m.vertices.slice(),m.indices.slice()]);
  let steps=0;
  for (const work=track.following(first);!work.next().done;) steps++;
  expect(steps).toBeGreaterThan(10);
  for (let stop=1;stop<=steps;stop+=Math.ceil(steps/25)) {
    track.follow(course(layout));
    const work=track.following(first);
    for (let i=0;i<stop;i++) work.next();
    const changed=track.follow(next)!;
    expect(finish(work)).toBeNull();
    expect(state(track)).toEqual(wanted);
    // Whoever draws the track has to hear of every mesh that is not as it was.
    track.meshes.forEach((m,i)=>{ if (m.vertices.some((v,k)=>v!==untouched[i][0][k]) || m.indices.some((v,k)=>v!==untouched[i][1][k])) expect(changed.has(m)).toBe(true); });
  }
});

test("deleted road leaves the opened track and comes back with undo",async()=>{
  const track=await ImportedTrack.open(installed()), {layout}=track, [ground]=track.meshes, before=ground.indices.slice();
  track.follow(course(layout));
  const gap=drop(cut(cut(layout,0,.75)!,0,1/3)!,1), end=drop(cut(layout,0,.5)!,1);
  for (const [plan,middle] of [[gap,100],[end,160]] as const) {
    expect(track.follow(course(plan))!.has(ground)).toBe(true);
    expect(ground.indices).not.toEqual(before);
    const land=track.covers.filter(m=>m.source.name.startsWith("1GRASS_"));
    expect(land.some(({vertices:v})=>Array.from({length:v.length/11},(_,i)=>v[i*11]).some(x=>Math.abs(x-middle)<10))).toBe(true);
    // Whatever an earlier edit moved, the land lies at the height of the ground it takes the place of.
    for (const {vertices:v} of track.covers) for (let i=1;i<v.length;i+=11) expect(v[i]).toBeCloseTo(50,2);
  }
  expect(track.follow(course(layout))!.has(ground)).toBe(true);
  expect(track.covers).toEqual([]);
  expect(ground.indices).toEqual(before);
});

/** Marks and gates of an export: places by name, and along x the middle of each gate mesh that still has a face. */
async function gatesOf(plan:(layout:Layout)=>Layout) {
  const track=await ImportedTrack.open(installed(true)), {out,root}=await exported(track,plan(track.layout));
  const bytes=out[root+"m2l_studio_hill.kn5"], {points}=await readKn5(new Blob([bytes as Uint8Array<ArrayBuffer>]));
  const meshes=(await meshesOf(bytes)).flatMap(({name,corners:c})=>{
    const xs=c.map(p=>p[0]), flat=c.every(p=>p[0]===c[0][0] && p[2]===c[0][2]);
    return /^nocol_(gate|grid)/.test(name) && !flat ? [[name.replace(/_0$/,""),(Math.min(...xs)+Math.max(...xs))/2] as const] : [];
  });
  const route=new TextDecoder().decode(out[root+"data/map2lap_route.txt"]).trim().split("\n").slice(1).map(l=>l.split(" ").map(Number));
  const spans=new Map((await meshesOf(bytes)).map(({name,corners:c})=>[name.replace(/_0$/,""),Math.max(...c.map(p=>p[2]))-Math.min(...c.map(p=>p[2]))]));
  return {spans,at:new Map(points.map(p=>[p.name,p.matrix])),meshes:new Map(meshes),route,ui:JSON.parse(new TextDecoder().decode(out[root+"ui/ui_track.json"]))};
}

test("start, grid and finish stand at the ends of the road, whichever way it is driven now",async()=>{
  const same=await gatesOf(p=>p);
  expect(same.at.get("AC_START_0")![12]).toBe(5);
  expect(same.meshes.get("nocol_gate_band_start")).toBeCloseTo(10.3,3);

  const back=await gatesOf(reverse);
  expect(back.route[0][0]).toBeCloseTo(200,1);
  expect(back.route.at(-1)![0]).toBeCloseTo(0,1);
  // The grid is that of a road drawn in Studio: four cars on 200 m, eight metres each, and the line in front of them.
  expect(back.ui.pitboxes).toBe("4");
  expect(back.at.get("AC_AB_START_L")![12]).toBeCloseTo(168,0);
  expect(back.at.get("AC_AB_FINISH_L")![12]).toBeCloseTo(4,0);
  expect(back.at.get("AC_START_0")![12]).toBeCloseTo(172,0);
  // Cars look down the road, towards smaller x.
  expect(back.at.get("AC_START_0")![8]).toBeCloseTo(-1,2);
  expect(back.at.has("AC_START_9")).toBe(false);
  // The track's own gates go along. The box of a slot that is no more goes away.
  expect(back.meshes.get("nocol_gate_band_start")!).toBeCloseTo(167.7,0);
  expect(back.meshes.get("nocol_gate_band_finish")!).toBeCloseTo(3.7,0);
  expect(back.meshes.has("nocol_grid_0")).toBe(true);
  expect(back.meshes.has("nocol_grid_9")).toBe(false);
});

test("a gate over a wider road spans all of it",async()=>{
  const wide=await gatesOf(p=>patchSection(p,0,{width:16}));
  expect(wide.meshes.get("nocol_gate_band_start")).toBeCloseTo(10.3,2);
  // The line reaches half a metre beyond the asphalt, which is 7 m wide, on both sides. It is not laid a second time.
  expect(wide.spans.get("nocol_gate_band_start")).toBeCloseTo(17,1);
  expect([...wide.spans.keys()].filter(name=>name.includes("gate_band_start"))).toHaveLength(1);
  expect((await gatesOf(p=>p)).spans.get("nocol_gate_band_start")).toBeCloseTo(8,3);
});

test("a shortened road is timed to its new end, and its start stays",async()=>{
  const short=await gatesOf(p=>drop(cut(p,0,.5)!,1));
  expect(short.at.get("AC_START_0")![12]).toBe(5);
  expect(short.at.has("AC_START_9")).toBe(true);
  expect(short.at.get("AC_AB_FINISH_L")![12]).toBeCloseTo(96,0);
  expect(short.meshes.get("nocol_gate_band_finish")!).toBeCloseTo(96.3,0);
  expect(short.route.at(-1)![0]).toBeCloseTo(100,1);
});

test("a route closed to a lap is timed as one",async()=>{
  const lap=await gatesOf(p=>({...add(p,[{x:100,y:150}]),closed:true}));
  for (const name of ["AC_TIME_0_L","AC_TIME_1_R","AC_TIME_2_L","AC_START_0","AC_HOTLAP_START_0"]) expect(lap.at.has(name)).toBe(true);
  for (const name of ["AC_AB_START_L","AC_AB_FINISH_L"]) expect(lap.at.has(name)).toBe(false);
  expect(lap.at.get("AC_TIME_0_L")![12]).toBeCloseTo(0,0);
  expect(lap.meshes.has("nocol_gate_band_finish")).toBe(false);
});

test("a bank or wall over one edge of the road does not tilt its cross slope",()=>{
  // Two percent, the left edge higher, on 21 rows of an 8 m road. A bank covers its right fifth on every second row.
  const shares=[-.85,-.65,-.45,-.25,0,.25,.45,.65,.85], heights=shares.map(o=>Array.from({length:21},(_,i)=>o>.6 && i%2 ? 13 : 10-.02*o*4));
  for (const slope of crossSlopes(shares,heights,Array.from({length:21},()=>4))) expect(slope).toBeCloseTo(.02,6);
  expect(crossSlopes(shares,shares.map(()=>[NaN]),[4])).toEqual([NaN]);
});

/** The hill's road with its middle third cut out as a section of its own. */
const thirds=(plan:Layout)=>cut(cut(plan,0,1/3)!,1,.5)!;

test("road edges of an opened track are exported like those of a drawn one",async()=>{
  const track=await ImportedTrack.open(installed()), edited=setEdge(thirds(track.layout),1,"left",{shoulder:2,surface:"gravel",width:5,kerb:true,barrier:true});
  const {out,root}=await exported(track,edited), meshes=await meshesOf(out[root+"m2l_studio_hill.kn5"]);
  const names=meshes.map(m=>m.name);
  for (const name of [/^1ROAD_studio_edge_shoulder_left/,/^1GRAVEL_studio_edge_gravel_left/,/^1KERB_studio_edge_kerb_left/,/^1WALL_studio/]) expect(names.some(n=>name.test(n))).toBe(true);
  expect(names.some(n=>/right/.test(n))).toBe(false);
  // Everything else is still there, and taking the edges back brings back the very same track.
  expect(names).toEqual(expect.arrayContaining(["1ROAD_ground_0","nocol_bld_0","nocol_bld2_0"]));
  const again=await exported(track,track.layout);
  expect(Buffer.from(again.out[root+"m2l_studio_hill.kn5"]).equals(Buffer.from(await installed().files.get("hill.kn5")!.arrayBuffer()))).toBe(true);
});

test("a section of an opened track becomes a bridge or a tunnel and lies on the ground again",async()=>{
  const track=await ImportedTrack.open(installed()), plan=thirds(track.layout), before=track.meshes.map(m=>[m.vertices.slice(),m.indices.slice()]);
  for (const [kind,parts] of [["bridge",["bridge_deck","bridge_piers"]],["tunnel",["tunnel_lining","tunnel_portals"]]] as const) {
    track.follow(course(setStructure(plan,1,kind)));
    expect(track.shells.map(s=>s.name)).toEqual(expect.arrayContaining([...parts]));
  }
  track.follow(course(plan));
  expect(track.shells).toEqual([]);
  expect(track.covers).toEqual([]);
  track.meshes.forEach((m,i)=>expect([m.vertices,m.indices]).toEqual(before[i] as never));
});

test("the track's own bridges and tunnels are sections, and none of its rows moves",()=>{
  const opened=course(plan), split=withStructures(plan,[[50,90,"bridge"],[90,120,"tunnel"],[300,400,"bridge"]]), road=trace(split);
  expect(split.nodes.map(n=>n.structure)).toEqual([undefined,"bridge","tunnel",undefined,"bridge",undefined]);
  expect(road.sections.map(s=>Math.round(s.s))).toEqual([0,50,90,120,300]);
  const frame=frameOf(opened), rows=moved(frame,course(split)), was=comparison(frame,opened,course(split));
  rows.forEach((v,i)=>expect(v).toBeCloseTo(frame.rows[i],2));
  const surface=ribbon(split,road,profile(split,road)), own:Stretch[]=[[50,90,"bridge"],[90,120,"tunnel"],[300,400,"bridge"]];
  expect(worksOf(surface,was,own).kept.every(Boolean)).toBe(true);
  // One that is changed is built anew as a whole. The others stay.
  const works=worksOf(ribbon(setEdge(split,1,"left",{shoulder:2}),road,profile(split,road)),was,own);
  expect(works.gone).toHaveLength(1);
  expect(works.gone[0][0]).toBeCloseTo(50,1);
  expect(works.gone[0][1]).toBeCloseTo(90,1);
});

test("what stands where road or a strip is built makes room for it, and comes back with undo",async()=>{
  const track=await ImportedTrack.open(installed()), plan=thirds(track.layout), whole=track.meshes[1].indices.slice();
  // The house stands 4 to 16 m beside the asphalt, the car 2 m and the spruce 2 m on the other side.
  const {out,root}=await exported(track,setEdge(plan,1,"both",{surface:"gravel",width:6})), text=(path:string)=>new TextDecoder().decode(out[root+path]);
  for (const i of [1,2]) expect(track.meshes[i].indices.every(v=>v===track.meshes[i].indices[0])).toBe(true);
  expect(track.gone(101,10)).toBe(true);
  expect(text("extension/trees/trees.txt")).toBe("; list\n");
  expect(text("extension/map2lap_parked_cars.lua")).toBe("local placements = [[\n\n]]\nlocal loader = true\n");
  expect(JSON.parse(text("data/map2lap_objects.json")).treefx.trees).toEqual({});
  track.follow(course(plan));
  expect(track.meshes[1].indices).toEqual(whole);
  expect(track.gone(101,10)).toBe(false);
});

test("a start pulled aside takes the grid and the line along",async()=>{
  const {at}=await gatesOf(p=>patch(p,0,{y:8}));
  // The first car stood five metres down the old road. Now it stands on the new one, behind the line.
  const first=at.get("AC_START_0")!, line=at.get("AC_AB_START_L")!;
  expect(first[12]).toBeGreaterThan(20);
  expect(line[12]).toBeGreaterThan(first[12]);
  expect(at.has("AC_START_9")).toBe(false);
});

test("the driven line follows a bend that lies between two of its saved points",async()=>{
  const track=await ImportedTrack.open(installed()), edited=pull(track.layout,0,.8,{x:0,y:6}), {out,root}=await exported(track,edited);
  const route=new TextDecoder().decode(out[root+"data/map2lap_route.txt"]).trim().split("\n").slice(1).map(l=>{ const [x,y]=l.split(" ").map(Number); return {x,y}; });
  for (const p of trace(edited).sections.flatMap(part=>part.samples)) {
    expect(Math.min(...route.slice(1).map((b,i)=>project(p,route[i],b).distance))).toBeLessThan(.3);
  }
});

// Small regular stand-ins for the models, as in the scenery tests.
const bank:ModelSizes=Object.fromEntries([...worldModels("alpine")].map(key=>[key,{size:[5,8,4],bottom:-2,origin:[0,0,0]}]));
const alpine:FastDesign={...DEFAULT_DESIGN,world:"alpine",density:100};
/** What a design puts on the land of an opened track. */
function planted(track:ImportedTrack,design:FastDesign) {
  const sites=terrainSites(track.guide,30,design);
  return scenery(sites,openedGround(sites,track.surroundings(30)),design,bank);
}

test("a design stands on the built land and leaves room for what is there",async()=>{
  const track=await ImportedTrack.open(installed(true)), {layout}=track;
  track.follow(course({...layout,fastDesign:alpine}));
  const items=planted(track,alpine), foot=items.filter(p=>!p.pose && !p.key.startsWith("streets:"));
  expect(items.length).toBeGreaterThan(20);
  // What is neither fitted to the road nor a rail stands on the land, which lies at 50 m here. Its models reach 2 m into it, and the house, the tree and the parked car keep their places.
  for (const p of foot) {
    expect(Math.abs(p.h-50),p.key).toBeLessThan(2*p.scale+1);
    expect(p.x>98 && p.x<110 && p.z>8 && p.z<20).toBe(false);
    expect(Math.hypot(p.x-100,p.z+6)).toBeGreaterThan(1);
  }
  // Without a design, the land is the build's own again.
  track.follow(course(layout));
  expect(track.surroundings(30).triangles.length).toBeGreaterThan(0);
});

test("a design puts its own gates where the track is timed, and the track's come back without it",async()=>{
  const track=await ImportedTrack.open(installed(true)), {layout}=track, gone=()=>track.meshes.filter(m=>/^nocol_gate/.test(m.source.name) && !m.indices.some((v,i)=>i%3===1 && v!==m.indices[i-1])).length;
  track.follow(course({...layout,fastDesign:alpine}));
  expect(track.guide.line?.start).toBeCloseTo(10,0);
  expect(track.guide.line?.finish).toBeCloseTo(190,0);
  expect(gone()).toBe(2);
  track.follow(course({...layout,fastDesign:{...alpine,hidden:["gates"]}}));
  expect(gone()).toBe(0);
  track.follow(course(layout));
  expect(gone()).toBe(0);
});

test("a landform rises beside the road of an opened track, and the road and the house stay",async()=>{
  const track=await ImportedTrack.open(installed()), {layout}=track, heights=()=>track.meshes.concat(track.covers as never).filter(m=>/ground/.test(m.source.name))
    .flatMap(({vertices:v})=>Array.from({length:v.length/11},(_,i)=>[v[i*11+1],Math.abs(v[i*11+2])]));
  track.follow(course({...layout,terrain:{...DEFAULT_TERRAIN,form:"hills",relief:30,width:40,blend:10}}));
  expect(Math.max(...heights().map(([h])=>h))).toBeGreaterThan(51);
  for (const [h,z] of heights()) if (z<=4.01) expect(h).toBeCloseTo(50,2);
  track.follow(course(layout));
  for (const [h] of heights()) expect(h).toBeCloseTo(50,3);
});

test("the models of a design join a track's files, behind those it has already",async()=>{
  const material={name:"leaf",colour:[1,1,1]} as never, one=(name:string)=>kn5([{name,parts:[{position:new Float32Array(9),normal:new Float32Array(9),uv:new Float32Array(6),indices:new Uint32Array([0,1,2]),material}]}] as never,new Map([["solid_255_255_255",new Uint8Array(4)]]));
  const added:Dress={shells:[],walls:[],pictures:new Map(),count:1,script:"loader",config:"[SCRIPT_...]\n",trees:"",plants:[],lights:"[SETTINGS]\n",models:[["extension/map2lap_studio.kn5",one("nocol_studio_0")],
    ["extension/map2lap_studio.json","[[0,0,500]]"],["extension/map2lap_studio_1.json",JSON.stringify([[0,1,2,3,300,[[1]],{room:[1,5,0,0,0]}]])]]};
  const files=(list:[string,BlobPart][])=>new Map(list.map(([path,data])=>[path,new Blob([data])]));
  const fresh=new Map(await joinDesign(files([["extension/ext_config.ini","[TREES]\n"]]),added,false));
  expect(fresh.get("extension/ext_config.ini")).toBe("[TREES]\n\n[SCRIPT_...]\n");
  expect(fresh.get("data/startinglights.ini")).toBe("[SETTINGS]\n");
  // Plants join the list of the track, or bring the first one.
  const line="tree: studio_fir.bin; pos=1.00, 2.00, 3.00; angle=0; size=1.000; width=1.000\n", grown={...added,trees:line,plants:[["extension/trees/studio_fir.bin",new Uint8Array([1])]] as Dress["plants"]};
  const joined=new Map(await joinDesign(files([["extension/ext_config.ini","[TREES]\n"],["extension/trees/trees.txt","; own\n"]]),grown,false,text=>text+"; moved\n"));
  expect(joined.get("extension/trees/trees.txt")).toBe("; own\n; moved\n"+line);
  expect(joined.has("extension/trees/studio_fir.bin")).toBe(true);
  const first=new Map(await joinDesign(files([["extension/ext_config.ini","[A]\n"]]),{...grown,models:[]},false));
  expect(first.get("extension/ext_config.ini")).toBe("[A]\n\n[TREES]\nLIST_0 = trees/trees.txt\n");
  const behind=new Map(await joinDesign(files([["extension/map2lap_studio.kn5",one("nocol_studio_0")],["extension/map2lap_studio.json","[[9,9,100]]"]]),added,true));
  expect([...behind.keys()].sort()).toEqual(["extension/map2lap_studio.json","extension/map2lap_studio.kn5","extension/map2lap_studio_2.json"]);
  expect(JSON.parse(behind.get("extension/map2lap_studio.json") as string)).toEqual([[9,9,100],[0,0,500]]);
  expect(JSON.parse(behind.get("extension/map2lap_studio_2.json") as string)).toEqual([[1,1,2,3,300,[[1]],{room:[1,65541,0,0,0]}]]);
  const read=await readKn5(new Blob([behind.get("extension/map2lap_studio.kn5") as Uint8Array<ArrayBuffer>]));
  expect(read.meshes.map(m=>[m.name,m.material])).toEqual([["nocol_studio_0_0",0],["nocol_studio_1_0",1]]);
  expect(new Set(read.textures.map(t=>t.name)).size).toBe(2);
});

test("edges and structures of a road with a design are whole, with no wall that a drawn road would not get",async()=>{
  const track=await ImportedTrack.open(installed()), piece=cut(cut(track.layout,0,.3)!,1,.5)!;
  for (const world of ["alpine","redwood","morocco"] as const) for (const plan of [setEdge(piece,1,"both",{shoulder:1.5,surface:"gravel",width:4}),setStructure(piece,1,"bridge")]) {
    track.follow(course({...plan,fastDesign:{...alpine,world}}));
    expect(track.shells.length).toBeGreaterThan(1);
    expect(track.shells.map(s=>s.name).filter(name=>name.startsWith("retaining"))).toEqual([]);
    for (const {parts} of track.shells) for (const {position,normal} of parts) expect(position.every(Number.isFinite) && normal.every(Number.isFinite)).toBe(true);
  }
});

test("a track that was drawn in Studio opens as its own drawing, unless its files were changed since",async()=>{
  const drawn={version:1,name:"Ridge",closed:false,width:9,nextId:3,levels:[],nodes:[{id:1,x:0,y:0,curve:{kind:"auto"}},{id:2,x:90,y:0,curve:{kind:"auto"}}]};
  const source=(files:Record<string,string>):TrackSource=>({name:"m2l_studio_ridge",handedOn:new Set(),objects:{},files:new Map(Object.entries(files).map(([path,text])=>[path,new Blob([text])]))});
  const path="data/studio.m2l.json", text=JSON.stringify(drawn);
  expect(await drawingOf(source({[path]:text}))).toMatchObject({name:"Ridge",width:9});
  // One that came from an installed track carries land that its drawing does not describe.
  expect(await drawingOf(source({[path]:JSON.stringify({...drawn,source:"hill"})}))).toBeNull();
  expect(await drawingOf(source({[path]:text,"data/map2lap_editor/edits.json":"{}"}))).toBeNull();
  expect(await drawingOf(source({[path]:"{}"}))).toBeNull();
  expect(await drawingOf(source({}))).toBeNull();
  // The installed file can have been replaced by anything. Check its size before asking for the bytes.
  const large=source({[path]:text}), original=large.files.get(path)!;
  let read=false;
  large.files.set(path,{size:MAX_FILE+1,slice:()=>original,arrayBuffer:()=>{ read=true; return original.arrayBuffer(); }});
  expect(await drawingOf(large)).toBeNull();
  expect(read).toBe(false);
});

test("an opened track goes to Blender with its trees and cars as objects of their own",async()=>{
  const triangle=(texture?:string)=>[{position:new Float32Array([0,0,0,1,0,0,0,0,1]),normal:new Float32Array([0,1,0,0,1,0,0,1,0]),uv:new Float32Array(6),indices:new Uint32Array([0,1,2]),
    material:{name:"paint",texture,cutout:!!texture} as never}], pictures=new Map([["solid_255_255_255",new Uint8Array(1)],["leaf",new Uint8Array(2)]]);
  const cars=kn5([{name:"nocol_m2lcar_3",parts:triangle()},{name:"nocol_m2lcar_3_snow0",parts:triangle()},{name:"nocol_m2lcar_4",parts:triangle()}] as never,pictures);
  const own=kn5Track([{name:"1ROAD_a",parts:triangle("leaf")},{name:"1WALL_a",parts:triangle()}] as never,pictures);
  own.meshes.push({...own.meshes[0],name:"nocol_gone",indices:new Uint16Array([0,0,0])});
  const script="local placements = [[\n3 1 0 0 0 1 0 0 0 1 7 8 9\n3 1 0 0 0 1 0 0 0 1 1 2 3 1\n]]\nholder:loadKN5({filename='map2lap_cars/models.kn5', filter='nocol_m2lcar_' .. v[1] .. '_?'})\n";
  const lists=new Map([["extension/map2lap_parked_cars.lua",script],["extension/trees/trees.txt","; list\ntree: spruce.bin; pos=5.00, 6.00, -7.00; angle=0; size=2; width=1\n"]]);
  const {meshes,sheets}=await blenderParts(own,new Map([["extension/map2lap_cars/models.kn5",new Blob([cars])]]),lists,{picture:()=>Promise.resolve(new Uint8Array(3)),
    model:()=>Promise.resolve({height:1,width:1,lods:[{distance:9,parts:[{diffuse:"d.png",normal_map:null,indices:[0,1,2],pos:[0,0,0,1,0,0,0,1,0],normals:[0,0,1,0,0,1,0,0,1],uv:[0,0,0,0,0,0]}]}]})});
  // Neither the invisible wall, the empty mesh nor the snow of the winter shows.
  expect(meshes.map(m=>[m.name,m.parts.length,m.matrices && [...m.matrices.slice(12,15)]])).toEqual([["1ROAD_a_0",1,undefined],["parked_cars 3",1,[7,8,9]],["tree spruce",1,[5,6,-7]]]);
  expect(meshes[1].matrices).toHaveLength(32);
  expect(meshes[2].matrices![5]).toBe(2);
  expect([...sheets].map(([key,{alpha}])=>[key,alpha])).toContainEqual(["studio_leaf.png",true]);
  expect(sheets.has(meshes[2].parts[0].material.texture!)).toBe(true);
});

test("a later preview edit cannot change the road, lists or shells already being exported",async()=>{
  const track=await ImportedTrack.open(installed()), {layout}=track;
  const edited=setEdge(pull(layout,0,.7,{x:0,y:14}),0,"left",{shoulder:2,surface:"gravel",width:5});
  for (const [from,to] of [[edited,layout],[layout,edited]]) {
    const expected=await exported(track,from);
    const writing=exported(track,from);
    track.follow(course(to));
    const {out,root}=await writing;
    for (const path of ["m2l_studio_hill.kn5","data/map2lap_route.txt","data/studio.m2l.json","data/map2lap_objects.json",
      "extension/map2lap_parked_cars.lua","extension/trees/trees.txt"]) {
      expect([path,Buffer.from(out[root+path]).equals(Buffer.from(expected.out[root+path]))]).toEqual([path,true]);
    }
    expect(track.guide.length).toBeCloseTo(trace(to).length);
  }
});

test("export uses the current grandstand choice even when the opened road is reused",async()=>{
  const track=await ImportedTrack.open(installed());
  for (const hidden of [false,true,false]) {
    const plan:Layout={...track.layout,fastDesign:alpine,looks:{stand:"alpine",...hidden && {noStand:true}}};
    let shown:boolean|undefined;
    await exported(track,plan,async dressing=>{ shown=!dressing.noStand; return null; });
    expect(shown).toBe(!hidden);
  }
});
