// `bun run build`: the page into src/web, where the server (src/server.py) and the release take it from. Users need no Bun.
import {copyFileSync, rmSync} from "node:fs";
import {join} from "node:path";
import {studioKit, studioWorker} from "./tools/studioWorker";

const OUT = join(import.meta.dir, "..", "src", "web");
const STUDIO = join(import.meta.dir, "..", "assets", "studio");

// The lazy Track Studio bundle can edit and export even after going offline.
const [terrain,exporter,helper,paving,read,kit] = await Promise.all([
  studioWorker("terrain",true),studioWorker("export",true),studioWorker("helper",true),studioWorker("paving",true),
  studioWorker("read",true),studioKit(),
]);
if (!read.success) throw new AggregateError(read.logs,"Could not build the Studio blueprint reader");
if (!paving.success) throw new AggregateError(paving.logs,"Could not build the Studio paving worker");
if (!exporter.success) throw new AggregateError(exporter.logs,"Could not build the Studio export worker");
if (!helper.success) throw new AggregateError(helper.logs,"Could not build the Studio helper worker");
if (!terrain.success) throw new AggregateError(terrain.logs,"Could not build the Studio terrain worker");

rmSync(OUT, {recursive: true, force: true});
// The models and pictures are assets, not part of the page: named by content, so an update loads only what changed. Emptied first,
// since a file of an older build would get into a pack (tools/make_assets.py).
rmSync(STUDIO, {recursive: true, force: true});
for (const [name, data] of kit.files) await Bun.write(join(STUDIO, name), data);
await Bun.write(join(OUT, kit.texts.name), kit.texts.data);
const built = await Bun.build({
  entrypoints: [join(import.meta.dir, "index.html"), join(import.meta.dir, "src/editor/tools/scatter.worker.ts"),
               join(import.meta.dir, "src/editor/scene/geometry.worker.ts"),join(import.meta.dir, "src/studio/import.worker.ts")],
  outdir: OUT,
  minify: true,
  splitting: true,              // (the 3D view with three.js in a part of its own: loaded on the Editor tab's first visit)
  define: {"process.env.NODE_ENV": JSON.stringify("production"),
    STUDIO_PACKS: JSON.stringify(kit.sources),
    STUDIO_EXPORT_WORKER: JSON.stringify(await exporter.outputs[0].text()),
    STUDIO_HELPER_WORKER: JSON.stringify(await helper.outputs[0].text()),
    STUDIO_READ_WORKER: JSON.stringify(await read.outputs[0].text()),
    STUDIO_PAVING_WORKER: JSON.stringify(await paving.outputs[0].text()),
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
