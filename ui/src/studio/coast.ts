import {worlds,type SongDesign} from "../designCatalog";
import {ease,field,slopes,type Grid} from "./alpine";
import {clamp} from "./curves";
import type {Shell} from "./designShells";
import type {GeneratedTerrain} from "./landscape";
import type {Row} from "./road";
import {pick,placementRandom,range,type WorldScene} from "./scenerySites";
import {coasts} from "./songRules.json";
import type {GroundPoint} from "./terrainField";
import type {ShapedLand} from "./terrainCliffs";
import {markets} from "./vergePlan";

type Shore=typeof coasts.halong;
const profiles:Partial<Record<SongDesign,Shore>>=coasts;
export const coastalPlants=(world:SongDesign)=>profiles[world]?.plants ?? [];

// Spacing and minimum draught from each Song fleet, in metres.
type Fleet={models:string[];pitch?:number;depth:number;offset?:number};
const fleets:Partial<Record<SongDesign,Fleet[]>>={
  norway:[
    {models:["norway:ship"],offset:215,depth:5.2},
    {models:["norway:sjarka","norway:sjarkb","norway:sjarkc","norway:rowboat","norway:buoy","norway:buoy"],pitch:150,depth:2},
  ],
  amalfi:[
    {models:["amalfi:ferry"],pitch:1620,depth:2},
    {models:["amalfi:yacht1","amalfi:yacht2"],pitch:150,depth:2},
    {models:["amalfi:gozzo1","amalfi:gozzo2","amalfi:runabout","amalfi:gozzo3","amalfi:gozzo4"],pitch:105,depth:1},
    {models:["amalfi:buoys"],pitch:440,depth:.5},
  ],
  halong:[
    {models:["halong:junk1","halong:junk2"],pitch:210,depth:2.4},
    {models:["halong:trawler1","halong:trawler2","halong:trawler3"],pitch:170,depth:1.6},
    {models:["halong:sampan1","halong:basket","halong:sampan2"],pitch:80,depth:.8},
  ],
};

export const boats=(world:SongDesign)=>fleets[world]?.flatMap(f=>f.models) ?? [];
/** These models can sit at the waterline in offshore() and on dry ground in outcrop(). */
export const islets=new Set((Object.keys(profiles) as SongDesign[]).flatMap(world=>worlds[world].subjects?.rocks ?? []));

/** Place one sea below the lowest banked edge, including the pit. A new
 * elevation key can lower the whole sea, never flood the next bend. Pure. */
export function coastline(world:SongDesign,guide:Row[],points:GroundPoint[],open:boolean) {
  const profile=profiles[world];
  if (!profile) return;
  const sea=points.reduce((low,p)=>Math.min(low,p.h),Infinity)-profile.freeboard;
  return {world,profile,sea,guide,open};
}
export type Coast=NonNullable<ReturnType<typeof coastline>>;

/** A point halfway between headlands can belong to two very different banks.
 * Smooth their influence over one shore slope to avoid straight cuts along
 * the bisector. Two sliding averages give a tent filter in linear time. */
function blur(grid:Grid,values:Float64Array) {
  const {w,h,dx,dz}=grid,tmp=new Float64Array(values.length);
  function sweep(source:Float64Array,target:Float64Array,n:number,lines:number,step:number,stride:number,pitch:number) {
    const r=Math.min(n-1,Math.ceil(55/pitch));
    for (let j=0;j<lines;j++) {
      const start=j*stride;
      let sum=source[start]*(r+1);
      for (let i=1;i<=r;i++) sum+=source[start+i*step];
      for (let i=0;i<n;i++) {
        target[start+i*step]=sum/(2*r+1);
        sum+=source[start+Math.min(n-1,i+r+1)*step]-source[start+Math.max(0,i-r)*step];
      }
    }
  }
  for (let i=0;i<2;i++) {
    sweep(values,tmp,w,h,1,w,dx);
    sweep(tmp,values,h,w,w,1,dz);
  }
}

