import {liftSection} from "./decks";
import {fitCamera} from "./drawing";
import {layAlong, reanchor, stretchOf} from "./brush/strokes";
import {moveHeights, resetHeights} from "./grades";
import {pitOf, reanchorPit} from "./startPit";
import {expect, test} from "bun:test";
import {pull} from "./bends";
import type {BandRow} from "./band";
import {curveAt, distance, handlePair, sectionAt} from "./curves";
import {cut, drop, erasePoint, merge, mergeable} from "./cut";
import {troubles} from "./joints";
import {add, applyCurve, count, crossSection, dragHandle, isLap, movePoint, patch, patchPoint, patchSection, reverse, setRoadWidth, trace, translate, type Layout} from "./layout";
import {profile, setLevel} from "./profile";
import {decode,edit,history,projectFile,validate} from "./project";
import {ribbon} from "./road";

/** A wavy road of two kilometres over a hill, as one band. */
const wave: BandRow[] = Array.from({length:1001},(_,i)=>[i*2,40*Math.sin(i/60),100+20*Math.sin(i/200),i*2]);
const route = (rows = wave): Layout => ({version:1,name:"r",closed:false,width:8,nextId:3,levels:[],nodes:[
  {id:1,x:rows[0][0],y:rows[0][1],curve:{kind:"band",rows}},{id:2,x:rows.at(-1)![0],y:rows.at(-1)![1],curve:{kind:"auto"}}]});
const ring = (): Layout => {
  const rows: BandRow[] = Array.from({length:401},(_,i)=>{ const a = 2*Math.PI*(i%400)/400; return [300*Math.sin(a),-300*Math.cos(a),10+5*Math.sin(a),i*4.71]; });
  return {version:1,name:"l",closed:true,width:8,nextId:2,levels:[],nodes:[{id:1,x:0,y:-300,curve:{kind:"band",rows,ends:[{x:1,y:0},{x:1,y:0}]}}]};
};
const at = (plan: Layout, s: number) => { const road = trace(plan); return {...sectionAt(road,s).position,h:profile(plan,road).at(s).height}; };
const near = (a: {x:number;y:number;h:number}, b: {x:number;y:number;h:number}, digits = 6) => {
  expect(a.x).toBeCloseTo(b.x,digits); expect(a.y).toBeCloseTo(b.y,digits); expect(a.h).toBeCloseTo(b.h,digits);
};

test("a band has its own course and heights with two points, and nothing to complain about",()=>{
  const plan = validate(route()), road = trace(plan);
  expect(count(plan)).toBe(1);
  expect(road.sections[0].samples).toHaveLength(1001);
  near(at(plan,0),{x:0,y:0,h:100});
  const {s} = road.sections[0].samples[500];
  near(at(plan,s),{x:1000,y:wave[500][1],h:wave[500][2]});
  expect(troubles(plan)).toEqual([]);
  const surface = ribbon(plan,road,profile(plan,road));
  expect(Math.max(...surface.parts[0].rows.map(r=>r.h))).toBeCloseTo(120,1);
});

test("the plan reads direction and turn from the line without interpolating the full road section",()=>{
  const part=trace(route()).sections[0];
  if (!("line" in part)) throw new Error("Missing sampled line");
  const {line}=part;
  let visits=0;
  const copy={...part,line:{...line,get rows(){visits++; return line.rows;}}};
  for (const t of [0,.001,.10983,.5,.98,1]) expect(curveAt(copy,t)).toEqual(curveAt(part,t));
  expect(visits).toBe(0);
});

test("a cut through a band moves nothing, wherever it goes, and merging gives the same band back",()=>{
  const plan = route(), {length} = trace(plan);
  for (const t of [.2003,.5,.77777]) {
    const two = validate(cut(plan,0,t)!);
    expect(two.nodes).toHaveLength(3);
    expect(trace(two).length).toBeCloseTo(length,6);
    expect(troubles(two)).toEqual([]);
    for (let s=0; s<=length; s+=37.3) near(at(two,s),at(plan,s));
    const one = merge(two,{point:1})!.plan;
    expect(one.nodes).toHaveLength(2);
    for (let s=0; s<=length; s+=37.3) near(at(one,s),at(plan,s));
    expect(erasePoint(two,1).nodes).toHaveLength(2);
  }
});

