import {expect,test} from "bun:test";
import type {Mesh,Paint,Part} from "../model";
import {maskPng} from "./mask";
import {writeRegions} from "./assetto";
import {glassOf,windowSheets} from "./glass";

const part=(night?:Paint["night"],n=3):Part=>({material:{name:"Piece",night},indices:Uint32Array.from({length:n},(_,i)=>i),
 position:n===3 ? Float32Array.of(0,4,0,1,6,0,.5,4,0) : new Float32Array(3*n),normal:new Float32Array(3*n),uv:new Float32Array(2*n)});
const mesh=(parts:Part[]):Mesh=>({name:"House",parts,matrices:Float32Array.from({length:16},(_,i)=>i%5===0 ? 1 : 0),
 cells:[{x:1,h:2,z:3,start:0,count:1,radius:8,extent:9}]});
const wall:Paint["night"]={kind:"windows",mask:"project/private/glow"};
const lamp:Paint["night"]={kind:"lamp"};

test("mask numbers are shared across houses and assigned to each chunk of an oversized KN5 part",async()=>{
  const models=[mesh([part(),part(wall,65538),part({kind:"pane"}),part(lamp)]),mesh([part(wall)])];
  const {glow,masks}=glassOf(models);
  expect(glow).toEqual([[[1,1],[2,1],[3,0],[4,-1]],[[0,1]]]);
  expect(masks).toEqual([wall.mask!]);
  const files=new Map<string,Uint8Array>();
  const pixels=maskPng(1,1,Uint8Array.of(1,2,3,4));
  await windowSheets(masks,{[wall.mask!]:new Blob([pixels],{type:"image/png"})},(key,data)=>files.set(key,data));
  expect([...files.keys()]).toEqual(["extension/studio_window_1.png"]);
  expect(files.get("extension/studio_window_1.png")).toEqual(pixels);
  await expect(windowSheets(masks,{},()=>{})).rejects.toThrow();
});

test("street lamps use their own local lens positions while region files contain only numeric bindings",()=>{
  const models=[mesh([part(),part(wall)]),mesh([part(lamp)]),mesh([part()])];
  const files=new Map<string,string>();
  writeRegions(models,(path,text)=>files.set(path,text));
  const area=files.get("extension/map2lap_studio_1.json")!;
  expect(area).not.toContain("private");
  const [house,light,ordinary]=JSON.parse(area);
  expect(house[6]).toEqual({glow:[[1,1]]});
  expect(light[6]).toMatchObject({glow:[[0,-1]],night:true,offset:[.5,5.9,0]});
  expect(light[6].light[4]).toBe(25);
  expect(ordinary).toHaveLength(6);
});
