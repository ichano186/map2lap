import {expect, test} from "bun:test";
import {add, blank, reverse, setStart, trace} from "./layout";
import {profile, setLevel} from "./profile";
import {ribbon} from "./road";
import {heightBands, heightRange, heightText} from "./heightMap";

const route = add(blank(),[{x:0,y:0},{x:360,y:0}]);

test("flat plans, including raised plateaus, have no artificial elevation contrast",()=>{
  expect(heightRange([])).toBeNull();
  const flat = setLevel(setLevel(route,0,0,12),1,0,12);
  expect(heightRange(profile(flat,trace(flat)).keys)).toBeNull();
  expect(heightText(-.04)).toBe("0 m");
  expect(heightText(-5.4)).toBe("-5.4 m");
});

test("a single section can contain a valley and a summit, independent of direction and slope",()=>{
  const plan = setLevel(setLevel(route,0,.25,-8),0,.75,24);
  const road = trace(plan), elevation = profile(plan,road);
  const range = heightRange(elevation.keys)!;
  expect(range.low.h).toBe(-8);
  expect(range.low.s).toBeCloseTo(90);
  expect(range.high.h).toBe(24);
  expect(range.high.s).toBeCloseTo(270);
  const bands = heightBands(ribbon(plan,road,elevation),range);
  expect(bands[0].fraction).toBe(0);
  expect(bands.at(-1)!.fraction).toBe(1);
  expect(bands[0].path).toContain("90,-5");
  expect(bands.at(-1)!.path).toContain("270,-5");
  expect(bands.length).toBeGreaterThan(20);
  expect(bands.length).toBeLessThan(100);
});

test("a lap seam and a moved timing line do not produce invented extrema",()=>{
  const lap = add({...route,closed:true},[{x:90,y:200}]);
  const plan = setLevel(setLevel(lap,0,0,10),1,.7,25);
  const range = heightRange(profile(plan,trace(plan)).keys)!;
  expect(range.low.s).toEqual(0);
  expect(range.high.h).toBe(25);
  const moved = setStart(plan,1);
  const after = heightRange(profile(moved,trace(moved)).keys)!;
  expect(after.high.h).toEqual(range.high.h);
  expect(after.low.h).toEqual(range.low.h);
  expect(after.low.node).toEqual(range.low.node);
});

test("ascent and descent include the last metres back to the timing line and exchange on reversing a route",()=>{
  const slopes = setLevel(setLevel(setLevel(route,0,.25,-8),0,.75,24),1,0,10);
  expect(profile(slopes,trace(slopes))).toMatchObject({ascent:32,descent:22});
  const backward = reverse(slopes);
  expect(profile(backward,trace(backward))).toMatchObject({ascent:22,descent:32});
  const lap = add({...slopes,closed:true},[{x:90,y:200}]);
  expect(profile(lap,trace(lap))).toMatchObject({ascent:32,descent:32});
});
