import {expect, test} from "bun:test";
import {reverse, split, trace, type Layout} from "../layout";
import {profile} from "../profile";
import {decode, encode} from "../project";
import {ribbon} from "../road";
import {measuredRoad, previewRoad} from "./measuredRoad";
import {STRIDE} from "./kn5Read";
import type {MappedRoad} from "./roads";

/** A measured strip and the same two triangles on each half as a deck in a KN5. */
function strip(from:number,to:number,height:(x:number,z:number)=>number,half=5,name="1ROAD_ground_0_0",material=0) {
  const vertices=new Float32Array(6*STRIDE/4);
  for (const [k,z] of [-half,0,half].entries()) for (const [j,x] of [from,to].entries()) {
    vertices.set([x,height(x,z),z,0,1,0,k/2,-j],(k*2+j)*STRIDE/4);
  }
  return {source:{name,material},vertices,indices:new Uint16Array([0,2,3,3,1,0,2,4,5,5,3,2])};
}

const road=(width:number,levels:MappedRoad["levels"]=[]):MappedRoad=>({line:[{x:0,y:0},{x:100,y:0}],width,levels});
const base={name:"River",route:"anchor 46 15\n0 0\n100 0\n",points:[],roads:[road(8)],materials:[{name:"ground_0_0"},{name:"asphalt"}]};
const point=(name:string,x:number,z:number,h:number)=>({name,matrix:[1,0,0,0,0,1,0,0,0,0,1,0,x,h,z,1]});
function surface(plan:Layout) {
  const path=trace(plan);
  return ribbon(plan,path,profile(plan,path));
}

test("a blueprint keeps exact centre heights and banking after the measurements are gone",()=>{
  const hill=(x:number,z:number)=>71.015625+Math.abs(x-50)*.0625-z*.03125;
  const meshes=[strip(0,50,hill),strip(50,100,hill)];
  const plan=decode(encode(measuredRoad({...base,meshes})));
  meshes[0].vertices.fill(0);
  expect(plan.land).toBeUndefined();
  expect(plan.levels).toEqual([]);
  expect(plan.nodes[0].curve.kind).toBe("band");
  expect(plan.width).toBe(8);
  const section=surface(plan).parts[0];
  for (const row of section.rows) {
    expect(row.h).toBeCloseTo(hill(row.x,row.y),10);
    expect(row.rise).toBeCloseTo(.125,10);
    expect(row.left.y).toBeCloseTo(-4,10);
  }
  expect(profile(plan,trace(plan)).at(50).height).toBe(hill(50,0));
  const edited=decode(encode(reverse(split(plan,0,.517))));
  for (const part of surface(edited).parts) for (const row of part.rows) {
    expect(row.h).toBeCloseTo(hill(row.x,row.y),10);
    expect(row.rise).toBeCloseTo(-.125,10);
  }
});

test("mapped structures retain their exact endpoints when the road points the other way",()=>{
  const plan=measuredRoad({...base,route:"100 0\n0 0",meshes:[strip(0,100,x=>.125*x)],
    roads:[road(8,[[.06125,.40125,"bridge"],[.40125,.8201,"tunnel"]])]});
  expect(plan.nodes.map(p=>p.structure)).toEqual([undefined,"tunnel","bridge",undefined,undefined]);
  for (const [i,x] of [100,82.01,40.125,6.125,0].entries()) expect(plan.nodes[i].x).toBeCloseTo(x,8);
  for (const p of surface(plan).parts) for (const row of p.rows) expect(row.grade).toBeCloseTo(-.125,8);
});

test("use the built deck edges at the abutments and the road below at a crossing",()=>{
  const meshes=[strip(0,100,()=>10),strip(18.375,81.625,(_,z)=>10-z*.0625,5.25,"1ROAD_deck_asphalt_0_0",1),
    strip(42,52,()=>17,10,"1ROAD_deck_asphalt_1_0",1)];
  const plan=measuredRoad({...base,meshes,roads:[road(8,[[.2,.8,"bridge"]])]});
  const parts=surface(plan).parts;
  expect(parts.map(p=>p.bridge)).toEqual([false,true,false]);
  expect(parts[1].rows[0].x).toBeCloseTo(18.375,8);
  expect(parts[1].rows.at(-1)!.x).toBeCloseTo(81.625,8);
  for (const row of parts[1].rows) {
    expect(row.left.y).toBeCloseTo(-5.25,8);
    expect(row.right.y).toBeCloseTo(5.25,8);
    expect(row.h).toBeCloseTo(10,8);
    expect(row.rise).toBeCloseTo(.328125,8);
  }
});

test("a repaired strip uses stitched ground, skipping the sides and any bridge above",()=>{
  const meshes=[strip(0,32,()=>9),strip(32,68,()=>4,5,"1ROAD_stitch_7",1),
    strip(32,53,()=>10,5,"1ROAD_stitch_4"),strip(53,68,()=>10,5,"1ROAD_stitchcut_3"),strip(68,100,()=>11),
    strip(0,100,()=>20,6,"1ROAD_deck_asphalt_4",1)];
  const plan=measuredRoad({...base,meshes,points:[point("AC_START_0",1,0,9)]});
  const elevation=profile(plan,trace(plan));
  for (const s of [40,60]) expect(elevation.at(s).height).toBe(10);
});

