import {laneLimits, lanesOf, setLanes, setLaneWidth} from "./lanes";
import {LANES} from "./layout";
import {NumberBox} from "./StudioFields";
import type {Studio} from "./useStudio";
import styles from "./LaneFields.module.css";

/** The lanes of the whole road, beside what a design puts along it. */
export function LaneFields({model: {plan, change}}: {model: Studio}) {
  const lanes = lanesOf(plan), [min, max] = laneLimits(lanes), opened = !!plan.land;
  return <fieldset className={styles.lanes} disabled={opened} title={opened ? "An opened track keeps its painted lanes" : "Traffic in Assetto Corsa drives on these lanes"}>
    <label>Lanes <NumberBox label="Lanes" value={lanes} min={LANES[0]} max={LANES[1]} step={1} suffix="" set={v => change(setLanes(plan, Math.round(v)))}/></label>
    <label>Lane width <NumberBox label="Width of all lanes" value={plan.width/lanes} min={min} max={max} step={.25} suffix="m" set={v => change(setLaneWidth(plan, v))}/></label>
  </fieldset>;
}
