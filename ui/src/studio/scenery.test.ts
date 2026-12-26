import {expect, test} from "bun:test";
import {dimensions,pits,worlds} from "../designCatalog";
import {designKey, SONG_DESIGNS} from "../musicSettings";
import {DEFAULT_DESIGN, SCENERY_NAMES, type FastDesign} from "./fastDesign";
import {setEdge, type Edge, type Sides} from "./edges";
import {add, blank, patch, trace, type Layout} from "./layout";
import {DEFAULT_TERRAIN,worldDefaults, type TerrainSettings} from "./landscape";
import {setLevel, profile} from "./profile";
import {ribbon} from "./road";
import {terrainSites, shapeTerrain} from "./terrain";
import {prepareBrush} from "./sculpt/painter";
import {placedDesign, previewCapacity, scenery, terrainSampler} from "./scenery";
import {packScenery, previewLayers, visibleLayers, shadowField} from "./sceneryBatches";
import {designLayers} from "./designLayers";
import {SCENERY, worldModels, type ModelSizes} from "./sceneryCatalog";

const route=add(blank(),[{x:0,y:0},{x:120,y:0},{x:255,y:0}]);
const flat:TerrainSettings={...DEFAULT_TERRAIN,width:65,form:"flat"};
const alpine:FastDesign={...DEFAULT_DESIGN,world:"alpine"};

// Small regular stand-ins let these tests exercise geometry without packaging the GLBs.
const bank:ModelSizes={};
for (const name of SONG_DESIGNS) for (const key of worldModels(designKey(name))) {
  bank[key]={size:key.startsWith("streets:") ? [4,1,.4] : [5,8,4],bottom:-2,
    origin:/:pair\d*$/.test(key) ? [0,0,17] : key.startsWith("glacier:") ? [5.45,6.8,-7.45] : [0,0,0]};
}

function build(plan:Layout,settings:TerrainSettings,active:FastDesign=alpine) {
  const path=trace(plan);
  const road=ribbon(plan,path,profile(plan,path));
  const prepare=(design:FastDesign)=>{
    const sites=terrainSites(road,settings.width,design);
    return {sites,mesh:shapeTerrain(sites,settings)};
  };
  const initial=prepare(active);
  const generate=(design:FastDesign)=>{
    const {sites,mesh}=design===active ? initial : prepare(design);
    return scenery(sites,mesh,design,bank);
  };
  return {...initial,generate};
}

test("placing a start gate uses the drawing alone without scanning all ground triangles",()=>{
  const path=trace(route),road=ribbon(route,path,profile(route,path));
  const sites=terrainSites({...road,drawn:true,looks:{gate:"jet"}},flat.width);
  const design=placedDesign(sites)!,mesh=shapeTerrain(sites,flat);
  const expected=scenery(sites,mesh,design,bank);
  expect(expected.length).toBeGreaterThan(0);
  let reads=0;
  const triangles=new Proxy(mesh.triangles,{get:(a,k)=>{if (k!=="length") reads++;return Reflect.get(a,k);}});
  expect(scenery(sites,{...mesh,triangles},design,bank)).toEqual(expected);
  mesh.sculpted=prepareBrush(mesh.sculpted!,mesh.positions,mesh.triangles);
  expect(scenery(sites,{...mesh,triangles},design,bank)).toEqual(expected);
  expect(reads).toBe(0);
});

test("Fast Design leaves asphalt beside the route open for traffic, including lights and guard panels",()=>{
  const design:FastDesign={...alpine,world:"amalfi",roadside:true};
  const {sites,mesh}=build(route,flat,design);
  const grip=new Uint8Array(mesh.bedStart/3);
  const plots=()=>scenery(sites,{...mesh,grip},design,bank)
    .filter(p=>p.layer && ["lights","barriers","vegetation","buildings","props"].includes(p.layer));
  const grassy=plots();
  mesh.sculpted=prepareBrush(mesh.sculpted!,mesh.positions,mesh.triangles);
  expect(plots()).toEqual(grassy);
  expect(grassy.some(p=>p.layer==="lights")).toBe(true);
  expect(grassy.some(p=>p.guard)).toBe(true);
  expect(grassy.some(p=>p.layer==="vegetation")).toBe(true);
  grip.fill(1);
  // The actual surface still exists for terrain editing and the author's own placements.
  const first=grassy.find(p=>p.layer==="vegetation")!;
  expect(terrainSampler({...mesh,grip})(first.x,first.z)).not.toBeNull();
  expect(plots()).toHaveLength(0);
  grip.fill(2);
  expect(plots()).toEqual(grassy);
});

