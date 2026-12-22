import {rainforest} from "../designCatalog";
import {field} from "./alpine";
import {band,pick,plant,population,quota,type WorldScene} from "./scenerySites";
import {planetField} from "./worldRelief";

// Songjungle's whole-lap limits, growth bands in metres and maximum size. Trees
// on distant hills have fewer branches. The nearest patches have separate blooms.
const habitats=[
  ["banyan",45,92,158,1.13,"glade"], ["flame",51,84,155,1.12,"fringe"],
  ["screw",38,69,103,1.22,"glade"], ["fan",54,73,126,1.16,"fringe"],
  ["bloom",46,78,141,1.26,"flowers"], ["bamboo",150,72,152,1.19,"bamboo"],
  ["monstera",115,62,97,1.24,"fringe"], ["fern",138,62,92,1.46,"glade"],
  ["rosette",105,61,87,1.36,"glade"], ["orchid",300,60,88,1.04,"orchid"],
  ["ginger",300,62,93,1.12,"ginger"], ["grass",1900,57,96,1.14,"grass"],
  ["canopy",980,77,177,1.29,"canopy"], ["grove",2400,156,520,1.13,"forest"],
] as const;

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
  for (const [name,count,low,high,size,kind] of habitats) {
    const key="jungle:"+name;
    // Keep room for the tree line when dense grass exhausts a small preview.
    const group=kind==="forest" ? scene : quota(scene,kind==="grass" ? .33 : .5);
    band(group,low,high,population(scene,count),(p,d)=>{
      const woods=outer(p.x,p.z),flowers=4*field(p.x,p.z,37,settings.seed+45)-2;
      const visible={glade:woods<.64,fringe:woods>-.58,forest:woods>.08,
        flowers:flowers>.35,bamboo:woods>.08 && flowers<0,orchid:flowers>.95,
        ginger:flowers<-.92,grass:flowers<.89,canopy:woods>-1.6};
      if (!visible[kind]) return false;
      const scale=size*(.58+.42*roll()),[w,,depth]=bank[key].size;
      if (d<50+scale*Math.max(w,depth)/2) return false;
      return plant(group,key,p,scale,kind==="forest" ? .98 : .72);
    });
  }
}
