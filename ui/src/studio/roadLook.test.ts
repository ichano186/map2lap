import {expect,test} from "bun:test";
import {trackScene,type Kit} from "./export/scene";
import {DEFAULT_DESIGN} from "./fastDesign";
import {worldDefaults} from "./landscape";
import {add,blank,trace,type Layout} from "./layout";
import {roadMesh,STRIPS} from "./pavement";
import {profile} from "./profile";
import {validate} from "./project";
import {ribbon} from "./road";
import {DEFAULT_LINES,linesOf,lineStrips,PAVES,roadTile,type RoadLines} from "./roadLook";

const road=(width=10):Layout=>({...add(blank(),[0,60,120,180].map((x,i)=>({x,y:i%2*30}))),width});
function deckOf(plan:Layout) {
  const path=trace(plan),surface=ribbon(plan,path,profile(plan,path));
  return roadMesh(surface);
}
const surfaces=Object.fromEntries(PAVES.map(key=>[key,{texture:"paving_"+key,normal:"paving_"+key+"_nm",metres:16,across:8}]));
const kit={models:{},sheets:{},surfaces,roads:{alpine:{texture:"alpine_road",metres:16},ocean:{texture:"cassette_road",metres:16,wet:true}}} as unknown as Kit;
const none:RoadLines={...DEFAULT_LINES,edge:"none",centre:"none"};

test("lines keep their width on a road of any width and lie close above it",()=>{
  for (const width of [6,10,18]) {
    const deck=deckOf(road(width)),[white]=lineStrips(deck,DEFAULT_LINES),{position:p,normal,indices}=white;
    const left=(x:number,z:number)=>{ // Distance to the nearest row's left edge along that row.
      let best=Infinity,at=0;
      for (let r=0;r<deck.stations.length;r++) {
        const a=3*r*(STRIPS+1),b=a+3*STRIPS,ux=(deck.position[b]-deck.position[a])/width,uz=(deck.position[b+2]-deck.position[a+2])/width;
        const off=(x-deck.position[a])*ux+(z-deck.position[a+2])*uz,away=Math.abs((x-deck.position[a])*uz-(z-deck.position[a+2])*ux);
        if (away<best) { best=away; at=off; }
      }
      return at;
    };
    // In a bend the outermost strip of the road is a few centimetres narrower or wider than the others.
    const wanted=[.18,.34,width/2-.08,width/2+.08,width-.34,width-.18],met=new Set<number>();
    for (let i=0;i<p.length/3;i++) {
      const at=left(p[3*i],p[3*i+2]),k=wanted.findIndex(v=>Math.abs(v-at)<.05);
      expect(k).toBeGreaterThanOrEqual(0);
      met.add(k);
    }
    expect(met.size).toBe(6);
    for (let i=0;i<normal.length;i+=3) expect(normal[i+1]).toBeGreaterThan(.9);
    // Facing up, and few faces where the road is straight.
    const [a,b,c]=[3*indices[0],3*indices[1],3*indices[2]];
    expect((p[b+2]-p[a+2])*(p[c]-p[a])-(p[b]-p[a])*(p[c+2]-p[a+2])).toBeGreaterThan(0);
    expect(indices.length/3).toBeLessThan(deck.indices.length/30);
  }
});

test("edge and centre are chosen apart, dashed or whole, white or yellow",()=>{
  const deck=deckOf(road()),area=(lines:RoadLines)=>lineStrips(deck,lines).map(({position:p,indices:t,material})=>{
    let sum=0;
    for (let i=0;i<t.length;i+=3) { const [a,b,c]=[3*t[i],3*t[i+1],3*t[i+2]]; sum+=Math.abs((p[b]-p[a])*(p[c+2]-p[a+2])-(p[b+2]-p[a+2])*(p[c]-p[a]))/2; }
    return [material.name,sum] as const;
  });
  expect(area(none)).toEqual([]);
  const [[name,whole]]=area({...none,centre:"solid"}),[[,dashed]]=area({...none,centre:"dashed"}),[[,double]]=area({...none,centre:"double"}),[[yellow]]=area({...none,edge:"solid",edgeColour:"yellow"});
  expect([name,yellow]).toEqual(["White line","Yellow line"]);
  expect(dashed/whole).toBeWithin(.28,.4);
  expect(double/whole).toBeCloseTo(2,1);
  expect(area({...DEFAULT_LINES,centreColour:"yellow"}).map(([key])=>key)).toEqual(["White line","Yellow line"]);
});

test("the author's paving takes the place of a design's, which stays without a choice",()=>{
  const alpine={world:"alpine",...DEFAULT_DESIGN,generated:worldDefaults("alpine")} as const,ocean={...alpine,world:"ocean",generated:worldDefaults("ocean")} as const;
  expect(roadTile(kit,undefined,undefined)?.texture).toBe("paving_asphalt");
  expect(roadTile(kit,alpine,undefined)?.texture).toBe("alpine_road");
  expect(roadTile(kit,alpine,{lines:none})?.texture).toBe("alpine_road");
  expect(roadTile(kit,ocean,{surface:"setts"})).toMatchObject({texture:"paving_setts",wet:true});
  expect(roadTile(kit,undefined,{surface:"dark",colour:"#804020"})?.dye?.colour).toEqual([128,64,32]);
  expect(roadTile({},undefined,undefined)).toBeUndefined();
});

test("the export lays the scan in metres and the lines as paint without grip of their own",()=>{
  const meshes=(plan:Layout)=>trackScene({...plan,looks:{gate:"none",pit:"none"}},kit,2,"ac").meshes,find=(plan:Layout,name:string)=>meshes(plan).find(m=>m.name===name);
  const wide={...road(16),paving:{surface:"concrete"} as const},[{uv,material}]=find(wide,"Road")!.parts;
  // Two repeats of eight metres across, with a seam of the scan in the middle of the road.
  expect(uv[2*STRIPS]-uv[0]).toBeCloseTo(2,2);
  expect(material).toMatchObject({name:"Asphalt",texture:"paving_concrete",normalMap:"paving_concrete_nm"});
  expect(find(wide,"road_lines")!.collision).toBe(false);
  expect(find(wide,"road_lines")!.surface).toBeUndefined();
  expect(find({...road(),paving:{lines:none}},"road_lines")).toBeUndefined();
  expect(find({...road(),paving:{surface:"dark",colour:"#804020"}},"Road")!.parts[0].material).toMatchObject({texture:"paving_dark_dyed_804020",source:"paving_dark"});
});

test("cobbles, gravel and dirt have no lines until the author wants them",()=>{
  for (const surface of ["setts","gravel","dirt"] as const) expect(linesOf({surface})).toMatchObject({edge:"none",centre:"none"});
  expect(linesOf({surface:"gravel",lines:DEFAULT_LINES})).toEqual(DEFAULT_LINES);
  for (const look of [undefined,{},{surface:"concrete"}] as const) expect(linesOf(look)).toEqual(DEFAULT_LINES);
});

test("files carry the paving",()=>{
  const plan={...road(),paving:{surface:"setts",colour:"#a0b0c0",lines:DEFAULT_LINES}} as Layout;
  expect(validate(JSON.parse(JSON.stringify(plan))).paving).toEqual(plan.paving!);
  for (const bad of [null,{surface:"ice"},{surface:"dark",colour:"red"},{lines:{...DEFAULT_LINES,edge:"wavy"}},{lines:{edge:"solid"}}]) expect(()=>validate({...road(),paving:bad} as unknown as Layout)).toThrow(/valid Track Studio/);
});
