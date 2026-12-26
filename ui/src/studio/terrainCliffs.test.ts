import {expect, test} from "bun:test";
import {carveCliffs} from "./terrainCliffs";

test("choosing a cliff material on measured land never remeshes or moves its faces, even without ground pictures",()=>{
  const positions=Float32Array.of(0,0,0,0,0,10,1,30,0,1,30,10,-1,0,0,0,-1,0);
  const triangles=Uint32Array.of(0,1,2,0,4,1,2,1,3,0,1,5);
  const distances=Float32Array.of(10,10,11,11,9,-1);
  const raw={positions,triangles,distances,rim:new Uint32Array(),grip:Uint8Array.of(2,1,0),bedStart:9,cliffStart:9,
    tileEnds:Uint32Array.of(6,9)};
  for (const slopes of [undefined,Float32Array.of(1,1,1,1,0,0)]) {
    const land=carveCliffs(raw,3,slopes);
    expect(land.cliffStart).toBe(3);
    expect(land.bedStart).toBe(9);
    expect(land.positions).toBe(positions);
    expect(land.distances).toBe(distances);
    expect(land.triangles).toEqual(Uint32Array.of(0,4,1,0,1,2,2,1,3,0,1,5));
    expect(land.grip).toEqual(Uint8Array.of(1,2,0));
    expect(land.tileEnds).toBeUndefined();
    expect(raw.triangles[1]).toBe(1);
    expect(raw.grip[0]).toBe(2);
  }
});

test("cliff subdivision inherits the parent surface, independently of the face order",()=>{
  const positions=Float32Array.of(0,0,0,0,0,10,1,30,0,1,30,10,-1,0,0,0,-1,0);
  const triangles=Uint32Array.of(0,1,2,0,4,1,2,1,3,0,1,5);
  const distances=Float32Array.of(10,10,11,11,9,-1);
  const land=carveCliffs({positions,triangles,distances,rim:new Uint32Array(),grip:Uint8Array.of(2,1,0),bedStart:9,cliffStart:9},3);
  expect(land.cliffStart).toBe(3);
  expect(land.bedStart).toBeGreaterThan(9);
  expect(land.grip?.length).toBe(land.bedStart/3);
  expect(land.grip![0]).toBe(1);
  expect(land.grip!.filter(g=>g===2).length).toBeGreaterThan(1);
  expect(land.grip!.filter(g=>g===0).length).toBeGreaterThan(1);
});
