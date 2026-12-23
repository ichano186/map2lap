import type {Placement} from "./scenery";
import {pick,placementRandom,type WorldScene} from "./scenerySites";

/** The open deck can be seen from below. On an existing landscape lift
 * low objects above the hillside by their full rotating radius. */
function airborne({ground,add,bank}:WorldScene,p:Placement) {
  const bed=ground(p.x,p.z);
  if (bed!==null) {
    const {size:[w,h,d],bottom}=bank[p.key];
    const radius=p.scale*Math.hypot(w/2,Math.max(-bottom,h+bottom),d/2);
    p.h=Math.max(p.h,bed+radius);
  }
  add(p);
}

/** One pair of silhouettes on short routes, then another sightline every 2.5 km.
 * Follow the deck's headings, checking the opposite bank even inside long circuits. */
function landmarks({settings,design,lanes,sites,roll,bank,left,add}:WorldScene) {
  const count=Math.ceil(Math.min(8,2+Math.floor(lanes[0].length/2500))*design.density/100);
  const taken:{x:number;z:number;size:number}[]=[];
  for (let i=0;i<count && left()>0;i++) {
    const key=i%2 ? "orbit/monolith" : "orbit/station",lane=lanes[i%2];
    for (let n=0;n<32;n++) {
      const p=lane.at(lane.length*(i+roll())/count,0);
      const yaw=p.yaw+(i%2 ? -1 : 1)*(Math.PI/2-.24-.37*roll());
      const distance=settings.scale*(1.8+1.9*roll()),size=distance*(.18+.1*roll());
      const x=p.x+distance*Math.sin(yaw),z=p.z+distance*Math.cos(yaw);
      if (sites.nearest(x,z).d<1.6*size || taken.some(t=>Math.hypot(x-t.x,z-t.z)<size+t.size)) continue;
      taken.push({x,z,size});
      const h=sites.nearest(p.x,p.z).h+distance*(.18+.11*roll());
      add({x,z,h,key,scale:size/Math.max(...bank[key].size),yaw,tilt:.62*(roll()-.5)});
      break;
    }
  }
}

/** Free space has no ground triangles to anchor objects. Use the local deck level
 * and the independent slope of each belt instead. Height zero leaves a flat band. */
export function orbit(scene:WorldScene) {
  const {settings,design,lanes,sites,bank,left}=scene;
  const add=(p:Placement)=>airborne(scene,p);
  // Changing the number of landmarks or rocks must leave each belt's centre,
  // tilt and existing population in place. Split the streams before sampling.
  const groups=Math.min(5,1+Math.floor(lanes[0].length/3500));
  const split=()=>placementRandom(scene.roll()*2**32);
  const ships=split(),belts=Array.from({length:groups},split);
  landmarks({...scene,add});
  for (let i=0;i<groups && left()>0;i++) {
    const roll=belts[i];
    const lane=lanes[1],p=lane.at(lane.length*(i+roll())/groups,0);
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw),origin=sites.nearest(p.x,p.z);
    const slope=.64*(roll()-.5);
    const count=Math.round((60+50*roll())*design.density/100);
    for (let j=0;j<count && left()>0;j++) {
      const across=(roll()-.5)*settings.scale*2;
      const ahead=(roll()-.5)*settings.scale*2;
      const x=p.x+across*s+ahead*c,z=p.z+across*c-ahead*s;
      const size=settings.scale*(.003+.041*roll()**4);
      // Leave space for the shipyards, the pit and return legs on every level.
      if (sites.nearest(x,z).d<120+size) continue;
      const jitter=Math.sqrt(-2*Math.log(1-roll()))*Math.cos(2*Math.PI*roll());
      const h=origin.h+settings.relief*(jitter+.38+slope*across/105);
      const key="orbit/rock"+(1+Math.floor(3*roll()));
      add({key,x,z,h,scale:size/Math.max(...bank[key].size),yaw:Math.PI*2*roll(),tilt:Math.PI*2*roll()});
    }
  }
  // The closer ships and fragments frame the deck even on sections too short
  // for a shipyard. The structure planner owns actual crossings over the road.
  const roles=["orbital:wheel","orbital:carrier","orbital:cradle","orbital:mirror","orbital:geode","orbital:debris"];
  const roll=ships;
  const count=Math.ceil((6+lanes[0].length/80)*design.density/100);
  for (let i=0;i<count && left()>0;i++) {
    const key=i<roles.length ? roles[i] : pick(roll,roles);
    const lane=lanes[i%2],scale=.38+.49*roll(),r=scale*Math.max(...bank[key].size);
    const p=lane.at(lane.length*roll(),settings.width+r+25+roll()*90);
    const {d,h}=sites.nearest(p.x,p.z);
    if (d<settings.width+r+14 || !scene.reserve(p.x,p.z,r*.6)) continue;
    add({...p,key,scale,h:h+80*(roll()-.4),tilt:.64*(roll()-.5)});
  }
}
