import {expect, test} from "bun:test";
import {add, blank, trace} from "../layout";
import type {Kit, Part} from "../model";
import {profile} from "../profile";
import {ribbon} from "../road";
import {terrainSites} from "../terrain";
import {packResource,unpackResource} from "../files/resources";
import {clearOf, sitesOf} from "./generated";
import {attachScene, initialScenery} from "./initial";
import {newAsphalt,occupied} from "./clearance";
import {decodeScenery, packScene} from "./sceneryResource";

function road(z:number) {
  const plan=add({...blank(),width:6},[{x:-60,y:z},{x:60,y:z}]), path=trace(plan);
  return terrainSites(ribbon(plan,path,profile(plan,path)),50);
}
const triangle:Part={position:Float32Array.of(-1,0,-1,1,0,-1,0,3,1),indices:Uint32Array.of(0,1,2),
  normal:Float32Array.of(0,0,1,0,0,1,0,0,1),uv:new Float32Array(6),material:{name:"Roof"}};
const rows=[
  [0,0,0,0,1,0,0,1],       // an existing overlap must survive an unrelated edit
  [20,0,15,0,3,0,0,1],      // wall at 12, centre outside the new road
  [30,0,10,0,1,0,0,1],      // tree
  [40,12,10,0,1,0,0,1],     // above the new road
  [50,-12,10,0,1,0,0,1],    // beneath the new road
];
const id="4".repeat(64);

test("an empty corner of an irregular footprint remains open but its wall still blocks a street",()=>{
  const building={key:"shop",x:0,z:0,h:0,scale:1,yaw:0};
  const side={...triangle,position:Float32Array.of(0,0,9,10,0,9,0,4,9)};
  const house={bottom:0,size:[10,4,10] as [number,number,number],middle:[5,2,5],hulls:{wall:[side]}};
  expect(occupied(building,house,(x,z)=>z<3 && x>6)).toBe(false);
  expect(occupied(building,house,(x,z)=>z>8 && x>3 && x<7)).toBe(true);
});

test("the road reference needs complete finite edge pairs, older distributions without it remain usable",async()=>{
  const scene={models:[],keys:new Uint32Array(0),poses:new Float32Array(0),sheets:{}};
  expect((await decodeScenery(id,packScene(scene))).road).toBeUndefined();
  const {info,parts}=await unpackResource(packScene(scene,road(0).points));
  for (const bad of [new Float32Array(9),new Float32Array(12).fill(NaN),new Float32Array(12).fill(1e30)]) {
    parts[parts.length-1]=new Blob([bad]);
    await expect(decodeScenery(id,packResource(info,parts))).rejects.toThrow("damaged scenery");
  }
});

test("the moving road clears only new intrusions, including walls, and undo restores the same site IDs",async()=>{
  const original=road(0), shifted=road(10);
  const blob=packScene({models:[{name:"House",layer:"buildings",building:true,parts:[triangle]},
    {name:"Tree",layer:"vegetation",parts:[triangle]}],sheets:{},keys:Uint32Array.of(0,0,1,0,1),poses:Float32Array.from(rows.flat())},
    original.points);
  const kit:Kit={models:{},sheets:{}};
  await attachScene(kit,id,async()=>decodeScenery(id,blob));
  const items=(s:typeof original)=>initialScenery(kit,id,undefined,[],undefined,s);
  const shown=(s:typeof original)=>clearOf(items(s),sitesOf(items(s)),{},kit.models).map(p=>p.x);
  expect(shown(original)).toEqual([0,20,30,40,50]);
  expect(shown(shifted)).toEqual([0,40,50]);
  expect(sitesOf(items(shifted))).toEqual(sitesOf(items(original)));
  expect(shown({...original,points:original.points.map(p=>p.x>40 ? {...p,z:p.z+1} : p)})).toEqual([0,20,30,40,50]);
  expect(shown(road(0))).toEqual([0,20,30,40,50]);
});

test("a millimetre edit indexes only the changed surface, including faces either side of a row",()=>{
  const sites=road(0),points=sites.points;
  const row=Float32Array.from(points.flatMap(p=>[p.x,p.h,p.z]));
  const moved=points.map(p=>Math.abs(p.x)<3 ? {...p,z:p.z+.001} : p);
  const next={...sites,points:moved};
  const change=newAsphalt(next,row)!;
  expect(change.current.over(52,1,53,2).size).toBe(0);
  expect(change(0,3.0005,0,1)).toBe(true);
  expect(change(0,2.9995,0,1)).toBe(false);
  expect(change(0,3.002,0,1)).toBe(false);
});

test("distant trees need no box for a local road edit, but a long offset collision hull still counts",()=>{
  const sites=road(0),row=Float32Array.from(sites.points.flatMap(p=>[p.x,p.h,p.z]));
  const points=sites.points.map(p=>Math.abs(p.x)<4 ? {...p,z:p.z+12} : p);
  const change=newAsphalt({...sites,points},row)!;
  const p={x:51,z:12,h:0,yaw:0,scale:1,key:"tree"};
  let boxes=0;
  const model={get size():[number,number,number] {boxes++;return [1,6,1];},bottom:0,tree:{name:"ash",width:1}};
  expect(occupied(p,model,change)).toBe(false);
  expect(boxes).toBe(0);
  const wall={...triangle,position:Float32Array.of(-51,0,0,-12,0,0,-12,4,0)};
  expect(occupied(p,{...model,hulls:{wall:[wall]}},change)).toBe(true);
});
