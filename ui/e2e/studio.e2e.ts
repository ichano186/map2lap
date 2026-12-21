import type {Page} from "@playwright/test";
import {button, centre, dragMouse, expect, test} from "./fixtures";
import type {Layout} from "../src/studio/layout";
import {STORAGE_KEY} from "../src/studio/project";

async function open(page: Page) {
  await page.goto("/");
  await page.getByRole("tab", {name: "Track Studio"}).click();
  await expect(page.getByTestId("studio-plan")).toBeVisible({timeout:3000});
}
const saved = (page: Page): Promise<Layout> =>
  page.evaluate(key => JSON.parse(localStorage.getItem(key)!), STORAGE_KEY);

async function onPlan(page: Page, x: number, y: number) {
  const box = (await page.getByTestId("studio-plan").boundingBox())!;
  return {x:Math.round(box.x + x*box.width), y:Math.round(box.y + y*box.height)};
}

async function click(page: Page, x: number, y: number) {
  const p = await onPlan(page,x,y);
  await page.mouse.click(p.x,p.y);
}

test("draw and reshape a section with fixed ends or move the whole curve offline", async ({page}) => {
  await open(page);
  await page.context().setOffline(true);
  await click(page,.2,.6);
  await click(page,.7,.6);
  await expect(page.getByTestId("studio-point")).toHaveCount(2);
  const mid = await onPlan(page,.45,.6);
  await dragMouse(page,mid,{...mid,y:mid.y-80});
  await expect(button(page,"Bézier")).toHaveAttribute("aria-pressed","true");
  await expect(page.getByTestId("studio-handle")).toHaveCount(2);
  const bend = await saved(page);
  expect(bend.nodes[0].curve.kind).toBe("bezier");
  const handle = await centre(page.getByTestId("studio-handle").first());
  await dragMouse(page,handle,{x:handle.x+18,y:handle.y+30});
  expect((await saved(page)).nodes[0].curve).not.toEqual(bend.nodes[0].curve);
  await button(page,"Undo").click();
  expect(await saved(page)).toEqual(bend);
  await page.keyboard.down("Shift");
  await dragMouse(page,{x:mid.x,y:mid.y-80},{x:mid.x+36,y:mid.y-60});
  await page.keyboard.up("Shift");
  const moved = await saved(page);
  expect(moved.nodes[0].x).toBeGreaterThan(bend.nodes[0].x);
  expect(moved.nodes[1].y).toBeGreaterThan(bend.nodes[1].y);
  expect(moved.nodes[0].curve).toEqual(bend.nodes[0].curve);
  await page.keyboard.press("Control+z");
  expect(await saved(page)).toEqual(bend);
  await page.keyboard.press("Control+Shift+z");
  expect(await saved(page)).toEqual(moved);
});

test("spiral, direction, width, banking and linked elevation survive a reload and an export", async ({page}) => {
  await open(page);
  await page.getByLabel("Layout name").fill("Goldcrest");
  await click(page,.32,.6);
  await click(page,.65,.6);
  await button(page,"Spiral").click();
  await expect(button(page,"Golden spiral")).toHaveAttribute("aria-pressed","true");
  await button(page,"Open out").click();
  await button(page,"Flip bend").click();
  await page.getByLabel("Sweep angle", {exact:true}).fill("135");
  await page.getByLabel("Sweep angle", {exact:true}).press("Enter");
  await click(page,.75,.32);
  await click(page,.27,.25);
  await button(page,"Circuit").click();
  await expect(page.getByTestId("studio-section")).toHaveCount(4);
  await page.getByTestId("studio-point").nth(2).click();
  for (const [label, value] of [["Point width","14"],["Bank angle","7"]]) {
    const input = page.getByLabel(label,{exact:true});
    await input.fill(value);
    await input.press("Enter");
  }
  const graph = page.getByTestId("studio-elevation");
  const at = await centre(graph);
  await dragMouse(page,at,{x:at.x,y:at.y-27});
  const plan = await saved(page);
  expect(plan.name).toEqual("Goldcrest");
  expect(plan.nodes[0].curve).toMatchObject({kind:"spiral", ratio:(1+Math.sqrt(5))/2});
  expect(Math.abs((plan.nodes[0].curve as {sweep:number}).sweep)).toBeCloseTo(135);
  expect(plan.nodes[2]).toMatchObject({width:14,bank:7});
  expect(plan.levels).toHaveLength(1);
  expect(plan.levels[0].h).toBeGreaterThan(0);
  await page.reload();
  await expect(page.getByTestId("studio-section")).toHaveCount(4);
  expect(await saved(page)).toEqual(plan);
  await button(page,"3D").click();
  await expect(page.getByTestId("studio-preview").locator("canvas")).toBeVisible();
  await button(page,"Plan").click();
  const download = page.waitForEvent("download");
  await button(page,"Save layout").click();
  const file = await download;
  await button(page,"New layout").click();
  await expect(page.getByTestId("studio-point")).toHaveCount(0);
  await page.getByTestId("studio-file").setInputFiles(await file.path());
  await expect(page.getByTestId("studio-point")).toHaveCount(4);
  expect(await saved(page)).toEqual(plan);
});

