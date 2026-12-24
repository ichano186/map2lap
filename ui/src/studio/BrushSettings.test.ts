import {expect, test} from "bun:test";
import {brushFields} from "./BrushSettings";
import type {Studio} from "./useStudio";

const setLook = () => {};
const studio = (kind = "raise", mix = false, along = true) => ({sculpt: {look: {kind, size: 40, speed: 8, strength: .5, soft: 1}, setLook},
  ground: {look: {size: 8, strength: .7, soft: .5, patch: 4, mix}, setLook}, brush: {layer: "runoff", kind: along ? "along" : "free", width: 10, setWidth: () => {}}}) as unknown as Studio;
const usable = (...args: Parameters<typeof brushFields>) => brushFields(...args).filter(f => f.set).map(f => f.label);

test("every brush shows the same places and only its own values can be changed", () => {
  for (const held of ["sculpt", "brush", "texture"] as const) expect(brushFields(studio(), held)).toHaveLength(5);
  expect(usable(studio("raise"), "sculpt")).toEqual(["Size", "Soft edge", "Speed"]);
  expect(usable(studio("flatten"), "sculpt")).toEqual(["Size", "Strength", "Soft edge"]);
  expect(usable(studio(), "texture")).toEqual(["Size", "Strength", "Soft edge"]);
  expect(usable(studio("raise", true), "texture")).toEqual(["Size", "Strength", "Soft edge", "Patch size"]);
  expect(usable(studio(), "brush")).toEqual(["Width"]);
  expect(usable(studio("raise", false, false), "brush")).toEqual(["Size"]);
  expect(brushFields(studio(), "texture").map(f => f.value).slice(0, 3)).toEqual([8, 70, 50]);
});
