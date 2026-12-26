import {button,expect,test} from "./fixtures";
import type {Layout} from "../src/studio/layout";

test.use({contextOptions:{reducedMotion:"reduce"}});

test("an installed road opens in Layout and its Blueprint never reads the source again",async({page,backend})=>{
  await backend.post("/__test/rebuild",{name:"alpha",title:"Alpha Test",asphalt:true,trees:false,house:true});
  await page.goto("/");
  await page.getByTestId("nav-my-tracks").click();
  await page.getByTestId("my-tracks-studio").click();
  const plan=()=>page.evaluate(async()=>{
    const response=await fetch("/api/studio/draft",{headers:{"Content-Type":"application/x-map2lap-draft"}});
    return (response.status===204 ? {} : await response.json()) as Layout;
  });
  const canvas=page.getByTestId("studio-preview").locator("canvas");
  await expect(page.getByLabel("Blueprint name")).toHaveValue("Alpha Test");
  await expect.poll(async()=>!!(await plan()).heightMap?.tiles.length).toBe(true);
  expect((await plan()).land).toBeUndefined();
  expect((await plan()).resources?.scenery).toMatch(/^[a-f0-9]{64}$/);
  await expect(page.getByRole("tab",{name:"Layout",exact:true})).toHaveAttribute("aria-selected","true");
  await expect(page.getByRole("switch",{name:"Terrain",exact:true})).toHaveAttribute("aria-checked","false");
  const reads:string[]=[];
  await page.route("**/api/studio/track/alpha**",route=>{ reads.push(route.request().url());return route.abort(); });
  await page.reload();
  await page.getByTestId("nav-studio").click();
  await expect(page.getByLabel("Blueprint name")).toHaveValue("Alpha Test");
  await page.getByRole("tab",{name:"Design",exact:true}).click();
  await expect(canvas).toHaveAttribute("data-terrain","ready");
  await expect.poll(async()=>Number(await canvas.getAttribute("data-instances"))).toBeGreaterThan(0);
  await button(page,"Ridges").click();
  await expect.poll(async()=>(await plan()).terrain?.form).toBe("ridges");
  await button(page,"Undo").click();
  await expect.poll(async()=>(await plan()).terrain?.form).toBeUndefined();
  expect(reads).toEqual([]);
});
