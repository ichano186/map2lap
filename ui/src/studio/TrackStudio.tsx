import {useEffect, useEffectEvent, useRef} from "react";
import {createPortal} from "react-dom";
import {ErrorBoundary} from "../components/ErrorBoundary";
import {Seg} from "../components/Seg";
import {studioPreview} from "../editor/scene/studioPreview";
import {sectionAt} from "./curves";
import {ElevationView} from "./ElevationView";
import {PlanView} from "./PlanView";
import {Icon} from "./StudioIcons";
import {StudioPanel} from "./StudioPanel";
import {metres, useStudio, type Studio} from "./useStudio";
import styles from "./TrackStudio.module.css";

function Preview({model}: {model:Studio}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof studioPreview> | null>(null);
  const {surface,section,road,elevation,fit} = model;
  const cursor = model.location ?? model.pointStation;
  const selectAt = useEffectEvent((s:number)=>{
    const {i,t} = sectionAt(road,s);
    model.select({section:i,t});
  });
  useEffect(()=>{
    const view = studioPreview(ref.current!,s=>selectAt(s));
    scene.current = view;
    return () => { view.dispose(); scene.current=null; };
  },[]);
  useEffect(()=>{ scene.current?.update(surface,section); },[surface,section]);
  useEffect(()=>{
    scene.current?.mark(cursor===null ? null : {...sectionAt(road,cursor).position,h:elevation.at(cursor).height});
  },[cursor,road,elevation]);
  useEffect(()=>{ scene.current?.fit(); },[fit]);

  return <div data-testid="studio-preview" className={styles.preview}>
    <canvas ref={ref} aria-label="3D layout preview"/>
    <span>Click to select · Drag to orbit · Right-drag to pan · Wheel to zoom</span>
    <button aria-label="Fit 3D view" title="Fit 3D view (F)" onClick={()=>scene.current?.fit()}><Icon name="fit"/></button>
  </div>;
}

const views = [["plan","Plan"],["3d","3D"]] as const;

export default function TrackStudio({active,panel}:{active:boolean; panel:HTMLDivElement}) {
  const model = useStudio(active);
  const {road,plan,surface,travel,canUndo,canRedo} = model;
  const preview = model.preview3D && road.length>0;
  const trouble = surface.parts.findIndex(part=>part.tooTight);
  return <div className={styles.shell}>
    {createPortal(<StudioPanel model={model}/>,panel)}
    <div className={styles.stage}>
      <PlanView model={model} hidden={preview}/>
      {preview && <ErrorBoundary message="3D preview unavailable"><Preview model={model}/></ErrorBoundary>}
      <div className={styles.bar}>
        {trouble>=0 && <button className={styles.warning} onClick={()=>model.select({section:trouble,t:.5})}
          title="Select the first section where the road folds">Tight turn · {trouble+1}</button>}
        <div className={styles.info}>
          <b>{metres(surface.length)}</b><span>{plan.nodes.length} {plan.nodes.length===1 ? "point" : "points"}</span>
        </div>
        <div className={styles.history}>
          <button aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={()=>travel("undo")}><Icon name="undo"/></button>
          <button aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!canRedo} onClick={()=>travel("redo")}><Icon name="redo"/></button>
        </div>
        <Seg choices={views} value={preview ? "3d" : "plan"} disabledChoice={road.length ? undefined : "3d"}
          onChoose={v=>model.setPreview3D(v==="3d")} className={styles.modes}/>
      </div>
    </div>
    <ElevationView model={model}/>
  </div>;
}
