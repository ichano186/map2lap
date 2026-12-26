import {expect,test} from "bun:test";
import {boundary,edgeField,roadBoundary} from "../terrainField";
import type {RoadGuide} from "../road";

test("the cap meets the bridge plate while both lower banks meet the actual approach faces",()=>{
  const row=(x:number,h:number)=>({x,y:0,s:x,h:20,rise:0,crossSlope:0,grade:0,left:{x,y:-3},right:{x,y:3},
    rim:{left:h,right:h,across:[{x,z:0,h:h+.25}]}});
  const parts=[{rows:[row(0,20),row(10,18)]},{rows:[row(10,20),row(20,21)],bridge:true},{rows:[row(20,19),row(30,21)]}];
  const {points,off}=roadBoundary({parts,length:30} as RoadGuide);
  const edge=edgeField(boundary(points,off).edges);
  expect(edge(10,0).h).toBe(20.25);
  expect(edge(20,0).h).toBe(21.25);
  expect(edge(9,-3).h).toBeCloseTo(18.2,8);
  expect(edge(9,3).h).toBeCloseTo(18.2,8);
  expect(edge(21,-3).h).toBeCloseTo(19.2,8);
  expect(edge(21,3).h).toBeCloseTo(19.2,8);
});
