import {expect, test} from "bun:test";
import {coresOf} from "./cores";

test("the CPU usage of the settings counts the threads, and one always stays free", () => {
  expect([coresOf(32, 75), coresOf(32, 100), coresOf(32, 5), coresOf(2, 75), coresOf(1, 100)]).toEqual([24, 31, 2, 1, 1]);
});
