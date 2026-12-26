import {expect, test} from "bun:test";
import {libraryName} from "./library";

test("ground swatches distinguish painted snow from Snow and omit only the resolution", () => {
  expect(libraryName("Snow")).toBe("Snow");
  expect(libraryName("Snow (painted)")).toBe("Snow (painted)");
  expect(libraryName("Snow (painted) (1K)")).toBe("Snow (painted)");
  expect(libraryName("Snow - fresh (1K)")).toBe("Snow - fresh");
});
