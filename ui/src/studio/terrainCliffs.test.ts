import {expect, test} from "bun:test";
import {carveCliffs} from "./terrainCliffs";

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
