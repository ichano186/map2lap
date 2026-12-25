import {ease} from "./alpine";
import {roadAt} from "./designCourse";
import {occupied} from "./designStructures";
import {treeKey} from "./sceneryCatalog";
import {band,house,kept,pick,quota,type Site,type WorldScene} from "./scenerySites";
import rules,{touge as pass} from "./songRules.json";
import {curvature} from "./vergePlan";

type Kind=keyof typeof pass.sites;
const cedars=pass.cedars as [string,number,number,number][];
const homes=["housea","housec","houseb"] as const;

/** The Song builder flattens each plot before placing its group. In Studio
 * fit the main house first and keep only sockets that also fit the user's hill. */
function plot(scene:WorldScene,kind:Kind,{x,z,yaw}:Site) {
  const {roll}=scene,c=Math.cos(yaw),s=Math.sin(yaw);
  const sockets=pass.sites[kind] as [string,number,number,number][];
  const main=sockets.find(row=>row[0]===kind) ?? sockets[0];
  for (const row of [main,...sockets.filter(r=>r!==main)]) {
    if (scene.left()<=0) break;
    const [role,u,v,turn]=row;
    if (role==="pole" && !scene.design.roadside) continue;
    const car=role.startsWith("coupe");
    const model=car && kind!=="tofu" ? "coupe"+pick(roll,["a","b","c","d"]) :
      role.startsWith("crowd") ? "crowd"+pick(roll,["a","b","c"]) : role;
    const p={x:x+c*u+s*v,z:z-s*u+c*v,yaw:yaw+turn};
    // The shop and homes have 1.55 m of buried wall. A parked car or a
    // group of people only takes a low, level pad on a nearly flat plot.
    const pad=car || role.startsWith("crowd") ? .25 : 0;
    if (!house(scene,"touge:"+model,p,1,pad) && row===main) return false;
  }
  return true;
}

/** Give the station the side opposite the pits. Cluster the village beside
 * the finish on a stage and on the far side of the loop on a circuit. */
function villages(scene:WorldScene) {
  const {design,lanes,roll,sites}=scene,{course}=sites,length=sites.guide.at(-1)!.s;
  const density=design.density/100,open=sites.open;
  function site(kind:Kind,from:number,to:number) {
    if (roll()>density) return;
    const a=Math.max(0,from),b=Math.min(to,length);
    if (b<=a) return;
    for (let i=0;i<32 && scene.left()>0;i++) {
      const side=kind==="station" ? 0 : i%2,lane=lanes[side];
      const p=lane.at((a+roll()*(b-a))*lane.length/length,3);
      if (course && occupied(course,p.at,side,9)) continue;
      if (plot(scene,kind,p)) return;
    }
  }
  const station=(course?.pit?.centre ?? length*.15)-40;
  const centre=open ? (course?.finish ?? length)-20 : length/2;
  site("station",station-70,station+70);
  site("tofu",centre-150,centre-20);
  for (let i=0;i<9;i++) site(homes[i%homes.length],centre-270,centre+20);
  const start=(course?.pit?.end ?? 0)+60,end=open ? centre-310 : length-60;
  if (end-start<=300) return;
  for (const [kind,pitch] of [["lookout",1400],["shrine",2500]] as const) {
    const n=Math.max(1,Math.round((end-start)/pitch)),part=(end-start)/n;
    for (let i=0;i<n;i++) site(kind,start+(i+.1)*part,start+(i+.9)*part);
  }
  site("housec",start,end);
}

/** Follow the local bend, placing arrows on its outside. A mirror is useful
 * on a blind corner below 60 m radius. Short steering corrections get no sign. */
function signs(scene:WorldScene) {
  const {bank,sites,ground,roll,reserve,add}=scene,{course,guide}=sites;
  const length=guide.at(-1)!.s,bends=curvature(guide);
  function put(role:string,s:number,side:number,out:number) {
    if (s<=5 || s>=length-5 || scene.left()<=0 || course && occupied(course,s,side,3)) return;
    const key="touge:"+role,model=bank[key],sign=side ? 1 : -1;
    const f=roadAt(guide,s),d=rules.shoulder+pass.gutter+out;
    const {x,z}=f.at(sign*(f.half+d)),h=ground(x,z);
    if (h===null || sites.nearest(x,z).d<model.size[2]/2+1) return;
    const radius=Math.hypot(model.size[0],model.size[2])/2;
    if (!reserve(x,z,radius)) return;
    const yaw=Math.atan2(sign*f.right[0],sign*f.right[2]);
    add({key,x,z,h,yaw,scale:1});
  }
  let number=0;
  for (let i=0;i<bends.length && scene.left()>0;) {
    if (Math.abs(bends[i])<1/110) { i++; continue; }
    const turn=Math.sign(bends[i]),start=guide[i].s,side=turn>0 ? 0 : 1;
    let peak=i;
    while (i<bends.length && turn*bends[i]>=1/110) {
      if (turn*bends[i]>turn*bends[peak]) peak=i;
      i++;
    }
    const end=guide[i-1].s;
    if (end-start<=14) continue;
    const curve=Math.abs(bends[peak]),at=guide[peak].s;
    if (curve>1/60) put("mirror",at,side,.55);
    if (curve>1/75 && roll()<.55) put(pick(roll,["crowda","crowdb","crowdc"]),at+7,side,.8);
    for (let s=start+4;s<end-2;s+=curve>1/60 ? 12 : 18) put(side ? "left" : "right",s,side,.45);
    put(number++%2 ? "limit" : "bend",start-55,0,.6);
  }
  if (sites.open) put("pass",(course?.pit?.end ?? 0)+70,0,1);
  for (let s=400;s<length-200;s+=1100) put("drinks",s,roll()<.5 ? 0 : 1,1.2);
}

/** The share of the cedar rows that grows d metres beside the road, as in songtouge.cover. Pure. */
function cover(d:number) {
  const near=kept(d,pass.thin);
  return near-(near-pass.few)*ease((d-pass.dense)/pass.fade);
}

/** Keep stems clear of all the switchbacks. The crowns can close over the road. */
function forest(scene:WorldScene) {
  const {settings,lanes,roll,ground,bank,design,reserve,add}=scene;
  const reach=Math.min(pass.far,settings.width);
  const area=(lanes[0].length+lanes[1].length)*reach;
  const count=Math.ceil(area*design.density/(100*pass.pitch**2));
  band(scene,pass.trunk,reach,count,({x,z},d)=>{
    const soil={rock:0,meadow:0,forest:0,slope:0},h=ground(x,z,soil);
    if (h===null || soil.rock>=.45 || roll()<.55*(1-soil.rock-soil.meadow-soil.forest)) return false;
    let value=roll();
    const [role,low,high]=cedars.find(row=>(value-=row[3])<=0) ?? cedars.at(-1)!;
    const key=treeKey(role),{size:[w,height,depth],bottom}=bank[key];
    const scale=(low+(high-low)*roll())/(height+bottom);
    const radius=Math.max(w,depth)*scale/2;
    if (!reserve(x,z,Math.min(pass.pitch*.42,radius*.45))) return false;
    // The rows are as narrow as they can be. Only a place that stays empty makes them thinner.
    if (roll()>=cover(d)) return true;
    add({key,x,z,h:h-.25,yaw:roll()*Math.PI*2,scale,shade:radius*.84});
    return true;
  });
}

/** Populate the pass after the road has reserved its gates, barriers and lights. */
export function touge(scene:WorldScene) {
  villages(quota(scene,.25));
  signs(quota(scene,.15));
  forest(scene);
}
