import type {Part} from "../model";
import {refOf} from "../objects/objects";
import {convertKn5} from "./convert";
import {readText,type TrackSource} from "./files";
import {readKn5} from "./kn5Read";
import {materialsOf,type SceneBuild} from "./sceneBuild";
import {localPart} from "./sceneModels";

const bad=()=>new Error("A placed model in this track is missing or damaged.");
const hash=/^[0-9a-f]{64}$/;
interface Asset {id:string; name:string;native_car?:boolean; builtin?:{name:string}; library?:string; anchor:number[]; metres_per_unit:number;category:string}
interface Bank {base:string;script:string;match:RegExp;name:string}
const cars:Bank={base:"map2lap_cars",script:"map2lap_parked_cars",match:/^nocol_m2lcar_(\d+)_/,name:"Car"};
const models:Bank={base:"map2lap_scenery",script:"map2lap_scenery",match:/^nocol_m2lscenery_(\d+)_/,name:"Model"};

/** Read only the declarative rows of the local placement table. The Lua is never run. */
export function placementRows(text:string) {
  const match=/^local placements = \[\[\r?\n([\s\S]*?)\r?\n\]\]/.exec(text);
  if (!match) throw bad();
  return match[1].split("\n").filter(line=>line.trim()).map(line=>{
    const row=line.trim().split(/\s+/).map(Number);
    if (!Number.isSafeInteger(row[0]) || row[0]<0 || row.length<13 || !row.every(Number.isFinite)) throw bad();
    return row;
  });
}

/** Read the shared visible models that lack an ordinary library entry, including colour variants. */
export async function readBank(scene:SceneBuild,source:TrackSource,path:string,match:RegExp,needed:Set<number>,prefix:string) {
  const file=source.files.get(path);
  if (!file) throw bad();
  const kn=await readKn5(file,match), paints=materialsOf(kn,file,source,scene,prefix);
  const meshes=convertKn5(kn,file).meshes.map(({vertices,indices,renderable},i)=>({source:kn.meshes[i],vertices,indices,shown:renderable}));
  const parts=new Map<number,Part[]>();
  meshes.forEach(({source,indices,shown},i)=>{
    const [,id,role]=match.exec(source.name)!;
    if (!shown || !needed.has(+id)) return;
    const paint=paints.paint(source.material);
    const part=localPart(meshes,[[i,0,indices.length/3]],role ? {...paint,name:role} : paint,[0,0,0],0);
    if (!part) return;
    if (!parts.has(+id)) parts.set(+id,[]);
    parts.get(+id)!.push(part);
  });
  for (const id of needed) if (!parts.has(id)) throw bad();
  await paints.load();
  return parts;
}

/** The bank's asset numbers address immutable snapshots. A built-in is always identified by
 * its stable library name, a user model by its library ID, never by its snapshot file name. */
async function descriptions(scene:SceneBuild,{files}:TrackSource,base:string,used:number[]) {
  const text=await readText(files.get(base+"models.json"));
  const ids=text ? JSON.parse(text).inputs?.[2] : undefined;
  const assets=new Map<number,Asset>();
  // Each snapshot is one small, independent read from the local server.
  for (let k=0;k<used.length;k+=6) {
    scene.signal?.throwIfAborted();
    await Promise.all(used.slice(k,k+6).map(async i=>{
      const id=ids?.[i];
      if (!id || !hash.test(id)) return;
      const data=await readText(files.get("data/map2lap_models/assets/"+id+"/asset.json"));
      if (!data) return;
      const meta=JSON.parse(data) as Asset;
      if (meta.id!==id || !meta.anchor || meta.anchor.length!==3 || !meta.anchor.every(Number.isFinite)
        || !Number.isFinite(meta.metres_per_unit) || meta.metres_per_unit<=0) throw bad();
      // builtinobjects.vehicle stores the body colour at the end of the card title.
      // All colours share one body, so the body key alone would repaint the fleet.
      const paint=meta.native_car && / - ([A-Za-z]+)$/.exec(meta.name);
      if (meta.builtin && paint) meta.builtin.name+="."+paint[1];
      if (meta.builtin?.name ? /^[\w][\w.-]*$/.test(meta.builtin.name) : meta.library && hash.test(meta.library))
        assets.set(i,meta);
    }));
  }
  return assets;
}

/** Reverse view_matrices in app/trackmodels.py. Its matrix acts on the unscaled file coordinates.
 * Studio keeps metres around the library's anchor, so put the anchor back into the translation. */
export function placeInstance(scene:SceneBuild,key:number,row:number[],asset?:Asset) {
  const [,a,b,c,d,e,f,g,h,i,x,y,z]=row,[u,v,w]=asset?.anchor ?? [0,0,0];
  const size=Math.hypot(g,h,i), horizontal=Math.hypot(g,i);
  if (!(size>0)) throw bad();
  const scale=size/(asset?.metres_per_unit ?? 1);
  // When the forward axis points straight up or down the roll is included in the turn.
  const yaw=horizontal ? Math.atan2(g,i) : Math.atan2(-c,a), tilt=Math.atan2(-h,horizontal), lean=horizontal ? Math.atan2(b,e) : 0;
  scene.place(key,x+a*u+d*v+g*w,y+b*u+e*v+h*w,z+c*u+f*v+i*w,yaw,scale,tilt,lean);
}

async function instances(scene:SceneBuild,source:TrackSource,bank:Bank) {
  const text=await readText(source.files.get("extension/"+bank.script+".lua"));
  if (!text) return;
  const rows=placementRows(text), base="extension/"+bank.base+"/";
  const frozen=bank===cars ? /'map2lap_cars\/(winter1-[a-f0-9]{64}\.kn5)'/.exec(text)?.[1] : undefined;
  const covered=(row:number[])=>!!frozen && row[13]===1;
  const bare=new Set<number>(), snow=new Set<number>();
  for (const row of rows) (covered(row) ? snow : bare).add(row[0]);
  const assets=await descriptions(scene,source,base,[...bare]);
  for (const index of assets.keys()) bare.delete(index);
  const shared=bare.size ? await readBank(scene,source,base+"models.kn5",bank.match,bare,bank.name+"-") : undefined;
  const snowy=snow.size ? await readBank(scene,source,base+frozen,bank.match,snow,"snow-") : undefined;
  const keys=new Map<string,number>();
  for (const row of rows) {
    const index=row[0], winter=covered(row),asset=winter ? undefined : assets.get(index),variant=(winter ? "snow " : "")+bank.name+" "+index;
    let key=keys.get(variant);
    if (key===undefined) {
      key=asset ? scene.model({name:asset.name,layer:asset.category==="building" ? "buildings" : "props",
        variant:asset.builtin?.name ?? asset.library,library:refOf({id:asset.library!,builtin:asset.builtin})}) :
        scene.model({name:variant,variant,layer:"props",solid:bank===cars,vehicle:bank===cars,parts:(winter ? snowy : shared)!.get(index)!});
      keys.set(variant,key);
    }
    placeInstance(scene,key,row,asset);
  }
}

/** Parked cars and other static models share one bank per type. */
export async function buildPlacements(scene:SceneBuild,source:TrackSource) {
  await instances(scene,source,cars);
  await instances(scene,source,models);
}
