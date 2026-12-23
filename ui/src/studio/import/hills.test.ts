import {expect,test} from "bun:test";
import {DEFAULT_TERRAIN,reliefAt} from "../landscape";
import {hillsOf,type Box} from "./hills";

const road:Box[]=Array.from({length:100},(_,i)=>[i*4,i*4+4,-4,4]), settings={...DEFAULT_TERRAIN,width:120,blend:20};

test("a landform lies on finished land beside the road and runs out at its width",()=>{
  const at=hillsOf(settings,road,[])!;
  for (const x of [10,200,390]) for (const z of [-4,0,4,6]) expect(at(x,z)).toBe(0);
  expect(at(200,60)).toBeCloseTo(reliefAt(200,60,settings),3);
  for (const z of [-126,126,300]) expect(Math.abs(at(200,z))).toBeLessThan(.2);
  expect(hillsOf({...settings,form:"flat"},road,[])).toBeUndefined();
});

test("a landform leaves houses, other roads and water as they stand",()=>{
  const at=hillsOf(settings,road,[[190,210,50,65]])!;
  for (const x of [190,200,210]) for (const z of [50,57,65]) expect(at(x,z)).toBe(0);
  expect(at(100,60)).toBeCloseTo(reliefAt(100,60,settings),3);
});
