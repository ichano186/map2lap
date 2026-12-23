import {rainforest,tijuca} from "../designCatalog";
import {field} from "./alpine";
import {coastalBank,coastalPlants} from "./coast";
import {clamp} from "./curves";
import {jungle} from "./jungleScenery";
import {medinaTowns} from "./medinaScenery";
import {smooth} from "./landscape";
import {SCENERY,treeKey} from "./sceneryCatalog";
import {band,downhill,frontage,house,pick,plant,quota,type Site,type WorldScene} from "./scenerySites";

/** A busy district spans several blocks. Use the same activity at both ends of a
 * plot for the Song shop/flat mix and the height of the skyline behind it. Pure. */
function activity({settings,design}:WorldScene,x:number,z:number) {
  return field(x,z,2*settings.scale,design.seed+settings.seed*521);
}

function streets(scene:WorldScene) {
  const {settings,bank,design,lanes,roll}=scene;
  const {form}=settings;
  const fronts=SCENERY[form].layers.find(l=>l.kind==="front")!.keys;
  const city=form==="city",village=form==="jungle";
  const shops=fronts.filter(k=>k.startsWith("shophouses#")),flats=fronts.filter(k=>k.startsWith("tenements#"));
  const density=design.density/100;
  for (const lane of lanes) {
    const recent:string[]=[];
    let s=roll()*5,cluster=0;
    while (s<lane.length && scene.left()>0) {
      let pool=fronts;
      if (city) {
        const {x,z}=lane.at(s,0);
        pool=roll()<.58-.52*activity(scene,x,z) ? flats : shops;
      }
      const key=pick(roll,pool.filter(k=>!recent.includes(k)));
      const [w,,d]=bank[key].size,scale=(village ? .81 : .93)+roll()*(village ? .26 : .14);
      const role=key.slice(key.indexOf(":")+1);
      const half=village ? rainforest.homes[role as keyof typeof rainforest.homes] : 0;
      const width=Math.max(1,w,2*half)*scale;
      const {at}=lane.at(s+width/2,0);
      if (form==="favelas" && scene.sites.forest.some(z=>at>=z.start-width/2 && at<=z.end+width/2)) {
        s+=width;
        continue;
      }
      // Leave space for street furniture in front of homes.
      const offset=scale*d/2+(city ? 4 : 7);
      const p=frontage(lane,s,width,offset);
      if (p && roll()<density) {
        if (village) p.yaw+=(roll()-.5)*.62;
        if (house(scene,key,p,scale)) {
          recent.push(key);
          if (recent.length>2) recent.shift();
        }
      }
      s+=width+(village ? 4+roll()*3 : .5+2*roll())/Math.max(.4,density);
      // Cross streets, forest clearings and alleys open intermittent views uphill.
      if (--cluster<=0) {
        cluster=village ? 2+Math.floor(roll()*3) : 5+Math.floor(roll()*10);
        s+=(village ? 55+roll()*115 : 8+roll()*15)/Math.max(.5,density);
      }
    }
  }
}

/** Snap lots to city blocks away from the street-facing first row. Match district
 * axes in the height field so corners land on a shared level whenever possible. */
function city(scene:WorldScene) {
  const {settings,lanes,design,roll,sites}=scene;
  const groups=SCENERY.city.layers.filter(l=>l.kind==="building");
  const block=settings.scale;
  for (const {keys,spacing} of groups) {
    const pitch=block/Math.max(1,Math.floor(block/spacing));
    const length=lanes[0].length+lanes[1].length;
    const towers=keys[0].startsWith("towers#");
    const near=towers ? 40 : 24;
    // Both sides of a return can reach the same block. Visit each lot once and
    // leave a third of the plots open at normal density for streets and gardens.
    const count=Math.ceil(length*(settings.width-near)/(pitch*pitch));
    const lots=new Set<string>(),coverage=2/3*design.density/100;
    const heights=towers ? [...keys].sort((a,b)=>scene.bank[a].size[1]-scene.bank[b].size[1]) : [];
    band(scene,near,settings.width,count,p=>{
      const i=Math.floor(p.x/pitch),j=Math.floor(p.z/pitch),lot=i+"/"+j;
      if (lots.has(lot)) return false;
      lots.add(lot);
      const x=(i+.5)*pitch,z=(j+.5)*pitch,d=sites.nearest(x,z).d;
      if (d<near || d>settings.width) return true;
      const yaw=Math.PI/2*Math.round(p.yaw*2/Math.PI);
      const power=towers ? activity(scene,x,z) : 1;
      // Even the quietest district has occasional taller apartment blocks.
      // A short road may never enter the city centre.
      if (roll()<coverage*(.25+.75*power)) {
        const pool=!towers ? keys : roll()<.1+.8*power ? heights.slice(-2) : heights.slice(0,2);
        // An existing slope can lose a corner of a wide podium. Try the
        // small end of the same model's scale range before leaving a gap.
        const key=pick(roll,pool),scale=towers ? .84+.32*roll() : .87+.2*roll();
        if (!house(scene,key,{x,z,yaw},scale) && towers) house(scene,key,{x,z,yaw},.84);
      }
      return true;
    });
  }
}

