import type {Mesh,Part} from "../model";
import {axes,transformedParts} from "../transformParts";

const kinds=["water","foam"] as const;
type Kind=typeof kinds[number];
type Add=(path:string,data:string|Uint8Array<ArrayBuffer>)=>void;
interface Kit {sheets?:Record<string,Blob>;files:Record<string,string>}
const missing=()=>new Error("A water display is missing from this Blueprint.");

/** CSP attaches displays to the main track when it opens, before the scenery streams in.
 * Split out only the moving surfaces. A pier on the same model keeps its ordinary placement. */
export function waterOf(models:Mesh[]) {
  const rest:Mesh[]=[], tiles:{parts:Part[];matrices:Float32Array;kind:Kind}[]=[];
  const sheets=new Map<Kind|"waves",string>();
  function register(slot:Kind|"waves",key:string|undefined) {
    if (!key) throw missing();
    if (sheets.has(slot) && sheets.get(slot)!==key) throw new Error("The same water display uses different pictures.");
    sheets.set(slot,key);
  }
  for (const model of models) {
    if (!model.parts.some(p=>p.material.flow)) { rest.push(model); continue; }
    const dry=model.parts.filter(p=>!p.material.flow);
    if (dry.length) rest.push({...model,parts:dry});
    for (const kind of kinds) {
      const parts=model.parts.filter(p=>p.material.flow?.kind===kind);
      if (!parts.length) continue;
      for (const {material} of parts) {
        register(kind,material.texture);
        register("waves",material.flow!.waves);
      }
      tiles.push({parts,matrices:model.matrices!,kind});
    }
  }

  /** Convert one instance at a time. A long coast can have several hundred thousand triangles. */
  function* surfaces():Generator<Mesh> {
    let next=0;
    for (const {kind,parts,matrices} of tiles) for (let at=0;at<matrices.length;at+=16) {
      const m=matrices.subarray(at,at+16), n=axes(m);
      if (!n) throw missing();
      yield {name:"nocol_studio_"+kind+"_"+next++,parts:transformedParts([{model:{parts},m,n}])};
    }
  }

  /** Use only the bundled scripts, never code from a project. The display and KN5 use the same picture. */
  async function write(kit:Kit,add:Add) {
    let config="";
    for (const kind of kinds) if (sheets.has(kind)) {
      const stem="extension/studio_"+kind;
      const script=kit.files[stem+".lua"],display=kit.files[stem+".ini"];
      if (!script || !display) throw missing();
      add(stem+".lua",script);
      config+=display;
    }
    for (const [kind,key] of sheets) {
      const picture=kit.sheets?.[key];
      if (!picture) throw missing();
      add("extension/studio_"+kind+".png",new Uint8Array(await picture.arrayBuffer()));
    }
    return config;
  }
  return {rest,surfaces,write};
}
