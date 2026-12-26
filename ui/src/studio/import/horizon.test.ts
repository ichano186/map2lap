import {expect,test} from "bun:test";
import {STRIDE} from "./kn5Read";
const FLOATS=STRIDE/4;
import {extendGround} from "./horizon";
import type {Kn5,Kn5Mesh} from "./kn5Read";

type Point=[x:number,z:number,h?:number];

function sheet(name:string,material:number,points:Point[],indices=[0,1,2]) {
  const vertices=Float32Array.from(points.flatMap(([x,z,h=x/8+z/16])=>[x,h,z,0,1,0,x/2048,z/2048,1,0,0]));
  const source:Kn5Mesh={name,material,vertices:points.length,indices:indices.length,at:0,indexAt:0,radiusAt:0,matrix:null,
    layer:0,lodIn:0,lodOut:0,sphere:[0,0,0,1],active:true,visible:true,shadows:false,transparent:false,renderable:true};
  return {source,vertices,indices:Uint16Array.from(indices),cuts:0,shown:true};
}

function land(meshes:ReturnType<typeof sheet>[],tiles=["ground_0_0"]) {
  const materials:Kn5["materials"]=[...tiles,"ground_far_1_-1"].map(name=>({name,diffuse:null,shader:"ksPerPixel",blend:0,alphaTest:false,depth:0,props:[],maps:[]}));
  const kn5={meshes:meshes.map(m=>m.source),materials};
  extendGround(kn5,meshes);
  return kn5;
}

const tile=()=>sheet("1GRASS_ground_0_0",0,[[0,0],[256,0],[0,-256]]);
const pointsOf=({vertices:v}:ReturnType<typeof sheet>)=>Array.from({length:v.length/FLOATS},(_,i)=>[v[i*FLOATS],v[i*FLOATS+2],v[i*FLOATS+1]]);
const outer="nocol_far_3_1_-1";

test("the two kilometres of ground start at the outer edge of the detailed tiles and preserve elevation, UV and winding",()=>{
  const base=tile(), inside=sheet(outer,1,[[2240,-16],[2240,-32],[2272,-32],[2272,-16]],[0,2,1,0,3,2]);
  const before=structuredClone(base), meshes=[base,inside], kn5=land(meshes);
  expect(base).toEqual(before);
  expect(kn5.meshes[1]).toBe(inside.source);
  expect(inside.source.name).toBe("1GRASS_ground_far_3_1_-1");
  expect(inside.source.material).toBe(1);
  expect(inside.source.vertices).toBe(5);
  expect(inside.source.indices).toBe(9);
  expect(pointsOf(inside).map(([x,z])=>[x,z]).sort()).toEqual([[2240,-16],[2240,-32],[2256,-16],[2256,-24],[2256,-32]].sort());
  const {vertices:v,indices}=inside;
  for (let k=0;k<v.length;k+=FLOATS) {
    expect(v[k+1]).toBe(v[k]/8+v[k+2]/16);
    expect(v[k+6]).toBe(v[k]/2048);
    expect(v[k+7]).toBe(v[k+2]/2048);
    const [x,h,z,r]=inside.source.sphere;
    expect(Math.hypot(v[k]-x,v[k+1]-h,v[k+2]-z)).toBeLessThanOrEqual(r);
  }
  for (let k=0;k<indices.length;k+=3) {
    const a=indices[k]*FLOATS,b=indices[k+1]*FLOATS,c=indices[k+2]*FLOATS;
    expect((v[b]-v[a])*(v[c+2]-v[a+2])-(v[b+2]-v[a+2])*(v[c]-v[a])).toBeLessThan(0);
  }
});

test("distant skirts are vertical walls, never new driving surfaces, and discarded meshes keep placement slots",()=>{
  const edge=sheet(outer,1,[[512,0,20],[520,0,1],[512,-8,2],[512,0,-10],[520,0,-12]],[0,1,2,0,3,1,1,3,4]);
  const away=sheet("nocol_far_7_4_5",1,[[32768,0],[32768,1024],[33792,0]]);
  const house=sheet("nocol_house_0",0,[[10,1],[10,2],[11,1]]);
  const old=structuredClone(house), meshes=[tile(),away,house,edge];
  const kn5=land(meshes);
  expect(kn5.meshes).toHaveLength(4);
  expect(meshes[2]).toEqual(old);
  expect(away.vertices.length+away.indices.length).toBe(0);
  expect(away.source.renderable || away.shown).toBe(false);
  expect(pointsOf(edge)).toEqual([[512,0,20],[520,0,1],[512,-8,2]]);
  expect(edge.indices).toEqual(Uint16Array.of(0,1,2));
});

