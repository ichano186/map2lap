import {expect,test} from "bun:test";
import {worldIds,worlds,type SongDesign} from "../designCatalog";
import {DEFAULT_DESIGN, EDGE_LAYERS, type DesignLayer} from "./fastDesign";
import {add,blank,patch,trace,type Layout} from "./layout";
import {isEarth,worldDefaults} from "./landscape";
import {profile,setLevel} from "./profile";
import {ribbon} from "./road";
import {terrainSampler} from "./scenery";
import {roadside,terrainSites,shapeTerrain} from "./terrain";
import {pitEdge} from "./designCourse";
import type {Part} from "./model";

const line=add(blank(),[{x:0,y:0},{x:440,y:0},{x:800,y:0}]);
const loop=add({...blank(),closed:true},[[0,0],[280,0],[350,65],[300,140],[100,205],[-50,145]]
  .map(([x,y])=>({x,y})));
function build(world:SongDesign,plan:Layout=line,hidden:DesignLayer[]=[]) {
  const path=trace(plan),road=ribbon(plan,path,profile(plan,path));
  const generated={...worldDefaults(world),width:world==="space" ? 9 : 250},design={world,...DEFAULT_DESIGN,generated,hidden};
  const sites=terrainSites(road,generated.width,design);
  const mesh=shapeTerrain(sites,generated);
  const part=(name:string)=>mesh.verges.find(m=>m.name===name)!.parts[0];
  return {sites,mesh,part};
}

function upward({position:p,indices:t}:Part) {
  for (let i=0;i<t.length;i+=3) {
    const a=3*t[i],b=3*t[i+1],c=3*t[i+2];
    if ((p[b+2]-p[a+2])*(p[c]-p[a])-(p[b]-p[a])*(p[c+2]-p[a+2])< -1e-5) return false;
  }
  return true;
}

test("a bridge elsewhere retains the measured edge cuts of a bare road and its open end",()=>{
  const plan=patch(line,1,{structure:"bridge"}),path=trace(plan),road=ribbon(plan,path,profile(plan,path));
  const [a,b]=road.parts[0].rows,cap={x:a.x,z:a.y,h:a.h+.12};
  const cut={x:(a.left.x+b.left.x)/2,z:(a.left.y+b.left.y)/2,h:b.h-.87};
  a.rim={left:a.h,right:a.h,across:[cap]};
  b.rim={left:b.h,right:b.h,leftCuts:[cut]};
  const {nearest,verges}=roadside(road,120);
  expect(verges!.rows.some(r=>r.outer>0)).toBe(true);
  expect(nearest(cut.x,cut.z).h).toBeCloseTo(cut.h,10);
  expect(nearest(cap.x,cap.z).h).toBeCloseTo(cap.h,10);
});

test("the Space rim follows the banked pit shoulder and disappears independently of the deck",()=>{
  const plan=patch(patch(line,1,{bank:3}),2,{bank:3});
  const {sites,part}=build("space",plan);
  const {pit,guide}=sites.course!;
  const left=part("rim_left"),right=part("rim_right");
  expect(upward(left) && upward(right)).toBe(true);
  expect(right.material.emissive![2]).toBeGreaterThan(right.material.emissive![0]);
  expect(left.material.emissive![0]).toBeGreaterThan(left.material.emissive![1]);
  for (let i=0;i<guide.length;i++) {
    const p=pitEdge(pit!,guide[i]),k=6*i;
    expect(Math.hypot(right.position[k+3]-p.x,right.position[k+4]-p.h,right.position[k+5]-p.z)).toBeCloseTo(1.8,2);
    expect(Math.hypot(...[0,1,2].map(j=>right.position[k+3+j]-right.position[k+j]))).toBeCloseTo(.14,3);
  }
  const off=build("space",plan,[...EDGE_LAYERS]);
  expect(off.mesh.verges).toHaveLength(0);
  expect(off.mesh.hull).toBeDefined();
  expect(off.sites.points).toEqual(sites.points);
});

