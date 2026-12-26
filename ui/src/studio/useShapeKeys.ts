import {fitArc} from "./arcs";
import {makeCorner, setCornerRadius} from "./corners";
import {distance, manual, PHI, suggestedSweep, type Curve} from "./curves";
import {applyCurve, dissolve, handles, next, withHandles, type Layout} from "./layout";
import {useShortcuts} from "./useShortcuts";
import {notice, type Studio} from "./useStudio";

/** The shapes of a section in the order of their keys. */
export const KINDS = ["auto","line","bezier","arc","spiral"] as const;
export type Kind = typeof KINDS[number];

/** Curves need two distinct ends. A lap also needs three points unless another section supplies the return path. Pure. */
export function canReshape(plan: Layout, i: number, kind?:Kind) {
  if (kind==="bezier" && plan.nodes[i]?.curve.kind==="band") return true;
  return !!plan.nodes[i] && distance(plan.nodes[i],plan.nodes[next(plan,i)])>0 &&
    (!plan.closed || plan.nodes.length>=3 || plan.nodes.some((p,k)=>k!==i && p.curve.kind==="band"));
}

/** Give the selected section another shape. An arc asked for once more fits its neighbours again. */
export function reshape({plan,road,section:i,change}: Studio, kind: Kind) {
  const shape = plan.nodes[i].curve, part = road.sections[i];
  if (kind===shape.kind && kind!=="arc" || !canReshape(plan,i,kind)) return;
  if (kind==="bezier") {
    if (!manual(shape)) change(withHandles(plan,i,handles(part)));
    return;
  }
  const sweep = "sweep" in shape ? shape.sweep : suggestedSweep(part);
  const curve: Curve = kind==="spiral" ? {kind,sweep,ratio:1/PHI} :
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

/** Both wheel and field keep the last valid corner if the new one cannot meet its approaches. */
export function requestRadius(plan:Layout,i:number,radius:number) {
  const {curve}=plan.nodes[i], result=setCornerRadius(plan,i,radius);
  if (result===plan && curve.kind==="corner" && radius!==curve.radius) {
    const size=radius>curve.radius ? "smaller" : "larger";
    notice("This inside radius does not fit","Try a "+size+" radius or move the adjoining points.");
  }
  return result;
}

/** The number keys choose the shape of the selection. They work with the right panel closed too. */
export function useShapeKeys(model: Studio) {
  const {plan,section,selectedNode:point,level,active} = model;
  const onSection = point<0 && section>=0 && !plan.nodes[section].gap;
  useShortcuts(active && !level, point>=0 ? {1:()=>toCurve(model),2:()=>toCorner(model)} :
    onSection ? Object.fromEntries(KINDS.map((kind,k)=>[k+1,()=>reshape(model,kind)])) : {});
}
