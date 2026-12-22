import {glaciers,mycelium,outcrops} from "../designCatalog";
import {band,house,pick,population,quota,range,type Site,type WorldScene} from "./scenerySites";
import {planetField} from "./worldRelief";

type Condition=(x:number,z:number)=>boolean;

/** Embed an original model in the terrain using the depth of its buried skirt.
 * Large, rigid forms must fit the whole footprint. Retry lower on the hill if the
 * downhill corner would put most of the summit underground. */
export function outcrop(scene:WorldScene,key:string,spot:Site,scale:number,face=false) {
  const {bank,ground,sites,add,reserve,roll}=scene;
  const {size:[w,height,d],bottom}=bank[key],{x,z}=spot;
  const r=Math.hypot(w,d)*scale/2;
  const h=ground(x,z);
  if (h===null || sites.nearest(x,z).d<r+2) return false;
  const yaw=face ? spot.yaw+.62*(roll()-.5) : roll()*Math.PI*2;
  const pad=range(ground,x,z,h,w*scale/2,d*scale/2,yaw);
  if (!pad) return false;
  const level=Math.min(h,pad.low-bottom*scale);
  if (h-level>height*scale*.64 || !reserve(x,z,.65*r)) return false;
  add({x,z,h:level,key,scale,yaw,shade:r*.76});
  return true;
}

/** Whole-lap caps and bands follow songlandscape.scatter. Use the actual Studio
 * road edge and pit outline instead of an estimated safe corridor. */
export function rocks(scene:WorldScene,key:string,[count,near,far,size]:readonly number[],face=false,keep?:Condition) {
  band(scene,near,far,population(scene,count),p=>{
    if (keep && !keep(p.x,p.z)) return false;
    return outcrop(scene,key,p,size*(.5+.5*scene.roll()),face);
  });
}

/** Polar outposts are separated by a few hundred metres. Fit the station to
 * a natural bench so switching off the buildings cannot disturb the ice sheet. */
function ice(scene:WorldScene) {
  const {roll}=scene,placed:Site[]=[];
  const posts=quota(scene,.2);
  for (const role of ["station","geyser","freighter"]) {
    if (roll()>scene.design.density/100) continue;
    band(posts,60,178,1,p=>{
      if (placed.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<280)) return false;
      const key="polar:"+role,q={...p,yaw:p.yaw+Math.PI};
      const scale=.7+.3*roll();
      if (!(role==="station" ? house(posts,key,q,scale) : outcrop(posts,key,q,scale,true))) return false;
      placed.push(p);
      if (role==="station") {
        const radius=scene.bank[key].size[0]*scale/2+12;
        const x=p.x+Math.cos(q.yaw)*radius,z=p.z-Math.sin(q.yaw)*radius;
        if (scene.sites.nearest(x,z).d>45) outcrop(posts,"polar:dish",{x,z,yaw:q.yaw},scale);
      }
      return true;
    });
  }
  for (const [role,recipe] of Object.entries(glaciers)) rocks(scene,"ice:"+role,recipe,role==="arch");
}

/** Separate summits while letting the skirts overlap. Keep low ridges broadside
 * to the road. Reduce the scale of a distant cone if a narrow basin needs it. */
function lava(scene:WorldScene) {
  const {settings,bank,roll}=scene;
  for (const [role,[count,size,reach]] of Object.entries(outcrops)) {
    const key="lava:"+role,[w,,d]=bank[key].size;
    const cone=role==="caldera",near=cone ? 200 : 55;
    const radius=Math.max(w,d)/2;
    band(scene,near,reach,population(scene,count),(p,clear)=>{
      const room=Math.min(clear-50,settings.width-clear);
      const scale=Math.min(size*(.54+.46*roll()),room/radius);
      if (scale<=Math.min(.2,size*.5)) return false;
      return outcrop(scene,key,p,scale,role==="ridge");
    });
  }
}

/** Refineries sit in the open basin. Keep the centre of each pale salt pan
 * clear of the large formations even when moving the terrain variation. */
function desert(scene:WorldScene) {
  const field=planetField(scene.settings),dry=(x:number,z:number)=>field(x,z)>=-.875;
  const {roll}=scene;
  const works=quota(scene,.33);
  for (const role of ["pump","tank","column","still","flare"]) {
    band(works,12,100,population(scene,role==="pump" ? 36 : 14),p=>
      house(works,"wasteland:"+role,p,.72+.34*roll()));
  }
  for (const [key,size] of [["mesa",4.5],["butte",3.8],["ridgeback",4.1]] as const) {
    rocks(scene,"wasteland:"+key,[7,155,520,size],false,dry);
  }
  for (const role of ["thorn","scree"]) rocks(scene,"wasteland:"+role,[260,14,106,1.65],false,dry);
}

/** Keep the floating shoals clear of the ground, including the underside of
 * a bell above a slope. */
function shoal(scene:WorldScene,key:string,p:Site,scale:number) {
  const {roll,ground,bank,add}=scene;
  const {x,z}=p,h=ground(x,z);
  if (h===null) return false;
  const {size:[w,,d],bottom}=bank[key];
  const pad=range(ground,x,z,h,w*scale/2,d*scale/2,p.yaw);
  if (!pad) return false;
  add({key,x,z,h:pad.high+4+26*roll()-bottom*scale,scale,yaw:p.yaw});
  return true;
}

function alien(scene:WorldScene) {
  const {roll}=scene,field=planetField(scene.settings);
  const passage=quota(scene,.22);
  for (const roles of mycelium.passages) for (const role of roles) {
    const key="mycelium:"+role;
    if (["medusa","horns","halo","tendrils"].includes(role)) {
      band(passage,33,78,population(scene,role==="medusa" ? 34 : 12),p=>shoal(passage,key,p,.72+.6*roll()));
    } else rocks(passage,key,[12,40,130,1.08],true);
  }
  // Mounds and fungal growth share the same mycelium field.
  for (const [role,recipe] of Object.entries(mycelium.scatter)) {
    rocks(scene,"mycelium:"+role,recipe,false,(x,z)=>Math.abs(field(x,z))<1.12);
  }
  band(scene,80,265,population(scene,90),p=>{
    const soil={slope:0,meadow:0,forest:0};
    if (scene.ground(p.x,p.z,soil)===null || soil.slope<.6) return false;
    return outcrop(scene,pick(roll,["mycelium:shelf","mycelium:veil"]),p,1+roll(),true);
  });
}

export function planetScenery(scene:WorldScene) {
  switch (scene.settings.form) {
    case "alien": return alien(scene);
    case "ice": return ice(scene);
    case "lava": return lava(scene);
    case "desert": return desert(scene);
  }
}
