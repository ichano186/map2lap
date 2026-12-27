import {readFileSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {unzipSync} from "fflate";
import type {Page} from "@playwright/test";
import {button, expect, test} from "./fixtures";
import {add, blank, type Layout} from "../src/studio/layout";
import {addObjects} from "../src/studio/objects/objects";
import {packScene} from "../src/studio/objects/sceneryResource";
import {groundImage,packPictures} from "../src/studio/ground/pictures";
import {maskPng} from "../src/studio/export/mask";
import {kn5Pieces} from "../src/studio/export/kn5Pack";
import type {Shelf} from "../src/studio/files/kept";
import {STORAGE_KEY} from "../src/studio/project";
import {packResource} from "../src/studio/files/resources";
import {makeZip} from "../src/studio/files/blueprintZip";

test.use({contextOptions:{reducedMotion:"reduce"}});

const points = (page:Page) => page.getByTestId("studio-point");
const question = (page:Page) => page.getByRole("dialog",{name:/^Save (changes|this blueprint|blueprint)/});
const shelves = (page:Page) => page.getByRole("dialog",{name:"Your tracks"});
const draft = (page:Page):Promise<Layout> => page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),STORAGE_KEY);

async function open(page:Page) {
  await page.goto("/");
  await page.getByTestId("nav-studio").click();
  await button(page,"2D").click();
  await expect(page.getByTestId("studio-plan")).toBeVisible();
}
async function draw(page:Page,...places:[number,number][]) {
  if (await button(page,"Points").getAttribute("aria-pressed")!=="true") await button(page,"Points").click();
  const box = (await page.getByTestId("studio-plan").boundingBox())!;
  for (const [x,y] of places) await page.mouse.click(box.x+x*box.width,box.y+y*box.height);
}

test("Blueprint exports an editable .m2l.json while Layout remains the road workspace",async ({page})=>{
  await open(page);
  await expect(page.getByRole("tab",{name:"Layout",exact:true})).toHaveAttribute("aria-selected","true");
  await draw(page,[.3,.3],[.6,.3]);
  await button(page,"Export & install").click();
  const dialog=page.getByRole("dialog",{name:"Export track"});
  const choice=button(dialog,/^Blueprint\s*\.m2l\.json$/);
  await expect(choice).toBeVisible();
  await choice.click();
  await expect(dialog).toContainText("Open blueprint");
  const download=page.waitForEvent("download");
  await button(dialog,"Download blueprint").click();
  const file=await download;
  expect(file.suggestedFilename()).toMatch(/\.m2l\.json$/);
  const content=readFileSync(await file.path());
  expect(JSON.parse(content.toString()).nodes).toHaveLength(2);
  await expect(page.getByTestId("toast-studio-export")).toContainText("Blueprint exported");
  await expect(page.getByTestId("toast-studio-export")).toContainText((content.length/1024).toFixed(1)+" KB");
  await draw(page,[.7,.6]);
  await expect(points(page)).toHaveCount(3);
  await button(page,"Open blueprint").click();
  const chooser=page.waitForEvent("filechooser");
  await button(page,"Open file…").click();
  await (await chooser).setFiles({name:file.suggestedFilename(),mimeType:"application/json",buffer:content});
  await button(question(page),"Don't save").click();
  await expect(points(page)).toHaveCount(2);
  await expect(button(page,"Save blueprint")).toBeEnabled();
});

