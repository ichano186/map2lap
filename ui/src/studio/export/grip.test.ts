import {expect, test} from "bun:test";
import {type HeightTile} from "../measured/map";
import {heightTriangles} from "../measured/triangles";
import type {Mesh} from "../model";
import {kn5Track} from "./kn5";
import {drivingMeshes,physicalGround} from "./grip";

const survey:HeightTile={x:-2,z:0,step:2,across:1,down:1,
  values:Float32Array.of(10,11,12,13),faces:Uint8Array.of(3|(1<<4)|(2<<6)),
  edges:Float32Array.of(0,11,0,0,13,2,.75,12,0,.35,12.5,2),
  triangles:Uint32Array.of(0,1,2,1,3,2),edgeGrip:Uint8Array.of(0,1)};
const {position,indices,grip}=heightTriangles(survey);
const part={position,indices,grip,normal:new Float32Array(position.length),uv:new Float32Array(position.length/3*2),
  material:{name:"Snow",texture:"snow"}};
const ground:Mesh={name:"Terrain",parts:[part]};

test("road and terrain keep each wheel contact exactly once under regular Studio mesh names",()=>{
  const meshes=drivingMeshes({name:"Road",parts:[part]},ground);
  const kn5=kn5Track(meshes,new Map([["snow",new Uint8Array([0])]]));
  expect(kn5.meshes.map(m=>[m.name,m.indices.length]).sort()).toEqual([
    ["1GRASS_studio_0",3],["1GRASS_studio_1",3],["1GRAVEL_ground_studio_0",3],["1GRAVEL_ground_studio_1",3],
    ["1ROAD_ground_studio_0",6],["1ROAD_studio_0",6]]);
  const normal=drivingMeshes({name:"Road",parts:[{...part,grip:undefined}]},ground);
  expect(normal[0].name).toBe("1ROAD_studio");
  expect(normal[0].parts[0].indices.length).toBe(part.indices.length);
});
test("physical meshes preserve both wheel surfaces in a cell and the surface of an extra triangle",()=>{
  const meshes=physicalGround(ground);
  const kn5=kn5Track(meshes,new Map([["snow",new Uint8Array([0])]]));
  expect(kn5.materials).toHaveLength(1);
  expect(kn5.meshes.map(m=>[m.name,m.indices.length]).sort()).toEqual([
    ["1GRASS_studio_0",3],["1GRAVEL_ground_studio_0",3],["1ROAD_ground_studio_0",6]]);
  const road=meshes.find(m=>m.name==="1ROAD_ground_studio")!;
  expect(road.parts[0].indices).toEqual(Uint32Array.of(0,2,1,5,7,6));
});
test("a narrower painted patch on a changed slope still has the same gravel grip",()=>{
  const position=Float32Array.of(-.8,61,1.9,-.6,62,1.7,-.3,61,1.4);
  const patch={...part,position,indices:Uint32Array.of(0,1,2),grip:Uint8Array.of(2)};
  const [mesh]=physicalGround({...ground,parts:[patch]});
  expect(mesh.name).toBe("1GRAVEL_ground_studio");
  expect(mesh.parts).toEqual([patch]);
});
test("the side of a cut and its neighbour keep distinct grip even when they project to one line",()=>{
  const tile={...survey,edges:Float32Array.of(0,11,0,0,12,0,0,13,2,0,14,2),
    triangles:Uint32Array.of(0,1,2,1,3,2),edgeGrip:Uint8Array.of(1,2)};
  const drawn=heightTriangles(tile);
  const meshes=physicalGround({...ground,parts:[{...part,...drawn}]});
  expect(meshes.map(m=>[m.name,[...m.parts[0].indices]])).toEqual([
    ["1ROAD_ground_studio",[0,2,1,4,5,6]],["1GRAVEL_ground_studio",[3,1,2,5,7,6]]]);
});
test("a bridge cut above a grass face never lends its asphalt to the grass",()=>{
  const tile={...survey,faces:Uint8Array.of(3),edges:Float32Array.of(-2,20,0,-2,20,2,0,20,0),
    triangles:Uint32Array.of(0,1,2),edgeGrip:Uint8Array.of(1)};
  const drawn=heightTriangles(tile);
  const meshes=physicalGround({...ground,parts:[{...part,...drawn}]});
  expect(meshes.map(m=>[m.name,[...m.parts[0].indices]])).toEqual([
    ["1GRASS_studio",[0,2,1,3,1,2]],["1ROAD_ground_studio",[4,5,6]]]);
});
test("a new drawing keeps its normal collision type and gathering parts never duplicates names",()=>{
  const plain={...part,grip:undefined};
  expect(physicalGround({...ground,parts:[plain]})).toEqual([{name:"1GRASS_studio",parts:[plain]}]);
  expect(physicalGround({...ground,surface:"gravel",parts:[plain]})).toEqual([{name:"1GRAVEL_ground_studio",parts:[plain]}]);
  const meshes=physicalGround({...ground,parts:[part,part]});
  expect(meshes).toHaveLength(3);
  expect(meshes.every(m=>m.parts.length===2)).toBe(true);
});

test("two coincident seam faces keep their own surface even after a height change",()=>{
  const coincident={...part,indices:Uint32Array.of(1,2,3,1,2,3),grip:Uint8Array.of(0,2)};
  const meshes=physicalGround({...ground,parts:[coincident]});
  expect(meshes.map(m=>[m.name,m.parts[0].indices.length])).toEqual([["1GRASS_studio",3],["1GRAVEL_ground_studio",3]]);
});
