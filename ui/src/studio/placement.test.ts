import {expect,test} from "bun:test";
import {worldIds,worlds,type SongDesign} from "../designCatalog";
import {setStructure} from "./bridges";
import {roadAt} from "./designCourse";
import {setEdge} from "./edges";
import {DEFAULT_DESIGN,setLayerDensity,setSceneryDensity,type FastDesign} from "./fastDesign";
import {openedGround} from "./import/placing";
import {add,blank,patch,trace,type Layout} from "./layout";
import {DEFAULT_TERRAIN,worldDefaults,type TerrainOptions} from "./landscape";
import {profile} from "./profile";
import {ribbon} from "./road";
import {scenery,sceneryPreview,terrainSampler,type Placement} from "./scenery";
import {worldModels,type ModelSizes} from "./sceneryCatalog";
import {range} from "./scenerySites";
import {shapeTerrain,terrainSites} from "./terrain";
import {markets} from "./vergePlan";

const bank:ModelSizes={};
for (const world of worldIds) for (const key of worldModels(world))
  bank[key]={size:key.startsWith("streets:") ? [4,1,.4] : [5,8,4],bottom:-2};
// Use the original dimensions where the test measures room between a
// rail and a doorway, or fits both sides of a crossing.
bank["halong_rail:halong"]={size:[4,.86,.41],bottom:0};
bank["redwood:barrier"]={size:[4,.98,.41],bottom:-.12};
bank["grandprix:rail"]={size:[4,1.7,.2846],bottom:-.6};
bank["rail_panel"]={size:[4,.875,.31],bottom:-.02};
bank["streets:morocco"]={size:[4,.878,.45],bottom:0};
bank["medina:lantern"]={size:[.69,4.84,1.445],bottom:-.2};
bank["souk:fountain"]={size:[5.98,2.22,5.98],bottom:0};
bank["souk:flowers"]={size:[2.16,1.93,1.21],bottom:0};
bank["halong_karst:needle"]={size:[30.93,88.59,29.75],bottom:-14.05};
bank["halong_karst:stack"]={size:[46,111.53,50.47],bottom:-14.25};
bank["halong_karst:fin"]={size:[71.97,76.02,28.79],bottom:-14.47};
bank["medina:bab"]={size:[32.45,24.76,7.32],bottom:-5};
bank["medina:pergola"]={size:[20.4,10.52,3.935],bottom:-2,origin:[0,0,1.6325]};
const route=add(blank(),[0,800,1200,1600,2400].map(x=>({x,y:0})));
const flat={...DEFAULT_TERRAIN,form:"flat" as const,width:180};
const morocco:FastDesign={...DEFAULT_DESIGN,world:"morocco"};
const portals=(items:Placement[])=>items.filter(p=>/^medina:(bab|pergola)$/.test(p.key));

function street(plan:Layout,design:FastDesign,settings:TerrainOptions=flat) {
  const path=trace(plan),surface=ribbon(plan,path,profile(plan,path));
  const sites=terrainSites(surface,settings.width,design),mesh=shapeTerrain(sites,settings);
  const items=scenery(sites,mesh,design,bank);
  return {sites,mesh,items};
}

test("the same finished terrain and road get the same design in either terrain mode",()=>{
  const plan=add(blank(),[{x:0,y:0},{x:620,y:0}]);
  const changed:SongDesign[]=[];
  for (const world of worldIds) {
    const design={...DEFAULT_DESIGN,world,roadside:false};
    const {sites,mesh,items}=street(plan,design);
    const generated={...worldDefaults(world),width:sites.width};
    const again=scenery(sites,mesh,{...design,generated},bank);
    if (JSON.stringify(items)!==JSON.stringify(again)) changed.push(world);
  }
  expect(changed).toEqual([]);
});

