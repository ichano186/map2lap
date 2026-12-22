import type {Page} from "@playwright/test";
import {button, centre, dragMouse, expect, openSettings, test} from "./fixtures";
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
  await button(page,"2D").click();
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
  await button(page,"2D").click();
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
  await button(page,"2D").click();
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

test("the plan colours the actual height, labels both extremes and follows edits without changing the saved layout",async ({page})=>{
  await open(page);
  await click(page,.25,.5);
  await click(page,.75,.5);
  const toggle = page.getByRole("switch",{name:"Elevation colours"});
  const scale = page.getByTestId("studio-height-legend");
  const bands = page.getByTestId("studio-height-bands");
  await expect(toggle).toBeVisible();
  await expect(scale).toBeHidden();
  await expect(bands).toHaveCount(0);
  const graph = page.getByTestId("studio-elevation");
  const at = await centre(graph);
  await page.mouse.click(at.x,at.y-15);
  const number = page.getByLabel("Elevation height",{exact:true});
  await number.fill("28.5");
  await number.press("Enter");
  await page.keyboard.press("Escape");
  await expect(toggle).toHaveAttribute("aria-checked","true",{timeout:2000});
  await expect(scale).toContainText("0 m");
  await expect(scale).toContainText("28.5 m");
  await expect(bands).toBeVisible();
  const low = bands.locator("path").first(), high = bands.locator("path").last();
  expect(await low.evaluate(p=>getComputedStyle(p).fill)).not.toEqual(await high.evaluate(p=>getComputedStyle(p).fill));
  await expect(page.getByTestId("studio-height-high")).toContainText("28.5 m");
  await expect(page.getByTestId("studio-height-low")).toContainText("0 m");
  const before = await saved(page);
  const p = await onPlan(page,.5,.5);
  await page.mouse.move(p.x,p.y);
  await expect(page.getByTestId("studio-height-readout")).toContainText("m");
  await toggle.click();
  await expect(bands).toHaveCount(0);
  await expect(toggle).toHaveAttribute("aria-checked","false");
  await toggle.click();
  expect(await saved(page)).toEqual(before);
  await button(page,"Undo").click();
  await expect(scale).not.toContainText("28.5 m");
  await button(page,"Undo").click();
  await expect(scale).toBeHidden();
});

test("plan elevation remains legible while reshaping a circuit offline and with the graph collapsed",async ({page})=>{
  await open(page);
  await button(page,/Try an example/).click();
  await page.context().setOffline(true);
  await button(page,/^Elevation \(m\)/).click();
  await expect(page.getByTestId("studio-elevation")).toBeHidden();
  await expect(page.getByTestId("studio-height-high")).toContainText("28 m",{timeout:2000});
  await expect(page.getByTestId("studio-height-low")).toContainText("-6 m");
  const anchor = page.getByTestId("studio-point").nth(4);
  const p = await centre(anchor);
  const old = await centre(page.getByTestId("studio-height-high"));
  await dragMouse(page,p,{x:p.x-75,y:p.y+24});
  expect((await centre(page.getByTestId("studio-height-high"))).x).toBeLessThan(old.x-20);
  await expect(page.getByRole("switch",{name:"Elevation colours"})).toBeChecked();
  await button(page,"Fit layout").click();
  await expect(page.getByTestId("studio-height-bands")).toBeVisible();
});

test("the height label at a raised finish leaves the finish name readable",async ({page})=>{
  await open(page);
  await click(page,.25,.5);
  await click(page,.75,.5);
  const height = page.getByLabel("Point elevation",{exact:true});
  await height.fill("10");
  await height.press("Enter");
  await page.mouse.move(0,0);
  const finish = page.getByTestId("studio-plan").getByText("Finish",{exact:true});
  const readable = async (label:string) => {
    const a = (await finish.boundingBox())!, b = (await page.getByTestId(label).boundingBox())!;
    return a.x+a.width<=b.x || b.x+b.width<=a.x || a.y+a.height<=b.y || b.y+b.height<=a.y;
  };
  expect(await readable("studio-height-high")).toBe(true);
  await page.getByTestId("studio-point").last().hover();
  expect(await readable("studio-height-readout")).toBe(true);
});

