import {dimensions,pits,worlds} from "../designCatalog";
import {BAY,besidePit,pitAt,pitSide,roadAt,type Course,type Frame,type Span} from "./designCourse";
import {gateSites,streetSpan} from "./designSigns";
import rules from "./songRules.json";
import type {FastDesign} from "./fastDesign";
import type {Placement,terrainSampler} from "./scenery";
import type {ModelSizes} from "./sceneryCatalog";
import type {TerrainSites} from "./terrain";

interface Mount {
  out?:number; height?:number; advance?:number; along?:boolean; reverse?:boolean;
  width?:number; depth?:number; vertical?:number; anchor?:boolean; mirror?:boolean;
}
type Put=(key:string,f:Frame,options?:Mount)=>void;

/** Preserve each Blender socket relative to its original assembly. All three axes follow the bank.
 * The ground objects run lengthwise with X forward, overhead kits with -Z forward. Pure. */
export function mount(key:string,f:Frame,bank:ModelSizes,{out=0,height=0,advance=0,along=false,reverse=false,
               width=1,depth=1,vertical=1,anchor=false,mirror=false}:Mount):Placement {
  const sign=reverse ? -1 : 1;
  const x=(along ? f.forward : f.right).map(v=>v*width*sign);
  const z=(along ? f.right : f.forward).map(v=>v*depth*sign*(along ? 1 : -1));
  const [localX,b,c]=anchor && bank[key].origin || [0,0,0];
  const a=mirror ? -localX : localX;
  const pos=f.at(out,height+b*vertical);
  pos.x+=a*x[0]+c*z[0]+advance*f.forward[0];
  pos.h+=a*x[1]+c*z[1]+advance*f.forward[1];
  pos.z+=a*x[2]+c*z[2]+advance*f.forward[2];
  return {key,...pos,scale:Math.max(width,depth,1),yaw:Math.atan2(-x[2],x[0]),
    pose:[...x,0,...f.up.map(v=>v*vertical),0,...z,0,pos.x,pos.h,pos.z,1]};
}

/** Divide the 9.6 m working bays into the original two-bay modules, or one portico per car. */
function garages({guide,pit,world,stands}:Course,place:Put) {
  if (!pit || !stands) return;
  // On the left the whole row is turned round, so the doors still look at the road.
  const put:Put=pitSide(pit) ? place : (key,f,options={})=>place(key,f,{...options,out:-(options.out ?? 0),reverse:!options.reverse});
  const {slots,centre}=pit,kit=pits[worlds[world].pit];
  const count=Math.ceil(slots/kit.slots);
  for (let i=0;i<count;i++) {
    const f=pitAt(guide,pit,centre+(i-(count-1)/2)*BAY*kit.slots);
    if (kit.slots===1) {
      put(kit.garage,f,{along:true,out:f.half+18.95});
      if (kit.work) put(kit.work,f,{along:true,out:f.half+15.2,height:4});
    } else {
      const team=kit.teams && i%kit.teams.length;
      put(team ? kit.garage+team : kit.garage,f,{along:true,out:f.half,anchor:true});
      if (kit.teams && team!==undefined) put(kit.teams[team],f,{along:true,out:f.half+1.75,anchor:true});
    }
  }
  // An 8 m divider module stops at the working apron. Both 63.6 m mouths stay open.
  const length=slots*BAY,n=Math.ceil(length/8);
  for (let i=0;i<n;i++) {
    const f=pitAt(guide,pit,centre+length*((i+.5)/n-.5));
    put(kit.wall,f,{along:true,out:f.half+1.75,width:length/n/8});
  }
  if (kit.side) for (const sign of [-1,1]) {
    const f=pitAt(guide,pit,centre+sign*length/4);
    put(kit.side,f,{along:true,out:f.half+1.75});
  }
}

/** Check the whole seating block against the terrain and any adjacent leg before reserving it. */
function stand(course:Course,bank:ModelSizes,ground:ReturnType<typeof terrainSampler>,sites:TerrainSites,put:Put) {
  const key=worlds[course.world].stand;
  if (!course.pit || !course.stands || !key) return;
  const across=pitSide(course.pit) ? 1 : -1,f=pitAt(course.guide,course.pit,course.pit.centre),[w,,d]=bank[key].size;
  const out=-across*(f.half+5+d/2);
  let low=Infinity,high=-Infinity;
  for (let j=-4;j<=4;j++) for (const dz of [-d/2,0,d/2]) {
    const p=f.at(out+dz),x=p.x+j*w/8*f.forward[0],z=p.z+j*w/8*f.forward[2];
    const y=ground(x,z);
    if (y===null || sites.nearest(x,z).d<3) return;
    const rise=y-p.h-j*w/8*f.forward[1];
    low=Math.min(low,rise); high=Math.max(high,rise);
  }
  if (high-low>Math.max(3,-bank[key].bottom)) return;
  put(key,f,{along:true,reverse:across>0,out,height:high});
}

