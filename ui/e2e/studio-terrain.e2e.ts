import {button,expect,test} from "./fixtures";
import {worldDefaults} from "../src/studio/landscape";
import {add,blank,type Layout} from "../src/studio/layout";
import {unzipSync} from "fflate";

for(const world of ["alien","desert","ice","jungle","lava","ocean"] as const) {
  test("generated "+world+" with a narrow and a gravel shoulder exports to both formats",async ({page})=>{
    test.slow();
    await page.goto("/");
    await page.getByTestId("nav-studio").click();
    await button(page,"2D").click();
    const plan:Layout=add({...blank(),width:12,name:"Kerbs",fastDesign:{world,seed:1,density:0,roadside:true,
      generated:{...worldDefaults(world),width:250}}},[{x:0,y:0},{x:500,y:0}]);
    plan.nodes[0].edges={left:{kerb:true,shoulder:.3},right:{kerb:true,shoulder:2,shoulderSurface:"gravel"}};
    await page.getByTestId("studio-file").setInputFiles({name:"kerbs.m2l.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(plan))});
    await expect(page.getByLabel("Layout name")).toHaveValue("Kerbs");
    await page.context().setOffline(true);
    await button(page,"Export").click();
    await button(page,/Blender/).click();
    const glb=page.waitForEvent("download");
    await button(page,"Download GLB").click();
    const bytes=await Bun.file(await (await glb).path()).arrayBuffer();
    const head=new DataView(bytes);
    expect(head.getUint32(0,true)).toBe(0x46546c67);
    expect(head.getUint32(8,true)).toBe(bytes.byteLength);
    const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,head.getUint32(12,true))));
    expect(doc.images.length).toBeGreaterThan(0);
    await button(page,"Export").click();
    await button(page,/Assetto Corsa/).click();
    await page.getByRole("switch",{name:"Install directly in Assetto Corsa"}).click();
    const zip=page.waitForEvent("download");
    await button(page,"Download ZIP").click();
    const data=Buffer.from(await Bun.file(await (await zip).path()).arrayBuffer());
    const files=unzipSync(data);
    const root="content/tracks/m2l_studio_kerbs/";
    expect(Buffer.from(files[root+"m2l_studio_kerbs.kn5"]).includes("1KERB_")).toBe(true);
    expect(JSON.parse(new TextDecoder().decode(files[root+"data/studio.m2l.json"]))).toEqual(plan);
    await page.context().setOffline(false);
    const result=await page.request.post("/api/studio/install",{data,headers:{"Content-Type":"application/zip"}});
    expect(await result.json()).toMatchObject({name:"m2l_studio_kerbs"});
    expect(result.ok()).toBe(true);
  });
}
