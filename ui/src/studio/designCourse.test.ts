import {expect, test} from "bun:test";
import {add,blank,patch,trace,type Layout} from "./layout";
import {profile,setLevel} from "./profile";
import {ribbon} from "./road";
import {DEFAULT_DESIGN} from "./fastDesign";
import {gateSites} from "./designSigns";
import {terrainSites} from "./terrain";
import {roadAt,pitWidth,apron,designCourse,pitPaint} from "./designCourse";
import {roadBoundary,edgeField} from "./terrainField";
import {SONG_DESIGNS,designKey} from "../musicSettings";

test("one circuit gantry leads the shared timing line even when it crosses the lap seam",()=>{
  const {guide,edges}=roadBoundary(build(route));
  const length=guide.at(-1)!.s;
  for (const start of [28,length-6]) {
    const course=designCourse(guide,false,edgeField(edges),"grandprix",[],false,undefined,undefined,
      {line:{start,finish:start},pits:null,looks:{gate:"jet"}});
    const signs=gateSites(course);
    expect(signs).toHaveLength(1);
    expect(signs[0].f.s).toBeCloseTo((start+16)%length);
    expect(signs[0].finish).toBe(false);
    expect(course.start).toBe(start);
    expect(course.finish).toBe(start);
  }
});

const route=add(blank(),[{x:0,y:0},{x:450,y:0},{x:2000,y:0}]);
const city={world:"city" as const,...DEFAULT_DESIGN};
function build(plan:Layout) {
  const path=trace(plan);
  return ribbon(plan,path,profile(plan,path));
}

test("all song designs adapt pit access, start and finish and retain each song world’s own open or covered sections",()=>{
  const surface=build(route);
  const {guide,open,edges}=roadBoundary(surface);
  for (const label of SONG_DESIGNS) {
    const world=designKey(label), course=designCourse(guide,open,edgeField(edges),world);
    expect(course.start).toBe(48);
    expect(course.finish).toBeCloseTo(1996);
    expect(course.pit?.slots).toBe(6);
    expect(course.spans.length>0).toBe(["city","desert","ice","lava","space"].includes(world));
    for (const [i,{from,to}] of course.spans.entries()) {
      expect(to-from).toBeLessThanOrEqual(342.01);
      expect(from).toBeGreaterThanOrEqual(160);
      expect(to).toBeLessThan(1911);
      expect(from).toBeGreaterThan(course.pit!.end+21);
      if (i) expect(from-course.spans[i-1].to).toBeGreaterThanOrEqual(850);
    }
  }
});

test("the whole approach and two ribs beyond each portal must clear neighbouring legs",()=>{
  const {guide}=roadBoundary(build(route));
  const nearest=(x:number,z:number)=>({h:0,d:x>510 && x<522 ? 0 : Math.abs(z)-5});
  const {spans}=designCourse(guide,true,nearest,"ice",[],true);
  expect(spans.length).toBeGreaterThan(0);
  expect(spans.every(({from,to})=>to<510-34 || from>522+34)).toBe(true);
});

test("both painted pit access lines ease into the service lane with ten dashes at each mouth",()=>{
  const {guide,open,edges}=roadBoundary(build(route));
  const course=designCourse(guide,open,edgeField(edges),"alpine");
  const paint=pitPaint(course)!;
  expect(paint.collision).toBe(false);
  const [lines,dashes]=paint.parts;
  expect(lines.indices.length).toBe(2*64*6);
  expect(dashes.indices.length).toBe(20*6);
  const pos=lines.position;
  expect(pos[0]).toBeCloseTo(course.pit!.start,3);
  expect(pos.at(-3)!).toBeCloseTo(course.pit!.end,3);
  expect(pos[2]).toBeLessThan(5);
  expect(pos[64*6+2]).toBeCloseTo(5+9.47-.065/2,3);
  expect(pitPaint({...course,pit:undefined})).toBeUndefined();
});

test("infrastructure switches remove just their own fitted geometry, keeping timing and the original road",()=>{
  const surface=build(route);
  const original=terrainSites(surface,120,city).course!;
  const noPits=terrainSites(surface,120,{...city,hidden:["pits"]}).course!;
  const noTunnels=terrainSites(surface,120,{...city,hidden:["tunnels"]}).course!;
  const noGates=terrainSites(surface,120,{...city,hidden:["gates"]}).course!;
  expect(original.spans.length).toBeGreaterThan(0);
  expect(noPits.pit).toBeUndefined();
  expect(noPits.spans).toEqual(original.spans);
  expect(noTunnels.pit).toEqual(original.pit!);
  expect(noTunnels.spans).toHaveLength(0);
  expect(gateSites(noTunnels)).toHaveLength(2);
  expect(gateSites(noGates)).toHaveLength(0);
  expect(noGates.start).toBe(original.start);
  expect(noGates.finish).toBe(original.finish);
});

test("a banked inclined pit uses the exact pavement and terrain edges and never changes the road",()=>{
  const sloped=setLevel(setLevel(patch(patch(patch(route,0,{bank:2}),1,{bank:2}),2,{bank:2}),1,0,9),2,0,40);
  const surface=build(sloped),before=structuredClone(surface.parts);
  const sites=terrainSites(surface,120,city);
  expect(sites.course?.pit).toBeDefined();
  const {guide,pit}=sites.course!,lane=apron(guide,pit!);
  expect(surface.parts).toEqual(before);
  expect(pitWidth(pit!,pit!.start)).toBeCloseTo(0);
  expect(pitWidth(pit!,pit!.centre)).toBeCloseTo(23.5);
  expect(pitWidth(pit!,pit!.end)).toBeCloseTo(0);
  const frame=roadAt(guide,pit!.centre);
  expect(frame.right[1]).toBeCloseTo(-Math.sin(2*Math.PI/180),4);
  expect(frame.forward[1]).toBeCloseTo(.02,3);
  const all=new Set<string>();
  for (let k=0;k<lane.position.length;k+=3) all.add(lane.position.subarray(k,k+3).join(","));
  for (const [i,row] of guide.entries()) {
    if (!pitWidth(pit!,row.s)) continue;
    const edge=sites.points[2*i+1];
    expect(all.has(Float32Array.of(row.right.x,row.h-row.rise,row.right.y).join(","))).toBe(true);
    expect(all.has(Float32Array.of(edge.x,edge.h,edge.z).join(","))).toBe(true);
  }
  for (let i=0;i<lane.indices.length;i+=3) {
    const p=lane.position,[a,b,c]=lane.indices.subarray(i,i+3).map(k=>3*k);
    expect((p[b+2]-p[a+2])*(p[c]-p[a])-(p[b]-p[a])*(p[c+2]-p[a+2])).toBeGreaterThan(0);
  }
  expect(terrainSites(surface,120,{...city,roadside:false}).course).toBeUndefined();
});

test("pit access and tunnel shells leave short straights, steep climbs and adjacent return legs clear",()=>{
  const short=terrainSites(build(add(blank(),[{x:0,y:0},{x:95,y:0}])),100,city);
  expect(short.course?.pit).toBeUndefined();
  expect(short.course?.spans).toHaveLength(0);
  const steep=setLevel(setLevel(route,1,0,80),2,0,360);
  expect(terrainSites(build(steep),100,city).course?.pit).toBeUndefined();
  const {guide,open}=roadBoundary(build(route));
  const cramped=designCourse(guide,open,()=>({d:1,h:0}),"space");
  expect(cramped.pit).toBeUndefined();
  expect(cramped.spans).toHaveLength(0);
});
