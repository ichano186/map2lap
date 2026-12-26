import {expect,test} from "bun:test";
import {add,blank,trace} from "../layout";
import {profile} from "../profile";
import {ribbon} from "../road";
import {roadFootprint} from "./footprint";
import {roadDetails} from "./roadDetails";
import type {RoadSegment} from "./roads";
import type {SceneMesh} from "./sceneModels";

const main:RoadSegment={a:{x:-40,y:0},b:{x:40,y:0},main:true,half:2,level:undefined,id:"through"};
const side:RoadSegment={a:{x:0,y:-15},b:{x:0,y:15},main:false,half:1,level:undefined,id:"crossing"};
const plan=add({...blank(),width:4},[main.a,main.b]),path=trace(plan);
const surface=ribbon(plan,path,profile(plan,path)), mask=roadFootprint([main,side]);

function strip(name:string,x0:number,x1:number,z0:number,z1:number,h=0):SceneMesh {
  const vertices=Float32Array.from([[x0,z0],[x0,z1],[x1,z0],[x1,z1]].flatMap(([x,z])=>
    [x,h+.01*x+.02*z,z,0,1,0,(x-x0)/(x1-x0),(z-z0)/(z1-z0),1,0,0]));
  const indices=Uint16Array.of(0,1,2,2,1,3);
  return {source:{name,vertices:4,indices:6,material:13,active:true,visible:true,renderable:true,shadows:false,
    transparent:false,matrix:null,layer:0,at:0,indexAt:0,radiusAt:0,lodIn:0,lodOut:500,sphere:[0,0,0,100]},vertices,indices,shown:true};
}

function area(meshes:SceneMesh[]) {
  let total=0;
  for (const {vertices:v,indices:t} of meshes) for (let k=0;k<t.length;k+=3) {
    const a=11*t[k],b=11*t[k+1],c=11*t[k+2];
    total+=((v[b+2]-v[a+2])*(v[c]-v[a])-(v[b]-v[a])*(v[c+2]-v[a+2]))/2;
  }
  return total;
}

test("the side street reaches both road edges, even when a single source face spans both",()=>{
  const crossing=strip("nocol_road_paint_-1_0",-.5,.5,-6,6), original=structuredClone(crossing);
  expect(mask.picture(0,0)).toBeUndefined(); // The crossing keeps its own ground picture.
  const output=roadDetails([crossing],mask,surface);
  expect(area(output)).toBeCloseTo(8,5);
  expect(crossing).toEqual(original);
  for (const {source,indices,vertices:v} of output) {
    expect(source.name).not.toContain("road_paint");
    expect(source.material).toBe(13);
    expect(source.vertices).toBe(v.length/11);
    expect(source.indices).toBe(indices.length);
    for (let k=0;k<v.length;k+=11) {
      const x=v[k], z=v[k+2];
      expect(Math.abs(z)).toBeGreaterThanOrEqual(2);
      expect(v[k+1]).toBeCloseTo(.01*x+.02*z,6);
      expect(v[k+6]).toBeCloseTo(x+.5,6);
      expect(v[k+7]).toBeCloseTo((z+6)/12,6);
      expect([...v.subarray(k+3,k+6)]).toEqual([0,1,0]);
      expect([...v.subarray(k+8,k+11)]).toEqual([1,0,0]);
    }
  }
});

test("only visible road decorations travel with the ground, including remainders of a stitch",()=>{
  const types=["road_paint","road_edge_dirt","road_asphalt","road_cobble","road_concrete",
    "road_dirt","road_rail","road_arrows","stitchcut","stitch_paint"];
  const side=types.map((s,i)=>strip("nocol_"+s+"_0_-1_"+i,0,1,8,9));
  const others=["1ROAD_ground_0_0","nocol_walk_0_0","nocol_road_sign_0_0","1ROAD_deck_0_0","nocol_stitch_skirt_1"];
  const hidden=strip("nocol_road_paint_0_0",0,1,7,9);
  hidden.shown=false;
  const gone=strip("nocol_road_paint_0_1",0,1,7,9);
  gone.indices.fill(0);
  const output=roadDetails([...side,hidden,gone,...others.map(name=>strip(name,0,1,7,9))],mask,surface);
  expect(output).toHaveLength(side.length);
  for (const [i,m] of output.entries()) {
    expect(m.vertices).toEqual(side[i].vertices);
    expect(m.indices).toEqual(side[i].indices);
  }
});

