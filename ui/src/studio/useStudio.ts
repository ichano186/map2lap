import {useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useReducer, useRef, useState, type RefObject} from "react";
import {BRIEF_TOAST_MS, toasts} from "../components/toastStore";
import type {Controls} from "../editor/scene/controls";
import {settle} from "./arcs";
import {sectionAt, type Vec} from "./curves";
import {cut, drop, erasePoint, gaps, merge, mergeable} from "./cut";
import type {EdgeGroup, Sides} from "./edges";
import {edgeStrips} from "./roadEdges";
import {holdLevel, over} from "./grades";
import {crossings, type Crossing} from "./bridges";
import {buildStructure, carry, setDeck, setTube} from "./decks";
import {problems,type Problem} from "./joints";
import {problemView,type Repair} from "./drawing";
import {markProblems} from "./warnings";
import {blank, cornerOf, count, isLap, trace, type Layout, type Level, type OpenedLand, type Structure} from "./layout";
import {courseSurface} from "./courseSurface";
import {drawingOf,installedTrack} from "./import/files";
import {songDrawing} from "./import/song";
import {ImportedTrack} from "./import/track";
import {reanchor} from "./brush/strokes";
import {useBrush} from "./brush/useBrush";
import {useGround} from "./ground/useGround";
import {useSculpt} from "./sculpt/useSculpt";
import {dropPiece, growStart, layStart, pitOf, reanchorPit, setLine, startShape, type PitEnd} from "./startPit";
import {replanned} from "./objects/generated";
import {useObjects} from "./objects/useObjects";
import {useStored} from "../hooks/useStored";
import {heightRange} from "./heightMap";
import {openedLand, terrainFor} from "./landscape";
import {dropLevel, profile, setLevel} from "./profile";
import {checkProjectSize, decode, edit, encode, history, MAX_LEVELS, MAX_NODES, STORAGE_KEY, validate} from "./project";
import {entitled, Kept, KEPT_KEY, shelve, type Card, type Origin} from "./files/kept";
import {readSaved, readShelf, useFiles} from "./files/useFiles";

/** A held gesture must stop before the Studio moves through history. Pure. */
export function historyKey(event: KeyboardEvent) {
  if (!event.ctrlKey && !event.metaKey) return null;
  const key = event.key.toLowerCase();
  return key === "z" ? event.shiftKey ? "redo" : "undo" : key === "y" ? "redo" : null;
}

export type Selection = {point: number} | {section: number; t: number} | {level: Level} | {stroke: number} | {lane: PitEnd; piece: number} | {objects: number[]} | null;
export type Tool = "select" | "move" | "points" | "freehand" | "start" | "pan" | "cut" | "brush" | "insert" | "copy" | "remove" | "group" | "texture" | "sculpt";
/** An empty plan starts with its start straight. An existing road is only changed on purpose. */
const restingTool = (plan: Layout): Tool => plan.nodes.length ? "select" : "start";
export const metres = (length: number) => length < 1000 ? Math.round(length)+" m" : (length/1000).toFixed(2)+" km";
export function notice(title: string, message: string) {
  toasts.post({id:"studio", title, message, tone:"warning", duration:BRIEF_TOAST_MS});
}

/** Read the last local draft. Leave an unreadable draft intact until the first intentional edit. */
function restore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return {plan:raw ? decode(raw) : blank(), failed:false, origin:Kept.read(raw && localStorage.getItem(KEPT_KEY))};
  } catch {
    return {plan:blank(), failed:true, origin:Kept.read(null)};
  }
}

