import {expect, test} from "bun:test";
import {add, blank, patch, trace} from "./layout";
import {pavement, roadMesh, STRIPS} from "./pavement";
import {profile} from "./profile";
import {ribbon, type Ribbon} from "./road";

test("the paving reaches the measured rim even when the centre and banking do not define its height",()=>{
  const plan=add(blank(),[{x:0,y:0},{x:30,y:0}]), road=trace(plan);
  const surface=ribbon(plan,road,profile(plan,road));
  for (const row of surface.parts[0].rows) row.rim={left:row.h+1,right:row.h-2};
  const {position,stations}=pavement(surface);
  for (let i=0;i<stations.length;i++) {
    const first=i*(STRIPS+1)*3;
    expect(position[first+1]).toBe(1);
    expect(position[first+STRIPS*3+1]).toBe(-2);
  }
});

function backwards(surface:Ribbon) {
  const {indices,position:p}=roadMesh(surface);
  let count=0;
  for (let i=0;i<indices.length;i+=3) {
    const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
    if ((p[b]-p[a])*(p[c+2]-p[a+2])>(p[c]-p[a])*(p[b+2]-p[a+2])) count++;
  }
  return count;
}

for (const dip of [0,1e-6]) test("the inside edges of a tight corner meet without moving the road "+(dip ? "with a measured dip" : "on a steady grade"),()=>{
  const rows=Array.from({length:31},(_,i)=>[Math.min(i-15,0),Math.max(i-15,0),i/20-(i===10 ? dip : 0),null,10,0] as const);
  const plan=patch(add(blank(),[{x:-15,y:0},{x:0,y:15}]),0,{curve:{kind:"band",rows}});
  const road=trace(plan),surface=ribbon(plan,road,profile(plan,road));
  const part=road.sections[0];
  if (!("line" in part)) throw new Error("Missing measured road");
  expect(part.line.rows).toEqual(rows);
  expect(backwards(surface)).toBe(0);
  for (const [i,row] of surface.parts[0].rows.entries()) {
    const [x,y,h]=rows[i];
    expect([row.x,row.y]).toEqual([x,y]);
    // A steady grade is interpolated from its ends. Even a one-micrometre dip needs the measured rows.
    if (dip) expect(row.h).toBe(h);
    else expect(Math.abs(row.h-h)).toBeLessThanOrEqual(2*Number.EPSILON*Math.abs(h));
    if (i>=11 && i<=19) expect(row.right).toEqual({x:-5,y:5});
  }
});

test("an explicit corner keeps its shared row across the section boundary",()=>{
  let plan=add(blank(),[{x:-15,y:0},{x:0,y:0},{x:0,y:-15}]);
  for (const i of [0,1]) plan=patch(plan,i,{curve:{kind:"line"}});
  const road=trace(plan),surface=ribbon(plan,road,profile(plan,road));
  expect(backwards(surface)).toBe(0);
  expect(surface.parts[0].rows.at(-1)!.left).toEqual(surface.parts[1].rows[0].left);
});

test("the start of a lap can lie in the middle of an inside fan",()=>{
  let plan=add(blank(),[{x:0,y:0},{x:20,y:0},{x:20,y:20},{x:0,y:20}]);
  for (const i of [0,1,2,3]) plan=patch(plan,i,{curve:{kind:"line"}});
  plan={...plan,closed:true};
  const road=trace(plan),surface=ribbon(plan,road,profile(plan,road));
  expect(backwards(surface)).toBe(0);
  expect(surface.parts.at(-1)!.rows.at(-1)!.right).toEqual(surface.parts[0].rows[0].right);
});

test("the last fraction of an inside loop cannot turn backwards when the vertices round to float32",()=>{
  const points=[[1073.2375,-1433.255],[1073.5316666666665,-1432.32],[1073.8258333333333,-1431.385],
    [1074.12,-1430.45],[1074.809,-1429.761],[1075.498,-1429.072]];
  const rows=points.map(([x,y])=>[x,y,0,null,8,0] as const),ends=[points[0],points.at(-1)!].map(([x,y])=>({x,y}));
  const plan=patch(add(blank(),ends),0,{curve:{kind:"band",rows}});
  const road=trace(plan);
  expect(backwards(ribbon(plan,road,profile(plan,road)))).toBe(0);
});
