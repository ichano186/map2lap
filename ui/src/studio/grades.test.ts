import {expect, test} from "bun:test";
import {flatten, holdClimb, holdLevel, isSteep, moveHeights, steepest} from "./grades";
import {add, blank, trace, type Layout} from "./layout";
import {profile, setLevel} from "./profile";
import {decode, validate} from "./project";
import {ribbon} from "./road";

const route=(...xs:number[]):Layout=>add(blank(),xs.map(x=>({x,y:0})));
const lap=()=>({...add(blank(),[{x:0,y:0},{x:300,y:0},{x:300,y:200},{x:0,y:200}]),closed:true});
const heights=(plan:Layout)=>profile(plan,trace(plan));
/** The steepest grade of the drawn profile in percent, read place by place. */
const worst=(plan:Layout)=>{
  const {length}=trace(plan), at=heights(plan).at;
  return Math.max(...Array.from({length:4001},(_,i)=>Math.abs(at(length*i/4000).grade)*100));
};

test("the spans of the profile know their real climb and descent, not only height over distance",()=>{
  const plan=setLevel(route(0,200),0,.5,10), {spans}=heights(plan);
  expect(spans).toHaveLength(2);
  // A start without a bend in the profile runs straight, the summit is level.
  expect(spans[0].climb*100).toBeCloseTo(worst(plan),1);
  expect(spans[0].descent).toBe(0);
  expect(spans[1].descent*100).toBeCloseTo(-worst(plan),1);
  const hills=setLevel(setLevel(setLevel(lap(),0,0,0),1,.3,12),2,.6,-9);
  expect(Math.max(...heights(hills).spans.map(s=>Math.max(s.climb,-s.descent)))*100).toBeCloseTo(worst(hills),1);
});

test("a mark stops where the road would get steeper than the limit, uphill and downhill",()=>{
  const plan=route(0,200), road=trace(plan);
  for (const wanted of [80,-80]) {
    const held=holdLevel(plan,road,10,{i:0,t:.5,h:wanted});
    expect(Math.sign(held)).toBe(Math.sign(wanted));
    const done=setLevel(plan,0,.5,held);
    expect(worst(done)).toBeLessThanOrEqual(10.01);
    expect(worst(done)).toBeGreaterThan(9.7);
  }
  expect(holdLevel(plan,road,10,{i:0,t:.5,h:3})).toBe(3);
  expect(holdLevel(plan,road,undefined,{i:0,t:.5,h:80})).toBe(80);
  // The mark gives way when it is pushed towards another one.
  const two=setLevel(plan,0,.5,6), key=heights(two).keys[1];
  const near=holdLevel(two,road,10,{i:0,t:.1,h:6},key);
  expect(near).toBeLessThan(2.5);
});

test("a place that is already too steep can be improved but not made worse",()=>{
  const plan=setLevel(route(0,200),0,.5,40), road=trace(plan), key=heights(plan).keys[1], before=worst(plan);
  expect(holdLevel(plan,road,10,{i:0,t:.5,h:30},key)).toBe(30);
  expect(holdLevel(plan,road,10,{i:0,t:.5,h:60},key)).toBeCloseTo(40,0);
  expect(worst(setLevel(plan,0,.5,holdLevel(plan,road,10,{i:0,t:.5,h:60},key)))).toBeLessThanOrEqual(before+.01);
});

test("Flatten brings every place under the limit, keeps the start and leaves gentle places alone",()=>{
  for (const plan of [setLevel(route(0,200),0,.5,40),setLevel(route(0,200),0,.5,-40),setLevel(route(0,300,320),1,0,30),
    setLevel(setLevel(lap(),1,.3,60),2,.6,-50),setLevel(setLevel(lap(),0,0,25),2,.5,90)]) {
    const flat=flatten(plan,trace(plan),8);
    expect(worst(flat)).toBeLessThanOrEqual(8.02);
    expect(isSteep(heights(flat),8)).toBe(false);
    expect(worst(flat)).toBeGreaterThan(5);
    expect(heights(flat).at(0).height).toBeCloseTo(heights(plan).at(0).height,6);
    expect(flat.nodes).toBe(plan.nodes);
  }
  // Only the spike in the middle and its neighbours move.
  let long=route(0,1000,2000);
  for (const [i,t,h] of [[0,.5,5],[0,.98,6],[1,0,30],[1,.02,6],[1,.5,5]] as const) long=setLevel(long,i,t,h);
  const flat=flatten(long,trace(long),10), h=(p:Layout,s:number)=>heights(p).at(s).height;
  expect(h(flat,500)).toBeCloseTo(5,6);
  expect(h(flat,1500)).toBeCloseTo(5,6);
  expect(h(flat,1000)).toBeLessThan(20);
  const gentle=setLevel(route(0,200),0,.5,2);
  expect(flatten(gentle,trace(gentle),10)).toBe(gentle);
});

