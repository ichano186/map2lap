import {Seg} from "../../components/Seg";
import {modelName} from "../../editor/library/ModelDetails";
import {ModelLibrary} from "../../editor/library/ModelLibrary";
import {NumberBox} from "../StudioFields";
import {Icon} from "../StudioIcons";
import {Group, Pick} from "../StudioPanel";
import styles from "../StudioPanel.module.css";
import {useShortcuts} from "../useShortcuts";
import type {Studio} from "../useStudio";
import {RAISE, SCALE} from "./objects";
import {WIPE} from "./useObjects";

export const FINISH_ROAD = "Finish your road first. When the road changes, Fast Design places its objects anew. Objects you placed or changed stay.";
const modes = [["one", "One"], ["brush", "Brush"]] as const;
const hints: Partial<Record<Studio["tool"], string>> = {
  insert: "Click the ground to place it. Esc ends Insert.",
  transform: "Drag an object to move it. Shift, Ctrl and Alt with the wheel turn, raise and size it.",
  copy: "Click an object to copy it, then click where to place it. Esc ends Copy.",
  remove: "Click an object to delete it. Shift switches to the brush.",
};

/** The tools for objects placed by hand. */
export function ObjectControls({model}: {model: Studio}) {
  const {objects, tool} = model, {selected, values, count, hidden, brush} = objects, wiping = tool === "remove";
  const toSelect = () => objects.take("select");
  const erase = () => selected.length ? model.erase() : objects.take("remove");
  // With something selected, X belongs to the Studio's own key for deleting it.
  useShortcuts(model.active && !objects.library, {v: toSelect, q: () => objects.take("insert"), t: () => objects.take("transform"), c: () => objects.take("copy"), x: !model.selection && erase,
    shift: wiping && (() => objects.setBrush(!brush))});
  const field = (key: "turn" | "raise" | "scale", name: string, min: number, max: number, step: number, suffix: string, factor = 1) => <div className={styles.row}>{name}
    <fieldset disabled={!values} className={styles.fields}>
      <NumberBox label={"Object "+name.toLowerCase()} value={(values?.[key] ?? (key === "scale" ? 1 : 0))*factor} min={min} max={max} step={step} suffix={suffix} set={v => objects.set(key, v/factor)}/>
    </fieldset>
  </div>;
  const some = (n: number) => n.toLocaleString("en")+(n === 1 ? " object" : " objects");
  return <Group title="Objects" label="Objects" actions={<span className={styles.metrics}>{selected.length ? some(selected.length)+" selected" : count ? some(count)+(hidden ? ", "+hidden+" hidden" : "") : ""}</span>}>
    <div className={styles.picker}>
      <Pick name="Select" icon={<Icon name="select" size={16}/>} shortcut="V" on={tool === "select"} onClick={toSelect} title="Click an object, Ctrl adds more, or drag a rectangle"/>
      <Pick name="Insert" icon={<Icon name="plus" size={16}/>} shortcut="Q" on={tool === "insert"} onClick={() => objects.take("insert")} title="Choose an object from your library and place it"/>
      <Pick name="Transform" icon={<Icon name="move" size={16}/>} shortcut="T" on={tool === "transform"} onClick={() => objects.take("transform")} title="Move, turn, raise and size objects"/>
      <Pick name="Copy" icon={<Icon name="new" size={16}/>} shortcut="C" on={tool === "copy"} onClick={() => objects.take("copy")} title="Place copies of an object or of the selection"/>
      <Pick name="Delete" icon={<Icon name="trash" size={16}/>} shortcut="X" on={wiping} onClick={erase} title="Delete the selection, or click objects to delete them"/>
    </div>
    {field("turn", "Turn", -180, 180, 5, "°")}
    {field("raise", "Raise", -RAISE, RAISE, .1, "m")}
    {field("scale", "Size", 100*SCALE[0], 100*SCALE[1], 5, "%", 100)}
    <div className={styles.row} role="group" aria-label="Delete with">Delete
      <Seg choices={modes} value={brush ? "brush" : "one"} disabled={!wiping} onChoose={mode => objects.setBrush(mode === "brush")}/>
    </div>
    <div className={styles.row}>Brush radius
      <fieldset disabled={!wiping || !brush} className={styles.fields}>
        <NumberBox label="Delete brush radius" value={objects.radius} min={WIPE[0]} max={WIPE[1]} step={.5} suffix="m" set={objects.setRadius}/>
      </fieldset>
    </div>
    <p className={styles.note+" "+styles.steady}>{wiping && brush ? "Drag over objects to delete them. Ctrl with the wheel changes the radius." : hints[tool] ?? "Click an object to select it, or insert one from your library."}</p>
    <p className={styles.note}>{FINISH_ROAD}</p>
    {objects.library && <ModelLibrary replace={0} onClose={objects.closeLibrary} onChoose={chosen => objects.insert({id: chosen.id, name: modelName(chosen).slice(0, 200)})}/>}
  </Group>;
}
