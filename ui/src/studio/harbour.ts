import {clamp} from "./curves";
import {roadAt} from "./designCourse";
import type {Shell} from "./designShells";
import {smooth} from "./landscape";
import type {Row} from "./road";
import {house,pick,placementRandom,type WorldScene} from "./scenerySites";
import type {GroundPoint} from "./terrainField";
import {markets} from "./vergePlan";

export interface Bay {x:number;z:number;level:number;ux:number;uz:number;open:boolean}

// The original map2lap_morocco shader uses these ellipse axes in local metres.
// Keep the orientation of its surf independent of the heading of the street.
const along=345,offshore=215;
export function radius(bay:Bay,x:number,z:number) {
  const u=x-bay.x,v=z-bay.z,s=u*bay.uz-v*bay.ux,t=u*bay.ux+v*bay.uz;
  const sea=bay.open ? Math.max(t,0) : 0;
  return Math.hypot(s/(along+.65*sea),(t-sea)/offshore);
}

/** Choose a clear outside bend, preferring the approach to a town. The 288 m
 * offset, dry ring and 215 m semi-axis need about 550 m of surrounding land.
 * Test the whole road and pit on both sides before extending out to sea. Pure. */
export function harbour(guide:Row[],points:GroundPoint[],width:number):Bay|undefined {
  const length=guide.at(-1)!.s;
  if (width<550 || length<580) return;
  const zones=markets(length),candidates=[];
  for (let s=290;s<=length-290;s+=55) {
    const score=Math.min(...zones.map(z=>Math.abs(s-(z.start-220))+(s>z.start && s<z.end ? 500 : 0)));
    candidates.push({s,score});
  }
  let sheltered:Bay|undefined;
  for (const {s} of candidates.sort((a,b)=>a.score-b.score)) {
    const f=roadAt(guide,s);
    for (const sign of [1,-1]) {
      const t=sign/Math.hypot(f.right[0],f.right[2]),ux=f.right[0]*t,uz=f.right[2]*t;
      const bay={x:f.x+288*ux,z:f.z+288*uz,ux,uz,level:f.h-10,open:false};
      const clear=()=>guide.every(p=>radius(bay,p.x,p.y)>1.30) && points.every(p=>radius(bay,p.x,p.z)>1.22);
      if (!clear()) continue;
      sheltered??={...bay};
      bay.open=true;
      if (clear()) return bay;
    }
  }
  return sheltered;
}

/** Cut the undulating beach before rock subdivision. The water stops below a
 * dry rim. The blend fades out before it reaches any neighbouring road. Pure. */
export function beach(bay:Bay,x:number,z:number,h:number,clearance:number) {
  const r=radius(bay,x,z);
  if (r>=1.76 || clearance<=40) return h;
  const shore=r+.033*Math.sin(x/47)+.025*Math.cos(z/28);
  const bed=bay.level+clamp((shore-.88)*43,-12,6);
  return h+(bed-h)*smooth(clamp((1.76-r)/.73,0,1))*smooth(clamp((clearance-40)/12,0,1));
}

function point(bay:Bay,u:number,v:number) {
  return {x:bay.x+bay.uz*u+bay.ux*v,z:bay.z-bay.ux*u+bay.uz*v};
}

type UV=[number,number];

/** Clip the two diverging headlands to Studio's model of the land. The game
 * still sees the full horizon when looking out to sea from the cockpit. Pure. */
export function coastalWater(bay:Bay,{positions:p,rim}:{positions:Float32Array;rim:Uint32Array}) {
  let polygon=Array.from(rim,(i):UV=>{
    const x=p[3*i]-bay.x,z=p[3*i+2]-bay.z;
    return [x*bay.uz-z*bay.ux,x*bay.ux+z*bay.uz];
  });
  function clip(distance:(u:number,v:number)=>number) {
    const inside:UV[]=[];
    let a=polygon.at(-1)!;
    for (const b of polygon) {
      const d=distance(...a),e=distance(...b);
      if ((d>0)!==(e>0)) {
        const t=d/(d-e);
        inside.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);
      }
      if (e>0) inside.push(b);
      a=b;
    }
    polygon=inside;
  }
  clip((_,v)=>v);
  clip((u,v)=>along+.65*v-u);
  clip((u,v)=>along+.65*v+u);
  const shore=polygon.filter(([,v])=>v>.001).sort(([x,y],[u,v])=>Math.atan2(y,x)-Math.atan2(v,u));
  return water(bay,shore);
}

/** The local UV coordinates also position the original CSP wave shader. Pure. */
export function water(bay:Bay,horizon:UV[]=[[3270,4500],[-3270,4500]]):Shell {
  const positions:number[]=[],normals:number[]=[],uv:number[]=[],faces:number[]=[];
  function vertex(u:number,v:number) {
    const {x,z}=point(bay,u,v);
    const i=positions.length/3;
    positions.push(x,bay.level,z);
    normals.push(0,1,0);
    uv.push(u/12,v/12);
    if (i>=2) faces.push(0,i,i-1);
  }
  vertex(0,0);
  for (let i=0;i<=96;i++) {
    const a=Math.PI*((bay.open ? 1 : 2)*i/96-1);
    vertex(along*Math.cos(a),offshore*Math.sin(a));
  }
  if (bay.open) {
    for (const p of horizon) vertex(...p);
    vertex(-along,0);
  }
  return {name:bay.open ? "morocco_bay_open" : "morocco_bay",collision:false,parts:[{
    position:Float32Array.from(positions),normal:Float32Array.from(normals),
    uv:Float32Array.from(uv),indices:Uint32Array.from(faces),
    material:{name:"morocco_water",colour:[.013,.202,.319,1],wet:true,openSea:bay.open},
  }]};
}

/** Independent boat positions keep the existing land placements stable. Test
 * each hull against both the actual seabed and the other boats. */
export function moorings(scene:WorldScene,bay:Bay,ground:WorldScene["ground"]) {
  const key="medina:boat",roll=placementRandom(scene.design.seed+79);
  const [w,,d]=scene.bank[key].size;
  const n=Math.round(11*scene.design.density/100);
  const placed:{x:number;z:number;r:number}[]=[];
  for (let i=0;i<n*12 && placed.length<n && scene.left()>0;i++) {
    const {x,z}=point(bay,256*roll()-128,-62-85*roll());
    const yaw=2*Math.PI*roll(),scale=.82+.48*roll(),r=scale*Math.hypot(w,d)/2;
    if (radius(bay,x,z)+r/offshore>.82 || (ground(x,z) ?? Infinity)>bay.level-.5) continue;
    if (placed.some(q=>Math.hypot(x-q.x,z-q.z)<r+q.r)) continue;
    placed.push({x,z,r});
    scene.add({key,x,z,h:bay.level,yaw,scale});
  }
  for (const sign of [-1,1]) for (let i=0;i<4;i++) for (let j=0;j<3;j++) {
    if (scene.left()<=0 || roll()>scene.design.density/100) continue;
    const p=point(bay,sign*(272+i*13),-131-j*14);
    const yaw=Math.atan2(p.x-bay.x,p.z-bay.z);
    house(scene,"medina:"+pick(roll,["blue","azure","rif"]),{...p,yaw},.9);
  }
}
