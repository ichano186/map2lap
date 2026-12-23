import {NumberBox, Slider} from "../StudioFields";
import {Group, Pick, Reset, Shape} from "../StudioPanel";
import styles from "../StudioPanel.module.css";
import type {Studio} from "../useStudio";
import {bySpeed, SCULPT_LIMITS, type Sculpt} from "./sculpt";

const TOOLS: {kind: Sculpt; name: string; path: string; title: string}[] = [
  {kind: "raise", name: "Raise", path: "M2 17Q9 17 12 9Q15 1 18 9Q21 17 28 17", title: "Hold to let the land grow"},
  {kind: "lower", name: "Lower", path: "M2 4Q9 4 12 11Q15 19 18 11Q21 4 28 4", title: "Hold to let the land sink"},
  {kind: "smooth", name: "Smooth", path: "M2 12Q8 5 15 10Q22 15 28 8", title: "Hold to take bumps and edges out of the land"},
  {kind: "flatten", name: "Flatten", path: "M2 17L8 9H22L28 17", title: "Hold to bring the land to the height where you press"},
];

/** The brush that shapes the land. The road keeps its height, and the land runs out towards it. */
export function SculptControls({model}: {model: Studio}) {
  const {sculpt: {look, setLook, possible, shaped, clear}, tool} = model, on = tool === "sculpt", moves = bySpeed(look.kind);
  const take = (kind: Sculpt) => {
    // The same button puts the brush down again.
    model.setTool(on && look.kind === kind ? "select" : "sculpt");
    setLook({kind});
    model.select(null);
  };
  const field = (label: string, value: number, [min, max]: readonly [number, number], step: number, suffix: string, set: (v: number) => void, off = false) =>
    <fieldset className={styles.stack} disabled={off}>
      <div className={styles.row}>{label}<NumberBox label={"Terrain "+label.toLowerCase()} value={value} min={min} max={max} step={step} suffix={suffix} set={set}/></div>
      <Slider label={"Adjust terrain "+label.toLowerCase()} value={value} min={min} max={max} step={step} set={set}/>
    </fieldset>;
  const share = (key: "strength" | "soft", label: string, off = false) => {
    const [min, max] = SCULPT_LIMITS[key];
    return field(label, Math.round(100*look[key]), [100*min, 100*max], 1, "%", v => setLook({[key]: v/100}), off);
  };
  return <Group title="Shape terrain" label="Shape terrain" off={!possible} actions={<Reset title="Remove everything shaped by hand" disabled={!shaped || !possible} onClick={clear}/>}>
    <div className={styles.picker}>
      {TOOLS.map(({kind, name, path, title}) => <Pick key={kind} name={name} title={title} on={on && look.kind === kind} icon={<Shape path={path}/>} onClick={() => take(kind)}/>)}
    </div>
    {field("Brush size", look.size, SCULPT_LIMITS.size, 1, "m", size => setLook({size}))}
    {field("Speed", look.speed, SCULPT_LIMITS.speed, .2, "m/s", speed => setLook({speed}), !moves)}
    {share("strength", "Strength", moves)}
    {share("soft", "Soft edge")}
    <p className={styles.note}>{model.land ? "Not on opened tracks yet." : !possible ? "Space has no land to shape." : on ? "Hold on the land, longer for more. Press Esc when you are done." : "The road keeps its height."}</p>
  </Group>;
}
