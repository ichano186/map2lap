import {expect, test} from "bun:test";
import {add, blank} from "../layout";
import {decode, validate} from "../project";
import {groundMask} from "./mask";
import {groundCover, layStroke, MAX_TEXTURES, paletteOf, reliefOf, sheetOf, STARTERS, textureOf, validGround, type GroundStroke} from "./strokes";
import {shader} from "../export/kn5";
import {trackScene} from "../export/scene";
import {bakePiece, refined, splitGround, type GroundGrid} from "./pieces";
import {bakeAll} from "./bake";

const [meadow, soil, stones] = STARTERS;
const stroke = (value: Partial<GroundStroke>): GroundStroke => ({texture: meadow, size: 10, strength: 1, soft: .5, path: [[0, 0]], ...value});
const three = STARTERS;
/** Any other texture of the library. */
const id = (i: number) => i.toString(16).padStart(64, "0");
const spot = (strokes: GroundStroke[], x: number, z: number) => [...groundCover(strokes, three, {x: x-.05, z: z-.05, dx: .1, dz: .1, w: 1, h: 1}) ?? [0, 0, 0]];

test("texture and eraser strokes reach 100 metres across and round-trip", () => {
  const paint = stroke({size: 100, soft: 0}), erase = {...paint, texture: null};
  expect(decode(JSON.stringify({...blank(), ground: [paint, erase]})).ground).toEqual([paint, erase]);
  expect(validGround([{...paint, size: 100.5}])).toBe(false);
  expect(spot([paint], 49, 0)[0]).toBe(255);
  expect(spot([paint], 51, 0)[0]).toBe(0);
  expect(spot([paint, erase], 49, 0)[0]).toBe(0);
});

test("a stroke is full in its middle, soft at its rim and gone behind it", () => {
  const line = [stroke({path: [[0, 0], [20, 0]]})];
  expect(spot(line, 10, 0)).toEqual([255, 0, 0]);
  expect(spot(line, 10, 3.75)[0]).toBeGreaterThan(100);
  expect(spot(line, 10, 3.75)[0]).toBeLessThan(155);
  expect(groundCover(line, three, {x: 9, z: 6, dx: .1, dz: .1, w: 4, h: 4})).toBeNull();
});

test("crossing itself makes a stroke no stronger, a second one lies over the first and the eraser takes both away", () => {
  const loop = stroke({strength: .5, path: [[-5, 0], [5, 0], [0, 5], [0, -5]]});
  expect(Math.abs(spot([loop], 0, 0)[0]-128)).toBeLessThan(2);
  const over = spot([stroke({}), stroke({texture: stones, strength: .5})], 0, 0);
  expect(Math.abs(over[0]-128)).toBeLessThan(2);
  expect(Math.abs(over[2]-128)).toBeLessThan(2);
  expect(spot([stroke({}), stroke({texture: stones}), stroke({texture: null})], 0, 0)).toEqual([0, 0, 0]);
});

const mixed = (patch: number, mix = [meadow, soil, stones]): GroundStroke => stroke({texture: mix[0], mix, patch, size: 60, soft: 0});
test("a mix lays its textures in natural patches of about the wanted size, each with a fair part of the ground", () => {
  const side = 400, raster = {x: -20, z: -20, dx: .1, dz: .1, w: side, h: side}, sharesOf = (s: GroundStroke) => groundCover([s], three, raster)!;
  for (const patch of [2, 6]) {
    const cover = sharesOf(mixed(patch)), all = [0, 0, 0];
    let clear = 0, changes = 0;
    const best = (i: number) => [0, 1, 2].reduce((a, c) => cover[3*i+c] > cover[3*i+a] ? c : a, 0);
    for (let i = 0; i < side*side; i++) {
      const sum = cover[3*i]+cover[3*i+1]+cover[3*i+2];
      expect(Math.abs(sum-255)).toBeLessThan(3);
      all[best(i)]++;
      if (cover[3*i+best(i)] > 200) clear++;
      if (i%side && best(i) !== best(i-1)) changes++;
    }
    for (const n of all) expect(n/(side*side)).toBeGreaterThan(.18);
    // Patches, not a mush of everything.
    expect(clear/(side*side)).toBeGreaterThan(.6);
    const metres = side*side*.1/changes;
    expect(metres).toBeGreaterThan(patch*.4);
    expect(metres).toBeLessThan(patch*2);
  }
  // The same place shows the same patch, whatever the stroke, the order of its textures and the picture's own pixels.
  const other = groundCover([{...mixed(6, [stones, meadow, soil]), path: [[5, 3], [8, -4]]}], three, {...raster, x: -2, z: -2, w: 40, h: 40})!, first = sharesOf(mixed(6));
  for (let j = 0; j < 40; j++) for (let i = 0; i < 40; i++) for (let c = 0; c < 3; c++) expect(Math.abs(other[3*(j*40+i)+c]-first[3*((j+180)*side+i+180)+c])).toBeLessThan(3);
});