test("a narrow side lane between the posts and off the panel midpoint still cuts a gap in the guard",()=>{
  const design:FastDesign={...alpine,world:"amalfi",roadside:true};
  const {sites,mesh}=build(route,flat,design);
  const guard=scenery(sites,mesh,design,bank).find(p=>p.guard)!;
  const {a,b}=guard.guard!,x=.75*a.x+.25*b.x,z=.75*a.z+.25*b.z;
  const n=mesh.positions.length/3,grip=new Uint8Array(1+mesh.bedStart/3);
  grip[0]=1;
  const land={...mesh,grip,bedStart:mesh.bedStart+3,positions:Float32Array.from([...mesh.positions,x-.05,0,z-.2,x,0,z+.2,x+.05,0,z-.2]),
    triangles:Uint32Array.from([n,n+1,n+2,...mesh.triangles])};
  const spans=()=>scenery(sites,land,design,bank).some(p=>p.guard && p.x===guard.x && p.z===guard.z);
  expect(spans()).toBe(false);
  land.sculpted=prepareBrush(land.sculpted!,land.positions,land.triangles);
  expect(spans()).toBe(false);
  grip[0]=2;
  expect(spans()).toBe(true);
});

test("all song designs generate repeatable scenery with bounded costs, without touching the land",()=>{
  for (const label of SONG_DESIGNS) {
    const world=designKey(label);
    const chosen={...alpine,world};
    const {mesh,generate}=build(route,flat,chosen);
    const before=mesh.positions.slice();
    const items=generate(chosen);
    expect(items.length).toBeGreaterThan(10);
    expect(new Set(items.map(item=>item.key)).size).toBeGreaterThan(2);
    expect(items.every(i=>i.key in bank && Number.isFinite(i.x+i.h+i.z+i.scale+i.yaw))).toBe(true);
    // The preview has brush bounds. A fresh export can place the same objects without them.
    if (mesh.sculpted) mesh.sculpted=prepareBrush(mesh.sculpted,mesh.positions,mesh.triangles);
    expect(items).toEqual(generate(chosen));
    expect(items).not.toEqual(generate({...chosen,seed:42}));
    expect(generate({...chosen,density:0,roadside:false})).toHaveLength(0);
    expect(mesh.positions).toEqual(before);
  }
});

test("hiding vegetation or buildings keeps the same positions and excludes their foundations",()=>{
  const {generate}=build(route,flat);
  const all=generate(alpine);
  const plant=(k:string)=>k.startsWith("tree/") || /^alpine_(arnica|bells|daisies)$/.test(k);
  const house=(k:string)=>/^alpine_(church|chapel|farmhouse|barn|hut|inn|beehouse)$/.test(k);
  expect(all.some(p=>plant(p.key))).toBe(true);
  expect(all.some(p=>house(p.key))).toBe(true);
  expect(generate({...alpine,hidden:["vegetation"]})).toEqual(all.filter(p=>!plant(p.key)));
  expect(generate({...alpine,hidden:["buildings"]})).toEqual(all.filter(p=>!house(p.key)));
  expect(generate({...alpine,hidden:["buildings","vegetation"]})).toEqual(all.filter(p=>!house(p.key)&&!plant(p.key)));
  expect(generate({...alpine,hidden:["barriers"]})).toEqual(all.filter(p=>p.key!==SCENERY.alpine.rail));
  const city={...alpine,world:"city" as const};
  const lights=SCENERY.city.lamp;
  expect(generate(city).some(p=>p.key===lights)).toBe(true);
  expect(generate({...city,hidden:["lights"]})).toEqual(generate(city).filter(p=>p.key!==lights));
});

test("each design offers only relevant scenery groups and every placement can be hidden",()=>{
  const {generate}=build(route,flat);
  for (const label of SONG_DESIGNS) {
    const world=designKey(label),{scenery,roadside}=designLayers(world);
    expect(scenery.includes("vegetation")).toBe(!["space","lava","ice"].includes(world));
    expect(roadside.includes("lights")).toBe(!!SCENERY[world].lamp || world==="space");
    expect(generate({...alpine,world,hidden:[...scenery,...roadside]})).toHaveLength(0);
  }
  expect(designLayers("ocean").scenery).toContain("animals");
  expect(designLayers("morocco").scenery).not.toContain("rocks");
  expect(designLayers("lava").scenery).not.toContain("buildings");
});

test("preview layer switches reuse placements, hiding the same counts, shadows and foundations as export",()=>{
  const {generate,sites}=build(route,flat);
  const items=generate(alpine);
  const {layers,shadows,packet}=previewLayers(items,bank,sites.bounds);
  const original=packet.batches.map(b=>b.matrices.slice());
  for (const hidden of [["vegetation"],["buildings","animals"],["props","vegetation","barriers"],[]] as const) {
    const exported=generate({...alpine,hidden:[...hidden]});
    const shown=visibleLayers(layers,shadows.pixels,[...hidden]);
    const expected=packScenery(exported,bank);
    expect(shown.count).toBe(expected.count);
    expect(shown.trees).toBe(expected.trees);
    expect(shadows.pixels).toEqual(shadowField(exported,sites.bounds).pixels);
  }
  expect(packet.batches.map(b=>b.matrices)).toEqual(original);
  const house=items.find(i=>i.key.startsWith("alpine_farmhouse"))!;
  const raised=previewLayers([{...house,foundation:2}],bank,sites.bounds).packet.batches;
  expect(raised.map(b=>b.key)).toEqual(["alpine_farmhouse",""]);
  expect(raised.every(b=>b.layer==="buildings")).toBe(true);
});