function gates(course:Course,put:Put) {
  const {gate}=worlds[course.world];
  for (const {f,finish} of gateSites(course)) {
    // The timing board and both tower faces have dedicated fittings in songlamps.gates.
    if (gate==="medina" || gate==="beco") {
      const medina=gate==="medina",span=medina ? 10*Math.max(1,(f.half+1)/6) : f.half+2.6;
      for (const side of [-1,1]) {
        put("streets:work",f,{anchor:true,out:side*.38*span,height:8.405,advance:medina ? -1.01 : -1.1,reverse:true});
        if (medina) for (const face of [-1,1])
          put("streets:sconce",f,{anchor:true,out:side*span,height:5.76,advance:face*1.225,reverse:face<0});
      }
    }
    if (gate==="alpine") {
      const out=f.half+3,n=Math.round(out);
      for (const side of [-1,1]) put("alpine_gate:tower",f,{out:out*side});
      for (let i=0;i<n;i++) put("alpine_gate:beam",f,{out:-out+(i+.5)*2*out/n,
        width:out/n,height:5.45});
      put("alpine_gate:board",f,{anchor:true,reverse:true});
    } else if (gate==="grandprix") {
      // The 20 m beam runs from post to post. The lights and title stay centred at their original size.
      const out=f.half+rules.shoulder+1.4,kit="grandprix_gate:"+(finish ? "finish" : "start");
      for (const side of [-1,1]) put(kit+"leg",f,{anchor:true,reverse:true,out:out*side});
      put(kit+"beam",f,{anchor:true,reverse:true,width:out/10});
      put(kit+"sign",f,{anchor:true,reverse:true});
    } else if (gate==="norway" || gate==="redwood") {
      const out=f.half+(gate==="redwood" ? 3.2 : 2.4),kit=gate+"_gate:"+(finish ? "finish" : "start");
      for (const side of [-1,1]) put(kit+"leg",f,{out:out*side});
      put(kit+"beam",f,{anchor:true,reverse:true,width:out/10});
      if (!finish || gate==="norway") put(kit+"sign",f,{anchor:true,reverse:true});
    } else if (gate==="medina") {
      put("medina:racegate",f,{width:Math.max(1,(f.half+1)/6)});
    } else if (gate==="halong" || gate==="amalfi") {
      // The front of the gate looks back at the grid. Its posts stand 10 m from the middle.
      put(gate+":timing",f,{width:(f.half+3.5)/10,reverse:true});
    } else if (gate==="touge") {
      const out=streetSpan(f,gate);
      put("touge:gatespan",f,{anchor:true,reverse:true,width:out/10});
      for (const side of [-1,1]) put("touge:gatepost",f,{anchor:true,out:side*out});
    } else if (gate==="beco") {
      const out=streetSpan(f,gate);
      put("beco:gantry",f,{height:5.5,width:out/10});
      for (const side of [-1,1]) put("beco:pier",f,{out:side*(out-.3)});
    } else {
      put("jet:case",f,{anchor:true,width:(f.half+2)/8});
      for (const mirror of [false,true]) put("jet:rotor",f,{anchor:true,width:(f.half+2)/8,mirror});
    }
  }
}

/** Use Song Space's 108 m slots and its three alternating encounters. The carrier needs
 * a straight sightline, three arms at 18 m pitch, then a clear gap before the wheel. */
function orbit(course:Course,span:Span,number:number,seed:number,put:Put) {
  const {guide}=course,{from,to}=span;
  const length=worlds[course.world].structures.encounter!;
  const count=Math.max(1,Math.floor((to-from)/length)),step=(to-from)/count;
  for (let i=0;i<count;i++) {
    const start=from+i*step,mid=start+step*.5,f=roadAt(guide,mid);
    const kind=(number+seed+i)%3;
    if (kind===0) {
      put("orbital:carrier",roadAt(guide,mid-8),{height:16,anchor:true});
      // Both rings have a 22 m clear radius, including the two metre margin.
      const size=Math.max(1,(f.half+14)/22);
      const ring={anchor:true,width:size,vertical:size,depth:size};
      for (let j=-1;j<=1;j++) put("orbital:cradle",roadAt(guide,mid-8+j*18),ring);
      put("orbital:wheel",roadAt(guide,start+step-4),ring);
    } else if (kind===1) {
      put("orbital:mirror",f,{height:19,anchor:true});
    } else {
      const side=(seed+i)%2 ? 1 : -1;
      put("orbital:geode",f,{out:side*(f.half+37),height:10});
      for (const [j,t] of [.1,.32,.58,.86].entries()) {
        const a=roadAt(guide,start+step*t);
        put("orbital:debris",a,{out:[side,-side,0,-side][j]*(a.half+26),height:j===2 ? 22 : 8});
      }
    }
  }
}

