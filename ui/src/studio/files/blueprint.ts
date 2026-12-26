import type {Layout} from "../layout";
import {checkProjectSize,decode,MAX_FILE,projectFile} from "../project";
import {getResource,putResource,unpackResource} from "./resources";
import {makeZip,readZip} from "./blueprintZip";

const JSON_NAME="blueprint.m2l.json";
const ids=(plan:Layout)=>[...new Set(Object.values(plan.resources ?? {}))].sort();
export const extension=(plan:Layout)=>plan.resources ? ".m2l.zip" : ".m2l.json";
export const fileName=(plan:Layout)=>(plan.name.trim().replace(/[^\p{L}\p{N} _-]/gu,"") || "Track")+extension(plan);

/** A plain project file unless this blueprint also needs its own pictures or models. */
export async function blueprintFile(plan:Layout,signal?:AbortSignal) {
  signal?.throwIfAborted();
  const json=new Blob([projectFile(plan)],{type:"application/json"});
  if (!plan.resources) return json;
  const parts=new Map([[JSON_NAME,json]]);
  for (const id of ids(plan)) parts.set("resources/"+id,await getResource(id,signal));
  return makeZip(parts,signal);
}

/** Check the whole directory and all resource tables before uploading. The server verifies each
 * digest while writing. Only a successful import may replace the active drawing. */
export async function openBlueprint(file:Blob,signal?:AbortSignal) {
  const zip=await readZip(file,signal), json=zip ? await zip.take(JSON_NAME,MAX_FILE) : file;
  checkProjectSize(json.size);
  const text=await json.text();
  signal?.throwIfAborted();
  let plan:Layout;
  try { plan=decode(text); }
  catch { throw new Error("Choose a Track Studio blueprint (.m2l.json or .m2l.zip)."); }
  if (!zip) return plan;
  const packs=new Map<string,Blob>();
  for (const id of ids(plan)) {
    const blob=await zip.take("resources/"+id);
    await unpackResource(blob);
    packs.set(id,blob);
  }
  await zip.finish();
  for (const [id,blob] of packs) await putResource(blob,signal,id);
  return plan;
}