test("a lap is one band with a single point, and can be cut, merged and opened",()=>{
  const plan = validate(ring()), {length} = trace(plan);
  expect(isLap(plan)).toBe(true);
  expect(count(plan)).toBe(1);
  expect(troubles(plan)).toEqual([]);
  const two = validate(cut(plan,0,.3)!);
  expect(count(two)).toBe(2);
  expect(troubles(two)).toEqual([]);
  expect(mergeable(two,{point:1})).toEqual({joint:1});
  const one = validate(merge(two,{point:1})!.plan);
  expect(one.nodes).toHaveLength(1);
  expect(trace(one).length).toBeCloseTo(length,6);
  expect(mergeable(one,{section:0})).toBeNull();
  const open = validate(drop(two,1));
  expect(open.closed).toBe(false);
  expect(trace(open).length).toBeCloseTo(length*.3,6);
  near(at(open,50),at(plan,50));
  expect(drop(plan,0).nodes).toEqual([]);
});

test("a drag uses the two cubic handles as on a drawing and keeps all measured rows and their heights",()=>{
  const plan=route(), road=trace(plan), delta={x:0,y:10};
  const bent=validate(pull(plan,0,.5,delta)), part=trace(bent).sections[0];
  expect(bent.nodes[0].curve).toMatchObject({kind:"band"});
  if (bent.nodes[0].curve.kind!=="band" || !("line" in part)) throw new Error("Missing samples");
  expect(bent.nodes[0].curve.rows).toBe(wave);
  expect(handlePair(part)).not.toBeNull();
  const old=road.sections[0];
  if (!("line" in old)) throw new Error("Missing samples");
  for (const i of [0,50,250,500,700,990,1000]) {
    const [x,y,...rest]=part.line.rows[i], t=old.line.s[i]/old.length;
    expect(x).toBeCloseTo(wave[i][0],6);
    expect(y).toBeCloseTo(wave[i][1]+40*t*(1-t),6);
    expect([...rest]).toEqual(wave[i].slice(2));
  }
  const [a,b]=handlePair(part)!, moved=validate(dragHandle(bent,0,"out",{x:a.x+5,y:a.y-12},false));
  const controls=handlePair(trace(moved).sections[0])!;
  expect(controls[0].x).toBeCloseTo(a.x+5,6);
  expect(controls[0].y).toBeCloseTo(a.y-12,6);
  expect(controls[1]).toEqual(b);
  expect(validate(JSON.parse(JSON.stringify(moved)))).toEqual(moved);
  expect(()=>validate({...moved,nodes:[{...moved.nodes[0],curve:{...moved.nodes[0].curve,bend:{out:0}}},moved.nodes[1]]} as never)).toThrow();
  for (const restored of [reverse(reverse(moved)),validate(merge(cut(moved,0,.4)!,{point:1})!.plan)]) {
    expect(handlePair(trace(restored).sections[0])).not.toBeNull();
    for (const s of [0,160,530,900,1750]) near(at(restored,s),at(moved,s),5);
  }
  expect(troubles(bent)).toEqual([]);
});

test("moving a point carries the road beside it on both sides without a kink",()=>{
  const plan = cut(route(),0,.5)!, p = plan.nodes[1], moved = movePoint(plan,1,{x:p.x+3,y:p.y+12});
  expect(troubles(moved)).toEqual([]);
  const road = trace(moved);
  expect(distance(road.sections[1].a,{x:p.x+3,y:p.y+12})).toBeLessThan(1e-9);
  for (const s of [10,300]) near(at(moved,s),at(plan,s));
  const one = movePoint(ring(),0,{x:0,y:-320}), far = trace(one).sections[0].samples[200];
  expect(distance(far,{x:0,y:300})).toBeLessThan(1e-6);
  expect(troubles(one)).toEqual([]);
  const shifted = translate(plan,0,{x:0,y:20});
  expect(trace(shifted).sections[0].samples[250].y).toBeCloseTo(trace(plan).sections[0].samples[250].y+20,6);
});

