import {expect,test} from "bun:test";
import * as THREE from "three";
import {packScenery,previewLayers} from "../../studio/sceneryBatches";
import type {Paint,Part} from "../../studio/model";
import {studioScenery} from "./studioScenery";

function surface(kind?:"water"|"foam"):Part {
  const material:Paint={name:"Bank",texture:"base",...kind && {flow:{kind,waves:"waves"}}};
  return {material,position:Float32Array.of(0,0,0, 1,0,0, 0,1,0),normal:Float32Array.of(0,0,1,0,0,1,0,0,1),
    uv:Float32Array.of(0,0,1,0,0,1),indices:Uint32Array.of(0,1,2)};
}

test("only visible 3D water requests another frame, including a moved or hand-placed model",()=>{
  const scenery=studioScenery();
  const river={size:[2,2,2] as [number,number,number],bottom:0,parts:[surface("water"),surface("foam")]};
  const bank={...river,parts:[surface()]}, models={river,bank};
  scenery.load(models,{base:{} as ImageBitmap,waves:{} as ImageBitmap});
  const item={key:"river",x:0,h:0,z:-25,yaw:0,scale:1,layer:"props" as const};
  const camera=new THREE.PerspectiveCamera(42,1,.1,1000);
  scenery.place(previewLayers([item],models,{x0:-10,x1:10,z0:-40,z1:40}).packet);
  expect(scenery.follow(camera,4)).toBe(true);
  scenery.group.visible=false;
  expect(scenery.follow(camera,4.5)).toBe(false);
  scenery.group.visible=true;
  scenery.hide(["props"]);
  expect(scenery.follow(camera,5)).toBe(false);
  scenery.hide([]);
  expect(scenery.follow(new THREE.OrthographicCamera(-5,5,5,-5,.1,1000),6)).toBe(false);
  scenery.place(packScenery([{...item,z:25}],models));
  expect(scenery.follow(camera,7)).toBe(false);
  scenery.place(packScenery([{...item,key:"bank"}],models));
  expect(scenery.follow(camera,8)).toBe(false);
  scenery.dispose();
});

test("the two display materials tile a transparent wave layer over the moving original scan",()=>{
  const scenery=studioScenery();
  scenery.load({},{base:{} as ImageBitmap,waves:{} as ImageBitmap});
  const view=new THREE.PerspectiveCamera(42,1,.1,1000);
  for (const kind of ["water","foam"] as const) {
    const part=surface(kind), patch=scenery.paints.finish(part.material);
    const shader={uniforms:{} as Record<string,{value:unknown}>, fragmentShader:"#include <map_fragment>"};
    patch.onBeforeCompile(shader as never,null as never);
    expect(shader.uniforms.flowWaves?.value).toBe(scenery.paints.scans.get("waves"));
    expect(shader.uniforms.flowRate?.value).toBe(kind==="water"?1:2.2);
    expect(shader.uniforms.flowStrength?.value).toBe(kind==="water" ? .7 : .9);
    expect(shader.fragmentShader).toContain("vMapUv");
    const model={size:[1,1,1] as [number,number,number],bottom:0,parts:[part]};
    scenery.load({[kind]:model});
    scenery.place(packScenery([{key:kind,x:0,h:0,z:-15,yaw:0,scale:1}],{[kind]:model}));
    expect(scenery.follow(view,12)).toBe(true);
    expect(shader.uniforms.flowTime.value).toBe(12);
  }
  scenery.dispose();
});

test("looking away inside a large lake's bounding sphere leaves the preview idle",()=>{
  const scenery=studioScenery();
  const lake={size:[400,.2,400] as [number,number,number],bottom:0,
    parts:[{...surface("water"),position:Float32Array.of(-200,0,-200, 200,0,-200, 0,0,200)}]};
  scenery.load({lake},{base:{} as ImageBitmap,waves:{} as ImageBitmap});
  scenery.place(packScenery([{key:"lake",x:0,h:0,z:0,yaw:0,scale:1}],{lake}));
  const camera=new THREE.PerspectiveCamera(42,1,.1,1000);
  camera.position.set(0,10,0);
  camera.lookAt(0,0,-2);
  expect(scenery.follow(camera,1)).toBe(true);
  camera.lookAt(0,20,-2);
  expect(scenery.follow(camera,2)).toBe(false);
  scenery.dispose();
});
