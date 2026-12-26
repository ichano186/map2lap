import {distance, dot, minus, mix, right, unit, type Vec} from "../curves";
import {WIDTH} from "../layout";
import {STRIDE} from "./kn5Read";
import type {RoadMesh} from "./measuredRoad";
import type {projectRoute, Stretch} from "./roads";

type Project=ReturnType<typeof projectRoute>;
interface Corner extends Vec {h:number; across:Set<Corner>; adjacent:Set<Corner>}
export interface DeckRow extends Vec {s:number; h:number; width:number; slope:number; direction:Vec}
export interface Slab {from:number; to:number; corners:Set<string>}
export const cornerKey=(x:number,h:number,z:number)=>x+","+h+","+z;
const FLOATS=STRIDE/4;

/** The slab is split longitudinally into two strips whose centre vertices can have different UVs.
 * A transverse edge has constant V in the deck material. Join by position across strips and tile seams. Pure. */
function corners(meshes:readonly RoadMesh[]) {
  const all=new Map<string,Corner>();
  for (const {source,indices:t,vertices:v} of meshes) {
    // The wider junction pad belongs to several possible exits.
    if (!/^\d*ROAD_deck_/.test(source.name) || source.name.includes("_deck_junction_")) continue;
    const points:Corner[]=[];
    function point(i:number) {
      if (points[i]) return points[i];
      const x=v[i],h=v[i+1],y=v[i+2],key=cornerKey(x,h,y);
      let p=all.get(key);
      if (!p) all.set(key,p={x,y,h,across:new Set(),adjacent:new Set()});
      return points[i]=p;
    }
    for (let k=0;k<t.length;k+=3) for (let i=0;i<3;i++) {
      const a=t[k+i]*FLOATS, b=t[k+(i+1)%3]*FLOATS;
      const p=point(a),q=point(b);
      if (p===q) continue;
      p.adjacent.add(q); q.adjacent.add(p);
      if (v[a+7]===v[b+7] && v[a+6]!==v[b+6]) { p.across.add(q); q.across.add(p); }
    }
  }
  return all.values();
}

function connected(start:Corner,seen:Set<Corner>,axis:"adjacent"|"across") {
  const group=[start];
  seen.add(start);
  for (const p of group) for (const next of p[axis]) if (!seen.has(next)) { seen.add(next); group.push(next); }
  return group;
}

/** A row across the deck, facing the direction in which the track drives. Pure. */
function rowOf(row:Corner[],project:Project):DeckRow|undefined {
  const edge=row.filter(p=>p.across.size===1);
  if (edge.length!==2) return;
  let [left,rim]=edge;
  const {x,y}=mix(left,rim,.5), hit=project(x,y), width=distance(left,rim);
  if (!hit || hit.outside || width<WIDTH[0] || width>WIDTH[1]) return;
  // At a crossing the transverse edge can run along our road instead of across it.
  const forward={x:hit.dx,y:hit.dy}, side=dot(minus(rim,left),right(forward));
  if (Math.abs(side)<width*Math.SQRT1_2) return;
  if (side<0) [left,rim]=[rim,left];
  const direction=unit(right(minus(left,rim)));
  // A row at the crown measures the centre directly. Where the deck is one strip, interpolate the cross section.
  const centre=row.find(p=>Math.hypot(p.x-x,p.y-y)<.001);
  return {x,y,s:hit.s,h:centre?.h ?? (left.h+rim.h)/2,width,slope:(left.h-rim.h)/width,direction};
}

/** Contiguous slabs that lie along this route. Pure. */
export function deckEdges(meshes:readonly RoadMesh[],project:Project,groups?:Map<DeckRow[],Set<string>>) {
  const seen=new Set<Corner>(), across=new Set<Corner>(), strips:DeckRow[][]=[];
  for (const first of corners(meshes)) {
    if (seen.has(first)) continue;
    const rows:DeckRow[]=[],points=connected(first,seen,"adjacent");
    for (const p of points) {
      if (across.has(p)) continue;
      const row=rowOf(connected(p,across,"across"),project);
      if (row) rows.push(row);
    }
    rows.sort((a,b)=>a.s-b.s);
    if (rows.length>1) {
      strips.push(rows);
      groups?.set(rows,new Set(points.map(p=>cornerKey(p.x,p.h,p.y))));
    }
  }
  return strips;
}

