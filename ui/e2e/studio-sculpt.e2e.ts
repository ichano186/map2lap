import {button, expect, test} from "./fixtures";
import {add, blank} from "../src/studio/layout";
import {encodeTile} from "../src/studio/measured/map";

test.use({contextOptions: {reducedMotion: "reduce"}});

test("Smooth starts at five metres and remembers its own size between sculpt tools", async ({page}) => {
  const plan = add({...blank(), name: "Meadow"}, [{x: -90, y: 0}, {x: 90, y: 0}]);
  await page.goto("/");
  await page.getByTestId("nav-studio").click();
  await page.getByTestId("studio-file").setInputFiles({name: "meadow.m2l.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(plan))});
  await expect(page.getByLabel("Blueprint name")).toHaveValue(plan.name);
  await page.getByRole("tab", {name: "Design", exact: true}).click();
  const size = page.getByLabel("Terrain brush size", {exact: true}), slider = page.getByLabel("Adjust terrain brush size", {exact: true});
  await button(page, "Smooth").click();
  await expect(size).toHaveValue("5");
  await slider.press("End");
  await expect(size).toHaveValue("100");
  await slider.press("Home");
  await slider.press("ArrowRight");
  await expect(size).toHaveValue("5");
  await size.fill("17");
  await size.press("Enter");
  await button(page, "Raise").click();
  await expect(size).toHaveValue("40");
  await size.fill("130");
  await size.press("Enter");
  await button(page, "Lower").click();
  await expect(size).toHaveValue("100");
  await button(page, "Smooth").click();
  await expect(size).toHaveValue("17");
  await button(page, "Flatten").click();
  await expect(size).toHaveValue("100");
});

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

test("a second stroke on the same soil and Undo keep the uploaded land, narrowing it rebuilds", async ({page}) => {
  await page.addInitScript(() => {
    const workers = new WeakSet<Worker>();
    const ground = new WeakSet<Float32Array>();
    let replies = "", uploads = 0;
    Worker.prototype.postMessage = new Proxy(Worker.prototype.postMessage, {apply(send, worker, args) {
      if (args[0]?.settings && !workers.has(worker)) {
        workers.add(worker);
        worker.addEventListener("message", ({data}: MessageEvent) => {
          if (data?.positions) {
            ground.add(data.positions);
            replies += "F";
          } else if (data?.patch) replies += "P";
          document.body.dataset.replies = replies;
        });
      }
      return Reflect.apply(send, worker, args);
    }});
    const gl = WebGL2RenderingContext.prototype;
    gl.bufferData = new Proxy(gl.bufferData, {apply(allocate, context, args) {
      if (ground.has(args[1])) document.body.dataset.landBuffers = String(++uploads);
      return Reflect.apply(allocate, context, args);
    }});
  });
  const tile = encodeTile({x: -128, z: -128, step: 2, across: 128, down: 128, values: new Float32Array(129**2),
    faces: new Uint8Array(128**2).fill(3), edges: new Float32Array(), triangles: new Uint32Array()});
  const plan = add({...blank(), name: "Meadow", heightMap: {tiles: [tile]}}, [{x: -90, y: 0}, {x: 90, y: 0}]);
  await page.goto("/");
  await page.getByTestId("nav-studio").click();
  await page.getByTestId("studio-file").setInputFiles({name: "meadow.m2l.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(plan))});
  await expect(page.getByLabel("Blueprint name")).toHaveValue(plan.name);
  await page.getByRole("tab", {name: "Design", exact: true}).click();
  const canvas = page.getByTestId("studio-preview").locator("canvas"), body = page.locator("body");
  await expect(canvas).toHaveAttribute("data-terrain", "ready");
  await button(page, "Raise").click();
  const size=page.getByLabel("Terrain brush size",{exact:true});
  await size.fill("24");
  await size.press("Enter");
  const box = (await canvas.boundingBox())!;
  const dab = async () => {
    await page.mouse.move(box.x+box.width*.5, box.y+box.height*.62);
    await expect(page.getByTestId("studio-brush-ring")).toBeVisible();
    await page.mouse.down();
    await page.mouse.move(box.x+box.width*.5+7, box.y+box.height*.62, {steps: 3});
    await page.mouse.up();
  };
  await dab();
  await expect(body).toHaveAttribute("data-replies", "FF");
  await expect(body).toHaveAttribute("data-land-buffers", "2");
  await dab();
  await expect(body).toHaveAttribute("data-replies", "FFP");
  await button(page, "Undo").click();
  await expect(body).toHaveAttribute("data-replies", "FFPP");
  await expect(body).toHaveAttribute("data-land-buffers", "2");
  const width=page.getByLabel("Terrain width",{exact:true});
  await width.fill("45");
  await width.press("Enter");
  await expect(body).toHaveAttribute("data-replies", "FFPPF");
  await expect(body).toHaveAttribute("data-land-buffers", "3");
});
