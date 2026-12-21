import {expect, test} from "bun:test";
import {add, blank, patch, trace} from "../../studio/layout";
import {profile, setLevel} from "../../studio/profile";
import {ribbon} from "../../studio/road";
import {courseGeometry} from "./studioPreview";

test("Studio pairs each left and right edge in the preview with the authored elevation and banking", () => {
  const plan = setLevel(patch(add(blank(), [{x:0,y:0},{x:120,y:0},{x:210,y:0}]),1,{bank:10,width:16}),1,0,20);
  const road = trace(plan);
  const surface = ribbon(plan,road,profile(plan,road));
  const mesh = courseGeometry(surface,1);
  const pos = mesh.getAttribute("position");
  const i = 2*(surface.parts[0].rows.length-1);
  expect(pos.getX(i)).toBeCloseTo(120);
  expect(pos.getY(i)).toBeCloseTo(20+8*Math.tan(Math.PI/18));
  expect(pos.getY(i+1)).toBeCloseTo(20-8*Math.tan(Math.PI/18));
  expect(pos.getZ(i)).toBeCloseTo(-8);
  expect(pos.getZ(i+1)).toBeCloseTo(8);
  expect(mesh.index?.count).toBe(6*surface.parts.reduce((n,part)=>n+part.rows.length-1,0));
  expect(mesh.getAttribute("normal").getY(0)).toBeGreaterThan(0);
  mesh.dispose();
});
