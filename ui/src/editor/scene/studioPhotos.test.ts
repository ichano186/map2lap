import {expect,test} from "bun:test";
import * as THREE from "three";
import {cutter} from "../../studio/sculpt/finer";
import {groundLayers,photoMaterials,refinedGroups} from "./studioPhotos";
import {pavedLand} from "../../studio/ground/paving";

test("one asphalt draw covers every road face, including steep ones, while the other cliffs and the bed stay in order",()=>{
  const land={positions:new Float32Array(),distances:new Float32Array(),rim:new Uint32Array(),
    grip:Uint8Array.of(0,1,2,1),triangles:Uint32Array.from({length:15},(_,i)=>i),cliffStart:6,bedStart:12};
  const {mesh,asphalt}=pavedLand(land,{texture:"asphalt",metres:4,across:2});
  expect(Array.from(mesh.triangles)).toEqual([3,4,5,9,10,11,0,1,2,6,7,8,12,13,14]);
  expect(Array.from(mesh.grip)).toEqual([1,1,0,2]);
  expect(mesh.cliffStart).toBe(9);
  expect(mesh.bedStart).toBe(12);
  expect(land.triangles[0]).toBe(0);
  const base=new THREE.ShaderMaterial({uniforms:{wallMetres:{value:40}}});
  const geometry=new THREE.BufferGeometry().setIndex(new THREE.BufferAttribute(mesh.triangles,1));
  const materials=photoMaterials(base,new Map([["asphalt",new THREE.Texture()]]),geometry,[asphalt!.photo],Uint32Array.of(asphalt!.end));
  if (!Array.isArray(materials)) throw new Error("Missing asphalt");
  expect(materials[1].uniforms.photoUV.value.toArray()).toEqual([.5,.25,0,0]);
  expect(materials[1].uniforms.wallMetres.value).toBe(0);
  expect(base.uniforms.wallMetres.value).toBe(40);
  expect(geometry.groups.map(g=>[g.start,g.count,g.materialIndex])).toEqual([[0,6,1],[6,9,0]]);
  expect(pavedLand(land).mesh).toBe(land);
});

test("ground photos use the normal reveal and brush uniforms, leaving the bed untextured",()=>{
  const land=new THREE.ShaderMaterial({uniforms:{front:{value:0},ink:{value:0},soilR:{value:null},tileCount:{value:0}}});
  const map=new THREE.Texture(),scans=new Map([["image",map]]);
  const plane=new THREE.BufferGeometry().setIndex([0,1,2,1,3,2,4,5,6]);
  const photos=photoMaterials(land,scans,plane,[{material:6,texture:"image",uv:[.01,.01,2,3]},null],Uint32Array.of(3,6));
  expect(Array.isArray(photos)).toBe(true);
  if (!Array.isArray(photos)) throw new Error("Missing pictures");
  expect(photos[0]).toBe(land);
  expect(photos[1].uniforms.front).toBe(land.uniforms.front);
  expect(photos[1].uniforms.soilR.value).toBe(map);
  expect(photos[1].uniforms.photoUV.value.toArray()).toEqual([.01,.01,2,3]);
  expect(plane.groups.map(g=>[g.start,g.count,g.materialIndex])).toEqual([[0,3,1],[3,6,0]]);
  expect(photoMaterials(land,scans,new THREE.BufferGeometry())).toBe(land);
});

test("live brush subdivision carries every triangle's original picture, even on a shared edge",()=>{
  const p=Float32Array.of(0,0,0, 0,0,4, 4,0,0, 4,0,4),t=Uint32Array.of(0,1,2, 1,3,2);
  const raw=new THREE.BufferGeometry().setIndex(new THREE.BufferAttribute(t,1));
  raw.addGroup(0,3,1); raw.addGroup(3,3,2);
  const fine=cutter(p,t,()=>true).cut([0,0,4,4],1.6)!;
  const geometry=new THREE.BufferGeometry().setIndex(new THREE.BufferAttribute(fine.triangles,1));
  refinedGroups(raw,geometry,fine.sources);
  let count=0;
  for (const {start,count:n,materialIndex} of geometry.groups) {
    expect(start).toBe(count);
    for (let k=start;k<start+n;k+=3) {
      let sum=0;
      for (let i=k;i<k+3;i++) sum+=fine.positions[3*fine.triangles[i]]+fine.positions[3*fine.triangles[i]+2];
      expect(materialIndex).toBe(sum<12 ? 1 : 2);
    }
    count+=n;
  }
  expect(count).toBe(fine.triangles.length);
});

test("a solid ground or a photo does not allocate four placeholder floats per point",()=>{
  const material=new THREE.ShaderMaterial();
  expect(groundLayers(material)).toBeUndefined();
  const weights=Float32Array.of(.25,.25,.5,0);
  expect(groundLayers(material,weights)?.array).toBe(weights);
  expect(material.defines.WEIGHTS).toBe(1);
  const tint=Uint8Array.of(12,13,14,255);
  expect(groundLayers(material,undefined,tint)?.normalized).toBe(true);
  expect(groundLayers(material)).toBeUndefined();
  expect(material.defines.WEIGHTS).toBeUndefined();
});