test("a freehand stroke joins clicks, accepts more points and can close a lap", async ({page}) => {
  await open(page);
  await click(page,.18,.5);
  await button(page,"Freehand").click();
  const from = await onPlan(page,.24,.45);
  await page.mouse.move(from.x,from.y);
  await page.mouse.down();
  for (const [x,y] of [[.35,.2],[.54,.21],[.7,.45],[.68,.7],[.55,.7]]) {
    const p = await onPlan(page,x,y);
    await page.mouse.move(p.x,p.y,{steps:10});
  }
  await page.mouse.up();
  const first = await saved(page);
  expect(first.nodes.length).toBeGreaterThan(4);
  expect(first.nodes.length).toBeLessThan(20);
  await button(page,"Undo").click();
  await expect(page.getByTestId("studio-point")).toHaveCount(1);
  await button(page,"Redo").click();
  await button(page,"Points").click();
  await click(page,.28,.8);
  const points = page.getByTestId("studio-point");
  await expect(points).toHaveCount(first.nodes.length+1);
  const last = await centre(points.last());
  await dragMouse(page,last,{x:last.x+32,y:last.y-20});
  await points.first().click();
  await expect(button(page,"Circuit")).toHaveAttribute("aria-pressed","true");
  await expect(page.getByTestId("studio-section")).toHaveCount(first.nodes.length+1);
  await page.getByRole("tab",{name:"Map2Lap"}).click();
  await expect(page.getByTestId("track-name")).toBeVisible();
  await page.getByRole("tab",{name:"Track Studio"}).click();
  await expect(points).toHaveCount(first.nodes.length+1);
});

test("split in place, adjust coordinates and move the section with the visible tool", async ({page}) => {
  await open(page);
  await click(page,.22,.52);
  await click(page,.78,.52);
  const mid = await onPlan(page,.5,.52);
  await page.mouse.dblclick(mid.x,mid.y);
  await expect(page.getByTestId("studio-point")).toHaveCount(3);
  const before = await saved(page);
  const input = page.getByLabel("Point X",{exact:true});
  await input.fill("10");
  await input.press("Enter");
  expect((await saved(page)).nodes[1].x).toBe(10);
  await button(page,"Undo").click();
  expect(await saved(page)).toEqual(before);
  const here = await onPlan(page,.36,.52);
  await page.mouse.click(here.x,here.y);
  await button(page,"Move section").click();
  await dragMouse(page,here,{x:here.x-30,y:here.y-18});
  const moved = await saved(page);
  expect(moved.nodes[0].x).toBeCloseTo(before.nodes[0].x-30);
  expect(moved.nodes[1].y).toBeCloseTo(before.nodes[1].y-18);
  expect(moved.nodes[2]).toEqual(before.nodes[2]);
  const handle = page.getByTestId("studio-point").last();
  const end = await centre(handle);
  await page.mouse.move(end.x,end.y);
  await page.mouse.down();
  await page.mouse.move(end.x-35,end.y+50);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  expect(await saved(page)).toEqual(moved);
  expect((await centre(handle)).x).toBeCloseTo(end.x,2);
  await handle.click({button:"right"});
  await expect(page.getByTestId("studio-point")).toHaveCount(2);
});