for (const placement of ["hand","scenery"]) test("Blueprint carries a user's own model once from "+placement+" and restores its library package",async ({page})=>{
  test.slow();
  await open(page);
  const source=readFileSync(join(import.meta.dirname,"../../assets/library/objects/0ac89b4b21853d518fef11af9ef00ae0fcdff3e8717ec9fa8b47d8af32def6b2/original/model.glb"));
  const upload=await page.request.post("/api/library/model-imports?filename=stone.glb",{headers:{"Content-Type":"application/x-map2lap-glb"},data:source});
  await expect(upload).toBeOK();
  const settings={token:(await upload.json()).token,filename:"stone.glb",name:"Handmade stone",category:"rock",collision:"mesh",metres_per_unit:1.75,
    anchor:[.125,-.5,.25],material_lighting:"matte",tags:["family"],creator:"Tester",license:"CC0"};
  const added=await page.request.post("/api/library/models",{data:settings});
  await expect(added).toBeOK();
  const {model}=await added.json(),path="/api/library/models/"+model.id;
  const glb=await (await page.request.get(path+"/original")).body();
  expect(glb.equals(source)).toBe(false);
  const drawing=add({...blank(),name:"Rocks"},[{x:0,y:0},{x:120,y:0}]);
  const pack=packScene({models:[{name:model.name,library:model.id,layer:"props"}],sheets:{},keys:new Uint32Array([0,0]),
    poses:new Float32Array([16,0,30,0,1,0,0,1,36,0,30,0,1,0,0,1])});
  const data=Buffer.from(await pack.arrayBuffer()),scenery=createHash("sha256").update(data).digest("hex");
  const route="**/api/studio/resources/"+scenery;
  if (placement==="scenery") {
    await page.route(route+"/status",r=>r.fulfill({json:{size:data.length}}));
    await page.route(route,r=>r.fulfill({body:data,contentType:"application/octet-stream"}));
  }
  const plan=placement==="scenery" ? {...drawing,resources:{scenery}} :
    addObjects(drawing,model,[16,36].map(x=>({x,y:30,turn:25,raise:0,scale:1})))!;
  const input=page.getByTestId("studio-file");
  await input.setInputFiles({name:"Rocks.m2l.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(plan))});
  await expect(points(page)).toHaveCount(2);
  await button(page,"Export & install").click();
  const dialog=page.getByRole("dialog",{name:"Export track"});
  await button(dialog,/^Blueprint\s*\.m2l\.zip$/).click({timeout:6000});
  const download=page.waitForEvent("download");
  await button(dialog,"Download blueprint").click();
  const file=await download;
  expect(file.suggestedFilename()).toBe("Rocks.m2l.zip");
  const buffer=readFileSync(await file.path()),contents=unzipSync(buffer);
  expect(Object.keys(contents).filter(path=>path.endsWith(".glb"))).toEqual(["models/"+model.id+".glb"]);
  expect(Buffer.from(contents["models/"+model.id+".glb"]).equals(glb)).toBe(true);
  if (placement==="scenery") {
    expect(Buffer.from(contents["resources/"+scenery])).toEqual(data);
    await page.unroute(route);
    await page.unroute(route+"/status");
  }
  await button(page,"New blueprint").click();
  await expect(points(page)).toHaveCount(0);
  await expect(await page.request.post(path+"/delete",{data:{}})).toBeOK();
  expect((await page.request.get(path)).ok()).toBe(false);
  const receive=async()=>{
    await input.setInputFiles({name:file.suggestedFilename(),mimeType:"application/zip",buffer});
    await expect(points(page)).toHaveCount(2);
    expect((await (await page.request.get(path+"/original")).body()).equals(glb)).toBe(true);
    return (await page.request.get(path)).json();
  };
  expect(await receive()).toEqual(model);
  await button(page,"New blueprint").click();
  await expect(points(page)).toHaveCount(0);
  await expect(await page.request.post(path+"/delete",{data:{}})).toBeOK();
  await expect(await page.request.post("/api/library/models",{data:{...settings,name:"Existing stone"}})).toBeOK();
  expect((await receive()).name).toBe("Existing stone");
});

test("Blueprint exports project files and restores them in an empty library",async ({page})=>{
  await open(page);
  const picture=packResource({name:"Mountain"},[new Blob(["snow"])]);
  const bytes=Buffer.from(await picture.arrayBuffer()), ground=createHash("sha256").update(bytes).digest("hex");
  const plan=add({...blank(),name:"Raven",resources:{ground}},[{x:0,y:0},{x:120,y:0}]);
  // Only the sending computer has the picture. The receiving one has never seen this blueprint.
  const path="/api/studio/resources/"+ground;
  await page.route("**"+path+"/status",r=>r.fulfill({json:{size:bytes.length}}));
  await page.route("**"+path,r=>r.fulfill({body:bytes,contentType:"application/octet-stream"}));
  const input=page.getByTestId("studio-file");
  await input.setInputFiles({name:"Raven.m2l.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(plan))});
  await expect(points(page)).toHaveCount(2);
  await button(page,"Export & install").click();
  const dialog=page.getByRole("dialog",{name:"Export track"});
  await button(dialog,/^Blueprint\s*\.m2l\.zip$/).click();
  await expect(dialog.getByRole("switch",{name:"Include ground pictures"})).toHaveAttribute("aria-checked","true");
  const download=page.waitForEvent("download");
  await button(dialog,"Download blueprint").click();
  const file=await download;
  expect(file.suggestedFilename()).toBe("Raven.m2l.zip");
  const buffer=readFileSync(await file.path()), contents=unzipSync(buffer);
  expect(Buffer.from(contents["resources/"+ground])).toEqual(bytes);
  await expect(page.getByTestId("toast-studio-export")).toContainText("Blueprint exported");
  await page.unroute("**"+path);
  await page.unroute("**"+path+"/status");
  await button(page,"New blueprint").click();
  await expect(points(page)).toHaveCount(0);
  const options={headers:{"Content-Type":"application/x-map2lap-resource"}};
  await input.setInputFiles({name:file.suggestedFilename(),mimeType:"application/zip",buffer:buffer.subarray(0,-4)});
  await expect(page.getByText("Could not open blueprint")).toBeVisible();
  await expect(points(page)).toHaveCount(0);
  expect((await page.request.get(path,options)).status()).toBe(404);
  await input.setInputFiles({name:file.suggestedFilename(),mimeType:"application/zip",buffer});
  await expect(points(page)).toHaveCount(2);
  expect(await (await page.request.get(path,options)).body()).toEqual(bytes);
  await expect(page.getByLabel("Blueprint name")).toHaveValue("Raven");
});

test("ground pictures can be omitted from a single download without changing the saved blueprint",async({page})=>{
  await open(page);
  const upload=async(pack:Blob):Promise<string>=>{
    const response=await page.request.post("/api/studio/resources",{headers:{"Content-Type":"application/x-map2lap-resource"},data:Buffer.from(await pack.arrayBuffer())});
    await expect(response).toBeOK();
    return (await response.json()).id;
  };
  const image=new Blob([maskPng(1,1,Uint8Array.of(42,91,36,255))],{type:"image/png"});
  const ground=await upload(packPictures({tiles:[{material:1,uv:[1,1,0,0]}],sheets:{[groundImage(1)]:image},patches:{},details:[]}));
  const scenery=await upload(packScene({models:[],sheets:{},keys:new Uint32Array(),poses:new Float32Array()}));
  const plan=add({...blank(),name:"Raven",resources:{ground,scenery}},[{x:0,y:0},{x:120,y:0}]);
  // Layout reads the picture pack once in the background. Finish that transfer before opening the export dialog.
  const picture="/api/studio/resources/"+ground;
  let images=0;
  await page.route(picture+"/status",r=>r.fulfill({json:{size:962000000}}));
  page.on("request",r=>{if (new URL(r.url()).pathname===picture) images++;});
  const preview=page.waitForResponse(picture);
  const input=page.getByTestId("studio-file");
  await input.setInputFiles({name:"Raven.m2l.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(plan))});
  await expect(points(page)).toHaveCount(2);
  const response=await preview;
  expect(response.ok()).toBe(true);
  expect(await response.finished()).toBeNull();
  expect(images).toBe(1);
  await button(page,"Export & install").click();
  const dialog=page.getByRole("dialog",{name:"Export track"});
  const include=dialog.getByRole("switch",{name:"Include ground pictures"});
  await button(dialog,/^Blueprint\s*\.m2l\.zip$/).click();
  await expect(include).toHaveAttribute("aria-checked","true");
  await expect(dialog).toContainText("962 MB before compression");
  await include.click();
  await expect(dialog).toContainText("Remove");
  const download=page.waitForEvent("download");
  await button(dialog,"Download blueprint").click();
  const file=await download,buffer=readFileSync(await file.path()),contents=unzipSync(buffer);
  expect(file.suggestedFilename()).toBe("Raven.m2l.zip");
  expect(Object.keys(contents)).toEqual(["blueprint.m2l.json","resources/"+scenery]);
  expect(JSON.parse(Buffer.from(contents["blueprint.m2l.json"]).toString()).resources).toEqual({scenery});
  expect((await draft(page)).resources).toEqual({ground,scenery});
  await button(page,"Export & install").click();
  await expect(include).toHaveAttribute("aria-checked","true");
  await button(dialog,"Cancel").click();
  await button(page,"New blueprint").click();
  await expect(points(page)).toHaveCount(0);
  await input.setInputFiles({name:file.suggestedFilename(),mimeType:"application/zip",buffer});
  await expect(points(page)).toHaveCount(2);
  await expect(page.getByText("Ground pictures missing")).toHaveCount(0);
  expect(images).toBe(1);
});

test("New asks before it drops a drawing, and Save asks an unnamed one for its name",async ({page})=>{
  await open(page);
  await button(page,"New blueprint").click();
  await expect(question(page)).toHaveCount(0);
  await draw(page,[.3,.3],[.6,.3]);
  await button(page,"New blueprint").click();
  await question(page).getByRole("button",{name:"Cancel"}).click();
  await expect(points(page)).toHaveCount(2);
  await button(page,"New blueprint").click();
  await expect(question(page).getByRole("button",{name:"Save",exact:true})).toBeDisabled();
  await question(page).getByLabel("Name").fill("Goldcrest");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Blueprint saved")).toBeVisible();
  await expect(points(page)).toHaveCount(0);
  await button(page,"Open blueprint").click();
  await shelves(page).getByRole("button",{name:"Goldcrest",exact:true}).click();
  await expect(points(page)).toHaveCount(2);
  await expect(page.getByLabel("Blueprint name")).toHaveValue("Goldcrest");
  // As it was saved, so there is nothing to ask about, also after a reload.
  await page.reload();
  await expect(points(page)).toHaveCount(2);
  await button(page,"New blueprint").click();
  await expect(points(page)).toHaveCount(0);
  await expect(question(page)).toHaveCount(0);
});

test("a second Save replaces the blueprint, Don't save drops the changes, and Delete takes it off the list",async ({page})=>{
  await open(page);
  await draw(page,[.3,.3],[.6,.3]);
  await page.getByLabel("Blueprint name").fill("Firecrest");
  await page.keyboard.press("Control+s");
  await expect(page.getByText("Blueprint saved")).toBeVisible();
  await draw(page,[.6,.6]);
  await page.keyboard.press("Control+s");
  await expect.poll(async()=>(await (await page.request.get("/api/studio/layouts")).json()).saved).toMatchObject([{name:"Firecrest"}]);
  await draw(page,[.3,.6]);
  await expect(points(page)).toHaveCount(4);
  await button(page,"Open blueprint").click();
  await expect(shelves(page).getByRole("button",{name:/^Delete /})).toHaveCount(1);
  await shelves(page).getByRole("button",{name:"Firecrest",exact:true}).click();
  await expect(question(page)).toContainText("Save changes to “Firecrest”?");
  await question(page).getByRole("button",{name:"Don't save"}).click();
  await expect(points(page)).toHaveCount(3);
  await points(page).first().click();
  await expect(button(page,/^Delete/).first()).toBeEnabled();
  await button(page,"Open blueprint").click();
  // The fixture accepts the question whether to delete it.
  await shelves(page).getByRole("button",{name:"Delete Firecrest"}).click();
  await expect(shelves(page).getByRole("button",{name:"Firecrest",exact:true})).toHaveCount(0);
  // The button that had the focus is gone. The keys still belong to the window, not to the selected point behind it.
  await page.keyboard.press("x");
  await page.keyboard.press("Escape");
  await expect(shelves(page)).toHaveCount(0);
  await expect(points(page)).toHaveCount(3);
  await button(page,"New blueprint").click();
  await expect(question(page)).toBeVisible();
});

test("without Map2Lap nothing is lost: the drawing stays and can be downloaded",async ({page,context})=>{
  await open(page);
  await draw(page,[.3,.3],[.6,.3]);
  await page.getByLabel("Blueprint name").fill("Dunnock");
  await context.setOffline(true);
  await button(page,"New blueprint").click();
  await question(page).getByRole("button",{name:"Save",exact:true}).click();
  await expect(page.getByText("Could not save blueprint")).toBeVisible();
  await expect(question(page)).toHaveCount(0);
  await expect(points(page)).toHaveCount(2);
  const download = page.waitForEvent("download");
  await button(page,"Download blueprint").click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("Dunnock.m2l.json");
  expect(JSON.parse(readFileSync(await file.path(),"utf8"))).toEqual(await draft(page));
});

test("an installed Studio track and a file of somebody else open from the same window",async ({page})=>{
  const plan = add({...blank(),name:"Nightjar"},[{x:0,y:0},{x:400,y:0},{x:400,y:300}]);
  await page.route("/api/studio/layouts",route=>route.fulfill({json:{saved:[],installed:[
    {track:"m2l_studio_nightjar",group:"studio",replaceable:true,name:"Nightjar",closed:false,length_m:700,saved:1798217211,outline:[[0,0],[400,0],[400,300]]}]}}));
  const text = JSON.stringify(plan);
  await page.route("/api/studio/track/m2l_studio_nightjar",route=>route.fulfill({json:{objects:{},files:[
    {path:"data/studio.m2l.json",size:text.length,revision:"1",handed_on:false}]}}));
  await page.route(/\/api\/studio\/track\/m2l_studio_nightjar\/file/,route=>route.fulfill({body:text}));
  await open(page);
  await button(page,"Open blueprint").click();
  const row = shelves(page).getByRole("button",{name:"Nightjar",exact:true});
  await expect(row).toContainText("Route · 700 m");
  await expect(row).toContainText("In Assetto Corsa");
  await row.click();
  await expect(page.getByLabel("Blueprint name")).toHaveValue("Nightjar");
  await button(page,"2D").click();
  await expect(points(page)).toHaveCount(3);
  await button(page,"Open blueprint").click();
  const chooser = page.waitForEvent("filechooser");
  await button(page,"Open file…").click();
  await (await chooser).setFiles({name:"wren.m2l.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({...plan,name:"Wren"}))});
  await expect(page.getByLabel("Blueprint name")).toHaveValue("Wren");
});

test("a missing pack asks for the Blueprint ZIP before replacing the draft and before export",async ({page})=>{
  const pack=Buffer.from(await packResource({name:"Meadow"},[new Blob(["grass"])]).arrayBuffer());
  const road=createHash("sha256").update(pack).digest("hex"),track="m2l_studio_meadow";
  const plan=add({...blank(),name:"Meadow",resources:{road}},[{x:0,y:0},{x:120,y:0}]),text=JSON.stringify(plan);
  const installed={track,group:"studio",replaceable:true,name:plan.name,closed:false,length_m:120,saved:1798217211,outline:[[0,0],[120,0]]};
  await page.route("/api/studio/layouts",r=>r.fulfill({json:{saved:[],installed:[installed]}}));
  await page.route("/api/studio/track/"+track,r=>r.fulfill({json:{objects:{},files:[
    {path:"data/studio.m2l.json",size:text.length,revision:"1",handed_on:false}]}}));
  await page.route("**/api/studio/track/"+track+"/file?*",r=>r.fulfill({body:text}));
  await open(page);
  await draw(page,[.3,.3],[.6,.3],[.6,.6]);
  await button(page,"Open blueprint").click();
  await button(shelves(page),"Meadow").click();
  await button(question(page),"Don't save").click();
  const error=page.getByTestId("toast-studio-import");
  await expect(error).toContainText("Blueprint file (.m2l.zip)");
  await expect(points(page)).toHaveCount(3);
  const upload=await page.request.post("/api/studio/resources",{headers:{"Content-Type":"application/x-map2lap-resource"},data:pack});
  await expect(upload).toBeOK();
  await button(error,"Try again").click();
  await button(question(page),"Don't save").click();
  await expect(page.getByLabel("Blueprint name")).toHaveValue("Meadow");
  await expect(points(page)).toHaveCount(2);
  // The receiving computer loses the road pack again after opening the project.
  await page.route("**/api/studio/resources/"+road+"/status",r=>r.fulfill({status:404}));
  let installs=0;
  await page.route("**/api/studio/install*",r=>{installs++;return r.abort();});
  await button(page,"Export & install").click();
  await button(page.getByRole("dialog",{name:"Export track"}),/^(Replace track|Install track|Download ZIP)$/).click();
  await expect(page.getByTestId("toast-studio-export")).toContainText("Blueprint file (.m2l.zip)");
  expect(installs).toBe(0);
});

for (const via of ["installed","shelf","JSON","ZIP"]) test("missing ground pictures from "+via+" leave an editable blueprint on Studio ground",async({page})=>{
  const ground="9".repeat(64),id="2".repeat(32),track="m2l_studio_lake";
  const plan=add({...blank(),name:"Lake",resources:{ground}},[{x:0,y:0},{x:120,y:0}]),text=JSON.stringify(plan);
  const card={track,name:plan.name,closed:false,length_m:120,saved:1798217211,outline:[[0,0],[120,0]]};
  await page.route("/api/studio/layouts",r=>r.fulfill({json:{saved:via==="shelf" ? [{...card,id}] : [],installed:[{...card,group:"studio",replaceable:true}]}}));
  await page.route("/api/studio/layouts/"+id,r=>r.fulfill({json:plan}));
  await page.route("/api/studio/track/"+track,r=>r.fulfill({json:{objects:{},files:[
    {path:"data/studio.m2l.json",size:text.length,revision:"1",handed_on:false}]}}));
  await page.route("**/api/studio/track/"+track+"/file?*",r=>r.fulfill({body:text}));
  await open(page);
  if (via==="JSON" || via==="ZIP") {
    const zip=via==="ZIP",file=zip ? await makeZip(new Map([["blueprint.m2l.json",new Blob([text])]])) : new Blob([text]);
    await page.getByTestId("studio-file").setInputFiles({name:"Lake.m2l."+via.toLowerCase(),mimeType:zip ? "application/zip" : "application/json",
      buffer:Buffer.from(await file.arrayBuffer())});
  } else {
    await button(page,"Open blueprint").click();
    await button(shelves(page),"Lake").click();
  }
  await expect(page.getByLabel("Blueprint name")).toHaveValue("Lake");
  await expect(page.getByText("Ground pictures missing")).toBeVisible();
  await expect(page.getByTestId("toast-studio")).toContainText("Remove");
  expect((await draft(page)).resources).toBeUndefined();
  await page.getByRole("tab",{name:"Design",exact:true}).click();
  await expect(page.getByTestId("studio-preview").locator("canvas")).toHaveAttribute("data-terrain","ready");
});

test("a missing pack on the shelf or in a JSON file preserves the open blueprint",async ({page})=>{
  const id="a".repeat(32),scenery="1".repeat(64),track="m2l_studio_coast";
  const plan=add({...blank(),name:"Coast",resources:{scenery}},[{x:0,y:0},{x:120,y:0}]);
  const card={track,name:plan.name,closed:false,length_m:120,saved:1798217211,outline:[[0,0],[120,0]]};
  await page.route("/api/studio/layouts",r=>r.fulfill({json:{saved:[{...card,id}],installed:[{...card,group:"studio",replaceable:true}]}}));
  await page.route("/api/studio/layouts/"+id,r=>r.fulfill({json:plan}));
  await open(page);
  const before=await page.getByLabel("Blueprint name").inputValue(),toast=page.getByTestId("toast-studio");
  await button(page,"Open blueprint").click();
  await button(shelves(page),"Coast").click();
  await expect(toast).toContainText("Blueprint file (.m2l.zip)");
  await expect(page.getByLabel("Blueprint name")).toHaveValue(before);
  await page.getByTestId("studio-file").setInputFiles({name:"Coast.m2l.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(plan))});
  await expect(toast).toContainText("Your draft is unchanged.");
  await expect(toast).toContainText("Blueprint file (.m2l.zip)");
  await expect(page.getByLabel("Blueprint name")).toHaveValue(before);
});

test("the window has a tab each for Studio, Map2Lap and songs, and keeps its size",async ({page})=>{
  const track = (name:string,group:string) => ({track:"m2l_"+name.toLowerCase(),group,replaceable:false,name,closed:false,length_m:700,saved:1798217211,outline:[[0,0],[400,300]]});
  await page.route("/api/studio/layouts",route=>route.fulfill({json:{saved:[],installed:[
    track("Nightjar","studio"),...["Pass","Gorge","Ridge","Valley","Coast","Forest"].map(name=>track(name,"map2lap")),track("Ballad","songs")]}}));
  await open(page);
  await button(page,"Open blueprint").click();
  const rows = shelves(page).getByRole("listitem"), tab = (name:string) => shelves(page).getByRole("tab",{name,exact:true});
  await expect(tab("Studio")).toHaveAttribute("aria-selected","true");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Nightjar");
  const size = await shelves(page).boundingBox();
  const map2lap = tab("Map2Lap (WIP)");
  await expect(map2lap).toHaveText("Map2Lap (WIP)");
  await map2lap.click();
  await expect(rows).toHaveCount(6);
  expect(await shelves(page).boundingBox()).toEqual(size);
  await tab("Songs").click();
  await expect(rows).toHaveCount(1);
  expect(await shelves(page).boundingBox()).toEqual(size);
  await expect(shelves(page)).toContainText("The song track itself stays as it is, and so does its music.");
  // The tab stays for the next time.
  await map2lap.click();
  await button(page,"Close").click();
  await button(page,"Open blueprint").click();
  await expect(map2lap).toHaveAttribute("aria-selected","true");
});

test("a song track opens as a drawing of its road in its world, and an export never replaces the song",async ({page})=>{
  // Six metres of asphalt to either side of a straight road of 600 m.
  const vertices = new Float32Array(301*2*11), indices:number[] = [];
  for (let i=0;i<301;i++) {
    for (const k of [0,1]) vertices.set([i*2,5,k ? 6 : -6,0,1,0],(i*2+k)*11);
    if (i) indices.push(i*2-2,i*2,i*2+1,i*2-2,i*2+1,i*2-1);
  }
  const pieces = [...kn5Pieces({root:"r",textures:[],points:[],materials:[{name:"a",shader:"ksPerPixel",blend:0,alphaTest:false,depth:0,props:[],maps:[]}],
    meshes:[{name:"1ROAD_deck_music",vertices,indices:new Uint16Array(indices),material:0,sphere:[0,0,0,1],active:true,shadows:true,visible:true,transparent:false,
      renderable:true,layer:0,lodIn:0,lodOut:0}]})] as Uint8Array[];
  const files:Record<string,Buffer> = {"map2lap_music_ballad.kn5":Buffer.concat(pieces),
    "data/map2lap_route.txt":Buffer.from(Array.from({length:301},(_,i)=>i*2+" 0").join("\n")),
    "ui/ui_track.json":Buffer.from(JSON.stringify({name:"Ballad · Space",run:"point-to-point",map2lap_music_world:"desert"}))};
  await page.route("/api/studio/layouts",route=>route.fulfill({json:{saved:[],installed:[
    {track:"map2lap_music_ballad",group:"songs",replaceable:false,name:"Ballad",closed:false,length_m:600,saved:1798217211,outline:[[0,0],[600,0]]}]}}));
  await page.route("/api/studio/track/map2lap_music_ballad",route=>route.fulfill({json:{objects:{},
    files:Object.entries(files).map(([path,data])=>({path,size:data.length,revision:"1",handed_on:false}))}}));
  await page.route(/\/api\/studio\/track\/map2lap_music_ballad\/file/,route=>{
    const asked = new URL(route.request().url()).searchParams;
    return route.fulfill({body:files[asked.get("path")!].subarray(Number(asked.get("from")),Number(asked.get("to")))});
  });
  await open(page);
  await button(page,"Open blueprint").click();
  await shelves(page).getByRole("tab",{name:"Songs",exact:true}).click();
  await shelves(page).getByRole("button",{name:"Ballad",exact:true}).click();
  await expect(page.getByLabel("Blueprint name")).toHaveValue("Ballad");
  const plan = await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),STORAGE_KEY) as Layout;
  expect([plan.width,plan.paving?.lanes,plan.fastDesign?.world]).toEqual([12,3,"desert"]);
  expect(plan).not.toHaveProperty("land");
  await button(page,"2D").click();
  await expect(points(page)).toHaveCount(2);
  await button(page,"Export & install").click();
  await expect(button(page,"Replace installed track")).toBeDisabled();
  await button(page,"Cancel").click();
  // It can be had again at any time, so nothing asks before New.
  await button(page,"New blueprint").click();
  await expect(question(page)).toHaveCount(0);
});

const shelf = async (page:Page) => await (await page.request.get("/api/studio/layouts")).json() as Shelf;
const studioTracks = async (page:Page) => (await shelf(page)).installed.filter(c=>c.track!.startsWith("m2l_studio_")).map(c=>c.track).sort();
/** Export into Assetto Corsa. how: the action that the dialog offers. */
async function install(page:Page,how:"Install track"|"Replace track") {
  await button(page,"Export & install").click();
  await button(page,how).click();
  await expect(page.getByRole("status").filter({hasText:"Track installed"})).toBeVisible({timeout:30000});
  await page.getByTestId("toast-studio-export").getByRole("button",{name:"Dismiss notification"}).click();
}

test("a changed track replaces its installed version, or goes beside it as a new one",async ({page})=>{
  await open(page);
  await draw(page,[.2,.6],[.7,.6]);
  await page.getByLabel("Blueprint name").fill("Redstart");
  await page.keyboard.press("Enter");
  await button(page,"Export & install").click();
  await expect(button(page,"Replace installed track")).toBeDisabled();
  await button(page,"Cancel").click();
  await install(page,"Install track");
  expect(await studioTracks(page)).toEqual(["m2l_studio_redstart"]);
  // Installing saves the drawing as well, and the list has the track once.
  await expect.poll(async()=>(await shelf(page)).saved).toMatchObject([{name:"Redstart",track:"m2l_studio_redstart"}]);
  await draw(page,[.7,.3]);
  await install(page,"Replace track");
  expect(await studioTracks(page)).toEqual(["m2l_studio_redstart"]);
  await button(page,"New blueprint").click();
  await expect(question(page)).toHaveCount(0);
  await expect(points(page)).toHaveCount(0);
  await button(page,"Open blueprint").click();
  const row = shelves(page).getByRole("button",{name:"Redstart",exact:true});
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("In Assetto Corsa");
  await row.click();
  await expect(points(page)).toHaveCount(3);
  await button(page,"Export & install").click();
  await expect(page.getByText("“Redstart” gets this version.")).toBeVisible();
  await button(page,"Add as new track").click();
  await button(page,"Cancel").click();
  await button(page,"Export & install").click();
  await button(page,"Add as new track").click();
  await button(page,"Install track").click();
  await expect(page.getByRole("status").filter({hasText:"Track installed"})).toBeVisible({timeout:30000});
  expect(await studioTracks(page)).toEqual(["m2l_studio_redstart","m2l_studio_redstart_2"]);
  await expect.poll(async()=>(await shelf(page)).saved.map(c=>c.track+": "+c.name).sort())
    .toEqual(["m2l_studio_redstart: Redstart","m2l_studio_redstart_2: Redstart (2)"]);
  // The name above the drawing says which of the two is open, also after Undo.
  const name = page.getByLabel("Blueprint name");
  await expect(name).toHaveValue("Redstart (2)");
  await page.getByTestId("toast-studio-export").getByRole("button",{name:"Dismiss notification"}).click();
  await draw(page,[.5,.3]);
  await page.keyboard.press("Control+z");
  await expect(points(page)).toHaveCount(3);
  await expect(name).toHaveValue("Redstart (2)");
  await button(page,"Open blueprint").click();
  await shelves(page).getByRole("button",{name:"Redstart",exact:true}).click();
  await expect(name).toHaveValue("Redstart");
  // Without a saved drawing the one inside the track opens. It was written before the track got its number.
  await button(page,"Open blueprint").click();
  await button(page,"Delete Redstart (2)").click();
  await expect(button(page,"Delete Redstart (2)")).toHaveCount(0);
  await shelves(page).getByRole("button",{name:"Redstart (2)",exact:true}).click();
  await expect(name).toHaveValue("Redstart (2)");
  await button(page,"Export & install").click();
  await button(page,"Add as new track").click();
  await button(page,"Install track").click();
  await expect(name).toHaveValue("Redstart (3)",{timeout:30000});
  expect(await studioTracks(page)).toEqual(["m2l_studio_redstart","m2l_studio_redstart_2","m2l_studio_redstart_3"]);
});

test("My tracks opens the drawing with the changes that were saved after the export",async ({page})=>{
  await open(page);
  await draw(page,[.2,.6],[.7,.6]);
  await page.getByLabel("Blueprint name").fill("Whinchat");
  await page.keyboard.press("Enter");
  await install(page,"Install track");
  await draw(page,[.7,.3]);
  await page.keyboard.press("Control+s");
  await expect(page.getByText("Blueprint saved")).toBeVisible();
  await button(page,"New blueprint").click();
  await expect(points(page)).toHaveCount(0);
  await page.getByTestId("nav-my-tracks").click();
  await page.getByTestId("my-tracks-list").getByRole("button",{name:/Whinchat/}).click();
  await page.getByTestId("my-tracks-studio").click();
  await expect(page.getByLabel("Blueprint name")).toHaveValue("Whinchat");
  await expect(points(page)).toHaveCount(3);
});