test("a main-road decal extending into the verge leaves no original shoulder behind",()=>{
  const stripe=strip("nocol_road_paint_-1_0",4,12,-.1,.1);
  const gravel=strip("nocol_road_edge_dirt_-1_0_verge_chip",4,12,1.92,3.52);
  for (let i=0;i<4;i++) {
    gravel.vertices[11*i+6]=1-i%2;
    gravel.vertices[11*i+7]=i>>1;
  }
  const other=strip("nocol_road_edge_dirt_-1_0",1,2.6,4,10);
  const output=roadDetails([stripe,gravel,other],mask,surface);
  expect(output).toHaveLength(1);
  expect(output[0].vertices).toEqual(other.vertices);
});

test("the mapped picture owns the old edge line even if the Studio road is narrower",()=>{
  const narrowMask=roadFootprint([{...main,half:2.5},side]);
  const stripe=strip("nocol_road_paint_2_1",5,15,2.1,2.25);
  const crossing=strip("nocol_road_asphalt_2_1",-.5,.5,1.9,2.2);
  const output=roadDetails([stripe,crossing],narrowMask,surface);
  expect(area(output)).toBeCloseTo(.2,5);
  expect(output).toHaveLength(1);
});

test("the rounded inside of a bend leaves no pieces of the old gravel band",()=>{
  // The mapped kerb follows a chord. On its rounded decal even the inner
  // (U=1) edge can lie past the twenty centimetres of the road picture.
  const bent=strip("nocol_road_edge_dirt_1_0",7,8,2.22,3.82);
  for (let i=0;i<4;i++) {
    bent.vertices[11*i+6]=1-i%2;
    bent.vertices[11*i+7]=i>>1;
    if (i>=2) bent.vertices[11*i+2]+=.17;
  }
  const branch=strip("nocol_road_edge_dirt_0_0",-2.5,-.9,2.8,5.1);
  const result=roadDetails([bent,branch],mask,surface);
  expect(result).toHaveLength(1);
  expect(result[0].vertices).toEqual(branch.vertices);
});

test("the side street owns its verge even when the next sample projects into the main road",()=>{
  const branch=strip("nocol_road_edge_dirt_0_0",0,1,0,1);
  for (let i=0;i<4;i++) {
    const outward=i%2,along=i>>1;
    branch.vertices[11*i]=.9-1.2*outward+.1*along;
    branch.vertices[11*i+2]=2.4+outward+.12*along;
    branch.vertices[11*i+6]=1-outward;
    branch.vertices[11*i+7]=along;
  }
  const result=roadDetails([branch],mask,surface);
  expect(result).toHaveLength(1);
  expect(result[0].vertices).toEqual(branch.vertices);
});

test("the rounded end of a side street cannot claim the adjoining main road's gravel",()=>{
  const approach={...side,a:{x:8,y:0},b:{x:8,y:-10},half:2.2};
  const band=strip("nocol_road_edge_dirt_0_0",7.5,8.5,1.95,3.55);
  for (let i=0;i<4;i++) {
    band.vertices[11*i+6]=1-i%2;
    band.vertices[11*i+7]=i>>1;
  }
  const cap=roadFootprint([approach,main]);
  expect(roadDetails([band],cap,surface)).toHaveLength(0);
});

test("the direction into the lane identifies a gravel strip where road edges cross",()=>{
  const fork={...side,a:{x:8,y:0},b:{x:16,y:4},half:1.75};
  const band=strip("nocol_road_edge_dirt_0_0",7.95,8.05,1.95,3.55);
  for (let i=0;i<4;i++) {
    band.vertices[11*i+6]=1-i%2;
    band.vertices[11*i+7]=i>>1;
  }
  expect(roadDetails([band],roadFootprint([fork,main]),surface)).toHaveLength(0);
});

test("a stitched shoulder still belongs to the road if only its material survived",()=>{
  const cut=strip("nocol_stitchcut_41",4,6,2.1,3.7);
  cut.source.material=0;
  for (let i=0;i<4;i++) {
    cut.vertices[11*i+6]=1-i%2;
    cut.vertices[11*i+7]=i>>1;
  }
  for (const name of ["edge_dirt","map2lap_verge_matte_deed"]) {
    expect(roadDetails([cut],mask,surface,[{name}])).toHaveLength(0);
  }
  expect(roadDetails([cut],mask,surface,[{name:"concrete"}])).toHaveLength(1);
});

