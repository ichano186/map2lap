import {at,ease,field,mountainHeights,ridged,slopes,type Grid} from "./alpine";
import {clamp} from "./curves";
import {redwood as wood,touge as pass} from "./songRules.json";
import {shoreHeights,type Coast} from "./coast";
import {isEarth,LANDSCAPES,sample,smooth,type GeneratedTerrain} from "./landscape";

const rise=(x:number)=>smooth(clamp(x,0,1));
const angle=(seed:number)=>Math.PI*sample(0,0,seed);

/** Wind and ice flow are constant over the whole pass, independent of the order of its corners. Pure. */
function wind(seed:number) {
  const c=Math.cos(angle(seed)),s=Math.sin(angle(seed));
  return (x:number,z:number)=>({u:x*c+z*s,v:z*c-x*s});
}

/** The Tijuca foothills carry the neighbourhoods below rounded granite domes.
 * The inhabited terrace fades out at 285 m, leaving the forest above. Pure. */
function tijuca(x:number,z:number,d:number,seed:number) {
  const n=(size:number,i:number)=>field(x,z,size,seed+i);
  const shelf=ease((d-48)/174)*(42+38*n(460,0)+8*n(116,1));
  const rock=n(330,2)+.22*n(92,3);
  const domes=209*ease((rock-.46)/.51)+52*ridged(x,z,360,seed+5,3);
  const terraces=ease((d-42)/52)*ease((285-d)/112)*(6+21*n(265,8));
  return shelf+terraces+ease((d-160)/352)*(128+83*n(840,4)+domes);
}

/** The asymmetric sand waves of songatlas lead into low scarps with occasional
 * views through to a continuous High Atlas ridge. Pure. */
function atlas(x:number,z:number,d:number,seed:number,flow:ReturnType<typeof wind>) {
  const {u,v}=flow(x,z);
  const phase=u/21+1.9*field(x,z,220,seed)+.47*Math.sin(v/35);
  const dunes=8*Math.sin(phase+.46*Math.sin(phase-1.6))+3*(field(x,z,65,seed+1)-.5);
  const shelf=ease((field(x,z,510,seed+2)-.32)/.43),ridge=ridged(x,z,740,seed+3);
  return ease((d-35)/70)*dunes+ease((d-65)/155)*shelf*(60+75*ridge)+ease((d-140)/440)*(108+270*ridge);
}

/** The same signed hillside drives the cut just behind the rail, the middle
 * slope and the open view down to the plain in songtouge. Pure. */
function touge(x:number,z:number,d:number,seed:number) {
  const noise=(size:number,i:number)=>field(x,z,size,seed+i);
  const lean=clamp((noise(310,1)+.3*noise(120,2)-.65)*4.2,-1,1);
  const bank=ease((d-6.5)/21)*ease((190-d)/110)*(lean>0 ? 14.5 : 16)*lean;
  const near=ease((d-45)/170)*(62*lean+14*(noise(130,3)-.5));
  const closed=ease((noise(1500,4)-.5)/.16);
  const ridges=70+90*noise(780,5)+170*ridged(x,z,1000,seed+6,3);
  return bank+near+ease((d-150)/390)*(closed*ridges-(1-closed)*95);
}

/** The open ground and wooded hills of songgp.relief. Pure. */
function grandprix(x:number,z:number,d:number,seed:number) {
  const near=ease((d-80)/160)*(16*(field(x,z,240,seed)-.4)+3*(field(x,z,80,seed+1)-.5));
  return near+ease((d-140)/420)*(25+65*field(x,z,700,seed+2)+22*field(x,z,300,seed+3));
}

/** songredwood.relief leaves calm, broad clearings near the lane. The coastal
 * hills begin 150 m back and rise over a further 420 m. Pure. */
function redwood(x:number,z:number,d:number,seed:number) {
  const near=ease((d-40)/150)*(34*(field(x,z,260,seed)-.42)+7*(field(x,z,70,seed+1)-.5));
  const hills=60+120*field(x,z,800,seed+2)+70*field(x,z,330,seed+3);
  return near+ease((d-150)/420)*hills;
}

