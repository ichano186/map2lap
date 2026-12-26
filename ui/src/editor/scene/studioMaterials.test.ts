import {expect,test} from "bun:test";
import * as THREE from "three";
import {studioMaterials} from "./studioMaterials";
import {previewSheet,previewKeys} from "../../studio/pictures";
import type {Paint} from "../../studio/model";

function dds() {
  // One BC7 block each at 4x4 and 2x2.
  const bytes=new ArrayBuffer(148+32), header=new Uint32Array(bytes,0,37);
  header[0]=0x20534444; header[1]=124; header[2]=0xa1007; header[3]=4; header[4]=4; header[7]=2;
  header[19]=32; header[20]=4; header[21]=0x30315844; header[32]=98; header[33]=3; header[35]=1;
  return new Blob([bytes],{type:"image/vnd-ms.dds"});
}

test("a day wall and its independent night mask keep their compressed pixels and switch with Night",async()=>{
  const materials=studioMaterials(),paint:Paint={name:"Wall",texture:"wall",normalMap:"relief",cutout:true,alphaRef:.31,
    night:{kind:"windows",mask:"glass"}};
  const sheets=await Promise.all(previewKeys(paint).map(async key=>[key,await previewSheet(dds())] as const));
  expect(sheets.map(pair=>pair[0])).toEqual(["wall","relief","glass"]);
  materials.load(Object.fromEntries(sheets));
  const wall=materials.finish(paint);
  expect(wall.alphaTest).toBe(.31);
  expect(wall.map).toBeInstanceOf(THREE.CompressedTexture);
  expect(wall.map?.mipmaps).toHaveLength(2);
  expect(wall.emissiveMap).toBe(materials.scans.get("glass")!);
  expect(wall.map?.colorSpace).toBe(THREE.SRGBColorSpace);
  expect(wall.emissiveMap?.colorSpace).toBe(THREE.NoColorSpace);
  expect(wall.normalMap?.colorSpace).toBe(THREE.NoColorSpace);
  expect(wall.emissiveIntensity).toBe(0);
  materials.night(true);
  expect(wall.emissiveIntensity).toBe(1);
  expect(wall.emissive.getHexString()).toBe("d9a566");
  const lamp=materials.finish({name:"Lens",night:{kind:"lamp"}});
  expect(lamp.emissiveIntensity).toBe(1);
  expect(lamp.emissive.getHexString()).toBe("fff0c0");
  const glow=materials.finish({name:"Sign",emissive:[.3,.4,.8],night:{kind:"emissive"}});
  expect(glow.emissive.toArray()).toEqual([.3,.4,.8]);
  const always=materials.finish({name:"Glow",emissive:[.1,.2,.3]});
  materials.night(false);
  for (const material of [wall,lamp,glow]) expect(material.emissiveIntensity).toBe(0);
  expect(always.emissiveIntensity).toBe(1);
  materials.reset();
  expect(materials.scans.size).toBe(0);
});

test("a missing or unassigned window mask cannot light a whole building",()=>{
  const materials=studioMaterials();
  materials.night(true);
  for (const mask of ["missing",undefined]) {
    const wall=materials.finish({name:"Wall",night:{kind:"windows",mask}});
    expect(wall.emissive.getHex()).toBe(0);
  }
  materials.reset();
});

test("separately modelled glass receives a warm tint without lighting the adjoining frame",()=>{
  const materials=studioMaterials();
  const pane=materials.finish({name:"Pane",night:{kind:"pane"}});
  const trim=materials.finish({name:"Frame"});
  expect(pane.emissiveIntensity).toBe(0);
  materials.night(true);
  expect(pane.emissiveIntensity).toBe(1);
  expect(pane.emissive.getHexString()).toBe("d9a566");
  expect(trim.emissive.getHex()).toBe(0);
  materials.reset();
});
