import {cellOf} from "../editor/scene/instanceCells";
import type {DesignLayer} from "./fastDesign";
import type {Placement} from "./scenery";
import type {ModelSizes} from "./sceneryCatalog";
import type {Bounds} from "./terrainField";

// Keep some ambient light in dense, overlapping shadows.
const SHADE_LIMIT=190;

/** Project soft contact shadows into the terrain shader, including on steep hillsides. */
export function shadeMap(items:Placement[],pixels:Uint8Array,{x0,z0,x1,z1}:Bounds,width=Math.sqrt(pixels.length)) {
  const height=pixels.length/width,sx=width/(x1-x0),sz=height/(z1-z0);
  pixels.fill(0);
  for (const {shade:r,shadeAt,...p} of items) {
    if (!r) continue;
    const [x,z]=shadeAt ?? [p.x,p.z];
    const cx=(x-x0+r*.19)*sx,cz=(z-z0+r*.13)*sz;
    const rx=Math.max(1,r*sx*1.35),rz=Math.max(1,r*sz*1.24);
    const coverage=Math.min(1,r*r*sx*sz);
    for (let j=Math.max(0,Math.floor(cz-rz));j<height && j<=cz+rz;j++) {
      for (let i=Math.max(0,Math.floor(cx-rx));i<width && i<=cx+rx;i++) {
        const weight=1-((i+.5-cx)/rx)**2-((j+.5-cz)/rz)**2;
        if (weight>0) pixels[j*width+i]=Math.min(SHADE_LIMIT,pixels[j*width+i]+130*coverage*weight*weight);
      }
    }
  }
}

/** Use square metres per pixel in both directions. A square texture turns a tree's shadow
 * into a long stripe on a narrow stage. Keep the image around one megapixel at most. Pure. */
export function shadowField(items:Placement[],bounds:Bounds) {
  const w=bounds.x1-bounds.x0,d=bounds.z1-bounds.z0;
  const pitch=Math.max(1.5,Math.max(w,d)/4096,Math.sqrt(w*d)/1024);
  const width=Math.ceil(w/pitch),height=Math.ceil(d/pitch);
  const pixels=new Uint8Array(width*height);
  shadeMap(items,pixels,bounds,width);
  return {pixels,width,height};
}

export interface InstanceCell {
  start:number;
  count:number;
  x:number;
  h:number;
  z:number;
  radius:number;
  extent:number;
  minRange?:number;
}
export interface InstanceBatch {layer?:DesignLayer;key:string; cells:InstanceCell[]; matrices:Float32Array}
export interface SceneryPacket {batches:InstanceBatch[]; trees:number; count:number}

export interface LayerMask {layer?:DesignLayer;trees:number;count:number;shade?:Uint8Array}

/** A group and its foundations form one draw list. Cache their contact shadows separately so
 * a visibility edit can run on the next frame, even when there are half a million trees. Pure. */
export function layerBatches(items:Placement[],bank:ModelSizes,bounds?:Bounds) {
  const grouped=new Map<DesignLayer|undefined,Placement[]>();
  for (const p of items) {
    if (!grouped.has(p.layer)) grouped.set(p.layer,[]);
    grouped.get(p.layer)!.push(p);
  }
  const packet:SceneryPacket={count:items.length,trees:0,batches:[]};
  const layers:LayerMask[]=[];
  for (const [layer,group] of grouped) {
    const {batches,trees,count}=packScenery(group,bank);
    for (const batch of batches) batch.layer=layer;
    packet.batches.push(...batches);
    packet.trees+=trees;
    const shade=bounds && group.some(p=>p.shade) ? shadowField(group,bounds).pixels : undefined;
    layers.push({layer,trees,count,shade});
  }
  return {packet,layers};
}

/** The terrain owns the texture into which all visible layers cast their shadows. Pure. */
export function previewLayers(items:Placement[],bank:ModelSizes,bounds:Bounds) {
  return {...layerBatches(items,bank,bounds),shadows:shadowField([],bounds)};
}

