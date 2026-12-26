import {expect,spyOn,test} from "bun:test";
import type {Band} from "../band";
import {encodePaving} from "../ground/pavingMask";
import {add,blank,type Layout,patch} from "../layout";
import {decode,encode,validate} from "../project";
import {freshTile} from "../sculpt/relief";
import {handoff,receive} from "./checked";
import {encodeTile,widthLimit} from "./map";
import {packRoad,readRoad} from "./road";

function drawing() {
  const shape={vertices:Float64Array.of(0,0,0, 0,1,-1.23, 1,0,0),
    indices:Uint32Array.of(0,1,2),grip:Uint8Array.of(1),
    picture:{uv:Float32Array.of(0,0,0,1,1,0),materials:Uint16Array.of(3)}};
  const rows=[0,5,10].map(x=>[x,0,120+x,null,8,0] as const);
  const surface=[packRoad(0,1,{...shape,paint:shape}),packRoad(1,2,shape)];
  const hidden={last:1,surface:[packRoad(0,1,shape)]};
  const plan=patch(add(blank(),[{x:0,y:0},{x:10,y:0}]),0,{curve:{kind:"band",rows,surface,
    trimmed:{end:{rows,direction:{x:1,y:0},hidden}}}});
  const tile=encodeTile({x:0,z:30,step:2,across:1,down:1,values:Float32Array.of(1,2,3,4),
    faces:Uint8Array.of(3),edges:new Float32Array(),triangles:new Uint32Array()});
  return {...plan,heightMap:{tiles:[tile],paving:[encodePaving(0,0,2,Uint8Array.of(255,0,0,0))!]}};
}
const piece=(plan:Layout)=>(plan.nodes[0].curve as Band).surface![0];

test("a worker moves the checked road buffers once, preserving the blueprint, its width and trimmed ends",()=>{
  const text=encode(drawing()),plan=decode(text),width=widthLimit(plan.heightMap!),road=readRoad(piece(plan));
  const {message,transfer}=handoff({layout:plan,installed:true});
  const data=structuredClone(message,{transfer});
  expect(road.vertices.byteLength).toBe(0);
  expect(road.indices.byteLength).toBe(0);
  expect(road.paint!.picture!.uv.byteLength).toBe(0);
  const unzip=spyOn(globalThis,"atob");
  try {
    const {layout,installed}=receive(data);
    expect(installed).toBe(true);
    expect(encode(validate({...layout}))).toBe(text);
    expect(widthLimit(layout.heightMap!)).toBe(width);
    expect(readRoad(piece(layout)).paint!.vertices[5]).toBe(-1.23);
    expect(unzip).not.toHaveBeenCalled();
    piece(layout).data="damaged";
    expect(()=>validate(layout)).toThrow();
  } finally { unzip.mockRestore(); }
});

test("hand drawings need no survey, and unread packets cannot claim checks in the file",()=>{
  const {message,transfer}=handoff({layout:blank()});
  expect(transfer).toHaveLength(0);
  expect(receive(structuredClone(message))).toEqual({layout:blank()});
  const forged={...drawing(),checks:{extent:[42],roads:[]}};
  forged.heightMap.paving=["damaged"];
  expect(()=>decode(encode(forged))).toThrow();
  const raw=handoff({layout:forged});
  expect(()=>validate(receive(structuredClone(raw.message)).layout)).toThrow();
});

test("an edited drawing keeps both the brush buffers and their packed bytes for immediate autosave",()=>{
  const edited=freshTile();
  edited.d[13]=3;
  edited.w[13]=255;
  const text=encode({...blank(),sculpt:{tiles:{"0,0":edited}}}),plan=decode(text);
  const {message,transfer}=handoff({layout:plan});
  const loaded=receive(structuredClone(message,{transfer})).layout;
  expect(plan.sculpt!.tiles["0,0"].d.byteLength).toBe(0);
  expect(plan.sculpt!.tiles["0,0"].w.byteLength).toBe(0);
  expect(loaded.sculpt!.tiles["0,0"]).toEqual(edited);
  const zip=spyOn(globalThis,"btoa");
  try {
    expect(encode(validate(loaded))).toBe(text);
    expect(zip).not.toHaveBeenCalled();
  } finally { zip.mockRestore(); }
});