test("a height mark gives the real height there and lets the road's own hills stand elsewhere",()=>{
  const plan = route(), {length} = trace(plan), raised = setLevel(plan,0,.5,at(plan,length/2).h+5);
  expect(at(raised,length/2).h).toBeCloseTo(at(plan,length/2).h+5,6);
  expect(at(raised,length/2+20).h).toBeGreaterThan(at(plan,length/2+20).h+2);
  for (const s of [0,length*.3,length*.7,length]) expect(at(raised,s).h).toBeCloseTo(at(plan,s).h,6);
  const elevation = profile(raised,trace(raised));
  // Only the ends and the author's own mark are points in the graph.
  expect(elevation.keys).toHaveLength(3);
  expect(Math.max(...elevation.extremes.map(k=>k.h))).toBeGreaterThan(119);
  expect(elevation.ascent).toBeGreaterThan(20);
});

test("another shape in place of a piece starts and ends at the heights of the road beside it",()=>{
  const plan = cut(cut(route(),0,.4)!,1,.3)!, road = trace(plan), a = road.sections[1], line = applyCurve(plan,1,{kind:"line"});
  const from = at(plan,a.s).h, to = at(plan,a.s+a.length).h, now = trace(line);
  expect(at(line,now.sections[1].s).h).toBeCloseTo(from,6);
  expect(at(line,now.sections[2].s).h).toBeCloseTo(to,6);
  expect(at(line,now.sections[2].s+50).h).toBeCloseTo(at(plan,road.sections[2].s+50).h,4);
  const joined = merge(line,{point:1})!.plan;
  expect(joined.nodes[0].curve.kind).toBe("band");
  expect(at(joined,now.sections[1].s+20).h).toBeCloseTo(at(line,now.sections[1].s+20).h,2);
});

test("a reversed band runs the other way over the same ground",()=>{
  const plan = cut(route(),0,.3)!, {length} = trace(plan), back = reverse(plan);
  expect(troubles(back)).toEqual([]);
  for (const s of [0,111,900,length]) near(at(back,length-s),at(plan,s));
});

test("the same junction offers a bridge or tunnel on measured and drawn sections",()=>{
  const line = [[0,0],[200,0],[200,100],[100,100],[100,-100]] as const, rows = line.flatMap(([x,y],k)=>k ? Array.from({length:50},(_,i): BandRow=>{
    const [a,b] = line[k-1]; return [a+(x-a)*(i+1)/50,b+(y-b)*(i+1)/50,5,null]; }) : [[x,y,5,null] as BandRow]);
  expect(troubles(route(rows)).filter(p=>p.kind==="crossing")).toHaveLength(1);
  expect(troubles(applyCurve(cut(route(rows),0,.2)!,0,{kind:"line"})).filter(p=>p.kind==="crossing")).toHaveLength(1);
});

test("a broken band in a file is refused",()=>{
  for (const rows of [[],[wave[0]],[[0,0,NaN,0],[1,1,1,1]],[[0,0,0],[1,1,1]]]) expect(()=>validate(route(rows.length ? rows as never : wave) && {...route(),
    nodes:[{id:1,x:0,y:0,curve:{kind:"band",rows}},{id:2,x:9,y:0,curve:{kind:"auto"}}]})).toThrow();
});

test("a band keeps the width and cross slope of the road it came from, and an entered width only changes it near that point",()=>{
  // Nine metres wide at first and five at the end, leaning to the right by three percent.
  const rows=Array.from({length:101},(_,i)=>[i*2,0,10,i*2,i<50 ? 9 : 5,.03] as const);
  const plan:Layout={version:1,name:"t",closed:false,width:7,nextId:3,levels:[],nodes:[{id:1,x:0,y:0,curve:{kind:"band",rows}},{id:2,x:200,y:0,curve:{kind:"auto"}}]};
  expect(crossSection(plan,0,.2).width).toBeCloseTo(9,6);
  expect(crossSection(plan,0,.8).width).toBeCloseTo(5,6);
  expect(Math.tan(crossSection(plan,0,.2).bank*Math.PI/180)).toBeCloseTo(.03,6);
  const two=cut(plan,0,.3)!;
  expect(crossSection(two,0,1).width).toBeCloseTo(9,6);
  expect(crossSection(two,1,1).width).toBeCloseTo(5,6);
  const wide=patch(two,1,{width:12});
  expect(crossSection(wide,0,1).width).toBeCloseTo(12,6);
  expect(crossSection(wide,0,0).width).toBeCloseTo(9,6);
  expect(crossSection(wide,1,1).width).toBeCloseTo(5,6);
  // Turned round, the same edge is still the higher one.
  expect(Math.tan(crossSection(reverse(plan),0,.8).bank*Math.PI/180)).toBeCloseTo(-.03,6);
  expect(crossSection(reverse(plan),0,.8).width).toBeCloseTo(9,6);
  const bent=trace(pull(plan,0,.5,{x:0,y:3})).sections[0];
  expect("line" in bent && bent.line.rows[50].slice(4)).toEqual([5,.03]);
});

