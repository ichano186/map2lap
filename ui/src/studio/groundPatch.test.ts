import {expect, test} from "bun:test";
import {previewGround} from "./previewGround";
import {groundPatch} from "./groundPatch";
import {prepareBrush} from "./sculpt/painter";

function hill() {
  const size=12,positions=new Float32Array(size**2*3),faces=[];
  for (let i=0;i<size**2;i++) {
    const x=i%size,z=Math.floor(i/size);
    positions.set([x,Math.sin(i/4),z],3*i);
    if (x && z) faces.push(i-size-1,i-1,i, i,i-size,i-size-1);
  }
  const triangles=Uint32Array.from(faces),distances=new Float32Array(size**2).fill(10);
  const sculpted=prepareBrush({base:distances.slice(),banks:distances},positions,triangles);
  const tileEnds=Uint32Array.of(330,triangles.length);
  return {positions,triangles,distances,sculpted,tileEnds,cliffStart:triangles.length,bedStart:triangles.length,rim:Uint32Array.of(1,2,3)};
}

test("a local stroke and its undo send the affected heights and exact Three.js lighting across a photo seam",()=>{
  const photos=[0,1].map(material=>({material,texture:"hill",uv:[1,1,1,1] as [number,number,number,number]}));
  const a=hill(),b=hill();
  b.positions[3*60+1]=15;
  for (const [before,after] of [[a,b],[b,a]]) {
    const full=previewGround(after,photos,after.tileEnds),old=previewGround(before);
    const {patch,box,photoBounds}=groundPatch(before,after,[],photos,after.tileEnds)!;
    expect(box).toEqual(full.box);
    expect(photoBounds).toEqual(full.photoBounds);
    expect(patch.indices.length).toBeLessThan(12);
    const p=before.positions.slice();
    for (const [j,i] of patch.indices.entries()) {
      p[3*i+1]=patch.heights[j];
      old.normal.set(patch.normal.subarray(3*j,3*j+3),3*i);
    }
    expect(p).toEqual(after.positions);
    expect(new Uint32Array(old.normal.buffer)).toEqual(new Uint32Array(full.normal.buffer));
  }
});

test("a visible dab which returned to the worker height still gets its precise normals back",()=>{
  const a=hill();
  const {patch}=groundPatch(a,a,[23])!;
  expect(patch.indices).toContain(23);
  expect(patch.indices.length).toBeGreaterThan(1);
});

test("material and normal edits are retained even on a neighbour beyond the moved point",()=>{
  const a=hill(), b=hill();
  const normal=previewGround(a).normal,weights=new Float32Array(a.distances.length*4);
  const before={...a,normal,weights},after={...b,normal:normal.slice(),weights:weights.slice()};
  after.normal[3*34]=.625;
  after.weights[4*105+2]=.75;
  const {patch}=groundPatch(before,after,[])!;
  expect(patch.normal[patch.indices.indexOf(34)*3]).toBe(.625);
  expect(patch.weights![patch.indices.indexOf(105)*4+2]).toBe(.75);
});

test("a new triangle, changed face order, tile boundary, horizontal displacement or brush constraint needs a fresh surface",()=>{
  const a=hill();
  for (const field of ["triangles","tileEnds","positions","distances"] as const) {
    const b=hill(); b[field][0]++;
    expect(groundPatch(a,b,[])).toBeUndefined();
  }
  const b=hill();b.sculpted.base[12]++;
  expect(groundPatch(a,b,[])).toBeUndefined();
  expect(groundPatch(a,{...a,triangles:a.triangles.subarray(3)},[])).toBeUndefined();
});

test("untouched photo bounds carry over, both sides of a touched seam get measured again",()=>{
  const photos=[0,1,2].map(material=>({material,texture:"hill",uv:[1,1,1,1] as [number,number,number,number]}));
  const a=hill(),b=hill(),ends=Uint32Array.of(330,396,a.triangles.length);
  b.positions[3*60+1]=15;
  const old=previewGround(a,photos,ends).photoBounds,full=previewGround(b,photos,ends);
  const local=groundPatch(a,b,[],photos,ends,old)!;
  expect(local.photoBounds[396]).toBe(old[396]);
  expect(local.photoBounds[330]).not.toBe(old[330]);
  expect(local.photoBounds[0]).not.toBe(old[0]);
  expect(local.photoBounds).toEqual(full.photoBounds);
});

test("an unchanged index buffer with a different cliff or preview bed still needs new groups",()=>{
  const a={...hill(),cliffStart:75,bedStart:90};
  expect(groundPatch(a,{...a,cliffStart:78},[])).toBeUndefined();
  expect(groundPatch(a,{...a,bedStart:99},[])).toBeUndefined();
});
