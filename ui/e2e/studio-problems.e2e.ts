import type {Page} from "@playwright/test";
import {button, centre, expect, test} from "./fixtures";
import {add, blank} from "../src/studio/layout";
import {STORAGE_KEY} from "../src/studio/project";

test.use({contextOptions:{reducedMotion:"reduce"},actionTimeout:5000});

const tab=(page:Page,name:string)=>page.getByRole("tab",{name,exact:true});
const panel=(page:Page)=>page.getByRole("tabpanel",{name:"Problems",exact:true});
const saved=(page:Page)=>page.evaluate(key=>localStorage.getItem(key),STORAGE_KEY);

async function open(page:Page,count:number) {
  // A run of equally spaced straights with one kink at each joint.
  const plan=add({...blank(),name:"Switchbacks"},Array.from({length:count+2},(_,i)=>({x:i*80,y:i%2*60})));
  for (const p of plan.nodes) p.curve={kind:"line"};
  await page.goto("/");
  await page.getByTestId("nav-studio").click();
  await button(page,"2D").click();
  await page.getByTestId("studio-file").setInputFiles({name:"switchbacks.m2l.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(plan))});
  await expect(page.getByLabel("Blueprint name")).toHaveValue(plan.name);
  await expect(button(page,count===1 ? "1 problem" : count+" problems")).toBeVisible();
}

test("the problem button unfolds the list and centres each problem, including after a row click",async({page})=>{
  await open(page,12);
  const before=await saved(page), view=page.getByTestId("studio-plan"), graph=page.getByTestId("studio-elevation");
  const list=panel(page), rows=list.getByRole("button"), next=button(page,"12 problems");
  const selected=async(i:number)=>{
    await expect(rows.nth(i)).toHaveAttribute("aria-current","true");
    await expect(list.locator('[aria-current="true"]')).toHaveCount(1);
    await expect(rows.nth(i)).toBeInViewport({ratio:.99});
    await expect.poll(async()=>{
      const a=await centre(view),b=await centre(view.locator('[data-node="'+(i+1)+'"]'));
      return Math.hypot(a.x-b.x,a.y-b.y);
    }).toBeLessThan(2);
  };
  await button(page,"Values below the view").click();
  await expect(graph).toBeHidden();
  await next.click();
  await expect(tab(page,"Problems")).toHaveAttribute("aria-selected","true");
  await expect(rows).toHaveCount(12);
  await expect(rows.first()).toContainText("Kink");
  await expect(rows.first()).toContainText("100 m");
  await selected(0);
  for (let i=1;i<=12;i++) {
    await next.click();
    await selected(i%12);
  }
  await rows.nth(9).click();
  await selected(9);
  await button(page,"Fit view").click();
  await expect(rows.nth(9)).toHaveAttribute("aria-current","true",{timeout:1200});
  await next.click();
  await selected(10);
  await page.keyboard.press("n");
  await selected(11);
  await next.click();
  await selected(0);
  const box=await view.boundingBox();
  await tab(page,"Elevation").click();
  await expect(graph).toBeVisible();
  expect(await view.boundingBox()).toEqual(box);
  await tab(page,"Problems").click();
  await selected(0);
  expect(await saved(page)).toBe(before);
});

test("Problems updates after repair and undo, stays usable in a narrow layout and leaves Design alone",async({page})=>{
  await page.setViewportSize({width:1024,height:720});
  await open(page,1);
  const warning=(await button(page,"1 problem").boundingBox())!;
  const bar=(await page.getByRole("toolbar",{name:"View",exact:true}).boundingBox())!;
  expect(warning.y+warning.height).toBeLessThanOrEqual(bar.y);
  const list=panel(page), row=list.getByRole("button");
  const track=page.getByTestId("studio-plan"), box=await track.boundingBox();
  await tab(page,"Problems").click();
  await expect(row).toBeInViewport({ratio:.99});
  expect(await track.boundingBox()).toEqual(box);
  await expect(row).not.toHaveAttribute("aria-current","true");
  await row.click();
  await button(page,"Smooth").click();
  await expect(row).toHaveCount(0);
  await expect(list).toContainText("No problems");
  await expect(button(page,"1 problem")).toHaveCount(0);
  await button(page,"Undo").click();
  await expect(row).toHaveCount(1);
  await button(page,"1 problem").click();
  await expect(row).toHaveAttribute("aria-current","true");
  await button(page,"Values below the view").click();
  await expect(list).toBeHidden();
  const tabs=(await tab(page,"Problems").boundingBox())!;
  expect(page.viewportSize()!.height-tabs.y-tabs.height).toBeLessThan(12);
  await button(page,"1 problem").click();
  await expect(row).toBeInViewport({ratio:.99});
  await tab(page,"Design").click();
  await expect(tab(page,"Problems")).toHaveCount(0);
  await tab(page,"Fast Design").click();
  await expect(tab(page,"Problems")).toHaveCount(0);
});
