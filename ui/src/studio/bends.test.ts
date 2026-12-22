import {expect,test} from "bun:test";
import {settle} from "./arcs";
import {distance, minus, point, plus, type Vec} from "./curves";
import {add, applyCurve, blank, trace, type Layout} from "./layout";
import {fixBend, hairpin, needed, pull, smallest} from "./bends";
import {drawStroke} from "./drawing";
import {jointAngle, troubles} from "./joints";

const road = (points:number[][],closed=false) => add({...blank(),closed},points.map(([x,y])=>({x,y})));
const radii = (plan:Layout) => trace(plan).sections.map(smallest);
const roomy = (plan:Layout) => radii(settle(plan)).every((r,i)=>r>needed(plan,i)-2);   // no fold
const straightLegs = (plan:Layout) => applyCurve(applyCurve(plan,0,{kind:"line"}),2,{kind:"line"});
const smooth = (plan:Layout) => plan.nodes.every((_,i)=>Math.abs(jointAngle(plan,i,trace(plan)))<1);

test("points placed around a hairpin leave room for the road",()=>{
  for (const points of [
    [[12,-24],[0,0],[.7,18],[14.5,-5]],            // the reported case
    [[0,0],[200,0],[208,8],[200,16],[0,16]],       // a point at the tip
    [[0,0],[60,0],[70,6],[62,16],[0,18]],
  ]) {
    const plan = road(points);
    expect(roomy(plan)).toBe(true);
    expect(smooth(plan)).toBe(true);
    trace(plan).sections.forEach((part,i)=>{
      expect(distance(point(part,0),plan.nodes[i])).toBeLessThan(1e-9);
      expect(part.length).toBeLessThan(3*distance(plan.nodes[i],plan.nodes[i+1])+10);
    });
  }
});

test("curves with enough room keep their shape",()=>{
  const plan = road([[-310,170],[180,170],[300,80],[230,-35],[340,-170],[70,-220],[-50,-75],[-180,-130],[-335,-20]],true);
  const part = trace(plan).sections[2];
  expect("c" in part && distance(part.a,part.c)).toBeCloseTo(distance(part.a,part.b)/3,9);
});

test("a small move of a point moves a tight curve only a little",()=>{
  let last:Vec|undefined;
  for (let k=0; k<=80; k++) {
    const plan = road([[12,-24],[0,0],[.7,10+k*.25],[14.5,-5]]);
    const at = minus(point(trace(plan).sections[2],.5),{x:0,y:k*.125});
    if (last) expect(distance(at,last)).toBeLessThan(1.5);
    last = at;
  }
});

test("a pulled bend stays round, follows the pointer and lengthens its legs",()=>{
  for (const gap of [20,30,40]) for (const far of [15,30,60,100]) for (const start of [road([[0,0],[200,0],[200,gap],[0,gap]]),straightLegs(road([[0,0],[200,0],[200,gap],[0,gap]]))]) {
    const part = trace(start).sections[1], delta = {x:far,y:0}, done = settle(pull(start,1,.5,delta,true,part));
    expect(roomy(done)).toBe(true);
    expect(distance(point(trace(done).sections[1],.5),plus(point(part,.5),delta))).toBeLessThan(.1);
  }
});

test("a gentle pull is the same as before",()=>{
  const plan = road([[0,0],[100,0],[200,40],[300,0]]), part = trace(plan).sections[1];
  const done = pull(plan,1,.5,{x:0,y:12},true,part);
  expect(done.nodes.map(({x,y})=>[x,y])).toEqual(plan.nodes.map(({x,y})=>[x,y]));
  expect(done.nodes[1].curve.kind).toBe("bezier");
});

test("a pointed bend becomes a hairpin that reaches as far",()=>{
  for (const gap of [6,20,30]) {
    const plan = applyCurve(straightLegs(road([[0,0],[200,0],[200,gap],[0,gap]])),1,{kind:"bezier",out:{x:80,y:0},in:{x:80,y:0}});
    const tip = Math.max(...trace(plan).sections[1].samples.map(p=>p.x)), done = hairpin(plan,1);
    expect(roomy(done)).toBe(true);
    expect(Math.abs(Math.max(...trace(done).sections[1].samples.map(p=>p.x))-tip)).toBeLessThan(6);
  }
});