test("from a lap preview to the measured lap the timing seam and direction stay put",()=>{
  const lap={...base,route:"0 0\n40 0\n40 40\n0 40\n0 0\n"};
  for (const plan of [previewRoad(lap),measuredRoad({...lap,meshes:[strip(-1,41,(x,z)=>15+x/32-z/64,45)]})]) {
    expect(plan.closed).toBe(true);
    expect(plan.nodes.length).toBeGreaterThanOrEqual(3);
    const parts=surface(decode(encode(plan))).parts;
    const a=parts[0].rows[0], b=parts.at(-1)!.rows.at(-1)!;
    expect(a.x).toBeCloseTo(b.x,8);
    expect(a.y).toBeCloseTo(b.y,8);
    expect(parts[0].rows[1].x).toBeGreaterThan(a.x);
    expect(a.h).toBeCloseTo(b.h,8);
    expect(a.rise).toBeCloseTo(b.rise,8);
    expect(a.left.x).toBeCloseTo(b.left.x,8);
    expect(a.left.y).toBeCloseTo(b.left.y,8);
  }
});

test("extend the measured start under the last grid place, leave laps alone",()=>{
  const points=[point("M2_GRID_1",-16,0,8),point("M2_GRID_0",-8,0,9)];
  const plan=measuredRoad({...base,points,meshes:[strip(-20,100,x=>10+x/8)]});
  expect(plan.nodes[0].x).toBe(-16);
  expect(surface(plan).parts[0].rows[0].h).toBe(8);
  expect(plan.nodes.at(-1)!.x).toBe(100);
});

test("a survey cannot silently substitute a flat road when all heights are missing",()=>{
  expect(()=>measuredRoad({...base,meshes:[]})).toThrow(/road/i);
  expect(()=>previewRoad({...base,route:"anchor 1 2\n"})).toThrow(/route/i);
});

test("the approach meets a skewed abutment at its exact height, in both directions",()=>{
  const meshes=[strip(0,20,()=>60),strip(20,80,()=>48),strip(80,100,()=>61)];
  const slab=strip(20,80,(x,z)=>60+(x-20)/60-z*.0625,5,"1ROAD_deck_asphalt_0_0",1);
  // A 3-4-5 right triangle around the two centres, with the same crossfall on both ends.
  for (let i=0;i<slab.vertices.length;i+=STRIDE/4) {
    const z=slab.vertices[i+2];
    slab.vertices[i]+=z*7/25;
    slab.vertices[i+2]=z*24/25;
  }
  for (const forward of [true,false]) {
    const plan=measuredRoad({...base,route:forward ? "0 0\n100 0" : "100 0\n0 0",meshes:[...meshes,slab],roads:[road(8,[[.202,.798,"bridge"]])]});
    const {parts}=surface(plan), edge=parts[1].rows[0];
    expect(edge.x).toBeCloseTo(forward ? 20 : 80,5);
    expect(edge.h).toBeCloseTo(forward ? 60 : 61,5);
    expect(edge.rise).toBeCloseTo(forward ? .3125 : -.3125,5);
    expect(edge.left.x).toBeCloseTo(forward ? 18.6 : 81.4,5);
    expect(edge.left.y).toBeCloseTo(forward ? -4.8 : 4.8,5);
    expect(parts[0].rows.at(-1)!.left.x).toBeCloseTo(edge.left.x,6);
    expect(parts[0].rows.at(-1)!.h).toBe(edge.h);
  }
});

test("do not move a mapped city corner, its straight approaches or its lap start",()=>{
  const lap={...base,route:"0 0\n40 0\n40 40\n0 40\n0 0\n"};
  for (const plan of [previewRoad(lap),measuredRoad({...lap,meshes:[strip(-1,41,(x,z)=>15+x/32-z/64,45)]})]) {
    const rows=surface(plan).parts.flatMap(p=>p.rows);
    expect([rows[0].x,rows[0].y]).toEqual([0,0]);
    expect(rows.some(p=>p.x===40 && p.y===0)).toBe(true);
    expect(rows.every(p=>p.x===0 || p.x===40 || p.y===0 || p.y===40)).toBe(true);
    expect(trace(plan).length).toBeCloseTo(160,8);
  }
});

test("the steep deck, including its faulty step, survives above the lower road in the blueprint",()=>{
  // The actual driving surface climbs 25 %, then climbs twice as fast for a quarter metre.
  const meshes=[strip(0,100,()=>3),strip(20,50,x=>15+x*.25,4,"1ROAD_deck_asphalt_0_0",1),
    strip(50,50.25,x=>27.5+(x-50)*.5,4,"1ROAD_deck_asphalt_0_0",1),
    strip(50.25,80,x=>27.625+(x-50.25)*.25,4,"1ROAD_deck_asphalt_1_0",1)];
  const plan=decode(encode(measuredRoad({...base,meshes,roads:[road(8,[[.202,.798,"bridge"]])]})));
  const deck=surface(plan).parts.find(p=>p.bridge)!;
  expect(deck.rows.map(p=>[p.x,p.h])).toEqual([[20,20],[50,27.5],[50.25,27.625],[80,35.0625]]);
  const elevation=profile(plan,trace(plan));
  expect(elevation.at(50.125).height).toBe(27.5625);
  expect(elevation.at(50.125).grade).toBe(.5);
});