test("Morocco on kept hills has distinct villages, date groves and open land between them",()=>{
  const {items,sites,mesh}=street(route,morocco,{...DEFAULT_TERRAIN,width:400});
  const keeps=items.filter(p=>p.key==="medina:kasbah");
  const huts=items.filter(p=>p.key.startsWith("medina:adobe"));
  // The four individual corner towers are already part of each kasbah.
  expect(items.some(p=>p.key.startsWith("medina:tower"))).toBe(false);
  expect(keeps.length).toBeGreaterThan(0);
  expect(huts.length).toBeGreaterThan(10);
  expect(huts.every(p=>keeps.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<100))).toBe(true);
  const palms=items.filter(p=>p.key.startsWith("tree/atlas_date"));
  expect(palms.length).toBeGreaterThan(40);
  // A second grove between markets breaks up long stretches of open sand.
  expect(palms.filter(p=>p.x>1550 && p.x<2100 && Math.abs(p.z)<45).length).toBeGreaterThan(10);
  expect(palms.some(p=>sites.nearest(p.x,p.z).d>55)).toBe(true);
  expect(items.some(p=>p.key==="tree/olive")).toBe(true);
  expect(items.some(p=>p.key==="rainforest:palm" || p.key==="medina:boat")).toBe(false);
  expect(mesh.bay).toBeUndefined();
  expect(sites.verges).toBeUndefined();
});

test("market gates and shade span the banked road and its wider entered verge in either mode",()=>{
  let plan=setEdge({...route,width:16},1,"left",{surface:"gravel",width:6});
  for (let i=0;i<plan.nodes.length;i++) plan=patch(plan,i,{bank:4});
  for (const generated of [undefined,{...worldDefaults("morocco"),width:300}]) {
    const design={...morocco,generated};
    const {sites,items}=street(plan,design,generated ?? flat);
    const spans=portals(items),{start,end}=markets(2400)[0];
    const gates=spans.filter(p=>p.key==="medina:bab");
    expect(gates.map(p=>Math.round(p.x)).sort((a,b)=>a-b)).toEqual([start,end]);
    expect(spans.length).toBeGreaterThan(3);
    for (const p of spans) {
      const f=roadAt(sites.guide,p.x),m=p.pose!;
      expect(p.z).toBeCloseTo(f.z);
      expect(p.h).toBeCloseTo(f.h);
      expect(p.layer).toBe("gates");
      const stretch=Math.hypot(m[0],m[1],m[2]);
      expect(m[1]/stretch).toBeCloseTo(f.right[1]);
      const opening=stretch*(p.key==="medina:bab" ? 8.8 : 9.5);
      const rim=sites.verges!.rows[2*f.row].rim;
      expect(opening).toBeGreaterThan(f.half+rim);
    }
    expect(portals(street(plan,{...design,hidden:["gates"]},generated ?? flat).items)).toEqual([]);
    expect(portals(street(plan,{...design,roadside:false},generated ?? flat).items)).toEqual([]);
  }
});

test("a bridge, tunnel or existing building leaves no room for a market crossing",()=>{
  for (const kind of ["bridge","tunnel"] as const) {
    const {items}=street(setStructure(route,1,kind),morocco);
    const spans=portals(items);
    expect(spans.some(p=>p.x>1220)).toBe(true);
    expect(spans.some(p=>p.x>=800 && p.x<=1200)).toBe(false);
  }
  const {sites,mesh}=street(route,morocco);
  const opened=openedGround(sites,{positions:mesh.positions,triangles:mesh.triangles,
    taken:new Float32Array([840,10,30,6,1,0]),water:{positions:new Float32Array(),triangles:new Uint32Array()}});
  const items=scenery(sites,opened,morocco,bank);
  expect(portals(items).some(p=>Math.abs(p.x-840)<25)).toBe(false);
  expect(portals(items).some(p=>p.x>1500)).toBe(true);
  expect(items.some(p=>p.key.startsWith("tree/atlas_date") && sites.nearest(p.x,p.z).d>55)).toBe(true);
});

