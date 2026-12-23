import {worlds,type Kind,type SongDesign} from "../designCatalog";
import {alpineScenery} from "./alpineScenery";
import {isEarth} from "./landscape";
import {marketFittings} from "./medinaScenery";
import {norway} from "./norwayScenery";
import {ocean} from "./oceanScenery";
import {orbit} from "./orbitScenery";
import {outcrop,planetScenery} from "./planetScenery";
import {redwood} from "./redwoodScenery";
import {SCENERY,type Layer} from "./sceneryCatalog";
import type {Placement} from "./scenery";
import {frontage,house,pick,placementRandom,quota,range,type WorldScene} from "./scenerySites";
import {lawn} from "./terrainSkin";
import {touge} from "./tougeScenery";
import {coastalForest,town} from "./townScenery";
import {markets} from "./vergePlan";

interface Profile {
  plan:(scene:WorldScene,sea?:number)=>void;
  shared:Kind[];
  fitted?:Set<string>;
}

const city:Profile={plan:town,shared:["verge"]};
const coast:Profile={plan:coastalForest,shared:["front","building","pasture","verge","stone"]};
const planet:Profile={plan:planetScenery,shared:["verge"]};

// A new catalogue needs no entry here. Only kits with their own arrangements
// replace some of the standard layers. Each arrangement owns its models once.
const profiles:Partial<Record<SongDesign,Profile>>={
  alpine:{plan:scene=>alpineScenery(scene,scene.roll,scene.left()),shared:["air"]},
  city,favelas:city,jungle:city,
  morocco:{...city,fitted:marketFittings},
  halong:coast,amalfi:coast,
  norway:{plan:norway,shared:["verge"]},
  touge:{plan:touge,shared:[]},redwood:{plan:redwood,shared:["verge"]},
  ice:planet,desert:planet,lava:planet,alien:planet,
  ocean:{plan:ocean,shared:["verge"]},
  space:{plan:scene=>orbit({...scene,roll:placementRandom(scene.design.seed+scene.settings.seed*521)}),shared:[]},
};

/** Share each settlement between the two kerbs, the houses behind them and
 * the overhead structures. Leave a view of the countryside between towns. */
function settlement(scene:WorldScene,layer:Layer) {
  const {bank,lanes,roll,design,sites}=scene;
  const front=layer.kind==="front",density=design.density/100;
  const zones=markets(sites.guide.at(-1)!.s);
  for (const zone of zones) for (const lane of lanes) {
    const start=lane.station(zone.start),end=lane.station(zone.end);
    // Behind the shopfronts the next row begins one house and a garden back.
    const step=layer.spacing/Math.sqrt(Math.max(1,density));
    const rows=front ? 1 : Math.max(1,Math.floor(Math.min(150,sites.width)/step));
    for (let j=0;j<rows && scene.left()>0;j++) {
      let s=start+roll()*Math.min(step,(end-start)/2);
      while (s<end && scene.left()>0) {
        const key=pick(roll,layer.keys),scale=layer.scale*(.91+.18*roll());
        const [w,,d]=bank[key].size,width=w*scale;
        if (s+width>end) break;
        const back=front ? 4 : 24+step*(j+.5*roll());
        const p=frontage(lane,s,width,back+d*scale/2);
        if (p && roll()<density) house(scene,key,p,scale);
        s+=Math.max(width+.5,step*(.8+.4*roll()));
      }
    }
  }
}

/** Keep grazing animals together on walkable patches. */
function herd(scene:WorldScene,p:Placement,radius:number) {
  const {ground,sites,reserve,add,design,roll}=scene;
  const {min,max,maxSlope}=worlds[design.world].herd!;
  const n=min+Math.floor(roll()*(max-min+1));
  for (let j=0;j<n && scene.left()>0;j++) {
    const x=p.x+18*(roll()-.5),z=p.z+18*(roll()-.5),h=ground(x,z);
    if (h===null || sites.nearest(x,z).d<radius+2) continue;
    const pad=range(ground,x,z,h,radius,radius,p.yaw);
    if (pad && pad.high-pad.low<maxSlope*2*radius && reserve(x,z,radius)) {
      add({...p,x,z,h,yaw:roll()*Math.PI*2,shade:radius});
    }
  }
}

/** Test one trunk per jittered cell. The same soil field that colours the
 * ground opens clearings and keeps trees off the exposed rock. */
