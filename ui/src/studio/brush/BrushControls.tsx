import {Seg} from "../../components/Seg";
import {Icon} from "../StudioIcons";
import {Group, Pick} from "../StudioPanel";
import styles from "../StudioPanel.module.css";
import type {Studio} from "../useStudio";
import {layerOf} from "./layers";
import type {BrushMode} from "./useBrush";

const modes = [
  ["along", "Along road", "merge", "Drag beside the road. It follows the road on that side"],
  ["free", "Freehand", "freehand", "Drag anywhere. It follows the mouse and moves with the road later"],
  ["erase", "Erase", "erase", "Drag over runoff to take it away, that of the design too"],
] as const;
const lands = [["level", "Road level"], ["keep", "Follow terrain"]] as const;
const cuts = [["square", "Straight"], ["eased", "Slanted"]] as const;
export const notes: Record<BrushMode, string> = {
  along: "Drag along the road, on the side where it belongs. Press Esc when you are done.",
  free: "Drag to paint, or click for a single spot. Press Esc when you are done.",
  erase: "Drag over runoff to take it away. That of a design goes up to the shoulder. Press Esc when you are done.",
};

/** The brush for one layer. With a stroke selected it shows and changes that one. */
export function BrushControls({model}: {model: Studio}) {
  const {brush, tool} = model, on = tool === "brush", {title, fills} = layerOf(brush.layer), {stroke, stretch, kind} = brush;
  const take = (mode: BrushMode) => {
    // The same button puts the brush down again.
    model.setTool(on && brush.mode === mode ? "select" : "brush");
    brush.setMode(mode);
    model.select(null);
  };
  const erasing = !stroke && brush.mode === "erase";
  return <Group title={title} label={title} actions={<span className={styles.metrics}>{stretch ? Math.round(stretch.to-stretch.from)+" m selected" : stroke ? "Freehand selected" : ""}</span>}>
    <div role="group" aria-label={title+" surface"}><Seg choices={fills.map(f => [f.id, f.label] as const)} value={brush.look.fill} disabled={erasing} onChoose={fill => brush.setLook({fill})}/></div>
    <div className={styles.picker}>
      {modes.map(([mode, label, icon, hint]) => <Pick key={mode} name={label} icon={<Icon name={icon} size={16}/>} on={on && brush.mode === mode} title={hint} onClick={() => take(mode)}/>)}
      <Pick name="Delete" icon={<Icon name="trash" size={16}/>} shortcut="X" disabled={!stroke} onClick={model.erase} title="Delete the selected stroke"/>
    </div>
    <div className={styles.row} role="group" aria-label={title+" ends"}>Ends
      <Seg choices={cuts} value={brush.look.ease ? "eased" : "square"} disabled={kind !== "along"} onChoose={end => brush.setLook({ease: end === "eased"})}/>
    </div>
    <div className={styles.row} role="group" aria-label={title+" terrain"} title="Road level brings the ground to the height of the road. Follow terrain only changes its surface and leaves the hills.">Height
      <Seg className={styles.sides} choices={lands} value={brush.look.drape ? "keep" : "level"} disabled={erasing} onChoose={land => brush.setLook({drape: land === "keep"})}/>
    </div>
  </Group>;
}
