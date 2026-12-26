// Working on the page: `bun run dev`, then http://localhost:3000. It changes in the browser as its files are saved (hot
// reloading); what it asks the server goes on to the running Map2Lap (src/server.py).
import page from "./index.html";
import {studioKit, studioWorker, type StudioWorker} from "./tools/studioWorker";

const SERVER = Bun.env.MAP2LAP_SERVER ?? "http://127.0.0.1:8800";

async function studio(kind: StudioWorker) {
  const result = await studioWorker(kind);
  return result.success ? new Response(result.outputs[0], {headers: {"Content-Type": "text/javascript"}}) : new Response("Worker build failed", {status: 500});
}

Bun.serve({
  hostname: "127.0.0.1",        // (this machine only, as server.py)
  port: 3000,
  development: {hmr: true, console: true},
  routes: {"/": page,
    "/studio-packs.json": async () => Response.json((await studioKit()).sources),
    "/studio/:name": async request => {
      const file = (await studioKit()).files.get(request.params.name);
      return file ? new Response(file) : new Response("Not found", {status: 404});
    },
    "/src/studio/export.worker.js": () => studio("export"),
    "/src/studio/read.worker.js": () => studio("read"),
    "/src/studio/import.worker.js": () => studio("import"),
    "/src/studio/paving.worker.js": () => studio("paving"),
    "/src/studio/terrain.worker.js": () => studio("terrain"),
    "/src/studio/helper.worker.js": () => studio("helper"),
    "/editorgeometry.wasm": () => new Response(Bun.file(import.meta.dir + "/assets/editorgeometry.wasm"), {headers: {"Content-Type": "application/wasm"}}),
    "/src/editor/scene/geometry.worker.js": async () => {
      const result = await Bun.build({entrypoints: [import.meta.dir + "/src/editor/scene/geometry.worker.ts"], target: "browser"});
      return result.success ? new Response(result.outputs[0], {headers: {"Content-Type": "text/javascript"}}) : new Response("Worker build failed", {status: 500});
    },
    "/src/editor/tools/scatter.worker.js": async () => {
      const result = await Bun.build({entrypoints: [import.meta.dir + "/src/editor/tools/scatter.worker.ts"], target: "browser"});
      return result.success ? new Response(result.outputs[0], {headers: {"Content-Type": "text/javascript"}}) : new Response("Worker build failed", {status: 500});
    }},
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/studio-texts-")) return new Response((await studioKit()).texts.data);
    // (the body whole: a stream would come without the Content-Length server.py reads it by)
    const body = ["POST", "PUT"].includes(request.method) ? await request.arrayBuffer() : undefined;
    const headers = {"Content-Type": request.headers.get("Content-Type") ?? ""};
    return fetch(SERVER + url.pathname + url.search, {method: request.method, headers, body});
  },
});
console.log("Map2Lap's page: http://localhost:3000");