test("a mix fades like any stroke, counts all of its textures and is refused when it is broken", () => {
  const half = groundCover([{...mixed(4), strength: .5}], three, {x: 0, z: 0, dx: 1, dz: 1, w: 9, h: 9})!;
  for (let i = 0; i < 81; i++) expect(Math.abs(half[3*i]+half[3*i+1]+half[3*i+2]-127.5)).toBeLessThan(3);
  expect(paletteOf([mixed(4)])).toEqual([meadow, soil, stones]);
  const plan = {...add(blank(), [{x: 0, y: 0}, {x: 100, y: 0}]), ground: [mixed(4)]};
  expect(decode(JSON.stringify(plan)).ground).toEqual(plan.ground);
  for (const bad of [{mix: [meadow]}, {mix: [meadow, meadow]}, {mix: [soil, stones]}, {mix: [meadow, soil, stones, id(1)]}, {mix: [meadow, "x"]}, {patch: 0}, {patch: undefined}, {texture: null}]) {
    expect(() => validate({...plan, ground: [{...mixed(4), ...bad}]})).toThrow();
  }
});

/** Level ground of 200 m with a corner every five metres. */
function land(weights?: (x: number, z: number) => number[]) {
  const n = 41, position: number[] = [], indices: number[] = [], all: number[] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    position.push(5*i-100, 0, 5*j-100);
    if (weights) all.push(...weights(5*i-100, 5*j-100));
    if (i < n-1 && j < n-1) { const a = j*n+i; indices.push(a, a+n, a+1, a+1, a+n, a+n+1); }
  }
  return {position: Float32Array.from(position), normal: Float32Array.from(position.map((_, i) => i%3 === 1 ? 1 : 0)), indices: Uint32Array.from(indices),
    ...weights && {weights: Float32Array.from(all)}};
}
const grid: GroundGrid = {x0: -100, z0: -100, dx: .5, dz: .5, w: 400, h: 400};
const faces = (t: ArrayLike<number>) => { const out: string[] = []; for (let i = 0; i < t.length; i += 3) out.push([t[i], t[i+1], t[i+2]].join()); return out; };

test("the painted and uncovered triangles carry exactly their original tyre surfaces", () => {
  const top = land(), grip = Uint8Array.from({length: top.indices.length/3}, (_, i) => i%3);
  const {rest, restGrip, pieces} = splitGround({...top, grip}, [stroke({path: [[-80, -80], [-60, -80]]})], grid);
  const original = new Map(faces(top.indices).map((face, i) => [face, grip[i]]));
  for (const part of [{indices: rest, grip: restGrip}, ...pieces])
    expect(part.grip).toEqual(Uint8Array.from(faces(part.indices), key => original.get(key)!));
});

test("only painted ground is taken out, and every face stays exactly once", () => {
  const top = land(), {rest, pieces} = splitGround(top, [stroke({path: [[-80, -80], [-60, -80]]})], grid);
  expect(pieces.length).toBeGreaterThan(0);
  expect(rest.length).toBeGreaterThan(top.indices.length/2);
  expect([...faces(rest), ...pieces.flatMap(p => faces(p.indices))].sort()).toEqual(faces(top.indices).sort());
  expect(splitGround(top, undefined, grid).pieces).toEqual([]);
});

test("ground with more than four textures falls into smaller pieces until each has four", () => {
  // Four kinds of land in four strips, and all three paints far apart from each other.
  const top = land(x => [0, 1, 2, 3].map(k => Number(k === Math.min(3, Math.floor((x+100)/50)))));
  const paints = [stroke({size: 6, path: [[-60, 10]]}), stroke({texture: soil, size: 6, path: [[-20, 10]]}), stroke({texture: stones, size: 6, path: [[-60, 40]]}),
    stroke({size: 6, path: [[-20, 40]]}), stroke({texture: stones, size: 6, path: [[-45, 25]]})];
  const {pieces} = splitGround(top, paints, grid);
  expect(pieces.every(p => p.slots.length <= 4 && !p.dropped)).toBe(true);
  expect(new Set(pieces.flatMap(p => p.slots)).size).toBeGreaterThan(4);
});

