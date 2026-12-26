import {expect, test} from "bun:test";
import {areaField, size2} from "../brush/area";
import {layAlong, spotsOf} from "../brush/strokes";
import {trackScene} from "../export/scene";
import {attachPictures, groundImage, packPictures} from "../ground/pictures";
import {DEFAULT_TERRAIN} from "../landscape";
import {add, blank, trace, type Layout} from "../layout";
import type {Kit} from "../model";
import {liftPaint} from "../paintedGround";
import {profile} from "../profile";
import {ribbon} from "../road";
import {shapeTerrain, terrainSites} from "../terrain";
import {encodeTile} from "./map";

function slope(x: number) {
  const values = Float32Array.from({length: 33*33}, (_, i) => Math.max(0, Math.abs(2*Math.floor(i/33)-32)-4)/2);
  return encodeTile({x, z: -32, across: 32, down: 32, step: 2, values,
    faces: Uint8Array.from({length: 32*32}, (_, i) => (i%2 ? 3 : 12) | 1<<4 | 2<<6),
    edges: new Float32Array(), triangles: new Uint32Array()});
}
const plan = () => add({...blank(), width: 8, heightMap: {tiles: [slope(-64), slope(0), slope(256)]}}, [{x: -60, y: 0}, {x: 60, y: 0}]);
const look = {layer: "runoff", fill: "gravel", width: 1.5, drape: true} as const;
const along = (base: Layout, side: "left" | "right", slant = false) =>
  layAlong(base, trace(base), {...look, ...slant && {ease: true}}, {side, from: 30, to: 90})!.plan;
function free(base: Layout, width: number, erase = false): Layout {
  const spots = spotsOf(base, trace(base), [{x: -14.3, y: 9.5}, {x: 20.1, y: 23.5}], width);
  return {...base, strokes: [...base.strokes ?? [], {...look, kind: "free", spots, width, ...erase && {erase: true}}]};
}
function build(base: Layout) {
  const path = trace(base), surface = ribbon(base, path, profile(base, path));
  const sites = terrainSites(surface, DEFAULT_TERRAIN.width, undefined, base.sculpt, base.heightMap);
  const land = shapeTerrain(sites, DEFAULT_TERRAIN);
  return {sites, land, runoff: land.verges.find(m => m.name === "painted_gravel")?.parts[0]};
}
function area(p: Float32Array, t: Uint32Array) {
  let total = 0;
  for (let k = 0; k < t.length; k += 3) {
    const a = 3*t[k], b = 3*t[k+1], c = 3*t[k+2];
    total += ((p[b+2]-p[a+2])*(p[c]-p[a])-(p[b]-p[a])*(p[c+2]-p[a+2]))/2;
  }
  return total;
}
function check(base: Layout) {
  const {sites, land, runoff} = build(base), {position: p, indices: t} = runoff!;
  let beyond = 0, offPlane = 0;
  for (let i = 0; i < p.length; i += 3) {
    beyond = Math.max(beyond, sites.paint!.at(p[i], p[i+2]).d);
    offPlane = Math.max(offPlane, Math.abs(p[i+1]-(Math.abs(p[i+2])-4)/2));
  }
  expect(beyond).toBeLessThan(.00001);
  expect(offPlane).toBeLessThan(.00001);
  const painted = area(p, t);
  expect(painted+area(land.positions, land.triangles.subarray(0, land.bedStart))).toBeCloseTo(3*64*64-8*120, 4);
  expect(land.tileEnds!.at(-1)).toBe(land.bedStart);
  expect(land.grip?.length).toBe(land.bedStart/3);
  return {sites, painted, runoff: runoff!};
}

test("narrow and slanted runoffs end on their outlines on both sides of measured land", () => {
  const base = plan(), before = build(base);
  for (const side of ["left", "right"] as const) {
    const strip = check(along(base, side));
    expect(strip.painted).toBeCloseTo(60*look.width, 0);
    const tapered = check(along(base, side, true));
    expect(tapered.painted).toBeLessThan(strip.painted);
  }
  const undo = build(base);
  expect(undo.land.positions).toEqual(before.land.positions);
  expect(undo.land.triangles).toEqual(before.land.triangles);
  expect(undo.land.grip).toEqual(before.land.grip!);
});

