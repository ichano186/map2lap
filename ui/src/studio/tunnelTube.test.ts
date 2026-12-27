import {expect, test} from "bun:test";
import {setStructure, ROOF} from "./bridges";
import {DEFAULT_DESIGN} from "./fastDesign";
import {DEFAULT_TERRAIN, worldDefaults} from "./landscape";
import {add, blank, trace, type Layout} from "./layout";
import {profile} from "./profile";
import {CLEAR, ribbon} from "./road";
import {terrainSampler} from "./scenery";
import {shapeTerrain, terrainSites} from "./terrain";

function tube(length: number): Layout {
  const plan = add({...blank(), width: 10}, [-20, 0, length, length+20].map(x => ({x, y: 0})));
  return setStructure(plan, 1, "tunnel");
}

function ground(plan: Layout) {
  const path = trace(plan), road = ribbon(plan, path, profile(plan, path));
  const options = plan.fastDesign?.generated ?? DEFAULT_TERRAIN;
  const sites = terrainSites(road, options.width, plan.fastDesign, plan.sculpt);
  const land = shapeTerrain(sites, options);
  return terrainSampler({positions: land.positions, triangles: land.triangles.subarray(0, land.bedStart)});
}

for (const length of [8, 44]) test(`soil starts at both portal frames of a ${length} m tunnel`, () => {
  const plain = tube(length);
  const design = {...DEFAULT_DESIGN, world: "halong" as const, generated: worldDefaults("halong")};
  for (const plan of [plain, {...plain, fastDesign: design}]) {
    const at = ground(plan);
    for (const z of [-5, -2, 0, 2, 5]) {
      expect(at(-.5, z*.9)).toBeNull();
      expect(at(length+.5, z*.9)).toBeNull();
      for (let x=.65; x<length-.6; x+=.25) expect(at(x, z)).toBeGreaterThan(CLEAR+ROOF);
    }
  }
});
