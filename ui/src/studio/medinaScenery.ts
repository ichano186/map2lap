import {medina} from "../designCatalog";
import {SCENERY} from "./sceneryCatalog";
import {frontage,house,pick,plant,quota,range,type Site,type WorldScene} from "./scenerySites";

type Lane=WorldScene["lanes"][number];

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
    const at=(d:number)=>({x:x+Math.sin(yaw)*d,z:z+Math.cos(yaw)*d,yaw});
    if (i%13===6 || i%13===7) {
      const key=i%13===6 ? "tree/atlas_date" : "tree/atlas_dateb";
      plant(scene,key,at(10),.8+.28*roll(),.32);
    } else {
      const key=pick(roll,keys.filter(k=>!recent.includes(k)));
      if (house(scene,key,at(7+bank[key].size[2]/2))) {
        recent.push(key);
        if (recent.length>5) recent.shift();
        if (i%11>=2 && i%11<=6 || i%11===9) stalls(scene,foot);
      }
    }
    const back=i%9===0 ? "medina:riad" : pick(roll,keys);
    house(scene,back,at(23+8*roll()));
  }
}

/** Leave views of the rock and sand between towns. The five rows of date
 * palms and olives are concentrated on the 170 m approach to the market. */
function grove(scene:WorldScene,lane:Lane,start:number,end:number) {
  const {roll,design}=scene;
  for (let s=start+3;s<end-3 && scene.left()>0;s+=6) {
    for (const d of [7,12,18,26,34]) {
      if (scene.left()<=0 || roll()>.79*design.density/100) continue;
      const p=lane.at(s+4*roll()-2,d+3*roll()-1.5);
      const key=pick(roll,["tree/atlas_date","tree/atlas_dateb","tree/olive","tree/dry_shrub"]);
      plant(scene,key,p,.76+.42*roll(),.32);
    }
  }
}

const towers=SCENERY.morocco.layers.find(l=>l.keys.includes("medina:adobe0"))!.keys
  .filter(k=>/^medina:(adobe|tower)/.test(k));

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
  for (let j=-6;j<=2;j++) for (let i=-4;i<=4;i++) {
    if (roll()<.13+.07*Math.abs(i)) continue;
    const a=i*13+6*(j%2),b=j*12+2*roll()-1;
    const p={x:x+c*a+sn*b,z:z-sn*a+c*b,yaw};
    if (scene.sites.nearest(p.x,p.z).d<26) continue;
    house(scene,pick(roll,towers),p,.78+.3*roll());
  }
}

/** Seat a mosque and gateway by each market. Above the valley a keep overlooks
 * each quarter, with an isolated village in the longer gaps between them. */
function atlas(scene:WorldScene,count:number) {
  const {lanes,design,roll}=scene;
  for (const [side,lane] of lanes.entries()) {
    const span=lane.length/count;
    for (let i=0;i<count && scene.left()>0;i++) {
      const centre=(i+.5)*span;
      const key=(i+side)%2 ? "medina:bab" : "medina:mosque";
      if (roll()<=design.density/100) {
        for (const offset of [0,-65,65]) {
          const s=centre+offset;
          if (s>=0 && s<=lane.length && house(scene,key,lane.at(s,52))) break;
        }
      }
      village(scene,lane,centre);
      // A desert settlement fits if each adjacent market leaves about 150 m open.
      if ((i+side)%2===0 && span>1020 && i+1<count) village(scene,lane,(i+1)*span);
    }
  }
}

/** Use the Song proportions on a hand-drawn layout. Place corresponding markets
 * on both banks, then grow isolated groves and the higher hillside villages. */
export function medinaTowns(scene:WorldScene) {
  const {lanes}=scene,shops=quota(scene,.22);
  const count=Math.max(1,Math.round((lanes[0].length+lanes[1].length)/2/1620));
  for (const [side,lane] of lanes.entries()) {
    const span=lane.length/count,length=Math.min(720,.72*span,Math.max(230,.39*span));
    for (let i=0;i<count && shops.left()>0;i++) {
      const start=i*span+(span-length)/2;
      market(shops,lane,start,start+length,(i+side)%2===1);
      grove(shops,lane,Math.max(i*span,start-170),start-12);
    }
  }
  atlas(quota(scene,.35),count);
}
