import {unzipSync} from "fflate";
import type {Page} from "@playwright/test";
import {button, centre, dragMouse, expect, test, type Backend} from "./fixtures";
import {blank,type Layout} from "../src/studio/layout";
import {merge} from "../src/studio/cut";
import {setGeneration} from "../src/studio/landscape";

test.use({contextOptions:{reducedMotion:"reduce"}});

async function saved(page:Page):Promise<Layout> {
  const response=await page.request.get("/api/studio/draft",{headers:{"Content-Type":"application/x-map2lap-draft"}});
  return response.status()===204 ? blank() : response.json();
}

async function openInstalled(page:Page) {
  await page.goto("/");
  await page.getByTestId("nav-my-tracks").click();
  await page.getByTestId("my-tracks-studio").click();
  await expect(page.getByLabel("Blueprint name")).toHaveValue("Alpha Test");
  await expect.poll(async()=>!!(await saved(page)).heightMap?.tiles.length).toBe(true);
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

test("editing a blueprint during the project file check leaves the running export intact",async ({page,backend})=>{
  test.slow();
  await backend.post("/__test/rebuild",{name:"alpha",title:"Alpha Test",asphalt:true,trees:false,house:true});
  await openInstalled(page);
  const reads:string[]=[];
  await page.route("**/api/studio/track/alpha**",r=>{reads.push(r.request().url());return r.abort();});
  const control=await download(page);
  const root="content/tracks/m2l_studio_alpha_test/";
  const x=JSON.parse(new TextDecoder().decode(control.files[root+"data/studio.m2l.json"])).nodes[0].x;
  await button(page,"2D").click();
  let resume!:()=>void;
  const wait=new Promise<void>(ok=>{ resume=ok; });
  const route="**/api/studio/resources/"+(await saved(page)).resources!.scenery+"/status";
  await page.route(route,async request=>{ await wait; await request.continue(); },{times:1});
  const pending=page.waitForRequest(route);
  const writing=download(page);
  await pending;
  try {
    const start=await centre(page.getByTestId("studio-point").first());
    await dragMouse(page,start,{x:start.x+40,y:start.y});
    await expect.poll(async()=>(await saved(page)).nodes[0].x).not.toBe(x);
    await button(page,"3D").click();
    await expect(page.getByTestId("studio-preview").locator("canvas")).toBeVisible();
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
  expect(reads).toEqual([]);
});

test("the exported grandstand on an opened road follows both changes to Stand",async ({page,backend})=>{
  test.slow();
  await backend.post("/__test/rebuild",{name:"alpha",title:"Alpha Test",asphalt:true,trees:false});
  await openInstalled(page);
  const plan=await saved(page);
  // The fixture marks its whole tile as asphalt. A grandstand needs ground off the road.
  plan.fastDesign=setGeneration({world:"alpine",seed:1,density:0,roadside:true},true);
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

async function openLap(page:Page,backend:Backend) {
  await backend.post("/__test/rebuild",{name:"alpha",title:"Alpha Test",asphalt:true,trees:false});
  // Keep the entire loop on the fixture's ground and short enough for a single band.
  const circle=Array.from({length:361},(_,i)=>{
    const a=2*Math.PI*i/360;
    return [128+90*Math.cos(a),-128+90*Math.sin(a)].join(" ");
  });
  await page.route(/\/api\/studio\/track\/alpha\/file\?.*map2lap_route\.txt/,request=>
    request.fulfill({body:["anchor 0 0",...circle].join("\n")}));
  await openInstalled(page);
  await button(page,"2D").click();
}

test("whole-track shoulders include the closing section of an opened lap",async ({page,backend})=>{
  await openLap(page,backend);
  const before=await saved(page), n=before.nodes.length;
  expect(n).toBeGreaterThan(1);
  expect(before.nodes.every(p=>p.curve.kind==="band")).toBe(true);
  const width=page.getByLabel("Shoulder width",{exact:true});
  await width.fill("2.5");
  await width.press("Enter");
  await expect(page.getByTestId("studio-shoulder-grip")).toHaveCount(2*n);
  await expect.poll(async()=>(await saved(page)).nodes.map(p=>p.edges)).toEqual(
    before.nodes.map(()=>({left:{shoulder:2.5},right:{shoulder:2.5}})));
  await page.getByTitle("Use the automatic width").click();
  await expect.poll(async()=>(await saved(page)).nodes).toEqual(before.nodes);
});

test("Fit view and Reverse keep the full opened lap, boxes and gravel strip in place",async ({page,backend})=>{
  await openLap(page,backend);
  let plan=await saved(page);
  expect(plan.closed).toBe(true);
  // Even a short measured loop starts with three sections. The two sides of the
  // seam have the same point ID once they are merged, so Reverse must flip t.
  for (let point=plan.nodes.length-1;point>0;point--) plan=merge(plan,{point})!.plan;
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
  await expect.poll(async()=>(await saved(page)).pit).toMatchObject({side:"left"});
  const back=await saved(page);
  expect(back.pit).toMatchObject({side:"left",place:anchor(.75),entry:{on:anchor(.65)},exit:{on:anchor(.85)}});
  expect(back.strokes).toMatchObject([{side:"right",from:anchor(.6),to:anchor(.8)}]);
});
