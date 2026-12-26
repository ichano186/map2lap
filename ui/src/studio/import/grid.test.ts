import {expect,test} from "bun:test";
import {courseSurface} from "../courseSurface";
import {drop} from "../cut";
import {drawFrom} from "../drawing";
import {frame,markers} from "../export/markers";
import {markings} from "../export/markings";
import type {Scene} from "../export/scene";
import {add,blank,type Layout,reverse,setRoadWidth,trace} from "../layout";
import {roadMesh} from "../pavement";
import {profile,setLevel} from "../profile";
import {decode,edit,encode,history} from "../project";
import {closeCircuit,reanchorPit,fitStart,setLine,startShape} from "../startPit";
import {withGrid} from "./grid";
import {measuredRoad} from "./measuredRoad";
import {streetDetails} from "../measured/roadParts";

const point=(name:string,x:number,z:number,h=.15)=>({name,matrix:[0,0,-1,0,0,1,0,0,1,0,0,0,x,h,z,1]});
const gate=(name:string,x:number,left=-4,right=4)=>[point(name+"_L",x,left),point(name+"_R",x,right)];
const stage=add({...blank(),width:8},[{x:0,y:0},{x:258,y:0}]);
const points=[
  ...gate("AC_AB_START",44,-4,6), ...gate("AC_AB_FINISH",256,-15,6),
  ...gate("AC_TIME_1",108), ...gate("AC_TIME_2",186),
  point("AC_HOTLAP_START_0",3,0),
  ...[40,32,24,16,8.5,8].map((x,i)=>point("M2_GRID_"+i,x,0)),
  ...[40,32,24,16,8].map((x,i)=>point("AC_START_"+i,x,i%2 ? 1.7 : -1.65))
];

function grid(plan:Layout) {
  const road=trace(plan),level=profile(plan,road),start=startShape(plan,road,level)!;
  const surface=courseSurface(plan,road,level,start),scene={deck:roadMesh(surface),surface,closed:plan.closed} as Scene;
  const result=markers(scene),at=(name:string)=>result.nodes.find(n=>n.name===name)!.matrix;
  return {start,at,result,deck:scene.deck,paint:()=>markings(scene,result)};
}

test("the starting places, solo start, grid paint and all timing lines are independent of extra approach guides",()=>{
  const copy=decode(encode(withGrid(stage,points)));
  expect(copy.grid?.slots).toBe(5);
  expect(copy.grid?.gap).toBeCloseTo(16,6);
  expect(copy.grid?.columns).toBe(2);
  const {start,at,result,paint}=grid(copy);
  expect(start.line).toBeCloseTo(44,6);
  expect(start.slots).toHaveLength(5);
  expect(start.slots[0].reduce((s,p)=>s+p.x/4,0)).toBeCloseTo(40,5);
  expect(start.slots[0].reduce((s,p)=>s+p.y/4,0)).toBeCloseTo(-1.65,5);
  expect(result.finish).toBeCloseTo(256,5);
  for (const {name,matrix} of points) if (name.startsWith("AC_")) {
    const m=at(name);
    for (let k=0;k<16;k++) expect(m[k]).toBeCloseTo(matrix[k],5);
  }
  expect(at("AC_PIT_0")).toEqual(at("AC_START_0"));
  const p=paint().parts[1].position;
  expect(p[0]).toBeCloseTo(42.65,4);
  expect(p[2]).toBeCloseTo(-2.95,4);
});

test("changing the grid or choosing another start uses the ordinary controls, undo restores all places",()=>{
  const before=withGrid(stage,points),after=fitStart(before,{...before,grid:{...before.grid!,slots:3,gap:12}});
  const state=edit(history(before),{commit:after});
  const changed=grid(state.saved);
  expect(changed.start.line).toBeCloseTo(44,5);
  expect(changed.at("AC_AB_FINISH_R")).toEqual(grid(before).at("AC_AB_FINISH_R"));
  expect(changed.at("AC_TIME_1_L")).toEqual(grid(before).at("AC_TIME_1_L"));
  expect(changed.at("AC_HOTLAP_START_0")).toEqual(grid(before).at("AC_HOTLAP_START_0"));
  expect(changed.result.slots).toBe(3);
  expect(changed.at("AC_START_0")[12]-changed.at("AC_START_1")[12]).toBeCloseTo(6,5);
  expect(changed.at("AC_START_0")[14]).toBeCloseTo(-2,5);
  const back=edit(state,"undo").saved;
  expect(grid(back).at("AC_START_0")[14]).toBeCloseTo(-1.65,5);
  const moved=grid(setLine(back,0,.5)!);
  expect(moved.start.line).toBeCloseTo(129,5);
  expect(moved.at("AC_AB_START_L")[12]).toBeCloseTo(129,5);
  expect(grid(reverse(before)).at("AC_START_0")[8]).toBeLessThan(-.99);
});

