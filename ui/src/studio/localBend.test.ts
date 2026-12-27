import {expect, test} from "bun:test";
import {settle} from "./arcs";
import * as bends from "./bends";
import {cornerInfo, setCornerRadius} from "./corners";
import {merge} from "./cut";
import {distance, point, sectionAt, type Vec} from "./curves";
import {tightBends,troubles} from "./joints";
import {ribbon} from "./road";
import {bendScore} from "./localBend";
import {add, applyCurve, blank, crossSection, movePoint, patchPoint, patchSection, reverse, setRoadWidth, setStart, split, trace, type Layout} from "./layout";
import {profile, setLevel} from "./profile";
import {decode,encode,validate} from "./project";
import {slideBoundary} from "./sectionBoundary";

/** Two sharp street turns in the same section. The height, banking and station belong to every row. */
function streets() {
  const rows=Array.from({length:601},(_,i)=>
    [Math.min(i,200)+Math.max(0,i-400),Math.min(200,Math.max(0,i-200)),300+i/100,i,8,.01] as const);
  return applyCurve(add(blank(),[{x:0,y:0},{x:400,y:200}]),0,{kind:"band",rows});
}

function turns(plan:Layout) {
  const path=trace(plan);
  return tightBends(ribbon(plan,path,profile(plan,path)));
}
const place=(plan:Layout,s:number)=>sectionAt(trace(plan),s).position;

for (const marked of [false,true]) test("Fix bend keeps the other streets, heights and stations "+(marked ? "with height marks" : "without height marks"),()=>{
  const plan=marked ? setLevel(setLevel(streets(),0,.1,301),0,.9,305) : streets();
  const was=trace(plan),original=profile(plan,was);
  for (const [t,here,other] of [[.33,200,400],[.67,400,200]]) {
    const done=bends.fixBend(plan,0,t)!;
    expect(done).not.toBeNull();
    expect(done.nodes.map(n=>n.curve.kind)).toEqual(["band","arc","band","auto"]);
    expect(validate(done)).toBe(done);
    expect(settle(done)).toBe(done);
    const now=trace(done),heights=profile(done,now),marks=heights.keys;
    const [before,turn,after]=now.sections;
    expect(before.length).toBeGreaterThan(here-10);
    expect(after.length).toBeGreaterThan(600-here-10);
    expect(turn.length).toBeLessThan(12);
    if (marked) {
      expect(marks.find(m=>m.h===301)?.s).toBeCloseTo(60,7);
      expect(now.length-marks.find(m=>m.h===305)!.s).toBeCloseTo(60,7);
    }
    expect(bendScore(done).total).toBe(1);
    const [left]=turns(done);
    expect(distance(point(now.sections[left.section],left.t),sectionAt(was,other).position)).toBeLessThan(1e-6);
    for (const p of [before,after]) {
      if (!("line" in p)) throw new Error("Missing measured road");
      for (const [i,[x,y,h,s,width,bank]] of p.line.rows.entries()) {
        expect(distance({x,y},sectionAt(was,s!).position)).toBeLessThan(1e-6);
        // keepApproaches adjusts the base beneath marks to preserve the driven height beside the new arc.
        const expected=original.at(s!).height,actual=heights.at(p.s+p.line.s[i]).height;
        if (marked) expect(Math.abs(actual-expected)).toBeLessThanOrEqual(Number.EPSILON*Math.abs(expected));
        else {
          expect(h).toBe(300+s!/100);
          expect(actual).toBe(expected);
        }
        expect([width,bank]).toEqual([8,.01]);
      }
    }
  }
});

test("Corner makes a regular street corner at the fold, including after reversal",()=>{
  for (const plan of [streets(),reverse(streets())]) {
    const done=bends.cornerAtFold(plan,0,2/3)!;
    expect(done).not.toBeNull();
    expect(done.nodes.map(n=>n.curve.kind)).toEqual(["band","corner","band","auto"]);
    const corner=cornerInfo(done,1)!;
    expect(distance(corner.at,place(plan,400))).toBeLessThan(1e-6);
    expect(corner.turn).toBeCloseTo(90,6);
    expect(corner.radius).toBeCloseTo(2,6);
    expect(cornerInfo(setCornerRadius(done,1,4),1)?.radius).toBeCloseTo(4,6);
    expect(validate(done)).toBe(done);
    expect(bendScore(done).total).toBe(1);
  }
});

