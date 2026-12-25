import {beforeAll, expect, test} from "bun:test";
import {courseSurface} from "../courseSurface";
import {trackScene} from "../export/scene";
import {designWalls} from "../export/assetto";
import {worlds} from "../../designCatalog";
import type {FastDesign} from "../fastDesign";
import {DEFAULT_TERRAIN, terrainFor} from "../landscape";
import {add, blank, trace, type Layout} from "../layout";
import {setStructure} from "../bridges";
import type {Kit} from "../model";
import {profile, setLevel} from "../profile";
import {packScenery, shadeMap} from "../sceneryBatches";
import {worldModels} from "../sceneryCatalog";
import {joinedPit} from "../startPit";
import {shapeTerrain, terrainSites} from "../terrain";
import {admit, guestKey} from "./glbModel";
import {addObjects, changeObjects, type Pose} from "./objects";
import {adopt, sitesOf} from "./generated";
import {objectPlacer, placeObjects, standings} from "./place";
import {scenery} from "../scenery";

const HOUSE = {id: "a".repeat(64), name: "House"}, TREE = {id: "b".repeat(64), name: "Tree"}, GONE = {id: "c".repeat(64), name: "Old barn"}, WALKWAY = {id: "d".repeat(64), name: "Footbridge"};
const kit: Kit = {models: {}, sheets: {}};
const model = (width: number, height: number, depth: number, building: boolean, name: string) => ({size: [width, height, depth] as [number, number, number], middle: [0, height/2, 0], bottom: 0, parts: [],
  ready: [{position: Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0), normal: Float32Array.of(0, 0, 1, 0, 0, 1, 0, 0, 1), uv: new Float32Array(6), indices: Uint32Array.of(0, 1, 2), material: {name, colour: [1, 1, 1, 1]}}],
  guest: {name, solid: building, building, missing: false}});
beforeAll(async () => {
  kit.models[guestKey(HOUSE.id)] = model(8, 5, 6, true, "House");
  kit.models[guestKey(TREE.id)] = model(2, 6, 2, false, "Tree");
  kit.models[guestKey(WALKWAY.id)] = {...model(16, 4, 3, false, "Footbridge"), middle: [0, 8.1, 0], bottom: 6.1};
  await admit(kit, {...GONE, metres: 1, anchor: [0, 0, 0], solid: false, building: false});
});
const at = (x: number, y: number, more: Partial<Pose> = {}): Pose => ({x, y, turn: 0, raise: 0, scale: 1, ...more});
// Without the gates and pits of Grand Prix, whose models are not part of these tests.
const road = (more: Partial<Layout> = {}): Layout => ({...add(blank(), [{x: 0, y: 0}, {x: 300, y: 0}]), looks: {gate: "none", pit: "none"}, terrain: {...DEFAULT_TERRAIN, form: "flat"}, ...more});
const hills = {...DEFAULT_TERRAIN, form: "ridges" as const, relief: 90, scale: 90, width: 150};
function stand(plan: Layout) {
  const line = trace(plan), settings = terrainFor(plan), sites = terrainSites(courseSurface(plan, line, profile(plan, line)), settings.width, plan.fastDesign), mesh = shapeTerrain(sites, settings);
  const {items, poses, hidden} = placeObjects(plan.objects!, sites, mesh, kit.models);
  return {items, hidden: [...hidden], pose: (i: number) => { const [x, h, z, yaw, scale] = poses.subarray(5*i, 5*i+5); return {x, h, z, yaw, scale}; }, mesh, sites};
}
const one = (plan: Layout, ref: typeof HOUSE, ...poses: Pose[]) => stand(addObjects(plan, ref, poses)!);

test("an object keeps its height above the ground when the ground changes", () => {
  const low = one(road(), TREE, at(150, 30), at(150, 30, {raise: 2, turn: 90, scale: 1.5}));
  const lifted = one([0, 1].reduce((plan, i) => setLevel(plan, i, 0, 25), road()), TREE, at(150, 30));
  expect(lifted.pose(0).h-low.pose(0).h).toBeCloseTo(25, 1);
  expect(low.pose(1).h-low.pose(0).h).toBeCloseTo(2, 3);
  expect(low.pose(1)).toMatchObject({x: 150, z: 30, scale: 1.5});
  expect(low.pose(1).yaw).toBeCloseTo(Math.PI/2, 5);
});

