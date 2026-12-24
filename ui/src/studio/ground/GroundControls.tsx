import {useEffect, useState} from "react";
import {MaterialLibrary} from "../../editor/library/MaterialLibrary";
import {materialPreview} from "../../editor/library/library";
import {covers, css, hill, LandChoice, Swatch} from "../BaseGround";
import {COVERS, type Cover} from "../landscape";
import {Icon} from "../StudioIcons";
import {Group, Pick} from "../StudioPanel";
import styles from "../StudioPanel.module.css";
import {notice, type Studio} from "../useStudio";
import {groundMaterial, groundMean, groundScan} from "./library";
import {textureOf} from "./strokes";

/** What the Library calls these textures, null for one that is not in it. */
function useNames(ids: string[]) {
  const [names, setNames] = useState<Record<string, string | null>>({}), key = ids.join();
  useEffect(() => {
    let live = true;
    void Promise.all(key.split(",").filter(Boolean).map(async id => [id, await groundMaterial(id).then(m => m.name.replace(/ \((1K|painted)\)$/, ""), () => null)] as const))
      .then(all => { if (live) setNames(Object.fromEntries(all)); });
    return () => { live = false; };
  }, [key]);
  return names;
}
/** The mean colour of a texture, grey until it is known. */
function useMean(base: string) {
  const [mean, setMean] = useState<{base: string; colour: number} | null>(null);
  useEffect(() => {
    let live = true;
    groundMean(base).then(colour => { if (live) setMean({base, colour}); }, () => {});
    return () => { live = false; };
  }, [base]);
  return mean?.base === base ? mean.colour : 0x808080;
}
/** A texture as a small picture. One in another colour shows the colour. */
function Sample({id}: {id: string}) {
  const {base, ground, colour} = textureOf(id);
  return ground ? <Swatch shades={hill(id as Cover)}/> : colour ? <Swatch shades={[colour, colour]}/> : <img src={materialPreview(base)} alt="" decoding="async"/>;
}

/** The texture brush. It changes how the land looks and leaves its shape and grip alone. */
export function GroundControls({model}: {model: Studio}) {
  const {ground: {look, setLook, setMix, choices, pick, dye}, tool} = model, on = tool === "texture", {textures} = look, last = textures.at(-1)!, {base, colour} = textureOf(last);
  const names = useNames([...new Set([...choices, ...textures].map(id => textureOf(id)).filter(t => !t.ground).map(t => t.base))]), mean = useMean(base), [draft, setDraft] = useState<string | null>(null);
  const nameOf = (id: string) => { const t = textureOf(id); return t.ground ? covers[t.ground] : names[t.base] === null ? "Not in the Library" : names[t.base] ?? "…"; };
  // The window keeps its search and page while it is closed.
  const [library, setLibrary] = useState<boolean | null>(null);
  const hold = () => { model.setTool("texture"); model.select(null); };
  // Read it now, so it is there with the first stroke.
  const read = (id: string) => { hold(); groundScan(id).catch(() => notice("Could not read this texture", "Check that Map2Lap is running and choose it again.")); };
  const take = (id: string, leave = false) => { pick(id, leave); read(id); };
  const paint = (tint: string, preview: boolean) => {
    setDraft(preview ? tint : null);
    if (!preview) { dye(tint); read(base+tint); }
  };
  // The button of the brush in hand puts it down again.
  const toggle = (erase: boolean) => { if (on && look.erase === erase) model.setTool("select"); else { setLook({erase}); hold(); } };
  const choice = (id: string) => ({on: textures.includes(id), pick: () => take(id, true)});
  // The land of an opened track has pictures of its own, which this brush cannot change yet.
  return <Group title="Ground textures" label="Ground textures" off={!!model.land}>
    <LandChoice title="Texture" hint="Choose what the brush paints" note={(look.mix ? "Choose two or three for the mix. " : "")+"A colour tints "+nameOf(last)+"."} name={nameOf(last)} shades={[]} colour={draft ?? colour ?? css(mean)} paint={paint}
      face={<>{textures.map(id => <Sample key={id} id={draft && id === last ? base+draft : id}/>)}<span>{textures.length > 1 ? "Mix of "+textures.length : nameOf(last)}</span></>}
      ready={COVERS.map(key => ({name: covers[key], shades: hill(key), ...choice(key)}))}
      more={<div className={styles.picker} role="group" aria-label="More textures">
        {choices.map(id => <Pick key={id} name={nameOf(id)} disabled={names[textureOf(id).base] === null} on={textures.includes(id)} icon={<Sample id={id}/>} onClick={choice(id).pick}/>)}
        <Pick name="Library…" icon={<Icon name="open" size={16}/>} title="Choose another texture of the Library" onClick={() => setLibrary(true)}/>
      </div>}/>
    <div className={styles.picker+" "+styles.three}>
      <Pick name="Paint" icon={<Icon name="freehand" size={16}/>} on={on && !look.erase} title="Paint the chosen texture on the land" onClick={() => toggle(false)}/>
      <Pick name="Erase" icon={<Icon name="erase" size={16}/>} on={on && look.erase} title="Take painted textures away" onClick={() => toggle(true)}/>
      <Pick name="Mix" icon={<Icon name="shuffle" size={16}/>} on={look.mix} title="Paint with two or three textures in natural patches"
        onClick={() => { setMix(!look.mix); hold(); }}/>
    </div>
    {library !== null && <MaterialLibrary open={library} target="Texture brush" action="Paint with it" reason={null} busy={false} error={null}
      onApply={id => { take(id); return Promise.resolve(true); }} onClose={() => setLibrary(false)}/>}
    {model.land && <p className={styles.note}>Not on opened tracks yet.</p>}
  </Group>;
}