test("Fix bend in two adjoining sections retains the knot between them, even on the start of a circuit",()=>{
  const pair=split(streets(),0,1/3);
  for (const plan of [pair,setStart({...pair,closed:true},1)]) {
    const start=plan.closed ? 0 : 1, index=plan.nodes.findIndex(n=>n.id===pair.nodes[1].id);
    expect(index).toBe(start);
    for (const [i,t] of [[index,0],[index ? 0 : plan.nodes.length-1,1]]) {
      const done=bends.fixBend(plan,i,t)!;
      expect(done).not.toBeNull();
      expect(validate(done)).toBe(done);
      expect(done.nodes[0].id).toBe(plan.nodes[0].id);
      const at=done.nodes.findIndex(n=>n.id===plan.nodes[index].id);
      expect(at).toBeGreaterThanOrEqual(0);
      expect(done.nodes.at(at-1)?.curve.kind).toBe("arc");
      expect(done.nodes[at].curve.kind).toBe("arc");
      expect(turns(done)).toHaveLength(turns(plan).length-1);
      expect(bendScore(done).total).toBe(bendScore(plan).total-1);
    }
  }
});

test("a cut a few centimetres either side of a street turn keeps the corner selectable for both repairs",()=>{
  const rows=Array.from({length:61},(_,i)=>{
    const s=i-30;
    return [s<=0 ? s : s/Math.SQRT2,s<=0 ? 0 : s/Math.SQRT2,0,null] as const;
  });
  const road=applyCurve(add({...blank(),width:6.5},[{x:-30,y:0},{x:30/Math.SQRT2,y:30/Math.SQRT2}]),0,{kind:"band",rows});
  expect(turns(road)).toHaveLength(1);
  for (const shift of [-.04,.04]) {
    const cut=split(road,0,(30+shift)/60);
    for (const plan of [cut,reverse(cut)]) {
      const corners=turns(plan);
      expect(corners).toHaveLength(1);
      expect(troubles(plan)).toEqual([]);
      const [{section,t}]=corners;
      expect(distance(point(trace(plan).sections[section],t),{x:0,y:0})).toBeLessThan(1e-8);
      for (const repair of [bends.fixBend,bends.cornerAtFold]) {
        const done=repair(plan,section,t);
        expect(done).not.toBeNull();
        expect(troubles(done!)).toEqual([]);
      }
    }
  }
});

test("the turns into and out of a half roundabout can be fixed independently, keeping the circulating lane",()=>{
  const points:Vec[]=[];
  for (let y=174;y>14;y--) points.push({x:0,y});
  for (let i=0;i<44;i++) points.push({x:-14*Math.sin(i*Math.PI/44),y:14*Math.cos(i*Math.PI/44)});
  for (let y=-14;y>=-174;y--) points.push({x:0,y});
  const rows=points.map(({x,y},i)=>[x,y,3,i,Math.min(10,5.5+Math.max(0,Math.abs(y)-14)/2),0] as const);
  const plan=applyCurve(add(blank(),[points[0],points.at(-1)!]),0,{kind:"band",rows});
  expect(turns(plan)).toHaveLength(2);
  for (const repair of [bends.fixBend,bends.cornerAtFold]) {
    let done=plan;
    for (const n of [1,0]) {
      const fold=turns(done)[n];
      done=repair(done,fold.section,fold.t)!;
      expect(done).not.toBeNull();
      expect(bendScore(done).total).toBe(n);
      expect(validate(done)).toBe(done);
    }
    expect(distance(place(done,trace(done).length/2),{x:-14,y:0})).toBeLessThan(.01);
  }
});

test("a pointed Bézier hairpin gets a round tip without redrawing its long approaches",()=>{
  const plan=applyCurve(add(blank(),[{x:0,y:0},{x:200,y:0},{x:200,y:20},{x:0,y:20}]),1,
    {kind:"bezier",out:{x:80,y:0},in:{x:80,y:0}});
  const done=bends.fixBend(plan,1,.5)!;
  expect(done).not.toBeNull();
  expect(done.nodes.map(n=>n.curve.kind)).toEqual(["auto","bezier","arc","bezier","auto","auto"]);
  expect(troubles(done)).toEqual([]);
  expect(validate(done)).toBe(done);
  expect(distance(place(done,215),place(plan,215))).toBeLessThan(.02);
  expect(distance(place(done,trace(done).length-215),place(plan,trace(plan).length-215))).toBeLessThan(.02);
});

