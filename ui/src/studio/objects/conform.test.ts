import {expect,test} from "bun:test";
import {footprint} from "../footprint";
import {add,blank} from "../layout";
import {trackScene} from "../export/scene";
import {DEFAULT_TERRAIN} from "../landscape";
import {encodeTile} from "../measured/map";
import {freshTile,TILE} from "../sculpt/relief";
import {fittedKit} from "./conform";
import type {Kit,Part} from "../model";
import {heightChange,type Ground,type HeightChange,type Placement} from "../scenery";
import {packScenery} from "../sceneryBatches";
import type {TerrainSites} from "../terrain";
import {adopt,clearOf,sitesOf} from "./generated";
import {attachScene,initialScenery} from "./initial";
import {objectPlacer,standings} from "./place";
import {decodeScenery,packScene,type SceneModel} from "./sceneryResource";

const hash="a".repeat(64),limit=footprint([{x:0,z:0,h:0}],5);
function strip(h=0):Part {
  return {position:Float32Array.of(-12,h,-1,-12,h,1,12,h,1,12,h,-1),normal:Float32Array.from({length:12},(_,i)=>Number(i%3===1)),
    indices:Uint32Array.of(0,1,2,0,2,3),uv:Float32Array.of(0,0,0,1,24,1,24,0),material:{name:"Bricks"}};
}
const pose=(x:number,yaw=0,scale=1,tilt=0,lean=0)=>[x,8,0,yaw,scale,tilt,lean,1];
async function project(meta:Partial<SceneModel>={},poses=[pose(8),pose(50)],surface=strip()) {
  const kit:Kit={models:{},sheets:{}};
  const source=await decodeScenery(hash,packScene({models:[{name:"Sidewalk",role:"walk",layer:"props",...meta,
    parts:[surface],hulls:{kerb:[strip(-.1)],wall:[strip(.5)],gravel:[strip(-.2)]}}],sheets:{},
    keys:new Uint32Array(poses.length),poses:Float32Array.from(poses.flat())}));
  await attachScene(kit,hash,async()=>source);
  const items=(change?:HeightChange,cut=false)=>initialScenery(kit,hash,undefined,[],change,cut ? {limit} as TerrainSites : undefined);
  const key=source.refs[0].key;
  return {kit,key,items};
}

test("a stroke away from the trim reuses the fitted mesh without rechecking all its vertex heights",async()=>{
  const {kit,items}=await project();
  const first=items(undefined,true);
  expect(items(undefined,true)[0]).toBe(first[0]);
  const sites={measured:true,triangles:Uint32Array.of(0,1,2),base:Float32Array.of(8,8,8),bedStart:3} as TerrainSites;
  const mesh={positions:Float32Array.of(100,9,10,101,8,10,100,8,11)} as Ground;
  let calls=0;
  const change=heightChange(sites,mesh)!;
  const count=Object.assign((x:number,z:number)=>{calls++;return change(x,z);},change);
  const next=items(count,true);
  expect(next[0]).toBe(first[0]);
  expect(calls).toBe(0);
  expect(fittedKit(kit,first).models[first[0].key]).toBe(next[0].fitted!);
  expect(items(x=>x<0 ? 1 : 0,true)[0]).not.toBe(next[0]);
  expect(items(undefined,true)[0]).toBe(first[0]);
  expect(items()[0].fitted).toBeUndefined();
});

test("a local edit keeps the authored normals elsewhere in the same model",async()=>{
  const part=strip();
  part.indices=Uint32Array.of(0,1,2,3,4,5);
  part.position=Float32Array.of(-12,0,-1,-12,0,1,-10,0,1,12,0,-1,12,0,1,14,0,1);
  part.normal=Float32Array.of(0,1,0,0,1,0,0,1,0,0,.8,.6,0,.8,.6,0,.8,.6);
  part.uv=new Float32Array(12);
  const {items}=await project({},[pose(0)],part);
  const edited=items(x=>x<-11 ? 2 : 0)[0].fitted!.ready![0];
  expect(edited.normal[0]).toBeGreaterThan(0);
  expect(edited.normal.subarray(9)).toEqual(part.normal.subarray(9));
});

