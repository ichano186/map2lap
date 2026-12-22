import {OptionSwitch} from "../components/OptionSwitch";
import {Seg} from "../components/Seg";
import {heightText} from "./heightMap";
import {Icon} from "./StudioIcons";
import {pointNumber} from "./layout";
import {metres, type Studio} from "./useStudio";
import styles from "./StudioViewPanel.module.css";

const views = [["plan","2D"],["3d","3D"]] as const;

/** Keep view preferences separate from the editable layout and its history. */
export function StudioViewPanel({model,preview,collapse}: {model:Studio; preview:boolean; collapse:()=>void}) {
  const {plan,road,surface,elevation,showHeights,showGrid,heightScale,showTerrain,design} = model;
  const widths = plan.nodes.map(p=>p.width ?? plan.width);
  const narrow = widths.length ? Math.min(...widths) : plan.width;
  const wide = widths.length ? Math.max(...widths) : plan.width;
  const format = (n:number)=>Number(n.toFixed(2));
  const flat = elevation.keys[0]?.h ?? plan.levels[0]?.h ?? 0;
  const low = heightScale?.low.h ?? flat, high = heightScale?.high.h ?? flat;
  return <aside aria-label="Studio view" className={styles.panel}>
    <div className={styles.title}>
      <h2>View</h2>
      <button type="button" aria-label="Collapse view panel" title="Collapse view panel" onClick={collapse}>
        <Icon name="panelClose" size={18}/>
      </button>
    </div>
    <Seg choices={views} value={preview ? "3d" : "plan"}
      onChoose={v=>model.setPreview3D(v==="3d")}/>
    <div className={styles.options}>
      <div className={styles.row} title="Colour the road and profile by elevation">
        Elevation
        <OptionSwitch label="Elevation colours" checked={showHeights} onToggle={model.toggleHeights}/>
      </div>
      {preview && showTerrain && plan.fastDesign && <div className={styles.row}
        title="Preview the lighting after dark. The time of day in the game stays independent.">
        Night
        <OptionSwitch label="Night preview" checked={model.night} onToggle={()=>model.setNight(!model.night)}/>
      </div>}
      {!design && <>
        <div className={styles.row} data-muted={!road.length} title="Show the terrain from Design while editing the layout">
          Terrain
          <OptionSwitch label="Terrain" checked={showTerrain} disabled={!road.length} onToggle={()=>model.setTerrainVisible(!showTerrain)}/>
        </div>
        <div className={styles.row} data-muted={!preview || showTerrain}
          title={showTerrain ? "Hide the terrain to see the height grid" : "Show a vertical grid from the 3D road down to ground level"}>
          Height grid
          <OptionSwitch label="Height grid" checked={showGrid && preview} disabled={!preview || showTerrain} onToggle={model.toggleGrid}/>
        </div>
      </>}
    </div>
    <section className={styles.section} aria-label="Track statistics">
      <h3>Track</h3>
      <dl className={styles.stats}>
        <dt>Length</dt><dd>{metres(surface.parts.reduce((sum,{gap,rows})=>gap ? sum : sum+rows.at(-1)!.s-rows[0].s,0))}</dd>
        <dt>Points</dt><dd>{pointNumber(plan,plan.nodes.length)-1}</dd>
        <dt>Sections</dt><dd>{road.sections.length-model.missing.length}</dd>
        <dt>Width</dt><dd>{format(narrow)}{wide!==narrow && "–"+format(wide)} m</dd>
      </dl>
    </section>
    <section className={styles.section} aria-label="Elevation statistics">
      <h3>Elevation</h3>
      {showHeights && heightScale && <div className={styles.legend} data-testid="studio-height-legend">
        <span className={styles.ramp}/>
        <div className={styles.row}><span>{heightText(low)}</span><span>{heightText(high)}</span></div>
      </div>}
      <dl className={styles.stats}>
        {(!showHeights || !heightScale) && <><dt>Lowest</dt><dd>{heightText(low)}</dd><dt>Highest</dt><dd>{heightText(high)}</dd></>}
        <dt>Height range</dt><dd>{heightText(high-low)}</dd>
        <dt>Ascent</dt><dd>{heightText(elevation.ascent)}</dd>
        <dt>Descent</dt><dd>{heightText(elevation.descent)}</dd>
        <dt>Max grade</dt><dd>{(surface.maxGrade*100).toFixed(1)}%</dd>
      </dl>
    </section>
  </aside>;
}
