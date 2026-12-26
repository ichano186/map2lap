import {expect,test} from "bun:test";
import {packResource,unpackResource} from "../files/resources";
import type {Part} from "../model";
import {decodeScenery,packScene,scenePlacement,type SceneModel} from "./sceneryResource";

const id="a".repeat(64), tile=()=>new Blob([Uint8Array.of(0,255,1,7)],{type:"image/png"});
const part=():Part=>({position:Float32Array.of(0,-2,0,1,-1,1,1,2,-1),normal:Float32Array.of(0,1,0,0,1,0,0,1,0),
  uv:Float32Array.of(0,0,0,1,1,1),indices:Uint32Array.of(0,1,2),material:{name:"House",texture:"wall",night:{kind:"windows",mask:"glass"}}});
const model=():SceneModel=>({name:"House",layer:"buildings",variant:"town",building:true,parts:[part()],hulls:{wall:[part()],gravel:[part()]}});
const sheets={wall:tile(),glass:tile()};
const places={keys:Uint32Array.of(0,0),poses:Float32Array.of(10,8,7,0,1,0,0,1,30,4,50,.6,1.7,.1,.2,1)};

test("a project model keeps real geometry, collision, its own pictures and its editable instances",async()=>{
  const blob=packScene({models:[model()],sheets,...places});
  const read=await decodeScenery(id,blob);
  const {key}=read.refs[0];
  expect(read.refs[0]).toMatchObject({name:"House",key,id:key,layer:"buildings",variant:"town"});
  expect(read.poses).toEqual(places.poses);
  expect(read.keys).toEqual(places.keys);
  const house=read.models[key], wall=house.ready![0];
  expect(house.size).toEqual([1,4,2]);
  expect(house.bottom).toBe(-2);
  expect(house.middle).toEqual([.5,0,0]);
  expect(house.guest).toMatchObject({solid:true,building:true,missing:false});
  expect(house.hulls!.wall![0].indices).toEqual(part().indices);
  expect(house.hulls!.gravel![0].normal).toEqual(part().normal);
  expect(wall.position).toEqual(part().position);
  expect(wall.uv).toEqual(part().uv);
  expect(wall.normal).toEqual(part().normal);
  expect(wall.indices).toEqual(part().indices);
  expect(wall.material.night?.kind).toBe("windows");
  expect(wall.material.night?.mask).not.toBe(wall.material.texture);
  for (const name of [wall.material.texture,wall.material.night?.mask])
    expect(await read.sheets[name!].arrayBuffer()).toEqual(await tile().arrayBuffer());
  expect(scenePlacement(read,0)).toEqual({key,layer:"buildings",x:10,h:8,z:7,scale:1,yaw:0});
  const pose=scenePlacement(read,1).pose!;
  expect(pose.slice(12)).toEqual([30,4,50,1]);
  expect(Math.hypot(...pose.slice(0,3))).toBeCloseTo(1.7);
  const next=await decodeScenery("b".repeat(64),blob);
  expect(next.refs[0].key).not.toBe(key);
  expect(Object.keys(next.sheets)[0]).not.toBe(Object.keys(read.sheets)[0]);
});

test("a library model keeps only its ID while a tree variant preserves the trunk pivot and real width",async()=>{
  const models:SceneModel[]=[{name:"Car",layer:"props",library:"map2lap/blue_car"},
    {name:"Birch",tree:{name:"birch",width:.8},layer:"vegetation",parts:[part()]}];
  const read=await decodeScenery(id,packScene({models,sheets,...places,keys:Uint32Array.of(0,1)}));
  expect(read.refs[0].id).toBe("map2lap/blue_car");
  expect(read.refs[0].key).toBe("own/map2lap/blue_car");
  expect(read.models[read.refs[0].key]).toBeUndefined();
  expect(read.models[read.refs[1].key].tree).toEqual(models[1].tree!);
  expect(read.refs[1].key.startsWith("tree/")).toBe(true);
});

