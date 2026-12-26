import {expect, test} from "bun:test";
import {indexAt} from "../../studio/curves";
import {add, blank, patch, trace} from "../../studio/layout";
import {profile, setLevel} from "../../studio/profile";
import {ribbon} from "../../studio/road";
import {courseGeometry, heightNetGeometry} from "./studioPreview";

import {previewRoad} from "../../studio/previewRoad";

test("the finished road carries its exact culling bounds into the first frame",()=>{
  const plan=setLevel(patch(add(blank(),[{x:-100,y:28},{x:160,y:-25},{x:225,y:45}]),1,{bank:10,width:16}),1,0,20);
  const road=trace(plan),surface=ribbon(plan,road,profile(plan,road));
  for (const mesh of [previewRoad(surface,0),previewRoad(surface)]) {
    const geo=courseGeometry(surface,1,undefined,mesh);
    const box=geo.boundingBox?.clone(),sphere=geo.boundingSphere?.clone();
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    expect(box).toEqual(geo.boundingBox!);
    expect(sphere).toEqual(geo.boundingSphere!);
    geo.dispose();
  }
});

for (const heights of [false,true]) test("the red warning only colours the short affected stretches of a selected 3D section, heights "+heights,()=>{
  const plan=add(blank(),[{x:0,y:0},{x:600,y:0}]), road=trace(plan);
  const surface=ribbon(plan,road,profile(plan,road));
  const part={...surface.parts[0],tooTight:true,warnings:[{from:95,to:105},{from:154,to:165}]};
  const mesh=courseGeometry({...surface,parts:[part]},0,heights ? {min:-1,max:1,colours:["#0000ff","#00ff00","#ff0000"]} : undefined);
  const colour=mesh.getAttribute("color");
  const red=(s:number)=>{
    const columns=colour.count/mesh.userData.stations.length;
    const j=(mesh.userData.stations as Float32Array).findIndex(v=>Math.abs(v-s)<.13)*columns;
    expect(j).toBeGreaterThanOrEqual(0);
    return colour.getX(j)>colour.getY(j);
  };
  expect([1,94,100,106,159,166,599].map(red)).toEqual([false,false,true,false,true,false,false]);
  mesh.dispose();
});

test("Studio pairs each left and right edge in the preview with the authored elevation and banking", () => {
  const plan = setLevel(patch(add(blank(), [{x:0,y:0},{x:120,y:0},{x:210,y:0}]),1,{bank:10,width:16}),1,0,20);
  const road = trace(plan);
  const surface = ribbon(plan,road,profile(plan,road));
  const mesh = courseGeometry(surface,1);
  const pos = mesh.getAttribute("position");
  const i = pos.array.findIndex((v,j)=>j%51===0 && v===120)/3;
  expect(i).toBeGreaterThan(0);
  expect(pos.getX(i)).toBeCloseTo(120);
  expect(pos.getY(i)).toBeCloseTo(20+8*Math.tan(Math.PI/18));
  expect(pos.getY(i+8)).toBeCloseTo(20);
  expect(pos.getY(i+16)).toBeCloseTo(20-8*Math.tan(Math.PI/18));
  expect(pos.getZ(i)).toBeCloseTo(-8);
  expect(pos.getZ(i+16)).toBeCloseTo(8);
  expect(pos.getX(i+17)).toBeCloseTo(120);
  expect(pos.getY(i+17)).toEqual(pos.getY(i));
  expect(mesh.index?.count).toBe(6*16*(pos.count/17-surface.parts.length));
  expect(mesh.getAttribute("normal").getY(0)).toBeGreaterThan(0);
  mesh.dispose();
});

test("the asphalt alone has 16 strips and quarter-metre rows even on a steady steep grade",()=>{
  const plan=setLevel(add(blank(),[{x:0,y:0},{x:120,y:0}]),1,0,24);
  const road=trace(plan), surface=ribbon(plan,road,profile(plan,road));
  const mesh=courseGeometry(surface,-1), p=mesh.getAttribute("position");
  expect(p.count%17).toBe(0);
  expect(surface.parts[0].rows).toHaveLength(41);
  for (let j=0;j<=16;j++) expect(p.getZ(j)).toBeCloseTo(-5+j*.625);
  for (let i=17;i<p.count;i+=17) {
    const step=Math.hypot(p.getX(i)-p.getX(i-17),p.getY(i)-p.getY(i-17));
    expect(step).toBeLessThanOrEqual(.25001);
    expect(step).toBeGreaterThan(.21);
  }
  mesh.dispose();
});

test("the inner rows follow the joint between two straight sections without turning triangles over",()=>{
  const plan=add(blank(),[{x:0,y:0},{x:90,y:0},{x:180,y:36}]);
  plan.nodes[0].curve=plan.nodes[1].curve={kind:"line"};
  const road=trace(plan), surface=ribbon(plan,road,profile(plan,road));
  const mesh=courseGeometry(surface,-1), p=mesh.getAttribute("position"), faces=mesh.index!.array;
  let minimum=Infinity;
  for (let i=0;i<faces.length;i+=3) {
    const a=faces[i], b=faces[i+1], c=faces[i+2];
    minimum=Math.min(minimum,(p.getZ(b)-p.getZ(a))*(p.getX(c)-p.getX(a))-
      (p.getX(b)-p.getX(a))*(p.getZ(c)-p.getZ(a)));
  }
  expect(minimum).toBeGreaterThan(0);
  mesh.dispose();
});

