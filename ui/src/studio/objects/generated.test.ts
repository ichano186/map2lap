import {expect, test} from "bun:test";
import type {Kit} from "../model";
import type {Placement} from "../scenery";
import {adopt, clear, clearOf, grasp, kitKeys, membersOf, modelKey, replanned, sitesOf} from "./generated";
import {guestKey} from "./glbModel";
import {addObjects, MAX_CLEARED, MAX_OBJECTS, removeObjects} from "./objects";
import {add, blank} from "../layout";
import {validate} from "../project";

const size = (w: number, h: number, d: number, more = {}) => ({size: [w, h, d] as [number, number, number], bottom: 0, origin: [1, 2, 3] as [number, number, number], parts: [], ...more});
const HOUSE = {id: "a".repeat(64), name: "House"}, BENCH = {id: "b".repeat(64), name: "Bench"};
const guest = (building: boolean) => ({guest: {name: "", solid: false, building, missing: false}});
const bank: Kit["models"] = {"tree/fir": size(4, 9, 4), "redwood:trunk0": size(2, 5, 2), "wasteland:pump": size(6, 6, 3), "wasteland:beam": size(1, 1, 1), "wasteland:crank": size(1, 1, 1), "wasteland:link": size(1, 1, 1),
  [guestKey(HOUSE.id)]: size(10, 5, 6, guest(true)), [guestKey(BENCH.id)]: size(10, 1, 6, guest(false))};
const item = (key: string, x: number, z: number, more: Partial<Placement> = {}): Placement => ({key, x, z, h: 3, yaw: 0, scale: 1, layer: "vegetation", ...more});
const road = () => add(blank(), [{x: 0, y: 0}, {x: 300, y: 0}]);

test("a plant picked up from a design keeps all its parts on the vegetation layer",()=>{
  const shrub=guestKey("map2lap/tea"),models={...bank,[shrub]:size(1,1,1,{guest:{...guest(false).guest,vegetation:true}})};
  const layers=(id:string)=>membersOf(id,item(modelKey(id),4,5,{layer:undefined}),models).map(p=>p.layer);
  expect(layers("tree/fir|redwood:trunk0")).toEqual(["vegetation","vegetation"]);
  expect(layers("alpine_arnica")).toEqual(["vegetation"]);
  expect(layers("map2lap/tea")).toEqual(["vegetation"]);
  expect(layers(HOUSE.id)).toEqual([undefined]);
});

test("a tree with its trunk and a pump with its moving parts are one object, and what hangs on the road is none", () => {
  const items = [item("rail", 0, 0, {layer: "barriers"}), item("tree/fir", 10, 20), item("redwood:trunk0", 10, 20), item("tree/fir", 30, 20), item("wasteland:pump", 50, 20, {layer: "props"}),
    ...["beam", "crank", "link"].map((k, i) => item("wasteland:"+k, 51+i, 20, {layer: "props"})), item("tree/fir", 90, 0, {layer: undefined}), item("tree/fir", 70, 0, {tilt: .3})];
  const sites = sitesOf(items);
  expect(sites.map(s => [s.id, s.from, s.to, s.loose])).toEqual([["tree/fir|redwood:trunk0", 1, 3, true], ["tree/fir", 3, 4, true], ["wasteland:pump", 4, 8, true], ["tree/fir", 9, 10, false]]);
  // Placed again by its name, it has the same parts.
  expect(membersOf(sites[0].id, items[1], bank).map(p => p.key)).toEqual(["tree/fir", "redwood:trunk0"]);
  expect(membersOf(sites[2].id, items[4], bank).map(p => p.key)).toEqual(["wasteland:pump", "wasteland:beam", "wasteland:crank", "wasteland:link"]);
  expect(membersOf(sites[2].id, items[4], bank)[1]).toMatchObject({x: 51, h: 5, z: 23});
});

test("a model of the library is told from one of the kit, by its hash or by the name of one of ours", () => {
  for (const id of [HOUSE.id, "map2lap/song_alpine_fence", "map2lap/at-town-sign"]) expect([modelKey(id), kitKeys(id)]).toEqual([guestKey(id), []]);
  for (const id of ["orbit/rock1", "medina:rose", "tree/fir"]) expect([modelKey(id), kitKeys(id)]).toEqual([id, [id]]);
});

test("a cleared place loses its object with all parts, and everything else stays where it is", () => {
  const items = [item("tree/fir", 10, 20), item("redwood:trunk0", 10, 20), item("tree/fir", 11, 20), item("rail", 10, 20, {layer: "barriers"})];
  expect(clearOf(items, sitesOf(items), {cleared: [[10, 20]]}, bank)).toEqual([items[2], items[3]]);
  expect(clearOf(items, sitesOf(items), {}, bank)).toBe(items);
  expect(clearOf(items, sitesOf(items), {cleared: [[200, 20]]}, bank)).toBe(items);
});