test("corrupt project packs cannot point outside the model bank or into a library URL",async()=>{
  const load=(m:SceneModel,keys=places.keys)=>async()=>decodeScenery(id,packScene({models:[m],sheets,...places,keys}));
  await expect(load(model(),Uint32Array.of(0,4))()).rejects.toThrow();
  for (const library of ["../../x","map2lap/../x","https://invalid.invalid/","map2lap/./broken"])
    await expect(load({name:"Car",layer:"props",library})()).rejects.toThrow();
  const broken=model();
  broken.parts![0].indices[1]=7;
  await expect(load(broken)()).rejects.toThrow();
});

test("the order in which the image reads finish cannot change the resource ID",async()=>{
  const models=[model()], a={models,...places,sheets}, b={...a,sheets:{glass:sheets.glass,wall:sheets.wall}};
  expect(await packScene(a).arrayBuffer()).toEqual(await packScene(b).arrayBuffer());
});

test("shared faces, hulls and individual columns take one buffer even across different project materials",async()=>{
  const models=[model(),model()];
  models[1].parts![0].normal[0]=.00001;
  models[1].parts![0].material={name:"Repair"};
  const read=await decodeScenery(id,packScene({models,sheets,...places,keys:Uint32Array.of(0,1)}));
  const [a,b]=read.refs.map(r=>read.models[r.key]), p=a.ready![0], q=b.ready![0];
  expect(p.position).toBe(q.position);
  expect(p.indices).toBe(q.indices);
  expect(p.uv).toBe(q.uv);
  expect(p.normal).toBe(a.hulls!.wall![0].normal);
  expect(q.normal).toEqual(models[1].parts![0].normal);
  expect(q.material.name).toBe("Repair");
});

test("an earlier project with contiguous geometry remains readable",async()=>{
  const first=part();
  const geometry=new Blob([first.position,first.normal,first.uv,first.indices] as BlobPart[]);
  const blob=packResource({format:"scenery",version:1,sheets:[],paints:[{name:"Bench"}],
    items:[{name:"Bench",layer:"props",parts:[[0,0,3,3,0]]}]},[new Blob([places.keys,places.poses]),geometry]);
  const read=await decodeScenery(id,blob);
  const item=read.models[read.refs[0].key].ready![0];
  expect(item.position).toEqual(first.position);
  expect(item.indices).toEqual(first.indices);
});

test("the largest copy provides a stable template when grid rounding on the smallest would magnify",async()=>{
  function rock(size:number):SceneModel {
    const p=part(),positions:number[]=[];
    for (const [x,h,z] of [[0,0,0],[1,.25,0],[1,.5,1],[0,0,0],[1,.5,1],[0,.1,1],[0,.1,1],[1,.5,1],[0,0,2]]) {
      positions.push(x*size,Math.round(h*size*1000)/1000,z*size);
    }
    p.position=Float32Array.from(positions);
    p.normal=new Float32Array(positions.length);
    p.indices=Uint32Array.from({length:positions.length/3},(_,i)=>i);
    p.uv=new Float32Array(positions.length/3*2);
    return {name:"Rock",layer:"rocks",parts:[p]};
  }
  const models=[rock(.133),rock(3)];
  const poses=Float32Array.of(0,0,0,0,1,0,0,1,0,0,0,0,1,0,0,1);
  const bytes=packScene({models,sheets,keys:Uint32Array.of(0,1),poses});
  const {info}=await unpackResource<{shapes:{facets:{template:number}[]}}>(bytes);
  expect(info.shapes.facets[0].template).toBe(info.shapes.facets[1].template);
  const read=await decodeScenery(id,bytes);
  expect(read.models[read.refs[0].key].ready![0].position).toEqual(models[0].parts![0].position);
  expect(read.models[read.refs[1].key].ready![0].position).toEqual(models[1].parts![0].position);
});