/** Maples between city blocks or low scrub on the drier fringes of the medina. */
function gardens(scene:WorldScene) {
  const {settings,lanes,design,roll}=scene;
  const city=settings.form==="city";
  const {keys,spacing,scale}=SCENERY[settings.form].layers.find(l=>l.kind===(city ? "grove" : "stone"))!;
  const reach=Math.min(city ? 240 : 280,settings.width);
  // Urban planting shares its footprint with buildings, so count only the
  // open third of the blocks. A shrub in open sand gets the full surface.
  const count=Math.ceil((lanes[0].length+lanes[1].length)*reach/spacing**2*design.density/100/(city ? 3 : 1));
  band(scene,city ? 4 : 15,reach,count,p=>plant(scene,pick(roll,keys),p,scale*(.7+roll()*.6),city ? .24 : .54));
}

/** The upper rows in songbairros use groups of three. Fit each original house
 * independently so a narrow ridge can still carry one or two of the three. */
function morro(scene:WorldScene,keys:string[],p:Site) {
  const {bank,roll,sites,settings}=scene;
  const key=pick(roll,keys),scale=.9+.2*roll();
  if (!house(scene,key,p,scale)) return;
  const choices=keys.filter(k=>k!==key),c=Math.cos(p.yaw),s=Math.sin(p.yaw);
  for (const side of [-1,1]) {
    if (!choices.length || scene.left()<=0) break;
    const [next]=choices.splice(Math.floor(roll()*choices.length),1),size=.9+.2*roll();
    const a=side*((bank[key].size[0]*scale+bank[next].size[0]*size)/2+.26+.57*roll());
    const b=1.2*(roll()-.5),x=p.x+c*a+s*b,z=p.z-s*a+c*b;
    const {d}=sites.nearest(x,z);
    if (d>=48 && d<=settings.width) house(scene,next,{x,z,yaw:p.yaw},size);
  }
}

interface District {centre:number;width:number;depth:number}

/** Place a neighbourhood roughly every 295 metres along the road. Its elliptical
 * boundary leaves a wooded ravine between the upper terraces, even on a bend. */
function districts(length:number,roll:()=>number) {
  const plots:District[]=[];
  for (let s=-100;s<length+220;s+=295)
    plots.push({centre:s+164*roll()-82,width:85+124*roll(),depth:75+74*roll()});
  return plots;
}

function score(q:District|undefined,at:number,depth:number) {
  return q ? ((at-q.centre)/q.width)**2+((depth-q.depth)/133)**2 : Infinity;
}

function bairros(scene:WorldScene) {
  const {lanes,design,roll,sites,settings}=scene;
  const rows=SCENERY.favelas.layers.filter(l=>l.kind==="building");
  const density=design.density/100;
  for (const lane of lanes) {
    const plots=districts(lane.length,roll);
    for (const [i,{keys}] of rows.entries()) {
      // One candidate per terrace bay. Thin the bays themselves at low density.
      // Expanding only their width by sqrt(density) leaves too many houses.
      const gap=(i ? 23.65 : 9.1)/Math.sqrt(Math.max(1,density));
      for (let d=i ? 50 : 19;d<(i ? 257 : 46);d+=i ? 11.6 : 10) {
        let j=0;
        for (let s=4+roll()*gap;s<lane.length && scene.left()>0;s+=gap) {
          if (density<1 && roll()>=density) continue;
          const at=clamp(s+gap*.32*(roll()-.5),0,lane.length),depth=d+2*roll()-1;
          while (j+1<plots.length && plots[j+1].centre<=at) j++;
          const edge=Math.min(score(plots[j],at,depth),score(plots[j+1],at,depth));
          if (edge+.5*(roll()-.5)>(i ? 1 : 1.43)) continue;
          const p=lane.at(at,depth),clear=sites.nearest(p.x,p.z).d;
          if (!i && scene.sites.forest.some(z=>p.at>=z.start && p.at<=z.end)) continue;
          if (clear<(i ? 48 : 16) || clear>settings.width) continue;
          p.yaw=(i ? downhill(scene,p) : p.yaw)+.28*(roll()-.5);
          if (i) morro(scene,keys,p);
          else house(scene,pick(roll,keys),p,.9+.2*roll());
        }
      }
    }
  }
}

