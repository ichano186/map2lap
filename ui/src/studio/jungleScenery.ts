import {rainforest} from "../designCatalog";
import {field} from "./alpine";
import {band,pick,plant,population,quota,type WorldScene} from "./scenerySites";
import {planetField} from "./worldRelief";

import {jungle as habitats} from "./songRules.json";

/** Plants in the village clearings follow the road. Beyond it, the two growth
 * fields break up the forest into shaded patches, flower beds and glades. */
export function jungle(scene:WorldScene) {
  const {roll,settings,bank}=scene,outer=planetField(settings);
  const village=quota(scene,.2);
  const back=Object.entries(rainforest.backRow);
  band(village,18,42,population(scene,340),p=>{
    const [role,height]=pick(roll,back),key="rainforest:"+role;
    return plant(scene,key,p,height/bank[key].size[1]*(.77+.52*roll()),.65);
  });
  // An irregular fringe between the houses and the canopy. Only the bigger
  // trees reach out of the thickets and keep their full scale.
  for (const [roles,count,low,high,size] of [
    [["fringe","heliconia","thicket"],380,16,50,.75],
    [["palm","treefern","areca"],245,21,68,.85],
    [["kapok","kapok_fork","kapok_wide","raintree"],120,42,110,1],
  ] as const) {
    band(village,low,high,population(scene,count),p=>
      plant(village,"rainforest:"+pick(roll,roles),p,size*(.6+.4*roll()),.85));
  }
  for (const {role,count,low,high,size,conditions,density} of habitats) {
    const key="jungle:"+role,forest=role==="grove" || role==="ridge";
    // Keep room for the tree line when dense grass exhausts a small preview.
    const group=forest ? scene : quota(scene,role==="grass" ? .33 : .5);
    // A very narrow landscape can expose only a sliver of the species' range.
    // Count available 5 m terrain cells on both sides before applying its density.
    const cells=(scene.lanes[0].length+scene.lanes[1].length)*Math.max(0,Math.min(high,settings.width)-low)/25;
    band(group,low,high,population(scene,Math.min(count,Math.ceil(density*cells))),(p,d)=>{
      const woods=outer(p.x,p.z),flowers=4*field(p.x,p.z,37,settings.seed+45)-2;
      for (const [field,op,value] of conditions) {
        const sample=field==="woods" ? woods : flowers;
        if (op===">" ? sample<=+value : sample>=+value) return false;
      }
      const scale=size*(.58+.42*roll()),[w,,depth]=bank[key].size;
      if (d<50+scale*Math.max(w,depth)/2) return false;
      return plant(group,key,p,scale,forest ? .98 : .72);
    });
  }
}
