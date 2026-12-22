import {field} from "./alpine";
import {clamp} from "./curves";
import {smooth,type GeneratedTerrain} from "./landscape";
import type {ShapedLand} from "./terrainCliffs";
import {planetField} from "./worldRelief";

// The Song-world colour ramps use display RGB. Keep the fine, repeating
// runoff tile for gravel and flecks without repeating the large-scale colour.
const sand=[[65,41,45],[113,62,45],[154,97,60],[197,138,82],[228,172,103],[242,199,144],[255,228,183]];
const basalt=[[12,10,18],[30,26,37],[50,47,60],[79,81,92],[131,123,123]];
const melt=[[0,0,0],[111,4,1],[228,15,2],[255,67,1],[255,200,39]];
const moss=[[9,36,39],[12,64,53],[37,98,54],[84,138,49],[143,174,77]];
const snow=[[9,21,54],[28,54,100],[48,96,142],[82,150,181],[161,197,221],[208,227,250],[248,254,255]];
const violet=[[14,8,33],[34,18,60],[65,31,99],[111,53,141],[174,84,175]];
const reef=[[3,19,53],[7,54,95],[13,118,144],[65,171,177],[124,219,211],[194,248,243]];

const unit=(t:number)=>clamp(t,0,1);
function ramp(palette:number[][],t:number,k:number) {
  const x=unit(t)*(palette.length-1),lo=Math.min(Math.floor(x),palette.length-2);
  return palette[lo][k]+(palette[lo+1][k]-palette[lo][k])*(x-lo);
}

/** Match the Song basin gradients with the Studio field that actually shapes
 * each ridge. Use mesh normals to follow the finished banks. Lighting from the
 * renderer is separate, so the slope contribution here is deliberately light. Pure. */
export function planetColours({positions:p,distances}:ShapedLand,normal:Float32Array,settings:GeneratedTerrain) {
  const {form,seed,relief}=settings;
  if (form==="city" || form==="space" || form==="alpine" || form==="favelas" || form==="morocco" || form==="norway") return;
  const region=planetField(settings);
  const c=new Uint8ClampedArray(4*distances.length);
  for (let i=0;i<distances.length;i++) {
    const x=p[3*i],z=p[3*i+2],h=p[3*i+1],d=distances[i];
    const nx=normal[3*i],nz=normal[3*i+2],slope=Math.hypot(nx,nz);
    const facing=.14*nz-.12*nx,zone=region(x,z);
    const fine=field(x,z,24,seed+110)-.5;
    const start=4*i;
    c[start+3]=255;
    if (form==="ocean") {
      // The reference bed drops 65 metres starting beyond the shallow reef.
      const depth=smooth(unit((d-95)/240))*relief/65;
      const light=.48+facing-.28*depth+.065*zone+.09*fine;
      for (let k=0;k<3;k++) c[start+k]=ramp(reef,light,k);
    } else if (form==="desert") {
      const wind=2*field(x,z,95,seed+108)-1,light=.5+facing+.055*Math.sin(h/3)+.042*wind+.1*fine;
      const salt=unit(2*(-zone-.55)+.07*wind);
      for (let k=0;k<3;k++) {
        const chalk=[213,200,176][k]+(light-.5)*53;
        c[start+k]=ramp(sand,light,k)*(1-salt)+salt*chalk;
      }
    } else if (form==="lava") {
      const light=.42+facing+.16*fine;
      const heat=unit(1-3.43*Math.abs(zone+.075*fine))*unit((d-50)/25);
      for (let k=0;k<3;k++) c[start+k]=ramp(basalt,light,k)*(1-heat)+ramp(melt,heat,k);
    } else if (form==="ice") {
      const cracks=Math.abs(zone+.18*fine),strata=h/4+x/31+z/48;
      const cut=unit((slope-.24)*2)*(.063*Math.sin(strata)+.048*Math.cos(2.4*strata));
      const light=.78+facing-.36*slope+cut-.43*Math.exp(-36*cracks)-.17*Math.exp(-5*cracks)+.08*fine;
      for (let k=0;k<3;k++) c[start+k]=ramp(snow,light,k);
    } else if (form==="alien") {
      const growth=unit((d-35)/46),strands=Math.abs(zone+.17*fine);
      const glow=(.93*Math.exp(-29*strands)+.38*Math.exp(-5*strands))*growth;
      const warm=field(x,z,153,seed+109),light=.55+facing+.13*zone+.07*Math.sin(21*zone+fine)*growth;
      for (let k=0;k<3;k++) {
        const hue=[25,173,180][k]*(1-warm)+[226,95,14][k]*warm;
        c[start+k]=ramp(violet,light,k)+glow*hue;
      }
    } else {
      const grass=unit((d-34+3*zone+fine)/20),light=.6+facing-.17*slope+.076*zone+.14*fine;
      for (let k=0;k<3;k++) {
        const loam=[49,78,40][k]+7*zone+12*fine;
        c[start+k]=loam*(1-grass)+grass*ramp(moss,light,k);
      }
    }
  }
  return new Uint8Array(c.buffer);
}
