import {expect,test} from "bun:test";
import {medina,worldIds,type SongDesign} from "../designCatalog";
import {DEFAULT_DESIGN, EDGE_LAYERS, type FastDesign} from "./fastDesign";
import {worldDefaults,type GeneratedTerrain} from "./landscape";
import {add,blank,movePoint,trace} from "./layout";
import {profile,setLevel} from "./profile";
import {ribbon} from "./road";
import {scenery,terrainSampler,type Placement} from "./scenery";
import {worldModels,type ModelSizes} from "./sceneryCatalog";
import {shapeTerrain,terrainSites} from "./terrain";
import {planetField} from "./worldRelief";
import {coastalWater} from "./harbour";
import {effect} from "./designEffects";

const plan=add(blank(),[{x:0,y:0},{x:350,y:0},{x:800,y:0}]);
const path=trace(plan),road=ribbon(plan,path,profile(plan,path));
const bank:ModelSizes={};
for (const world of worldIds) for (const key of worldModels(world)) bank[key]={size:[5,8,4],bottom:-2};
bank["orbit/station"]={size:[464,471,307],bottom:-229};
bank["ice:arch"]={size:[153,65,62],bottom:-8};
bank["lava:caldera"]={size:[438,204,437],bottom:-28};

function landscape(world:SongDesign,params:Partial<GeneratedTerrain>={}) {
  const generated={...worldDefaults(world),...params};
  const design={...DEFAULT_DESIGN,world,generated,roadside:false};
  const sites=terrainSites(road,generated.width,design);
  const mesh=shapeTerrain(sites,generated);
  const sample=(change:Partial<FastDesign>={},cap=Infinity)=>scenery(sites,mesh,{...design,...change},bank,cap);
  const all=sample(),distance=({x,z}:Placement)=>sites.nearest(x,z).d;
  const group=(pattern:RegExp)=>all.filter(item=>pattern.test(item.key));
  const band=(pattern:RegExp,near:number,far:number)=>{
    const matches=group(pattern);
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.every(p=>distance(p)>=near && distance(p)<=far)).toBe(true);
    return matches;
  };
  return {all,design,sample,group,distance,band,ground:terrainSampler(mesh),mesh,sites};
}

test("Ha Long floats its junks below the road and keeps the villages and animals on land",()=>{
  const {mesh,ground,group,all,sample,sites}=landscape("halong");
  const water=mesh.verges.find(v=>v.name==="halong_sea");
  expect(water?.collision).toBe(false);
  expect(water?.parts[0].material.name).toBe("halong_water");
  const {tint,position}=water!.parts[0];
  expect(tint?.length).toBe(4*position.length/3);
  expect(new Set(tint!.filter((_,i)=>i%4===1)).size).toBeGreaterThan(30);
  expect(position.every((n,i)=>i%3!==1 || n===mesh.sea)).toBe(true);
  expect(mesh.sea).toBe(-5);
  const boats=group(/^halong:junk/),karst=group(/^halong_karst:/);
  expect(boats.length).toBeGreaterThan(0);
  expect(karst.some(p=>p.h===mesh.sea)).toBe(true);
  expect(boats.every(p=>p.h===mesh.sea && ground(p.x,p.z)!<p.h-1)).toBe(true);
  expect(all.filter(p=>p.layer==="buildings" || p.layer==="animals" || p.layer==="vegetation")
    .every(p=>ground(p.x,p.z)!>mesh.sea!)).toBe(true);
  expect(sample({hidden:["props"]})).toEqual(all.filter(p=>p.layer!=="props"));
  expect(sample({hidden:["rocks"]})).toEqual(all.filter(p=>p.layer!=="rocks"));
  const bamboo=group(/^tree\/halong_bamboo$/);
  expect(bamboo.length).toBeGreaterThan(0);
  expect(bamboo.every(p=>p.scale*6>=8 && p.scale*6<=13 && sites.nearest(p.x,p.z).d>24)).toBe(true);
  expect(group(/^tree\/halong_fan$/).length).toBeGreaterThan(0);
  expect(sample({hidden:["vegetation"]})).toEqual(all.filter(p=>p.layer!=="vegetation"));
  expect(all.every(p=>sites.nearest(p.x,p.z).d>0)).toBe(true);
  expect(effect("halong:lamp")?.light).toBeDefined();
  expect(effect("halong:lamp")?.offset).toHaveLength(3);
  const flat=landscape("halong",{relief:0});
  expect(flat.mesh.sea).toBeUndefined();
  expect(flat.group(/^halong:junk/)).toEqual([]);
});

