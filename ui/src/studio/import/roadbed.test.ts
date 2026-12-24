import {expect,test} from "bun:test";
import {reverse,trace,type Layout} from "../layout";
import {profile} from "../profile";
import {ribbon} from "../road";
import {frameOf,origins} from "./deform";
import {layingRoad,pave} from "./roadbed";
import {worksOf} from "./works";
import {roadShells} from "./shells";
import type {Edges} from "../edges";
import type {Structure} from "../layout";
import {inside,plates,type Cover,type Part} from "./cutting";
import {finish} from "./slices";

const layRoad=(...args:Parameters<typeof layingRoad>)=>finish(layingRoad(...args));

/** A straight road along x at z=-60 from x=20 to 220, 8 m wide, at this height and slope. */
const road=(h:number,slope=0)=>{
  const plan:Layout={version:1,name:"t",closed:false,width:8,nextId:3,levels:[],nodes:[
    {id:1,x:20,y:-60,curve:{kind:"band",rows:Array.from({length:101},(_,i)=>[20+i*2,-60,h,i*2,8,slope] as const)}},{id:2,x:220,y:-60,curve:{kind:"auto"}}]};
  const line=trace(plan);
  return ribbon(plan,line,profile(plan,line));
};
/** Land at 50 m that rises one metre per metre from 5 m to the right of the road's middle on. */
const land=():Part=>{
  const vertices:number[]=[], indices:number[]=[], nx=80, nz=27, at=(z:number)=>z>-55 ? 50+Math.min(6,z+55) : 50;
  for (let i=0;i<=nx;i++) for (let j=0;j<=nz;j++) { const x=i*3, z=-101+j*3; vertices.push(x,at(z),z,0,1,0,x,z,1,0,0); }
  for (let i=0;i<nx;i++) for (let j=0;j<nz;j++) { const a=i*(nz+1)+j, b=a+nz+1; indices.push(a,a+1,b,b,a+1,b+1); }
  return {name:"1GRASS_ground_0_0",material:0,vertices:new Float32Array(vertices),indices:new Uint16Array(indices)};
};
/** All of it has to be built. */
const works=(surface:ReturnType<typeof road>)=>worksOf(surface,()=>null,[]);
type Bed=ReturnType<typeof layRoad>;
/** Heights of the land over a place, after the road was laid. */
function heights(part:Part,bed:Bed,x:number,z:number) {
  const out:number[]=[];
  for (const [i,p] of [[0,part] as const,...bed.pieces.map(p=>[-1,p] as const)]) for (let k=0;k<p.indices.length;k+=3) {
    if (!i && bed.hidden.get(0)?.has(k/3)) continue;
    const [a,b,c]=[0,1,2].map(j=>{ const v=p.indices[k+j]*11, x=p.vertices[v], z=p.vertices[v+2]; return [x,i ? p.vertices[v+1] : p.vertices[v+1]+bed.rise(x,z,p.vertices[v+1]),z]; });
    const area=(b[0]-a[0])*(c[2]-a[2])-(c[0]-a[0])*(b[2]-a[2]);
    const s=((x-a[0])*(c[2]-a[2])-(c[0]-a[0])*(z-a[2]))/area, t=((b[0]-a[0])*(z-a[2])-(x-a[0])*(b[2]-a[2]))/area;
    if (s>=0 && t>=0 && s+t<=1) out.push(a[1]+s*(b[1]-a[1])+t*(c[1]-a[1]));
  }
  return out;
}

test("the land ends exactly at the road and stays as it was where the road lies as before",()=>{
  const part=land(), bed=layRoad([part],works(road(50)));
  for (const x of [31.7,100.3,205.1]) {
    for (const z of [-63.9,-60.2,-56.1]) expect(heights(part,bed,x,z)).toEqual([]);
    for (const z of [-90.2,-70.3,-64.1]) { const [h,...more]=heights(part,bed,x,z); expect(more).toEqual([]); expect(h).toBeCloseTo(50,1); }
    expect(heights(part,bed,x,-50.2)[0]).toBeCloseTo(54.8,0);
  }
  // Before its start and behind its end there is no road to make room for.
  expect(heights(part,bed,10.3,-60.2)[0]).toBeCloseTo(50,3);
});

