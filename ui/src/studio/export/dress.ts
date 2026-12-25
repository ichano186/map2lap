import {board} from "../designSigns";
import type {Shell} from "../designShells";
import type {Part} from "../model";
import {CONFIG,designWalls,placeModels,SCRIPT,type AcFiles} from "./assetto";
import {compressed,leavesOf} from "./dds";
import {textureKey,shader} from "./kn5";
import {dressScene,type Dressing,type Kit,type Textures} from "./scene";
import {finishes} from "./textures";
import {planted} from "./trees";

/** What a design adds to the files of an opened track. shells: what is fitted to the road, and its pit lane. walls: the invisible ones that hold
 * a car. pictures: of these two. models: the library of everything that is placed, and the lists of its places. script, config: what
 * Custom Shaders Patch needs to place them. trees, plants: the lines and the models of the plants that TreeFX draws. lights: the start lights that its gate brings, for AC. count: placed objects. */
export interface Dress {shells:Shell[]; walls:Part[]; pictures:Textures; models:[path:string,data:string|Uint8Array<ArrayBuffer>][];
  script:string; config:string; trees:string; plants:[path:string,data:Uint8Array<ArrayBuffer>][]; lights:string; count:number; warning?:string}

const LIGHTS="data/startinglights.ini";

export async function dressed(dressing:Dressing,title:string,kit:Kit & AcFiles,memoryGb:number):Promise<Dress> {
  const scene=dressScene(dressing,kit,memoryGb), placed=scene.meshes.filter(m=>m.matrices);
  const plants=dressing.otherTrees ? {list:"",files:[],rest:placed} : await planted(placed,kit.models), models=plants.rest;
  const shells=scene.meshes.filter(m=>!m.matrices).map(({name,parts,...rest}):Shell=>name==="Pit lane" ? {name:"pit",parts,collision:false,surface:"road"} : {...rest,name,parts,collision:rest.collision ?? false} as Shell);
  const parts=[...scene.meshes.filter(m=>!m.matrices),...models].flatMap(m=>m.parts);
  const {images:all,warning}=await compressed(await finishes(parts,kit,true,new Map(),key=>board(key,title)),leavesOf(parts)), out:Dress["models"]=[];
  placeModels(models,all,kit.files[SCRIPT],(path,data)=>out.push([path,data]));
  const material=(shells[0] ?? models[0])?.parts[0].material, walls=material ? designWalls(scene,material) : [];
  const keys=new Set([...shells.flatMap(s=>s.parts),...walls].flatMap(p=>[textureKey(p.material),...Object.values(shader(p.material).maps)]));
  return {shells,walls,pictures:new Map([...all].filter(([key])=>keys.has(key))),models:out.filter(([path])=>path!==SCRIPT),script:models.length ? kit.files[SCRIPT] : "",
    config:models.length ? kit.files[CONFIG] : "",lights:shells.some(s=>s.name.startsWith("KS_START_LIGHT_")) ? kit.files[LIGHTS] : "",count:scene.count,
    trees:plants.list,plants:plants.files,warning:[warning,"warning" in plants && plants.warning].filter(Boolean).join(" ") || undefined};
}
