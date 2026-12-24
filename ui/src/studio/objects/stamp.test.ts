import {expect, test} from "bun:test";
import {add, blank} from "../layout";
import {addObjects, poseOf} from "./objects";
import {along, footprints, held, pickUp, put, turnedBy, UNCHANGED} from "./stamp";

const house = {id: "a".repeat(64), name: "House"}, tree = {id: "b".repeat(64), name: "Tree"};
const at = (x: number, y: number, more = {}) => ({x, y, turn: 0, raise: 0, scale: 1, ...more});
const plan = addObjects(addObjects(add(blank(), [{x: 0, y: 0}, {x: 400, y: 0}]), house, [at(10, 20, {turn: 30})])!, tree, [at(14, 20, {raise: 2, scale: .5})])!;
const [one, two] = plan.objects!.rows.map(r => r[0]);

test("a new model is put down at the pointer as it is set", () => {
  const next = put(plan, [{ref: house, pose: at(0, 0)}], {x: 100, y: 50}, {turn: 45, raise: 1, scale: 2})!, rows = next.objects!.rows;
  expect(rows).toHaveLength(3);
  expect(poseOf(rows[2])).toEqual({x: 100, y: 50, turn: 45, raise: 1, scale: 2});
});

test("a group is copied with the places its parts have to each other, and turns as one", () => {
  const stamp = pickUp(plan, [one, two]);
  const copied = put(plan, stamp, {x: 100, y: 0}, UNCHANGED)!.objects!.rows.slice(2).map(poseOf);
  expect(copied).toEqual([at(98, 0, {turn: 30}), at(102, 0, {raise: 2, scale: .5})]);
  const turned = put(plan, stamp, {x: 100, y: 0}, {turn: 90, raise: 0, scale: 2})!.objects!.rows.slice(2).map(poseOf);
  // Counter-clockwise from above, with y running south: what lay east now lies north.
  expect(turned).toEqual([at(100, 4, {turn: 120, scale: 2}), at(100, -4, {turn: 90, raise: 2, scale: 1})]);
});

test("what is in the hand is shown with the number 0 and changes nothing", () => {
  const shown = held(plan, [{ref: tree, pose: at(0, 0)}], {x: 5, y: 6}, UNCHANGED)!;
  expect(shown.rows.map(r => r[0])).toEqual([one, two, 0]);
  expect(shown.rows[2].slice(1, 4)).toEqual([1, 5, 6]);
  expect(plan.objects!.rows).toHaveLength(2);
  expect(held(plan, null, {x: 0, y: 0}, UNCHANGED)).toBe(plan.objects!);
});

test("the wheel turns by 5°, raises by 10 cm and sizes by 5 %, as in the Editor", () => {
  expect(turnedBy("shift", 1)!(at(0, 0))).toEqual(at(0, 0, {turn: 5}));
  expect(turnedBy("ctrl", -1)!(at(0, 0))).toEqual(at(0, 0, {raise: -.1}));
  expect(turnedBy("alt", 1)!(at(0, 0))).toEqual(at(0, 0, {scale: 1.05}));
  expect(turnedBy("ctrlAlt", 1)).toBeNull();
});

test("with the terrain off an object shows as its footprint, turned and sized", () => {
  const boxes = new Map([[house.id, [-1, -2, 3, 2]]]), {objects} = put(plan, [{ref: house, pose: at(0, 0)}], {x: 100, y: 50}, {turn: 90, raise: 0, scale: 2})!;
  const [first, second] = footprints(objects!, boxes);
  expect(first).toHaveLength(4);
  // The tree has no known size yet, so the second one is the new house. Its long side runs north now.
  expect(footprints(objects!, boxes)).toHaveLength(2);
  expect(second.map(p => [Math.round(p.x), Math.round(p.y)])).toEqual([[96, 52], [96, 44], [104, 44], [104, 52]]);
});

test("the delete brush takes what its path passes, also between two places of a fast stroke", () => {
  expect(along(plan.objects, [{x: 0, y: 23}], 5)).toEqual([]);
  expect(along(plan.objects, [{x: 9, y: 23}], 5)).toEqual([one]);
  expect(along(plan.objects, [{x: -50, y: 20}, {x: 60, y: 20}], 1)).toEqual([one, two]);
  expect(along(undefined, [{x: 0, y: 0}], 5)).toEqual([]);
});