test("new road takes the width and slope of the opened road it joins",()=>{
  const rows=(x:number,width:number,slope:number)=>Array.from({length:51},(_,i)=>[x+i*2,0,10,x+i*2,width,slope] as const);
  const plan:Layout={version:1,name:"t",closed:false,width:7,nextId:5,levels:[],nodes:[{id:1,x:0,y:0,curve:{kind:"band",rows:rows(0,9,.03)}},
    {id:2,x:100,y:0,curve:{kind:"line"}},{id:3,x:200,y:0,curve:{kind:"band",rows:rows(200,5,0)}},{id:4,x:300,y:0,curve:{kind:"auto"}}]};
  expect(crossSection(plan,1,0).width).toBeCloseTo(9,6);
  expect(Math.tan(crossSection(plan,1,0).bank*Math.PI/180)).toBeCloseTo(.03,6);
  expect(crossSection(plan,1,1).width).toBeCloseTo(5,6);
  // An entered width counts on both sides of the point.
  for (const [i,t] of [[0,1],[1,0]] as const) expect(crossSection(patch(plan,1,{width:12}),i,t).width).toBeCloseTo(12,6);
  // Road that joins no opened one keeps the track's own width.
  expect(crossSection({...plan,nodes:plan.nodes.map(p=>p.curve.kind==="band" ? {...p,curve:{kind:"line" as const}} : p)},1,0).width).toBe(7);
});

test("the width of the whole track holds for an opened road as well, but not where one was entered",()=>{
  const rows=Array.from({length:101},(_,i)=>[i*2,0,10,i*2,i<50 ? 9 : 5,.03] as const);
  const plan:Layout={version:1,name:"t",closed:false,width:7,nextId:3,levels:[],nodes:[{id:1,x:0,y:0,curve:{kind:"band",rows}},{id:2,x:200,y:0,width:6,curve:{kind:"auto"}}]};
  const wide=setRoadWidth(plan,11);
  expect(wide.width).toBe(11);
  expect(crossSection(wide,0,0).width).toBeCloseTo(11,6);
  expect(crossSection(wide,0,1).width).toBeCloseTo(6,6);
  expect(Math.tan(crossSection(wide,0,.5).bank*Math.PI/180)).toBeCloseTo(.03,6);
});

test("height marks on road drawn beyond a band leave the band's own heights alone",()=>{
  const rows=Array.from({length:101},(_,i)=>[i*2,0,600+i*.1,i*2] as const);
  const plan:Layout={version:1,name:"t",closed:false,width:8,nextId:5,levels:[{node:3,t:0,h:604},{node:4,t:0,h:596}],nodes:[
    {id:1,x:0,y:0,curve:{kind:"band",rows}},{id:2,x:200,y:0,curve:{kind:"line"}},{id:3,x:400,y:0,curve:{kind:"line"}},{id:4,x:600,y:0,curve:{kind:"auto"}}]};
  const heights=profile(plan,trace(plan));
  for (const s of [0,50,150,200]) expect(heights.at(s).height).toBeCloseTo(600+s*.05,6);
  expect(heights.at(400).height).toBeCloseTo(604,6);
  expect(heights.at(600).height).toBeCloseTo(596,6);
  // One hill down from the mark in the middle, not a flat step at each of them.
  const steady:Layout={...plan,levels:[{node:3,t:0,h:600},{node:4,t:0,h:590}]};
  expect(profile(steady,trace(steady)).at(400).grade).toBeLessThan(-.01);
  // The mark on the road between two bands does not reach into either of them.
  const both:Layout={...plan,nextId:6,levels:[{node:3,t:0,h:590}],nodes:[...plan.nodes.slice(0,3),{id:4,x:600,y:0,curve:{kind:"band",rows:rows.map(([x,y,h,o])=>[x+600,y,h,o+600] as const)}},{id:5,x:800,y:0,curve:{kind:"auto"}}]};
  const between=profile(both,trace(both));
  expect(between.at(400).height).toBeCloseTo(590,6);
  for (const s of [0,150,200]) { expect(between.at(s).height).toBeCloseTo(600+s*.05,6); expect(between.at(600+s).height).toBeCloseTo(600+s*.05,6); }
});

