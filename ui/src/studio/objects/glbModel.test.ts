import {expect, test} from "bun:test";
import {existsSync, readdirSync, readFileSync} from "node:fs";
import {join} from "node:path";
import {admit, guestKey, readGlb, type Guest} from "./glbModel";
import type {Kit, Part} from "../model";

/** One right-angled triangle that faces up, as a GLB. */
function glb({node = {}, nodes, material, indices, normal = false, images}: {node?: object; nodes?: object[]; material?: object; indices?: Uint8Array | Uint16Array | Uint32Array; normal?: boolean; images?: boolean} = {}) {
  const position = Float32Array.of(0, 1, 0, 0, 1, 2, 4, 1, 0), uv = Float32Array.of(0, 0, 0, -3.5, 7, 0), up = Float32Array.of(0, 1, 0, 0, 1, 0, 0, 1, 0);
  const chunks: Uint8Array[] = [], bufferViews: object[] = [], accessors: object[] = [];
  let size = 0;
  const raw = (data: Uint8Array) => {
    bufferViews.push({buffer: 0, byteOffset: size, byteLength: data.length});
    const padded = new Uint8Array(Math.ceil(data.length/4)*4);
    padded.set(data); chunks.push(padded); size += padded.length;
    return bufferViews.length-1;
  };
  const put = (data: Float32Array | Uint8Array | Uint16Array | Uint32Array, type: string, componentType: number) =>
    accessors.push({bufferView: raw(new Uint8Array(data.buffer, data.byteOffset, data.byteLength)), componentType, type, count: data.length/({SCALAR: 1, VEC2: 2, VEC3: 3} as Record<string, number>)[type]})-1;
  const attributes = {POSITION: put(position, "VEC3", 5126), TEXCOORD_0: put(uv, "VEC2", 5126), ...normal && {NORMAL: put(up, "VEC3", 5126)}};
  const primitive = {attributes, ...indices && {indices: put(indices, "SCALAR", {1: 5121, 2: 5123, 4: 5125}[indices.BYTES_PER_ELEMENT]!)}, ...material && {material: 0}};
  const document = {asset: {version: "2.0"}, scene: 0, scenes: [{nodes: [0]}], nodes: nodes ?? [{mesh: 0, ...node}], meshes: [{primitives: [primitive]}],
    ...material && {materials: [material]}, ...images && {textures: [{source: 0}], images: [{bufferView: raw(Uint8Array.of(1, 2, 3)), mimeType: "image/png"}]}, buffers: [{byteLength: 0}], bufferViews, accessors};
  document.buffers[0].byteLength = size;
  let text = JSON.stringify(document);
  text = text.padEnd(Math.ceil(text.length/4)*4);
  const out = new Uint8Array(28+text.length+size), view = new DataView(out.buffer);
  [0x46546c67, 2, out.length, text.length, 0x4e4f534a].forEach((v, i) => view.setUint32(4*i, v, true));
  out.set(new TextEncoder().encode(text), 20);
  view.setUint32(20+text.length, size, true); view.setUint32(24+text.length, 0x004e4942, true);
  let offset = 28+text.length;
  for (const c of chunks) { out.set(c, offset); offset += c.length; }
  return out.buffer;
}
const read = (raw: ArrayBuffer, metres = 1, anchor = [0, 0, 0]) => readGlb(raw, "own/x", metres, anchor);
const corners = ({position, indices}: Part) => [...indices].map(i => [...position.subarray(3*i, 3*i+3)].map(v => +v.toFixed(4)));
/** Direction that the first face looks in, by the order of its corners. */
const facing = (part: Part) => {
  const [a, b, c] = corners(part), [x, y, z] = [0, 1, 2].map(i => b[i]-a[i]), [u, v, w] = [0, 1, 2].map(i => c[i]-a[i]);
  return Math.sign(z*u-x*w) + 0*(y+v);
};

test("a model stands with its anchor at the origin, in metres and with the places of its nodes", () => {
  const {parts, size, bottom} = read(glb({nodes: [{children: [1], translation: [10, 0, 0]}, {mesh: 0, scale: [2, 1, 1]}]}), .5, [10, 1, 0]);
  expect(corners(parts[0])).toEqual([[0, 0, 0], [0, 0, 1], [4, 0, 0]]);
  expect(size).toEqual([4, 0, 1]);
  expect(bottom).toBe(0);
  // Texture coordinates may repeat a picture.
  expect([...parts[0].uv]).toEqual([0, 0, 0, -3.5, 7, 0]);
});