test("the right panel shares view settings and statistics across 2D and 3D without touching the draft", async ({page})=>{
  await open(page);
  const panel = page.getByRole("complementary",{name:"Studio view"});
  await expect(panel).toBeVisible({timeout:2000});
  const colours = panel.getByRole("switch",{name:"Elevation colours"});
  const grid = panel.getByRole("switch",{name:"Height grid"});
  await expect(colours).toBeChecked();
  await expect(grid).toBeDisabled();
  await expect(panel.getByRole("button",{name:"2D"})).toHaveAttribute("aria-pressed","true");
  await button(page,/Try an example/).click();
  const draft = await saved(page);
  await expect(panel).toContainText("2.03 km");
  await expect(panel).toContainText("9");
  await expect(panel).toContainText("34 m");
  await expect(panel).toContainText("8.0%");
  await page.context().setOffline(true);
  await panel.getByRole("button",{name:"3D"}).click();
  await expect(grid).toBeChecked();
  const preview = page.getByTestId("studio-preview");
  await expect(preview.getByTestId("studio-height-high")).toContainText("28 m");
  await expect(preview.getByTestId("studio-height-low")).toContainText("-6 m");
  const canvas = preview.locator("canvas");
  const withGrid = await canvas.screenshot();
  await grid.click();
  await expect(grid).not.toBeChecked();
  const withoutGrid = await canvas.screenshot();
  expect(withoutGrid.equals(withGrid)).toBe(false);
  await colours.click();
  await expect(colours).not.toBeChecked();
  await expect(preview.getByTestId("studio-height-high")).toBeHidden();
  expect((await canvas.screenshot()).equals(withoutGrid)).toBe(false);
  await panel.getByRole("button",{name:"2D"}).click();
  await expect(page.getByTestId("studio-height-bands")).toHaveCount(0);
  await colours.click();
  await expect(page.getByTestId("studio-height-bands")).toBeVisible();
  await panel.getByRole("button",{name:"3D"}).click();
  await expect(grid).not.toBeChecked();
  await expect(colours).toBeChecked();
  await button(page,"Collapse view panel").click();
  await expect(panel).toBeHidden();
  await button(page,"Show view panel").click();
  await expect(panel).toBeVisible();
  expect(await saved(page)).toEqual(draft);
});

test("narrow screens keep the full drawing area when the view panel opens", async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await open(page);
  await button(page,/Try an example/).click();
  const plan = page.getByTestId("studio-plan");
  const width = (await plan.boundingBox())!.width;
  const bands = page.getByTestId("studio-height-bands");
  const fittedWidth = (await bands.boundingBox())!.width;
  const panel = page.getByRole("complementary",{name:"Studio view"});
  const show = button(page,"Show view panel");
  await expect(panel).toBeHidden();
  await show.click();
  await expect(panel).toBeVisible();
  await button(page,"3D").click({timeout:2000});
  const grid = panel.getByRole("switch",{name:"Height grid"});
  await grid.click();
  await expect(grid).not.toBeChecked();
  const canvas = page.getByTestId("studio-preview").locator("canvas");
  await expect(canvas).toBeVisible();
  expect((await canvas.boundingBox())!.width).toBe(width);
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await show.click();
  await expect(grid).not.toBeChecked();
  await button(page,"2D").click();
  await button(page,"Collapse view panel").click();
  await expect(plan).toBeVisible();
  await expect(show).toBeVisible();
  await page.reload();
  await expect(bands).toBeVisible();
  expect((await bands.boundingBox())!.width).toBeCloseTo(fittedWidth,1);
  await show.click();
  await button(page,"3D").click();
  await expect(grid).not.toBeChecked();
});

test("the view shortcut leaves both history controls usable on a small phone",async ({page})=>{
  await page.setViewportSize({width:320,height:615});
  await open(page);
  await button(page,/Try an example/).click();
  await button(page,"Undo").click({timeout:2000});
  await expect(page.getByTestId("studio-point")).toHaveCount(0);
  await button(page,"Redo").click();
  await button(page,"Show view panel").click();
  await expect(button(page,"3D")).toBeEnabled();
});

