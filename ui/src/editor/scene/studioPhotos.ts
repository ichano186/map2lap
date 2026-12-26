import * as THREE from "three";
import type {Photo} from "../../studio/ground/pictures";

function range(geometry:THREE.BufferGeometry,start:number,count:number,index:number) {
  if (!count) return;
  const last=geometry.groups.at(-1);
  if (last && last.materialIndex===index && last.start+last.count===start) last.count+=count;
  else geometry.addGroup(start,count,index);
}

/** Photos supply a base colour to the usual Studio shader. Keep its lighting, paint,
 * contours, shadows and reveal uniforms shared throughout a stroke. */
export function photoMaterials(base:THREE.ShaderMaterial,scans:Map<string,THREE.Texture>,geometry:THREE.BufferGeometry,
  tiles?:(Photo|null)[],ends?:Uint32Array) {
  if (!tiles || !ends) return base;
  const materials=[base];
  let start=0;
  for (const [j,end] of ends.entries()) {
    if (end===start) continue;
    const sheet=tiles[j],map=sheet && scans.get(sheet.texture);
    if (sheet && map) {
      map.colorSpace=THREE.SRGBColorSpace;
      const uniforms={...base.uniforms,tileCount:{value:-1},wallMetres:{value:0},soilR:{value:map},photoUV:{value:new THREE.Vector4(...sheet.uv)}};
      const material=new THREE.ShaderMaterial({vertexShader:base.vertexShader,fragmentShader:base.fragmentShader,uniforms});
      range(geometry,start,end-start,materials.push(material)-1);
    } else range(geometry,start,end-start,0);
    start=end;
  }
  range(geometry,start,geometry.index!.count-start,0);
  return materials;
}

/** New triangles are appended while the brush is down. Inherit the material of each
 * parent, including parents that were themselves just cut. No scan of the whole terrain. */
export function refinedGroups(before:THREE.BufferGeometry,after:THREE.BufferGeometry,sources:number[]) {
  if (!before.groups.length) return;
  for (const g of before.groups) after.addGroup(g.start,g.count,g.materialIndex);
  const start=before.index!.count;
  for (let i=0;i<sources.length;i++) {
    const at=sources[i]*3;
    let lo=0,hi=after.groups.length;
    while (lo+1<hi) {
      const mid=(lo+hi)>>1;
      if (after.groups[mid].start<=at) lo=mid;
      else hi=mid;
    }
    range(after,start+3*i,3,after.groups[lo].materialIndex ?? 0);
  }
}

/** Four-photo blends and single-photo planets carry layers. Plain ground and photographs
 * do not need a zero-filled vec4 per vertex on both the CPU and the GPU. */
export function groundLayers(material:THREE.ShaderMaterial,weights?:Float32Array,tint?:Uint8Array) {
  const values=weights ?? tint;
  if (!!values!==!!material.defines.WEIGHTS) {
    if (values) material.defines.WEIGHTS=1;
    else delete material.defines.WEIGHTS;
    material.needsUpdate=true;
  }
  return values && new THREE.BufferAttribute(values,4,!!tint);
}
