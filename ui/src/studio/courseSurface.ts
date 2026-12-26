import type {Route} from "./curves";
import {isLap, type Layout} from "./layout";
import type {Elevation} from "./profile";
import {ribbon, type RoadGuide} from "./road";
import {startShape} from "./startPit";

/** Metres of road behind the finish line of a route. */
const RUNOUT = 4;

/** The road of a layout with the start line and the pits that its author has placed. An opened track keeps its own on its finished land.
 * start: its start and pits where they are known already. Pure. */
export function courseSurface(plan: Layout, road: Route, elevation: Elevation, start = startShape(plan, road, elevation)): ReturnType<typeof ribbon> & RoadGuide {
  const looks = plan.looks && {looks: plan.looks};
  if (plan.land || !start) return {...ribbon(plan, road, elevation), ...looks};
  const pits = plan.pit === undefined ? undefined : start.ground, {places}=start.grid;
  const line = plan.grid && (!isLap(plan) || places) ? {start:start.line,finish:places?.finish?.s ?? (isLap(plan) ? start.line : road.length-RUNOUT)} : undefined;
  return {...ribbon(plan, road, elevation, start.stations), ...pits !== undefined && {pits}, ...line && {line}, ...plan.grid && {grid: start.grid}, ...looks, drawn: true};
}