test("roadside modules follow the two separately banked pavement edges and clear the open ends",()=>{
  const plan=setLevel(patch(route,1,{bank:12,width:16}),1,0,20);
  const {sites,generate}=build(plan,flat);
  const items=generate({...alpine,density:0});
  const rails=items.filter(i=>i.key===SCENERY.alpine.rail);
  expect(rails.length).toBeGreaterThan(15);
  expect(rails.some(({pose})=>pose && Math.atan2(Math.abs(pose[1]),Math.hypot(pose[0],pose[2]))>.08)).toBe(true);
  for (const item of rails) {
    const {d,h}=sites.nearest(item.x,item.z);
    expect(item.x).toBeGreaterThan(0);
    expect(item.x).toBeLessThan(255);
    expect(d).toBeGreaterThan(.45);
    expect(Math.abs(item.h-h)).toBeLessThan(.25);
  }
  expect(generate({...alpine,roadside:false}).some(item=>item.key===SCENERY.alpine.rail)).toBe(false);
});

test("trees stand on the rendered triangles and move vertically with the relief",()=>{
  const {sites,mesh,generate}=build(route,{...DEFAULT_TERRAIN,form:"hills"});
  const trees=generate(alpine).filter(p=>p.key.startsWith("tree/"));
  expect(trees.length).toBeGreaterThan(10);
  const ground=terrainSampler(mesh);
  const changed=terrainSampler(shapeTerrain(sites,{...DEFAULT_TERRAIN,form:"hills",relief:0}));
  expect(trees.some(p=>Math.abs(p.h-changed(p.x,p.z)!)>2)).toBe(true);
  for (const item of trees) {
    expect(item.h).toBeCloseTo(ground(item.x,item.z)!,4);
    if (item.x>=0 && item.x<=255) expect(Math.abs(item.z)).toBeGreaterThan(5);
  }
  expect(ground(125,0)).toBeNull();
  expect(ground(0,2000)).toBeNull();
});

test("crossing road beds and tight returns stay empty even when another edge is closer",()=>{
  const plan=add(blank(),[{x:-100,y:-100},{x:100,y:100},{x:100,y:-100},{x:-100,y:100}]);
  for (const p of plan.nodes) p.curve={kind:"line"};
  const {sites,mesh,generate}=build(plan,flat);
  const ground=terrainSampler(mesh);
  expect(ground(0,0)).toBeNull();
  const items=generate({...alpine,world:"favelas",roadside:false,density:200});
  expect(items.length).toBeGreaterThan(12);
  for (const {x,z,scale} of items) {
    expect(ground(x,z)).not.toBeNull();
    expect(sites.nearest(x,z).d).toBeGreaterThan(2.5*scale);
  }
});

test("a hilly City finds sites for tower blocks, with a plinth under each sloping base",()=>{
  const {sites,mesh}=build(route,{...DEFAULT_TERRAIN,form:"hills"},{...alpine,world:"city"});
  const towers={...bank};
  for (const key of worldModels("city")) {
    if (key.startsWith("towers")) towers[key]={...bank[key],size:[29,68,18],bottom:0};
  }
  const items=scenery(sites,mesh,{...alpine,world:"city"},towers).filter(p=>p.key.startsWith("towers"));
  expect(items.length).toBeGreaterThan(2);
  for (const item of items) {
    expect(item.foundation).toBeGreaterThan(0);
    expect(item.foundation!).toBeLessThan(9);
    expect(sites.nearest(item.x,item.z).d).toBeGreaterThan(17*item.scale);
  }
});

test("a long stage can keep over 70,000 trees alongside farms and roadside equipment",()=>{
  const {sites,mesh}=build(add(blank(),[{x:0,y:0},{x:40000,y:0}]),{...flat,width:500});
  const items=scenery(sites,mesh,alpine,bank);
  for (const layer of SCENERY.alpine.layers) {
    const placed=items.filter(p=>layer.keys.includes(p.key));
    expect(placed.length).toBeGreaterThan(0);
  }
  const trees=items.filter(p=>p.key.startsWith("tree/"));
  expect(trees.length).toBeGreaterThan(70000);
  expect(trees.some(p=>p.x<10000)).toBe(true);
  expect(trees.some(p=>p.x>30000)).toBe(true);
});

test("the shared 3D memory limit reserves the road and terrain before distributing space across layers",()=>{
  const {mesh,sites}=build(route,flat);
  const low=previewCapacity(1,sites,mesh),high=previewCapacity(8,sites,mesh);
  expect(high).toBeGreaterThan(low);
  expect(low).toBeGreaterThan(70000);
  const grass={texture:"grass",metres:4,normal:"grass_nm"};
  const rock={texture:"rock",metres:34,normal:"rock_nm"};
  const layered=previewCapacity(1,sites,mesh,{layers:[grass],cliff:rock});
  // Two pairs of 2K scans need room for at least their bitmaps and GPU copies.
  expect((low-layered)*1024).toBeGreaterThanOrEqual(4*2048**2*4*2);
  expect(previewCapacity(1,sites,mesh,{layers:[grass,rock],cliff:rock})).toBe(layered);
  expect(layered).toBeGreaterThan(70000);
  const sparse=scenery(sites,mesh,alpine,bank,120);
  expect(sparse.length).toBeLessThanOrEqual(120);
  expect(sparse.some(i=>i.key.startsWith("tree/"))).toBe(true);
  expect(sparse.some(i=>i.key===SCENERY.alpine.rail)).toBe(true);
});

