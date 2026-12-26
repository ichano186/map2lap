import {unzipSync} from "fflate";
import type {Page} from "@playwright/test";
import {button, centre, dragMouse, expect, test} from "./fixtures";
import {STORAGE_KEY} from "../src/studio/project";

async function openInstalled(page:Page) {
  await page.goto("/");
  await page.getByTestId("nav-my-tracks").click();
  await page.getByTestId("my-tracks-studio").click();
  await expect(page.getByLabel("Blueprint name")).toHaveValue("Alpha Test");
  await expect(page.getByTestId("studio-preview").locator("canvas")).toHaveAttribute("data-track-ready","true");
}

async function download(page:Page) {
  await button(page,"Export & install").click();
  const install=page.getByRole("switch",{name:"Install directly in Assetto Corsa"});
  if (await install.getAttribute("aria-checked")==="true") await install.click();
  const received=page.waitForEvent("download");
  await button(page,"Download ZIP").click();
  const data=Buffer.from(await Bun.file(await (await received).path()).arrayBuffer());
  return {data,files:unzipSync(data)};
}

async function install(page:Page,data:Buffer) {
  const result=await page.request.post("/api/studio/install",{data,headers:{"Content-Type":"application/zip"}});
  expect(await result.json()).toMatchObject({name:"m2l_studio_alpha_test"});
  expect(result.ok()).toBe(true);
}

test("editing an opened track while the route is being read leaves the running export intact",async ({page})=>{
  test.slow();
  await openInstalled(page);
  const control=await download(page);
  const root="content/tracks/m2l_studio_alpha_test/";
  const x=JSON.parse(new TextDecoder().decode(control.files[root+"data/studio.m2l.json"])).nodes[0].x;
  await button(page,"2D").click();
  let resume!:()=>void;
  const wait=new Promise<void>(ok=>{ resume=ok; });
  const route=/\/api\/studio\/track\/alpha\/file\?.*map2lap_route\.txt/;
  await page.route(route,async request=>{ await wait; await request.continue(); },{times:1});
  const pending=page.waitForRequest(route);
  const writing=download(page);
  await pending;
  try {
    const start=await centre(page.getByTestId("studio-point").first());
    await dragMouse(page,start,{x:start.x+40,y:start.y});
    const plan=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),STORAGE_KEY);
    expect(plan.nodes[0].x).not.toBe(x);
    await button(page,"3D").click();
    await expect(page.getByTestId("studio-preview").locator("canvas")).toHaveAttribute("data-track-ready","true");
  } finally { resume(); }
  const {files,data}=await writing;
  for (const name of ["m2l_studio_alpha_test.kn5","data/map2lap_route.txt","data/studio.m2l.json"]) {
    expect(Buffer.from(files[root+name]).equals(Buffer.from(control.files[root+name])),name).toBe(true);
  }
  await install(page,data);
  const edited=await download(page);
  for (const name of ["m2l_studio_alpha_test.kn5","data/map2lap_route.txt","data/studio.m2l.json"]) {
    expect(Buffer.from(edited.files[root+name]).equals(Buffer.from(control.files[root+name])),name).toBe(false);
  }
});

test("the exported grandstand on an opened road follows both changes to Stand",async ({page,backend})=>{
  test.slow();
  await backend.post("/__test/rebuild",{name:"alpha",title:"Alpha Test",asphalt:true,trees:false});
  await openInstalled(page);
  const plan=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),STORAGE_KEY);
  plan.fastDesign={world:"alpine",seed:1,density:0,roadside:true};
  plan.looks={stand:"alpine"};
  await page.getByTestId("studio-file").setInputFiles({name:"hill.m2l.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(plan))});
  await page.getByRole("tab",{name:"Design",exact:true}).click();
  const stand=page.getByRole("region",{name:"Start & pit style"}).getByRole("combobox",{name:"Stand",exact:true});
  await expect(stand).toHaveValue("alpine");
  const count=async(verifyInstall=false)=>{
    const {files,data}=await download(page);
    if (verifyInstall) await install(page,data);
    let places=0;
    for (const [path,bytes] of Object.entries(files)) if (/map2lap_studio_[0-9]+\.json$/.test(path)) {
      for (const cell of JSON.parse(new TextDecoder().decode(bytes))) places+=cell[5].length;
    }
    return places;
  };
  const full=await count();
  await stand.selectOption("None");
  expect(await count()).toBe(full-1);
  await stand.selectOption("Alpine");
  expect(await count(true)).toBe(full);
});

test("Fit view and Reverse keep the full opened lap, boxes and gravel strip in place",async ({page})=>{
  // A built lap has one editable point and hundreds of samples in its band.
  const circle=Array.from({length:361},(_,i)=>{
    const a=2*Math.PI*i/360;
    return [128+500*Math.cos(a),-96+500*Math.sin(a)].join(" ");
  });
  await page.route(/\/api\/studio\/track\/alpha\/file\?.*map2lap_route\.txt/,request=>
    request.fulfill({body:["anchor 0 0",...circle].join("\n")}));
  await openInstalled(page);
  await button(page,"2D").click();
  const saved=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),STORAGE_KEY);
  const plan=await saved();
  expect(plan.closed).toBe(true);
  expect(plan.nodes).toHaveLength(1);
  const anchor=(t:number)=>({node:plan.nodes[0].id,t});
  plan.name="Single band";
  plan.pit={side:"right",place:anchor(.25),entry:{on:anchor(.15)},exit:{on:anchor(.35)}};
  plan.strokes=[{kind:"along",layer:"runoff",fill:"gravel",width:5,side:"left",from:anchor(.2),to:anchor(.4)}];
  await page.getByTestId("studio-file").setInputFiles({name:"loop.m2l.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(plan))});
  await expect(page.getByLabel("Blueprint name")).toHaveValue("Single band");
  await button(page,"Fit view").click();
  const canvas=(await page.getByTestId("studio-plan").boundingBox())!;
  const lap=(await page.getByTestId("studio-section").boundingBox())!;
  expect(lap.x).toBeGreaterThan(canvas.x);
  expect(lap.y).toBeGreaterThan(canvas.y);
  expect(lap.x+lap.width).toBeLessThan(canvas.x+canvas.width);
  expect(lap.y+lap.height).toBeLessThan(canvas.y+canvas.height);
  await page.getByRole("tab",{name:"Layout",exact:true}).click();
  await button(page,"Reverse").click();
  const back=await saved();
  expect(back.pit).toMatchObject({side:"left",place:anchor(.75),entry:{on:anchor(.65)},exit:{on:anchor(.85)}});
  expect(back.strokes).toMatchObject([{side:"right",from:anchor(.6),to:anchor(.8)}]);
});
