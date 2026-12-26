import {expect, test} from "bun:test";
import {makeCorner, settleCorners} from "./corners";
import {folded} from "./bends";
import {curveAt, distance, type Curve} from "./curves";
import {jointAngle, kinks, problems, smoothJoint} from "./joints";
import {add, applyCurve, blank, reverse, split, trace, type Layout} from "./layout";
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

test("Smooth turns the longer section even when it and its neighbour are measured",()=>{
  const rows=Array.from({length:101},(_,i)=>[-200+i*2,0,500+Math.sin(i/50),i*2] as const);
  for (const second of [line,{kind:"band" as const,rows:Array.from({length:76},(_,i)=>[0,i*2,500+Math.sin(2),200+i*2] as const)}]) {
    const plan=plan3({kind:"band",rows},second), smooth=smoothJoint(plan,1);
    expect(smooth).not.toBeNull();
    expect(kinks(smooth!)).toEqual([]);
    expect(smooth!.nodes[1].curve).toBe(second);
    expect(smooth!.nodes[0].curve).toMatchObject({kind:"band",rows,bend:{in:{}}});
  }
});

test("a measured hairpin narrower than the road offers the same fold warning and repair",()=>{
  const rows=Array.from({length:101},(_,i)=>[-200+2*Math.sin(i*Math.PI/100),2-2*Math.cos(i*Math.PI/100),0,null] as const);
  const plan=applyCurve(add(blank(),[{x:-200,y:0},{x:-200,y:4}]),0,{kind:"band",rows});
  expect(folded(plan)).toEqual([0]);
  expect(check(plan)).toContainEqual({kind:"fold",section:0,t:expect.any(Number)});
});

test("a short measurement at the end of a bridge or tunnel keeps the turn of the whole approach",()=>{
  const rows=[[-3,0,0,null],[-2,0,0,null],[-1,0,0,null],[0,0,0,null],[.015,0,0,null],
    [.95,.36,0,null],[1.87,.72,0,null],[2.8,1.08,0,null]] as const;
  const plan=applyCurve(add({...blank(),width:7.1},[{x:-3,y:0},{x:2.8,y:1.08}]),0,{kind:"band",rows});
  const whole=trace(plan), tip=3/whole.length;
  // The headings before and after the joint represent their chords at -1 m and
  // +0.51 m. The 15 mm from the joint to the next row is not their distance.
  const radius=(1+Math.hypot(.935,.36)/2+.015/2)/Math.atan2(.36,.95);
  const cut=split(plan,0,tip);
  for (const structure of [undefined,"bridge","tunnel"] as const) {
    cut.nodes[0].structure=structure;
    for (const path of [cut,reverse(cut)]) {
      const [a,b]=trace(path).sections;
      expect(curveAt(a,1).radius).toBeCloseTo(radius,7);
      expect(curveAt(b,0).radius).toBeCloseTo(radius,7);
      expect(check(path)).toEqual([]);
    }
    // The next cut can leave only one measurement between the two shared ends.
    for (const back of [1.01,1.5]) {
      const short=split(cut,0,(3-back)/3);
      for (const path of [short,reverse(short)]) {
        const [a,b]=trace(path).sections.slice(path===short ? 1 : 0);
        expect(curveAt(a,1).radius).toBeCloseTo(radius,7);
        expect(curveAt(b,0).radius).toBeCloseTo(radius,7);
        expect(check(path)).toEqual([]);
      }
    }
  }
  expect(curveAt(whole.sections[0],tip).radius).toBeCloseTo(radius,7);
  expect(check(plan)).toEqual([]);
});

test("a measured fold right across an abutment still gets a single warning in either direction",()=>{
  const rows=Array.from({length:41},(_,i)=>[Math.min(i,20),Math.max(i-20,0),0,null] as const);
  const plan=split(applyCurve(add(blank(),[{x:0,y:0},{x:20,y:20}]),0,{kind:"band",rows}),0,.5);
  plan.nodes[0].structure="bridge";
  for (const path of [plan,reverse(plan)]) {
    const [a,b]=trace(path).sections;
    expect(curveAt(a,1).radius).toBeCloseTo(4/Math.PI,7);
    expect(curveAt(b,0).radius).toBeCloseTo(4/Math.PI,7);
    expect(check(path)).toEqual([{kind:"fold",section:0,t:1}]);
  }
});

test("a measured section reports each tight turn at the point where its inside edge folds",()=>{
  const rows=Array.from({length:601},(_,i)=>
    [Math.min(i,200)+Math.max(0,i-400),Math.min(200,Math.max(0,i-200)),0,i] as const);
  const plan=applyCurve(add(blank(),[{x:0,y:0},{x:400,y:200}]),0,{kind:"band",rows});
  const road=trace(plan), strip=ribbon(plan,road,profile(plan,road)).parts[0];
  expect(check(plan)).toEqual([{kind:"fold",section:0,t:1/3},{kind:"fold",section:0,t:2/3}]);
  expect(strip.foldsAt).toEqual([{from:199,to:201,t:1/3},{from:399,to:401,t:2/3}]);
});

test("an uninterrupted fold over a cut or the lap seam gets one visit",()=>{
  const circle=add({...blank(),closed:true},[{x:4,y:0},{x:-4,y:0}]);
  const half=(sign:number)=>({kind:"band" as const,rows:Array.from({length:41},(_,i)=>
    [sign*4*Math.cos(i*Math.PI/40),sign*4*Math.sin(i*Math.PI/40),0,null] as const),
    ends:[{x:0,y:sign},{x:0,y:-sign}] as [{x:number;y:number},{x:number;y:number}]});
  const full=applyCurve(applyCurve(circle,0,half(1)),1,half(-1));
  expect(check(full).filter(p=>p.kind==="fold")).toHaveLength(1);
  // Narrow the road midway through one turn. The two remaining pieces touch at the lap seam.
  const thin=applyCurve(full,1,{...half(-1),rows:half(-1).rows.map(([x,y,h,s],i)=>
    [x,y,h,s,i>5 && i<35 ? 6 : 10,0] as const)});
  expect(check(thin).filter(p=>p.kind==="fold")).toHaveLength(1);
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
  expect(check(tight)).toEqual([{kind:"fold",section:0,t:expect.any(Number)}]);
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
