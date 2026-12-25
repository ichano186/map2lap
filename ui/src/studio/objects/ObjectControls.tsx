import {useState} from "react";
import {AssetLibrary} from "../../editor/library/AssetLibrary";
import {GroupLibrary} from "../../editor/library/GroupLibrary";
import {ModelLibrary} from "../../editor/library/ModelLibrary";
import {Icon} from "../StudioIcons";
import {Group, Pick} from "../StudioPanel";
import styles from "../StudioPanel.module.css";
import {mixtureOf, named} from "./libraryRefs";
import own from "./Objects.module.css";
import {useShortcuts} from "../useShortcuts";
import type {Studio} from "../useStudio";

/** Told in Fast Design. */
export const FINISH_ROAD = "Finish your road first. When the road changes, Fast Design places its objects anew. Objects you placed or changed stay.";

/** The keys of the object tools and the window of the library. They work wherever the panel is scrolled to. */
export function ObjectLibrary({model}: {model: Studio}) {
  const {objects, tool} = model, wiping = tool === "remove", [busy, setBusy] = useState(false), [groupBusy, setGroupBusy] = useState(false);
  // With something selected, X belongs to the Studio's own key for deleting it.
  const transform = () => { model.setGraph(false); objects.take("select"); };
  useShortcuts(model.active && !objects.library, {v: transform, t: transform, q: () => objects.take("insert"), c: () => objects.take("copy"),
    x: !model.selection && (() => objects.wipe(false)), shift: wiping && (() => objects.setBrush(!objects.brush))});
  return objects.library && <AssetLibrary tab={objects.library} onTab={tab => objects.openLibrary(tab === "groups" ? "groups" : "objects")} onClose={objects.closeLibrary} busy={busy || groupBusy}
    objects={<ModelLibrary embedded open={objects.library === "objects"} onBusy={setBusy} replace={0} onClose={objects.closeLibrary} onChoose={chosen => objects.insert(named(chosen))}/>}
    groups={<GroupLibrary open={objects.library === "groups"} onBusy={setGroupBusy} onClose={objects.closeLibrary}
      onChoose={(group, models) => objects.paint(mixtureOf(group, models))}/>}/>;
}

export const some = (n: number) => n.toLocaleString("en")+(n === 1 ? " object" : " objects");

/** The tools for objects placed by hand, in the left panel of Design. The values of an object and of the brushes are below the view. */
export function ObjectControls({model}: {model: Studio}) {
  const {objects, tool} = model, {selected, count, hidden, brush} = objects, wiping = tool === "remove";
  const erase = () => selected.length ? model.erase() : objects.wipe(false);
  const metrics = selected.length ? some(selected.length)+" selected" : count ? some(count)+(hidden ? ", "+hidden+" hidden" : "") : "";
  return <Group title="Objects" label="Objects" actions={<span className={styles.metrics}>{metrics}</span>}>
    <div className={styles.picker+" "+own.tools}>
      <Pick name="Transform" icon={<Icon name="move" size={16}/>} shortcut="T" on={tool === "select"} onClick={() => { model.setGraph(false); objects.take("select"); }} title="Click an object, Ctrl adds more, or drag a rectangle. Drag an object to move it. Shift, Ctrl and Alt with the wheel turn, raise and size it, Ctrl and Alt together tilt it. Also V"/>
      <Pick name="Insert" icon={<Icon name="plus" size={16}/>} shortcut="Q" on={tool === "insert"} onClick={() => objects.take("insert")} title="Choose an object from your library and place it"/>
      <Pick name="Copy" icon={<Icon name="new" size={16}/>} shortcut="C" on={tool === "copy"} onClick={() => objects.take("copy")} title="Place copies of an object or of the selection"/>
      <Pick name="Delete" icon={<Icon name="trash" size={16}/>} shortcut="X" on={wiping && !brush} onClick={erase} title="Delete the selection, or click objects to delete them"/>
      <Pick name="Delete brush" icon={<Icon name="erase" size={16}/>} on={wiping && brush} onClick={() => objects.wipe(true)} title="Drag over objects to delete all under the brush, or with less Strength to thin them out. Shift switches between Delete and its brush"/>
    </div>
  </Group>;
}
