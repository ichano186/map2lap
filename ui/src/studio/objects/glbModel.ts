import {normals} from "../terrainSkin";
import type {Kit, Paint, Part} from "../model";

/** A model of the library on its way to a worker. metres: metres per unit of the file. anchor: the point of the file that stands on the
 * ground. solid: cars hit it. building: it gets a foundation on a slope. Without glb the library has no such model any more. */
export interface Guest {id: string; name: string; glb?: ArrayBuffer; metres: number; anchor: number[]; solid: boolean; building: boolean; vehicle?: boolean; vegetation?:boolean}
/** The name of a library model among the models of the Studio kit. */
export const guestKey = (id: string) => "own/"+id;

interface Document {
  scene?: number; scenes: {nodes?: number[]}[];
  nodes: {mesh?: number; children?: number[]; matrix?: number[]; translation?: number[]; rotation?: number[]; scale?: number[]}[];
  meshes: {primitives: {attributes: Record<string, number>; indices?: number; material?: number}[]}[];
  accessors: {bufferView: number; byteOffset?: number; componentType: number; count: number; normalized?: boolean}[];
  bufferViews: {byteOffset?: number; byteLength: number; byteStride?: number}[];
  materials?: {name?: string; extras?: {map2lapLamp?: boolean}; alphaMode?: string; emissiveFactor?: number[]; emissiveTexture?: {index: number};
    pbrMetallicRoughness?: {baseColorFactor?: number[]; baseColorTexture?: {index: number}}}[];
  textures?: {source: number}[]; images?: {bufferView?: number; uri?: string; mimeType?: string}[]; buffers: {uri?: string}[];
}
const KINDS = {5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array} as const;

function base64(uri: string) {
  const [head, data] = uri.split(",", 2);
  return {type: /data:([^;,]*)/.exec(head)?.[1] ?? "", bytes: Uint8Array.from(atob(data), c => c.charCodeAt(0))};
}

/** The library has checked the file: one buffer, plain triangles, no skins and no compression (app/modeldata.py). */
function open(glb: ArrayBuffer) {
  const view = new DataView(glb);
  if (view.getUint32(0, true) !== 0x46546c67) throw new Error("This is no GLB model.");
  const length = view.getUint32(12, true), document = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, length))) as Document;
  const inline = document.buffers[0].uri, binary = inline ? base64(inline).bytes : new Uint8Array(glb, 28+length, view.getUint32(20+length, true));
  const bytes = (i: number) => { const {byteOffset = 0, byteLength} = document.bufferViews[i]; return binary.subarray(byteOffset, byteOffset+byteLength); };
  function numbers(i: number, width: number) {
    const {bufferView, byteOffset = 0, componentType, count, normalized} = document.accessors[i], Kind = KINDS[componentType as keyof typeof KINDS];
    const size = Kind.BYTES_PER_ELEMENT, stride = document.bufferViews[bufferView].byteStride ?? size*width, source = bytes(bufferView), out = new Kind(count*width);
    const raw = new Uint8Array(out.buffer);
    // Rows are copied one by one, since the file does not have to lay them out for this kind of array.
    for (let k = 0; k < count; k++) raw.set(source.subarray(byteOffset+k*stride, byteOffset+k*stride+size*width), k*size*width);
    if (!normalized || out instanceof Float32Array) return out;
    const most = 2**(8*size-(componentType === 5120 || componentType === 5122 ? 1 : 0))-1;
    return Float32Array.from(out, v => Math.max(-1, v/most));
  }
  return {document, bytes, numbers};
}

type Matrix = number[]; // column-major, as in the file
const IDENTITY: Matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function local({matrix, translation: [x, y, z] = [0, 0, 0], rotation: [i, j, k, w] = [0, 0, 0, 1], scale: [a, b, c] = [1, 1, 1]}: Document["nodes"][number]): Matrix {
  if (matrix) return matrix;
  return [a*(1-2*(j*j+k*k)), a*2*(i*j+k*w), a*2*(i*k-j*w), 0, b*2*(i*j-k*w), b*(1-2*(i*i+k*k)), b*2*(j*k+i*w), 0,
    c*2*(i*k+j*w), c*2*(j*k-i*w), c*(1-2*(i*i+j*j)), 0, x, y, z, 1];
}
const times = (m: Matrix, n: Matrix) => IDENTITY.map((_, i) => [0, 1, 2, 3].reduce((sum, k) => sum+m[i%4+4*k]*n[4*(i>>2)+k], 0));

