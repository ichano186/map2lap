import {useState} from "react";
import {Seg} from "../../components/Seg";
import {modelName} from "../../editor/library/ModelDetails";
import {AssetLibrary} from "../../editor/library/AssetLibrary";
import {GroupLibrary} from "../../editor/library/GroupLibrary";
import {ModelLibrary, type LibraryModel} from "../../editor/library/ModelLibrary";
import {NumberBox} from "../StudioFields";
import {Icon} from "../StudioIcons";
import {Group, Pick} from "../StudioPanel";
import styles from "../StudioPanel.module.css";
import own from "./Objects.module.css";
import {useShortcuts} from "../useShortcuts";
import type {Studio} from "../useStudio";
import {RAISE, SCALE} from "./objects";

/** Told in Fast Design. */
export const FINISH_ROAD = "Finish your road first. When the road changes, Fast Design places its objects anew. Objects you placed or changed stay.";
const named = (model: LibraryModel) => ({id: model.id, name: modelName(model).slice(0, 200)});
const modes = [["one", "One"], ["brush", "Brush"]] as const;

/** The keys of the object tools and the window of the library. They work wherever the panel is scrolled to. */
export function ObjectLibrary({model}: {model: Studio}) {
  const {objects, tool} = model, wiping = tool === "remove", [busy, setBusy] = useState(false), [groupBusy, setGroupBusy] = useState(false);
  // With something selected, X belongs to the Studio's own key for deleting it.
  useShortcuts(model.active && !objects.library, {v: () => objects.take("select"), q: () => objects.take("insert"), t: () => objects.take("transform"), c: () => objects.take("copy"),
    x: !model.selection && (() => objects.take("remove")), shift: wiping && (() => objects.setBrush(!objects.brush))});
  return objects.library && <AssetLibrary tab={objects.library} onTab={tab => objects.openLibrary(tab === "groups" ? "groups" : "objects")} onClose={objects.closeLibrary} busy={busy || groupBusy}
    objects={<ModelLibrary embedded open={objects.library === "objects"} onBusy={setBusy} replace={0} onClose={objects.closeLibrary} onChoose={chosen => objects.insert(named(chosen))}/>}
    groups={<GroupLibrary open={objects.library === "groups"} onBusy={setGroupBusy} onClose={objects.closeLibrary}
      onChoose={({name, entries, randomPosition}, models) => objects.paint({name, entries, randomPosition, models: models.map(named)})}/>}/>;
}

/** The tools for objects placed by hand, in the left panel of Design. The brush of Groups and Delete has its size below the view. */
export function ObjectControls({model}: {model: Studio}) {
  const {objects, tool} = model, {selected, values, count, hidden, brush} = objects, wiping = tool === "remove";
  const erase = () => selected.length ? model.erase() : objects.take("remove");
  const field = (key: "turn" | "raise" | "scale", name: string, min: number, max: number, step: number, suffix: string, factor = 1) => <div>{name}
    <NumberBox label={"Object "+name.toLowerCase()} value={(values?.[key] ?? (key === "scale" ? 1 : 0))*factor} min={min} max={max} step={step} suffix={suffix} set={v => objects.set(key, v/factor)}/>
  </div>;
  const some = (n: number) => n.toLocaleString("en")+(n === 1 ? " object" : " objects");
  const metrics = selected.length ? some(selected.length)+" selected" : count ? some(count)+(hidden ? ", "+hidden+" hidden" : "") : "";
  return <Group title="Objects" label="Objects" actions={<span className={styles.metrics}>{metrics}</span>}>
    <div className={styles.picker+" "+own.tools}>
      <Pick name="Select" icon={<Icon name="select" size={16}/>} shortcut="V" on={tool === "select"} onClick={() => objects.take("select")} title="Click an object, Ctrl adds more, or drag a rectangle"/>
      <Pick name="Insert" icon={<Icon name="plus" size={16}/>} shortcut="Q" on={tool === "insert"} onClick={() => objects.take("insert")} title="Choose an object from your library and place it"/>
      <Pick name="Transform" icon={<Icon name="move" size={16}/>} shortcut="T" on={tool === "transform"} onClick={() => objects.take("transform")} title="Drag an object to move it. Shift, Ctrl and Alt with the wheel turn, raise and size it"/>
      <Pick name="Copy" icon={<Icon name="new" size={16}/>} shortcut="C" on={tool === "copy"} onClick={() => objects.take("copy")} title="Place copies of an object or of the selection"/>
      <Pick name="Delete" icon={<Icon name="trash" size={16}/>} shortcut="X" on={wiping} onClick={erase} title="Delete the selection, or click objects to delete them. Shift switches between one and the brush"/>
      <Pick name="Groups" icon={<Icon name="group" size={16}/>} on={tool === "group"} onClick={() => objects.take("group")} title="Choose a mixture from your library and paint it on the ground. Shift, Ctrl and Alt with the wheel change size, density and spacing"/>
    </div>
    <fieldset disabled={!values} className={styles.fields}><div className={own.values}>
      {field("turn", "Turn", -180, 180, 5, "°")}
      {field("raise", "Raise", -RAISE, RAISE, .1, "m")}
      {field("scale", "Size", 100*SCALE[0], 100*SCALE[1], 5, "%", 100)}
    </div></fieldset>
    <div className={styles.row} role="group" aria-label="Delete with">Delete with
      <Seg className={styles.sides} choices={modes} value={brush ? "brush" : "one"} disabled={!wiping} onChoose={mode => objects.setBrush(mode === "brush")}/></div>
  </Group>;
}
