import {alpineFarms,cowPoses,worlds} from "../designCatalog";
import {clamp} from "./curves";
import type {Landscape} from "./scenery";

type Plot={x:number;z:number;yaw:number};
type Roll=()=>number;
interface Valley extends Landscape {roll:Roll; full:()=>boolean}
const circle=2*Math.PI;

/** Search along both verges, testing the actual clearance again at hairpins and crossings.
 * The gap applies in plan, even when two sites are kilometres apart along the road. */
function plots({lanes,sites,design,roll,full}:Valley,from:number,to:number,gap:number,count:number,
               put:(p:Plot)=>boolean) {
  const taken:Plot[]=[];
  const density=design.density/100;
  const limit=Math.ceil(Math.min(count,1+(lanes[0].length+lanes[1].length)/gap)*density);
  // Bound the search on a layout with no suitable meadow, e.g. a very steep pass.
  for (let i=0;i<limit*40 && taken.length<limit && !full();i++) {
    const lane=lanes[i%2];
    const p=lane.at(lane.length*roll(),from+(to-from)*roll());
    if (taken.some(q=>(p.x-q.x)**2+(p.z-q.z)**2<gap*gap/density)) continue;
    const {d}=sites.nearest(p.x,p.z);
    if (d>=from && d<=to && put(p)) taken.push(p);
  }
}

/** Local X follows the road, local Z points away from it. Pure. */
function offset({x,z,yaw}:Plot,along:number,out:number) {
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return {x:x+c*along+s*out,z:z-s*along+c*out,yaw};
}

/** Use the Song farm bands and wall depths on the finished, unmodified meadow. */
function homes(scene:Valley) {
  const {ground,bank,add,reserve,sites,roll}=scene;
  const soil={meadow:0,forest:0,slope:0};
  function build(name:string,p:Plot,radius:number) {
    const key="alpine_"+name;
    const {size:[w,,d],bottom}=bank[key];
    const h=ground(p.x,p.z,soil);
    if (h===null || soil.meadow<=.6 || sites.nearest(p.x,p.z).d<radius+2) return false;
    let low=h,high=h;
    for (let i=-1;i<=1;i++) for (let j=-1;j<=1;j++) {
      if (!i && !j) continue;
      const {x,z}=offset(p,i*w/2,j*d/2);
      const y=ground(x,z,soil);
      if (y===null || soil.meadow<.5) return false;
      low=Math.min(low,y);
      high=Math.max(high,y);
    }
    // Leave 10 cm of wall buried even at the downhill corner.
    if (high-low>Math.max(0,-bottom-.1) || !reserve(p.x,p.z,radius+1)) return false;
    add({...p,key,h:low+.6*(high-low),scale:1,shade:radius});
    return true;
  }
  // An inn can share the church green where a broad enough terrace exists.
  plots(scene,55,110,1400,2,p=>{
    if (!build("church",p,19)) return false;
    build("inn",offset(p,45,0),20);
    return true;
  });
  for (const [name,[radius,[from,to],gap,count]] of Object.entries(alpineFarms)) {
    plots(scene,from,to,gap,count,p=>{
      const site={...p,yaw:p.yaw+.4*(roll()-.5)};
      if (!build(name,site,radius)) return false;
      if (name==="farmhouse") {
        const side=roll()<.5 ? 25 : -25;
        if (!build("barn",offset(site,side,4),alpineFarms.barn[0]))
          build("barn",offset(site,-side,4),alpineFarms.barn[0]);
      }
      return true;
    });
  }
  plots(scene,44,63,700,3,p=>build("beehouse",p,3.5));
}

