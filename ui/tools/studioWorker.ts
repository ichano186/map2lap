import {existsSync} from "node:fs";
import {join} from "node:path";
import {designKey, SONG_DESIGNS} from "../src/musicSettings";
import {worldModels} from "../src/studio/sceneryCatalog";

const root=join(import.meta.dir,"../..");

/** Bake the shared Song kits once. Keep their compressed data outside the page scripts. */
async function scenery() {
  const project=join(root,".venv",process.platform==="win32" ? "Scripts/python.exe" : "bin/python");
  const keys=new Set(SONG_DESIGNS.flatMap(label=>[...worldModels(designKey(label))]));
  const child=Bun.spawn([existsSync(project) ? project : "python",join(root,"tools/studio_scenery.py"),"--export",...keys],
    {cwd:root,stdout:"pipe",stderr:"inherit"});
  const catalog=await new Response(child.stdout).json();
  if (await child.exited) throw new Error("Could not prepare Studio models with the project Python");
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
  return {models,textures:new Blob(images)};
}

let pack:ReturnType<typeof scenery>|undefined;
export function studioKit() {
  return pack ??= scenery();
}

export async function studioWorker(minify=false,full=false) {
  const entry=full ? "export.worker.ts" : "terrain.worker.ts";
  return Bun.build({entrypoints:[join(root,"ui/src/studio",entry)],target:"browser",minify});
}
