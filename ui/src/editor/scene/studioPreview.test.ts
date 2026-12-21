import {expect, test} from "bun:test";
import {add, blank, patch, trace} from "../../studio/layout";
import {profile, setLevel} from "../../studio/profile";
import {ribbon} from "../../studio/road";
import {courseGeometry, heightNetGeometry} from "./studioPreview";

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

test("the height curtain meets every centreline row, including narrow dips and banked turns, down to one floor",()=>{
  const plan = setLevel(setLevel(patch(add(blank(),[{x:0,y:0},{x:120,y:0},{x:180,y:50}]),1,{bank:10}),0,.36,-9),1,0,20);
  const road = trace(plan);
  const surface = ribbon(plan,road,profile(plan,road));
  const {geometry,floor} = heightNetGeometry(surface);
  const positions = geometry.getAttribute("position"), metres = geometry.getAttribute("uv");
  const rows = surface.parts.flatMap(p=>p.rows);
  expect(floor).toBeLessThanOrEqual(-9);
  expect(positions.count).toBe(2*rows.length);
  for (const [j,row] of rows.entries()) {
    expect(positions.getX(j*2)).toBeCloseTo(row.x);
    expect(positions.getZ(j*2+1)).toBeCloseTo(row.y);
    expect(positions.getY(j*2)).toBeCloseTo(row.h);
    expect(positions.getY(j*2+1)).toEqual(floor);
    expect(metres.getX(j*2)).toBeCloseTo(row.s);
    expect(metres.getY(j*2)).toBeCloseTo(row.h-floor);
    expect(metres.getY(j*2+1)).toEqual(0);
  }
  geometry.dispose();
});

test("3D elevation colours follow centre height across a banked and selected section, independent of geometry",()=>{
  const plan = setLevel(patch(add(blank(),[{x:0,y:0},{x:120,y:0}]),1,{bank:25}),1,0,30);
  const road = trace(plan);
  const surface = ribbon(plan,road,profile(plan,road));
  const mesh = courseGeometry(surface,0,{min:0,max:30,colours:["#0000ff","#00ff00","#ff0000"]});
  const plain = courseGeometry(surface,0);
  const col = mesh.getAttribute("color"), end = col.count-1;
  expect(col.getZ(0)).toEqual(1);
  expect(col.getX(0)).toEqual(0);
  expect(col.getX(end)).toEqual(1);
  expect(col.getX(end-1)).toEqual(1);
  expect(col.getZ(end)).toEqual(0);
  expect(col.getY((col.count-2)/2)).toBeCloseTo(1);
  expect(mesh.getAttribute("position").array).toEqual(plain.getAttribute("position").array);
  expect(plain.getAttribute("color").getX(0)).toBeCloseTo(plain.getAttribute("color").getX(end));
  mesh.dispose();
  plain.dispose();
});
