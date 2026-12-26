import {expect,test} from "./fixtures";
import {add,blank} from "../src/studio/layout";

test("the full pavement of a long Blueprint reaches the GPU from the offline worker",async({page})=>{
  await page.addInitScript(()=>{
    const finished=new WeakSet<Float32Array>();
    window.Worker=new Proxy(Worker,{construct(target,args) {
      const worker=Reflect.construct(target,args);
      worker.addEventListener("message",({data}:MessageEvent)=>{
        if (data?.position instanceof Float32Array && data?.stations?.length>8000) finished.add(data.position);
      });
      return worker;
    }});
    const gl=WebGL2RenderingContext.prototype;
    gl.bufferData=new Proxy(gl.bufferData,{apply(target,ctx,args){
      if (finished.has(args[1])) document.body.dataset.pavement="ready";
      return Reflect.apply(target,ctx,args);
    }});
  });
  const plan=add({...blank(),name:"Grand tour"},[{x:0,y:0},{x:1200,y:80},{x:2400,y:100}]);
  await page.goto("/");
  await page.getByTestId("nav-studio").click();
  await expect(page.getByTestId("studio-preview").locator("canvas")).toBeVisible();
  await page.context().setOffline(true);
  await page.getByTestId("studio-file").setInputFiles({name:"tour.m2l.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(plan))});
  await expect(page.getByLabel("Blueprint name")).toHaveValue("Grand tour");
  await expect(page.locator("body")).toHaveAttribute("data-pavement","ready");
});
