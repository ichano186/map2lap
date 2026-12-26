import {button, centre, dragMouse, expect, test} from "./fixtures";
import {add,blank,type Layout} from "../src/studio/layout";
import {DEFAULT_TERRAIN} from "../src/studio/landscape";
import {STORAGE_KEY} from "../src/studio/project";

test.use({contextOptions:{reducedMotion:"reduce"}});

for (const view of ["2D","3D"]) test("a single Fast Design guard rail can be moved, turned and saved in "+view,async({page})=>{
  test.slow();
  const plan=add({...blank(),name:"Railing",terrain:{...DEFAULT_TERRAIN,form:"flat"},looks:{gate:"none",pit:"none"},
    fastDesign:{world:"alpine",density:0,seed:1,roadside:true,edges:{barrier:"rail"}}},[{x:-55,y:0},{x:55,y:0}]);
  await page.goto("/");
  await page.getByTestId("nav-studio").click();
  await page.getByTestId("studio-file").setInputFiles({name:"rail.m2l.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(plan))});
  const design=page.getByRole("tab",{name:"Design",exact:true});
  await design.click();
  const canvas=page.getByTestId("studio-preview").locator("canvas");
  await expect(canvas).toHaveAttribute("data-terrain","ready",{timeout:20000});
  if (view==="2D") await button(page,"2D").click();
  const saved=():Promise<Layout>=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),STORAGE_KEY);
  const group=page.getByRole("region",{name:"Objects",exact:true});
  const dock=page.getByRole("region",{name:"Transform",exact:true});
  const mid=await centre(canvas);
  const count=async()=>Number(await canvas.getAttribute("data-instances"));
  const all=await count();
  expect(all).toBeGreaterThan(10);
  // Cross the road normally. The two rows of guard rails are the only models in this scene.
  const select=async()=>{
    await page.keyboard.press("v");
    for (let dy=0;dy<90;dy++) {
      const at={x:mid.x+7,y:mid.y+dy};
      await page.mouse.click(at.x,at.y);
      if ((await group.innerText()).includes("1 object selected")) return at;
    }
    throw new Error("Cannot pick a fitted panel");
  };
  const at=await select();
  expect((await saved()).objects).toBeUndefined();
  await page.keyboard.press("Delete");
  await expect.poll(count).toBe(all-1);
  await page.keyboard.press("Control+z");
  await expect.poll(count).toBe(all);
  const to={x:at.x+18,y:at.y+55};
  await dragMouse(page,at,to);
  await expect.poll(async()=>(await saved()).objects?.rows.length).toBe(1);
  await expect(canvas).toHaveAttribute("data-objects","1");
  await expect(group).toContainText("1 object selected");
  await page.keyboard.press("t");
  for (const [label,value] of [["Object turn","48"],["Object size","125"]]) {
    const field=dock.getByLabel(label,{exact:true});
    await field.fill(value);
    await field.press("Enter");
  }
  await expect.poll(async()=>(await saved()).objects?.rows[0][6]).toBe(1.25);
  const edited=await saved();
  expect(edited.objects!.rows[0][4]).toBe(48);
  expect(edited.cleared).toHaveLength(1);
  const [, ,x,z]=edited.objects!.rows[0];
  const [beforeX,beforeZ]=edited.cleared![0];
  expect(Math.hypot(x-beforeX,z-beforeZ)).toBeGreaterThan(1);
  // One moved element can be removed again without putting back the original.
  await dock.getByLabel("Object size",{exact:true}).blur();
  await page.keyboard.press("Delete");
  await expect(canvas).toHaveAttribute("data-objects","0");
  expect(await count()).toBe(all-1);
  await page.keyboard.press("Control+z");
  await expect(canvas).toHaveAttribute("data-objects","1");
  expect((await saved()).objects).toEqual(edited.objects);
  const fast=page.getByRole("tab",{name:"Fast Design",exact:true});
  await fast.click();
  await button(page,"Choose design").click();
  await page.getByRole("dialog",{name:"Fast Design"}).getByRole("button",{name:"Desert",exact:true}).click();
  await expect(canvas).toHaveAttribute("data-design","desert",{timeout:20000});
  await expect(canvas).toHaveAttribute("data-objects","1");
  await button(page,"Remove design").click();
  await expect.poll(async()=>(await saved()).fastDesign).toBeUndefined();
  expect((await saved()).objects).toEqual(edited.objects);
  await button(page,"Save blueprint").click();
  await expect(page.getByText("Blueprint saved")).toBeVisible();
  await button(page,"New blueprint").click();
  await button(page,"Open blueprint").click();
  await page.getByRole("dialog",{name:"Your tracks"}).getByRole("button",{name:"Railing",exact:true}).click();
  await expect.poll(async()=>(await saved()).objects).toEqual(edited.objects);
  await page.reload();
  await design.click();
  await expect(canvas).toHaveAttribute("data-objects","1",{timeout:20000});
  expect((await saved()).objects).toEqual(edited.objects);
});