test("a mix on plain land always fits into the four textures of a piece", () => {
  const {pieces, palette} = splitGround(land(), [mixed(3)], grid);
  expect(palette).toHaveLength(3);
  expect(pieces.length).toBeGreaterThan(0);
  for (const {slots, dropped} of pieces) { expect(slots.length).toBeLessThanOrEqual(4); expect(dropped).toBe(false); }
});

test("only faces under the brush leave the land, and wide paint of few textures stays in few pieces", () => {
  const top = land(), line = stroke({size: 8, path: [[-80, -70], [70, 80]]}), {pieces} = splitGround(top, [line], grid), p = top.position;
  // A face of five metres reaches at most seven past the brush.
  for (const k of pieces.flatMap(q => [...q.indices])) expect(Math.abs(p[3*k+2]-p[3*k]-10)/Math.SQRT2).toBeLessThan(4+7.2);
  // The squares round a thin line follow it, so most of the land has no picture.
  expect(pieces.reduce((sum, q) => sum+q.width*q.height, 0)).toBeLessThan(.6*200*200);
  const wide = splitGround(top, [stroke({size: 80, soft: 0, path: [[-100, -70], [100, -70], [100, 0], [-100, 0], [-100, 70], [100, 70]]})], grid);
  expect(wide.rest).toHaveLength(0);
  expect(wide.pieces.length).toBeLessThanOrEqual(4);
});

test("a large face with five textures is cut through until each piece has four, together with its neighbours", () => {
  // Four squares of a hundred metres, each of two faces.
  const position: number[] = [], indices: number[] = [], n = 3;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) position.push(100*i-100, 10*i+5*j, 100*j-100);
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const a = j*n+i; indices.push(a, a+n, a+1, a+1, a+n, a+n+1); }
  const count = n*n, top = {grip: Uint8Array.of(1, 2, 0, 0, 0, 0, 0, 0), position: Float32Array.from(position), normal: Float32Array.from({length: 3*count}, (_, i) => i%3 === 1 ? 1 : 0), indices: Uint32Array.from(indices),
    uv: Float32Array.from({length: 2*count}, (_, i) => position[3*(i >> 1)+(i%2 ? 2 : 0)]/200+.5), material: {name: "Landscape"}};
  const paints = [meadow, soil, stones, id(1), id(2)].map((texture, k) => stroke({texture, size: 6, soft: 0, path: [[-88+14*k, -90]]}));
  expect(splitGround(top, paints, grid).pieces.some(p => p.dropped)).toBe(true);
  const {part: fine, shown} = refined(top, paints), made = splitGround(fine, paints, grid, shown), {pieces, rest} = made, p = fine.position;
  expect(fine.grip).toHaveLength(fine.indices.length/3);
  expect(fine.grip.filter(g => g===1).length).toBeGreaterThan(1);
  // Looked at face by face as they were cut, or all at the end.
  expect(made).toEqual(splitGround(fine, paints, grid));
  expect(pieces.some(q => q.dropped)).toBe(false);
  expect(new Set(pieces.flatMap(q => q.slots)).size).toBe(6);
  // The corners that were there stay, the new ones lie on the old faces, and only the edges at the rim have one face.
  expect(p.subarray(0, top.position.length)).toEqual(top.position);
  for (let k = 0; k < p.length; k += 3) { expect(p[k+1]).toBeCloseTo((p[k]+100)/10+(p[k+2]+100)/20, 3); expect(fine.uv[2*k/3]).toBeCloseTo(p[k]/200+.5, 4); }
  const edges = new Map<string, number>(), t = [...rest, ...pieces.flatMap(q => [...q.indices])];
  let area = 0;
  for (let f = 0; f < t.length; f += 3) {
    const [a, b, c] = [3*t[f], 3*t[f+1], 3*t[f+2]], turn = (p[b]-p[a])*(p[c+2]-p[a+2])-(p[c]-p[a])*(p[b+2]-p[a+2]);
    expect(turn).toBeLessThan(0);
    area -= turn/2;
    for (let k = 0; k < 3; k++) { const e = [t[f+k], t[f+(k+1)%3]].sort((a, b) => a-b).join(); edges.set(e, (edges.get(e) ?? 0)+1); }
  }
  expect(area).toBeCloseTo(200*200, 0);
  expect([...edges.values()].filter(v => v === 1)).toHaveLength(8);
  expect(Math.max(...edges.values())).toBe(2);
  // Land with four textures at most stays as it is.
  expect(refined(top, paints.slice(0, 3)).part).toBe(top);
});

