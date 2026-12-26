import {afterEach,expect,spyOn,test} from "bun:test";
import {fetchGuest,forgetGuest} from "./modelStore";

const custom="3".repeat(64), builtIn="map2lap/blue_vehicle";
afterEach(()=>{ forgetGuest(custom); forgetGuest(builtIn); });

test("only the built-in parked cars use boxes, a custom vehicle retains its mesh",async()=>{
  const fetched=spyOn(globalThis,"fetch");
  fetched.mockImplementation((async (url:string)=>url.endsWith("/original") ? new Response("mesh") :
    Response.json({category:"vehicle",collision:"mesh",metres_per_unit:1,anchor:[0,0,0],
      ...url.endsWith(builtIn) && {native_car:true}})) as unknown as typeof fetch);
  try {
    const own=await fetchGuest({id:custom,name:"Custom bus"});
    expect(own.solid).toBe(true);
    expect(own.vehicle).toBeFalsy();
    const parked=await fetchGuest({id:builtIn,name:"Blue"});
    expect(parked.solid).toBe(true);
    expect(parked.vehicle).toBe(true);
  } finally { fetched.mockRestore(); }
});
