import {expect, test} from "bun:test";
import {add, applyCurve, blank, movePoint, patch, trace, type Layout} from "./layout";
import {DEFAULT_TERRAIN, type TerrainSettings} from "./landscape";
import {pavement, STRIPS} from "./pavement";
import {setLevel, profile} from "./profile";
import {ribbon} from "./road";
import {terrainSites, shapeTerrain} from "./terrain";

function strip(plan:Layout) {
  const road = trace(plan);
  return ribbon(plan,road,profile(plan,road));
}

const route = add(blank(),[{x:0,y:0},{x:120,y:0},{x:240,y:0}]);
const flat:TerrainSettings = {...DEFAULT_TERRAIN,width:60,form:"flat"};
const rock={layers:[],cliff:{texture:"rock",metres:36}};

test("Fast Design carves steep rock without moving the verge, bed or outer wall or opening a seam",()=>{
  const settings:TerrainSettings={...flat,width:145,form:"ridges",relief:110,scale:95};
  const sites=terrainSites(strip(route),settings.width);
  const base=shapeTerrain(sites,settings), land=shapeTerrain(sites,settings,rock);
  expect(land.positions.length).toBeGreaterThan(base.positions.length);
  expect(land.cliffStart).toBeLessThan(land.bedStart);
  const bed=base.distances.indexOf(-1), after=land.distances.indexOf(-1);
  expect(land.positions.subarray(after*3)).toEqual(base.positions.subarray(bed*3));
  expect(land.triangles.length-land.bedStart).toBe(base.triangles.length-base.bedStart);
  const rim=new Set(base.rim);
  for (let i=0;i<bed;i++) {
    if (base.distances[i]<=2 || rim.has(i))
      expect(land.positions.subarray(3*i,3*i+3)).toEqual(base.positions.subarray(3*i,3*i+3));
  }
  function boundary({triangles:t,positions:p,bedStart}:typeof land) {
    const edges=new Set<number>();
    for (let i=0;i<bedStart;i+=3) {
      const a=3*t[i],b=3*t[i+1],c=3*t[i+2];
      const det=(p[b+2]-p[a+2])*(p[c]-p[a])-(p[b]-p[a])*(p[c+2]-p[a+2]);
      if (!(det>0)) throw new Error("Overturned face "+i);
      for (let j=0;j<3;j++) {
        const x=t[i+j],y=t[i+(j+1)%3];
        const key=Math.min(x,y)*2**26+Math.max(x,y);
        if (!edges.delete(key)) edges.add(key);
      }
    }
    return [...edges].sort((a,b)=>a-b);
  }
  expect(boundary(land)).toEqual(boundary(base));
  expect(shapeTerrain(sites,settings,rock).positions).toEqual(land.positions);
  expect(shapeTerrain(sites,settings).positions).toEqual(base.positions);
  expect(shapeTerrain(sites,flat,rock).positions).toEqual(shapeTerrain(sites,flat).positions);
});

test("the browser reproduces Song Tracks rock displacement in metres for both signs of coordinates",async ()=>{
  const {rockField}=await import("./terrainRock");
  const rock=rockField(37);
  // track.songalpinecliffs.rock on the same four world positions.
  expect(rock(0,0,0)).toBeCloseTo(3.55373467,6);
  expect(rock(-15.72,17.4,32.8)).toBeCloseTo(1.48995347,6);
  expect(rock(317.4,-121.4,-911.23)).toBeCloseTo(2.13210678,6);
  expect(rock(10.7,170.8,31.98)).toBeCloseTo(1.32257196,6);
});

/** Vertical probe through every top face. Pure. */
function heightAt(mesh:ReturnType<typeof shapeTerrain>, x:number, z:number) {
  const {positions:p, triangles:t} = mesh;
  let height = -Infinity;
  for (let k=0;k<t.length;k+=3) {
    const a=3*t[k], b=3*t[k+1], c=3*t[k+2];
    const abx=p[b]-p[a], abz=p[b+2]-p[a+2], acx=p[c]-p[a], acz=p[c+2]-p[a+2];
    const det = abx*acz-acx*abz;
    if (!det) continue;
    const u = ((x-p[a])*acz-(z-p[a+2])*acx)/det;
    const v = ((z-p[a+2])*abx-(x-p[a])*abz)/det;
    if (u>=-1e-6 && v>=-1e-6 && u+v<=1.000001) {
      height=Math.max(height,p[a+1]*(1-u-v)+p[b+1]*u+p[c+1]*v);
    }
  }
  return height;
}