/** Low planting fills gaps between Rio's houses. Leave enough room at the
 * wall for street fittings and keep the tall forest behind the last row. */
function understory(scene:WorldScene) {
  const {roll,lanes,design,bank}=scene;
  for (const zone of scene.sites.forest) for (const lane of lanes) {
    // Alternate small and tall crowns along the openings. The posts and
    // storefronts resume beyond the same 30 m transition as the gutter.
    for (let s=zone.start+4;s<zone.end-4 && scene.left()>0;s+=4+4*roll()) {
      if (roll()>design.density/100) continue;
      const at=lane.station(s);
      const [role,low,high]=pick(roll,tijuca.understory),key=treeKey(role);
      const {size,bottom}=bank[key];
      plant(scene,key,lane.at(at,8+5*roll()),(low+(high-low)*roll())/(size[1]+bottom),.85);
    }
  }
  const count=Math.ceil((lanes[0].length+lanes[1].length)*design.density/100/3.45);
  band(scene,3,48,count,p=>{
    const [role,low,high]=pick(roll,tijuca.understory),key=treeKey(role);
    const {size,bottom}=bank[key];
    return plant(scene,key,p,(low+(high-low)*roll())/(size[1]+bottom),.82);
  });
}

/** Match songatlas' mix of floodplain species and sparse scrub on dry sand. Pure. */
function atlasSpecies(wet:number,roll:()=>number):[string,number,number] {
  const choice=roll();
  if (choice<.65*wet) return roll()<.55 ? ["atlas_date",11,18] : ["atlas_dateb",8,13];
  if (choice<wet) return ["olive",3.5,6];
  return choice<.16 ? ["acacia",4,8] : ["dry_shrub",.65,1.5];
}

/** Draw the original Song canopy on the land side, using the finished triangle
 * under each trunk. The last row of buildings and the sea stay clear. */
export function coastalForest(scene:WorldScene,sea?:number) {
  const {sites,design,ground,roll,reserve,add,bank}=scene;
  const plants=coastalPlants(design.world);
  const amalfi=design.world==="amalfi";
  const seaward=sites.coast && sea!==undefined ? coastalBank(sites.coast,scene.settings.seed) : undefined;
  const coastalWeight=plants.reduce((sum,p)=>sum+p.shore,0);
  const {x0,x1,z0,z1}=sites.bounds;
  // Spacing of the macchia and jungle in songcostiera.trees and songkarst.trees.
  const pitch=Math.max((amalfi ? 4.6 : 5.4)/Math.sqrt(design.density/100),Math.sqrt((x1-x0)*(z1-z0)/(12*scene.left())));
  const nx=Math.ceil((x1-x0)/pitch),nz=Math.ceil((z1-z0)/pitch);
  const soil={rock:0,meadow:0,forest:0,slope:0};
  for (let i=0;i<nx*nz && scene.left()>0;i++) {
    const row=Math.floor(i/nx),j=row%2 ? nz-(row+1)/2 : row/2;
    const x=x0+(i%nx+roll())*pitch,z=z0+(j+roll())*pitch;
    const h=ground(x,z,soil);
    if (h===null || sea!==undefined && h<=sea+(amalfi ? 3 : 1) || soil.rock>=(amalfi ? .75 : .45)) continue;
    const {d,row:station}=sites.nearest(x,z);
    if (d<=(amalfi ? 14 : 24)+pitch) continue;
    const shore=seaward?.(x,z,station);
    if (amalfi) {
      const drift=.25+.95*smooth(clamp((field(x,z,46,scene.settings.seed+19)-.32)/.3,0,1));
      if (d>=520 || roll()>drift*(1-.55*soil.rock)*(1-.78*smooth(clamp((d-120)/200,0,1)))) continue;
    } else {
      if (soil.forest<=.3 || roll()>soil.forest*(1-.7*smooth(clamp((d-150)/160,0,1)))) continue;
      if (shore && d<130 && roll()>.1) continue;
    }
    const lowOnly=amalfi ? (shore || d<=26) : (shore && d<130);
    let chance=roll()*(lowOnly ? coastalWeight : 1),k=0;
    while (k<plants.length-1 && (chance-=lowOnly ? plants[k].shore : plants[k].weight)>0) k++;
    // At the roadside the broadleaf scans give way to the two tropical palms.
    if (!amalfi && d<60 && plants[k].role.startsWith("alpine_")) k+=2;
    const {role,low,high}=plants[k],key=treeKey(role),{size,bottom}=bank[key];
    const height=low+(high-low)*roll(),scale=height/(size[1]+bottom);
    if (reserve(x,z,Math.min(pitch*.42,height*.22))) {
      add({key,x,z,h:h-(amalfi ? .18 : .15),scale,yaw:roll()*Math.PI*2,shade:height*.3});
    }
  }
}

