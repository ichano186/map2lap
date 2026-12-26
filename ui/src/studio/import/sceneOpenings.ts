import type {Paint,Part} from "../model";
import {DDS} from "../pictures";
import {axes,transformedParts} from "../transformParts";
import {readText,type TrackSource} from "./files";
import type {SceneBuild} from "./sceneBuild";
import type {Fittings} from "./sceneModels";
import {placementRows,placeInstance,readBank} from "./scenePlacements";

const folder="extension/map2lap_windows/";
const invalid=()=>new Error("A window or door in this track is missing or damaged.");
interface Catalogue {styles:string[];paints:string[]}
interface Binding {model:string;colour:string;matrices:number[][];variants?:string[];lit?:boolean[]}
interface Details {details?:Record<string,Binding>[]}
type Placement=number[];

/** Match the 12 significant digits written by housewindowbank.py. Rounding the original
 * double directly to Float32 can put an axis on the other side of a rounding boundary. Pure. */
const key=(matrix:number[])=>matrix.map(v=>Number(v.toPrecision(12))).join();

/** Match each visible opening with its owner, including a door listed as a child of a house.
 * A hidden binding can remain in the object index. Only the placement table makes it visible. */
async function ownersOf({files,objects}:TrackSource,rows:Placement[],catalogue?:Catalogue) {
  const owners=new Map<Placement,[string,number]>();
  const file=files.get("data/map2lap_objects.json");
  if (!file) return owners;
  const indexed:Record<string,Details>=JSON.parse(await readText(file)).objects;
  const entries=new Map<string,Placement[]>();
  for (const row of rows) {
    const id=key(row.slice(1,13));
    if (!entries.has(id)) entries.set(id,[]);
    entries.get(id)!.push(row);
  }
  for (const tile of Object.keys(objects)) {
    const details=indexed[tile]?.details;
    if (!details) continue;
    for (let i=0;i<details.length;i++) for (const kind of ["houseWindows","houseDoors","houseShopfronts"]) {
      const item=details[i]?.[kind];
      if (!item) continue;
      for (const [j,matrix] of item.matrices.entries()) {
        const choices=entries.get(key(matrix.filter((_,k)=>k%4!==3)));
        if (!choices) continue;
        const style=item.variants?.[j] ?? item.model;
        const at=choices.findIndex(row=>!catalogue || catalogue.styles[row[0]]===style && catalogue.paints[row[13]]===item.colour && !!row[14]===!!item.lit?.[j]);
        if (at>=0) owners.set(choices.splice(at,1)[0],[tile,i]);
      }
    }
  }
  return owners;
}

/** A free library model uses uniform scale. An opening stretched to fit a wall needs the
 * source's full matrix instead. Compare the axes and their diagonals at AC's float precision. Pure. */
function uniform(row:Placement) {
  const [a,b,c]=[1,4,7].map(i=>row.slice(i,i+3)), size=Math.fround(Math.hypot(...a));
  return size>0 && [a,b,c].every((v,k,all)=>{
    const w=all[(k+1)%3];
    return size===Math.fround(Math.hypot(...v)) && size===Math.fround(Math.hypot(v[0]+w[0],v[1]+w[1],v[2]+w[2])/Math.SQRT2);
  });
}

/** Turn a world transform into the local frame of the house. Do this before the geometry
 * first becomes Float32 so the sash stays on its wall even far from the origin. Pure. */
function mounting(parts:Part[],row:Placement) {
  return ([x,h,z]:[number,number,number],yaw:number)=>{
    const c=Math.cos(yaw), s=Math.sin(yaw), m:number[]=[];
    for (let i=1;i<=10;i+=3) {
      const a=i===10 ? row[i]-x : row[i], b=i===10 ? row[i+2]-z : row[i+2];
      m.push(c*a-s*b,i===10 ? row[i+1]-h : row[i+1],s*a+c*b,i===10 ? 1 : 0);
    }
    const n=axes(m);
    if (!n) throw invalid();
    return {model:{parts},m,n};
  };
}

