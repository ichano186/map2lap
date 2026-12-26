import {expect, test} from "bun:test";
import {add, applyCurve, blank, dragCurve, movePoint, trace, type Layout} from "./layout";
import {PHI} from "./curves";
import {setLevel} from "./profile";
import {worldIds} from "../designCatalog";
import {DEFAULT_DESIGN,type FastDesign} from "./fastDesign";
import {DEFAULT_TERRAIN,DEFAULT_ALPINE,terrainFor} from "./landscape";
import {decode, edit, history, simplify, validate, type Timeline} from "./project";

const stroke = Array.from({length:301}, (_, x) => ({x, y: 25*Math.sin(x/35) + .4*Math.cos(x)}));

test("Design starts flat on any road and respects a saved relief choice",()=>{
  const drawing=add(blank(),[{x:0,y:0},{x:160,y:0}]);
  expect(terrainFor(drawing).form).toBe("flat");
  expect(terrainFor({...drawing,heightMap:{tiles:[]}})).toBe(terrainFor(drawing));
  for (const form of ["hills","ridges"] as const) {
    const saved=decode(JSON.stringify({...drawing,terrain:{...DEFAULT_TERRAIN,form}}));
    expect(terrainFor(saved).form).toBe(form);
  }
});

test("manual and generated terrain extend up to two kilometres and Space keeps its deck limits",async()=>{
  const {worldDefaults}=await import("./landscape");
  const plan=blank(), terrain={...DEFAULT_TERRAIN,width:2000,widthEdited:true as const};
  expect(decode(JSON.stringify({...plan,terrain})).terrain).toEqual(terrain);
  expect(()=>validate({...plan,terrain:{...terrain,width:2001}})).toThrow();
  for (const world of worldIds) {
    const design=(width:number)=>({...plan,fastDesign:{...DEFAULT_DESIGN,world,generated:{...worldDefaults(world),width}}});
    const limit=world==="space" ? 32 : 2000;
    expect(terrainFor(decode(JSON.stringify(design(limit)))).width).toBe(limit);
    expect(()=>validate(design(limit+1))).toThrow();
  }
});

test("an explicit terrain width is optional and its marker must be true",()=>{
  for (const widthEdited of [false,null,1,"true"]) {
    expect(()=>validate({...blank(),terrain:{...DEFAULT_TERRAIN,widthEdited}})).toThrow();
  }
});

test("all designs keep their terrain controls while switching worlds, restoring, and undoing",async ()=>{
  const {chooseWorld,setGeneration,worldDefaults}=await import("./landscape");
  const manual={...DEFAULT_TERRAIN,width:99,seed:34};
  const plan={...add(blank(),[stroke[0],stroke[100]]),terrain:manual};
  let design:FastDesign={...DEFAULT_DESIGN,world:"alpine",generated:{...DEFAULT_ALPINE,relief:451}};
  for (const [i,world] of worldIds.entries()) {
    design=chooseWorld(design,world);
    const active=terrainFor({...plan,fastDesign:design});
    expect(active.form).toBe(world);
    if (world==="alpine") expect(active.relief).toBe(451);
    else expect(active).toEqual(worldDefaults(world));
    const before={...plan,fastDesign:design};
    design={...design,generated:{...design.generated!,seed:i+56}};
    const saved=decode(JSON.stringify({...plan,fastDesign:design}));
    expect(saved.terrain).toEqual(manual);
    expect(terrainFor(saved).seed).toBe(i+56);
    expect(terrainFor(edit(edit(history(before),{commit:saved}),"undo").saved)).toEqual(active);
    const inactive=setGeneration(design,false);
    expect(terrainFor({...plan,fastDesign:inactive})).toBe(manual);
    expect(terrainFor({...plan,fastDesign:setGeneration(inactive,true)})).toEqual(design.generated!);
    for (const patch of [{width:1e6},{relief:-1},{scale:0},{seed:.5},{blend:0}]) {
      expect(()=>validate({...plan,fastDesign:{...design,generated:{...design.generated,...patch}}})).toThrow();
    }
  }
  for (const [i,world] of worldIds.entries()) {
    design=chooseWorld(design,world);
    expect(terrainFor({...plan,fastDesign:design}).seed).toBe(i+56);
  }
  for (const savedTerrains of [null,[],{wrong:DEFAULT_ALPINE},{city:DEFAULT_ALPINE},{ice:{form:"ice"}}]) {
    expect(()=>validate({...plan,fastDesign:{...design,savedTerrains}})).toThrow();
  }
});