test("a fold right at the end of an open Bézier road is repaired from that end alone",()=>{
  const plan=applyCurve(add(blank(),[{x:0,y:0},{x:800,y:0}]),0,{kind:"bezier",out:{x:1,y:3},in:{x:-1,y:-3}});
  expect(turns(plan)).toHaveLength(2);
  for (const t of [0,1]) {
    const done=bends.fixBend(plan,0,t)!;
    expect(done).not.toBeNull();
    expect(validate(done)).toBe(done);
    expect(done.nodes.map(n=>n.curve.kind)).toEqual(t ? ["bezier","arc","auto"] : ["arc","bezier","auto"]);
    expect(bendScore(done).total).toBe(1);
    expect(turns(done)[0].t).toBe(1-t);
    expect(distance(plan.nodes[0],done.nodes[0])).toBeLessThan(1e-6);
    expect(distance(plan.nodes[1],done.nodes[2])).toBeLessThan(1e-6);
    expect(trace(done).sections[1-t].length).toBeGreaterThan(780);
  }
});

test("the radius of a whole measured hairpin can be fixed like a drawn hairpin",()=>{
  const rows=Array.from({length:101},(_,i)=>[-200+2*Math.sin(i*Math.PI/100),2-2*Math.cos(i*Math.PI/100),0,null] as const);
  const plan=applyCurve(add(blank(),[{x:-200,y:0},{x:-200,y:4}]),0,{kind:"band",rows});
  const done=bends.fixBend(plan,0)!;
  expect(done).not.toBeNull();
  expect(troubles(done)).toEqual([]);
  expect(done.nodes[0].curve.kind).toBe("arc");
});

test("two street corners a few metres apart never turn into one repair",()=>{
  for (const gap of [2,5]) {
    const arm=gap/Math.SQRT2;
    const rows=Array.from({length:401+2*gap},(_,i)=>{
      const s=(i-200)/2;
      if (s<=0) return [s,0,0,i] as const;
      if (s<=gap) return [s/Math.SQRT2,s/Math.SQRT2,0,i] as const;
      return [arm,arm+s-gap,0,i] as const;
    });
    const plan=applyCurve(add(blank(),[{x:-100,y:0},{x:arm,y:arm+100}]),0,{kind:"band",rows});
    expect(turns(plan)).toHaveLength(2);
    for (const repair of [bends.fixBend,bends.cornerAtFold]) for (const [k,fold] of turns(plan).entries()) {
      const done=repair(plan,0,fold.t);
      if (gap===2) expect(done).toBeNull(); // The first leg alone already needs three metres.
      else {
        expect(done).not.toBeNull();
        expect(bendScore(done!).total).toBe(1);
        const [left]=turns(done!);
        expect(distance(point(trace(done!).sections[left.section],left.t),k ? {x:0,y:0} : {x:arm,y:arm})).toBeLessThan(1e-6);
      }
    }
  }
});

test("Corner also works after the street was already cut at the tip, retaining the point and height",()=>{
  const cut=split(streets(),0,1/3);
  const plan=setLevel(cut,1,0,303);
  const [fold]=turns(plan);
  const done=bends.cornerAtFold(plan,fold.section,fold.t)!;
  expect(done).not.toBeNull();
  expect(done.nodes.map(n=>n.curve.kind)).toEqual(["band","corner","band","auto"]);
  expect(done.nodes[1].id).toBe(cut.nodes[1].id);
  expect(done.levels[0].h).toBe(303);
  expect(done.levels[0].t).toBeCloseTo(.5,7);
  expect(bendScore(done).total).toBe(1);
  expect(validate(done)).toBe(done);
});

test("the ground on the two approaches keeps even a manual height change at the turn",()=>{
  const cut=split(streets(),0,1/3);
  for (const height of [302,303,307]) for (const repair of [bends.fixBend,bends.cornerAtFold]) {
    const plan=setLevel(cut,1,0,height), was=profile(plan,trace(plan));
    const [fold]=turns(plan);
    const done=repair(plan,fold.section,fold.t)!;
    expect(done).not.toBeNull();
    const section=trace(done), now=profile(done,section);
    for (const part of section.sections) if ("line" in part) {
      const {line}=part;
      const error=line.rows.map((row,i)=>Math.abs(was.at(row[3]!).height-now.at(part.s+line.s[i]).height));
      expect(Math.max(...error)).toBeLessThan(1e-6);
      if (height===302) for (const row of line.rows) expect(row[2]).toBeCloseTo(300+row[3]!/100,7);
    }
    expect(now.keys.find(key=>key.h===height)).toBeDefined();
    expect(validate(done)).toBe(done);
  }
});

