import {expect, test} from "bun:test";
import {add, blank, trace} from "../layout";
import {cardOf, Kept, shelve, unnamed, type Card} from "./kept";

const drawn = () => add(blank(),[{x:0,y:0},{x:300,y:0},{x:300,y:200}]);
const A = "a".repeat(32), B = "b".repeat(32);

test("only a drawing with changes since the last Save has something to lose", () => {
  const kept = new Kept(), empty = blank(), first = drawn(), second = add(first,[{x:0,y:200}]);
  kept.start(empty);
  expect(kept.unsaved(empty)).toBe(false);
  kept.follow(empty,first);
  expect(kept.unsaved(first)).toBe(true);
  kept.saved(first,A);
  expect(kept.unsaved(first)).toBe(false);
  kept.follow(first,second);
  expect(kept.unsaved(second)).toBe(true);
  expect(kept.idOf(second)).toBe(A);
  kept.saved(second,A);
  // Undo returns to the first drawing. The stored one is the second by now.
  expect(kept.unsaved(first)).toBe(true);
  expect(kept.idOf(first)).toBe(A);
});

test("undo after New returns to the layout with the file it belongs to", () => {
  const kept = new Kept(), first = drawn(), next = blank();
  kept.start(first);
  kept.saved(first,A);
  kept.start(next);
  expect(kept.idOf(next)).toBeNull();
  expect(kept.idOf(first)).toBe(A);
  expect(kept.unsaved(first)).toBe(false);
});

test("an opened file or track is not lost before it is changed, a generated track is", () => {
  const kept = new Kept(), opened = drawn(), generated = drawn();
  kept.start(opened,{id:null,clean:true});
  expect(kept.unsaved(opened)).toBe(false);
  const changed = {...opened,width:12};
  kept.follow(opened,changed);
  expect(kept.unsaved(changed)).toBe(true);
  kept.start(generated);
  expect(kept.unsaved(generated)).toBe(true);
});

test("a deleted layout is unsaved again, and saving brings it back under its id", () => {
  const kept = new Kept(), plan = drawn(), other = drawn();
  kept.start(plan,{id:A,clean:true});
  kept.start(other,{id:B,clean:true});
  kept.deleted(A);
  expect(kept.unsaved(plan)).toBe(true);
  expect(kept.unsaved(other)).toBe(false);
  expect(kept.idOf(plan)).toBe(A);
});

test("the state survives a reload, and a damaged note counts as unsaved", () => {
  const kept = new Kept(), plan = drawn();
  kept.start(plan,{id:A,clean:true});
  expect(Kept.read(kept.note(plan))).toEqual({id:A,clean:true,track:null});
  kept.installed(plan,"m2l_studio_hill");
  expect(Kept.read(kept.note(plan))).toEqual({id:A,clean:true,track:"m2l_studio_hill"});
  kept.follow(plan,{...plan,width:12});
  for (const text of [null,"","{","null",'{"id":"../x","clean":true}','{"id":5}']) expect(Kept.read(text)).toEqual({id:null,clean:false,track:null});
  // The note of a Map2Lap that did not know the track yet.
  expect(Kept.read(JSON.stringify({id:A,clean:true}))).toEqual({id:A,clean:true,track:null});
});

test("a new version goes to the track of the layout, also from edits made while the first one was built", () => {
  const kept = new Kept(), plan = drawn(), later = {...plan,width:12};
  kept.start(plan);
  kept.follow(plan,later);
  kept.installed(plan,"m2l_studio_hill");
  expect(kept.trackOf(later)).toBe("m2l_studio_hill");
  kept.saved(later,A);
  kept.start(later,{id:A,clean:true,track:"m2l_studio_hill"});
  expect(kept.trackOf(later)).toBe("m2l_studio_hill");
});

