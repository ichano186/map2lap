import {expect,test} from "bun:test";
import {DEFAULT_DESIGN} from "../fastDesign";
import {packResource,unpackResource} from "../files/resources";
import {groundImage} from "../ground/pictures";
import {attachRoad} from "../measured/roadPictures";
import type {Kit} from "../model";
import {DEFAULT_LINES,roadTile,visibleLines} from "../roadLook";
import type {TrackSource} from "./files";
import type {Kn5,Kn5Material} from "./kn5Read";
import {roadPictures} from "./roadPictures";
const design={...DEFAULT_DESIGN,world:"alpine" as const};

test("the current line controls apply before another terrain job, including after Undo",()=>{
  const tile={texture:"street",metres:12,pictures:[{name:"Paint"}]};
  expect(visibleLines(tile,undefined)).toBeUndefined();
  const lines={...DEFAULT_LINES,centre:"double" as const};
  expect(visibleLines(tile,{lines})).toEqual(lines);
  expect(visibleLines({...tile,lines},undefined)).toBeUndefined();
  expect(visibleLines(tile,undefined,{plain:false,left:1,wide:3})).toEqual(DEFAULT_LINES);
  expect(visibleLines({texture:"asphalt",metres:12,lines:DEFAULT_LINES},{lines})).toEqual(lines);
  expect(visibleLines({texture:"design",metres:12,span:[1,2],lines:DEFAULT_LINES},{lines})).toEqual(DEFAULT_LINES);
});

function sourceOf() {
  const source:TrackSource={name:"drawing",files:new Map([["drawing.kn5",new Blob(["originalDDS-image"])]]),objects:{},handedOn:new Set()};
  const material=(name:string,diffuse:string):Kn5Material=>({name,diffuse,shader:"ksPerPixel",blend:0,depth:0,alphaTest:false,
    props:[{name:"ksDiffuse",values:[.3]}],maps:[{name:"txDiffuse",slot:0,texture:diffuse}]});
  const kn:Kn5={root:"base",body:new ArrayBuffer(0),bodyAt:0,meshes:[],points:[],
    textures:[{name:"source.dds",at:0,size:8},{name:"marking.dds",at:8,size:9}],
    materials:[material("ground_-1_4","source.dds"),material("paint","marking.dds")]};
  const pictures=roadPictures(source,kn);
  expect(pictures.material(0)).toBe(1);
  expect(pictures.material(1)).toBe(2);
  expect(pictures.material(0)).toBe(1);
  return pictures.finish();
}

test("the palette references unedited pavement pixels once and embeds only its own small sheets",async()=>{
  const pack=(await sourceOf())!,{parts}=await unpackResource(pack);
  expect(parts).toHaveLength(1);
  expect(await parts[0].text()).toBe("DDS-image");
  const kit:Kit={models:{},sheets:{[groundImage(0)]:new Blob(["original"])},
    surfaces:{asphalt:{texture:"plain",metres:16},setts:{texture:"stone",metres:5}}};
  const id="a".repeat(64),open=async()=>pack;
  await attachRoad(kit,id,undefined,undefined,open);
  const first=roadTile(kit,undefined,undefined)!;
  expect(first.pictures).toHaveLength(2);
  expect(first.pictures![0].texture).toBe(groundImage(0));
  expect(first.pictures![0].light?.[1]).toBe(.3);
  expect(first.pictures![0].name).not.toContain("ground_");
  expect(first.lines).toBeUndefined();
  expect(await kit.sheets[first.pictures![1].texture!].text()).toBe("DDS-image");
  expect(roadTile(kit,design,undefined)?.pictures).toBeUndefined();
  expect(roadTile(kit,undefined,{surface:"setts"})?.texture).toBe("stone");
  expect(roadTile(kit,undefined,{surface:"setts"})?.pictures).toBeUndefined();
  expect(roadTile(kit,undefined,{lines:DEFAULT_LINES})?.lines).toEqual(DEFAULT_LINES);
  await attachRoad(kit,id,design,undefined,open);
  await attachRoad(kit,id,undefined,undefined,open);
  expect(roadTile(kit,undefined,undefined)).toEqual(first);
  await attachRoad(kit,undefined);
  expect(roadTile(kit,undefined,undefined)?.pictures).toBeUndefined();
  expect(Object.keys(kit.sheets)).toEqual([groundImage(0)]);
});

test("the same palette falls back to normal Studio asphalt when the optional ground pictures were left out",async()=>{
  const kit:Kit={models:{},sheets:{},surfaces:{asphalt:{texture:"plain",metres:16}}},pack=(await sourceOf())!;
  await attachRoad(kit,"a",undefined,undefined,async()=>pack);
  expect(roadTile(kit,undefined,undefined)).toMatchObject({texture:"plain",lines:DEFAULT_LINES});
  expect(roadTile(kit,undefined,undefined)?.pictures).toBeUndefined();
  kit.sheets[groundImage(0)]=new Blob(["original"]);
  expect(roadTile(kit,undefined,undefined)?.pictures).toHaveLength(2);
  delete kit.sheets[groundImage(0)];
  expect(roadTile(kit,undefined,undefined)?.pictures).toBeUndefined();
});

test("a paint pack with an unknown texture key fails clearly",async()=>{
  const kit:Kit={models:{},sheets:{}};
  const bad=packResource({format:"road",version:1,paints:[{name:"path",texture:"../tile"}],sheets:[]},[]);
  await expect(attachRoad(kit,"b",undefined,undefined,async()=>bad)).rejects.toThrow();
});
