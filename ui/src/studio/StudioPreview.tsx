import {useEffect, useEffectEvent, useRef, useState} from "react";
import {studioPreview, type ProjectedHeights} from "../editor/scene/studioPreview";
import {sectionAt} from "./curves";
import type {Camera} from "./drawing";
import {PreviewHeights} from "./PlanHeights";
import {Icon} from "./StudioIcons";
import {useCameraKeys} from "./useCameraKeys";
import {notice, type Studio} from "./useStudio";
import styles from "./StudioPreview.module.css";

export function StudioPreview({model,planCamera}: {model:Studio; planCamera:Camera|null}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof studioPreview> | null>(null);
  const [screen,setScreen] = useState<ProjectedHeights|null>(null);
  const {surface,section,road,elevation,heightScale,showHeights,showGrid,setCursor,terrain,showTerrain} = model;
  const design=model.plan.fastDesign,memoryGb=model.controls.memoryGb;
  const inPlan = !!planCamera;
  useCameraKeys(model.active && !inPlan,model.controls.fly,(x,y)=>scene.current?.move(x,y));
  const cursor = model.location ?? model.pointStation;
  const selectAt = useEffectEvent((s:number)=>{
    const {i,t} = sectionAt(road,s);
    model.select({section:i,t});
  });
  useEffect(()=>{
    const view = studioPreview(ref.current!,s=>selectAt(s),setCursor,setScreen,
      ()=>notice("Terrain unavailable","Reopen the terrain preview to try again."));
    scene.current = view;
    return () => { view.dispose(); scene.current=null; };
  },[setCursor]);
  useEffect(()=>{ scene.current?.rename(model.plan.name); },[model.plan.name]);
  useEffect(()=>{ scene.current?.plan(planCamera); },[planCamera]);
  useEffect(()=>{ scene.current?.terrain(surface,showTerrain ? terrain : null,memoryGb,design); },
    [surface,terrain,showTerrain,memoryGb,design]);
  useEffect(()=>{ scene.current?.grid(showGrid); },[showGrid]);
  const {imported,plan}=model, {nodes,levels,closed}=plan;
  useEffect(()=>{ scene.current?.imported(imported); },[imported]);
  // Only the road's own shape moves finished geometry; its name or design does not.
  const follow=useEffectEvent(()=>{ if (imported) scene.current?.follow({plan,road,elevation}); });
  useEffect(()=>{ follow(); },[imported,nodes,levels,closed,surface]);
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
    scene.current?.mark(cursor===null ? null : {...sectionAt(road,cursor).position,h:elevation.at(cursor).height});
  },[cursor,road,elevation,inPlan]);

  return <div data-testid="studio-preview" className={styles.preview} data-plan={inPlan} data-design={model.design}>
    <canvas ref={ref} aria-label={inPlan ? "Terrain plan" : "3D layout preview"}/>
    {!inPlan && <>
    <PreviewHeights model={model} screen={screen}/>
    <span>Click to select · Drag to orbit · WASD or right-drag to move · Wheel to zoom</span>
    <button aria-label="Fit 3D view" title="Fit 3D view (F)" onClick={()=>scene.current?.fit()}><Icon name="fit"/></button>
    </>}
  </div>;
}
