import {expect,test} from "bun:test";
import {worldIds,type SongDesign} from "../designCatalog";
import {DEFAULT_DESIGN} from "./fastDesign";
import {worldDefaults} from "./landscape";
import {add,applyCurve,blank,patch,trace,type Layout} from "./layout";
import {profile,setLevel} from "./profile";
import {ribbon} from "./road";
import {terrainSampler} from "./scenery";
import {shapeTerrain,terrainSites} from "./terrain";
import {planetField} from "./worldRelief";
import {rimColours} from "./terrainPalette";

test("the cut edge uses the local ice or lava colours down to the base and leaves manual land unchanged",()=>{
  const rim=Uint32Array.of(1,0),tint=Uint8Array.of(228,15,2,255,82,150,181,255);
  const side=rimColours(rim,tint);
  expect(side.length).toBe(18);
  expect(side[2]).toBeGreaterThan(side[0]);
  expect(side[8]).toBeLessThan(side[2]);
  expect(side[9]).toBeGreaterThan(side[11]);
  expect(rimColours(rim)[0]).toBeCloseTo(.11);
});

const route=add(blank(),[{x:0,y:0},{x:140,y:0},{x:400,y:0}]);

function landscape(world:SongDesign,plan:Layout=route,roadside=false) {
  const generated=worldDefaults(world);
  const design={...DEFAULT_DESIGN,world,generated,roadside};
  const path=trace(plan);
  const road=ribbon(plan,path,profile(plan,path));
  const sites=terrainSites(road,generated.width,design);
  return {design,sites,land:shapeTerrain(sites,generated)};
}

test("Touge cuts into forested banks and falls away to the valley within sight of the road",()=>{
  const long=add(blank(),[{x:0,y:0},{x:1200,y:0},{x:2400,y:0}]);
  const {land}=landscape("touge",long);
  const height=terrainSampler(land);
  const bank=Array.from({length:110},(_,i)=>height(i*20+100,45)!);
  expect(Math.min(...bank)).toBeLessThan(-5);
  expect(Math.max(...bank)).toBeGreaterThan(5);
});

for (const world of worldIds.filter(w=>w!=="space" && w!=="alpine")) {
  test(world+" generates from the authored road, keeps clear shoulders and scales back to the valley floor",()=>{
    const {sites,design,land}=landscape(world);
    const {positions:p,distances:d}=land;
    expect(p.every(Number.isFinite)).toBe(true);
    expect(sites.points.every(({h},i)=>p[3*i+1]===Math.fround(h))).toBe(true);
    let peak=-Infinity,low=Infinity,close=0,far=0,count=0;
    for (let i=0;i<d.length;i++) {
      const y=p[3*i+1];
      if (d[i]<=2 && d[i]>=0) close=Math.max(close,Math.abs(y));
      peak=Math.max(peak,y);
      low=Math.min(low,y);
      if (d[i]>design.generated.width*.75) { far+=y; count++; }
    }
    expect(close).toBeLessThan(.06);
    if (world==="ocean") {
      expect(far/count).toBeLessThan(-40);
      expect(low).toBeLessThan(-55);
    } else if (world==="city") {
      expect(peak).toBeGreaterThan(4);
      expect(peak).toBeLessThanOrEqual(17);
      expect(Math.abs(terrainSampler(land)(200,21)!)).toBeLessThan(.2);
    } else {
      // Grand Prix lies among low hills.
      expect(peak).toBeGreaterThan(world==="grandprix" ? 60 : 110);
      expect(far/count).toBeGreaterThan(25);
      // The Touge plain sits 95 m below a hillside that itself falls by up to 69 m.
      if (world==="touge") {
        expect(low).toBeGreaterThanOrEqual(-164);
        expect(low).toBeLessThan(-55);
      } else expect(low).toBeGreaterThan(-55);
    }
    const flat=shapeTerrain(sites,{...design.generated,relief:0});
    expect(flat.positions.every((y,i)=>i%3!==1 || Math.abs(y)<.13)).toBe(true);
    const next=shapeTerrain(sites,{...design.generated,seed:7,scale:design.generated.scale+27});
    expect(next.positions.some((y,i)=>Math.abs(y-p[i])>2)).toBe(true);
  });
}

test("the Atlas and Tijuca keep different soil and forest masks on the same flat land",()=>{
  const masks=["morocco","favelas"].map(name=>{
    const {sites,design}=landscape(name as SongDesign);
    const mesh=shapeTerrain(sites,{...design.generated,relief:0});
    const w=mesh.weights!;
    let cover=0;
    for (let i=0;i<mesh.distances.length;i++) {
      if (Math.abs(w[4*i]+w[4*i+1]+w[4*i+2]+w[4*i+3]-1)>1e-5) throw Error("Invalid soil mask");
      cover+=w[4*i+3];
    }
    return cover/mesh.distances.length;
  });
  expect(masks[0]).toBeGreaterThan(.005);
  expect(masks[1]).toBeGreaterThan(masks[0]+.15);
});

test("Norway wears snow on level ground and bare rock on its steep walls",()=>{
  const {land}=landscape("norway");
  const {weights:w,normal:n,distances:d}=land;
  const mean={flat:[0,0],steep:[0,0]};
  for (let i=0;i<d.length;i++) {
    expect(w![4*i]+w![4*i+1]+w![4*i+2]+w![4*i+3]).toBeCloseTo(1,4);
    const slope=Math.sqrt(1-n![3*i+1]**2)/n![3*i+1];
    const bin=slope<.3 ? mean.flat : slope>1.3 ? mean.steep : undefined;
    if (bin) { bin[0]+=w![4*i+1]; bin[1]++; }
  }
  expect(mean.steep[1]).toBeGreaterThan(20);
  expect(mean.flat[0]/mean.flat[1]).toBeLessThan(.02);
  expect(mean.steep[0]/mean.steep[1]).toBeGreaterThan(.9);
});

