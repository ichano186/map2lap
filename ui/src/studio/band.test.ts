import {expect, test} from "bun:test";
import {pull} from "./bends";
import {bandRows, type BandRow} from "./band";
import {distance, point, sectionAt} from "./curves";
import {cut, drop, erasePoint, merge, mergeable} from "./cut";
import {troubles} from "./joints";
import {applyCurve, count, isLap, movePoint, reverse, trace, translate, type Layout} from "./layout";
import {profile, setLevel} from "./profile";
import {validate} from "./project";
import {ribbon} from "./road";

/** A wavy road of two kilometres over a hill, as one band. */
const wave: BandRow[] = Array.from({length:1001},(_,i)=>[i*2,40*Math.sin(i/60),100+20*Math.sin(i/200),i*2]);
const route = (rows = wave): Layout => ({version:1,name:"r",closed:false,width:8,nextId:3,levels:[],nodes:[
  {id:1,x:rows[0][0],y:rows[0][1],curve:{kind:"band",rows}},{id:2,x:rows.at(-1)![0],y:rows.at(-1)![1],curve:{kind:"auto"}}]});
const ring = (): Layout => {
  const rows: BandRow[] = Array.from({length:401},(_,i)=>{ const a = 2*Math.PI*(i%400)/400; return [300*Math.sin(a),-300*Math.cos(a),10+5*Math.sin(a),i*4.71]; });
  return {version:1,name:"l",closed:true,width:8,nextId:2,levels:[],nodes:[{id:1,x:0,y:-300,curve:{kind:"band",rows,ends:[{x:1,y:0},{x:1,y:0}]}}]};
};
const at = (plan: Layout, s: number) => { const road = trace(plan); return {...sectionAt(road,s).position,h:profile(plan,road).at(s).height}; };
const near = (a: {x:number;y:number;h:number}, b: {x:number;y:number;h:number}, digits = 6) => {
  expect(a.x).toBeCloseTo(b.x,digits); expect(a.y).toBeCloseTo(b.y,digits); expect(a.h).toBeCloseTo(b.h,digits);
};

test("a band has its own course and heights with two points, and nothing to complain about",()=>{
  const plan = validate(route()), road = trace(plan);
  expect(count(plan)).toBe(1);
  expect(road.sections[0].samples).toHaveLength(1001);
  near(at(plan,0),{x:0,y:0,h:100});
  const {s} = road.sections[0].samples[500];
  near(at(plan,s),{x:1000,y:wave[500][1],h:wave[500][2]});
  expect(troubles(plan)).toEqual([]);
  const surface = ribbon(plan,road,profile(plan,road));
  expect(Math.max(...surface.parts[0].rows.map(r=>r.h))).toBeCloseTo(120,1);
});

test("a cut through a band moves nothing, wherever it goes, and merging gives the same band back",()=>{
  const plan = route(), {length} = trace(plan);
  for (const t of [.2003,.5,.77777]) {
    const two = validate(cut(plan,0,t)!);
    expect(two.nodes).toHaveLength(3);
    expect(trace(two).length).toBeCloseTo(length,6);
    expect(troubles(two)).toEqual([]);
    for (let s=0; s<=length; s+=37.3) near(at(two,s),at(plan,s));
    const one = merge(two,{point:1})!.plan;
    expect(one.nodes).toHaveLength(2);
    for (let s=0; s<=length; s+=37.3) near(at(one,s),at(plan,s));
    expect(erasePoint(two,1).nodes).toHaveLength(2);
  }
});

test("a lap is one band with a single point, and can be cut, merged and opened",()=>{
  const plan = validate(ring()), {length} = trace(plan);
  expect(isLap(plan)).toBe(true);
  expect(count(plan)).toBe(1);
  expect(troubles(plan)).toEqual([]);
  const two = validate(cut(plan,0,.3)!);
  expect(count(two)).toBe(2);
  expect(troubles(two)).toEqual([]);
  expect(mergeable(two,{point:1})).toEqual({joint:1});
  const one = validate(merge(two,{point:1})!.plan);
  expect(one.nodes).toHaveLength(1);
  expect(trace(one).length).toBeCloseTo(length,6);
  expect(mergeable(one,{section:0})).toBeNull();
  const open = validate(drop(two,1));
  expect(open.closed).toBe(false);
  expect(trace(open).length).toBeCloseTo(length*.3,6);
  near(at(open,50),at(plan,50));
  expect(drop(plan,0).nodes).toEqual([]);
});

