import {expect, test} from "bun:test";
import {studioWait} from "./StudioLoading";
import type {AssetGroups} from "../types";

const view = (ready: boolean, percent: number, error: string | null = null): AssetGroups => ({error,
  groups: {songs: {title: "Song designs", ready: true, percent: 0}, library: {title: "The library", ready: true, percent: 0},
           studio: {title: "Track Studio", ready, percent}}});

test("Track Studio says how far its files are and that it opens by itself", () => {
  expect(studioWait(view(false, 45))).toBe("Track Studio is still loading (45 %). It opens by itself.");
});

test("files that are there, or a server that does not answer, are the usual wait", () => {
  expect(studioWait(view(true, 0))).toBe("Loading Track Studio…");
  expect(studioWait(null)).toBe("Loading Track Studio…");
});

test("a failed download names its reason while Map2Lap keeps trying", () => {
  expect(studioWait(view(false, 45, "The files could not be loaded from GitHub."))).toBe(
    "Track Studio is still loading (45 %). The files could not be loaded from GitHub. Map2Lap tries again.");
});
