import {useEffect, useEffectEvent, useImperativeHandle, useMemo, useRef, useState, type PointerEvent, type ReactNode, type Ref, type RefObject} from "react";
import {flushSync} from "react-dom";
import {studioPreview, type ProjectedHeights} from "../editor/scene/studioPreview";
import {distance, sectionAt, type Vec} from "./curves";
import type {Camera} from "./drawing";
import type {DesignLayer} from "./fastDesign";
import {measuredTerrain} from "./landscape";
import {EdgeGrips} from "./EdgeBands";
import {PreviewHeights} from "./PlanHeights";
import {BankMark, Handles, Points, Sketch, StartMarks, type Placing} from "./PlanMarks";
import {ObjectRing, SelectFrame} from "./objects/ObjectMarks";
import {BrushMarks, BrushRing} from "./brush/BrushMarks";
import {useCameraKeys} from "./useCameraKeys";
import {gripping, pixel, usePlanGesture} from "./usePlanGesture";
import {notice, type Studio, type Tool} from "./useStudio";
import styles from "./StudioPreview.module.css";

type View = ReturnType<typeof studioPreview>;
const camera = "Hold the wheel to turn · Right-drag or WASD to move · Wheel to zoom";
const hints: Partial<Record<Tool,string>> = {
  start:"Click the ground to lay the start, or the road to move the start line · "+camera,
  points:"Click the ground to add a point · "+camera,
  freehand:"Drag to sketch the road · "+camera,
  cut:"Click the road to cut it · "+camera,
  brush:"Drag to paint · "+camera,
  insert:"Click the ground to place it · "+camera,
  copy:"Click an object, then where to place its copy · "+camera,
  remove:"Click an object to delete it · "+camera,
  group:"Click to plant the group, or drag to paint it · "+camera,
  texture:"Drag to paint · "+camera,
};

/** Screen position of a place at a height, or null behind the camera and far outside the view. Pure. */
export function project({matrix:m,width,height}: ProjectedHeights, {x,y}: Vec, h: number): Vec | null {
  const w = m[3]*x+m[7]*h+m[11]*y+m[15];
  if (w <= 0) return null;
  const u = (m[0]*x+m[4]*h+m[8]*y+m[12])/w, v = (m[1]*x+m[5]*h+m[9]*y+m[13])/w;
  return Math.abs(u) > 4 || Math.abs(v) > 4 ? null : {x:(1+u)*width/2,y:(1-v)*height/2};
}

/** The tools of the plan over the 3D view. Points, handles and road edges are drawn at their height, and the road is found under
 * the pointer. The held wheel, the right button and the plain wheel belong to the camera. */