test("coastal forests and Rio clearings also follow a dry road with no generated relief",()=>{
  const {items,mesh}=street(route,{...DEFAULT_DESIGN,world:"halong"});
  expect(mesh.sea).toBeUndefined();
  expect(items.some(p=>p.key.startsWith("halong:junk"))).toBe(false);
  expect(items.some(p=>p.key==="tree/halong_bamboo")).toBe(true);
  const rio=street(route,{...DEFAULT_DESIGN,world:"favelas"});
  expect(rio.sites.forest.length).toBeGreaterThan(0);
  for (const {start,end} of rio.sites.forest) {
    const edge=rio.items.filter(p=>start<p.x && p.x<end && Math.abs(p.z)<20);
    expect(edge.some(p=>p.layer==="buildings" || p.layer==="lights")).toBe(false);
  }
});

test("the ordinary grove layer plants groups beyond the mown Grand Prix verge",()=>{
  const {items,sites}=street(route,{...DEFAULT_DESIGN,world:"grandprix",roadside:false});
  const trees=items.filter(p=>p.layer==="vegetation");
  expect(trees.length).toBeGreaterThan(100);
  expect(trees.every(p=>sites.nearest(p.x,p.z).d>=28)).toBe(true);
  // One stretch is woodland while another is open at the same distance from the road.
  const lots=Array.from({length:24},(_,i)=>trees.filter(p=>p.x>=100*i && p.x<100*(i+1) && p.z>55 && p.z<130).length);
  expect(Math.min(...lots)).toBeLessThan(5);
  expect(Math.max(...lots)).toBeGreaterThan(35);
});

test("roadside equipment follows the selected design on a kept route without adding its automatic edges",()=>{
  const {items,sites,mesh}=street(route,{...DEFAULT_DESIGN,world:"city",density:0});
  expect(sites.verges).toBeUndefined();
  expect(mesh.verges).toEqual([]);
  const rails=items.filter(p=>p.guard),lights=items.filter(p=>p.key==="sodium");
  expect(rails.length).toBeGreaterThan(50);
  expect(lights.length).toBeGreaterThan(10);
  expect(lights.every(p=>p.layer==="lights" && Math.abs(Math.sin(p.yaw))>.99)).toBe(true);
  expect(rails.every(p=>sites.road(p.x,p.z).d>.5)).toBe(true);
});

test("standard street fronts follow the outside of an entered strip and keep out of the gaps between towns",()=>{
  let plan=route;
  for (let i=0;i<plan.nodes.length-1;i++) plan=setEdge(plan,i,"both",{width:18,surface:"gravel"});
  const {items,sites}=street(plan,{...DEFAULT_DESIGN,world:"halong"});
  const shops=items.filter(p=>/^halong:(tube|merchant)/.test(p.key));
  const {start,end}=markets(2400)[0];
  expect(shops.length).toBeGreaterThan(20);
  expect(shops.every(p=>p.x>=start && p.x<=end && sites.nearest(p.x,p.z).d>=20)).toBe(true);
  expect(shops.every(p=>Math.sign(p.z)===Math.sign(Math.cos(p.yaw)))).toBe(true);
});

test("retained hills stay below the moving Space scenery",()=>{
  const {items,mesh}=street(route,{...DEFAULT_DESIGN,world:"space",roadside:false},{...DEFAULT_TERRAIN,width:500});
  const ground=terrainSampler(mesh),above=items.filter(p=>ground(p.x,p.z)!==null);
  expect(above.length).toBeGreaterThan(10);
  expect(above.every(p=>p.h+bank[p.key].bottom*p.scale>ground(p.x,p.z)!)).toBe(true);
});

test("a drive-through redwood can span a road with fitted rails and keeps its roots off bridges",()=>{
  const {items,sites}=street(setStructure(route,1,"bridge"),{...DEFAULT_DESIGN,world:"redwood"});
  const arch=items.find(p=>p.key.startsWith("redwood:arch"));
  expect(arch).toBeDefined();
  expect(sites.course!.blocked!(arch!.x,arch!.z)).toBe(false);
  expect(items.some(p=>p.key==="tree/redwood_crown" && p.x===arch!.x && p.z===arch!.z)).toBe(true);
});

