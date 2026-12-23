import type {Course} from "./designCourse";
import {grandprix as gp} from "./songRules.json";
import {curvature} from "./vergePlan";

/** Sample the Song GT car on the authored centreline. The forward pass limits acceleration
 * out of corners, the backward pass includes the braking distance before each one. Pure. */
export function braking({guide,open}:Course) {
  const turn=curvature(guide),last=guide.length-1,length=guide[last].s;
  const speed=turn.map(k=>Math.min(gp.top,Math.sqrt(gp.grip/Math.max(1e-6,Math.abs(k)))));
  const step=(i:number)=>guide[i+1].s-guide[i].s;
  // A second pass carries the speed limit through the lap seam.
  for (let lap=0;lap<(open ? 1 : 2);lap++) {
    for (let i=0;i<last;i++) {
      const v=speed[i];
      speed[i+1]=Math.min(speed[i+1],Math.sqrt(v*v+2*step(i)*gp.pull*(1-(v/gp.top)**2)));
    }
    if (!open) speed[last]=speed[0]=Math.min(speed[0],speed[last]);
    for (let i=last-1;i>=0;i--) speed[i]=Math.min(speed[i],Math.sqrt(speed[i+1]**2+2*step(i)*gp.braking));
  }
  const bends=[];
  for (let i=0;i<=last;) {
    if (Math.abs(turn[i])<=1/gp.radius) { i++; continue; }
    const start=guide[i].s,first=i;
    let angle=0,slow=gp.top;
    while (i<=last && Math.abs(turn[i])>1/gp.radius) {
      angle+=turn[i];
      slow=Math.min(slow,speed[i++]);
    }
    const end=guide[i-1].s;
    if (end-start<gp.shortest) continue;
    let approach=0;
    for (let j=first;j>=0 && guide[j].s>=start-gp.approach;j--) approach=Math.max(approach,speed[j]);
    if (!open && start<gp.approach) {
      for (let j=last;j>=0 && guide[j].s>=length+start-gp.approach;j--) approach=Math.max(approach,speed[j]);
    }
    bends.push({start,end,side:angle>0 ? 0 : 1,hard:approach-slow>gp.hard});
  }
  const boards=[];
  for (const [i,{start,side,hard}] of bends.entries()) {
    if (!hard) continue;
    const before=i ? bends[i-1].end : open ? 0 : bends.at(-1)!.end-length;
    const metres=start-before>gp.view ? [gp.first,...gp.boards] : gp.boards;
    // Leave two car lengths after the preceding corner, where a board would be hard to see.
    for (const m of metres) if (start-m>=before+10) boards.push({s:(start-m+length)%length,side,key:"grandprix:b"+m});
  }
  return {boards,speed};
}