test("a freehand edit and eraser cut the original inclined planes even when the road does not change", () => {
  const base = plan(), before = build(base), wide = free(base, 6), hollow = free(wide, 2, true);
  for (const state of [wide, hollow, wide]) {
    const {sites, painted} = check(state);
    const expected = sites.paint!.areas[0].loops.reduce((n, loop) => n+size2(loop)/2, 0);
    expect(painted).toBeCloseTo(expected, 3);
    expect(sites.pieces![2].bounds).toBe(before.sites.pieces![2].bounds);
    expect(sites.triangles).toBe(build(state).sites.triangles);
  }
});

// slope() alternates diagonals in two-metre cells. Identify each original
// half by its open interior, including fragments with no surviving corner.
function matchingGrip(xs: Float32Array, t: Uint32Array, g: Uint8Array) {
  for (let i = 0; i < g.length; i++) {
    const j = 3*i, a = 3*t[j], b = 3*t[j+1], c = 3*t[j+2];
    const x = (xs[a]+xs[b]+xs[c])/6, z = (xs[a+2]+xs[b+2]+xs[c+2])/6;
    const u = x-Math.floor(x), v = z-Math.floor(z);
    const first = Math.floor(x)%2 ? u+v < 1 : v < u;
    if (g[i] !== (first ? 1 : 2)) return false;
  }
  return true;
}

test("the exported runoff shares the preview contour and keeps the neighbouring pictures and tyre surfaces", async () => {
  const ground = "e".repeat(64), kit: Kit = {models: {}, sheets: {}};
  const sheet = new Blob(["image"]), pictures = packPictures({tiles: [0,1,2].map(material => ({material, uv: [.01,.01,0,0]})),
    sheets: {[groundImage(0)]: sheet, [groundImage(1)]: sheet, [groundImage(2)]: sheet}, patches: {}, details: []});
  await attachPictures(kit, ground, async () => pictures);
  const state = {...along(plan(), "right"), looks: {gate: "none" as const}, resources: {ground}};
  const {runoff, painted} = check(state);
  for (const format of ["ac", "glb"] as const) {
    const {meshes} = trackScene(state, kit, 8, format);
    const strip = meshes.find(m => m.name === "painted_gravel")!;
    expect(strip.surface).toBe("gravel");
    expect(strip.parts[0].position).toEqual(runoff.position);
    expect(strip.parts[0].indices).toEqual(runoff.indices);
    const tiles = meshes[1].parts;
    expect(tiles.map(p => p.material.texture)).toEqual([0,1,2].map(groundImage));
    expect(tiles.reduce((n,p) => n+area(p.position,p.indices), painted)).toBeCloseTo(3*64*64-8*120, 4);
    for (const {position, uv, grip, indices} of tiles) {
      expect(grip?.length).toBe(indices.length/3);
      expect(matchingGrip(position, indices, grip!)).toBe(true);
      expect(uv.every((v,i) => Math.abs(v-position[3*(i>>1)+2*(i%2)]/100) < 1e-6)).toBe(true);
    }
  }
});

test("a bend across the diagonals of two-metre cells keeps new triangles facing up at display precision", () => {
  const base = plan(), width = 1.7;
  const spots = spotsOf(base, trace(base), [{x: -32, y: 6}, {x: -14.4, y: 10.1}, {x: 12, y: 13.6}, {x: 32.4, y: 8}], width);
  const {land, runoff} = build({...base, strokes: [{...look, kind: "free", spots, width}]});
  function broken(p: Float32Array, t: Uint32Array) {
    for (let k = 0; k < t.length; k += 3) {
      const a = 3*t[k], b = 3*t[k+1], c = 3*t[k+2];
      if ((p[b+2]-p[a+2])*(p[c]-p[a]) <= (p[b]-p[a])*(p[c+2]-p[a+2])) return true;
    }
    return false;
  }
  expect(broken(runoff!.position, runoff!.indices)).toBe(false);
  expect(broken(land.positions, land.triangles.subarray(0, land.bedStart))).toBe(false);
});

