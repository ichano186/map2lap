import {Seg} from "../../components/Seg";
import {NumberBox, Slider} from "../StudioFields";
import {Icon} from "../StudioIcons";
import {Group, Pick} from "../StudioPanel";
import styles from "../StudioPanel.module.css";
import type {Studio} from "../useStudio";
import {layerOf} from "./layers";
import type {BrushMode} from "./useBrush";

const modes = [
  ["along", "Along road", "merge", "Drag beside the road. It follows the road on that side"],
  ["free", "Freehand", "freehand", "Drag anywhere. It follows the mouse and moves with the road later"],
  ["erase", "Erase", "cut", "Drag over painted ground to take it away"],
] as const;
const lands = [["level", "Flatten"], ["keep", "Keep"]] as const;
const cuts = [["square", "Straight"], ["eased", "Slanted"]] as const;
const notes: Record<BrushMode, string> = {
  along: "Drag along the road, on the side where it belongs. Press Esc when you are done.",
  free: "Drag to paint, or click for a single spot. Press Esc when you are done.",
  erase: "Drag over painted ground to take it away. Press Esc when you are done.",
};

/** The brush for one layer. With a stroke selected it shows and changes that one. */
export function BrushControls({model}: {model: Studio}) {
  const {brush, tool} = model, on = tool === "brush", {title, fills, width: [min, max]} = layerOf(brush.layer), {stroke, stretch, kind, width} = brush;
  const take = (mode: BrushMode) => {
    // The same button puts the brush down again.
    model.setTool(on && brush.mode === mode ? "select" : "brush");
    brush.setMode(mode);
    model.select(null);
  };
  const erasing = !stroke && brush.mode === "erase", name = kind === "along" ? "Width" : "Brush size";
  return <Group title={title} label={title} actions={<span className={styles.metrics}>{stretch ? Math.round(stretch.to-stretch.from)+" m selected" : stroke ? "Freehand selected" : ""}</span>}>
    <div className={styles.picker}>
      {modes.map(([mode, label, icon, hint]) => <Pick key={mode} name={label} icon={<Icon name={icon} size={16}/>} on={on && brush.mode === mode} title={hint} onClick={() => take(mode)}/>)}
      <Pick name="Delete" icon={<Icon name="trash" size={16}/>} shortcut="X" disabled={!stroke} onClick={model.erase} title="Delete the selected stroke"/>
    </div>
    <div role="group" aria-label={title+" surface"}><Seg choices={fills.map(f => [f.id, f.label] as const)} value={brush.look.fill} disabled={erasing} onChoose={fill => brush.setLook({fill})}/></div>
    <div className={styles.stack}>
      <div className={styles.row}>{name}
        <NumberBox label={title+" "+name.toLowerCase()} value={width} min={min} max={max} step={.5} suffix="m" set={v => brush.setWidth(v)}/>
      </div>
      <Slider label={"Adjust "+title.toLowerCase()+" "+name.toLowerCase()} value={width} min={min} max={max} step={.5} set={brush.setWidth}/>
    </div>
    <div className={styles.row} role="group" aria-label={title+" ends"}>Ends
      <Seg choices={cuts} value={brush.look.ease ? "eased" : "square"} disabled={kind !== "along"} onChoose={end => brush.setLook({ease: end === "eased"})}/>
    </div>
    <div className={styles.row} role="group" aria-label={title+" terrain"} title="Flatten makes the ground level with the road. Keep only changes its surface and leaves the hills.">Terrain
      <Seg choices={lands} value={brush.look.drape ? "keep" : "level"} disabled={erasing} onChoose={land => brush.setLook({drape: land === "keep"})}/>
    </div>
    <p className={styles.note}>{on ? notes[brush.mode] : stretch ? "Pull an end or the outer edge to change it." : stroke ? "Change its surface or size, or delete it with X."
      : "Choose a brush, or click painted ground to change it."}</p>
  </Group>;
}
