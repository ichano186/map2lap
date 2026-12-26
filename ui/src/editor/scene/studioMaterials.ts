import {flowingWater} from "./studioWater";
import * as THREE from "three";
import {ddsTexture} from "./texture";
import {LAMP_COLOUR,WINDOW_COLOUR} from "./glow";
import type {Scans} from "../../studio/pictures";
import {board} from "../../studio/designSigns";
import {PAINT_REPEAT} from "../../studio/pavement";
import type {RoadTile} from "../../studio/terrainSkin";
import type {Paint,Part} from "../../studio/model";
import {surf,windowPass} from "./studioLighting";

/** A scan that lies in metres or on the lanes is a copy, since the ground may show the same one at another size. Copies share their pixels. now: what the material has. */
function own(now:THREE.Texture|null,scan:THREE.Texture|undefined,tile?:RoadTile,picture=false) {
  const mine=now?.userData.copy as THREE.Texture|undefined;
  const {across,span}=tile ?? {};
  const channel=picture ? 3 : across ? 1 : span ? 2 : 0;
  const lay=(copy:THREE.Texture)=>{
    copy.channel=channel;
    if (picture) {
      // The pavement's own UVs leave the elevation display and the ground image untouched.
      copy.repeat.set(1,1);
      copy.offset.set(0,0);
      return copy;
    }
    copy.repeat.set(1/(across ?? span![1]),1/tile!.metres);
    copy.offset.set(across ? .5 : span![0]/span![1],0);
    return copy;
  };
  if (scan && channel && mine===scan && now!.channel===channel) return lay(now!);
  if (mine) now!.dispose();
  if (!scan || !channel) return scan ?? null;
  const copy=lay(scan.clone());
  copy.userData={copy:scan};
  copy.needsUpdate=true;
  return copy;
}

/** Keep the song scan, relief and lighting together when a world changes. */
export function roadFinish(surface:THREE.MeshPhongMaterial,scans:Map<string,THREE.Texture>,tile?:RoadTile,picture=false) {
  const map=own(surface.map,tile && scans.get(tile.texture),tile,picture);
  const normal=own(surface.normalMap,tile?.normal ? scans.get(tile.normal) : undefined,tile,picture);
  const glow=tile?.emissive ? map : null;
  if (!!normal!==!!surface.normalMap || !!map!==!!surface.map || map?.channel!==surface.map?.channel || !!glow!==!!surface.emissiveMap)
    surface.needsUpdate=true;
  surface.map=map;
  surface.normalMap=normal;
  surface.normalScale.set(1,-1); // The source is NormalDX. Three's tangent space expects +Y.
  surface.emissiveMap=glow;
  surface.emissive.setScalar(glow ? .4 : 0);
  surface.specular.setScalar(tile?.wet ? .22 : .035);
  // The scans are nearly grey, so a factor gives the same as the export's new picture (dyed in export/textures.ts).
  surface.color.setRGB(...([0,1,2].map(i=>tile?.dye && tile.mean ? (tile.dye.colour[i]/tile.mean[i])**2.2 : 1) as [number,number,number]));
  if (map && tile) {
    map.colorSpace=THREE.SRGBColorSpace;
    if (!picture && !tile.across && !tile.span) {
      map.repeat.set(1,PAINT_REPEAT/tile.metres);
      normal?.repeat.copy(map.repeat);
    }
  }
}

export function partGeometry({position,normal,uv,indices,tint}:Part) {
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.BufferAttribute(position,3));
  geometry.setAttribute("uv",new THREE.BufferAttribute(uv,2));
  geometry.setAttribute("normal",new THREE.BufferAttribute(normal,3));
  if (tint) geometry.setAttribute("coastColour",new THREE.BufferAttribute(tint,4,true));
  geometry.setIndex(new THREE.BufferAttribute(indices,1));
  return geometry;
}

/** Leaves and bark share one picture. Far away a leaf is smaller than a pixel: smoothed edges then read the picture beside it, and its small
 * mip levels mix leaves with bark, so a green tree turned grey-brown. Read inside the leaf, and never more than eight texels wide. */
function leafPass(material:THREE.Material) {
  material.customProgramCacheKey=()=>"leaves";
  material.onBeforeCompile=shader=>{
    const inside=(chunk:string)=>chunk.replace("varying vec2 vMapUv","centroid varying vec2 vMapUv");
    shader.vertexShader=shader.vertexShader.replace("#include <uv_pars_vertex>",inside(THREE.ShaderChunk.uv_pars_vertex));
    shader.fragmentShader=shader.fragmentShader.replace("#include <uv_pars_fragment>",inside(THREE.ShaderChunk.uv_pars_fragment))
      .replace("#include <map_fragment>",`#ifdef USE_MAP
        vec2 acrossX=dFdx(vMapUv),acrossY=dFdy(vMapUv),texels=vec2(textureSize(map,0));
        float wide=max(1.,max(length(acrossX*texels),length(acrossY*texels))/8.);
        diffuseColor*=textureGrad(map,vMapUv,acrossX/wide,acrossY/wide);
      #endif`);
  };
}

