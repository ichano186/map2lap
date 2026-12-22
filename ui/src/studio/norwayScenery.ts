import {field} from "./alpine";
import {rocks} from "./planetScenery";
import {band,frontage,house,pick,plant,population,quota,type WorldScene} from "./scenerySites";
import {SCENERY} from "./sceneryCatalog";

/** Short rows of wooden houses along both verges, with open snow between the hamlets.
 * One church stands behind the houses and the barns stand alone in the fields. */
function hamlets(scene:WorldScene) {
  const {lanes,bank,design,roll}=scene;
  const fronts=SCENERY.norway.layers.find(l=>l.kind==="front")!.keys;
  const density=design.density/100;
  for (const lane of lanes) {
    let s=30+60*roll(),row=2+Math.floor(3*roll());
    while (s<lane.length && scene.left()>0) {
      const key=pick(roll,fronts),[w,,d]=bank[key].size;
      const p=frontage(lane,s,w,d/2+7+4*roll());
      if (p && roll()<density) house(scene,key,{...p,yaw:p.yaw+.24*(roll()-.5)});
      s+=w+7+9*roll();
      if (--row<=0) {
        row=2+Math.floor(4*roll());
        s+=(130+190*roll())/Math.max(.5,density);
      }
    }
  }
  if (roll()<density) band(scene,32,95,1,p=>house(scene,"norway:church",p));
  band(scene,28,125,population(scene,14),p=>house(scene,"norway:barn",p));
}

/** Spruce groves up to the tree line of songnorwaytrees, 210 m over the road and 420 m from it.
 * Woods and open snow alternate over a few hundred metres, thinning out towards the top. */
function woods(scene:WorldScene) {
  const {sites,ground,roll,settings,bank}=scene;
  band(scene,14,420,population(scene,2600),p=>{
    const h=ground(p.x,p.z);
    if (h===null) return false;
    const above=h-(sites.coast?.sea ?? sites.nearest(p.x,p.z).h);
    const grove=field(p.x,p.z,170,settings.seed+50)+.35*(field(p.x,p.z,38,settings.seed+51)-.5);
    if (above>200 || grove<.47+.2*roll() || roll()>(200-above)/90) return false;
    // The exposed hollows and high slopes carry birch. Tree heights in metres
    // follow songnorwaytrees.trees and shrink at the tree line.
    const spruce=field(p.x,p.z,240,settings.seed+56)+.6*(roll()-.5)>.52+.25*Math.max(0,(above-90)/90);
    const role=spruce ? (roll()<.38 ? "spruceb" : "spruce") : "birch";
    const key="tree/norway_"+role,{size,bottom}=bank[key];
    const height=role==="spruce" ? 8+6*roll() : role==="spruceb" ? 3.2+3.3*roll() : 3.6+3.8*roll();
    return plant(scene,key,p,height*(1-.35*Math.max(0,above-60)/140)/(size[1]+bottom),.8);
  });
}

/** Homes first, then boulders and stone men. The trees take whatever room is left. */
export function norway(scene:WorldScene) {
  hamlets(quota(scene,.25));
  const stones=quota(scene,.2);
  for (const i of [0,1,2]) rocks(stones,"norway:boulders"+i,[60,12,230,1.5]);
  rocks(stones,"norway:cairn",[8,20,200,1.5]);
  woods(scene);
}
