import {expect, test} from "bun:test";
import {add, blank, type Layout} from "../layout";
import {decode, validate} from "../project";
import {addObjects, changeObjects, MAX_OBJECTS, poseOf, refOf, removeObjects, type ObjectRow, type Pose} from "./objects";
import {mixtureOf, named} from "./libraryRefs";
import type {LibraryModel} from "../../editor/library/ModelLibrary";

const house = {id: "a".repeat(64), name: "House"}, tree = {id: "b".repeat(64), name: "Tree"};
const road = () => add(blank(), [{x: 0, y: 0}, {x: 400, y: 0}]);
const at = (x: number, y: number, more: Partial<Pose> = {}): Pose => ({x, y, turn: 0, raise: 0, scale: 1, ...more});
const some = () => addObjects(addObjects(road(), house, [at(10, 20), at(30, 40)])!, tree, [at(50, 60, {turn: 90})])!;

test("placed objects get numbers of their own and share the entry of their model", () => {
  const plan = addObjects(some(), house, [at(1, 2)])!, {models, rows} = plan.objects!;
  expect(models).toEqual([house, tree]);
  expect(rows.map(r => r[1])).toEqual([0, 0, 1, 0]);
  const ids = [...plan.nodes.map(n => n.id), ...rows.map(r => r[0])];
  expect(new Set(ids).size).toBe(ids.length);
  expect(Math.max(...ids)).toBeLessThan(plan.nextId);
  expect(poseOf(rows[2])).toEqual(at(50, 60, {turn: 90}));
});

test("a layout knows our own models by name, since their hash changes with every update, and an import by its hash", () => {
  const birch = {id: "c".repeat(64), name: "Birch", builtin: {name: "birch"}} as LibraryModel, rock = {id: "d".repeat(64), name: "Kenney - Rock"} as LibraryModel;
  expect([birch, rock].map(refOf)).toEqual(["map2lap/birch", rock.id]);
  expect([birch, rock].map(named)).toEqual([{id: "map2lap/birch", name: "Birch"}, {id: rock.id, name: "Rock"}]);
  const plan = addObjects(road(), named(birch), [at(10, 20)])!, updated = addObjects(plan, named({...birch, id: "e".repeat(64)}), [at(30, 40)])!;
  expect(updated.objects!.models).toEqual([{id: "map2lap/birch", name: "Birch"}]);
  expect(decode(JSON.stringify(updated))).toEqual(updated);
  // The brush plants a mixture under the same names.
  const entry = {weight: 1, minScale: 1, maxScale: 1}, group = {id: "g", name: "Wood", entries: [{...entry, model: rock.id}, {...entry, model: birch.id}], randomPosition: false};
  expect(mixtureOf(group, [birch, rock])).toEqual({name: "Wood", randomPosition: false, models: [birch, rock].map(named), entries: [{...entry, model: rock.id}, {...entry, model: "map2lap/birch"}]});
});

test("only the chosen objects change, within what an object can have", () => {
  const plan = some(), [first] = plan.objects!.rows[0], change = (to: Partial<Pose>) => poseOf(changeObjects(plan, new Set([first]), p => ({...p, ...to})).objects!.rows[0]);
  const moved = changeObjects(plan, new Set([first]), p => ({...p, x: p.x+1.23456, turn: p.turn+190}));
  expect(poseOf(moved.objects!.rows[0])).toEqual(at(11.235, 20, {turn: -170}));
  expect(moved.objects!.rows.slice(1)).toEqual(plan.objects!.rows.slice(1));
  expect(change({raise: 500}).raise).toBe(100);
  expect(change({raise: -500}).raise).toBe(-100);
  expect(change({scale: 0}).scale).toBe(.1);
  expect(change({scale: 99}).scale).toBe(10);
  expect(plan).toEqual(some());
});

test("a tilted object keeps both angles in its row, and an upright one is as short as before", () => {
  const plan = some(), [first] = plan.objects!.rows[0], tip = (from: Layout, to: Partial<Pose>) => changeObjects(from, new Set([first]), p => ({...p, ...to}));
  const tilted = tip(plan, {tilt: 200, lean: -12.345678}), [row] = tilted.objects!.rows;
  expect(row as number[]).toEqual([...plan.objects!.rows[0], -160, -12.35]);
  expect(poseOf(row)).toEqual(at(10, 20, {tilt: -160, lean: -12.35}));
  expect(tip(plan, {lean: 5}).objects!.rows[0].slice(7)).toEqual([0, 5]);
  expect(decode(JSON.stringify(tilted))).toEqual(tilted);
  expect(removeObjects(tilted, new Set([plan.objects!.rows[1][0]])).objects!.rows[0]).toEqual(row);
  expect(tip(tilted, {tilt: 0, lean: 0})).toEqual(plan);
});

test("deleting drops models that nothing uses, and the whole list with the last object", () => {
  const plan = some(), ids = plan.objects!.rows.map(r => r[0]), left = removeObjects(plan, new Set(ids.slice(0, 2)));
  expect(left.objects!.models).toEqual([tree]);
  expect(left.objects!.rows.map(r => r[1])).toEqual([0]);
  expect("objects" in removeObjects(plan, new Set(ids))).toBe(false);
});

test("a layout takes a limited number of objects", () => {
  const many = (n: number) => Array.from({length: n}, (_, i) => at(i, 0)), full = addObjects(road(), house, many(MAX_OBJECTS))!;
  expect(full.objects!.rows).toHaveLength(MAX_OBJECTS);
  expect(validate(full)).toBe(full);
  expect(addObjects(full, house, many(1))).toBeNull();
});

test("a layout file keeps its objects, and a damaged list is refused", () => {
  const plan = some(), {rows, models} = plan.objects!;
  expect(decode(JSON.stringify(plan))).toEqual(plan);
  expect(decode(JSON.stringify(road()))).toEqual(road());
  const row = (k: number, v: unknown) => [...rows.slice(0, 2), rows[2].map((old, i) => i === k ? v : old)] as ObjectRow[];
  const broken: unknown[] = [null, [], {models, rows: "x"}, {models, rows: []}, {models: [{id: "x z<", name: "House"}, tree], rows}, {models: [{id: house.id}, tree], rows},
    {models: [house, house], rows}, {models, rows: [...rows, rows[0]]}, ...[[0, plan.nextId], [0, .5], [0, plan.nodes[0].id], [1, 2], [1, -1], [2, null], [3, 1e9], [4, 181], [5, 101], [6, 0], [6, 11]]
      .map(([k, v]) => ({models, rows: row(k!, v)})), {models, rows: [[...rows[0], 1]]}, {models, rows: [[...rows[0], 181, 0]]}, {models, rows: [[...rows[0], 0, null]]}, {models, rows: [[...rows[0], 1, 1, 1]]}];
  for (const objects of broken) expect(() => validate({...plan, objects} as Layout), JSON.stringify(objects)?.slice(-160)).toThrow();
});
