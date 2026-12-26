import type {Layout} from "../layout";
import {forgetGuest} from "../objects/modelStore";
import type {SceneModel} from "../objects/sceneryResource";

// Only imports and the separate shipped library use content IDs. A Fast Design part,
// project-local geometry and a map2lap/name catalogue reference already have an owner.
const hash=/^[a-f0-9]{64}$/;
const library="/api/library/models";
const broken=()=>new Error("This blueprint has a damaged library model.");
// Match the existing model import endpoints, including their maximum settings request.
export const MAX_CARD=16384,MAX_GLB=128*1024**2;

/** Whether objects placed by hand require additional files. Pure. */
export const needsModels=(plan:Layout,shipped?:ReadonlySet<string>)=>
  plan.objects?.models.some(({id})=>hash.test(id) && !shipped?.has(id));

/** Project models use a single package at every placement, including hand-edited scenery. Pure. */
export function modelIds(plan:Layout,scenery?:unknown) {
  const ids=new Set((plan.objects?.models ?? []).map(ref=>ref.id).filter(id=>hash.test(id)));
  const table=scenery as {format?:string;items?:Pick<SceneModel,"library">[]} | undefined;
  if (table?.format==="scenery") {
    if (!Array.isArray(table.items)) throw broken();
    for (const item of table.items) {
      const id=item?.library;
      if (typeof id==="string" && hash.test(id)) ids.add(id);
    }
  }
  return [...ids].sort();
}

async function request(path:string,signal?:AbortSignal,body?:Blob|string) {
  const type=typeof body==="string" ? "application/json" : "application/x-map2lap-glb";
  const response=await fetch(path,{signal,...body && {method:"POST",body,headers:{"Content-Type":type}}});
  if (!response.ok) {
    const {error}=await response.json().catch(()=>({})) as {error?:string};
    throw new Error(error ?? "A model required by the blueprint is missing from the library.");
  }
  return response;
}

/** Some shipped assets have the same kind of digest as an imported model. */
export async function shippedModels(signal?:AbortSignal) {
  const list=await (await request(library+"/shipped",signal)).json();
  if (!Array.isArray(list) || !list.every(id=>typeof id==="string" && hash.test(id))) throw broken();
  return new Set<string>(list);
}

export async function includeModel(parts:Map<string,Blob>,id:string,signal?:AbortSignal) {
  const url=library+"/"+id;
  const card=await (await request(url,signal)).blob();
  const glb=await (await request(url+"/original",signal)).blob();
  await checkModel(id,card,glb);
  parts.set("models/"+id+".json",card);
  parts.set("models/"+id+".glb",glb);
}

/** Check filenames, sizes and references before publishing anything. The ordinary import also
 * verifies the GLB and recomputes the identity from its bytes, scale, anchor, category and collision. */
export async function checkModel(id:string,card:Blob,glb:Blob) {
  if (!card.size || card.size>MAX_CARD || !glb.size || glb.size>MAX_GLB) throw broken();
  const data=JSON.parse(await card.text());
  if (data?.id!==id || data.schema!==1 || data.kind!=="model" || data.model?.bytes!==glb.size ||
      data.model.file!=="original/model.glb" || typeof data.model.filename!=="string" || /[/\\:\0]/.test(data.model.filename) ||
      !/\.glb$/i.test(data.model.filename) || typeof data.model.sha256!=="string" || !hash.test(data.model.sha256)) throw broken();
  return async (signal?:AbortSignal)=>{
    const upload=await request("/api/library/model-imports?filename=model.glb",signal,glb);
    const {token}=await upload.json();
    if (token!==data.model.sha256) throw broken();
    const {name,category,anchor,metres_per_unit,collision,tags,source_url,license,creator,material_colours,material_lighting,simplify_level,texture_side}=data;
    const settings={token,restore_id:id,filename:data.model.filename,name,category,anchor,metres_per_unit,collision,tags,
      source:source_url,license,creator,material_colours,material_lighting,simplify_level,texture_side};
    const answer=await request(library,signal,JSON.stringify(settings));
    if ((await answer.json()).model?.id!==id) throw broken();
    forgetGuest(id);
  };
}
