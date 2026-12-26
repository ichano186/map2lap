import type {SongDesign} from "../musicSettings";
import {ease,field} from "./alpine";
import {clamp} from "./curves";
import {isEarth,noise,smooth} from "./landscape";
import {redwood} from "./songRules.json";
import type {RoadLines} from "./roadLook";
import type {StreetPaint} from "./measured/roadPictures";
import type {ShapedLand} from "./terrainCliffs";

/** Another colour for a scan, in display RGB. mean: how bright the scan is on average, so that its light and dark places stay. */
export interface Dye {colour:number[]; mean:number}
/** metres: the width of one repeat. along: its height, where that differs. whole: its shapes are too large to shift it from place to place, which
 * would cut them up. */
export interface SurfaceTile {texture:string; metres:number; along?:number; normal?:string; dye?:Dye; source?:string; whole?:boolean}
/** A surface that parts of a road have. name: of its material, where that differs from its picture, since the grass shader knows it by name. */
export interface RoadVariant extends SurfaceTile {name?:string}
/** metres: the length of one repeat. across: its width, for a scan that lies in metres. Without it the scan holds the lanes and their lines and is
 * stretched over the whole road. mean: its colour. lines: what is drawn on it,
 * where the picture has none. span: the picture lies on the lanes, with so many left of the middle and so many in all. bare, counts: other pictures of this road, see designRoad. */
export interface RoadTile extends SurfaceTile {wet?:boolean; emissive?:boolean; variants?:RoadVariant[]; pit?:string; across?:number; mean?:number[]; lines?:RoadLines; span?:[number,number];
  pictures?:StreetPaint[];
  bare?:SurfaceTile & {lines:RoadLines;variants?:RoadVariant[]}; counts?:Record<number,string>}
export type RoadKit=Partial<Record<SongDesign,RoadTile>>;
/** layers: the scans of a design. base: the one ground of land without a design, which has no layers and meets the rock of cliff. */
export interface TerrainSkin {layers:SurfaceTile[]; cliff?:SurfaceTile; base?:SurfaceTile}
export type GroundKit=Partial<Record<SongDesign,TerrainSkin>>;

const dyedScan=(source:string,normalMap:string|undefined,dye:Dye)=>{
  const texture=source+"_dyed_"+dye.colour.map(v=>v.toString(16).padStart(2,"0")).join("");
  return {name:texture,texture,source,normalMap,dye};
};
/** The material of a scan that lies on its own. A dyed one is a picture of its own per colour, since road and ground can share a scan. Pure. */
export const scanned=({texture,normal,dye}:SurfaceTile):{name:string;texture:string;normalMap?:string;source?:string;dye?:Dye}=>dye ? dyedScan(texture,normal,dye)
  : {name:texture,texture,normalMap:normal};

/** Area-weighted vertex normals on a triangulated surface. Pure. */
export function normals(p:Float32Array,t:Uint32Array) {
  const n=new Float32Array(p.length);
  for (let i=0;i<t.length;i+=3) {
    const a=3*t[i],b=3*t[i+1],c=3*t[i+2];
    const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
    const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
    for (let j=i;j<i+3;j++) {
      const k=3*t[j];
      n[k]+=y*w-z*v; n[k+1]+=z*u-x*w; n[k+2]+=x*v-y*u;
    }
  }
  for (let i=0;i<n.length;i+=3) {
    const length=Math.hypot(n[i],n[i+1],n[i+2]);
    if (length) { n[i]/=length; n[i+1]/=length; n[i+2]/=length; }
    else n[i+1]=1;
  }
  return n;
}

/** Weights for sand, rock, scree and palm groves along a dry riverbed as in songatlas. Pure. */
function atlas(x:number,z:number,d:number,slope:number,seed:number,rib:number) {
  const rock=ease((slope-.52)/.40);
  const channel=Math.abs(field(x,z,245,seed+20)+.24*field(x,z,66,seed+21)-.62);
  const wash=ease((.092-channel)/.065);
  const scree=(1-rock)*Math.max(wash,ease((slope-.24-.13*rib)/.34));
  const fertile=ease((field(x,z,205,seed+22)-.44)/.28);
  const bank=ease((.25-channel)/.15)*ease((250-d)/90);
  const garden=ease((field(x,z,330,seed+23)-.62)/.20);
  const water=Math.max(bank*fertile,garden*ease((235-d)/100));
  const grove=(1-rock-scree)*water*ease((.37-slope)/.19);
  return [Math.max(0,1-rock-scree-grove),rock,scree,grove];
}

/** Song Tijuca's heavier wet earth near the road and forest floor off the steep domes. Pure. */
function tijuca(x:number,z:number,d:number,slope:number,seed:number) {
  const rock=ease((slope-.76+.13*(field(x,z,45,seed+20)-.5))/.39);
  const soil=ease((field(x,z,94,seed+21)+.24*field(x,z,28,seed+22)-.79)/.34);
  const earth=(1-rock)*Math.max(.72*soil,.6*ease((40-d)/25));
  const forest=(1-rock-earth)*ease((field(x,z,186,seed+23)+.4*field(x,z,62,seed+24)-.24)/.42);
  return [Math.max(0,1-rock-earth-forest),rock,earth,forest];
}

