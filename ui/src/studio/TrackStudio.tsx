import {useEffect, useEffectEvent, useRef, useState} from "react";
import {createPortal} from "react-dom";
import {ErrorBoundary} from "../components/ErrorBoundary";
import {studioPreview, type ProjectedHeights} from "../editor/scene/studioPreview";
import {sectionAt} from "./curves";
import {ElevationView} from "./ElevationView";
import {PreviewHeights} from "./PlanHeights";
import {PlanView} from "./PlanView";
import {Icon} from "./StudioIcons";
import {StudioPanel} from "./StudioPanel";
import {StudioViewPanel} from "./StudioViewPanel";
import {useSize, useStudio, type Studio} from "./useStudio";
import styles from "./TrackStudio.module.css";

function Preview({model}: {model:Studio}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof studioPreview> | null>(null);
  const [screen,setScreen] = useState<ProjectedHeights|null>(null);
  const {surface,section,road,elevation,fit,heightScale,showHeights,showGrid,setCursor} = model;
  const cursor = model.location ?? model.pointStation;
  const selectAt = useEffectEvent((s:number)=>{
    const {i,t} = sectionAt(road,s);
    model.select({section:i,t});
  });
  useEffect(()=>{
    const view = studioPreview(ref.current!,s=>selectAt(s),setCursor,setScreen);
    scene.current = view;
    return () => { view.dispose(); scene.current=null; };
  },[setCursor]);
  useEffect(()=>{ scene.current?.grid(showGrid); },[showGrid]);
  useEffect(()=>{
    const pin = ({s,h}:{s:number;h:number}) => ({...sectionAt(road,s).position,h});
    const range = showHeights && heightScale ? {low:pin(heightScale.low),high:pin(heightScale.high)} : null;
    scene.current?.update(surface,section,range);
  },[surface,section,road,heightScale,showHeights]);
  useEffect(()=>{
    scene.current?.mark(cursor===null ? null : {...sectionAt(road,cursor).position,h:elevation.at(cursor).height});
  },[cursor,road,elevation]);
  useEffect(()=>{ scene.current?.fit(); },[fit]);

  return <div data-testid="studio-preview" className={styles.preview}>
    <canvas ref={ref} aria-label="3D layout preview"/>
    <PreviewHeights model={model} screen={screen}/>
    <span>Click to select · Drag to orbit · Right-drag to pan · Wheel to zoom</span>
    <button aria-label="Fit 3D view" title="Fit 3D view (F)" onClick={()=>scene.current?.fit()}><Icon name="fit"/></button>
  </div>;
}

export default function TrackStudio({active,panel}:{active:boolean; panel:HTMLDivElement}) {
  const model = useStudio(active);
  const host = useRef<HTMLDivElement>(null);
  const {width} = useSize(host);
  const [docked,setDocked] = useState(true);
  const [drawer,setDrawer] = useState(false);
  // Fit a restored layout only after we know whether the panel shares the drawing area.
  if (!width) return <div ref={host} className={styles.shell}/>;
  const narrow = width<=640;
  const panelOpen = narrow ? drawer : docked;
  const setOpen = narrow ? setDrawer : setDocked;
  const {road,surface,travel,canUndo,canRedo} = model;
  const preview = model.preview3D && road.length>0;
  const trouble = surface.parts.findIndex(part=>part.tooTight);
  return <div ref={host} className={styles.shell}>
    {createPortal(<StudioPanel model={model}/>,panel)}
    <div className={styles.work} inert={narrow && drawer}>
      <div className={styles.stage}>
        <PlanView model={model} hidden={preview}/>
        {preview && <ErrorBoundary message="3D preview unavailable"><Preview model={model}/></ErrorBoundary>}
        <div className={styles.bar}>
          {trouble>=0 && <button className={styles.warning} onClick={()=>model.select({section:trouble,t:.5})}
            title="Select the first section where the road folds">Tight turn · {trouble+1}</button>}
          <div className={styles.history}>
            <button aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={()=>travel("undo")}><Icon name="undo"/></button>
            <button aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!canRedo} onClick={()=>travel("redo")}><Icon name="redo"/></button>
          </div>
          {!panelOpen && <button className={styles.show} aria-label="Show view panel" title="Show view panel"
            onClick={()=>setOpen(true)}><Icon name="panelOpen"/><span>View</span></button>}
        </div>
      </div>
      <ElevationView model={model}/>
    </div>
    {narrow && drawer && <div className={styles.backdrop} onClick={()=>setDrawer(false)}/>}
    {panelOpen && <StudioViewPanel model={model} preview={preview} drawer={narrow} collapse={()=>setOpen(false)}/>}
  </div>;
}