test("a second height mark between two measured rows keeps its original ground shape",()=>{
  const cut=split(streets(),0,1/3);
  const plan=setLevel(setLevel(cut,1,0,303),0,188.4/200,307), was=profile(plan,trace(plan));
  const [fold]=turns(plan);
  const done=bends.cornerAtFold(plan,fold.section,fold.t)!;
  const road=trace(done), now=profile(done,road);
  for (const part of road.sections) if ("line" in part) {
    const {line}=part;
    const error=line.rows.map((row,i)=>Math.abs(was.at(row[3]!).height-now.at(part.s+line.s[i]).height));
    expect(Math.max(...error)).toBeLessThan(1e-6);
  }
  expect(done.levels).toHaveLength(2);
  expect(validate(done)).toBe(done);
});

test("a bridge end or tunnel portal at a tangency stays put, even if the bend has no room",()=>{
  for (const structure of ["bridge","tunnel"] as const) for (const at of [188,194,198]) {
    const road=split(streets(),0,at/600);
    road.nodes[0].structure=structure;
    const [fold]=turns(road);
    for (const repair of [bends.fixBend,bends.cornerAtFold]) {
      const done=repair(road,fold.section,fold.t);
      if (at>194) { expect(done).toBeNull(); continue; }
      expect(done).not.toBeNull();
      expect(validate(done!)).toBe(done!);
      expect(done!.nodes[0]).toEqual(road.nodes[0]);
      expect(done!.nodes[1].id).toBe(road.nodes[1].id);
      expect(distance(done!.nodes[1],road.nodes[1])).toBeLessThan(1e-6);
      expect(done!.nodes.filter(n=>n.structure===structure)).toHaveLength(1);
      expect(bendScore(done!).total).toBe(1);
    }
  }
});

test("a short piece between structures cannot roll a bridge end or portal into a hairpin",()=>{
  const plan=split(split(streets(),0,210/600),0,198/210);
  plan.nodes[0].structure="bridge";
  plan.nodes[2].structure="tunnel";
  const [fold]=turns(plan);
  expect(bends.fixBend(plan,fold.section,fold.t)).toBeNull();
  expect(bends.cornerAtFold(plan,fold.section,fold.t)).toBeNull();
});

test("the existing portal point and cut at the tip keep both IDs when the corner starts at the portal",()=>{
  const plan=split(split(streets(),0,200/600),0,194/200);
  plan.nodes[0].structure="tunnel";
  const [fold]=turns(plan);
  const done=bends.cornerAtFold(plan,fold.section,fold.t)!;
  expect(done).not.toBeNull();
  expect(done.nodes.map(n=>n.id)).toEqual(plan.nodes.map(n=>n.id));
  expect(distance(done.nodes[1],plan.nodes[1])).toBeLessThan(1e-6);
  expect(bendScore(done).total).toBe(1);
  expect(validate(done)).toBe(done);
});

test("changing a corner radius keeps the measured approaches at their original stations and heights",()=>{
  const base=streets(), original=trace(base);
  const corner=bends.cornerAtFold(base,0,1/3)!;
  for (const plan of [corner,reverse(corner),setStart({...corner,closed:true},1),setStart({...corner,closed:true},2)]) {
    const index=plan.nodes.findIndex(n=>n.curve.kind==="corner");
    let done=plan;
    for (const radius of [4,2]) {
      done=setCornerRadius(done,index,radius);
      const now=trace(done), heights=profile(done,now);
      expect(validate(done)).toBe(done);
      expect(settle(done)).toBe(done);
      expect(cornerInfo(done,index)?.radius).toBeCloseTo(radius,6);
      for (const part of now.sections) if ("line" in part) {
        const {line}=part;
        for (const [k,[x,y,,s]] of line.rows.entries()) if (s!==null) {
          expect(distance({x,y},sectionAt(original,s).position)).toBeLessThan(1e-6);
          expect(heights.at(part.s+line.s[k]).height).toBeCloseTo(300+s/100,6);
        }
      }
    }
  }
});

