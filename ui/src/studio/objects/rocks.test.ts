import {expect,test} from "bun:test";
import {setStructure} from "../bridges";
import {courseSurface} from "../courseSurface";
import {worldDefaults} from "../landscape";
import {add,blank,trace} from "../layout";
import type {Kit,Part} from "../model";
import {profile} from "../profile";
import {decode,edit,encode,history} from "../project";
import {scenery,type Ground,type Placement} from "../scenery";
import {worldModels} from "../sceneryCatalog";
import {shapeTerrain,terrainSites,type TerrainSites} from "../terrain";
import {adopt,clearOf,sitesOf} from "./generated";
import {changeObjects} from "./objects";
import {placeObjects,standings} from "./place";

const points=[0,24].flatMap(x=>[{x,z:-4,h:0},{x,z:4,h:0}]);
const road={points,clear:[6],tunnel:[true],lanes:[]} as unknown as TerrainSites;
const land=(h:number,sea?:number)=>({
  positions:Float32Array.of(-50,h,-50,-50,h,50,50,h,-50,50,h,50),
  triangles:Uint32Array.of(0,1,2,2,1,3),verges:[],sea,
}) as unknown as Ground;
const shelf=(h:number):Part=>({
  position:Float32Array.of(0,h,-6,0,h,6,3,h,-6),indices:Uint32Array.of(0,1,2),material:{name:"Rock"},
  uv:Float32Array.of(0,0,0,1,1,0),normal:Float32Array.of(0,1,0,0,1,0,0,1,0),
});
const key="halong_karst:stack",model:Kit["models"][string]={size:[6,9,12],bottom:-7,parts:[],ready:[shelf(-7),shelf(-3),shelf(2)]};
const bank={[key]:model,"halong_karst:dome":model,"amalfi:yacht1":model,"amalfi:church":model};
const rock=(x:number,z:number,h:number):Placement=>({key,x,z,h,layer:"rocks",scale:1,yaw:0});

test("a coastal stack stands on the waterline, follows it after a move, and keeps its ID through save and undo",()=>{
  const sea=land(-250,-12),items=[rock(8,20,-12),{...rock(8,30,-12),key:"halong_karst:dome"},
    {...rock(8,40,-12),key:"amalfi:yacht1"},rock(8,75,-12)];
  const all=sitesOf(items),seen=standings(items,all,road,sea,bank);
  expect(seen.map(s=>s.loose)).toEqual([true,true,false,false]);
  expect(seen[0].pose.raise).toBe(0);
  const start=blank(),{plan,ids}=adopt(start,[{...seen[0],number:-1}])!;
  const moved=changeObjects(plan,new Set(ids),p=>({...p,x:12,turn:90,scale:1.5,raise:2}));
  const timeline=edit(history(start),{commit:moved}),again=decode(encode(timeline.saved));
  expect(again.objects!.rows[0][0]).toBe(ids[0]);
  expect(again.objects!.models[0].id).toBe(key);
  expect(clearOf(items,all,again,bank)).toEqual(items.slice(1));
  const place=(ground:Ground)=>placeObjects(again.objects!,road,ground,bank).items;
  expect(place(sea)[0]).toMatchObject({key,x:12,z:20,h:-10,yaw:Math.PI/2,scale:1.5});
  expect(place(land(-14,-4))[0].h).toBe(-2);
  expect(place(land(8,-4))[0].h).toBe(10);
  expect(edit(timeline,"undo").saved).toEqual(start);
});

test("a rock can stand on the tunnel, but its buried part must leave the entire tube clear",()=>{
  const ground=land(8),items=[rock(8,0,8)],all=sitesOf(items);
  const [picked]=standings(items,all,road,ground,bank);
  expect(picked.loose).toBe(true);
  const {plan}=adopt(blank(),[picked])!;
  const own=placeObjects(plan.objects!,road,ground,bank);
  expect([...own.hidden]).toEqual([0]);
  expect(own.items[0].fitted).toBeDefined();
  const [foot,low,high]=own.items[0].fitted!.ready!;
  // The buried sheet sits 5 m over the road. Even the space above normal truck clearance belongs to a 6 m tunnel.
  expect(foot.indices.length).toBeGreaterThan(3);
  expect(low.indices.length).toBeGreaterThan(3);
  for (let k=0;k<low.position.length;k+=3) expect(Math.abs(low.position[k+2])).toBeGreaterThanOrEqual(4);
  expect(high).toBe(model.ready![2]);
  expect(model.ready![0].indices).toHaveLength(3);
  const house={...items[0],key:"amalfi:church",layer:"buildings" as const};
  expect(standings([house],sitesOf([house]),road,ground,bank)[0].loose).toBe(false);
  // A road in the open or another crossing level still blocks the same placement.
  const mixed={...road,lanes:[{own:points.map(p=>({...p,h:4}))}]} as unknown as TerrainSites;
  for (const sites of [mixed,{...road,tunnel:undefined,points:points.map(p=>({...p,h:4}))}]) {
    expect([...placeObjects(plan.objects!,sites,ground,bank).hidden]).toEqual([1]);
  }
});

test("Fast Design cuts the buried rock before it is selected, preserving the original site for adoption",()=>{
  const world="amalfi",generated={...worldDefaults(world),width:120},design={world,generated,seed:3,density:100,roadside:false} as const;
  const route=add(blank(),[{x:0,y:0},{x:50,y:0},{x:550,y:0},{x:600,y:0}]);
  const plan=setStructure({...route,fastDesign:design,looks:{pit:"none",gate:"none"}},1,"tunnel");
  const path=trace(plan),sites=terrainSites(courseSurface(plan,path,profile(plan,path)),generated.width,design);
  const mesh=shapeTerrain(sites,generated);
  const stack:Kit["models"][string]={size:[25,80,25],bottom:-30,parts:[],ready:[shelf(-9),shelf(8)]};
  const models:Kit["models"]={};
  for (const id of worldModels(world)) models[id]=id.startsWith("halong_karst:") ? stack : {size:[2,4,2],bottom:0,parts:[]};
  const items=scenery(sites,mesh,design,models),all=sitesOf(items);
  const index=all.findIndex(s=>items[s.from].layer==="rocks" && !!items[s.from].fitted);
  expect(index).toBeGreaterThanOrEqual(0);
  const p=items[all[index].from],picked=standings(items,all,sites,mesh,models)[index];
  expect(p.fitted!.ready!.at(-1)).toBe(stack.ready![1]);
  expect(picked.loose).toBe(true);
  expect(picked.id).toStartWith("halong_karst:");
  const {plan:next}=adopt(plan,[{...picked,number:-index-1}])!;
  expect(clearOf(items,all,next,models)).not.toContain(p);
  expect(placeObjects(next.objects!,sites,mesh,models).items[0].fitted).toBeDefined();
});

test("the tunnel walls are beyond both shoulders, where the road also needs headroom",()=>{
  const outer=points.map(p=>({...p,z:p.z*1.5}));
  const sites={...road,verges:{outer}} as unknown as TerrainSites;
  const items=[rock(8,0,8)],seen=standings(items,sitesOf(items),sites,land(8),bank);
  const own=placeObjects(adopt(blank(),seen)!.plan.objects!,sites,land(8),bank);
  expect(own.items[0].fitted!.ready).toEqual([model.ready![2]]);
});
