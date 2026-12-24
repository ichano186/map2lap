import {useState} from "react";
import {notes} from "./brush/BrushControls";
import {layerOf} from "./brush/layers";
import {GROUND_LIMITS} from "./ground/strokes";
import {bySpeed, SCULPT_LIMITS} from "./sculpt/sculpt";
import {GROUP} from "./objects/useGroupBrush";
import {WIPE} from "./objects/useObjects";
import {NumberBox, Slider} from "./StudioFields";
import {Icon} from "./StudioIcons";
import styles from "./BrushSettings.module.css";
import panel from "./StudioPanel.module.css";
import type {Studio, Tool} from "./useStudio";

/** The tools of Design that work with a brush. */
type Held = "sculpt" | "brush" | "texture" | "group" | "remove";
const brushes: readonly Tool[] = ["sculpt", "brush", "texture", "group", "remove"] satisfies Held[];
interface Field {label: string; name: string; value: number; limits: readonly [number, number]; step: number; suffix: string;
  /** The end of the slider, where a number may be far larger than what is of use. */
  slide?: number; title?: string; set?: (value: number, live?: boolean) => void}

/** What the brush in hand has, always the same seven values. One without `set` does not apply to it. Sizes are across the brush. Pure. */
export function brushFields({ground, sculpt, brush, objects}: Pick<Studio, "ground" | "sculpt" | "brush"> & {objects: Pick<Studio["objects"], "group" | "radius" | "setRadius">}, held: Held): Field[] {
  const share = (value: number) => Math.round(100*value), percent = ([low, high]: readonly [number, number]) => [100*low, 100*high] as const;
  const {look} = sculpt, coat = ground.look, moves = bySpeed(look.kind), of = {sculpt: "Terrain", texture: "Texture", brush: layerOf(brush.layer).title, group: "Group", remove: "Delete"}[held];
  const {group} = objects, across = ([low, high]: readonly [number, number, ...number[]]) => [2*low, 2*high] as const;
  const size = held === "sculpt" ? {value: look.size, limits: SCULPT_LIMITS.size, step: 1, set: (v: number) => sculpt.setLook({size: v})}
    : held === "texture" ? {value: coat.size, limits: GROUND_LIMITS.size, step: .5, set: (v: number) => ground.setLook({size: v})}
    : held === "group" ? {value: 2*group.size.radius, limits: across(GROUP.radius), step: 1, slide: 100, title: "Shift with the wheel", set: (v: number) => group.set("radius", v/2)}
    : held === "remove" ? {value: 2*objects.radius, limits: across(WIPE), step: 1, slide: 60, title: "Ctrl with the wheel", set: (v: number) => objects.setRadius(v/2)}
    : {value: brush.width, limits: layerOf(brush.layer).width, step: .5, set: brush.setWidth};
  const part = (key: "strength" | "soft", label: string, whole: number): Field => ({label, name: of+" "+label.toLowerCase(), step: 1, suffix: "%", ...held === "brush" || held === "group" || held === "remove" ? {value: whole, limits: [0, 100]}
    : held === "texture" ? {value: share(coat[key]), limits: percent(GROUND_LIMITS[key]), set: v => ground.setLook({[key]: v/100})}
    : {value: share(look[key]), limits: percent(SCULPT_LIMITS[key]), set: key === "strength" && moves ? undefined : v => sculpt.setLook({[key]: v/100})}});
  return [
    // Along the road it is how far the ground reaches from the road, not across the brush.
    {label: held === "brush" && brush.kind === "along" ? "Width" : "Size", name: of+(held === "brush" && brush.kind === "along" ? " width" : " brush size"), suffix: "m", ...size},
    part("strength", "Strength", 100), part("soft", "Soft edge", 0),
    {label: "Speed", name: "Terrain speed", value: look.speed, limits: SCULPT_LIMITS.speed, step: .2, suffix: "m/s", set: held === "sculpt" && moves ? v => sculpt.setLook({speed: v}) : undefined},
    {label: "Patch size", name: "Texture patch size", value: coat.patch, limits: GROUND_LIMITS.patch, step: .5, suffix: "m", set: held === "texture" && coat.mix ? v => ground.setLook({patch: v}) : undefined},
    {label: "Density", name: "Group density", value: group.size.density, limits: [GROUP.density[0], GROUP.density[1]], step: GROUP.density[2], slide: 100, suffix: "/100 m²",
      title: "Objects asked for on 100 square metres (Ctrl with the wheel)", set: held === "group" ? v => group.set("density", v) : undefined},
    {label: "Spacing", name: "Group spacing", value: group.size.spacing, limits: [GROUP.spacing[0], GROUP.spacing[1]], step: GROUP.spacing[2], slide: 20, suffix: "m",
      title: "Least distance to other objects (Alt with the wheel)", set: held === "group" ? v => group.set("spacing", v) : undefined},
  ];
}

