import {expect,test} from "bun:test";
import * as THREE from "three";
import {DDS} from "../../studio/pictures";
import {overview} from "../../studio/pictureLevels";
import {studioMaterials,roadFinish} from "./studioMaterials";
import {photoMaterials} from "./studioPhotos";
import {studioDetail} from "./studioDetail";

async function sample() {
  let bytes=148;
  for (let n=1024;n>=4;n>>=1) bytes+=n*n;
  const raw=new Uint8Array(bytes).fill(71),head=new DataView(raw.buffer);
  raw.fill(0,0,148);
  for (const [k,v] of [[0,0x20534444],[12,1024],[16,1024],[28,9],[84,0x30315844],[128,98]]) head.setUint32(k,v,true);
  const {source,bytes:tiny}=(await overview(new Blob([raw],{type:DDS})))!;
  const paints=studioMaterials();
  paints.load({road:tiny,land:tiny});
  const base=new THREE.ShaderMaterial(),street=new THREE.MeshPhongMaterial();
  const road=new THREE.BufferGeometry().setIndex([0,1,2]);
  road.setAttribute("position",new THREE.BufferAttribute(Float32Array.of(0,0,0,0,0,8,8,0,0),3));
  road.setAttribute("uv3",new THREE.BufferAttribute(Float32Array.of(0,0,0,.125,.125,0),2));
  const ground=road.clone();
  road.addGroup(0,3,0);
  roadFinish(street,paints.scans,{texture:"road",metres:64},true);
  const shaders=photoMaterials(base,paints.scans,ground,[{material:1,texture:"land",uv:[1/64,1/64,0,0]}],Uint32Array.of(3));
  if (!Array.isArray(shaders)) throw new Error("Missing texture");
  let ready=()=>{};
  const next=()=>new Promise<void>(resolve=>{ ready=resolve; });
  const detail=studioDetail(()=>ready(),()=>{throw new Error("failed");});
  detail.load(paints.scans,{road:source,land:source});
  detail.terrain(ground,shaders,{0:[0,0,0,8,0,8]});
  detail.course(road,[street]);
  return {detail,next,street,ground,soil:shaders[1],map:paints.scans.get("land")!,original:paints.scans.get("road")!,raw};
}

test("the camera promotes each visible picture to its original DDS, including the road UV copy, then releases distant detail",async()=>{
  const {detail,next,street,soil,map,original,raw}=await sample();
  const camera=new THREE.PerspectiveCamera(60,1,.1,10000);
  camera.position.set(4,8,4);
  camera.lookAt(4,0,4);
  const done=next();
  detail.follow(camera,900);
  await done;
  expect(street.map!.channel).toBe(3);
  for (const image of [map,street.map!,original]) {
    expect(image.width).toBe(1024);
    expect((image as THREE.CompressedTexture).mipmaps[0].data).toEqual(raw.subarray(148,148+1024**2));
  }
  camera.position.x=5000;
  detail.follow(camera,900);
  expect(soil.visible).toBe(false);
  expect(street.visible).toBe(false);
  expect(map.width).toBe(128);
  expect(street.map!.width).toBe(128);
  detail.clear();
  expect(street.visible).toBe(true);
});

test("an orthographic view changes levels without old reads reviving after a project switch",async()=>{
  const {detail,next,street,map}=await sample();
  const camera=new THREE.OrthographicCamera(-64,64,64,-64,.1,30000);
  camera.position.set(4,20000,4);
  camera.lookAt(4,0,4);
  const done=next();
  detail.follow(camera,450);
  await done;
  expect(map.width).toBe(256);
  camera.zoom=12;
  camera.updateProjectionMatrix();
  detail.follow(camera,450);
  detail.clear();
  await new Promise(resolve=>setTimeout(resolve,10));
  expect(street.map!.width).not.toBe(1024);
  expect(map.width).not.toBe(1024);
});

test("a second culled group cannot hide a visible group of the same material",async()=>{
  const {detail,next,street}=await sample();
  const road=new THREE.BufferGeometry().setIndex([0,1,2,3,4,5]);
  road.setAttribute("position",new THREE.BufferAttribute(Float32Array.of(0,0,0,0,0,8,8,0,0, 400,0,0,400,0,8,408,0,0),3));
  road.setAttribute("uv3",new THREE.BufferAttribute(Float32Array.of(0,0,0,.125,.125,0, 0,0,0,.125,.125,0),2));
  road.addGroup(0,3,0);
  road.addGroup(3,3,0);
  detail.course(road,[street]);
  const camera=new THREE.PerspectiveCamera(60,1,.1,10000);
  camera.position.set(4,8,4);
  camera.lookAt(4,0,4);
  const done=next();
  detail.follow(camera,900);
  await done;
  expect(street.visible).toBe(true);
  expect(street.map!.width).toBe(1024);
});

test("a brush can lift a previously hidden part of the ground into view",async()=>{
  const {detail,next,soil,ground,map}=await sample();
  const camera=new THREE.OrthographicCamera(-3,3,3,-3,.1,100);
  camera.position.set(4,8,15);
  camera.lookAt(4,8,4);
  detail.follow(camera,450);
  expect(soil.visible).toBe(false);
  ground.attributes.position.setY(1,8);
  const done=next();
  detail.sculpt(ground,[1]);
  detail.follow(camera,450);
  expect(soil.visible).toBe(true);
  await done;
  expect(map.width).toBe(1024);
});

test("the viewer can cull and promote a ground picture from worker bounds without reading its triangles",async()=>{
  const {detail,next,soil,ground,map}=await sample();
  ground.deleteAttribute("position");
  detail.terrain(ground,[new THREE.ShaderMaterial(),soil],{0:[0,0,0,8,0,8]});
  const camera=new THREE.PerspectiveCamera(60,1,.1,10000);
  camera.position.set(4,8,4);
  camera.lookAt(4,0,4);
  const done=next();
  detail.follow(camera,900);
  await done;
  expect(map.width).toBe(1024);
  camera.position.x=5000;
  detail.follow(camera,900);
  expect(soil.visible).toBe(false);
  expect(map.width).toBe(128);
});
