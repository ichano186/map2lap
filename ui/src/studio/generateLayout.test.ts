import {expect, test} from "bun:test";
import {courseSurface} from "./courseSurface";
import {designCourse} from "./designCourse";
import {crossings} from "./bridges";
import {cornerCount,generateLayout, type GeneratorOptions} from "./generateLayout";
import {isSteep} from "./grades";
import {troubles} from "./joints";
import {trace} from "./layout";
import {profile} from "./profile";
import {decode} from "./project";
import {ribbon} from "./road";
import {startShape} from "./startPit";
import {edgeField,roadBoundary} from "./terrainField";

const base:GeneratorOptions={closed:true,length:4200,width:12,style:"balanced",grade:6,seed:42};

test("a variation is a reproducible editable layout, independent of elevation",()=>{
  const plan=generateLayout(base);
  expect(generateLayout(base)).toEqual(plan);
  expect(decode(JSON.stringify(plan))).toEqual(plan);
  expect(generateLayout({...base,seed:43}).nodes).not.toEqual(plan.nodes);
  const flat=generateLayout({...base,grade:0});
  expect(flat.nodes).toEqual(plan.nodes);
  expect(flat.levels).toEqual([]);
  expect(plan.levels.length).toBeGreaterThan(2);
  expect(plan.nodes.every(p=>p.curve.kind==="line" || p.curve.kind==="arc")).toBe(true);
});

for (const closed of [true,false]) {
  const name=closed ? "circuit" : "route";
  test(name+" has a level start with a grid and connected pits for twenty cars",()=>{
    const plan=generateLayout({...base,closed});
    const road=trace(plan),height=profile(plan,road);
    const start=startShape(plan,road,height)!;
    expect(start.slots).toHaveLength(20);
    expect(start.pit!.boxes).toHaveLength(20);
    // The boxes stand beside the line, as those of a start area that was drawn.
    const {yard}=start.ground!;
    expect(yard.centre).toBeCloseTo(start.line);
    for(const s of [yard.start,yard.end]) expect(height.at((s+road.length)%road.length).height).toBeCloseTo(0);
    expect(height.at(road.length).grade).toBeCloseTo(0);
    if(closed) expect(height.at(road.length).height).toBeCloseTo(0);
    // A design takes over exactly these pits, and every car starts in its box.
    const surface=courseSurface(plan,road,height),{guide,open,edges}=roadBoundary(surface);
    expect(designCourse(guide,open,edgeField(edges),"grandprix",[],false,undefined,undefined,surface).pit).toEqual(yard);
    expect(start.ground!.open).toBe(true);
    const bends=(style:GeneratorOptions["style"])=>generateLayout({...base,style,closed}).nodes.filter(n=>n.curve.kind==="arc").length;
    expect(bends("technical")).toBeGreaterThan(bends("fast"));
  });
  test(name+" variants meet length and grade without folds, kinks or unprotected crossings",()=>{
    for(const style of ["fast","balanced","technical"] as const) for(const [length,width] of [[2000,16],[4200,12],[12000,6]]) {
      for(const seed of [1,9,147,9999]){
        const plan=generateLayout({...base,closed,length,width,style,seed});
        const road=trace(plan), height=profile(plan,road);
        expect(plan.closed).toBe(closed);
        expect(plan.width).toBe(width);
        expect(road.length).toBeCloseTo(length,1);
        expect(startShape(plan,road,height)!.problems).toEqual([]);
        expect(isSteep(height,base.grade)).toBe(false);
        expect(isSteep(height,base.grade*.9)).toBe(true);
        expect(troubles(plan)).toEqual([]);
      }
    }
  });
}

test("custom corner count and an uphill stage are carried by ordinary arcs and height marks",()=>{
  for (const closed of [true,false]) {
    const plan=generateLayout({...base,closed,corners:17,grade:9,hills:3,climb:!closed});
    expect(plan.nodes.filter(n=>n.curve.kind==="arc")).toHaveLength(17);
    const road=trace(plan),height=profile(plan,road);
    if(!closed) expect(height.at(road.length).height).toBeGreaterThan(80);
    expect(isSteep(height,9)).toBe(false);
  }
});

test("a dense circuit keeps every bend even when the first outlines run out of turning room",()=>{
  for(const seed of [3104,5184,6032]) {
    const plan=generateLayout({...base,length:6800,width:16,corners:40,seed});
    expect(plan.nodes.filter(n=>n.curve.kind==="arc")).toHaveLength(40);
    expect(trace(plan).length).toBeCloseTo(6800,1);
    expect(troubles(plan)).toEqual([]);
  }
});