test("lanterns, flowers and fountains belong to the market instead of the open road",()=>{
  const {start,end}=markets(2400)[0];
  const {items}=street(route,morocco);
  for (const key of ["medina:lantern","souk:flowers","souk:fountain"]) {
    const group=items.filter(p=>p.key===key);
    expect(group.length).toBeGreaterThan(0);
    expect(group.every(p=>p.x>start && p.x<end)).toBe(true);
  }
  expect(items.some(p=>p.key==="medina:waystone" && p.x<start)).toBe(true);
});

test("on bare ground the opening also clears the outside of each fitted guard",()=>{
  const {items}=street(route,morocco);
  const gates=portals(items);
  expect(gates.length).toBeGreaterThan(2);
  for (const gate of gates) {
    const guards=items.filter(p=>p.guard && Math.abs(p.x-gate.x)<3);
    expect(guards.length).toBeGreaterThan(0);
    const opening=Math.hypot(...gate.pose!.slice(0,3))*(gate.key==="medina:bab" ? 8.8 : 9.5);
    for (const p of guards) expect(opening).toBeGreaterThan(Math.abs(p.z)+p.guard!.a.half);
  }
});

test("limestone formations reach the low side of the slope on retained hills",()=>{
  const {items,mesh}=street(route,{...DEFAULT_DESIGN,world:"halong"},{...DEFAULT_TERRAIN,width:230,relief:90});
  const ground=terrainSampler(mesh),rocks=items.filter(p=>p.key.startsWith("halong_karst:"));
  expect(rocks.length).toBeGreaterThan(5);
  for (const {key,x,z,h,scale,yaw} of rocks) {
    const {size:[w,,d],bottom}=bank[key],c=Math.cos(yaw),s=Math.sin(yaw);
    for (const u of [-w/2,w/2]) for (const v of [-d/2,d/2]) {
      const foot=ground(x+scale*(u*c+v*s),z+scale*(v*c-u*s));
      expect(h+bottom*scale).toBeLessThanOrEqual(foot!+.001);
    }
  }
});

test("a grove in a new single-texture design still has stands of trees and open ground",()=>{
  const world=worlds.grandprix,original=world.group;
  // Exercise the default layer with a kit that has no four-channel ground mask.
  try {
    world.group="Space";
    const {items,mesh}=street(route,{...DEFAULT_DESIGN,world:"grandprix",roadside:false});
    expect(mesh.weights).toBeUndefined();
    const trees=items.filter(p=>p.layer==="vegetation");
    expect(trees.length).toBeGreaterThan(100);
    const lots=Array.from({length:24},(_,i)=>trees.filter(p=>p.x>=100*i && p.x<100*(i+1) && p.z>55 && p.z<130).length);
    expect(Math.max(...lots)-Math.min(...lots)).toBeGreaterThan(30);
  } finally { world.group=original; }
});