/** Match a slab to its mapped structure, leaving a separate crossing and any unmapped junction alone. Pure. */
function match(strips:DeckRow[][],[from,to,kind]:Stretch) {
  // The builder can extend a bore past an overhead crossing (roads.levels.PORTAL_EXTEND_MAX_M).
  // Bridge ends may differ by one deck row where the approach reaches a tile edge.
  const margin=kind==="tunnel" ? 25 : 2;
  let best=Infinity, result:DeckRow[]|undefined;
  for (const strip of strips) {
    const a=strip[0].s, b=strip.at(-1)!.s;
    if (b<=from || a>=to || Math.abs(a-from)>margin || Math.abs(b-to)>margin) continue;
    const d=Math.abs(a-from)+Math.abs(b-to);
    if (d<best) { best=d; result=strip; }
  }
  return result;
}

/** Replace the route between surveyed abutments by the actual slab. The resulting section distances
 * are measured on this new polyline, so slight differences in centre lines never accumulate. Pure. */
export function withDecks(path:Vec[],s:number[],spans:Stretch[],strips:DeckRow[][],groups?:Map<DeckRow[],Set<string>>) {
  const line:Vec[]=[], deck=new Map<Vec,DeckRow>(), sections:Stretch[]=[],plates:Slab[]=[];
  if (!spans.length) return {line:path,deck,sections,plates};
  const slabs=spans.map(span=>match(strips,span));
  const bounds=spans.map(([a,b],i)=>[slabs[i]?.[0].s ?? a,slabs[i]?.at(-1)?.s ?? b]);
  // One joint may be both the end of a bridge and the portal of the following tunnel.
  for (let i=1;i<bounds.length;i++) if (bounds[i][0]-bounds[i-1][1]<1) {
    if (slabs[i-1]) bounds[i][0]=bounds[i-1][1];
    else bounds[i-1][1]=bounds[i][0];
  }
  let k=0, length=0;
  function add(p:Vec,known?:DeckRow) {
    const last=line.at(-1);
    if (last) length+=distance(last,p);
    line.push(p);
    if (known) deck.set(p,known);
  }
  function boundary(at:number,known?:DeckRow) {
    if (k && s[k]>at) k--;
    while (k+1<path.length && s[k+1]<=at) k++;
    const p=known ?? (k+1<path.length ? mix(path[k],path[k+1],(at-s[k])/(s[k+1]-s[k])) : path[k]);
    add({x:p.x,y:p.y},known);
  }
  // The cut itself replaces an identical station, even at the last bit of the cumulative distance.
  const apart=1e-6;
  for (const [i,[from,to]] of bounds.entries()) {
    const slab=slabs[i];
    while (k<path.length && s[k]<from-apart) add(path[k++]);
    if (bounds[i-1]?.[1]!==from) boundary(from,slab?.[0]);
    const start=length;
    if (slab) {
      let last=from;
      for (const p of slab) if (p.s>=last+apart && p.s<=to-apart) { add({x:p.x,y:p.y},p); last=p.s; }
    } else {
      while (k<path.length && s[k]<to-apart) {
        if (s[k]>=from+apart) add(path[k]);
        k++;
      }
    }
    boundary(to,slab?.at(-1) ?? (bounds[i+1]?.[0]===to ? slabs[i+1]?.[0] : undefined));
    sections.push([start,length,spans[i][2]]);
    if (slab && groups) plates.push({from:start,to:length,corners:groups.get(slab)!});
    while (k<path.length && s[k]<to+apart) k++;
  }
  while (k<path.length) add(path[k++]);
  return {line,deck,sections,plates};
}
