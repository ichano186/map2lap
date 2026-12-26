import {expect,test} from "bun:test";
import {frame} from "../objects/frame";
import {decodeScenery,packScene,scenePlacement} from "../objects/sceneryResource";
import {kn5} from "../export/kn5";
import type {TrackFile,TrackSource} from "./files";
import {SceneBuild} from "./sceneBuild";
import {buildPlacements} from "./scenePlacements";

const path="extension/map2lap_cars/", script="extension/map2lap_parked_cars.lua";
const item="1".repeat(64),folder="data/map2lap_models/assets/"+item+"/";
const vehicle={id:item,name:"A parked car",anchor:[-1,2,-3],metres_per_unit:.5,builtin:{name:"car_a"},library:"2".repeat(64),category:"vehicle"};
const json=(value:unknown)=>new Blob([JSON.stringify(value)]);
const sourceOf=(rows:string,ending="") : TrackSource=>({name:"Place",objects:{},handedOn:new Set(),files:new Map<string,TrackFile>([
  [script,new Blob(["local placements = [[\r\n",rows,"\r\n]]\r\n",ending])],[path+"models.json",json({inputs:[1,"dds 2",[item]]})],[folder+"asset.json",json(vehicle)]
])});
const local=frame(1.2,-.25,.04).map(v=>v*3),row="0 "+local.join(" ")+" 1000 24 30";
const bank=(name:string)=>new Blob([kn5([{name,parts:[{
  position:Float32Array.of(0,0,0,2,0,0,0,1,1),normal:Float32Array.of(0,0,1,0,0,1,0,0,1),uv:new Float32Array(6),indices:Uint32Array.of(0,1,2),
  material:{name:"Truck",texture:"truck"}}]}] as never,new Map([["truck",Uint8Array.of(68,68,83,32)]]))]);

test("parked library vehicles keep their model, exact tilt and anchor, without copying their model files",async()=>{
  const scene=new SceneBuild(),source=sourceOf(row+"\n"+row);
  await buildPlacements(scene,source);
  const bytes=packScene(scene.finish());
  source.files.clear();
  const read=await decodeScenery("a".repeat(64),bytes), placed=scenePlacement(read,0);
  expect(read.keys).toEqual(Uint32Array.of(0,0));
  expect(read.refs[0]).toMatchObject({name:"A parked car",id:"map2lap/car_a",layer:"props",variant:"car_a"});
  expect(read.models).toEqual({});
  expect(read.sheets).toEqual({});
  expect(placed.yaw).toBeCloseTo(1.2);
  expect(placed.scale).toBeCloseTo(6);
  for (let i=0;i<3;i++) {
    const xyz=[1000,24,30][i]-local[i]+2*local[3+i]-3*local[6+i];
    expect(placed.pose![12+i]).toBeCloseTo(xyz,4);
    for (let j=0;j<3;j++) expect(placed.pose![4*j+i]).toBeCloseTo(2*local[3*j+i],5);
  }
});

test("non-library models are converted from the shared model bank, one local model for all instances",async()=>{
  const scene=new SceneBuild(),source=sourceOf(row+"\n"+row);
  source.files.delete(folder+"asset.json");
  source.files.set(path+"models.kn5",bank("nocol_m2lcar_0_8"));
  await buildPlacements(scene,source);
  const read=await decodeScenery("b".repeat(64),packScene(scene.finish())), placed=scenePlacement(read,0);
  expect(read.keys).toEqual(Uint32Array.of(0,0));
  expect(placed).toMatchObject({x:1000,h:24,z:30,scale:3});
  const body=read.models[placed.key].ready![0];
  expect(body.position[3]).toBe(2);
  expect(read.sheets[body.material.texture!].size).toBe(4);
});

test("a snow finish changes only the instances for which the source used it",async()=>{
  const scene=new SceneBuild(),name="winter1-"+"f".repeat(64)+".kn5",source=sourceOf(row+" 1\n"+row+" 0","'map2lap_cars/"+name+"'");
  source.files.set(path+name,bank("nocol_m2lcar_0_snow0"));
  await buildPlacements(scene,source);
  const read=await decodeScenery("b".repeat(64),packScene(scene.finish()));
  expect(read.keys).toEqual(Uint32Array.of(0,1));
  expect(read.models[read.refs[0].key].ready).toHaveLength(1);
  expect(read.refs[1].id).toBe("map2lap/car_a");
});

test("bad placements and an unavailable model stop the import",async()=>{
  for (const bad of [sourceOf("1 0"),sourceOf(row.replace(" 24 "," nan ")),sourceOf(row.replace(/^0 /,"8 "))])
    await expect(buildPlacements(new SceneBuild(),bad)).rejects.toThrow();
});

test("the car body paint is part of the library variant when two cars share the same body",async()=>{
  const scene=new SceneBuild(),source=sourceOf(row+"\n"+row.replace(/^0 /,"1 "));
  const blue="5".repeat(64),base={...vehicle,builtin:{name:"p1_land_rover_a"},native_car:true};
  source.files.set(path+"models.json",json({inputs:[1,"dds 2",[item,blue]]}));
  source.files.set(folder+"asset.json",json({...base,name:"Parked Land Rover (1A) - White"}));
  source.files.set("data/map2lap_models/assets/"+blue+"/asset.json",json({...base,id:blue,name:"Parked Land Rover (1A) - Blue"}));
  await buildPlacements(scene,source);
  const read=await decodeScenery("a".repeat(64),packScene(scene.finish()));
  expect(read.refs.map(ref=>ref.id)).toEqual(["map2lap/p1_land_rover_a.White","map2lap/p1_land_rover_a.Blue"]);
  expect(read.refs[0].key).not.toBe(read.refs[1].key);
});
