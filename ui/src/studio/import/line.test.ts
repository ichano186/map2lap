import {expect,test} from "bun:test";
import {fillGaps,withRunUp} from "./line";

test("the approach stops at the last measured grid centre and keeps even a short corner",()=>{
  const route=[{x:0,y:0},{x:100,y:0}];
  const places=[{x:-3,y:0},{x:-5,y:.001},{x:-16,y:0}];
  expect(withRunUp(route,places)).toEqual([...places].reverse().concat(route));
  expect(withRunUp(route,[{x:13,y:0},{x:5,y:0}])).toBe(route);
});

test("interpolating missing triangles changes no known height, even at a sudden step",()=>{
  expect(fillGaps([12,12,16,NaN,24],[0,2,2.1,3.1,6.1])).toEqual([12,12,16,18,24]);
});
