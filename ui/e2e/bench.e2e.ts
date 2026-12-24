import {expect, test} from "./fixtures";

test("Test bench keeps a running measurement tied to the launch draft after reload",async ({page,backend})=>{
  await backend.post("/__test/garage-rims");
  const button=(name:string)=>page.getByRole("button",{name,exact:true});
  let finish=false;
  await page.route("**/api/garage/bench**",route=>{
    if (route.request().method()==="POST") {
      expect(route.request().postDataJSON().build.stance.F.height).toBe(40);
      return route.fulfill({json:{token:"fixture"}});
    }
    const trace=[0,100,0].map((speed,time)=>({time,speed,rpm:1200,spin:[],poweredSpeed:speed}));
    return route.fulfill({json:{model:"bmw_m3_e30",status:finish?"ready":"driving",speed:0,gear:0,spin:[],rpm:900,
      trace,zeroTo100:6.25,brake80:26.4,topSpeed:100,poweredSpeed:0,wheels:[]}});
  });
  await page.goto("/");
  await page.getByTestId("nav-garage").click();
  async function adjust(value:string) {
    await button("Customize").click();
    await button("Suspension").click();
    await page.getByRole("group",{name:"Front axle"}).getByRole("slider",{name:"Ride height"}).fill(value);
    await button("Test bench").click();
  }
  await adjust("40");
  await button("Start").click();
  // It can be cancelled once the run has its token, which the reload needs as well.
  await expect(button("Cancel run")).toBeEnabled();
  await page.reload();
  finish=true;
  await adjust("18");
  await expect(button("Start")).toBeEnabled();
  const inspector=page.getByRole("complementary",{name:"Garage inspector"});
  await expect(inspector).not.toContainText("6.25 s");
  await adjust("40");
  await expect(inspector).toContainText("6.25 s");
});

test("Test bench averages three passes, compares stock, shows shifts and preserves a complete result on failure",async ({page,backend})=>{
  await backend.post("/__test/garage-rims");
  const button=(name:string)=>page.getByRole("button",{name,exact:true});
  let pass=0, stock=false;
  await page.route("**/api/garage/bench**",route=>{
    const req=route.request();
    if (req.method()==="POST") {
      stock=!req.postDataJSON().build;
      if (!stock) pass++;
      return route.fulfill({json:{token:stock?"stock-run":"pass"+pass}});
    }
    if (pass===5) return route.fulfill({json:{status:"empty",phase:"failed",message:"Interrupted series."}});
    const trace=[0,100,0].map((speed,time)=>({time,speed,rpm:1200+speed*40,spin:[],poweredSpeed:speed}));
    return route.fulfill({json:{model:"bmw_m3_e30",status:"ready",speed:0,gear:0,spin:[],rpm:900,
      trace,zeroTo100:stock?8:[4,5,6,9][pass-1],brake80:26.4,topSpeed:100,poweredSpeed:0,wheels:[],
      driveSlip:[.12,.13,.2,.2],brakeSlip:[-.4,-.5,-.3,-.4],loadedClutchRpm:127,
      shifts:[{from:1,to:2,time:.7,seconds:.19}]}});
  });
  await page.goto("/");
  await page.getByTestId("nav-garage").click();
  for (const name of ["Customize","Wheels","Rims","Colour #CA1325","Test bench","Stock","Start"]) await button(name).click();
  const inspector=page.getByRole("complementary",{name:"Garage inspector"});
  await expect(inspector).toContainText("8.00 s");
  await button("Build").click();
  await page.getByLabel("Runs",{exact:true}).selectOption("3",{timeout:3000});
  await button("Start").click();
  await expect(inspector).toContainText("5.00 s");
  expect(pass).toBe(3);
  for (const text of ["±0.82 s","−3.00 s","−37.5%","+20.0%","−50.0%","127 rpm","190 ms"])
    await expect(inspector).toContainText(text);
  await expect(inspector.getByRole("img",{name:/Engine speed/})).toBeVisible();
  await button("Start").click();
  await expect(page.getByTestId("toast-garage-bench")).toContainText("Interrupted series.");
  expect(pass).toBe(5);
  await page.reload();
  await button("Test bench").click();
  await expect(inspector).toContainText("5.00 s");
  await expect(inspector).toContainText("±0.82 s");
  await page.getByLabel("Mode",{exact:true}).selectOption("manual");
  await expect(page.getByLabel("Runs",{exact:true})).toHaveCount(0);
});

test("Test bench resumes pass two and cancellation prevents a third start",async ({page,backend})=>{
  await backend.post("/__test/garage-rims");
  let passes=0, cancelled=false;
  await page.route("**/api/garage/bench**",route=>{
    const req=route.request();
    if (req.url().endsWith("/cancel")) {
      expect(req.postDataJSON()).toEqual({token:"pass2"});
      cancelled=true;
      return route.fulfill({json:{ok:true}});
    }
    if (req.method()==="POST") return route.fulfill({json:{token:"pass"+(++passes)}});
    const trace=[0,100,0].map((speed,time)=>({time,speed,rpm:1200,spin:[],poweredSpeed:speed}));
    return route.fulfill({json:{model:"bmw_m3_e30",status:cancelled?"empty":passes===1?"ready":"driving",
      phase:cancelled?"cancelled":"accelerating",speed:0,gear:0,spin:[],rpm:900,
      trace,zeroTo100:6.25,brake80:26.4,topSpeed:100,poweredSpeed:0,wheels:[]}});
  });
  const button=(name:string)=>page.getByRole("button",{name,exact:true});
  await page.goto("/");
  await page.getByTestId("nav-garage").click();
  await button("Test bench").click();
  await page.getByLabel("Runs",{exact:true}).selectOption("3");
  await button("Start").click();
  await expect(page.getByText("Run 2 of 3")).toBeVisible();
  await expect(button("Cancel run")).toBeEnabled();
  await page.reload();
  await button("Test bench").click();
  await expect(page.getByText("Run 2 of 3")).toBeVisible();
  await button("Cancel run").click();
  await expect(button("Start")).toBeEnabled();
  await expect(page.getByRole("complementary",{name:"Garage inspector"})).not.toContainText("6.25 s");
  expect(passes).toBe(2);
});