test("every world uses its detailed song scenery including secondary landmarks, vegetation and props",()=>{
  const examples={
    alpine:"alpine_sheep alpine_arnica alpine_fence alpine_inn alpine_balloon alpine_glider alpine_buzzard tree/ash",
    amalfi:"halong_karst:needle amalfi:casa1 amalfi:church amalfi:vespa1 amalfi:stand2 amalfi:tower1",
    favelas:"favelas:casa0 favelas:loja7 favelas:laje3 favelas:morro6 beco:laundry beco:fruit beco:scooter",
    halong:"halong_karst:needle halong:pagoda halong:tube6 halong:stall4 halong_buffalolie rainforest:palm",
    morocco:"medina:azure medina:tower3 medina:pergola souk:produce souk:ceramics souk:fountain",
    norway:"norway:church norway:cottagea norway:boulders1 norway:rack tree/norway_spruceb tree/norway_birch",
    redwood:"tree/redwood_a tree/redwood_fern redwood:trunka redwood_life:diner redwood_elk:elkstand",
    grandprix:"tree/spruce tree/fir grandprix:wall grandprix:tyres grandprix:fence grandprix:b100 grandprix:grandstand",
    touge:"tree/fir tree/maple touge:tofu touge:shrine touge:torii touge:coupea touge:mirror touge:drinks",
    city:"tenements#4 shophouses#4 towers#3",
    space:"orbit/station orbit/monolith orbital:geode orbital:wheel orbit/rock3",
    alien:"mycelium:medusa mycelium:relic mycelium:tendrils runoff:alien_crystal_3",
    desert:"wasteland:still wasteland:ridgeback runoff:desert_wreck_2",
    ice:"polar:geyser polar:freighter runoff:ice_chunks_1",
    lava:"lava:basalt runoff:lava_tongue_1 runoff:lava_crack_3",
    jungle:"rainforest:hall jungle:banyan jungle:monstera runoff:jungle_banana_1",
    ocean:"ocean:octopus ocean:shoal oceanpass:pod runoff:ocean_rope_2",
  };
  for (const label of SONG_DESIGNS) {
    const world=designKey(label), keys=worldModels(world);
    expect(examples[world].split(" ").filter(key=>!keys.has(key))).toEqual([]);
    expect([...keys].some(key=>key.endsWith("lod"))).toBe(false);
  }
});

test("each Desert pump keeps three working parts on the same rotated and scaled foundation",()=>{
  const plan=add(blank(),[{x:0,y:0},{x:2400,y:0}]),path=trace(plan);
  const design={...alpine,world:"desert" as const,density:170,roadside:false};
  const sites=terrainSites(ribbon(plan,path,profile(plan,path)),160,design);
  const mock={...bank},mesh=shapeTerrain(sites,flat);
  const parts={beam:[.5075,3.685],crank:[-4.385,1.66],link:[-3.2,2.3]};
  for (const [part,[x,y]] of Object.entries(parts)) {
    const key="wasteland:"+part;
    mock[key]={...bank[key],origin:[x,y,0]};
  }
  const items=scenery(sites,mesh,design,mock);
  const pumps=items.filter(p=>p.key==="wasteland:pump");
  expect(pumps.length).toBeGreaterThan(1);
  for (const [role,[x,y]] of Object.entries(parts)) {
    const moving=items.filter(p=>p.key==="wasteland:"+role);
    expect(moving).toHaveLength(pumps.length);
    moving.forEach((p,i)=>{
      const base=pumps[i];
      expect(p.x).toBeCloseTo(base.x+x*base.scale*Math.cos(base.yaw));
      expect(p.z).toBeCloseTo(base.z-x*base.scale*Math.sin(base.yaw));
      expect(p.h).toBeCloseTo(base.h+y*base.scale);
      expect(p.layer).toBe("buildings");
      expect(p.foundation).toBeUndefined();
    });
  }
  const hidden=scenery(sites,mesh,{...design,hidden:["buildings"]},mock);
  expect(hidden).toEqual(items.filter(p=>p.layer!=="buildings"));
});

function fixtures(world:FastDesign["world"],density=0) {
  const plan=add(blank(),[{x:0,y:0},{x:2400,y:0}]),path=trace(plan);
  const surface=ribbon(plan,path,profile(plan,path));
  const generated={...worldDefaults(world),width:130};
  const design={...alpine,world,density,generated};
  const sites=terrainSites(surface,generated.width,design),mesh=shapeTerrain(sites,generated);
  return {sites,mesh,items:scenery(sites,mesh,design,bank)};
}

