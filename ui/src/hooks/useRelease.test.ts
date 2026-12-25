import {expect, test} from "bun:test";
import {installQuestion} from "./useRelease";

test("the question names how much an update loads, program and assets together", () => {
  expect(installQuestion("0.8.4", {program: 99e6, assets: 13e6})).toBe(
    "Install Map2Lap 0.8.4? It downloads 112 MB, then Map2Lap restarts; your settings, tracks and map data stay.");
  expect(installQuestion("0.8.4", {program: 99e6, assets: 0})).toContain("It downloads 99 MB");
});

test("the question stays without a size when a part of it is not known", () => {
  const plain = "Install Map2Lap 0.8.4? Map2Lap restarts; your settings, tracks and map data stay.";
  expect(installQuestion("0.8.4", {program: 99e6, assets: null})).toBe(plain);
  expect(installQuestion("0.8.4", {program: null, assets: 5e6})).toBe(plain);
  expect(installQuestion("0.8.4", null)).toBe(plain);
});