test("generating Alpine keeps the complete original terrain and saved variations independent",()=>{
  const terrain={...DEFAULT_TERRAIN,form:"flat" as const,width:85,seed:19};
  const design={world:"alpine" as const,seed:123,density:80,roadside:false};
  const original={...add(blank(),[stroke[0],stroke[100]]),terrain,fastDesign:design};
  const generated={...DEFAULT_ALPINE,seed:42};
  const plan={...original,fastDesign:{...design,generated}};
  const saved=decode(JSON.stringify(plan));
  expect(saved.terrain).toEqual(terrain);
  expect(terrainFor(saved)).toEqual(generated);
  expect(terrainFor(original)).toBe(terrain);
  expect(terrainFor({...original,fastDesign:{...design,generated:{...generated,enabled:false}}})).toBe(terrain);
  expect(terrainFor({...plan,fastDesign:{...plan.fastDesign,world:"city"}})).toBe(terrain);
  expect(terrainFor({...plan,fastDesign:undefined})).toBe(terrain);
  expect(terrainFor({...plan,fastDesign:{...plan.fastDesign,seed:554}})).toBe(generated);
  expect(terrainFor(movePoint(saved,1,stroke[75]))).toEqual(generated);
  const timeline=edit(history(original),{commit:plan});
  expect(terrainFor(edit(timeline,"undo").saved)).toEqual(terrain);
  expect(terrainFor(edit(edit(timeline,"undo"),"redo").saved)).toEqual(generated);
  const mistakes=[{enabled:"yes"},{form:"other"},{width:1e6},{relief:-1},{scale:0},{seed:1.75},{blend:0}];
  for (const invalid of [false,null,{},...mistakes.map(bad=>({...generated,...bad}))]) {
    expect(()=>validate({...original,fastDesign:{...design,generated:invalid}})).toThrow();
  }
});

test("Fast Design is independent of the road profile and terrain and validated even on older layouts",()=>{
  const design={world:"alpine" as const,seed:123,density:80,roadside:true};
  const plan=setLevel(add(blank(),[stroke[0],stroke[100]]),0,.3,14);
  const chosen={...plan,fastDesign:design};
  expect(decode(JSON.stringify(chosen))).toEqual(chosen);
  const hills={...chosen,terrain:{...DEFAULT_TERRAIN,seed:32}};
  expect(movePoint(hills,1,stroke[200]).fastDesign).toBe(design);
  const switched={...hills,fastDesign:{...design,world:"ice" as const}};
  const undo=edit(edit(history(hills),{commit:switched}),"undo");
  expect(undo.saved).toEqual(hills);
  expect(edit(undo,"redo").saved).toEqual(switched);
  const filtered:Layout={...plan,fastDesign:{...design,hidden:["vegetation","buildings","pits"]}};
  expect(decode(JSON.stringify(filtered))).toEqual(filtered);
  for (const hidden of [null,false,"trees",{},["vegetation",5],["constructor"],["animals","animals"]])
    expect(()=>validate({...plan,fastDesign:{...design,hidden}})).toThrow();
  for (const bad of [false,null,{}, {...design,world:"forest"},{...design,world:"constructor"},
    {...design,density:-1},{...design,density:201},{...design,seed:1.5},{...design,seed:0},
    {...design,roadside:"true"}]) expect(()=>validate({...plan,fastDesign:bad})).toThrow();
});