test("a house of the author clears what stands in it, a bench does not", () => {
  const items = [item("tree/fir", 104, 50), item("tree/fir", 100, 54), item("tree/fir", 120, 50)], pose = {x: 100, y: 50, turn: 0, raise: 0, scale: 1};
  const left = (ref: typeof HOUSE, turn = 0) => clearOf(items, sitesOf(items), addObjects(road(), ref, [{...pose, turn}])!, bank).map(p => p.x);
  expect(left(HOUSE)).toEqual([100, 120]);
  expect(left(HOUSE, 90)).toEqual([104, 120]);
  expect(left(BENCH)).toEqual([104, 100, 120]);
});

test("touching a generated object makes it the author's and keeps its place free, in one step", () => {
  const picked = [{id: "tree/fir|redwood:trunk0", pose: {x: 10, y: 20, turn: 45, raise: -.5, scale: 1.2}}], {plan, ids} = adopt(road(), picked)!;
  expect(plan.objects).toEqual({models: [{id: picked[0].id, name: "tree/fir"}], rows: [[ids[0], 0, 10, 20, 45, -.5, 1.2]]});
  expect(plan.cleared).toEqual([[10, 20]]);
  expect(validate(plan)).toEqual(plan);
  // Deleting it later leaves the place free.
  expect(removeObjects(plan, new Set(ids)).cleared).toEqual([[10, 20]]);
  expect(() => validate({...plan, cleared: [[1, Infinity]]})).toThrow();
  expect(() => validate({...plan, objects: {...plan.objects!, models: [{id: "a b<", name: ""}]}})).toThrow();
});

test("a mixed selection keeps its order when its generated objects become the author's", () => {
  const plan = addObjects(road(), HOUSE, [{x: 1, y: 60, turn: 0, raise: 0, scale: 1}])!, house = plan.objects!.rows[0][0], pose = {x: 10, y: 20, turn: 0, raise: 0, scale: 1};
  const got = grasp(plan, [-3, house, -9], [{number: -3, id: "tree/fir", pose}])!;
  expect(got.ids).toEqual([plan.nextId, house]);
  expect(got.plan.objects!.rows).toHaveLength(2);
});

test("a dense forest can be thinned out far beyond the number of objects that an author may own", () => {
  const trees = (n: number) => Array.from({length: n}, (_, i) => ({id: "tree/fir", pose: {x: i, y: 50, turn: 0, raise: 0, scale: 1}}));
  // A Touge circuit of 4 km has 50,000 trees.
  expect(MAX_CLEARED).toBeGreaterThanOrEqual(2*50_000);
  const some = clear(road(), trees(MAX_OBJECTS+1))!, all = clear(some, trees(MAX_CLEARED-MAX_OBJECTS-1))!;
  expect(validate(all).cleared).toHaveLength(MAX_CLEARED);
  expect(clear(all, trees(1))).toBeNull();
});

test("the starting distribution keeps library IDs and independent co-located objects", () => {
  const items = [HOUSE, BENCH].map(({id}) => item(guestKey(id), 20, 40, {ref:id}));
  expect(sitesOf(items)).toEqual([HOUSE, BENCH].map(({id},from)=>({id,from,to:from+1,loose:true})));
});

test("removing a third design after saving keeps the author's original clearing", () => {
  const base = {...road(), resources:{scenery:"1".repeat(64)}, cleared:[[10,20]] as [number,number][]};
  let plan:typeof base|ReturnType<typeof replanned> = base;
  for (const world of ["alpine","norway","alpine"] as const) {
    plan = replanned(plan, {...plan, fastDesign:{world,seed:1,density:100,roadside:true}});
    expect(plan.cleared).toBeUndefined();
    plan = {...plan,cleared:[[30,40]]};
  }
  const restored = validate(JSON.parse(JSON.stringify(plan)));
  expect(replanned(restored,{...restored,fastDesign:undefined}).cleared).toEqual([[10,20]]);
});

test("cleared places last until another variation or design is chosen", () => {
  const design = {world: "alpine" as const, seed: 1, density: 100, roadside: true}, before = {...road(), fastDesign: design, cleared: [[10, 20]] as [number, number][]};
  expect(replanned(before, {...before, name: "x"}).cleared).toEqual([[10, 20]]);
  expect(replanned(before, {...before, fastDesign: {...design, density: 50}}).cleared).toEqual([[10, 20]]);
  expect("cleared" in replanned(before, {...before, fastDesign: {...design, seed: 2}})).toBe(false);
  expect("cleared" in replanned(before, {...before, fastDesign: {...design, world: "norway"}})).toBe(false);
});

