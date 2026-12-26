import {expect, spyOn, test} from "bun:test";
import * as band from "./band";
import {add, applyCurve, blank, patch, trace} from "./layout";
import {profile, setLevel} from "./profile";
import {ribbon} from "./road";

test("the ribbon reads the ends of a taper once per section while sampling all widths and banks",()=>{
  const rows=Array.from({length:501},(_,i)=>[i*2,0,i/10,i*2,8+i/500,i/20000] as const);
  const plan=patch(add(blank(),[{x:0,y:0},{x:1000,y:0}]),0,{curve:{kind:"band",rows}});
  const road=trace(plan), elevation=profile(plan,road);
  const reading=spyOn(band,"bandLine");
  try {
    const middle=ribbon(plan,road,elevation).parts[0].rows[250];
    expect(middle.right.y).toBeCloseTo(4.25,8);
    expect(middle.crossSlope).toBeCloseTo(.0125,8);
    expect(reading.mock.calls.length).toBeLessThanOrEqual(3);
  } finally { reading.mockRestore(); }
});

test("plan and 3D share variable width, height and cross slope", () => {
  const base = add(blank(), [{x:0,y:0},{x:100,y:0}]);
  const plan = setLevel(patch(base,1,{width:16,bank:10}), 1,0,20);
  const road = trace(plan);
  const view = ribbon(plan, road, profile(plan,road));
  const first = view.parts[0].rows[0], end = view.parts[0].rows.at(-1)!;
  expect(first.left.y).toBeCloseTo(-5);
  expect(first.right.y).toBeCloseTo(5);
  expect(end.left.y).toBeCloseTo(-8);
  expect(end.right.y).toBeCloseTo(8);
  expect(end.h).toBeCloseTo(20);
  expect(end.rise).toBeCloseTo(8*Math.tan(10*Math.PI/180));
  expect(view.length).toBeCloseTo(Math.hypot(100,20), 2);
});

test("flag an arc tighter than its half width", () => {
  const plan = applyCurve(add(blank(), [{x:0,y:0},{x:8,y:0}]),0,{kind:"arc",sweep:180});
  const road = trace(plan);
  expect(ribbon(plan,road,profile(plan,road)).parts[0].tooTight).toBe(true);
});

test("a short crest between regular samples is present in the 3D strip and length", () => {
  const base = add(blank(),[{x:0,y:0},{x:500,y:0}]);
  const plan = setLevel(setLevel(setLevel(base,0,.3005,0),0,.3025,1),0,.304,0);
  const road = trace(plan);
  const surface = ribbon(plan,road,profile(plan,road));
  const top = surface.parts[0].rows.find(r=>Math.abs(r.s-151.25)<1e-4);
  expect(top).toBeDefined();
  expect(top!.h).toBeCloseTo(1);
  expect(surface.length).toBeGreaterThan(500.8);
  expect(surface.maxGrade).toBeCloseTo(2,1);
});
