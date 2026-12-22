import {useEffect, useEffectEvent, useLayoutEffect, useMemo, useReducer, useRef, useState, type RefObject} from "react";
import {BRIEF_TOAST_MS, toasts} from "../components/toastStore";
import type {Controls} from "../editor/scene/controls";
import {blank, count, isLap, remove, split, trace, type Layout, type Level} from "./layout";
import {ribbon} from "./road";
import {ImportedTrack} from "./import/track";
import {useStored} from "../hooks/useStored";
import {heightRange} from "./heightMap";
import {terrainFor} from "./landscape";
import {dropLevel, profile} from "./profile";
import {decode, edit, history, MAX_LEVELS, MAX_NODES, STORAGE_KEY, validate} from "./project";

export type Selection = {point: number} | {section: number; t: number} | {level: Level} | null;
export type Tool = "points" | "freehand" | "pan";
export const metres = (length: number) => length < 1000 ? Math.round(length)+" m" : (length/1000).toFixed(2)+" km";
export function notice(title: string, message: string) {
  toasts.post({id:"studio", title, message, tone:"warning", duration:BRIEF_TOAST_MS});
}

/** Read the last local draft. Leave an unreadable draft intact until the first intentional edit. */
function restore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return {plan:raw ? decode(raw) : blank(), failed:false};
  } catch {
    return {plan:blank(), failed:true};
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

function download(plan: Layout) {
  saveFile(new Blob([JSON.stringify(plan)], {type:"application/json"}),
    (plan.name.trim().replace(/[^\p{L}\p{N} _-]/gu, "") || "Track") + ".m2l.json");
}

export function saveFile(file:Blob,name:string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  const url = link.href;
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Browser-owned editing session. Geometry, history, undo and file I/O never wait for an API. */
export function useStudio(active: boolean,controls:Controls) {
  const [initial] = useState(restore);
  const [timeline, dispatch] = useReducer(edit, initial.plan, history);
  const [selection, select] = useState<Selection>(null);
  const [tool, setTool] = useState<Tool>("points");
  const [moveMode, setMoveMode] = useState(false);
  const [smoothing, setSmoothing] = useState(5);
  const [cursor, setCursor] = useState<number | null>(null);
  const [heightMode, setHeightMode] = useStored("map2lap.studio.elevation","on",["on","off"] as const);
  const [gridMode, setGridMode] = useStored("map2lap.studio.heightGrid","on",["on","off"] as const);
  const [designMode,setDesignMode]=useState(false);
  const [layout3D,setLayout3D]=useState(false);
  const [design3D,setDesign3D]=useState(true);
  const [night,setNight]=useState(false);
  const [designHeights,setDesignHeights]=useState(false);
  const [terrainVisible,setTerrainVisible]=useState(!!(initial.plan.terrain || initial.plan.fastDesign));
  const [imported,setImported]=useState<ImportedTrack|null>(null);
  const [fit, fitView] = useReducer((n: number) => n+1, 0);
  const lastSaved = useRef(initial.plan);
  const plan = timeline.draft;
  // Terrain sliders and name edits leave the sampled road and its triangulation intact.
  const {nodes,levels,width,closed,datum}=plan;
  const shape=useMemo(()=>({nodes,levels,width,closed,datum}),[nodes,levels,width,closed,datum]);
  const road = useMemo(() => trace(shape), [shape]);
  const elevation = useMemo(() => profile(shape, road), [shape, road]);
  const heightScale = useMemo(()=>heightRange(elevation.keys),[elevation]);
  const surface = useMemo(() => ribbon(shape, road, elevation), [shape, road, elevation]);
  const design=designMode && !!road.length;
  const preview3D=!!road.length && (design ? design3D : layout3D);
  const setPreview3D=design ? setDesign3D : setLayout3D;
  const showTerrain=!!road.length && (design || terrainVisible);
  const terrain=terrainFor(plan);
  const showHeights=design ? designHeights : heightMode==="on";
  const showGrid=gridMode==="on" && !showTerrain;
  const toggleHeights=()=>design ? setDesignHeights(!designHeights) : setHeightMode(showHeights ? "off" : "on");
  const toggleGrid=()=>setGridMode(showGrid ? "off" : "on");
  const switchMode=(toDesign:boolean)=>{
    setDesignMode(toDesign);
    setCursor(null);
    if (toDesign) {
      select(null);
      setTerrainVisible(true);
      setDesign3D(true);
      setMoveMode(false);
      setTool("points");
    }
  };
  const selectedNode = selection && "point" in selection ? selection.point : -1;
  const section = selection && "section" in selection ? selection.section : Math.min(selectedNode, count(plan)-1);
  const level = selection && "level" in selection ? selection.level : null;
  const levelStation = level ? elevation.keys.find(k => k.node===level.node && k.t===level.t)?.s : undefined;
  const location = cursor ?? levelStation ?? null;
  const pointStation = selectedNode>=0 ? road.sections[selectedNode]?.s ?? road.length : null;

  useEffect(() => {
    if (initial.failed) notice("Could not read the local draft", "Open a saved layout file to restore a project.");
  }, [initial]);
  useEffect(() => {
    if (lastSaved.current === timeline.saved) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(timeline.saved));
      lastSaved.current = timeline.saved;
    } catch {
      toasts.post({id:"studio-storage", title:"Local autosave unavailable", tone:"warning",
        message:"Use Save layout to download a copy before leaving."});
    }
  }, [timeline.saved]);

  const cancel = () => dispatch("cancel");
  const change = (value: Layout, preview = false) => {
    if (value.nodes.length > MAX_NODES || value.levels.length > MAX_LEVELS) {
      notice("Layout limit reached", "Remove some points or use more freehand smoothing.");
      cancel();
      return false;
    }
    if (!preview) {
      try { validate(value); }
      catch { cancel(); notice("That edit is outside the layout range", "Try a less extreme change."); return false; }
    }
    dispatch(preview ? {preview:value} : {commit:value});
    return true;
  };

  const clearSelection = () => { select(null); setCursor(null); };
  const travel = (by: "undo" | "redo") => {
    clearSelection();
    dispatch(by);
  };
  const replace = (value: Layout) => {
    clearSelection();
    setTool("points");
    setMoveMode(false);
    setDesignMode(false);
    setTerrainVisible(!!(value.terrain || value.fastDesign));
    setLayout3D(false);
    change(value);
    fitView();
  };
  const save = () => download(timeline.saved);
  const open = async (file: File) => {
    try {
      if (file.size > 4*1024*1024) throw new Error();
      const value = decode(await file.text());
      replace(value);
    } catch {
      notice("Could not open layout", "Choose a Track Studio .m2l.json file. Your draft is unchanged.");
    }
  };
  /** Read an installed track's folder in the browser. Its road becomes the layout; undo returns to the drawing before it. */
  const openTrack = async (files: File[]) => {
    const id="studio-import";
    toasts.post({id,tone:"info",title:"Opening track",message:"Reading the track folder",progress:{value:null,label:"Open track"},dismissible:false});
    try {
      const track=await ImportedTrack.open(files);
      replace(track.layout);
      setImported(track);
      setLayout3D(true);
      toasts.remove(id);
    } catch (error) {
      toasts.post({id,tone:"error",title:"Could not open track",message:error instanceof Error ? error.message : "The folder could not be read."});
    }
  };
  const exportTrack = async () => {
    const id="studio-import";
    const progress=(value:number)=>toasts.post({id,tone:"info",title:"Exporting track",message:"Writing the changed track",
      progress:{value,label:"Export track"},dismissible:false});
    try {
      progress(0);
      const {file,name}=await imported!.export(progress);
      saveFile(file,name);
      toasts.post({id,tone:"success",title:"Track exported",message:name,duration:BRIEF_TOAST_MS});
    } catch { toasts.post({id,tone:"error",title:"Could not export track",message:"The track's files changed or could not be read. Open the folder again."}); }
  };
  // Undoing past the import, or starting another drawing, leaves none of its points.
  const linked=imported && plan.nodes.some(p=>p.id>=imported.layout.nodes[0].id && p.id<imported.layout.nextId) ? imported : null;
  const erase = () => {
    if (level) change(dropLevel(plan,level));
    else if (selectedNode >= 0) change(remove(plan,selectedNode));
    clearSelection();
  };
  const insert = (index: number, t: number) => {
    if (change(split(plan,index,t))) select({point:index+1});
  };

  const saveAfterBlur = useEffectEvent(()=>download(timeline.saved));
  const keyboard = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target as HTMLElement;
    if (!active || event.defaultPrevented || target.closest("dialog,[contenteditable=true]")) return;
    const mod = event.ctrlKey || event.metaKey, key = event.key.toLowerCase();
    const field = target.closest("input,textarea,select");
    if (field && !target.closest("[data-studio-controls]")) return;
    if (mod && key === "s" && field) {
      // Numeric fields and the name commit on blur. Let React publish that commit before downloading.
      target.blur();
      requestAnimationFrame(()=>saveAfterBlur());
    } else if (field && !target.matches("input[type=range]")) return;
    else if (mod && key === "s") save();
    else if (mod && key === "z") travel(event.shiftKey ? "redo" : "undo");
    else if (mod && key === "y") travel("redo");
    else if (event.key === "Escape") { cancel(); clearSelection(); setTool("points"); setMoveMode(false); }
    else if (!mod && !event.altKey && (key === "delete" || key === "backspace") && selection) erase();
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
  return {imported:linked, openTrack, exportTrack, plan, road, surface, elevation, heightScale, showHeights, toggleHeights, showGrid, toggleGrid, selection, select, selectedNode, section, level, tool, setTool, smoothing, setSmoothing,
    design, switchMode, showTerrain, setTerrainVisible, terrain, active, controls, night, setNight,
    cursor, setCursor, location, pointStation, moveMode, setMoveMode, preview3D, setPreview3D, fit, fitView, change, cancel, travel, canUndo:!!timeline.past.length,
    canRedo:!!timeline.future.length, replace, save, open, erase, insert, closed:isLap(plan)};
}
export type Studio = ReturnType<typeof useStudio>;
