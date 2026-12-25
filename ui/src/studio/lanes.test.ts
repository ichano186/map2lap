import {expect,test} from "bun:test";
import {trackScene,type Kit} from "./export/scene";
import {DEFAULT_DESIGN,type FastDesign} from "./fastDesign";
import {generateLayout,DEFAULT_TRACK} from "./generateLayout";
import {laneLimits,lanesAt,lanesOf,mostLanes,setLanes,setLaneWidth,splitAt} from "./lanes";
import {worldDefaults} from "./landscape";
import {add,blank,crossSection,patch,patchSection,split,trace,type Layout} from "./layout";
import {roadMesh,STRIPS} from "./pavement";
import {profile} from "./profile";
import {validate} from "./project";
import {ribbon} from "./road";
import {DEFAULT_LINES,lineStrips,PAVES,roadTile} from "./roadLook";
import {traffic} from "./traffic";

const straight=(width=10):Layout=>({...add(blank(),[0,100,200,300].map(x=>({x,y:0}))),width,looks:{gate:"none",pit:"none"}});
const lap=():Layout=>({...add({...blank(),closed:true},[[0,0],[280,0],[350,65],[300,140],[100,205],[-50,145]].map(([x,y])=>({x,y}))),looks:{gate:"none",pit:"none"}});
const surfaces=Object.fromEntries(PAVES.map(key=>[key,{texture:"paving_"+key,normal:"paving_"+key+"_nm",metres:16,across:8}]));
const yellow={...DEFAULT_LINES,centre:"double",centreColour:"yellow"} as const;
const kit={models:{},sheets:{},surfaces,roads:{
  favelas:{texture:"worn",normal:"worn_nm",metres:32,variants:[{texture:"repair",metres:32},{texture:"setts",metres:32}],
    bare:{texture:"worn_bare",normal:"worn_bare_nm",metres:32,lines:yellow,variants:[{name:"repair",texture:"repair_bare",metres:32},{name:"setts",texture:"setts_bare",metres:32}]}},
  ocean:{texture:"neon",metres:16,wet:true,emissive:true,counts:{1:"neon_1",3:"neon_3"}}}} as unknown as Kit;
const design=(world:"favelas"|"ocean"):FastDesign=>({world,...DEFAULT_DESIGN,density:0,roadside:false,generated:worldDefaults(world)});
const deckOf=(plan:Layout)=>{ const path=trace(plan); return roadMesh(ribbon(plan,path,profile(plan,path))); };

test("another number of lanes keeps the width of each, also where a section has its own",()=>{
  const plan=patchSection(straight(8),1,{width:12});
  expect(lanesOf(plan)).toBe(2);
  const three=setLanes(plan,3);
  expect([lanesOf(three),three.width]).toEqual([3,12]);
  expect(three.nodes[1].width).toBeCloseTo(18,6);
  expect(three.nodes[0].width).toBeUndefined();
  expect(setLanes(three,2)).toEqual(plan);
  // The widest road allowed is 40 m.
  expect(setLanes(straight(20),6).width).toBe(40);
});

test("the lane width sets the road, and files keep the lanes",()=>{
  const plan=setLaneWidth(setLanes(straight(),4),3.5);
  expect(plan.width).toBe(14);
  expect(laneLimits(4)).toEqual([.75,10]);
  expect(lanesOf(validate(JSON.parse(JSON.stringify(plan))))).toBe(4);
  for (const lanes of [0,7,2.5,"3",null]) expect(()=>validate({...straight(),paving:{lanes}})).toThrow(/valid Track Studio/);
});

test("the generator draws a road of the chosen lanes",()=>{
  const plan=generateLayout({...DEFAULT_TRACK,width:16,lanes:4});
  expect([plan.width,lanesOf(plan)]).toEqual([16,4]);
  expect(generateLayout(DEFAULT_TRACK).paving).toBeUndefined();
});

/** Distances from the left edge at which lines lie on a straight road of 12 m. */
const seams=(lanes:number,lines=DEFAULT_LINES)=>[...new Set(lineStrips(deckOf({...straight(12),paving:{lanes}}),lines,false)
  .flatMap(({position:p})=>Array.from({length:p.length/3},(_,i)=>(p[3*i+2]+6).toFixed(2))))].map(Number).sort((a,b)=>a-b);
