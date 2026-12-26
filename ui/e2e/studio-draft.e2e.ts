import type {Page} from "@playwright/test";
import {expect, test, button} from "./fixtures";
import {blank,add} from "../src/studio/layout";
import {encodeTile} from "../src/studio/measured/map";
import {STORAGE_KEY} from "../src/studio/project";

test.use({contextOptions:{reducedMotion:"reduce"}});
const headers={"Content-Type":"application/x-map2lap-draft"};
const path="/api/studio/draft";
const points=(page:Page)=>page.getByTestId("studio-point");
const title=(page:Page)=>page.getByLabel("Blueprint name");

async function open(page:Page) {
  await page.goto("/");
  await page.getByTestId("nav-studio").click();
  await button(page,"2D").click();
  await expect(page.getByTestId("studio-plan")).toBeVisible();
}

async function saved(page:Page) {
  const response=await page.request.get(path,{headers});
  if (response.status()!==200) return null;
  const {origin}=JSON.parse(response.headers()["x-studio-draft"]);
  return {plan:await response.json(),origin};
}

async function draw(page:Page) {
  await button(page,"Points").click();
  const box=(await page.getByTestId("studio-plan").boundingBox())!;
  for (const x of [.3,.5,.7]) await page.mouse.click(box.x+x*box.width,box.y+box.height*.45);
}

test("an unsaved drawing survives clearing browser storage, with undo on disk and a binding after Save",async({page})=>{
  await open(page);
  await draw(page);
  await title(page).fill("Ridge");
  await title(page).press("Enter");
  await expect.poll(()=>saved(page)).toMatchObject({plan:{name:"Ridge"},origin:{id:null,clean:false}});
  await button(page,"Undo").click();
  await expect.poll(async()=>(await saved(page))?.plan.name).toBe(blank().name);
  await button(page,"Redo").click();
  await expect.poll(async()=>(await saved(page))?.plan.name).toBe("Ridge");
  await page.evaluate(()=>localStorage.clear());
  await open(page);
  await expect(points(page)).toHaveCount(3);
  await button(page,"New blueprint").click();
  await button(page,"Cancel").click();
  await button(page,"Save blueprint").click();
  await expect.poll(async()=>(await saved(page))?.origin.clean).toBe(true);
  const binding=(await saved(page))!.origin.id;
  expect(binding).toMatch(/^[a-f0-9]{32}$/);
  await page.evaluate(()=>localStorage.clear());
  await open(page);
  await title(page).fill("Summit");
  await title(page).press("Enter");
  await button(page,"Save blueprint").click();
  await expect.poll(async()=>(await (await page.request.get("/api/studio/layouts")).json()).saved).toMatchObject([{id:binding,name:"Summit"}]);
  await expect.poll(async()=>(await saved(page))?.origin.clean).toBe(true);
  await button(page,"New blueprint").click();
  await expect(points(page)).toHaveCount(0);
  await expect.poll(async()=>(await saved(page))?.plan.nodes).toEqual([]);
});

test("an existing browser draft migrates without blocking an offline edit or recovery",async({page,context})=>{
  const plan=add({...blank(),name:"Before"},[{x:0,y:0},{x:500,y:0}]);
  await page.addInitScript(([key,value])=>localStorage.setItem(key,value),[STORAGE_KEY,JSON.stringify(plan)]);
  await open(page);
  await expect(title(page)).toHaveValue("Before");
  await expect.poll(async()=>(await saved(page))?.plan).toEqual(plan);
  await context.setOffline(true);
  await title(page).fill("Offline");
  await title(page).press("Enter");
  await expect(page.getByText("Draft not saved on disk")).toBeVisible();
  expect(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!).name,STORAGE_KEY)).toBe("Offline");
  await context.setOffline(false);
  await expect.poll(async()=>(await saved(page))?.plan.name).toBe("Offline");
  await page.reload();
  await expect(title(page)).toHaveValue("Offline");
});

test("the newest edit follows a retry even when the previous reply was lost",async({page})=>{
  await open(page);
  let lost=false;
  await page.route(path,async route=>{
    if (lost || route.request().method()!=="POST") return route.continue();
    lost=true;
    await route.fetch();
    await route.abort();
  });
  await title(page).fill("First");
  await title(page).press("Enter");
  await expect(page.getByText("Draft not saved on disk")).toBeVisible();
  await title(page).fill("Last");
  await title(page).press("Enter");
  await expect.poll(async()=>(await saved(page))?.plan.name).toBe("Last");
  await expect(page.getByText("Draft not saved on disk")).toHaveCount(0);
});

test("the pending edit survives an immediate reload after the preceding edit reached disk",async({page})=>{
  await open(page);
  let onDisk!:()=>void;
  const first=new Promise<void>(resolve=>{onDisk=resolve;});
  let pending=false;
  await page.route(path,async route=>{
    if (pending || route.request().method()!=="POST") return route.continue();
    pending=true;
    const response=await route.fetch();
    expect(response.ok()).toBe(true);
    onDisk();
    // The edit has reached disk, but its acknowledgement never reached the old page.
  });
  await title(page).fill("In transit");
  await title(page).press("Enter");
  await first;
  await title(page).fill("Latest");
  await title(page).press("Enter");
  await page.reload();
  await expect(title(page)).toHaveValue("Latest");
  await expect.poll(async()=>(await saved(page))?.plan.name).toBe("Latest");
});

test("a survey larger than browser storage survives a reload, a rename sends only changed rows",async({page})=>{
  let seed=42;
  const values=Float32Array.from({length:129*129},()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32)*10);
  const faces=new Uint8Array(128*128).fill(3), edges=new Float32Array(), triangles=new Uint32Array();
  const tiles=Array.from({length:84},(_,index)=>encodeTile({x:128*(index%12),z:128*Math.floor(index/12),step:1,across:128,down:128,values,faces,edges,triangles}));
  const plan=add({...blank(),name:"Survey",heightMap:{tiles}},[{x:0,y:0},{x:500,y:0}]);
  const buffer=Buffer.from(JSON.stringify(plan));
  expect(buffer.length).toBeGreaterThan(5*1024*1024);
  const uploads:number[]=[];
  page.on("request",request=>{
    if (request.method()==="POST" && request.url().endsWith(path)) uploads.push(request.postDataBuffer()?.length ?? 0);
  });
  await open(page);
  const done=page.waitForResponse(r=>r.request().method()==="POST" && r.url().endsWith(path));
  await page.getByTestId("studio-file").setInputFiles({name:"survey.m2l.json",mimeType:"application/json",buffer});
  expect((await done).ok()).toBe(true);
  await expect(title(page)).toHaveValue("Survey");
  expect(await page.evaluate(k=>localStorage.getItem(k),STORAGE_KEY)).toBeNull();
  const rename=page.waitForResponse(r=>r.request().method()==="POST" && r.url().endsWith(path));
  await title(page).fill("Summit");
  await title(page).press("Enter");
  expect((await rename).ok()).toBe(true);
  expect(uploads[0]).toBeGreaterThan(buffer.length);
  expect(uploads[1]).toBeLessThan(1024);
  const restored=(await saved(page))?.plan;
  expect(restored?.name).toBe("Summit");
  expect(restored?.heightMap.tiles).toEqual(tiles);
  await page.evaluate(()=>localStorage.clear());
  await open(page);
  await expect(title(page)).toHaveValue("Summit");
  await expect(points(page)).toHaveCount(2);
});
