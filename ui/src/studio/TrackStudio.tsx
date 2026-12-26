import {useEffect, useEffectEvent, useRef, useState} from "react";
import {createPortal} from "react-dom";
import type {Controls} from "../editor/scene/controls";
import {BrushSettings, DockTabs, inUse} from "./BrushSettings";
import type {Installation} from "./ExportDialog";
import {ElevationView} from "./ElevationView";
import {AutoNumbers} from "./StudioFields";
import {SaveDialog} from "./files/SaveDialog";
import {heightText} from "./heightMap";
import {LayoutBar} from "./LayoutBar";
import {ObjectLibrary} from "./objects/ObjectControls";
import {PlanView} from "./PlanView";
import {Icon} from "./StudioIcons";
import {StudioInfoPanel} from "./StudioInfoPanel";
import {StudioPanel} from "./StudioPanel";
import {StudioViewBar} from "./StudioViewBar";
import {useShortcuts} from "./useShortcuts";
import {useSize, useStudio} from "./useStudio";
import styles from "./TrackStudio.module.css";

/** open: the installed track asked for in My tracks, a new object per request. */
export default function TrackStudio({active,panel,controls,open,...installation}:
  {active:boolean; panel:HTMLDivElement; controls:Controls; open:{name:string}|null} & Installation) {
  const model = useStudio(active,controls);
  const openTrack = useEffectEvent((name:string)=>model.openTrack(name));
  useEffect(()=>{ if (open) openTrack(open.name); },[open]);
  const host = useRef<HTMLDivElement>(null);
  const {width} = useSize(host);
  const [panelOpen,setPanelOpen] = useState(true);
  // The part below the view, in every tab. Taking up a tool or selecting what one has made brings its values into sight there.
  const [low,setLow] = useState(true), use = inUse(model), [seen,setSeen] = useState(use);
  if (use!==seen) { setSeen(use); if (use) { model.setGraph(false); setLow(true); } }
  const {issues,travel,canUndo,canRedo} = model;
  const visited = useRef({issues,next:0});
  const visit = () => {
    if (visited.current.issues!==issues) visited.current={issues,next:0};
    model.visit(issues[visited.current.next++ % issues.length]);
  };
  const problem = !model.design && issues.length>0;
  const warning = useRef<HTMLButtonElement>(null);
  useShortcuts(active,{n:problem && visit});
  const painting = model.workspace==="design";
  // Fit a restored layout only after we know whether the panel shares the drawing area.
  if (!width) return <div ref={host} className={styles.shell}/>;
  return <div ref={host} className={styles.shell}>
    {createPortal(<StudioPanel model={model} {...installation}/>,panel)}
    <SaveDialog model={model}/>
    <div className={styles.work}>
      <div className={styles.stage}>
        <PlanView model={model}/>
        <StudioViewBar model={model} warning={problem ? warning : undefined}/>
        {model.showHeights && model.heightScale && <div className={styles.legend} data-testid="studio-height-legend">
          <span>{heightText(model.heightScale.low.h)}</span><span className={styles.ramp}/><span>{heightText(model.heightScale.high.h)}</span></div>}
        <div className={styles.bar}>
          {problem && <button ref={warning} className={styles.warning} onClick={visit}
            title="Select the next place to fix (N)">{issues.length} {issues.length===1 ? "problem" : "problems"}</button>}
          <div className={styles.history}>
            <button aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={()=>travel("undo")}><Icon name="undo"/></button>
            <button aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!canRedo} onClick={()=>travel("redo")}><Icon name="redo"/></button>
          </div>
          {!panelOpen && <button className={styles.show} aria-label="Show info panel" title="Show info panel"
            onClick={()=>setPanelOpen(true)}><Icon name="panelOpen"/><span>{model.workspace==="design" ? "Settings" : "Info"}</span></button>}
        </div>
        {!model.design && <LayoutBar model={model}/>}
      </div>
      <div className={styles.low}>
        <AutoNumbers value={model.design ? null : model}>
          <ElevationView model={model} open={low} setOpen={setLow} docked={painting} away={painting && !model.graph}/>
        </AutoNumbers>
        {painting && <><BrushSettings model={model} open={low} away={model.graph}/><DockTabs model={model} open={low} setOpen={setLow}/></>}
      </div>
      {painting && <ObjectLibrary model={model}/>}
    </div>
    {panelOpen && <AutoNumbers value={model}><StudioInfoPanel model={model} collapse={()=>setPanelOpen(false)}/></AutoNumbers>}
  </div>;
}