/** Width and cross slope of a road every ten metres. */
const across=(plan:Layout)=>{ const road=trace(plan); return Array.from({length:Math.floor(road.length/10)+1},(_,k)=>{ const {i,t}=sectionAt(road,k*10); return {s:k*10,...crossSection(plan,i,t)}; }); };
/** Two straight kilometres, 6 to 8 m wide, cut at 900 and 1100 m. */
const long=()=>{
  const rows=Array.from({length:1001},(_,i)=>[i*2,0,10,i*2,7+Math.sin(i/50),.02] as const);
  const whole:Layout={version:1,name:"t",closed:false,width:7,nextId:3,levels:[],nodes:[{id:1,x:0,y:0,curve:{kind:"band",rows}},{id:2,x:2000,y:0,curve:{kind:"auto"}}]};
  return {whole,parts:cut(cut(whole,0,.45)!,1,200/1100)!};
};

test("a wider or banked piece of an opened road leaves the rest of it alone",()=>{
  const {whole,parts}=long(), before=across(whole);
  for (const [change,key,value] of [[{width:12},"width",12],[{bank:4},"bank",4]] as const) {
    const plan=validate(patchSection(parts,1,change));
    across(plan).forEach((now,k)=>{
      const old=before[k];
      if (now.s>=900 && now.s<=1100) expect(now[key]).toBeCloseTo(value,6);
      else if (now.s<=840 || now.s>=1160) { expect(now.width).toBeCloseTo(old.width,6); expect(now.bank).toBeCloseTo(old.bank,6); }
      else expect(Math.abs(now[key]-old[key])).toBeLessThan(Math.abs(value-old[key]));
    });
    // Reset brings the road's own back.
    across(patchSection(plan,1,{[key]:undefined})).forEach((now,k)=>expect(now[key]).toBeCloseTo(before[k][key],6));
  }
  // The same at a single point, and a large change takes longer to run out.
  across(patchPoint(parts,1,{width:12})).forEach((now,k)=>{ if (Math.abs(now.s-900)>=60) expect(now.width).toBeCloseTo(before[k].width,6); });
  const wide=across(patchSection(parts,1,{width:40}));
  expect(wide.find(p=>p.s===840)!.width).toBeGreaterThan(15);
  expect(wide.find(p=>p.s===600)!.width).toBeCloseTo(before[60].width,6);
});

test("a wide piece keeps its width beside another one, and two of them do not widen the road between",()=>{
  const {whole,parts}=long(), before=across(whole), one=patchSection(parts,1,{width:12}), both=across(patchSection(one,2,{width:9}));
  expect(both.find(p=>p.s===1000)!.width).toBeCloseTo(12,6);
  for (const s of [1100,1500,2000]) expect(both.find(p=>p.s===s)!.width).toBeCloseTo(9,6);
  const four=cut(cut(parts,2,.4)!,3,.3)!, apart=across(patchSection(patchSection(four,1,{width:12}),3,{width:12}));
  expect(apart.find(p=>p.s===1300)!.width).toBeCloseTo(before[130].width,6);
  // Where only one of two wide neighbours is reset, the other keeps its width up to the point between them.
  const reset=across(patchSection(patchSection(one,2,{width:9}),2,{width:undefined}));
  expect(reset.find(p=>p.s===1090)!.width).toBeCloseTo(12,6);
  expect(reset.find(p=>p.s===1300)!.width).toBeCloseTo(before[130].width,6);
});

