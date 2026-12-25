import {afterEach, expect, test} from "bun:test";
import {placedTrees} from "../import/places";
import type {Mesh} from "../model";
import {BATCH, planted} from "./trees";

const real = globalThis.fetch;
afterEach(() => { globalThis.fetch = real; });
const bank = {"tree/maple": {size: [8, 10, 8], bottom: 0, origin: [1, 2, 0]}} as unknown as Parameters<typeof planted>[1];
const online = (asked: string[] = []) => { globalThis.fetch = (async (url: string) => { asked.push(url); return new Response(new Uint8Array([7])); }) as unknown as typeof fetch; return asked; };

/** Column-major: turned by yaw, wide and high, and leaning by tilt along the road. */
function frame(x: number, h: number, z: number, yaw = 0, wide = 1, high = 1, tilt = 0) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [c*wide, 0, -s*wide, 0, tilt, high, 0, 0, s*wide, 0, c*wide, 0, x, h, z, 1];
}
function mesh(name: string, frames: number[][], cells = [{start: 0, count: frames.length}]): Mesh {
  return {name, parts: [], matrices: Float32Array.from(frames.flat()), cells: cells.map(c => ({...c, x: 0, h: 0, z: 0, radius: 9, extent: 9}))};
}

test("a plant stands on the pivot of its TreeFX model, turned and scaled as drawn", async () => {
  const asked = online(), {list, files, rest} = await planted([mesh("tree/maple", [frame(100, 20, 30, Math.PI/2, 3, 2)])], bank);
  // The drawn model was moved by its origin [1, 2, 0]. Turned by 90 degrees its x axis points along -z.
  expect(placedTrees(list)).toEqual([{model: "studio_maple", x: 100, y: 16, z: 33, angle: 90, size: 2, width: 1.5}]);
  // CSP takes a comment without a colon for a model's name, misses its file and loads no tree at all (0.2.11).
  expect(list.split("\n").filter(l => l && !l.startsWith("tree:")).every(l => /^; \w+: /.test(l))).toBe(true);
  expect(files.map(([path]) => path)).toEqual(["extension/trees/studio_maple.bin"]);
  expect(asked.length).toBe(1);
  expect(rest).toEqual([]);
});

test("a leaning plant and everything that is no plant stay models in their cells", async () => {
  online();
  const rock = mesh("alpine_boulder", [frame(0, 0, 0)]);
  const tree = mesh("tree/maple", [frame(1, 0, 0), frame(2, 0, 0, 0, 1, 1, .3), frame(3, 0, 0), frame(4, 0, 0, 0, 1, 1, .3)], [{start: 0, count: 3}, {start: 3, count: 1}]);
  const {list, rest} = await planted([rock, tree], bank);
  expect(placedTrees(list).map(t => t.x)).toEqual([0, 2]);
  expect(rest[0]).toBe(rock);
  expect(rest[1].cells!.map(c => [c.start, c.count])).toEqual([[0, 1], [1, 1]]);
  expect([rest[1].matrices![12], rest[1].matrices![28]]).toEqual([2, 4]);
});

test("no model file holds more trees than CSP draws at once", async () => {
  online();
  const {list, files} = await planted([mesh("tree/maple", Array.from({length: BATCH+1}, (_, i) => frame(i, 0, 0)))], bank);
  expect(files.map(([path]) => path)).toEqual(["extension/trees/studio_maple.bin", "extension/trees/studio_maple_g1.bin"]);
  expect(placedTrees(list).filter(t => t.model==="studio_maple_g1").length).toBe(BATCH/2);
});

test("without Map2Lap the plants stay models and the export says so", async () => {
  globalThis.fetch = (() => Promise.reject(new TypeError("offline"))) as unknown as typeof fetch;
  const trees = [mesh("tree/maple", [frame(0, 0, 0)])], made = await planted(trees, bank);
  expect([made.list, made.files]).toEqual(["", []]);
  expect(made.rest).toEqual(trees);
  expect(made.warning).toContain("far");
});
