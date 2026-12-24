import {expect, test} from "bun:test";
import {curveAt, handlePair, nearest, PHI, point, sectionAt, suggestedSweep, type Vec} from "./curves";
import {add, applyCurve, blank, crossSection, dragCurve, movePoint, patchSection, remove, reverse, setStart, split, trace, translate, type Layout} from "./layout";
import {profile, setLevel} from "./profile";

const a = {x: 0, y: 0}, b = {x: 200, y: 0}, c = {x: 200, y: 130}, d = {x: 0, y: 130};
const line = () => add(blank(), [a, b]);
const loop = () => ({...add(blank(), [a, b, c, d]), closed: true});
function same(actual: Vec, expected: Vec) {
  expect(actual.x).toBeCloseTo(expected.x, 6);
  expect(actual.y).toBeCloseTo(expected.y, 6);
}

test("automatic curves interpolate clicks and stay tangent around the circuit seam", () => {
  const route = trace(loop());
  expect(route.sections).toHaveLength(4);
  for (const [i, section] of route.sections.entries()) {
    const next = route.sections[(i+1)%4];
    same(point(section, 1), point(next, 0));
    same(curveAt(section, 1).direction, curveAt(next, 0).direction);
  }
  expect(route.length).toBeGreaterThan(660);
  expect(trace(line()).length).toBeCloseTo(200, 6);
  same(sectionAt(route, route.length).position, a);
});

test("spirals pass through their endpoints and the radius grows or shrinks by phi per quarter turn", () => {
  for (const ratio of [PHI, 1 / PHI, 1, 1.2]) for (const sweep of [-270, 180, 90]) {
    const part = trace(applyCurve(line(), 0, {kind: "spiral", sweep, ratio})).sections[0];
    same(point(part, 0), a);
    same(point(part, 1), b);
    const start = curveAt(part, 0), quarter = curveAt(part, 90 / Math.abs(sweep));
    expect(quarter.radius / start.radius).toBeCloseTo(ratio, 7);
    expect(start.direction.x * quarter.direction.y - start.direction.y * quarter.direction.x).toBeCloseTo(Math.sign(sweep), 7);
    if (ratio === 1 && sweep === 180) expect(part.length).toBeCloseTo(Math.PI * 100, 1);
  }
});

test("bow a span at the grabbed point, translate it as a whole or move a single anchor", () => {
  const plan = add(blank(), [a, b, c]);
  const before = trace(plan).sections[0], delta = {x: 5, y: 20};
  const bowed = dragCurve(plan, 0, .35, delta);
  const target = point(before, .35);
  same(point(trace(bowed).sections[0], .35), {x: target.x + 5, y: target.y + 20});
  same(bowed.nodes[0], a);
  same(bowed.nodes[1], b);
  const moved = translate(plan, 0, delta);
  same(moved.nodes[0], delta);
  same(moved.nodes[1], {x: 205, y: 20});
  same(moved.nodes[2], c);
  same(point(trace(moved).sections[0], .35), {x: target.x + 5, y: target.y + 20});
  const edited = movePoint(moved, 0, d);
  same(edited.nodes[0], d);
  same(plan.nodes[0], a);
  expect(handlePair(trace(bowed).sections[0])).toHaveLength(2);
});

test("automatic sections join an explicit arc or spiral in its tangent direction", () => {
  const plan = applyCurve(loop(), 1, {kind: "spiral", sweep: 120, ratio: PHI});
  const parts = trace(plan).sections;
  same(curveAt(parts[0], 1).direction, curveAt(parts[1], 0).direction);
  same(curveAt(parts[1], 1).direction, curveAt(parts[2], 0).direction);
  const drag = dragCurve(plan, 1, .5, {x: 10, y: 0});
  expect(drag.nodes[1].curve.kind).toBe("spiral");
  expect(drag.nodes[1].curve).not.toEqual(plan.nodes[1].curve);
});