/** Outside the lap or the bow of an open road, as in songcostiera.seaward.
 * The Studio plan and AC both have +Z down the map. Pure. */
function outside(guide:Row[],open:boolean) {
  const a=guide[0],b=guide.at(-1)!;
  let area=0;
  for (let i=0;i<guide.length;i++) {
    const p=guide[i],q=guide[(i+1)%guide.length];
    area+=open ? (b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x) : p.x*q.y-q.x*p.y;
  }
  return (open ? area<0 : area>0) ? -1 : 1;
}

/** The sheltered side changes over a 260 m neck between successive coves,
 * as in songkarst.seaward. Use the same town stations as the paving. Pure. */
function banks({world,profile,guide,open}:Coast,seed:number) {
  const towns=markets(guide.at(-1)!.s),roll=placementRandom(seed+77);
  let side=profile.cove ? (roll()<.5 ? -1 : 1) : outside(guide,open);
  const cove=()=>profile.cove*(world==="norway" ? .7+.6*roll() : .6+.7*roll());
  let from=0,next=profile.cove ? cove() : Infinity,village=0;
  return guide.map(({s})=>{
    while (s>=next) {
      from=next;
      next+=cove();
      side=-side;
    }
    if (village+1<towns.length && s>towns[village].end+55) village++;
    const {start,end}=towns[village];
    return {side:from ? side*(2*ease((s-from)/260)-1) : side,town:ease(1-Math.max(start-s,s-end)/55)};
  });
}

/** Use the same side of each bank when selecting near-shore vegetation. Pure. */
export function coastalBank(coast:Coast,seed:number) {
  const stations=banks(coast,seed);
  return (x:number,z:number,r:number)=>{
    const p=coast.guide[r];
    const across=(x-p.x)*(p.right.x-p.x)+(z-p.y)*(p.right.y-p.y);
    return across*stations[r].side>0;
  };
}

/** Cut a shelf into the relief grid before erosion. Keeping the nearest road
 * row at rasterisation time avoids a second search for every terrain edit. */
export function shoreHeights(grid:Grid,values:Float64Array,coast:Coast,{seed,relief}:GeneratedTerrain) {
  const {w,h,x0,z0,dx,dz,datum,rows,clear,base}=grid;
  const {profile,sea,guide}=coast,stations=banks(coast,seed),bed=sea-profile.bed-datum;
  const exposure=new Float64Array(values.length);
  for (let j=0,k=0;j<h;j++) for (let i=0;i<w;i++,k++) {
    const r=rows![k],p=guide[r];
    const across=(x0+i*dx-p.x)*(p.right.x-p.x)+(z0+j*dz-p.y)*(p.right.y-p.y);
    exposure[k]=Math.sign(across)*stations[r].side;
  }
  blur(grid,exposure);
  // Fade a shallow landscape continuously into the flat setting.
  const strength=ease(relief/(profile.freeboard+profile.bed));
  for (let j=0,k=0;j<h;j++) for (let i=0;i<w;i++,k++) {
    const {town}=stations[rows![k]];
    const x=x0+i*dx,z=z0+j*dz,d=clear[k];
    const bay=ease((exposure[k]+.24+.52*(field(x,z,168,seed+7)-.5))/.87);
    // Keep the inland slopes broad. The exposed bank drops behind the village or railing.
    const shelf=profile.ledge+(profile.shelf-profile.ledge)*town+9*field(x,z,70,seed+23);
    const fall=clamp(1.35*(base[k]-bed),42,280);
    const shore=ease((d-shelf)/fall)*bay;
    const height=base[k]+(values[k]-base[k])*(1-bay);
    values[k]+=(height+(bed-height)*shore-values[k])*strength;
  }
  slopes(values,grid,profile.slope);
}

/** Project only flooded ground triangles from the undisplaced grid. The
 * 12 m UV repeat and depth range follow songhalongbay.sea and its depth chart.
 * The sea never participates in driving or ground queries. Pure. */