test("Amalfi keeps the sea on one side and its own trees, houses and boats on their respective surfaces",()=>{
  const {mesh,group,all,sample,ground}=landscape("amalfi");
  expect(mesh.sea).toBe(-19);
  const sea=mesh.verges.find(v=>v.name==="amalfi_sea")!;
  expect(sea.collision).toBe(false);
  const {position,material}=sea.parts[0];
  expect(material.name).toBe("amalfi_water");
  expect(material.colour![2]).toBeGreaterThan(material.colour![1]);
  // Right of a straight eastbound road is +Z. Sea triangles extend under
  // the beach at the two ends, so test the exposed water along the road.
  for (let x=0;x<=800;x+=25) {
    expect(ground(x,180)!).toBeLessThan(mesh.sea!);
    expect(ground(x,-180)!).toBeGreaterThan(mesh.sea!);
  }
  expect(position.every((n,i)=>i%3!==1 || n===mesh.sea)).toBe(true);
  const boats=group(/^amalfi:(yacht|gozzo|runabout|ferry)/);
  expect(boats.length).toBeGreaterThan(0);
  expect(boats.every(p=>p.h===mesh.sea && ground(p.x,p.z)!<p.h)).toBe(true);
  expect(group(/^tree\/amalfi_pine/).length).toBeGreaterThan(0);
  expect(group(/^tree\/halong_/)).toEqual([]);
  expect(sample({hidden:["props"]})).toEqual(all.filter(p=>p.layer!=="props"));
  expect(effect("amalfi:lamp")?.offset).toHaveLength(3);
  expect(landscape("amalfi",{relief:0}).mesh.sea).toBeUndefined();
});

test("Amalfi leaves the centre of a circuit on land in both directions",()=>{
  const world="amalfi",generated={...worldDefaults(world),width:300};
  const points=Array.from({length:12},(_,i)=>({x:210*Math.cos(i*Math.PI/6),y:210*Math.sin(i*Math.PI/6)}));
  for (const nodes of [points,[...points].reverse()]) {
    const plan=add({...blank(),closed:true},nodes),path=trace(plan);
    const road=ribbon(plan,path,profile(plan,path));
    const sites=terrainSites(road,generated.width,{...DEFAULT_DESIGN,world,generated,roadside:false});
    const mesh=shapeTerrain(sites,generated),ground=terrainSampler(mesh);
    expect(sites.coast?.open).toBe(false);
    expect(ground(0,0)!).toBeGreaterThan(mesh.sea!);
    for (const p of points) expect(ground(1.9*p.x,1.9*p.y)!).toBeLessThan(mesh.sea!);
  }
});

test("Ha Long measures sea level from the lowest tilted edge and keeps the pit accessible",()=>{
  const world="halong",generated=worldDefaults(world);
  const banked=add(blank(),[{x:0,y:0},{x:330,y:0},{x:690,y:0}]);
  for (const knot of banked.nodes) knot.bank=2;
  const path=trace(banked),ribbon3d=ribbon(banked,path,profile(banked,path));
  const sites=terrainSites(ribbon3d,generated.width,{...DEFAULT_DESIGN,world,generated});
  const mesh=shapeTerrain(sites,generated);
  expect(sites.course?.pit).toBeDefined();
  expect(mesh.sea).toBeCloseTo(Math.min(...sites.points.map(p=>p.h))-5,4);
  expect(mesh.sea).toBeLessThan(-5.8);
  expect(mesh.verges.every(v=>v.parts.every(p=>!v.surface || p.position.every((y,i)=>i%3!==1 || y>mesh.sea!)))).toBe(true);
});

test("Space places a tilted belt on both sides beyond the deck and preserves a clear driving corridor",()=>{
  const {group,ground,distance,all}=landscape("space");
  const rocks=group(/^orbit\/rock/);
  expect(rocks.length).toBeGreaterThan(28);
  expect(rocks.every(p=>distance(p)>100 && ground(p.x,p.z)===null)).toBe(true);
  for (const sign of [-1,1]) {
    expect(rocks.some(p=>sign*p.z>100)).toBe(true);
    expect(rocks.some(p=>sign*p.h>20)).toBe(true);
  }
  expect(group(/^orbit\/(station|monolith)$/)).toHaveLength(2);
  const flat=landscape("space",{relief:0});
  expect(flat.group(/^orbit\/rock/).every(p=>Math.abs(p.h)<.001)).toBe(true);
  const near=landscape("space",{scale:300});
  expect(Math.max(...near.group(/^orbit\/rock/).map(distance))).toBeLessThan(Math.max(...rocks.map(distance)));
  expect(landscape("space",{seed:2}).all).not.toEqual(all);
});

test("increasing Space density extends the asteroid belt without rolling another one",()=>{
  const {sample}=landscape("space");
  const belt=(density:number)=>sample({density}).filter(p=>p.key.startsWith("orbit/rock"));
  const base=belt(100),rich=belt(150),full=belt(200);
  expect(rich.length).toBeGreaterThan(base.length);
  expect(full.length).toBeGreaterThan(rich.length);
  expect(rich.slice(0,base.length)).toEqual(base);
  expect(full.slice(0,rich.length)).toEqual(rich);
});

