import {expect, test} from "bun:test";
import {add,blank,patch,trace} from "../../studio/layout";
import {packRoad} from "../../studio/measured/road";
import {profile} from "../../studio/profile";
import {ribbon} from "../../studio/road";
import {trackScene} from "../../studio/export/scene";
import {courseGeometry} from "./studioPreview";

const rows=[0,50,100].map(x=>[x,0,10,null,8,0] as const);
const patchData=packRoad(0,2,{
  vertices:Float64Array.of(0,0,0, 0,1,-2, 1,0,0, 1,1,-1, 2,0,0, 2,1,-1.5),
  indices:Uint32Array.of(0,1,2, 2,1,3, 2,3,4, 4,3,5),
  grip:Uint8Array.of(1,2,1,0)
});
const plan=patch(add({...blank(),looks:{gate:"none",pit:"none"}},[{x:0,y:0},{x:100,y:0}]),
  0,{curve:{kind:"band",rows,surface:[patchData]}});
const road=trace(plan),guide=ribbon(plan,road,profile(plan,road));

test("the preview draws and colours the actual measured triangles without a second banked layer",()=>{
  const geometry=courseGeometry({...guide,parts:[{...guide.parts[0],warnings:[{from:40,to:60}]}]},0);
  const p=geometry.getAttribute("position"),uv=geometry.getAttribute("uv"),metres=geometry.getAttribute("uv1");
  expect(p.count).toBe(6);
  expect(geometry.index!.count).toBe(12);
  expect(p.getY(1)).toBe(8);
  expect(p.getY(5)).toBe(8.5);
  expect(uv.getY(2)).toBeCloseTo(50/12,5);
  expect(metres.getX(3)).toBe(4);
  expect(metres.getY(3)).toBe(50);
  const colour=geometry.getAttribute("color");
  expect(colour.getX(2)).toBeGreaterThan(colour.getX(0));
});

test("AC and Blender use the same geometry as the preview, with the original contact per facet",()=>{
  const geometry=courseGeometry(guide,-1);
  for (const format of ["ac","glb"] as const) {
    const scene=trackScene(plan,{models:{},sheets:{}},2,format);
    const road=scene.meshes[0].parts;
    expect(road).toHaveLength(1);
    expect(road[0].position.length).toBe(18);
    expect(road[0].position).toEqual(geometry.getAttribute("position").array as Float32Array);
    expect(road[0].indices).toEqual(geometry.index!.array as Uint32Array);
    expect(road[0].grip).toEqual(Uint8Array.of(1,2,1,0));
  }
});