test("many textures that meet everywhere share pieces instead of making small ones", () => {
  // Paths of eight textures side by side and across each other, as a mix brush leaves them.
  const ids = [meadow, soil, stones, ...[1, 2, 3, 4, 5].map(id)], paints = Array.from({length: 24}, (_, k) => stroke({texture: ids[k%8], size: 3, soft: 0,
    path: k%2 ? [[-95, -90+8*k], [95, -90+8*k]] : [[-90+8*k, -95], [-90+8*k, 95]]}));
  const {part, shown} = refined({...land(), uv: new Float32Array(2*41*41), material: {name: "Landscape"}}, paints), {pieces} = splitGround(part, paints, grid, shown);
  expect(pieces.every(q => q.slots.length <= 4)).toBe(true);
  expect(pieces.length).toBeLessThan(80);
});

test("several workers draw the same pictures as one, in the same order", async () => {
  const strokes = [stroke({size: 12, path: [[-90, -90], [90, 90]]}), stroke({texture: soil, size: 12, path: [[90, -90], [-90, 90]]})];
  const {pieces, palette} = splitGround(land(() => [1, 1, 0, 0]), strokes, grid), many = Array.from({length: 5}, () => pieces).flat();
  // Every place has a colour and a kind of land of its own, so a worker that reads beside its part shows it.
  const pixels = Uint8ClampedArray.from({length: 400*400*4}, (_, i) => (i*7919+(i >> 11)*31)%251), mask = Uint8Array.from({length: 400*400*4}, (_, i) => i%4 ? i%4 === 1 ? 255-(i*13 >> 5)%256 : 0 : ((i+1)*13 >> 5)%256);
  let done = 0;
  const job = {strokes, palette, grid, pixels, mask}, alone = await bakeAll(many, job, () => {}), start = () => new Worker(new URL("../helper.worker.ts", import.meta.url).href);
  expect(alone).toHaveLength(many.length);
  expect(await bakeAll(many, job, () => done++, {start, cores: 3})).toEqual(alone);
  expect(done).toBe(many.length);
  // One that cannot start leaves its work to this one.
  expect(await bakeAll(many, job, () => {}, {start: () => { throw new Error("blocked"); }, cores: 3})).toEqual(alone);
});

test("the shares have a pixel every 25 cm, and the light over scans has the pixels of the land", () => {
  const strokes = [stroke({size: 12, soft: 0, path: [[10, 10]]})], {pieces: [piece], palette} = splitGround(land(() => [1, 0, 0, 0]), strokes, grid);
  const pixels = new Uint8ClampedArray(400*400*4), mask = new Uint8Array(400*400*4);
  for (let i = 0; i < mask.length; i += 4) { mask[i] = 255; pixels[i] = i/4%400%251; pixels[i+3] = 255; }
  const {w, h, lw, lh, light} = bakePiece(piece, strokes, palette, grid, pixels, mask);
  expect([w/piece.width, h/piece.height, lw, lh]).toEqual([4, 4, piece.cols, piece.rows]);
  // Compressed pictures have whole blocks of four pixels.
  expect([w%4, h%4, lw%4, lh%4]).toEqual([0, 0, 0, 0]);
  for (let i = 0; i < lw; i++) expect(light[4*((piece.left+i)%lw)]).toBe((piece.left+i)%251);
});