test("on a slope a building stands on the high side with a foundation, and a tree on its foot", () => {
  const spots = Array.from({length: 40}, (_, i) => at(20+6*i, 70)), plan = road({terrain: hills}), houses = one(plan, HOUSE, ...spots), trees = one(plan, TREE, ...spots);
  let steep = 0;
  houses.items.forEach((p, i) => {
    const low = trees.pose(i).h;
    expect(p.h).toBeGreaterThanOrEqual(low-.001);
    if (!p.foundation) return;
    steep++;
    // The foundation reaches below the lowest ground under the house.
    expect(p.h-p.foundation).toBeLessThan(low);
  });
  expect(steep).toBeGreaterThan(20);
  expect(trees.items.every(p => !p.foundation)).toBe(true);
  expect(one(road(), HOUSE, at(150, 40)).items[0].foundation).toBeUndefined();
});

test("an object on the asphalt, or beside the land, is hidden but keeps its place in the list", () => {
  const {hidden, items} = one(road(), HOUSE, at(150, 0), at(150, 40), at(150, 7), at(150, 13), at(150, 5000), at(4000, 0));
  expect(hidden).toEqual([1, 0, 1, 0, 1, 1]);
  expect(items).toHaveLength(2);
  const pits = joinedPit({...road({looks: {gate: "none", pit: "none"}}), ...add(blank(), [{x: 0, y: 0}, {x: 900, y: 0}]), looks: {gate: "none", pit: "none"}, terrain: {...DEFAULT_TERRAIN, form: "flat"}, grid: {slots: 6, gap: 16}}, "right");
  const across = Array.from({length: 30}, (_, i) => at(120, i+8)), seen = one(pits, TREE, ...across).hidden;
  expect(seen).toContain(1);
  expect(seen.at(-1)).toBe(0);
});

test("a footbridge hangs over the road, where there is no land below it", () => {
  const {hidden, pose, sites} = one(road(), WALKWAY, at(150, 0, {turn: 90}), at(150, 40), at(150, 0, {turn: 90, raise: -3}));
  // Lowered by three metres it leaves no room for a truck.
  expect(hidden).toEqual([0, 0, 1]);
  expect(pose(0).h).toBeCloseTo(sites.points[0].h, 1);
});

test("below a bridge an object stays as long as it fits", () => {
  const four = add(blank(), [{x: 0, y: 0}, {x: 300, y: 0}, {x: 420, y: 0}, {x: 720, y: 0}]);
  const raised = [1, 2].reduce((plan, i) => setLevel(plan, i, 0, 14), setStructure({...four, looks: {gate: "none", pit: "none"}, terrain: {...DEFAULT_TERRAIN, form: "flat"}}, 1, "bridge"));
  const {hidden, pose} = one(raised, TREE, at(360, 0, {scale: .6}), at(360, 0), at(360, 0, {scale: .6, raise: 5}));
  // The land dips below the deck at 14 m. A tree of 3.6 m fits there, one of 6 m does not.
  expect(pose(0).h).toBeCloseTo(8.3, 1);
  expect(hidden).toEqual([0, 1, 1]);
});

test("in the sea of a design an object is hidden, and on its shore it is not", () => {
  const fastDesign: FastDesign = {world: "halong", seed: 1, density: 0, roadside: false, generated: {form: "halong", enabled: true, width: 160, relief: 60, scale: 120, blend: 26, seed: 1}};
  const plan = addObjects(add({...blank(), fastDesign}, [{x: 0, y: 0}, {x: 500, y: 100}, {x: 1000, y: 0}]), TREE, Array.from({length: 60}, (_, i) => at(500, -190+6*i)))!;
  const {hidden, mesh, pose} = stand(plan);
  expect(mesh.sea).toBeDefined();
  hidden.forEach((off, i) => { if (!off) expect(pose(i).h).toBeGreaterThan(mesh.sea!); });
  expect(hidden).toContain(1);
  expect(hidden).toContain(0);
});

test("the exports hold the same places as the view, with one mesh for all copies", () => {
  const plan = addObjects(addObjects(road(), HOUSE, [at(100, 40, {turn: 30}), at(200, 40), at(150, 0)])!, TREE, [at(120, -30, {raise: 1})])!, view = packScenery(stand(plan).items, kit.models);
  for (const format of ["ac", "glb"] as const) {
    const scene = trackScene(plan, kit, 2, format), placed = scene.meshes.filter(m => m.matrices);
    expect(placed.map(m => m.name)).toEqual(["House", "Tree"]);
    expect(placed.map(m => [...m.matrices!])).toEqual(view.batches.map(b => [...b.matrices]));
    expect(placed[0].matrices).toHaveLength(32);
    expect(placed[0].parts).toHaveLength(1);
    expect(scene.count).toBe(3);
  }
});

