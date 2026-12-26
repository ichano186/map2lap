import * as THREE from "three";
import type {ViewBox} from "../../studio/previewGround";
import {levelBytes,OVERVIEW,type PictureLevel} from "../../studio/pictureLevels";
import {ddsTexture} from "./texture";

type Camera=THREE.PerspectiveCamera|THREE.OrthographicCamera;
type Image=Pick<THREE.Texture,"source"|"mipmaps"|"minFilter">;
interface Sheet {
  scan:THREE.Texture;name:string;source:PictureLevel;base:Image;
  pixels:number;wanted:number;maps:Set<THREE.Texture>;
}
interface Region {sheet:Sheet;material:THREE.Material;box:THREE.Box3;metres:number}

/** Reallocate GPU storage only once the next complete mip chain is available. The road
 * uses a copy with another UV channel. Keep both textures on the same pixel source. */
function replace(sheet:Sheet,image:Image) {
  for (const map of sheet.maps) {
    map.dispose();
    map.source=image.source;
    map.mipmaps=image.mipmaps;
    map.minFilter=image.minFilter;
    map.needsUpdate=true;
  }
}

/** Read the worker's bounds without scanning the terrain a second time. Pure. */
export function viewBox(box:ViewBox) {
  return new THREE.Box3(new THREE.Vector3().fromArray(box),new THREE.Vector3().fromArray(box,3));
}

/** The road can move independently of the land. Read the actual UV span of each group. Pure. */
function roadExtent(geometry:THREE.BufferGeometry,start:number,count:number) {
  const p=geometry.attributes.position.array,t=geometry.index!.array;
  const uv=geometry.attributes.uv3?.array;
  let x=Infinity,y=Infinity,z=Infinity,X=-Infinity,Y=-Infinity,Z=-Infinity;
  let u=Infinity,v=Infinity,U=-Infinity,V=-Infinity;
  for (let k=start;k<start+count;k++) {
    const i=t[k],a=p[3*i],b=p[3*i+1],c=p[3*i+2];
    x=Math.min(x,a); X=Math.max(X,a);
    y=Math.min(y,b); Y=Math.max(Y,b);
    z=Math.min(z,c); Z=Math.max(Z,c);
    if (uv) {
      u=Math.min(u,uv[2*i]); U=Math.max(U,uv[2*i]);
      v=Math.min(v,uv[2*i+1]); V=Math.max(V,uv[2*i+1]);
    }
  }
  const box=new THREE.Box3(new THREE.Vector3(x,y,z),new THREE.Vector3(X,Y,Z));
  const span=Math.max(U-u,V-v);
  const metres=span>0 ? Math.hypot(X-x,Y-y,Z-z)/span : Infinity;
  return {box,metres};
}

/** Share one source between the road and the ground. Only request the finest original
 * mip the camera can sample. A superseded frame or a closed project releases its reads. */