test("distance uses the nearest occupied tile, including negative eastings and northings, with a circular outer corner",()=>{
  const second=sheet("1ROAD_ground_stitch_6",1,[[-4096,4096],[-3840,4096],[-4096,3840]]);
  const close=sheet(outer,2,[[-6096,4096],[-6096,4080],[-6080,4096]]);
  const middle=sheet(outer+"_1",2,[[-1900,1792],[-1900,1800],[-1892,1792]]);
  // The cut crosses a 32 m triangle close to the 3-4-5 point on the south-west arc.
  const corner=sheet(outer+"_2",2,[[-5296,5680],[-5296,5712],[-5328,5680]]);
  land([tile(),second,middle,close,corner],["ground_0_0","ground_-16_-16"]);
  expect(middle.indices.length).toBe(0);
  expect(close.indices.length).toBe(3);
  const pts=pointsOf(corner);
  expect(pts).toHaveLength(3);
  expect(pts.map(([x,z])=>[x,z])).toContainEqual([-5296,5696]);
  const distances=pts.map(([x,z])=>Math.hypot(x+4096,z-4096)).sort((a,b)=>a-b);
  expect(distances[0]).toBeLessThan(2000);
  expect(distances[1]).toBeCloseTo(2000,3);
  expect(distances[2]).toBeCloseTo(2000,3);
});

test("an edge already on the cut produces no extra triangle, and repeated imports give the same index",()=>{
  const run=()=>{
    const m=sheet(outer,1,[[2256,-32],[2256,-24],[2264,-24],[2248,-24]],[0,1,2,0,3,1]);
    land([tile(),m]);
    return m;
  };
  const once=run();
  expect(once.indices.length).toBe(3);
  expect(pointsOf(once)).toHaveLength(3);
  expect(run()).toEqual(once);
});

test("a full part split by clipping keeps every triangle within the KN5 limits and appends after existing slots",()=>{
  const repeats=32768,indices=Array.from({length:repeats},()=>[0,1,2]).flat();
  const part=sheet(outer,1,[[2240,-32],[2240,-16],[2272,-32]],indices);
  const after=tile(), meshes=[part,after];
  const kn5=land(meshes);
  expect(meshes[1]).toBe(after);
  expect(meshes).toHaveLength(3);
  expect(kn5.meshes[2]).toBe(meshes[2].source);
  expect(part.source.name).not.toBe(meshes[2].source.name);
  expect(part.indices.length+meshes[2].indices.length).toBe(6*repeats);
  for (const m of meshes) {
    expect(m.source.indices).toBeLessThanOrEqual(3*65535);
    expect(m.source.indices).toBe(m.indices.length);
    expect(m.source.vertices).toBe(m.vertices.length/FLOATS);
  }
});

test("the tangent at a rounded corner meets a single vertex, including at a zero coordinate",()=>{
  const arc=sheet(outer,1,[[2256,0],[2256,16],[2240,0]]);
  land([tile(),arc]);
  expect(arc.indices.length).toBe(3);
  expect(pointsOf(arc)).toHaveLength(3);
  expect(pointsOf(arc).filter(([x])=>x===2256)).toEqual([[2256,0,282]]);
});

test("interpolated corners that exceed 16-bit vertex numbers start a new mesh",()=>{
  const copies=65535/3;
  const points=Array.from({length:copies},():Point[]=>[[2240,-32],[2240,-16],[2272,-32]]).flat();
  const part=sheet(outer,1,points,points.map((_,i)=>i));
  const meshes=[tile(),part];
  land(meshes);
  expect(meshes).toHaveLength(3);
  expect(part.indices.length+meshes[2].indices.length).toBe(copies*6);
  for (const m of meshes) {
    expect(m.vertices.length).toBeLessThanOrEqual(65535*FLOATS);
    expect(m.indices.every(i=>i<m.source.vertices)).toBe(true);
  }
});

/** One rectangle of the regular grid, keeping its two triangles. Pure. */
function grid(x:number,z:number,step:number,heights:number[],name=outer) {
  return sheet(name,1,[[x,z,heights[0]],[x,z+step,heights[1]],[x+step,z,heights[2]],[x+step,z+step,heights[3]]],[0,1,2,2,1,3]);
}

