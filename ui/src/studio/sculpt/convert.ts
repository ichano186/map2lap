import {smooth, terrainFor} from "../landscape";
import {trace, type Layout} from "../layout";
import {profile} from "../profile";
import {ribbon} from "../road";
import {shapeTerrain, terrainSites} from "../terrain";
import {painter} from "./painter";
import type {Relief} from "./relief";
import {bySpeed, type Dab, type SculptStroke} from "./sculpt";

/** The first brush had one height for a whole stroke, and places without a time. Share out the time that gives this height. Pure. */
function timed(s: SculptStroke): SculptStroke {
  if (s.path.some(p => p.length as number !== 2)) return s;
  // A brush that passes by presses with the mean of its share over its width.
  const mean = Array.from({length: 50}, (_, i) => smooth(Math.min(1, (i+.5)/50/s.soft))).reduce((n, v) => n+v/50, 0), whole = bySpeed(s.kind) ? 1 : .1;
  return {...s, path: s.path.map(([x, z], i): Dab => { const [ax, az] = s.path[i-1] ?? [x, z]; return [x, z, s.path.length > 1 ? whole*Math.hypot(x-ax, z-az)/(s.size*mean) : whole]; })};
}
/** Layouts first held the strokes of the brush in place of the land that they made. Lay them once. Pure. */
export function fromStrokes(plan: Layout, strokes: SculptStroke[]): Relief | undefined {
  const road = trace(plan), settings = terrainFor(plan), {sculpted, positions, triangles} = shapeTerrain(terrainSites(ribbon(plan, road, profile(plan, road)), settings.width, plan.fastDesign), settings);
  if (!sculpted) return undefined;
  const hand = painter(sculpted, positions, triangles);
  strokes.forEach(s => hand.lay(timed(s)));
  return hand.relief();
}
