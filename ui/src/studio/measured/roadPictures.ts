import type {FastDesign} from "../fastDesign";
import {getResource,packResource,unpackResource} from "../files/resources";
import type {Kit,Paint} from "../model";
import type {RoadLook} from "../roadLook";

export type StreetPaint=Paint & {marking?:boolean};
interface Palette {format:"road";version:1;paints:StreetPaint[];sheets:string[]}

/** Paving and line images are immutable, and referenced by every section using them. Pure. */
export function packRoadPictures(paints:StreetPaint[],sheets:Kit["sheets"]) {
  const keys=Object.keys(sheets).sort();
  return packResource<Palette>({format:"road",version:1,paints,sheets:keys},keys.map(k=>sheets[k]));
}

const damaged=()=>new Error("This Blueprint has damaged road pictures.");
async function decode(blob:Blob,kit:Kit) {
  const {info,parts}=await unpackResource<Palette>(blob);
  if (info?.format!=="road" || info.version!==1 || !Array.isArray(info.paints) || !info.paints.length ||
    info.paints.length>65535 || !Array.isArray(info.sheets) || info.sheets.length!==parts.length) throw damaged();
  const sheets:Kit["sheets"]={},required=new Set<string>();
  for (const [i,key] of info.sheets.entries()) {
    if (!/^street_image_\d+$/.test(key) || sheets[key]) throw damaged();
    sheets[key]=parts[i];
  }
  for (const paint of info.paints) {
    if (!paint || typeof paint.name!=="string" || paint.light && (!Array.isArray(paint.light) ||
      paint.light.length!==4 || !paint.light.every(Number.isFinite))) throw damaged();
    for (const key of [paint.texture,paint.normalMap]) {
      if (key===undefined) continue;
      if (Object.hasOwn(sheets,key)) continue;
      if (typeof key!=="string" || !/^survey_picture_\d+$/.test(key)) throw damaged();
      required.add(key);
    }
  }
  // A portable Blueprint may omit its ground pictures. Recheck on each use
  // because this kit can subsequently open the same palette with the images.
  const originals=[...required];
  return {paints:info.paints,sheets,available:()=>originals.every(k=>Object.hasOwn(kit.sheets,k))};
}

type Drawing=Awaited<ReturnType<typeof decode>>;
const attached=new WeakMap<object,{id:string;drawing:Drawing}>();
const active=(design?:FastDesign,look?:RoadLook)=>!design && !look?.surface && !look?.colour;

/** Attach the palette to this worker's normal kit. Keep it across design changes so
 * removing a design restores the exact surface without another disk read. */
export async function attachRoad(kit:Kit,id?:string,design?:FastDesign,look?:RoadLook,read=getResource) {
  const old=attached.get(kit);
  if (old?.id===id) return;
  const drawing=id && active(design,look) && await decode(await read(id),kit);
  if (old) for (const key of Object.keys(old.drawing.sheets)) delete kit.sheets[key];
  if (!id || !drawing) { attached.delete(kit); return; }
  Object.assign(kit.sheets,drawing.sheets);
  attached.set(kit,{id,drawing});
}

/** An explicit paving or a design always takes the place of the underlying pictures. Pure. */
export function streetPictures(kit:object,design?:FastDesign,look?:RoadLook) {
  const drawing=attached.get(kit)?.drawing;
  return active(design,look) && drawing?.available() ? drawing.paints : undefined;
}