test("rolling stages mix linked turns with changes of direction",()=>{
  const plan=generateLayout({...base,closed:false,corners:18});
  const turns=plan.nodes.flatMap(n=>n.curve.kind==="arc" ? [Math.sign(n.curve.sweep)] : []);
  expect(turns.some((t,i)=>t===turns[i+1])).toBe(true);
  expect(turns.some((t,i)=>t===-turns[i+1])).toBe(true);
});

test("the disabled hill count has no effect on a steady climb",()=>{
  const stage={...base,closed:false,climb:true};
  expect(generateLayout({...stage,hills:1}).levels).toEqual(generateLayout({...stage,hills:8}).levels);
});

test("automatic variations mix bend counts, overpasses and simple layouts while manual counts stay fixed",()=>{
  for(const closed of [true,false]){
    const counts=new Set<number>(),structures=new Set<string>();
    for(let seed=1;seed<=12;seed++){
      const options={...base,closed,seed};
      const plan=generateLayout(options);
      const bends=plan.nodes.filter(n=>n.curve.kind==="arc").length;
      expect(bends).toBe(cornerCount(options));
      counts.add(bends);
      structures.add(plan.nodes.find(n=>n.structure)?.structure ?? "none");
      expect(cornerCount({...options,corners:13})).toBe(13);
    }
    expect(counts.size).toBeGreaterThanOrEqual(5);
    expect(structures).toEqual(new Set(["none","bridge","tunnel"]));
  }
});

test("crossing variants have a level span with clearance, an unobstructed start and an editable profile",()=>{
  for(const closed of [true,false]) for(const crossing of ["bridge","tunnel"] as const){
    for(const [length,corners,grade] of [[2000,6,6],[4200,17,4],[6800,40,12],[12000,35,3]]) {
      const plan=generateLayout({...base,closed,crossing,length,corners,grade,width:16,seed:corners});
      const road=trace(plan),height=profile(plan,road);
      const passes=crossings(ribbon(plan,road,height));
      expect(passes).toHaveLength(1);
      const [pass]=passes;
      expect(pass.bridged).toBe(true);
      expect(pass.buried).toBe(crossing==="tunnel");
      expect(pass.missing).toBeLessThan(0);
      expect(height.at(pass.upper.s).grade).toBeCloseTo(0);
      expect(height.at(pass.lower.s).grade).toBeCloseTo(0);
      const start=startShape(plan,road,height)!;
      expect(start.problems).toEqual([]);
      expect(height.at(start.ground!.yard.end).height).toBeCloseTo(0);
      expect(road.length).toBeCloseTo(length,1);
      expect(plan.nodes.filter(n=>n.curve.kind==="arc")).toHaveLength(corners);
      expect(isSteep(height,grade)).toBe(false);
      expect(troubles(plan)).toEqual([]);
      expect(decode(JSON.stringify(plan))).toEqual(plan);
    }
  }
});

test("flat roads and disabled crossings never intersect",()=>{
  for(const closed of [true,false]) for(const seed of [3,4,8]){
    for(const options of [{grade:0,crossing:"bridge" as const},{grade:8,crossing:"none" as const}]){
      const plan=generateLayout({...base,closed,seed,...options});
      const road=trace(plan);
      expect(crossings(ribbon(plan,road,profile(plan,road)))).toEqual([]);
    }
  }
});

test("rolling variations move the crests as well as changing their heights",()=>{
  const positions=(seed:number)=>{
    const plan=generateLayout({...base,seed,crossing:"none",hills:3});
    const road=trace(plan), start=road.sections[0].length;
    return profile(plan,road).keys.filter(p=>p.h>0).map(p=>Math.round((p.s-start)/(road.length-60-start)*100));
  };
  expect(positions(1)).not.toEqual(positions(2));
});

test("an uphill crossing never descends and the road falls back to one level without ramp space",()=>{
  const uphill=generateLayout({...base,closed:false,climb:true,crossing:"bridge"});
  const road=trace(uphill),elevation=profile(uphill,road);
  expect(uphill.nodes.some(n=>n.structure==="bridge")).toBe(true);
  expect(elevation.descent).toBeCloseTo(0);
  expect(isSteep(elevation,base.grade)).toBe(false);
  const short=generateLayout({...base,length:2000,grade:1,crossing:"tunnel"});
  expect(short.nodes.some(n=>n.structure)).toBe(false);
  expect(troubles(short)).toEqual([]);
});
