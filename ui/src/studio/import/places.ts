import type {ObjectList} from "../../editor/scene/inspect";

/** Where something lies after an edit, or null when it stayed. at: the place whose shift it takes, its own unless it hangs on a building. */
export type Carry=(place:readonly number[],at?:readonly [number,number])=>number[]|null;
type AnchorOf=(x:number,z:number)=>readonly [number,number];
/** Placement scripts hold a number, nine turns, then the place. */
const PLACE=10, ROWS="local placements = [[\n";
const round=(p:number[],digits:number)=>p.map(v=>Number(v.toFixed(digits)));

/** A TreeFX list with every tree at its new place. Lines that stay keep their bytes. Pure. */
export function carryTrees(text:string,carry:Carry) {
  return text.replace(/pos=([-\d.]+), ([-\d.]+), ([-\d.]+)/g,(all,x,y,z)=>{
    const to=carry([+x,+y,+z]);
    return to ? "pos="+to.map(v=>v.toFixed(2)).join(", ") : all;
  });
}

/** A script that places parked cars, windows or scenery. The script itself stays as it is. Pure. */
export function carryRows(text:string,carry:Carry,anchorOf:AnchorOf) {
  const end=text.indexOf("\n]]\n");
  if (!text.startsWith(ROWS) || end<0) return text;
  const rows=text.slice(ROWS.length,end).split("\n").map(line=>{
    const row=line.trim().split(/\s+/), place=row.slice(PLACE,PLACE+3).map(Number), to=carry(place,anchorOf(place[0],place[2]));
    if (to) row.splice(PLACE,3,...round(to,4).map(String));
    return to ? row.join(" ") : line;
  });
  return ROWS+rows.join("\n")+text.slice(end);
}

interface Listed extends ObjectList {details?:{footprint?:number[][]}[]}
/** The build's list of single objects and TreeFX trees. A house keeps its corners below it. anchors: by tile, the place each object moves with. Pure. */
export function carryObjects(text:string,carry:Carry,anchors:Record<string,([number,number]|null)[]>) {
  const list=JSON.parse(text) as {objects:Record<string,Listed>; treefx?:{trees:Record<string,{pos:number[]}>}};
  let moved=false;
  for (const [tile,{at,details}] of Object.entries(list.objects)) at.forEach((place,k)=>{
    const anchor=anchors[tile]?.[k] ?? undefined, to=carry(place,anchor);
    if (!to) return;
    moved=true;
    at[k]=round(to,3) as typeof place;
    const detail=details?.[k];
    if (detail?.footprint) detail.footprint=detail.footprint.map(([x,z])=>{
      const corner=carry([x,0,z],anchor);
      return corner ? round([corner[0],corner[2]],3) : [x,z];
    });
  });
  for (const tree of Object.values(list.treefx?.trees ?? {})) {
    const to=carry(tree.pos);
    if (to) { tree.pos=round(to,2); moved=true; }
  }
  return moved ? JSON.stringify(list) : text;
}

/** The Editor's list of placed models. Pure. */
export function carryModels(text:string,carry:Carry,anchorOf:AnchorOf) {
  const record=JSON.parse(text) as {models?:{at:number[]}[]};
  let moved=false;
  for (const model of record.models ?? []) {
    const to=carry(model.at,anchorOf(model.at[0],model.at[2]));
    if (to) { model.at=to; moved=true; }
  }
  return moved ? JSON.stringify(record) : text;
}
