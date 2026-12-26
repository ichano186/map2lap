import {expect, test} from "bun:test";
import {type Band, bandLine, trimApproach, wholeApproach} from "../band";
import {cut,merge} from "../cut";
import {liftSection} from "../decks";
import {resetHeights} from "../grades";
import {add,blank,type Layout,movePoint,patch,patchPoint,patchSection,reverse,setRoadWidth,trace} from "../layout";
import {roadMesh} from "../pavement";
import {profile,setLevel} from "../profile";
import {decode,edit,encode,history} from "../project";
import {terrainSites,shapeTerrain} from "../terrain";
import {terrainSampler} from "../scenery";
import {DEFAULT_TERRAIN} from "../landscape";
import {ribbon} from "../road";
import {packRoad,readRoad} from "./road";

const shape=()=>({
  vertices:Float64Array.of(0,0,0, 0,1,-2.523491987654, 2,0,0, 2,1,-1.75),
  indices:Uint32Array.of(0,1,2, 2,1,3),grip:Uint8Array.of(1,2)
});
function drawing() {
  const rows=[0,5,10].map(x=>[x,0,120+x,null,8,0] as const);
  return patch(add(blank(),[{x:0,y:0},{x:10,y:0}]),0,{curve:{kind:"band",rows,surface:[packRoad(0,2,shape())]}});
}
const band=(plan:Layout,i=0)=>plan.nodes[i].curve as Band;
const piece=(plan:Layout,i=0)=>band(plan,i).surface![0];

function built(plan:Layout) {
  const path=trace(plan),guide=ribbon(plan,path,profile(plan,path));
  const {facets}=roadMesh(guide);
  const height=(x:number,z:number)=>{
    const p=facets!.position;
    for (let k=0;k<p.length;k+=3) if (Math.abs(p[k]-x)<1e-5 && Math.abs(p[k+2]-z)<1e-5) return p[k+1];
    throw new Error("Missing measured vertex");
  };
  return {height,guide,facets:facets!};
}

test("the unchanged edge survives another draw, not a change of position, bank or elevation",()=>{
  const plan=drawing();
  const edge=(p:Layout)=>built(p).guide.parts[0].rows[1].rim!;
  const original=edge(plan);
  expect(edge({...plan,levels:[]})).toBe(original);
  expect(edge(patchPoint(plan,0,{bank:8})).left).toBeGreaterThan(original.left);
  const lifted=built(setLevel(plan,0,.5,150)).guide.parts[0].rows;
  expect(lifted.find(r=>r.s===5)!.rim!.left).toBe(150);
  expect(edge(movePoint(plan,1,{x:10,y:2}))).not.toBe(original);
  const road=trace(plan),level=profile(plan,road);
  const withMarker=ribbon(plan,road,level,[3]).parts[0].rows;
  expect(withMarker[1].s).toBe(3);
  expect(withMarker[1].rim!.left).toBeCloseTo(123,9);
  expect(original.left).toBe(125);
});

test("the road and the neighbouring ground share the measured edge even on a steep one-sided drop",()=>{
  const {height,guide,facets}=built(drawing());
  expect(facets.indices).toEqual(shape().indices);
  expect(facets.grip).toEqual(shape().grip);
  expect(height(0,4)).toBeCloseTo(120-2.523491987654,4);
  expect(height(10,-4)).toBe(130);
  const rows=guide.parts[0].rows;
  expect(rows[0].rim!.right).toBeCloseTo(120-2.523491987654,10);
  expect(rows[1].rim!.right).toBeCloseTo(125-(2.523491987654+1.75)/2,10);
});

test("terrain meets the actual edge chord at uneven guide intervals, including between elevation marks",()=>{
  const plan=drawing(),rows=[band(plan).rows[0],[2,0,121,null,8,0] as const,band(plan).rows[2]];
  const drawn=patch(plan,0,{curve:{...band(plan),rows}});
  const edge=built(drawn).guide.parts[0].rows[1].rim!;
  expect(edge.left).toBeCloseTo(122,9);
  expect(edge.right).toBeCloseTo(122-(.8*2.523491987654+.2*1.75),9);
  const lifted=built(setLevel(drawn,0,.6,150)).guide.parts[0].rows;
  expect(lifted.find(r=>r.s===6)!.rim!.left).toBeCloseTo(150,9);
  expect(lifted[1].rim!.left).toBeCloseTo(130,9);
});

test("the incoming and outgoing sides of an upright step follow the faces, regardless of vertex order",()=>{
  for (const q of [.4,1]) {
    const data={
      vertices:Float64Array.of(0,0,0, 0,1,0, q,0,2, q,0,-.5, q,1,0, 2,0,1, 2,1,0),
      indices:Uint32Array.of(0,1,3, 3,1,4, 3,4,2, 2,4,5, 5,4,6),grip:new Uint8Array(5)
    };
    const plan=drawing(),drawn=patch(plan,0,{curve:{...band(plan),surface:[packRoad(0,2,data)]}});
    const {rows}=built(drawn).guide.parts[0],rim=rows[1].rim!;
    expect(rim.leftCuts![0].h).toBeCloseTo(120+5*q-.5,8);
    if (q<1) {
      expect(rim.leftCuts![1].h).toBeCloseTo(124,8);
      expect(rim.left).toBeCloseTo(126.625,8);
    } else expect(rim.left).toBeCloseTo(127,8);
  }
});