test("inserted points preserve the exact curve, the old section id and elevation anchors", () => {
  for (const curve of [{kind:"auto"}, {kind:"spiral", sweep:-150, ratio: PHI}, {kind:"arc", sweep: 120}] as const) {
    const plan = setLevel(applyCurve(loop(), 3, curve), 3, .7, 22);
    const before = trace(plan);
    const after = split(plan, 3, .4);
    expect(after.nodes[3].id).toBe(plan.nodes[3].id);
    const road = trace(after);
    expect(road.sections).toHaveLength(5);
    for (const u of [0, .2, .4, .45, .8, 1]) {
      same(point(road.sections[u < .4 ? 3 : 4], u < .4 ? u / .4 : (u - .4) / .6), point(before.sections[3], u));
    }
    const key = after.levels.find(key => key.h === 22)!;
    expect(key.node).toBe(after.nodes[4].id);
    expect(key.t).toBeCloseTo(.5);
    expect(remove(after, 4).levels.some(key => key.h === 22)).toBe(true);
  }
});

test("a section gets its own width and banking while the rest of the road keeps its size", () => {
  const plan = {...add(blank(),[a,b,c,d,{x:-80,y:130}]),width:9};
  const wide = patchSection(plan,1,{width:15,bank:4});
  for (const t of [0,.3,1]) expect(crossSection(wide,1,t)).toEqual({width:15,bank:4});
  // The neighbours taper back to the width of the track, the one after them never changes.
  expect(crossSection(wide,0,0).width).toBe(9);
  expect(crossSection(wide,0,1).width).toBe(15);
  expect(crossSection(wide,2,1).width).toBe(9);
  expect(crossSection(wide,3,.5)).toEqual({width:9,bank:0});
  expect(crossSection(patchSection(wide,1,{width:undefined}),1,.5)).toEqual({width:9,bank:4});
  const lap = patchSection(loop(),3,{width:13});
  expect(lap.nodes.map(p=>p.width)).toEqual([13,undefined,undefined,13]);
});

test("changing direction and the start keeps the shape and the physical location of elevation marks", () => {
  const plan = setLevel(applyCurve(loop(), 0, {kind:"spiral", sweep:90, ratio: PHI}), 0, .4, -3);
  const flipped = reverse(plan);
  same(flipped.nodes[0], a);
  const one = trace(plan), two = trace(flipped);
  expect(two.length).toBeCloseTo(one.length, 5);
  for (const t of [.1,.45,.9]) same(point(two.sections[3], 1-t), point(one.sections[0], t));
  const later = setStart(flipped, 2);
  same(later.nodes[0], c);
  expect(later.levels[0].node).toBe(plan.nodes[1].id);
  expect(later.levels[0].t).toBeCloseTo(.6);
});

test("independent elevation keys give a smooth, non-overshooting profile with a matching lap seam", () => {
  const plan: Layout = setLevel(setLevel(loop(), 0, .37, 22), 2, .8, -8);
  const road = trace(plan), elevation = profile(plan, road);
  expect(plan.nodes).toEqual(loop().nodes);
  const peak = elevation.keys.find(key => key.h === 22)!;
  expect(elevation.at(peak.s).height).toBeCloseTo(22);
  expect(elevation.at(peak.s).grade).toBeCloseTo(0);
  expect(elevation.at(0).height).toBe(elevation.at(road.length).height);
  expect(elevation.at(0).grade).toBeCloseTo(elevation.at(road.length).grade);
  for (let i=0; i<=100; i++) {
    const {height} = elevation.at(road.length*i/100);
    expect(height).toBeGreaterThanOrEqual(-8);
    expect(height).toBeLessThanOrEqual(22);
  }
  const changed = movePoint(plan, 1, {x: 320, y: 40});
  const next = profile(changed, trace(changed));
  expect(next.keys.find(k => k.h === 22)!.s).toBeGreaterThan(peak.s);
});

test("a new arc or spiral follows the old turn and stays gentle on a shallow S", () => {
  const corner = trace(loop()).sections[0];
  expect(suggestedSweep(corner)).toBeCloseTo(90,0);
  expect(suggestedSweep(trace(line()).sections[0])).toBe(90);
  const plan = add(blank(), [{x:180,y:170},{x:300,y:80},{x:230,y:-35},{x:340,y:-170}]);
  const turn = suggestedSweep(trace(plan).sections[1]);
  expect(turn).toBeLessThan(0);
  expect(turn).toBeGreaterThan(-40);
  const bend = trace(applyCurve(plan,1,{kind:"spiral",sweep:turn,ratio:1/PHI})).sections[1];
  expect(curveAt(bend,1).direction.y).toBeLessThan(-.5);
});

