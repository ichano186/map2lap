import {expect, test} from "bun:test";
import {kn5} from "../export/kn5";
import type {Part} from "../model";
import {decodeScenery, packScene, scenePlacement} from "../objects/sceneryResource";
import {convertKn5} from "./convert";
import type {TrackFile, TrackSource} from "./files";
import {readKn5} from "./kn5Read";
import {collectScenery} from "./sceneObjects";

const folder="extension/map2lap_windows/", script="extension/map2lap_windows.lua";
const json=(data:unknown)=>new Blob([JSON.stringify(data)]);
function face(name:string,position:number[]) {
  return {position:Float32Array.from(position),normal:Float32Array.from(Array(3).fill([0,-Math.SQRT1_2,Math.SQRT1_2]).flat()),
    uv:Float32Array.of(0,0,1,0,0,1),indices:Uint32Array.of(0,1,2),material:{name,texture:"original"}};
}
const images=new Map([["original",Uint8Array.of(68,68,83,32)]]);
const frame=(x:number)=>[0,0,-1.25,0,0,2,0,0,.75,0,0,0,x,12,201.25,1];
const uniform=[1,0,0,0,0,1,0,0,0,0,1,0,85,12,202,1];
const row=(index:number,matrix:number[],paint=0,lit=0)=>[index,...matrix.filter((_,k)=>k%4!==3),paint,lit].join(" ");
const scriptOf=(rows:string[])=>new Blob(["local placements = [[\n",rows.join("\n"),"\n]]\nlocal accentRoles = {[0]='shutter',[1]='trim'}\n"]);
async function sourceOf() {
  const blob=new Blob([kn5([{name:"nocol_bld",parts:[face("house",[100,10,200,100,11,200,101,10,201])]}] as never,images)]);
  const kn=await readKn5(blob);
  const mesh=convertKn5(kn,blob).meshes.map(({vertices,indices,renderable},i)=>({source:kn.meshes[i],vertices,indices,shown:renderable}));
  const parts=["glass","frame","shutter","trim","panel"].map((role,i)=>({
    name:"nocol_m2lwindow_"+(i<3 ? 0 : 1)+"_"+role+"_"+i,parts:[face(role,[0,0,0,1,0,0,0,1,1])]}));
  const models=new Blob([kn5(parts as never,images)]);
  const details=[{houseWindows:{model:"alpine",colour:"sage",matrices:[frame(101.5),frame(102),frame(103)],lit:[true,false,true]},
    houseShopfronts:{model:"other",colour:"",variants:["panelled"],matrices:[frame(104)]}},
    {houseDoors:{model:"panelled",colour:"sage",matrices:[frame(105)]}}];
  // The hidden third window is in the index only. Ordering in the separate bank has no meaning.
  const rows=[row(1,frame(105),1),row(0,frame(102),1),row(1,frame(104)),row(0,frame(101.5),1,1)];
  const source:TrackSource={name:"house",files:new Map<string,TrackFile>([
    ["house.kn5",blob],["data/map2lap_objects.json",json({objects:{tile:{details}}})],
    [folder+"models.kn5",models],[folder+"styles.json",json({styles:["alpine","panelled"],paints:["","sage"]})],
    [script,scriptOf(rows)],...[..."pst"].map((letter,i):[string,Blob]=>[folder+["paint","shutter","trim"][i]+"-1.dds",new Blob(["DDS "+letter])]),
  ]),handedOn:new Set(),objects:{tile:{kinds:["house","door"],at:[[100,10,200],[105,12,201]],parents:[-1,0],faces:[[[0,0,1]],[]]}}};
  return {source,kn,mesh};
}