/** One full-size atlas per source, shared by every material, instance and fitted section. */
export function studioMaterials() {
  const flowTime={value:0};
  const scans=new Map<string,THREE.Texture>();
  const materials=new Map<string,THREE.MeshLambertMaterial|THREE.MeshPhongMaterial>();
  const labels=new Map<string,THREE.CanvasTexture<OffscreenCanvas>>();
  const lights=new Set<THREE.MeshLambertMaterial|THREE.MeshPhongMaterial>();
  let title="",dark=false;
  function label(key:string) {
    if (!labels.has(key)) {
      const texture=new THREE.CanvasTexture(board(key,title).canvas);
      texture.colorSpace=THREE.SRGBColorSpace;
      texture.flipY=false;
      labels.set(key,texture);
    }
    return labels.get(key)!;
  }
  function rename(name:string) {
    if (name===title) return;
    title=name;
    for (const [key,map] of labels) {
      map.image=board(key,title).canvas;
      map.needsUpdate=true;
    }
  }
  function load(images:Scans,sky?:string) {
    for (const [key,bitmap] of Object.entries(images)) {
      const map=bitmap instanceof ArrayBuffer ? ddsTexture(bitmap,key) : new THREE.Texture(bitmap);
      if (key===sky) {
        map.mapping=THREE.EquirectangularReflectionMapping;
        map.colorSpace=THREE.SRGBColorSpace;
      } else {
        map.wrapS=map.wrapT=THREE.RepeatWrapping;
        map.anisotropy=4;
      }
      map.flipY=false;
      map.needsUpdate=true;
      scans.set(key,map);
    }
  }
  /** dress: changes a copy of the finish that only the parts with the same key share. */
  function finish(p:Paint,key="",dress?:(material:THREE.Material)=>void) {
    const id=key+JSON.stringify(p);
    let material=materials.get(id);
    if (!material) {
      const map=p.texture?.startsWith("title_") ? label(p.texture) : p.texture ? scans.get(p.texture) : null;
      if (map) map.colorSpace=THREE.SRGBColorSpace;
      const colour=p.colour ?? [1,1,1];
      // The mip levels of a cutout atlas average thin leaves with transparent air.
      const options={side:THREE.DoubleSide,map:map ?? null,
        color:new THREE.Color().fromArray(colour),alphaTest:p.alphaRef ?? (p.cutout ? .23 : 0),
        opacity:colour[3] ?? 1,transparent:!!p.transparent,depthWrite:!p.transparent,
        // A fringe lies close above the ground, and from afar the depth cannot tell them apart.
        polygonOffset:!!p.fringe,polygonOffsetFactor:-2,polygonOffsetUnits:-4} as const;
      if (p.wet) {
        material=new THREE.MeshPhongMaterial({...options,specular:0x62697c,shininess:64});
        if (p.name==="morocco_water") surf(material,!!p.openSea);
        if (p.sea) surf(material,false,true);
      } else {
        material=new THREE.MeshLambertMaterial(options);
        if (p.foliage || p.cutout && p.alphaRef===undefined) leafPass(material);
        if (p.windows) {
          windowPass(material,p.windows.grid,p.windows.share);
          material.visible=dark;
        }
      }
      if (p.flow && map) {
        const waves=scans.get(p.flow.waves);
        if (waves) flowingWater(material,p.flow.kind,waves,flowTime);
      }
      if (p.normalMap) {
        material.normalMap=scans.get(p.normalMap) ?? null;
        material.normalScale.set(1,-1);
      }
      material.name=p.name;
      if (p.texture==="lens") material.color.setHex(0x460808);
      if (p.emissive) {
        material.emissive.fromArray(p.emissive);
        material.emissiveMap=map ?? null;
      }
      if (p.night) {
        const {mask,kind}=p.night;
        if (kind==="lamp") material.emissive.set(LAMP_COLOUR);
        if (kind==="pane") {
          material.emissive.set(WINDOW_COLOUR);
          material.emissiveMap=map ?? null;
        }
        if (kind==="windows" && mask && scans.has(mask)) {
          material.emissive.set(WINDOW_COLOUR);
          material.emissiveMap=scans.get(mask)!;
        }
        material.emissiveIntensity=Number(dark);
        lights.add(material);
      }
      dress?.(material);
      materials.set(id,material);
    }
    return material;
  }
  function reset() {
    for (const material of materials.values()) material.dispose();
    materials.clear();
    lights.clear();
    for (const map of labels.values()) map.dispose();
    labels.clear();
    for (const map of scans.values()) {
      (map.image as ImageBitmap).close?.();
      map.dispose();
    }
    scans.clear();
  }
  function night(value:boolean) {
    dark=value;
    for (const material of lights) material.emissiveIntensity=Number(dark);
    for (const material of materials.values()) if (material.name==="Night windows") material.visible=dark;
  }
  return {scans,load,rename,finish,reset,night,flowTime};
}
