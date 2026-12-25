import {expect, test} from "bun:test";
import {add, blank} from "../layout";
import {addObjects, changeObjects, poseOf} from "./objects";
import {along, held, pickUp, put, thinned, turnedBy, UNCHANGED} from "./stamp";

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

test("a copy is tilted like its source, and what is in the hand can be tilted before it is put down", () => {
  const tilted = changeObjects(plan, new Set([one]), p => ({...p, tilt: 20, lean: 5})), stamp = pickUp(tilted, [one]), look = {...UNCHANGED, tilt: 30};
  expect(poseOf(put(tilted, stamp, {x: 0, y: 0}, look)!.objects!.rows[2])).toEqual(at(0, 0, {turn: 30, tilt: 50, lean: 5}));
  expect(poseOf(held(tilted, stamp, {x: 0, y: 0}, look)!.rows[2])).toEqual(at(0, 0, {turn: 30, tilt: 50, lean: 5}));
});

test("the wheel turns and tilts by 5°, raises by 10 cm and sizes by 5 %", () => {
  expect(turnedBy("shift", 1)(at(0, 0))).toEqual(at(0, 0, {turn: 5}));
  expect(turnedBy("ctrl", -1)(at(0, 0))).toEqual(at(0, 0, {raise: -.1}));
  expect(turnedBy("alt", 1)(at(0, 0))).toEqual(at(0, 0, {scale: 1.05}));
  expect(turnedBy("ctrlAlt", -1)(at(0, 0))).toEqual(at(0, 0, {tilt: -5}));
  expect(turnedBy("ctrlAlt", 1)(at(0, 0, {tilt: 10, lean: 3}))).toEqual(at(0, 0, {tilt: 15, lean: 3}));
});

test("the delete brush takes what its path passes, also between two places of a fast stroke", () => {
  expect(along(plan.objects, [{x: 0, y: 23}], 5)).toEqual([]);
  expect(along(plan.objects, [{x: 9, y: 23}], 5)).toEqual([one]);
  expect(along(plan.objects, [{x: -50, y: 20}, {x: 60, y: 20}], 1)).toEqual([one, two]);
  expect(along(undefined, [{x: 0, y: 0}], 5)).toEqual([]);
});

test("a weaker delete brush takes a share of the objects, the same ones all through a stroke and others in the next", () => {
  // Those of a design have negative numbers.
  const ids = Array.from({length: 2000}, (_, i) => i%2 ? i+1 : -i-1), some = thinned(ids, .3, 7);
  expect(some.length/ids.length).toBeCloseTo(.3, 1);
  expect(some.filter(id => id < 0).length/some.length).toBeCloseTo(.5, 1);
  // A growing stroke never spares what it has already marked.
  expect(thinned(ids.slice(0, 500), .3, 7)).toEqual(some.filter(id => ids.indexOf(id) < 500));
  const left = ids.filter(id => !some.includes(id));
  expect(thinned(left, .3, 7)).toEqual([]);
  expect(thinned(left, .3, 8).length/left.length).toBeCloseTo(.3, 1);
  // More strength only adds to them.
  const more = new Set(thinned(ids, .6, 7));
  expect(some.every(id => more.has(id))).toBe(true);
  expect(thinned(ids, 1, 7)).toEqual(ids);
});