test("in 3D the height readout follows the road and the chart, while the grid stays independent",async ({page})=>{
  await open(page);
  await click(page,.25,.5);
  await click(page,.75,.5);
  const h = page.getByLabel("Point elevation",{exact:true});
  await h.fill("22");
  await h.press("Enter");
  await button(page,"3D").click();
  const preview = page.getByTestId("studio-preview");
  const canvas = preview.locator("canvas");
  await canvas.hover();
  const hover = preview.getByTestId("studio-height-readout");
  await expect(hover).toContainText("11 m",{timeout:2000});
  await page.getByTestId("studio-elevation").hover();
  await expect(hover).toContainText("%");
  await page.getByRole("switch",{name:"Elevation colours"}).click();
  await expect(page.getByRole("switch",{name:"Height grid"})).toBeChecked();
  await expect(hover).toBeHidden();
  await canvas.click();
  await expect(button(page,"Arc")).toBeVisible();
});

test("Design builds real terrain offline, remembers the recipe and leaves the layout tools intact",async ({page})=>{
  await open(page);
  const design=page.getByRole("tab",{name:"Design",exact:true});
  const layout=page.getByRole("tab",{name:"Layout",exact:true});
  await expect(design).toBeDisabled({timeout:2000});
  await button(page,/Try an example/).click();
  const original=await saved(page);
  await page.context().setOffline(true);
  await design.click();
  const canvas=page.getByTestId("studio-preview").locator("canvas");
  await expect(canvas).toHaveAttribute("data-terrain","ready");
  await expect(design).toHaveAttribute("aria-selected","true");
  expect(await saved(page)).toEqual(original);
  const first=await canvas.screenshot();
  await button(page,"Ridges").click();
  const width=page.getByLabel("Terrain width",{exact:true});
  await width.fill("85");
  await width.press("Enter");
  await expect(canvas).toHaveAttribute("data-terrain","ready");
  expect((await canvas.screenshot()).equals(first)).toBe(false);
  const changed=await saved(page);
  expect(changed.terrain).toMatchObject({form:"ridges",width:85});
  expect(changed.nodes).toEqual(original.nodes);
  expect(changed.levels).toEqual(original.levels);
  await button(page,"Undo").click();
  await expect(width).toHaveValue("120");
  await button(page,"Redo").click();
  await expect(width).toHaveValue("85");
  await layout.click();
  await expect(page.getByTestId("studio-plan")).toBeVisible();
  await expect(canvas).toHaveAttribute("data-terrain","ready");
  const anchor=page.getByTestId("studio-point").nth(4);
  const p=await centre(anchor);
  await dragMouse(page,p,{x:p.x-63,y:p.y+28});
  const moved=await saved(page);
  expect(moved.nodes).not.toEqual(changed.nodes);
  expect(moved.terrain).toEqual(changed.terrain);
  await design.click();
  await expect(canvas).toHaveAttribute("data-terrain","ready");
  await expect(width).toHaveValue("85");
  const download=page.waitForEvent("download");
  await button(page,"Save layout").click();
  const file=await download;
  await button(page,"New layout").click();
  await expect(layout).toHaveAttribute("aria-selected","true");
  await expect(canvas).toBeHidden();
  await page.getByTestId("studio-file").setInputFiles(await file.path());
  // Reading the local file and committing it to the draft both finish after the input event.
  await expect.poll(()=>saved(page)).toEqual(moved);
  await page.context().setOffline(false);
  await page.reload();
  await design.click();
  await expect(canvas).toHaveAttribute("data-terrain","ready");
  await expect(button(page,"Ridges")).toHaveAttribute("aria-pressed","true");
  await expect(width).toHaveValue("85");
});