test("Rio drains start exactly at each banked shoulder, with a raised footway outside the pit mouths",()=>{
  const plan=patch(patch(line,1,{bank:2}),2,{bank:2});
  const {sites,mesh,part}=build("favelas",plan);
  const {pit,guide}=sites.course!;
  expect(pit).toBeDefined();
  const drain=part("drain_right"),walk=part("pavement_right"),shoulder=part("shoulder_right");
  expect(drain.material.texture).toBe("favelas_drain");
  expect(upward(drain) && upward(walk) && upward(shoulder)).toBe(true);
  for (let i=0;i<guide.length;i++) {
    const p=pitEdge(pit!,guide[i]),k=6*i;
    expect([...shoulder.position.subarray(k,k+3)]).toEqual([p.x,p.h,p.z].map(Math.fround));
    expect(drain.position.subarray(k,k+3)).toEqual(shoulder.position.subarray(k+3,k+6));
    expect(Math.hypot(drain.position[k+1]-p.h,drain.position[k+2]-p.z)).toBeCloseTo(1.8,3);
    expect(walk.position[k+1]-drain.position[k+4]).toBeCloseTo(.15,3);
  }
  const at=terrainSampler(mesh),edge=sites.points[2*guide.findIndex(r=>r.x===440)];
  expect(at(440,edge.z-1)).toBeCloseTo(edge.h+Math.tan(2*Math.PI/180),2);
  expect(at(440,edge.z-3)).toBeCloseTo(edge.h+.15+2.16*Math.sin(2*Math.PI/180),2);
  expect(at(440,0)).toBeNull();
});

test("Touge joins the shoulder to a ten centimetre gutter and a level maintenance shelf",()=>{
  const {mesh,part}=build("touge");
  for (const side of ["left","right"]) {
    const gutter=mesh.verges.find(m=>m.name==="drain_"+side);
    expect(gutter?.surface).toBe("road");
    const parts=gutter!.parts,shelf=part("service_"+side);
    expect(parts).toHaveLength(4);
    expect(parts.every(upward) && upward(shelf)).toBe(true);
    for (const [j,piece] of [...parts,shelf].entries()) {
      const before=(j ? parts[j-1] : part("shoulder_"+side)).position;
      for (let k=0;k<before.length;k+=6) {
        expect(piece.position.subarray(k,k+3)).toEqual(before.subarray(k+3,k+6));
      }
    }
    const start=parts[0].position,end=parts[3].position;
    expect(start[1]-start[4]).toBeCloseTo(.1,4);
    expect(Math.abs(start[2]-end[5])).toBeCloseTo(.5,4);
    expect(Math.abs(shelf.position[2]-shelf.position[5])).toBeCloseTo(1.2,4);
  }
});

test("race kerbs on the inside and exit are bevelled, separate from gravel, and vanish with the edges",()=>{
  const {mesh}=build("desert",loop);
  for (const side of ["left","right"]) {
    const kerb=mesh.verges.find(m=>m.surface==="kerb" && m.name.endsWith(side));
    expect(kerb).toBeDefined();
    const p=kerb!.parts[0].position;
    expect(p.some((y,i)=>i%3===1 && Math.abs(y-.04)<1e-5)).toBe(true);
    expect(mesh.verges.some(m=>m.surface==="gravel" && m.name.endsWith(side))).toBe(true);
  }
  expect(mesh.verges.filter(m=>m.surface).every(m=>m.parts.every(upward))).toBe(true);
  expect(build("desert",loop,[...EDGE_LAYERS]).mesh.verges).toHaveLength(0);
});

