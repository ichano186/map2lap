import {worlds} from "../designCatalog";
import {clamp} from "./curves";
import {roadAt,pitPaint,pitRoom,pitSide,type Frame,type Course,type Span} from "./designCourse";
import type {DesignLayer} from "./fastDesign";
import {signs} from "./designSigns";
import {smooth} from "./landscape";
import {decode,type Mesh,type PackedPart,type Part} from "./model";
import {normals} from "./terrainSkin";

type Source=(key:string)=>Part[];
export type ShellKit=Record<string,PackedPart[]>;
/** paintable: runoff on the ground, which takes the texture brush as the land does. */
export interface Shell extends Mesh {collision:boolean;layer?:DesignLayer;paintable?:boolean;fringe?:boolean}
type Bay={s:number;scale:number;index:number;span:Span;reverse?:boolean};

/** Reproduce the Song glacier and lava tube sections in road coordinates. The 20 m radius
 * includes a 12 m shoulder outside the lane. Preserve the hanging fittings and the lamp row. Pure. */
export function section(ice:boolean,role:string,x:number,y:number,v:number,s:number,half:number,span:Span) {
  const rigid=ice ? 3.2 : 3.6;
  const lateral=x+Math.sign(x)*(half+12-20)*clamp((Math.abs(x)-rigid)/(20-rigid),0,1);
  if (ice) {
    y+=Math.max(0,y-14)*(.22*Math.sin(s/29)+.15*Math.cos(s/11));
  } else if (role==="face" || role==="cliff") {
    // The portal's texture coordinate identifies the shared liner edge. Lift only the outer rock.
    const weight=role==="face" ? clamp(2*(1-v),0,1) : 1;
    const ramp=smooth(clamp(Math.min(s-span.from,span.to-s)/72,0,1));
    const folds=.7*Math.sin(s/29)+.45*Math.cos(s/11.3+1);
    y+=(3.5*ramp-1.5+folds)*clamp((y+4)/23,0,1)*weight;
  }
  return [lateral,y];
}

/** Above the service walk, the apartment floors stay level across a bank. Pure. */
function building(f:Frame,x:number,y:number,number:number) {
  // On a very narrow road the middle of the span must still have positive width.
  const extra=Math.max(4,f.half)-6;
  const across=x+extra*clamp(x/(y<8.5 ? 3 : 8),-1,1);
  const edge=extra+8.4;
  const reach=y<8.5 ? clamp(across,-edge,edge) : 0;
  const p=y<8.5 ? f.at(reach,y) : f.at();
  const scale=(across-reach)/Math.hypot(f.right[0],f.right[2]);
  p.x+=scale*f.right[0];
  p.z+=scale*f.right[2];
  if (y>=8.5) p.h+=y+Math.abs(f.right[1])*edge+(number%3-1)*.12*Math.max(0,y-11);
  return p;
}

/** Pressure tube from the authored 42 m cross section. Keep the first six metres vertical,
 * including at the extended right edge of a banked garage apron. Pure. */
function glazing(course:Course,f:Frame,x:number,y:number) {
  const margin=f.half+12,room=pitRoom(course.pit,f.s);
  const width=2*margin+room;
  const p=f.at(-margin-(course.pit && !pitSide(course.pit) ? room : 0)+width*(x+21)/42);
  p.h+=y+Math.max(0,y-6)*(width/42-1);
  return p;
}

export function glassAt(course:Course,s:number,x:number,y:number) {
  return glazing(course,roadAt(course.guide,s),x,y);
}

/** Bend one original part around the actual route, retaining authored UVs and vertex sharing. Pure. */
function bend(course:Course,key:string,src:Part,bays:Bay[]):Part {
  const {position:p,indices:t,material}=src,role=material.name;
  const position=new Float32Array(p.length*bays.length),indices=new Uint32Array(t.length*bays.length);
  const uv=new Float32Array(src.uv.length*bays.length);
  const ice=key.startsWith("glacier:"),lava=key.startsWith("lavatube:"),roof=key.startsWith("overpass:");
  bays.forEach(({s,scale,index,span,reverse},i)=>{
    const frames=new Map<number,Frame>();
    for (let j=0;j<p.length;j+=3) {
      const x=p[j],y=p[j+1],z=p[j+2],k=2*j/3;
      const station=s-scale*z;
      if (!frames.has(z)) frames.set(z,roadAt(course.guide,station));
      const f=frames.get(z)!;
      let u=src.uv[k],v=src.uv[k+1],point;
      if (ice || lava) {
        const [out,h]=section(ice,role,x,y,v,station,f.half,span);
        point=f.at(out,h);
        if (role==="cliff" || role==="liner") {
          if (ice) u+=station/31+z/18;
          else v-=index%4/4;
        }
      } else if (roof) point=building(f,reverse ? -x : x,y,index);
      else if (key==="aquarium:ring") point=glazing(course,f,x,y);
      else point=f.at(x+(Math.max(4,f.half)-6)*clamp(x/3,-1,1),y);
      const base=i*p.length+j;
      position[base]=point.x; position[base+1]=point.h; position[base+2]=point.z;
      uv[2*base/3]=u; uv[2*base/3+1]=v;
    }
    const offset=i*p.length/3,flip=scale<0 && !reverse;
    for (let k=0;k<t.length;k+=3) {
      const j=i*t.length+k;
      indices[j]=offset+t[k+(flip ? 2 : 0)];
      indices[j+1]=offset+t[k+1];
      indices[j+2]=offset+t[k+(flip ? 0 : 2)];
    }
  });
  return {position,indices,uv,normal:normals(position,indices),material};
}

/** Sweep the original glass profile over the entire course. Rings and texture repeats
 * share a whole number of 32 m bays. Use a shared edge between adjacent culling blocks. Pure. */
