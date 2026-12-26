import {expect,test} from "bun:test";
import type {Paint,Part} from "../model";
import {readKn5} from "../import/kn5Read";
import {kn5,shader} from "./kn5";
import {finishes} from "./textures";

const wall:Paint={name:"fac_07_1",texture:"project/private/detail",normalMap:"project/private/relief",cutout:true,
  alphaRef:.23,light:[.24,.32,.06,21],facade:{chip:"project/private/chip",matte:"project/private/surface",tint:[.2,.6,.5]}};
const part=(material:Paint):Part=>({material,indices:Uint32Array.of(0,1,2),position:Float32Array.of(0,0,0,1,0,0,1,1,0),
  normal:Float32Array.of(0,0,1,0,0,1,0,0,1),uv:Float32Array.of(0,0,1,0,1,1)});
const bytes=(i:number)=>Uint8Array.of(68,68,83,32,i);
const sheets=Object.fromEntries(["detail","relief","chip","surface"].map((key,i)=>["project/private/"+key,
  new Blob([bytes(i)],{type:"image/vnd-ms.dds"})]));

test("the AC material preserves the authored lighting, facade chip, normal, tint and detail",()=>{
  const result=shader(wall);
  expect(result.name).toBe("ksPerPixelMultiMap");
  expect(result.maps).toEqual({txDiffuse:wall.facade!.chip,txNormal:wall.normalMap!,txMaps:wall.facade!.matte,txDetail:wall.texture!});
  expect(result.props).toMatchObject({ksAmbient:.24,ksDiffuse:.32,ksSpecular:.06,ksSpecularEXP:21,ksAlphaRef:.23,
    useDetail:1,detailUVMultiplier:1,studioFacadeTint:[0,0,0,.2,.6,.5]});
});

test("AC receives the original DDS bytes with only Studio names, even on a copied model",async()=>{
  const parts=[part(wall),part({name:"lamp_glass",texture:wall.texture,night:{kind:"lamp"},light:[.43,.27,.05,20]})];
  const images=await finishes(parts,{sheets},true);
  expect(images.size).toBe(4);
  expect(images.get(wall.texture!)).toEqual(bytes(0));
  const result=new Blob([kn5([{name:"nocol_studio_0",parts}],images)]);
  const {textures,materials}=await readKn5(result);
  expect(textures).toHaveLength(4);
  expect(new Set(textures.map(t=>t.name)).size).toBe(4);
  for (const {name} of textures) expect(name).toMatch(/^studio_[a-z0-9_]+\.dds$/);
  for (const {name} of materials) expect(name).not.toMatch(/fac_|lamp_glass|private/);
  const channel=materials[0].maps.find(m=>m.name==="txDetail")!;
  const image=textures.find(t=>t.name===channel.texture)!;
  expect(new Uint8Array(await result.slice(image.at,image.at+image.size).arrayBuffer())).toEqual(bytes(0));
  expect(materials[1].props.find(p=>p.name==="ksAmbient")!.values[0]).toBeCloseTo(.43);
});

test("ordinary Studio materials retain their normal lighting and file names",async()=>{
  const material={name:"Bench",texture:"oak"};
  const result=new Blob([kn5([{name:"nocol_studio_1",parts:[part(material)]}],new Map([["oak",bytes(4)]]))]);
  const {textures,materials}=await readKn5(result);
  expect(textures[0].name).toBe("studio_oak.dds");
  expect(materials[0].name).toBe("studio_0_Bench");
  expect(materials[0].props.find(p=>p.name==="ksDiffuse")!.values[0]).toBeCloseTo(.27);
});

test("untouched PNG model sheets keep even the transparent texels",async()=>{
  const data=Uint8Array.of(137,80,78,71,13,10,26,10);
  const pictures={sheets:{tile:new Blob([data],{type:"image/png"})}};
  for (const ac of [true,false]) {
    const images=await finishes([part({name:"Leaves",texture:"tile",cutout:true})],pictures,ac);
    expect(images.get("tile")).toEqual(data);
  }
});

test("road and terrain pictures use local KN5 slots even when the Blueprint omits ground sheets",async()=>{
  const keys=["survey_picture_182","street_image_0","survey_land_182","survey_detail_4","street_blocks_182","project/local/snow"];
  const images=new Map(keys.map((key,i)=>[key,bytes(i)]));
  const parts=[...keys,keys[0]].map(texture=>part({name:"Street",texture}));
  const result=new Blob([kn5([{name:"1ROAD_studio",parts}],images)]);
  const {textures,materials}=await readKn5(result);
  expect(textures).toHaveLength(keys.length);
  for (const [i,t] of textures.entries()) {
    expect(t.name).toBe("studio_sheet_"+i+".dds");
    expect(new Uint8Array(await result.slice(t.at,t.at+t.size).arrayBuffer())).toEqual(bytes(i));
  }
  expect(materials.map(m=>m.maps[0].texture)).toEqual([...textures,textures[0]].map(t=>t.name));
  expect(materials.map(m=>m.name)).toEqual(parts.map((_,i)=>"studio_"+i+"_Material"));
});

test("a public kit sheet and a numbered project sheet cannot alias",async()=>{
  const keys=["project/own/oak","sheet_0"];
  const images=new Map(keys.map((key,i)=>[key,bytes(i)]));
  const parts=keys.map(texture=>part({name:"Bench",texture}));
  const result=new Blob([kn5([{name:"nocol_studio_0",parts}],images)]);
  const {textures,materials}=await readKn5(result);
  expect(textures[1].name).toBe("studio_sheet_0.dds");
  expect(textures[0].name).not.toBe(textures[1].name);
  expect(materials.map(m=>m.maps[0].texture)).toEqual(textures.map(t=>t.name));
});

test("the track and its model bank number their private sheets together",async()=>{
  const keys=["project/house/a","project/street/b","project/street/c"];
  const images=new Map(keys.map((key,i)=>[key,bytes(i)]));
  const bank=async (order:number[])=>{
    const parts=order.map(i=>part({name:"private",texture:keys[i]}));
    const {textures,materials}=await readKn5(new Blob([kn5([{name:"nocol_studio_0",parts}],images)]));
    expect(materials.map(m=>m.name)).toEqual(order.map((_,i)=>"studio_"+i+"_Material"));
    return textures.map(t=>t.name);
  };
  const [terrain,shared]=await bank([1,2]),[other,again]=await bank([0,2]);
  expect(terrain).not.toBe(other);
  expect(shared).toBe(again);
});

test("the same sheet used on the course and a side street is stored once",async()=>{
  const keys=["street_image_1","survey_detail_19","survey_detail_20"];
  const first=Uint8Array.of(...bytes(1),2,3),different=first.slice();
  different[4]++;
  const images=new Map([[keys[0],first],[keys[1],first.slice()],[keys[2],different]]);
  const parts=keys.map(texture=>part({name:"Paint",texture}));
  const result=new Blob([kn5([{name:"nocol_road_lines",parts}],images)]);
  const {textures,materials}=await readKn5(result);
  expect(textures).toHaveLength(2);
  expect(materials.map(m=>m.maps[0].texture)).toEqual([textures[0].name,textures[0].name,textures[1].name]);
});
