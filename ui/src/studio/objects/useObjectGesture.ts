import {useState} from "react";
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
  | {do: "wipe"; path: Vec[]};
export interface ObjectMarks {frame?: {a: Place; b: Place}; ring?: (Vec & {h: number})[]}

/** Inserting, choosing, moving, copying and deleting objects, for the plan and the 3D view alike. */
export function useObjectGesture(model: Studio, space: Space) {
  const [marks, setMarks] = useState<ObjectMarks>({});
  const {objects, plan, tool} = model;
  /** The land under the pointer. Null beside it. */
  const ground = (e: Place): Vec | null => { const at = space.land ? space.land(e) : undefined; return at === undefined ? space.world(e, 0) : at && {x: at.x, y: at.y}; };
  const level = (p: Vec) => space.level?.(p) ?? 0;
  const ringAt = (e: Place) => {
    const at = ground(e);
    if (!at) { setMarks({}); return null; }
    setMarks({ring: Array.from({length: 48}, (_, i) => { const p = {x: at.x+objects.radius*Math.cos(i*Math.PI/24), y: at.y+objects.radius*Math.sin(i*Math.PI/24)}; return {...p, h: level(p)}; })});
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
    if (tool === "remove" && objects.brush) { const at = ringAt(e); return at ? {do: "wipe", path: [at]} : null; }
    const hit = objects.objectAt(e, tool === "remove"), more = !!(e.ctrlKey || e.metaKey);
    if (tool === "copy") return hit ? {do: "source", id: hit.id} : {do: "none"};
    if (tool === "remove") return hit ? {do: "remove", id: hit.id} : {do: "none"};
    if (tool === "transform") {
      const from = hit && space.world(e, hit.h);
      if (!hit || !from) return null;
      const ids = objects.selected.includes(hit.id) ? objects.selected : more ? [...objects.selected, hit.id] : [hit.id], foot = objects.placeOf(hit.id);
      if (!foot) return null;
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
    else if (tool === "remove" && objects.brush) { const at = ringAt(e); objects.setDoomed(at ? under([at]) : []); }
  };
  const hide = () => {
    if (marks.frame || marks.ring) setMarks({});
    if (objects.at) objects.setAt(null);
    if (objects.doomed.length) objects.setDoomed([]);
  };
  return {marks, press, move, hover, hide, hovering: !!objects.stamp || tool === "remove" && objects.brush};
}
