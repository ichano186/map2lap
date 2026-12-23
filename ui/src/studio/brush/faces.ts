import {ShapeUtils, Vector2} from "three";
import type {Vec} from "../curves";
import {size2, type Area} from "./area";

/** Whether a loop runs round a place. Pure. */
const within = (loop: Vec[], {x, y}: Vec) => loop.reduce((inside, p, i) => {
  const q = loop[(i+1)%loop.length];
  return (p.y > y) !== (q.y > y) && x < p.x+(q.x-p.x)*(y-p.y)/(q.y-p.y) ? !inside : inside;
}, false);

/** Painted ground as triangles on the plan, its holes left open. Pure. */
export function facesOf({loops}: Pick<Area, "loops">): [Vec, Vec, Vec][] {
  const rims = loops.filter(l => size2(l) > 0), holes = loops.filter(l => size2(l) < 0), ring = (l: Vec[]) => l.map(p => new Vector2(p.x, p.y));
  return rims.flatMap(rim => {
    const own = holes.filter(l => within(rim, l[0]) && !rims.some(o => o !== rim && size2(o) < size2(rim) && within(o, l[0]))), points = [rim, ...own].flat();
    return ShapeUtils.triangulateShape(ring(rim), own.map(ring)).map(([a, b, c]): [Vec, Vec, Vec] => [points[a], points[b], points[c]]);
  });
}
