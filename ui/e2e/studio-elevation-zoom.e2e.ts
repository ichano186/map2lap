import type {Page} from "@playwright/test";
import {button,centre,dragMouse,expect,test} from "./fixtures";
import {add,blank,type Layout} from "../src/studio/layout";
import {STORAGE_KEY} from "../src/studio/project";

const route=add({...blank(),name:"High pass"},[{x:0,y:0},{x:5000,y:0},{x:10000,y:0}]);
const pass={...route,levels:route.nodes.map(({id},i)=>({node:id,t:0,h:1400+i*1000}))};
const saved=(page:Page):Promise<Layout>=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),STORAGE_KEY);
const chart=(page:Page)=>page.getByTestId("studio-elevation");
const centreMark=(page:Page)=>page.getByTestId("studio-height").nth(1);
const span=(page:Page)=>chart(page).evaluate(el=>{
  const labels=[...el.querySelectorAll("text[text-anchor=end]")].map(x=>Number(x.textContent)).filter(Number.isFinite);
  return Math.max(...labels)-Math.min(...labels);
});
const zoom=(page:Page,dy:number,vertical=false)=>chart(page).evaluate((el,{dy,vertical})=>{
  const r=el.getBoundingClientRect();
  el.dispatchEvent(new WheelEvent("wheel",{deltaY:dy,altKey:vertical,clientX:r.x+(r.width+54-25)/2,clientY:r.y+r.height/2,bubbles:true,cancelable:true}));
},{dy,vertical});

test.beforeEach(async({page})=>{
  await page.goto("/");
  await page.getByTestId("nav-studio").click();
  await button(page,"2D").click();
  await page.getByTestId("studio-file").setInputFiles({name:"pass.m2l.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(pass))});
  await expect(page.getByLabel("Blueprint name")).toHaveValue(pass.name);
  await expect(page.getByTestId("studio-height")).toHaveCount(3);
});

test("zoom fits the visible climb, independent height zoom and panning keep the drawing intact",async({page})=>{
  const before=await saved(page), full=await span(page);
  expect(full).toBeGreaterThanOrEqual(2000);
  await zoom(page,-2000);
  await expect.poll(()=>span(page)).toBeLessThan(full/8);
  const thumb=page.getByTestId("studio-elevation-thumb"), length=await thumb.getAttribute("style"), local=await span(page);
  await zoom(page,-1200,true);
  await expect.poll(()=>span(page)).toBeLessThan(local/3);
  expect(await thumb.getAttribute("style")).toBe(length);
  const levels=await span(page);
  await button(page,"Zoom into heights").click();
  expect(await span(page)).toBeLessThan(levels);
  await button(page,"Zoom out of heights").click();
  const axis=page.getByTestId("studio-height-axis");
  const p=await centre(axis);
  const first=await chart(page).textContent();
  await dragMouse(page,p,{x:p.x,y:p.y+18});
  expect(await chart(page).textContent()).not.toBe(first);
  await button(page,"Fit visible heights").click();
  expect(await span(page)).toEqual(local);
  await button(page,"Show the whole graph").click();
  expect(await span(page)).toEqual(full);
  expect(await saved(page)).toEqual(before);
});

test("a few pixels over a 2000 m climb make a small repeatable edit with undo",async({page})=>{
  const before=await saved(page);
  const p=await centre(centreMark(page));
  await dragMouse(page,p,{x:p.x,y:p.y-4});
  const edited=await saved(page);
  expect(edited.levels.find(l=>l.node===pass.nodes[1].id)!.h).toBe(2401);
  await button(page,"Undo").click();
  expect(await saved(page)).toEqual(before);
  await button(page,"Whole curve").click();
  await dragMouse(page,p,{x:p.x,y:p.y-4});
  expect((await saved(page)).levels.map(l=>l.h)).toEqual([1401,2401,3401]);
  await button(page,"Undo").click();
  expect(await saved(page)).toEqual(before);
});

test("height controls stay inside the panel with the grade and cursor visible",async({page})=>{
  const panel=page.getByRole("region",{name:"Elevation",exact:true});
  for (const width of [1920,1600,1366,1280,1024]) {
    await page.setViewportSize({width,height:900});
    for (const hover of [false,true]) {
      if (hover) await centreMark(page).hover();
      else await page.mouse.move(8,8);
      const offsets=await panel.evaluate(el=>{
        const {left,right}=el.getBoundingClientRect();
        return Array.from(el.querySelectorAll("button,input")).filter(b=>b.getClientRects().length).flatMap(b=>{
          const rect=b.getBoundingClientRect();
          return rect.left<left-1 || rect.right>right+1 ? [[b.getAttribute("aria-label") ?? b.textContent,Math.round(rect.right-right)]] : [];
        });
      });
      expect.soft(offsets,`${width} px, cursor ${hover}`).toEqual([]);
    }
  }
});

test("fine changes show the actual metres while dragging, even in the full overview",async({page})=>{
  const p=await centre(centreMark(page));
  await page.keyboard.down("Shift");
  await page.mouse.move(p.x,p.y);
  await page.mouse.down();
  await page.mouse.move(p.x,p.y-4);
  await expect(chart(page).getByText("+0.4 m",{exact:true})).toBeVisible();
  await page.mouse.up();
  await page.keyboard.up("Shift");
  expect((await saved(page)).levels.find(l=>l.node===pass.nodes[1].id)!.h).toBe(2400.4);
  await expect(chart(page).getByText("+0.4 m",{exact:true})).toHaveCount(0);
});

test("opening a different project fits both axes to its road",async({page})=>{
  await zoom(page,-2000);
  await zoom(page,-1200,true);
  await expect(button(page,"Fit visible heights")).toBeEnabled();
  await page.getByTestId("studio-file").setInputFiles({name:"flat.m2l.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({...route,name:"Coast"}))});
  await expect(page.getByLabel("Blueprint name")).toHaveValue("Coast");
  await expect(button(page,"Show the whole graph")).toBeDisabled();
  await expect(chart(page).getByText("0",{exact:true})).toBeVisible();
});