/** Combine contact shadows with the same capped addition as shadeMap so overlaps stay identical. */
export function visibleLayers(layers:LayerMask[],pixels:Uint8Array,hidden:DesignLayer[]=[]) {
  let trees=0,count=0;
  pixels.fill(0);
  for (const mask of layers) {
    if (mask.layer && hidden.includes(mask.layer)) continue;
    trees+=mask.trees;
    count+=mask.count;
    const shade=mask.shade;
    if (shade) for (let i=0;i<shade.length;i++) pixels[i]=Math.min(SHADE_LIMIT,pixels[i]+shade[i]);
  }
  return {trees,count};
}

/** Write one column-major transform without constructing a renderer in the worker.
 * A local Z rotation pitches the rail before the world Y rotation turns it along the road. */
function write(m:Float32Array,k:number,p:Placement,base:boolean,bank:ModelSizes) {
  if (p.pose && !base) { m.set(p.pose,k); return; }
  const {x,h,z,yaw,scale,stretch=1,tilt=0,foundation=0}=p;
  const [width,,depth]=bank[p.key].size;
  const w=base ? width*scale*.92 : scale*stretch;
  const y=base ? foundation : scale,d=base ? depth*scale*.92 : scale;
  const [a,,b]=base && bank[p.key].middle || [0,0,0];
  const c=Math.cos(yaw),s=Math.sin(yaw),u=Math.cos(tilt),v=Math.sin(tilt);
  m[k]=c*u*w; m[k+1]=v*w; m[k+2]=-s*u*w;
  m[k+4]=-c*v*y; m[k+5]=u*y; m[k+6]=s*v*y;
  m[k+8]=s*d; m[k+10]=c*d;
  m[k+12]=x+(c*a+s*b)*scale; m[k+13]=h-(base ? foundation/2 : 0); m[k+14]=z+(c*b-s*a)*scale; m[k+15]=1;
}

function batch(key:string,groups:Map<string,Placement[]>,bank:ModelSizes):InstanceBatch {
  const cells:InstanceCell[]=[];
  let count=0;
  for (const group of groups.values()) count+=group.length;
  const matrices=new Float32Array(count*16);
  let index=0;
  for (const group of groups.values()) {
    const start=index;
    let x0=Infinity,h0=Infinity,z0=Infinity,x1=-Infinity,h1=-Infinity,z1=-Infinity,extent=0;
    for (const p of group) {
      const k=16*index++;
      write(matrices,k,p,!key,bank);
      let {x,h,z}=p;
      // The visible tip of a trimmed strip may be a hundred metres from its pivot.
      if (p.fitted?.middle) {
        const [u,v,w]=p.fitted.middle;
        x+=matrices[k]*u+matrices[k+4]*v+matrices[k+8]*w;
        h+=matrices[k+1]*u+matrices[k+5]*v+matrices[k+9]*w;
        z+=matrices[k+2]*u+matrices[k+6]*v+matrices[k+10]*w;
      }
      x0=Math.min(x0,x); x1=Math.max(x1,x);
      h0=Math.min(h0,h); h1=Math.max(h1,h);
      z0=Math.min(z0,z); z1=Math.max(z1,z);
      const [w,height,d]=bank[p.key].size;
      extent=Math.max(extent,Math.max(w*(p.stretch ?? 1),height,d)*p.scale);
    }
    // Include a complete model beyond the outermost foot so that tall canopies stay in view.
    cells.push({start,count:index-start,x:(x0+x1)/2,h:(h0+h1)/2,z:(z0+z1)/2,extent,
      radius:.5*Math.hypot(x1-x0,h1-h0,z1-z0)+1.25*extent});
  }
  return {key,cells,matrices};
}

/** Group the worker's transforms into transferable arrays, one range per cell and model.
 * Crossing a cell boundary with the camera never requires regenerating the landscape. Pure. */
export function packScenery(items:Placement[],bank:ModelSizes):SceneryPacket {
  const models=new Map<string,Map<string,Placement[]>>();
  let trees=0;
  function push(key:string,p:Placement,cell:string) {
    if (!models.has(key)) models.set(key,new Map());
    const groups=models.get(key)!;
    if (!groups.has(cell)) groups.set(cell,[]);
    groups.get(cell)!.push(p);
  }
  for (const item of items) {
    const cell=cellOf(item.x,item.z);
    push(item.key,item,cell);
    if (item.foundation) push("",item,cell);
    if (item.key.startsWith("tree/")) trees++;
  }
  return {batches:Array.from(models,([key,groups])=>batch(key,groups,bank)),trees,count:items.length};
}