/** Low snow humps beside the road, then the sharp ridges and broad cirques of songnorway.massif.
 * Two slow waves bend the ground, or the ridges would follow the square lattice of the noise. Pure. */
function fjell(x:number,z:number,d:number,seed:number) {
  const n=(size:number,i:number)=>field(x,z,size,seed+i)-.5;
  const humps=ease((d-22)/50)*(5*n(95,0)+2*n(40,1));
  const u=x+150*n(520,2)+50*n(170,3),v=z+150*n(520,4)+50*n(170,5);
  const ridge=390*ridged(u,v,980,seed+6)**1.1*(.6+.4*field(x,z,1300,seed+10));
  return humps+ease((d-60)/360)*(45+ridge);
}

/** The broad undulating ground shared by Song's five cliff planets. Pure. */
function dunes(seed:number) {
  const flow=wind(seed),a=angle(seed+1),b=angle(seed+2),c=angle(seed+3);
  return (x:number,z:number,d:number)=>{
    const {u,v}=flow(x,z);
    const phase=u/47+.81*Math.sin(v/83+a)+.32*Math.sin((u+v)/43+b);
    const crest=.63-Math.sqrt(.002+Math.sin(phase+.24*Math.sin(2*phase+c))**2);
    const relief=24*crest+2*Math.sin(u/13+v/33+c)+10*Math.sin(v/65+a);
    const ridge=65+24*Math.sin(u/83+a)+17*Math.cos(v/45+b)+10*Math.sin((u+v)/54+c);
    return rise((d-50)/70)*(relief+ridge*rise((d-170)/360));
  };
}

/** The five formulas from songcliffs.relief share a broad field, fissures and narrow ribs.
 * Leave a full grid diagonal behind the pit before any escarpment starts. Pure. */
function shelf(world:GeneratedTerrain["form"],x:number,z:number,d:number,seed:number,margin:number) {
  const mass=field(x,z,330,seed),split=field(x,z,82,seed+1);
  const toe=Math.max(75,margin)+25+78*split;
  if (d<=toe || mass<=.19) return 0;
  const ribs=ridged(x,z,155,seed+2,3);
  let high:number;
  switch (world) {
    case "desert": high=62+47*ease((mass+.19*split-.68)/.12)+18*ribs; break;
    case "lava": high=54+68*ease((split+.37*ribs-.59)/.28)+34*ribs; break;
    case "ice": high=88+38*ease((mass-.56)/.15)-48*ease((ribs-.35)/.31); break;
    case "jungle": high=32+79*ease((mass+.3*split-.51)/.49)+22*ribs; break;
    default: high=42+122*ribs**.75+22*split;
  }
  return ease((d-toe)/42)*ease((mass-.19)/.39)*high;
}

/** Separable mean in metres. Clamp at the footprint instead of wrapping distant hills. Pure. */
function soften(values:Float64Array,{w,h,dx,dz}:Grid,radius:number) {
  const across=new Float64Array(values.length),result=new Float64Array(values.length);
  function pass(src:Float64Array,dst:Float64Array,lines:number,length:number,stride:number,step:number,r:number) {
    for (let i=0;i<lines;i++) {
      const read=(k:number)=>src[i*stride+clamp(k,0,length-1)*step];
      let sum=0;
      for (let j=-r;j<=r;j++) sum+=read(j);
      for (let j=0;j<length;j++) {
        dst[i*stride+j*step]=sum/(2*r+1);
        sum+=read(j+r+1)-read(j-r);
      }
    }
  }
  pass(values,across,h,w,w,1,Math.max(1,Math.round(radius/dx)));
  pass(across,result,w,h,1,w,Math.max(1,Math.round(radius/dz)));
  return result;
}