function climbingStreet() {
  const rows=Array.from({length:401},(_,i)=>[Math.min(i,200),Math.max(i-200,0)+Math.max(200-i,0)**2/800,i*.03,i,8,.01] as const);
  const plan=applyCurve(add(blank(),[{x:0,y:50},{x:200,y:200}]),0,{kind:"band",rows});
  return {rows,initial:bends.cornerAtFold(plan,0,.5)!};
}

test("the tangencies of a wider corner follow a curved and sloping street",()=>{
  const {rows,initial}=climbingStreet();
  const done=setCornerRadius(initial,1,12), road=trace(done), [a,,b]=road.sections;
  expect(cornerInfo(done,1)?.radius).toBeCloseTo(12,5);
  expect(troubles(done)).toEqual([]);
  expect(settle(done)).toBe(done);
  if (!("line" in a && "line" in b)) throw new Error("Missing measured road");
  for (const part of [a,b]) for (const [x,y,h,s] of part.line.rows) {
    // Every measured station, including the new cut, lies on the original polyline.
    const i=Math.min(Math.floor(s!),rows.length-2), mix=(k:number)=>rows[i][k]+(s!-i)*(rows[i+1][k]-rows[i][k]);
    expect(Math.hypot(x-mix(0),y-mix(1),h-mix(2))).toBeLessThan(1e-6);
  }
});

test("a short leg limits the radius on a curved approach without pulling any rows",()=>{
  const rows=Array.from({length:228},(_,i)=>[Math.min(i,200),Math.max(i-200,0)+Math.max(200-i,0)**2/800,i*.03,i,8,.01] as const);
  const plan=applyCurve(add(blank(),[{x:0,y:50},{x:200,y:27}]),0,{kind:"band",rows});
  const done=setCornerRadius(bends.cornerAtFold(plan,0,.88)!,1,50), road=trace(done);
  expect(cornerInfo(done,1)?.reduced).toBe(true);
  for (const part of road.sections) if ("line" in part) {
    for (const [x,y,,s] of part.line.rows) if (Number.isInteger(s)) {
      expect(distance({x,y},{x:rows[s!][0],y:rows[s!][1]})).toBeLessThan(1e-6);
    }
  }
});

test("height keys, paint and a pit entry keep their place on the approach when a corner grows",()=>{
  const plan=setLevel(setLevel(bends.cornerAtFold(streets(),0,1/3)!,0,.48,305),2,.09,306);
  const from={node:plan.nodes[0].id,t:.81},to={node:plan.nodes[2].id,t:.34};
  plan.strokes=[{kind:"along",from,to,side:"left",layer:"runoff",fill:"grass",width:4}];
  plan.pit={side:"left",entry:{on:from},exit:{on:to}};
  const positions=(p:Layout)=>{
    const stroke=p.strokes![0], pit=p.pit!;
    if (stroke.kind!=="along" || pit==="none") throw new Error("Missing anchors");
    const road=trace(p);
    return [...p.levels,stroke.from,stroke.to,pit.entry.on!,pit.exit.on!].map(({node,t})=>
      point(road.sections[p.nodes.findIndex(n=>n.id===node)],t));
  };
  const old=positions(plan), done=setCornerRadius(plan,1,7);
  for (const updated of [done,setCornerRadius(decode(encode(done)),1,2)]) {
    const now=positions(updated);
    expect(now).toHaveLength(old.length);
    now.forEach((v,i)=>expect(distance(v,old[i])).toBeLessThan(1e-6));
  }
});

test("a wide street corner finds its cuts even when one tangent swings around an earlier bend",()=>{
  const path:Vec[]=[];
  for(let i=40;i>0;i--) path.push({x:0,y:8+i});
  for(let i=0;i<16;i++) path.push({x:8*(1-Math.cos(i*Math.PI/32)),y:8*(1-Math.sin(i*Math.PI/32))});
  for(let i=0;i<=70;i++) path.push({x:8+i,y:0});
  const t=-142*Math.PI/180;
  for(let i=1;i<=180;i++) path.push({x:78+i*Math.cos(t),y:i*Math.sin(t)});
  const rows=path.map(({x,y},i)=>[x,y,i*.01,i,8,0] as const);
  const plan=applyCurve(add(blank(),[path[0],path.at(-1)!]),0,{kind:"band",rows});
  const done=setCornerRadius(bends.cornerAtFold(plan,0,.4)!,1,50);
  expect(troubles(done)).toEqual([]);
  expect(settle(done)).toBe(done);
});