test("a strip takes the height difference at each vertex, keeping the visible and collision offsets",async()=>{
  for (const meta of [{role:"walk"},{role:"guard"},{role:"rail"},...["fence","retaining wall","parapet","guardrail"].map(variant=>({variant,role:undefined}))] as Partial<SceneModel>[]) {
    const {kit,key,items}=await project(meta);
    const original=items(),edited=items(x=>x<0 ? 2 : null);
    expect(edited[0].key).not.toBe(key);
    expect(edited[0].ref).toBe(key);
    const model=fittedKit(kit,edited).models[edited[0].key],{wall,kerb,gravel}=model.hulls!;
    for (const [part,h] of [[model.ready![0],0],[wall![0],.5],[kerb![0],-.1],[gravel![0],-.2]] as const) {
      expect(part.position[1]).toBeCloseTo(2+h,5);
      expect(part.position[10]).toBeCloseTo(h,5);
      expect(part.uv).toEqual(strip().uv);
      expect(part.normal[0]).toBeGreaterThan(0);
    }
    expect(edited[1]).toBe(original[1]);
    expect(sitesOf(edited)).toEqual(sitesOf(original));
    expect(items()).toBe(original);
    expect(kit.models[key].ready![0].position).toEqual(strip().position);
    expect(Object.keys(kit.models)).toEqual([key]);
  }
});

test("clip every face crossing the boundary, even with its pivot and all three corners outside",async()=>{
  const {items}=await project();
  const cut=items(x=>x*.1,true),all=sitesOf(cut);
  expect(clearOf(cut,all,{},{})).toEqual([cut[0]]);
  const {ready,hulls}=cut[0].fitted!;
  for (const {position,uv} of [ready![0],hulls!.kerb![0],hulls!.wall![0],hulls!.gravel![0]]) {
    for (let i=0;i<position.length;i+=3) {
      const x=position[i]+8;
      expect(limit.inside(x,position[i+2],-1e-5)).toBe(true);
      expect(uv[i/3*2]).toBeCloseTo(x+4,5);
    }
  }
  expect(cut[1].hidden).toBe(true);
  expect(items()).toHaveLength(2);
});

test("a house, tree, water or privately named model remains rigid and follows its pivot",async()=>{
  for (const meta of [{role:"water"},{role:undefined,building:true},{role:undefined,tree:{name:"birch",width:1}},{role:undefined,name:"Fence"}] as Partial<SceneModel>[]) {
    const {items,key}=await project(meta);
    expect(items(x=>x/2)[0]).toMatchObject({key,h:12});
    expect(items(undefined,true)[0].hidden).toBe(true);
  }
});

test("a street under the centre of a sidewalk never locks the visible ends in the picker",async()=>{
  const {kit,key,items}=await project({},[pose(0)]);
  const sites={points:[{x:-3,h:8,z:-5},{x:3,h:8,z:-5},{x:-3,h:8,z:5},{x:3,h:8,z:5}],lanes:[]} as unknown as TerrainSites;
  const mesh={positions:Float32Array.of(-12,8,-2,-12,8,2,12,8,2,12,8,-2),triangles:strip().indices,
    distances:Float32Array.of(-1,-1,-1,-1),verges:[]} as unknown as Ground;
  const [picked]=standings(items(),sitesOf(items()),sites,mesh,kit.models);
  expect(picked).toMatchObject({loose:true,id:key});
});

test("hand-placed strips also sample the original relief when a design keeps the land",async()=>{
  const {kit,key}=await project({},[pose(0)]);
  const sites={points:[],lanes:[],measured:true,triangles:strip().indices,base:Float32Array.of(8,8,8,8),bedStart:6} as unknown as TerrainSites;
  const mesh={positions:Float32Array.of(-12,11,-1,-12,11,1,12,8,1,12,8,-1),triangles:strip().indices,
    distances:Float32Array.of(1,1,1,1),verges:[]} as unknown as Ground;
  const {items:[placed]}=objectPlacer(sites,mesh,kit.models)({models:[{id:key,name:"Sidewalk"}],rows:[[1,0,0,0,0,0,1]]});
  expect(placed.h).toBe(8);
  expect(placed.fitted?.ready?.[0].position[1]).toBe(3);
  expect(placed.fitted?.ready?.[0].position[7]).toBe(0);
});

test("an adopted strip retains its model and its clipped end when the pivot lies outside",async()=>{
  const {kit,key,items}=await project();
  const sites={points:[],lanes:[],limit} as unknown as TerrainSites;
  const mesh={positions:Float32Array.of(-5,8,-5,-5,8,5,5,8,5,5,8,-5),triangles:strip().indices,
    distances:Float32Array.of(1,1,1,1),verges:[]} as unknown as Ground;
  const plan=items(undefined,true),all=sitesOf(plan),[picked]=standings(plan,all,sites,mesh,kit.models);
  expect(picked.loose).toBe(true);
  const {plan:next}=adopt(blank(),[{...picked,number:-1}])!;
  expect(next.objects!.models[0].id).toBe(key);
  expect(clearOf(plan,all,next,kit.models)).toHaveLength(0);
  const place=objectPlacer(sites,mesh,kit.models);
  const visible=place(next.objects!);
  expect(visible.items).toHaveLength(1);
  expect(visible.hidden[0]).toBe(0);
  expect(visible.items[0].h).toBeCloseTo(8);
  expect(visible.items[0].shade).toBeUndefined();
  expect(place({...next.objects!,rows:[[1,0,50,0,0,0,1]]}).hidden[0]).toBe(1);
  expect(place(next.objects!).items[0]).toEqual(visible.items[0]);
});

