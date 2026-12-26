import {dimensions,gates} from "../designCatalog";
import {roadAt,type Course,type Frame} from "./designCourse";
import type {Shell} from "./designShells";
import rules from "./songRules.json";
import type {Paint} from "./model";

/** Give the driver 16 m ahead of the line to see the lights, like songjet. Short stages keep
 * their start and finish apart. This moves the board only, leaving the timing gates in place. Pure. */
export function gateSites({start,finish,open,guide,gate,tunnel}:Course) {
  // On a circuit both times are taken at the same line. The board may stand across the lap seam.
  const length=guide.at(-1)!.s,span=open ? finish-start : length;
  if (!gate || span<12) return [];
  const ahead=start+Math.min(dimensions.gateLead,span*.42),first=open ? ahead : ahead%length;
  return (open ? [first,finish] : [first]).map((s,i)=>({f:roadAt(guide,s),finish:i===1}))
    // A gate is taller than the ceiling of a tunnel.
    .filter(({f})=>!tunnel?.[f.row]);
}

/** A sign or lens in the driver's view, with +X right, +Y up, +Z back towards the grid. Pure. */
function panel(f:Frame,name:string,xy:number[],depth:number,material:Paint,rings=1):Shell {
  const count=xy.length/2,position=new Float32Array(count*3),normal=new Float32Array(count*3);
  const ring=count/rings;
  const uv=new Float32Array(count*2),indices=new Uint32Array((count-2*rings)*3);
  for (let i=0;i<count;i++) {
    const p=f.at(xy[2*i],xy[2*i+1]);
    position.set([p.x-depth*f.forward[0],p.h-depth*f.forward[1],p.z-depth*f.forward[2]],3*i);
    normal.set(f.forward.map(v=>-v),3*i);
    const first=i-i%ring;
    if (i-first>=2) indices.set([first,i-1,i],3*(i-2*(1+first/ring)));
  }
  if (count===4) uv.set([0,1,1,1,1,0,0,0]);
  return {name,collision:false,parts:[{position,normal,uv,indices,material}]};
}

function rectangle(w:number,bottom:number,top:number) {
  return [-w,bottom,w,bottom,w,top,-w,top];
}

/** The Touge post stands in the middle of the service shelf behind the drain. Pure. */
export function streetSpan(f:Frame,gate:string) {
  return f.half+(gate==="touge" ? rules.shoulder+rules.touge.gutter+rules.touge.shelf/2 : 2.6);
}

/** Reuse the sockets of the original timing assemblies. Each red lens is a distinct AC
 * material so the game can light it independently during a race start. Pure. */
export function signs(course:Course):Shell[] {
  const output:Shell[]=[],{gate}=course;
  if (!gate) return output;
  const alpine=gate==="alpine" || gate==="redwood",street=gate==="beco" || gate==="touge" || gate==="medina",teak=gate==="halong" || gate==="amalfi";
  const norway=gate==="norway",redwood=gate==="redwood";
  for (const {f,finish} of gateSites(course)) {
    const name=finish ? "title_finish" : "title_start",texture=name+"_"+gate;
    if (gate==="grandprix") {
      // The title fits the original 7.8 m face. Both lenses in a pod share a single AC signal.
      output.push(panel(f,"studio_"+name,rectangle(3.9,6.14,7.70),.802,{name:texture,texture}));
      if (!finish) for (let i=0;i<6;i++) {
        const name="KS_START_LIGHT_"+i,points=[];
        for (const height of [5.39,4.73]) for (let j=0;j<24;j++) {
          const angle=j*Math.PI/12;
          points.push((2.5-i)*.94+.215*Math.cos(angle),height+.215*Math.sin(angle));
        }
        output.push(panel(f,name,points,.67,{name,texture:"lens"},2));
      }
      continue;
    }
    const scale=gate==="medina" ? Math.max(1,(f.half+1)/6) : streetSpan(f,gate)/10;
    const jet=(f.half+2)/8;
    const rect=redwood ? finish ? rectangle(3.86*(f.half+3.2)/10,5.44,6.92) : rectangle(4.3,4.44,6.1) :
      alpine ? rectangle(3.5,4.3,5.6) : norway ? finish ? rectangle(3.2,6.2,7.9) : rectangle(3.8,7.02,9.02) : street ? rectangle(5.15*scale,6.6,8.3) :
      teak ? rectangle(.62*(f.half+2.5),6.38,8.08) :
      rectangle(4.355*jet,5.41,7.53);
    const depth=redwood ? finish ? .78 : .1 : alpine ? .064 : norway ? finish ? .56 : 1.63 : street ? 1.08 : teak ? .28 : .01;
    const emissive=alpine || street || teak || norway ? undefined : [1.32,1.32,1.48];
    output.push(panel(f,"studio_"+name,rect,depth,{name:texture,texture,emissive}));
    if (finish) continue;
    const step=alpine ? .36 : norway ? .72 : street ? .78*scale : teak ? .577 : .95*jet;
    const radius=alpine ? .13 : norway ? .26 : teak ? .23 : Math.min(.255,step*.33);
    const height=alpine ? 3.75 : norway ? 5.88 : street ? 6.12 : teak ? 5.5 : 5.84;
    const front=alpine ? .16 : norway ? 1.31 : street ? 1.10 : teak ? .33 : .03;
    if (alpine && !redwood || street) {
      const backing=rectangle(step*3.2,height-radius*1.5,height+radius*1.5);
      output.push(panel(f,"studio_signal_panel",backing,front-.012,{name:"Signal panel",colour:[.012,.013,.018,1]}));
    }
    for (let i=0;i<6;i++) {
      const points=[];
      for (let j=0;j<24;j++) {
        const angle=j*Math.PI/12;
        points.push((i-2.5)*step+radius*Math.cos(angle),height+radius*Math.sin(angle));
      }
      const name="KS_START_LIGHT_"+i;
      output.push(panel(f,name,points,front,{name,texture:"lens"}));
    }
  }
  return output;
}

/** Draw the actual layout title in the lettering of its gate on an offline canvas. key: title_start or title_finish with the gate behind it, or
 * title_stand for the banner of a grandstand, followed by a gate for a board in the colour of that gate. */
export function board(key:string,title:string) {
  const [,kind,gate="jet"]=key.split("_"),finish=kind==="finish",banner=kind==="stand";
  const {start,finish:end,colour:ground}=gates[gate as keyof typeof gates];
  const neon=gate==="jet" && !banner;
  // Alpine's banner is 10.6 times as wide as it is high, every other stand's board seven times.
  const plain=key==="title_stand",h=plain ? 96 : banner ? 146 : neon ? 248 : 190;
  const g=new OffscreenCanvas(1024,h).getContext("2d")!;
  g.fillStyle=plain ? "#761a16" : ground;
  g.fillRect(0,0,1024,h);
  g.strokeStyle=neon ? finish ? "#ff45ad" : "#20d8ff" : "#f4edd7";
  g.lineWidth=5;
  g.strokeRect(7,7,1010,h-14);
  g.fillStyle="#fff7eb";
  g.textAlign="center";
  g.textBaseline="middle";
  if (!banner) {
    g.font="bold 88px sans-serif";
    g.fillText(finish ? end : start,512,65,944);
  }
  g.font=plain ? "bold 62px sans-serif" : banner ? "bold 90px sans-serif" : "bold 46px sans-serif";
  g.fillText(title.trim() || "Untitled track",512,plain ? 50 : banner ? 76 : 144,950);
  return g;
}