test("the grandstand of a design is taken up and deleted like a house, and no change of the road brings it back", () => {
  const key = "alpine_grandstand", bank = {[key]: size(30, 8, 12), rail: size(4, 1, 1)}, at = (x: number, more = {}): Placement => ({key, x, z: 5, h: 0, yaw: 1, scale: 1, pose: Array(16).fill(0), ...more});
  const items = [at(0, {key: "rail"}), at(10)], all = sitesOf(items);
  expect(all).toEqual([{id: key, from: 1, to: 2, loose: true}]);
  const plan = {...road(), looks: {pit: "alpine" as const}}, picked = {id: key, pose: {x: 10, y: 5, turn: 57, raise: 0, scale: 1}};
  const gone = clear(plan, [picked])!, own = adopt(plan, [picked])!.plan;
  expect(gone.looks).toEqual({pit: "alpine", noStand: true});
  expect(gone.cleared).toBeUndefined();
  expect(validate(own).objects!.rows).toHaveLength(1);
  expect(own.looks?.noStand).toBe(true);
  const moved = [items[0], at(300)];
  expect(clearOf(moved, sitesOf(moved), {noStand: true}, bank)).toEqual([items[0]]);
  expect(clearOf(moved, sitesOf(moved), {}, bank)).toBe(moved);
});

test("selecting a tree takes just its assembly, even on a large map after terrain or density changes", () => {
  const x = 42005.123456, z = -35000.056789;
  const items = [item("tree/fir", x, z), item("redwood:trunk0", x, z), item("tree/fir", x+.1, z)];
  const chosen = {number:-7000001, id:sitesOf(items)[0].id, pose:{x: Math.fround(x), y: Math.fround(z), turn:0, raise:0, scale:1}};
  const before = road(), plan = clear(before, [chosen])!;
  expect(clearOf(items, sitesOf(items), plan, bank)).toEqual([items[2]]);
  expect(clearOf(items, sitesOf(items), before, bank)).toBe(items);
  const again = [item("tree/fir", 10, 30), ...items.map(p => ({...p, h: 4}))];
  const moved = adopt(before, [chosen])!.plan;
  expect(clearOf(again, sitesOf(again), moved, bank)).toEqual([again[0],again[3]]);
  // This site number now belongs to a different object.
  const other = [item("tree/fir", x, z)];
  expect(clearOf(other, sitesOf(other), plan, bank)).toBe(other);
});

test("deleting one of several objects on one foot survives three design changes, save and Remove", () => {
  const items = [HOUSE, BENCH, BENCH].map(({id}, h) => item(guestKey(id), 20, 40, {ref:id, h}));
  const chosen = {number:-2000003, id:BENCH.id, pose:{x:20, y:40, turn:0, raise:0, scale:1}};
  const base = clear({...road(),resources:{scenery:"1".repeat(64)}}, [chosen])!;
  let plan = base;
  for (const world of ["alpine","norway","alpine"] as const) {
    plan = replanned(plan, {...plan, fastDesign:{world,seed:1,density:100,roadside:true}});
    expect(plan.cleared).toBeUndefined();
    plan = {...plan,cleared:[[30,40]]};
  }
  const saved = validate(JSON.parse(JSON.stringify(plan)));
  const back = replanned(saved, {...saved,fastDesign:undefined});
  expect(clearOf(items, sitesOf(items), back, bank)).toEqual(items.slice(0,2));
  expect(clearOf(items, sitesOf(items), clear(back,[{...chosen,number:-1000002}])!, bank)).toEqual([items[0]]);
  expect(clearOf(items, sitesOf(items), back, bank)).toEqual(items.slice(0,2));
  // After renumbering, two identical candidates must never turn one selection into a group deletion.
  const reordered = [items[1],items[2],items[0]];
  expect(clearOf(reordered, sitesOf(reordered), back, bank)).toBe(reordered);
});

test("an erase brush and existing two-coordinate clearings still remove an area", () => {
  const items = [10,10.3,11].map(x => item("tree/fir",x,20));
  const chosen = {number:-1,id:"tree/fir",pose:{x:10,y:20,turn:0,raise:0,scale:1}};
  const swept = clear(road(),[chosen],true)!;
  expect(swept.cleared).toEqual([[10,20]]);
  expect(clearOf(items,sitesOf(items),swept,bank)).toEqual([items[2]]);
});

test("a blueprint checks both active and saved exact clearings", () => {
  for (const name of ["cleared","initialCleared"]) {
    const read = (...row:unknown[]) => validate({...road(),[name]:[row]});
    expect(() => read(0,5,"tree/fir",0)).not.toThrow();
    for (const row of [[0,5,"tree/fir"],[0,5,"tree/fir",-1],[0,5,"tree/fir",1.3],[0,5,"tree/fir",1e6],[0,5,"<bad>",0],[0,5,{},0],[NaN,0,"tree/fir",0]]) expect(() => read(...row)).toThrow();
  }
});
