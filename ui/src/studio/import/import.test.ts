import {expect,test} from "bun:test";
import {trace,split,patch,type Layout} from "../layout";
import {profile,setLevel} from "../profile";
import {frameOf,locator,moved,shift,type Course} from "./deform";
import {readKn5} from "./kn5Read";
import {ImportedTrack} from "./track";
import type {TrackSource} from "./files";
import {unzipSync} from "fflate";
import {kn5} from "../export/kn5";

const plan:Layout={version:1,name:"t",closed:false,width:8,nextId:104,levels:[{node:101,t:0,h:10},{node:102,t:0,h:12},{node:103,t:0,h:10}],
  nodes:[{id:101,x:0,y:0,curve:{kind:"line"}},{id:102,x:200,y:0,curve:{kind:"line"}},{id:103,x:400,y:0,curve:{kind:"line"}}]};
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
  const edited=setLevel(plan,1,0,17);
  for (const z of [-5,0,4]) expect(at(edited,200,z)[1]).toBeCloseTo(5,1);
  const beside=at(edited,200,12)[1];
  expect(beside).toBeGreaterThan(0);
  expect(beside).toBeLessThan(5);
  expect(at(edited,200,30)).toEqual([0,0,0]);
  expect(at(edited,0,0)[1]).toBeCloseTo(0,5);
});

test("moving a point carries its cross section sideways",()=>{
  const [x,,z]=at(patch(plan,1,{y:6}),200,0);
  expect(x).toBeCloseTo(0,1);
  expect(z).toBeCloseTo(6,1);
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
  return {name:"hill",objects:{t_0_0:{kinds:["house"],at:[[101,50,10]],parents:[-1],faces:[[[1,0,1],[2,0,1]]],with:{}}},
    files:new Map([file("hill.kn5",bytes),file("data/map2lap_route.txt","anchor 46.6 14.3\n0 0\n100 0\n200 0\n"),file("models.ini","FILE=hill.kn5"),
      file("extension/trees/trees.txt","; list\ntree: spruce.bin; pos=100.00, 50.00, -6.00; angle=1; size=0.5; width=1")])};
}

test("an installed track becomes an editable road, and an edit moves ground, whole objects and trees into the exported copy",async()=>{
  const source=installed(), original=new Uint8Array(await source.files.get("hill.kn5")!.arrayBuffer()), track=await ImportedTrack.open(source);
  const {layout}=track, road=trace(layout);
  expect(layout.closed).toBe(false);
  expect(road.length).toBeCloseTo(200);
  expect(profile(layout,road).at(100).height).toBeCloseTo(50,2);
  expect(track.follow(course(layout))!.size).toBe(0);
  const raised=setLevel(layout,0,.5,56);
  expect(track.follow(course(raised))!.size).toBe(3);
  const {file,name}=await track.export(()=>{});
  expect(name).toBe("hill_studio.zip");
  const out=unzipSync(new Uint8Array(await file.arrayBuffer())), root="content/tracks/hill_studio/";
  const saved=out[root+"hill_studio.kn5"];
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
  const tree=/pos=\S+ ([\d.]+)/.exec(new TextDecoder().decode(out[root+"extension/trees/trees.txt"]))!;
  expect(Number(tree[1])).toBeGreaterThan(54);
  expect(new TextDecoder().decode(out[root+"models.ini"])).toBe("FILE=hill_studio.kn5");
  expect(track.follow(course(layout))!.size).toBe(3);
  expect(track.follow({...course(plan)})).toBeNull();
});

test("the same first point number opens the same road again, so a kept draft finds its track",async()=>{
  const {layout}=await ImportedTrack.open(installed()), again=await ImportedTrack.open(installed(),layout.nodes[0].id);
  expect(again.layout).toEqual(layout);
});