function panes(course:Course,src:Part,count:number):Shell[] {
  const profile=[];
  for (let i=0;i<src.position.length;i+=3) if (src.position[i+2]===0) {
    profile.push({x:src.position[i],y:src.position[i+1],v:src.uv[2*i/3+1]});
  }
  profile.sort((a,b)=>b.v-a.v);
  const {guide,open}=course,end=guide.at(-1)!.s,cols=profile.length;
  const result:Shell[]=[];
  // Bound the glass draw calls to about eight supports even on long straights.
  const stations=[0];
  for (const row of guide.slice(1)) {
    const s=stations.at(-1)!;
    const pieces=Math.ceil((row.s-s)/4);
    for (let i=1;i<=pieces;i++) stations.push(s+(row.s-s)*i/pieces);
  }
  for (let first=0;first<stations.length-1;) {
    let last=first+1;
    while (last<stations.length-1 && stations[last+1]-stations[first]<=256) last++;
    const rows=last-first+1;
    const position=new Float32Array(rows*cols*3),uv=new Float32Array(rows*cols*2);
    const indices=new Uint32Array((rows-1)*(cols-1)*6);
    let at=0;
    for (let i=0;i<rows;i++) {
      const s=stations[first+i],f=roadAt(guide,!open && first+i===stations.length-1 ? 0 : s);
      profile.forEach(({x,y,v},j)=>{
        const k=i*cols+j,p=glazing(course,f,x,y);
        position.set([p.x,p.h,p.z],k*3);
        uv.set([s*count/end,v],k*2);
        if (i<rows-1 && j<cols-1) {
          indices.set([k,k+cols,k+1,k+1,k+cols,k+cols+1],at);
          at+=6;
        }
      });
    }
    result.push({name:"aquarium_pane_"+first,collision:true,parts:[{
      position,indices,uv,normal:normals(position,indices),material:src.material,
    }]});
    first=last;
  }
  return result;
}

/** Per role, share the decoded material and source geometry across all culling blocks. Pure. */
export function fitShells(course:Course,source:Source):Shell[] {
  if (!course.covered) return [];
  const result:Shell[]=[],{world,spans,guide}=course;
  const pieces=new Map<string,Bay[]>();
  function add(key:string,bay:Bay) {
    if (!pieces.has(key)) pieces.set(key,[]);
    pieces.get(key)!.push(bay);
  }
  const {type}=worlds[world].structures;
  if (type==="aquarium") {
    const to=guide.at(-1)!.s,bays=Math.max(1,Math.round(to/32)),span={from:0,to,bays};
    for (let i=0;i<bays;i++) add("aquarium:ring",{s:(i+.5)*to/bays,scale:1,index:i,span});
    result.push(...panes(course,source("aquarium:pane")[0],bays));
  }
  const cave=type==="glacier" || type==="lavatube" ? type : undefined;
  spans.forEach((span,n)=>{
    const {from,to,bays}=span,step=(to-from)/bays,scale=step/18;
    if (cave) for (const s of [from,to]) {
      add(cave+":portal",{s,scale:s===from ? 1 : -1,index:n,span});
      if (type==="glacier") add("glacier:sign",{s,scale:1,index:n,span});
    }
    for (let i=0;i<bays;i++) {
      const s=from+step*i,bay={s,scale,index:i,span};
      if (cave) add(cave+":bay",bay);
      if (type==="refinery") add("wasteland:arch",bay);
      if (type!=="city") continue;
      for (let j=0;j<3;j++) add(j===1 ? "tunnel_lit" : "tunnel",{...bay,s:s+j*step/3});
      const gates=["Gateway","Cinema","Works"],roofs=["Service","Tanks","Annex"];
      const reverse=i===bays-1;
      const name=i===0 ? gates[n%3] : reverse ? gates[(n+2)%3] : roofs[(i+n)%3];
      add("overpass:"+name,{s:reverse ? to : s,scale:reverse ? -scale : scale,index:n,span,reverse});
    }
  });
  for (const [key,bays] of pieces) {
    const parts=source(key);
    // Eight 18 m bays per block, fewer than the AC vertex limit for the original liners.
    for (let i=0;i<bays.length;) {
      let j=i+1;
      while (j<bays.length && j<i+8 && bays[j].s-bays[i].s<=144) j++;
      const block=bays.slice(i,j);
      for (const part of parts) {
        const role=part.material.name;
        const family=key.replace("lavatube","lava_tube").replace(":","_");
        const collision=role==="liner" || role==="panel" || key==="wasteland:arch";
        const fitted=bend(course,key,part,block);
        const shell:Shell={name:family+"_"+role+"_"+i,collision,parts:[fitted]};
        if (key==="glacier:bay" && role==="glass") {
          // Each Ice bay has two separate light cores. Keep their centres
          // after the arch has been bent to the road and its crossfall.
          shell.reflections=[];
          const p=part.position;
          for (let b=0;b<block.length;b++) for (const sign of [-1,1]) {
            const centre=[0,0,0];
            let n=0;
            for (let v=0;v<p.length;v+=3) if (sign*p[v]>0) {
              for (let j=0;j<3;j++) centre[j]+=fitted.position[b*p.length+v+j];
              n++;
            }
            if (n) shell.reflections.push(centre.map(v=>v/n));
          }
        }
        result.push(shell);
      }
      i=j;
    }
  }
  return result;
}

export function fitted(course?:Course,kit?:ShellKit) {
  if (!course) return [];
  const surfaces=kit ? fitShells(course,key=>kit[key].map(decode)) : [];
  const paint=course.detailed && pitPaint(course);
  if (paint) surfaces.push(paint);
  return surfaces.concat(signs(course));
}