test("shrinking a reloaded corner gives back each measured row of the curve, including on reversal",()=>{
  const {initial}=climbingStreet();
  let round=initial;
  for (const r of [12,16,8]) round=decode(encode(setCornerRadius(round,1,r)));
  for (const way of [reverse,(p:Layout)=>p]) {
    const back=setCornerRadius(way(round),1,2), old=trace(way(initial)), now=trace(back);
    expect(settle(back)).toBe(back);
    for(const i of [0,2]) {
      const a=old.sections[i], b=now.sections[i];
      if (!("line" in a && "line" in b)) throw new Error("Missing measured road");
      expect(b.line.rows).toHaveLength(a.line.rows.length);
      expect(b.line.rows).toEqual(a.line.rows);
    }
  }
  const wider=setCornerRadius(setRoadWidth(round,12),1,2);
  for (const part of trace(wider).sections) if ("line" in part)
    expect(part.line.rows.every(r=>r[4]===12)).toBe(true);
});

/** Two right turns share a measured street. The user moves a section boundary from
 * the middle of that street to a new station before repairing either turn. Pure. */
function closeTurns(boundary:number,gap=16) {
  const rows=Array.from({length:201+gap},(_,i)=>
    [Math.min(i,100)+Math.max(0,i-100-gap),Math.min(gap,Math.max(0,i-100)),300+i/100,i,8,.01] as const);
  const path=applyCurve(add({...blank(),width:8},[{x:0,y:0},{x:200,y:gap}]),0,{kind:"band",rows});
  const cut=split(path,0,.5);
  return settle(slideBoundary(cut,trace(cut),1,boundary));
}

test("a second repair leaves the first corner its full tangent in either order",()=>{
  for (const first of [0,1]) {
    const plan=closeTurns(first ? 99 : 117), fold=turns(plan)[first];
    const turn=bends.cornerAtFold(plan,fold.section,fold.t)!;
    const index=turn.nodes.findIndex(n=>n.curve.kind==="corner");
    // At 8 m road width the two corners need 9 m and 6 m. The metre between them belongs to the street.
    const wide=setCornerRadius(turn,index,5), [other]=turns(wide);
    for (const repair of [bends.cornerAtFold,bends.fixBend]) {
      const done=decode(encode(repair(wide,other.section,other.t)!));
      expect(settle(done)).toBe(done);
      expect(troubles(done)).toEqual([]);
      for (const original of wide.nodes.slice(index,index+2)) {
        const kept=done.nodes.find(n=>n.id===original.id)!;
        expect(distance(kept,original)).toBeLessThan(1e-6);
      }
      const part=trace(done).sections.at(first ? -1 : 0)!;
      if (!("line" in part)) throw new Error("Missing measured approach");
      for (const [x,y,h,s] of part.line.rows) {
        expect(distance({x,y},first ? {x:s!-16,y:16} : {x:s!,y:0})).toBeLessThan(1e-6);
        expect(h).toBeCloseTo(300+s!/100,6);
      }
    }
  }
});

test("a new tangent cut needs one metre to the nearest point, in either direction",()=>{
  for (const first of [0,1]) for (const room of [.5,1]) {
    // Both turns need 6 m on each side. Put the point just inside the next turn.
    const plan=closeTurns(first ? 106-room : 110+room), fold=turns(plan)[first];
    const turn=bends.cornerAtFold(plan,fold.section,fold.t)!;
    const [other]=turns(turn);
    for (const repair of [bends.cornerAtFold,bends.fixBend]) {
      const done=repair(turn,other.section,other.t);
      if (room<1) expect(done).toBeNull();
      else expect(done && troubles(done)).toEqual([]);
    }
  }
});

test("a cut half a metre from a tangency keeps a repair from taking the whole street",()=>{
  for (const first of [0,1]) {
    const plan=closeTurns(first ? 94.5 : 121.5), fold=turns(plan)[first];
    const turn=bends.fixBend(plan,fold.section,fold.t)!;
    const [other]=turns(turn);
    expect(bends.cornerAtFold(turn,other.section,other.t)).toBeNull();
    expect(bends.fixBend(turn,other.section,other.t)).toBeNull();
  }
});

