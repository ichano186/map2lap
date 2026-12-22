import {afterAll, afterEach, expect, spyOn, test} from "bun:test";
import {prepareStudio} from "./offline";

const fetched=spyOn(globalThis,"fetch");
afterEach(()=>fetched.mockReset());
afterAll(()=>fetched.mockRestore());

test("a Git clone without the generated packs is told to build them",async ()=>{
  fetched.mockImplementation((async ()=>new Response("",{status:404})) as unknown as typeof fetch);
  await expect(prepareStudio()).rejects.toThrow("bun run build");
});

test("a server error is not reported as a missing build",async ()=>{
  fetched.mockImplementation((async ()=>new Response("",{status:500})) as unknown as typeof fetch);
  await expect(prepareStudio()).rejects.toThrow("Could not load Track Studio models.");
});