test("elevation selects the same spot in both views and keeps its position when the plan changes", async ({page}) => {
  await open(page);
  await click(page,.25,.5);
  await click(page,.75,.5);
  const graph = page.getByTestId("studio-elevation");
  const at = await centre(graph);
  await page.mouse.click(at.x,at.y-15);
  await page.mouse.move(0,0);
  const marker = page.getByTestId("studio-location");
  await expect(marker).toBeVisible();
  const before = await centre(marker);
  const height = page.getByLabel("Elevation height",{exact:true});
  await height.fill("21.5");
  await height.press("Enter");
  await page.getByTestId("studio-height").nth(1).click();
  await page.mouse.move(0,0);
  expect((await centre(marker)).x).toBeCloseTo(before.x,2);
  const old = await saved(page);
  expect(old.levels[0].h).toBe(21.5);
  const end = await centre(page.getByTestId("studio-point").last());
  await dragMouse(page,end,{x:end.x+75,y:end.y});
  expect((await saved(page)).levels).toEqual(old.levels);
  await page.getByTestId("studio-height").nth(1).click();
  await page.mouse.move(0,0);
  expect((await centre(marker)).x).toBeGreaterThan(before.x+30);
  await button(page,"Remove height").click();
  await expect(page.getByTestId("studio-height")).toHaveCount(2);
  expect((await saved(page)).levels).toHaveLength(0);
});

test("the browser can preview an example offline and recover from an invalid local file", async ({page}) => {
  await open(page);
  await page.context().setOffline(true);
  await button(page,/Try an example/).click();
  const plan = await saved(page);
  await page.getByTestId("studio-file").setInputFiles({name:"broken.m2l.json",mimeType:"application/json",buffer:Buffer.from("{}")});
  await expect(page.getByText("Could not open layout")).toBeVisible();
  expect(await saved(page)).toEqual(plan);
  await button(page,"3D").click();
  await expect(page.getByTestId("studio-preview").locator("canvas")).toBeVisible();
  const chart = page.getByTestId("studio-elevation");
  const {x,y} = await centre(chart);
  await page.mouse.click(x,y+20);
  expect((await saved(page)).levels.length).toBeGreaterThan(plan.levels.length);
  await button(page,"Plan").click();
  await page.keyboard.press("Control+z");
  expect(await saved(page)).toEqual(plan);
});

test("pick a road section in 3D and carry its settings back to the plan", async ({page}) => {
  await open(page);
  await click(page,.25,.5);
  await click(page,.75,.5);
  await page.keyboard.press("Escape");
  await button(page,"3D").click();
  const view = page.getByTestId("studio-preview").locator("canvas");
  await view.click();
  await expect(button(page,"Arc")).toBeVisible({timeout:2000});
  await button(page,"Arc").click();
  await expect(button(page,"Arc")).toHaveAttribute("aria-pressed","true");
  await button(page,"Plan").click();
  expect((await saved(page)).nodes[0].curve).toMatchObject({kind:"arc",sweep:90});
  await expect(button(page,"Arc")).toHaveAttribute("aria-pressed","true");
});

test("a freehand gesture previews the smoothed points before committing a single edit",async ({page})=>{
  await open(page);
  await button(page,"Freehand").click();
  const a = await onPlan(page,.22,.52), b = await onPlan(page,.4,.24), c = await onPlan(page,.68,.46);
  await page.mouse.move(a.x,a.y);
  await page.mouse.down();
  await page.mouse.move(b.x,b.y,{steps:10});
  await page.mouse.move(c.x,c.y,{steps:10});
  const anchors = page.getByTestId("studio-sketch-node");
  await expect(anchors).toHaveCount(3,{timeout:2000});
  expect(await saved(page)).toBeNull();
  await page.mouse.up();
  await expect(anchors).toHaveCount(0);
  expect((await saved(page)).nodes).toHaveLength(3);
  await button(page,"Undo").click();
  await expect(page.getByTestId("studio-point")).toHaveCount(0);
});

test("Ctrl+S includes a name still being typed, and Ctrl+Z works from a focused slider",async ({page})=>{
  await open(page);
  const title = page.getByLabel("Layout name");
  await title.fill("Ridge Run");
  const download = page.waitForEvent("download",{timeout:3000});
  await title.press("Control+s");
  const copy = await download;
  expect(copy.suggestedFilename()).toBe("Ridge Run.m2l.json");
  expect((await saved(page)).name).toBe("Ridge Run");
  const width = page.getByLabel("Adjust road width");
  await width.press("ArrowRight");
  expect((await saved(page)).width).toBe(10.5);
  await width.press("Control+z");
  expect((await saved(page)).width).toBe(10);
});