/** All the heights a set of triangles has at a projected point. Pure. */
function at(meshes:ReturnType<typeof sheet>[],x:number,z:number) {
  const values=meshes.flatMap(m=>pointsOf(m).flatMap(([a,b,h])=>a===x && b===z ? [h] : []));
  return [...new Set(values)];
}

function projected(meshes:ReturnType<typeof sheet>[]) {
  let area=0;
  for (const {vertices:v,indices} of meshes) for (let k=0;k<indices.length;k+=3) {
    const a=indices[k]*FLOATS,b=indices[k+1]*FLOATS,c=indices[k+2]*FLOATS;
    const cross=(v[b]-v[a])*(v[c+2]-v[a+2])-(v[b+2]-v[a+2])*(v[c]-v[a]);
    expect(cross).toBeLessThan(0);
    area-=cross/2;
  }
  return area;
}

test("the detail edge including a cut or extra vertex wins. A large step dies away across the adjoining new rows",()=>{
  const edge:Required<Point>[]=[[256,-8,83],[256,-6,82],[256,-3.25,85],[256,-2,84],[256,0,83]];
  const base=sheet("1GRAVEL_ground_0_0",0,[...edge,[253,-4,81]],[0,5,1,1,5,2,2,5,3,3,5,4]);
  const before=structuredClone(base);
  const added=Array.from({length:24},(_,i)=>grid(256+i*8,-8,8,[0,0,0,0],outer+"_"+i));
  land([base,...added]);
  expect(base).toEqual(before);
  for (const [x,z,h] of edge) expect(at(added,x,z)).toEqual([h]);
  const row=added.map((_,i)=>at(added,256+i*8,-8));
  expect(row.every(h=>h.length===1)).toBe(true);
  expect(row[1][0]).toBeGreaterThan(row[0][0]/2);
  expect(row[2][0]).toBeGreaterThan(0);
  expect(row[2][0]).toBeLessThan(row[1][0]);
  expect(row.at(-1)).toEqual([0]);
  expect(projected(added)).toBe(8*8*24);
  for (const {vertices:v} of added) for (let k=0;k<v.length;k+=FLOATS) {
    expect(v[k+6]).toBe(v[k]/2048);
    expect(v[k+7]).toBe(v[k+2]/2048);
  }
});

test("an internal 8 to 16 m transition across two materials has the exact heights and edges of the finer side",()=>{
  const fine=[grid(504,-16,8,[0,0,8,11],outer+"_1"),grid(504,-8,8,[0,0,11,7],outer+"_2")];
  const coarse=grid(512,-16,16,[1,2,3,4],outer+"_3");
  const original=fine.map(pointsOf);
  land([tile(),coarse,...fine]);
  expect(fine.map(pointsOf)).toEqual(original);
  for (const [z,h] of [[-16,8],[-8,11],[0,7]]) expect(at([coarse],512,z)).toEqual([h]);
  expect(projected([coarse])).toBe(16*16);
  expect(coarse.source.indices).toBe(9);
});

test("a corner with two denser sides is triangulated without overlapping or zero-area faces",()=>{
  const coarse=grid(512,512,16,[0,0,0,0]);
  const near=[grid(504,512,8,[0,0,4,3]),grid(504,520,8,[0,0,3,2]),
    grid(512,504,8,[0,4,0,5]),grid(520,504,8,[0,5,0,6])];
  land([tile(),coarse,...near]);
  expect(at([coarse],512,520)).toEqual([3]);
  expect(at([coarse],520,512)).toEqual([5]);
  expect(at([coarse],512,512)).toEqual([4]);
  expect(projected([coarse])).toBe(16*16);
});

test("the last mixed grid edge is joined before the 2 km arc crosses it",()=>{
  const inner=grid(2176,504,8,[100,100,100,100]);
  const end=grid(2184,504,8,[100,100,100,100]);
  const coarse=grid(2176,512,16,[0,0,0,0]);
  land([tile(),inner,end,coarse]);
  const knot=pointsOf(end).find(([x,z])=>z===512 && x>2184)!;
  expect(knot).toBeDefined();
  expect(at([coarse],knot[0],knot[1])).toEqual([knot[2]]);
});