test("the land meets a raised and leaning road at both edges and runs out beside it",()=>{
  const part=land(), bed=layRoad([part],works(road(54,.05)));
  // The left edge, at the smaller z, is the higher one: four metres out, twenty centimetres up.
  expect(heights(part,bed,100.3,-64.02)[0]).toBeCloseTo(54.2,1);
  expect(heights(part,bed,100.3,-55.98)[0]).toBeCloseTo(53.8,1);
  const slope=[-65,-68,-72,-78,-90].map(z=>heights(part,bed,100.3,z+.1)[0]);
  slope.slice(1).forEach((h,i)=>expect(h).toBeLessThan(slope[i]+1e-6));
  expect(slope.at(-1)).toBeCloseTo(50,1);
  expect(heights(part,bed,100.3,-60.2)).toEqual([]);
});

test("a stretch on a structure keeps the ground below it",()=>{
  const part=land(), bed=layRoad([part],(({bare,...rest})=>({...rest,bare:bare.map((v,i)=>v || i>30 && i<50)}))(works(road(54))));
  expect(heights(part,bed,100.3,-60.2)[0]).toBeCloseTo(50,3);
  expect(heights(part,bed,60.3,-60.2)).toEqual([]);
});

test("land that stands up right beside the road rises as far as the road does, not to it",()=>{
  // The bank begins within the road's edge here: at the edge itself the land already lies a metre above the asphalt.
  const part=land();
  for (let i=0;i<part.vertices.length;i+=11) if (part.vertices[i+2]>-57) part.vertices[i+1]=51;
  const bed=layRoad([part],works(road(52)),()=>({off:0,h:50,slope:0}));
  for (const x of [40.3,100.3,180.7]) expect(bed.rise(x,-55.9,50)).toBeCloseTo(2,1);
});

test("asphalt takes the picture of the old road, and new road goes back over it from where it joins",()=>{
  const old=[20,120], look=pave(road(50),7,0,()=>false,s=>({material:s<100 ? 3 : 4,at:share=>({x:old[0]+s,y:old[1]+share})}));
  expect(look.map(m=>m.material)).toEqual([3,4]);
  for (const {vertices:v} of look) for (let i=0;i<v.length;i+=11) {
    expect(v[i+6]).toBeCloseTo(v[i]*.96875/256,4);
    expect(v[i+7]).toBeCloseTo((120+(v[i+2]+64)/8)*.96875/256,4);
  }
  expect(pave(road(50),7,0).map(m=>m.material)).toEqual([7]);
  // A band over 200 m of old road, with 300 m of new road behind it.
  const plan:Layout={version:1,name:"t",closed:false,width:8,nextId:4,levels:[],nodes:[
    {id:1,x:0,y:0,curve:{kind:"band",rows:Array.from({length:101},(_,i)=>[i*2,0,10,i*2] as const)}},{id:2,x:200,y:0,curve:{kind:"line"}},{id:3,x:500,y:0,curve:{kind:"auto"}}]};
  const course=(p:Layout)=>{ const line=trace(p); return {plan:p,road:line,elevation:profile(p,line)}; };
  const opened=course({...plan,nodes:[plan.nodes[0],{...plan.nodes[1],curve:{kind:"auto"}}]}), from=origins(frameOf(opened),course(plan));
  expect(from(50)).toEqual({s:50,own:true,turn:1});
  expect(from(210)!.own).toBe(false);
  expect(from(210)!.s).toBeCloseTo(190,6);
  expect(from(450)!.s).toBeCloseTo(50,6);
  // The same road driven the other way: 300 m of new road first, going back over the old one from its end.
  const back=origins(frameOf(opened),course(reverse(plan)));
  expect(back(350)).toMatchObject({own:true,turn:-1});
  expect(back(350)!.s).toBeCloseTo(150,6);
  expect(back(290)).toMatchObject({own:false,turn:-1});
  expect(back(290)!.s).toBeCloseTo(190,6);
  // Closing a route to a lap builds new road between its ends. It does not lead back over the old one.
  const ring:Layout={...opened.plan as Layout,closed:true,nodes:[...plan.nodes.slice(0,1),{...plan.nodes[1],curve:{kind:"auto"}},{id:3,x:100,y:150,curve:{kind:"auto"}}]};
  expect(origins(frameOf(opened),course(ring))(300)!.own).toBe(false);
  expect(origins(frameOf(opened),course(ring))(100)).toMatchObject({own:true,turn:1});
});