test("Touge keeps rail on flat ground and fits block walls and frames to long cut banks",()=>{
  const {sites,mesh}=fixtures("touge");
  const kit={...bank,"touge:rail":{size:[4,1.72,.2] as [number,number,number],bottom:-.6}};
  const design={...alpine,world:"touge" as const,density:0,generated:worldDefaults("touge")};
  const items=scenery(sites,mesh,design,kit);
  const cuts=items.filter(p=>/^touge:(frame|wall)/.test(p.key));
  expect(cuts.length).toBeGreaterThan(0);
  expect(cuts.every(p=>p.layer==="barriers" && p.guard && p.pose!.every(Number.isFinite))).toBe(true);
  expect(items.some(p=>p.key.startsWith("touge:rail"))).toBe(true);
  const flat=shapeTerrain(sites,{...design.generated,relief:0});
  expect(scenery(sites,flat,design,kit).some(p=>/^touge:(frame|wall)/.test(p.key))).toBe(false);
  expect(scenery(sites,mesh,{...design,hidden:["barriers"]},kit)).toEqual(items.filter(p=>p.layer!=="barriers"));
});

test("City mounts upright sodium lights behind both concrete parapets and clears portals and the pit stand",()=>{
  const {sites,mesh,items}=fixtures("city");
  const {spans,pit}=sites.course!,lamps=items.filter(p=>p.key==="sodium");
  expect(mesh.verges.filter(m=>m.collision && m.name.startsWith("concrete_"))).toHaveLength(2);
  expect(items.some(p=>p.key==="rail_panel" && p.layer==="barriers")).toBe(false);
  expect(lamps.length).toBeGreaterThan(18);
  expect(lamps.every(p=>!spans.some(({from,to})=>p.x>=from-12 && p.x<=to+12))).toBe(true);
  expect(lamps.every(p=>p.x<=pit!.start || p.x>=pit!.end || p.z<0)).toBe(true);
  // The stub uses the pole's authored origin. In the actual kit the arm
  // shifts its bounding box towards the centre of the road.
  for (const p of lamps) expect(Math.abs(p.z)).toBeCloseTo(5+1.8+.54);
  const pairs=lamps.slice(1).map((b,i)=>({a:lamps[i],b})).filter(({a,b})=>b.x-a.x>0 && b.x-a.x<=36.01);
  expect(pairs.filter(({a,b})=>a.z*b.z<0).length).toBeGreaterThan(12);
});

test("the grandstand has a clear footprint with a continuous guard in front of the seats",()=>{
  const design={...alpine,generated:worldDefaults("alpine"),density:0};
  const plan=add(blank(),[{x:0,y:0},{x:800,y:0}]),path=trace(plan);
  const sites=terrainSites(ribbon(plan,path,profile(plan,path)),design.generated.width,design);
  const models:ModelSizes={...bank,alpine_grandstand:{size:[75.08,14.35,11.315],bottom:-3}};
  const items=scenery(sites,shapeTerrain(sites,design.generated),design,models);
  const seats=items.find(p=>p.key==="alpine_grandstand")!;
  const front=items.filter(p=>p.guard && p.z<0 && Math.abs(seats.x-p.x)<37.54);
  expect(front.length).toBeGreaterThan(15);
  for (const p of front) expect(p.z).toBeGreaterThan(seats.z+11.315/2+.5);
});

test("no tree, house or stall grows into a grandstand or hides it from the road",()=>{
  for (const world of ["touge","redwood","morocco","norway"] as const) {
    const design={...alpine,world,density:100},key=worlds[world].stand;
    const plan=add(blank(),[{x:0,y:0},{x:800,y:0}]),path=trace(plan);
    const sites=terrainSites(ribbon(plan,path,profile(plan,path)),65,design);
    const items=scenery(sites,shapeTerrain(sites,flat),design,{...bank,[key!]:{size:[72,16,12],bottom:-3}});
    const seats=items.find(p=>p.key===key)!;
    expect(seats,world).toBeDefined();
    // From the edge of the road, 5 m in front of the seats, to a crown's width behind them.
    const inside=items.filter(p=>p!==seats && Object.hasOwn(SCENERY_NAMES,p.layer ?? "")
      && Math.abs(p.x-seats.x)<36+2 && Math.abs(p.z-seats.z)<6+4);
    expect(inside.map(p=>p.key),world).toEqual([]);
    expect(items.filter(p=>p.key!==key && Math.abs(p.x-seats.x)>60).length,world).toBeGreaterThan(20);
  }
});

test("a long planet route changes barrier styles together, away from the access roads",()=>{
  const {mesh,sites}=fixtures("alien");
  const design={...alpine,world:"alien" as const,generated:worldDefaults("alien"),density:0};
  const items=scenery(sites,mesh,design,{...bank,rail_panel:{size:[4,.875,.31],bottom:-.02}});
  const panels=items.filter(p=>p.key.startsWith("barriers:alien_") && !p.key.endsWith("_cap"));
  const kind=(key:string)=>key.split("_")[1];
  for (const side of [-1,1]) {
    const row=panels.filter(p=>p.z*side>0);
    expect(new Set(row.map(p=>kind(p.key))).size).toBe(2);
    expect(items.some(p=>p.key.endsWith("_cap") && p.z*side>0)).toBe(true);
  }
  const same=new Map(panels.filter(p=>p.z<0).map(p=>[p.x,kind(p.key)]));
  const pairs=panels.filter(p=>p.z>0 && same.has(p.x));
  expect(pairs.length).toBeGreaterThan(20);
  expect(pairs.every(p=>kind(p.key)===same.get(p.x))).toBe(true);
  const {start,end}=sites.course!.pit!;
  expect(panels.some(p=>p.z>0 && p.x>=start && p.x<=end)).toBe(false);
  expect(items.some(p=>p.key==="rail_panel" && p.layer==="barriers" && p.x>start && p.x<end)).toBe(true);
});

