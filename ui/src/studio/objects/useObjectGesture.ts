import {useEffect, useEffectEvent, useRef, useState} from "react";
import {distance} from "../curves";
import type {Vec} from "../curves";
import type {Layout} from "../layout";
import type {Space} from "../usePlanGesture";
import type {Studio} from "../useStudio";
import {changeObjects} from "./objects";
import {along} from "./stamp";

type Place = {clientX: number; clientY: number; ctrlKey?: boolean; metaKey?: boolean};
/** One press of the mouse with a tool for objects. */
export type ObjectPress =
  | {do: "place" | "none"}
  | {do: "pick"; id: number; more: boolean}
  | {do: "source"; id: number}
  | {do: "remove"; id: number}
  | {do: "drag"; id: number; more: boolean; ids: number[]; from: Vec; h: number; lift: number; plan: Layout}
  | {do: "frame"; a: Place; more: boolean; otherwise: () => void}
  | {do: "wipe" | "strew"; path: Vec[]};
export interface ObjectMarks {frame?: {a: Place; b: Place}; ring?: (Vec & {h: number})[]; plants?: boolean}

/** The most points of a stroke that the scatter takes. */
const LONGEST = 5000;
/** Inserting, choosing, moving, copying, deleting and painting objects, for the plan and the 3D view alike. */
export function useObjectGesture(model: Studio, space: Space) {
  const [marks, setMarks] = useState<ObjectMarks>({});
  const {objects, plan, tool} = model, {group} = objects, painting = tool === "group" && !!group.mixture;
  /** Where the group brush last was, to show there what new numbers do. */
  const rest = useRef<Place | null>(null), stroke = useRef<Vec[] | null>(null);
  /** The land under the pointer. Null beside it. */
  const ground = (e: Place): Vec | null => { const at = space.land ? space.land(e) : undefined; return at === undefined ? space.world(e, 0) : at && {x: at.x, y: at.y}; };
  const level = (p: Vec) => space.level?.(p) ?? 0;
  const ringAt = (e: Place) => {
    const at = ground(e);
    if (!at) { setMarks({}); return null; }
    const radius = painting ? group.size.radius : objects.radius;
    setMarks({plants: painting, ring: Array.from({length: 48}, (_, i) => { const p = {x: at.x+radius*Math.cos(i*Math.PI/24), y: at.y+radius*Math.sin(i*Math.PI/24)}; return {...p, h: level(p)}; })});
    return at;
  };
  /** What the brush would take: only what can be seen. */
  const under = (path: Vec[]) => [...along(plan.objects, path, objects.radius).filter(id => !objects.isHidden(id)), ...objects.wildAlong(path)];
  /** Where a dragged object goes. The pointer keeps hold of the same point of it, also uphill. */
  const shift = (e: Place, g: Extract<ObjectPress, {do: "drag"}>) => {
    let p = space.world(e, g.h);
    if (space.level) for (let k = 0; k < 4 && p; k++) {
      const h = space.level({x: p.x, y: p.y});
      if (h === null) break;
      p = space.world(e, g.h+h-g.lift) ?? p;
    }
    return p && {x: p.x-g.from.x, y: p.y-g.from.y};
  };

  /** Null where the press belongs to the camera or to another tool. otherwise: what a plain click beside every object does. */
  const press = (e: Place, otherwise: () => void): ObjectPress | null => {
    if (model.workspace !== "design" || tool === "brush" || tool === "pan") return null;
    if (tool === "insert" || tool === "copy" && objects.stamp) return {do: "place"};
    if (painting) { const at = ringAt(e); if (at) stroke.current = [at]; return at ? {do: "strew", path: stroke.current!} : null; }
    if (tool === "remove" && objects.brush) { const at = ringAt(e); return at ? {do: "wipe", path: [at]} : null; }
    const hit = objects.objectAt(e, tool === "remove"), more = !!(e.ctrlKey || e.metaKey);
    if (tool === "copy") return hit ? {do: "source", id: hit.id} : {do: "none"};
    if (tool === "remove") return hit ? {do: "remove", id: hit.id} : {do: "none"};
    // In the hand by itself: a drag moves an object, and beside one it draws a rectangle.
    const from = hit && space.world(e, hit.h), foot = hit && objects.placeOf(hit.id);
    if (hit && from && foot) {
      const ids = objects.selected.includes(hit.id) ? objects.selected : more ? [...objects.selected, hit.id] : [hit.id];
      return {do: "drag", id: hit.id, more, ids, from, h: hit.h, lift: level(foot), plan};
    }
    return hit ? {do: "pick", id: hit.id, more} : {do: "frame", a: {clientX: e.clientX, clientY: e.clientY}, more, otherwise};
  };
  const toggled = (id: number, more: boolean) => !more ? [id] : objects.selected.includes(id) ? objects.selected.filter(i => i !== id) : [...objects.selected, id];
  const move = (e: Place, g: ObjectPress, moved: boolean, finish: boolean) => {
    if (g.do === "drag") {
      if (!moved) { if (finish) objects.choose(toggled(g.id, g.more)); return; }
      const by = shift(e, g);
      if (!by) { if (finish) model.cancel(); return; }
      if (g.ids.some(id => id < 0)) {
        const got = objects.own(g.plan, g.ids);
        if (!got) { model.cancel(); return; }
        g.plan = got.plan; g.ids = got.ids;
      }
      if (!g.ids.every(id => objects.selected.includes(id))) objects.choose(g.ids);
      model.change(changeObjects(g.plan, new Set(g.ids), p => ({...p, x: p.x+by.x, y: p.y+by.y})), !finish);
    } else if (g.do === "wipe") {
      const at = ringAt(e);
      if (at) g.path.push(at);
      const ids = under(g.path);
      if (finish) objects.remove(ids); else objects.setDoomed(ids);
    } else if (g.do === "strew") {
      const at = ringAt(e);
      // A click stays where it began, since the ring has shown what grows there.
      if (moved && at && g.path.length < LONGEST && distance(at, g.path.at(-1)!) >= group.size.radius/20) g.path.push(at);
      if (!finish) return group.preview(g.path);
      stroke.current = rest.current = null;
      group.finish(g.path);
    } else if (g.do === "frame") {
      if (!finish) { if (moved) setMarks({frame: {a: g.a, b: {clientX: e.clientX, clientY: e.clientY}}}); return; }
      setMarks({});
      if (!moved) return g.otherwise();
      const inside = objects.objectsIn(g.a, e);
      objects.choose(g.more ? [...objects.selected, ...inside] : inside);
    } else if (finish && !moved) {
      if (g.do === "place") { const at = ground(e); if (at) objects.place(at); }
      if (g.do === "pick") objects.choose(toggled(g.id, g.more));
      if (g.do === "source") objects.pickCopy([g.id]);
      if (g.do === "remove") objects.remove([g.id]);
    } else if (g.do === "place") hover(e);
  };
  /** Carry what is in the hand along, and show what the brush would take. */
  const hover = (e: Place) => {
    if (objects.stamp) objects.setAt(ground(e));
    else if (painting) {
      const at = ringAt(e);
      rest.current = at && {clientX: e.clientX, clientY: e.clientY};
      if (at) group.preview([at]); else group.hide();
    }
    else if (tool === "remove" && objects.brush) { const at = ringAt(e); objects.setDoomed(at ? under([at]) : []); }
  };
  /** Show what new numbers of the brush do at the pointer, and along a stroke under way. */
  const again = useEffectEvent(() => { if (stroke.current) group.preview(stroke.current); else if (rest.current) hover(rest.current); });
  useEffect(() => { if (painting) again(); else rest.current = stroke.current = null; }, [painting, group.size, group.mixture]);
  const hide = () => {
    if (painting) { group.hide(); rest.current = stroke.current = null; }
    if (marks.frame || marks.ring) setMarks({});
    if (objects.at) objects.setAt(null);
    if (objects.doomed.length) objects.setDoomed([]);
  };
  return {marks, press, move, hover, hide, hovering: !!objects.stamp || painting || tool === "remove" && objects.brush};
}