/** Fluted fronts across the direction of ice flow, with narrow fractures in the shelf. Pure. */
function glacier(x:number,z:number,flow:ReturnType<typeof wind>,seed:number) {
  let relief=0;
  for (const [size,height] of [[205,94],[86,37],[42,15],[21,6]]) {
    relief+=height*Math.exp(-Math.abs(4*field(x,z,size,seed++)-2));
  }
  const {u,v}=flow(x,z);
  const shear=u/52+.65*Math.sin(v/92)+relief/73;
  return relief+29*Math.abs(Math.sin(shear))**.45+12*Math.cos(2*shear+v/36);
}

/** Keep the same low frequencies for the basin shape and for vegetation and mineral zones. Pure. */
export function planetField({form,seed,scale}:Pick<GeneratedTerrain,"form"|"seed"|"scale">) {
  const stretch=LANDSCAPES[form].scale/scale,flow=wind(seed+30),a=angle(seed+31),b=angle(seed+32);
  return (x:number,z:number)=>{
    x*=stretch; z*=stretch;
    const n=(size:number,i:number)=>4*field(x,z,size,seed+33+i)-2;
    if (form==="lava") return n(115,0)+.46*n(50,1)+.18*n(24,2);
    if (form==="alien") return n(62,0)+.45*n(33,1);
    if (form==="desert") {
      const {u,v}=flow(x,z);
      return Math.sin(u/176+a)+.62*Math.cos(v/123+b)+.2*Math.sin((u+v)/49);
    }
    return n(176,0)+.35*n(75,1);
  };
}

/** Additional relief in the Song world after the shared escarpments. Track Studio
 * evaluates it in metres so the same variation survives a change of layout bounds. Pure. */
function planet(grid:Grid,settings:GeneratedTerrain,distance:(d:number)=>number) {
  const {form,seed,scale}=settings,{x0,z0,w,h,dx,dz,clear}=grid;
  const values=new Float64Array(clear.length),cliffs=new Float64Array(clear.length);
  const margin=Math.max(60,45+Math.hypot(dx,dz)),stretch=330/scale;
  const basin=dunes(seed+12),flow=wind(seed+30),a=angle(seed+31),b=angle(seed+32);
  const fieldAt=planetField(settings);
  for (let j=0,k=0;j<h;j++) for (let i=0;i<w;i++,k++) {
    const x=(x0+i*dx)*stretch,z=(z0+j*dz)*stretch,d=distance(clear[k]);
    values[k]=basin(x,z,d);
    cliffs[k]=shelf(form,x,z,d,seed+17,margin);
  }
  // Sand settles at about 34 degrees. The steep escarpments rise above it.
  slopes(values,grid,.67);
  const raised=soften(cliffs,grid,10);
  for (let k=0;k<values.length;k++) values[k]+=raised[k];
  const pans=form==="desert" ? soften(values,grid,70) : undefined;
  for (let j=0,k=0;j<h;j++) for (let i=0;i<w;i++,k++) {
    const d=distance(clear[k])-margin;
    if (d<=0) continue;
    const px=x0+i*dx,pz=z0+j*dz,x=px*stretch,z=pz*stretch;
    if (form==="ice") values[k]+=rise(d/320)*glacier(x,z,flow,seed+33);
    if (form==="alien") values[k]+=rise(d/145)*21*Math.exp(-(fieldAt(px,pz)**2));
    if (form==="lava") {
      const seams=fieldAt(px,pz),shelf=4*field(x,z,45,seed+36)-2;
      values[k]+=clamp(d/65,0,1)*(14*Math.min(1,Math.abs(seams))+4*shelf-10);
    }
    if (form==="jungle") {
      const ledge=31+7*Math.sin(x/69+z/51);
      let hills=-38;
      for (const [s,height] of [[176,91],[75,32],[30,9]]) {
        hills+=height*(1+Math.tanh(4*field(x,z,s,seed+s)-2))*.5;
      }
      values[k]+=rise(d/280)*hills+3*rise(d/ledge)+4*rise((d-45)/ledge);
    }
    if (pans) {
      const {u,v}=flow(x,z),region=fieldAt(px,pz);
      const salt=clamp((-region-.55)*2,0,1),stone=clamp((region-.24)*1.6,0,1);
      const t=u/142+.26*Math.sin(v/59+a)+.15*Math.cos((u-v)/75+b),wave=t-Math.floor(t);
      const dune=19*Math.min(wave/.76,(1-wave)/.24);
      const channel=Math.abs(Math.sin(u/31+Math.cos(v/27))+.4*Math.cos(v/11+b));
      const bench=39*Math.tanh(2.8*region-2)+13*Math.min(1,channel*2);
      values[k]+=rise(d/95)*((1-salt)*(dune*(1-stone)+stone*bench)+salt*(pans[k]-values[k]));
    }
  }
  return values;
}