test("the ground meets changing banked edges and runs just below the pavement across each section",()=>{
  const plan = setLevel(patch(route,1,{width:16,bank:18}),1,0,24);
  const surface=strip(plan);
  const mesh=shapeTerrain(terrainSites(surface,flat.width),flat);
  for (const {rows} of surface.parts) for (const r of rows) {
    expect(heightAt(mesh,r.left.x,r.left.y)).toBeCloseTo(r.h+r.rise,3);
    expect(heightAt(mesh,r.right.x,r.right.y)).toBeCloseTo(r.h-r.rise,3);
    const ground=heightAt(mesh,r.x,r.y);
    // At the two open ends the ground comes up to meet the road all the way across.
    expect(ground).toBeCloseTo(r.s===0 || r.s===240 ? r.h : r.h-.12,3);
  }
  expect(heightAt(mesh,120,-35)).toBeLessThan(22);
  const cutting=shapeTerrain(terrainSites(strip(setLevel(route,1,0,-24)),flat.width),flat);
  expect(heightAt(cutting,120,35)).toBeGreaterThan(-22);
});

test("the full width of a steep, banked finish meets the apron without covering the last metres",()=>{
  const plan=setLevel(patch(route,2,{width:40,bank:22}),2,0,-18);
  const mesh=shapeTerrain(terrainSites(strip(plan),60),flat);
  for (const z of [-19,-10,0,10,19]) {
    expect(heightAt(mesh,240,z)).toBeCloseTo(-18-z*Math.tan(22*Math.PI/180),3);
    expect(heightAt(mesh,239,z)).toBeLessThan(-18-z*Math.tan(22*Math.PI/180)+.2);
  }
});

test("the coarse bed stays under the asphalt through bank reversals and short dips",()=>{
  const straight=add(blank(),[{x:0,y:0},{x:24,y:0}]);
  const bank=(angle:number)=>patch(patch(straight,0,{width:40,bank:angle}),1,{width:40,bank:-angle});
  for (const plan of [bank(-25),bank(25),setLevel(straight,0,.5,-12)]) {
    const surface=strip(plan);
    const mesh=shapeTerrain(terrainSites(surface,60),flat);
    const {position,stations}=pavement(surface);
    for (let i=1;i<stations.length-1;i+=3) {
      for (let col=1;col<STRIPS;col+=2) {
        const k=3*((STRIPS+1)*i+col);
        const ground=heightAt(mesh,position[k],position[k+2]);
        expect(Number.isFinite(ground)).toBe(true);
        expect(ground).toBeLessThan(position[k+1]-.01);
      }
    }
  }
});

test("width expands the ground from both edges and around the end of an open track",()=>{
  const surface=strip(route);
  const mesh=shapeTerrain(terrainSites(surface,60),flat);
  expect(heightAt(mesh,120,64)).toBeCloseTo(0);
  expect(heightAt(mesh,120,-66)).toBe(-Infinity);
  expect(heightAt(mesh,-59,0)).toBeCloseTo(0);
  expect(heightAt(mesh,299,0)).toBeCloseTo(0);
  expect(heightAt(mesh,301,0)).toBe(-Infinity);
  const wide=shapeTerrain(terrainSites(surface,125),{...flat,width:125});
  expect(heightAt(wide,120,-128)).toBeCloseTo(0);
});

test("the surface stops at the soil wall without vertical slivers across the outside edge",()=>{
  const {positions:p,triangles,rim}=shapeTerrain(terrainSites(strip(route),120),DEFAULT_TERRAIN);
  const perimeter=new Set(rim);
  let collapsed=0;
  for (let i=0;i<triangles.length;i+=3) {
    const a=triangles[i], b=triangles[i+1], c=triangles[i+2];
    if (!perimeter.has(a) || !perimeter.has(b) || !perimeter.has(c)) continue;
    const dx=p[b*3]-p[a*3], dz=p[b*3+2]-p[a*3+2];
    const ex=p[c*3]-p[a*3], ez=p[c*3+2]-p[a*3+2];
    if (Math.abs(dx*ez-dz*ex)<.001*Math.max(Math.hypot(dx,dz),Math.hypot(ex,ez))) collapsed++;
  }
  expect(collapsed).toBe(0);
});

