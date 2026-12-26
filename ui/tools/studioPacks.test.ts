import {expect,test} from "bun:test";
import {workerKit,type StudioPacks} from "../src/studio/workerKit";
import {joinPictures} from "../src/studio/offline";
import {splitKit,type Catalogue} from "./studioPacks";

const b64=(data:string|Uint8Array)=>Buffer.from(data).toString("base64");
const picture=(...bytes:number[])=>b64(Uint8Array.of(0xff,...bytes));

/** A small catalogue with the shape of tools/studio_scenery.py --export. */
function catalogue():Catalogue {
  return {
    models:{hut:{parts:["hut"]},barn:{parts:["barn"]},stand:{parts:["stand"]},pine:{parts:["pine"]}},
    sheets:{"0a1b":picture(1,2),wood:picture(3),alpine_soil:picture(4,5,6),alpine_nm:picture(7),copy:picture(3)},
    shells:{"tube:bay":[1]},ground:{alpine:{layers:[]}},roads:{alpine:{texture:"wood"}},surfaces:{asphalt:{texture:"wood"}},
    files:{"extension/map2lap_studio.lua":"-- studio"},version:"0.8.3",trackVersion:"0.7.5",
    effects:{assets:{aa:b64("-- a script with ümlauts\n"),bb:picture(9,9),cc:b64(Uint8Array.of(0,1,2))},worlds:{alpine:{config:"x",assets:{"a.lua":"aa","b.png":"bb","c.kn5":"cc"},surfaces:"aa"}}},
  };
}
const worlds={alpine:new Set(["hut","stand","pine"]),norway:new Set(["barn","stand"])};
const grounds={meadow:{colour:"alpine_soil",normal:"alpine_nm",repeat:[8,8] as [number,number]}};
const split=(c=catalogue())=>splitKit(c,worlds,grounds);
const names=(kit:ReturnType<typeof split>)=>[...kit.files.keys()].sort();

/** The kit as a worker reads it from the files that the page loads. */
async function read(kit:ReturnType<typeof split>) {
  const {index,models}=kit.sources, file=(name:string)=>new Blob([kit.files.get(name)!]);
  const {textures,sheets}=await joinPictures(JSON.parse(await file(index).text()).sheets,async name=>file(name));
  const worker=workerKit<Record<string,unknown> & {sheets:Record<string,Blob>}>();
  return worker({models:models.map(file),texts:new Blob([kit.texts.data]),textures,sheets} satisfies StudioPacks);
}

test("a worker puts the same catalogue together again",async ()=>{
  const kit=split(), {sheets,...rest}=await read(kit), {sheets:pictures,...want}=catalogue();
  expect(rest).toEqual(want as never);
  expect(Object.keys(sheets).sort()).toEqual(Object.keys(pictures).sort());
  for (const [name,data] of Object.entries(pictures)) {
    expect(sheets[name].type).toBe("image/webp");
    expect(Buffer.from(await sheets[name].arrayBuffer()).toString("base64")).toBe(data);
  }
  expect(kit.texts.name).toBe(kit.sources.texts);
});

test("each world has its own file and shares the models that several use",()=>{
  expect(names(split()).map(name=>name.replace(/-[a-z0-9]+\.\w+$/,""))).toEqual(
    ["index","parts","picture","picture","picture","picture","shared","world-alpine","world-norway"]);
});

test("a change of the code renews no asset",()=>{
  const before=split(), c=catalogue();
  c.version="0.8.4";
  c.trackVersion="0.8.4";
  c.files["extension/map2lap_studio.lua"]="-- changed";
  c.effects.assets={...c.effects.assets,dd:b64("-- another script")};
  c.effects.worlds.alpine={config:"y",assets:{"a.lua":"dd","b.png":"bb","c.kn5":"cc"},surfaces:"dd"} as never;
  const after=split(c);
  expect(names(after)).toEqual(names(before));
  expect(after.texts.name).not.toBe(before.texts.name);
});

test("another model renews its own file only, another picture itself and the index",()=>{
  const before=names(split()), changed=(change:(c:Catalogue)=>void)=>{
    const c=catalogue();
    change(c);
    const after=names(split(c));
    return after.filter(name=>!before.includes(name)).map(name=>name.replace(/-[a-z0-9]+\.\w+$/,""));
  };
  expect(changed(c=>{ c.models.stand={parts:["new stand"]}; })).toEqual(["shared"]);
  expect(changed(c=>{ c.models.barn={parts:["new barn"]}; })).toEqual(["world-norway"]);
  expect(changed(c=>{ c.sheets.wood=picture(8,8); })).toEqual(["index","picture"]);
});

test("the binary effects are assets and the texts belong to the code",()=>{
  const kit=split(), texts=JSON.parse(kit.texts.data);
  expect(Object.keys(texts.effects.assets)).toEqual(["aa"]);
  expect(texts.version).toBe("0.8.3");
});

test("a model that no world uses stops the build",()=>{
  const c=catalogue();
  c.models.lost={parts:[]};
  expect(()=>split(c)).toThrow("lost");
});

test("leaf masks add one small file and leave every model and picture byte-identical",async ()=>{
  const before=split(), cutouts={pine:{width:2,height:1,data:"packed"}};
  const after=split({...catalogue(),cutouts});
  expect(names(after).filter(name=>names(before).includes(name))).toEqual(names(before));
  expect(after.files.size).toBe(before.files.size+1);
  expect((await read(after)).cutouts).toEqual(cutouts);
  expect((await read(before)).cutouts).toBeUndefined();
});