test("the steepest place of the road is found, but never in a gap",()=>{
  const plan=setLevel(route(0,200,400),0,.5,10), road=trace(plan);
  const top=steepest(ribbon(plan,road,profile(plan,road)))!;
  expect(Math.abs(top.grade)*100).toBeCloseTo(worst(plan),1);
  expect(Math.abs(heights(plan).at(top.s).grade)).toBeCloseTo(Math.abs(top.grade),6);
  const open={...plan,nodes:plan.nodes.map((n,i)=>i ? n : {...n,gap:true as const})};
  expect(steepest(ribbon(open,road,profile(open,road)))!.s).toBeGreaterThanOrEqual(200);
  expect(steepest(ribbon(blank(),trace(blank()),heights(blank())))).toBeNull();
});

test("the limit is part of the layout file",()=>{
  expect(decode(JSON.stringify({...route(0,200),maxGrade:12})).maxGrade).toBe(12);
  for (const maxGrade of [0,-3,200,"8",null]) expect(()=>decode(JSON.stringify({...route(0,200),maxGrade}))).toThrow();
});

test("the whole curve rises, or gets a steady climb on top of its hills", () => {
  const drawn = [[0,0],[1,20],[2,5]].reduce((p, [i, h]) => setLevel(p, i, 0, h), add(blank(), [0,200,400,600].map(x => ({x, y: 0}))));
  const rows = Array.from({length: 301}, (_, i) => [i*2, 0, 300+8*Math.sin(i/20), i*2, 7, 0] as const);
  const opened: Layout = {...blank(), nextId: 3, nodes: [{id:1,x:0,y:0,curve:{kind:"band",rows}}, {id:2,x:600,y:0,curve:{kind:"auto"}}], levels: [{node:1,t:.5,h:302}]};
  for (const plan of [drawn, opened]) {
    const road = trace(plan), was = profile(plan, road), up = moveHeights(plan, road, 12, 12), climb = moveHeights(plan, road, 0, 18);
    const raised = profile(up, trace(up)), tilted = profile(climb, trace(climb));
    for (let s = 0; s <= 600; s += 20) expect(raised.at(s).height).toBeCloseTo(was.at(s).height+12, 6);
    for (const {s, h} of was.keys) expect(tilted.at(s).height).toBeCloseTo(h+18*s/600, 6);
    if (plan === opened) for (let s = 0; s <= 600; s += 20) expect(tilted.at(s).height).toBeCloseTo(was.at(s).height+18*s/600, 1);
    expect(tilted.at(600).height).toBeCloseTo(was.at(600).height+18, 6);
    expect(validate(climb)).toBe(climb);
  }
});

test("a locked grade holds the climb of the whole curve", () => {
  const plan = {...setLevel(setLevel(add(blank(), [0,200,400,600].map(x => ({x, y: 0}))), 0, 0, 0), 1, 0, 10), maxGrade: 10}, road = trace(plan);
  const held = holdClimb(plan, road, 0, 90);
  expect(held).toBeGreaterThan(5);
  expect(held).toBeLessThan(90);
  const {spans} = profile(moveHeights(plan, road, 0, held), road);
  expect(isSteep({spans}, 10)).toBe(false);
  expect(holdClimb(plan, road, 0, 3)).toBe(3);
  expect(holdClimb({...plan, maxGrade: undefined}, road, 0, 90)).toBe(90);
});