const names = {sculpt: "Shape terrain", texture: "Ground textures", group: "Groups", remove: "Delete objects"};

/** What to do with the brush in hand, or what its last stroke did. */
function hint({brush, ground: {look}, objects: {group}, showTerrain}: Studio, held: Held, on: boolean) {
  if (held === "brush" && !on && brush.stroke) return brush.stretch ? "Pull an end or the outer edge to change it." : "Change its surface or size, or delete it with X.";
  if (!on) return "Choose a brush on the left.";
  switch (held) {
    case "brush": return notes[brush.mode];
    case "sculpt": return "Hold on the land, longer for more. Press Esc when you are done.";
    case "group": return showTerrain ? group.note || "Click to plant, or drag to paint. Press Esc when you are done." : "Draw a road first. The brush paints on the land around it.";
    case "remove": return "Drag over objects to delete them. Press Esc when you are done.";
    case "texture": return look.mix && !look.erase && look.textures.length < 2 ? "Choose one or two more under Texture for the mix." : "Drag over the land. The grip stays. Press Esc when you are done.";
  }
}

/** The values of the brush in hand, below the view, one place for all brushes of Design. Each brush keeps its own. With none in hand it shows the last one. */
export function BrushSettings({model}: {model: Studio}) {
  const {tool, brush, sculpt, objects} = model, [last, setLast] = useState<Held>("sculpt"), [open, setOpen] = useState(true), [seen, setSeen] = useState("");
  const now = tool !== "remove" || objects.brush ? tool : "select";
  // Taking up a brush, or selecting what one has painted, brings its values into view. The author can still fold them away.
  const use = brushes.includes(now) ? now : brush.stroke ? "stroke" : "";
  if (use !== seen) { setSeen(use); if (use) setOpen(true); }
  const held = brush.stroke ? "brush" : brushes.includes(now) ? now as Held : last;
  if (held !== last) setLast(held);
  const off = held === "texture" ? !!model.land : held === "sculpt" && !sculpt.possible;
  return <section className={styles.dock} data-open={open} aria-label="Brush">
    <div className={styles.head}><button type="button" onClick={() => setOpen(!open)} aria-expanded={open}><Icon name={open ? "unfold" : "fold"} size={16}/>Brush</button>
      <span className={panel.metrics}>{held === "brush" ? layerOf(brush.layer).title : names[held]}</span>
      <p className={panel.note}>{hint(model, held, now === held)}</p></div>
    {open && <fieldset disabled={off} className={styles.fields}>
      {brushFields(model, held).map(({label, name, value, limits: [min, max], step, slide = max, suffix, title, set}) => <fieldset key={label} className={panel.stack} disabled={!set} title={title}>
        <div className={panel.row}>{label}<NumberBox label={name} value={value} min={min} max={max} step={step} suffix={suffix} set={v => set?.(v)}/></div>
        <Slider label={"Adjust "+name.toLowerCase()} value={Math.min(value, slide)} min={min} max={slide} step={step} set={(v, live) => set?.(v, live)}/>
      </fieldset>)}
    </fieldset>}
  </section>;
}