test("doors, windows and shopfronts follow the house, with their original frame colours and individually lit panes", async()=>{
  const {source,kn,mesh}=await sourceOf();
  const packed=packScene(await collectScenery(source,kn,mesh));
  source.files.clear();
  const scene=await decodeScenery("c".repeat(64),packed);
  expect(scene.keys).toHaveLength(1);
  const house=scenePlacement(scene,0), parts=scene.models[house.key].ready!;
  const pieces=(role:string)=>parts.filter(p=>p.material.name===role);
  expect(pieces("glass")).toHaveLength(2);
  const panes=pieces("glass").filter(p=>p.material.night?.kind==="pane");
  expect(panes).toHaveLength(1);
  const glass=panes[0], c=Math.cos(house.yaw), s=Math.sin(house.yaw);
  const world=(v:Float32Array,i:number)=>[v[i]*c+v[i+2]*s,v[i+1],v[i+2]*c-v[i]*s];
  for (const [i,point] of [[1.5,2,1.25],[1.5,2,0],[2.25,4,1.25]].entries()) {
    world(glass.position,3*i).forEach((value,k)=>expect(value).toBeCloseTo(point[k],5));
  }
  expect(glass.uv).toEqual(Float32Array.of(0,0,1,0,0,1));
  world(glass.normal,0).forEach((value,k)=>expect(value).toBeCloseTo([2,-.75,0][k]/Math.hypot(2,.75),5));
  const textures=(role:string)=>Promise.all(pieces(role).map((part:Part)=>scene.sheets[part.material.texture!].text()));
  expect(await textures("frame")).toEqual(["DDS p"]);
  expect(pieces("frame")[0].indices).toHaveLength(6);
  expect(await textures("shutter")).toEqual(["DDS s"]);
  expect((await textures("trim")).sort()).toEqual(["DDS ","DDS t"]);
  expect(pieces("panel")).toHaveLength(1);
  expect(pieces("panel")[0].indices).toHaveLength(6);
});

test("a separately placed unpainted library window stays independent of the house",async()=>{
  const {source,kn,mesh}=await sourceOf();
  source.files.set(script,scriptOf([row(0,uniform)]));
  const got=await collectScenery(source,kn,mesh);
  expect(got.keys).toHaveLength(2);
  const scene=await decodeScenery("b".repeat(64),packScene(got));
  expect(scene.refs[scene.keys[1]].id).toBe("map2lap/alpine");
  expect(scenePlacement(scene,1)).toMatchObject({x:85,h:12,z:202,scale:1});
  expect(scene.models[scene.refs[scene.keys[0]].key].ready).toHaveLength(1);
});

test("a loose nonuniform opening without a library match retains the pictured shape and lighting",async()=>{
  const {source,kn,mesh}=await sourceOf();
  source.files.delete("data/map2lap_objects.json");
  source.files.delete(folder+"styles.json");
  source.files.set(script,scriptOf([row(0,frame(104),1,1)]));
  const scene=await decodeScenery("b".repeat(64),packScene(await collectScenery(source,kn,mesh)));
  expect(scene.keys).toHaveLength(2);
  const opening=scenePlacement(scene,1),parts=scene.models[opening.key].ready!;
  expect(opening).toMatchObject({x:104,h:12,z:201.25});
  expect(parts.find(p=>p.material.night?.kind==="pane")!.position).toEqual(Float32Array.of(0,0,0,0,0,-1.25,.75,2,0));
});

test("missing opening geometry, invalid placements and missing frame overrides do not silently damage the house",async()=>{
  const {source,kn,mesh}=await sourceOf();
  source.files.delete(folder+"paint-1.dds");
  await expect(collectScenery(source,kn,mesh)).rejects.toThrow();
  source.files.set(script,scriptOf([row(0,frame(102),0,3)]));
  await expect(collectScenery(source,kn,mesh)).rejects.toThrow();
  source.files.set(script,scriptOf([row(0,frame(102))]));
  source.files.delete(folder+"models.kn5");
  await expect(collectScenery(source,kn,mesh)).rejects.toThrow();
});

test("the owner still matches when writing twelve digits takes an axis across a Float32 rounding boundary",async()=>{
  const {source,kn,mesh}=await sourceOf();
  const matrix=frame(104);
  matrix[2]=-1.1472180485725405;
  source.files.set("data/map2lap_objects.json",json({objects:{tile:{details:[
    {houseWindows:{model:"alpine",colour:"",matrices:[matrix]}}
  ]}}}));
  const saved=matrix.map(value=>Number(value.toPrecision(12)));
  expect(Math.fround(matrix[2])).not.toBe(Math.fround(saved[2]));
  source.files.set(script,scriptOf([row(0,saved)]));
  const scene=await collectScenery(source,kn,mesh);
  expect(scene.keys).toHaveLength(1);
  expect(scene.models[0].parts!.some(p=>p.material.name==="glass")).toBe(true);
});
