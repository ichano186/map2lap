import {medina} from "../designCatalog";
import {markets} from "./vergePlan";
import {SCENERY} from "./sceneryCatalog";
import {frontage,house,pick,plant,quota,range,type Site,type WorldScene} from "./scenerySites";

type Lane=WorldScene["lanes"][number];

// These props occupy bays in the souk, including the gardens between shops.
export const marketFittings=new Set([...medina.stalls.map(k=>"souk:"+k),"souk:flowers","souk:fountain","medina:lantern"]);

/** A pair of narrow stalls shares one 11.6 m shop bay. Check the corners on the
 * actual path, especially on the inside of a tight bend or at an apron taper. */
function stalls(scene:WorldScene,{x,z,yaw}:Site) {
  const {bank,roll,ground,sites,reserve,add}=scene;
  const c=Math.cos(yaw),s=Math.sin(yaw);
  for (const a of [-2.64,2.64]) {
    if (scene.left()<=0) break;
    const key="souk:"+pick(roll,medina.stalls);
    const [w,,d]=bank[key].size,u=x+a*c+4.6*s,v=z-a*s+4.6*c;
    const h=ground(u,v);
    if (h===null) continue;
    const pad=range(ground,u,v,h,w/2,d/2,yaw,2.5,(a,b)=>sites.nearest(a,b).d>=2);
    // Keep an upright counter and shelter on cross-slopes. The cloth skirt
    // can cover a small drop, but keep the legs of both ends on solid ground.
    const left=ground(u-c*w/2,v+s*w/2),right=ground(u+c*w/2,v-s*w/2);
    if (!pad || left===null || right===null || pad.high-pad.low>.4) continue;
    const radius=Math.hypot(w,d)/2;
    if (reserve(u,v,radius,{w:w/2,d:d/2,c,s})) {
      add({x:u,z:v,h:h-.04,yaw,scale:1,tilt:Math.atan2(right-left,w),key,shade:radius});
    }
  }
}

/** Streets have warm and cool quarters. Remember the last five bays, align the
 * stalls with their own facade and leave two adjacent plots open for a garden. */
function market(scene:WorldScene,lane:Lane,start:number,end:number,cool:boolean) {
  const {bank,roll,design}=scene;
  const keys=(cool ? medina.cool : medina.warm).map(k=>"medina:"+k),recent:string[]=[];
  for (let i=0,s=start;s+11.6<end && scene.left()>0;i++,s+=11.6) {
    if (roll()>=design.density/100) continue;
    const foot=frontage(lane,s,11.6,0);
    if (!foot) continue;
    const {x,z,yaw}=foot;
    const c=Math.cos(yaw),sn=Math.sin(yaw);
    const at=(d:number,along=0)=>({x:x+sn*d+c*along,z:z+c*d-sn*along,yaw});
    if (i%3===0) house(scene,"medina:lantern",at(2.9,-4.1));
    if (i%13===6 || i%13===7) {
      // The 5.26 m basin takes a grade of at most 4.5% across its plinth.
      // A sloping garden gets a date palm instead, as in songmorocco.
      if (i%13!==6 || !house(scene,"souk:fountain",at(5.8),.88,.24)) {
        const key=i%13===6 ? "tree/atlas_date" : "tree/atlas_dateb";
        plant(scene,key,at(10),.8+.28*roll(),.32);
      }
    } else {
      const key=pick(roll,keys.filter(k=>!recent.includes(k)));
      if (house(scene,key,at(7+bank[key].size[2]/2))) {
        recent.push(key);
        if (recent.length>5) recent.shift();
        if (i%11>=2 && i%11<=6 || i%11===9) stalls(scene,foot);
        else house(scene,"souk:flowers",at(3.8),1,.16);
      }
    }
    const back=i%9===0 ? "medina:riad" : pick(roll,keys);
    house(scene,back,at(23+8*roll()));
  }
}

/** Five staggered rows of date palms and olive trees near the approach
 * and in a separate 320 m grove each 1.62 km, as in songmorocco._groves. */