/** The picture and the colours of a material. Relief and gloss are left out, as in every other export of a library model (app/modelmesh.py). */
function paintOf(document: Document, key: string, index?: number): Paint {
  const material = index === undefined ? undefined : document.materials?.[index];
  if (!material) return {name: "Model", colour: [.8, .8, .8, 1]};
  const {baseColorFactor: colour = [1, 1, 1, 1], baseColorTexture: map} = material.pbrMetallicRoughness ?? {}, source = map && document.textures![map.index].source;
  const {alphaMode, emissiveFactor: glow} = material, lamp = material.emissiveTexture && document.textures![material.emissiveTexture.index].source;
  const paint: Paint = {name: material.name || "Model", colour: alphaMode === "BLEND" ? colour : [...colour.slice(0, 3), 1]};
  if (source !== undefined) {
    // AC only knows the picture, so a colour over it becomes a picture of its own.
    const dyed = colour.slice(0, 3).some(v => v < 1);
    paint.texture = key+"/"+source+(dyed ? "/"+colour.slice(0, 3).map(v => v.toFixed(3)).join("_") : "");
    paint.colour = [1, 1, 1, paint.colour![3]];
  }
  if (material.extras?.map2lapLamp) paint.night = {kind: "lamp"};
  if (alphaMode === "MASK") paint.cutout = true;
  if (alphaMode === "BLEND") paint.transparent = true;
  // Another picture just for the glow has no place in AC's materials. Its lamps would light the whole model.
  if (glow?.some(v => v > 0) && (lamp === undefined || lamp === source)) paint.emissive = glow;
  return paint;
}

/** Read a library model in metres around the point that stands on the ground, with one part per material. key names its pictures. dyes: the
 * pictures that still need their colour. middle: the centre of its box. Pure. */
export function readGlb(glb: ArrayBuffer, key: string, metres: number, anchor: readonly number[]) {
  const {document, bytes, numbers} = open(glb), pieces = new Map<number | undefined, {position: Float32Array; normal: Float32Array; uv: Float32Array; indices: Uint32Array}[]>();
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  const visit = (index: number, parent: Matrix) => {
    const node = document.nodes[index], m = times(parent, local(node));
    // Normals turn with the cofactors, which also hold for uneven scales. A mirrored node turns its faces around.
    const [a, b, c,, d, e, f,, g, h, i] = m, turn = [e*i-f*h, f*g-d*i, d*h-e*g, c*h-b*i, a*i-c*g, b*g-a*h, b*f-c*e, c*d-a*f, a*e-b*d];
    const mirrored = a*turn[0]+b*turn[1]+c*turn[2] < 0;
    for (const {attributes, indices: faces, material} of node.mesh === undefined ? [] : document.meshes[node.mesh].primitives) {
      const from = numbers(attributes.POSITION, 3), n = from.length/3, position = new Float32Array(3*n);
      for (let k = 0; k < 3*n; k += 3) for (let j = 0; j < 3; j++) {
        const v = (m[j]*from[k]+m[4+j]*from[k+1]+m[8+j]*from[k+2]+m[12+j]-anchor[j])*metres;
        position[k+j] = v; low[j] = Math.min(low[j], v); high[j] = Math.max(high[j], v);
      }
      const indices = faces === undefined ? Uint32Array.from({length: n}, (_, k) => k) : Uint32Array.from(numbers(faces, 1));
      if (mirrored) for (let k = 0; k < indices.length; k += 3) [indices[k+1], indices[k+2]] = [indices[k+2], indices[k+1]];
      let normal: Float32Array;
      if (attributes.NORMAL === undefined) normal = normals(position, indices);
      else {
        const was = numbers(attributes.NORMAL, 3), sign = mirrored ? -1 : 1;
        normal = new Float32Array(3*n);
        for (let k = 0; k < 3*n; k += 3) {
          const [x, y, z] = [0, 1, 2].map(j => sign*(turn[j]*was[k]+turn[3+j]*was[k+1]+turn[6+j]*was[k+2])), length = Math.hypot(x, y, z) || 1;
          normal[k] = x/length; normal[k+1] = y/length; normal[k+2] = z/length;
        }
      }
      const uv = attributes.TEXCOORD_0 === undefined ? new Float32Array(2*n) : Float32Array.from(numbers(attributes.TEXCOORD_0, 2));
      if (!pieces.has(material)) pieces.set(material, []);
      pieces.get(material)!.push({position, normal, uv, indices});
    }
    for (const child of node.children ?? []) visit(child, m);
  };
  for (const root of document.scenes[document.scene ?? 0].nodes ?? []) visit(root, IDENTITY);
  const parts = [...pieces].map(([material, list]): Part => {
    const join = (name: "position" | "normal" | "uv") => {
      const out = new Float32Array(list.reduce((n, p) => n+p[name].length, 0));
      let at = 0;
      for (const p of list) { out.set(p[name], at); at += p[name].length; }
      return out;
    };
    const indices = new Uint32Array(list.reduce((n, p) => n+p.indices.length, 0));
    let at = 0, first = 0;
    for (const p of list) { for (const i of p.indices) indices[at++] = first+i; first += p.position.length/3; }
    return {position: join("position"), normal: join("normal"), uv: join("uv"), indices, material: paintOf(document, key, material)};
  });
  const sheets: Record<string, Blob> = {}, dyes: Record<string, number[]> = {};
  for (const {material} of parts) if (material.texture) {
    const [source, dye] = material.texture.slice(key.length+1).split("/"), image = document.images![+source];
    const {type, bytes: data} = image.uri ? base64(image.uri) : {type: image.mimeType ?? "", bytes: bytes(image.bufferView!)};
    sheets[material.texture] = new Blob([data.slice()], {type});
    if (dye) dyes[material.texture] = dye.split("_").map(Number);
  }
  return {parts, sheets, dyes, size: low.map((v, i) => high[i]-v), middle: low.map((v, i) => (high[i]+v)/2), bottom: low[1]};
}