test("access rails follow the outside of both banked tapers, rising from the ground and never crossing a pit mouth",()=>{
  const {sites,items}=fixtures("alpine");
  const pit=sites.course!.pit!;
  const access=items.filter(p=>p.key==="streets:alpine" && p.z>0 && p.x>pit.start && p.x<pit.end);
  expect(access.length).toBeGreaterThan(24);
  expect(access.every(p=>sites.nearest(p.x,p.z).d>1.1 && sites.nearest(p.x,p.z).d<1.6)).toBe(true);
  expect(access.filter(p=>p.x<pit.centre).length).toBe(access.filter(p=>p.x>pit.centre).length);
  expect(Math.min(...access.map(p=>p.pose![5]))).toBeLessThan(.08);
  expect(Math.max(...access.map(p=>p.pose![5]))).toBeGreaterThan(.97);
  expect(access.every(p=>p.layer==="barriers")).toBe(true);
});

test("a Rio clearing keeps its lines of sight with no shop or light pole, even at full density",()=>{
  const {sites,items}=fixtures("favelas",100);
  const [grove]=sites.forest;
  expect(grove.end-grove.start).toBeGreaterThanOrEqual(135);
  const inGrove=items.filter(p=>p.x>grove.start+8 && p.x<grove.end-8 && Math.abs(p.z)<20);
  expect(inGrove.some(p=>p.key==="streets:rio_post" || p.layer==="buildings")).toBe(false);
  expect(inGrove.some(p=>p.layer==="vegetation")).toBe(true);
});

test("Grand Prix boards count down outside a hard right bend and respect the signs switch",()=>{
  const arc=Array.from({length:5},(_,i)=>({x:700+42*Math.sin(i*Math.PI/8),y:42*(1-Math.cos(i*Math.PI/8))}));
  const route=add(blank(),[{x:0,y:0},{x:650,y:0},...arc,{x:742,y:92},{x:742,y:370}]);
  const path=trace(route),surface=ribbon(route,path,profile(route,path));
  const generated={...worldDefaults("grandprix"),relief:0},design={...alpine,world:"grandprix" as const,generated,density:0};
  const sites=terrainSites(surface,120,design),mesh=shapeTerrain(sites,generated);
  const items=scenery(sites,mesh,design,bank);
  const boards=items.filter(p=>p.key.startsWith("grandprix:b"));
  expect(boards.map(b=>b.key)).toEqual([200,150,100,50].map(n=>"grandprix:b"+n));
  for (const [i,b] of boards.entries()) {
    expect(b.z).toBeLessThan(0);
    expect(b.pose![8]).toBeGreaterThan(.9);
    expect(b.guard).toBeUndefined();
    if (i) expect(b.x-boards[i-1].x).toBeCloseTo(50);
  }
  expect(scenery(sites,mesh,{...design,hidden:["gates"]},bank).some(p=>p.key.startsWith("grandprix:b"))).toBe(false);
  expect(items.some(p=>p.key==="grandprix:wall" && p.layer==="barriers" && p.z<0)).toBe(true);
  const kept={...design,generated:undefined},plain=terrainSites(surface,120,kept);
  const bare=scenery(plain,shapeTerrain(plain,flat),kept,bank).filter(p=>p.key.startsWith("grandprix:b"));
  expect(bare.map(p=>p.key)).toEqual(boards.map(p=>p.key));
  expect(bare.every(p=>p.z<0 && plain.road(p.x,p.z).d>2)).toBe(true);
});

test("Grand Prix tyre stacks stay behind deep gravel and a close, fast straight has catch fencing",()=>{
  const straight=add(blank(),[0,400,700,1100].map(x=>({x,y:0})));
  const route=setEdge(setEdge(straight,1,"right",{width:20,surface:"gravel"}),2,"left",{width:5});
  const path=trace(route),surface=ribbon(route,path,profile(route,path));
  const generated={...worldDefaults("grandprix"),relief:0},design={...alpine,world:"grandprix" as const,generated,density:0};
  const sites=terrainSites(surface,120,design),mesh=shapeTerrain(sites,generated);
  const items=scenery(sites,mesh,design,bank);
  const tyres=items.filter(p=>p.key==="grandprix:tyres");
  expect(tyres.length).toBeGreaterThan(10);
  expect(tyres.every(p=>p.layer==="barriers" && p.guard && p.x>=400 && p.x<=700 && p.z>0)).toBe(true);
  expect(items.some(p=>p.key==="grandprix:fence")).toBe(true);
});

