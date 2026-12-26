import {expect,test} from "./fixtures";
import {add,blank} from "../src/studio/layout";
import {encodeTile} from "../src/studio/measured/map";

test.use({contextOptions:{reducedMotion:"reduce"}});
test("a single large ground reaches the first complete draw in more than one upload frame",async({page})=>{
  await page.addInitScript(()=>{
    const gl=WebGL2RenderingContext.prototype,frames=new Set<number>();
    let tick=0;
    const frame=()=>{tick++;requestAnimationFrame(frame);};
    requestAnimationFrame(frame);
    for (const key of ["bufferData","bufferSubData","drawElements"] as const) {
      Object.defineProperty(gl,key,{value:new Proxy(gl[key],{apply(fn,ctx,args){
        if (ctx.canvas.closest?.('[data-testid="studio-preview"]')) {
          // A 640 by 640 metre survey has over two million indices. The road and
          // net are much smaller. Record actual data writes, not buffer allocation.
          if (key==="drawElements") {
            if (args[1]>2e6) document.body.dataset.uploadFrames ??= String(frames.size);
          } else {
            const data=args.find(ArrayBuffer.isView);
            if (data && data.byteLength>3e6) frames.add(tick);
          }
        }
        return Reflect.apply(fn,ctx,args);
      }})});
    }
  });
  const tile=encodeTile({x:-320,z:-320,step:1,across:640,down:640,values:new Float32Array(641**2),
    faces:new Uint8Array(640**2).fill(3),edges:new Float32Array(),triangles:new Uint32Array()});
  const plan=add({...blank(),name:"Foothills",heightMap:{tiles:[tile]}},[{x:-150,y:0},{x:150,y:0}]);
  await page.goto("/");
  await page.getByTestId("nav-studio").click();
  await page.getByTestId("studio-file").setInputFiles({name:"ground.m2l.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(plan))});
  await expect(page.getByLabel("Blueprint name")).toHaveValue(plan.name);
  await page.getByRole("tab",{name:"Design",exact:true}).click();
  const body=page.locator("body");
  await expect(body).toHaveAttribute("data-upload-frames",/\d+/,{timeout:20000});
  expect(Number(await body.getAttribute("data-upload-frames"))).toBeGreaterThan(1);
});