/** Fixed hardware mounts along a fitted shell. The casing and fan share the same frame. */
function tunnel(course:Course,span:Span,number:number,seed:number,put:Put) {
  const {guide,world}=course,{from,to,bays}=span;
  const {type,crowns,roofs,equipment}=worlds[world].structures;
  if (type==="shipyard") return orbit(course,span,number,seed,put);
  if (type==="lavatube") return;
  const city=type==="city",oil=type==="refinery",step=(to-from)/bays;
  const style=(number+seed)%3;
  if (city || oil) for (const s of [from,to]) {
    const f=roadAt(guide,s),width=Math.max(.78,f.half/6);
    const options={width,anchor:true,reverse:s===to};
    if (oil) {
      put("wasteland:gate",f,options);
      put("wasteland:"+crowns![style],f,options);
    } else put("portal",f,options);
  }
  for (let i=0;i<bays;i++) {
    const s=from+i*step,f=roadAt(guide,s+step/2),width=Math.max(.78,f.half/6);
    if (city) put("tunnel_lit:glass",f,{width,height:7.2711});
    if (oil) {
      put("wasteland:glass",f,{width,height:7.55});
      if (i%4!==3) {
        const key=roofs![(style+i)%3];
        put("wasteland:"+key,roadAt(guide,s),{width,depth:step/18,anchor:true});
      }
      if (i%3===0) {
        const key=equipment![style];
        put("wasteland:"+key,f,{out:-(f.half+5)});
      }
      if (i===Math.floor(bays/2)) put("wasteland:"+equipment![3],f,{out:f.half+4.15});
    }
    if (i%4!==1 || i>=bays-1) continue;
    if (type==="glacier") {
      // The Glacier shaft is at (5.45, 7.53, -7.46) in the full 18 m source bay.
      const offset=Math.min(7.7,4+f.half*.25);
      for (const out of [-offset,offset]) {
        const base=roadAt(guide,f.s-9);
        for (const key of ["glacier:mount","glacier:rotor"]) put(key,base,{out:out-5.45,anchor:true});
      }
    } else for (const out of f.half>=8 ? [-f.half/4,f.half/4] : [0]) {
      put(city ? "fan:case" : "vault_desert:mount",f,{out,anchor:true});
      put(city ? "fan:spinner" : "vault_desert:rotor",f,{out,anchor:true});
    }
  }
}

/** Leave an approach clear at the gate and each tunnel mouth, and both sides of the pit lane. Pure. */
export function occupied({pit,spans,start,finish,world}:Course,s:number,side:number,margin:number) {
  if (pit && side===pitSide(pit) && besidePit(pit,s,margin)) return true;
  if (Math.abs(s-start)<margin+2 || Math.abs(s-finish)<margin+2 ||
      Math.abs(s-start-Math.min(dimensions.gateLead,(finish-start)*.42))<margin+2) return true;
  return worlds[world].structures.type!=="shipyard" && spans.some(({from,to})=>s>=from-margin-4 && s<=to+margin+4);
}

function crossings(course:Course,put:Put) {
  const {guide,world,pit,finish}=course;
  const {gate,structures:{type,lamps}}=worlds[world];
  let index=0;
  // City skybridges and the open planet arches occupy clear stretches between vaults.
  for (let s=90;s<finish-42;s+=54) {
    if (occupied(course,s,1,18) || course.spans.some(span=>s>=span.from && s<=span.to) || besidePit(pit,s,18)) continue;
    const f=roadAt(guide,s);
    if (course.blocked?.(f.x,f.z)) continue;
    const width=Math.max(.85,f.half/6);
    if (type==="city") put("overhead#"+index%4,f,{width,anchor:true});
    if (lamps?.length) put(lamps[index%lamps.length],f,{width,height:6.5});
    if (index%5===0) {
      if (type==="canopy") for (const role of ["bridge","vine","tree"]) put("canopy:"+role,f,{anchor:true,width});
      if (type==="aquarium") put(index%2 ? "oceanpass:rockgate" : "oceanpass:reefarch",f,{width});
    }
    if (gate==="medina") {
      const a=roadAt(guide,s+20);
      const turn=f.forward[0]*a.forward[2]-f.forward[2]*a.forward[0];
      if (Math.abs(turn)>.17) put(turn<0 ? "medina:turnleft" : "medina:turnright",f,{out:f.half+2});
    }
    index++;
  }
}

/** The same stations and banked frames drive the local preview, AC and Blender. Pure. */
export function structures(sites:TerrainSites,design:FastDesign,bank:ModelSizes,ground:ReturnType<typeof terrainSampler>) {
  const items:Placement[]=[],course=sites.course;
  if (!course) return items;
  const put:Put=(key,f,options={})=>items.push(mount(key,f,bank,options));
  garages(course,put);
  stand(course,bank,ground,sites,put);
  gates(course,put);
  course.spans.forEach((span,i)=>tunnel(course,span,i,design.seed,put));
  const {world,covered,gates:showGates}=course;
  const {gate,structures:kit}=worlds[world];
  if (kit.lamps || (gate==="medina" ? showGates : covered)) crossings(course,put);
  return items;
}
