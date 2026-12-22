import {expect, test} from "bun:test";
import {dragArc, fitArc, settle} from "./arcs";
import {curveAt, distance, nearest, plus, point, sectionAt, station, type Curve, type Vec} from "./curves";
import {cut, drop, merge} from "./cut";
import {jointAngle, kinks} from "./joints";
import {add, applyCurve, blank, movePoint, reverse, trace, type Layout} from "./layout";
import {validate} from "./project";

const line:Curve={kind:"line"}, arc:Curve={kind:"arc",sweep:90,fit:{ratio:1}};
/** Three sections around an arc from (0,0) to b. */
const around=(first:Curve,last:Curve,b:Vec={x:60,y:90},end:Vec={x:-60,y:130}):Layout=>
  [first,arc,last].reduce((plan,curve,i)=>applyCurve(plan,i,curve),add(blank(),[{x:-150,y:0},{x:0,y:0},b,end]));
const kept=(a:Layout,b:Layout)=>{ for (const i of [0,2]) expect(b.nodes[i]).toEqual(a.nodes[i]); };
const same=(a:Layout,b:Layout)=>{
  const one=trace(a), two=trace(b);
  expect(two.length).toBeCloseTo(one.length,3);
  for (let s=0;s<=one.length;s+=one.length/40) expect(distance(sectionAt(one,s).position,sectionAt(two,Math.min(s,two.length)).position)).toBeLessThan(.02);
};

test("between two fixed neighbours an arc takes two radii and leaves them alone", () => {
  for (const [first,last] of [[line,line],[line,{kind:"bezier",out:{x:20,y:40},in:{x:30,y:-10}}],
    [{kind:"spiral",sweep:40,ratio:1.3},{kind:"arc",sweep:50}]] as [Curve,Curve][]) {
    const plan=around(first,last), next=fitArc(plan,1);
    expect(kinks(next)).toEqual([]);
    kept(plan,next);
    const part=trace(next).sections[1];
    expect("join" in part).toBe(true);
    // Both circles share their direction where they meet.
    const t=(part as {at:number}).at, a=curveAt(part,t-1e-7), b=curveAt(part,t+1e-7);
    expect(Math.hypot(a.direction.x-b.direction.x,a.direction.y-b.direction.y)).toBeLessThan(1e-4);
        validate(next);
  }
});

test("one fixed neighbour sets the angle of a single circle, and automatic ones leave it free", () => {
  const plan=around(line,{kind:"auto"}), next=fitArc(plan,1), {curve}=next.nodes[1];
  expect(curve).toEqual({kind:"arc",sweep:expect.closeTo(2*Math.atan2(90,60)*180/Math.PI,6),fit:{ratio:1}});
  expect(kinks(next)).toEqual([]);
  expect(kinks(fitArc(around({kind:"auto"},line),1))).toEqual([]);
  const free=around({kind:"auto"},{kind:"auto"});
  expect(fitArc(free,1)).toEqual(free);
  // An end of a route is free as well.
  const last=applyCurve(applyCurve(add(blank(),[{x:-150,y:0},{x:0,y:0},{x:60,y:90}]),0,line),1,arc);
  expect(kinks(fitArc(last,1))).toEqual([]);
});

test("the two radii keep the tight one as wide as possible, until the author pulls the arc", () => {
  const plan=fitArc(around(line,line),1), radii=(p:Layout)=>[0,1].map(t=>curveAt(trace(p).sections[1],t).radius);
  const wide=Math.min(...radii(plan));
  const pulled=dragArc(plan,1,.5,{x:20,y:20});
  expect(Math.min(...radii(pulled))).toBeLessThan(wide-1);
  expect(settle(pulled)).toBe(pulled);
  expect(Math.min(...radii(fitArc(pulled,1)))).toBeCloseTo(wide,2);
});

test("the arc follows later edits of its neighbours, but an angle entered by hand stays", () => {
  const plan=fitArc(around(line,line),1);
  expect(settle(plan)).toBe(plan);
  for (const [i,p] of [[0,{x:-150,y:60}],[1,{x:10,y:-20}],[2,{x:80,y:70}],[3,{x:20,y:200}]] as const) {
    expect(kinks(settle(movePoint(plan,i,p)))).toEqual([]);
  }
  const own=applyCurve(plan,1,{kind:"arc",sweep:90});
  expect(settle(own)).toBe(own);
  expect(kinks(own).length).toBeGreaterThan(0);
});