test("Fast Design applies every song world offline over the existing hills without changing the route",async ({page})=>{
  await open(page);
  await button(page,/Try an example/).click();
  await page.context().setOffline(true);
  const design=page.getByRole("tab",{name:"Design",exact:true});
  await design.click();
  const canvas=page.getByTestId("studio-preview").locator("canvas");
  await button(page,"Ridges").click();
  await expect(canvas).toHaveAttribute("data-terrain","ready");
  const initial=await saved(page);
  const worlds=["Alpine","Favelas","Ha Long","Morocco","Alien","City","Desert","Ice","Jungle","Lava","Ocean","Space"];
  for (const name of worlds) {
    await button(page,"Choose design").click({timeout:3000});
    const picker=page.getByRole("dialog",{name:"Fast Design"});
    await picker.getByRole("button",{name,exact:true}).click();
    await expect(picker).toBeHidden();
    await expect(canvas).toHaveAttribute("data-design",name.toLowerCase().replace(" ",""));
    await expect(canvas).toHaveAttribute("data-instances",/^[1-9]\d+$/);
    const {fastDesign,...rest}=await saved(page);
    expect(rest).toEqual(initial);
    expect(fastDesign?.world).toBe(name.toLowerCase().replace(" ",""));
  }
  await button(page,"Shuffle scenery").click();
  await page.getByRole("switch",{name:"Roadside"}).click();
  const changed=await saved(page);
  expect(changed.fastDesign).toMatchObject({world:"space",roadside:false});
  expect(changed.fastDesign!.seed).toBeGreaterThan(1);
  await page.getByRole("tab",{name:"Layout",exact:true}).click();
  const p=await centre(page.getByTestId("studio-point").nth(4));
  await dragMouse(page,p,{x:p.x-63,y:p.y+28});
  const moved=await saved(page);
  expect(moved.nodes).not.toEqual(changed.nodes);
  expect(moved.fastDesign).toEqual(changed.fastDesign);
  await design.click();
  await expect(canvas).toHaveAttribute("data-design","space");
  await button(page,"Remove design").click();
  await expect(canvas).not.toHaveAttribute("data-design","space");
  expect((await saved(page)).fastDesign).toBeUndefined();
  await button(page,"Undo").click();
  await expect(canvas).toHaveAttribute("data-design","space");
  expect(await saved(page)).toEqual(moved);
});

test("Fast Design survives reopening a route with default terrain and the last density change wins",async ({page})=>{
  await open(page);
  await click(page,.25,.5);
  await click(page,.75,.5);
  const design=page.getByRole("tab",{name:"Design",exact:true});
  const canvas=page.getByTestId("studio-preview").locator("canvas");
  await design.click();
  await button(page,"Choose design").click();
  await button(page,"Alpine").click();
  await expect(canvas).toHaveAttribute("data-design","alpine");
  expect((await saved(page)).terrain).toBeUndefined();
  await page.getByRole("switch",{name:"Roadside"}).click();
  await expect(canvas).toHaveAttribute("data-terrain","ready");
  const original=await saved(page);
  const decorated=await canvas.screenshot();
  const density=page.getByLabel("Scenery density",{exact:true});
  for (const value of ["175","25","200","0"]) {
    await density.fill(value);
    await density.press("Enter");
  }
  await expect(canvas).toHaveAttribute("data-instances","0");
  expect((await canvas.screenshot()).equals(decorated)).toBe(false);
  await button(page,"Undo").click();
  await expect(density).toHaveValue("200");
  await expect(canvas).toHaveAttribute("data-instances",/^[1-9]\d+$/);
  const chosen=await saved(page);
  expect(chosen.fastDesign).toEqual({...original.fastDesign,density:200});
  const download=page.waitForEvent("download");
  await button(page,"Save layout").click();
  const file=await download;
  await button(page,"New layout").click();
  await page.getByTestId("studio-file").setInputFiles(await file.path());
  await expect(canvas).toHaveAttribute("data-design","alpine");
  expect(await saved(page)).toEqual(chosen);
  await page.reload();
  await expect(canvas).toHaveAttribute("data-design","alpine");
  await design.click();
  await expect(density).toHaveValue("200");
  await expect(page.getByRole("switch",{name:"Roadside"})).not.toBeChecked();
});