const middles=(lanes:number,lines=DEFAULT_LINES)=>{ const all=seams(lanes,lines); return Array.from({length:all.length/2},(_,i)=>+((all[2*i]+all[2*i+1])/2).toFixed(2)); };
test("a line lies between any two lanes",()=>{
  expect(middles(1)).toEqual([.26,11.74]);
  expect(middles(2)).toEqual([.26,6,11.74]);
  expect(middles(3)).toEqual([.26,4,8,11.74]);
  expect(middles(4)).toEqual([.26,3,6,9,11.74]);
  expect(middles(4,{...DEFAULT_LINES,centre:"none"})).toEqual([.26,11.74]);
  // The line of the middle parts the directions. An odd lane belongs to the way ahead.
  const paint=(lanes:number)=>lineStrips(deckOf({...straight(12),paving:{lanes}}),yellow,false).find(p=>p.material.name==="Yellow line")!.position;
  expect(Math.max(...paint(3).filter((_,i)=>i%3===2))+6).toBeWithin(4,4.4);
  expect(Math.max(...paint(4).filter((_,i)=>i%3===2))+6).toBeWithin(6,6.4);
});

const THREE={left:1,wide:3,plain:false};
test("two lanes show the picture of the design, another number its asphalt with drawn lines",()=>{
  expect(roadTile(kit,design("favelas"),undefined)).toMatchObject({texture:"worn"});
  expect(roadTile(kit,design("favelas"),undefined)!.lines).toBeUndefined();
  const three=roadTile(kit,design("favelas"),undefined,THREE)!;
  expect(three).toMatchObject({texture:"worn_bare",normal:"worn_bare_nm",span:[1,2],lines:yellow});
  expect(three.variants![0]).toMatchObject({name:"repair",texture:"repair_bare"});
  // Neon lines are part of their picture, so there is one for each number.
  expect(roadTile(kit,design("ocean"),undefined,THREE)).toMatchObject({texture:"neon_3",emissive:true});
  expect(roadTile(kit,design("ocean"),undefined,THREE)!.lines).toBeUndefined();
  expect(roadTile(kit,design("favelas"),{surface:"dark"},THREE)).toMatchObject({texture:"paving_dark",lines:DEFAULT_LINES});
  const {meshes}=trackScene({...straight(12),paving:{lanes:3},fastDesign:design("favelas")},kit,2),road=meshes.find(m=>m.name==="Road")!.parts;
  expect(road[0].uv[2*STRIPS]-road[0].uv[0]).toBeCloseTo(1.5,5);
  expect(road.map(p=>p.material.name)).toEqual(expect.arrayContaining(["Asphalt"]));
  expect(meshes.find(m=>m.name==="road_lines")!.parts.map(p=>p.material.name).sort()).toEqual(["White line","Yellow line"]);
  expect(trackScene({...straight(12),fastDesign:design("favelas")},kit,2).meshes.some(m=>m.name==="road_lines")).toBe(false);
});

test("traffic drives in the middle of each lane, on the road, in the way of the lap",()=>{
  const plan={...straight(12),paving:{lanes:3}},{lanes,songDivider,intersections}=traffic(trackScene(plan,kit,2))!;
  expect(lanes.map(l=>l.name)).toEqual(["Lane 1 (1)","Lane 2 (2)","Lane 3 (3)"]);
  expect([songDivider,intersections]).toEqual([1,[]]);
  lanes.forEach(({points,loop},i)=>{
    expect(loop).toBe(false);
    for (const [,,z] of points) expect(z).toBeCloseTo(4*i-4,3);
    expect(points.at(-1)![0]-points[0][0]).toBeGreaterThan(290);
    points.slice(1).forEach((p,k)=>expect(p[0]-points[k][0]).toBeWithin(1,8.01));
  });
  const around=traffic(trackScene({...lap(),paving:{lanes:4}},kit,2))!;
  expect(around.lanes.every(l=>l.loop)).toBe(true);
  expect(around.songDivider).toBe(2);
  for (const {points:[a],points} of around.lanes) expect(Math.hypot(a[0]-points.at(-1)![0],a[2]-points.at(-1)![2])).toBeWithin(.5,8.5);
});