test("a baked piece keeps the land beside the paint and lies in the same phase as its surroundings", () => {
  const top = land(() => [1, 0, 0, 0]), {pieces: [piece], palette} = splitGround(top, [stroke({size: 12, soft: 0, path: [[10, 10]]})], grid);
  const mask = new Uint8Array(400*400*4), pixels = new Uint8ClampedArray(400*400*4).fill(200);
  for (let i = 0; i < mask.length; i += 4) mask[i] = 255;
  const baked = bakePiece(piece, [stroke({size: 12, soft: 0, path: [[10, 10]]})], palette, grid, pixels, mask);
  // What the shader reads at a place: the picture repeats with the size of the piece, counted from the corner of the land.
  const read = (x: number, z: number) => {
    const u = (x-grid.x0)/piece.width, v = (z-grid.z0)/piece.height, i = Math.floor((u-Math.floor(u))*baked.w), j = Math.floor((v-Math.floor(v))*baked.h);
    return Object.fromEntries(piece.slots.map((slot, k) => [slot, baked.mask[4*(j*baked.w+i)+k]]));
  };
  expect(read(10, 10)).toEqual({0: 0, 4: 255});
  expect(read(10, 17)).toEqual({0: 255, 4: 0});
  for (let i = 0; i < baked.mask.length; i += 4) if (baked.mask[i]+baked.mask[i+1]+baked.mask[i+2]+baked.mask[i+3] !== 255) throw new Error("Weights do not add up");
});

test("a layout file keeps its painted ground and refuses a broken one", () => {
  const plan = add(blank(), [{x: 0, y: 0}, {x: 50, y: 0}]);
  expect(validate({...plan, ground: [stroke({}), stroke({texture: null})]}).ground).toHaveLength(2);
  for (const bad of [stroke({size: 0}), stroke({path: []}), stroke({texture: "lava"}), stroke({path: [[NaN, 0]]}), stroke({strength: 2})]) {
    expect(() => validate({...plan, ground: [bad]})).toThrow();
  }
  const every = Array.from({length: MAX_TEXTURES+1}, (_, i) => stroke({texture: id(i)}));
  expect(validate({...plan, ground: every.slice(0, MAX_TEXTURES)}).ground).toHaveLength(MAX_TEXTURES);
  expect(() => validate({...plan, ground: every})).toThrow();
});

test("the export gives every painted piece its own pictures and the library's scans, and Blender the land as it is", () => {
  const plan = {...add(blank(), [{x: 0, y: 0}, {x: 300, y: 0}]), looks: {gate: "none" as const, pit: "none" as const}, ground: [stroke({size: 12, path: [[100, 20], [140, 20]]}), stroke({texture: stones, size: 6, path: [[120, -20]]})]};
  const scan = (across: number, along = across, normal?: Blob) => ({repeat: [across, along] as [number, number], colour: new Blob(), normal});
  const kit = {models: {}, sheets: {}, paints: {[meadow]: scan(2, 1, new Blob()), [stones]: scan(1.6)}}, ac = trackScene(plan, kit, 2), bare = trackScene({...plan, ground: undefined}, kit, 2);
  const [rest, ...parts] = ac.meshes[1].parts, triangles = (list: typeof parts) => list.reduce((n, p) => n+p.indices.length, 0);
  expect(parts.length).toBeGreaterThan(0);
  expect(triangles([rest, ...parts])).toBe(bare.meshes[1].parts[0].indices.length);
  const maps = shader(parts[0].material).maps, names = parts.flatMap(p => Object.values(shader(p.material).maps));
  expect(maps.txMask).toBe("paint_mask_0");
  expect(maps.txDiffuse).toBe("paint_ground_0");
  for (const name of ["paint_white", sheetOf(meadow), sheetOf(meadow)+"_nm", sheetOf(stones)]) expect(names).toContain(name);
  expect(names).not.toContain(sheetOf(stones)+"_nm");
  // One repeat of the meadow covers two metres by one.
  const {layers} = parts[0].material, slot = layers!.tiles.findIndex(t => t.texture === sheetOf(meadow));
  const mult = shader(parts[0].material).props["mult"+"RGBA"[slot]] as number[];
  expect(mult[1]).toBeCloseTo(layers!.width/2);
  expect(mult[2]).toBeCloseTo(layers!.height);
  expect(trackScene(plan, kit, 2, "glb").meshes[1].parts).toHaveLength(bare.meshes[1].parts.length);
});