test("cutting, merging and reversing a road with a wide piece changes no width",()=>{
  const wide=patchSection(patchSection(long().parts,1,{width:12}),1,{bank:4}), before=across(wide);
  const same=(plan:Layout)=>across(plan).forEach((now,k)=>{ expect(now.width).toBeCloseTo(before[k].width,2); expect(now.bank).toBeCloseTo(before[k].bank,2); });
  // In the wide piece, where it runs out, and far away.
  for (const [i,t] of [[1,.5],[0,.97],[0,.3],[2,.03],[2,.8]] as const) {
    const parted=validate(cut(wide,i,t)!);
    same(parted);
    same(merge(parted,{point:i+1})!.plan);
  }
  same(merge(wide,{point:1})!.plan);
  same(merge(merge(wide,{point:1})!.plan,{point:1})!.plan);
  same(reverse(reverse(wide)));
  across(reverse(wide)).forEach((now,k)=>{ const old=before.at(-1-k)!; expect(now.width).toBeCloseTo(old.width,6); expect(now.bank).toBeCloseTo(-old.bank,6); });
});

test("reversing a lap of one or two bands keeps the pits and the painted strip in place",()=>{
  for (const base of [ring(),cut(ring(),0,.5)!]) {
    const road=trace(base);
    const painted=layAlong(base,road,{layer:"runoff",fill:"gravel",width:5},{side:"left",from:120,to:330})!.plan;
    const plan:Layout={...painted,pit:{side:"right",place:{node:1,t:.25},entry:{on:{node:1,t:.15}},exit:{on:{node:1,t:.35}}}};
    const back=validate(reanchorPit(plan,reanchor(plan,reverse(plan))));
    const strip=back.strokes![0], pit=pitOf(back)!;
    expect(strip.kind==="along" && stretchOf(back,trace(back),strip)).toEqual({side:"right",from:expect.closeTo(road.length-330,3),to:expect.closeTo(road.length-120,3)});
    expect(pit.side).toBe("left");
    expect(pit.place).toEqual({node:plan.nodes.at(-1)!.id,t:expect.closeTo(.75,5)});
    expect(pit.entry.on!.t).toBeCloseTo(.65,5);
    expect(pit.exit.on!.t).toBeCloseTo(.85,5);
  }
});

test("a cut in new road next to a band keeps the inherited width and slope",()=>{
  const base=route([[0,0,10,0,16,.04],[100,0,10,100,16,.04]]);
  const plan:Layout={...base,nextId:4,nodes:[base.nodes[0],{...base.nodes[1],curve:{kind:"line"}},{id:3,x:200,y:0,curve:{kind:"auto"}}]};
  const divided=validate(cut(plan,1,.5)!);
  expect(crossSection(divided,1,1).width).toBeCloseTo(12);
  for (const t of [.125,.33,.5,.75,.9]) {
    const actual=crossSection(divided,t<.5 ? 1 : 2,t<.5 ? t*2 : t*2-1);
    expect(actual.width).toBeCloseTo(crossSection(plan,1,t).width,5);
    expect(actual.bank).toBeCloseTo(crossSection(plan,1,t).bank,5);
  }
});

test("fit view includes a whole opened lap with one point",()=>{
  const lap=ring(), road=trace(lap), camera=fitCamera(road,lap.nodes,{width:700,height:350});
  for (const p of road.sections[0].samples) {
    expect(Math.abs(p.x-camera.x)*camera.zoom).toBeLessThan(350);
    expect(Math.abs(p.y-camera.y)*camera.zoom).toBeLessThan(175);
  }
});

test("choosing a shape on a mountain road keeps its end heights, widths, cross slopes and explicit marks",()=>{
  const plan=route([[0,0,782,0,6,.02],[50,15,785,52,7,0],[100,0,793,105,8,-.01]]);
  const changed=validate(applyCurve(plan,0,{kind:"line"}));
  expect(at(changed,0).h).toBe(782);
  expect(at(changed,100).h).toBe(793);
  for (const t of [0,1]) expect(crossSection(changed,0,t)).toEqual(crossSection(plan,0,t));
  const explicit=setLevel(setLevel(plan,0,1,796),0,.4,786);
  const turned=validate(applyCurve(explicit,0,{kind:"arc",sweep:37}));
  expect(at(turned,trace(turned).length).h).toBe(796);
  expect(turned.levels.filter(mark=>mark.node===2)).toHaveLength(1);
  expect(turned.levels).toContainEqual({node:1,t:.4,h:786});
});

