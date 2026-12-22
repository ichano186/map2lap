import {settleCorners} from "./corners";
import {curveAt, distance, minus, mul, plus, type Section} from "./curves";
import {movePoint, next, trace, type Layout} from "./layout";

/** Stretch the chord of a section about its start until the measured size fits. Only its end point moves. A corner there
 * slides along with its legs, so measure again after each step. Pure. */
function resize(plan: Layout, i: number, target: number, measure: (part: Section) => number): Layout {
  let result = plan;
  for (let k=0; k<40; k++) {
    const part = trace(result).sections[i], size = measure(part);
    if (Math.abs(size-target) < 1e-7) break;
    const j = next(result, i), chord = minus(part.b, part.a);
    result = settleCorners(movePoint(result, j, plus(part.b, mul(chord, target/size-1))));
  }
  return result;
}

/** Give a straight its exact length in metres. Pure. */
export function setLength(plan: Layout, i: number, length: number) {
  return plan.nodes[i].curve.kind === "line" ? resize(plan, i, length, part => distance(part.a, part.b)) : plan;
}

/** Give an arc or the start of a spiral its exact radius. The angle and the direction at the start stay. Pure. */
export function setRadius(plan: Layout, i: number, radius: number) {
  const {kind} = plan.nodes[i].curve;
  return kind === "arc" || kind === "spiral" ? resize(plan, i, radius, part => curveAt(part, 0).radius) : plan;
}
