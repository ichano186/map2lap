import {expect, test} from "bun:test";
import {courseSurface} from "../courseSurface";
import {DEFAULT_TERRAIN, terrainFor} from "../landscape";
import {add, blank, trace, type Layout} from "../layout";
import type {Kit} from "../model";
import {profile} from "../profile";
import type {Placement} from "../scenery";
import {shapeTerrain, terrainSites} from "../terrain";
import {guestKey} from "./glbModel";
import {addObjects, MAX_OBJECTS, poseOf} from "./objects";
import {objectPlacer} from "./place";
import {places, planted, strew, type StrewJob} from "./strew";

const FIR = "a".repeat(64), ROCK = "b".repeat(64), HOUSE = "c".repeat(64);
const model = (size: [number, number, number], building = false) => ({size, middle: [0, size[1]/2, 0], bottom: 0, parts: [], guest: {name: "", solid: false, building, missing: false}});
const bank = {[guestKey(FIR)]: model([1, 6, 1]), [guestKey(ROCK)]: model([1, 1, 1]), [guestKey(HOUSE)]: model([20, 5, 20], true)} as unknown as Kit["models"];
const plan: Layout = {...add(blank(), [{x: 0, y: 0}, {x: 300, y: 0}]), looks: {gate: "none", pit: "none"}, terrain: {...DEFAULT_TERRAIN, form: "flat"}};
const line = trace(plan), settings = terrainFor(plan), sites = terrainSites(courseSurface(plan, line, profile(plan, line)), settings.width), mesh = shapeTerrain(sites, settings);
const job = (x: number, y: number, more: Partial<StrewJob["options"]> = {}): StrewJob => ({path: [{x, y}], options: {radius: 12, density: 20, spacing: 1.5, seed: 7,
  entries: [{model: FIR, weight: 3, minScale: .8, maxScale: 1.2}, {model: ROCK, weight: 1, minScale: .5, maxScale: .6}], ...more}});
const nothing = {hidden: [], wild: [], built: []};
const go = (j: StrewJob, standing: Parameters<typeof strew>[1] = nothing) => strew(j, standing, objectPlacer(sites, mesh, bank), bank);
const feet = ({objects}: ReturnType<typeof strew>) => objects.rows.map(poseOf);

test("a click plants exactly what the ring showed, inside the ring and in the mixture", () => {
  const shown = go(job(150, 40)), set = go(job(150, 40));
  expect(set.objects).toEqual(shown.objects);
  expect(shown.objects.rows.length).toBeGreaterThan(30);
  expect(shown.items).toHaveLength(shown.objects.rows.length);
  for (const p of feet(shown)) expect(Math.hypot(p.x-150, p.y-40)).toBeLessThanOrEqual(12.001);
  expect(new Set(shown.objects.rows.map(r => r[1])).size).toBe(2);
});

test("nothing is planted on the asphalt or beside the land", () => {
  const all = feet(go(job(150, 0)));
  expect(all.length).toBeGreaterThan(5);
  expect(all.every(p => Math.abs(p.y) > 5)).toBe(true);
  expect(feet(go(job(150, 5000)))).toHaveLength(0);
});

test("plants keep their distance from every visible object and stay out of houses", () => {
  const own = addObjects(addObjects(plan, {id: FIR, name: "Fir"}, [{x: 150, y: 40, turn: 0, raise: 0, scale: 1}])!, {id: HOUSE, name: "House"}, [{x: 165, y: 40, turn: 0, raise: 0, scale: 1}])!.objects!;
  const bush: Placement = {key: "bush", layer: "plants" as Placement["layer"], x: 145, z: 45, h: 0, yaw: 0, scale: 1}, barn: Placement = {key: guestKey(HOUSE), layer: "buildings", x: 150, z: 55, h: 0, yaw: Math.PI/4, scale: 1};
  const near = (list: ReturnType<typeof feet>, x: number, y: number) => Math.min(...list.map(p => Math.hypot(p.x-x, p.y-y)));
  const wide = {spacing: 4, density: 200}, all = feet(go(job(150, 40, wide), {objects: own, hidden: [0, 0], wild: [bush, barn], built: [barn]}));
  expect(near(all, 150, 40)).toBeGreaterThanOrEqual(3.99);
  expect(near(all, 145, 45)).toBeGreaterThanOrEqual(3.99);
  expect(all.some(p => p.x > 155 && Math.abs(p.y-40) < 10)).toBe(false);
  expect(all.some(p => Math.abs(p.x-150)+Math.abs(p.y-55) < 14)).toBe(false);
  // A hidden object, and a layer that is switched off, take no place.
  const free = feet(go({...job(150, 40, wide), off: ["plants" as never, "buildings"]}, {objects: own, hidden: [1, 1], wild: [bush, barn], built: [barn]}));
  expect(free).toEqual(feet(go(job(150, 40, wide))));
});

test("a stroke that is too large is thinned and says so", () => {
  const huge = go({...job(150, 40, {radius: 100, density: 1000, spacing: .1}), path: [{x: 50, y: 60}, {x: 250, y: 60}]});
  expect(huge.limited).toBe(true);
  expect(huge.objects.rows.length).toBeLessThanOrEqual(2000);
  expect(go(job(150, 40)).limited).toBe(false);
});

test("a stroke becomes ordinary objects, or nothing at all above the limit", () => {
  const {objects} = go(job(150, 40)), names = new Map([[FIR, "Fir"], [ROCK, "Rock"]]), next = planted(plan, objects, names)!;
  expect(next.objects!.rows).toHaveLength(objects.rows.length);
  expect(next.nextId).toBe(plan.nextId+objects.rows.length);
  expect(next.objects!.models.map(m => m.name).sort()).toEqual(["Fir", "Rock"]);
  expect(next.objects!.rows.map(poseOf).map(p => p.x).sort()).toEqual(feet({objects} as never).map(p => p.x).sort());
  const full = addObjects(plan, {id: FIR, name: "Fir"}, Array.from({length: MAX_OBJECTS-3}, () => ({x: 0, y: 90, turn: 0, raise: 0, scale: 1})))!;
  expect(planted(full, objects, names)).toBeNull();
});

test("on an opened track nothing is planted in its houses, on its other roads or on its trees", () => {
  // A house of 16 by 6 m turned by 90 degrees, and a tree that needs 3 m around it.
  const inside = places(Float32Array.from([150, 40, 8, 3, 0, 1, 158, 48, 0, 3, 1, 0])), wide = {spacing: 1, density: 300};
  const all = feet(go(job(150, 40, wide), {...nothing, taken: inside}));
  expect(all.length).toBeGreaterThan(50);
  expect(all.some(p => Math.abs(p.x-150) < 3 && Math.abs(p.y-40) < 8)).toBe(false);
  expect(all.some(p => Math.hypot(p.x-158, p.y-48) < 3)).toBe(false);
  expect(all.some(p => Math.abs(p.x-150) > 3 && Math.abs(p.x-150) < 8 && Math.abs(p.y-40) < 3)).toBe(true);
});