test("a gap parts the lanes, and a stretch too short for a car has none",()=>{
  const {lanes}=traffic(trackScene(patch(straight(12),1,{gap:true}),kit,2))!;
  expect(lanes.map(l=>l.name)).toEqual(["Lane 1 (1)","Lane 1 (2)","Lane 2 (3)","Lane 2 (4)"]);
  const ends=lanes.slice(0,2).map(({points})=>[points[0][0],points.at(-1)![0]].map(Math.round));
  expect(ends).toEqual([[0,100],[200,300]]);
  // A traffic car is two metres wide.
  expect(traffic(trackScene({...straight(4),paving:{lanes:2}},kit,2))).toBeUndefined();
});

const wide=(plan:Layout,i:number,t=.5)=>+crossSection(plan,i,t).width.toFixed(6);
test("a section or a point has its own lanes, exactly where it can have its own width",()=>{
  const plan=setLanes(straight(8),4,{section:1});
  // Two sections of 100 m beside it run out into the two lanes of the road.
  expect([lanesOf(plan),plan.width,plan.nodes.map(p=>p.lanes)]).toEqual([2,8,[undefined,4,4,undefined]]);
  expect([0,1,2].map(i=>lanesAt(plan,{section:i}))).toEqual([3,4,3]);
  expect([wide(plan,0,0),wide(plan,1),wide(plan,2,1)]).toEqual([8,16,8]);
  // Their width follows the track. One of their own keeps the lanes.
  expect(wide(setLaneWidth(plan,3),1)).toBe(12);
  const wider=setLaneWidth(plan,5,{section:1});
  expect([wide(wider,1),lanesAt(wider,{section:1}),wide(wider,0,0)]).toEqual([20,4,8]);
  expect(wide(setLanes(wider,3,{section:1}),1)).toBe(15);
  // Each Reset takes back only its own value.
  expect(setLanes(plan,undefined,{section:1})).toEqual(straight(8));
  expect(wide(setLaneWidth(wider,undefined,{section:1}),1)).toBe(16);
  const point=setLanes(straight(8),3,{point:2});
  expect([point.nodes.map(p=>p.lanes),wide(point,2,0)]).toEqual([[undefined,undefined,3,undefined],12]);
  // Another number for the track leaves them alone.
  expect([lanesAt(setLanes(plan,3),{section:1}),wide(setLanes(plan,3),1)]).toEqual([4,16]);
  expect(validate(JSON.parse(JSON.stringify(plan))).nodes[1].lanes).toBe(4);
  for (const lanes of [0,7,1.5,"2"]) expect(()=>validate(patch(plan,1,{lanes} as never))).toThrow(/valid Track Studio/);
});

test("lanes open and close at the outside, and all others keep their width",()=>{
  const plan=setLanes(straight(8),4,{section:1});
  for (const t of [0,.2,.5,.9,1]) {
    const [left,all]=splitAt(plan,0,t);
    expect(wide(plan,0,t)/all).toBeCloseTo(4,6);
    // As many open on the left as on the right.
    expect(left).toBeCloseTo(all/2,6);
  }
  // From two to three the way ahead gets the new lane.
  expect(splitAt(setLanes(straight(8),3,{section:1}),1,.5)).toEqual([1,3]);
  expect([mostLanes(plan),mostLanes(straight()),mostLanes(setLanes(straight(),1,{section:0}))]).toEqual([{left:2,wide:4,plain:false},{left:1,wide:2,plain:true},{left:1,wide:2,plain:false}]);
  // A cut inside such a stretch moves neither the edges nor the lanes.
  const cut=split(plan,0,.5);
  for (const [i,t] of [[0,.5],[1,.5]] as const) {
    const [,all]=splitAt(cut,i,t),place=splitAt(plan,0,i ? .75 : .25);
    expect(all).toBeCloseTo(place[1],6);
    expect(crossSection(cut,i,t).width).toBeCloseTo(crossSection(plan,0,i ? .75 : .25).width,6);
  }
});