test("a short last piece cut from a curved band keeps the tangent of the preceding measurement",()=>{
  const rows=Array.from({length:25},(_,i)=>[12*Math.sin(i/12),12*(1-Math.cos(i/12)),50,i,8,0] as const);
  const base=route(rows), middle=trace(base).sections[0];
  expect(troubles(base)).toEqual([]);
  for (const cutAt of [12.02,11.98]) {
    const plan=validate(cut(base,0,cutAt/24)!);
    const part=trace(plan).sections[cutAt>12 ? 0 : 1], index=cutAt>12 ? 12 : 1;
    const was=curveAt(middle,.5).direction, now=curveAt(part,part.samples[index].t).direction;
    expect(distance(was,now)).toBeLessThan(1e-6);
    expect(troubles(plan)).toEqual([]);
  }
});

test("the project validates adjacent headings and measurements on both sides of each cut",()=>{
  const plan=route([[0,0,50,0],[20,0,51,20]]), [a,b]=plan.nodes;
  const direction={x:1,y:0}, tip={rows:[[20,0,51,20],[21,0,52,21]],direction};
  const read=(extra:object)=>validate({...plan,nodes:[{...a,curve:{...a.curve,...extra}},b]});
  expect(()=>read({beside:[null,direction],trimmed:{end:tip}})).not.toThrow();
  for (const beside of [null,[],[direction],[direction,{x:2,y:0}]]) expect(()=>read({beside})).toThrow();
  for (const end of [null,{}, {...tip,direction:{x:1,y:1}},{...tip,beside:{x:0,y:0}},
    {...tip,rows:[[0,0,0,0],[2,0,1e9,2]]},{...tip,rows:[[0,0,0,0],[2,0,0,2,6,2]]}])
    expect(()=>read({trimmed:{end}})).toThrow();
  const half={...tip,rows:Array.from({length:25_001},(_,i)=>[i,0,50,i])};
  expect(()=>read({trimmed:{start:half,end:half}})).not.toThrow();
  const bad={...half,rows:[...half.rows,[7,9,1e9,null]]};
  expect(()=>read({trimmed:{start:half,end:bad}})).toThrow();
});

test("blueprint and reversal keep every half-metre sample past 50 km",()=>{
  const rows:BandRow[]=Array.from({length:102_001},(_,i)=>[i/2,0,100+i/2048,i/2,8,.01]);
  const plan=decode(new TextDecoder().decode(projectFile(route(rows))));
  for (const [direction,layout] of [plan,reverse(plan)].entries()) {
    const path=trace(layout),elevation=profile(layout,path);
    expect(path.length).toBe(51_000);
    expect(path.sections[0].samples).toHaveLength(rows.length);
    for (const s of [0,50_000.5,50_750,51_000]) {
      const x=direction ? path.length-s : s;
      expect(sectionAt(path,s).position.x).toBeCloseTo(x,7);
      expect(elevation.at(s).height).toBeCloseTo(100+x/1024,7);
    }
  }
});

test("moving the remote end of a long approach keeps the heading beside its cut",()=>{
  const arc=Array.from({length:25},(_,i)=>[12*Math.sin(i/12),12*(1-Math.cos(i/12)),50,i+100,8,0] as const);
  const rows=Array.from({length:100},(_,i)=>[i-100,0,50,i,8,0] as const);
  const plan=route([...rows,...arc]), length=trace(plan).length;
  const cutAt=100+(length-100)*12.02/24, divided=cut(plan,0,cutAt/length)!;
  const moved=movePoint(divided,0,{x:-100,y:1});
  expect(troubles(divided)).toEqual([]);
  expect(troubles(moved)).toEqual([]);
  const joined=merge(divided,{point:1})!.plan;
  expect(troubles(joined)).toEqual([]);
});

