import {expect, test} from "bun:test";
import {designKey, DESIGN_GROUPS, SONG_DESIGNS} from "../musicSettings";
import catalog from "../../../assets/music/designs.json";
import {worlds} from "../designCatalog";
import {add,blank,trace} from "./layout";
import {profile} from "./profile";
import {ribbon} from "./road";
import {designCourse} from "./designCourse";
import {designLayers, layerLabel} from "./designLayers";
import {railOptions, SCENERY, worldModels} from "./sceneryCatalog";
import {effect} from "./designEffects";
import {panorama} from "./terrainPalette";

test("the Song and Studio choosers cover the shared designs exactly once",()=>{
  expect(DESIGN_GROUPS.map(g=>g.label)).toEqual(["Space","Earth"]);
  expect(SONG_DESIGNS).toEqual(expect.arrayContaining([
    "Alpine","Amalfi","Favelas","Grand Prix","Ha Long","Morocco","Norway","Redwood","Touge","Alien","City","Desert","Ice","Jungle","Lava","Ocean","Space",
  ]));
  expect(Object.keys(worlds)).toEqual(SONG_DESIGNS.map(designKey));
  for (const name of SONG_DESIGNS) {
    const id=designKey(name),world=worlds[id];
    const {scenery,roadside,models}=designLayers(id);
    expect(world.name).toBe(name);
    expect(panorama(id) ?? null).toBe(world.sky);
    expect(roadside.includes("tunnels")).toBe(world.structures.type!=="none");
    for (const {keys} of SCENERY[id].layers) for (const key of keys) {
      expect(scenery).toContain(models.get(key)!);
      expect(worldModels(id).has(key)).toBe(true);
    }
    for (const key of railOptions(id).flat()) expect(worldModels(id).has(key)).toBe(true);
  }
  expect(layerLabel("space","tunnels")).toBe("Shipyards");
  expect(layerLabel("ocean","tunnels")).toBe("Aquarium");
  expect(railOptions("alien").map(a=>a[0])).toEqual(["barriers:alien_crystals_1","barriers:alien_growth_1"]);
});

test("the Studio span planner honours the shared maximum bay count",()=>{
  const plan=add(blank(),[{x:0,y:0},{x:2400,y:0}]),path=trace(plan);
  const road=ribbon(plan,path,profile(plan,path));
  const {tunnel}=catalog.course,original=tunnel.maxBays;
  try {
    tunnel.maxBays=8;
    const {spans}=designCourse(road.parts[0].rows,true,()=>({d:1e4,h:0}),"ice");
    expect(spans[0].bays).toBe(8);
  } finally {
    tunnel.maxBays=original;
  }
});

test("desert includes every authored cactus as vegetation, without glow duplicates",()=>{
  const models=worldModels("desert"),{models:labels}=designLayers("desert");
  const cacti=[...models].filter(key=>key.startsWith("runoff:desert_cactus_"));
  expect(cacti).toEqual([1,2,3,4].map(n=>"runoff:desert_cactus_"+n));
  for (const key of cacti) expect(labels.get(key)).toBe("vegetation");
  expect([...models].some(k=>k.endsWith("_glow"))).toBe(false);
});

test("every declared light and animation belongs to a model available offline",()=>{
  const keys=new Set(SONG_DESIGNS.flatMap(label=>[...worldModels(designKey(label))]));
  for (const {models} of catalog.modelEffects) for (const key of models) expect(keys).toContain(key);
  for (const key of keys) {
    const fx=effect(key);
    if(fx?.motion) expect(fx.motion.length).toBe(9);
    if(fx?.light) expect(fx.light.length).toBe(5);
  }
  expect(effect("wasteland:beam")?.motion).toEqual([2,8,0,0,0,0,-.5075,2.015,1]);
  expect(effect("alpine_balloon")?.motion?.[1]).toBe(24);
  expect(effect("streets:medina_post")?.light).toEqual([5.7,3.8,2.1,.9,24]);
});