test("the planetary floor changes with the actual depth, mineral bands and fissures",()=>{
  const skin={layers:[{metres:16,texture:"soil"}]};
  for (const world of ["ocean","desert","lava","ice","alien","jungle"] as const) {
    const {sites,design}=landscape(world);
    const mesh=shapeTerrain(sites,design.generated,skin);
    const p=mesh.positions,d=mesh.distances,c=mesh.tint!;
    expect(c?.length).toBe(4*d.length);
    expect(mesh.weights).toBeUndefined();
    const region=planetField(design.generated);
    let a=0,b=0,n=0,m=0;
    for (let i=0;i<d.length;i++) {
      if (d[i]<55) continue;
      const zone=region(p[3*i],p[3*i+2]);
      if (world==="ocean") {
        if (d[i]>400) { b+=c[4*i+1]; m++; }
        if (d[i]<90) { a+=c[4*i+1]; n++; }
      } else if (world==="desert") {
        if (zone< -1.05) { a+=c[4*i+2]; n++; }
        if (zone>.15) { b+=c[4*i+2]; m++; }
      } else if (world==="lava") {
        if (Math.abs(zone)<.08) { a+=c[4*i]; n++; }
        if (Math.abs(zone)>.8) { b+=c[4*i]; m++; }
      }
    }
    if (world==="ocean" || world==="desert" || world==="lava") expect(a/n).toBeGreaterThan(b/m+35);
    const next=shapeTerrain(sites,{...design.generated,seed:10},skin);
    expect(next.tint).not.toEqual(c);
  }
});

test("Space follows both banks and the pit with a narrow deck, open beyond the shoulder",()=>{
  const straight=add(blank(),[{x:0,y:0},{x:350,y:0},{x:800,y:0}]);
  const banked=setLevel(setLevel(patch(straight,2,{bank:7}),1,0,0),2,0,30);
  const {sites,land,design}=landscape("space",banked,true);
  expect(sites.course?.pit).toBeDefined();
  const at=terrainSampler(land);
  expect(land.positions.every(Number.isFinite)).toBe(true);
  expect(sites.points.every(({h},i)=>land.positions[3*i+1]===Math.fround(h))).toBe(true);
  expect(at(135,-7)).not.toBeNull();
  expect(at(135,-40)).toBeNull();
  expect(at(135,0)).toBeNull();
  expect(land.distances.every(d=>d<=design.generated.width+.01)).toBe(true);
  expect(land.hull?.indices.length).toBeGreaterThan(0);
  const thick=shapeTerrain(sites,{...design.generated,blend:7});
  expect(thick.positions).toEqual(land.positions);
  expect(thick.hull?.position).not.toEqual(land.hull?.position);
});

test("the open gap between parallel decks survives the coarser inland grid on long routes",()=>{
  const stage=add(blank(),[[0,0],[4200,0],[4220,20],[4200,40],[1000,40],[1000,4200],[11500,10500]]
    .map(([x,y])=>({x,y})));
  const route=stage.nodes.slice(1).reduce((plan,_,i)=>applyCurve(plan,i,{kind:"line"}),stage);
  const {land}=landscape("space",route);
  const at=terrainSampler(land);
  for (let x=1200;x<=4000;x+=140) {
    expect(at(x,13)).not.toBeNull();
    expect(at(x,20)).toBeNull();
    expect(at(x,27)).not.toBeNull();
  }
});

test("no deck triangles span the open interior of a circuit with a pit straight",()=>{
  const loop=add({...blank(),closed:true},[[-310,170],[180,170],[300,80],[230,-35],[340,-170],
    [70,-220],[-50,-75],[-180,-130],[-335,-20]].map(([x,y])=>({x,y})));
  const {sites,land,design}=landscape("space",applyCurve(loop,0,{kind:"line"}),true);
  const {positions:p,triangles:t,bedStart}=land;
  let farthest=0;
  for (let i=0;i<bedStart;i+=3) {
    const a=3*t[i],b=3*t[i+1],c=3*t[i+2];
    const {d}=sites.nearest((p[a]+p[b]+p[c])/3,(p[a+2]+p[b+2]+p[c+2])/3);
    farthest=Math.max(farthest,d);
  }
  expect(farthest).toBeLessThan(design.generated.width+.2);
});

test("the inner lip also follows a tight corner where two offsets meet",()=>{
  const loop=add({...blank(),closed:true},[[0,0],[300,0],[500,150],[450,350],[300,200],[70,290],[0,70]]
    .map(([x,y])=>({x:x+320,y:y-320})));
  const plan=applyCurve(loop,0,{kind:"line"});
  const path=trace(plan),road=ribbon(plan,path,profile(plan,path));
  const generated={...worldDefaults("space"),width:15};
  const sites=terrainSites(road,15,{world:"space",...DEFAULT_DESIGN,generated});
  const at=terrainSampler(shapeTerrain(sites,generated));
  expect(sites.nearest(340.6,-298.44).d).toBeGreaterThan(16);
  expect(at(340.6,-298.44)).toBeNull();
});