function woodland(scene:WorldScene,{keys,scale,spacing}:Layer) {
  const {sites,ground,bank,design,roll,reserve,add}=scene;
  const {x0,x1,z0,z1}=sites.bounds;
  const pitch=Math.max(spacing/Math.sqrt(design.density/100),Math.sqrt((x1-x0)*(z1-z0)/(4*scene.left())));
  const soil={rock:0,meadow:0,forest:0,slope:0},masked=isEarth(design.world);
  for (let a=x0;a<x1 && scene.left()>0;a+=pitch) for (let b=z0;b<z1 && scene.left()>0;b+=pitch) {
    const x=a+pitch*roll(),z=b+pitch*roll(),h=ground(x,z,soil);
    if (h===null || soil.slope>1) continue;
    // A single ground texture has no forest channel. Use the same clearings
    // and setback as the woodland behind a circuit's grass verge.
    const distance=sites.nearest(x,z).d;
    const cover=masked ? soil.forest : lawn(x,z,distance,soil.slope,scene.settings.seed)[3];
    if (roll()>=cover) continue;
    const key=pick(roll,keys),[w,,d]=bank[key].size,size=scale*(.7+.62*roll());
    const r=Math.max(w,d)*size/2;
    if (distance<r+2 || !reserve(x,z,.6*r)) continue;
    add({key,x,z,h,scale:size,yaw:2*Math.PI*roll(),shade:r*.89});
  }
}

/** Loose roadside fittings follow their own kerb. Rocks, herds and airborne
 * objects need a clear patch of the actual landscape below the whole model. */
function scatter(scene:WorldScene,{kind,keys,scale:base}:Layer,count:number) {
  const {sites,lanes,ground,bank,roll,add,reserve}=scene;
  const {x0,x1,z0,z1}=sites.bounds;
  const along=kind==="verge";
  for (let i=0;i<count*(along ? 3 : 1) && scene.left()>0;i++) {
    const key=pick(roll,keys),{size:[width,,depth],bottom}=bank[key];
    const scale=base*(along ? .91+.18*roll() : .7+.62*roll());
    const radius=.5*Math.hypot(width,depth)*scale;
    const lane=lanes[i%2];
    const p=along ? lane.at(lane.length*roll(),radius+2.6+roll()) :
      {x:x0+(x1-x0)*roll(),z:z0+(z1-z0)*roll(),yaw:2*Math.PI*roll()};
    if (kind==="stone") { outcrop(scene,key,p,scale); continue; }
    const {x,z,yaw}=p,h=ground(x,z);
    if (h===null || sites.nearest(x,z).d<radius+2) continue;
    const item={x,z,yaw,h,scale,key};
    if (kind==="pasture") { herd(scene,item,radius); continue; }
    const pad=range(ground,x,z,h,width*scale/2,depth*scale/2,yaw);
    if (!pad) continue;
    if (kind==="air") {
      if (reserve(x,z,radius)) add({...item,h:pad.high+16+26*roll()-bottom*scale});
    } else {
      const rise=pad.high-pad.low;
      if (rise>Math.max(1.9,-bottom*scale*.75) || !reserve(x,z,radius)) continue;
      add({...item,h:pad.high,shade:radius,foundation:rise> -bottom*scale ? rise+.3 : undefined});
    }
  }
}

/** Choose the layout from the design, independently of who shaped the ground.
 * A custom arrangement gets the unused places of the shared layers as well. */
export function populate(scene:WorldScene,sea?:number) {
  const {design:{world,seed,density},sites,lanes}=scene,profile=profiles[world];
  const {x0,x1,z0,z1}=sites.bounds;
  const layers=SCENERY[world].layers.flatMap((layer,index)=>{
    const {kind,spacing}=layer;
    if (profile && !profile.shared.includes(kind)) return [];
    const fitted=profile?.fitted;
    const keys=fitted ? layer.keys.filter(k=>!fitted.has(k)) : layer.keys;
    if (!keys.length) return [];
    const along=kind==="front" || kind==="verge";
    const count=along ? (lanes[0].length+lanes[1].length)/spacing : (x1-x0)*(z1-z0)/spacing**2;
    const requested=Math.ceil(count*density/100*keys.length/layer.keys.length)*(kind==="pasture" ? 10 : 1);
    return [{layer:{...layer,keys},index,requested}];
  });
  const shared=profile ? quota(scene,.25) : scene;
  const total=layers.reduce((n,l)=>n+l.requested,0);
  const ratio=Math.min(1,shared.left()/Math.max(1,total));
  for (const {layer,index,requested} of layers) {
    const amount=Math.ceil(requested*ratio);
    if (!amount || shared.left()<=0) continue;
    let remaining=amount;
    const group={...scene,roll:placementRandom(seed+index*521),
      left:()=>Math.min(shared.left(),remaining),
      add:(p:Placement)=>{if (remaining>0 && shared.left()>0) { scene.add(p); remaining--; }},
    };
    if (layer.kind==="grove") woodland(group,layer);
    else if (layer.kind==="front" || layer.kind==="building") settlement(group,layer);
    else scatter(group,layer,layer.kind==="pasture" ? Math.ceil(amount/10) : amount);
  }
  if (scene.left()>0) profile?.plan(scene,sea);
}
