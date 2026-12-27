import {expect, test} from "bun:test";
import {makeCorner} from "./corners";
import {add, applyCurve, blank, patchSection, trace, type Layout} from "./layout";
import {profile, setLevel} from "./profile";
import {ribbon} from "./road";
import {problemText, ROWS, selectionInfo, trackInfo} from "./selectionInfo";

const plan3=()=>applyCurve(add(blank(),[{x:0,y:0},{x:100,y:0},{x:200,y:0},{x:300,y:100}]),1,{kind:"line"});
function info(plan:Layout,at:{point?:number;section?:number;level?:{node:number;t:number;h:number}}) {
  const road=trace(plan), elevation=profile(plan,road);
  const {title,rows}=selectionInfo({plan,road,elevation,surface:ribbon(plan,road,elevation),
    selectedNode:at.point ?? -1,section:at.section ?? -1,level:at.level ?? null});
  expect(rows.length).toBeLessThanOrEqual(ROWS);
  return {title,...Object.fromEntries(rows)} as Record<string,string>;
}

test("a section lists its size, place, bend, heights and grades",()=>{
  let plan=patchSection(plan3(),1,{width:8,bank:-3});
  plan=setLevel(setLevel(plan,1,0,0),2,0,4);
  expect(info(plan,{section:1})).toMatchObject({title:"Section 2 / 3",Length:"100 m",Position:"100 m – 200 m",Radius:"Straight",Turn:"0°",
    Height:"0 m → 4 m",Width:"8 m",Bank:"-3°"});
  expect(info(plan,{section:1})["Max climb"]).toMatch(/^\+\d+\.\d%$/);
  expect(info(plan,{section:1})["Max descent"]).toBe("0.0%");
  const arc=info(applyCurve(plan,1,{kind:"arc",sweep:-90}),{section:1});
  expect([arc.Radius,arc.Turn]).toEqual(["71 m","90° left"]);
  expect(info(applyCurve(plan,1,{kind:"spiral",sweep:90,ratio:2}),{section:1}).Radius).toMatch(/^\d+ m → \d+ m$/);
});

test("a gap, a point, a corner and a height mark have rows of their own",()=>{
  const plan=setLevel(plan3(),1,0,4);
  const gap={...plan,nodes:plan.nodes.map((n,i)=>i===1 ? {...n,gap:true as const} : n)};
  expect(info(gap,{section:1})).toMatchObject({title:"Gap 2 / 3",Length:"100 m",Width:"–","Max climb":"–"});
  expect(info(plan,{point:1})).toMatchObject({title:"Point 2",Position:"100 m",Height:"4 m",Width:"10 m",Bank:"0°"});
  expect(info(plan,{point:3}).Grade).toMatch(/^-?\+?\d+\.\d%$/);
  const lines=[0,1,2].reduce((p,i)=>applyCurve(p,i,{kind:"line"}),plan3());
  const kink=info(lines,{point:2});
  expect(kink.Kink).toBe("45°");
  const corner=info(makeCorner(lines,2)!,{point:2});
  expect(corner).toMatchObject({title:"Corner 3","Inside radius":"6 m",Turn:"45° right"});
  const mark=info(plan,{level:plan.levels[0]});
  expect(mark).toMatchObject({title:"Height mark",Position:"100 m",Height:"4 m"});
  expect(mark["Steepest before"]).toMatch(/^\+/);
  expect(mark["Steepest after"]).toMatch(/^-/);
});

test("without a selection the same rows stay, empty",()=>{
  const none=info(plan3(),{});
  expect(none.title).toBe("Selection");
  expect(Object.values(none).slice(1).every(v=>v==="–")).toBe(true);
  expect(Object.keys(none)).toEqual(["title",...Object.keys(info(plan3(),{section:0})).slice(1)]);
  expect(info(blank(),{}).title).toBe("Selection");
});

test("without a selection the panel reads out the whole track",()=>{
  const read=(plan:Layout)=>{
    const road=trace(plan), elevation=profile(plan,road);
    return Object.fromEntries(trackInfo({plan,surface:ribbon(plan,road,elevation)}));
  };
  let plan=patchSection(plan3(),1,{width:8});
  plan=setLevel(setLevel(plan,1,0,-2),3,0,4);
  expect(read(plan)).toMatchObject({Width:"8 – 10 m",Height:"-2 – 4 m"});
  // The end has no height of its own and returns to zero.
  expect(read(plan)["Climb / descent"]).toMatch(/^\+\d+\.\d \/ -\d+\.\d%$/);
  expect(read(plan).Sections).toBe(String(trace(plan).sections.length));
  expect(read(plan)["Tightest bend"]).toMatch(/^\d+ m$/);
  expect(read(blank())).toEqual({Length:"–",Sections:"–","Tightest bend":"–",Width:"–",Height:"–","Climb / descent":"–"});
  expect(read(applyCurve(add(blank(),[{x:0,y:0},{x:100,y:0}]),0,{kind:"line"}))).toMatchObject({Length:"100 m","Tightest bend":"Straight",Width:"10 m",Height:"0 m"});
});

test("the track and selection panels read a long imported band without spreading every row into a call",()=>{
  const plan=plan3(),road=trace(plan),elevation=profile(plan,road),surface=ribbon(plan,road,elevation);
  const first=surface.parts[0], row=first.rows[0];
  first.rows=[...Array<typeof row>(700000).fill(row), ...first.rows];
  expect(Object.fromEntries(trackInfo({plan,surface})).Width).toBe("10 m");
  expect(selectionInfo({plan,road,elevation,surface,selectedNode:-1,section:0,level:null}).title).toMatch(/Section/);
});

test("the selection and the list name the same problem, including the missing clearance and pit instructions",()=>{
  const plan=applyCurve(plan3(),2,{kind:"line"}), view={plan,road:trace(plan)};
  expect(problemText(view,{kind:"kink",point:2})).toBe("Kink of 45°");
  expect(problemText(view,{kind:"fold",section:1,t:.25})).toBe("The road folds");
  expect(problemText(view,{kind:"gap",section:0})).toBe("The road is missing here");
  const crossing={kind:"crossing" as const,section:2,other:0,t:.7,depth:0,missing:1.04,bridged:false,buried:false};
  expect(problemText(view,crossing)).toBe("Crosses itself");
  expect(problemText(view,{...crossing,bridged:true})).toBe("Bridge 1.1 m too low");
  expect(problemText(view,{...crossing,bridged:true,buried:true})).toBe("Tunnel 1.1 m too high");
  const text="Pit exit is not connected.";
  expect(problemText(view,{kind:"exit",section:0,t:.1,text})).toBe(text);
});
