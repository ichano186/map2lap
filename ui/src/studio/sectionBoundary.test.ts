import {expect, test} from "bun:test";
import {stationOf} from "./brush/strokes";
import {cut} from "./cut";
import {distance, sectionAt} from "./curves";
import {add, applyCurve, blank, crossSections, patch, patchPoint, patchSection, splitAt, trace, type Layout} from "./layout";
import {profile, setLevel} from "./profile";
import {decode, encode, validate} from "./project";
import {boundaryAt, boundaryRange, slideBoundary} from "./sectionBoundary";

function measured() {
  const rows=Array.from({length:601},(_,i)=>[i*2,35*Math.sin(i/50),50+Math.cos(i/25)*4,i*2,8+i/400,.02*Math.cos(i/5)] as const);
  const plan=add(blank(),[{x:0,y:0},{x:1200,y:rows[600][1]}]);
  return cut(patch(plan,0,{curve:{kind:"band",rows}}),0,.5)!;
}

function unchanged(plan:Layout,moved:Layout,tolerance=.00001) {
  const a=trace(plan), b=trace(moved), ah=profile(plan,a), bh=profile(moved,b), aw=crossSections(plan), bw=crossSections(moved);
  expect(moved.nodes.map(p=>p.id)).toEqual(plan.nodes.map(p=>p.id));
  expect(moved.nextId).toBe(plan.nextId);
  expect(Math.abs(a.length-b.length)).toBeLessThan(tolerance);
  for (let s=0;s<a.length;s+=1.3) {
    const p=sectionAt(a,s), q=sectionAt(b,s);
    expect(distance(p.position,q.position)).toBeLessThan(tolerance);
    expect(Math.abs(ah.at(s).height-bh.at(s).height)).toBeLessThan(tolerance);
    expect(Math.abs(aw(p.i,p.t).width-bw(q.i,q.t).width)).toBeLessThan(tolerance);
    expect(Math.abs(aw(p.i,p.t).bank-bw(q.i,q.t).bank)).toBeLessThan(tolerance);
  }
}

test("sliding a section boundary keeps all measured rows, levels, bank and paints in place",()=>{
  const plan=setLevel(setLevel(measured(),1,0,55),0,.7,50);
  const from={node:plan.nodes[0].id,t:.87},to={node:plan.nodes[1].id,t:.34};
  plan.strokes=[{kind:"along",from,to,side:"left",layer:"runoff",fill:"grass",width:4}];
  plan.nodes[1].structure="bridge";
  const road=trace(plan);
  for (const s of [375.23,790.1]) {
    const moved=slideBoundary(plan,road,1,s);
    expect(trace(moved).sections[1].s).toBeCloseTo(s,7);
    expect(moved.nodes[1].structure).toBe("bridge");
    const stroke=moved.strokes![0];
    if (stroke.kind!=="along") throw Error("stroke missing");
    for (const key of ["from","to"] as const) {
      expect(stationOf(moved,trace(moved),stroke[key])).toBeCloseTo(stationOf(plan,road,{from,to}[key])!,7);
    }
    unchanged(plan,moved);
    const rows=new Set(moved.nodes.flatMap(p=>p.curve.kind==="band"?p.curve.rows:[]).map(r=>JSON.stringify(r)));
    for (const p of plan.nodes) if (p.curve.kind==="band") for (const r of p.curve.rows) expect(rows.has(JSON.stringify(r))).toBe(true);
  }
});

test("the position along a drawn straight or arc is editable again after load and keeps the bend",()=>{
  for (const curve of [{kind:"line"},{kind:"arc",sweep:133}] as const) {
    const path=applyCurve(add(blank(),[{x:0,y:0},{x:200,y:0}]),0,curve);
    const plan=setLevel(cut(path,0,.4)!,1,.3,11);
    const road=trace(plan), moved=slideBoundary(plan,road,1,152);
    expect(moved.nodes[0].curve.kind).toBe(curve.kind);
    expect(trace(moved).sections[1].s).toBeCloseTo(152,6);
    unchanged(plan,decode(encode(moved)));
    unchanged(plan,slideBoundary(moved,trace(moved),1,50));
  }
});

test("a boundary slides over a tapered bank and width without moving either side of the road",()=>{
  const path=patch(applyCurve(add(blank(),[{x:0,y:0},{x:240,y:0}]),0,{kind:"line"}),1,{width:15,bank:7});
  const plan=cut(path,0,.35)!;
  unchanged(plan,validate(slideBoundary(plan,trace(plan),1,170)));
});

test("assigned lanes, width and banking follow their point without leaving a second widening at the old cut",()=>{
  for (const original of [measured(), cut(applyCurve(add(blank(),[{x:0,y:0},{x:1200,y:0}]),0,{kind:"line"}),0,.5)!]) {
    const change={width:15,bank:6,lanes:3};
    const plan=patchPoint(original,1,change), road=trace(plan);
    const moved=decode(encode(slideBoundary(plan,road,1,840)));
    expect(moved.nodes[1]).toMatchObject(change);
    const reset=patchPoint(moved,1,{width:undefined,bank:undefined,lanes:undefined});
    unchanged(original,reset);
  }
});

