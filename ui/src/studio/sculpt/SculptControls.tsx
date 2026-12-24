import {Group, Pick, Reset, Shape} from "../StudioPanel";
import styles from "../StudioPanel.module.css";
import type {Studio} from "../useStudio";
import type {Sculpt} from "./sculpt";

const TOOLS: {kind: Sculpt; name: string; path: string; title: string}[] = [
  {kind: "raise", name: "Raise", path: "M2 17Q9 17 12 9Q15 1 18 9Q21 17 28 17", title: "Hold to let the land grow"},
  {kind: "lower", name: "Lower", path: "M2 4Q9 4 12 11Q15 19 18 11Q21 4 28 4", title: "Hold to let the land sink"},
  {kind: "smooth", name: "Smooth", path: "M2 12Q8 5 15 10Q22 15 28 8", title: "Hold to take bumps and edges out of the land"},
  {kind: "flatten", name: "Flatten", path: "M2 17L8 9H22L28 17", title: "Hold to bring the land to the height where you press"},
];

/** The brush that shapes the land. The road keeps its height, and the land runs out towards it. */
export function SculptControls({model}: {model: Studio}) {
  const {sculpt: {look, setLook, possible, shaped, clear}, tool} = model, on = tool === "sculpt";
  const take = (kind: Sculpt) => {
    // The same button puts the brush down again.
    model.setTool(on && look.kind === kind ? "select" : "sculpt");
    setLook({kind});
    model.select(null);
  };
  return <Group title="Shape terrain" label="Shape terrain" off={!possible} actions={<Reset title="Remove everything shaped by hand" disabled={!shaped || !possible} onClick={clear}/>}>
    <div className={styles.picker}>
      {TOOLS.map(({kind, name, path, title}) => <Pick key={kind} name={name} title={title} on={on && look.kind === kind} icon={<Shape path={path}/>} onClick={() => take(kind)}/>)}
    </div>
    {!possible && <p className={styles.note}>{model.land ? "Not on opened tracks yet." : "Space has no land to shape."}</p>}
  </Group>;
}
