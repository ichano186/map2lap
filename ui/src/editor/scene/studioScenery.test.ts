import {expect, test} from "bun:test";
import * as THREE from "three";
import {shadeMap, shadowField, packScenery} from "../../studio/sceneryBatches";
import {studioScenery} from "./studioScenery";

test("ground shading stays under the trees and clears when the design is removed",()=>{
  const tree={key:"tree/fir",x:80,h:20,z:25,scale:1,yaw:0,shade:7};
  const image=new Uint8Array(100*100),terrain={x0:30,z0:-25,x1:130,z1:75};
  shadeMap([tree],image,terrain);
  expect(image[5050]).toBeGreaterThan(50);
  expect(image[5020]).toBe(0);
  shadeMap([],image,terrain);
  expect(image[5050]).toBe(0);
});

test("tree shadows stay round on a long narrow stage and use a bounded image",()=>{
  const tree={key:"tree/fir",x:20000,h:20,z:500,scale:1,yaw:0,shade:7};
  const {pixels,width,height}=shadowField([tree],{x0:0,z0:0,x1:40000,z1:1000});
  expect(width/height).toBeCloseTo(40,0);
  expect(pixels.length).toBeLessThan(1100000);
  expect(pixels.some(value=>value>0)).toBe(true);
  for (let i=0;i<pixels.length;i++) if (pixels[i]) {
    expect(Math.abs((i%width+.5)*40000/width-20000)).toBeLessThan(20);
    expect(Math.abs((Math.floor(i/width)+.5)*1000/height-500)).toBeLessThan(20);
  }
});

test("multiple foliage batches share the same cutout texture and close it with the scene",()=>{
  const scenery=studioScenery();
  let closed=0;
  const image:ImageBitmap={width:1,height:1,close:()=>closed++};
  const model={size:[3,10,3] as [number,number,number],bottom:0,sheet:"green",
    data:btoa(String.fromCharCode(0,0,0, 255,0,0, 0,255,255, 255,255,255)),
    uv:btoa(String.fromCharCode(0,0, 255,0, 0,255))};
  const bank={palm:model,fern:model};
  scenery.load(bank,{green:image});
  scenery.place(packScenery(["palm","fern"].map((key,i)=>({key,x:i*20,z:0,h:2,yaw:0,scale:1})),bank));
  const [a,b]=scenery.group.children as THREE.Mesh<THREE.BufferGeometry,THREE.MeshLambertMaterial>[];
  expect(a.material).toBe(b.material);
  expect(a.material.map?.image).toBe(image);
  expect(a.material.alphaTest).toBeGreaterThan(0);
  expect(a.geometry.getAttribute("uv").getY(2)).toBe(1);
  scenery.dispose();
  expect(closed).toBe(1);
});

test("the Studio batches models once, keeps their foundation depth and releases old instances",()=>{
  const models=studioScenery();
  const data=btoa(String.fromCharCode(0,0,0, 255,0,0, 0,255,255, 255,192,64));
  const bank={hut:{size:[10,8,6] as [number,number,number],bottom:-2,data}};
  models.load(bank);
  const item={key:"hut",x:102,h:22,z:70,scale:1,yaw:0};
  models.place(packScenery([item,{...item,x:70}],bank));
  expect(models.group.children).toHaveLength(1);
  const batch=models.group.children[0] as THREE.InstancedMesh;
  expect(batch.isInstancedMesh).toBe(true);
  expect(batch.count).toBe(2);
  const p=new THREE.Vector3().fromBufferAttribute(batch.geometry.getAttribute("position"),0);
  const m=new THREE.Matrix4();
  batch.getMatrixAt(0,m);
  expect(p.applyMatrix4(m).toArray()).toEqual([97,20,67]);
  const geometry=batch.geometry;
  let freed=false;
  batch.addEventListener("dispose",()=>freed=true);
  models.place(packScenery([],bank));
  expect(models.group.children).toHaveLength(0);
  expect(freed).toBe(true);
  models.place(packScenery([{...item,tilt:Math.PI/6,stretch:2}],bank));
  const rail=models.group.children[0] as THREE.InstancedMesh;
  expect(rail.geometry).toBe(geometry);
  rail.getMatrixAt(0,m);
  expect(new THREE.Vector3(5,0,0).applyMatrix4(m).y).toBeCloseTo(27);
  models.dispose();
  expect(models.group.children).toHaveLength(0);
});

test("the camera changes detail by cell, culls behind it and preserves all original positions",()=>{
  const scene=studioScenery(),key="tree/fir";
  const model={size:[6,14,5] as [number,number,number],bottom:0,
    data:btoa(String.fromCharCode(0,0,0, 255,0,0, 0,255,255, 0,128,64))};
  scene.load({[key]:model});
  const trees=[-80,-81,-3500,3500].map(z=>({key,x:0,h:0,z,yaw:0,scale:1}));
  const packet=packScenery(trees,{[key]:model});
  expect(packet.trees).toBe(4);
  expect(packet.batches[0].cells).toHaveLength(3);
  scene.place(packet);
  const first=scene.group.children[0] as THREE.InstancedMesh;
  const view=new THREE.PerspectiveCamera(42,1,.1,1e5);
  scene.follow(view);
  expect(first.count).toBe(2);
  const far=scene.group.children[1] as THREE.InstancedMesh;
  expect(far.geometry).not.toBe(first.geometry);
  expect(far.count).toBe(1);
  view.position.z=-3400;
  scene.follow(view);
  expect(first.count).toBe(1);
  const m=new THREE.Matrix4();
  first.getMatrixAt(0,m);
  expect(m.elements[14]).toBe(-3500);
  expect(far.count).toBe(0);
  view.position.z=0;
  scene.follow(view);
  first.getMatrixAt(0,m);
  expect(m.elements[14]).toBe(-80);
  scene.dispose();
});