test("terrain settings are optional in old layouts, validated on import and undoable with the track",()=>{
  const first = add(blank(),[stroke[0],stroke[100]]);
  expect(decode(JSON.stringify(first))).toEqual(first);
  const settings = {...DEFAULT_TERRAIN, width:88, form:"ridges" as const, seed:43};
  const next = {...first, terrain:settings};
  expect(decode(JSON.stringify(next)).terrain).toEqual(settings);
  for (const cover of ["snow","#a1b2c3","sand#a1b2c3"]) expect(decode(JSON.stringify({...next,terrain:{...settings,cover}})).terrain).toEqual({...settings,cover} as never);
  for (const cliff of [{rock:"red"},{rock:"ice",colour:"#a1b2c3"}]) expect(decode(JSON.stringify({...next,terrain:{...settings,cliff}})).terrain).toEqual({...settings,cliff} as never);
  const moved = movePoint(next,1,stroke[80]);
  expect(moved.terrain).toBe(settings);
  const h = edit(edit(history(first),{preview:{...first,terrain:DEFAULT_TERRAIN}}),{commit:next});
  expect(edit(h,"undo").saved).toEqual(first);
  expect(edit(edit(h,"undo"),"redo").saved).toEqual(next);
  for (const bad of [null, {}, false, {...settings,width:-1},{...settings,form:"city"},{...settings,relief:Infinity},
    {...settings,scale:0},{...settings,cover:"lava"},{...settings,cover:""},{...settings,cover:"lava#a1b2c3"},{...settings,cliff:null},{...settings,cliff:{rock:"cheese"}},{...settings,cliff:{rock:"red",colour:"snow"}},{...settings,cover:"#12"},{...settings,cover:"#1234567"},{...settings,cover:["snow"]},{...settings,cover:null},{...settings,blend:-1},{...settings,seed:1.5}]) {
    expect(()=>validate({...first,terrain:bad})).toThrow();
  }
});

test("a freehand stroke becomes a small set of regular editable points with the exact endpoints", () => {
  const anchors = simplify(stroke, 4);
  expect(anchors.length).toBeGreaterThan(4);
  expect(anchors.length).toBeLessThan(20);
  expect(anchors[0]).toEqual(stroke[0]);
  expect(anchors.at(-1)).toEqual(stroke.at(-1)!);
  expect(simplify(stroke, 10).length).toBeLessThan(anchors.length);
  const plan = add(blank(), anchors);
  expect(trace(plan).sections).toHaveLength(anchors.length - 1);
  expect(movePoint(plan, 1, {x:23,y:45}).nodes[1].y).toBe(45);
  expect(simplify([stroke[0], stroke[0]], 4)).toHaveLength(1);
});

test("a project round trips through a file and rejects malformed geometry before replacing the draft", () => {
  const plan = setLevel(applyCurve(add(blank(), simplify(stroke, 4)), 1, {kind:"spiral", sweep:145, ratio:PHI}), 1,.42,-3);
  const saved = dragCurve(plan, 3,.55,{x:4,y:33});
  expect(decode(JSON.stringify(saved))).toEqual(saved);
  expect(() => decode("not a file")).toThrow();
  for (const bad of [null, {}, {...plan, version:2}, {...plan, levels:[{node:100000, t:1, h:0}]},
    {...plan, nodes:[plan.nodes[0],plan.nodes[0]]}, {...plan, nodes:[{...plan.nodes[0], curve:{kind:"spiral",sweep:0,ratio:1}}]},
    {...plan, nodes:[{...plan.nodes[0], x:NaN}]}, {...plan, width:-1}, {...plan, name: null}]) {
    expect(() => validate(bad)).toThrow();
  }
});