test("a tilted object tips over its foot, forwards by tilt and to its side by lean, whichever way it is turned", () => {
  /** Where the view and both exports draw the point 6 m above the foot, counted from there. */
  const top = (pose: Partial<Pose>) => {
    const {items} = one(road(), TREE, at(150, 60, pose)), [{matrices: m}] = packScenery(items, kit.models).batches;
    expect([m[12], m[14]]).toEqual([150, 60]);
    return [0, 1, 2].map(k => Math.round(1000*6*m[4+k])/1000+0);
  };
  expect(top({})).toEqual([0, 6, 0]);
  expect(top({tilt: 90})).toEqual([0, 0, 6]);
  expect(top({lean: 90})).toEqual([-6, 0, 0]);
  expect(top({turn: 90, tilt: 90})).toEqual([6, 0, 0]);
  expect(top({tilt: 30, scale: 2})).toEqual([0, 10.392, 6]);
});

test("a tree that is tipped onto the road is hidden, and one that falls away from it is not", () => {
  // Three metres beside the asphalt, six metres tall.
  const {hidden, sites} = one(road(), TREE, ...[{}, {tilt: 90}, {tilt: -90}, {turn: 90, lean: 90}, {turn: 90, lean: -90}].map(p => at(150, 9, p)));
  expect(sites.width/2).toBeGreaterThan(5);
  expect(hidden).toEqual([0, 0, 1, 0, 1]);
});

test("a tilted house stays at its height, and its foundation stays level", () => {
  const plan = road({terrain: hills}), [flat, tipped] = one(plan, HOUSE, at(80, 70), at(80, 70, {tilt: 15, lean: 10})).items;
  expect(flat.foundation).toBeGreaterThan(.3);
  expect([tipped.h, tipped.foundation]).toEqual([flat.h, flat.foundation]);
  const slabs = [flat, tipped].map(p => [...packScenery([p], kit.models).batches.find(b => !b.key)!.matrices]);
  expect(slabs[1]).toEqual(slabs[0]);
});

test("tilting an object alone is seen as a change", () => {
  const plan = addObjects(road(), TREE, [at(150, 60)])!, {sites, mesh} = stand(plan), place = objectPlacer(sites, mesh, kit.models), id = plan.objects!.rows[0][0];
  const [before] = place(plan.objects!).items, tilted = changeObjects(plan, new Set([id]), p => ({...p, tilt: 45})), [after] = place(tilted.objects!).items;
  expect(before.pose).toBeUndefined();
  expect(after.pose).toBeDefined();
  expect(place(plan.objects!).items[0].pose).toBeUndefined();
});

test("the moving parts of a tilted object keep their place on it", () => {
  const [key, parts] = Object.values(worlds).flatMap(w => Object.entries(w.assemblies ?? {}))[0], models: Kit["models"] = {...kit.models};
  for (const k of [key, ...parts]) models[k] = {...model(2, 6, 2, false, k), guest: undefined, origin: k === key ? [0, 0, 0] : [1, 4, 2]};
  const plan = addObjects(road(), {id: key, name: key}, [at(150, 60, {turn: 90, tilt: 90, scale: 2})])!, {sites, mesh} = stand(road({...plan, objects: {models: [], rows: []}}));
  const [base, part] = placeObjects(plan.objects!, sites, mesh, models).items;
  // Four metres up now lie to the front, which the turn has brought to the east. Two metres to the front now point down.
  [part.x-base.x, part.h-base.h, part.z-base.z].forEach((v, i) => expect(v).toBeCloseTo([8, -4, -2][i], 4));
  expect(part.pose!.slice(0, 12)).toEqual(base.pose!.slice(0, 12));
  expect(part.pose!.slice(12)).toEqual([part.x, part.h, part.z, 1]);
});

test("the soft shadow lies below the middle of a model, wherever its foot is", () => {
  const key = guestKey(TREE.id), before = kit.models[key];
  kit.models[key] = {...before, middle: [10, 3, 0]};
  const [plain, turned] = one(road(), TREE, at(100, 60), at(200, 60, {turn: 90, scale: 2})).items;
  kit.models[key] = before;
  expect(plain.shadeAt!.map(Math.round)).toEqual([110, 60]);
  expect(turned.shadeAt!.map(Math.round)).toEqual([200, 40]);
  const pixels = new Uint8Array(100*100), box = {x0: 60, z0: 10, x1: 160, z1: 110};
  shadeMap([plain], pixels, box);
  expect(pixels[50*100+50]).toBeGreaterThan(0);
  expect(pixels[50*100+39]).toBe(0);
});

