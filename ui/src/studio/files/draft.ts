import type {Layout} from "../layout";
import {packRelief} from "../sculpt/relief";

export interface Snapshot {plan?:Layout; revision:string|null; preserve?:boolean}
export interface Commit {plan:Layout; revision:string; note:string}

/** One row per large independently editable item. A survey tile, a ground stroke or a measured
 * section crosses to the server only when it changed. The other fields each occupy one row. */
function* changes(plan:Layout,before:Layout|undefined,fields:Record<string,number>) {
  for (const field of Object.keys(plan) as (keyof Layout)[]) {
    const value=plan[field];
    if (value===undefined) continue;
    const previous=before?.[field];
    if (field==="sculpt") {
      const tiles=plan.sculpt!.tiles, old=before?.sculpt?.tiles;
      fields[field]=Object.keys(tiles).length;
      if (old===tiles) continue;
      for (const [key,tile] of Object.entries(tiles)) if (old?.[key]!==tile) {
        const text=packRelief({tiles:{[key]:tile}}).tiles[key];
        yield field+"\t"+key+"\t"+JSON.stringify(text)+"\n";
      }
      if (old) for (const key of Object.keys(old)) if (!tiles[key]) yield field+"\t"+key+"\t\n";
    } else if (field==="heightMap" || field==="objects" || field==="nodes" || field==="ground" || field==="cleared" || field==="strokes") {
      const list=field==="heightMap" ? plan.heightMap!.tiles : field==="objects" ? plan.objects!.rows : plan[field]!;
      const old=field==="heightMap" ? before?.heightMap?.tiles : field==="objects" ? before?.objects?.rows : before?.[field];
      fields[field]=list.length;
      if (value===previous) continue;
      if (field==="heightMap") {
        const {tiles,...metadata}=plan.heightMap!;
        const {tiles:was,...prior}=before?.heightMap ?? {};
        if (JSON.stringify(metadata)!==JSON.stringify(prior)) yield "heightMap\tmeta\t"+JSON.stringify(metadata)+"\n";
        if (tiles===was) continue;
      }
      if (field==="objects" && plan.objects!.models!==before?.objects?.models) {
        const {rows,...metadata}=plan.objects!;
        yield "objects\tmeta\t"+JSON.stringify(metadata)+"\n";
        if (rows===old) continue;
      }
      for (let i=0;i<list.length;i++) if (list[i]!==old?.[i]) {
        yield field+"\t"+i+"\t"+JSON.stringify(list[i])+"\n";
      }
    } else {
      fields[field]=1;
      if (value!==previous) yield field+"\t0\t"+JSON.stringify(value)+"\n";
    }
  }
}

/** Changed rows follow the counts, binding and the two ends of the edit. Start a fresh Blob
 * during each half-frame on a large initial upload so the UI can respond as it is assembled. */
export async function update({plan,note,revision}:Commit,before:Snapshot) {
  const fields:Record<string,number>={}, blocks:Blob[]=[];
  let start=performance.now(), text="";
  for (const row of changes(plan,before.preserve ? undefined : before.plan,fields)) {
    text+=row;
    if (text.length>=1024*1024 || performance.now()-start>8) {
      blocks.push(new Blob([text]));
      text="";
      if (performance.now()-start>8) {
        await new Promise(resolve=>setTimeout(resolve,0));
        start=performance.now();
      }
    }
  }
  const header=JSON.stringify({revision,base:before.revision,origin:JSON.parse(note),fields,preserve:before.preserve});
  return new Blob([header+"\n",...blocks,text]);
}