test("the outer wall and top use the same vertices where a long side lies on a grid row",()=>{
  const plan=add(blank(),[{x:0,y:3},{x:600,y:3}]);
  const {positions:p,rim,triangles}=shapeTerrain(terrainSites(strip(plan),120),DEFAULT_TERRAIN);
  const perimeter=new Set(rim);
  let unmatched=0;
  for (const i of triangles) {
    if (p[3*i+2]===128 && !perimeter.has(i)) unmatched++;
  }
  expect(unmatched).toBe(0);
});

test("the edge of a long narrow route follows the same sampling budget even without interior grid rows",()=>{
  const plan=add(blank(),[{x:0,y:0},{x:40000,y:0}]);
  const {coords,rim}=terrainSites(strip(plan),20);
  let longest=0;
  for (let i=0;i<rim.length;i++) {
    const a=2*rim[i], b=2*rim[(i+1)%rim.length];
    longest=Math.max(longest,Math.hypot(coords[a]-coords[b],coords[a+1]-coords[b+1]));
  }
  // The 40 km route, with a 20 m margin on each end, fits into 400 sampling intervals.
  expect(longest).toBeLessThanOrEqual(101.001);
});

test("hills and ridges are deterministic, with a choice of scale, relief and variation",()=>{
  const sites=terrainSites(strip(route),120);
  const settings:TerrainSettings={...DEFAULT_TERRAIN,form:"hills"};
  const original=shapeTerrain(sites,settings);
  expect(shapeTerrain(sites,{...settings}).positions).toEqual(original.positions);
  const difference = (changes:Partial<TerrainSettings>) => {
    const altered=shapeTerrain(sites,{...settings,...changes});
    let delta=0;
    for (let i=1;i<original.positions.length;i+=3) delta=Math.max(delta,Math.abs(original.positions[i]-altered.positions[i]));
    return delta;
  };
  expect(difference({form:"ridges"})).toBeGreaterThan(5);
  expect(difference({form:"flat"})).toBeGreaterThan(5);
  expect(difference({seed:82})).toBeGreaterThan(5);
  expect(difference({relief:60})).toBeGreaterThan(5);
  expect(difference({scale:50})).toBeGreaterThan(5);
  expect(difference({blend:80})).toBeGreaterThan(1);
});

test("a narrow circuit surrounds continuous ground and rebuilding follows edits",()=>{
  let plan=add({...blank(),closed:true},[{x:-150,y:0},{x:0,y:-150},{x:150,y:0},{x:0,y:150}]);
  for (let i=0;i<4;i++) plan=applyCurve(plan,i,{kind:"arc",sweep:90});
  const mesh=shapeTerrain(terrainSites(strip(plan),20),{...flat,width:20});
  expect(heightAt(mesh,0,0)).toBeCloseTo(0);
  expect(heightAt(mesh,182,0)).toBe(-Infinity);
  const moved=setLevel(movePoint(plan,2,{x:205,y:0}),2,0,17);
  const after=shapeTerrain(terrainSites(strip(moved),20),{...flat,width:20});
  expect(heightAt(after,205,0)).toBeCloseTo(17,0);
  expect(after.positions.every(Number.isFinite)).toBe(true);
});

test("the two arms of a hairpin share a slope instead of a step halfway between them",()=>{
  const turn=applyCurve(add(blank(),[{x:0,y:0},{x:200,y:0},{x:200,y:36},{x:0,y:36}]),1,{kind:"arc",sweep:180});
  const plan=setLevel(setLevel(setLevel(turn,1,0,0),2,0,8),3,0,8);
  const mesh=shapeTerrain(terrainSites(strip(plan),flat.width),flat);
  // Eight metres of rise across 26 metres of land. Check for an artificial vertical lip.
  const cross=Array.from({length:27},(_,i)=>heightAt(mesh,100,5+i));
  expect(cross[0]).toBeCloseTo(0);
  expect(cross.at(-1)).toBeCloseTo(8);
  expect(cross[13]).toBeCloseTo(4,0);
  expect(Math.max(...cross.slice(1).map((h,i)=>Math.abs(h-cross[i])))).toBeLessThan(.8);
});