test("the size counts from the anchor, so that a box around it holds the whole model", () => {
  const {middle, size} = read(glb());
  expect(size).toEqual([4, 0, 2]);
  expect(middle).toEqual([2, 1, 1]);
});

test("a mirrored node keeps its faces and normals outward", () => {
  for (const normal of [true, false]) {
    const plain = read(glb({normal})).parts[0], turned = read(glb({normal, node: {scale: [-1, 1, 1]}})).parts[0];
    expect(facing(plain)).toBe(1);
    expect(facing(turned)).toBe(1);
    for (const part of [plain, turned]) expect([...part.normal].map(v => Math.round(v)+0)).toEqual([0, 1, 0, 0, 1, 0, 0, 1, 0]);
  }
});

test("all kinds of indices are read, and faces without any", () => {
  const plain = corners(read(glb()).parts[0]);
  for (const Kind of [Uint8Array, Uint16Array, Uint32Array]) expect(corners(read(glb({indices: Kind.of(0, 1, 2)})).parts[0])).toEqual(plain);
});

test("colours, cutouts, glass and glow become paints", () => {
  const paint = (material: object, images = false) => read(glb({material, images})).parts[0].material;
  expect(paint({name: "Wall", pbrMetallicRoughness: {baseColorFactor: [.5, .25, 0, 1]}})).toMatchObject({name: "Wall", colour: [.5, .25, 0, 1]});
  expect(paint({alphaMode: "BLEND", pbrMetallicRoughness: {baseColorFactor: [1, 1, 1, .3]}})).toMatchObject({transparent: true, colour: [1, 1, 1, .3]});
  expect(paint({alphaMode: "MASK"}).cutout).toBe(true);
  expect(paint({name: "lamp_glass", extras: {map2lapLamp: true}}).night).toEqual({kind: "lamp"});
  expect(paint({emissiveFactor: [1, .5, 0]}).emissive).toEqual([1, .5, 0]);
  expect(paint({emissiveFactor: [0, 0, 0]}).emissive).toBeUndefined();
  const picture = read(glb({material: {pbrMetallicRoughness: {baseColorTexture: {index: 0}}}, images: true}));
  expect(picture.parts[0].material.texture).toBe("own/x/0");
  expect(picture.sheets["own/x/0"].type).toBe("image/png");
  expect(picture.sheets["own/x/0"].size).toBe(3);
});

const guest = (more: Partial<Guest> = {}): Guest => ({id: "x", name: "House", metres: 1, anchor: [0, 0, 0], solid: true, building: true, ...more});

test("a model joins the kit under a name of its own, and one that is gone is a box", async () => {
  const kit: Kit = {models: {}, sheets: {}};
  await admit(kit, guest({glb: glb()}));
  await admit(kit, guest({id: "y", name: "Gone"}));
  await admit(kit, guest({id: "car", vehicle: true, building: false, glb: glb()}));
  expect(kit.models[guestKey("car")].guest?.vehicle).toBe(true);
  expect(kit.models[guestKey("x")]).toMatchObject({size: [4, 0, 2], guest: {name: "House", solid: true, building: true, missing: false}});
  expect(kit.models[guestKey("y")]).toMatchObject({guest: {name: "Gone", missing: true}});
  expect(kit.models[guestKey("y")].ready![0].indices).toHaveLength(36);
});

const shipped = join(import.meta.dirname, "../../../../assets/library/objects");
test.skipIf(!existsSync(shipped))("every shipped model is read with all its faces", () => {
  let models = 0;
  for (const id of readdirSync(shipped)) {
    const path = join(shipped, id, "original/model.glb");
    if (!existsSync(path)) continue;
    const {metres_per_unit: metres, anchor, geometry} = JSON.parse(readFileSync(join(shipped, id, "asset.json"), "utf8")) as {metres_per_unit: number; anchor: number[]; geometry: {triangles: number; primitives: number; instances: number; bounds: number[][]}};
    const {parts, size} = readGlb(new Uint8Array(readFileSync(path)).buffer, id, metres, anchor);
    expect(parts.every(p => p.position.every(Number.isFinite) && p.normal.every(Number.isFinite)), id).toBe(true);
    [0, 1, 2].forEach(i => expect(size[i], id).toBeCloseTo((geometry.bounds[1][i]-geometry.bounds[0][i])*metres, 2));
    // The library also counts meshes that the scene of the file leaves out.
    if (geometry.primitives === 1 && geometry.instances === 1) expect(parts[0].indices.length/3, id).toBe(geometry.triangles);
    models++;
  }
  expect(models).toBeGreaterThan(50);
});
