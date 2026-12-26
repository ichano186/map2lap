import {expect, test} from "bun:test";
import {roadFinishes,tangents} from "./finishes";

test("finish changes follow stations even when measured triangles arrive in the order of the ground tiles",()=>{
  const mesh={stations:Float32Array.of(0,0,50,50,100,100),grip:Uint8Array.of(0,1,2,1),
    indices:Uint32Array.of(4,3,5, 0,1,2, 2,1,3, 2,3,4)};
  const parts=roadFinishes(mesh,[{at:0,finish:0},{at:49,finish:2}]);
  expect(parts.groups).toEqual([{start:0,count:6,finish:0},{start:6,count:6,finish:2}]);
  expect(parts.indices).toEqual(Uint32Array.of(0,1,2,2,1,3,4,3,5,2,3,4));
  expect(parts.grip).toEqual(Uint8Array.of(1,2,0,1));
  expect(mesh.indices[0]).toBe(4);
});

test("the normal map tangent points across the road even on an asymmetric sloping triangle",()=>{
  const mesh={position:Float32Array.of(0,2,0, 0,1,1, 5,2,0),indices:Uint32Array.of(0,1,2),uv:Float32Array.of(0,0,1,0,0,1)};
  const tangent=tangents(mesh);
  expect(tangent[0]).toBe(0);
  expect(tangent[1]).toBeCloseTo(-Math.SQRT1_2,6);
  expect(tangent[2]).toBeCloseTo(Math.SQRT1_2,6);
  expect(tangent[3]).toBe(1);
});