test("pulling an arc away from its centre reaches the cursor without moving either endpoint", () => {
  const plan = applyCurve(line(),0,{kind:"arc",sweep:60});
  const t = .25, p = point(trace(plan).sections[0],t);
  const next = dragCurve(plan,0,t,{x:7,y:-39});
  const section = trace(next).sections[0], desired = {x:p.x+7,y:p.y-39};
  const hit = point(section,nearest(section,desired));
  expect(hit.x).toBeCloseTo(desired.x,2);
  expect(hit.y).toBeCloseTo(desired.y,2);
  same(section.a,a);
  same(section.b,b);
});

test("a spiral dragged towards the chord flattens without losing its factor or its direction", () => {
  const plan = applyCurve(line(),0,{kind:"spiral",sweep:150,ratio:PHI});
  const mid = point(trace(plan).sections[0],.5);
  const next = dragCurve(plan,0,.5,{x:0,y:-mid.y});
  expect(next.nodes[0].curve).toEqual({kind:"spiral",sweep:1,ratio:PHI});
});

test("relocating the timing line preserves the entire elevation profile including the former default zero", () => {
  const plan = setLevel(setLevel(loop(),0,.5,20),2,.35,-5);
  const oldRoad = trace(plan), old = profile(plan,oldRoad);
  const next = setStart(plan,1), road = trace(next), raised = profile(next,road);
  expect(raised.keys[0].s).toEqual(0);
  expect(raised.keys.at(-1)!.s).toBeCloseTo(road.length);
  for (let i=0; i<=80; i++) {
    const s = i*road.length/80, prior = old.at((s+oldRoad.sections[1].s)%road.length);
    expect(raised.at(s).height).toBeCloseTo(prior.height,5);
    expect(raised.at(s).grade).toBeCloseTo(prior.grade,5);
  }
  const again = setStart(next,3);
  expect(profile(again, trace(again)).at(0).height).toBeCloseTo(0);
});

test("bending a split section keeps its paired handles tangent and supports an independent edit", () => {
  const plan = split(line(),0,.5);
  const smooth = trace(dragCurve(plan,1,.4,{x:0,y:15})).sections;
  same(curveAt(smooth[0],1).direction,curveAt(smooth[1],0).direction);
  const independent = dragCurve(plan,1,.4,{x:0,y:15},false);
  expect(independent.nodes[0]).toEqual(plan.nodes[0]);
  const free = trace(independent).sections;
  expect(curveAt(free[1],0).direction.y).toBeGreaterThan(.1);
});

test("layout sampling reserves detail for bends and bounds a large imported project", () => {
  const plan = add(blank(),Array.from({length:500},(_,i)=>({x:i*15,y:60*Math.cos(i/6)})));
  const route = trace(plan);
  expect(route.sections.reduce((sum,p)=>sum+p.samples.length,0)).toBeLessThan(13000);
  const long = add(blank(),Array.from({length:512},(_,i)=>({x:i*5000,y:0})));
  expect(trace(long).sections.reduce((sum,p)=>sum+p.samples.length,0)).toBeLessThan(135000);
});

test("subdivision preserves a smooth transition of width and banking through repeated cuts and reversal",()=>{
  const plan=patchSection(add(blank(),[a,b,c]),1,{width:20,bank:10});
  const two=split(plan,0,.7), three=split(two,0, .4), back=reverse(three);
  for (const [i,from,to] of [[0,0,.28],[1,.28,.7],[2,.7,1]]) {
    for (const t of [.1,.5,.9]) {
      const expected=crossSection(plan,0,from+(to-from)*t), actual=crossSection(three,i,t);
      expect(actual.width).toBeCloseTo(expected.width,6);
      expect(actual.bank).toBeCloseTo(expected.bank,6);
      expect(crossSection(back,3-i,1-t).bank).toBeCloseTo(-expected.bank,6);
    }
  }
});