test("adding a new track leaves the saved layout to the track that was there before", () => {
  const kept = new Kept(), plan = drawn();
  kept.start(plan,{id:A,clean:true,track:"m2l_studio_hill"});
  kept.installed(plan,"m2l_studio_hill_2",true);
  expect(kept.idOf(plan)).toBeNull();
  expect(kept.unsaved(plan)).toBe(true);
  expect(kept.trackOf(plan)).toBe("m2l_studio_hill_2");
  const again = drawn();
  kept.start(again,{id:A,clean:true,track:"m2l_studio_hill"});
  expect(kept.trackOf(again)).toBe("m2l_studio_hill");
  expect(kept.trackOf(plan)).toBe("m2l_studio_hill_2");
});

test("a new name reaches every step of the same drawing and no other one", () => {
  const kept = new Kept(), other = {...drawn(),name:"Pass"}, first = {...drawn(),name:"Hill"}, wider = {...first,width:12}, renamed = {...wider,name:"Summit"};
  kept.start(other);
  kept.start(first);
  kept.follow(first,wider);
  kept.follow(wider,renamed);
  const titled = kept.retitle(first,"Hill (2)");
  expect([other,first,wider,renamed].map(p=>titled(p).name)).toEqual(["Pass","Hill (2)","Hill (2)","Summit"]);
  expect(titled(wider)).toBe(titled(wider));
  expect(titled(wider).width).toBe(12);
  kept.installed(first,"m2l_studio_hill_2");
  expect(kept.trackOf(titled(wider))).toBe("m2l_studio_hill_2");
  expect(kept.retitle(first,"Hill")(first)).toBe(first);
});

test("the list shows a track once, as it was saved last, and says whether it is installed", () => {
  const card = (name:string,saved:number,more:Partial<Card>):Card => ({name,saved,closed:true,length_m:1,outline:[],...more});
  const listed = shelve({
    saved:[card("Hill",5,{id:A,track:"hill"}),card("Draft",9,{id:B}),card("Gone",1,{id:"c".repeat(32),track:"deleted"})],
    installed:[{...card("Hill",4,{track:"hill",replaceable:true}),group:"studio"},{...card("Pass",7,{track:"pass",replaceable:false}),group:"map2lap"}],
  });
  expect(listed.map(c=>[c.name,c.id ?? null,c.inGame])).toEqual([["Draft",B,false],["Pass",null,true],["Hill",A,true],["Gone","c".repeat(32),false]]);
  // What was saved in Studio stands there, whatever it was drawn from.
  expect(listed.map(c=>c.group)).toEqual(["studio","map2lap","studio","studio"]);
  // Changed in the Editor since, the installed track holds work that the saved drawing does not know.
  expect(shelve({saved:[card("Hill",5,{id:A,track:"hill"})],installed:[{...card("Hill",6,{track:"hill",replaceable:false}),group:"studio"}]}).map(c=>[c.id ?? null,c.inGame]))
    .toEqual([[null,true],[A,false]]);
});

test("a layout without a name of its own is asked for one", () => {
  expect(unnamed(blank())).toBe(true);
  expect(unnamed({...blank(),name:"  "})).toBe(true);
  expect(unnamed({...blank(),name:"Goldcrest"})).toBe(false);
});

test("the card holds a short outline of the whole road, also of a long one", () => {
  const nodes = Array.from({length:400},(_,i)=>({x:i*50,y:(i%2)*40})), plan = add({...blank(),name:"Long"},nodes);
  const card = cardOf(plan,trace(plan),20000.4,"m2l_studio_long");
  expect(card).toMatchObject({name:"Long",closed:false,length_m:20000,track:"m2l_studio_long"});
  expect(card.outline.length).toBeLessThanOrEqual(160);
  expect(card.outline[0]).toEqual([0,0]);
  expect(card.outline.at(-1)).toEqual([nodes.at(-1)!.x,nodes.at(-1)!.y]);
  expect(cardOf({...blank(),name:" "},trace(blank()),0,null)).toMatchObject({name:"Untitled track",outline:[],track:null});
});