test("where the outside arcs of two separated detail tiles meet, the middle of the cut stays within two kilometres",()=>{
  const north=sheet("1GRASS_ground_4_-3",0,[[1024,768],[1024,512],[1280,768]]);
  const west=sheet("1GRASS_ground_-3_-2",1,[[-768,512],[-512,512],[-768,256]]);
  const m=sheet(outer,2,[[-64,2464],[-32,2464],[-64,2432]]);
  land([north,west,m],["ground_4_-3","ground_-3_-2"]);
  const points=pointsOf(m),indices=m.indices;
  const distance=(x:number,z:number)=>Math.min(Math.hypot(x-1024,z-768),Math.hypot(x+512,z-512));
  let max=0;
  for (let k=0;k<indices.length;k+=3) for (let j=0;j<3;j++) {
    const [x,z]=points[indices[k+j]],[X,Z]=points[indices[k+(j+1)%3]];
    for (let s=0;s<=32;s++) max=Math.max(max,distance(x+(X-x)*s/32,z+(Z-z)*s/32));
  }
  expect(max).toBeLessThan(2000.001);
  expect(projected([m])).toBeGreaterThan(300);
});

test("where a straight edge meets another tile's arc its concave corner lies at their intersection",()=>{
  const north=sheet("1GRASS_ground_-12_-7",0,[[-3072,1536],[-2816,1536],[-3072,1792]]);
  const south=sheet("1GRASS_ground_-10_-13",1,[[-2560,3072],[-2304,3072],[-2560,3328]]);
  const m=sheet(outer,2,[[-800,1760],[-800,1728],[-832,1728]]);
  land([north,south,m],["ground_-12_-7","ground_-10_-13"]);
  const atArc=3072-Math.sqrt(2000**2-(-816+2304)**2);
  expect(pointsOf(m).some(([x,z])=>x===-816 && Math.abs(z-atArc)<.001)).toBe(true);
  expect(projected([m])).toBeGreaterThan(200);
});

test("where the arc ends along an existing grid side that side is divided at the contact, with no sliver",()=>{
  const north=sheet("1GRASS_ground_8_8",0,[[2048,-2048],[2304,-2048],[2048,-2304]]);
  const south=sheet("1GRASS_ground_14_6",1,[[3584,-1536],[3840,-1536],[3584,-1792]]);
  const m=sheet(outer,2,[[2240,-32],[2256,-48],[2240,-48],[2240,-64]],[0,1,2,2,1,3]);
  land([north,south,m],["ground_8_8","ground_14_6"]);
  const atArc=3584-Math.sqrt(2000**2-(-48+1536)**2);
  const point=pointsOf(m).findIndex(([x,z])=>z===-48 && Math.abs(x-atArc)<.001);
  expect(point).toBeGreaterThanOrEqual(0);
  expect(m.indices.filter(i=>i===point).length).toBe(3);
  expect(projected([m])).toBeGreaterThan(128);
});

test("a corner where two original tiles disagree uses the higher bank and transitions over the existing shore edge",()=>{
  const north=sheet("1GRASS_ground_-1_0",0,[[-2,0,983],[0,0,984],[-2,-2,983]]);
  const east=sheet("1GRAVEL_ground_0_-1",1,[[0,0,986],[0,2,987],[2,0,987]]);
  const back=sheet("1GRASS_ground_0_0",2,[[0,0,984],[2,0,987],[0,-2,983]]);
  const before=structuredClone([north,east,back]),extra=grid(-8,0,8,[984,985,986,987]);
  extra.source.material=3;
  land([north,east,back,extra],["ground_-1_0","ground_0_-1","ground_0_0"]);
  expect([north,east,back]).toEqual(before);
  expect(at([extra],0,0)).toEqual([986]);
  expect(at([extra],0,2)).toEqual([987]);
  expect(at([extra],-2,0)).toEqual([983]);
  // The added ground must run continuously to the next true point of the shore, with no near-vertical piece.
  expect(pointsOf(extra).some(([x,z])=>z===0 && x<0 && x>-2)).toBe(false);
  const pts=pointsOf(extra);
  for (let k=0;k<extra.indices.length;k+=3) for (let i=0;i<3;i++) {
    const [x,z,h]=pts[extra.indices[k+i]],[X,Z,H]=pts[extra.indices[k+(i+1)%3]];
    expect(Math.abs(H-h)/Math.hypot(X-x,Z-z)).toBeLessThanOrEqual(1.5);
  }
  expect(projected([extra])).toBeCloseTo(64,5);
});