test("no mesh of new asphalt has more triangles than AC carries a car on",()=>{
  const plan:Layout={version:1,name:"t",closed:false,width:8,nextId:3,levels:[],nodes:[{id:1,x:0,y:0,curve:{kind:"line"}},{id:2,x:1500,y:0,curve:{kind:"auto"}}]}, line=trace(plan);
  const meshes=pave(ribbon(plan,line,profile(plan,line)),0,0);
  expect(meshes.length).toBeGreaterThan(1);
  for (const {vertices,indices} of meshes) { expect(indices.length/3).toBeLessThanOrEqual(65535); expect(vertices.length/11).toBeLessThanOrEqual(65535); }
});

/** The road in three pieces of 60, 80 and 60 m, the middle one with these edges or on this structure. */
function pieces(h:number,middle:{edges?:Edges; structure?:Structure}) {
  const band=(from:number,to:number)=>({kind:"band" as const,rows:Array.from({length:(to-from)/2+1},(_,i)=>[from+i*2,-60,h,from+i*2-20] as const)});
  const plan:Layout={version:1,name:"t",closed:false,width:8,nextId:5,levels:[],nodes:[{id:1,x:20,y:-60,curve:band(20,80)},{id:2,x:80,y:-60,curve:band(80,160),...middle},
    {id:3,x:160,y:-60,curve:band(160,220)},{id:4,x:220,y:-60,curve:{kind:"auto"}}]};
  const line=trace(plan);
  return ribbon(plan,line,profile(plan,line));
}
/** Heights of a shell's faces over a place. */
const over=(shells:ReturnType<typeof roadShells>,name:RegExp,x:number,z:number)=>shells.filter(s=>name.test(s.name)).flatMap(({parts})=>parts.flatMap(({position:p,indices})=>{
  const out:number[]=[];
  for (let k=0;k<indices.length;k+=3) {
    const [a,b,c]=[0,1,2].map(j=>[p[3*indices[k+j]],p[3*indices[k+j]+1],p[3*indices[k+j]+2]]), area=(b[0]-a[0])*(c[2]-a[2])-(c[0]-a[0])*(b[2]-a[2]);
    const s=((x-a[0])*(c[2]-a[2])-(c[0]-a[0])*(z-a[2]))/area, t=((b[0]-a[0])*(z-a[2])-(x-a[0])*(b[2]-a[2]))/area;
    if (s>=0 && t>=0 && s+t<=1) out.push(a[1]+s*(b[1]-a[1])+t*(c[1]-a[1]));
  }
  return out;
}));

test("an entered runoff is laid beside the road, and the land ends at its outside",()=>{
  const part=land(), all=works(pieces(50,{edges:{left:{shoulder:2,surface:"gravel",width:4}}})), bed=layRoad([part],all), shells=roadShells(all,bed);
  expect(over(shells,/^shoulder/,120.3,-65)).toHaveLength(1);
  expect(over(shells,/^gravel/,120.3,-68)[0]).toBeCloseTo(50,3);
  // Under the strips there is no land, and right behind them it begins at their height.
  for (const z of [-60.2,-65,-69.8]) expect(heights(part,bed,120.3,z)).toEqual([]);
  expect(heights(part,bed,120.3,-70.05)[0]).toBeCloseTo(50,2);
  // The other side and the neighbours have none.
  expect(over(shells,/./,120.3,-55)).toEqual([]);
  expect(over(shells,/./,40.3,-65)).toEqual([]);
  expect(heights(part,bed,40.3,-64.1)).toHaveLength(1);
});

test("a road put on a bridge gets a deck on piers and free room below it",()=>{
  const part=land(), all=works(pieces(50,{structure:"bridge"})), bed=layRoad([part],all), shells=roadShells(all,bed);
  expect(over(shells,/^bridge_deck/,120.3,-60.2).some(h=>Math.abs(h-48.8)<.05)).toBe(true);
  // A truck passes: 4.5 m under a slab of 1.2 m.
  expect(heights(part,bed,120.3,-60.2)[0]).toBeLessThan(44.5);
  expect(shells.some(s=>s.name==="bridge_piers")).toBe(true);
  // At its ends the ground still carries the road, and far beside it stays.
  expect(heights(part,bed,40.3,-60.2)).toEqual([]);
  expect(heights(part,bed,40.3,-66)[0]).toBeCloseTo(50,1);
  expect(heights(part,bed,120.3,-100.5)[0]).toBeCloseTo(50,1);
});

