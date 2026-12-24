import {steepest} from "./grades";
import {heightText} from "./heightMap";
import {pointNumber} from "./layout";
import {ROWS, selectionInfo} from "./selectionInfo";
import {Icon} from "./StudioIcons";
import {Equipment, SelectionPanel} from "./SelectionPanel";
import {metres, type Studio} from "./useStudio";
import panel from "./SelectionPanel.module.css";
import {RoadControls} from "./RoadControls";
import {LookControls, TerrainControls} from "./StudioPanel";
import styles from "./StudioInfoPanel.module.css";

/** The right panel. In Layout it changes the selection, in Design the land and the edges of the section clicked there. Fast Design reads values out. */
export function StudioInfoPanel(props: {model:Studio; collapse:()=>void}) {
  return props.model.workspace==="design" ? <DesignPanel {...props}/> : props.model.design ? <Statistics {...props}/> : <SelectionPanel {...props}/>;
}

/** What is set rather than painted. Values to read are in Layout. */
function DesignPanel({model,collapse}: {model:Studio; collapse:()=>void}) {
  return <aside aria-label="Design settings" className={panel.panel} data-studio-controls="">
    <div className={panel.title}><h2>Settings</h2>
      <button type="button" className={panel.icon} aria-label="Collapse panel" title="Collapse panel" onClick={collapse}><Icon name="panelClose"/></button></div>
    <div className={styles.settings}><RoadControls model={model}/><LookControls model={model}/><TerrainControls model={model}/></div>
    <Equipment model={model}/>
  </aside>;
}

/** Values to read: the selection first, then the whole track. */
function Statistics({model,collapse}: {model:Studio; collapse:()=>void}) {
  const {plan,road,surface,elevation,heightScale} = model;
  const {title,rows} = selectionInfo(model), top = steepest(surface);
  const widths = surface.parts.flatMap(p=>p.gap ? [] : p.rows.map(({left,right})=>Math.hypot(right.x-left.x,right.y-left.y)));
  const narrow = widths.reduce((a,b)=>Math.min(a,b),widths[0] ?? plan.width);
  const wide = widths.reduce((a,b)=>Math.max(a,b),widths[0] ?? plan.width);
  const format = (n:number)=>Number(n.toFixed(2));
  const flat = elevation.keys[0]?.h ?? plan.levels[0]?.h ?? 0;
  const low = heightScale?.low.h ?? flat, high = heightScale?.high.h ?? flat;
  return <aside aria-label="Studio info" className={styles.panel}>
    <section className={styles.selection} aria-label="Selection data">
      <div className={styles.title}>
        <h2>{title}</h2>
        <button type="button" aria-label="Collapse info panel" title="Collapse info panel" onClick={collapse}>
          <Icon name="panelClose" size={18}/>
        </button>
      </div>
      <dl className={styles.stats} style={{gridTemplateRows:"repeat("+ROWS+",17px)"}}>
        {rows.map(([label,value])=><div key={label} className={styles.pair}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
    </section>
    <section className={styles.section} aria-label="Track statistics">
      <h3>Track</h3>
      <dl className={styles.stats}>
        <dt>Length</dt><dd>{metres(surface.parts.reduce((sum,{gap,rows})=>gap ? sum : sum+rows.at(-1)!.s-rows[0].s,0))}</dd>
        <dt>Points</dt><dd>{pointNumber(plan,plan.nodes.length)-1}</dd>
        <dt>Sections</dt><dd>{road.sections.length-model.missing.length}</dd>
        <dt>Width</dt><dd>{format(narrow)}{format(wide)!==format(narrow) && "–"+format(wide)} m</dd>
      </dl>
    </section>
    <section className={styles.section} aria-label="Elevation statistics">
      <h3>Elevation</h3>
      <dl className={styles.stats}>
        <dt>Lowest</dt><dd>{heightText(low)}</dd><dt>Highest</dt><dd>{heightText(high)}</dd>
        <dt>Height range</dt><dd>{heightText(high-low)}</dd>
        <dt>Ascent</dt><dd>{heightText(elevation.ascent)}</dd>
        <dt>Descent</dt><dd>{heightText(elevation.descent)}</dd>
        <dt>Max grade</dt><dd><button type="button" className={styles.jump} title="Show the steepest place" disabled={!top}
          onClick={()=>model.show(top!.s)}>{(Math.abs(top?.grade ?? 0)*100).toFixed(1)}%<Icon name="location" size={14}/></button></dd>
      </dl>
    </section>
  </aside>;
}