/** Two legs that open like a V and a small round tip of radius r, one place per metre. */
function stroke(r:number,open:number) {
  const a = open*Math.PI/360, places:Vec[] = [], leg = {x:-Math.cos(a),y:Math.sin(a)}, side = {x:Math.sin(a),y:Math.cos(a)};
  for (let s=90; s>0; s--) places.push({x:leg.x*s-side.x*r,y:-leg.y*s-side.y*r});
  for (let w=-Math.PI/2-a; w<=Math.PI/2+a; w+=.15) places.push({x:r*Math.cos(w),y:r*Math.sin(w)});
  for (let s=0; s<=90; s++) places.push({x:leg.x*s-side.x*r,y:leg.y*s+side.y*r});
  return places;
}

test("a hairpin drawn freehand comes out round",()=>{
  for (const r of [2,3,4,5]) for (const open of [15,30,60]) for (const zoom of [2,5,10]) {
    const plan = drawStroke(blank(),stroke(r,open),zoom,4);
    expect([r,open,zoom,troubles(plan).filter(p=>p.kind==="fold").length]).toEqual([r,open,zoom,0]);
    // It still reaches the drawn tip, as closely as the smallest radius allows.
    expect(Math.abs(Math.max(...trace(plan).sections.flatMap(p=>p.samples.map(q=>q.x)))-r)).toBeLessThan(needed(plan,0));
  }
});

test("one repair for every folded bend",()=>{
  const tip = add(blank(),stroke(3,30).filter((_,i)=>i%30===0 || i>88 && i<112 && i%4===0));
  const arc = applyCurve(road([[0,0],[60,0],[60,6],[0,6]]),1,{kind:"arc",sweep:180});
  const pulled = applyCurve(road([[0,0],[200,0],[200,20],[0,20]]),1,{kind:"bezier",out:{x:80,y:0},in:{x:80,y:0}});
  for (const plan of [tip,arc,pulled]) {
    const fold = troubles(plan).find(p=>p.kind==="fold");
    expect(fold).toBeDefined();
    const done = fold?.kind==="fold" ? fixBend(plan,fold.section) : null;
    expect(done && troubles(done).filter(p=>p.kind==="fold").length).toBe(0);
  }
});

test("a serpentine drawn freehand has no folds at any zoom",()=>{
  const places:Vec[] = []; let x = 0, y = 0, a = .12;
  const go = (n:number,bend:number) => { for (let k=0; k<n; k++) {
    a += bend; x += Math.cos(a); y += Math.sin(a);
    places.push({x:x+Math.sin(k*1.7)*.15,y:y+Math.cos(k*2.3)*.15}); // a hand is never quite steady
  } };
  for (let h=0; h<4; h++) { go(140,0); go(11,(h%2 ? -1 : 1)*(Math.PI-.24)/11); }
  go(100,0);
  for (const [zoom,smoothing] of [[2,4],[4,4],[8,4],[8,1]])
    expect([zoom,smoothing,troubles(drawStroke(blank(),places,zoom,smoothing)).filter(p=>p.kind==="fold").length]).toEqual([zoom,smoothing,0]);
});

test("a hairpin over the start of a lap is repaired like any other",()=>{
  const tip = stroke(3,40).filter((_,i)=>i%30===0 || i>88 && i<112 && i%4===0);
  const lap = [...tip,{x:-140,y:60},{x:-190,y:0},{x:-140,y:-60}];
  for (let k=0; k<lap.length; k++) {
    const plan = {...add(blank(),[...lap.slice(k),...lap.slice(0,k)]),closed:true};
    let done:Layout = plan;
    for (let n=0; n<4; n++) {
      const fold = troubles(done).find(p=>p.kind==="fold");
      if (fold?.kind==="fold") done = fixBend(done,fold.section) ?? done;
    }
    expect([k,troubles(done).filter(p=>p.kind==="fold").length]).toEqual([k,0]);
  }
});
