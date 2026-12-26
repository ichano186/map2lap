import {expect,test} from "bun:test";
import {faceEdges,splitFace,type Face} from "./surfaceClip";
import {link,roadBoundary,edgeField,type GroundPoint} from "./terrainField";
import type {RoadGuide} from "./road";

const p=(x:number,z:number,h=x+z):GroundPoint=>({x,z,h});
const face:Face=[p(0,0),p(0,10),p(10,0)];
const edge=(x:number,z:number,u:number,v:number)=>link(p(x,z,32),p(u,v,32));
function area(faces:Face[]) {
  let sum=0;
  for (const [a,b,c] of faces) {
    const twice=(b.z-a.z)*(c.x-a.x)-(b.x-a.x)*(c.z-a.z);
    expect(twice).toBeGreaterThan(0);
    sum+=twice/2;
  }
  return sum;
}
test("a real road edge divides a large triangle without losing either tyre surface",()=>{
  const edges=[edge(2,12,2,-2),edge(6,-2,6,12)], nearby=faceEdges(edges);
  const {inside,outside}=splitFace(face,nearby(face))!;
  expect(area(inside)).toBeCloseTo(24);
  expect(area(outside)).toBeCloseTo(26);
  const join=outside.flat().filter(a=>a.x===2 || a.x===6);
  expect(join.every(a=>a.h===32 && inside.flat().includes(a))).toBe(true);
  expect(nearby([p(-30,60),p(-30,80),p(-2,64)])).toHaveLength(0);
});
test("a boundary that meets a vertex carries that height, and measuring takes heights on the original facet",()=>{
  const edges=[edge(0,0,2,2),edge(2,2,4,4),edge(4,4,7,7)];
  const {inside,outside}=splitFace(face,edges,true)!;
  expect(area(inside)).toBeCloseTo(25);
  expect(area(outside)).toBeCloseTo(25);
  for (const faces of [inside,outside]) {
    const all=faces.flat();
    expect(all.every(a=>Math.abs(a.h-a.x-a.z)<1e-8)).toBe(true);
    expect([0,2,4,5].every(n=>all.some(a=>a.x===n && a.z===n))).toBe(true);
  }
});
test("a bend and its neighbour cut one face at the very same endpoints",()=>{
  const edges=[edge(-2,3,2,3),edge(2,3,2,13)];
  const a=splitFace(face,edges)!;
  expect(area(a.inside)).toBeCloseTo(12);
  expect(area(a.outside)).toBeCloseTo(38);
  const b=splitFace([p(0,10),p(10,10),p(10,0)],edges)!;
  expect(area(b.inside)).toBeCloseTo(2);
  expect(area(b.outside)).toBeCloseTo(48);
  for (const row of [a,b]) for (const tris of [row.inside,row.outside])
    expect(tris.flat()).toContainEqual(p(2,8,32));
});
test("a closed patch wholly within one coarse facet leaves no overlapping ground",()=>{
  const edges=[edge(1,1,3,1),edge(3,1,3,3),edge(3,3,1,3),edge(1,3,1,1)];
  const {inside,outside}=splitFace(face,edges)!;
  expect(area(inside)).toBeCloseTo(4);
  expect(area(outside)).toBeCloseTo(46);
});
test("a touch, a faraway line and a vertical source face do not demand a new triangle",()=>{
  expect(splitFace(face,[edge(-2,0,0,0)])).toBeNull();
  expect(splitFace(face,[edge(7,7,12,7)])).toBeNull();
  expect(splitFace([p(0,0),p(0,0,1),p(0,4)],[edge(-1,2,1,2)])).toBeNull();
});
test("the two terrain edges and end cap meet every surveyed road sample, including the reversed right edge",()=>{
  const rows=[0,10].map((x,i)=>({x,y:0,s:x,h:2,rise:0,crossSlope:0,grade:0,left:{x,y:-3},right:{x,y:3},
    rim:{left:i+1,right:i+2,...i && {leftCuts:[p(4,-3,8)],rightCuts:[p(2,3,7),p(6,3,9)],across:[p(10,0,6)]}}}));
  const {edges}=roadBoundary({parts:[{rows}],length:10} as RoadGuide);
  const point=edgeField(edges);
  expect(edges).toHaveLength(8);
  expect(point(0,-3).h).toBe(1);
  expect(point(4,-3).h).toBe(8);
  expect(point(2,3).h).toBe(7);
  expect(point(6,3).h).toBe(9);
  expect(point(10,0).h).toBe(6);
  expect(point(10,3).h).toBe(3);
  expect(point(3,0).d).toBeLessThan(0);
});

test("a second cut reaching two sides of one corner leaves the opposite end available to an eraser",()=>{
  // The upper end of a shared edge lies within the join radius of both
  // sides but just over one radius from their intersection.
  const join=32*Number.EPSILON*10;
  const shared=edge(.5,9,1-.75*join,8+1.5*join),eraser=edge(1.5,9.5,-1,9.5);
  const parts=splitFace([p(1,8),p(0,10),p(1,10)],[shared,eraser],true,join)!;
  expect([area(parts.inside),area(parts.outside)].sort()).toEqual([.4375,.5625]);
});
