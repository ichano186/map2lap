import {groundImage,packPictures,type GroundImage,type GroundPictures} from "../ground/pictures";
import type {Part} from "../model";
import type {RoadGuide} from "../road";
import type {TrackSource} from "./files";
import type {Footprint} from "./footprint";
import {TILED} from "./horizon";
import {STRIDE,type Kn5} from "./kn5Read";
import {roadDetails} from "./roadDetails";
import {materialsOf,SceneBuild} from "./sceneBuild";
import {localPart,type SceneMesh} from "./sceneModels";

// The generator phases its 256 m square images in world coordinates with a guard ring.
const TILE=256;
type UV=GroundImage["uv"];

/** Global maps give the exact scale. For a regional image use the farthest available
 * samples along each axis, avoiding the rounding of one short triangle side. Pure. */
export function projection(v:Float32Array,global?:number):UV {
  if (global) return [global/TILE,global/TILE,0,0];
  const axis=(p:number,t:number)=>{
    let a=0,b=0;
    for (let i=STRIDE/4;i<v.length;i+=STRIDE/4) {
      if (v[i+p]<v[a+p]) a=i;
      if (v[i+p]>v[b+p]) b=i;
    }
    const scale=(v[b+t]-v[a+t])/(v[b+p]-v[a+p] || 1);
    return [scale,v[a+t]-v[a+p]*scale];
  };
  const [u,x]=axis(0,6),[w,z]=axis(2,7);
  return [u,w,x,z];
}

/** Replace covered DDS blocks with matching blocks from the nearest bank. Keeping the
 * source copy avoids a second image for the road and preserves all other texels exactly.
 * The small mip levels can span a junction with one block, so also test its centre. Pure. */
export function pictureChanges(header:DataView,[u,v,ox,oz]:UV,left:number,top:number,mask:Footprint) {
  const changes:number[]=[],none=new Uint32Array();
  if (header.byteLength<128 || header.getUint32(0,true)!==0x20534444 || u<=0 || v<=0) return none;
  const value=(at:number)=>header.getUint32(at,true);
  const width=value(16),height=value(12),kind=value(84),dx=kind===0x30315844;
  if (width!==height || width<4 || width>16384 || dx && header.byteLength<148) return none;
  // BC1 uses 8 bytes per 4 by 4, BC3 and BC7 use 16. The DX10 header carries the DXGI format.
  const format=dx ? value(128) : 0;
  const bytes=kind===0x31545844 || format===71 || format===72 ? 8 :
    kind===0x35545844 || [77,78,98,99].includes(format) ? 16 : 0;
  if (!bytes) return none;
  const areas=[...mask.pictureAreas(left,top,TILE)];
  if (!areas.length) return none;
  let base=dx ? 148 : 128;
  for (let n=0,px=width;n<Math.max(1,value(28)) && px>=4;n++,px>>=1) {
    const blocks=Math.ceil(px/4),scale=px/4;
    const wrap=(i:number)=>(i%blocks+blocks)%blocks;
    const offset=(i:number,j:number)=>base+(wrap(j)*blocks+wrap(i))*bytes;
    const first=(p:number,s:number,o:number)=>Math.ceil((p*s+o)*scale-.5);
    for (const area of areas) {
      const endX=first(area.x+area.size,u,ox),endZ=first(area.z+area.size,v,oz);
      for (let j=first(area.z,v,oz);j<endZ;j++) for (let i=first(area.x,u,ox);i<endX;i++) {
        const x=((i+.5)/scale-ox)/u,z=((j+.5)/scale-oz)/v;
        const own=mask.picture(x,z);
        if (!own) continue;
        const d=Math.hypot(x-own.x,z-own.z),step=1/(Math.min(u,v)*scale);
        // Reflect into the verge, beyond the edge dirt. Try the other side at a tile border.
        const reach=own.half+Math.max(step,.5)+Math.max(0,own.half-d);
        for (const side of [1,-1]) {
          const a=own.x+side*own.nx*reach,b=own.z+side*own.nz*reach;
          if (a<left || b<top || a>=left+TILE || b>=top+TILE || mask.wheel(a,b)) continue;
          const from=offset(Math.floor((a*u+ox)*scale),Math.floor((b*v+oz)*scale));
          if (from!==offset(i,j)) changes.push(offset(i,j),from,bytes);
          break;
        }
      }
    }
    base+=blocks*blocks*bytes;
  }
  return Uint32Array.from(changes);
}

/** Keep ground pictures, the nearby part of the horizon and surface detail on side streets.
 * Each image is read once and the main carriageway gets its own material reference. */
export async function collectPictures(source:TrackSource,kn:Kn5,meshes:SceneMesh[],pages:number[],mask:Footprint,surface:RoadGuide,signal?:AbortSignal) {
  const build=new SceneBuild(signal);
  const files=materialsOf(kn,source.files.get(source.name+".kn5")!,source,build,"survey_detail_");
  const geometry=new Map(meshes.filter(m=>m.indices.length).map(m=>[m.source.material,m.vertices]));
  const pictures=new Map<number,GroundImage>();
  const sheets:GroundPictures["sheets"]={},patches:GroundPictures["patches"]={};
  for (const material of new Set(pages)) {
    const paint=files.paint(material);
    if (!paint.texture) continue;
    const props=kn.materials[material].props,scale=props.find(p=>p.name==="m2lUVScale")?.values[0];
    pictures.set(material,{material,light:paint.light,uv:projection(geometry.get(material)!,scale)});
  }
  const strips=roadDetails(meshes,mask,surface),details:Part[]=[];
  for (const [i,m] of strips.entries()) {
    const paint=files.paint(m.source.material);
    const part=localPart(strips,[[i,0,m.indices.length/3]],paint,[0,0,0],0);
    if (part) details.push(part);
  }
  if (!pictures.size && !details.length) return;
  await files.load();
  for (const {material,uv} of pictures.values()) {
    const image=build.sheets[files.paint(material).texture!];
    sheets[groundImage(material)]=image;
    const at=TILED.exec(kn.materials[material].name);
    if (at) {
      const changes=pictureChanges(new DataView(await image.slice(0,148).arrayBuffer()),uv,Number(at[1])*TILE,-(Number(at[2])+1)*TILE,mask);
      if (changes.length) patches[material]=changes;
    }
  }
  for (const {material} of details) for (const key of [material.texture,material.normalMap]) if (key) sheets[key]=build.sheets[key];
  return packPictures({tiles:pages.map(i=>pictures.get(i) ?? null),sheets,patches,details});
}