test("the second turn cannot cut into the first one's arc or take its contact point",()=>{
  for (const first of [0,1]) for (const gap of [8,12]) {
    const plan=closeTurns(first ? 99 : 101+gap,gap), fold=turns(plan)[first];
    for (const repair of [bends.cornerAtFold,bends.fixBend]) {
      const turn=repair(plan,fold.section,fold.t)!;
      const [other]=turns(turn);
      if (gap<12 || repair===bends.cornerAtFold)
        expect(bends.cornerAtFold(turn,other.section,other.t)).toBeNull();
      if (gap<12) expect(bends.fixBend(turn,other.section,other.t)).toBeNull();
    }
  }
});

test("resizing either corner cannot spend the tangent of an earlier one",()=>{
  for (const gap of [16,30]) for (const first of [0,1]) {
    const plan=closeTurns(first ? 99 : 101+gap,gap), fold=turns(plan)[first];
    const turn=bends.cornerAtFold(plan,fold.section,fold.t)!;
    const index=turn.nodes.findIndex(n=>n.curve.kind==="corner");
    const radius=gap-11.1; // a 6 m tangent on the second corner and 1.1 m between them
    const wide=setCornerRadius(turn,index,radius), [other]=turns(wide);
    const pair=decode(encode(bends.cornerAtFold(wide,other.section,other.t)!));
    const a=first ? 3 : 1, b=4-a;
    expect(cornerInfo(pair,a)?.radius).toBeCloseTo(radius,6);
    // At 2.2 m there would be a stub. At 3.1 m the two ends would coincide.
    for (const requested of [2.2,3.1,8]) expect(setCornerRadius(pair,b,requested)).toBe(pair);
    const small=setCornerRadius(pair,a,2);
    expect(troubles(small)).toEqual([]);
    expect(cornerInfo(small,a)?.radius).toBeCloseTo(2,6);
    expect(distance(small.nodes[b],pair.nodes[b])).toBeLessThan(1e-6);
    expect(distance(small.nodes[b+1],pair.nodes[b+1])).toBeLessThan(1e-6);
    const restored=setCornerRadius(small,a,radius);
    expect(cornerInfo(restored,a)?.radius).toBeCloseTo(radius,6);
    expect(settle(restored)).toBe(restored);
  }
});

test("a radius blocked by a moved section point cannot reappear when the point slides again",()=>{
  for (const first of [0,1]) {
    const plan=closeTurns(first ? 109 : 107), fold=turns(plan)[first];
    const initial=bends.cornerAtFold(plan,fold.section,fold.t)!;
    const index=initial.nodes.findIndex(n=>n.curve.kind==="corner");
    const trial=setCornerRadius(initial,index,5);
    expect(trial).toBe(initial);
    const [other]=turns(trial), pair=bends.cornerAtFold(trial,other.section,other.t)!;
    const road=trace(pair), joint=pair.nodes.findIndex(n=>n.id===plan.nodes[1].id);
    const moved=settle(slideBoundary(pair,road,joint,road.sections[joint].s+(first ? -2 : 2)));
    for (const [k,p] of pair.nodes.entries()) if (k!==joint) expect(distance(p,moved.nodes[k])).toBeLessThan(1e-6);
    const i=first ? 4 : 1, wide=setCornerRadius(moved,i,4);
    expect(cornerInfo(wide,i)?.radius).toBeCloseTo(4,6);
    expect(distance(wide.nodes[joint],moved.nodes[joint])).toBeLessThan(1e-6);
  }
});

test("the other end of a shared approach keeps its measurements across a second resize",()=>{
  const turn=bends.cornerAtFold(streets(),0,1/3)!;
  const [fold]=turns(turn), pair=bends.cornerAtFold(turn,fold.section,fold.t)!;
  const a=setCornerRadius(pair,1,7), b=setCornerRadius(a,3,14);
  const c=setCornerRadius(decode(encode(b)),1,2), restored=setCornerRadius(c,3,2);
  expect(troubles(restored)).toEqual([]);
  const old=trace(pair), road=trace(restored);
  for (const [i,part] of old.sections.entries()) {
    const now=road.sections[i];
    if ("line" in part && "line" in now) expect(now.line.rows).toEqual(part.line.rows);
  }
});