function groves(scene:WorldScene,lane:Lane,side:number,zones:ReturnType<typeof markets>) {
  const {roll,design,sites}=scene,pit=sites.course?.pit;
  let zone=0;
  for (let s=3;s<lane.length-3 && scene.left()>0;s+=6) {
    const {at}=lane.at(s,0);
    if (side && pit && at>=pit.start && at<=pit.end) continue;
    while (zone<zones.length && at>zones[zone].end+15) zone++;
    const ahead=(zones[zone]?.start ?? Infinity)-at;
    if (ahead<15 || ahead>170 && (at+(side ? 115 : -115)+1620)%1620>=320) continue;
    for (const d of [7,12,18,26,34]) {
      if (scene.left()<=0 || roll()>.79*design.density/100) continue;
      const p=lane.at(s+4*roll()-2,d+3*roll()-1.5);
      const key=pick(roll,["tree/atlas_date","tree/atlas_dateb","tree/olive","tree/dry_shrub"]);
      plant(scene,key,p,.76+.42*roll(),.32);
    }
  }
}

const homes=SCENERY.morocco.layers.find(l=>l.kind==="building" && l.keys.includes("medina:adobe0"))!.keys
  .filter(k=>k.startsWith("medina:adobe"));

/** Look for a high buildable kasbah, then step rows of adobe homes down its bench. */
function village(scene:WorldScene,lane:Lane,s:number) {
  const {ground,roll,settings}=scene;
  if (scene.left()<=0 || roll()>scene.design.density/100) return;
  const candidates:{p:Site;h:number}[]=[];
  for (let d=92;d<Math.min(256,settings.width);d+=14) for (let i=-65;i<=65;i+=26) {
    if (s+i<0 || s+i>lane.length) continue;
    const p=lane.at(s+i,d),h=ground(p.x,p.z);
    if (h!==null && scene.sites.nearest(p.x,p.z).d>=90) candidates.push({p,h});
  }
  candidates.sort((a,b)=>b.h-a.h);
  const top=candidates.find(({p})=>house(scene,"medina:kasbah",p));
  if (!top) return;
  const {x,z,yaw}=top.p,c=Math.cos(yaw),sn=Math.sin(yaw);
  // Stagger the 13 m house bays down the slope. Taper the outer rows
  // around a common centre so each hillside keeps its own open corners.
  const centre=2*roll()-1;
  for (let j=-6;j<=2;j++) for (let i=-4;i<=4;i++) {
    const edge=Math.hypot(i-centre,(j+2)*.9)/5;
    if (roll()<.1+.8*edge**3) continue;
    const a=i*13+6*(j%2)+3*roll()-1.5,b=j*12+3*roll()-1.5;
    const p={x:x+c*a+sn*b,z:z-sn*a+c*b,yaw:yaw+.24*(roll()-.5)};
    if (scene.sites.nearest(p.x,p.z).d<26) continue;
    house(scene,pick(roll,homes),p,.78+.3*roll());
  }
}

/** Seat a mosque on one bank of each market. Above the valley a keep
 * overlooks each quarter, with isolated villages in the longer gaps. */
function atlas(scene:WorldScene,zones:ReturnType<typeof markets>) {
  const {lanes,design,roll}=scene;
  for (const [side,lane] of lanes.entries()) {
    for (const [i,{start,end}] of zones.entries()) {
      if (scene.left()<=0) break;
      const centre=lane.station((start+end)/2);
      if ((i+side)%2===0 && roll()<=design.density/100) {
        for (const offset of [0,-65,65]) {
          const s=centre+offset;
          if (s>=0 && s<=lane.length && house(scene,"medina:mosque",lane.at(s,52))) break;
        }
      }
      village(scene,lane,centre);
      // A desert settlement fits if each adjacent market leaves about 150 m open.
      const next=zones[i+1];
      if ((i+side)%2===0 && next && next.start-end>300) village(scene,lane,lane.station(next.approach));
    }
  }
}

/** Align stalls and palm groves with the same market entrances as the gates.
 * The left and right sides of a curve have different lengths. */
export function medinaTowns(scene:WorldScene) {
  const {lanes,sites}=scene,shops=quota(scene,.22);
  const zones=markets(sites.guide.at(-1)!.s);
  for (const [side,lane] of lanes.entries()) {
    for (const [i,{start,end}] of zones.entries()) {
      if (shops.left()<=0) break;
      market(shops,lane,lane.station(start),lane.station(end),(i+side)%2===1);
    }
    groves(shops,lane,side,zones);
  }
  atlas(quota(scene,.35),zones);
}
