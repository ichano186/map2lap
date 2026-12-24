import {python,root} from "./studioPython";
import {mkdirSync,readdirSync,readFileSync,renameSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {designKey, SONG_DESIGNS} from "../src/musicSettings";
import {COVERS,type Ground} from "../src/studio/landscape";
import type {PackedGround} from "../src/studio/offline";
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

/** Bake the shared Song kits once. Keep their compressed data outside the page scripts. */
async function scenery() {
  const catalog=JSON.parse(await exported([...new Set(SONG_DESIGNS.flatMap(label=>[...worldModels(designKey(label))]))]));
  // Random access to the original WebP sheets. Blob slices keep unused worlds compressed
  // and avoid a second base64 copy of every image in each offline worker.
  const images:Uint8Array<ArrayBuffer>[]=[];
  let offset=0;
  for (const [name,base64] of Object.entries<string>(catalog.sheets)) {
    const data=Buffer.from(base64,"base64");
    images.push(data);
    catalog.sheets[name]=[offset,offset+data.length];
    offset+=data.length;
  }
  const models=new Blob([Bun.gzipSync(Buffer.from(JSON.stringify(catalog)),{level:6})]);
  // The page paints with the grounds as well, and cuts them out of the textures without unpacking the catalogue.
  const grounds=Object.fromEntries(COVERS.map((ground):[Ground,PackedGround]=>{
    const {tile}=groundTile(catalog.ground,ground)!;
    return [ground,{colour:catalog.sheets[tile.texture],normal:tile.normal && catalog.sheets[tile.normal],repeat:[tile.metres,tile.along ?? tile.metres]}];
  }));
  return {models,textures:new Blob(images),grounds:new Blob([JSON.stringify(grounds)])};
}

let pack:ReturnType<typeof scenery>|undefined;
export function studioKit() {
  return pack ??= scenery();
}

export type StudioWorker="terrain"|"export"|"helper";
export async function studioWorker(kind:StudioWorker,minify=false) {
  const entry=kind+".worker.ts";
  return Bun.build({entrypoints:[join(root,"ui/src/studio",entry)],target:"browser",minify});
}