/** Herds keep to grass beyond the first 41 m of open verge. Sheep can use steeper grass. */
function pasture(scene:Valley) {
  const {add,ground,sites,reserve,roll}=scene;
  const {min,max,maxSlope}=worlds.alpine.herd!;
  const soil={meadow:0,forest:0,slope:0};
  function put({x,z,yaw}:Plot,key:string,r:number,slope:number,clear=41) {
    const h=ground(x,z,soil);
    if (h===null || soil.meadow<=.6 || soil.slope>slope || sites.nearest(x,z).d<=clear || !reserve(x,z,r)) return false;
    // A long thin fence casts a much narrower shadow than its reserved eight-metre bay.
    add({x,z,h,key:"alpine_"+key,yaw,scale:1,shade:key==="fence" ? .55 : r});
    return true;
  }
  for (const sheep of [false,true]) plots(scene,55,105,330,sheep ? 8 : 10,p=>{
    const slope=sheep ? .7 : maxSlope;
    if (ground(p.x,p.z,soil)===null || soil.meadow<.7 || soil.slope>slope) return false;
    const heading=roll()*circle;
    const count=Math.floor(min+roll()*(max-min+1))*(sheep ? 2 : 1);
    let placed=0;
    for (let n=0;n<160 && placed<count;n++) {
      const a=roll()*circle,r=(sheep ? 13 : 26)*roll()**.7;
      const q=offset(p,Math.cos(a)*r,Math.sin(a)*r);
      q.yaw=heading+(roll()-.5)*2;
      const v=roll();
      const cow=v<cowPoses.graze ? "cowgraze" : v<cowPoses.graze+cowPoses.stand ? "cowstand" : "cowlie";
      const key=sheep ? (v<.3 ? "sheep" : v<.78 ? "sheepgraze" : "lamb") : cow;
      if (put(q,key,sheep ? .65 : 1.3,slope)) placed++;
    }
    if (placed && !sheep) put(offset(p,29,0),"trough",2.5,maxSlope);
    return placed>0;
  });
  // Small fields with rows of hay, a parked tractor and a stack of firewood.
  plots(scene,55,105,420,5,p=>{
    if (!put(p,"haystack",1,.42)) return false;
    for (let j=-1;j<=1;j++) for (let i=-2;i<=2;i++)
      if (i || j) put(offset(p,8.5*i+roll(),8*j+roll()),"haystack",1,.42);
    put(offset(p,25,0),"tractor",4,.2);
    put(offset(p,-24,0),"woodpile",2.3,.25);
    return true;
  });
  plots(scene,36,47,600,5,p=>put(p,"cross",1.5,maxSlope,35));
  plots(scene,36,47,380,8,p=>put(p,"signpost",1,maxSlope,35));
  plots(scene,33,40,130,40,p=>{
    if (!put(p,"fence",4,.14,30)) return false;
    for (const i of [-2,-1,1,2]) put(offset(p,i*8,0),"fence",3.9,.14,30);
    return true;
  });
  plots(scene,14,75,24,90,p=>{
    const key=["arnica","bells","daisies"][Math.floor(3*roll())];
    if (!put(p,key,.6,.5,13)) return false;
    for (let i=0;i<4;i++) put(offset(p,12*roll()-6,12*roll()-6),key,.6,.5,13);
    return true;
  });
  // Fallen blocks collect on open ground below the crags, with fewer on the valley floor.
  for (const [from,to,count] of [[110,330,110],[41,110,24]]) plots(scene,from,to,9,count,p=>{
    const key=["boulder","boulderflat","boulders"][Math.floor(3*roll())];
    return put({...p,yaw:circle*roll()},key,2.4,.7);
  });
}

/** Give isolated broadleaf trees room near the road. Conifers then fill the forest soil
 * on a jittered six-metre grid, with smaller trees at the edge and near the tree line. */
function woods(scene:Valley,room:number) {
  const {sites,design,roll,ground,add,reserve,full}=scene;
  const soil={meadow:0,forest:0,slope:0};
  plots(scene,34,150,150,150,p=>{
    const h=ground(p.x,p.z,soil);
    if (h===null || soil.slope>.35 || soil.meadow<.9 || !reserve(p.x,p.z,15)) return false;
    add({...p,key:roll()<.35 ? "tree/ash" : "tree/maple",h,yaw:circle*roll(),scale:.8+.3*roll(),shade:8});
    return true;
  });
  const {x0,x1,z0,z1}=sites.bounds;
  // A sparse view samples the whole valley. Budget several candidates for each surviving
  // tree since rock, meadow, bare high ground and the empty corners all reject most sites.
  const pitch=Math.max(6/Math.sqrt(design.density/100),Math.sqrt((x1-x0)*(z1-z0)/(6*room)));
  const nx=Math.ceil((x1-x0)/pitch),nz=Math.ceil((z1-z0)/pitch);
  let valley=0;
  for (const p of sites.points) valley+=p.h;
  valley/=sites.points.length;
  for (let i=0;i<nx*nz && !full();i++) {
    // Visit both flanks from the outside in, including when a dense stand fills the budget.
    const row=Math.floor(i/nx),j=row%2 ? nz-(row+1)/2 : row/2;
    const x=x0+(i%nx+roll())*pitch,z=z0+(j+roll())*pitch;
    const h=ground(x,z,soil);
    if (h===null || soil.slope>=1 || soil.forest+soil.meadow<=.6) continue;
    const above=h-valley,chance=roll();
    const stand=chance<soil.forest**1.5;
    if (!stand && (soil.meadow+soil.forest<=.7 || chance>=soil.meadow*(.012+.03*clamp(above/250,0,1)))) continue;
    if (sites.nearest(x,z).d<34) continue;
    const young=!stand || roll()<(soil.forest<.8 ? .75 : .22);
    const key=young ? (roll()<.55 ? "tree/spruce" : "tree/spruceb") : (roll()<.68 ? "tree/fir" : "tree/firb");
    const scale=(.65+.6*roll())*clamp(1.15-above/600,.55,1);
    if (reserve(x,z,2*scale)) add({x,z,h,key,scale,yaw:circle*roll(),shade:4*scale});
  }
}

/** Use songalpine and songalpinefarm placement rules with Studio's authored road and mesh. */
export function alpineScenery(scene:Landscape,roll:Roll,room:number) {
  // Under a tight limit keep at least half the places for forest and a quarter for
  // pastures. Unused places pass to the next group. Hidden layers still count.
  const budget=Number.isFinite(room) ? room : 0;
  let left=room,keep=Math.floor(budget*.75);
  const valley:Valley={...scene,roll,full:()=>left<=keep,
    add:p=>{if (left>keep) { scene.add(p); left--; }},
  };
  homes(valley);
  keep=Math.floor(budget*.5);
  pasture(valley);
  keep=0;
  if (left>0) woods(valley,left);
}
