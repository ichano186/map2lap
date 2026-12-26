import {expect, test} from "bun:test";
import {add,blank,patch,trace} from "../../studio/layout";
import {packRoad} from "../../studio/measured/road";
import {profile} from "../../studio/profile";
import {ribbon} from "../../studio/road";
import {trackScene} from "../../studio/export/scene";
import {roadMesh} from "../../studio/pavement";
import {DEFAULT_LINES,lineStrips} from "../../studio/roadLook";
import {courseGeometry} from "./studioPreview";
import {courseGuide} from "./studioSurface";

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

test("the painted lines follow the actual diagonal across a one-sided drop in the preview and in AC",()=>{
  const deck=roadMesh(guide),preview=courseGuide(courseGeometry(guide,-1));
  const [lines]=lineStrips(deck,DEFAULT_LINES);
  expect(lineStrips(preview,DEFAULT_LINES)).toEqual([lines]);
  expect(lineStrips(preview,DEFAULT_LINES,false,[true])).toHaveLength(0);
  // Sample triangle interiors too. The height is linear on either side of
  // the measured diagonal, even where an edge has dropped by two metres.
  const {indices:t,position:p}=lines;
  for (let k=0;k<t.length;k+=3) {
    const at=(d:number)=>(p[3*t[k]+d]+p[3*t[k+1]+d]+p[3*t[k+2]+d])/3;
    const x=at(0),v=(at(2)+4)/8,s=x<50 ? 0 : 1,u=x/50-s;
    const left=s ? -1 : -2,right=s ? -1.5 : -1;
    const h=10+left*v+(right-left)*Math.max(0,u+v-1);
    expect(at(1)-h).toBeCloseTo(.02,5);
  }
});

test("the vertical side of a step has no lane marking of its own",()=>{
  const deck=roadMesh(guide),faces=deck.facets!;
  // Replace the last pair with a vertical face along the cross section.
  // The two vertices can round to adjacent float32 values on the same upright seam.
  faces.position[12]=50;
  faces.position[15]=Math.fround(50+4e-6);
  const [lines]=lineStrips(deck,DEFAULT_LINES);
  const {position:p,indices:t}=lines;
  for (let k=0;k<t.length;k+=3) {
    const a=3*t[k],b=3*t[k+1],c=3*t[k+2];
    expect(Math.max(p[a],p[b],p[c])).toBeLessThanOrEqual(50);
    expect((p[b]-p[a])*(p[c+2]-p[a+2])-(p[c]-p[a])*(p[b+2]-p[a+2])).toBeLessThan(0);
  }
});