test("neighbouring switchbacks share their available space without covering the other lane",()=>{
  const turn=add(blank(),[[0,0],[280,0],[310,14],[280,28],[0,28]].map(([x,y])=>({x,y})));
  const {mesh,sites}=build("morocco",turn);
  const top=mesh.verges.filter(m=>m.surface).flatMap(m=>m.parts);
  expect(top.length).toBeGreaterThan(0);
  for (const part of top) {
    expect(upward(part)).toBe(true);
    const p=part.position;
    for (let i=0;i<p.length;i+=3) expect(sites.nearest(p[i],p[i+2]).d).toBeGreaterThan(-.001);
  }
});

test("the bank grades away from a retaining wall's foot under a crest",()=>{
  const hill=setLevel(line,1,.48,45);
  for (const world of worldIds.filter(isEarth)) {
    const {mesh,sites}=build(world,hill),ground=terrainSampler(mesh);
    expect(mesh.verges.find(v=>v.name==="retaining_left")?.parts[0].material.texture).toBe(world+"_masonry");
    const {outer,rows}=sites.verges!;
    let checked=0;
    for (let i=0;i<rows.length;i++) {
      const {x,z,h}=outer[i],{s,ux,uz}=rows[i];
      const foot=mesh.positions[3*(sites.outerStart+i)+1];
      if (s<280 || s>700 || h-foot<.5) continue;
      const a=x+2*ux,b=z+2*uz;
      expect(ground(a,b)).toBeLessThan(foot);
      // Only a constant-width sidewalk puts this sample two metres from
      // the same station. At a market taper the nearest point is upstream.
      if (sites.outside(a,b).d<1.99999) continue;
      expect(ground(a,b)).toBeCloseTo(foot-.05,2);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  }
});

for (const world of ["halong","amalfi"] as const) test(`the ${world} villages alternate paving, asphalt and patch repairs`,()=>{
  const {sites,mesh}=build(world,add(blank(),[{x:0,y:0},{x:2400,y:0}]));
  expect(new Set(sites.streets?.map(s=>s.finish))).toEqual(new Set([0,1,2]));
  expect(mesh.verges.find(v=>v.name==="runoff_left")?.surface).toBe("grass");
  expect(mesh.verges.find(v=>v.name==="shoulder_left")?.parts[0].material.texture).toBe(world+"_shoulder");
  expect(worlds[world].road.material).toBe(world);
  expect(build(world,loop).mesh.verges.some(v=>v.surface==="kerb")).toBe(false);
});

test("the ledge behind City's wall supports lamps without extending the race surface",()=>{
  const {mesh,sites}=build("city");
  const ledges=mesh.verges.filter(v=>v.name.startsWith("service_"));
  expect(ledges).toHaveLength(2);
  expect(ledges.every(v=>!v.surface && !v.collision)).toBe(true);
  const ground=terrainSampler(mesh),p=sites.points[0];
  expect(ground(350,p.z-1.8-.54)).toBeCloseTo(p.h);
  const open=build("city",line,["barriers"]);
  const floor=open.mesh.verges.filter(v=>v.name.startsWith("service_"));
  expect(floor).toHaveLength(2);
  expect(floor.every(v=>v.surface==="road")).toBe(true);
});

test("facing verges leave a strip of ground even at an exact fit on a hairpin",()=>{
  for (const gap of [12.49,12.5]) {
    const base=add({...blank(),width:5.5},[{x:0,y:0},{x:100,y:0},{x:100+gap/2,y:gap/2},{x:100,y:gap},{x:0,y:gap}]);
    const path=patch(patch(base,0,{curve:{kind:"line"}}),3,{curve:{kind:"line"}});
    const plan=setLevel(setLevel(setLevel(setLevel(path,0,0,5),1,0,5),3,0,0),4,0,0);
    const {mesh}=build("touge",plan);
    const floor=terrainSampler({positions:mesh.positions,triangles:mesh.triangles.subarray(0,mesh.bedStart)});
    for (const x of [25,50,75]) {
      expect(floor(x,0)).toBeNull();
      expect(floor(x,gap)).toBeNull();
      expect(floor(x,gap/2)).not.toBeNull();
    }
  }
});