test("on a climbing road stalls, signs and parked cars dig into the slope and nothing gets a slab",()=>{
  const levels=[1,2,3,4].flatMap((node,k)=>[{node,t:0,h:k%2 ? 40 : 0}]),climb={...route,levels};
  const sizes:Partial<Record<SongDesign,ModelSizes>>={
    halong:{"halong:stall1":{size:[3.9,3.4,2.8],bottom:-.8},"halong:shrine":{size:[1.6,3.7,1.5],bottom:-.7}},
    redwood:{"redwood_life:signelk":{size:[5.4,3.6,.8],bottom:-.3}},
    amalfi:{"amalfi:vespa1":{size:[1.9,1.3,.7],bottom:0},"amalfi:cinquecento1":{size:[3.1,1.6,1.6],bottom:-.01}},
    norway:{"norway:stack":{size:[4.2,1.3,2.1],bottom:0}},
  };
  for (const [world,own] of Object.entries(sizes) as [SongDesign,ModelSizes][]) {
    const design={...DEFAULT_DESIGN,world,generated:worldDefaults(world)},path=trace(climb),surface=ribbon(climb,path,profile(climb,path));
    const sites=terrainSites(surface,design.generated.width,design),mesh=shapeTerrain(sites,design.generated),ground=terrainSampler(mesh);
    const items=scenery(sites,mesh,design,{...bank,...own});
    expect(items.filter(p=>p.foundation)).toEqual([]);
    const set=items.filter(p=>own[p.key]);
    expect(set.length).toBeGreaterThan(5);
    let sloping=0;
    for (const p of set) {
      const {size:[w,,d]}=own[p.key],pad=range(ground,p.x,p.z,ground(p.x,p.z)!,w*p.scale/2,d*p.scale/2,p.yaw)!;
      if (pad.high-pad.low>.1) sloping++;
      // Neither a tall plinth at the lowest corner nor a counter below the hill.
      expect(p.h-pad.low).toBeLessThan(.36);
      expect(pad.high-p.h).toBeLessThan(.36);
      // What has no plinth of its own never floats.
      if (own[p.key].bottom>-.1) expect(p.h-pad.low).toBeLessThan(.001);
    }
    expect(sloping).toBeGreaterThan(0);
  }
});

test("standard street fronts use the foundation selected by the kit",()=>{
  const terrain=worlds.halong.terrain;
  const before=terrain.foundations;
  try {
    terrain.foundations="concrete";
    const {items}=street(route,{...DEFAULT_DESIGN,world:"halong"},DEFAULT_TERRAIN);
    const buildings=items.filter(p=>p.layer==="buildings" && p.foundation);
    expect(buildings.length).toBeGreaterThan(0);
    expect(buildings.every(p=>p.foundation!<=8.3)).toBe(true);
  } finally {
    if (before===undefined) delete terrain.foundations;
    else terrain.foundations=before;
  }
});

test("individual scenery densities thin or extend one group while preserving every other position",()=>{
  const alpine:FastDesign={...DEFAULT_DESIGN,world:"alpine"};
  const {sites,mesh,items}=street(route,alpine);
  const adjust=(rocks:number)=>scenery(sites,mesh,{...alpine,layerDensity:{rocks}},bank);
  const stones=(all:Placement[])=>all.filter(p=>p.layer==="rocks");
  const rest=(all:Placement[])=>all.filter(p=>p.layer!=="rocks");
  const plain=stones(items),sparse=adjust(20),rich=adjust(180);
  expect(plain.length).toBeGreaterThan(30);
  expect(stones(sparse).length).toBeGreaterThan(0);
  expect(stones(sparse).length).toBeLessThan(plain.length*.4);
  expect(stones(rich).length).toBeGreaterThan(plain.length);
  expect(adjust(0)).toEqual(rest(items));
  expect(adjust(100)).toEqual(items);
  expect(rest(sparse)).toEqual(rest(items));
  expect(rest(rich)).toEqual(rest(items));
  expect(stones(rich).slice(0,plain.length)).toEqual(plain);
  expect(adjust(180)).toEqual(rich);
});

test("individual scenery densities can raise a single group from zero and keep custom layers independent",()=>{
  const base:FastDesign={...DEFAULT_DESIGN,world:"alpine",roadside:false,density:0};
  const {sites,mesh}=street(route,base);
  const generate=(design:FastDesign,cap=Infinity)=>scenery(sites,mesh,design,bank,cap);
  const only=generate({...base,layerDensity:{vegetation:150}});
  expect(only.length).toBeGreaterThan(50);
  expect(only.every(p=>p.layer==="vegetation")).toBe(true);
  const rich={...base,layerDensity:{vegetation:150,rocks:200}};
  const both=generate(rich);
  expect(both.length).toBeGreaterThan(only.length);
  expect(both.filter(p=>p.layer==="vegetation")).toEqual(only);
  expect(generate({...rich,hidden:["rocks"]})).toEqual(only);
  expect(generate(rich,128).length).toBeLessThanOrEqual(128);
  const dim={...base,density:55};
  expect(generate({...dim,layerDensity:{rocks:170}}).filter(p=>p.layer!=="rocks"))
    .toEqual(generate(dim).filter(p=>p.layer!=="rocks"));
});

