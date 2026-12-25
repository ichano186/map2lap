import {afterEach, expect, test} from "bun:test";
import {blank, add} from "../layout";
import {groundGrid} from "../ground/pieces";
import {compressed, leavesOf} from "./dds";
import {kn5} from "./kn5";
import {maskPng} from "./mask";
import {trackScene, type Textures} from "./scene";

const real = globalThis.fetch;
afterEach(() => { globalThis.fetch = real; });
const picture = (w: number, h: number) => maskPng(w, h, new Uint8Array(4*w*h).fill(90));
const dds = (n: number) => { const out = new Uint8Array(148).fill(n); out.set([0x44, 0x44, 0x53, 0x20]); return out; };

/** A server that answers every picture with a DDS filled with its number. */
function server(sent: number[][]) {
  globalThis.fetch = (async (_url: unknown, init: RequestInit) => {
    const body = new DataView(await (init.body as Blob).arrayBuffer()), count = body.getUint32(0, true);
    sent.push(Array.from({length: count}, (_, i) => body.getUint32(4+4*i, true)));
    return new Response(new Blob([Uint32Array.from([count, ...Array<number>(count).fill(148)]), ...Array.from({length: count}, (_, i) => dds(i+1))]));
  }) as unknown as typeof fetch;
}

test("pictures come back compressed under their own names, and one whose sides are no blocks of four stays as it is", async () => {
  const images: Textures = new Map([["a", picture(8, 4)], ["dot", picture(1, 1)], ["b", picture(16, 16)]]), sent: number[][] = [];
  server(sent);
  const {images: made, warning} = await compressed(images);
  expect(warning).toBeUndefined();
  expect(sent).toEqual([[images.get("a")!.length, images.get("b")!.length]]);
  expect([...made.keys()]).toEqual(["a", "dot", "b"]);
  expect([made.get("a")![9], made.get("b")![9]]).toEqual([1, 2]);
  expect(made.get("dot")).toBe(images.get("dot")!);
});

test("the server learns which pictures are leaves", async () => {
  const images: Textures = new Map([["leaf", picture(8, 4)], ["wall", picture(8, 8)], ["glass", picture(4, 4)]]), sent: number[][] = [];
  server(sent);
  const paint = (texture: string, rest: object) => ({material: {name: texture, texture, ...rest}});
  // Glass is blended, so it needs what lies between the two.
  const leaves = leavesOf([paint("leaf", {cutout: true}), paint("wall", {}), paint("glass", {cutout: true}), paint("glass", {transparent: true})]);
  expect([...leaves]).toEqual(["leaf"]);
  await compressed(images, leaves);
  expect(sent[0]).toEqual([(images.get("leaf")!.length|0x80000000)>>>0, images.get("wall")!.length, images.get("glass")!.length]);
});

test("without Map2Lap the export keeps its PNGs", async () => {
  const images: Textures = new Map([["a", picture(8, 4)]]);
  for (const answer of [() => Promise.reject(new TypeError("offline")), () => Promise.resolve(new Response("{}", {status: 500})), () => Promise.resolve(new Response("short"))]) {
    globalThis.fetch = answer as unknown as typeof fetch;
    const result = await compressed(images);
    expect(result.images).toBe(images);
    expect(result.warning).toContain("PNG");
  }
});

test("a compression failure keeps the PNGs and explains the server response", async () => {
  const images: Textures = new Map([["a", picture(8, 4)]]);
  const error = "Texture compression ran out of resources.";
  globalThis.fetch = (async () => Response.json({error}, {status: 500})) as unknown as typeof fetch;
  const result = await compressed(images);
  expect(result.images).toBe(images);
  expect(result.warning).toContain(error);
});

test("a track file names each picture by what it is", () => {
  const scene = trackScene({...add(blank(), [{x: 0, y: 0}, {x: 100, y: 0}]), looks: {gate: "none", pit: "none"}}, {models: {}, sheets: {}}, 2);
  const file = new TextDecoder().decode(kn5(scene.meshes.slice(0, 2), new Map([["road", dds(1)], ["ground", picture(4, 4)]])));
  expect(file).toContain("studio_road.dds");
  expect(file).toContain("studio_ground.png");
});

test("the picture of the land can always be compressed", () => {
  for (const [x1, z1] of [[830.4, 777.9], [3001, 2333], [100, 9001]]) {
    const {w, h, dx, dz} = groundGrid({x0: 0, z0: 0, x1, z1});
    expect([w%4, h%4]).toEqual([0, 0]);
    expect(Math.max(w, h)).toBeLessThanOrEqual(2048);
    expect(w*dx).toBeCloseTo(x1);
    expect(h*dz).toBeCloseTo(z1);
  }
});
