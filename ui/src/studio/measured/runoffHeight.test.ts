import {expect, test} from "bun:test";
import {layAlong, spotsOf} from "../brush/strokes";
import {trackScene} from "../export/scene";
import {attachPictures, groundImage, packPictures} from "../ground/pictures";
import {DEFAULT_TERRAIN, type TerrainSettings} from "../landscape";
import {add, blank, patch, trace, type Layout} from "../layout";
import type {Kit} from "../model";
import {profile, setLevel} from "../profile";
import {decode, encode} from "../project";
import {ribbon} from "../road";
import {freshTile, TILE} from "../sculpt/relief";
import {shapeTerrain, terrainSites} from "../terrain";
import {encodeTile} from "./map";

function hillside(slope = .5, step = 2) {
  const across = 128/step, row = across+1;
  const values = Float32Array.from({length: row**2}, (_, i) => Math.max(0, Math.abs(step*Math.floor(i/row)-64)-4)*slope);
  const faces = new Uint8Array(across**2).fill(3 | 1<<4 | 2<<6);
  const tile = encodeTile({x: -64, z: -64, step, across, down: across, values, faces,
    edges: new Float32Array(), triangles: new Uint32Array()});
  return add({...blank(), width: 8, heightMap: {tiles: [tile]}}, [{x: -60, y: 0}, {x: 60, y: 0}]);
}
const paint = {layer: "runoff", fill: "gravel", width: 10} as const;
function strip(plan: Layout, side: "left" | "right" = "right", drape = false, width = 10) {
  return layAlong(plan, trace(plan), {...paint, width, ...drape && {drape: true}, ...side === "left" && {ease: true}},
    {side, from: 30, to: 90})!.plan;
}
function build(plan: Layout, form: TerrainSettings["form"] = "flat") {
  const path = trace(plan), road = ribbon(plan, path, profile(plan, path));
  const sites = terrainSites(road, DEFAULT_TERRAIN.width, undefined, plan.sculpt, plan.heightMap);
  const land = shapeTerrain(sites, {...DEFAULT_TERRAIN, form});
  const gravel = land.verges.find(v => v.name === "painted_gravel")?.parts[0];
  return {land, sites, gravel};
}

test("Road level follows the banked road edge on a measured slope, for both sides and freehand", () => {
  const base = setLevel(patch(patch(hillside(), 0, {bank: 6}), 1, {bank: 6}), 1, 0, 12);
  const spots = spotsOf(base, trace(base), [{x: -12, y: 12}, {x: 12, y: 24}], paint.width);
  for (const plan of [strip(base), strip(base, "left"), {...base, strokes: [{...paint, kind: "free" as const, spots}]}]) {
    for (const form of ["flat", "hills", "ridges"] as const) {
      const {gravel, sites} = build(plan, form), p = gravel!.position;
      let error = 0;
      for (let i = 0; i < p.length; i += 3) {
        const {h} = sites.outside(p[i], p[i+2], true);
        error = Math.max(error, Math.abs(h-p[i+1]));
      }
      expect(error).toBeLessThan(.0001);
    }
  }
});

function at({land}: ReturnType<typeof build>, z: number, x = 0) {
  const k = land.distances.findIndex((_d, i) => land.positions[3*i] === x && land.positions[3*i+2] === z);
  expect(k).toBeGreaterThanOrEqual(0);
  return land.positions[3*k+1];
}

test("the first two metres behind the strip drain at 2.5% and rejoin the survey within the blend", () => {
  for (const slope of [-.5, .5]) for (const [step, width] of [[1, 1], [2, 10]]) {
    const plan = hillside(slope, step), bare = build(plan), level = build(strip(plan, "right", false, width));
    const drain = 4+width+2, beyond = drain+DEFAULT_TERRAIN.blend;
    const bank = level.sites.paint!.at(0, drain).d;
    expect(bank).toBeCloseTo(2, 2);
    expect(at(level, drain)).toBeCloseTo(-.025*Math.min(2, bank), 5);
    expect(at(level, beyond)).toBe(at(bare, beyond));
    expect(at(level, 16, 48)).toBe(at(bare, 16, 48));
  }
});

test("Follow terrain and Undo leave the survey and sculpting intact, including beyond a level strip", () => {
  const tile = freshTile();
  tile.w[12*TILE] = 255;
  tile.d[12*TILE] = 8;
  const plan = {...hillside(), sculpt: {tiles: {"0,0": tile}}};
  const before = build(plan), level = build(strip(plan)), follow = build(strip(plan, "right", true));
  expect(at(before, 12)).toBe(8);
  expect(at(follow, 12)).toBe(8);
  expect(at(level, 12)).toBe(0);
  expect(at(level, 18)).toBeLessThan(at(follow, 18));
  for (const z of [-12, 46]) expect(at(level, z)).toBe(at(before, z));
  expect(build(plan).land.positions).toEqual(before.land.positions);
  expect(build(strip(plan, "right", true)).land.positions).toEqual(follow.land.positions);
});

test("a saved level runoff keeps the road, pictures and grip in both exports", async () => {
  const ground = "e".repeat(64), kit: Kit = {models: {}, sheets: {}};
  const pictures = packPictures({tiles: [{material: 0, uv: [.01,.01,0,0]}],
    sheets: {[groundImage(0)]: new Blob(["image"])}, patches: {}, details: []});
  await attachPictures(kit, ground, async () => pictures);
  const base: Layout = {...hillside(), looks: {gate: "none"}, resources: {ground}};
  const plan = decode(encode(strip(base))), follow = strip(base, "right", true);
  const {gravel} = build(plan);
  for (const format of ["ac", "glb"] as const) {
    const {meshes} = trackScene(plan, kit, 8, format), reference = trackScene(follow, kit, 8, format).meshes;
    const mesh = meshes.find(m => m.name === "painted_gravel")!;
    expect(mesh.surface).toBe("gravel");
    expect(mesh.parts[0].position).toEqual(gravel!.position);
    expect(mesh.parts[0].position.every((v, i) => i%3 !== 1 || Math.abs(v) < .0001)).toBe(true);
    expect(meshes[0].parts[0].position).toEqual(reference[0].parts[0].position);
    const tile = meshes[1].parts[0], untouched = reference[1].parts[0];
    expect(tile.material.texture).toBe(groundImage(0));
    expect(tile.uv).toEqual(untouched.uv);
    expect(tile.grip).toEqual(untouched.grip!);
    for (const material of [1, 2]) expect(tile.grip?.includes(material)).toBe(true);
  }
});