for (const seam of [false,true]) test("the ends of a slight overhang follow the faces"+(seam ? " across a texture seam" : ""),()=>{
  const data={
    vertices:Float64Array.of(0,0,0, 0,1,0, .4,0,2, .40001,0,-.5, .4,1,0, 2,0,1, 2,1,0),
    indices:Uint32Array.of(0,1,3, 3,1,4, 3,4,2, 2,4,5, 5,4,6),grip:new Uint8Array(5)
  };
  if (seam) {
    // Each face of the nearly upright wall has its own UV copy of both corners.
    data.vertices=Float64Array.of(...data.vertices,.4,0,2+1e-10,.40001,0,-.5+1e-10);
    data.indices.set([8,4,7],6);
  }
  const plan=drawing(),drawn=patch(plan,0,{curve:{...band(plan),surface:[packRoad(0,2,data)]}});
  const rim=built(drawn).guide.parts[0].rows[1].rim!;
  expect(rim.leftCuts![0].h).toBeCloseTo(121.50005,8);
  expect(rim.leftCuts![1].h).toBeCloseTo(124,8);
  expect(rim.left).toBeCloseTo(126.625,8);
});

test("point banking and Section width and banking tilt the measured profile around its centre",()=>{
  const plan=drawing(),tilt=6,slope=Math.tan(tilt*Math.PI/180);
  const point=built(patchPoint(plan,0,{bank:tilt}));
  expect(point.height(0,-4)).toBeCloseTo(120+4*slope,4);
  expect(point.height(0,4)).toBeCloseTo(120-4*slope-2.523491987654,4);
  expect(point.height(10,4)).toBeCloseTo(130-1.75,4);
  const whole=patchSection(plan,0,{bank:tilt,width:12});
  const state=edit(history(plan),{commit:whole});
  const {height}=built(decode(encode(state.saved)));
  expect(height(0,6)).toBeCloseTo(120-6*slope-2.523491987654,4);
  expect(height(10,6)).toBeCloseTo(130-6*slope-1.75,4);
  expect(built(edit(state,"undo").saved).height(10,4)).toBeCloseTo(130-1.75,4);
});

test("an elevation mark lifts the original profile even in the middle of one long triangle",()=>{
  const plan=drawing(),raised=setLevel(plan,0,.25,150);
  const {height,guide}=built(decode(encode(raised)));
  const dh=2.523491987654*.75+1.75*.25;
  expect(height(2.5,4)).toBeCloseTo(150-dh,4);
  expect(height(2.5,-4)).toBeCloseTo(150,4);
  expect(guide.parts[0].rows.find(r=>r.s===2.5)!.rim!.right).toBeCloseTo(150-dh,10);
  expect(piece(raised)).toBe(piece(plan));
});

test("the blueprint preserves individual driving facets and their grip in the band's own coordinates",()=>{
  const plan=decode(encode(drawing())),road=trace(plan).sections[0];
  expect(readRoad(piece(plan))).toEqual(shape());
  expect("line" in road && road.line.surface).toBe(band(plan).surface!);
});

test("reject a damaged packet, overlapping road pieces, invalid contact or a vertex outside its band",()=>{
  const plan=drawing(),part=piece(plan);
  for (const surface of [[{...part,data:part.data.slice(0,-5)}],[part,part],[{...part,to:3}],[{...part,to:1}],null]) {
    const changed={...band(plan),surface} as Band;
    expect(()=>decode(JSON.stringify(patch(plan,0,{curve:changed})))).toThrow();
  }
  for (const vertices of [Float64Array.of(-.01,0,0),Float64Array.of(1,2,0),Float64Array.of(1,1,NaN)]) {
    const m=shape(); m.vertices.set(vertices);
    expect(()=>packRoad(0,2,m)).toThrow();
  }
  expect(()=>packRoad(0,2,{...shape(),grip:Uint8Array.of(1,3)})).toThrow();
  expect(()=>packRoad(0,2,{...shape(),indices:Uint32Array.of(0,8,2, 2,1,3)})).toThrow();
});

test("moving and widening share the measurement, reversing turns both axes, undo restores the same drawing",()=>{
  const plan=drawing(),moved=movePoint(setRoadWidth(plan,12),1,{x:10,y:2});
  expect(piece(moved)).toBe(piece(plan));
  const reversed=reverse(moved),data=readRoad(piece(reversed));
  expect(data.vertices.slice(3,6)).toEqual(Float64Array.of(2,0,-2.523491987654));
  expect(readRoad(piece(reverse(reversed)))).toEqual(shape());
  const changes=edit(history(plan),{commit:reversed});
  expect(edit(changes,"undo").saved).toBe(plan);
  expect(readRoad(piece(edit(edit(changes,"undo"),"redo").saved))).toEqual(data);
  const flat=readRoad(piece(resetHeights(plan)));
  expect(flat.vertices.filter((_,k)=>k%3===2).every(h=>h===0)).toBe(true);
  expect(flat.grip).toEqual(shape().grip);
});

