import {worlds} from "../designCatalog";
import {ease,field} from "./alpine";
import {besidePit,roadAt} from "./designCourse";
import {occupied} from "./designStructures";
import {SCENERY,treeKey} from "./sceneryCatalog";
import {band,house,kept,pick,plant,quota,range,type Site,type WorldScene} from "./scenerySites";
import {redwood as wood} from "./songRules.json";
import {glade} from "./terrainSkin";

type Stop=[string,number,number,number][];
const stops=Object.values(wood.stops) as Stop[];
const layers=SCENERY.redwood.layers;
const elk=layers.find(l=>l.kind==="pasture")!.keys;
const timber=layers.find(l=>l.keys.includes("redwood:stump"))!.keys;
const young=wood.young as [string,number,number,number][];
const giants=wood.giants as [string,number][];

function species<T extends [string,...number[]]>(choices:T[],value:number) {
  for (const choice of choices) if ((value-=choice.at(-1) as number)<0) return choice;
  return choices[choices.length-1];
}

/** Reuse the sockets of a whole Song rest stop. With a hand-drawn slope the
 * main building must fit first. Skip any outlying props on a second bend. */
function stop(scene:WorldScene,kit:Stop,{x,z,yaw}:Site) {
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const primary=kit.find(([role])=>["diner","shop","station","tenta"].includes(role))!;
  for (const row of [primary,...kit.filter(r=>r!==primary)]) {
    if (scene.left()<=0) break;
    const [role,u,v,turn]=row;
    const p={x:x+c*u+s*v,z:z-s*u+c*v,yaw:yaw+turn*Math.PI/180};
    // The Song builder levels the entire plot. Preserve hand-shaped slopes
    // and bridge only a small step below a building or a low tent platform.
    const platform=role.startsWith("tent") ? .3 : row===primary ? 1.5 : 0;
    if (!house(scene,"redwood_life:"+role,p,1,platform) && row===primary) return false;
  }
  return true;
}

/** Keep an elk group on a walkable patch, in front of the forest. */
function clearing(scene:WorldScene,p:Site) {
  const {ground,reserve,sites,roll,add}=scene;
  const {min,max,maxSlope}=worlds.redwood.herd!;
  const count=min+Math.floor((max-min+1)*roll());
  let n=0;
  for (let j=0;j<count*4 && n<count && scene.left()>0;j++) {
    const x=p.x+(roll()-.5)*31,z=p.z+(roll()-.5)*26,h=ground(x,z);
    if (h===null || sites.nearest(x,z).d<6) continue;
    const yaw=roll()*Math.PI*2,pad=range(ground,x,z,h,1.3,.55,yaw);
    if (!pad || pad.high-pad.low>maxSlope*2.6 || !reserve(x,z,1.6)) continue;
    const key=pick(roll,n ? elk.slice(0,3) : elk.slice(3));
    add({key,x,z,h,yaw,scale:.94+.12*roll(),shade:1.2});
    n++;
  }
}

/** The shares of the giants and of the young trees d metres beside the road, as in songredwood. The young ones take the place of the giants on the hills. Pure. */
const old=(d:number)=>kept(d,wood.thin)*(.8-.55*ease((d-wood.dense)/160));
const fresh=(d:number)=>kept(d,wood.thin)*(.16+.13*ease((d-wood.dense)/160));

/** A full tree and its detailed lower trunk have the same foot, turn and size.
 * The root disc, not the topmost branches, keeps neighbouring trees apart. */
function forest(scene:WorldScene) {
  const {roll,lanes,ground,settings,reserve,add,design,sites}=scene;
  const length=(lanes[0].length+lanes[1].length)/2,density=design.density/100;
  const near=quota(scene,.55);
  let index=0;
  function tree({x,z}:Site,d:number,share=1) {
    const scale=(wood.low+(wood.high-wood.low)*roll())/wood.height;
    const radius=wood.reach*scale,soil={slope:0,rock:0,meadow:0,forest:0};
    const h=ground(x,z,soil),close=d<wood.sleeves;
    if (h===null || soil.rock>.14 || soil.slope>wood.steepest || d<radius+2 || near.left()<(close ? 2 : 1)) return false;
    if (roll()<.94*glade(x,z,settings.seed)) return false;
    if (share<1 && roll()>=share) return true;
    if (!reserve(x,z,radius)) return false;
    const key=treeKey(species(giants,roll())[0]),yaw=roll()*Math.PI*2;
    const pose={x,z,h:h-.5,yaw,scale};
    add({...pose,key,shade:radius*1.6});
    if (close) add({...pose,key:"redwood:"+wood.trunks[index%wood.trunks.length]});
    index++;
    return true;
  }
  for (const lane of lanes) {
    for (let s=roll()*wood.row;s<lane.length && near.left()>1;s+=wood.row/density) {
      const p=lane.at(s,7+5*roll());
      tree(p,sites.nearest(p.x,p.z).d);
    }
  }
  // Estimate the usable strip from its length and breadth.
  const area=2*length*Math.min(settings.width,wood.far)*density;
  band(near,7,wood.far,Math.round(area/wood.grove**2),(p,d)=>tree(p,d,old(d)));
  const saplings=quota(scene,.6);
  band(saplings,9,wood.far+60,Math.round(area/wood.spacing**2),(p,d)=>{
    let [role,low,high]=species(young,roll());
    if (role==="alpine_firb" && d<wood.wholeTrunk) [role,low,high]=wood.nearFir as [string,number,number];
    const key=treeKey(role),{size,bottom}=scene.bank[key];
    return plant(saplings,key,p,(low+(high-low)*roll())/(size[1]+bottom),wood.steepest,
      fresh(d)+.22*kept(d,wood.thin)*glade(p.x,p.z,settings.seed));
  });
  // Drifted sword ferns cover the first twenty metres, at a 3.1 m pitch.
  band(scene,3,20,Math.round(2*length*9*density/3.1**2),(p,d)=>
    roll()<ease((field(p.x,p.z,27,settings.seed+9)-.3)/.3)*(1-d/34)
    && plant(scene,"tree/redwood_fern",p,.75+.7*roll(),wood.steepest));
}

