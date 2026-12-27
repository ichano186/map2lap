import type {Page} from "@playwright/test";
import {button, centre, dragMouse, expect, test} from "./fixtures";
import {STORAGE_KEY} from "../src/studio/project";
import {profile} from "../src/studio/profile";
import {add,blank,trace,type Layout} from "../src/studio/layout";

// A sampled road and its counterpart made with Points have the same endpoints, 250 m apart.
const line=add({...blank(),name:"Drawn straight",width:7},[{x:128,y:0},{x:128,y:-250}]);
const saved=(page:Page):Promise<Layout>=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),STORAGE_KEY);
const points=(page:Page)=>page.getByTestId("studio-point");
const field=(page:Page,name:string)=>page.getByLabel(name,{exact:true});
const select=(page:Page,name:string)=>button(page,name).click();
const click=(page:Page,p:{x:number;y:number})=>page.mouse.click(p.x,p.y);

test.use({contextOptions:{reducedMotion:"reduce"},actionTimeout:6000});

async function set(page:Page,name:string,value:number) {
  const box=field(page,name);
  await box.fill(String(value));
  await box.press("Enter");
}

async function between(page:Page,i:number,t=.5,dots=points(page)) {
  const a=await centre(dots.nth(i)), b=await centre(dots.nth(i+1));
  return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
}