test("a new name for every step adds none, and a gesture goes on under it", () => {
  const first = {...blank(),name:"Hill"}, wider = {...first,width:12}, each = (plan:Layout) => ({...plan,name:"Hill (2)"});
  let h = edit(edit(history(first),{commit:wider}),{each});
  expect([h.past.length,h.future.length,h.draft===h.saved,h.saved.name,h.saved.width]).toEqual([1,0,true,"Hill (2)",12]);
  h = edit(h,"undo");
  expect([h.saved.name,h.saved.width]).toEqual(["Hill (2)",first.width]);
  expect(edit(h,"redo").saved.name).toBe("Hill (2)");
  expect(edit(edit(history(first),{preview:wider}),{each}).draft).toMatchObject({name:"Hill (2)",width:12});
  expect(edit(edit(history(first),{preview:{...first,name:"Hil"}}),{each}).draft.name).toBe("Hil");
});

test("a drag is one undo step, cancelled previews and new edits leave no stale redo", () => {
  const start = add(blank(), [stroke[0],stroke[50]]), middle = movePoint(start, 1, stroke[80]), final = movePoint(start, 1, stroke[100]);
  let h: Timeline = history(start);
  h = edit(edit(h, {preview:middle}), {preview:final});
  expect(h.saved).toEqual(start);
  expect(edit(h, "cancel").draft).toEqual(start);
  h = edit(h, {commit:final});
  expect(h.saved).toEqual(final);
  h = edit(h,"undo");
  expect(h.saved).toEqual(start);
  expect(edit(h,"redo").saved).toEqual(final);
  expect(edit(edit(h, {commit:middle}), "redo").saved).toEqual(middle);
});

test("a repeated last pointer sample on a straight keeps the endpoint",()=>{
  const a = {x:0,y:0}, b={x:100,y:0};
  expect(simplify([a,b,b],2)).toEqual([a,b]);
  expect(simplify([a,a,b,b],2)).toEqual([a,b]);
});

test("a coincident pair cannot create a zero length road, returning to a non-adjacent point is fine",()=>{
  const a = {x:0,y:0}, b={x:100,y:0}, c={x:100,y:100};
  expect(()=>validate(add(blank(),[a,a,b]))).toThrow();
  expect(()=>validate(add({...blank(),closed:true},[a,b,c,a]))).toThrow();
  expect(()=>validate(add(blank(),[a,b,c,a]))).not.toThrow();
});

test("individual scenery densities persist with layouts and exclude infrastructure and invalid values",()=>{
  const base={...DEFAULT_DESIGN,world:"alpine" as const};
  const layerDensity={vegetation:150,rocks:0,props:200,buildings:35.5};
  const plan={...blank(),fastDesign:{...base,layerDensity}};
  expect(decode(JSON.stringify(plan))).toEqual(plan);
  const old={...plan,fastDesign:base};
  expect(decode(JSON.stringify(old))).toEqual(old);
  const timeline=edit(history(old),{commit:plan});
  expect(edit(timeline,"undo").saved).toEqual(old);
  expect(edit(edit(timeline,"undo"),"redo").saved).toEqual(plan);
  for (const densityBase of [null,0,"100",-1,210,Infinity]) {
    expect(()=>validate({...plan,fastDesign:{...base,densityBase}})).toThrow();
  }
  for (const bad of [false,null,0,"",[],{trees:90},{constructor:100},{gates:1},{vegetation:-1},{rocks:201},
    {animals:null},{aircraft:"100"},{buildings:NaN},{props:Infinity}]) {
    expect(()=>validate({...plan,fastDesign:{...base,layerDensity:bad}})).toThrow();
  }
});

test("the Studio archive checks its project in bytes before building the track", async () => {
  const {MAX_FILE,checkProjectSize,projectFile}=await import("./project");
  const plan={...blank(),name:"Río • 峠"};
  expect(decode(new TextDecoder().decode(projectFile(plan)))).toEqual(plan);
  expect(()=>checkProjectSize(MAX_FILE)).not.toThrow();
  expect(()=>checkProjectSize(MAX_FILE+1)).toThrow("256 MiB");
  expect(()=>checkProjectSize(Infinity)).toThrow("256 MiB");
  expect(()=>checkProjectSize(Number.NaN)).toThrow();
});
