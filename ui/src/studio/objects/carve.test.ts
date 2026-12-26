import {expect,test} from "bun:test";
import {trackScene} from "../export/scene";
import {DEFAULT_TERRAIN} from "../landscape";
import {add,blank} from "../layout";
import type {Kit, Part} from "../model";
import type {Ground} from "../scenery";
import type {TerrainSites} from "../terrain";
import {sitesOf} from "./generated";
import {attachScene,initialScenery} from "./initial";
import {objectPlacer} from "./place";
import {decodeScenery,packScene} from "./sceneryResource";

const hash="a".repeat(64);
function strip(h=0):Part {
  return {position:Float32Array.of(-12,h,-1,-12,h,1,12,h,1,12,h,-1),normal:Float32Array.from({length:12},(_,i)=>Number(i%3===1)),
    indices:Uint32Array.of(0,1,2,0,2,3),uv:Float32Array.of(0,0,0,1,24,1,24,0),material:{name:"Bricks"}};
}
function lane(x:number,h=0) {
  return {points:[{x:x-2,h,z:-20},{x:x+2,h,z:-20},{x:x-2,h,z:20},{x:x+2,h,z:20}],lanes:[]} as unknown as TerrainSites;
}
async function project(before=lane(-2),part=strip()) {
  const kit:Kit={models:{},sheets:{}};
  const source=await decodeScenery(hash,packScene({
    models:[{name:"Sidewalk",role:"walk",layer:"props",parts:[part],hulls:{kerb:[strip(-.1)],wall:[strip(.5)],gravel:[strip(-.2)]}}],
    sheets:{},keys:Uint32Array.of(0,0,0,0),poses:Float32Array.of(
      0,0,0,0,1,0,0,1, 0,10,0,0,1,0,0,1, 0,-10,0,0,1,0,0,1, 0,0,40,0,1,0,0,1)
  },before.points));
  await attachScene(kit,hash,async()=>source);
  return {kit,key:source.refs[0].key,items:(road=before)=>initialScenery(kit,hash,undefined,[],undefined,road)};
}
function area({position:p,indices:t}:Part) {
  let total=0;
  for(let i=0;i<t.length;i+=3) {
    const a=3*t[i],b=3*t[i+1],c=3*t[i+2];
    total+=Math.abs((p[b]-p[a])*(p[c+2]-p[a+2])-(p[b+2]-p[a+2])*(p[c]-p[a]))/2;
  }
  return total;
}

test("a new road takes only the newly covered portion of the visual and every collision surface",async()=>{
  const {items,kit,key}=await project();
  const original=items(),moved=items(lane(0));
  const cut=moved[0].fitted;
  expect(cut).toBeDefined();
  const {ready,hulls}=cut!;
  for(const part of [ready![0],hulls!.kerb![0],hulls!.wall![0],hulls!.gravel![0]]) {
    expect(area(part)).toBeCloseTo(44,4);
    for(let i=0;i<part.position.length;i+=3) {
      const x=part.position[i];
      expect(x<=1e-5 || x>=2-1e-5).toBe(true);
      expect(part.uv[2*i/3]).toBeCloseTo(x+12,4);
    }
  }
  for(const i of [1,2,3]) expect(moved[i]).toBe(original[i]);
  expect(sitesOf(moved)).toEqual(sitesOf(original));
  expect(items()).toBe(original);
  expect(kit.models[key].ready![0].position).toEqual(strip().position);
});

test("walls are cut in three dimensions and an overpass leaves the lower sidewalk intact",async()=>{
  const wall={...strip(),position:Float32Array.of(-12,0,0,-12,3,0,12,3,0,12,0,0)};
  const {items}=await project(lane(-30),wall);
  const original=items();
  expect(items(lane(0,8))[0]).toBe(original[0]);
  const visible=items(lane(0))[0].fitted!.ready![0];
  const p=visible.position,t=visible.indices;
  expect(visible.indices.length).toBeGreaterThan(0);
  for(let i=0;i<t.length;i+=3) {
    const xs=[p[t[i]*3],p[t[i+1]*3],p[t[i+2]*3]];
    expect(Math.max(...xs)<=-2+1e-5 || Math.min(...xs)>=2-1e-5).toBe(true);
  }
});

test("an adopted strip and an initial placement share the same clearance, including a pit lane",async()=>{
  const {kit,key,items}=await project(lane(-30));
  const sites={...lane(-30),lanes:[{own:lane(0).points}]} as unknown as TerrainSites;
  const mesh={positions:strip().position,triangles:strip().indices,distances:new Float32Array(4),verges:[]} as unknown as Ground;
  const [picked]=items(sites);
  const {items:[own]}=objectPlacer(sites,mesh,kit.models)({models:[{id:key,name:"Walk"}],rows:[[1,0,0,0,0,0,1]]});
  expect(area(own.fitted!.ready![0])).toBeCloseTo(40,4);
  expect(own.fitted!.ready![0]).toEqual(picked.fitted!.ready![0]);
});

test("an unchanged lane keeps its original overlaps while a distant lane is edited",async()=>{
  // The reference stores the road at Float32 precision. A fractional endpoint exercises that boundary.
  const before=lane(.00000123);
  const {items}=await project(before);
  const withPit={...before,lanes:[{own:lane(42).points}]} as unknown as TerrainSites;
  expect(items(withPit)[0]).toBe(items()[0]);
});

test("road seams do not leave zero-area collision triangles after quantizing cut vertices",async()=>{
  const {items}=await project(lane(-30));
  const tilted=lane(10-1e-8);
  const {ready,hulls}=items(tilted)[0].fitted!;
  for(const part of [ready![0],hulls!.kerb![0]]) {
    for(let i=0;i<part.indices.length;i+=3) expect(area({...part,indices:part.indices.subarray(i,i+3)})).toBeGreaterThan(0);
  }
});


test("the upper and lower boundaries follow a banked road rather than a single height",async()=>{
  const {items}=await project(lane(-30));
  const across=lane(0);
  for (const point of across.points) point.h=point.x;
  const cut=items(across)[0].fitted!;
  // At height zero the strip clears the deck once the bank rises by 1.2 m.
  expect(area(cut.ready![0])).toBeCloseTo(48-2*3.2,4);
  expect(area(cut.hulls!.wall![0])).toBeCloseTo(48-2*3.7,4);
});

test("AC and Blender see the same two remaining ends and AC clips the kerb too",async()=>{
  const {kit}=await project(lane(-30));
  const plan=add({...blank(),width:4,looks:{gate:"none"},terrain:DEFAULT_TERRAIN,resources:{scenery:hash}},[{x:0,y:-20},{x:0,y:20}]);
  for (const kind of ["ac","glb"] as const) {
    const strips=trackScene(plan,kit,8,kind).meshes.filter(m=>m.name==="Sidewalk");
    const cut=strips.find(m=>m.parts[0].indices.length>6)!;
    expect(area(cut.parts[0])).toBeCloseTo(40,4);
    if (kind==="ac") expect(area(cut.hulls!.kerb![0])).toBeCloseTo(40,4);
  }
});
