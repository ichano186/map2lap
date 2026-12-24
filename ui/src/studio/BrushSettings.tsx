import {useState} from "react";
import {notes} from "./brush/BrushControls";
import {layerOf} from "./brush/layers";
import {GROUND_LIMITS} from "./ground/strokes";
import {bySpeed, SCULPT_LIMITS} from "./sculpt/sculpt";
import {NumberBox, Slider} from "./StudioFields";
import {Group} from "./StudioPanel";
import styles from "./StudioPanel.module.css";
import type {Studio, Tool} from "./useStudio";

/** The tools of Design that work with a brush. */
type Held = "sculpt" | "brush" | "texture";
const brushes: readonly Tool[] = ["sculpt", "brush", "texture"] satisfies Held[];
interface Field {label: string; name: string; value: number; limits: readonly [number, number]; step: number; suffix: string; set?: (value: number, live?: boolean) => void}

/** What the brush in hand has, always the same five values. One without `set` does not apply to it. Pure. */
export function brushFields({ground, sculpt, brush}: Pick<Studio, "ground" | "sculpt" | "brush">, held: Held): Field[] {
  const share = (value: number) => Math.round(100*value), percent = ([low, high]: readonly [number, number]) => [100*low, 100*high] as const;
  const {look} = sculpt, coat = ground.look, moves = bySpeed(look.kind), of = {sculpt: "Terrain", texture: "Texture", brush: layerOf(brush.layer).title}[held];
  const size = held === "sculpt" ? {value: look.size, limits: SCULPT_LIMITS.size, step: 1, set: (v: number) => sculpt.setLook({size: v})}
    : held === "texture" ? {value: coat.size, limits: GROUND_LIMITS.size, step: .5, set: (v: number) => ground.setLook({size: v})}
    : {value: brush.width, limits: layerOf(brush.layer).width, step: .5, set: brush.setWidth};
  const part = (key: "strength" | "soft", label: string, whole: number): Field => ({label, name: of+" "+label.toLowerCase(), step: 1, suffix: "%", ...held === "brush" ? {value: whole, limits: [0, 100]}
    : held === "texture" ? {value: share(coat[key]), limits: percent(GROUND_LIMITS[key]), set: v => ground.setLook({[key]: v/100})}
    : {value: share(look[key]), limits: percent(SCULPT_LIMITS[key]), set: key === "strength" && moves ? undefined : v => sculpt.setLook({[key]: v/100})}});
  return [
    // Along the road it is how far the ground reaches from the road, not across the brush.
    {label: held === "brush" && brush.kind === "along" ? "Width" : "Size", name: of+(held === "brush" && brush.kind === "along" ? " width" : " brush size"), suffix: "m", ...size},
    part("strength", "Strength", 100), part("soft", "Soft edge", 0),
    {label: "Speed", name: "Terrain speed", value: look.speed, limits: SCULPT_LIMITS.speed, step: .2, suffix: "m/s", set: held === "sculpt" && moves ? v => sculpt.setLook({speed: v}) : undefined},
    {label: "Patch size", name: "Texture patch size", value: coat.patch, limits: GROUND_LIMITS.patch, step: .5, suffix: "m", set: held === "texture" && coat.mix ? v => ground.setLook({patch: v}) : undefined},
  ];
}

/** The values of the brush in hand, one block for all brushes of Design. Each brush keeps its own. With none in hand it shows the last one. */
export function BrushSettings({model}: {model: Studio}) {
  const {tool, brush, ground: {look}, sculpt} = model, [last, setLast] = useState<Held>("sculpt");
  const held = brush.stroke ? "brush" : brushes.includes(tool) ? tool as Held : last;
  if (held !== last) setLast(held);
  const on = tool === held, off = held === "texture" ? !!model.land : held === "sculpt" && !sculpt.possible;
  const name = held === "brush" ? layerOf(brush.layer).title : held === "texture" ? "Ground textures" : "Shape terrain";
  const note = held === "brush" && (on || brush.stroke) ? on ? notes[brush.mode] : brush.stretch ? "Pull an end or the outer edge to change it." : "Change its surface or size, or delete it with X."
    : !on ? "Choose a brush above."
    : held === "sculpt" ? "Hold on the land, longer for more. Press Esc when you are done."
    : look.mix && !look.erase && look.textures.length < 2 ? "Choose one or two more textures for the mix." : "Drag over the land. The grip stays. Press Esc when you are done.";
  return <Group title="Brush" label="Brush" off={off} actions={<span className={styles.metrics}>{name}</span>}>
    {brushFields(model, held).map(({label, name: full, value, limits: [min, max], step, suffix, set}) => <fieldset key={label} className={styles.stack} disabled={!set}>
      <div className={styles.row}>{label}<NumberBox label={full} value={value} min={min} max={max} step={step} suffix={suffix} set={v => set?.(v)}/></div>
      <Slider label={"Adjust "+full.toLowerCase()} value={value} min={min} max={max} step={step} set={(v, live) => set?.(v, live)}/>
    </fieldset>)}
    <p className={styles.note}>{note}</p>
  </Group>;
}