function Tools({model,on,scene,canvas,screen,children}: {model:Studio; on:boolean; scene:RefObject<View|null>; canvas:RefObject<HTMLCanvasElement|null>;
  screen:ProjectedHeights|null; children:ReactNode}) {
  const {plan,elevation,road,tool,design,section,strips} = model;
  const shown = (p:Vec,h:number) => screen && project(screen,p,h);
  const text = (points:(Vec|null)[]) => points.flatMap(p=>p ? [p.x.toFixed(1)+","+p.y.toFixed(1)] : []).join(" ");
  const finished = !!model.imported && model.showTerrain;
  /** A place that is no road yet lies on the finished land, or else on the level plane. */
  const height = (p:Vec,s?:number) => s===undefined || !road.length ? finished ? scene.current?.landHeight(p) ?? 0 : 0 : elevation.at(s).height;
  const view: Placing = {
    place:(p,s) => {
      const at = shown(p,height(p,s));
      return at ? "translate("+at.x.toFixed(1)+" "+at.y.toFixed(1)+")" : undefined;
    },
    trail:(points,s) => { const h = s===undefined ? null : height(points[0],s); return text(points.map(p=>shown(p,h ?? height(p)))); },
    path:points => text(points.map(p=>shown(p,p.h))),
    pin:p => { const at = shown(p,p.h); return at ? "translate("+at.x.toFixed(1)+" "+at.y.toFixed(1)+")" : undefined; },
  };
  const own = strips.filter(strip=>strip.section===section);
  const gestures = usePlanGesture(model,{
    world:(e,h)=>scene.current?.place(e,h) ?? null,
    scale:(p,h)=>scene.current?.scale(p,h) ?? 1,
    ground:finished ? e=>scene.current?.land(e) ?? null : undefined,
    station:e=>scene.current?.station(e) ?? null,
    land:e=>design ? scene.current?.land(e) : undefined,
    level:p=>scene.current?.landHeight(p) ?? null,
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
  // The camera listens around the canvas and the marks. Take what belongs to a tool before it gets there.
  const begin = (e: PointerEvent) => {
    if (gestures.begin(e)) {
      scene.current?.hold();
      e.stopPropagation();
    } else if (["add","start","lane"].includes(gestures.current.current?.kind ?? "")) scene.current?.hold();
  };
  return <div className={styles.tools} data-tool={tool} onPointerDownCapture={begin} {...gestures.events}>
    {children}
    {on && !design && <svg className={styles.marks} data-testid="studio-marks">
      {gripping(tool) && <EdgeGrips strips={own} width={12} trail={points=>text(points.map(p=>shown(p,p.h)))}/>}
      {gestures.ink && <Sketch plan={gestures.ink.plan ?? plan} ink={gestures.ink} smoothing={model.smoothing} view={view}/>}
      {model.start && <StartMarks shape={model.start} pen={model.pen} lane={model.lane} view={view} named={!model.closed}/>}
      <Handles model={model} view={view}/>
      <Points model={model} view={view}/>
      <BankMark model={model} view={view}/>
    </svg>}
    {on && design && <svg className={styles.marks}>
      {gestures.ring && <BrushRing {...gestures.ring} land={p=>scene.current?.landHeight(p) ?? null} trail={points=>text(points.map(p=>shown(p,p.h)))}/>}
      <BrushMarks land={p=>scene.current?.landHeight(p) ?? null} surface={model.surface} brush={model.brush} ghost={gestures.ghost} trail={points=>text(points.map(p=>shown(p,p.h)))}
        pin={p=>{ const at = shown(p,p.h); return at ? "translate("+at.x.toFixed(1)+" "+at.y.toFixed(1)+")" : undefined; }}/>
      <ObjectRing marks={gestures.marks} trail={points=>text(points.map(p=>shown(p,p.h)))}/>
    </svg>}
    <SelectFrame frame={gestures.marks.frame}/>
  </div>;
}

/** Height of the land in sight at a place in the plan, null beside it. */
export type LandHeight=(p:Vec)=>number|null;
export function StudioPreview({model,planCamera,heights}: {model:Studio; planCamera:Camera|null; heights:Ref<LandHeight>}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof studioPreview> | null>(null);
  const [screen,setScreen] = useState<ProjectedHeights|null>(null);
  const {surface,drawing,section,road,elevation,heightScale,showHeights,showGrid,terrain,showTerrain,strips,tool,overProfile} = model;
  useImperativeHandle(heights,()=>p=>scene.current?.landHeight(p) ?? null,[]);
  const {fastDesign:design,sculpt,paving,cleared}=model.plan,memoryGb=model.controls.memoryGb,noStand=model.plan.looks?.noStand;
  const gone=useMemo(()=>cleared || noStand ? {cleared,noStand} : undefined,[cleared,noStand]);
  const inPlan = !!planCamera, {objects} = model, own = objects.shown;
  useCameraKeys(model.active && !inPlan,(held,seconds)=>scene.current?.fly(held,seconds));
  const cursor = model.location ?? model.pointStation;
  // PlanView mounts a fresh view per opened track. The limit counts from when it opens.
  const track=model.imported, limit=useRef(memoryGb);
  const speeds=useEffectEvent(()=>model.controls), attach=useEffectEvent(objects.attach);
  useEffect(()=>{
    const view = studioPreview(ref.current!,
      // In the same picture as the scene. A step later the marks would swim over the road while the camera turns.
      value=>flushSync(()=>setScreen(value)),
      ()=>notice("Terrain unavailable","Reopen the terrain preview to try again."),
      track ? {track,memoryGb:limit.current,failed:message=>notice("Part of the track is not shown",message)} : undefined);
    scene.current = view;
    attach(view);
    view.controls(speeds());
    return () => { view.dispose(); scene.current=null; attach(null); };
  },[track]);
  useEffect(()=>{ scene.current?.controls(model.controls); },[model.controls]);
  useEffect(()=>{ scene.current?.rename(model.plan.name); },[model.plan.name]);
  useEffect(()=>{ scene.current?.plan(planCamera); },[planCamera]);
  // A new view fits itself. In 2D the plan has the camera.
  const fitted=useRef(model.fit);
  useEffect(()=>{ if (fitted.current!==model.fit) { fitted.current=model.fit; scene.current?.fit(model.fit.spot); } },[model.fit]);
  // Opened land that is still being read leaves its place empty.
  const shaped=showTerrain && !model.land;
  const heightMap=measuredTerrain(model.plan), resources=model.plan.resources;
  useEffect(()=>{ if (!track) scene.current?.terrain(surface,shaped ? terrain : null,memoryGb,design,sculpt,paving,heightMap,resources); },
    [track,surface,terrain,shaped,memoryGb,design,sculpt,paving,heightMap,resources]);
  // After the terrain, so that the land keeps its shape under a finished stroke until the new one arrives.
  useEffect(()=>{ scene.current?.sculpt(null); },[sculpt]);
  const watch=useEffectEvent(model.sculpt.watch);
  useEffect(()=>{ watch({show:stroke=>scene.current?.sculpt(stroke),shaped:()=>scene.current?.shaped() ?? null}); return ()=>watch(null); },[]);
  const painted=model.plan.ground;
  useEffect(()=>{ scene.current?.paint(painted ?? []); },[track,painted]);
  const placed=useEffectEvent(objects.placed);
  useEffect(()=>{ scene.current?.objects(own,gone,(hidden,missing,landscape)=>placed(hidden,missing,landscape)); },[track,own,gone]);
  useEffect(()=>{ scene.current?.outline(objects.selected,objects.doomed); },[track,objects.selected,objects.doomed]);
  useEffect(()=>{ scene.current?.landed(showTerrain); },[track,showTerrain]);
  useEffect(()=>{ scene.current?.bands(strips,surface); },[strips,surface]);
  useEffect(()=>{ scene.current?.grid(showGrid); },[showGrid,track]);
  useEffect(()=>{ scene.current?.vegetation(objects.showVegetation); },[objects.showVegetation,track]);
  const {plan}=model, {nodes,levels,closed,fastDesign,looks}=plan;
  // Finished geometry moves with the road's own shape, a landform, and what a design or a grandstand cuts into the land. Its density or variation does not.
  const cuts=!fastDesign ? looks?.stand : fastDesign.roadside && [fastDesign.world,looks?.gate,looks?.pit,looks?.stand,...["pits","gates","tunnels"].filter(l=>fastDesign.hidden?.includes(l as DesignLayer))].join();
  const follow=useEffectEvent(()=>{ if (track) scene.current?.follow({plan,road,elevation}); });
  const dressed=!!design || !!own || tool==="group";
  useEffect(()=>{ follow(); },[track,nodes,levels,closed,surface,plan.terrain,cuts]);
  useEffect(()=>{ if (track) scene.current?.dress(dressed ? {settings:terrain,memoryGb,design} : null); },[track,terrain,memoryGb,design,dressed]);
  const night=model.night;
  useEffect(()=>{ scene.current?.night(night); },[track,night]);
  useEffect(()=>{
    if (inPlan) return;
    const pin = ({s,h}:{s:number;h:number}) => ({...sectionAt(road,s).position,h});
    const range = showHeights && heightScale ? {low:pin(heightScale.low),high:pin(heightScale.high)} : null;
    scene.current?.update(drawing,section,range);
  },[drawing,section,road,heightScale,showHeights,inPlan]);
  useEffect(()=>{
    if (inPlan) return;
    scene.current?.mark(cursor===null || !road.length ? null : {...sectionAt(road,cursor).position,h:elevation.at(cursor).height},overProfile);
  },[cursor,overProfile,road,elevation,inPlan]);

  return <div data-testid="studio-preview" className={styles.preview} data-plan={inPlan} data-design={model.design}>
    <Tools model={model} on={!inPlan} scene={scene} canvas={ref} screen={screen}>
      <canvas ref={ref} aria-label={inPlan ? "Terrain plan" : "3D layout preview"}/>
    </Tools>
    {!inPlan && <>
    <PreviewHeights model={model} screen={screen}/>
    {(model.design || section<0 || hints[tool]) && <span>{hints[tool] ||
      (model.workspace==="design" ? "Click to select, or drag an object to move it · " : "Click to select · ")+camera}</span>}
    </>}
  </div>;
}