test("a section's width and bank remain editable over its new length",()=>{
  const original=measured(), change={width:13,bank:5};
  const plan=patchSection(original,1,change);
  const moved=validate(slideBoundary(plan,trace(plan),1,388));
  expect(moved.nodes[1].span).toEqual(change);
  expect(crossSections(moved)(1,.4)).toEqual(change);
  unchanged(original,patchSection(moved,1,{width:undefined,bank:undefined}));
});

test("an interpolated cut in a lane opening keeps the lanes where they were drawn",()=>{
  const path=patchPoint(applyCurve(add(blank(),[{x:0,y:0},{x:240,y:0}]),0,{kind:"line"}),1,{lanes:4});
  const plan=cut(path,0,.35)!, moved=validate(slideBoundary(plan,trace(plan),1,170)), after=trace(moved);
  unchanged(plan,moved);
  for (let s=0;s<240;s+=1.3) {
    const {i,t}=sectionAt(after,s);
    expect(splitAt(moved,i,t)[1]).toBeCloseTo(splitAt(path,0,s/240)[1],7);
  }
  const entered={width:14,bank:6,lanes:3};
  const edited=patchPoint(plan,1,entered);
  expect(slideBoundary(edited,trace(edited),1,170).nodes[1]).toMatchObject(entered);
});

test("sliding a boundary between two curves retains a painted line and the pit lane entry",()=>{
  const plan=measured(), road=trace(plan);
  const p={node:plan.nodes[0].id,t:.9},q={node:plan.nodes[1].id,t:.1};
  plan.pit={side:"left",entry:{on:p},exit:{on:q}};
  plan.strokes=[{kind:"free",layer:"runoff",fill:"grass",width:3,
    spots:[{...p,off:6,along:0},{...q,off:6,along:0}]}];
  const moved=validate(slideBoundary(plan,road,1,394)), after=trace(moved);
  if (!moved.pit || moved.pit==="none" || moved.strokes?.[0].kind!=="free") throw Error("missing pit or paint");
  expect(stationOf(moved,after,moved.pit.entry.on!)).toBeCloseTo(stationOf(plan,road,p)!,6);
  expect(stationOf(moved,after,moved.pit.exit.on!)).toBeCloseTo(stationOf(plan,road,q)!,6);
  expect(moved.strokes[0].spots[0]).toMatchObject(moved.pit.entry.on!);
});

test("sliding the start keeps the old vertical profile at each place around the lap",()=>{
  const plan=setLevel(add({...blank(),closed:true},[{x:0,y:0},{x:80,y:0},{x:80,y:80},{x:0,y:80}]),2,0,20);
  const road=trace(plan),height=profile(plan,road);
  const moved=validate(slideBoundary(plan,road,0,25)),after=trace(moved), fresh=profile(moved,after);
  for (let s=0;s<after.length;s+=2) expect(fresh.at(s).height).toBeCloseTo(height.at((s+25)%road.length).height,3);
});

test("sliding over two different drawn bends keeps the old drawing even where a single cubic cannot",()=>{
  const plan=setLevel(add(blank(),[{x:0,y:0},{x:80,y:46},{x:156,y:-10},{x:254,y:8}]),1,.13,15);
  const road=trace(plan);
  const moved=validate(slideBoundary(plan,road,1,125));
  expect(trace(moved).sections[1].s).toBeCloseTo(125,2);
  unchanged(plan,moved,.026);
});

test("dragging along the road stops short of either neighbour, without jumping across a gap",()=>{
  const plan=cut(add(blank(),[{x:0,y:0},{x:200,y:0}]),0,.5)!, road=trace(plan);
  expect(boundaryRange(plan,road,0)).toBeNull();
  expect(boundaryRange(plan,road,2)).toBeNull();
  expect(boundaryRange(plan,road,1)).toMatchObject({min:1,max:199});
  expect(boundaryAt(road,1,{x:152,y:34})).toBeCloseTo(152);
  expect(slideBoundary(plan,road,1,250).nodes[1].x).toBeCloseTo(199);
  const gap=patch(plan,1,{gap:true});
  expect(slideBoundary(gap,trace(gap),1,120)).toBe(gap);
});

test("a lap's first boundary can slide in either direction without rotating the other points",()=>{
  const plan=add({...blank(),closed:true},[{x:0,y:0},{x:80,y:0},{x:80,y:80},{x:0,y:80}]), road=trace(plan);
  for (const s of [-15,15]) {
    const moved=validate(slideBoundary(plan,road,0,s)), next=trace(moved);
    expect(distance(moved.nodes[0],sectionAt(road,s<0?road.length+s:s).position)).toBeLessThan(.026);
    for (let i=1;i<4;i++) expect(distance(moved.nodes[i],plan.nodes[i])).toBeLessThan(1e-6);
    for (let i=0;i<road.length;i+=1.5) expect(distance(sectionAt(next,i).position,
      sectionAt(road,(road.length+i+s)%road.length).position)).toBeLessThan(.03);
  }
});