test("the Space barrier follows the outer pit mouths even with the neon rim hidden",()=>{
  const generated=worldDefaults("space");
  for (const hidden of [[],EDGE_LAYERS] as const) {
    const design={...DEFAULT_DESIGN,world:"space",density:0,generated,hidden:[...hidden]} satisfies FastDesign;
    const sites=terrainSites(road,generated.width,design),pit=sites.course!.pit!;
    const models:ModelSizes={...bank,rail_twin:{size:[4,1,.4],bottom:0},rail_panel:{size:[4,.875,.31],bottom:-.02}};
    const items=scenery(sites,shapeTerrain(sites,generated),design,models);
    const ramps=items.filter(({x,z,guard})=>guard && z>5 && x>pit.start && x<pit.end);
    expect(ramps.some(p=>p.z>27 && p.x<pit.centre)).toBe(true);
    expect(ramps.some(p=>p.z>27 && p.x>pit.centre)).toBe(true);
    expect(ramps.every(p=>sites.nearest(p.x,p.z).d>.5)).toBe(true);
  }
});

test("City puts a street front ahead of a rectilinear skyline of taller blocks",()=>{
  const {band,group,design,sample}=landscape("city");
  const buildings=band(/^towers#/,40,280);
  expect(buildings.every(p=>Math.abs(Math.sin(p.yaw*2))<.0001)).toBe(true);
  // The tower and residential grids cover the same area. Leave most of the
  // area for the low-rise plots, trees and cross streets at normal density.
  const area=2*road.length*(design.generated.width-40),pitch=design.generated.scale/3;
  expect(buildings.length*pitch**2).toBeLessThan(area*.5);
  const busy=sample({density:200}).filter(p=>p.key.startsWith("towers#"));
  expect(busy.length).toBeGreaterThan(buildings.length*1.3);
  expect(group(/^shophouses#/).some(p=>Math.abs(p.z)<22)).toBe(true);
  band(/^tree\/maple$/,4,240);
});

test("City leaves room for both overpass wings through a tunnel, even with the gates hidden",()=>{
  const design={...DEFAULT_DESIGN,world:"city",generated:worldDefaults("city"),hidden:["gates"]} satisfies FastDesign;
  const plan=add(blank(),[{x:0,y:0},{x:600,y:0},{x:1500,y:0}]),path=trace(plan);
  const sites=terrainSites(ribbon(plan,path,profile(plan,path)),design.generated.width,design);
  const models:ModelSizes={...bank,"tree/maple":{size:[21.46,17.11,16.87],bottom:-.02}};
  const land=shapeTerrain(sites,design.generated),items=scenery(sites,land,design,models);
  const {spans}=sites.course!;
  expect(spans.length).toBeGreaterThan(0);
  const houses=items.filter(p=>p.layer==="buildings" || p.layer==="vegetation");
  expect(houses.some(p=>sites.nearest(p.x,p.z).d<12)).toBe(true);
  for (const {from,to} of spans) {
    const inside=houses.filter(p=>p.x>=from && p.x<=to && sites.nearest(p.x,p.z).d<16);
    expect(inside.length).toBe(0);
    // Both ends of the crown have to clear the upper floors, not just the trunk.
    const crowns=houses.filter(p=>p.layer==="vegetation" && p.x>=from && p.x<=to);
    expect(crowns.length).toBeGreaterThan(0);
    expect(crowns.every(p=>sites.nearest(p.x,p.z).d>=14.21+10.73*p.scale)).toBe(true);
  }
});

test("density above 100% can still add City buildings when nearby streets share the same blocks",()=>{
  const design={...DEFAULT_DESIGN,world:"city" as const,generated:worldDefaults("city"),roadside:false};
  const plan=add({...blank(),closed:true},[{x:0,y:0},{x:510,y:0},{x:510,y:140},{x:0,y:140}]),path=trace(plan);
  const sites=terrainSites(ribbon(plan,path,profile(plan,path)),design.generated.width,design);
  const land=shapeTerrain(sites,design.generated),models={...bank};
  for (const key of worldModels("city")) {
    if (key.startsWith("towers#")) models[key]={size:[28,86,20],bottom:0};
    else if (key.includes("#")) models[key]={size:[9,17,14],bottom:0};
  }
  const count=(density:number)=>scenery(sites,land,{...design,density},models).filter(p=>p.layer==="buildings").length;
  expect(count(200)).toBeGreaterThan(count(100)*1.15);
});

test("the triangle slope is available even on a single-material planet",()=>{
  const {ground}=landscape("ice");
  const soil={rock:9,meadow:0,forest:1,slope:0};
  const x=155.21,z=249.73;
  const h=ground(x,z,soil)!;
  const slope=Math.hypot(ground(x+.001,z)!-h,ground(x,z+.001)!-h)/.001;
  expect(slope).toBeGreaterThan(.01);
  expect(soil.slope).toBeCloseTo(slope,4);
  expect(soil.rock+soil.forest).toBe(0);
});

test("the Tijuca canopy follows forest soil above the Morro neighbourhood",()=>{
  const {band,ground,group}=landscape("favelas");
  band(/^favelas:morro/,48,285);
  const soil={rock:0,meadow:0,forest:0,slope:0};
  const forest=band(/^tree\/(maple|ash|rio_embauba|rio_jucara)$/,55,470);
  expect(forest.length).toBeGreaterThan(60);
  expect(forest.some(p=>p.key==="tree/maple" && p.layer==="vegetation")).toBe(true);
  expect(forest.every(p=>ground(p.x,p.z,soil)!==null && soil.rock<.12 && soil.forest>.25)).toBe(true);
  expect(group(/^tree\/rio_embauba$/).length).toBeGreaterThan(group(/^tree\/rio_jucara$/).length);
  expect(group(/^tree\/rio_jucara$/).length).toBeGreaterThan(0);
  for (const role of ["rio_banana","shrub_flowers","jungle_bush"]) {
    expect(band(new RegExp("^tree/"+role+"$"),2,50).every(p=>p.layer==="vegetation")).toBe(true);
  }
});

test("the upper Morro terraces group distinct homes side by side, with a foot for each house",()=>{
  const {band}=landscape("favelas");
  const row=band(/^favelas:morro/,48,285);
  const groups=new Map<number,Placement[]>();
  for (const p of row) groups.set(p.yaw,[...groups.get(p.yaw) ?? [],p]);
  const triples=[...groups.values()].filter(g=>g.length===3);
  expect(triples.length).toBeGreaterThan(10);
  for (const houses of triples) {
    expect(new Set(houses.map(p=>p.key)).size).toBe(3);
    const {x,z,yaw}=houses[0];
    for (const p of houses) {
      expect(Math.abs((p.x-x)*Math.sin(yaw)+(p.z-z)*Math.cos(yaw))).toBeLessThan(1.3);
    }
  }
});

test("a one-percent Favelas design leaves almost all hillside lots empty",()=>{
  const {sample}=landscape("favelas");
  const buildings=(density:number)=>sample({density}).filter(p=>p.layer==="buildings").length;
  expect(buildings(1)).toBeLessThan(buildings(100)*.04);
});

test("after a layout edit, adjacent hillside houses have separate footprints and no corners over the road",()=>{
  const design={...DEFAULT_DESIGN,world:"favelas" as const,generated:worldDefaults("favelas"),roadside:false};
  const bent=movePoint(plan,1,{x:380,y:210}),path=trace(bent);
  const sites=terrainSites(ribbon(bent,path,profile(bent,path)),design.generated.width,design);
  const models={...bank};
  for (const key of worldModels("favelas")) if (key.startsWith("favelas:")) {
    models[key]={size:[6,14,9],bottom:-4};
  }
  const land=shapeTerrain(sites,design.generated);
  const all=scenery(sites,land,design,models);
  const houses=all.filter(p=>p.layer==="buildings");
  expect(houses.length).toBeGreaterThan(80);
  let collisions=0,unsafe=0;
  for (const [i,p] of houses.entries()) {
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
    for (const u of [-3,3]) for (const v of [-4.5,4.5]) {
      if (sites.nearest(p.x+p.scale*(c*u+s*v),p.z+p.scale*(c*v-s*u)).d<1.5) unsafe++;
    }
    for (let j=0;j<i;j++) {
      const q=houses[j],x=q.x-p.x,z=q.z-p.z;
      if (x*x+z*z>15*15) continue;
      const a=Math.abs(Math.sin(p.yaw-q.yaw)),b=Math.abs(Math.cos(p.yaw-q.yaw));
      const separate=(l:Placement,r:Placement)=>{
        const c=Math.cos(l.yaw),s=Math.sin(l.yaw);
        return Math.abs(x*c-z*s)>=3*l.scale+(3*b+4.5*a)*r.scale ||
          Math.abs(x*s+z*c)>=4.5*l.scale+(3*a+4.5*b)*r.scale;
      };
      if (!separate(p,q) && !separate(q,p)) collisions++;
    }
  }
  expect(unsafe).toBe(0);
  expect(collisions).toBe(0);
});

test("a short Morro house keeps most of its facade above the uphill bank and both feet buried",()=>{
  const design={...DEFAULT_DESIGN,world:"favelas" as const,generated:worldDefaults("favelas"),roadside:false};
  const sites=terrainSites(road,design.generated.width,design);
  const land=shapeTerrain(sites,design.generated),height=terrainSampler(land);
  const models={...bank};
  for (const key of worldModels("favelas")) if (key.startsWith("favelas:morro")) {
    models[key]={size:[6,11,7],bottom:-8};
  }
  const houses=scenery(sites,land,design,models).filter(p=>p.key.startsWith("favelas:morro"));
  expect(houses.length).toBeGreaterThan(20);
  let exposed=0,buried=0;
  for (const p of houses) {
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
    for (const u of [-3,0,3]) for (const v of [-3.5,0,3.5]) {
      const y=height(p.x+p.scale*(c*u+s*v),p.z+p.scale*(c*v-s*u))!;
      if (p.h-8*p.scale>y) exposed++;
      if (y-p.h>p.scale) buried++;
    }
  }
  expect(exposed).toBe(0);
  expect(buried).toBe(0);
});

test("the medina carves a sheltered shore before placing boats, houses and trees",()=>{
  const {mesh,sites,ground,group,all,sample}=landscape("morocco");
  const bay=mesh.bay!;
  expect(bay).toBeDefined();
  const water=mesh.verges.find(m=>m.name==="morocco_bay_open")!;
  expect(water.collision).toBe(false);
  expect(water.parts[0].material.name).toBe("morocco_water");
  const clipped=coastalWater(bay,mesh).parts[0],{x0,z0,x1,z1}=sites.bounds;
  expect(clipped.position.length).toBeGreaterThan(290);
  for (let i=0;i<clipped.position.length;i+=3) {
    const x=clipped.position[i],z=clipped.position[i+2];
    expect(x>=x0-.01 && x<=x1+.01 && z>=z0-.01 && z<=z1+.01).toBe(true);
  }
  const boats=group(/^medina:boat$/);
  expect(boats).toHaveLength(11);
  expect(boats.every(p=>p.h===bay.level && ground(p.x,p.z)!<p.h-.25)).toBe(true);
  expect(sample({hidden:["props"]}).some(p=>p.key==="medina:boat")).toBe(false);
  expect(sites.points.every(p=>Math.hypot(p.x-bay.x,p.z-bay.z)>260)).toBe(true);
  expect(all.filter(p=>p.key!=="medina:boat").every(p=>Math.hypot(p.x-bay.x,p.z-bay.z)>200)).toBe(true);
  expect(landscape("morocco",{width:250}).mesh.bay).toBeUndefined();
  expect(landscape("morocco",{relief:0}).mesh.bay).toBeUndefined();
});

test("the medina has a second row and market stalls grouped at shopfronts, with open groves beyond",()=>{
  const {band,distance,all}=landscape("morocco");
  const keys=new Set([...medina.warm,...medina.cool].map(k=>"medina:"+k));
  const houses=all.filter(p=>keys.has(p.key));
  expect(houses.filter(p=>distance(p)>20 && distance(p)<33).length).toBeGreaterThan(10);
  const stalls=band(/^souk:(spices|rugs|produce|ceramics)$/,2,10);
  expect(stalls.every(p=>houses.some(q=>q.yaw===p.yaw && Math.hypot(p.x-q.x,p.z-q.z)<15))).toBe(true);
  const dates=all.filter(p=>p.key.startsWith("tree/atlas_date") && distance(p)<38);
  expect(dates.length).toBeGreaterThan(12);
  expect(dates.some(p=>houses.every(q=>Math.hypot(q.x-p.x,q.z-p.z)>70))).toBe(true);
});

test("Morocco keeps valley palms on gentle, fertile oasis ground",()=>{
  const {band,ground,distance,group}=landscape("morocco");
  const palms=group(/^tree\/atlas_dateb?$/).filter(p=>distance(p)>=55);
  expect(palms.length).toBeGreaterThan(0);
  for (const role of ["atlas_date","atlas_dateb","acacia","olive","dry_shrub"]) {
    const species=group(new RegExp("^tree/"+role+"$"));
    expect(species.some(p=>distance(p)>=55)).toBe(true);
    expect(species.every(p=>p.layer==="vegetation" && distance(p)<=270)).toBe(true);
  }
  band(/^(medina:aloe|souk:agave|souk:oleander|souk:broom)$/,15,280);
  const soil={meadow:0,forest:0,slope:0};
  expect(palms.every(p=>ground(p.x,p.z,soil)!==null && soil.slope<.32)).toBe(true);
  expect(palms.filter(p=>ground(p.x,p.z,soil)!==null && soil.forest>.1).length).toBeGreaterThan(palms.length/2);
});

test("long Morocco roads have hill villages near the markets from the first to the last kilometre",()=>{
  const design={...DEFAULT_DESIGN,world:"morocco" as const,generated:worldDefaults("morocco"),roadside:false};
  const plan=add(blank(),[{x:0,y:0},{x:4000,y:0},{x:8000,y:0}]),path=trace(plan);
  const sites=terrainSites(ribbon(plan,path,profile(plan,path)),design.generated.width,design);
  const land=shapeTerrain(sites,design.generated),items=scenery(sites,land,design,bank);
  const keeps=items.filter(p=>p.key==="medina:kasbah");
  for (const x of [800,2400,4000,5600,7200]) {
    expect(keeps.some(p=>Math.abs(p.x-x)<150)).toBe(true);
  }
});

test("Desert keeps the main salt pans clear of large mesas",()=>{
  const {band,design}=landscape("desert");
  const dry=planetField(design.generated);
  expect(band(/^wasteland:(mesa|butte|ridgeback)$/,155,520).every(p=>dry(p.x,p.z)>=-.875)).toBe(true);
  band(/^wasteland:(pump|column|tank|still|flare)$/,10,135);
});

test("Ice and Alien use the original distance bands from the design catalogue",()=>{
  const ice=landscape("ice"),alien=landscape("alien");
  ice.band(/^ice:arch$/,170,315);
  ice.band(/^ice:rubble$/,55,93);
  ice.band(/^polar:station$/,55,180);
  alien.band(/^mycelium:canopy$/,125,385);
  alien.band(/^mycelium:spire$/,76,164);
  alien.band(/^mycelium:nursery$/,55,105);
});

test("Lava reserves the distant apron for calderas and puts short ridges near the road",()=>{
  const {band}=landscape("lava");
  band(/^lava:caldera$/,200,510);
  band(/^lava:ridge$/,55,105);
  band(/^lava:scoria$/,55,97);
});

test("Jungle separates the near villages, forest floor and higher tree line",()=>{
  const {band}=landscape("jungle");
  band(/^rainforest:(hall|longhouse|lodge|market|granary|roundhouse)$/,5,50);
  band(/^jungle:grass$/,57,96);
  band(/^jungle:banyan$/,92,158);
  band(/^jungle:grove$/,156,520);
  band(/^jungle:ridge$/,146,392);
});

test("Touge uses its cedar rows, roadside houses and local cars without moving hidden neighbours",()=>{
  const {group,sample,all,sites}=landscape("touge");
  const trees=group(/^tree\//);
  expect(trees.length).toBeGreaterThan(300);
  expect(trees.every(p=>sites.nearest(p.x,p.z).d>3)).toBe(true);
  expect(group(/^tree\/fir$/).every(p=>p.scale*6>=21 && p.scale*6<=31)).toBe(true);
  expect(group(/^touge:tofu$/)).toHaveLength(1);
  expect(group(/^touge:(house|tofu|station|shrine)/).length).toBeGreaterThan(1);
  expect(group(/^touge:coupe/).length).toBeGreaterThan(0);
  expect(group(/^alpine_/)).toHaveLength(0);
  expect(sample({hidden:["buildings"]})).toEqual(all.filter(p=>p.layer!=="buildings"));
  expect(sample({hidden:["props"]})).toEqual(all.filter(p=>p.layer!=="props"));
  expect(sample({},250).length).toBeLessThanOrEqual(250);
});

test("the forests of Touge and Redwood thin out 60 and 100 metres from the road and stay as dense beside it",()=>{
  // Trees per hectare beside the road on level land, and the share of them that is left 20 m further on. A single short road can
  // lie in a glade, so three landscapes count together.
  for (const [world,start,low,high,share] of [["touge",60,220,290,.5],["redwood",100,38,62,.65]] as const) {
    const trees=[1,2,3].flatMap(seed=>{
      const {group,sites}=landscape(world,{relief:0,seed});
      return group(/^tree\/(?!redwood_fern)/).filter(p=>p.x>0 && p.x<800).map(p=>sites.nearest(p.x,p.z).d);
    });
    const density=(a:number,b:number)=>trees.filter(d=>d>=a && d<b).length/(3*2*800*(b-a)/1e4),near=density(15,start-5);
    expect(near,world).toBeGreaterThan(low);
    expect(near,world).toBeLessThan(high);
    expect(Math.abs(density(start+20,start===60 ? 130 : 200)/near-share),world).toBeLessThan(.1);
    expect(density(200,420)/near,world).toBeLessThan(share+.05);
  }
});

test("Touge puts mirrors and chevrons on the outside of tight bends",()=>{
  const quarter=Array.from({length:5},(_,i)=>({x:330+42*Math.sin(i*Math.PI/8),y:42*(1-Math.cos(i*Math.PI/8))}));
  const curve=add(blank(),[{x:0,y:0},{x:280,y:0},...quarter,{x:372,y:92},{x:372,y:300}]);
  const path=trace(curve),route=ribbon(curve,path,profile(curve,path));
  const generated={...worldDefaults("touge"),relief:0},design={...DEFAULT_DESIGN,world:"touge" as const,generated,roadside:false};
  const sites=terrainSites(route,generated.width,design),mesh=shapeTerrain(sites,generated);
  // The actual marker is 10 cm deep. The generic four-metre building
  // stand-in would project into the lane and is deliberately rejected.
  const markers:ModelSizes={...bank,"touge:mirror":{size:[1.84,3.47,.66],bottom:-.5}};
  for (const turn of ["left","right"]) markers["touge:"+turn]={size:[.62,2.17,.1],bottom:-.5};
  const items=scenery(sites,mesh,design,markers);
  const arrows=items.filter(p=>p.key==="touge:right");
  expect(arrows.length).toBeGreaterThan(0);
  expect(items.some(p=>p.key==="touge:mirror")).toBe(true);
  expect(arrows.every(p=>sites.nearest(p.x,p.z).d>0)).toBe(true);
  expect(items.some(p=>p.key==="touge:left")).toBe(false);
});

test("Redwood sets its rest stops into sloping terrain without a slab",()=>{
  const slopes=setLevel(plan,1,.4,20),line=trace(slopes);
  const surface=ribbon(slopes,line,profile(slopes,line));
  const generated=worldDefaults("redwood"),design={...DEFAULT_DESIGN,world:"redwood" as const,generated,roadside:true};
  const sites=terrainSites(surface,generated.width,design),mesh=shapeTerrain(sites,generated);
  const sizes={...bank};
  for (const role of ["diner","shop","station"]) sizes["redwood_life:"+role]={size:[14,7.6,9],bottom:-1.6};
  for (const role of ["tenta","tentb","tentc"]) sizes["redwood_life:"+role]={size:[4,2,5],bottom:0};
  const buildings=scenery(sites,mesh,design,sizes).filter(p=>p.layer==="buildings");
  expect(buildings.some(p=>/diner|shop|station/.test(p.key))).toBe(true);
  expect(buildings.filter(p=>p.foundation)).toEqual([]);
});

test("Redwood shares the original giant and its detailed trunk, reserves clearings for stops and elk",()=>{
  const {all,group,distance,sample,sites}=landscape("redwood");
  const giants=group(/^tree\/redwood_[a-d]$/);
  expect(giants.length).toBeGreaterThan(100);
  expect(giants.every(p=>distance(p)>3 && distance(p)<=430 && p.scale>=58/80 && p.scale<=92/80)).toBe(true);
  const close=giants.filter(p=>distance(p)<62).map(({x,z,h,yaw,scale})=>[x,z,h,yaw,scale]);
  expect(close.length).toBeGreaterThan(10);
  expect(group(/^redwood:trunk/).map(({x,z,h,yaw,scale})=>[x,z,h,yaw,scale])).toEqual(close);
  expect(group(/^tree\/redwood_fern/).length).toBeGreaterThan(10);
  expect(group(/^redwood_life:(diner|station|shop|tent)/).length).toBeGreaterThan(0);
  expect(group(/^redwood_elk:/).length).toBeGreaterThan(1);
  expect(sample({hidden:["vegetation","animals"]})).toEqual(all.filter(p=>p.layer!=="vegetation" && p.layer!=="animals"));
  expect(sample({},275).length).toBeLessThanOrEqual(275);
  const runs=sites.streets!;
  expect(new Set(runs.map(s=>s.finish))).toEqual(new Set([0,1,2,3]));
  expect(runs.every(s=>s.at%16===0)).toBe(true);
});

test("Norway keeps the houses down by the road, trees below the bare tops and boulders off the verge",()=>{
  const {band,group,distance,ground}=landscape("norway");
  const homes=band(/^norway:(cottage|villa)/,5,60);
  expect(homes.length).toBeGreaterThan(8);
  expect(group(/^norway:church$/).length).toBeLessThanOrEqual(1);
  band(/^norway:barn$/,20,130);
  band(/^norway:boulders/,8,240);
  const trees=group(/^tree\/norway_/);
  expect(group(/^tree\/norway_birch$/).length).toBeGreaterThan(0);
  expect(trees.length).toBeGreaterThan(100);
  const soil={rock:0,meadow:0,forest:0,slope:0};
  for (const p of trees) {
    ground(p.x,p.z,soil);
    expect(soil.rock).toBeLessThanOrEqual(.14);
    expect(p.h).toBeLessThan(210);
    expect(distance(p)).toBeLessThanOrEqual(420);
  }
});

test("Norway fits its own lamps to the snowy banks and switches them independently",()=>{
  const generated=worldDefaults("norway"),design={...DEFAULT_DESIGN,world:"norway" as const,generated,roadside:true};
  const sites=terrainSites(road,generated.width,design),mesh=shapeTerrain(sites,generated);
  const items=scenery(sites,mesh,design,bank);
  const posts=items.filter(p=>p.key==="norway:lamppost");
  expect(posts.length).toBeGreaterThan(0);
  expect(posts.every(p=>p.layer==="lights" && sites.nearest(p.x,p.z).d>=1.8)).toBe(true);
  expect(scenery(sites,mesh,{...design,hidden:["lights"]},bank)).toEqual(items.filter(p=>p.layer!=="lights"));
});

test("Norway uses its fjord and winter asphalt on a banked route",()=>{
  const {mesh,group,ground,sites,sample,all}=landscape("norway");
  expect(mesh.sea).toBe(-5);
  const water=mesh.verges.find(v=>v.name==="norway_sea")!;
  expect(water.collision).toBe(false);
  expect(water.parts[0].material.name).toBe("norway_water");
  const boats=group(/^norway:(sjark|rowboat|buoy|ship)/);
  expect(boats.length).toBeGreaterThan(0);
  expect(boats.every(p=>p.h===mesh.sea && ground(p.x,p.z)!<p.h-1)).toBe(true);
  expect(sample({hidden:["props"]})).toEqual(all.filter(p=>p.layer!=="props"));
  const runs=sites.streets!;
  expect(new Set(runs.map(s=>s.finish))).toEqual(new Set([0,1,2,3]));
  expect(runs.every(s=>s.at%16===0)).toBe(true);
});

test("Ocean puts kelp on shallow reefs and turns a school together above the seabed",()=>{
  const {band,group,ground,sample}=landscape("ocean");
  band(/^ocean:kelp$/,50,100);
  band(/^ocean:spire$/,205,515);
  const fish=group(/^ocean:sardine$/);
  expect(fish.length).toBeGreaterThanOrEqual(36);
  expect(fish.length%36).toBe(0);
  expect(fish.slice(0,36).every(p=>p.yaw===fish[0].yaw && Math.hypot(p.x-fish[0].x,p.z-fish[0].z)<45)).toBe(true);
  expect(fish.every(p=>p.h>(ground(p.x,p.z) ?? 0)+5)).toBe(true);
  for (const limit of [157,325,403]) {
    const some=sample({},limit);
    expect(some.filter(p=>p.key==="ocean:sardine").length%36).toBe(0);
    expect(some.filter(p=>p.key==="ocean:shoal").length%14).toBe(0);
    expect(some.some(p=>p.key==="ocean:kelp")).toBe(true);
  }
});

for (const world of worldIds.filter(w=>w!=="alpine")) {
  test(world+" uses catalogued models, independent visibility and the existing memory budget",()=>{
    const {all,sample}=landscape(world);
    const keys=worldModels(world);
    expect(all.length).toBeGreaterThan(20);
    expect(all.every(p=>keys.has(p.key) && p.layer && p.scale>0 && Number.isFinite(p.x+p.h+p.z+p.scale+p.yaw))).toBe(true);
    const hidden=all[0].layer!;
    expect(sample({hidden:[hidden]})).toEqual(all.filter(p=>p.layer!==hidden));
    expect(sample({density:0})).toHaveLength(0);
    expect(sample({density:200},64).length).toBeLessThanOrEqual(64);
  });
}

test("extra prop density in a Morocco bay leaves the original boats their moorings",()=>{
  const {mesh,sites,design}=landscape("morocco");
  const models:ModelSizes={...bank,"medina:boat":{size:[6.4,5.34,2.26],bottom:-.31}};
  const radius=Math.hypot(6.4,2.26)/2;
  for (const seed of [1,2,3,4,5]) {
    const boats=(props:number)=>scenery(sites,mesh,{...design,seed,layerDensity:{props}},models)
      .filter(p=>p.key==="medina:boat");
    const regular=boats(100),more=boats(200);
    expect(more.length).toBeGreaterThan(regular.length);
    expect(more.slice(0,regular.length)).toEqual(regular);
    expect(more.every((p,i)=>more.slice(0,i).every(q=>Math.hypot(p.x-q.x,p.z-q.z)>=radius*(p.scale+q.scale)))).toBe(true);
  }
});

test("extra aircraft density keeps Space stations clear of the original landmarks",()=>{
  const {sample}=landscape("space");
  const size=(p:Placement)=>Math.max(...bank[p.key].size)*p.scale;
  const stations=sample({layerDensity:{aircraft:200}}).filter(p=>/^orbit\/(station|monolith)$/.test(p.key));
  expect(stations.length).toBeGreaterThan(2);
  for (const [i,p] of stations.entries()) for (const other of stations.slice(0,i))
    expect(Math.hypot(p.x-other.x,p.z-other.z)).toBeGreaterThanOrEqual(size(p)+size(other));
});