test("a cut or merge away from the turn keeps the measurements under a wider corner",()=>{
  const {initial}=climbingStreet(), wide=setCornerRadius(initial,1,16);
  const cut=split(split(wide,2,.5),0,.5);
  const joined=merge(merge(cut,{point:1})!.plan,{point:3})!.plan;
  const near=(plan:Layout)=>trace(plan).sections.flatMap(part=>"line" in part ?
    part.line.rows.filter(row=>row[3]!==null && Math.abs(200-row[3])<=20) : []);
  const old=near(initial);
  for (const plan of [cut,joined]) {
    const i=plan.nodes.findIndex(n=>n.curve.kind==="corner");
    const now=near(setCornerRadius(decode(encode(plan)),i,2));
    expect(now).toHaveLength(old.length);
    expect(now).toEqual(old);
  }
});

test("resizing after a point, section and height edit keeps the new approach",()=>{
  const {initial}=climbingStreet(), wide=setCornerRadius(initial,1,12), {x,y}=wide.nodes[1];
  const moved=settle(movePoint(wide,1,{x:x+2,y:y+4}));
  const plan=settle(setLevel(patchSection(moved,0,{width:11,bank:3}),0,.28,4));
  const smaller=validate(setCornerRadius(decode(encode(plan)),1,2));
  expect(crossSection(smaller,0,.36).width).toBeCloseTo(11,7);
  expect(crossSection(smaller,0,.36).bank).toBeCloseTo(3,7);
  const old=trace(plan),now=trace(smaller);
  expect(distance(point(old.sections[0],.28),point(now.sections[0],smaller.levels[0].t))).toBeLessThan(1e-6);
  for(const i of [0,2]) {
    const a=old.sections[i], b=now.sections[i];
    if (!("line" in a && "line" in b)) throw new Error("Missing measured road");
    const retained=b.line.rows.filter(row=>row[3]!==null);
    expect(retained).toHaveLength(a.line.rows.length);
    expect(retained).toEqual([...a.line.rows]);
  }
});

test("a corner follows a tight approach up to its last possible tangency",()=>{
  // The straight after this bend is normal to the road at the original tip.
  // Its circular approach of radius 18 can take a centreline radius of 8:
  // the tangent turns a further asin(8 / (18 - 8)) degrees. A radius of 12 cannot fit.
  const path:Vec[]=[], r=18, start=23/r;
  for (let i=100;i>0;i--) path.push({x:-r*Math.sin(start)-i*Math.cos(start),y:r*(1-Math.cos(start))+i*Math.sin(start)});
  for (let i=23;i>=0;i--) path.push({x:-r*Math.sin(i/r),y:r*(1-Math.cos(i/r))});
  for (let i=1;i<=180;i++) path.push({x:0,y:i});
  const rows=path.map(({x,y},i)=>[x,y,i*.01,i,8,.01] as const);
  const road=applyCurve(add(blank(),[path[0],path.at(-1)!]),0,{kind:"band",rows});
  const plan=bends.cornerAtFold(road,0,123/303)!;
  const wide=setCornerRadius(plan,1,4);
  expect(cornerInfo(wide,1)?.radius).toBeCloseTo(4,5);
  expect(cornerInfo(wide,1)?.turn).toBeCloseTo(90+Math.asin(.8)*180/Math.PI,0);
  expect(troubles(wide)).toEqual([]);
  expect(setCornerRadius(wide,1,8)===wide).toBe(true);
});

test("sliding a tapered boundary upstream keeps the new taper when a wider corner gives back its rows",()=>{
  const {initial}=climbingStreet(), wide=setCornerRadius(initial,1,16);
  const two=split(patchPoint(wide,0,{width:11,bank:4}),0,.5);
  const moved=slideBoundary(two,trace(two),1,78), small=validate(setCornerRadius(moved,2,2));
  expect(moved.nodes[0].taper).toBeDefined();
  expect(small.nodes[0]).toBe(moved.nodes[0]);
  expect(small.nodes[1].taper).toEqual(moved.nodes[1].taper!);
  for(const t of [.1,.35,.7,1]) expect(crossSection(small,0,t)).toEqual(crossSection(moved,0,t));
  const a=trace(initial).sections[0], b=trace(small).sections[1];
  if (!("line" in a && "line" in b)) throw new Error("Missing measured road");
  expect(b.line.rows.slice(-12)).toEqual(a.line.rows.slice(-12));
});
