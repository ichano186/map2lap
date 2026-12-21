// `bun run build`: the page into src/web, where the server (src/server.py) and the release take it from. Users need no Bun.
import {copyFileSync, rmSync} from "node:fs";
import {join} from "node:path";
import {studioWorker} from "./tools/studioWorker";

const OUT = join(import.meta.dir, "..", "src", "web");

// Bundle the terrain worker into Track Studio. The first design edit also works after going offline.
const terrain = await studioWorker(true);
if (!terrain.success) throw new AggregateError(terrain.logs,"Could not build the Studio terrain worker");

rmSync(OUT, {recursive: true, force: true});
const built = await Bun.build({
  entrypoints: [join(import.meta.dir, "index.html"), join(import.meta.dir, "src/editor/tools/scatter.worker.ts"),
               join(import.meta.dir, "src/editor/scene/geometry.worker.ts")],
  outdir: OUT,
  minify: true,
  splitting: true,              // (the 3D view with three.js in a part of its own: loaded on the Editor tab's first visit)
  define: {"process.env.NODE_ENV": JSON.stringify("production"),
    STUDIO_TERRAIN_WORKER: JSON.stringify(await terrain.outputs[0].text())},
});
if (!built.success) {
  for (const log of built.logs) console.error(log);
  process.exit(1);
}
for (const file of built.outputs) console.log(file.path, `${(file.size / 1024).toFixed(0)} KB`);
copyFileSync(join(import.meta.dir, "assets/editorgeometry.wasm"), join(OUT, "editorgeometry.wasm"));
copyFileSync(join(import.meta.dir, "node_modules/delaunator/LICENSE"), join(OUT, "delaunator-license.txt"));
