import type {Page} from "@playwright/test";
import {button, expect, test} from "./fixtures";
import type {Layout} from "../src/studio/layout";
import {STORAGE_KEY} from "../src/studio/project";

test.use({contextOptions:{reducedMotion:"reduce"}});

const saved = (page:Page):Promise<Layout> => page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),STORAGE_KEY);
const field = (page:Page,name:string) => page.getByRole("spinbutton",{name,exact:true});
const next = (page:Page) => button(page.getByRole("complementary",{name:"Selection"}),"Next");

test.beforeEach(async({page})=>{
  await page.goto("/");
  await page.getByTestId("nav-studio").click();
  await button(page,"2D").click();
  await button(page,/Try an example/).click();
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now()+1000));
});

test("Layout applies a complete number 400 ms after the last digit, keeping focus and a single undo step",async({page})=>{
  await next(page).click();
  const bank=field(page,"Bank angle"), before=await saved(page);
  await bank.fill("");
  await bank.pressSequentially("-");
  await page.clock.fastForward(400);
  await bank.pressSequentially("3.");
  await page.clock.fastForward(400);
  expect(await saved(page)).toEqual(before);
  await bank.pressSequentially("2");
  await page.clock.fastForward(300);
  await bank.pressSequentially("5");
  await page.clock.fastForward(399);
  expect(await saved(page)).toEqual(before);
  await page.clock.fastForward(1);
  await expect.poll(async()=>(await saved(page)).nodes[0].bank,{timeout:2000}).toBe(-3.25);
  await expect(bank).toBeFocused();
  await bank.blur();
  await button(page,"Undo").click();
  expect(await saved(page)).toEqual(before);
});

test("Enter and blur apply immediately, Escape and changing the selection cancel a pending edit",async({page})=>{
  const grid=field(page,"Grid places");
  await grid.fill("12");
  await grid.press("Enter");
  expect((await saved(page)).grid?.slots).toBe(12);
  await grid.fill("13");
  await grid.blur();
  const before=await saved(page);
  expect(before.grid?.slots).toBe(13);
  await grid.fill("14");
  await grid.press("Escape");
  await expect(grid).toHaveValue("13");
  await next(page).click();
  const bank=field(page,"Bank angle");
  await bank.fill("-5");
  // Move to a second section with the same original value without focusing the button.
  await next(page).dispatchEvent("click");
  await page.clock.fastForward(400);
  await expect(bank).toHaveValue("0",{timeout:2000});
  expect(await saved(page)).toEqual(before);
});

test("Start grid, grade limit and Design relief use the same pause as the selection",async({page})=>{
  await field(page,"Grid places").fill("12");
  await page.clock.fastForward(400);
  await expect.poll(async()=>(await saved(page)).grid?.slots,{timeout:2000}).toBe(12);
  await button(page,"Lock the grade").click();
  await field(page,"Maximum grade").fill("8");
  await page.clock.fastForward(400);
  await expect.poll(async()=>(await saved(page)).maxGrade,{timeout:2000}).toBe(8);
  await page.getByRole("tab",{name:"Design",exact:true}).click();
  await button(page,"Hills").click();
  const height=field(page,"Hill height");
  await height.fill("24");
  await page.clock.fastForward(400);
  await expect.poll(async()=>(await saved(page)).terrain?.relief,{timeout:2000}).toBe(24);
  await expect(height).toBeFocused();
  const size=field(page,"Hill size");
  await size.fill("1");
  await page.clock.fastForward(400);
  await expect(size).toHaveValue("1");
  expect((await saved(page)).terrain?.scale).toBe(140);
  await size.pressSequentially("26");
  await page.clock.fastForward(400);
  await expect.poll(async()=>(await saved(page)).terrain?.scale,{timeout:2000}).toBe(126);
});

test("closing Design cancels pending relief edits and Fast Design keeps its own inputs",async({page})=>{
  await page.getByRole("tab",{name:"Design",exact:true}).click();
  await button(page,"Hills").click();
  const before=await saved(page);
  await field(page,"Distance to hills").fill("46");
  await page.getByRole("tab",{name:"Fast Design",exact:true}).dispatchEvent("click");
  await page.clock.fastForward(400);
  expect(await saved(page)).toEqual(before);
  await button(page,"Choose design").click();
  await button(page,"Ice").click();
  const design=await saved(page), variation=field(page,"Scenery variation");
  await variation.fill("43");
  await page.clock.fastForward(400);
  expect(await saved(page)).toEqual(design);
  await variation.press("Enter");
  expect((await saved(page)).fastDesign?.seed).toBe(43);
});