/** Glades replace giant trees with ferns on the same mossy soil. Pure. */
export function glade(x:number,z:number,seed:number) {
  return ease((field(x,z,redwood.glade,seed+37)-.52)/.10);
}

/** Verge grass, rock, exposed earth and the shadowed floor of a cedar forest.
 * The first fifteen metres open onto the road, as in songtouge.layers. Pure. */
function cedar(x:number,z:number,d:number,slope:number,seed:number) {
  const rock=ease((slope-1.05+.2*(field(x,z,40,seed+20)-.5))/.4);
  const earth=(1-rock)*.7*ease((field(x,z,60,seed+21)+.3*field(x,z,19,seed+22)-.93)/.2);
  const grass=(1-rock-earth)*Math.max(ease((15-d)/6),ease((field(x,z,240,seed+23)-.74)/.1));
  return [grass,rock,earth,Math.max(0,1-rock-earth-grass)];
}

/** Moss, exposed rock, dark duff and needle litter as in songredwood.layers. Pure. */
function needles(x:number,z:number,slope:number,seed:number) {
  const rock=ease((slope-1.1)/.35);
  const moss=(1-rock)*ease((field(x,z,34,seed+41)+.35*field(x,z,11,seed+42)+.30*glade(x,z,seed)-.80)/.22);
  const duff=(1-rock-moss)*ease((field(x,z,52,seed+43)-.45)/.3);
  return [moss,rock,duff,1-rock-moss-duff];
}

/** Snow, rock, shingle and thin snow as in songnorway. It slides off walls of about 45 degrees and stays
 * longest in the gullies. Shingle lies only on a shore, and Studio's land has no water. Pure. */
function norway(x:number,z:number,slope:number,seed:number,rib:number) {
  const rock=ease((slope-.80+.20*rib+.30*(field(x,z,38,seed+20)-.5))/.34);
  const thin=(1-rock)*ease((field(x,z,60,seed+21)+.5*slope+.25*field(x,z,14,seed+22)-.86)/.22);
  return [1-rock-thin,rock,0,thin];
}

/** Mown grass near the track and closed woods on the hills (songgp.woods). Pure. */
export function lawn(x:number,z:number,d:number,slope:number,seed:number) {
  const rock=ease((slope-.85)/.3);
  const forest=(1-rock)*ease((field(x,z,260,seed+20)+.25*field(x,z,70,seed+21)-.6)/.12)*ease((d-28)/25);
  return [1-rock-forest,rock,0,forest];
}

/** Meadow, rock, scree and woodland at one point of the finished ground.
 * Imported meshes have no Studio texture weights. Sample their slope and
 * height above the nearby road directly at the proposed root instead. Pure. */
export function soilAt(world:SongDesign|undefined,x:number,z:number,distance:number,h:number,up:number,seed:number,rib=0) {
  const rise=(v:number)=>smooth(clamp(v,0,1));
  if (world && world!=="alpine" && isEarth(world)) {
    const slope=Math.sqrt(1-up*up)/Math.max(.001,up);
    return world==="grandprix" ? lawn(x,z,distance,slope,seed) : world==="touge" ? cedar(x,z,distance,slope,seed) :
      world==="redwood" ? needles(x,z,slope,seed) : world==="norway" ? norway(x,z,slope,seed,rib) :
      world==="morocco" ? atlas(x,z,distance,slope,seed,rib) : tijuca(x,z,distance,slope,seed);
  }
  const angle=Math.acos(up)*180/Math.PI;
  const jitter=noise(x/70,z/70,seed)*.5;
  const rock=Math.max(rise((angle+8*jitter-38)/10),.8*rise((h-420-60*jitter)/120));
  const fans=rise(.5+noise(x/120,z/120,seed+1)*1.6);
  const gravel=1-rise((distance-.3)/1.2);
  // Debris collects in erosion channels. Grass holds longer on the ribs between them.
  const scree=(1-rock)*Math.max(gravel,rise((angle-26-9*rib)/8)*fans,.7*rise((h-260-60*rib)/80));
  const belt=rise((distance-70)/40)*rise((280-h)/60)*rise((36-angle)/6);
  const forest=(1-rock-scree)*belt*rise(.5+4*(noise(x/330,z/330,seed+2)+.35*noise(x/110,z/110,seed+3)));
  return [Math.max(0,1-rock-scree-forest),rock,scree,forest];
}

/** Song terrain mask in RGBA order. Rock replaces grass at 38–48 degrees, with scree below
 * and a dark forest floor on sheltered ground. Use the actual Studio shoulders as the datum. Pure. */
export function layerWeights({positions:p,distances:d}:ShapedLand,normal:Float32Array,seed:number,
                             crest?:(x:number,z:number,d:number)=>number,world?:SongDesign) {
  const weights=new Float32Array(d.length*4);
  let base=0,count=0;
  for (let i=0;i<d.length;i++) if (d[i]===0) { base+=p[3*i+1]; count++; }
  base/=count || 1;
  for (let i=0;i<d.length;i++) {
    const x=p[3*i],z=p[3*i+2],h=p[3*i+1]-base;
    const up=clamp(normal[3*i+1] ?? 1,0,1);
    weights.set(soilAt(world,x,z,d[i],h,up,seed,crest?.(x,z,d[i])),4*i);
  }
  return weights;
}
