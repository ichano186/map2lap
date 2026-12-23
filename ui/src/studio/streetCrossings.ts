import {worlds,type StreetCrossing} from "../designCatalog";
import {roadAt,type Frame} from "./designCourse";
import {mount,occupied} from "./designStructures";
import type {Landscape} from "./scenery";
import {railOptions} from "./sceneryCatalog";
import {RAIL_SETBACK} from "./streetEquipment";
import type {TerrainSites} from "./terrain";
import {markets} from "./vergePlan";

/** Distance from the centre to the wider rim, along the banked cross section.
 * The footway behind a kerb can support a pier. A runoff must stay open. Pure. */
function opening({sockets}:TerrainSites,{half,row,t}:Frame,rail:number) {
  if (!sockets) return half;
  const rim=(k:number)=>{
    const a=sockets.rows[k],b=sockets.rows[k+2];
    const edge=(r:typeof a)=>(sockets.auto ? r.rim : r.outer+rail)/r.cosine;
    return (1-t)*edge(a)+t*edge(b);
  };
  return half+Math.max(rim(2*row),rim(2*row+1));
}

/** The two foundations need solid land under their full width and depth.
 * A return leg can run through the middle of a wide pier on a switchback. Pure. */
function supported({ground,sites}:Landscape,f:Frame,inner:number,outer:number,depth:number,bottom:number) {
  const steps=Math.max(1,Math.ceil((outer-inner)/2));
  for (const sign of [-1,1]) for (let i=0;i<=steps;i++) {
    const p=f.at(sign*(inner+(outer-inner)*i/steps));
    for (const along of [-depth,0,depth]) {
      const x=p.x+along*f.forward[0],z=p.z+along*f.forward[2],h=p.h+along*f.forward[1];
      const y=ground(x,z);
      if (y===null || y<h+bottom || y>h+2 || sites.nearest(x,z).d<.5) return false;
    }
  }
  return true;
}

/** Fit one roof to the guide, preserving the model's vertical clearance. */
function span(scene:Landscape,{key,halfOpening}:StreetCrossing,s:number) {
  const {sites,bank,reserve,add}=scene,course=sites.course!;
  const {size:[w,,d],bottom}=bank[key],depth=d/2;
  const {guide}=course,length=guide.at(-1)!.s;
  if (s<depth || s>length-depth || occupied(course,s,1,depth+4)) return;
  const f=roadAt(guide,s),a=roadAt(guide,s-depth),b=roadAt(guide,s+depth);
  // As in songmorocco, a roof must not wrap a blind bend. Sample the
  // approaches too, even for the short, shallow shade structures.
  const before=roadAt(guide,s-8).right,after=roadAt(guide,s+8).right;
  if (Math.hypot(...before.map((v,i)=>v-after[i]))>.28 || course.blocked?.(f.x,f.z)) return;
  // Keep the 1.1 m walkway from songmorocco clear beyond the kerb or
  // the outer face of the widest rail on an authored strip.
  const rail=RAIL_SETBACK+Math.max(...railOptions(course.world).flat().map(k=>bank[k].size[2]));
  const inner=Math.max(...[a,f,b].map(frame=>opening(sites,frame,rail)))+1.1;
  const width=inner/halfOpening,outer=Math.max(inner,w*width/2);
  if (!supported(scene,f,inner,outer,depth,bottom)) return;
  const model=mount(key,f,bank,{width});
  const box={w:outer,d:depth,c:Math.cos(model.yaw),s:Math.sin(model.yaw)};
  if (reserve(f.x,f.z,Math.hypot(outer,depth),box)) add(model);
}

/** Catalogue crossings mark settlement entrances and exits or repeat through
 * the street. Measure every station on the centreline, never on a kerb. */
export function streetCrossings(scene:Landscape) {
  const {sites,design}=scene,kit=worlds[design.world].structures.crossings;
  if (!sites.course || !kit) return;
  for (const {start,end} of markets(sites.guide.at(-1)!.s)) for (const model of kit) {
    const {repeat}=model;
    if (repeat) {
      for (let s=start+repeat.from;s<end-repeat.leave;s+=repeat.every) span(scene,model,s);
    } else {
      span(scene,model,start);
      span(scene,model,end);
    }
  }
}
