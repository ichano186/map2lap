import type {Route} from "../curves";
import {blank, isLap, type Layout} from "../layout";

/** How the list shows a drawing. id: of a saved one. track: the folder of the installed track, or of the one last installed from the saved
 * drawing. replaceable: a new version may take the place of the installed track. */
export interface Card {name:string; closed:boolean; length_m:number; outline:[number,number][]; saved:number|null; id?:string; track?:string|null; replaceable?:boolean}
/** Where a track comes from: drawn in Studio, built from the map, or made from a song. */
export type Group = "studio"|"map2lap"|"songs";
export interface Shelf {saved:Card[]; installed:(Card & {group:Group})[]}
export type Listed = Card & {inGame:boolean; group:Group};
export interface Origin {id:string|null; clean:boolean; track?:string|null}
interface Entry {id:string|null; clean:Layout|null; track:string|null}
export const KEPT_KEY = "map2lap.studio.kept.v1";
const OUTLINE = 160; // layoutlibrary.OUTLINE
const MAX_NAME = 120; // studioinstall and layoutlibrary

/** Whether Save has to ask for a name first. Pure. */
export const unnamed = (plan:Layout) => !plan.name.trim() || plan.name===blank().name;

/** The drawing under the name that its track has in Assetto Corsa. A number can make that longer than a drawing may be called. Pure. */
export const entitled = (plan:Layout,title:string):Layout => ({...plan,name:title.slice(0,MAX_NAME)});

/** Each track once, the latest first: as it was saved last, or as it lies in Assetto Corsa when nothing is saved of it. inGame: it is
 * installed. A track that the Editor changed since stands for itself. Pure. */
export function shelve({saved,installed}:Shelf):Listed[] {
  const there = new Set(installed.filter(c=>c.replaceable).map(c=>c.track)), known = new Set(saved.map(c=>c.track));
  return [...saved.map(c=>({...c,inGame:there.has(c.track),group:"studio" as const})),
    ...installed.filter(c=>!c.replaceable || !known.has(c.track)).map(c=>({...c,inGame:true}))].sort((a,b)=>(b.saved ?? 0)-(a.saved ?? 0));
}

/** The card of a drawing. length: along the road with its climbs, in metres. Pure. */
export function cardOf(plan:Layout,road:Route,length:number,track:string|null):Pick<Card,"name"|"closed"|"length_m"|"outline"|"track"> {
  const samples = road.sections.flatMap(part=>part.samples), step = Math.max(1,Math.ceil(samples.length/(OUTLINE-1)));
  const some = samples.filter((_,i)=>i%step===0);
  if (samples.length && some.at(-1)!==samples.at(-1)) some.push(samples.at(-1)!);
  const round = (v:number) => Math.round(v*10)/10;
  return {name:plan.name.trim() || blank().name,track,closed:isLap(plan),length_m:Math.round(length),outline:some.map(p=>[round(p.x),round(p.y)])};
}

/** Which saved layout each drawing in the history belongs to, and which drawing that layout holds now. All steps of one layout share one
 * entry. So Undo after New also returns to the layout that Save replaces. */
export class Kept {
  private readonly entries = new WeakMap<Layout,Entry>();
  private readonly ids = new Map<string,Entry>();

  /** Another layout takes the place of the drawing. clean: it can be opened again as it is. */
  start(plan:Layout,{id,clean,track=null}:Origin={id:null,clean:false}) {
    const entry = id && this.ids.get(id) || {id,clean:null,track};
    if (clean) entry.clean = plan;
    if (id) this.ids.set(id,entry);
    this.entries.set(plan,entry);
  }
  /** An edit made one drawing from another. A drawing that has its place already keeps it. */
  follow(from:Layout,to:Layout) {
    const entry = this.entries.get(from);
    if (entry && !this.entries.has(to)) this.entries.set(to,entry);
  }
  idOf(plan:Layout) { return this.entries.get(plan)?.id ?? null; }
  /** The installed track that a new version of this drawing replaces. */
  trackOf(plan:Layout) { return this.entries.get(plan)?.track ?? null; }
  /** The drawing as it was saved last, on this page. */
  cleanOf(plan:Layout) { return this.entries.get(plan)?.clean ?? null; }
  /** The drawing was installed as this track. added: beside an earlier one, which keeps its saved layout. This drawing then gets one of its own. */
  installed(plan:Layout,track:string,added=false) {
    const entry = this.entries.get(plan) ?? {id:null,clean:null,track};
    if (added && entry.id) {
      this.ids.delete(entry.id);
      entry.id = entry.clean = null;
    }
    entry.track = track;
    this.entries.set(plan,entry);
  }
  /** What gives each step of this drawing's history that has its name the new one. The same step always gets the same copy. */
  retitle(drawing:Layout,title:string) {
    const entry = this.entries.get(drawing), copies = new Map<Layout,Layout>();
    return (plan:Layout) => {
      if (plan.name!==drawing.name || plan.name===title || plan!==drawing && (!entry || this.entries.get(plan)!==entry)) return plan;
      const copy = copies.get(plan) ?? entitled(plan,title);
      copies.set(plan,copy);
      this.follow(plan,copy);
      return copy;
    };
  }
  /** Bind a drawing to an id before its first Save. A second Save during the first then goes to the same layout. */
  claim(plan:Layout,id:string) {
    const entry = this.entries.get(plan) ?? {id,clean:null,track:null};
    entry.id = id;
    this.entries.set(plan,entry);
    this.ids.set(id,entry);
  }
  saved(plan:Layout,id:string) {
    this.claim(plan,id);
    this.entries.get(plan)!.clean = plan;
  }
  deleted(id:string) {
    const entry = this.ids.get(id);
    if (entry) entry.clean = null;
  }
  /** Whether replacing this drawing loses work. An empty one has none. */
  unsaved(plan:Layout) { return plan.nodes.length>0 && this.entries.get(plan)?.clean!==plan; }

  /** What to remember beside the local draft for the next page load. */
  note(plan:Layout) { return JSON.stringify({id:this.idOf(plan),clean:this.entries.get(plan)?.clean===plan,track:this.trackOf(plan)} satisfies Origin); }
  /** The note of the last page load. Without a readable one the draft counts as unsaved. Pure. */
  static read(text:string|null):Origin {
    try {
      const {id,clean,track} = JSON.parse(text ?? "") as Origin;
      if (id===null || /^[a-f0-9]{32}$/.test(id)) return {id,clean:clean===true,track:typeof track==="string" ? track : null};
    } catch { /* No note yet. */ }
    return {id:null,clean:false,track:null};
  }
}
