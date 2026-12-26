import {indexAt, mix, station, type Vec} from "./curves";
import type {Problem} from "./joints";
import {isLap} from "./layout";
import type {Ribbon} from "./road";

interface Patch {from:number; to:number}
export type MarkedPart=Ribbon["parts"][number] & {warnings?:Patch[]};
export type Drawing=Omit<Ribbon,"parts"> & {parts:MarkedPart[]};

// Show five metres of approach and exit. On a roundabout the two entries can be just a few car lengths apart.
const APPROACH=5;

/** A click can be one section away from a tight bend. Joined corners stay selectable. Pure. */
export function foldHere({road,plan,parts}:Ribbon,i:number,t:number) {
  const place=station(road.sections[i],t), lap=isLap(plan);
  let closest=Infinity, picked:{section:number;t:number;joined?:true}|null=null;
  for (let section=0;section<parts.length;section++) for (const fold of parts[section].foldsAt ?? []) {
    const gap=(s:number)=>Math.max(0,fold.from-s,s-fold.to);
    const away=lap ? Math.min(gap(place),gap(place-road.length),gap(place+road.length)) : gap(place);
    if (away<=APPROACH && away<closest) {
      closest=away;
      picked={section,t:fold.t,...fold.joined && {joined:true as const}};
    }
  }
  return picked;
}

/** Road distances for the two layout views. The highlight may straddle a section joint or the timing line.
 * Gaps and the start grid already have their own marks. Pure. */
export function markProblems(surface:Ribbon,issues:Problem[]):Drawing {
  const {road,plan,parts}=surface, {length,sections}=road;
  if (!issues.length || !length) return surface;
  const patches:Patch[][]=parts.map(()=>[]), lap=isLap(plan);
  const add=(a:number,b:number)=>{
    for (let i=indexAt(sections,a);i<sections.length && sections[i].s<b;i++) {
      const {s,length}=sections[i], from=Math.max(s,a), to=Math.min(s+length,b);
      if (from<to && !parts[i].gap) patches[i].push({from,to});
    }
  };
  const mark=(a:number,b=a)=>{
    const from=a-APPROACH,to=b+APPROACH;
    add(from,to);
    if (lap && from<0) add(from+length,length);
    if (lap && to>length) add(0,to-length);
  };
  for (const part of parts) for (const {from,to,joined} of part.foldsAt ?? []) if (!joined) mark(from,to);
  for (const issue of issues) {
    if (issue.kind==="kink") mark(sections[issue.point].s);
    if (issue.kind==="crossing") mark(station(sections[issue.section],issue.t));
  }
  return {...surface,parts:parts.map((part,i)=>{
    if (!patches[i].length) return part;
    const warnings:Patch[]=[];
    for (const patch of patches[i].sort((a,b)=>a.from-b.from)) {
      const last=warnings.at(-1);
      if (last && last.to>=patch.from) last.to=Math.max(last.to,patch.to);
      else warnings.push(patch);
    }
    return {...part,warnings};
  })};
}

/** The two visible edges clipped to each warning. Interpolate on the drawn chords so even a short
 * warning over a long straight ends exactly where it does in 3D. Pure. */
export function warningEdges({rows,warnings}:MarkedPart):[Vec[],Vec[]][] {
  return (warnings ?? []).map(({from,to})=>{
    const start=indexAt(rows,from), end=indexAt(rows,to);
    const side=(key:"left"|"right")=>{
      const at=(i:number,s:number)=>{
        const a=rows[i], b=rows[i+1];
        return !b || a.s===s ? a[key] : mix(a[key],b[key],(s-a.s)/(b.s-a.s));
      };
      return [at(start,from),...rows.slice(start+1,rows[end].s===to ? end : end+1).map(row=>row[key]),at(end,to)];
    };
    return [side("left"),side("right")];
  });
}
