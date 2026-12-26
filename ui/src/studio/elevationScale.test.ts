import {expect,test} from "bun:test";
import {fitHeights,moveHeightsBy,zoomHeights,dragScale} from "./elevationScale";

test("the local chart frames the road in view at a summit, below sea level and over a flat plain",()=>{
  for (const h of [4123.2,-405.6,0]) {
    const chart=fitHeights([{h},{h:h+2}],true);
    expect(chart.min).toBeLessThan(h);
    expect(chart.max).toBeGreaterThan(h+2);
    expect(chart.max-chart.min).toBeLessThan(12);
    const flat=fitHeights([{h},{h}],true);
    expect(flat.min).toBeLessThan(h);
    expect(flat.max).toBeGreaterThan(h);
    expect(flat.step).toBeGreaterThan(0);
  }
  expect(fitHeights([],false)).toEqual({min:-15,max:15,step:5});
});

test("zooming the height axis keeps the height under the cursor fixed and shows tenths of metres",()=>{
  const all={min:1400,max:3400,step:500};
  const close=zoomHeights(all,100000,.25);
  expect(close.max-close.min).toBe(1);
  expect(close.max-.25).toBe(2900);
  expect(close.step).toBeCloseTo(.2);
  const moved=moveHeightsBy(close,-2);
  expect(moved.min).toBeCloseTo(close.min-2);
  expect(moved.max).toBeCloseTo(close.max-2);
  expect(dragScale(all,80,false)).toBe(.25);
  expect(dragScale(all,80,true)).toBe(.1);
  expect(dragScale(close,80,false)).toBe(1/80);
});