test("a runoff crossing a near-vertical bank retains the two contact heights", () => {
  const base = plan(), path = trace(base), surface = ribbon(base, path, profile(base, path));
  // A road cut can leave almost vertical edges with two contacts less than a micrometre apart in plan.
  const tile = encodeTile({x: 0, z: 0, across: 0, down: 0, step: 1, values: new Float32Array(), faces: new Uint8Array(),
    edges: Float32Array.of(0, 0, 9, 1, 0, 10, .50000006, 3, 9.5), triangles: Uint32Array.of(0,1,2)});
  surface.paint = [{layer: "runoff", fill: "gravel", drape: true, loops: [[{x: -.5,y: 8}, {x: .75,y: 8}, {x: .75,y: 11}, {x: -.5,y: 11}]]}];
  const sites = terrainSites(surface, DEFAULT_TERRAIN.width, undefined, undefined, {tiles: [tile]});
  const land = shapeTerrain(sites, DEFAULT_TERRAIN);
  const p = land.verges.find(m => m.name === "painted_gravel")!.parts[0].position;
  expect(Math.max(...p.filter((_, i) => i%3 === 0))).toBe(.75);
  const joins = p.filter((_,i) => i%3 === 1 && p[i-1] === .75);
  expect(joins).toHaveLength(2);
  expect(Math.min(...joins)).toBeCloseTo(0);
  expect(Math.max(...joins)).toBeCloseTo(1.5);
});

test("a small freehand patch wholly inside one coarse face leaves its surroundings intact", () => {
  const tile = encodeTile({x: 0, z: 8, across: 1, down: 1, step: 32, values: Float32Array.of(2, 2, 18, 18),
    faces: Uint8Array.of(3), edges: new Float32Array(), triangles: new Uint32Array()});
  const base = {...plan(), heightMap: {tiles: [tile]}}, path = trace(base), width = 4;
  const spots = spotsOf(base, path, [{x: 5, y: 13}, {x: 12, y: 17}], width);
  const {land, runoff, sites} = build({...base, strokes: [{...look, kind: "free", spots, width}]});
  const painted = area(runoff!.position, runoff!.indices);
  expect(painted).toBeCloseTo(size2(sites.paint!.areas[0].loops[0])/2, 3);
  expect(painted+area(land.positions, land.triangles.subarray(0, land.bedStart))).toBeCloseTo(32*32, 4);
});

test("a local runoff only asks for the finish inside its outline bounds, even across a tile seam", () => {
  const base = plan(), strip = free(base, 6), hollow = free(strip, 2, true);
  for (const edit of [strip, hollow, strip]) {
    const {sites, land} = build(edit), paint = sites.paint!, check = paint.at;
    const points = paint.areas.flatMap(a => a.loops.flat());
    const xs = points.map(p => p.x), zs = points.map(p => p.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    let local = 0, remote = 0;
    paint.at = (x, z) => {
      if (x < x0 || x > x1 || z < z0 || z > z1) remote++;
      else local++;
      return check(x, z);
    };
    const again = shapeTerrain(sites, DEFAULT_TERRAIN);
    expect(again.triangles).toEqual(land.triangles);
    expect(again.tileEnds).toEqual(land.tileEnds!);
    expect(again.grip).toEqual(land.grip!);
    expect(again.verges).toEqual(land.verges);
    expect(local).toBeGreaterThan(0);
    expect(remote).toBe(0);
  }
});

test("the fringe follows a coarse edge beyond the loop, across empty tiles and distant faces", () => {
  const {sites} = build(plan());
  const areas = [{...look, loops: [[{x: 9,y: 9}, {x: 11,y: 9}, {x: 11,y: 11}, {x: 9,y: 11}]]}];
  sites.paint = {areas, at: areaField(areas)};
  // The first face's centre is inside the loop. The next tile's shared edge
  // is ten metres away. A copy below the road belongs to the preview bed.
  const positions = Float32Array.of(0,0,0, 0,0,30, 30,0,0, -5,0,0, 128,0,0, 128,0,1, 129,0,0);
  const far = Array.from({length: 512}, () => [4,5,6]).flat(), bedStart = far.length+6;
  const triangles = Uint32Array.of(0,1,2, ...far, 1,0,3, 0,1,2), grip = new Uint8Array(bedStart/3).fill(1);
  grip[grip.length-1] = 2;
  const {land, meshes} = liftPaint({positions, triangles, grip, bedStart, cliffStart: bedStart,
    tileEnds: Uint32Array.of(0, 3, 3, bedStart), rim: new Uint32Array(), distances: new Float32Array(7)}, sites);
  expect(land.triangles).toEqual(triangles.subarray(3));
  expect(land.tileEnds).toEqual(Uint32Array.of(0, 0, 0, bedStart-3));
  expect(land.grip).toEqual(grip.subarray(1));
  expect(meshes.map(m => m.name)).toEqual(["painted_gravel", "fringe_gravel"]);
  expect(meshes[1].parts[0].position.some((v, i) => i%3 === 0 && v < -1)).toBe(true);
});
