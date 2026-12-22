import {test,expect} from "bun:test";
import {designCourse,roadAt,type Course} from "./designCourse";
import {add,blank,patch,trace} from "./layout";
import {profile,setLevel} from "./profile";
import {ribbon} from "./road";
import {edgeField,roadBoundary} from "./terrainField";
import {fitShells,section,glassAt} from "./designShells";
import type {Part} from "./export/scene";

function setup(world:Course["world"]) {
  const shape=add(blank(),[{x:0,y:0},{x:350,y:0},{x:830,y:42},{x:1620,y:60}]);
  const plan=setLevel(patch(patch(shape,1,{bank:-2}),2,{bank:4,width:15}),2,0,9);
  const road=trace(plan),surface=ribbon(plan,road,profile(plan,road));
  const {guide,open,edges}=roadBoundary(surface);
  return designCourse(guide,open,edgeField(edges),world);
}

function sample(name:string,position:number[]):Part {
  return {material:{name},position:new Float32Array(position),indices:Uint32Array.of(0,1,2,2,1,3),
    uv:Float32Array.of(0,1,0,0,1,1,1,0),normal:new Float32Array(position.length)};
}

test("the cave keeps its centre lamps rigid, wraps at the apron, and lifts only the lava rock",()=>{
  for (const ice of [true,false]) {
    const span={from:200,to:600,bays:22};
    expect(section(ice,"glass",2,9,0,400,5,span)).toEqual([2,9]);
    const [x,y]=section(ice,"liner",-20,12,0,400,5,span);
    expect(x).toBeCloseTo(-17);
    expect(y).toBe(12);
    if (!ice) {
      expect(section(ice,"cliff",10,19,0,400,5,span)[1]).toBeGreaterThan(20);
      expect(section(ice,"face",10,19,1,200,5,span)[1]).toBe(19);
    }
  }
});

test("curved ice and lava liners weld at every rib and mirrored exits reverse their winding",()=>{
  for (const world of ["ice","lava"] as const) {
    const course=setup(world),{from,to,bays}=course.spans[0];
    const liner=sample("liner",[-20,0,0,-20,9,0,-20,0,-18,-20,9,-18]);
    const portal=sample("face",[-20,0,0,-20,9,0,-20,0,1,-20,9,1]);
    const parts=fitShells(course,key=>key.endsWith(":bay") ? [liner] : key.endsWith(":portal") ? [portal] : []);
    const walls=parts.filter(s=>s.parts[0].material.name==="liner");
    const a=walls[0].parts[0],p=a.position;
    expect(walls[0].collision).toBe(true);
    expect(p.slice(6,12)).toEqual(p.slice(12,18));
    const f=roadAt(course.guide,from+(to-from)/bays),edge=f.at(-f.half-12);
    expect(p[6]).toBeCloseTo(edge.x,3);
    expect(p[7]).toBeCloseTo(edge.h,3);
    expect(p[8]).toBeCloseTo(edge.z,3);
    const mouths=parts.filter(s=>s.parts[0].material.name==="face").flatMap(s=>s.parts);
    expect(mouths[0].indices.slice(0,3)).toEqual(Uint32Array.of(0,1,2));
    expect(mouths.at(-1)!.indices.slice(-3)).toEqual(Uint32Array.of(3,1,2));
  }
});

test("Ocean glazing widens across the garage, follows the bank and stays closed across the finish",()=>{
  const course=setup("ocean"),s=course.pit!.centre;
  const f=roadAt(course.guide,s);
  const edge=glassAt(course,s,21,0),high=glassAt(course,s,21,6);
  expect(edge.z-f.z).toBeGreaterThan(32);
  expect(high.h-edge.h).toBeCloseTo(6);
  expect(high.z).toBeCloseTo(edge.z);
  const pane=sample("pane",[-21,0,0,21,0,0,-21,0,-32,21,0,-32]);
  pane.material.transparent=true;
  const ring=sample("rib",[-21,0,0,-21,6,0,-21,0,-.4,-21,6,-.4]);
  const shells=fitShells(course,key=>key==="aquarium:pane" ? [pane] : [ring]);
  const frames=shells.filter(s=>s.parts[0].material.name==="rib");
  expect(frames.reduce((n,m)=>n+m.parts[0].indices.length/6,0)).toBe(Math.round(course.guide.at(-1)!.s/32));
  const glass=shells.filter(m=>m.parts[0].material.transparent);
  expect(glass[0].parts[0].position[0]).toBeCloseTo(0);
  expect(glass.at(-1)!.parts[0].position.at(-3)!).toBeGreaterThan(1610);
  for (let i=1;i<glass.length;i++) {
    expect(glass[i-1].parts[0].position.slice(-6)).toEqual(glass[i].parts[0].position.slice(0,6));
  }
});

test("City puts different buildings over the two mouths, with lit panels on the middle third of each bay",()=>{
  const course=setup("city"),keys=new Set<string>();
  const panels=sample("panel",[-7,0,0,-7,7,0,-7,0,-6,-7,7,-6]);
  const shells=fitShells(course,key=>{ keys.add(key);return key.startsWith("tunnel") ? [panels] : []; });
  expect(keys.has("overpass:Gateway")).toBe(true);
  expect(keys.has("overpass:Works")).toBe(true);
  expect(keys.has("tunnel_lit")).toBe(true);
  const bays=course.spans.reduce((sum,c)=>sum+c.bays,0);
  expect(shells.reduce((sum,m)=>sum+m.parts[0].indices.length,0)).toBe(18*bays);
  expect(shells.every(s=>s.collision)).toBe(true);
});