test("Grand Prix paving joints use a single repeat between plain asphalt runs",()=>{
  const plan=add(blank(),[{x:0,y:0},{x:1200,y:0}]),path=trace(plan);
  const design={...alpine,world:"grandprix" as const,generated:worldDefaults("grandprix")};
  const {streets}=terrainSites(ribbon(plan,path,profile(plan,path)),120,design);
  expect(streets!.length).toBeGreaterThan(4);
  for (let i=1;i<streets!.length-1;i+=2) {
    expect(streets![i].finish).toBe(1);
    expect(streets![i+1].at-streets![i].at).toBe(16);
    expect(streets![i+1].finish).toBe(0);
  }
});

test("fitted song fixtures follow the road instead of scattering through the two pit mouths",()=>{
  const plan=add(blank(),[{x:0,y:0},{x:2400,y:0}]),path=trace(plan);
  const surface=ribbon(plan,path,profile(plan,path));
  const signatures={
    alpine:["alpine_pitlane:pair","alpine_gate:tower","alpine_grandstand","alpine_pitstand"],
    amalfi:["amalfi:garage1","amalfi:timing","amalfi:lamp","amalfi_grandstand"],
    favelas:["beco:garage","beco:gantry","beco:pier","beco_grandstand"],
    halong:["halong:garage1","halong:timing","halong:lamp","halong_grandstand"],
    norway:["norway_pitlane:pair","norway_pitwall","norway_pitstand","norway_gate:startleg","norway_gate:startbeam","norway_gate:finishsign","norway_grandstand"],
    morocco:["medina:garage","medina:racegate","streets:sconce","medina_grandstand"],
    redwood:["redwood_pitlane:pair","redwood_pitwall","redwood_pitstand","redwood_gate:startleg","redwood_gate:finishbeam","redwood_grandstand"],
    grandprix:["grandprix_pitlane:pair","grandprix_pitwall:Wall0","grandprix_pitstand:Stand0","grandprix:grandstand",
      "grandprix_gate:startleg","grandprix_gate:startbeam","grandprix_gate:startsign","grandprix_gate:finishsign"],
    touge:["touge:garage","touge:gatepost","touge:gatespan","touge_grandstand"],
    ice:["glacier:mount","glacier:rotor","jet:rotor"],
    alien:["jet:case","jet:rotor"],
    lava:["jet:case","jet:rotor"],
    ocean:["oceanpass:reefarch"],
    jungle:["canopy:bridge"],
    desert:["wasteland:gate","wasteland:flare","wasteland:glass","vault_desert:rotor"],
    space:["orbital:wheel","orbital:cradle","orbital:carrier","orbital:mirror","orbital:debris","lamp_wing"],
    city:["overhead#0","sodium","tunnel_lit:glass","fan:case"],
  };
  for (const label of SONG_DESIGNS) {
    const world=designKey(label),design={...alpine,world,density:0};
    const sites=terrainSites(surface,120,design);
    const items=scenery(sites,shapeTerrain(sites,flat),design,bank);
    const keys=new Set(items.map(item=>item.key));
    expect(signatures[world].filter(k=>!keys.has(k))).toEqual([]);
    const {pit}=sites.course!;
    if (world==="space") {
      expect(keys.has("tunnel")).toBe(false);
      const carrier=items.find(i=>i.key==="orbital:carrier")!;
      const cradle=items.filter(i=>i.key==="orbital:cradle");
      expect(carrier.h).toBeCloseTo(16);
      expect(cradle.slice(0,3).map(p=>Math.round(p.x-carrier.x))).toEqual([-18,0,18]);
    }
    if (!["alpine","amalfi","favelas","grandprix","halong","morocco","norway","redwood","touge"].includes(world)) {
      expect(items.filter(i=>i.key==="jet:rotor")).toHaveLength(4);
    }
    if (world==="ice") {
      const jets=items.filter(p=>p.key==="glacier:rotor");
      expect(jets[0].x).toBeCloseTo(jets[1].x);
      expect(jets[0].z).toBeCloseTo(-jets[1].z);
      expect(Math.abs(jets[0].z)).toBeCloseTo(4+plan.width/8);
    }
    if (world==="grandprix") {
      expect([...keys].every(k=>k.startsWith("grandprix"))).toBe(true);
      for (const i of [1,2]) {
        expect(keys.has("grandprix_pitlane:pair"+i)).toBe(true);
        expect(keys.has("grandprix_pitstand:Stand"+i)).toBe(true);
      }
      expect(items.filter(p=>p.key==="grandprix_gate:startleg")).toHaveLength(2);
      expect(items.filter(p=>p.key==="grandprix_gate:finishleg")).toHaveLength(2);
    }
    const rails=items.filter(p=>p.guard);
    expect(rails.length,world).toBeGreaterThan(0);
    // A fitted access rail may follow either taper. The whole working apron
    // stays open, and both posts and the panel centre stay outside the mouth.
    const approach=items.filter(p=>p.guard && p.z>0 && p.x>=pit!.start && p.x<=pit!.end);
    for (const p of approach) {
      expect(Math.min(p.x-pit!.start,pit!.end-p.x)).toBeLessThan(dimensions.pitTaper);
      const {a,b}=p.guard!;
      const mid={x:(a.x+b.x)/2,z:(a.z+b.z)/2};
      for (const q of [a,mid,b]) expect(sites.road(q.x,q.z).d,world).toBeGreaterThan(a.half+.39);
    }
    if (world!=="space") for (const {from,to} of sites.course!.spans) {
      expect(rails.filter(p=>p.x>from && p.x<to)).toEqual([]);
    }
    const bays=items.filter(i=>/:(pair\d*|garage1?)$/.test(i.key));
    expect(bays.length).toBe(Math.ceil(pit!.slots/pits[worlds[world].pit].slots));
    expect(bays.every(p=>p.x>pit!.start && p.x<pit!.end && p.z>14)).toBe(true);
    const {batches}=packScenery(items,bank);
    for (const {matrices:m} of batches) {
      expect(m.every(Number.isFinite)).toBe(true);
      for (let i=0;i<m.length;i+=16) {
        const det=m[i]*(m[i+5]*m[i+10]-m[i+9]*m[i+6])-m[i+4]*(m[i+1]*m[i+10]-m[i+9]*m[i+2])
          +m[i+8]*(m[i+1]*m[i+6]-m[i+5]*m[i+2]);
        expect(det).toBeGreaterThan(0);
      }
    }
  }
});

