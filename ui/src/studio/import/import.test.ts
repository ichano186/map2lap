import {expect,test} from "bun:test";
import {ribbon} from "../road";
import {trace,split,patch,patchSection,type Layout} from "../layout";
import {pull} from "../bends";
import {cut, drop} from "../cut";
import {troubles} from "../joints";
import {profile,setLevel} from "../profile";
import {frameOf,locator,moved,shift,type Course} from "./deform";
import {calmHeights, roundLine} from "./line";
import {readKn5} from "./kn5Read";
import {ImportedTrack, ownsPoint} from "./track";
import type {TrackSource} from "./files";
import {unzipSync} from "fflate";
import {kn5} from "../export/kn5";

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
function installed():TrackSource {
  const material={name:"road",colour:[1,1,1]} as never, position:number[]=[], indices:number[]=[];
  for (let i=0;i<=20;i++) for (const z of [-40,-4,4,40]) position.push(i*10,50,z);
  for (let i=0;i<20;i++) for (let j=0;j<3;j++) { const a=i*4+j; indices.push(a,a+1,a+4,a+4,a+1,a+5); }
  const part=(position:number[],indices:number[])=>({position:new Float32Array(position),indices:new Uint32Array(indices),material,
    normal:new Float32Array(position.map((_,i)=>i%3===1 ? 1 : 0)),uv:new Float32Array(position.length/3*2)});
  const house=part([98,50,8, 104,50,8, 98,56,14],[0,1,2]), roof=part([98,56,8, 104,56,14, 110,56,20],[0,1,2]);
  const bytes=kn5([{name:"1ROAD_ground",parts:[part(position,indices)]},{name:"nocol_bld",parts:[house]},{name:"nocol_bld2",parts:[roof]}] as never,
    new Map([["solid_255_255_255",new Uint8Array(4)]]));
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
async function exported(track:ImportedTrack,plan:Layout) {
  const nothing=()=>{}, before=globalThis.OffscreenCanvas;
  class Canvas {
    constructor(readonly width:number,readonly height:number) {}
    getContext() { return new Proxy({canvas:this} as object,{get:(_,key)=>key==="canvas" ? this : key==="createLinearGradient" ? ()=>({addColorStop:nothing}) : nothing,set:()=>true}); }
    convertToBlob() { return Promise.resolve(new Blob(["png"])); }
  }
  globalThis.OffscreenCanvas=Canvas as never;
  try {
    const {road,elevation}=course(plan), {file,name}=await track.export(plan,ribbon(plan,road,elevation),elevation,nothing);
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
  const source=installed(), original=new Uint8Array(await source.files.get("hill.kn5")!.arrayBuffer()), track=await ImportedTrack.open(source);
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
  expect(saved.length).toBe(original.length);
  const read=await readKn5(new Blob([saved as Uint8Array<ArrayBuffer>]));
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
  track.at(...track.anchorOf(103,13),out3);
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

test("the same first point number opens the same road again, so a kept draft finds its track",async()=>{
  const {layout}=await ImportedTrack.open(installed()), again=await ImportedTrack.open(installed(),layout.nodes[0].id);
  expect(again.layout).toEqual(layout);
  // The mark of the build comes from its files. A computed length differs in its last digits between two browsers, and another road
  // can be just as long.
  const other=installed(), text="anchor 46.6 14.3\n0 0\n0 100\n0 200\n";
  other.files.set("data/map2lap_route.txt",new Blob([text]) as never);
  const rebuilt=await ImportedTrack.open(other);
  expect(rebuilt.road).not.toBe(again.road);
  expect(again.road).toBe((await ImportedTrack.open(installed())).road);
  // The first point can go once the road is cut. The rest still belongs to the track.
  const two=cut(layout,0,.5)!;
  expect(ownsPoint(layout.nodes[0].id,{...two,nodes:two.nodes.slice(1,2)})).toBe(true);
  expect(ownsPoint(layout.nodes[0].id,plan)).toBe(false);
});

test("deleted road leaves the opened track and comes back with undo, and is not exported half done",async()=>{
  const track=await ImportedTrack.open(installed()), {layout}=track, [ground]=track.meshes, before=ground.indices.slice();
  track.follow(course(layout));
  const gap=drop(cut(cut(layout,0,.75)!,0,1/3)!,1), end=drop(cut(layout,0,.5)!,1);
  for (const [plan,middle] of [[gap,100],[end,160]] as const) {
    expect(track.shortened(course(plan))).toBe(true);
    expect(track.follow(course(plan))!.has(ground)).toBe(true);
    expect(ground.indices).not.toEqual(before);
    const land=track.covers.filter(m=>m.source.name.startsWith("1GRASS_"));
    expect(land.some(({vertices:v})=>Array.from({length:v.length/11},(_,i)=>v[i*11]).some(x=>Math.abs(x-middle)<10))).toBe(true);
    // Whatever an earlier edit moved, the land lies at the height of the ground it takes the place of.
    for (const {vertices:v} of track.covers) for (let i=1;i<v.length;i+=11) expect(v[i]).toBeCloseTo(50,2);
    const {road,elevation}=course(plan);
    expect(track.export(plan,ribbon(plan,road,elevation),elevation,()=>{})).rejects.toThrow("deleted road");
  }
  expect(track.follow(course(layout))!.has(ground)).toBe(true);
  expect(track.covers).toEqual([]);
  expect(ground.indices).toEqual(before);
  expect(track.shortened(course(layout))).toBe(false);
});