test("extending a steady measured grade follows the drawn height marks, also after lifting a section", () => {
  for (const change of [0, -.28, 8]) {
    const rows = Array.from({length: 101}, (_, i) => [258*i/100, 0, 32.24+change*i/100, null, 8, .03] as const);
    const marked = setLevel(setLevel(route(rows), 0, 0, 32.24), 1, 0, 32.24+change);
    const line = patch(marked, 0, {curve: {kind: "line"}});
    const pieces = (plan: Layout) => cut(cut(plan, 0, .32)!, 1, .36/.68)!;
    for (const rise of [0, 4.3]) {
      const extend = (plan: Layout) => {
        const first = liftSection(pieces(plan), [], 1, rise)!.plan;
        const next = add(first, [{x: 310, y: 0}]);
        expect(next.nodes.slice(0, -1)).toEqual(first.nodes);
        const saved = decode(new TextDecoder().decode(projectFile(next)));
        return profile(saved, trace(saved));
      };
      const actual = extend(marked), expected = extend(line);
      expect(actual.at(310).height).toBe(0);
      expect(actual.at(258).height).toBeCloseTo(expected.at(258).height, 9);
      for (let k=0; k<=500; k++) {
        const a = actual.at(k*310/500), b = expected.at(k*310/500);
        expect(a.height).toBeCloseTo(b.height, 9);
        expect(a.grade).toBeCloseTo(b.grade, 9);
      }
    }
  }
});

test("Whole curve moves the unmarked drawn end together with a measured crest", () => {
  const measured=route([[0,0,45,null],[50,0,50,null],[100,0,47,null]]);
  const extended=add(measured,[{x:210,y:0}]);
  for (const plan of [extended,reverse(extended)]) {
    const road=trace(plan),raised=moveHeights(plan,road,6,6),before=profile(plan,road),after=profile(raised,trace(raised));
    for (let s=0; s<=210; s++) expect(after.at(s).height).toBeCloseTo(before.at(s).height+6,8);
    const flat=resetHeights(raised),zero=profile(flat,trace(flat));
    expect(zero.hasRelief).toBe(false);
  }
});

test("an older blueprint with a free end beyond a band keeps its height through save and reversal", () => {
  const section=route([[0,0,32.24,0],[129,0,32.1,129],[258,0,31.96,258]]);
  const older=JSON.stringify({...section,nextId:4,nodes:[...section.nodes,{id:3,x:310,y:0,curve:{kind:"auto"}}],
    levels:[{node:1,t:0,h:32.24},{node:2,t:0,h:31.96}]});
  const loaded=decode(older);
  for (const before of [loaded,decode(new TextDecoder().decode(projectFile(loaded)))]) {
    expect(at(before,310).h).toBe(31.96);
    expect(at(before,284).h).toBe(31.96);
    expect(at(reverse(before),0).h).toBe(31.96);
    expect(at(add(before,[{x:340,y:0}]),340).h).toBe(0);
  }
});

test("a run of points draws the same height curve as a single stroke without pinning extra heights", () => {
  const initial=route([[0,0,32,0],[258,0,31,258]]);
  const points=Array.from({length:200},(_,i)=>({x:260+2*i,y:0}));
  const stroke=add(initial,points),clicks=points.reduce((p,q)=>add(p,[q]),initial);
  expect(clicks).toEqual(stroke);
  expect(clicks.levels).toHaveLength(0);
  expect(clicks.nodes.filter(k=>k.drawnEnd)).toHaveLength(1);
  const state=edit(history(initial),{commit:clicks}),undone=edit(state,"undo");
  expect(undone.saved).toBe(initial);
  const restored=edit(undone,"redo").saved;
  expect(projectFile(structuredClone(restored))).toEqual(projectFile(stroke));
  expect(()=>validate({...clicks,nodes:[...clicks.nodes.slice(0,-1),{...clicks.nodes.at(-1)!,drawnEnd:2}]} as never)).toThrow();
  const loaded=decode(new TextDecoder().decode(projectFile(restored))),heights=profile(loaded,trace(loaded));
  expect(heights.at(658).height).toBe(0);
  expect(heights.at(460).height).toBeGreaterThan(0);
  expect(heights.at(460).height).toBeLessThan(31);
  expect(at(setLevel(loaded,loaded.nodes.length-1,0,22),658).h).toBe(22);
});
