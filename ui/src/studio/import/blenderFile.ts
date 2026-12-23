import {pictureFiles} from "../../editor/scene/pictureFile";
import {fetchBytes,fetchJson} from "../../editor/scene/requests";
import type {TreeFxModel} from "../../editor/scene/treeFx";
import type {Layout} from "../layout";
import type {Course} from "./deform";
import {paintShop} from "./paints";
import type {ImportedTrack} from "./track";

/** The edited track as one Blender scene. progress: from 0 to 1, until only the writing is left. */
export async function blenderFile(track:ImportedTrack,course:Course & {plan:Layout},memoryGb:number,progress:(share:number)=>void) {
  const url=`/api/multiplayer/track/${encodeURIComponent(track.source.name)}/treefx/`, {signal}=new AbortController();
  const {meshes,sheets,shells,dressing,signals}=await track.blender(course,{model:name=>fetchJson<TreeFxModel>(url+name,signal),
    picture:async(model,file)=>new Uint8Array(await fetchBytes(`${url}${model}/${file}`,signal))});
  const images=new Map<string,Uint8Array<ArrayBuffer>>(), files=pictureFiles(), shop=paintShop();
  try {
    for (const [key,{data,...use}] of sheets) {
      const bytes=data instanceof Uint8Array ? data.slice().buffer : await data.arrayBuffer();
      images.set(key,await files.convert(bytes,use));
      progress(images.size/sheets.size);
    }
    return await shop.blend({blend:{meshes,images,shells:[...shells]},dressing,signals,title:course.plan.name.trim() || "Untitled track",memoryGb});
  } finally { files.dispose(); shop.close(); }
}