async function open(page:Page,sampled:boolean,rise=0) {
  await page.goto("/");
  const plan=structuredClone(line);
  if (sampled) plan.nodes[0].curve={kind:"band",rows:Array.from({length:126},(_,i)=>[128,-i*2,rise*i/125,i*2,7,0] as const)};
  await page.getByTestId("nav-studio").click();
  await select(page,"2D");
  // The first drawing survives clearing browser preferences. Camera-only gestures
  // leave it clean, so the second open may finish without a save prompt.
  if (sampled) plan.name="Sampled straight";
  const discard=button(page,"Don't save"), name=field(page,"Blueprint name");
  await page.getByTestId("studio-file").setInputFiles({name:"straight.m2l.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(plan))});
  await expect.poll(async()=>await discard.isVisible() || await name.inputValue()===plan.name).toBe(true);
  if (await discard.isVisible()) await discard.click();
  await expect(name).toHaveValue(plan.name);
  await expect(page.getByTestId("studio-plan")).toBeVisible();
  await expect(points(page)).toHaveCount(2);
  await select(page,"Fit view");
  expect((await saved(page)).nodes[0].curve.kind).toBe(sampled ? "band" : "auto");
}

/** Run exactly the same gestures from clean preferences and compare the results of both edits. */
async function compare(page:Page,edit:()=>Promise<unknown>) {
  async function run(sampled:boolean) {
    await open(page,sampled);
    return edit();
  }
  const drawn=await test.step("Self-built",()=>run(false));
  await page.evaluate(()=>localStorage.clear());
  const measured=await test.step("Sampled",()=>run(true));
  expect(measured).toEqual(drawn);
}

const press=(page:Page,key:string)=>page.keyboard.press(key);
const outlines=({nodes}:Layout)=>nodes.map(({x,y,gap})=>[+x.toFixed(5),+y.toFixed(5),!!gap]);

for (const mode of ["2D","3D"]) test("Shift-drag slides a boundary along the road and Position moves it in metres in "+mode,async({page})=>{
  await compare(page,async()=>{
    await click(page,await between(page,0,.4));
    await press(page,"t");
    const before=await saved(page);
    if (mode==="3D") await select(page,"3D");
    const dots=page.getByTestId(mode==="3D"?"studio-marks":"studio-plan").getByTestId("studio-point");
    const start=await centre(dots.nth(1)), next=await centre(dots.nth(2));
    await page.keyboard.down("Shift");
    await dragMouse(page,start,{x:start.x+.45*(next.x-start.x)+15,y:start.y+.45*(next.y-start.y)});
    await page.keyboard.up("Shift");
    const moved=await saved(page);
    expect(moved.nodes).toHaveLength(3);
    expect(moved.nodes[1].x).toBeCloseTo(128,5);
    expect(moved.nodes[1].y).toBeLessThan(before.nodes[1].y-10);
    await select(page,"Undo");
    expect(await saved(page)).toEqual(before);
    await select(page,"Redo");
    expect(await saved(page)).toEqual(moved);
    await dots.nth(1).click();
    const position=field(page,"Point position along road");
    await position.fill("137.5");
    await expect.poll(async()=>(await saved(page)).nodes[1].y,{timeout:1500}).toBeCloseTo(-137.5,4);
    await position.press("Enter");
    const typed=await saved(page);
    expect(trace(typed).length).toBeCloseTo(250,6);
    await select(page,"Undo");
    expect(await saved(page)).toEqual(moved);
    return outlines(typed);
  });
});

const sample=(plan:Layout)=>{
  const road=trace(plan), elevation=profile(plan,road);
  return [0,.25,.5,.75,1].map(t=>+elevation.at(t*road.length).height.toFixed(2));
};

test("height marks, grade lock, Flatten, reset and undo share the elevation controls",async({page})=>{
  await compare(page,async()=>{
    const chart=(await page.getByTestId("studio-elevation").boundingBox())!;
    await page.mouse.click(chart.x+chart.width/2,chart.y+32);
    await set(page,"Elevation height",50);
    const high=await saved(page);
    await select(page,"Lock the grade");
    await set(page,"Maximum grade",8);
    const before=await saved(page);
    expect(before.maxGrade).toBe(8);
    await expect(button(page,"Flatten")).toBeEnabled({timeout:1500});
    await select(page,"Flatten");
    await expect(page.getByTestId("studio-steep")).toHaveCount(0);
    const lowered=await saved(page);
    expect(sample(lowered)[2]).toBeLessThan(12);
    await select(page,"Undo");
    expect(await saved(page)).toEqual(before);
    await select(page,"Redo");
    expect(await saved(page)).toEqual(lowered);
    await select(page,"Show the steepest place");
    await select(page,"Reset elevation to 0 m");
    expect(sample(await saved(page))).toEqual([0,0,0,0,0]);
    await select(page,"Undo");
    expect(await saved(page)).toEqual(lowered);
    await select(page,"Lock the grade");
    await page.getByTestId("studio-height").nth(1).click();
    await select(page,"Remove height");
    expect((await saved(page)).levels.some(mark=>mark.t)).toBe(false);
    return [sample(high),sample(lowered)];
  });
});

test("a sampled climb starting at zero can still be reset without an authored height mark",async({page})=>{
  await open(page,true,10);
  const reset=button(page,"Reset elevation to 0 m");
  await expect(reset).toBeEnabled({timeout:1500});
  await reset.click();
  expect(sample(await saved(page))).toEqual([0,0,0,0,0]);
  await select(page,"Undo");
  expect(sample(await saved(page))).toEqual([0,2.5,5,7.5,10]);
});

const toggle=(page:Page,name:string)=>page.getByRole("switch",{name,exact:true});

async function visible(page:Page,name:string,on:boolean) {
  const box=toggle(page,name);
  if (await box.getAttribute("aria-checked")!==String(on)) await box.click();
  await expect(box).toHaveAttribute("aria-checked",String(on));
}

test("the plan follows the elevation panel size until a manual pan or zoom",async({page})=>{
  await compare(page,async()=>{
    const graph=button(page,"Values below the view"), start=points(page).first();
    const offset=async()=>{
      const a=await centre(start), b=await centre(page.getByTestId("studio-plan"));
      return {x:Math.round(a.x-b.x),y:Math.round(a.y-b.y)};
    };
    const fitted=await offset();
    for (const action of ["zoom","pan"]) {
      await graph.click();
      await expect.poll(async()=>(await offset()).y).toBeGreaterThan(fitted.y);
      const expanded=await offset();
      if (action==="zoom") await select(page,"Zoom in");
      else {
        const from=await between(page,0);
        await dragMouse(page,from,{x:from.x+40,y:from.y},"middle");
      }
      const moved=await offset();
      expect(moved).not.toEqual(expanded);
      await graph.click();
      await expect.poll(offset).toEqual(moved);
      await select(page,"Fit view");
      await expect.poll(offset).toEqual(fitted);
    }
    return fitted;
  });
});

// Look at the actual WebGL ball, independent of the SVG height readout and selection handles.
async function orangeBall(page:Page) {
  const png=await page.getByTestId("studio-preview").locator("canvas").screenshot({style:'[data-testid="studio-preview"] svg {visibility:hidden}'});
  return page.evaluate(async data=>{
    const bitmap=await createImageBitmap(await (await fetch("data:image/png;base64,"+data)).blob());
    const ctx=new OffscreenCanvas(bitmap.width,bitmap.height).getContext("2d")!;
    ctx.drawImage(bitmap,0,0);
    const pixels=ctx.getImageData(0,0,bitmap.width,bitmap.height).data;
    for (let i=0;i<pixels.length;i+=4) if (pixels[i]===255 && pixels[i+1]===176 && pixels[i+2]===62) return true;
    return false;
  },png.toString("base64"));
}

for (const sampled of [false,true]) test("the orange ball follows only the elevation graph on "+(sampled ? "a sampled road" : "a drawing"),async({page})=>{
  await open(page,sampled);
  await select(page,"3D");
  const graph=page.getByTestId("studio-elevation"), dots=page.getByTestId("studio-marks").getByTestId("studio-point");
  const ball=(shown:boolean)=>expect.poll(()=>orangeBall(page),{timeout:2500}).toBe(shown);
  await expect(dots).toHaveCount(2);
  await graph.hover();
  await ball(true);
  await graph.click();
  await button(page,"Fit view").hover();
  await expect(field(page,"Elevation height")).toBeEnabled();
  await ball(false);
  await press(page,"Escape");
  const road=await between(page,0,.5,dots);
  await page.mouse.move(road.x,road.y);
  await expect(page.getByTestId("studio-preview").getByTestId("studio-height-readout")).toContainText("%");
  await ball(false);
  await dots.last().click();
  await button(page,"Fit view").hover();
  await ball(false);
  // The graph still points at the road with the height labels off, even during a drag.
  await visible(page,"Elevation colours",false);
  await graph.hover();
  await ball(true);
  await page.mouse.down();
  await page.mouse.move(road.x,road.y);
  await ball(false);
  await page.mouse.up();
  await ball(false);
  // Switch tabs by keyboard so there is no mouse movement to clear the last position.
  await graph.hover();
  await ball(true);
  await page.getByTestId("nav-my-tracks").press("Enter");
  await expect(graph).toBeHidden();
  await page.getByTestId("nav-studio").press("Enter");
  await expect(graph).toBeVisible();
  await ball(false);
});

async function twoCorners(page:Page,overlap=false) {
  // The right angles close cleanly. The two hairpins double back across their own approaches.
  const dx=overlap ? -56 : 0,dy=overlap ? 12 : 60;
  const plan=add({...blank(),name:"Two street corners",width:8},[{x:0,y:0},{x:400+dx,y:dy}]);
  plan.nodes[0].curve={kind:"band",rows:Array.from({length:461},(_,s)=>{
    const t=Math.min(60,Math.max(0,s-120))/60;
    return [Math.min(120,s)+t*dx+Math.max(0,s-180),t*dy,s/50,s,8,0] as const;
  })};
  await page.goto("/");
  await page.getByTestId("nav-studio").click();
  await select(page,"2D");
  await page.getByTestId("studio-file").setInputFiles({name:"corners.m2l.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(plan))});
  await expect(field(page,"Blueprint name")).toHaveValue(plan.name);
  await select(page,"Fit view");
  await expect(button(page,/problem/)).toHaveCount(overlap ? 1 : 0);
}

test("problem patches are local, with a different visit for each bend in a section",async({page})=>{
  await twoCorners(page,true);
  const before=await saved(page), view=page.getByTestId("studio-plan"), patches=page.getByTestId("studio-road-warning");
  await expect(patches).toHaveCount(2);
  const colours=()=>patches.first().evaluate(p=>Number(getComputedStyle(p).fillOpacity));
  expect(await colours()).toBeGreaterThan(.6);
  await page.getByRole("switch",{name:"Elevation colours"}).click();
  expect(await colours()).toBeGreaterThan(.6);
  const start=await centre(points(page).first()), end=await centre(points(page).last());
  const scale=(end.x-start.x)/344;
  for (const patch of await patches.all()) {
    const box=(await patch.boundingBox())!;
    expect(Math.max(box.width,box.height)/scale).toBeLessThan(18);
  }
  await click(page,{x:start.x+50*scale,y:start.y});
  await expect(button(page,"Fix bend")).toHaveCount(0);
  const difference=async(i:number)=>{
    const a=await centre(view),b=await centre(patches.nth(i)),box=(await view.boundingBox())!;
    return Math.hypot(a.x-b.x,a.y-b.y)/Math.min(box.width,box.height);
  };
  // Zoom until neither turn is in view. Visiting a problem must also bring it back into the graph.
  for (let i=0;i<5;i++) await select(page,"Zoom into the graph");
  await select(page,"2 problems");
  const list=page.getByRole("tabpanel",{name:"Problems"}), rows=list.getByRole("button");
  await expect(rows).toHaveCount(2);
  expect(await rows.first().innerText()).not.toBe(await rows.last().innerText());
  await expect(rows.first()).toHaveAttribute("aria-current","true");
  await expect.poll(()=>difference(0)).toBeLessThan(.09);
  await expect(button(page,"Fix bend")).toBeEnabled();
  await press(page,"n");
  await expect.poll(()=>difference(1)).toBeLessThan(.09);
  await expect(rows.last()).toHaveAttribute("aria-current","true");
  await rows.first().click();
  await expect.poll(()=>difference(0)).toBeLessThan(.09);
  await select(page,"2 problems");
  await expect.poll(()=>difference(1)).toBeLessThan(.09);
  await page.getByRole("tab",{name:"Elevation",exact:true}).click();
  const marker=page.getByTestId("studio-elevation-cursor"), graph=page.getByTestId("studio-elevation");
  const cursorOffset=async()=>Math.abs((await centre(marker)).x-(await centre(graph)).x);
  await expect(marker).toBeInViewport({timeout:2000});
  await expect.poll(cursorOffset).toBeLessThan(20);
  await press(page,"n");
  await expect.poll(()=>difference(0)).toBeLessThan(.09);
  await expect.poll(cursorOffset).toBeLessThan(20);
  expect(await saved(page)).toEqual(before);
});

for (const action of ["Make corner","Fix bend"]) test(action+" isolates the second bend and leaves the first bend and straights intact",async({page})=>{
  await twoCorners(page);
  const before=await saved(page);
  const start=await centre(points(page).first()),end=await centre(points(page).last());
  await click(page,{x:start.x+(end.x-start.x)*120/400,y:end.y});
  await expect(page.getByText("The road folds")).toHaveCount(0);
  await select(page,action);
  await expect(button(page,/problem/)).toHaveCount(0);
  const after=await saved(page);
  expect(after.nodes.length).toBeGreaterThan(2);
  const rows=after.nodes.flatMap(p=>p.curve.kind==="band"?p.curve.rows:[]);
  for (const row of before.nodes[0].curve.kind==="band"?before.nodes[0].curve.rows:[]) {
    if (Math.abs(row[3]!-180)>20) expect(rows).toContainEqual(row);
  }
  if (action==="Make corner") {
    expect(after.nodes.some(p=>p.curve.kind==="corner")).toBe(true);
    await expect(field(page,"Inside radius")).toBeEnabled();
  }
  await select(page,"Undo");
  expect(await saved(page)).toEqual(before);
  await select(page,"Redo");
  expect(await saved(page)).toEqual(after);
});

test("Fix bend repairs a section that would fold over itself",async({page})=>{
  await compare(page,async()=>{
    await click(page,await between(page,0));
    await press(page,"4");
    await set(page,"Sweep angle",95);
    await set(page,"Section radius",2);
    const tight=await saved(page);
    await expect(button(page,"Fix bend")).toBeEnabled({timeout:2000});
    await select(page,"Fix bend");
    await expect(button(page,"Fix bend")).toHaveCount(0,{timeout:2000});
    const repaired=await saved(page);
    expect(repaired.nodes).not.toEqual(tight.nodes);
    await select(page,"Undo");
    expect(await saved(page)).toEqual(tight);
    return repaired.nodes;
  });
});

for (const mode of ["2D","3D"]) test("a problem and N centre the kink for repair in "+mode,async({page})=>{
  await compare(page,async()=>{
    await click(page,await between(page,0));
    await press(page,"2");
    await select(page,"Points");
    const end=await centre(points(page).last());
    await click(page,{x:end.x+185,y:end.y+12});
    await press(page,"v");
    await click(page,await between(page,0));
    await select(page,"Next");
    await press(page,"2");
    if (mode==="3D") await select(page,"3D");
    const area=page.getByTestId(mode==="3D"?"studio-marks":"studio-plan");
    const joint=area.locator('[data-node="1"]');
    const offset=async()=>{
      const a=await centre(area), b=await centre(joint);
      return Math.hypot(a.x-b.x,a.y-b.y);
    };
    await select(page,"Fit view");
    await expect.poll(offset).toBeGreaterThan(35);
    await select(page,"1 problem");
    await expect.poll(offset,{timeout:1500}).toBeLessThan(2);
    // A close view leaves the other end of the long straight out of the picture.
    await expect(area.locator('[data-node="0"]')).not.toBeInViewport();
    await press(page,"f");
    await expect.poll(offset).toBeGreaterThan(35);
    await press(page,"n");
    await expect.poll(offset,{timeout:1500}).toBeLessThan(2);
    await select(page,"Smooth");
    await expect(button(page,/problem/)).toHaveCount(0);
    return (await saved(page)).nodes;
  });
});
