import {expect, test} from "bun:test";
import {blank,add,type Layout} from "../layout";
import {freshTile,packRelief} from "../sculpt/relief";
import {update} from "./draft";

const first="1".repeat(32), second="2".repeat(32), note=JSON.stringify({id:null,track:null,clean:false});
const page=()=>add({...blank(),name:"Ridge"},[{x:0,y:0},{x:80,y:0}]);

async function lines(plan:Layout, before?:Layout) {
  const blob=await update({plan,note,revision:second},{plan:before,revision:before ? first : null});
  const [head,...rows]=(await blob.text()).slice(0,-1).split("\n");
  return {header:JSON.parse(head),rows};
}

test("a draft starts with the whole drawing and its origin in the same revision",async()=>{
  const plan=page(), {header,rows}=await lines(plan);
  expect(header).toMatchObject({base:null,revision:second,origin:JSON.parse(note),fields:{name:1,nodes:2}});
  expect(rows).toContain('name\t0\t"Ridge"');
  expect(rows.filter(l=>l.startsWith("nodes\t"))).toHaveLength(2);
  expect((await lines(plan,plan)).rows).toEqual([]);
});

test("preserving an unreadable draft always uploads a complete replacement on its known revision", async()=>{
  const plan=page();
  const data=await update({plan,note,revision:second},{plan,revision:first,preserve:true});
  const [head,...rows]=(await data.text()).trimEnd().split("\n");
  expect(JSON.parse(head)).toMatchObject({base:first,preserve:true});
  expect(rows).toEqual((await lines(plan)).rows);
});

test("one brush edit sends its changed tiles once, without resending the measured ground",async()=>{
  const a=freshTile(), b=freshTile(), c=freshTile();
  c.d[40]=4;
  const before={...page(),heightMap:{tiles:["x".repeat(2*1024**2)],labels:["west"]},sculpt:{tiles:{"0,0":a,"2,1":b}}};
  const {rows}=await lines(before);
  expect(rows).toContain('heightMap\tmeta\t{"labels":["west"]}');
  expect(rows.filter(l=>l.startsWith("heightMap\t0\t"))[0]).toHaveLength(2*1024**2+14);
  const plan={...before,sculpt:{tiles:{"0,0":a,"1,1":c}}};
  const delta=await lines(plan,before);
  expect(delta.header).toMatchObject({base:first,fields:{heightMap:1,sculpt:2}});
  expect(delta.rows.sort()).toEqual(['sculpt\t1,1\t"'+packRelief(plan.sculpt).tiles["1,1"]+'"','sculpt\t2,1\t']);
});

test("shorter ground lists and removed fields can be restored by undo without touching unrelated data",async()=>{
  const plan=page(), stroke={texture:"grass",size:5,strength:1,soft:.3,path:[[1,2]] as [number,number][]};
  const painted={...plan,ground:[stroke,stroke]};
  const trimmed={...painted,ground:[stroke]};
  const shorter=await lines(trimmed,painted);
  expect(shorter.header.fields.ground).toBe(1);
  expect(shorter.rows).toEqual([]);
  expect((await lines(plan,trimmed)).header.fields.ground).toBeUndefined();
  expect((await lines(painted,trimmed)).rows).toEqual(["ground\t1\t"+JSON.stringify(stroke)]);
});

test("moving an object resends only that row, editing a strip resends only that stroke",async()=>{
  const models=[{id:"map2lap/grass",name:"Grass"}], chip=[1,0,45,20,0,0,1] as const;
  const before:Layout={...page(),objects:{models,rows:[[...chip],[2,0,10,30,0,0,1]]},cleared:[[1,2],[3,4]],
    strokes:[{kind:"free",spots:[{node:1,t:.5,along:0,off:2}],layer:"runoff",fill:"grass",width:2}]};
  const changed:Layout={...before,objects:{models,rows:[before.objects!.rows[0],[2,0,10,32,0,0,1]]},
    cleared:[...before.cleared!,[5,6]],strokes:[...before.strokes!,{...before.strokes![0],width:3}]};
  const {rows}=await lines(changed,before);
  expect(rows).toEqual(["objects\t1\t[2,0,10,32,0,0,1]","cleared\t2\t[5,6]","strokes\t1\t"+JSON.stringify(changed.strokes![1])]);
});
