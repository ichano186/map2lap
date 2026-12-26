import {createHash} from "node:crypto";
import {button,expect,test} from "./fixtures";
import {add,blank,type Layout} from "../src/studio/layout";
import {addObjects} from "../src/studio/objects/objects";
import {packScene} from "../src/studio/objects/sceneryResource";
import {STORAGE_KEY} from "../src/studio/project";

test.use({contextOptions:{reducedMotion:"reduce"}});

test("the vegetation view switch keeps the draft, picking and the layout and design views in sync",async({page})=>{
  const tree={name:"Fir",layer:"vegetation" as const,tree:{name:"forest_fir",width:1},
    parts:[{position:Float32Array.of(-2,0,-2,0,5,2,2,0,-2),indices:Uint32Array.of(0,1,2),
      normal:Float32Array.of(0,1,0,0,1,0,0,1,0),uv:Float32Array.of(0,0,.5,1,1,0),material:{name:"Leaves",colour:[.2,.7,.1,1]}}]};
  const pack=packScene({models:[tree],sheets:{},keys:Uint32Array.of(0),poses:Float32Array.of(30,5,16,0,1,0,0,1)});
  const data=Buffer.from(await pack.arrayBuffer()),scenery=createHash("sha256").update(data).digest("hex");
  await page.route("**/api/studio/resources/"+scenery+"/status",r=>r.fulfill({json:{size:data.length}}));
  await page.route("**/api/studio/resources/"+scenery,r=>r.fulfill({body:data,contentType:"application/octet-stream"}));
  const road=add({...blank(),name:"Forest",resources:{scenery},looks:{gate:"none"}},[{x:0,y:0},{x:120,y:0}]);
  const pose={x:60,y:16,turn:0,raise:0,scale:1};
  const fir=addObjects(road,{id:"tree/fir",name:"Fir"},[pose])!;
  const plan=addObjects(fir,{id:"sodium",name:"Street lamp"},[{...pose,x:90}])!;
  await page.goto("/");
  await page.getByTestId("nav-studio").click();
  await page.getByTestId("studio-file").setInputFiles({name:"forest.m2l.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(plan))});
  await expect(page.getByLabel("Blueprint name")).toHaveValue("Forest");
  const tab=(name:string)=>page.getByRole("tab",{name,exact:true}).click();
  const bar=page.getByRole("toolbar",{name:"View"});
  const trees=bar.getByRole("switch",{name:"Vegetation preview"});
  const canvas=page.getByTestId("studio-preview").locator("canvas");
  const view=async(on:boolean)=>{
    await expect(canvas).toHaveAttribute("data-terrain","ready");
    await expect(canvas).toHaveAttribute("data-trees",on ? "1" : "0");
    await expect(canvas).toHaveAttribute("data-objects",on ? "2" : "1");
    await expect(trees).toBeChecked({checked:on});
  };
  await expect(trees).toBeDisabled();
  const terrain=bar.getByRole("switch",{name:"Terrain",exact:true});
  await terrain.click();
  await view(true);
  const draft=()=>page.evaluate(key=>localStorage.getItem(key),STORAGE_KEY);
  const before=await draft();
  const undo=button(page,"Undo");
  const wasEnabled=await undo.isEnabled();
  await trees.click();
  await view(false);
  await terrain.click();
  await expect(trees).toBeDisabled();
  await tab("Design");
  await view(false);
  await button(page,"2D").click();
  const objects=page.getByRole("region",{name:"Objects",exact:true});
  const select=async(x:number)=>{
    const [left,top]=await page.getByTestId("studio-section").first().evaluate((el,x)=>{
      const p=new DOMPoint(x,16).matrixTransform((el as SVGGraphicsElement).getScreenCTM()!);
      return [p.x,p.y];
    },x);
    await page.mouse.click(left,top);
  };
  for (const x of [30,60]) {
    await select(x);
    await expect(objects).not.toContainText("selected");
  }
  await select(90);
  await expect(objects).toContainText("1 object selected");
  await trees.click();
  await view(true);
  await expect(objects).toContainText("1 object selected");
  await select(30);
  await expect(objects).toContainText("1 object selected");
  await trees.click();
  await expect(objects).not.toContainText("selected");
  expect(await draft()).toBe(before);
  expect(await undo.isEnabled()).toBe(wasEnabled);
  await trees.click();
  await select(60);
  await expect(objects).toContainText("1 object selected");
  await trees.click();
  await expect(objects).not.toContainText("selected");
  await button(page,"Ridges").click();
  await view(false);
  await undo.click();
  await view(false);
  await tab("Layout");
  await terrain.click();
  await view(false);
  await trees.click();
  await view(true);
});

test("the view switch and Fast Design's saved vegetation setting are independent",async({page})=>{
  await page.goto("/");
  await page.getByTestId("nav-studio").click();
  const road=add({...blank(),name:"Pass",fastDesign:{world:"alpine",seed:1,density:1,roadside:false}},[{x:0,y:0},{x:400,y:0}]);
  const plan=addObjects(road,{id:"tree/fir",name:"Fir"},[{x:80,y:15,turn:0,raise:0,scale:1}])!;
  await page.getByTestId("studio-file").setInputFiles({name:"pass.m2l.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(plan))});
  await expect(page.getByLabel("Blueprint name")).toHaveValue("Pass");
  await page.getByRole("tab",{name:"Fast Design",exact:true}).click();
  const view=page.getByRole("switch",{name:"Vegetation preview"}),layer=page.getByRole("switch",{name:"Vegetation",exact:true});
  const canvas=page.getByTestId("studio-preview").locator("canvas");
  await expect(canvas).toHaveAttribute("data-trees",/^[1-9]/);
  const count=await canvas.getAttribute("data-trees");
  await view.click();
  await expect(layer).toBeChecked();
  await expect(canvas).toHaveAttribute("data-trees","0");
  await expect(canvas).toHaveAttribute("data-objects","0");
  await layer.click();
  await view.click();
  await expect(layer).not.toBeChecked();
  await expect(canvas).toHaveAttribute("data-trees","0");
  await expect(canvas).toHaveAttribute("data-objects","1");
  await layer.click();
  await expect(canvas).toHaveAttribute("data-trees",count!);
  const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!) as Layout,STORAGE_KEY);
  expect(saved.objects).toEqual(plan.objects);
});
