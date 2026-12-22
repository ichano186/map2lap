import {fitArc} from "./arcs";
import {makeCorner} from "./corners";
import {PHI, suggestedSweep, type Curve} from "./curves";
import {applyCurve, dissolve, handles} from "./layout";
import {useShortcuts} from "./useShortcuts";
import type {Studio} from "./useStudio";

/** The shapes of a section in the order of their keys. */
export const KINDS = ["auto","line","bezier","arc","spiral"] as const;
export type Kind = typeof KINDS[number];

/** Give the selected section another shape. An arc asked for once more fits its neighbours again. */
export function reshape({plan,road,section:i,change}: Studio, kind: Kind) {
  const shape = plan.nodes[i].curve, part = road.sections[i];
  if (kind===shape.kind && kind!=="arc") return;
  const sweep = "sweep" in shape ? shape.sweep : suggestedSweep(part);
  const curve: Curve = kind==="bezier" ? handles(part) : kind==="spiral" ? {kind,sweep,ratio:1/PHI} :
    kind==="arc" ? {kind,sweep,fit:{ratio:1}} : {kind};
  change(fitArc(applyCurve(plan,i,curve),i));
}

/** Turn the selected corner back into a point of the curve. */
export function toCurve({plan,selectedNode:i,change,select}: Studio) {
  const {curve,id} = plan.nodes[i];
  if (curve.kind!=="corner") return;
  const done = dissolve(plan,i);
  if (change(done)) select({point:done.nodes.findIndex(node=>node.id===id)});
}

/** Turn the selected point into a street corner where the road allows one. */
export function toCorner({plan,selectedNode:i,change}: Studio) {
  const done = plan.nodes[i].curve.kind==="corner" ? null : makeCorner(plan,i);
  if (done) change(done);
}

/** The number keys choose the shape of the selection. They work with the right panel closed too. */
export function useShapeKeys(model: Studio) {
  const {plan,section,selectedNode:point,level,active} = model;
  const onSection = point<0 && section>=0 && !plan.nodes[section].gap;
  useShortcuts(active && !level, point>=0 ? {1:()=>toCurve(model),2:()=>toCorner(model)} :
    onSection ? Object.fromEntries(KINDS.map((kind,k)=>[k+1,()=>reshape(model,kind)])) : {});
}