/** The model runs along local X. Only use the arch on a gentle section with
 * room for both roots, outside the pits, neighbouring road arms and gates. */
function arch(scene:WorldScene,length:number) {
  const {sites,ground,roll,add,reserve}=scene;
  if (length<300 || scene.left()<2) return;
  for (let i=0;i<32;i++) {
    const s=90+(length-180)*roll();
    // The arch stands on both sides of the road, so the boxes on either side need the room.
    if (sites.course && (occupied(sites.course,s,1,30) || besidePit(sites.course.pit,s,30))) continue;
    const f=roadAt(sites.guide,s),a=roadAt(sites.guide,s-12),b=roadAt(sites.guide,s+12);
    if (sites.bridge?.[f.row] || sites.tunnel?.[f.row] || sites.course?.blocked?.(f.x,f.z)) continue;
    if (Math.hypot(a.right[0]-b.right[0],a.right[2]-b.right[2])>24/260 || Math.abs(b.h-a.h)>2.6) continue;
    const scale=Math.max(1,(Math.max(a.half,f.half,b.half)+3)/wood.opening);
    const yaw=Math.atan2(f.right[0],f.right[2]),c=Math.cos(yaw),sn=Math.sin(yaw);
    if (![-1,1].every(side=>{
      const x=f.x+13*side*scale*sn,z=f.z+13*side*scale*c;
      const h=ground(x,z);
      return h!==null && Math.abs(h-f.h)<2.6 && sites.nearest(x,z).d>4;
    })) continue;
    // The guard runs through the opening. Only the two roots occupy
    // ground, six metres each way along the road and out to 15 m across.
    const w=6*scale,d=(15-wood.opening)*scale/2,mid=15*scale-d;
    const roots=[-mid,mid].map(out=>({x:f.x+sn*out,z:f.z+c*out}));
    const box={c,s:sn,w,d},r=Math.hypot(w,d);
    if (!roots.every(({x,z})=>reserve.free(x,z,r,box))) continue;
    for (const {x,z} of roots) reserve(x,z,r,box);
    const pose={x:f.x,z:f.z,h:f.h,yaw};
    add({...pose,key:roll()<.5 ? "redwood:arch" : "redwood:archb",scale});
    add({...pose,key:"tree/redwood_crown",h:f.h-.3,scale:scale*wood.archTree/wood.height});
    return;
  }
}

/** Song stop layouts follow the two verges. Reserve the clearings and fallen
 * timber before filling the spare land with forest. */
export function redwood(scene:WorldScene) {
  const {roll,lanes,design,sites}=scene,length=sites.guide.at(-1)!.s;
  const count=Math.ceil(length*design.density/(100*wood.gap[0]));
  const places=quota(scene,.15),first=Math.floor(roll()*stops.length);
  for (let i=0;i<count && places.left()>0;i++) {
    if (roll()>design.density/100) continue;
    const lane=lanes[i%2];
    for (let j=0;j<15;j++) {
      const p=lane.at((i+.15+.7*roll())*lane.length/count,3);
      if (stop(places,stops[(first+i)%stops.length],p)) break;
    }
    clearing(places,lanes[1-i%2].at((i+.5)*lanes[1-i%2].length/count,28));
  }
  if (roll()<design.density/100) arch(scene,length);
  const logs=quota(scene,.08);
  band(logs,10,75,Math.round(length*design.density/3200),p=>house(logs,pick(roll,timber),p,.8+.35*roll()));
  forest(scene);
}
