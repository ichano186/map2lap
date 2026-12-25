import {CONFIG,SCRIPT} from "../export/assetto";
import type {Dress} from "../export/dress";
import {kn5Pieces} from "../export/kn5Pack";
import {convertKn5} from "./convert";
import {readText,type TrackFile} from "./files";
import {readKn5} from "./kn5Read";
import {LIST,TREES} from "../export/trees";

const LIBRARY="extension/map2lap_studio.kn5", INDEX="extension/map2lap_studio.json", REGION=/^extension\/map2lap_studio_(\d+)\.json$/;
const MODEL=/^nocol_studio_(\d+)_/;
/** The rooms behind the windows are numbered per house. Each library of a track gets a range of its own. */
const HOUSES=1<<16;
type File=[path:string,data:string|Uint8Array<ArrayBuffer>];
type Cell=[model:number,x:number,h:number,z:number,range:number,places:number[][],fx?:{room?:number[]}];

const bytesOf=(data:File[1])=>new Blob([data]);
async function piece(data:Uint8Array<ArrayBuffer>|TrackFile) { return data instanceof Uint8Array ? data : new Uint8Array(await data.arrayBuffer()); }

/** A track that was drawn in Studio has such a library already. Its models and places stay, and the new ones come behind them. */
async function behind(files:ReadonlyMap<string,TrackFile>,models:File[]):Promise<File[]> {
  const made=new Map(models), had=files.get(LIBRARY)!, library=bytesOf(made.get(LIBRARY)!) as TrackFile;
  const [one,two]=await Promise.all([had,library].map(async file=>convertKn5(await readKn5(file),file)));
  const first=Math.max(-1,...one.meshes.map(m=>Number(MODEL.exec(m.name)?.[1] ?? -1)))+1, index=JSON.parse(await readText(files.get(INDEX))) as unknown[];
  const names=new Map(two.textures.map(t=>[t.name,`d${first}_${t.name}`]));
  const joined=[...kn5Pieces({...one,textures:[...one.textures,...two.textures.map(t=>({...t,name:names.get(t.name)!}))],
    materials:[...one.materials,...two.materials.map(m=>({...m,name:`d${first}_${m.name}`,maps:m.maps.map(map=>({...map,texture:names.get(map.texture)!}))}))],
    meshes:[...one.meshes,...two.meshes.map(m=>({...m,material:m.material+one.materials.length,name:m.name.replace(MODEL,(_,id:string)=>`nocol_studio_${Number(id)+first}_`)}))]})];
  const parts=await Promise.all(joined.map(piece)), whole=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));
  parts.reduce((at,p)=>{ whole.set(p,at); return at+p.length; },0);
  return models.map(([path,data]):File=>{
    if (path===LIBRARY) return [path,whole];
    if (path===INDEX) return [path,JSON.stringify([...index,...JSON.parse(data as string) as unknown[]])];
    const cells=(JSON.parse(data as string) as Cell[]).map(([id,x,h,z,range,places,fx])=>
      [id+first,x,h,z,range,places,...fx ? [fx.room ? {...fx,room:[fx.room[0],fx.room[1]+first*HOUSES,...fx.room.slice(2)]} : fx] : []]);
    return [`extension/map2lap_studio_${Number(REGION.exec(path)![1])+index.length}.json`,JSON.stringify(cells)];
  });
}

/** The files that a design adds to an opened track, and those of the track that it adds to. signals: whether the track has start lights.
 * moved: gives the trees of the track their new places. */
export async function joinDesign(files:ReadonlyMap<string,TrackFile>,{models,script,config,lights,trees,plants}:Dress,signals:boolean,moved=(text:string)=>text):Promise<File[]> {
  const out:File[]=lights && !signals ? [["data/startinglights.ini",lights]] : [];
  let more="";
  if (trees) {
    // A model that the track has already can hold the light that CSP baked into it.
    out.push(...plants.filter(([path])=>!files.has(path)));
    const had=files.has(LIST) ? moved(await readText(files.get(LIST))) : "";
    out.push([LIST,had+(had && !had.endsWith("\n") ? "\n" : "")+trees]);
    if (!files.has(LIST)) more=TREES;
  }
  if (models.length && files.has(INDEX) && files.has(LIBRARY)) out.push(...await behind(files,models));
  else if (models.length) {
    out.push(...models,[SCRIPT,script]);
    more=config+more;
  }
  if (!more) return out;
  // The weather, lamps and seasons of the track stay as they are.
  const own=await readText(files.get(CONFIG));
  return [...out,[CONFIG,own ? own+"\n"+more : more]];
}