export function studioDetail(changed:()=>void,failed:()=>void) {
  const sheets=new Map<THREE.Texture,Sheet>(),frustum=new THREE.Frustum(),matrix=new THREE.Matrix4();
  let land:Region[]=[],street:Region[]=[],pavement:THREE.BufferGeometry|undefined;
  let generation=0,busy=false;
  function load(scans:Map<string,THREE.Texture>,levels?:Record<string,PictureLevel>) {
    if (!levels) return;
    for (const [name,source] of Object.entries(levels)) {
      const scan=scans.get(name)!;
      const base={source:scan.source,mipmaps:scan.mipmaps,minFilter:scan.minFilter};
      sheets.set(scan,{scan,name,source,base,pixels:0,wanted:OVERVIEW,maps:new Set([scan])});
    }
  }
  function regions(geometry:THREE.BufferGeometry,materials:THREE.ShaderMaterial[]|THREE.MeshPhongMaterial[],boxes?:Record<number,ViewBox>) {
    const list:Region[]=[];
    for (const {start,count,materialIndex} of geometry.groups) {
      const material=materials[materialIndex ?? 0];
      if (!material || !count) continue;
      const shader=material instanceof THREE.ShaderMaterial;
      const map=shader ? material.uniforms.soilR?.value as THREE.Texture|undefined : material.map;
      const sheet=map && sheets.get(map.userData.copy ?? map);
      if (!sheet || !map) continue;
      sheet.maps.add(map);
      if (shader) {
        const {x,y}=material.uniforms.photoUV.value;
        list.push({sheet,material,box:viewBox(boxes![start]),metres:1/Math.min(Math.abs(x),Math.abs(y))});
      } else list.push({sheet,material,...roadExtent(geometry,start,count)});
    }
    return list;
  }
  function course(geometry:THREE.BufferGeometry,materials:THREE.MeshPhongMaterial[]) {
    if (!sheets.size || pavement===geometry) return;
    for (const region of street) region.material.visible=true;
    pavement=geometry;
    street=regions(geometry,materials);
  }
  function terrain(geometry:THREE.BufferGeometry,materials:THREE.ShaderMaterial|THREE.ShaderMaterial[],boxes:Record<number,ViewBox>) {
    for (const region of street) region.material.visible=true;
    street=[];
    pavement=undefined;
    for (const sheet of sheets.values()) { sheet.maps.clear(); sheet.maps.add(sheet.scan); }
    land=Array.isArray(materials) ? regions(geometry,materials,boxes) : [];
  }
  /** While brushing, newly raised or lowered faces may enter the frame. The next
   * terrain rebuild tightens these conservative bounds again. */
  function sculpt(geometry:THREE.BufferGeometry,moved:Iterable<number>) {
    if (!land.length) return;
    const changed=new THREE.Box3(),point=new THREE.Vector3(),p=geometry.attributes.position;
    for (const i of moved) changed.expandByPoint(point.fromBufferAttribute(p,i));
    const {min,max}=changed;
    for (const {box} of land) {
      if (box.max.x<min.x || box.min.x>max.x || box.max.z<min.z || box.min.z>max.z) continue;
      box.min.y=Math.min(box.min.y,min.y);
      box.max.y=Math.max(box.max.y,max.y);
    }
  }
  async function promote(sheet:Sheet) {
    const {wanted}=sheet,bytes=await levelBytes(sheet.source,wanted);
    if (sheet.wanted!==wanted || sheets.get(sheet.scan)!==sheet) return;
    replace(sheet,ddsTexture(bytes,sheet.name));
  }
  function follow(camera:Camera,height:number) {
    if (!sheets.size) return;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const projection=camera.projectionMatrix.elements,perspective=camera instanceof THREE.PerspectiveCamera;
    const scale=height*projection[5]/2;
    // At a perspective corner the same screen distance covers fewer metres than at the centre.
    const corner=perspective ? 1+1/projection[0]**2+1/projection[5]**2 : 1;
    for (const sheet of sheets.values()) sheet.pixels=0;
    for (const regions of [land,street]) for (const {material} of regions) material.visible=false;
    for (const regions of [land,street]) for (const {sheet,material,box,metres} of regions) {
      if (!frustum.intersectsBox(box)) continue;
      material.visible=true;
      const distance=perspective ? Math.max(camera.near,box.distanceToPoint(camera.position)) : 1;
      sheet.pixels=Math.max(sheet.pixels,metres*scale*corner/distance);
    }
    const queue:Sheet[]=[];
    for (const sheet of sheets.values()) {
      const {scan,source,pixels}=sheet,current=scan.width;
      const wanted=Math.min(source.width,2**Math.ceil(Math.log2(Math.max(OVERVIEW,pixels))));
      sheet.wanted=wanted;
      if (current===wanted) continue;
      if (wanted===OVERVIEW) replace(sheet,sheet.base);
      else queue.push(sheet);
    }
    if (!queue.length || busy) return;
    // Limit uploads per draw to about two full-size 2048 px BC7 sheets.
    const active=generation,batch:Promise<void>[]=[];
    let remaining=12*1024**2;
    for (const sheet of queue.sort((a,b)=>b.pixels-a.pixels)) {
      const need=sheet.wanted**2*4/3;
      if (batch.length && need>remaining) break;
      batch.push(promote(sheet));
      remaining-=need;
    }
    busy=true;
    Promise.all(batch).then(()=>{
      if (generation!==active) return;
      busy=false;
      changed();
    },()=>{ if (generation===active) failed(); });
  }
  function clear() {
    generation++;
    busy=false;
    for (const region of [...land,...street]) region.material.visible=true;
    land=[]; street=[]; pavement=undefined;
    sheets.clear();
  }
  return {load,terrain,course,sculpt,follow,clear};
}