/** Multiply a picture by a linear colour, as the material of the file does. */
async function dyed(sheet: Blob, colour: number[]) {
  const image = await createImageBitmap(sheet, {premultiplyAlpha: "none"}), g = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
  g.drawImage(image, 0, 0);
  image.close();
  const picture = g.getImageData(0, 0, g.canvas.width, g.canvas.height), gain = colour.map(v => v**(1/2.2));
  for (let i = 0; i < picture.data.length; i += 4) for (let j = 0; j < 3; j++) picture.data[i+j] *= gain[j];
  g.putImageData(picture, 0, 0);
  return g.canvas.convertToBlob({type: "image/png"});
}

/** A box of two metres in the place of a model that is gone. */
function box(): Part {
  const position: number[] = [], normal: number[] = [], indices: number[] = [];
  for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) {
    const n = position.length/3;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = [0, 0, 0], q = [0, 0, 0];
      p[axis] = q[axis] = side; p[(axis+1)%3] = u*side; p[(axis+2)%3] = v;
      position.push(p[0], p[1]+1, p[2]); normal.push(...q);
    }
    indices.push(n, n+1, n+2, n, n+2, n+3);
  }
  return {position: Float32Array.from(position), normal: Float32Array.from(normal), uv: new Float32Array(48), indices: Uint32Array.from(indices),
    material: {name: "Missing model", colour: [.8, .1, .45, 1]}};
}

/** Take a library model into the kit, so that it is drawn and exported like a model of a design. */
export async function admit(kit: Kit, {id, name, glb, metres, anchor, solid, building, vehicle, vegetation}: Guest) {
  const key = guestKey(id), {parts, sheets, dyes, ...shape} = glb ? readGlb(glb, key, metres, anchor)
    : {parts: [box()], sheets: {} as Record<string, Blob>, dyes: {}, size: [2, 2, 2], middle: [0, 1, 0], bottom: 0};
  for (const [sheet, colour] of Object.entries(dyes)) sheets[sheet] = await dyed(sheets[sheet], colour);
  Object.assign(kit.sheets, sheets);
  kit.models[key] = {...shape, size: shape.size as [number, number, number], parts: [], ready: parts, guest: {name, solid, building, vehicle, vegetation, missing: !glb}};
}
