import {expect, test} from "bun:test";
import {cornerAtFold} from "./bends";
import {cornerInfo, makeCorner, settleCorners, setCornerRadius} from "./corners";
import {curveAt, distance, type Curve, type Vec} from "./curves";
import {resetHeights} from "./grades";
import {add, applyCurve, blank, dissolve, isLap, movePoint, remove, reverse, setStart, split, trace, translate, type Layout} from "./layout";
import {profile, setLevel} from "./profile";
import {decode} from "./project";
import {ribbon} from "./road";

const line:Curve={kind:"line"};
/** An L of straights with its bend at the origin. Pure. */
const bend = (a:Vec={x:-200,y:0}, b:Vec={x:0,y:150}) =>
  applyCurve(applyCurve(add(blank(),[a,{x:0,y:0},b]),0,line),1,line);
const surface = (plan:Layout) => { const road=trace(plan); return ribbon(plan,road,profile(plan,road)); };
/** Both ends of every corner continue the neighbouring sections. */
function smooth(plan:Layout) {
  const {sections}=trace(plan), n=sections.length;
  plan.nodes.forEach((p,i)=>{
    if (p.curve.kind!=="corner" || i>=n) return;
    for (const [a,b] of [[i-1,i],[i,i+1]]) {
      const before=sections[isLap(plan) ? (a+n)%n : a], after=sections[isLap(plan) ? b%n : b];
      if (!before || !after) continue;
      const u=curveAt(before,1).direction, v=curveAt(after,0).direction;
      expect(u.x*v.x+u.y*v.y).toBeGreaterThan(Math.cos(.2*Math.PI/180));
    }
  });
}

test("a point becomes a street corner whose inside edge has the chosen radius", () => {
  const plan=makeCorner(bend(),1)!;
  expect(plan.nodes).toHaveLength(4);
  expect(plan.nodes[1].curve).toEqual({kind:"corner",at:{x:0,y:0},radius:6});
  // The centreline turns on the inside radius plus half of the ten-metre road.
  expect(plan.nodes[1].x).toBeCloseTo(-11);
  expect(plan.nodes[2].y).toBeCloseTo(11);
  expect(curveAt(trace(plan).sections[1],.5).radius).toBeCloseTo(11);
  expect(surface(plan).parts.some(p=>p.tooTight)).toBe(false);
  smooth(plan);
  expect(decode(JSON.stringify(plan))).toEqual(plan);
});

test("the corner follows when it, a neighbour or the road width changes", () => {
  const start=makeCorner(bend(),1)!;
  const moved=settleCorners(movePoint(start,1,{x:start.nodes[1].x+20,y:-15}));
  expect(moved.nodes[1].curve).toMatchObject({at:{x:20,y:-15}});
  const wide=settleCorners({...start,width:16});
  expect(curveAt(trace(wide).sections[1],.5).radius).toBeCloseTo(14);
  for (const plan of [moved,wide,settleCorners(movePoint(start,0,{x:-180,y:60})),settleCorners(movePoint(start,3,{x:70,y:120})),
    settleCorners(setCornerRadius(start,1,20))]) {
    smooth(plan);
    expect(cornerInfo(plan,1)!.reduced).toBe(false);
    // A second pass must keep the very same project, or every edit would add an undo step.
    expect(settleCorners(plan)).toBe(plan);
  }
});

test("moving a neighbouring section moves the corner once, and either end stands for the corner", () => {
  const plan=makeCorner(bend(),1)!, delta={x:0,y:12};
  const first=settleCorners(translate(plan,0,delta));
  expect(first.nodes[0].y).toBeCloseTo(12);
  expect(first.nodes[1].curve).toMatchObject({at:{x:0,y:12}});
  expect(settleCorners(translate(plan,1,delta)).nodes[1].curve).toMatchObject({at:{x:0,y:12}});
  const b=plan.nodes[2];
  expect(settleCorners(movePoint(plan,2,{x:b.x+5,y:b.y})).nodes[1].curve).toMatchObject({at:{x:5,y:0}});
});

test("short legs reduce the radius and report the one in use", () => {
  const plan=makeCorner(bend({x:-9,y:0}),1)!, info=cornerInfo(plan,1)!;
  expect(info.reduced).toBe(true);
  expect(info.radius).toBeLessThan(6);
  expect(plan.nodes[1].x).toBeGreaterThan(-9);
  expect(plan.nodes[1].curve).toMatchObject({radius:6});
  const longer=settleCorners(movePoint(plan,0,{x:-90,y:0}));
  expect(cornerInfo(longer,1)).toMatchObject({reduced:false});
});

test("neighbouring corners share the road between them and a whole city block stays closed", () => {
  let plan:Layout={...add(blank(),[{x:0,y:0},{x:120,y:0},{x:120,y:80},{x:0,y:80}]),closed:true};
  for (let i=0;i<4;i++) plan=applyCurve(plan,i,line);
  for (const i of [3,2,1,0]) plan=makeCorner(plan,i)!;
  plan=settleCorners(plan);
  expect(plan.nodes).toHaveLength(8);
  smooth(plan);
  for (const i of [0,2,4,6]) expect(cornerInfo(plan,i)!.radius).toBeCloseTo(6);
  smooth(settleCorners(setStart(plan,3)));
  const flipped=settleCorners(reverse(plan));
  smooth(flipped);
  expect(trace(flipped).length).toBeCloseTo(trace(plan).length,4);
});

