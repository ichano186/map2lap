import type {Layout} from "../layout";
import {decodeFile,InvalidBlueprint} from "./read";
import {checkProjectSize,MAX_FILE,projectFile} from "../project";
import {getResource,localBlueprint,picturesOnly,putResource,unpackResource,withoutGroundPictures} from "./resources";
import {makeZip,readZip} from "./blueprintZip";
import {checkModel,includeModel,MAX_CARD,MAX_GLB,modelIds,needsModels,shippedModels} from "./blueprintModels";

const JSON_NAME="blueprint.m2l.json";
const ids=(plan:Layout)=>[...new Set(Object.values(plan.resources ?? {}))].sort();
export const extension=(plan:Layout,shipped?:ReadonlySet<string>)=>plan.resources || needsModels(plan,shipped) ? ".m2l.zip" : ".m2l.json";
export function fileName(plan:Layout,file?:Blob) {
  const name=plan.name.trim().replace(/[^\p{L}\p{N} _-]/gu,"") || "Track";
  if (!file) return name+extension(plan);
  return name+(file.type==="application/zip" ? ".m2l.zip" : ".m2l.json");
}

/** A plain project file unless this blueprint also needs its own pictures or models. */
export async function blueprintFile(plan:Layout,signal?:AbortSignal) {
  signal?.throwIfAborted();
  const json=new Blob([projectFile(plan)],{type:"application/json"});
  const parts=new Map([[JSON_NAME,json]]);
  let scenery:unknown;
  for (const id of ids(plan)) {
    const pack=await getResource(id,signal);
    if (id===plan.resources?.scenery) scenery=(await unpackResource(pack)).info;
    parts.set("resources/"+id,pack);
  }
  const models=modelIds(plan,scenery);
  if (models.length) {
    const shipped=await shippedModels(signal);
    for (const id of models) if (!shipped.has(id)) await includeModel(parts,id,signal);
  }
  return parts.size===1 ? json : makeZip(parts,signal);
}

/** Check the whole directory and all resource tables before uploading. The server verifies each
 * digest while writing. Only a successful import may replace the active drawing. */
export async function openBlueprint(file:Blob,signal?:AbortSignal,missingGround?:()=>void) {
  const zip=await readZip(file,signal), json=zip ? await zip.take(JSON_NAME,MAX_FILE) : file;
  checkProjectSize(json.size);
  let plan:Layout;
  try { plan=await decodeFile(json,signal); }
  catch (error) {
    if (error instanceof InvalidBlueprint) throw new Error("Choose a Track Studio blueprint (.m2l.json or .m2l.zip).");
    throw error;
  }
  if (!zip) return localBlueprint(plan,signal,missingGround);
  if ("land" in plan || "source" in plan) throw new Error("This older blueprint cannot be restored from a combined package.");
  const packs=new Map<string,Blob>();
  let omitted=false;
  let scenery:unknown;
  for (const id of ids(plan)) {
    if (picturesOnly(plan.resources,id) && !await zip.next("resources/"+id)) { omitted=true; continue; }
    const blob=await zip.take("resources/"+id);
    const {info}=await unpackResource(blob);
    if (id===plan.resources?.scenery) scenery=info;
    packs.set(id,blob);
  }
  const models=[];
  let shipped:Set<string>|undefined;
  if (!zip.legacy) for (const id of modelIds(plan,scenery)) {
    const base="models/"+id;
    if (await zip.next(base+".json")) {
      const card=await zip.take(base+".json",MAX_CARD),glb=await zip.take(base+".glb",MAX_GLB);
      models.push(await checkModel(id,card,glb));
    } else {
      shipped ??= await shippedModels(signal);
      if (!shipped.has(id)) throw new Error("This blueprint is missing a required library model.");
    }
  }
  await zip.finish();
  for (const [id,blob] of packs) await putResource(blob,signal,id);
  for (const importModel of models) await importModel(signal);
  if (omitted) {
    missingGround?.();
    return withoutGroundPictures(plan);
  }
  return plan;
}