test("a texture that the Library no longer has stops the export only where it still shows", () => {
  const plan = {...add(blank(), [{x: 0, y: 0}, {x: 300, y: 0}]), looks: {gate: "none" as const, pit: "none" as const}}, gone = id(7);
  const kit = {models: {}, sheets: {}, paints: {[meadow]: {repeat: [2, 2] as [number, number], colour: new Blob()}}};
  const built = (...ground: GroundStroke[]) => trackScene({...plan, ground}, kit, 2);
  const lost = stroke({texture: gone, size: 10, path: [[100, 30]]}), wiped = stroke({texture: null, size: 40, strength: 1, soft: 0, path: [[100, 30]]});
  expect(() => built(lost)).toThrow("A painted texture could not be read");
  expect(built(lost, wiped).painted).toBeUndefined();
  // An eraser that leaves a trace nobody sees, with another texture painted over it.
  const faint = Array.from({length: 6}, () => stroke({texture: null, size: 40, strength: .6, soft: 0, path: [[100, 30]]}));
  expect(built(lost, ...faint, stroke({texture: meadow, size: 20, strength: .5, soft: 0, path: [[100, 30]]})).painted?.pieces.length).toBeGreaterThan(0);
});

test("paint covers the runoff too and keeps its grip, and road, shoulder and kerb stay as they are", () => {
  const bare = {...add(blank(), [{x: 0, y: 0}, {x: 300, y: 0}]), looks: {gate: "none" as const, pit: "none" as const}};
  bare.nodes[0].edges = {right: {surface: "gravel", width: 20, shoulder: 2, kerb: true}, left: {surface: "asphalt", width: 12}};
  const plan = {...bare, ground: [stroke({size: 6, path: [[100, 14], [130, 14]]}), stroke({texture: stones, size: 80, path: [[200, 0]]})]};
  const kit = {models: {}, sheets: {}, paints: {[meadow]: {repeat: [2, 2] as [number, number], colour: new Blob()}, [stones]: {repeat: [2, 2] as [number, number], colour: new Blob()}}};
  const ac = trackScene(plan, kit, 2), plain = trackScene(bare, kit, 2), count = (m: typeof ac.meshes[number]) => m.parts.reduce((n, p) => n+p.indices.length, 0);
  expect(ac.meshes.map(m => m.name)).toEqual(plain.meshes.map(m => m.name));
  ac.meshes.forEach((mesh, i) => { if (i > 1) { expect(count(mesh)).toBe(count(plain.meshes[i])); expect(mesh.surface === plain.meshes[i].surface).toBe(true); } });
  const layered = ac.meshes.slice(2).filter(m => m.parts.some(p => p.material.layers));
  expect(layered.map(m => m.name).sort()).toEqual(["asphalt_left", "gravel_right"]);
  const gravel = ac.meshes.find(m => m.name === "gravel_right")!, own = plain.meshes.find(m => m.name === "gravel_right")!.parts[0].material;
  // Unpainted runoff runs through the same shader, so no seam shows where the paint begins.
  for (const {material, position, uv} of gravel.parts) {
    const {tiles, width, height} = material.layers!, slot = tiles.findIndex(t => t.texture === own.texture);
    if (slot >= 0) for (let i = 0; i < position.length/3; i += 7) {
      expect(uv[2*i]*width/tiles[slot].metres).toBeCloseTo((position[3*i]-ac.bounds.x0)/tiles[slot].metres, 2);
      expect(uv[2*i+1]*height).toBeCloseTo(position[3*i+2]-ac.bounds.z0, 2);
    }
  }
  expect(gravel.parts.flatMap(p => p.material.layers!.tiles.map(t => t.texture))).toContain(sheetOf(meadow));
  expect(ac.rims!.pieces.length).toBeGreaterThan(1);
  // Blender has no paint.
  expect(trackScene(plan, kit, 2, "glb").rims).toBeUndefined();
});

test("a piece of runoff keeps its own scan at full brightness beside the paint", () => {
  const strokes = [stroke({size: 12, soft: 0, path: [[10, 10]]})], {pieces: [piece], palette} = splitGround(land(), strokes, grid), baked = bakePiece(piece, strokes, palette, grid, null, null);
  const read = (x: number, z: number) => {
    const u = (x-grid.x0)/piece.width, v = (z-grid.z0)/piece.height, i = Math.floor((u-Math.floor(u))*baked.w), j = Math.floor((v-Math.floor(v))*baked.h), at = 4*(j*baked.w+i);
    return [baked.mask[at], baked.mask[at+1], baked.light[at]];
  };
  expect(read(10, 10)).toEqual([0, 255, 202]);
  expect(read(10, 18)).toEqual([255, 0, 255]);
});

