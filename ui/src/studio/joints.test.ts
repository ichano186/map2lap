import {expect, test} from "bun:test";
import {makeCorner, settleCorners} from "./corners";
import {curveAt, distance, type Curve} from "./curves";
import {jointAngle, kinks, problems, smoothJoint} from "./joints";
import {add, applyCurve, blank, trace, type Layout} from "./layout";
import {profile} from "./profile";
import {ribbon} from "./road";
import {setLength, setRadius} from "./sizes";

const line:Curve={kind:"line"};
const plan3=(first:Curve,second:Curve,end={x:0,y:150})=>
  applyCurve(applyCurve(add(blank(),[{x:-200,y:0},{x:0,y:0},end]),0,first),1,second);
function check(plan:Layout) {
  const road=trace(plan);
  return problems(plan,road,ribbon(plan,road,profile(plan,road)));
}

test("a joint is a kink from one degree, and automatic curves never have one", () => {
  expect(kinks(plan3({kind:"auto"},{kind:"auto"}))).toEqual([]);
  expect(kinks(plan3(line,line))).toEqual([1]);
  expect(kinks(plan3(line,line,{x:200,y:2}))).toEqual([]);
  expect(kinks(plan3(line,line,{x:200,y:8}))).toEqual([1]);
  expect(jointAngle(plan3(line,line),1)).toBeCloseTo(90);
  const lap={...plan3(line,line),closed:true};
  expect(kinks(lap)).toEqual([1]);
  expect(kinks(applyCurve(lap,2,line))).toEqual([0,1,2]);
  expect(kinks(makeCorner(plan3(line,line),1)!)).toEqual([]);
});

test("smoothing turns the arc into the straight before touching any other shape", () => {
  const plan=plan3(line,{kind:"arc",sweep:20},{x:150,y:60});
  const next=smoothJoint(plan,1)!;
  expect(kinks(next)).toEqual([]);
  expect(next.nodes[0].curve).toEqual(line);
  expect(next.nodes[1].curve.kind).toBe("arc");
  expect(next.nodes.map(({x,y})=>({x,y}))).toEqual(plan.nodes.map(({x,y})=>({x,y})));
});

test("two straights are joined by bending the longer one", () => {
  const next=smoothJoint(plan3(line,line,{x:90,y:50}),1)!;
  expect(kinks(next)).toEqual([]);
  expect(next.nodes[0].curve.kind).toBe("bezier");
  expect(next.nodes[1].curve).toEqual(line);
  expect(smoothJoint(next,1)).toBeNull();
});

test("an arc between two straights becomes smooth at both ends and leaves them alone", () => {
  // The first joint is smooth at 90 degrees. Fixing the second must not break it.
  const plan=applyCurve(applyCurve(applyCurve(add(blank(),
    [{x:-200,y:0},{x:0,y:0},{x:50,y:50},{x:90,y:220}]),0,line),1,{kind:"arc",sweep:90}),2,line);
  expect(kinks(plan)).toEqual([2]);
  const next=smoothJoint(plan,2)!;
  expect(kinks(next)).toEqual([]);
  expect(next.nodes[1].curve.kind).toBe("arc");
  for (const i of [0,2]) expect(next.nodes[i]).toEqual(plan.nodes[i]);
});

test("problems name the kink or the folded section once, and a corner has none", () => {
  expect(check(plan3(line,line))).toEqual([{kind:"kink",point:1}]);
  // A hairpin of two straights folds at the joint. It is one problem, not three.
  expect(check(plan3(line,line,{x:-190,y:20}))).toEqual([{kind:"kink",point:1}]);
  expect(check(makeCorner(plan3(line,line),1)!)).toEqual([]);
  const tight=applyCurve(add(blank(),[{x:0,y:0},{x:8,y:0}]),0,{kind:"arc",sweep:180});
  expect(check(tight)).toEqual([{kind:"fold",section:0}]);
});

test("a straight gets the entered length by moving its end alone", () => {
  const plan=plan3(line,line), next=setLength(plan,0,325.5);
  expect(trace(next).sections[0].length).toBeCloseTo(325.5,6);
  expect(next.nodes[0]).toEqual(plan.nodes[0]);
  expect(next.nodes[1].y).toBeCloseTo(0);
  expect(next.nodes[2]).toEqual(plan.nodes[2]);
  expect(setLength(applyCurve(plan,0,{kind:"arc",sweep:90}),0,50).nodes).toEqual(applyCurve(plan,0,{kind:"arc",sweep:90}).nodes);
});

test("an arc or spiral gets the entered radius with its angle and starting direction unchanged", () => {
  for (const curve of [{kind:"arc",sweep:90},{kind:"spiral",sweep:-120,ratio:1.4}] as Curve[]) {
    const plan=plan3(curve,line), before=trace(plan).sections[0], next=setRadius(plan,0,42);
    const part=trace(next).sections[0];
    expect(curveAt(part,0).radius).toBeCloseTo(42,5);
    expect(next.nodes[0].curve).toEqual(curve);
    expect(curveAt(part,0).direction.x).toBeCloseTo(curveAt(before,0).direction.x,6);
    expect(next.nodes[2]).toEqual(plan.nodes[2]);
  }
});

test("exact sizes also hold beside a corner, whose ends move with it", () => {
  const plan=makeCorner(plan3(line,line),1)!;
  const next=setLength(plan,0,140);
  expect(distance(next.nodes[0],next.nodes[1])).toBeCloseTo(140,3);
  expect(settleCorners(next)).toBe(next);
  expect(kinks(next)).toEqual([]);
});
