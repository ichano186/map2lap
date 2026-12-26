import {expect, test} from "bun:test";
import {flatten, holdClimb, holdLevel, isSteep, moveHeights, resetHeights, steepest} from "./grades";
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

test("Flatten lowers the actual road across samples, preserves a distant hill, its start and authored marks",()=>{
  const rows=Array.from({length:501},(_,i)=>[i*2,0,810+Math.max(0,20-Math.abs(250-i))+(i>350 ? (i-350)/20 : 0),i*2,7,.01] as const);
  const opened:Layout={...blank(),nextId:3,nodes:[{id:1,x:0,y:0,curve:{kind:"band",rows}},{id:2,x:1000,y:0,curve:{kind:"auto"}}]};
  for (const plan of [opened,setLevel(opened,0,.501,833),setLevel(opened,0,.8,810)]) {
    const flat=flatten(plan,trace(plan),8);
    expect(worst(flat)).toBeLessThanOrEqual(8.02);
    expect(worst(flat)).toBeGreaterThan(7.5);
    expect(heights(flat).at(0).height).toBeCloseTo(810,6);
    expect(heights(flat).at(1000).height).toBeCloseTo(817.5,6);
    expect(flat.levels.map(({node,t})=>[node,t])).toEqual(plan.levels.map(({node,t})=>[node,t]));
    expect(validate(flat)).toBe(flat);
    expect(flatten(flat,trace(flat),8)).toBe(flat);
  }
});

test("Flatten keeps the timing line level across a sampled lap, including a steep descent just before it",()=>{
  const n=360;
  const rows=Array.from({length:n+1},(_,i)=>[100*Math.cos(i*2*Math.PI/n),100*Math.sin(i*2*Math.PI/n),
    70+Math.max(0,18-2*Math.min(i,n-i)),i,7,0] as const);
  const plan:Layout={...blank(),nextId:2,closed:true,nodes:[{id:1,x:100,y:0,curve:{kind:"band",rows}}]};
  const flat=flatten(plan,trace(plan),10);
  expect(worst(flat)).toBeLessThanOrEqual(10.02);
  expect(heights(flat).at(0).height).toBeCloseTo(88,6);
  expect(heights(flat).at(trace(flat).length).height).toBeCloseTo(88,6);
  expect(validate(flat)).toBe(flat);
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

test("the grade lock and Reset include both sampled heights and marks",()=>{
  const rows=Array.from({length:301},(_,i)=>[i*2,0,500+i*.02,i*2,7,.01] as const);
  const plan:Layout={...blank(),maxGrade:10,nextId:3,nodes:[{id:1,x:0,y:0,curve:{kind:"band",rows}},{id:2,x:600,y:0,curve:{kind:"auto"}}]};
  const held=holdClimb(plan,trace(plan),0,100);
  expect(held).toBeCloseTo(54,0);
  const reset=resetHeights(setLevel(plan,0,.44,530));
  expect(reset.levels).toEqual([{node:1,t:.44,h:0}]);
  expect(reset.nodes[0].curve).toMatchObject({kind:"band",rows:rows.map(([x,y,,s,w,b])=>[x,y,0,s,w,b])});
  expect(worst(reset)).toBe(0);
  expect(validate(reset)).toBe(reset);
  const flat=resetHeights(plan), written=route(0,600);
  for (const p of [setLevel(flat,0,.5,2),setLevel(flat,0,.5,30)]) {
    const normal={...written,levels:p.levels};
    for (const s of [0,150,300,450,600]) expect(heights(p).at(s)).toEqual(heights(normal).at(s));
  }
});

test("the grade lock checks both sides of a sample and a mark between them, including the actual crest",()=>{
  const plan:Layout={...blank(),maxGrade:12,nextId:3,nodes:[{id:1,x:0,y:0,
    curve:{kind:"band",rows:[[0,0,500,0],[100,0,501,100],[200,0,500,200]]}},{id:2,x:200,y:0,curve:{kind:"auto"}}]};
  for (const t of [.45,.5,.75]) {
    const high=setLevel(plan,0,t,510), {spans}=heights(high);
    expect(Math.max(...spans.map(s=>Math.max(s.climb,-s.descent)))*100).toBeCloseTo(worst(high),2);
    const held=holdLevel(plan,trace(plan),12,{i:0,t,h:510});
    expect(worst(setLevel(plan,0,t,held))).toBeLessThanOrEqual(12.02);
  }
  for (const atStart of [false,true]) {
    const held=holdClimb(plan,trace(plan),0,100,atStart);
    expect(held).toBeCloseTo(22,1);
    expect(holdClimb(plan,trace(plan),3,8,atStart)).toBe(8);
  }
});

test("raising a level road and giving it a climb leaves the same profile around a small mark",()=>{
  const drawn=setLevel(route(0,600),0,.5,2);
  const measured:Layout={...drawn,nodes:[{...drawn.nodes[0],curve:{kind:"band",rows:[[0,0,0,0],[600,0,0,600]]}},drawn.nodes[1]]};
  const tilt=(plan:Layout)=>heights(moveHeights(plan,trace(plan),2,8));
  for (const s of [0,150,300,450,600]) expect(tilt(measured).at(s)).toEqual(tilt(drawn).at(s));
});

test("the grade lock leaves an untouched, already steep slope exactly at its own height",()=>{
  const rows=Array.from({length:501},(_,i)=>[i*2,0,500+i*.4,i*2,7,.01] as const);
  const plan:Layout={...blank(),maxGrade:10,nextId:3,nodes:[{id:1,x:0,y:0,curve:{kind:"band",rows}},{id:2,x:1000,y:0,curve:{kind:"auto"}}]};
  expect(holdLevel(plan,trace(plan),10,{i:0,t:.5,h:600})).toBe(600);
  for (const h of [510,599,604,700]) expect(holdLevel(plan,trace(plan),10,{i:0,t:.5,h})).toBeCloseTo(600,4);
});

test("an existing 20% hill cannot raise the grade limit on a distant 8% approach",()=>{
  for (const sign of [-1,1]) {
    const rows=Array.from({length:501},(_,i)=>[i*2,0,500+sign*Math.min(i,50)*.4+Math.max(0,i-50)*.16,i*2] as const);
    const plan:Layout={...blank(),maxGrade:10,nextId:3,nodes:[{id:1,x:0,y:0,curve:{kind:"band",rows}},{id:2,x:1000,y:0,curve:{kind:"auto"}}]};
    const road=trace(plan), before=profile(plan,road), initial=before.at(750).height;
    for (const h of [initial+4,initial-8]) {
      const held=holdLevel(plan,road,10,{i:0,t:.75,h});
      expect(Math.abs(held-initial)).toBeGreaterThan(.5);
      const after=profile(setLevel(plan,0,.75,held),road);
      expect(after.at(50)).toEqual(before.at(50));
      expect(Math.max(...Array.from({length:500},(_,i)=>Math.abs(after.at(500+i).grade)))).toBeLessThanOrEqual(.1002);
    }
    expect(holdClimb(plan,road,0,50)).toBeCloseTo(sign===1 ? 0 : 20,5);
  }
});