test("a pull bends the road around the pointer. The rest and both ends stay where they are",()=>{
  const plan = route(), road = trace(plan), t = .5, from = point(road.sections[0],t), delta = {x:0,y:10};
  const bent = validate(pull(plan,0,t,delta)), now = trace(bent);
  expect(Math.min(...now.sections[0].samples.map(p=>distance(p,{x:from.x,y:from.y+10})))).toBeLessThan(1.1);
  const rows = bandRows(bent.nodes[0].curve as never);
  expect(rows).toHaveLength(1001);
  const changed = rows.flatMap((r,i)=>Math.hypot(r[0]-wave[i][0],r[1]-wave[i][1]) > 1e-9 ? [i] : []);
  expect(changed[0]).toBeGreaterThan(400);
  expect(changed.at(-1)!).toBeLessThan(600);
  expect(troubles(bent)).toEqual([]);
  // Close to an end there is no room for the whole pull.
  const edge = trace(pull(plan,0,.004,{x:0,y:40}));
  expect(distance(edge.sections[0].samples[4],trace(plan).sections[0].samples[4])).toBeLessThan(4);
});

test("moving a point carries the road beside it on both sides without a kink",()=>{
  const plan = cut(route(),0,.5)!, p = plan.nodes[1], moved = movePoint(plan,1,{x:p.x+3,y:p.y+12});
  expect(troubles(moved)).toEqual([]);
  const road = trace(moved);
  expect(distance(road.sections[1].a,{x:p.x+3,y:p.y+12})).toBeLessThan(1e-9);
  for (const s of [10,300]) near(at(moved,s),at(plan,s));
  const one = movePoint(ring(),0,{x:0,y:-320}), far = trace(one).sections[0].samples[200];
  expect(distance(far,{x:0,y:300})).toBeLessThan(1e-6);
  expect(troubles(one)).toEqual([]);
  const shifted = translate(plan,0,{x:0,y:20});
  expect(trace(shifted).sections[0].samples[250].y).toBeCloseTo(trace(plan).sections[0].samples[250].y+20,6);
});

test("a height mark gives the real height there and lets the road's own hills stand elsewhere",()=>{
  const plan = route(), {length} = trace(plan), raised = setLevel(plan,0,.5,at(plan,length/2).h+5);
  expect(at(raised,length/2).h).toBeCloseTo(at(plan,length/2).h+5,6);
  expect(at(raised,length/2+20).h).toBeGreaterThan(at(plan,length/2+20).h+2);
  for (const s of [0,length*.3,length*.7,length]) expect(at(raised,s).h).toBeCloseTo(at(plan,s).h,6);
  const elevation = profile(raised,trace(raised));
  // Only the ends and the author's own mark are points in the graph.
  expect(elevation.keys).toHaveLength(3);
  expect(Math.max(...elevation.extremes.map(k=>k.h))).toBeGreaterThan(119);
  expect(elevation.ascent).toBeGreaterThan(20);
});

test("another shape in place of a piece starts and ends at the heights of the road beside it",()=>{
  const plan = cut(cut(route(),0,.4)!,1,.3)!, road = trace(plan), a = road.sections[1], line = applyCurve(plan,1,{kind:"line"});
  const from = at(plan,a.s).h, to = at(plan,a.s+a.length).h, now = trace(line);
  expect(at(line,now.sections[1].s).h).toBeCloseTo(from,6);
  expect(at(line,now.sections[2].s).h).toBeCloseTo(to,6);
  expect(at(line,now.sections[2].s+50).h).toBeCloseTo(at(plan,road.sections[2].s+50).h,4);
  const joined = merge(line,{point:1})!.plan;
  expect(joined.nodes[0].curve.kind).toBe("band");
  expect(at(joined,now.sections[1].s+20).h).toBeCloseTo(at(line,now.sections[1].s+20).h,2);
});

test("a reversed band runs the other way over the same ground",()=>{
  const plan = cut(route(),0,.3)!, {length} = trace(plan), back = reverse(plan);
  expect(troubles(back)).toEqual([]);
  for (const s of [0,111,900,length]) near(at(back,length-s),at(plan,s));
});

test("an opened road may pass the same junction twice, a drawn one may not cross itself",()=>{
  const line = [[0,0],[200,0],[200,100],[100,100],[100,-100]] as const, rows = line.flatMap(([x,y],k)=>k ? Array.from({length:50},(_,i): BandRow=>{
    const [a,b] = line[k-1]; return [a+(x-a)*(i+1)/50,b+(y-b)*(i+1)/50,5,null]; }) : [[x,y,5,null] as BandRow]);
  expect(troubles(route(rows)).filter(p=>p.kind==="crossing")).toEqual([]);
  expect(troubles(applyCurve(cut(route(rows),0,.2)!,0,{kind:"line"})).filter(p=>p.kind==="crossing")).toHaveLength(1);
});

test("a broken band in a file is refused",()=>{
  for (const rows of [[],[wave[0]],[[0,0,NaN,0],[1,1,1,1]],[[0,0,0],[1,1,1]]]) expect(()=>validate(route(rows.length ? rows as never : wave) && {...route(),
    nodes:[{id:1,x:0,y:0,curve:{kind:"band",rows}},{id:2,x:9,y:0,curve:{kind:"auto"}}]})).toThrow();
});