test("the live mask shows a growing stroke, a cancelled one and an undone one like a mask painted afresh", () => {
  const mask = groundMask();
  const check = (strokes: GroundStroke[]) => {
    mask.update(strokes);
    const {box, data, palette, planes} = mask.now!, fresh = new Uint8Array(data.length), raster = {x: box.x, z: box.z, dx: box.side/box.px, dz: box.side/box.px, w: box.px, h: box.px};
    for (const s of strokes) layStroke(fresh, planes, palette, s, raster);
    expect(Buffer.compare(data, fresh)).toBe(0);
    for (const {texture} of strokes) if (texture) expect(palette).toContain(texture);
  };
  const a = stroke({path: [[0, 0], [10, 0]]}), grow = (n: number) => stroke({texture: soil, strength: .6, path: Array.from({length: n}, (_, i) => [i*3, i])});
  check([a]);
  for (const n of [1, 2, 5]) check([a, grow(n)]);
  check([a]);
  const b = grow(4);
  check([a, b]);
  check([a, b, stroke({texture: null, path: [[4, 0]]})]);
  check([a]);
  // Too far away for the first box.
  check([a, stroke({path: [[900, 0]]})]);
  // More textures than one picture holds, one after the other and undone again.
  const many = Array.from({length: MAX_TEXTURES}, (_, i) => stroke({texture: id(i), strength: .7, path: [[2*i, 0]]}));
  for (let i = 1; i <= many.length; i++) check(many.slice(0, i));
  check(many.slice(0, 6));
});

test("a long stroke that grows ends up as one laid at once, plain and mixed, over other paint", () => {
  for (const kind of [{strength: .6}, {mix: [meadow, soil, stones], patch: 3}]) {
    const under = stroke({texture: stones, size: 20, path: [[-10, 0], [30, 5]]}), path = Array.from({length: 40}, (_, i): [number, number] => [25*Math.sin(i/6), 12*Math.sin(i/3)]);
    const live = groundMask(), whole = groundMask(), at = (n: number) => [under, stroke({...kind, path: path.slice(0, n)})];
    for (let n = 1; n <= path.length; n++) live.update(at(n));
    whole.update(at(path.length));
    expect(new Set(live.now!.palette)).toEqual(new Set(whole.now!.palette));
    for (let i = 0; i < 2000; i++) {
      const share = ({now}: typeof live, id: string) => {
        const {box, data, planes, palette} = now!, a = Math.floor((((i*37)%700)/10-35-box.x)*box.px/box.side), b = Math.floor((((i*91)%500)/10-25-box.z)*box.px/box.side);
        return data[planes.first[palette.indexOf(id)]+4*(b*planes.row+a)];
      };
      for (const id of whole.now!.palette) expect(share(live, id)).toBe(share(whole, id));
    }
  }
});

test("a track names its textures once, and one from the first test brush opens with the library's own ids", () => {
  expect(paletteOf([stroke({texture: soil}), stroke({texture: null}), stroke({}), stroke({texture: soil})])).toEqual([soil, meadow]);
  const old = {...add(blank(), [{x: 0, y: 0}, {x: 50, y: 0}]), ground: [stroke({texture: "stones"}), stroke({texture: null}), stroke({})]};
  expect(decode(JSON.stringify(old)).ground!.map(s => s.texture)).toEqual([stones, null, meadow]);
});

test("the brush paints the grounds of Base ground and textures of the Library, each in its own colour or another", () => {
  expect(textureOf("sand#8040c0")).toEqual({base: "sand", ground: "sand", colour: "#8040c0"});
  expect(textureOf(meadow)).toEqual({base: meadow, ground: undefined, colour: undefined});
  for (const texture of ["grass", "snow#ffffff", meadow, meadow+"#8040c0"]) expect(validGround([stroke({texture})]), texture).toBe(true);
  for (const texture of ["#8040c0", "mud", "sand#80", meadow+"#", "toString"]) expect(validGround([stroke({texture})]), texture).toBe(false);
  expect(validGround([stroke({texture: "sand", mix: ["sand", "sand#8040c0", meadow], patch: 4})])).toBe(true);
  // Each colour is a picture of its own in AC. The relief is the same for all.
  const ids = ["sand", "sand#8040c0", meadow, meadow+"#8040c0"];
  expect(new Set(ids.map(sheetOf)).size).toBe(4);
  expect(ids.map(reliefOf)).toEqual(["paint_sand_nm", "paint_sand_nm", sheetOf(meadow)+"_nm", sheetOf(meadow)+"_nm"]);
});