/** Keep only frame and accent textures that the original renderer applied. A lit pane
 * uses the ordinary Studio night material and never changes the unlit copies. */
function finishes(scene:SceneBuild,source:TrackSource,script:string) {
  const accents=new Map<number,string>(), variants=new Map<Paint,Map<string,Paint>>(), pictures=new Map<string,Promise<void>>();
  const roles=/local accentRoles\s*=\s*\{([^}]*)\}/.exec(script)?.[1] ?? "";
  for (const [,id,role] of roles.matchAll(/\[(\d+)\]\s*=\s*'(shutter|trim)'/g)) accents.set(+id,role);
  async function load(name:string,texture:string) {
    const file=source.files.get(folder+name+".dds");
    if (!file) throw invalid();
    scene.sheets[texture]=new Blob([await file.arrayBuffer()],{type:DDS});
  }
  function finish(material:Paint,row:Placement) {
    const role=material.name, pane=role==="glass" && row[14]===1;
    const colour=row[13] && (role==="frame" || role===accents.get(row[0])) ? row[13] : 0;
    if (!pane && !colour) return material;
    if (!variants.has(material)) variants.set(material,new Map());
    const paints=variants.get(material)!, name=pane ? "pane" : (role==="frame" ? "paint" : role)+"-"+colour;
    if (!paints.has(name)) {
      if (pane) paints.set(name,{...material,night:{kind:"pane"}});
      else {
        const texture="opening-"+name;
        paints.set(name,{...material,texture});
        if (!pictures.has(name)) pictures.set(name,load(name,texture));
      }
    }
    return paints.get(name)!;
  }
  return {finish,ready:()=>Promise.all(pictures.values())};
}

/** Windows, doors and shopfronts share a model bank in the built track. In a Blueprint
 * their surfaces belong to the house. A freely placed window keeps its own pose. */
export async function readOpenings(scene:SceneBuild,source:TrackSource) {
  const script=await readText(source.files.get("extension/map2lap_windows.lua"));
  if (!script) return;
  const rows=placementRows(script), mounted:Fittings=new Map();
  if (rows.some(row=>row.length!==15 || !Number.isSafeInteger(row[13]) || row[13]<0 || row[14]!==0 && row[14]!==1)) throw invalid();
  const data=await readText(source.files.get(folder+"styles.json"));
  const catalogue:Catalogue|undefined=data ? JSON.parse(data) : undefined;
  const owners=await ownersOf(source,rows,catalogue);
  scene.signal?.throwIfAborted();
  const library=new Map<Placement,string>(), used=new Set<number>();
  for (const row of rows) {
    const style=catalogue?.styles[row[0]];
    if (!owners.has(row) && style && /^[\w][\w.-]*$/.test(style) && !row[13] && !row[14] && uniform(row)) library.set(row,style);
    else used.add(row[0]);
  }
  const bank=used.size ? await readBank(scene,source,folder+"models.kn5",/^nocol_m2lwindow_(\d+)_([a-z]+)_/,used,"opening-") : undefined;
  const paint=finishes(scene,source,script), loose:(()=>void)[]=[];
  for (const row of rows) {
    const name=library.get(row);
    if (name) {
      loose.push(()=>placeInstance(scene,scene.model({name,layer:"props",library:"map2lap/"+name}),row));
      continue;
    }
    const parts=bank!.get(row[0])!.map(p=>({...p,material:paint.finish(p.material,row)}));
    const owner=owners.get(row), mount=mounting(parts,row);
    if (owner) {
      const [tile,index]=owner;
      if (!mounted.has(tile)) mounted.set(tile,new Map());
      const fittings=mounted.get(tile)!;
      if (!fittings.has(index)) fittings.set(index,[]);
      fittings.get(index)!.push(mount);
    } else {
      const at:[number,number,number]=[row[10],row[11],row[12]];
      loose.push(()=>scene.place(scene.model({name:"Opening",layer:"props",parts:transformedParts([mount(at,0)])}),...at));
    }
  }
  await paint.ready();
  return {mounted,placeLoose:()=>loose.forEach(place=>place())};
}
