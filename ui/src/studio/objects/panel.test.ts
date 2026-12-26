import {expect,test} from "bun:test";
import {courseSurface} from "../courseSurface";
import {designWalls} from "../export/assetto";
import {guardWalls} from "../export/guardWalls";
import {trackScene} from "../export/scene";
import {DEFAULT_TERRAIN} from "../landscape";
import {add,blank,trace} from "../layout";
import type {Kit} from "../model";
import {profile} from "../profile";
import {decode,encode,validate} from "../project";
import {scenery,type Placement} from "../scenery";
import {worldModels} from "../sceneryCatalog";
import {shapeTerrain,terrainSites} from "../terrain";
import {adopt,clear,clearOf,replanned,sitesOf} from "./generated";
import {changeObjects,poseOf,removeObjects} from "./objects";
import {placeObjects,standings} from "./place";
import {pickUp,put,UNCHANGED} from "./stamp";

const base=add({...blank(),terrain:{...DEFAULT_TERRAIN,form:"flat" as const},looks:{gate:"none" as const,pit:"none" as const}},[{x:-100,y:0},{x:100,y:0}]);
const line=trace(base),surface=courseSurface(base,line,profile(base,line));
const sites=terrainSites(surface,120),land=shapeTerrain(sites,base.terrain!);
const models:Kit["models"]={};
for(const world of ["alpine","touge","grandprix"] as const) {
  for(const key of worldModels(world)) models[key]={size:[4,1,.4],bottom:0,parts:[]};
}
const kit:Kit={models,sheets:{}},paint={name:"Contact"};
function panel(x=0,z=20):Placement {
  const end=(k:number)=>({x:x+k*2.46,z,h:k*.38,up:[.04,.8,.18],across:[0,-.17,.92],half:.2,height:.9,rise:1});
  return {x,z,h:0,key:"streets:alpine",yaw:0,scale:1,layer:"barriers",guard:{a:end(-1),b:end(1)},
    pose:[1.23,.19,0,0,.04,.8,.18,0,0,-.17,.92,0,x,0,z,1]};
}
function selected() {
  const items=[panel(),panel(.25)],all=sitesOf(items);
  expect(all).toHaveLength(2);
  const [picked]=standings(items,all,sites,land,models);
  expect(picked.loose).toBe(true);
  return {items,all,pick:{...picked,number:-1}};
}
test("a fitted panel can be picked alone and removed without taking the next post",()=>{
  const {items,all,pick}=selected();
  expect(clearOf(items,all,clear(base,[pick])!,models)).toEqual([items[1]]);
  expect(clearOf(items,all,base,models)).toEqual(items);
  const {plan,ids}=adopt(base,[pick])!;
  expect(clearOf(items,all,plan,models)).toEqual([items[1]]);
  expect(clearOf(items,all,removeObjects(plan,new Set(ids)),models)).toEqual([items[1]]);
  const [own]=placeObjects(plan.objects!,sites,land,models).items;
  own.pose!.forEach((v,i)=>expect(v).toBeCloseTo(items[0].pose![i],6));
  expect(guardWalls([own.guard!],paint).position).toEqual(guardWalls([items[0].guard!],paint).position);
});

test("road furniture keeps the same visual and contact transform through copy, a design change, save and reload",()=>{
  const {pick}=selected(),{plan,ids}=adopt(base,[pick])!;
  const updated=changeObjects(plan,new Set(ids),p=>({...p,x:p.x+4,y:p.y+6,turn:90,raise:2,scale:1.75}));
  const next=decode(encode(replanned(base,{...updated,fastDesign:{world:"alpine",density:0,roadside:false,seed:1}})));
  const removed=decode(encode(replanned(next,{...next,fastDesign:undefined})));
  const copy=put(removed,pickUp(removed,ids),{x:20,y:25},UNCHANGED)!;
  expect(poseOf(copy.objects!.rows[1]).panel).toEqual(poseOf(copy.objects!.rows[0]).panel!);
  const ac=trackScene(removed,kit,4),blender=trackScene(removed,kit,4,"glb");
  const matrix=ac.meshes.find(m=>m.name===pick.id)!.matrices!;
  expect(matrix).toEqual(blender.meshes.find(m=>m.name===pick.id)!.matrices!);
  expect(matrix[2]).toBeCloseTo(-1.23*1.75,5);
  expect(matrix[1]).toBeCloseTo(.19*1.75,5);
  expect(matrix[5]).toBeCloseTo(.8*1.75,5);
  expect(matrix[12]).toBe(4);
  expect(matrix[14]).toBe(26);
  expect(ac.guardLinks).toHaveLength(1);
  const old=guardWalls([panel().guard!],paint).position,wall=designWalls(ac,paint).at(-1)!.position;
  expect(wall.length).toBe(old.length);
  for(let i=0;i<wall.length;i+=3) {
    expect(wall[i]).toBeCloseTo(4+1.75*(old[i+2]-20),4);
    expect(wall[i+1]).toBeCloseTo(matrix[13]+1.75*old[i+1],4);
    expect(wall[i+2]).toBeCloseTo(26-1.75*old[i],4);
  }
  expect(trackScene(removeObjects(removed,new Set(ids)),kit,4).guardLinks).toHaveLength(0);
});