test("an entered barrier decides about the guard rails of its section, and entered strips stay free of objects",()=>{
  const line=add(blank(),[0,200,400,600].map(x=>({x,y:0})));
  const place=(edge:Edge,extra:Partial<FastDesign>={},side:Sides="left")=>{
    const plan=setEdge(line,1,side,edge),path=trace(plan),road=ribbon(plan,path,profile(plan,path));
    const design={...alpine,generated:worldDefaults("alpine"),...extra},land=design.generated ?? flat;
    const sites=terrainSites(road,land.width,design);
    return {sites,items:scenery(sites,shapeTerrain(sites,land),design,bank)};
  };
  const within=(p:{x:number;z:number},side=-1)=>p.x>215 && p.x<385 && p.z*side>0;
  const rails=(edge:Edge,extra?:Partial<FastDesign>)=>place(edge,extra).items.filter(p=>p.guard && within(p));
  expect(rails({}).length).toBeGreaterThan(10);
  expect(rails({barrier:false})).toHaveLength(0);
  expect(place({barrier:false}).items.filter(p=>p.guard && within(p,1)).length).toBeGreaterThan(10);
  expect(rails({},{hidden:["barriers"]})).toHaveLength(0);
  expect(rails({barrier:true},{hidden:["barriers"]}).length).toBeGreaterThan(10);
  // Without a strip the rail keeps just clear of the asphalt.
  const near=rails({barrier:true,width:0});
  expect(near.length).toBeGreaterThan(10);
  expect(near.every(p=>p.z<-5.5 && p.z>-6.5)).toBe(true);
  // On terrain that was not generated the rails move out behind the strip as well.
  const plain=place({surface:"gravel",width:10},{generated:undefined}).items.filter(p=>within(p) && p.x>240 && p.x<360);
  expect(plain.length).toBeGreaterThan(0);
  expect(plain.every(p=>p.z<=-15)).toBe(true);
  expect(place({barrier:false},{generated:undefined,density:0}).items.filter(p=>within(p) && p.z>-7)).toHaveLength(0);
  for (const {sites,items} of [place({surface:"grass",width:40},{density:300},"both")]) {
    const rim=5+Math.min(...sites.verges!.rows.filter(r=>r.s>300 && r.s<320).map(r=>r.rim));
    expect(items.filter(p=>!p.guard && p.x>300 && p.x<320 && Math.abs(p.z)<rim-1)).toHaveLength(0);
  }
});

test("a low crown is hidden after Fast Design places every tree, with stable site numbers for undo and export",()=>{
  const {sites,mesh}=build(route,flat);
  const original=scenery(sites,mesh,alpine,bank);
  const i=original.findIndex(p=>p.layer==="vegetation" && p.x>10 && p.x<240);
  expect(i).toBeGreaterThan(-1);
  const {key,z,h,yaw,scale}=original[i];
  // One branch tip just above the middle of the road, rotated with this tree.
  const branch=(height:number)=>{
    const x=Math.sin(yaw)*z/scale,y=(height-h)/scale,w=-Math.cos(yaw)*z/scale;
    const ready=[{position:Float32Array.of(x,y,w,x+.2,y,w,x,y+.2,w),uv:new Float32Array(6),
      normal:new Float32Array(9),indices:Uint32Array.of(0,1,2),material:{name:"Branch"}}];
    return {...bank,[key]:{...bank[key],size:[120,20,120] as [number,number,number],ready}};
  };
  const low=scenery(sites,mesh,alpine,branch(1));
  expect(low[i]?.hidden).toBe(true);
  expect(low.map(p=>({...p,hidden:undefined}))).toEqual(original.map(p=>({...p,hidden:undefined})));
  expect(scenery(sites,mesh,alpine,branch(8))[i]).toEqual(original[i]);
  expect(scenery(sites,mesh,alpine,bank)).toEqual(original);
});