test("the lighting matches across section boundaries and the lap joint, including a banked crest",()=>{
  const plan=setLevel(patch(add({...blank(),closed:true},[
    {x:0,y:0},{x:120,y:-50},{x:180,y:80},{x:70,y:140}]),1,{bank:15}),1,0,24);
  const road=trace(plan), surface=ribbon(plan,road,profile(plan,road));
  const mesh=courseGeometry(surface,-1), normal=mesh.getAttribute("normal");
  for (const end of mesh.userData.ends) {
    for (let j=0;j<=16;j++) {
      const a=(end-1)*17+j, b=end*17%normal.count+j;
      expect(normal.getX(a)).toEqual(normal.getX(b));
      expect(normal.getY(a)).toEqual(normal.getY(b));
      expect(normal.getZ(a)).toEqual(normal.getZ(b));
      expect(Math.hypot(normal.getX(a),normal.getY(a),normal.getZ(a))).toBeCloseTo(1,5);
      expect(normal.getY(a)).toBeGreaterThan(0);
    }
  }
  mesh.dispose();
});

test("fine rows sample the actual elevation curve and keep a changing bank against the original shoulders",()=>{
  const points=add(blank(),[{x:0,y:0},{x:60,y:0},{x:120,y:0}]);
  const plans=[setLevel(points,1,0,5), patch(points,1,{bank:12})];
  for (const [k,plan] of plans.entries()) {
    const road=trace(plan), elevation=profile(plan,road), guide=ribbon(plan,road,elevation);
    const mesh=courseGeometry(guide,-1), p=mesh.getAttribute("position");
    const steps:number[]=[];
    for (let j=17;j<p.count;j+=17) {
      const x=p.getX(j+8);
      if (x<30 || x>48) continue;
      steps.push(x-p.getX(j-9));
      expect(p.getY(j+8)).toBeCloseTo(elevation.at(x).height,5);
      const {rows}=guide.parts[0], i=indexAt(rows,x), a=rows[i], b=rows[i+1];
      const t=(x-a.s)/(b.s-a.s);
      expect(p.getY(j)).toBeCloseTo((1-t)*(a.h+a.rise)+t*(b.h+b.rise),5);
      if (k===1) expect(p.getY(j+4)).toBeCloseTo(2.5*Math.tan(Math.PI/15*(x/60)**2*(3-2*x/60)),5);
    }
    expect(steps.length).toBeGreaterThan(170);
    expect(Math.max(...steps)).toBeLessThanOrEqual(.10001);
    mesh.dispose();
  }
});

test("the height curtain meets every centreline row, including narrow dips and banked turns, down to one floor",()=>{
  const plan = setLevel(setLevel(patch(add(blank(),[{x:0,y:0},{x:120,y:0},{x:180,y:50}]),1,{bank:10}),0,.36,-9),1,0,20);
  const road = trace(plan);
  const surface = ribbon(plan,road,profile(plan,road));
  const {geometry,floor} = heightNetGeometry(surface);
  const positions = geometry.getAttribute("position"), metres = geometry.getAttribute("uv");
  const rows = surface.parts.flatMap(p=>p.rows);
  expect(floor).toBeLessThanOrEqual(-9);
  expect(positions.count).toBe(2*rows.length);
  for (const [j,row] of rows.entries()) {
    expect(positions.getX(j*2)).toBeCloseTo(row.x);
    expect(positions.getZ(j*2+1)).toBeCloseTo(row.y);
    expect(positions.getY(j*2)).toBeCloseTo(row.h);
    expect(positions.getY(j*2+1)).toEqual(floor);
    expect(metres.getX(j*2)).toBeCloseTo(row.s);
    expect(metres.getY(j*2)).toBeCloseTo(row.h-floor);
    expect(metres.getY(j*2+1)).toEqual(0);
  }
  geometry.dispose();
});

test("3D elevation colours follow centre height across a banked and selected section, independent of geometry",()=>{
  const plan = setLevel(patch(add(blank(),[{x:0,y:0},{x:120,y:0}]),1,{bank:25}),1,0,30);
  const road = trace(plan);
  const surface = ribbon(plan,road,profile(plan,road));
  const mesh = courseGeometry(surface,0,{min:0,max:30,colours:["#0000ff","#00ff00","#ff0000"]});
  const plain = courseGeometry(surface,0);
  const col = mesh.getAttribute("color"), end = col.count-1;
  expect(col.getZ(0)).toEqual(1);
  expect(col.getX(0)).toEqual(0);
  expect(col.getX(end)).toEqual(1);
  expect(col.getX(end-1)).toEqual(1);
  expect(col.getZ(end)).toEqual(0);
  expect(col.getY((col.count-1)/2)).toBeCloseTo(1);
  expect(mesh.getAttribute("position").array).toEqual(plain.getAttribute("position").array);
  expect(plain.getAttribute("color").getX(0)).toBeCloseTo(plain.getAttribute("color").getX(end));
  mesh.dispose();
  plain.dispose();
});
