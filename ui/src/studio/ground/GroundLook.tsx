import {useEffect, useState} from "react";
import {MaterialLibrary} from "../../editor/library/MaterialLibrary";
import {materialPreview} from "../../editor/library/library";
import {covers, css, hill, OwnColour, Swatch} from "../BaseGround";
import {COVERS, type Cover} from "../landscape";
import {Icon} from "../StudioIcons";
import {Pick} from "../StudioPanel";
import panel from "../StudioPanel.module.css";
import {notice, type Studio} from "../useStudio";
import styles from "./GroundLook.module.css";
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
  return colour ? <Swatch shades={[colour, colour]}/> : ground ? <Swatch shades={hill(id as Cover)}/> : <img src={materialPreview(base)} alt="" decoding="async"/>;
}

/** What the texture brush paints: the textures, their mix and the colour. shown: it has its place below the view now. off: another brush is in hand. */
export function GroundLook({model, shown, off}: {model: Studio; shown: boolean; off: boolean}) {
  const {ground: {look, setMix, choices, pick, dye}} = model, {textures} = look, last = textures.at(-1)!, {base, colour} = textureOf(last);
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
  /** The texture in hand that a tile stands for. A new colour shows on the tile of its texture until it is on the track and has one of its own. */
  const inHand = (id: string) => textures.find(t => t === id) ?? (textureOf(id).colour ? undefined : textures.find(t => textureOf(t).base === id && !choices.includes(t)));
  return <>
    {shown && <fieldset disabled={off} className={styles.look} aria-label="Texture">
      <div className={styles.choose}>
        <div className={panel.picker+" "+styles.tiles} role="group" aria-label="Textures">
          {[...COVERS, ...choices].map(id => { const held = inHand(id);
            return <Pick key={id} name={nameOf(id)} disabled={names[textureOf(id).base] === null} on={!!held} title={nameOf(id)}
              icon={<Sample id={held && held === last && draft ? base+draft : held ?? id}/>} onClick={() => take(id, true)}/>; })}
        </div>
        <div className={panel.picker}>
          <Pick name="Library…" icon={<Icon name="open" size={16}/>} title="Choose another texture of the Library" onClick={() => setLibrary(true)}/>
          <Pick name="Mix" icon={<Icon name="shuffle" size={16}/>} on={look.mix} title="Paint with two or three textures in natural patches" onClick={() => { setMix(!look.mix); hold(); }}/>
        </div>
      </div>
      <OwnColour className={styles.colour} title={"The colour tints "+nameOf(last)} colour={draft ?? colour ?? css(mean)} paint={paint}/>
    </fieldset>}
    {library !== null && <MaterialLibrary open={library} target="Texture brush" action="Paint with it" reason={null} busy={false} error={null}
      onApply={id => { take(id); return Promise.resolve(true); }} onClose={() => setLibrary(false)}/>}
  </>;
}
