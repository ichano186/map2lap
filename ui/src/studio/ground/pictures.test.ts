import {expect,test} from "bun:test";
import type {Kit} from "../model";
import {DDS} from "../pictures";
import {attachPictures,groundImage,packPictures,pictureSet,type GroundImage} from "./pictures";
import {pictureBytes} from "../pictures";

const view:GroundImage={material:4,uv:[1/256,1/256,0,0],light:[.4,.6,.1,10]};
const photo=new Blob([Uint8Array.from({length:40},(_,i)=>i)],{type:DDS});
const id="1".repeat(64);

test("the road and the editable land share their source image without sharing the changed blocks",async()=>{
  const blob=packPictures({tiles:[view,null],sheets:{[groundImage(4)]:photo},patches:{4:Uint32Array.of(8,24,8)},details:[]});
  const kit:Kit={models:{},sheets:{}};
  await attachPictures(kit,id,async()=>blob);
  await attachPictures(kit,id,async()=>{throw new Error("reread unchanged pictures");});
  const picture=pictureSet(kit,id)!;
  expect(picture.tiles[0]?.uv).toEqual(view.uv);
  expect(picture.tiles[1]).toBeNull();
  const land=kit.sheets[picture.tiles[0]!.texture];
  expect(land.type).toBe(DDS);
  // Only the compact patch is attached. No copy of the large pixels exists until drawing.
  expect(await land.arrayBuffer()).toEqual(await photo.arrayBuffer());
  expect(new Uint8Array(await pictureBytes(land))).toEqual(Uint8Array.from({length:40},(_,i)=>i>=8&&i<16 ? i+16 : i));
  expect(await kit.sheets[groundImage(4)].arrayBuffer()).toEqual(await photo.arrayBuffer());
  expect(pictureSet(kit,undefined)).toBeUndefined();
  await attachPictures(kit);
  expect(Object.keys(kit.sheets)).toEqual([]);
});

test("unaffected land reuses its exact original image, including mipmaps",async()=>{
  const blob=packPictures({tiles:[view,view],sheets:{[groundImage(4)]:photo},patches:{},details:[]});
  const kit:Kit={models:{},sheets:{}};
  await attachPictures(kit,id,async()=>blob);
  expect(pictureSet(kit,id)!.tiles[1]?.texture).toBe(groundImage(4));
  expect(Object.keys(kit.sheets)).toHaveLength(1);
  expect(await kit.sheets[groundImage(4)].arrayBuffer()).toEqual(await photo.arrayBuffer());
});

test("broken picture references cannot silently replace the land",async()=>{
  const kit:Kit={models:{},sheets:{}};
  const blob=packPictures({tiles:[view],sheets:{},patches:{},details:[]});
  await expect(attachPictures(kit,id,async()=>blob)).rejects.toThrow("ground");
  expect(()=>pictureSet(kit,id)).toThrow("ground");
});