test("a road put in a tunnel is covered by the land, which opens at both portals",()=>{
  const part=land(), all=works(pieces(50,{structure:"tunnel"})), bed=layRoad([part],all), shells=roadShells(all,bed);
  expect(shells.map(s=>s.name)).toEqual(expect.arrayContaining(["tunnel_lining","tunnel_portals","tunnel_lamps"]));
  expect(Math.min(...heights(part,bed,120.3,-60.2))).toBeGreaterThan(56);
  // Nothing hangs into the way of a car at a portal.
  for (const x of [80.5,83,87,153,159.5]) expect(heights(part,bed,x,-60.2)).toEqual([]);
  expect(heights(part,bed,40.3,-66)[0]).toBeCloseTo(50,1);
});

test("where the road's inner edge folds in a sharp bend no old land stays above the asphalt",()=>{
  const l={x:0,y:0}, r={x:0,y:8}, q={x:-1,y:.5}, m={x:4,y:7}, quads=plates(l,r,q,m), inAny=(x:number,y:number)=>quads.some(quad=>inside(quad,x,y));
  expect(quads).toHaveLength(2);
  expect(inAny(1.5,7)).toBe(true);
  expect(inAny(-.4,.35)).toBe(true);
  // Beside the asphalt the land stays.
  for (const [x,y] of [[-1,4],[3,2]]) expect(inAny(x,y)).toBe(false);
  expect(plates({x:0,y:0},{x:0,y:8},{x:2,y:0},{x:2,y:8})).toHaveLength(1);
});

const square=(x0:number,x1:number,y0:number,y1:number)=>[{x:x0,y:y0},{x:x1,y:y0},{x:x1,y:y1},{x:x0,y:y1}];
/** The road as it was built, with nothing to build along it. */
const kept=(surface:ReturnType<typeof road>)=>worksOf(surface,row=>({s:row.s-20,off:0,h:row.h,slope:0,same:true}),[]);

test("painted ground on finished land takes the brush's surface up to the road, which stays as built",()=>{
  const part=land(), at=(all:Cover[],x:number,z:number)=>heights({...part,indices:new Uint16Array()},{hidden:new Map(),pieces:all,rise:()=>0} as never,x,z);
  // The brush reaches under the road, whose edge lies at -56. The hill beside it is six metres high.
  const area={layer:"runoff" as const,fill:"gravel",loops:[square(100,120,-57.5,-45)]}, draped=layRoad([part],kept(road(50)),()=>null,[],{paint:[{...area,drape:true}]});
  expect(draped.painted.map(p=>p.name)).toEqual(["painted_gravel"]);
  expect(at(draped.painted,110.2,-57)).toEqual([]);
  expect(heights(part,draped,110.2,-57.02)[0]).toBeCloseTo(50,2);
  expect(at(draped.painted,110.2,-50.2)[0]).toBeCloseTo(54.8,1);
  expect(heights(part,draped,110.2,-50.2)).toEqual([]);
  expect(draped.taken(110,-50)).toBe(true);
  // Without draping it lies level with the road, and the hill begins behind it.
  const level=layRoad([part],kept(road(50)),()=>null,[],{paint:[area]});
  for (const z of [-55.5,-50.2,-45.5]) expect(at(level.painted,110.2,z)[0]).toBeCloseTo(50,2);
  expect(heights(part,level,110.2,-44.9)[0]).toBeLessThan(50.5);
  expect(heights(part,level,110.2,-25)[0]).toBeGreaterThan(55);
  expect(heights(part,level,60.2,-50.2)[0]).toBeCloseTo(54.8,1);
});

test("a landform lifts finished land and what stands on it, and the road stays",()=>{
  const part=land(), bed=layRoad([part],kept(road(50)),()=>null,[],{hills:(_,z)=>z>-40 ? 7 : 0});
  expect(heights(part,bed,110.2,-30)[0]).toBeCloseTo(63,1);
  expect(bed.carry(110,-30,56)).toBe(7);
  expect(heights(part,bed,110.2,-60.2)[0]).toBeCloseTo(50,3);
});