/** Drawing area in CSS pixels. A hidden tab keeps its last non-zero size. */
export function useSize(ref: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({width:0, height:0});
  useLayoutEffect(() => {
    const observer = new ResizeObserver(entries => {
      const {width, height} = entries[0].contentRect;
      if (width && height) setSize({width,height});
    });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

/** The tabs of the left panel. */
export type Workspace = "layout" | "design" | "fast";

/** Browser-owned editing session. Geometry, history, undo and file I/O never wait for an API. */
export function useStudio(active: boolean,controls:Controls) {
  const [initial] = useState(restore);
  const [timeline, dispatch] = useReducer(edit, initial.plan, history);
  const [kept] = useState(() => { const all = new Kept(); all.start(initial.plan,initial.origin); return all; });
  const [selection, select] = useState<Selection>(null);
  const [tool, takeTool] = useState<Tool>(()=>restingTool(initial.plan));
  // The loose end of the pit lane that Points draws on from, in place of the end of the road.
  const [penAt, setPenAt] = useState<PitEnd | null>(null);
  const setTool = (next: Tool) => { setPenAt(null); takeTool(next); };
  // Which side of the road each group of fields changes.
  const [edgeSides, setEdgeSides] = useState<Record<EdgeGroup,Sides>>({shoulder:"both",equipment:"both"});
  const setEdgeSide = (group:EdgeGroup,side:Sides) => setEdgeSides(now=>({...now,[group]:side}));
  // The point that the last cut made, so the piece between two cuts can be picked.
  const lastCut = useRef<number | null>(null);
  const [smoothing, setSmoothing] = useState(5);
  // The graph and the road share a height readout. Only the graph points back at the 3D road.
  const [pointer,setPointer] = useState<{s:number; overProfile:boolean} | null>(null);
  const cursor=pointer?.s ?? null, overProfile=!!pointer?.overProfile;
  const setCursor=useCallback((s:number|null,overProfile=false)=>setPointer(s===null ? null : {s,overProfile}),[]);
  const [heightMode, setHeightMode] = useStored("map2lap.studio.elevation","on",["on","off"] as const);
  const [gridMode, setGridMode] = useStored("map2lap.studio.heightGrid","on",["on","off"] as const);
  const [chosen,setWorkspace]=useState<Workspace>("layout");
  const [layoutView,setLayoutView]=useStored("map2lap.studio.view","3d",["3d","plan"] as const);
  const [design3D,setDesign3D]=useState(true);
  const [night,setNight]=useState(false);
  const [designHeights,setDesignHeights]=useState(false);
  // Below the view, Design shows the elevation graph or the values of the tool in hand.
  const [graph,setGraph]=useState(false);
  const [terrainVisible,setTerrainVisible]=useState(!!(initial.plan.terrain || initial.plan.fastDesign || initial.plan.land));
  const [imported,setImported]=useState<ImportedTrack|null>(null);
  const [fit,setFit] = useState<{spot?:Repair}>({});
  const fitView=()=>setFit({});
  // Counts the layouts that took the place of another. Each one gets a view of its own.
  const [layout, renew] = useReducer((n: number) => n+1, 0);
  const lastSaved = useRef(initial.plan);
  const plan = timeline.draft;
  // Terrain sliders and name edits leave the sampled road and its triangulation intact.
  const {nodes,levels,width,closed,datum,strokes}=plan,lanes=plan.paving?.lanes;
  const shape=useMemo(()=>({nodes,levels,width,closed,datum,strokes,...lanes && {paving:{lanes}}}),[nodes,levels,width,closed,datum,strokes,lanes]);
  const road = useMemo(() => trace(shape), [shape]);
  const elevation = useMemo(() => profile(shape, road), [shape, road]);
  const heightScale = useMemo(()=>heightRange(elevation.extremes),[elevation]);
  const {grid,pit}=plan, {gate,pit:garage,stand}=plan.looks ?? {}, pits=pitOf(plan), pen=tool==="points" && penAt && pits && !pits[penAt].on ? penAt : null;
  // Not whether the grandstand is gone: that takes one object out of the finished landscape and must not plan it again.
  const looks = useMemo(() => gate || garage || stand ? {gate, pit: garage, stand} : undefined, [gate, garage, stand]);
  // An opened track has its own grid and pits on its land.
  const start = useMemo(() => shape.nodes.length && (!plan.land || grid || pit) ? startShape({...blank(),...shape,grid,pit},road,elevation) : null, [shape, road, elevation, grid, pit, plan.land]);
  const surface = useMemo(() => courseSurface({...blank(),...shape,grid,pit,looks,land:plan.land}, road, elevation, start), [shape, road, elevation, start, grid, pit, looks, plan.land]);
  const issues = useMemo(() => [...problems(shape, road, surface), ...start?.problems ?? []], [shape, road, surface, start]);
  const drawing = useMemo(()=>markProblems(surface,issues),[surface,issues]);
  const visit=(issue:Problem)=>{
    const target=problemView(surface,elevation,issue);
    select(target.select);
    setFit({spot:target.spot});
  };
  const strips = useMemo(() => edgeStrips(surface, plan.fastDesign), [surface, plan.fastDesign]);
  // The finished land under the drawing, and the same as soon as it is read. A generated landscape takes its place.
  const land=openedLand(plan), linked=land && imported?.owns(plan) ? imported : null;
  // Design and Fast Design share one view of the finished land. Only Design paints on it.
  const workspace=chosen==="design" && !road.length ? "layout" : chosen, design=workspace!=="layout";
  const preview3D=design ? design3D : layoutView==="3d";
  const missing = useMemo(() => gaps(shape), [shape]);
  const setPreview3D=(on:boolean)=>design ? setDesign3D(on) : setLayoutView(on ? "3d" : "plan");
  const showTerrain=!!road.length && (design || terrainVisible);
  // Even a single hand-placed lamp can light the road. Keep the choice while the terrain is out of sight.
  const canPreviewNight=preview3D && showTerrain;
  const terrain=terrainFor(plan);
  const showHeights=design ? designHeights : heightMode==="on";
  const showGrid=gridMode==="on" && !showTerrain;
  const toggleHeights=()=>design ? setDesignHeights(!designHeights) : setHeightMode(showHeights ? "off" : "on");
  const toggleGrid=()=>setGridMode(showGrid ? "off" : "on");
  const switchMode=(next:Workspace)=>{
    setWorkspace(next);
    setCursor(null);
    if (design && next!=="layout") {
      setTool("select");
      select(s=>s && ("stroke" in s || "objects" in s) ? null : s);
    } else if (next!=="layout") {
      select(null);
      setTerrainVisible(true);
      setDesign3D(true);
      setTool("select");
    } else {
      // Back at the drawing: the grid takes the place of the ground that a design shows.
      if (design) { setTerrainVisible(false); setGridMode("on"); }
      setTool(restingTool(plan));
      select(s=>s && ("stroke" in s || "objects" in s) ? null : s);
    }
  };
  const stroke = selection && "stroke" in selection ? selection.stroke : -1;
  // A corner is one point to the author, whichever of its ends or its bend was picked.
  const picked = !selection ? -1 : "point" in selection ? selection.point :
    "section" in selection && plan.nodes[selection.section]?.curve.kind === "corner" ? selection.section : -1;
  const corner = picked < 0 ? -1 : cornerOf(plan,picked);
  const selectedNode = corner < 0 ? picked : corner;
  const section = selection && "section" in selection ? selection.section : Math.min(selectedNode, count(plan)-1);
  const lane = selection && "lane" in selection && start?.pit?.pieces.some(p => p.end===selection.lane && p.piece===selection.piece) ? {end:selection.lane,piece:selection.piece} : null;
  const level = selection && "level" in selection ? selection.level : null;
  const levelStation = level ? elevation.keys.find(k => k.node===level.node && k.t===level.t)?.s : undefined;
  const location = cursor ?? levelStation ?? null;
  const pointStation = selectedNode>=0 ? road.sections[selectedNode]?.s ?? road.length : null;

  useEffect(() => {
    if (initial.failed) notice("Could not read the local draft", "Open a saved blueprint to restore your work.");
  }, [initial]);
  useEffect(() => {
    if (lastSaved.current === timeline.saved) return;
    try {
      localStorage.setItem(STORAGE_KEY, encode(timeline.saved));
      lastSaved.current = timeline.saved;
      localStorage.setItem(KEPT_KEY, kept.note(timeline.saved));
    } catch {
      // The browser still has an older draft. After a reload it must not take the place of the newer layout that Save keeps.
      localStorage.removeItem(KEPT_KEY);
      toasts.post({id:"studio-storage", title:"Local autosave unavailable", tone:"warning",
        message:"Use Save blueprint to keep it in Map2Lap before leaving."});
    }
  }, [timeline.saved, kept]);

  const cancel = () => dispatch("cancel");
  const put = (value: Layout, preview: boolean) => {
    if (value.nodes.length > MAX_NODES || value.levels.length > MAX_LEVELS) {
      notice("Layout limit reached", "Remove some points or use more freehand smoothing.");
      cancel();
      return false;
    }
    if (!preview) {
      try { validate(value); }
      catch { cancel(); notice("That edit is outside the layout range", "Try a less extreme change."); return false; }
    }
    if (!preview) kept.follow(timeline.saved,value);
    dispatch(preview ? {preview:value} : {commit:value});
    return true;
  };
  // The one place every tool passes through, so no edit can leave a corner behind its legs.
  const change = (draft: Layout, preview = false) =>
    put(reanchorPit(timeline.saved,reanchor(timeline.saved,settle(replanned(timeline.saved,draft)))),preview);

  const brush = useBrush("runoff",{plan,road,change,selected:stroke,select:index=>select(index===null ? null : {stroke:index}),
    full:()=>notice("Brush limit reached","Delete some painted ground first.")});
  const objects = useObjects({plan,saved:timeline.saved,tool,selection,select,setTool,change,notice});
  const ground = useGround({plan,change,full:message=>notice("Brush limit reached",message)});
  const sculpt = useSculpt({plan,change,possible:!land && terrain.form!=="space",full:()=>notice("Brush limit reached","The shaped land is too large. Shape a smaller part of it.")});
  const clearSelection = () => { select(null); setCursor(null); };
  // A file or My tracks can replace the layout. Restoring its land follows the current track and road independently.
  const pending=useRef<AbortController|null>(null);
  const [reading,setReading]=useState<"opening"|"land"|null>(null);
  const supersede=()=>{
    pending.current?.abort();
    pending.current=null;
    setReading(null);
    toasts.remove("studio-import");
  };
  const begin=(mode:"opening"|"land")=>{
    supersede();
    pending.current=new AbortController();
    setReading(mode);
    return pending.current.signal;
  };
  const finish=(signal:AbortSignal)=>{
    // On success the installed files keep using this signal, including during later exports.
    if (pending.current?.signal===signal) {
      pending.current=null;
      setReading(null);
    }
  };
  const travel = (by: "undo" | "redo") => {
    if (by === "undo" && objects.group.takeBack()) return;
    if (reading==="opening") supersede();
    clearSelection();
    dispatch(by);
  };
  /** Put another layout in place of the drawing. from: where it is kept already. */
  const replace = (value: Layout, from?: Origin) => {
    const plan = settle(value);
    kept.start(plan,from);
    supersede();
    clearSelection();
    lastCut.current=null;
    setTool(restingTool(value));
    setWorkspace("layout");
    setTerrainVisible(!!(value.terrain || value.fastDesign));
    // Another layout is no edit of this one: its own Fast Design must not count as a new one, which would empty its list of cleared places.
    put(plan,false);
    renew();
    fitView();
  };
  /** Note beside the local draft what is saved of it. Without the note the draft counts as unsaved after a reload. */
  const remember = (plan:Layout) => {
    if (lastSaved.current!==plan) return;
    try { localStorage.setItem(KEPT_KEY,kept.note(plan)); } catch { localStorage.removeItem(KEPT_KEY); }
  };
  const files = useFiles({plan:timeline.saved,length:surface.length,kept,
    remember,
    rename:name=>{ const named = {...timeline.saved,name}; put(named,false); return named; },
    each:change=>dispatch({each:change})});
  const {save,guard} = files;
  const forget = (id:string) => { kept.deleted(id); remember(timeline.saved); };
  /** A new layout, or one that can be had again at any time. */
  const begins = (value:Layout) => guard(()=>replace(value,{id:null,clean:true}));
  const open = async (file: File) => {
    try { checkProjectSize(file.size); }
    catch (error) { notice("Could not open blueprint",(error as Error).message); return; }
    const signal=begin("opening");
    try {
      const plan=decode(await file.text());
      if (!signal.aborted) begins(plan);
    } catch {
      if (!signal.aborted) notice("Could not open blueprint", "Choose a Track Studio blueprint (.m2l.json). Your draft is unchanged.");
    } finally { finish(signal); }
  };
  /** Open what Save keeps in Map2Lap. */
  const readLayout = async ({id,track}:Card) => {
    const signal=begin("opening");
    try {
      const text=await readSaved(id!,signal);
      if (!signal.aborted) replace(decode(text),{id:id!,clean:true,track});
    } catch (error) {
      if (!signal.aborted) notice("Could not open blueprint",(error as Error).message);
    } finally { finish(signal); }
  };
  const openSaved = (card:Card) => guard(()=>void readLayout(card));
  /** Read an installed track, or null when it failed or another one was asked for since.
   * title: what it is called in the game. before: the land that a drawing already has. */
  const readTrack = async (name:string,title?:string,before?:OpenedLand):Promise<{track:ImportedTrack|null;layout:Layout;song:boolean}|null> => {
    const id="studio-import", signal=begin(before ? "land" : "opening");
    toasts.post({id,tone:"info",title:"Opening track",message:title ?? "Reading the installed track",progress:{value:null,label:"Open track"},dismissible:false});
    try {
      const source=await installedTrack(name,signal);
      if (signal.aborted) return null;
      const own=before ? null : await drawingOf(source), song=before || own ? null : await songDrawing(source), drawn=own ?? song;
      if (signal.aborted) return null;
      const track=drawn ? null : await ImportedTrack.open(source);
      if (signal.aborted) return null;
      if (before && before.road!==track?.road) {
        throw new Error("The track has been rebuilt since this blueprint was opened. Open it from My tracks to start from the new road.");
      }
      toasts.remove(id);
      return {track,layout:drawn ?? track!.layout,song:!!song};
    } catch (error) {
      if (!signal.aborted) toasts.post({id,tone:"error",title:"Could not open track",message:error instanceof Error ? error.message : "The track could not be read.",
        action:{label:"Try again",run:()=>before ? void bring(before) : openTrack(name)}});
      return null;
    } finally {
      finish(signal);
    }
  };
  /** The track becomes the layout; undo returns to the drawing before it. Of one that Studio made, the saved drawing opens: it has what was
   * changed since the last export. */
  const openTrack = (name:string) => guard(()=>void (async()=>{
    const signal=begin("opening"), shelf=await readShelf(signal).catch(()=>null);
    if (signal.aborted) return;
    const card=shelf && shelve(shelf).find(c=>c.id && c.inGame && c.track===name);
    if (card) return readLayout(card);
    const title=shelf?.installed.find(c=>c.track===name)?.name, opened=await readTrack(name,title);
    if (!opened) return;
    setImported(opened.track);
    // The drawing inside a track was written before the track got its number.
    replace(title && !opened.track ? entitled(opened.layout,title) : opened.layout,{id:null,clean:true,track:opened.track || opened.song ? null : name});
    setTerrainVisible(true);
    setLayoutView("3d");
  })());
  // A draft after a reload, a layout file and an undone drawing name their land. Bring it back too.
  const bring=async (own:OpenedLand)=>{ const opened=await readTrack(own.track,undefined,own); if (opened) setImported(opened.track); };
  const fetchLand=useEffectEvent((track:string,road:string)=>{
    if (!imported?.owns({land:{track,road}})) void bring({track,road});
  });
  const leaveLand=useEffectEvent(()=>{ if (reading==="land") supersede(); });
  const {track:landTrack,road:landRoad}=land ?? {}, opening=reading==="opening";
  useEffect(()=>{
    if (opening || !landTrack || !landRoad) return;
    fetchLand(landTrack,landRoad);
    return ()=>leaveLand();
  },[landTrack,landRoad,opening,layout]);
  useEffect(()=>()=>{ pending.current?.abort(); },[]);
  /** New points on finished land take its height, as a road through a real place does. from: the first new one. */
  const onLand = (draft:Layout,from:number) => {
    if (!linked || draft.nextId<=from) return draft;
    const added=draft.nodes.flatMap((p,i)=>p.id>=from ? [i] : []);
    const heights=linked.heightsAt(added.map(i=>draft.nodes[i]),road.length ? elevation.at(road.length).height : 1e4);
    return heights.reduce((next:Layout,h,k)=>h===null ? next : setLevel(next,added[k],0,h),draft);
  };
  // Design only shows the selection. Nothing of the layout is deleted from there.
  const access = lane && pits ? pits[lane.end] : null;
  const erasable = !!level || !design && !!access && !!(access.on || access.at || access.via?.length) || brush.selected >= 0 || objects.selected.length > 0 || !design && (selectedNode >= 0 || section >= 0 && !plan.nodes[section].gap);
  const erase = () => {
    if (!erasable) return;
    if (objects.selected.length) objects.remove(objects.selected);
    else if (brush.selected >= 0) brush.remove();
    else if (level) change(dropLevel(plan,level));
    else if (lane) change(dropPiece(plan,start!.pit!,lane.end,lane.piece));
    else change(selectedNode >= 0 ? erasePoint(plan,selectedNode) : drop(plan,section));
    clearSelection();
  };
  /** Divide the road and select the new point, or after a cut the piece between it and the last cut, or else the one ahead. */
  const divide = (index: number, t: number, asPoint = false) => {
    const next = cut(plan,index,t,road);
    if (!next) {
      notice("Nothing to cut here","The road already ends or is divided at this place.");
      return;
    }
    if (asPoint) {
      if (change(next)) select({point:index+1});
      return;
    }
    const between = plan.nodes[index].id === lastCut.current;
    if (!change(next)) return;
    lastCut.current = plan.nextId;
    select({section:between ? index : index+1,t:.5});
  };
  const target = selectedNode >= 0 ? {point:selectedNode} : section >= 0 ? {section} : null;
  const canMerge = !design && !level && !!target && !!mergeable(plan,target);
  const join = () => {
    const done = canMerge && merge(plan,target!);
    if (done && change(done.plan)) select({section:done.section,t:.5});
  };

  /** The layout with a mark at this height, or as close to it as the locked grade allows. */
  const raise = (i: number, t: number, h: number) => {
    const key = elevation.knots.find(k => k.node === plan.nodes[i].id && k.t === t);
    const held = holdLevel(plan,road,plan.maxGrade,{i,t,h},key);
    if (Math.abs(held-h) > .001) notice("Held at "+Number(held.toFixed(1))+" m","Higher or lower would be steeper than "+plan.maxGrade+"%.");
    return setLevel(plan,i,t,held);
  };
  // Without a locked grade, ramps steeper than this in percent are worth a word. The road there has little room.
  const STEEP = 12;
  const short = () => notice("No room for ramps","The road passes too close by. Move it further away or give the other one a new height.");
  const reached = (grade:number) => {
    if (over(grade,plan.maxGrade ?? STEEP)) notice("Steep ramps of "+(grade*100).toFixed(0)+"%","There is little road between this place and the next crossing.");
  };
  /** Put a section on a bridge or in a tunnel, over or under the road that it crosses. */
  const build = (i:number, structure:Structure) => {
    const done = buildStructure(plan,crossings(surface),i,structure);
    if (!change(done.plan)) return;
    select({section:done.section,t:.5});
    if (done.tight) short(); else reached(done.grade);
  };
  /** Solve one crossing: the upper road goes over, or the lower one below. Where both are level it is the selected one. */
  const solve = (is:(crossing:Crossing)=>boolean, structure:Structure) => {
    const all = crossings(surface), found = all.find(is);
    if (!found) return;
    const {upper,lower,gap} = found, picked = gap<.5 ? [upper,lower].find(p=>p.section===section) : undefined;
    const done = carry(plan,all,picked ?? (structure==="bridge" ? upper : lower),structure);
    if (!done) return short();
    if (!change(done.plan)) return;
    select({section:done.section,t:.5});
    reached(done.grade);
  };
  /** Change the height, the slope or the ramps of the bridge or tunnel at a section. */
  const reshapeDeck = (i:number, value:Parameters<typeof setDeck>[3]) => {
    const done = setDeck(plan,crossings(surface),i,value);
    if (!done) return short();
    if (change(done.plan)) reached(value.ramps ? Math.min(done.grade,STEEP/100) : done.grade);
  };
  /** Change the free height of the tunnel at a section. It sinks where it would come too close to the road above. */
  const resizeTube = (i:number, clear:number) => {
    const done = setTube(plan,crossings(surface),i,clear);
    if (!change(done.plan)) return;
    if (done.tight) short(); else reached(done.grade);
  };
  /** Take the pen to a loose end of the pit lane. */
  const penTo = (end:PitEnd) => { takeTool("points"); setPenAt(end); select(null); };
  /** A click with the start tool on the ground lays the whole start area with its line there. The points go on from its end. */
  const placeStart = (p:Vec) => {
    const laid = layStart(plan,p);
    if (!laid || !change(onLand(laid,plan.nextId))) return;
    setTool("points");
    select({point:laid.nodes.length-1});
  };
  /** The same tool on a road that is there: the start line goes to this place. */
  const placeLine = (i:number,t:number) => {
    const next = setLine(plan,i,t);
    if (!next || !change(growStart(next))) return;
    setTool("select");
    select(null);
  };
  /** Select the road at a distance from the start and point at the spot. */
  const show = (s: number) => {
    const {i,t} = sectionAt(road,s);
    select({section:i,t});
    setCursor(s);
  };

  const saveAfterBlur = useEffectEvent(()=>save());
  const keyboard = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target as HTMLElement;
    // An open dialog owns the keys, also after a click on its text or when the button in focus goes. X would delete the road behind it.
    if (!active || event.defaultPrevented || document.querySelector("dialog[open]") || target.closest("[contenteditable=true]")) return;
    const mod = event.ctrlKey || event.metaKey, key = event.key.toLowerCase(), step = historyKey(event);
    const field = target.closest("input,textarea,select");
    if (field && !target.closest("[data-studio-controls]")) return;
    if (mod && key === "s" && field) {
      // Numeric fields and the name commit on blur. Let React publish that commit before saving.
      target.blur();
      requestAnimationFrame(()=>saveAfterBlur());
    } else if (field && !target.matches("input[type=range]")) return;
    else if (mod && key === "s") save();
    else if (step) travel(step);
    else if (event.key === "Escape") { cancel(); clearSelection(); setTool(restingTool(plan)); }
    else if (!mod && !event.altKey && (key === "x" || key === "delete" || key === "backspace") && selection) erase();
    else if (!mod && !event.altKey && key === "f") fitView();
    else return;
    event.preventDefault();
  });
  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => keyboard(event);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);
  return {imported:linked, land, reading:!!reading, onLand, openTrack, brush, objects, ground, sculpt, plan, road, surface, issues, start, pit:pits, pen, penTo, lane, placeStart, placeLine, strips, edgeSides, setEdgeSide, elevation, heightScale, showHeights, toggleHeights, showGrid, toggleGrid, selection, select, selectedNode, section, level, tool, setTool, smoothing, setSmoothing,
    design, workspace, graph, setGraph, switchMode, showTerrain, setTerrainVisible, terrain, active, controls,
    canPreviewNight, night:canPreviewNight && night, setNight,
    cursor, setCursor, overProfile, location, pointStation, missing, preview3D, setPreview3D, layout, fit, fitView, drawing, visit, change, cancel, travel, canUndo:!!timeline.past.length,
    canRedo:!!timeline.future.length, replace, files, guard, begins, forget, save, open, openSaved, erase, erasable, divide, join, canMerge, raise, build, solve, reshapeDeck, resizeTube, show, closed:isLap(plan)};
}
export type Studio = ReturnType<typeof useStudio>;
