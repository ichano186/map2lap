// `bun run build`: the page into src/web, where the server (src/server.py) and the release take it from. Users need no Bun.
import {copyFileSync, rmSync} from "node:fs";
import {join} from "node:path";
import {studioKit, studioWorker} from "./tools/studioWorker";

const OUT = join(import.meta.dir, "..", "src", "web");

// The lazy Track Studio bundle can edit and export even after going offline.
const [terrain,exporter,helper,kit] = await Promise.all([
  studioWorker("terrain",true),studioWorker("export",true),studioWorker("helper",true),studioKit(),
]);
if (!exporter.success) throw new AggregateError(exporter.logs,"Could not build the Studio export worker");
if (!helper.success) throw new AggregateError(helper.logs,"Could not build the Studio helper worker");
if (!terrain.success) throw new AggregateError(terrain.logs,"Could not build the Studio terrain worker");

rmSync(OUT, {recursive: true, force: true});
// GitHub refuses files over 100 MiB. The page joins the parts again (src/studio/offline.ts).
const PART=64*2**20;
async function saveKit(kind:string,kit:Blob) {
  const names:string[]=[];
  for (let at=0;at<kit.size;at+=PART) {
    const part=kit.slice(at,at+PART);
    const name="studio-"+kind+"-"+Bun.hash(await part.arrayBuffer()).toString(36)+".bin";
    await Bun.write(join(OUT,name),part);
    names.push("/"+name);
  }
  return names;
}
const sources={models:await saveKit("models",kit.models),textures:await saveKit("textures",kit.textures),grounds:await saveKit("grounds",kit.grounds)};
const built = await Bun.build({
  entrypoints: [join(import.meta.dir, "index.html"), join(import.meta.dir, "src/editor/tools/scatter.worker.ts"),
               join(import.meta.dir, "src/editor/scene/geometry.worker.ts")],
  outdir: OUT,
  minify: true,
  splitting: true,              // (the 3D view with three.js in a part of its own: loaded on the Editor tab's first visit)
  define: {"process.env.NODE_ENV": JSON.stringify("production"),
    STUDIO_PACKS: JSON.stringify(sources),
    STUDIO_EXPORT_WORKER: JSON.stringify(await exporter.outputs[0].text()),
    STUDIO_HELPER_WORKER: JSON.stringify(await helper.outputs[0].text()),
    STUDIO_TERRAIN_WORKER: JSON.stringify(await terrain.outputs[0].text())},
});
if (!built.success) {
  for (const log of built.logs) console.error(log);
  process.exit(1);
}
for (const file of built.outputs) console.log(file.path, `${(file.size / 1024).toFixed(0)} KB`);
copyFileSync(join(import.meta.dir, "assets/editorgeometry.wasm"), join(OUT, "editorgeometry.wasm"));
copyFileSync(join(import.meta.dir, "node_modules/delaunator/LICENSE"), join(OUT, "delaunator-license.txt"));
copyFileSync(join(import.meta.dir, "node_modules/fflate/LICENSE"), join(OUT, "fflate-license.txt"));