export function seaMesh(world:SongDesign,level:number,{positions:p,triangles,bedStart}:ShapedLand):Shell|undefined {
  const local=new Int32Array(p.length/3).fill(-1),source:number[]=[],faces:number[]=[];
  for (let i=0;i<bedStart;i+=3) {
    const a=triangles[i],b=triangles[i+1],c=triangles[i+2];
    if (Math.min(p[3*a+1],p[3*b+1],p[3*c+1])>level+1) continue;
    for (let k=i;k<i+3;k++) {
      const index=triangles[k];
      if (local[index]<0) local[index]=source.push(index)-1;
      faces.push(local[index]);
    }
  }
  if (!faces.length) return;
  const n=source.length,position=new Float32Array(3*n),normal=new Float32Array(3*n),uv=new Float32Array(2*n);
  // Slope colours follow the deep and shallow swatches of the Song water shaders.
  const tint=new Uint8Array(4*n);
  const deep=world==="norway" ? [16,34,46] : world==="amalfi" ? [25,75,113] : [26,112,104];
  const shallow=world==="norway" ? [69,113,128] : world==="amalfi" ? [97,190,186] : [117,195,161];
  for (let i=0;i<n;i++) {
    const k=3*source[i],x=p[k],z=p[k+2],depth=level-p[k+1];
    position[3*i]=x; position[3*i+1]=level; position[3*i+2]=z;
    normal[3*i+1]=1;
    uv[2*i]=x/12; uv[2*i+1]=z/12;
    const shade=.8+.23*field(x,z,95,20)+.13*field(x,z,32,8);
    const fade=ease(depth/12),foam=.45*ease((1.5-depth)/2);
    for (let j=0;j<3;j++) {
      const colour=shallow[j]+fade*(deep[j]-shallow[j]);
      tint[4*i+j]=colour*shade*(1-foam)+242*foam;
    }
    tint[4*i+3]=255;
  }
  return {name:world+"_sea",collision:false,parts:[{position,normal,uv,tint,indices:Uint32Array.from(faces),
    material:{name:world+"_water",colour:deep.map(c=>(c/255)**2.2).concat(1),wet:true,sea:true}}]};
}

/** Place the fleet and limestone islets on the actual waterline. Test each
 * hull all the way to its bow against the final carved triangles. */
export function offshore(scene:WorldScene,sea:number,floor:WorldScene["ground"]) {
  const {bank,lanes,design,sites,roll,add,reserve}=scene;
  const length=sites.guide.at(-1)!.s;
  function row({models,pitch,depth,offset}:Fleet,rock=false) {
    const count=pitch ? Math.round(length*design.density/(100*pitch)) : 1;
    for (let i=0;i<count && scene.left()>0;i++) {
      const key=pick(roll,models),[w,,d]=bank[key].size;
      const scale=rock ? .6+.55*roll() : .95+.25*roll();
      const r=scale*Math.hypot(w,d)/2;
      for (let j=0;j<20;j++) {
        const lane=lanes[j%2],s=(i+.15+.7*roll())*lane.length/count;
        const {x,z}=lane.at(s,offset ?? (rock ? 140 : 55)+roll()*Math.min(330,scene.settings.width*.65));
        const h=floor(x,z),yaw=roll()*Math.PI*2;
        if (h===null || h>sea-depth || sites.nearest(x,z).d<r+4) continue;
        const pad=range(floor,x,z,h,w*scale/2,d*scale/2,yaw,rock ? 14 : 3);
        if (!pad || pad.high>sea-depth || !reserve(x,z,r+2)) continue;
        add({key,x,z,h:sea,yaw,scale});
        break;
      }
    }
  }
  for (const fleet of fleets[design.world] ?? []) row(fleet);
  const stacks=worlds[design.world].subjects?.rocks;
  if (stacks?.length) row({models:stacks,pitch:94,depth:1},true);
}
