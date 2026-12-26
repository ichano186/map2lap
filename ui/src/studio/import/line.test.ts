import {expect,test} from "bun:test";
import {calmHeights,fillGaps,withRunUp} from "./line";

test("the approach stops at the last measured grid centre and keeps even a short corner",()=>{
  const route=[{x:0,y:0},{x:100,y:0}];
  const places=[{x:-3,y:0},{x:-5,y:.001},{x:-16,y:0}];
  expect(withRunUp(route,places)).toEqual([...places].reverse().concat(route));
  expect(withRunUp(route,[{x:13,y:0},{x:5,y:0}])).toBe(route);
});

test("interpolating missing triangles changes no known height, even at a sudden step",()=>{
  expect(fillGaps([12,12,16,NaN,24],[0,2,2.1,3.1,6.1])).toEqual([12,12,16,18,24]);
});

test("an even slope stays even where the rows of a mapped line lie close together",()=>{
  for (const closed of [false,true]) {
    // Map points at uneven distances, so that straights and corners end anywhere.
    const line=Array.from({length:60},(_,i)=>{ const a=(i+.37*Math.sin(i*5))*Math.PI/30; return {x:18*Math.cos(a),y:18*Math.sin(a)}; });
    if (closed) line.push(line[0]);
    const s=line.reduce<number[]>((all,p,i)=>[...all,i ? all[i-1]+Math.hypot(p.x-line[i-1].x,p.y-line[i-1].y) : 0],[]), end=s.at(-1)!;
    expect(Math.min(...s.slice(1).map((v,i)=>v-s[i]))).toBeGreaterThan(.45);
    // Ten percent up, and on the lap down again.
    const slope=s.map(v=>.1*(closed ? Math.min(v,end-v) : v)), calm=calmHeights(slope.map((h,i)=>i===40 ? NaN : h),s,closed)!;
    calm.forEach((h,i)=>{ if (!closed || Math.min(s[i],end-s[i],Math.abs(s[i]-end/2))>12) expect(h).toBeCloseTo(slope[i],3); });
    expect(Math.max(...calm.slice(1).map((h,i)=>Math.abs(h-calm[i])/(s[i+1]-s[i])))).toBeLessThan(.102);
    if (closed) expect(calm.at(-1)).toBeCloseTo(calm[0],6);
  }
  expect(calmHeights([NaN,NaN],[0,2],false)).toBeNull();
});