/** Use the exact finished triangle and surface mask for roots. Tijuca trees grow
 * above moist ground. Date palms concentrate along the dry river's fertile banks. */
function trees(scene:WorldScene) {
  const {settings,design,sites,roll,ground,add,reserve}=scene;
  const {x0,x1,z0,z1}=sites.bounds;
  const rio=settings.form==="favelas";
  // A date palm needs five metres of trunk spacing. The Tijuca crowns need seven.
  const pitch=Math.max((rio ? 7 : 5)/Math.sqrt(design.density/100),
    Math.sqrt((x1-x0)*(z1-z0)/(12*scene.left())));
  const nx=Math.ceil((x1-x0)/pitch),nz=Math.ceil((z1-z0)/pitch);
  const soil={rock:0,meadow:0,forest:0,slope:0};
  for (let i=0;i<nx*nz && scene.left()>0;i++) {
    const row=Math.floor(i/nx),j=row%2 ? nz-(row+1)/2 : row/2;
    const x=x0+(i%nx+roll())*pitch,z=z0+(j+roll())*pitch;
    const h=ground(x,z,soil);
    if (h===null || soil.rock>=(rio ? .12 : .01) || soil.slope>=(rio ? 1 : .32)) continue;
    const {d}=sites.nearest(x,z);
    if (d<55 || d>(rio ? 470 : 270)) continue;
    let species:[string,number,number];
    if (rio) {
      if (soil.forest<=.25 || roll()>soil.forest*(1-.84*smooth(clamp((d-162)/190,0,1)))) continue;
      // The broadleaf scans make up 67% of the canopy, Embaúba and Juçara the rest.
      const chance=roll();
      species=tijuca.canopy[chance<.44 ? 0 : chance<.67 ? 1 : chance<.89 ? 2 : 3];
    } else {
      const scree=1-soil.meadow-soil.forest-soil.rock;
      if (roll()>.007*soil.meadow+soil.forest+.022*scree) continue;
      species=atlasSpecies(soil.forest,roll);
    }
    const [role,low,high]=species,key=treeKey(role),{size,bottom}=scene.bank[key];
    const height=low+(high-low)*roll(),scale=height/(size[1]+bottom);
    if (!reserve(x,z,rio ? 2.3 : 1.9)) continue;
    add({key,x,z,h:h-(rio ? .24 : .12),scale,yaw:roll()*Math.PI*2,shade:height*.3});
  }
}

export function town(scene:WorldScene) {
  const {form}=scene.settings;
  if (form!=="morocco") streets(quota(scene,.22));
  if (form==="jungle") return jungle(scene);
  if (form==="city") {
    city(quota(scene,.83));
    gardens(scene);
    return;
  }
  if (form==="favelas") {
    bairros(quota(scene,.42));
    understory(quota(scene,.19));
  } else {
    medinaTowns(scene);
    gardens(quota(scene,.3));
  }
  if (scene.left()>0) trees(scene);
}
