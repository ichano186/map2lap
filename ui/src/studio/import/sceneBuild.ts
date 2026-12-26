import {uniqueModels} from "../objects/shapeBank";
import {glowFile,isLampGlass} from "../../editor/scene/glow";
import {DDS} from "../pictures";
import type {Kit,Paint} from "../model";
import {POSE_SIZE,type SceneModel} from "../objects/sceneryResource";
import type {TrackFile,TrackSource} from "./files";
import type {Kn5,Kn5Material} from "./kn5Read";

/** A scene is built in worker memory just once. The initial typed arrays hold a small neighbourhood,
 * then grow geometrically so a forest never needs a temporary object or an array per tree. */
export class SceneBuild {
  readonly models:SceneModel[]=[];
  readonly sheets:Kit["sheets"]={};
  private keys=new Uint32Array(1024);
  private poses=new Float32Array(1024*POSE_SIZE);
  private count=0;
  constructor(readonly signal?:AbortSignal) {}

  readonly model=uniqueModels(this.models);
  place(key:number,x:number,h:number,z:number,yaw=0,scale=1,tilt=0,lean=0,width=1) {
    if (this.count===this.keys.length) {
      const keys=new Uint32Array(this.count*2), poses=new Float32Array(keys.length*POSE_SIZE);
      keys.set(this.keys); poses.set(this.poses);
      this.keys=keys; this.poses=poses;
    }
    const k=POSE_SIZE*this.count, p=this.poses;
    this.keys[this.count++]=key;
    p[k]=x; p[k+1]=h; p[k+2]=z; p[k+3]=yaw; p[k+4]=scale; p[k+5]=tilt; p[k+6]=lean; p[k+7]=width;
  }
  finish() {
    this.signal?.throwIfAborted();
    return {models:this.models,sheets:this.sheets,keys:this.keys.subarray(0,this.count),poses:this.poses.subarray(0,POSE_SIZE*this.count)};
  }
}

interface Picture {at:number;size:number;key:string}
const media=(bytes:Uint8Array)=>bytes[0]===68 && bytes[1]===68 && bytes[2]===83 ? DDS : "image/png";

/** Read adjacent textures together. Long gaps (usually the terrain atlases) and packs above
 * eight MiB start a new read, bounding temporary memory on city tracks. */
async function pictures(file:TrackFile,list:Picture[],scene:SceneBuild) {
  list.sort((a,b)=>a.at-b.at);
  for (let i=0;i<list.length;) {
    const start=i, {at,size}=list[i++];
    let end=at+size;
    while (i<list.length && list[i].at-end<65536 && list[i].at+list[i].size-at<=8*1024**2) {
      end=list[i].at+list[i].size;
      i++;
    }
    scene.signal?.throwIfAborted();
    const data=await file.slice(at,end).arrayBuffer();
    if (data.byteLength!==end-at) throw new Error("An object texture is incomplete.");
    for (let k=start;k<i;k++) {
      const {key,at:offset,size}=list[k], bytes=new Uint8Array(data,offset-at,size);
      scene.sheets[key]=new Blob([bytes],{type:media(bytes)});
    }
  }
}

/** Translate the KN5 surface parameters once. The same Studio paint then lights the model
 * in every pose, including when a user copies or moves it. */
function finishOf({name,props,maps,alphaTest,blend,shader}:Kn5Material,sheet:(name:string)=>string|undefined):Paint {
  const prop=(key:string)=>props.find(p=>p.name===key)?.values;
  const number=(key:string,fallback:number)=>prop(key)?.[0] ?? fallback;
  const image=(slot:string)=>maps.find(m=>m.name===slot)?.texture;
  const linked=(slot:string)=>{ const file=image(slot); return file ? sheet(file) : undefined; };
  const tinted=shader==="ksPerPixelMultiMap" && image("txDetail");
  const tint=tinted ? (prop("m2lFacadeTint") ?? prop("studioFacadeTint"))?.slice(3,6) : undefined;
  const light=[number("ksAmbient",.5),number("ksDiffuse",.5),number("ksSpecular",0),number("ksSpecularEXP",1)] as const;
  const brightness=Math.min(1,light[0]+light[1]);
  const colour=[...(tint ?? [1,1,1]).map(value=>value*brightness),1];
  const texture=linked(tint ? "txDetail" : "txDiffuse");
  const normalMap=(tint || shader==="ksPerPixelNM") && !number("nmObjectSpace",0) ? linked("txNormal") : undefined;
  const paint:Paint={name,texture,normalMap,colour,light,cutout:alphaTest,alphaRef:alphaTest ? number("ksAlphaRef",.5) : 0,transparent:blend>0};
  if (tint && normalMap) {
    const chip=linked("txDiffuse"),matte=linked("txMaps");
    if (chip && matte) paint.facade={chip,matte,tint};
  }
  const own=prop("ksEmissive")?.slice(3,6), file=glowFile(name);
  if (own?.some(Boolean)) { paint.emissive=own; paint.night={kind:"emissive"}; }
  else if (file) {
    const mask=sheet(file);
    if (mask) paint.night={kind:"windows",mask};
  } else if (isLampGlass(name)) paint.night={kind:"lamp"};
  return paint;
}

/** One copy of each used picture, even on a track with thousands of identical doors. */
export function materialsOf(kn:Kn5,file:TrackFile,source:TrackSource,scene:SceneBuild,prefix:string) {
  const paints=new Map<number,Paint>(), keys=new Map<string,string>(), reads=new Map<TrackFile,Picture[]>();
  const embedded=new Map(kn.textures.map(t=>[t.name,t]));
  function sheet(name:string) {
    if (keys.has(name)) return keys.get(name);
    const info=embedded.get(name), data=info ? file : source.files.get("extension/"+name);
    if (!data) return;
    const key=prefix+keys.size;
    keys.set(name,key);
    if (!reads.has(data)) reads.set(data,[]);
    reads.get(data)!.push({at:info?.at ?? 0,size:info?.size ?? data.size,key});
    return key;
  }
  return {
    paint(index:number) {
      if (!paints.has(index)) {
        const paint=finishOf(kn.materials[index],sheet), kind=paint.name;
        // The script's presence identifies an animated surface. Only its pictures enter the project.
        if (paint.texture && (kind==="water" || kind==="foam") && source.files.has("extension/"+kind+"_anim.lua")) {
          const waves=sheet("water_waves.png");
          if (waves) paint.flow={kind,waves};
        }
        paints.set(index,paint);
      }
      return paints.get(index)!;
    },
    async load() {
      for (const [file,list] of reads) await pictures(file,list,scene);
    }
  };
}