test("changing only the car count keeps the timed lap and each existing car at its own station",()=>{
  const loop=add({...blank(),width:8,closed:true},[{x:0,y:0},{x:120,y:0},{x:120,y:100},{x:-100,y:100},{x:-100,y:0}]);
  const road={...loop,nodes:loop.nodes.map(p=>({...p,curve:{kind:"line" as const}}))};
  const before=withGrid(road,[...gate("AC_TIME_0",28,-9,10),...gate("AC_TIME_1",66),...gate("AC_TIME_2",94),
    point("AC_START_0",24,-1.7),point("AC_START_1",16,1.8),point("AC_HOTLAP_START_0",-4,0)]);
  const original=grid(before);
  for (const slots of [1,3,6]) {
    const changed=grid(decode(encode(fitStart(before,{...before,grid:{...before.grid!,slots}}))));
    expect(changed.result.slots).toBe(slots);
    expect(changed.start.line).toBeCloseTo(28,5);
    for (const {name,matrix} of original.result.nodes) {
      if (name.startsWith("AC_TIME_") || name==="AC_START_0" || name==="AC_HOTLAP_START_0") expect(changed.at(name)).toEqual(matrix);
    }
    if (slots===6) expect(changed.at("AC_START_5")[12]).toBeCloseTo(-16,5);
  }
});

test("an open grid grows behind its timing line and keeps the finish, splits and solo start in world space",()=>{
  const before=withGrid(stage,points);
  const longer=fitStart(before,{...before,grid:{...before.grid!,slots:10}});
  const after=grid(decode(encode(longer)));
  expect(after.result.slots).toBe(10);
  for (const {name,matrix} of points) if (name.startsWith("AC_")) {
    const actual=after.at(name);
    for (let k=12;k<15;k++) expect(actual[k]).toBeCloseTo(matrix[k],5);
  }
  expect(after.at("AC_START_9")[12]).toBeCloseTo(-32,5);
});

test("the placements follow the current road width, height and direction",()=>{
  const before=withGrid(stage,points),wide=setRoadWidth(before,12);
  expect(grid(wide).at("AC_START_0")[14]).toBeCloseTo(-1.65*1.5,5);
  const raised=setLevel(setLevel(wide,0,0,5),0,1,5);
  expect(grid(raised).at("AC_START_0")[13]).toBeCloseTo(5.15,5);
});

test("a circuit can put its timing gate inside the first section and wrap its rear cars to the last one",()=>{
  const loop=add({...blank(),width:8,closed:true},[{x:0,y:0},{x:100,y:0},{x:100,y:100},{x:-100,y:100},{x:-100,y:0}]);
  const road={...loop,nodes:loop.nodes.map(p=>({...p,curve:{kind:"line" as const}}))};
  const entries=[...gate("AC_TIME_0",6),point("AC_START_0",2,-1),point("AC_START_1",-6,1),point("AC_HOTLAP_START_0",-12,0)];
  const {start,result,at,paint}=grid(decode(encode(withGrid(road,entries))));
  for (const style of [undefined,"none","grandprix","jet"] as const) {
    const changed={...withGrid(road,entries),looks:{originalGate:true as const,gate:style}};
    expect(grid(decode(encode(changed))).result.nodes).toEqual(result.nodes);
  }
  expect(start.line).toBeCloseTo(6,5);
  expect(result.slots).toBe(2);
  expect(at("AC_TIME_0_L")[12]).toBeCloseTo(6,5);
  expect(at("AC_START_1")[12]).toBeCloseTo(-6,5);
  const lines=paint().parts[0].position;
  expect(lines.every((v,i)=>i%3!==0 || Math.abs(v-6)<.61)).toBe(true);
  const seam=grid(withGrid(road,[...gate("AC_TIME_0",.2),point("AC_START_0",-2,-1)]));
  const boxes=seam.paint().parts[1].position;
  expect(boxes.some((v,i)=>i%3===0 && Math.abs(v-.75)<.001)).toBe(true);
  const bent=add({...blank(),width:8,closed:true},[{x:0,y:0},{x:60,y:0},{x:60,y:60},{x:0,y:60}]);
  const corner={...bent,nodes:bent.nodes.map(p=>({...p,curve:{kind:"line" as const}}))};
  const bend=grid(withGrid(corner,[...gate("AC_TIME_0",.2),point("AC_START_0",0,8)]));
  const stripe=bend.paint().parts[0].position;
  const [x,,z]=frame(bend.deck,trace(corner).length-.4).surface(-.5);
  expect(stripe[0]).toBeCloseTo(x,4);
  expect(stripe[2]).toBeCloseTo(z,4);
});