function world(p:Placement,m:Float32Array) {
  return (position:Float32Array,i:number)=>{
    const at=(k:number)=>m[k]*position[i]+m[4+k]*position[i+1]+m[8+k]*position[i+2];
    return {x:p.x+at(0),h:p.h+at(1),z:p.z+at(2)};
  };
}

test("the bounds for visibility follow the remaining end, not the original foot",async()=>{
  const {items,kit}=await project();
  const [cut]=items(undefined,true);
  const {cells:[cell]}=packScenery([cut],fittedKit(kit,[cut]).models).batches[0];
  expect(limit.inside(cell.x,cell.z,0)).toBe(true);
  for (const {position} of cut.fitted!.ready!) for (let i=0;i<position.length;i+=3) {
    expect(Math.hypot(position[i]+cut.x-cell.x,position[i+1]+cut.h-cell.h,position[i+2]+cut.z-cell.z)).toBeLessThan(cell.radius);
  }
});

test("changing a tilted, rotated and scaled copy affects the world height alone",async()=>{
  const {kit,items}=await project({},[pose(0,.35,1.3,-.25,.12),pose(1,.7,.9)]);
  const change=(x:number,z:number)=>.5*x-z*.3;
  const before=items(undefined,true),after=items(change,true),bank=fittedKit(kit,after).models;
  expect(after[0].key).not.toBe(after[1].key);
  for (const [k,p] of after.entries()) {
    const m=packScenery([p],bank).batches[0].matrices,read=world(p,m);
    const left=before[k].fitted!.ready![0].position,right=bank[p.key].ready![0].position;
    for (let i=0;i<left.length;i+=3) {
      const a=read(left,i),b=read(right,i);
      expect(limit.inside(a.x,a.z,-.00001)).toBe(true);
      expect(b.x).toBeCloseTo(a.x,5);
      expect(b.z).toBeCloseTo(a.z,5);
      expect(b.h-a.h).toBeCloseTo(change(a.x,a.z),5);
    }
  }
});

test("the landscape and the same author-owned strip use the edited end in AC and Blender, then undo",async()=>{
  const {kit,key,items}=await project({},[[4,8,25,Math.PI/2,1,0,0,1]]);
  const tile=encodeTile({x:0,z:9,across:4,down:4,step:2,values:new Float32Array(25).fill(8),
    faces:new Uint8Array(16).fill(3),edges:new Float32Array(),triangles:new Uint32Array()});
  const all=add({...blank(),width:4,heightMap:{tiles:[tile]},resources:{scenery:hash},looks:{gate:"none"}},[{x:-60,y:0},{x:60,y:0}]);
  const brush=freshTile();
  for (let z=12;z<=14;z++) for (let x=2;x<=6;x++) { brush.w[z*TILE+x]=255; brush.d[z*TILE+x]=11; }
  const edited={...all,terrain:{...DEFAULT_TERRAIN,width:20,widthEdited:true as const},sculpt:{tiles:{"0,0":brush}}};
  const moved=adopt(edited,[{id:key,number:-1,pose:{x:4,y:25,turn:90,raise:0,scale:1}}])!.plan;
  for (const kind of ["ac","glb"] as const) {
    const show=(plan:typeof all)=>trackScene(plan,kit,8,kind).meshes.find(m=>m.name==="Sidewalk")!;
    const original=show(all);
    for (const next of [edited,moved]) {
      const mesh=show(next);
      expect(mesh.matrices!).toEqual(original.matrices!);
      const points=(part:Part)=>Array.from(part.indices,i=>world(items()[0],mesh.matrices!)(part.position,3*i));
      const vertices=points(mesh.parts[0]);
      expect(Math.max(...vertices.map(v=>v.h))).toBeCloseTo(11,4);
      expect(Math.max(...vertices.map(v=>v.z))).toBeCloseTo(22,4);
      if (kind==="ac") {
        expect(Math.max(...points(mesh.hulls!.kerb![0]).map(v=>v.h))).toBeCloseTo(10.9,4);
        expect(Math.max(...points(mesh.hulls!.wall![0]).map(v=>v.z))).toBeCloseTo(22,4);
      }
    }
    expect(show(all)).toEqual(original);
    expect(Object.keys(kit.models)).toEqual([key]);
  }
});
