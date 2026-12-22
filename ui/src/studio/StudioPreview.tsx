import {useEffect, useEffectEvent, useRef, useState, type PointerEvent, type ReactNode, type RefObject, type WheelEvent} from "react";
import {studioPreview, type ProjectedHeights} from "../editor/scene/studioPreview";
import {distance, sectionAt, type Vec} from "./curves";
import type {Camera} from "./drawing";
import {EdgeGrips} from "./EdgeBands";
import {PreviewHeights} from "./PlanHeights";
import {Handles, Points, Sketch, type Placing} from "./PlanMarks";
import {BrushMarks} from "./brush/BrushMarks";
import {Icon} from "./StudioIcons";
import {useCameraKeys} from "./useCameraKeys";
import {gripping, pixel, usePlanGesture} from "./usePlanGesture";
import {notice, type Studio, type Tool} from "./useStudio";
import styles from "./StudioPreview.module.css";

type View = ReturnType<typeof studioPreview>;
const camera = "Hold the wheel to turn · Right-drag or WASD to move · Wheel to zoom";
const hints: Partial<Record<Tool,string>> = {
  points:"Click the ground to add a point · "+camera,
  freehand:"Drag to sketch the road · "+camera,
  cut:"Click the road to cut it · "+camera,
  brush:"Drag to paint · "+camera,
};

/** Screen position of a place at a height, or null behind the camera and far outside the view. Pure. */
export function project({matrix:m,width,height}: ProjectedHeights, {x,y}: Vec, h: number): Vec | null {
  const w = m[3]*x+m[7]*h+m[11]*y+m[15];
  if (w <= 0) return null;
  const u = (m[0]*x+m[4]*h+m[8]*y+m[12])/w, v = (m[1]*x+m[5]*h+m[9]*y+m[13])/w;
  return Math.abs(u) > 4 || Math.abs(v) > 4 ? null : {x:(1+u)*width/2,y:(1-v)*height/2};
}

/** The tools of the plan over the 3D view. Points, handles and road edges are drawn at their height, and the road is found under
 * the pointer. Whatever no tool takes turns or moves the camera. */
function Tools({model,on,scene,canvas,screen,children}: {model:Studio; on:boolean; scene:RefObject<View|null>; canvas:RefObject<HTMLCanvasElement|null>;
  screen:ProjectedHeights|null; children:ReactNode}) {
  const {plan,elevation,road,tool,design,section,strips} = model;
  const shown = (p:Vec,h:number) => screen && project(screen,p,h);
  const text = (points:(Vec|null)[]) => points.flatMap(p=>p ? [p.x.toFixed(1)+","+p.y.toFixed(1)] : []).join(" ");
  const height = (s?:number) => s===undefined || !road.length ? 0 : elevation.at(s).height;
  const view: Placing = {
    place:(p,s) => {
      const at = shown(p,height(s));
      return at ? "translate("+at.x.toFixed(1)+" "+at.y.toFixed(1)+")" : undefined;
    },
    trail:(points,s) => { const h = height(s); return text(points.map(p=>shown(p,h))); },
  };
  const own = strips.filter(strip=>strip.section===section);
  const gestures = usePlanGesture(model,{
    world:(e,h)=>scene.current?.place(e,h) ?? null,
    scale:(p,h)=>scene.current?.scale(p,h) ?? 1,
    station:e=>scene.current?.station(e) ?? null,
    land:e=>design ? scene.current?.land(e) : undefined,
    rim:(e,i,side)=>{
      // Pull at the height of the strip, not of the ground far behind it.
      const at = pixel(e,canvas.current!);
      let near = Infinity, h = 0;
      for (const strip of strips) if (strip.section===i && strip.side===side) for (const p of [...strip.outer,...strip.shoulder]) {
        const q = shown(p,p.h), gap = q ? distance(q,at) : Infinity;
        if (gap<near) { near = gap; h = p.h; }
      }
      return h;
    },
  });
  // The camera controls listen to the canvas. Take what belongs to a tool before it gets there.
  const begin = (e: PointerEvent) => {
    const onMark = e.target !== canvas.current;
    if (onMark && e.button === 1) {
      e.preventDefault();
      canvas.current!.dispatchEvent(new window.PointerEvent("pointerdown",e.nativeEvent));
    } else if (gestures.begin(e)) {
      scene.current?.hold();
      e.stopPropagation();
    } else if (gestures.current.current?.kind === "add") scene.current?.hold();
  };
  const zoom = (e: WheelEvent) => canvas.current!.dispatchEvent(new window.WheelEvent("wheel",e.nativeEvent));
  return <div className={styles.tools} data-tool={tool} onPointerDownCapture={begin} {...gestures.events}>
    {children}
    {on && !design && <svg className={styles.marks} data-testid="studio-marks" onWheel={zoom}>
      {gripping(tool) && <EdgeGrips strips={own} width={12} trail={points=>text(points.map(p=>shown(p,p.h)))}/>}
      {gestures.ink && <Sketch plan={plan} ink={gestures.ink} smoothing={model.smoothing} view={view}/>}
      <Handles model={model} view={view}/>
      <Points model={model} view={view}/>
    </svg>}
    {on && design && <svg className={styles.marks} onWheel={zoom}>
      <BrushMarks land={p=>scene.current?.landHeight(p) ?? null} surface={model.surface} brush={model.brush} ghost={gestures.ghost} trail={points=>text(points.map(p=>shown(p,p.h)))}
        pin={p=>{ const at = shown(p,p.h); return at ? "translate("+at.x.toFixed(1)+" "+at.y.toFixed(1)+")" : undefined; }}/>
    </svg>}
  </div>;
}