test("Fast Design stays reachable on a phone and Escape cancels the picker without editing",async ({page})=>{
  await page.setViewportSize({width:375,height:804});
  await open(page);
  await button(page,/Try an example/).click();
  await page.getByRole("tab",{name:"Design"}).click();
  const initial=await saved(page);
  const choose=button(page,"Choose design");
  await choose.click();
  const picker=page.getByRole("dialog",{name:"Fast Design"});
  await expect(picker).toBeInViewport({ratio:.99});
  expect(await picker.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(2);
  await page.keyboard.press("Escape");
  await expect(picker).toBeHidden();
  expect(await saved(page)).toEqual(initial);
  await choose.click();
  await picker.getByRole("button",{name:"Ocean"}).click();
  const canvas=page.getByTestId("studio-preview").locator("canvas");
  await expect(canvas).toHaveAttribute("data-design","ocean");
  const slider=page.getByRole("slider",{name:"Adjust scenery density"});
  await slider.scrollIntoViewIfNeeded();
  const at=await centre(slider);
  await dragMouse(page,at,{x:at.x+53,y:at.y});
  await expect(canvas).toBeInViewport({ratio:.98});
  expect((await saved(page)).fastDesign!.density).toBeGreaterThan(100);
  await button(page,"Undo").click();
  expect((await saved(page)).fastDesign!.density).toBe(100);
});

test("Fast Design retains a large forest in the browser without expanding the local layout",async ({page})=>{
  await open(page);
  await page.context().setOffline(true);
  const project:Layout={
    version:1,width:10,name:"Forest 40",closed:false,levels:[],nextId:3,
    nodes:[{id:1,x:0,y:0,curve:{kind:"auto"}},{id:2,x:40000,y:0,curve:{kind:"auto"}}],
    terrain:{form:"hills",width:500,relief:28,scale:140,blend:26,seed:1},
    fastDesign:{world:"alpine",seed:1,density:100,roadside:true},
  };
  await page.getByTestId("studio-file").setInputFiles({
    name:"forest.m2l.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(project)),
  });
  const canvas=page.getByTestId("studio-preview").locator("canvas");
  await expect(canvas).toHaveAttribute("data-design","alpine",{timeout:30000});
  const trees=Number(await canvas.getAttribute("data-trees"));
  expect(trees).toBeGreaterThan(70000);
  expect(Number(await canvas.getAttribute("data-instances"))).toBeGreaterThan(trees);
  expect(await saved(page)).toEqual(project);
});

test("offline drawing stays clear of idle race notices while an active join still warns",async ({page})=>{
  let joined=false;
  await page.route("**/api/multiplayer",async route=>{
    const response=await route.fetch(),grid=await response.json();
    const join=joined ? {track:grid.track,track_version:1,race_id:"test",slot:1,start_at_ms:Date.now()+60000,
      car:grid.cars[0],installed:true,car_installed:true} : null;
    await route.fulfill({response,json:{...grid,feed:{state:"connecting",silent_s:15},join}});
  });
  await page.goto("/");
  const notice=page.getByText("Race service unavailable. Reconnecting…");
  await expect(notice).toBeVisible();
  await page.getByRole("tab",{name:"Track Studio"}).click();
  await expect(page.getByTestId("studio-plan")).toBeVisible();
  await expect(notice).toBeHidden({timeout:2000});
  joined=true;
  await expect(notice).toBeVisible();
});

test("the Editor memory setting reaches Fast Design without becoming part of the layout",async ({page})=>{
  await open(page);
  await click(page,.25,.5);
  await click(page,.75,.5);
  await page.getByRole("tab",{name:"Design"}).click();
  await button(page,"Choose design").click();
  await button(page,"Alpine").click();
  const canvas=page.getByTestId("studio-preview").locator("canvas");
  await expect(canvas).toHaveAttribute("data-design","alpine");
  const original=await saved(page);
  await openSettings(page,"Editor");
  await page.getByLabel("Memory limit").fill("3");
  await button(page,"Close settings").click();
  await expect(canvas).toHaveAttribute("data-memory-gb","3",{timeout:3000});
  expect(await saved(page)).toEqual(original);
});

test("switching to Design clears the last drawing selection so Delete cannot remove a hidden point",async ({page})=>{
  await open(page);
  await click(page,.25,.5);
  await click(page,.75,.5);
  await expect(button(page,"Delete point")).toBeVisible();
  const original=await saved(page);
  await page.getByRole("tab",{name:"Design",exact:true}).click();
  await page.keyboard.press("Delete");
  expect(await saved(page)).toEqual(original);
  await expect(page.getByTestId("studio-preview").locator("canvas")).toHaveAttribute("data-terrain","ready");
});

test("the asphalt stays visible above its terrain bed at the full circuit zoom",async ({page})=>{
  await open(page);
  await button(page,/Try an example/).click();
  await page.getByRole("tab",{name:"Design"}).click();
  const canvas=page.getByTestId("studio-preview").locator("canvas");
  await expect(canvas).toHaveAttribute("data-terrain","ready");
  await page.getByRole("switch",{name:"Elevation colours"}).click();
  const png=await canvas.screenshot({style:'[data-testid="studio-preview"] svg {visibility:hidden}'});
  const blue=await page.evaluate(async data=>{
    const bitmap=await createImageBitmap(await (await fetch("data:image/png;base64,"+data)).blob());
    const ctx=new OffscreenCanvas(bitmap.width,bitmap.height).getContext("2d")!;
    ctx.drawImage(bitmap,0,0);
    const p=ctx.getImageData(0,0,bitmap.width,bitmap.height).data;
    let count=0;
    for (let i=0;i<p.length;i+=4) if (p[i+2]>p[i]+72 && p[i+2]>p[i+1]+22) count++;
    return count;
  },png.toString("base64"));
  // The blue section through the valley spans hundreds of pixels even with antialiasing.
  expect(blue).toBeGreaterThan(150);
});

test("changing the elevation reshapes the terrain and the 3D height grid returns when terrain is hidden",async ({page})=>{
  await open(page);
  await click(page,.25,.5);
  await click(page,.75,.5);
  await page.getByRole("tab",{name:"Design",exact:true}).click({timeout:2000});
  const canvas=page.getByTestId("studio-preview").locator("canvas");
  await button(page,"Flat").click();
  await expect(canvas).toHaveAttribute("data-terrain","ready");
  const before=await canvas.screenshot();
  const at=await centre(page.getByTestId("studio-elevation"));
  await page.mouse.click(at.x,at.y-28);
  await page.mouse.move(0,0);
  await page.keyboard.press("Escape");
  await expect(canvas).toHaveAttribute("data-terrain","ready");
  expect((await canvas.screenshot()).equals(before)).toBe(false);
  await page.getByRole("tab",{name:"Layout",exact:true}).click();
  await button(page,"3D").click();
  const grid=page.getByRole("switch",{name:"Height grid"});
  const terrain=page.getByRole("switch",{name:"Terrain"});
  await expect(terrain).toBeChecked();
  await expect(grid).toBeDisabled();
  const draft=await saved(page);
  await terrain.click();
  await expect(grid).toBeChecked();
  await expect(canvas).not.toHaveAttribute("data-terrain","ready");
  await terrain.click();
  await expect(canvas).toHaveAttribute("data-terrain","ready");
  expect(await saved(page)).toEqual(draft);
});

test("the small-screen Design preview stays visible at the last slider and a drag is one terrain edit",async ({page})=>{
  await page.setViewportSize({width:375,height:804});
  await open(page);
  await button(page,/Try an example/).click();
  await page.getByRole("tab",{name:"Design"}).click();
  await button(page,"Next variation").click();
  const before=await saved(page);
  expect(before.terrain?.seed).toBe(2);
  const slider=page.getByRole("slider",{name:"Adjust hill size"});
  await slider.scrollIntoViewIfNeeded();
  const canvas=page.getByTestId("studio-preview").locator("canvas");
  await expect(canvas).toBeInViewport({ratio:.98,timeout:1500});
  const at=await centre(slider);
  await dragMouse(page,at,{x:at.x+53,y:at.y});
  await expect(canvas).toHaveAttribute("data-terrain","ready");
  await expect.poll(async ()=>(await saved(page)).terrain!.scale).toBeGreaterThan(before.terrain!.scale);
  await button(page,"Undo").click();
  expect(await saved(page)).toEqual(before);
  await button(page,"Reset terrain").click();
  expect((await saved(page)).terrain).toBeUndefined();
  await expect(page.getByRole("button",{name:"Hills"})).toHaveAttribute("aria-pressed","true");
});
