import {useEffect, useState} from "react";
import {MaterialLibrary} from "../../editor/library/MaterialLibrary";
import {materialPreview} from "../../editor/library/library";
import {NumberBox, Slider} from "../StudioFields";
import {Icon} from "../StudioIcons";
import {Group, Pick} from "../StudioPanel";
import styles from "../StudioPanel.module.css";
import {notice, type Studio} from "../useStudio";
import {groundMaterial, groundScan} from "./library";
import {GROUND_LIMITS} from "./strokes";

/** What the Library calls these textures, null for one that is not in it. */
function useNames(ids: string[]) {
  const [names, setNames] = useState<Record<string, string | null>>({}), key = ids.join();
  useEffect(() => {
    let live = true;
    void Promise.all(key.split(",").map(async id => [id, await groundMaterial(id).then(m => m.name.replace(/ \((1K|painted)\)$/, ""), () => null)] as const))
      .then(all => { if (live) setNames(Object.fromEntries(all)); });
    return () => { live = false; };
  }, [key]);
  return names;
}

/** The texture brush. It changes how the land looks and leaves its shape and grip alone. */
export function GroundControls({model}: {model: Studio}) {
  const {ground: {look, setLook, setMix, choices, pick}, tool} = model, on = tool === "texture", names = useNames(choices);
  // The window keeps its search and page while it is closed.
  const [library, setLibrary] = useState<boolean | null>(null);
  const hold = () => { model.setTool("texture"); model.select(null); };
  const take = (id: string, leave = false) => {
    pick(id, leave);
    hold();
    // Read it now, so it is there with the first stroke.
    groundScan(id).catch(() => notice("Could not read this texture", "Check that Map2Lap is running and choose it again."));
  };
  // The button of the brush in hand puts it down again.
  const toggle = (same: boolean, start: () => void) => { if (same) model.setTool("select"); else start(); };
  const share = (key: "strength" | "soft", label: string) => {
    const [min, max] = GROUND_LIMITS[key], percent = Math.round(100*look[key]);
    return <div className={styles.stack}>
      <div className={styles.row}>{label}
        <NumberBox label={"Texture "+label.toLowerCase()} value={percent} min={100*min} max={100*max} step={1} suffix="%" set={v => setLook({[key]: v/100})}/>
      </div>
      <Slider label={"Adjust texture "+label.toLowerCase()} value={percent} min={100*min} max={100*max} set={v => setLook({[key]: v/100})}/>
    </div>;
  };
  // The land of an opened track has pictures of its own, which this brush cannot change yet.
  return <Group title="Ground textures" label="Ground textures" off={!!model.land}>
    <div className={styles.picker}>
      <Pick name="Library…" icon={<Icon name="open" size={16}/>} title="Choose another texture of the Library" onClick={() => setLibrary(true)}/>
      <Pick name="Erase" icon={<Icon name="cut" size={16}/>} on={on && look.erase} title="Take painted textures away" onClick={() => toggle(on && look.erase, () => { setLook({erase: true}); hold(); })}/>
      <Pick name="Mix" icon={<Icon name="shuffle" size={16}/>} on={look.mix} title="Paint with two or three textures in natural patches"
        onClick={() => { setMix(!look.mix); hold(); }}/>
      {choices.map(id => {
        const name = names[id], same = on && !look.erase && look.textures.includes(id), mixing = look.mix && on;
        return <Pick key={id} name={name ?? (name === null ? "Not in the Library" : "…")} disabled={name === null} on={same} title={!name ? undefined : mixing ? (same ? "Take "+name+" out of the mix" : "Add "+name+" to the mix") : "Paint with "+name}
          icon={<img src={materialPreview(id)} alt="" decoding="async"/>} onClick={() => toggle(same && !mixing, () => take(id, same))}/>;
      })}
    </div>
    {library !== null && <MaterialLibrary open={library} target="Texture brush" action="Paint with it" reason={null} busy={false} error={null}
      onApply={id => { take(id); return Promise.resolve(true); }} onClose={() => setLibrary(false)}/>}
    <div className={styles.stack}>
      <div className={styles.row}>Brush size
        <NumberBox label="Texture brush size" value={look.size} min={GROUND_LIMITS.size[0]} max={GROUND_LIMITS.size[1]} step={.5} suffix="m" set={size => setLook({size})}/>
      </div>
      <Slider label="Adjust texture brush size" value={look.size} min={GROUND_LIMITS.size[0]} max={GROUND_LIMITS.size[1]} step={.5} set={size => setLook({size})}/>
    </div>
    <fieldset className={styles.stack} disabled={!look.mix}>
      <div className={styles.row}>Patch size
        <NumberBox label="Texture patch size" value={look.patch} min={GROUND_LIMITS.patch[0]} max={GROUND_LIMITS.patch[1]} step={.5} suffix="m" set={patch => setLook({patch})}/>
      </div>
      <Slider label="Adjust texture patch size" value={look.patch} min={GROUND_LIMITS.patch[0]} max={GROUND_LIMITS.patch[1]} step={.5} set={patch => setLook({patch})}/>
    </fieldset>
    {share("strength", "Strength")}
    {share("soft", "Soft edge")}
    <p className={styles.note}>{model.land ? "Not on opened tracks yet." : on && look.mix && !look.erase && look.textures.length < 2 ? "Choose one or two more textures for the mix." : on ? "Drag over the land. Press Esc when you are done." : "Only changes the look. Runoff changes the grip."}</p>
  </Group>;
}
