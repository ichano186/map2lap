import {expect,test} from "bun:test";
import {add,blank} from "../layout";
import type {Kit,Mesh,Part} from "../model";
import {guestKey} from "../objects/glbModel";
import {packScene,decodeScenery} from "../objects/sceneryResource";
import {trackScene} from "./scene";
import {designWalls} from "./assetto";
import {collisionBytes,drivableHulls,hullsOf} from "./hulls";
import {kn5Track} from "./kn5";

const triangle=():Part=>({material:{name:"Visible"},position:Float32Array.of(0,0,0,1,1,1,2,1,0),indices:Uint32Array.of(0,1,2),
  normal:Float32Array.of(0,1,0,0,1,0,0,1,0),uv:new Float32Array(6)});
const material={name:"Physics",texture:"plain"};
const matrices=Float32Array.of(0,0,-2,0, 0,2,0,0, 2,0,0,0, 10,20,30,1);
const scene=(mesh:Mesh)=>({meshes:[mesh],guardLinks:[],guardKeys:new Set<string>()});

test("a library car has one exact 24-face double-sided collision box, including when placed by hand",()=>{
  const id="map2lap/blue_vehicle",key=guestKey(id);
  const kit:Kit={models:{[key]:{size:[2,1,4],bottom:-.2,middle:[.3,.3,.5],parts:[],ready:[triangle()],
    guest:{name:"Blue",solid:true,vehicle:true,building:false,missing:false}}},sheets:{}};
  const base=add({...blank(),looks:{gate:"none",pit:"none"}},[{x:0,y:0},{x:120,y:0}]);
  const plan={...base,objects:{models:[{id,name:"Blue"}],rows:[[base.nextId,0,24,10,0,0,1] as [number,number,number,number,number,number,number]]},nextId:base.nextId+1};
  const made=trackScene(plan,kit,2), car=made.meshes.find(m=>m.name==="Blue")!;
  expect(car.parts[0].indices).toHaveLength(3);
  const hull=car.hulls!.wall![0];
  expect(hull.position.length).toBe(8*3);
  expect(hull.indices.length).toBe(24*3);
  expect(collisionBytes(car)).toBe(8*32+24*12);
  const wall=designWalls(scene({...car,matrices}),material)[0];
  expect(wall.indices.length).toBe(24*3);
  expect(wall.position[0]).toBeCloseTo(7);
  expect(wall.position[1]).toBeCloseTo(19.6);
  expect(wall.position[2]).toBeCloseTo(31.4);
  const unsolid={...kit.models[key],guest:{...kit.models[key].guest!,solid:false}};
  expect(hullsOf(unsolid)).toBeUndefined();
});

test("a snow-covered project car uses the same small hull as a library car",async()=>{
  const pack=packScene({models:[{name:"Snow",layer:"props",vehicle:true,solid:true,parts:[triangle()]}],sheets:{},
    keys:Uint32Array.of(0),poses:Float32Array.of(0,0,0,0,1,0,0,1)});
  const loaded=await decodeScenery("a".repeat(64),pack);
  const hulls=hullsOf(loaded.models[loaded.refs[0].key]);
  expect(hulls!.wall![0].indices).toHaveLength(24*3);
});

test("existing walls and kerb or gravel contact faces keep their exact triangle order under edits",()=>{
  const visible=triangle(),wall=triangle();
  wall.position[0]=5;
  const mesh:Mesh={name:"Sidewalk",solid:true,parts:[visible],matrices,hulls:{wall:[wall],kerb:[triangle()],gravel:[triangle()]}};
  const contact=designWalls(scene(mesh),material);
  expect(contact[0].indices).toEqual(wall.indices);
  expect(contact[0].position.slice(0,3)).toEqual(Float32Array.of(10,20,20));
  const surfaces=drivableHulls([mesh],material);
  expect(surfaces.map(m=>m.name)).toEqual(["1KERB_studio","1GRAVEL_studio"]);
  for (const m of surfaces) {
    expect(m.parts[0].indices).toEqual(visible.indices);
    expect(m.parts[0].position.slice(3,6)).toEqual(Float32Array.of(12,22,28));
  }
  expect(kn5Track(surfaces,new Map([["plain",Uint8Array.of(1)]])).meshes.every(m=>!m.renderable)).toBe(true);
  expect(designWalls(scene({...mesh,hulls:undefined}),material)[0].indices).toEqual(Uint32Array.of(0,1,2,0,2,1));
});
