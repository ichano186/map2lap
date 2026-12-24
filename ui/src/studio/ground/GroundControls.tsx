import {Icon} from "../StudioIcons";
import {Group, Pick} from "../StudioPanel";
import styles from "../StudioPanel.module.css";
import type {Studio} from "../useStudio";

/** The texture brush. It changes how the land looks and leaves its shape and grip alone. What it paints is below the view (GroundLook). */
export function GroundControls({model}: {model: Studio}) {
  const {ground: {look, setLook}, tool} = model, on = tool === "texture";
  // The button of the brush in hand puts it down again.
  const toggle = (erase: boolean) => { if (on && look.erase === erase) model.setTool("select"); else { setLook({erase}); model.setTool("texture"); model.select(null); } };
  // The land of an opened track has pictures of its own, which this brush cannot change yet.
  return <Group title="Ground textures" label="Ground textures" off={!!model.land}>
    <div className={styles.picker}>
      <Pick name="Paint" icon={<Icon name="freehand" size={16}/>} on={on && !look.erase} title="Paint textures on the land. Choose them below the view" onClick={() => toggle(false)}/>
      <Pick name="Erase" icon={<Icon name="erase" size={16}/>} on={on && look.erase} title="Take painted textures away" onClick={() => toggle(true)}/>
    </div>
    {model.land && <p className={styles.note}>Not on opened tracks yet.</p>}
  </Group>;
}