/** City blocks stand on broad, nearly level plots. Ocean's shallow reef drops into a
 * 65 m outer basin. Neither uses Alpine's limestone erosion. Pure. */
function lowland(grid:Grid,{form,seed,relief,scale}:GeneratedTerrain) {
  const {w,h,x0,z0,dx,dz,base,datum}=grid;
  const height=(x:number,z:number,d:number)=>{
    const y=datum+at(base,w,h,(x-x0)/dx,(z-z0)/dz);
    if (form==="ocean") {
      const waves=Math.sin((x/35+z/29)*195/scale+angle(seed));
      const sand=5*(field(x,z,scale/3,seed+1)-.5);
      return y+relief*(rise((d-60)/28)*(3+3*waves+sand)/65-rise((d-95)/240));
    }
    // Keep the first row of shops level with the street, then step up by district.
    const district=(v:number)=>Math.floor(v)+ease((v-Math.floor(v)-.35)/.30);
    const level=field(district(x/scale),district(z/scale),1,seed);
    return y+relief*rise((d-28)/scale)*(.25+.75*level);
  };
  return {height,crest:undefined};
}

/** The authored road levels are always added after limiting the slope of the relief.
 * Compress the far ridges on a narrow project while leaving the first 60 m intact. Pure. */
export function generatedHeights(grid:Grid,settings:GeneratedTerrain,coast?:Coast) {
  const {form,seed,relief,scale,width}=settings;
  if (form==="alpine") return mountainHeights(grid,settings);
  if (form==="city" || form==="ocean") return lowland(grid,settings);
  const {x0,z0,w,h,dx,dz,clear,base}=grid;
  const ratio=Math.max(1,540/(width-60));
  const distance=(d:number)=>d+Math.max(0,d-60)*(ratio-1);
  const stretch=LANDSCAPES[form].scale/scale;
  let values:Float64Array;
  // Every forested slope without an algorithm of its own takes the Tijuca domes.
  if (isEarth(form)) {
    const flow=wind(seed+11);
    values=new Float64Array(clear.length);
    for (let j=0,k=0;j<h;j++) for (let i=0;i<w;i++,k++) {
      const x=(x0+i*dx)*stretch,z=(z0+j*dz)*stretch,d=distance(clear[k]);
      values[k]=form==="morocco" ? atlas(x,z,d,seed,flow) : form==="norway" ? fjell(x,z,d,seed) :
        form==="redwood" ? redwood(x,z,d,seed) : form==="touge" ? touge(x,z,d,seed) :
        form==="grandprix" ? grandprix(x,z,d,seed) : tijuca(x,z,d,seed);
    }
    // Norway's gabbro stands at up to 60 degrees.
    // Grand Prix banks stay mowable, as in songgp.STEEPEST.
    slopes(values,grid,form==="grandprix" ? .5 : form==="touge" ? pass.steepest : form==="redwood" ? wood.steepest : form==="morocco" ? 1.4 : form==="norway" ? 1.7 : 1.65);
  } else values=planet(grid,settings,distance);
  for (let k=0;k<values.length;k++) values[k]=base[k]+values[k]*relief/LANDSCAPES[form].relief;
  if (coast && relief) shoreHeights(grid,values,coast,settings);
  return mountainHeights(grid,settings,values);
}