test("the pit lane of a design is cut into finished land beside the road",()=>{
  // On level land 320 m of straight road have room for the bays and both mouths.
  const plan:Layout={version:1,name:"t",closed:false,width:8,nextId:3,levels:[],nodes:[{id:1,x:0,y:0,curve:{kind:"line"}},{id:2,x:600,y:0,curve:{kind:"auto"}}]};
  const line=trace(plan), surface={...ribbon(plan,line,profile(plan,line)),line:{start:40,finish:590}};
  const works=worksOf(surface,row=>({s:row.s,off:0,h:row.h,slope:0,same:true}),[],{world:"city",seed:1,density:0,roadside:true}), {pit}=works.side.course!;
  expect(works.side.course).toMatchObject({start:40,finish:590});
  expect(pit!.start).toBeGreaterThanOrEqual(52);
  const nx=310, nz=60, vertices:number[]=[], indices:number[]=[];
  for (let i=0;i<=nx;i++) for (let j=0;j<=nz;j++) vertices.push(i*2-10,0,j*2-60,0,1,0,0,0,1,0,0);
  for (let i=0;i<nx;i++) for (let j=0;j<nz;j++) { const a=i*(nz+1)+j, b=a+nz+1; indices.push(a,a+1,b,b,a+1,b+1); }
  const part={name:"1GRASS_ground_0_0",material:0,vertices:new Float32Array(vertices),indices:new Uint16Array(indices)}, bed=layRoad([part],works,()=>({off:0,h:0,slope:0}));
  const side=surface.parts[0].rows[0].right.y>0 ? 1 : -1;
  expect(heights(part,bed,pit!.centre+.3,side*20)).toEqual([]);
  expect(heights(part,bed,pit!.centre+.3,side*30)[0]).toBeCloseTo(0,2);
  expect(heights(part,bed,pit!.centre+.3,-side*20)[0]).toBeCloseTo(0,2);
  expect(heights(part,bed,pit!.end+20.3,side*20)[0]).toBeCloseTo(0,2);
});

test("the piers of a bridge leave the other roads of the land free",()=>{
  const part=land(), all=works(pieces(50,{structure:"bridge"})), bed=layRoad([part],all);
  const feet=(shells:ReturnType<typeof roadShells>)=>shells.filter(s=>s.name==="bridge_piers").flatMap(s=>[...s.parts[0].position].filter((_,i)=>i%3===0));
  const alone=feet(roadShells(all,bed)), at=alone[0];
  // A road crosses below the bridge right where its first pier would stand.
  const crossing={road:0,a:{x:at,y:-100},b:{x:at,y:-20},half:3};
  const beside=feet(roadShells(all,bed,[crossing]));
  expect(beside.length).toBeGreaterThan(0);
  expect(beside.filter(x=>Math.abs(x-at)<3+1.2)).toEqual([]);
  // One that runs along under all of it leaves no place for any.
  expect(feet(roadShells(all,bed,[{road:0,a:{x:0,y:-60},b:{x:240,y:-60},half:3}]))).toEqual([]);
});

test("the asphalt that stays before a tunnel or a bridge keeps its height up to its edge",()=>{
  // The triangles of the land reach across the edge of the road. A bank or a pit beside it must not bend them.
  for (const structure of ["tunnel","bridge"] as const) {
    const part=land(), bed=layRoad([part],kept(pieces(50,{structure})));
    for (const x of [58.3,66.1,73.7,166.3,174.1,181.9]) for (const z of [-63.8,-62.1,-60.2,-57.9,-56.2]) expect(heights(part,bed,x,z)[0]).toBeCloseTo(50,2);
  }
});

test("another road beside a tunnel keeps its height up to its edge",()=>{
  const part=land(), across={road:0,a:{x:120,y:-100},b:{x:120,y:-75},half:2.5}, bed=layRoad([part],works(pieces(50,{structure:"tunnel"})),()=>null,[across]);
  for (const x of [117.7,120.1,122.3]) for (const z of [-90.3,-83.1,-77.2]) expect(heights(part,bed,x,z)[0]).toBeCloseTo(50,2);
});