test("on an opened track an object stands on the land read around it, however far from the road, but not in water", () => {
  const plan = addObjects(road(), HOUSE, [at(150, 900), at(150, 700), at(150, 0)])!, {sites, mesh} = stand(plan);
  const field = (z0: number, z1: number, h: number) => ({positions: Float32Array.of(0, h, z0, 300, h, z0, 0, h, z1, 300, h, z1), triangles: Uint32Array.of(0, 2, 1, 1, 2, 3)});
  expect([...placeObjects(plan.objects!, sites, mesh, kit.models).hidden]).toEqual([1, 1, 1]);
  const {hidden, poses} = placeObjects(plan.objects!, sites, mesh, kit.models, {...field(-50, 1000, 2), water: field(650, 750, 3)});
  // The road still hides what stands on it.
  expect([...hidden]).toEqual([0, 1, 1]);
  expect(poses[1]).toBeCloseTo(2, 3);
});

test("a generated object that became the author's stands where it stood, with its parts, and makes its old place free in the export", () => {
  const design: FastDesign = {world: "desert", seed: 1, density: 100, roadside: true}, plan = road({fastDesign: design}), size = [5, 8, 4] as [number, number, number];
  const own: Kit = {...kit, models: {...kit.models}};
  for (const key of worldModels("desert")) own.models[key] = {size, bottom: 0, origin: [0, 0, 0], parts: [], ready: kit.models[guestKey(TREE.id)].ready};
  const {sites, mesh} = stand({...plan, objects: {models: [], rows: []}}), items = scenery(sites, mesh, design, own.models), all = sitesOf(items);
  const seen = standings(items, all, sites, mesh, own.models), total = trackScene(plan, own, 2).count;
  expect(seen.filter(s => s.loose).length).toBeGreaterThan(20);
  // The grandstand, which has no layer, and the first object of the landscape.
  const picks = [false, true].map(layer => seen.findIndex((s, i) => s.loose && !!items[all[i].from].layer === layer));
  expect(items[all[picks[0]].from].key).toBe("grandstand");
  for (const i of picks) {
    const {plan: taken} = adopt(plan, [seen[i]])!, [again] = placeObjects(taken.objects!, sites, mesh, own.models).items, before = items[all[i].from];
    expect(again.key).toBe(before.key);
    for (const k of ["x", "h", "z", "scale"] as const) expect(again[k]).toBeCloseTo(before[k], 1);
    expect(trackScene(taken, own, 2).count).toBe(total);
    expect(trackScene({...taken, objects: undefined}, own, 2).count).toBe(total-(all[i].to-all[i].from));
  }
  // A model that this version of Studio does not have is named.
  expect(() => trackScene({...plan, objects: {models: [{id: "tree/none", name: "tree/none"}], rows: [[50, 0, 9, 40, 0, 0, 1]]}, nextId: 60}, own, 2)).toThrow(/tree\/none/);
});

test("a house keeps its live windows in AC only while its own design is there to light them", () => {
  const key = "alpine_farmhouse", windows = {id: 0, windows: {grid: true, share: .5}} as never, models: Kit["models"] = {...kit.models};
  for (const world of ["alpine", "norway"] as const) for (const k of worldModels(world)) models[k] = {size: [4, 3, 2], bottom: 0, parts: [], origin: [0, 0, 0], ready: kit.models[guestKey(TREE.id)].ready};
  models[key] = {...models[key], windows};
  const live = (world: FastDesign["world"]) => trackScene({...road({looks: undefined, fastDesign: {world, seed: 1, density: 0, roadside: false}}), objects: {models: [{id: key, name: key}], rows: [[50, 0, 150, 60, 0, 0, 1]]}, nextId: 60},
    {models, sheets: {}}, 2).meshes.find(m => m.name === key)!.windows;
  expect(live("alpine")).toBeDefined();
  expect(live("norway")).toBeUndefined();
});

test("a house whose own base reaches into the slope gets no foundation below it", () => {
  const key = guestKey(HOUSE.id), before = kit.models[key], plan = road({terrain: hills}), spots = Array.from({length: 40}, (_, i) => at(20+6*i, 70));
  const slabs = (bottom: number, raise = 0) => { kit.models[key] = {...before, bottom}; return one(plan, HOUSE, ...spots.map(p => ({...p, raise}))).items.filter(p => p.foundation).length; };
  const all = slabs(0), deep = slabs(-30), sunk = slabs(0, -30), raised = slabs(0, 2);
  kit.models[key] = before;
  expect(all).toBeGreaterThan(20);
  expect([deep, sunk, raised]).toEqual([0, 0, all]);
});