test("the cut keeps the winding of the source and renormalises interpolated directions",()=>{
  const painted=strip("nocol_road_paint_0_1",-.5,.5,-6,6);
  painted.indices.reverse();
  for (const i of [1,3]) {
    painted.vertices.set([.6,.8,0],11*i+3);
    painted.vertices.set([.8,-.6,0],11*i+8);
  }
  const output=roadDetails([painted],mask,surface);
  expect(area(output)).toBeCloseTo(-8,5);
  for (const {vertices:v} of output) for (let k=0;k<v.length;k+=11) {
    expect(Math.hypot(v[k+3],v[k+4],v[k+5])).toBeCloseTo(1,6);
    expect(Math.hypot(v[k+8],v[k+9],v[k+10])).toBeCloseTo(1,6);
  }
});

test("a steep deck has no duplicate marking on the side where its rim is indexed backwards",()=>{
  const rows=[-4,-2,0,2,4].map(x=>({x,y:0,s:x+4,h:.25*x,rise:0,crossSlope:0,grade:.25,
    left:{x,y:-2},right:{x,y:2}}));
  const steep={...surface,parts:[{...surface.parts[0],bridge:true,rows}]};
  const markings=strip("nocol_road_paint_0_1",-1.9,-1.7,1.5,1.65);
  for (let k=0;k<markings.vertices.length;k+=11) markings.vertices[k+1]=.25*markings.vertices[k]+.01;
  expect(roadDetails([markings],roadFootprint([{...main,level:"bridge"}]),steep)).toHaveLength(0);
});

test("a side street above a tunnel or below a bridge stays whole, while their own markings go",()=>{
  for (const level of ["bridge","tunnel"] as const) {
    const guide={...surface,parts:surface.parts.map(part=>({...part,[level]:true}))};
    const crossing=strip("nocol_road_asphalt_0_1",-.5,.5,-6,6,level==="bridge" ? -8 : 8);
    const marks=strip("nocol_road_paint_0_1",-.5,.5,-1,1);
    const output=roadDetails([crossing,marks],roadFootprint([{...main,level},side]),guide);
    expect(output).toHaveLength(1);
    expect(output[0].vertices).toEqual(crossing.vertices);
    expect(output[0].indices).toEqual(crossing.indices);
  }
});

test("the mapped ground approach still owns its line at a bridge end with a different elevation",()=>{
  const approach={...main,a:{x:-40,y:0},b:{x:0,y:0}};
  const deck={...main,a:{x:0,y:0},level:"bridge" as const};
  const rows=[-40,0,40].map(x=>({x,y:0,s:x+40,h:0,rise:0,crossSlope:0,grade:0,
    left:{x,y:-2},right:{x,y:2}}));
  const guide={...surface,parts:[{...surface.parts[0],rows:rows.slice(0,2)},
    {...surface.parts[0],bridge:true,rows:rows.slice(1)}]};
  const stripe=strip("nocol_road_paint_2_1",-1,-.2,1.55,1.75,.65);
  expect(roadDetails([stripe],roadFootprint([approach,deck]),guide)).toHaveLength(0);
});

test("a dense tile split at the road fits in 16-bit meshes without wrapping indices",()=>{
  const src=strip("nocol_road_concrete_-1_-1",0,1,-6,6), copies=9000;
  const vertices=new Float32Array(src.vertices.length*copies);
  for (let j=0;j<copies;j++) vertices.set(src.vertices,j*src.vertices.length);
  const indices=Uint16Array.from({length:6*copies},(_,k)=>4*Math.floor(k/6)+src.indices[k%6]);
  const source={...src.source,vertices:vertices.length/11,indices:indices.length};
  const output=roadDetails([{...src,source,vertices,indices}],mask,surface);
  expect(output.length).toBeGreaterThan(1);
  expect(area(output)).toBeCloseTo(copies*8,2);
  for (const m of output) {
    expect(m.vertices.length/11).toBeLessThanOrEqual(65535);
    expect(m.indices.every(i=>i<m.vertices.length/11)).toBe(true);
  }
});