test("lines and pictures of the road follow the lanes of each section",()=>{
  const plan=setLanes(straight(8),4,{section:1}),deck=deckOf(plan);
  const at=(from:number,to:number)=>[...new Set(lineStrips(deck,DEFAULT_LINES).flatMap(({position:p})=>Array.from({length:p.length/3},(_,i)=>i).filter(i=>p[3*i]>=from && p[3*i]<=to).map(i=>Math.round(p[3*i+2]))))].sort((a,b)=>a-b);
  expect(at(0,3)).toEqual([-4,0,4]);
  expect(at(110,190)).toEqual([-8,-4,0,4,8]);
  // One repeat of the picture without lines is two lanes, counted from the line between the directions.
  const tile=roadTile(kit,design("favelas"),undefined,mostLanes(plan))!;
  expect(tile).toMatchObject({texture:"worn_bare",span:[1,2],lines:yellow});
  expect(roadTile(kit,design("ocean"),undefined,{left:1,wide:3,plain:false})).toMatchObject({texture:"neon_3",span:[1,3]});
  const road=trackScene({...plan,fastDesign:design("favelas")},kit,2).meshes.find(m=>m.name==="Road")!.parts;
  const row=(x:number)=>road.flatMap(({position,uv})=>{
    const i=position.findIndex((v,k)=>!(k%(3*(STRIPS+1))) && Math.abs(v-x)<.2)/3;
    return i<0 ? [] : [[0,STRIPS/2,STRIPS].map(j=>+uv[2*(i+j)].toFixed(3))];
  })[0];
  expect(row(0)).toEqual([0,.5,1]);
  expect(row(150)).toEqual([-.5,.5,1.5]);
});

test("traffic gets the extra lanes of a section and merges at its ends",()=>{
  const {lanes,songDivider}=traffic(trackScene(setLanes(straight(8),4,{section:1}),kit,2))!;
  expect([songDivider,lanes.map(l=>l.name)]).toEqual([2,["Lane 1 (1)","Lane 2 (2)","Lane 3 (3)","Lane 4 (4)"]]);
  expect(lanes.map(l=>l.params)).toEqual([{songOpen:2,songMerge:2},undefined,undefined,{songOpen:3,songMerge:3}]);
  const [from,to]=[lanes[3].points[0][0],lanes[3].points.at(-1)![0]];
  expect(from).toBeWithin(50,100);
  expect(to).toBeWithin(200,250);
  for (const [x,,z] of lanes[2].points) expect(z).toBeCloseTo(2,2+Number(x<0));
  // On a lap a section across the timing line has one lane, not two that end there.
  const round=lap(),n=round.nodes.length,wider=setLanes(setLanes(round,4,{section:0}),4,{section:n-1}),plan=traffic(trackScene(wider,kit,2))!;
  expect(plan.lanes.map(l=>[l.name,l.loop])).toEqual([["Lane 1 (1)",false],["Lane 2 (2)",true],["Lane 3 (3)",true],["Lane 4 (4)",false]]);
  for (const {points} of plan.lanes) points.slice(1).forEach((p,k)=>expect(Math.hypot(p[0]-points[k][0],p[2]-points[k][2])).toBeWithin(.5,9.5));
});

test("down to one lane the middle line stays in the middle and ends, and the cars share that lane",()=>{
  const plan=setLanes(straight(8),1,{section:1});
  for (const t of [0,.3,.7,1]) { const [left,all]=splitAt(plan,0,t); expect(left).toBeCloseTo(all/2,6); }
  const middle=lineStrips(deckOf(plan),{...DEFAULT_LINES,edge:"none"}).flatMap(({position:p})=>Array.from({length:p.length/3},(_,i)=>[p[3*i],p[3*i+2]]));
  for (const [,z] of middle) expect(Math.abs(z)).toBeLessThan(.1);
  expect(middle.some(([x])=>x>60 && x<240)).toBe(false);
  expect(middle.some(([x])=>x<10) && middle.some(([x])=>x>285)).toBe(true);
  const {lanes}=traffic(trackScene(plan,kit,2))!,through=lanes.find(l=>l.points[0][0]<1 && l.points.at(-1)![0]>299)!;
  for (const [x,,z] of through.points) if (x>100 && x<200) expect(z).toBeCloseTo(0,3);
  expect(through.points[0][2]).toBeCloseTo(2,3);
});