test("a house of a design goes into the slope without a slab, and only those of City stand on one", () => {
  const plan = road({terrain: hills}), spots = Array.from({length: 40}, (_, i) => at(20+6*i, 70)), trees = one(plan, TREE, ...spots);
  const placed = (id: string, bottom: number) => {
    kit.models[id] = {...kit.models[guestKey(HOUSE.id)], guest: undefined, bottom};
    try { return one(plan, {id, name: id}, ...spots).items; } finally { delete kit.models[id]; }
  };
  const [key] = [...worldModels("city")].filter(k => k.startsWith("shophouses#"));
  expect(placed(key, 0).filter(p => p.foundation).length).toBeGreaterThan(20);
  const farm = placed("alpine_farmhouse", -2);
  expect(farm).toHaveLength(40);
  expect(farm.some(p => p.foundation)).toBe(false);
  // Its base of two metres reaches the ground under the middle and never hangs over the low side.
  farm.forEach((p, i) => expect(p.h-2).toBeLessThan(trees.pose(i).h));
});

test("cars hit what the library calls solid, at every place and from both sides", () => {
  const paint = {name: "Any"}, walls = (ref: typeof HOUSE, ...poses: Pose[]) => designWalls(trackScene(addObjects(road(), ref, poses)!, kit, 2), paint);
  const [wall, ...none] = walls(HOUSE, at(100, 40), at(200, 40, {turn: 90}));
  expect(none).toEqual([]);
  expect(wall.position).toHaveLength(18);
  expect(wall.indices).toHaveLength(12);
  expect([...wall.position.subarray(0, 3)]).toEqual([100, expect.any(Number), 40]);
  // Turned counter-clockwise, its first wall runs north.
  expect(wall.position[12]).toBeCloseTo(200, 4);
  expect(wall.position[14]).toBeCloseTo(39, 4);
  // Tipped onto its front, what was a metre above its foot is a metre before it.
  const [{position: p}] = walls(HOUSE, at(100, 40, {tilt: 90}));
  [p[6]-p[0], p[7]-p[1], p[8]-p[2]].forEach((v, i) => expect(v).toBeCloseTo([0, 0, 1][i], 4));
  expect(walls(TREE, at(100, 40))).toEqual([]);
});

test("too many detailed solid objects are refused with a way out, and others are not", () => {
  const key = guestKey(HOUSE.id), before = kit.models[key], [part] = before.ready!, many = 60_000;
  kit.models[key] = {...before, ready: [{...part, position: new Float32Array(3*many), normal: new Float32Array(3*many), uv: new Float32Array(2*many), indices: new Uint32Array(3*many)}]};
  const plan = addObjects(road(), HOUSE, Array.from({length: 400}, (_, i) => at(5+i/2, 60)))!, build = () => trackScene(plan, kit, 2).count;
  try {
    expect(build).toThrow(/without collision/);
    kit.models[key].guest!.solid = false;
    expect(build()).toBe(400);
  } finally { before.guest!.solid = true; kit.models[key] = before; }
});

test("a model that is gone shows a box, and the export names it", () => {
  const plan = addObjects(road(), GONE, [at(100, 40)])!;
  expect(stand(plan).items).toHaveLength(1);
  for (const format of ["ac", "glb"] as const) expect(() => trackScene(plan, kit, 2, format)).toThrow(/Old barn/);
});

test("an own house leaves Fast Design as it is, apart from what would stand in it", () => {
  const models: Kit["models"] = {...kit.models};
  for (const key of worldModels("norway")) models[key] = {size: [4, 3, 2], bottom: 0, parts: [], origin: [0, 0, 0]};
  const plan = road({looks: undefined, fastDesign: {world: "norway", seed: 1, density: 60, roadside: true}}), dressed = addObjects(plan, HOUSE, [at(150, 60)])!;
  const list = (p: Layout) => trackScene(p, {models, sheets: {}}, 2).meshes.filter(m => m.matrices && m.name !== "House" && m.name !== "Tree").map(m => [m.name, m.matrices!.length]);
  expect(list(plan).length).toBeGreaterThan(3);
  const count = (p: Layout) => list(p).reduce((n, [, length]) => n+Number(length)/16, 0);
  expect(count(plan)-count(dressed)).toBeLessThan(8);
  expect(list(addObjects(plan, TREE, [at(150, 60)])!)).toEqual(list(plan));
  expect(changeObjects(dressed, new Set(), p => p).objects).toEqual(dressed.objects!);
});

