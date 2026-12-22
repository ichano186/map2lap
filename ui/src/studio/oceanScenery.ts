import {aquarium} from "../designCatalog";
import {rocks} from "./planetScenery";
import {SCENERY} from "./sceneryCatalog";
import {band,plant,population,quota,type WorldScene} from "./scenerySites";
import type {Placement} from "./scenery";

// Songocean's reef in order of depth. Tall spires are beyond the shallow
// garden. The last four models are the remains of the undersea installations.
const reef=[
  ["spire",34,205,515,1.94],["buttress",23,158,335,1.7],
  ["kelp",215,51,99,1.44],["seagrass",140,50,78,1.35],["sponge",42,55,93,1.6],
  ["coral",136,50,94,1.5],["buoys",15,50,86,1.5],["pipes",18,50,79,1.65],
  ["cable",17,50,89,1.3],["container",12,50,83,1.26],
] as const;

/** Three staggered ranks of reef fish, or the inside of a five metre bait
 * ball for sardines, expressed in the shared heading of the school. Pure. */
function formation(i:number,members:number,ball:boolean,roll:()=>number) {
  if (ball) {
    const a=roll()*Math.PI*2,t=2*roll()-1,r=5*Math.cbrt(roll()),s=r*Math.sqrt(1-t*t);
    return {ahead:Math.cos(a)*s,side:Math.sin(a)*s,lift:t*r};
  }
  const rank=Math.floor(i/6),column=i%6;
  return members===1 ? {ahead:0,side:0,lift:0} : {
    ahead:(column-2.5)*6+rank*2+1.4*(roll()-.5),side:(rank-1)*3.2+roll()-.5,lift:4*roll()-2,
  };
}

/** Lift a whole school together above the highest bank or seabed it spans.
 * Leave a third of the schools above the glass and clear of the pit buildings. */
function swimmers(scene:WorldScene) {
  const {bank,roll,ground,sites,lanes,add}=scene;
  for (const [role,[count,members,size,radius]] of Object.entries(aquarium.swimmers)) {
    const key="ocean:"+role,ball=role==="sardine",n=population(scene,count);
    const {size:[w,,depth],bottom}=bank[key];
    const spread=ball ? 5 : members>1 ? 21 : 0;
    const reach=radius+spread+Math.hypot(w,depth)*size/2;
    for (let j=0;j<n && scene.left()>=members;j++) {
      const overhead=j<Math.floor(n/3),lane=lanes[j%2];
      const low=Math.min(145,50+reach);
      const p=lane.at(lane.length*roll(),overhead ? 12*roll()-5 : low+(146-low)*roll());
      if (!overhead && sites.nearest(p.x,p.z).d<low) continue;
      const yaw=2*Math.PI*roll(),c=Math.cos(yaw),s=Math.sin(yaw);
      const group:Placement[]=[];
      let floor=-Infinity;
      for (let i=0;i<members;i++) {
        const {ahead,side,lift}=formation(i,members,ball,roll);
        const x=p.x+c*ahead+s*side,z=p.z-s*ahead+c*side;
        const {d,h}=sites.nearest(x,z),bed=ground(x,z);
        if (!overhead && bed===null) break;
        // The tall buildings and glass cover only the immediate road corridor.
        const level=overhead || d<35 ? Math.max(h,bed ?? h)+35 : bed!;
        floor=Math.max(floor,level-lift);
        group.push({key,x,z,h:lift,scale:size*(.58+.42*roll()),yaw});
      }
      if (group.length!==members) continue;
      const height=floor+14+20*roll()+size*Math.max(0,-bottom);
      for (const fish of group) add({...fish,h:height+fish.h});
    }
  }
}

export function ocean(scene:WorldScene) {
  const garden=quota(scene,.55),debris=SCENERY.ocean.layers.find(l=>l.kind==="building")!;
  for (const [role,count,near,far,size] of reef) {
    const key="ocean:"+role;
    if (role==="kelp" || role==="seagrass") {
      band(quota(garden,.55),near,far,population(scene,count),p=>plant(garden,key,p,size*(.58+.42*scene.roll()),.75));
    } else rocks(quota(garden,.34),key,[count,near,far,size]);
  }
  for (const key of debris.keys) rocks(garden,key,[6,54,180,.94],true);
  band(garden,47,145,population(scene,50),p=>{
    const h=scene.ground(p.x,p.z);
    if (h===null) return false;
    scene.add({...p,key:"ocean:bubble",h:h+24*scene.roll(),scale:.5+scene.roll()});
    return true;
  });
  swimmers(scene);
}
