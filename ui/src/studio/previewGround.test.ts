import {expect,test} from "bun:test";
import * as THREE from "three";
import {previewGround,carryGround} from "./previewGround";

const photo={material:0,texture:"land",uv:[1,1,0,0] as [number,number,number,number]};
const points=()=>({
  // Two photos touch a steep cut. The road bed and the last unused vertex lie outside both.
  positions:Float32Array.of(10,4,0, 10,12,5, 15,0,0, 14,20,7, 8,-3,6, 1,42,18),
  triangles:Uint32Array.of(0,1,2, 1,3,2, 0,4,1),
});

test("photo bounds follow the indexed faces of each non-empty sheet, the full view includes every vertex",()=>{
  const {box,photoBounds}=previewGround(points(),[photo,photo,null,photo],Uint32Array.of(3,3,3,6));
  expect(box).toEqual([1,-3,0,15,42,18]);
  expect(photoBounds).toEqual({0:[10,0,0,15,12,5],3:[10,0,0,15,20,7]});
  expect(previewGround(points(),[null,photo],Uint32Array.of(6,9)).photoBounds).toEqual({6:[8,-3,0,10,12,6]});
  expect(previewGround(points()).photoBounds).toEqual({});
});

test("worker lighting matches Three.js down to float bits on cuts, unused points, degenerate faces and opposing slopes",()=>{
  const p=points();
  const mesh={positions:Float32Array.of(...p.positions,1/444,2/555,-3/777,8.5,761.5,-11),
    triangles:Uint32Array.of(...p.triangles, 1,1,4, 4,6,7, 0,2,1, 4,7,1)};
  const geometry=new THREE.BufferGeometry().setAttribute("position",new THREE.BufferAttribute(mesh.positions,3));
  geometry.setIndex(new THREE.BufferAttribute(mesh.triangles,1));
  geometry.computeVertexNormals();
  const before=structuredClone(mesh),{normal}=previewGround(mesh);
  expect(new Uint32Array(geometry.attributes.normal.array.buffer)).toEqual(new Uint32Array(normal.buffer));
  expect(mesh).toEqual(before);
});

test("a supplied normal field stays authoritative, even under a road bed",()=>{
  const mesh=points(),normal=new Float32Array(mesh.positions.length).fill(.25);
  expect(previewGround({...mesh,normal}).normal).toBe(normal);
});

test("a full handoff copies only occupied ranges and retains brush aliases and the worker's cached cut",()=>{
  const {positions,triangles}=points(),distances=new Float32Array(20).fill(7).subarray(3,9);
  const base=Float32Array.of(1,2,3,4,5,6);
  const cut={positions,triangles,banks:distances,base};
  const source={positions,triangles:triangles.subarray(0,6),distances,sculpted:{banks:distances,base,cut}};
  const before=structuredClone(source),transfer:Transferable[]=[];
  const data=carryGround(source,transfer);
  expect(data.triangles.buffer.byteLength).toBe(6*4);
  expect(data.distances.buffer.byteLength).toBe(6*4);
  expect(transfer).toContain(data.positions.buffer);
  expect(transfer).toContain(data.triangles.buffer);
  const delivered=structuredClone(data,{transfer});
  expect(delivered).toEqual(before);
  expect(delivered.sculpted.cut.positions).toBe(delivered.positions);
  expect(delivered.sculpted.banks).toBe(delivered.distances);
  expect(source).toEqual(before);
});