export function StudioPreview({model,planCamera}: {model:Studio; planCamera:Camera|null}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof studioPreview> | null>(null);
  const [screen,setScreen] = useState<ProjectedHeights|null>(null);
  const {surface,section,road,elevation,heightScale,showHeights,showGrid,terrain,showTerrain,strips,tool} = model;
  const design=model.plan.fastDesign,memoryGb=model.controls.memoryGb;
  const inPlan = !!planCamera;
  useCameraKeys(model.active && !inPlan,model.controls.fly,(x,y)=>scene.current?.move(x,y));
  const cursor = model.location ?? model.pointStation;
  // PlanView mounts a fresh view per opened track. The limit counts from when it opens.
  const track=model.imported, limit=useRef(memoryGb);
  useEffect(()=>{
    const view = studioPreview(ref.current!,setScreen,
      ()=>notice("Terrain unavailable","Reopen the terrain preview to try again."),
      track ? {track,memoryGb:limit.current,failed:message=>notice("Part of the track is not shown",message)} : undefined);
    scene.current = view;
    return () => { view.dispose(); scene.current=null; };
  },[track]);
  useEffect(()=>{ scene.current?.rename(model.plan.name); },[model.plan.name]);
  useEffect(()=>{ scene.current?.plan(planCamera); },[planCamera]);
  useEffect(()=>{ scene.current?.terrain(surface,showTerrain ? terrain : null,memoryGb,design); },
    [surface,terrain,showTerrain,memoryGb,design]);
  useEffect(()=>{ scene.current?.bands(strips,surface); },[strips,surface]);
  useEffect(()=>{ scene.current?.grid(showGrid && !track); },[showGrid,track]);
  const {plan}=model, {nodes,levels,closed}=plan;
  // Only the road's own shape moves finished geometry; its name or design does not.
  const follow=useEffectEvent(()=>{ if (track) scene.current?.follow({plan,road,elevation}); });
  useEffect(()=>{ follow(); },[track,nodes,levels,closed,surface]);
  const night=model.night && !inPlan && showTerrain && !!design;
  useEffect(()=>{ scene.current?.night(night); },[night]);
  useEffect(()=>{
    if (inPlan) return;
    const pin = ({s,h}:{s:number;h:number}) => ({...sectionAt(road,s).position,h});
    const range = showHeights && heightScale ? {low:pin(heightScale.low),high:pin(heightScale.high)} : null;
    scene.current?.update(surface,section,range);
  },[surface,section,road,heightScale,showHeights,inPlan]);
  useEffect(()=>{
    if (inPlan) return;
    scene.current?.mark(cursor===null || !road.length ? null : {...sectionAt(road,cursor).position,h:elevation.at(cursor).height});
  },[cursor,road,elevation,inPlan]);

  return <div data-testid="studio-preview" className={styles.preview} data-plan={inPlan} data-design={model.design}>
    <Tools model={model} on={!inPlan} scene={scene} canvas={ref} screen={screen}>
      <canvas ref={ref} aria-label={inPlan ? "Terrain plan" : "3D layout preview"}/>
    </Tools>
    {!inPlan && <>
    <PreviewHeights model={model} screen={screen}/>
    {(model.design || section<0 || hints[tool]) && <span>{hints[tool] ||
      "Click to select · Drag to orbit · WASD or right-drag to move · Wheel to zoom"}</span>}
    <button aria-label="Fit 3D view" title="Fit 3D view (F)" onClick={()=>scene.current?.fit()}><Icon name="fit"/></button>
    </>}
  </div>;
}
