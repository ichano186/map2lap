import {unzipSync} from "fflate";
import {button,expect,test} from "./fixtures";

test("the AC archive keeps the original location and notices when the Blueprint is edited",async({page,backend})=>{
  test.slow();
  await backend.post("/__test/rebuild",{name:"alpha",title:"Alpha Test",asphalt:true,trees:false});
  const map="Map data © Road contributors. Regional ground colours: CC BY 4.0.";
  const licenses=["© 車\nMore text.\n","Another model."];
  const card=Buffer.from(JSON.stringify({country:"日本",city:"日光市",description:"Generated. Route 250 m. "+map}));
  const path="ui/ui_track.json";
  await page.route("/api/studio/track/alpha",async route=>{
    const data=await (await route.fetch()).json();
    const files=data.files.filter((file:{path:string})=>file.path!==path);
    files.push({path,revision:"1",size:card.length,handed_on:true});
    await route.fulfill({json:{...data,files,licenses}});
  });
  await page.route(/\/api\/studio\/track\/alpha\/file\?path=ui%2Fui_track\.json/,route=>route.fulfill({body:card}));
  await page.goto("/");
  await page.getByTestId("nav-my-tracks").click();
  await page.getByTestId("my-tracks-studio").click();
  const title=page.getByLabel("Blueprint name");
  await expect(title).toHaveValue("Alpha Test");
  await expect(page.getByTestId("toast-studio-import")).not.toBeVisible();
  await title.fill("Coast");
  await title.blur();
  await button(page,"Export & install").click();
  const toggle=page.getByRole("switch",{name:"Install directly in Assetto Corsa"});
  if (await toggle.getAttribute("aria-checked")==="true") await toggle.click();
  const download=page.waitForEvent("download");
  await button(page,"Download ZIP").click();
  const data=Buffer.from(await Bun.file(await (await download).path()).arrayBuffer());
  const archive=unzipSync(data);
  const text=(path:string)=>new TextDecoder().decode(archive["content/tracks/m2l_studio_coast/"+path]);
  expect(JSON.parse(text(path))).toMatchObject({name:"Coast",city:"日光市",country:"日本",geotags:["42.90000","9.36000"],
    description:"Created in Map2Lap Track Studio. Requires Custom Shaders Patch. "+map});
  expect(JSON.parse(text("data/studio.m2l.json"))).toMatchObject({geo:[42.9,9.36],credits:{map,licenses}});
  expect(text("data/map2lap_route.txt").split("\n")[0]).toBe("anchor 42.90000000 9.36000000");
  expect(text("ui/credits.txt")).toBe(licenses.join("\n\n"));
  const result=await page.request.post("/api/studio/install",{data,headers:{"Content-Type":"application/zip"}});
  expect(await result.json()).toMatchObject({name:"m2l_studio_coast"});
  expect(result.ok()).toBe(true);
});
