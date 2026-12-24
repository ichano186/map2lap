import {expect, test} from "bun:test";
import {brushFields, objectFields} from "./BrushSettings";
import type {Studio} from "./useStudio";

const setLook = () => {};
let told: [string, number] | null = null;
const studio = (kind = "raise", mix = false, along = true) => ({sculpt: {look: {kind, size: 40, speed: 8, strength: .5, soft: 1}, setLook},
  ground: {look: {size: 8, strength: .7, soft: .5, patch: 4, mix}, setLook}, brush: {layer: "runoff", kind: along ? "along" : "free", width: 10, setWidth: () => {}},
  objects: {group: {size: {radius: 10, density: 12, spacing: 2}, set: (key: string, value: number) => { told = [key, value]; }}, radius: 5, setRadius: (value: number) => { told = ["remove", value]; }}}) as unknown as Studio;
const usable = (...args: Parameters<typeof brushFields>) => brushFields(...args).filter(f => f.set).map(f => f.label);

test("every brush shows the same places and only its own values can be changed", () => {
  for (const held of ["sculpt", "brush", "texture", "group", "remove"] as const) expect(brushFields(studio(), held).map(f => f.label).slice(1)).toEqual(["Strength", "Soft edge", "Speed", "Patch size", "Density", "Spacing"]);
  expect(usable(studio("raise"), "sculpt")).toEqual(["Size", "Soft edge", "Speed"]);
  expect(usable(studio("flatten"), "sculpt")).toEqual(["Size", "Strength", "Soft edge"]);
  expect(usable(studio(), "texture")).toEqual(["Size", "Strength", "Soft edge"]);
  expect(usable(studio("raise", true), "texture")).toEqual(["Size", "Strength", "Soft edge", "Patch size"]);
  expect(usable(studio(), "brush")).toEqual(["Width"]);
  expect(usable(studio("raise", false, false), "brush")).toEqual(["Size"]);
  expect(brushFields(studio(), "texture").map(f => f.value).slice(0, 3)).toEqual([8, 70, 50]);
  expect(usable(studio(), "group")).toEqual(["Size", "Density", "Spacing"]);
  expect(usable(studio(), "remove")).toEqual(["Size"]);
});

test("the brushes for objects show their size across, like all others, and keep their radius", () => {
  const [size, , , , , density] = brushFields(studio(), "group"), [wipe] = brushFields(studio(), "remove");
  expect([size.value, density.value, wipe.value]).toEqual([20, 12, 10]);
  size.set!(30);
  expect(told).toEqual(["radius", 15]);
  wipe.set!(3);
  expect(told).toEqual(["remove", 1.5]);
});

test("an object shows its values, and without one they stay in view and are off", () => {
  let set: unknown[] = [];
  const [turn, raise, size] = objectFields({values: {turn: 15, raise: 30, scale: 1.5}, set: (...args) => { set = args; }});
  expect([turn.value, raise.value, size.value]).toEqual([15, 30, 150]);
  size.set!(200, true);
  expect(set).toEqual(["scale", 2, true]);
  const none = objectFields({values: null, set: () => {}});
  expect(none.map(f => [f.label, f.value, !!f.set])).toEqual([["Turn", 0, false], ["Raise", 0, false], ["Size", 100, false]]);
});