test("random neighbours always meet smoothly", () => {
  let seed=7;
  const random=()=>(seed=seed*16807%2147483647)/2147483647;
  for (let k=0;k<400;k++) {
    const p=()=>({x:random()*300-150,y:random()*300-150});
    const plan=settle(fitArc(around(line,line,p(),p()),1));
    if (kinks(plan).length) throw new Error("kink in case "+k+" "+JSON.stringify(plan.nodes));
    const road=trace(plan), part=road.sections[1];
    expect(Number.isFinite(part.length)).toBe(true);
    let last=curveAt(part,0).direction;
    const step=part.length/400/Math.min(curveAt(part,0).radius,curveAt(part,1).radius);
    for (let i=1;i<=400;i++) {
      const {direction}=curveAt(part,i/400);
      // No more turn than the tighter circle makes on the way.
      expect(Math.hypot(direction.x-last.x,direction.y-last.y)).toBeLessThan(step+1e-4);
      last=direction;
    }
    for (const t of [.1,.5,.9]) {
      expect(sectionAt(road,station(part,t)).t).toBeCloseTo(t,6);
    }
  }
});

test("pulling an arc keeps every fixed joint smooth", () => {
  for (const plan of [around(line,line),around(line,{kind:"auto"}),around({kind:"auto"},line)].map(p=>fitArc(p,1))) {
    const part=trace(plan).sections[1];
    expect(dragArc(plan,1,.5,{x:0,y:0})).toBe(plan);
    // A tiny pull makes a tiny change: the road never jumps when it is grabbed.
    const near=trace(settle(dragArc(plan,1,.5,{x:.01,y:0}))).sections[1];
    expect(distance(point(part,.5),point(near,.5))).toBeLessThan(.2);
    for (const delta of [{x:12,y:-9},{x:-14,y:6},{x:40,y:-40},{x:-300,y:200}]) {
      const next=settle(dragArc(plan,1,.5,delta));
      expect(kinks(next)).toEqual([]);
      kept(plan,next);
      validate(next);
    }
  }
  // With one free end the road follows the pointer.
  const plan=fitArc(around(line,{kind:"auto"}),1), part=trace(plan).sections[1];
  const to=plus(point(part,.5),{x:8,y:-6}), moved=trace(dragArc(plan,1,.5,{x:8,y:-6})).sections[1];
  expect(distance(point(moved,nearest(moved,to)),to)).toBeLessThan(.5);
});

test("cutting, deleting beside, merging and reversing keep the road of a two-radius arc", () => {
  // Pulled, so that the two radii clearly differ.
  const plan=dragArc(fitArc(around(line,line),1),1,.5,{x:20,y:20}), {at}=trace(plan).sections[1] as unknown as {at:number};
  for (const t of [at/2,at,(1+at)/2]) {
    const parts=settle(cut(plan,1,t)!);
    same(plan,parts);
    same(plan,merge(parts,{section:1})!.plan);
    expect(kinks(parts)).toEqual([]);
  }
  const back=reverse(plan);
  expect(settle(back)).toBe(back);
  expect(trace(back).length).toBeCloseTo(trace(plan).length,6);
  expect(distance(point(trace(back).sections[1],.3),point(trace(plan).sections[1],.7))).toBeLessThan(1e-6);
  const gone=drop(plan,2);
  expect(distance(point(trace(gone).sections[1],.3),point(trace(plan).sections[1],.3))).toBeLessThan(1e-6);
});

test("a file with a damaged arc is rejected", () => {
  const plan=fitArc(around(line,line),1), curve=plan.nodes[1].curve as Extract<Curve,{kind:"arc"}>;
  for (const fit of [{ratio:0},{ratio:NaN},{ratio:1,ends:[{x:1,y:0}]},{ratio:1,ends:[{x:0,y:0},{x:1,y:0}]},null]) {
    expect(()=>validate(applyCurve(plan,1,{...curve,fit} as unknown as Curve))).toThrow();
  }
  expect(jointAngle(validate(JSON.parse(JSON.stringify(plan))),1)).toBeCloseTo(0,6);
});
