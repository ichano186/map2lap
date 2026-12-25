import {Seg} from "../components/Seg";
import {ChoiceWindow, css, LandChoice} from "./BaseGround";
import {linesOf, PAVES, roadColour, type Pave, type RoadLines, type RoadLook} from "./roadLook";
import type {Studio} from "./useStudio";
import panel from "./StudioPanel.module.css";
import styles from "./RoadControls.module.css";

const names: Record<Pave, string> = {asphalt: "Asphalt", dark: "Dark asphalt", racing: "Race track", bleached: "Sun-bleached", patched: "Patched", cracked: "Cracked",
  concrete: "Concrete", setts: "Cobbles", gravel: "Gravel", dirt: "Dirt"};
const plain = (look: RoadLook) => { const c = css(roadColour(look)); return [c, c]; };
const edges = [["none", "None"], ["solid", "Solid"], ["dashed", "Dashed"]] as const;
const centres = [["none", "None"], ["dashed", "Dashed"], ["solid", "Solid"], ["double", "Double"]] as const;
const colours = [["white", "White"], ["yellow", "Yellow"]] as const;
const summary = ({edge, centre}: RoadLines) => edge === "none" ? centre === "none" ? "None" : "Centre" : centre === "none" ? "Edges" : "Edges & centre";

/** What the road is paved with, and the lines painted on it. A design brings both until the author chooses a surface. */
export function RoadControls({model}: {model: Studio}) {
  const {plan, change} = model, {fastDesign: design, paving} = plan;
  return <RoadChoices look={paving} designed={!!design} own={model.land ? "From track" : undefined} set={(look, preview) => change({...plan, paving: look}, preview)}/>;
}

export function RoadChoices({look, designed, own, set}: {look?: RoadLook; designed: boolean; own?: string; set: (look: RoadLook, preview?: boolean) => void}) {
  const mine = !designed || !!look?.surface, surface = look?.surface ?? "asphalt", lines = linesOf(look);
  const lanes = look?.lanes === undefined ? {} : {lanes: look.lanes};
  const draw = (patch: Partial<RoadLines>) => set({...look, lines: {...lines, ...patch}});
  return <section className={panel.block} aria-label="Road">
    <div className={panel.row}><h3>Road</h3></div>
    <LandChoice title="Surface" hint="Choose what the road is paved with" note="The grip stays that of asphalt. A colour tints the chosen surface." own={own}
      name={mine ? names[surface] : "From design"} shades={plain(mine ? look ?? {} : {})} colour={css(roadColour(look))}
      paint={(colour, preview) => set({...look, surface, colour}, preview)}
      ready={[...designed ? [{name: "From design", on: !mine, shades: plain({}), pick: () => { if (mine) set({lines: look?.lines, ...lanes}); }}] : [],
        ...PAVES.map(key => ({name: names[key], on: mine && key === surface && !look?.colour, shades: plain({surface: key}),
          pick: () => { if (!look?.surface || key !== surface || look.colour) set({surface: key, lines: look?.lines, ...lanes}); }}))]}/>
    <ChoiceWindow title="Lines" hint={mine ? "Choose the painted lines" : "Choose a surface first. The road of a design has its lines in the picture"} own={own ?? (mine ? undefined : "From design")} face={summary(lines)}>
      {([["Edges", edges, "edge", "edgeColour"], ["Centre", centres, "centre", "centreColour"]] as const).map(([title, kinds, kind, colour]) =>
        <fieldset key={title} className={panel.stack+" "+styles.lines} aria-label={title}>
          <strong>{title}</strong>
          <Seg choices={kinds as readonly (readonly [string, string])[]} value={lines[kind]} onChoose={value => draw({[kind]: value})}/>
          <Seg choices={colours} value={lines[colour]} disabled={lines[kind] === "none"} onChoose={value => draw({[colour]: value})}/>
        </fieldset>)}
      <p className={panel.note}>Lines keep their width on a road of any width.</p>
    </ChoiceWindow>
  </section>;
}