test("individual scenery densities follow subject switches across all kits and keep roadside structures",()=>{
  const plan=add(blank(),[{x:0,y:0},{x:720,y:0}]);
  const layerDensity={vegetation:0,buildings:0,props:0,animals:0,aircraft:0,rocks:0};
  const missed:SongDesign[]=[];
  for (const world of worldIds) {
    const design={...DEFAULT_DESIGN,world};
    const {sites,mesh,items}=street(plan,design);
    const bare=scenery(sites,mesh,{...design,layerDensity},bank);
    const road=items.filter(p=>!p.layer || !(p.layer in layerDensity));
    if (JSON.stringify(road)!==JSON.stringify(bare)) missed.push(world);
  }
  expect(missed).toEqual([]);
});

test("individual scenery densities keep a redwood crown with its trunk and its whole tree",()=>{
  const design:FastDesign={...DEFAULT_DESIGN,world:"redwood"};
  const {sites,mesh,items}=street(route,design);
  const trees=(all:Placement[])=>all.filter(p=>p.layer==="vegetation");
  const thinned=trees(scenery(sites,mesh,{...design,layerDensity:{vegetation:36}},bank));
  expect(thinned.length).toBeLessThan(trees(items).length/2);
  const at=(p:Placement)=>p.x+"/"+p.z;
  const kept=new Set(thinned.map(at));
  expect(thinned).toEqual(trees(items).filter(p=>kept.has(at(p))));
});

test("individual scenery densities stay pinned when the overall slider changes",()=>{
  const alpine:FastDesign={...DEFAULT_DESIGN,world:"alpine",density:65};
  const {sites,mesh}=street(route,alpine);
  const design=setLayerDensity(alpine,"rocks",180);
  const sample=(d:FastDesign)=>scenery(sites,mesh,d,bank);
  const rocks=(d:FastDesign)=>sample(d).filter(p=>p.layer==="rocks");
  const low=setSceneryDensity(design,0);
  expect(rocks(low)).toEqual(rocks(design));
  expect(rocks(setSceneryDensity(low,165))).toEqual(rocks(design));
  expect(sample(low).some(p=>p.layer==="vegetation")).toBe(false);
  const reset=setLayerDensity(low,"rocks",undefined);
  expect(reset.layerDensity).toBeUndefined();
  expect(rocks(reset)).toHaveLength(0);
  expect(setLayerDensity(design,"rocks",undefined)).toEqual(alpine);
});

test("the density preview reuses reserved plots while adjusting a group and matches a fresh export",()=>{
  const alpine:FastDesign={...DEFAULT_DESIGN,world:"alpine"};
  const {sites,mesh}=street(route,alpine);
  let queries=0;
  const measured={...sites,nearest:(...args:Parameters<typeof sites.nearest>)=>{
    queries++;
    return sites.nearest(...args);
  }};
  const preview=sceneryPreview(measured,mesh,bank);
  const check=(design:FastDesign,capacity=6000)=>{
    queries=0;
    expect(preview(design,capacity)).toEqual(scenery(sites,mesh,design,bank,capacity));
    return queries;
  };
  expect(check(alpine)).toBeGreaterThan(0);
  expect(check({...alpine,layerDensity:{vegetation:30}})).toBe(0);
  expect(check({...alpine,layerDensity:{vegetation:0,props:40}})).toBe(0);
  expect(check({...alpine,layerDensity:{rocks:130}})).toBeGreaterThan(0);
  expect(check({...alpine,layerDensity:{rocks:200,buildings:70}})).toBe(0);
  expect(check(alpine)).toBe(0);
  expect(check({...alpine,seed:4})).toBeGreaterThan(0);
  expect(check({...alpine,seed:4},1000)).toBeGreaterThan(0);
});
