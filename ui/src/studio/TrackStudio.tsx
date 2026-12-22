import {useRef, useState} from "react";
import {createPortal} from "react-dom";
import type {Controls} from "../editor/scene/controls";
import type {Installation} from "./ExportDialog";
import {ElevationView} from "./ElevationView";
import {PlanView} from "./PlanView";
import {Icon} from "./StudioIcons";
import {StudioPanel} from "./StudioPanel";
import {StudioViewPanel} from "./StudioViewPanel";
import {useSize, useStudio} from "./useStudio";
import styles from "./TrackStudio.module.css";

export default function TrackStudio({active,panel,controls,...installation}:
  {active:boolean; panel:HTMLDivElement; controls:Controls} & Installation) {
  const model = useStudio(active,controls);
  const host = useRef<HTMLDivElement>(null);
  const {width} = useSize(host);
  const [panelOpen,setPanelOpen] = useState(true);
  // Fit a restored layout only after we know whether the panel shares the drawing area.
  if (!width) return <div ref={host} className={styles.shell}/>;
  const {surface,travel,canUndo,canRedo,preview3D:preview} = model;
  const trouble = surface.parts.findIndex(part=>part.tooTight);
  return <div ref={host} className={styles.shell}>
    {createPortal(<StudioPanel model={model} {...installation}/>,panel)}
    <div className={styles.work}>
      <div className={styles.stage}>
        <PlanView model={model}/>
        <div className={styles.bar}>
          {trouble>=0 && <button className={styles.warning} onClick={()=>model.select({section:trouble,t:.5})}
            title="Select the first section where the road folds">Tight turn · {trouble+1}</button>}
          <div className={styles.history}>
            <button aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={()=>travel("undo")}><Icon name="undo"/></button>
            <button aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!canRedo} onClick={()=>travel("redo")}><Icon name="redo"/></button>
          </div>
          {!panelOpen && <button className={styles.show} aria-label="Show view panel" title="Show view panel"
            onClick={()=>setPanelOpen(true)}><Icon name="panelOpen"/><span>View</span></button>}
        </div>
      </div>
      <ElevationView model={model}/>
    </div>
    {panelOpen && <StudioViewPanel model={model} preview={preview} collapse={()=>setPanelOpen(false)}/>}
  </div>;
}
