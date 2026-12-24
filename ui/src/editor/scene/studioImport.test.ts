import {expect, spyOn, test} from "bun:test";
import * as THREE from "three";
import type {ImportedTrack} from "../../studio/import/track";
import {ModelDraw} from "./modelDraw";
import * as lighting from "./modelLighting";
import {studioImport} from "./studioImport";

test("a road already edited when the index arrives hides only the parked cars in its path", async () => {
  const pose = (x: number) => new THREE.Matrix4().makeTranslation(x, 0, 0).toArray();
  const index = {meshes: [], anchor: null, models: [{id: "a", asset: "car"}, {id: "b", asset: "car"}],
    model_matrices: {a: pose(5), b: pose(20)}};
  const track = {source: {name: "test"}, meshes: [], covers: [], shells: [], at: () => false,
    anchorOf: () => undefined, gone: (x: number) => x === 5} as unknown as ImportedTrack;
  const renderer = {domElement: {dataset: {}}, shadowMap: {}, render() {}} as unknown as THREE.WebGLRenderer;
  const fetchIndex = spyOn(globalThis, "fetch").mockResolvedValue(Response.json(index));
  const light = spyOn(lighting, "modelLight").mockReturnValue(new THREE.WebGLCubeRenderTarget(1));
  const sync = spyOn(ModelDraw.prototype, "sync").mockResolvedValue(undefined);
  const cull = spyOn(ModelDraw.prototype, "cull");
  const ready = Promise.withResolvers<void>();
  const view = studioImport(track, {scene: new THREE.Scene(), renderer, memoryGb: 1,
    failed: ready.reject, changed() { if (sync.mock.calls.length) ready.resolve(); }});
  try {
    await ready.promise;
    view.frame(new THREE.PerspectiveCamera(), new THREE.Vector3(), 1);
    expect([...cull.mock.calls[0][1]]).toEqual(["a#0"]);
  } finally {
    cull.mockRestore();
    sync.mockRestore();
    light.mockRestore();
    fetchIndex.mockRestore();
    view.dispose();
  }
});
