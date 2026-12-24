import {useState} from "react";
import {Seg} from "../../components/Seg";
import {modelName} from "../../editor/library/ModelDetails";
import {AssetLibrary} from "../../editor/library/AssetLibrary";
import {GroupLibrary} from "../../editor/library/GroupLibrary";
import {ModelLibrary, type LibraryModel} from "../../editor/library/ModelLibrary";
import {NumberBox} from "../StudioFields";
import {Icon} from "../StudioIcons";
import {Pick} from "../StudioPanel";
import styles from "../StudioPanel.module.css";
import dock from "./Objects.module.css";
import {useShortcuts} from "../useShortcuts";
import {GROUP} from "./useGroupBrush";
import type {Studio} from "../useStudio";
import {RAISE, SCALE} from "./objects";
import {WIPE} from "./useObjects";

export const FINISH_ROAD = "Finish your road first. When the road changes, Fast Design places its objects anew. Objects you placed or changed stay.";
const named = (model: LibraryModel) => ({id: model.id, name: modelName(model).slice(0, 200)});
const modes = [["one", "One"], ["brush", "Brush"]] as const;
const hints: Partial<Record<Studio["tool"], string>> = {
  insert: "Click the ground to place it. Esc ends Insert.",
  transform: "Drag an object to move it. Shift, Ctrl and Alt with the wheel turn, raise and size it.",
  copy: "Click an object to copy it, then click where to place it. Esc ends Copy.",
  remove: "Click an object to delete it. Shift switches to the brush.",
  group: "Click to plant, or drag to paint. Shift, Ctrl and Alt with the wheel change radius, density and spacing.",
};

/** The tools for objects placed by hand, below the view in Design. */
export function ObjectControls({model}: {model: Studio}) {
  const {objects, tool} = model, {selected, values, count, hidden, brush} = objects, wiping = tool === "remove";
  const {group} = objects, planting = !!group.mixture, [open, setOpen] = useState(true), [busy, setBusy] = useState(false), [groupBusy, setGroupBusy] = useState(false);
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
  const mixed = (key: keyof typeof GROUP, name: string, suffix: string, title: string) => <div className={styles.row} title={title}>{name}
    <fieldset disabled={!planting} className={styles.fields}>
      <NumberBox label={"Group "+name.toLowerCase()} value={group.size[key]} min={GROUP[key][0]} max={GROUP[key][1]} step={GROUP[key][2]} suffix={suffix} set={v => group.set(key, v)}/>
    </fieldset>
  </div>;
  const some = (n: number) => n.toLocaleString("en")+(n === 1 ? " object" : " objects");
  return <section className={dock.dock} data-open={open} aria-label="Objects">
    <div className={dock.head}><button type="button" onClick={() => setOpen(!open)} aria-expanded={open}><Icon name={open ? "unfold" : "fold"} size={16}/>Objects</button>
      <span className={styles.metrics}>{selected.length ? some(selected.length)+" selected" : count ? some(count)+(hidden ? ", "+hidden+" hidden" : "") : ""}</span>
      <p className={styles.note}>{planting && !model.showTerrain ? "Draw a road first. The brush paints on the land around it." : planting && group.note ? group.note : wiping && brush ? "Drag over objects to delete them. Ctrl with the wheel changes the radius." : hints[tool] ?? "Click an object to select it, or insert one from your library."}</p></div>
    {open && <div className={dock.columns}>
      <div className={styles.picker}>
      <Pick name="Select" icon={<Icon name="select" size={16}/>} shortcut="V" on={tool === "select"} onClick={toSelect} title="Click an object, Ctrl adds more, or drag a rectangle"/>
      <Pick name="Insert" icon={<Icon name="plus" size={16}/>} shortcut="Q" on={tool === "insert"} onClick={() => objects.take("insert")} title="Choose an object from your library and place it"/>
      <Pick name="Transform" icon={<Icon name="move" size={16}/>} shortcut="T" on={tool === "transform"} onClick={() => objects.take("transform")} title="Move, turn, raise and size objects"/>
      <Pick name="Copy" icon={<Icon name="new" size={16}/>} shortcut="C" on={tool === "copy"} onClick={() => objects.take("copy")} title="Place copies of an object or of the selection"/>
      <Pick name="Delete" icon={<Icon name="trash" size={16}/>} shortcut="X" on={wiping} onClick={erase} title="Delete the selection, or click objects to delete them"/>
      <Pick name="Groups" icon={<Icon name="group" size={16}/>} on={tool === "group"} onClick={() => objects.take("group")} title="Choose a mixture from your library and paint it on the ground"/>
      </div>
      <div className={dock.column}><h4>Selected</h4>
        {field("turn", "Turn", -180, 180, 5, "°")}
        {field("raise", "Raise", -RAISE, RAISE, .1, "m")}
        {field("scale", "Size", 100*SCALE[0], 100*SCALE[1], 5, "%", 100)}
      </div>
      <div className={dock.column}><h4>Group</h4>
        {mixed("radius", "Radius", "m", "Radius of the brush (Shift with the wheel)")}
        {mixed("density", "Density", "/100 m²", "Objects asked for on 100 square metres (Ctrl with the wheel)")}
        {mixed("spacing", "Spacing", "m", "Least distance to other objects (Alt with the wheel)")}
      </div>
      <div className={dock.column}><h4>Delete</h4>
        <div className={dock.wipe}>
          <div role="group" aria-label="Delete with"><Seg choices={modes} value={brush ? "brush" : "one"} disabled={!wiping} onChoose={mode => objects.setBrush(mode === "brush")}/></div>
          <fieldset disabled={!wiping || !brush} className={styles.fields} title="Radius of the brush (Ctrl with the wheel)">
            <NumberBox label="Delete brush radius" value={objects.radius} min={WIPE[0]} max={WIPE[1]} step={.5} suffix="m" set={objects.setRadius}/>
          </fieldset>
        </div>
      </div>
      <p className={styles.note}>{FINISH_ROAD}</p>
    </div>}
    {objects.library && <AssetLibrary tab={objects.library} onTab={tab => objects.openLibrary(tab === "groups" ? "groups" : "objects")} onClose={objects.closeLibrary} busy={busy || groupBusy}
      objects={<ModelLibrary embedded open={objects.library === "objects"} onBusy={setBusy} replace={0} onClose={objects.closeLibrary} onChoose={chosen => objects.insert(named(chosen))}/>}
      groups={<GroupLibrary open={objects.library === "groups"} onBusy={setGroupBusy} onClose={objects.closeLibrary}
        onChoose={({name, entries, randomPosition}, models) => objects.paint({name, entries, randomPosition, models: models.map(named)})}/>}/>}
  </section>;
}
