import {python,root} from "./studioPython";
import {mkdirSync,readdirSync,readFileSync,renameSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {designKey, SONG_DESIGNS} from "../src/musicSettings";
import {COVERS,type Ground} from "../src/studio/landscape";
import {splitKit,type Catalogue,type GroundNames} from "./studioPacks";
import {worldModels} from "../src/studio/sceneryCatalog";
import {groundTile} from "../src/studio/terrainPalette";

/** What an export was made from: a hash per file, the names in the folders of the assets, and the models that were asked for. */
export interface Inputs {files:Record<string,string>; folders:Record<string,string[]>; keys?:string[]}

/** Whether the same export would come out again. A missing or changed file, a new neighbour or other models say no. */
export function unchanged({files,folders,keys:made}:Inputs,keys:string[]) {
  try {
    return JSON.stringify(made)===JSON.stringify(keys) &&
      Object.entries(folders).every(([path,names])=>JSON.stringify(readdirSync(path).sort())===JSON.stringify([...names].sort())) &&
      Object.entries(files).every(([path,hash])=>new Bun.CryptoHasher("sha256").update(readFileSync(path)).digest("hex")===hash);
  } catch { return false; }
}

/** The models as JSON. Exporting them takes minutes, so the last export stays in the cache folder with what it was made from. */
async function exported(keys:string[]):Promise<string> {
  const folder=join(root,"cache/studio-scenery"), pack=join(folder,"pack.json"), record=join(folder,"inputs.json");
  try {
    if (unchanged(JSON.parse(readFileSync(record,"utf8")),keys)) return readFileSync(pack,"utf8");
  } catch { /* No export yet. */ }
  mkdirSync(folder,{recursive:true});
  const fresh=record+"."+process.pid, child=Bun.spawn([python,join(root,"tools/studio_scenery.py"),"--export","--record",fresh,"--",...keys],
    {cwd:root,stdout:"pipe",stderr:"inherit"});
  const text=await new Response(child.stdout).text();
  if (await child.exited) throw new Error("Could not prepare Studio models with the project Python");
  const inputs:Inputs={...JSON.parse(readFileSync(fresh,"utf8")),keys};
  // The record comes last, so a build that is interrupted never leaves one beside an older pack.
  writeFileSync(record,"{}");
  writeFileSync(pack+"."+process.pid,text);
  renameSync(pack+"."+process.pid,pack);
  writeFileSync(fresh,JSON.stringify(inputs));
  renameSync(fresh,record);
  return text;
}

/** Bake the shared Song kits once, as files that an update can load one by one. The page paints with the grounds as well, so the index
 * names their pictures and it never unpacks the catalogue. */
async function scenery() {
  const worlds=Object.fromEntries(SONG_DESIGNS.map(label=>[designKey(label),worldModels(designKey(label))]));
  const catalog:Catalogue=JSON.parse(await exported([...new Set(Object.values(worlds).flatMap(keys=>[...keys]))]));
  const grounds=Object.fromEntries(COVERS.map((ground):[Ground,GroundNames]=>{
    const {tile}=groundTile(catalog.ground as Parameters<typeof groundTile>[0],ground)!;
    return [ground,{colour:tile.texture,normal:tile.normal,repeat:[tile.metres,tile.along ?? tile.metres]}];
  }));
  return splitKit(catalog,worlds,grounds);
}

let kit:ReturnType<typeof scenery>|undefined;
export function studioKit() {
  return kit ??= scenery();
}

export type StudioWorker="terrain"|"export"|"helper"|"import"|"paving"|"read";
export async function studioWorker(kind:StudioWorker,minify=false) {
  const entry=kind+".worker.ts";
  return Bun.build({entrypoints:[join(root,"ui/src/studio",entry)],target:"browser",minify});
}