test("corners meet automatic, curved and arc neighbours without a kink", () => {
  for (const curve of [{kind:"auto"},{kind:"arc",sweep:-35},{kind:"spiral",sweep:40,ratio:1.2},
    {kind:"bezier",out:{x:60,y:-30},in:{x:-50,y:-25}}] as Curve[]) {
    const plan=makeCorner(applyCurve(bend(),0,curve),1)!;
    expect(plan).not.toBeNull();
    smooth(plan);
    expect(plan.nodes[0].curve).toEqual(curve);
  }
});

test("only a turn that has two legs and leaves room for the road becomes a corner", () => {
  expect(makeCorner(bend(),0)).toBeNull();
  expect(makeCorner(bend(),2)).toBeNull();
  expect(makeCorner(bend({x:-200,y:0},{x:200,y:1}),1)).toBeNull();
  expect(makeCorner(bend({x:-200,y:0},{x:-190,y:20}),1)).toBeNull();
  const plan=makeCorner(bend(),1)!;
  expect(makeCorner(plan,1)).toBeNull();
  expect(makeCorner(plan,2)).toBeNull();
});

test("turning a corner back or deleting it from either end leaves one clean point or none", () => {
  const start=setLevel(bend(),1,0,9), plan=makeCorner(start,1)!;
  for (const i of [1,2]) {
    const back=dissolve(plan,i);
    expect(back.nodes.map(({x,y,curve})=>({x,y,curve}))).toEqual(start.nodes.map(({x,y,curve})=>({x,y,curve})));
    expect(back.levels).toEqual(start.levels);
    expect(remove(plan,i).nodes.map(p=>p.id)).toEqual([start.nodes[0].id,start.nodes[2].id]);
  }
});

test("splitting a corner keeps the road and leaves two plain arcs", () => {
  const plan=makeCorner(bend(),1)!, after=split(plan,1,.4);
  expect(after.nodes[1].curve.kind).toBe("arc");
  expect(after.nodes[2].curve.kind).toBe("arc");
  expect(trace(after).length).toBeCloseTo(trace(plan).length,6);
});

test("a layout file with a damaged corner is refused", () => {
  const plan=makeCorner(bend(),1)!;
  for (const curve of [{kind:"corner",radius:6},{kind:"corner",at:{x:0,y:0},radius:0},{kind:"corner",at:{x:0,y:0},radius:900}]) {
    expect(()=>decode(JSON.stringify({...plan,nodes:plan.nodes.map((p,i)=>i===1 ? {...p,curve} : p)}))).toThrow();
  }
  expect(distance(plan.nodes[1],plan.nodes[2])).toBeGreaterThan(0);
});

test("dissolving a corner keeps the width and bank of the outgoing band",()=>{
  const corner=makeCorner(bend(),1)!;
  const span={width:12,bank:3};
  const nodes=corner.nodes.map((p,i)=>i===2 ? {...p,span,curve:{kind:"band" as const,rows:[[p.x,p.y,0,0],[0,150,0,150]] as const}} : p);
  expect(dissolve({...corner,nodes},1).nodes[1].span).toEqual(span);
});

test("a corner can shorten the end of a sampled section and its opposite while keeping the rest of the road",()=>{
  const plan=applyCurve(applyCurve(bend(),0,{kind:"band",rows:[[-200,0,80,0],[-100,0,85,100],[0,0,90,200]]}),
    1,{kind:"band",rows:[[0,0,90,200],[0,75,95,275],[0,150,100,350]]});
  const turn=makeCorner(plan,1);
  expect(turn).not.toBeNull();
  const rounded=settleCorners(setCornerRadius(turn!,1,12));
  smooth(rounded);
  expect(cornerInfo(rounded,1)).toMatchObject({radius:12,reduced:false});
  expect(dissolve(rounded,1).nodes).toEqual(plan.nodes);
});

test("resetting elevation also clears the measurements hidden under a wider corner",()=>{
  const rows=Array.from({length:201},(_,i)=>[Math.min(0,2*i-200),Math.max(0,2*i-200),i===90 || i===110 ? 1 : i<70 ? 6 : 0,2*i] as const);
  const plan=applyCurve(add(blank(),[{x:-200,y:0},{x:0,y:200}]),0,{kind:"band",rows});
  const corner=cornerAtFold(plan,0,.5)!;
  const wide=setCornerRadius(corner,1,25);
  // Both one metre bumps now lie under the corner. Neither may reappear after saving and reducing its radius.
  const flat=decode(JSON.stringify(resetHeights(wide)));
  const reduced=setCornerRadius(flat,1,6);
  expect(reduced.nodes[1].curve).toMatchObject({kind:"corner",radius:6});
  const restored=reduced.nodes.flatMap(n=>n.curve.kind==="band" ? n.curve.rows.filter(r=>r[3]===180 || r[3]===220) : []);
  expect(restored.map(r=>r[2])).toEqual([0,0]);
});