test("a cut through a facet keeps the same transverse seam in both pieces, including a cut between rows",()=>{
  for (const t of [.25,.5,.75]) {
    const plan=drawing(),pieces=decode(encode(cut(plan,0,t)!));
    const seam=(i:number,q:number)=>{
      const {vertices:v}=readRoad(piece(pieces,i)), row:number[][]=[];
      for (let k=0;k<v.length;k+=3) if (v[k]===q) row.push([v[k+1],v[k+2]]);
      return row.sort((a,b)=>a[0]-b[0]);
    };
    const a=seam(0,band(pieces).rows.length-1),b=seam(1,0);
    expect(a).toEqual(b);
    expect(a.length).toBe(3);
    expect(a[2][1]).toBeCloseTo(-2.523491987654*(1-t)-1.75*t,10);
    const whole=merge(pieces,{point:1})!.plan;
    const again=band(decode(encode(whole)));
    expect(again.surface!.map(p=>[p.from,p.to])).toEqual([[0,Math.ceil(t*2)],[Math.ceil(t*2),again.rows.length-1]]);
    expect(readRoad(piece(plan))).toEqual(shape());
  }
});

test("resizing a corner can uncover the original transverse surface after saving and reopening",()=>{
  const plan=drawing(),live=bandLine(band(plan),plan.nodes[0],plan.nodes[1]);
  const cut=trimApproach(band(plan),live,true,2,{x:8,y:0});
  const kept=band(decode(encode(patch(patch(plan,0,{curve:cut}),1,{x:8}))));
  const restored=wholeApproach(kept,bandLine(kept,plan.nodes[0],{x:8,y:0}),true);
  expect(restored.rows).toEqual(live.rows);
  expect(readRoad(restored.surface![0])).toEqual(shape());
});

test("raising a section keeps its measured transverse shape, banking, width and grip after reopening",()=>{
  const plan=patchSection(drawing(),0,{bank:6,width:12});
  const raised=liftSection(plan,[],0,4.3)!.plan;
  expect(piece(raised)).toBe(piece(plan));
  const state=edit(history(plan),{commit:raised});
  const before=built(plan),after=built(decode(encode(state.saved)));
  for (const x of [0,10]) for (const z of [-6,6])
    expect(after.height(x,z)-before.height(x,z)).toBeCloseTo(4.3,4);
  expect(after.facets.grip).toEqual(before.facets.grip);
  expect(after.facets.indices).toEqual(before.facets.indices);
  expect(edit(state,"undo").saved).toBe(plan);
});

test("a new route end defaults to zero without carrying the grade through the measured ground",()=>{
  for (const crest of [120,125,133]) {
    const plan=drawing(),rows=[band(plan).rows[0],[5,0,crest,null,8,.03] as const,band(plan).rows[2]];
    const original=patch(plan,0,{curve:{...band(plan),rows}});
    const extended=add(original,[{x:60,y:0},{x:160,y:0}]);
    const loaded=decode(encode(extended));
    const a=profile(loaded,trace(loaded)),back=reverse(loaded),b=profile(back,trace(back));
    expect(a.at(160).height).toBe(0);
    expect(b.at(0).height).toBe(0);
    expect(a.at(10).height).toBe(130);
    expect(a.at(60).height).toBeGreaterThan(0);
    expect(a.at(60).height).toBeLessThan(130);
    expect(b.at(100).height).toBeCloseTo(a.at(60).height,9);
    expect(piece(extended)).toBe(piece(original));
    const before=built(original).facets,after=built(loaded).facets;
    for (const key of ["position","indices","grip"] as const) expect(after[key].slice(0,before[key].length)).toEqual(before[key]);
  }
});

test("the coarse preview bed stays below a measured dip between the two road edges",()=>{
  const data={vertices:Float64Array.of(0,0,0, 0,1,0, 2,0,0, 2,1,0, 1,.5,-2),
    indices:Uint32Array.of(0,1,4, 1,3,4, 3,2,4, 2,0,4),grip:new Uint8Array(4)};
  const plan=drawing();
  const drawn=patch(plan,0,{curve:{...band(plan),surface:[packRoad(0,2,data)]}});
  const {guide,height}=built(drawn),land=shapeTerrain(terrainSites(guide,40),DEFAULT_TERRAIN);
  const bed=terrainSampler({positions:land.positions,triangles:land.triangles.subarray(land.bedStart)});
  expect(height(5,0)).toBe(123);
  expect(bed(5,0)!).toBeLessThan(123);
});
