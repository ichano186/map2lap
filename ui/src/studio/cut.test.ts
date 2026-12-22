import {expect, test} from "bun:test";
import {makeCorner} from "./corners";
import {point} from "./curves";
import {cut, cutKind, stretch} from "./cut";
import {add, applyCurve, blank, patch, trace, type Layout} from "./layout";
import {profile, setLevel} from "./profile";
import {validate} from "./project";

const route = () => add(blank(),[0,100,200,300,400].map(x=>({x,y:0})));
const lap = ():Layout => ({...add(blank(),[{x:0,y:0},{x:200,y:0},{x:200,y:150},{x:0,y:150}]),closed:true});
const height = (plan:Layout,s:number) => profile(plan,trace(plan)).at(s).height;

test("cutting the middle of a route joins both ends at the clicked places", () => {
  const next=cut(route(),{section:0,t:.5},{section:2,t:.5},true)!;
  expect(next.nodes.map(p=>Math.round(p.x))).toEqual([0,50,250,300,400]);
  expect(next.nodes[1].curve).toEqual({kind:"auto"});
  expect(trace(next).length).toBeCloseTo(400);
  // A route has one order, whichever end was clicked first.
  expect(cut(route(),{section:2,t:.5},{section:0,t:.5},true)!.nodes).toHaveLength(5);
  expect(validate(next)).toBe(next);
});

test("a cut at either end of a route shortens it", () => {
  const plan=route();
  expect(cut(plan,{section:0,t:0},{section:1,t:.5},true)!.nodes.map(p=>Math.round(p.x))).toEqual([150,200,300,400]);
  expect(cut(plan,{section:2,t:.25},{section:3,t:1},false)!.nodes.map(p=>Math.round(p.x))).toEqual([0,100,200,225]);
  expect(cutKind(plan,{section:0,t:0},{section:1,t:.5})).toBe("trim");
  expect(cutKind(plan,{section:0,t:.5},{section:1,t:.5})).toBe("join");
  expect(cutKind(lap(),{section:0,t:.5},{section:1,t:.5})).toBe("lap");
  expect(cut(plan,{section:0,t:0},{section:3,t:1},true)).toBeNull();
  expect(cut(plan,{section:1,t:.4},{section:1,t:.4},true)).toBeNull();
});

test("opening a lap leaves a route from the end of the cut round to its beginning", () => {
  const plan=lap(), old=trace(plan);
  const next=cut(plan,{section:0,t:.5},{section:1,t:.5},false)!;
  expect(next.closed).toBe(false);
  const road=trace(next), start=point(old.sections[1],.5), end=point(old.sections[0],.5);
  expect(next.nodes[0].x).toBeCloseTo(start.x,5);
  expect(next.nodes[0].y).toBeCloseTo(start.y,5);
  expect(next.nodes.at(-1)!.x).toBeCloseTo(end.x,5);
  expect(road.sections).toHaveLength(4);
  // The other way round, the cut runs across the timing line.
  const other=cut(plan,{section:1,t:.5},{section:0,t:.5},false)!;
  expect(other.nodes).toHaveLength(3);
  expect(other.nodes[1]).toMatchObject({x:200,y:0});
  expect(stretch(plan,old,{section:0,t:.5},{section:1,t:.5}).length
    +stretch(plan,old,{section:1,t:.5},{section:0,t:.5}).length).toBeCloseTo(old.length,5);
});

test("a joined lap stays closed, also when the timing line was cut away", () => {
  for (const [a,b] of [[{section:0,t:.4},{section:1,t:.6}],[{section:3,t:.5},{section:0,t:.5}]]) {
    const next=cut(lap(),a,b,true)!;
    expect(next.closed).toBe(true);
    expect(trace(next).sections).toHaveLength(next.nodes.length);
    expect(validate(next)).toBe(next);
  }
});

test("both parts of one section can be cut, before or around the second mark", () => {
  const next=cut(route(),{section:1,t:.25},{section:1,t:.75},true)!;
  expect(next.nodes.map(p=>Math.round(p.x))).toEqual([0,100,125,175,200,300,400]);
  const around=cut(lap(),{section:0,t:.75},{section:0,t:.25},false)!;
  expect(around.nodes).toHaveLength(2);
  expect(trace(around).length).toBeLessThan(120);
});

test("the remaining road keeps its heights, widths and corner", () => {
  let plan=setLevel(setLevel(route(),1,.5,10),3,.5,24);
  plan=patch(plan,4,{width:14});
  const before=height(plan,150), after=height(plan,250);
  const next=cut(plan,{section:1,t:.5},{section:2,t:.5},true)!;
  expect(height(next,150)).toBeCloseTo(before,5);
  expect(height(next,trace(next).sections[2].s+trace(next).sections[2].length)).toBeCloseTo(after,5);
  expect(next.nodes.at(-1)!.width).toBe(14);
  const opened=cut({...setLevel(lap(),2,0,30)},{section:0,t:.5},{section:1,t:.5},false)!;
  expect(height(opened,0)).toBeGreaterThan(5);
  const line={kind:"line"} as const;
  const bend=makeCorner(applyCurve(applyCurve(add(blank(),[{x:0,y:0},{x:200,y:0},{x:200,y:200}]),0,line),1,line),1)!;
  const kept=cut(bend,{section:0,t:0},{section:0,t:.5},true)!;
  expect(kept.nodes[1].curve.kind).toBe("corner");
  expect(validate(cut(bend,{section:1,t:.5},{section:2,t:1},true)!).nodes.some(p=>p.curve.kind==="corner")).toBe(false);
});
