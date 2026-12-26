import {button,expect,test} from "./fixtures";
import {add,blank} from "../src/studio/layout";
import {encodeTile} from "../src/studio/measured/map";
import {encodePaving} from "../src/studio/ground/pavingMask";

test.use({contextOptions:{reducedMotion:"reduce"}});

test("the side street outline reaches the ground shader without pictures, through Keep, Generate and Remove",async({page})=>{
  const errors:string[]=[];
  page.on("console",m=>{ if (/Shader Error|VALIDATE_STATUS|too many texture|GL_INVALID/i.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(()=>{
    const gl=WebGL2RenderingContext.prototype,locations=new WeakMap<WebGLUniformLocation,string>();
    gl.getUniformLocation=new Proxy(gl.getUniformLocation,{apply(target,ctx,args){
      const location=Reflect.apply(target,ctx,args);
      if (location) locations.set(location,args[1]);
      return location;
    }});
    gl.uniform4f=new Proxy(gl.uniform4f,{apply(target,ctx,args){
      if (locations.get(args[0])==="pavingSlot") document.body.dataset.street=args[4] ? "paved" : "off";
      return Reflect.apply(target,ctx,args);
    }});
    gl.texSubImage3D=new Proxy(gl.texSubImage3D,{apply(target,ctx,args){
      if (args[5]===515 && args[6]===515 && args[7]===2) document.body.dataset.outline="sent";
      return Reflect.apply(target,ctx,args);
    }});
  });
  const pixels=new Uint8Array(256**2);
  for (let i=0;i<120;i++) pixels.fill(255,i*256+36+i,i*256+45+i);
  const tile=encodeTile({x:0,z:16,step:2,across:64,down:64,values:new Float32Array(65*65),
    faces:new Uint8Array(64*64).fill(3),edges:new Float32Array(),triangles:new Uint32Array()});
  const plan=add({...blank(),name:"Village",heightMap:{tiles:[tile],paving:[encodePaving(0,0,256,pixels)!]}},[{x:0,y:0},{x:120,y:0}]);
  await page.goto("/");
  await page.getByTestId("nav-studio").click();
  await page.getByTestId("studio-file").setInputFiles({name:"village.m2l.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(plan))});
  await expect(page.getByLabel("Blueprint name")).toHaveValue(plan.name);
  await page.getByRole("tab",{name:"Fast Design",exact:true}).click();
  const canvas=page.getByTestId("studio-preview").locator("canvas"),body=page.locator("body");
  await expect(canvas).toHaveAttribute("data-terrain","ready");
  await expect(body).toHaveAttribute("data-outline","sent");
  await expect(body).toHaveAttribute("data-street","paved");
  await button(page,"Choose design").click();
  await button(page,"Alpine").click();
  await expect(canvas).toHaveAttribute("data-design","alpine");
  await expect(body).toHaveAttribute("data-street","paved");
  await button(page,"Generate terrain").click();
  await expect(body).toHaveAttribute("data-street","off");
  await button(page,"Remove design").click();
  await expect(body).toHaveAttribute("data-street","paved");
  expect(errors).toEqual([]);
});