test("a saved fitted guard has a finite frame and is bound to an actual barrier model",()=>{
  const {pick}=selected(),{plan}=adopt(base,[pick])!;
  const bad=structuredClone(plan);
  bad.objects!.rows[0].push(0);
  expect(()=>validate(bad)).toThrow();
  const invalid=structuredClone(plan);
  invalid.objects!.rows[0][9]=Infinity;
  expect(()=>validate(invalid)).toThrow();
  const tree=structuredClone(plan);
  tree.objects!.models[0].id="tree/fir";
  expect(()=>validate(tree)).toThrow();
});

test("every fitted Fast Design barrier has its own site, including caps and catch fences",()=>{
  for (const world of ["alpine","touge","grandprix"] as const) {
    const design={world,density:0,seed:5,roadside:true};
    const sites=terrainSites(surface,120,design),mesh=shapeTerrain(sites,base.terrain!);
    const items=scenery(sites,mesh,design,models),all=sitesOf(items),seen=standings(items,all,sites,mesh,models);
    const wanted=items.filter(p=>p.guard).length;
    expect(wanted).toBeGreaterThan(10);
    expect(all.filter(({from},i)=>items[from].guard && seen[i].loose)).toHaveLength(wanted);
    const p=all.findIndex(({from})=>items[from].guard);
    expect(validate(adopt(base,[{...seen[p],number:-p-1}])!.plan)).toBeDefined();
  }
});

test("an isolated guard high on an uphill rock face keeps its number but cannot be hit or picked",()=>{
  const design={world:"alpine" as const,density:0,seed:1,roadside:true};
  const plots=terrainSites(surface,120,design);
  const piece=(level:number,end=5,dip=.6,at=plots)=>{
    // The four-metre modules run from x=0 to 4, 4 to 8, etc. A gap on each
    // side leaves the first standing alone, as beside a rocky hairpin.
    const positions=Float32Array.from([-1,0,2,4,end].flatMap(x=>{
      const h=x===2 ? level-dip : level;
      return [x,h,-8,x,h,-5];
    }));
    const triangles=Uint32Array.from([0,2,4,6].flatMap(i=>[i,i+1,i+2,i+1,i+3,i+2]));
    const mesh={...land,positions,triangles,distances:new Float32Array(10)};
    const items=scenery(at,mesh,design,models),all=sitesOf(items);
    const rails=items.filter(p=>p.guard),shown=clearOf(items,all,{},models).filter(p=>p.guard);
    return {all,rails,shown,items,mesh};
  };
  const low=piece(0),high=piece(2);
  expect(low.shown).toHaveLength(1);
  expect(high.all).toEqual(low.all);
  expect(high.rails).toHaveLength(1);
  expect(high.shown).toHaveLength(0);
  expect(piece(2,5,0).shown).toHaveLength(1);
  expect(piece(-2).shown).toHaveLength(1);
  expect(piece(.4).shown).toHaveLength(1);
  // A bank raises this rim above the opposite carriageway of a return.
  const sockets=plots.sockets!,rows=sockets.rows.map(r=>({...r,p:{...r.p,h:r.p.h+(r.p.z<0 ? 1.5 : 0)}}));
  expect(piece(2,5,.6,{...plots,sockets:{...sockets,rows}}).shown).toHaveLength(1);
  expect(piece(2,9).shown).toHaveLength(2);
  expect(piece(2,5,.6,{...plots,course:{...plots.course!,blocked:()=>true}}).shown).toHaveLength(1);
  // A clearing stays on that piece when the terrain is lowered again. A
  // transformed object belongs to the author even when its old site is hidden.
  const k=low.all.findIndex(({from})=>low.items[from].guard);
  const old=standings(low.items,low.all,plots,low.mesh,models)[k];
  const taken=adopt(base,[{...old,number:-k-1}])!;
  const moved=changeObjects(taken.plan,new Set(taken.ids),p=>({...p,raise:2}));
  expect(clearOf(low.items,low.all,moved,models).some(p=>p.guard)).toBe(false);
  const placed=placeObjects(moved.objects!,plots,high.mesh,models);
  expect(placed.items).toHaveLength(1);
  expect(placed.items[0].guard).toBeDefined();
  expect(placed.items[0].h).toBeCloseTo(2-.6+2,4);
});
