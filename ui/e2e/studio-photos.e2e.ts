import type {Page} from "@playwright/test";
import {button,expect,test} from "./fixtures";
import {add,blank} from "../src/studio/layout";
import {encodeTile} from "../src/studio/measured/map";
import {groundImage,packPictures} from "../src/studio/ground/pictures";
import {DDS} from "../src/studio/pictures";

/** A DXT1 ground photo. Mark the first block of each mip so the test observes
 * the bytes actually reaching the GPU, independently of other Studio textures. */
function picture() {
  const header=new Uint32Array(32);
  header.set([0x20534444,124,0xa1007,1024,1024,524288,0,9]);
  header.set([32,4,0x31545844],19);
  header[27]=0x401008;
  const levels:BlobPart[]=[header];
  for (let n=1024;n>=4;n>>=1) {
    const bytes=new Uint8Array(n*n/2);
    bytes.set([57,114,213,33]);
    levels.push(bytes);
  }
  return new Blob(levels,{type:DDS});
}

async function groundPhoto(page:Page) {
  const pack=packPictures({tiles:[{material:1,uv:[1/512,1/512,0,0]}],sheets:{[groundImage(1)]:picture()},patches:{},details:[]});
  const upload=await page.request.post("/api/studio/resources",{headers:{"Content-Type":"application/x-map2lap-resource"},data:Buffer.from(await pack.arrayBuffer())});
  await expect(upload).toBeOK();
  return (await upload.json()).id;
}

test.use({contextOptions:{reducedMotion:"reduce"}});
test("the ground picture reaches a diagonal road without a coloured hairline",async({page})=>{
  const ground=await groundPhoto(page);
  const tile=encodeTile({x:0,z:0,step:2,across:64,down:64,values:new Float32Array(65*65),
    faces:new Uint8Array(64*64).fill(3),edges:new Float32Array(),triangles:new Uint32Array()});
  const plan=add({...blank(),name:"Stone",heightMap:{tiles:[tile]},resources:{ground},looks:{gate:"none",pit:"none"}},
    [{x:6,y:40},{x:122,y:88}]);
  await page.goto("/");
  await page.getByTestId("nav-studio").click();
  await page.getByTestId("studio-file").setInputFiles({name:"stone.m2l.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(plan))});
  await expect(page.getByLabel("Blueprint name")).toHaveValue(plan.name);
  await page.getByRole("tab",{name:"Design",exact:true}).click();
  const canvas=page.getByTestId("studio-preview").locator("canvas");
  await expect(canvas).toHaveAttribute("data-terrain","ready");
  const png=await canvas.screenshot({style:'[data-testid="studio-preview"] svg {visibility:hidden}'});
  const yellow=await page.evaluate(async data=>{
    const bitmap=await createImageBitmap(await (await fetch("data:image/png;base64,"+data)).blob());
    const ctx=new OffscreenCanvas(bitmap.width,bitmap.height).getContext("2d")!;
    ctx.drawImage(bitmap,0,0);
    const p=ctx.getImageData(bitmap.width/3,bitmap.height/3,bitmap.width/3,bitmap.height/3).data;
    let count=0;
    // Inside this crop there is only grey asphalt and the black photograph.
    for (let i=0;i<p.length;i+=4) if (Math.min(p[i],p[i+1])>p[i+2]+12) count++;
    return count;
  },png.toString("base64"));
  // Allow isolated samples at triangle joins. A hairline runs across the crop.
  expect(yellow).toBeLessThan(5);
});

test("the original visible DDS reaches WebGL after the overview and again after Remove",async({page})=>{
  await page.addInitScript(()=>{
    // A picture does not need terrain layers. Its worker must still send the
    // finished lighting and view bounds, including after a surface replacement.
    const seen=new WeakSet<Worker>();
    Worker.prototype.postMessage=new Proxy(Worker.prototype.postMessage,{apply(send,worker,args){
      if (!seen.has(worker)) {
        seen.add(worker);
        worker.addEventListener("message",({data}:MessageEvent)=>{
          if (data?.photos && data.normal?.length===data.positions.length && data.photoBounds?.[0])
            document.body.dataset.litTerrain="ready";
        });
      }
      return Reflect.apply(send,worker,args);
    }});
    const gl=WebGL2RenderingContext.prototype;
    for (const name of ["compressedTexImage2D","compressedTexSubImage2D"] as const) {
      Object.defineProperty(gl,name,{value:new Proxy(gl[name],{apply(target,ctx,args){
        const px=args.find(p=>p instanceof Uint8Array);
        if (args[1]===0 && px?.[0]===57 && px[1]===114 && px[2]===213 && px[3]===33) {
          const field=document.body.dataset;
          field.photos=(field.photos ?? "")+" "+Math.sqrt(px.length*2);
        }
        return Reflect.apply(target,ctx,args);
      }})});
    }
  });
  const ground=await groundPhoto(page);
  const tile=encodeTile({x:0,z:16,step:2,across:64,down:64,values:new Float32Array(65*65),
    faces:new Uint8Array(64*64).fill(3),edges:new Float32Array(),triangles:new Uint32Array()});
  const plan=add({...blank(),name:"Stone",heightMap:{tiles:[tile]},resources:{ground}},[{x:0,y:0},{x:120,y:0}]);
  await page.goto("/");
  await page.getByTestId("nav-studio").click();
  await page.getByTestId("studio-file").setInputFiles({name:"stone.m2l.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(plan))});
  await expect(page.getByLabel("Blueprint name")).toHaveValue(plan.name);
  await page.getByRole("tab",{name:"Fast Design",exact:true}).click();
  const canvas=page.getByTestId("studio-preview").locator("canvas");
  await expect(page.locator("body")).toHaveAttribute("data-photos",/128.*1024/);
  expect(await page.locator("body").getAttribute("data-lit-terrain")).toBe("ready");
  await button(page,"Choose design").click();
  await button(page,"Alpine").click();
  await expect(canvas).toHaveAttribute("data-design","alpine");
  await page.evaluate(()=>{ delete document.body.dataset.photos; delete document.body.dataset.litTerrain; });
  await button(page,"Remove design").click();
  await expect(page.locator("body")).toHaveAttribute("data-photos",/128.*1024/);
  expect(await page.locator("body").getAttribute("data-lit-terrain")).toBe("ready");
});
