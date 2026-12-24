import {expect,test} from "bun:test";
import {DEFAULT_DESIGN} from "./fastDesign";
import {trackScene} from "./export/scene";
import {FRINGE,frayed,INNER} from "./fringe";
import {worldDefaults} from "./landscape";
import {add,blank,trace,type Layout} from "./layout";
import {profile} from "./profile";
import {ribbon} from "./road";
import {shapeTerrain,terrainSites} from "./terrain";
import {spotsOf,type FreeStroke} from "./brush/strokes";

const road=add(blank(),[0,50,100,200].map(x=>({x,y:0})));
const runoff=(fill:string,y=-30):Layout=>({...road,strokes:[{kind:"free",layer:"runoff",fill,width:12,spots:spotsOf(road,trace(road),[{x:60,y},{x:120,y:y-4}],10)} as FreeStroke]});
const hills={form:"hills" as const,seed:3,width:160,relief:20,scale:90,blend:20};
function shaped(plan:Layout) {
  const path=trace(plan);
  return shapeTerrain(terrainSites(ribbon(plan,path,profile(plan,path)),hills.width),hills,{layers:[],base:{texture:"lawn",metres:3}});
}
const built=(plan:Layout)=>shaped(plan).verges;

test("the light goes on without a line from the runoff to the ground beside it",()=>{
  const {positions:p,normal:n,verges}=shaped(runoff("gravel")),key=(q:Float32Array,i:number)=>[q[3*i],q[3*i+1],q[3*i+2]].join();
  const land=new Map(Array.from({length:p.length/3},(_,i)=>[key(p,i),[...n!.subarray(3*i,3*i+3)]]));
  const [{position,normal}]=verges.find(m=>m.name==="painted_gravel")!.parts;
  for (let i=0;i<position.length/3;i++) expect([...normal.subarray(3*i,3*i+3)]).toEqual(land.get(key(position,i))!);
});

test("loose runoff frays out over the ground beside it, close above it, and asphalt only a little",()=>{
  for (const [fill,width] of Object.entries(FRINGE)) {
    const verges=built(runoff(fill)),mesh=verges.find(m=>m.name==="fringe_"+fill)!,[{position:p,normal,uv,indices,material}]=mesh.parts;
    // It has no grip of its own.
    expect([mesh.surface,mesh.collision,mesh.paintable,material.transparent]).toEqual([undefined,false,undefined,true]);
    const edge=verges.find(m=>m.name==="painted_"+fill)!.parts[0].position;
    let far=0;
    for (let i=0;i<uv.length/2;i++) {
      let near=Infinity,h=0;
      for (let k=0;k<edge.length;k+=3) { const d=Math.hypot(edge[k]-p[3*i],edge[k+2]-p[3*i+2]); if (d<near) { near=d; h=edge[k+1]; } }
      far=Math.max(far,near);
      expect(Math.abs(p[3*i+1]-h)).toBeLessThan(1);
      expect(normal[3*i+1]).toBeGreaterThan(.5);
    }
    // The strip lies outside, but for its first few centimetres.
    const {indices:own}=verges.find(m=>m.name==="painted_"+fill)!.parts[0];
    const inside=(x:number,z:number)=>{
      for (let f=0;f<own.length;f+=3) {
        const [a,b,c]=[3*own[f],3*own[f+1],3*own[f+2]],side=(i:number,j:number)=>Math.sign((edge[j]-edge[i])*(z-edge[i+2])-(edge[j+2]-edge[i+2])*(x-edge[i]));
        if (side(a,b)===side(b,c) && side(b,c)===side(c,a)) return true;
      }
      return false;
    };
    let outer=0,wrong=0;
    for (let i=3;i<uv.length/2;i+=4) { outer++; if (inside(p[3*i],p[3*i+2])) wrong++; }
    expect(wrong/outer).toBeLessThan(.02);
    expect(far).toBeWithin(width*.6,width+1.5);
    expect(indices.length).toBeGreaterThan(300);
  }
});

test("the picture of the fringe keeps the scan and ends ragged inside its strip",()=>{
  const width=1.4,scan={data:new Uint8ClampedArray(64*64*4).fill(120),width:64,height:64};
  const {data,width:w,height:h}=frayed(scan,{width,metres:[2,2]});
  expect([w%4,h%4]).toEqual([0,0]);
  const alpha=(i:number,j:number)=>data[4*(j*w+i)+3],ends=new Set<number>();
  for (let j=0;j<h;j++) {
    expect([alpha(w-1,j),data[4*(j*w+w-1)]]).toEqual([0,120]);
    // Full where the runoff itself ends.
    expect(alpha(Math.round(INNER/(INNER+width)*w),j)).toBeGreaterThan(200);
    let i=w-1;
    while (alpha(i,j)<128) i--;
    ends.add(i);
  }
  expect(ends.size).toBeGreaterThan(5);
});

test("paint on the ground takes the fringe away in AC, and a deck in space has none",()=>{
  const kit={models:{},sheets:{}},plan={...runoff("gravel"),looks:{gate:"none",pit:"none"},terrain:{...hills}} as unknown as Layout,id="a".repeat(64);
  const faces=(p:Layout,paints={})=>trackScene(p,{...kit,paints},2,"ac").meshes.find(m=>m.name==="fringe_gravel")?.parts[0].indices.length ?? 0;
  const bare=faces(plan),painted=faces({...plan,ground:[{texture:id,size:20,strength:1,soft:0,path:[[60,-30]]}]},{[id]:{colour:new Blob(),repeat:[4,4]}});
  expect(painted).toBeWithin(1,bare-1);
  const near=runoff("gravel",-10),settings=worldDefaults("space"),path=trace(near),sites=terrainSites(ribbon(near,path,profile(near,path)),settings.width,{world:"space",...DEFAULT_DESIGN,generated:settings});
  expect(shapeTerrain(sites,settings).verges.map(m=>m.name).filter(name=>/^(fringe|painted)_/.test(name))).toEqual(["painted_gravel"]);
});
