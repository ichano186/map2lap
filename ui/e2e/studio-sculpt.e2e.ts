import {button, expect, test} from "./fixtures";
import {add, blank} from "../src/studio/layout";
import {encodeTile} from "../src/studio/measured/map";

test.use({contextOptions: {reducedMotion: "reduce"}});

for (const measured of [false, true]) test("the brush updates part of the "+(measured ? "measured" : "drawn")+" terrain while held and undoes in one step", async ({page}) => {
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype;
    gl.bufferSubData = new Proxy(gl.bufferSubData, {apply(target, ctx, args) {
      const values = args[2], count = args[4];
      if (ctx.canvas.dataset?.terrain === "ready" && args[0] === ctx.ARRAY_BUFFER && values instanceof Float32Array &&
          values.length > 3000 && count > 0 && count < values.length) document.body.dataset.dab = "local";
      return Reflect.apply(target, ctx, args);
    }});
  });
  const tile = encodeTile({x: -128, z: -128, step: 2, across: 128, down: 128, values: new Float32Array(129**2),
    faces: new Uint8Array(128**2).fill(3), edges: new Float32Array(), triangles: new Uint32Array()});
  const plan = add({...blank(), name: "Meadow", ...measured && {heightMap: {tiles: [tile]}}}, [{x: -90, y: 0}, {x: 90, y: 0}]);
  await page.goto("/");
  await page.getByTestId("nav-studio").click();
  await page.getByTestId("studio-file").setInputFiles({name: "meadow.m2l.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(plan))});
  await expect(page.getByLabel("Blueprint name")).toHaveValue(plan.name);
  await page.getByRole("tab", {name: "Design", exact: true}).click();
  const canvas = page.getByTestId("studio-preview").locator("canvas");
  await expect(canvas).toHaveAttribute("data-terrain", "ready");
  await button(page, "Raise").click();
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x+box.width*.5, box.y+box.height*.62);
  await expect(page.getByTestId("studio-brush-ring")).toBeVisible();
  const sculpt = async () => {
    const response = await page.request.get("/api/studio/draft", {headers: {"Content-Type": "application/x-map2lap-draft"}});
    return response.ok() ? (await response.json()).sculpt : null;
  };
  await page.mouse.down();
  await expect(page.locator("body")).toHaveAttribute("data-dab", "local");
  await expect.poll(sculpt).toBeUndefined();
  await page.mouse.up();
  await expect.poll(sculpt).toMatchObject({tiles: expect.any(Object)});
  await button(page, "Undo").click();
  await expect.poll(sculpt).toBeUndefined();
});
