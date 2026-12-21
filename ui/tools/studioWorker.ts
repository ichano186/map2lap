import {existsSync} from "node:fs";
import {join} from "node:path";
import {designKey, SONG_DESIGNS} from "../src/musicSettings";
import {worldModels} from "../src/studio/sceneryCatalog";

const root=join(import.meta.dir,"../..");

/** Derive one compact preview per referenced model. Editing a layout needs no Python or asset server. */
async function scenery() {
  const project=join(root,".venv",process.platform==="win32" ? "Scripts/python.exe" : "bin/python");
  const keys=new Set(SONG_DESIGNS.flatMap(label=>[...worldModels(designKey(label))]));
  const child=Bun.spawn([existsSync(project) ? project : "python",join(root,"tools/studio_scenery.py"),...keys],
    {cwd:root,stdout:"pipe",stderr:"inherit"});
  const data=await new Response(child.stdout).text();
  if (await child.exited) throw new Error("Could not prepare Studio previews with the project Python");
  return data;
}

let models:Promise<string>|undefined;

export async function studioWorker(minify=false) {
  models ??= scenery();
  return Bun.build({entrypoints:[join(root,"ui/src/studio/terrain.worker.ts")],target:"browser",minify,
    define:{STUDIO_SONG_MODELS:await models}});
}