test("a saved individual grid must have one valid placement per car and use valid print indices",()=>{
  const plan=withGrid(stage,points), places=plan.grid!.places!;
  const print={owner:"start" as const,material:1,vertices:[0,0,0,0,0,1,1,1,1,0,1,2,2,1,1],indices:[0,1,2]};
  places.prints=[print];
  expect(decode(encode(plan)).grid).toEqual(plan.grid!);
  print.indices[2]=3;
  expect(()=>decode(encode(plan))).toThrow();
  print.indices[2]=2;
  places.cars.pop();
  expect(()=>decode(encode(plan))).toThrow();
});

test("without both a timing gate and starting places there is no invented grid",()=>{
  expect(withGrid(stage,points.filter(p=>p.name.startsWith("M2_GRID_")))).toBe(stage);
  expect(withGrid(stage,gate("AC_AB_START",44))).toBe(stage);
});

test("the checkerboard and brackets are a single relative layer of road paint on the pictured street",()=>{
  function quad(name:string,material:number,x:number,span:number,half:number) {
    const h=material ? .03 : 0;
    const vertices=Float32Array.from([[x,-half],[x,half],[x+span,-half],[x+span,half]]
      .flatMap(([a,b],k)=>[a,h,b,0,1,0,k%2,k>>1,1,0,0]));
    return {source:{name,material},vertices,indices:Uint16Array.of(0,1,2,2,1,3)};
  }
  const meshes=[quad("1ROAD_ground_0_0",0,0,258,5),quad("nocol_gate_band_start",1,43.4,1.2,4.6),
    quad("nocol_gate_band_finish",1,255.4,1.2,5.1),quad("nocol_grid_0",2,42.65,.1,1.3)];
  const plan=decode(encode(measuredRoad({name:"Stage",route:"anchor 46 15\n0 0\n258 0\n",
    points:points.filter(p=>!p.name.startsWith("M2_GRID_")),meshes,pictures:{material:i=>i+1},
    roads:[{width:8,line:[{x:0,y:0},{x:258,y:0}],levels:[]}],materials:[{name:"ground_0_0"},{name:"checker"},{name:"grid"}]})));
  const road=trace(plan),surface=courseSurface(plan,road,profile(plan,road)),deck=roadMesh(surface);
  const tile={texture:"street",metres:16,pictures:[{name:"street"},{name:"checker"},{name:"boxes"}]};
  const draw=streetDetails(deck.facets,tile);
  expect(draw).toHaveLength(3);
  for (const [k,p] of draw.entries()) {
    const {vertices:v}=meshes[k+1];
    expect(p.material.name).toBe(tile.pictures[meshes[k+1].source.material].name);
    for (let j=0;j<4;j++) {
      expect(p.position.slice(3*j,3*j+3)).toEqual(v.slice(11*j,11*j+3));
      expect(p.uv.slice(2*j,2*j+2)).toEqual(v.slice(11*j+6,11*j+8));
    }
  }
  const scene={deck,surface,closed:false,gridPaint:true} as Scene;
  expect(markings(scene,markers(scene)).parts).toEqual([]);
  expect(streetDetails(deck.facets,{texture:"plain",metres:16})).toEqual([]);
  expect(markings({...scene,gridPaint:false},markers(scene)).parts).toHaveLength(2);
});

test("a longer replacement before an individual timing line keeps the gate and cars at their section",()=>{
  const loop=add({...blank(),width:8,closed:true},[{x:-250,y:0},{x:-120,y:0},{x:0,y:0},{x:120,y:0},{x:120,y:100},{x:-250,y:100}]);
  const road={...loop,nodes:loop.nodes.map(p=>({...p,curve:{kind:"line" as const}}))};
  const entries=[...gate("AC_TIME_0",28),point("AC_START_0",24,-1.7),point("AC_START_1",16,1.8),point("AC_HOTLAP_START_0",-4,0)];
  const before=withGrid(road,entries), lost=reanchorPit(before,drop(before,0));
  expect(lost.closed).toBe(true);
  const pen=drawFrom(lost,0);
  const longer=pen.finish(closeCircuit(add(pen.plan,[{x:-200,y:-60}])));
  const after=decode(encode(reanchorPit(lost,longer)));
  expect(trace(after).length).toBeGreaterThan(trace(before).length+10);
  const {at}=grid(after);
  for (const {name,matrix} of entries) for (let k=12;k<15;k++) expect(at(name)[k]).toBeCloseTo(matrix[k],5);
});
