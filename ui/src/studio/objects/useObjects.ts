import {useMemo, useRef, useState} from "react";
import type {studioPreview} from "../../editor/scene/studioPreview";
import type {WheelKeys} from "../../editor/types";
import {BRUSH_RADIUS} from "../brush/size";
import type {Vec} from "../curves";
import type {Layout} from "../layout";
import type {Selection, Tool} from "../useStudio";
import {clear, grasp, LANDSCAPE, type Picked} from "./generated";
import {forgetGuest} from "./modelStore";
import {changeObjects, MAX_CLEARED, MAX_OBJECTS, poseOf, removeObjects, type ModelRef} from "./objects";
import {along, held, near, pickUp, put, thinned, turnedBy, UNCHANGED, type Look, type Stamp} from "./stamp";
import {newSeed, useGroupBrush, type Mixture} from "./useGroupBrush";

const NONE: ReadonlySet<number> = new Set();

export type ObjectView = Pick<ReturnType<typeof studioPreview>, "objectAt" | "objectsIn" | "outline" | "picked" | "wildAt" | "strew" | "unstrew" | "withoutVegetation">;
interface Session {
  /** saved: the layout without the change that is being dragged. */
  plan: Layout; saved: Layout; tool: Tool; selection: Selection; select: (s: Selection) => void; setTool: (t: Tool) => void;
  change: (draft: Layout, preview?: boolean) => boolean; notice: (title: string, message: string) => void;
}

/** The objects that the author places by hand: what is chosen, what is in the hand, and every change to them. */
export function useObjects({plan, saved, tool, selection, select, setTool, change, notice}: Session) {
  const [stamp, setStamp] = useState<Stamp | null>(null), [look, setLook] = useState<Look>(UNCHANGED), [at, setAt] = useState<Vec | null>(null);
  const [library, setLibrary] = useState<"objects" | "groups" | null>(null), [brush, setBrush] = useState(false), [radius, setRadius] = useState(5), [share, setShare] = useState(1), [doomed, setDoomed] = useState<readonly number[]>([]);
  const [status, setStatus] = useState<{hidden: ReadonlySet<number>; missing: string[]; landscape: number}>({hidden: NONE, missing: [], landscape: 0});
  /** The first generated object that is chosen, for the fields. */
  const [lead, setLead] = useState<(Picked & {number: number}) | null>(null);
  const view = useRef<ObjectView | null>(null), named = useRef("");
  /** Drawn before the stroke: a click takes just what the ring has marked. */
  const lot = useRef(0);
  /** What the last change made of generated objects, until React has drawn the new selection. */
  const taken = useRef<{of: readonly number[]; ids: number[]} | null>(null);
  const chosen = selection && "objects" in selection ? selection.objects : null;
  // Undo, redo and the brush may take away what was chosen, and a new landscape has other objects.
  const selected = useMemo(() => { const there = new Set(plan.objects?.rows.map(r => r[0])); return chosen?.filter(id => id < 0 ? Math.floor((-id-1)/LANDSCAPE) === status.landscape : there.has(id)) ?? []; }, [plan.objects, chosen, status.landscape]);
  const inHand = tool === "insert" || tool === "copy" ? stamp : null;
  const shown = useMemo(() => held(plan, inHand, at, look), [plan, inHand, at, look]);

  const choose = (ids: readonly number[]) => { setLead(ids[0] < 0 ? view.current?.picked([ids[0]])[0] ?? null : null); select(ids.length ? {objects: [...new Set(ids)]} : null); };
  const [showVegetation,setShowVegetation]=useState(true);
  const toggleVegetation=()=>{
    if (showVegetation && selected.length) choose(view.current?.withoutVegetation(selected) ?? []);
    setDoomed([]);
    setShowVegetation(!showVegetation);
  };
  const full = () => notice("Object limit reached", "A blueprint holds "+MAX_OBJECTS.toLocaleString("en")+" objects of your own.");
  const group = useGroupBrush({plan, active: tool === "group", view, change, full});
  /** A layout in which all these objects are the author's, with their numbers there. */
  const own = (from: Layout, ids: readonly number[]) => {
    const got = ids.some(id => id < 0) ? grasp(from, ids, view.current?.picked(ids) ?? []) : {plan: from, ids: [...ids]};
    if (!got) full();
    return got;
  };
  const pickCopy = (ids: readonly number[]) => { const got = own(plan, ids); if (!got?.ids.length) return; setStamp(pickUp(got.plan, got.ids)); setLook(UNCHANGED); setAt(null); select(null); };
  /** Take up a tool. The same button puts it down again. */
  const take = (next: Tool) => {
    setAt(null);
    setDoomed([]);
    if (next === "insert" || next === "group") return setLibrary(next === "insert" ? "objects" : "groups");
    if (next === tool) return setTool("select");
    if (next === "copy") { if (selected.length) pickCopy(selected); else setStamp(null); }
    if (next === "remove") select(null);
    setTool(next);
  };
  /** Take up Delete for single objects or with the brush. The one in the hand is put down. */
  const wipe = (all: boolean) => {
    setBrush(all);
    if (tool !== "remove" || brush === all) take("remove");
  };
  const insert = (ref: ModelRef) => {
    forgetGuest(ref.id);
    setLibrary(null);
    setStamp([{ref, pose: {x: 0, y: 0, turn: 0, raise: 0, scale: 1}}]);
    setLook(UNCHANGED);
    setAt(null);
    select(null);
    setTool("insert");
  };
  const paint = (mixture: Mixture) => {
    setLibrary(null);
    group.choose(mixture);
    select(null);
    setTool("group");
  };
  const place = (where: Vec) => {
    if (!inHand) return;
    const next = put(plan, inHand, where, look);
    if (!next) return full();
    change(next);
  };
  /** What the delete brush takes along a path: of the objects that can be seen, its share. */
  const under = (path: readonly Vec[]) => thinned([...along(plan.objects, path, radius).filter(id => !status.hidden.has(id)), ...view.current?.wildAt(near(path, radius)) ?? []], share, lot.current);
  /** Take away what the brush has marked. The next stroke draws anew. */
  const sweep = (path: readonly Vec[]) => { const ids = under(path); lot.current = newSeed(); remove(ids, true); };
  /** Remove just the selection, or the area marked with the brush. */
  const remove = (ids: readonly number[], area = false) => {
    setDoomed([]);
    if (!ids.length) return;
    const next = clear(ids.some(id => id > 0) ? removeObjects(plan, new Set(ids)) : plan, view.current?.picked(ids.filter(id => id < 0)) ?? [], area);
    if (next) change(next);
    else notice("Too many objects removed", "At most "+MAX_CLEARED.toLocaleString("en")+" objects of a Fast Design can be removed one by one. Lower its scenery density for more.");
  };
  const first = plan.objects?.rows.find(r => r[0] === selected[0]), values: Look | null = inHand ? look : first ? poseOf(first) : lead && lead.number === selected[0] ? lead.pose : null;
  /** What a slider started from. Every step counts from there, so a group that reaches a limit gets its differences back. */
  const grip = useRef<{saved: Layout; plan: Layout; ids: number[]; values: Look} | null>(null);
  /** Set one value. A group changes by as much as its first object, so its parts keep their differences. live: a slider is being dragged. */
  const set = (key: keyof Look, value: number, live = false) => {
    if (inHand) return setLook({...look, [key]: value});
    if (!values) return;
    const same = (ids: readonly number[]) => ids.length === selected.length && ids.every((id, i) => id === selected[i]);
    let from = grip.current?.saved === saved && same(grip.current.ids) ? grip.current : null;
    if (!from) { const got = own(saved, selected); from = got && {...got, saved, values}; }
    grip.current = live ? from : null;
    if (!from) return;
    const was = from.values[key] ?? 0, next = changeObjects(from.plan, new Set(from.ids), p => ({...p, [key]: key === "scale" ? p.scale*value/was : (p[key] ?? 0)+value-was}));
    if (change(next, live) && !same(from.ids)) choose(from.ids);
  };
  /** One notch of the wheel with a key held. from: the layout after the last notch. Returns the next one, true where nothing has to be kept, and null for the camera. */
  const wheel = (keys: WheelKeys, by: number, from: Layout): Layout | true | null => {
    if (tool === "group") return group.wheel(keys, by) || null;
    if (tool === "remove" && brush && keys === "ctrl") { setRadius(r => Math.min(BRUSH_RADIUS[1], Math.max(BRUSH_RADIUS[0], r+by*(r+by < 5 ? .5 : 1)))); return true; }
    if (inHand) { setLook(turnedBy(keys, by)); return true; }
    if (tool !== "select" || !selected.length) return null;
    const last = taken.current?.of === selected && taken.current.ids.every(id => from.objects?.rows.some(r => r[0] === id)) ? taken.current.ids : null;
    const got = last ? {plan: from, ids: last} : own(from, selected);
    if (!got) return true;
    const next = changeObjects(got.plan, new Set(got.ids), turnedBy(keys, by));
    if (!change(next, true)) return null;
    if (!last && selected.some(id => id < 0)) { taken.current = {of: selected, ids: got.ids}; choose(got.ids); }
    return next;
  };
  /** The view tells what it could not show. Models that are gone are named once. */
  const placed = (hidden: ReadonlySet<number>, missing: string[], landscape: number) => {
    setStatus({hidden, missing, landscape});
    const names = missing.join(", ");
    if (names && names !== named.current) notice("Missing from your object library", names+". A box marks each place until you import the model again.");
    named.current = names;
  };
  const count = plan.objects?.rows.length ?? 0, hidden = plan.objects?.rows.filter(r => status.hidden.has(r[0])).length ?? 0;
  type Point = {clientX: number; clientY: number};
  return {attach: (next: ObjectView | null) => { view.current = next; }, own,showVegetation,toggleVegetation,
    /** The view may still show for a moment what Undo has taken away. */
    objectAt: (e: Point, fixed = false) => { const hit = view.current?.objectAt(e, fixed); return hit && (hit.id < 0 || plan.objects?.rows.some(r => r[0] === hit.id)) ? hit : null; },
    /** Where an object stands on the map. */
    placeOf: (id: number): Vec | null => { const row = plan.objects?.rows.find(r => r[0] === id); return row ? {x: row[2], y: row[3]} : view.current?.picked([id])[0]?.pose ?? null; },
    under, sweep, objectsIn: (a: Point, b: Point) => view.current?.objectsIn(a, b) ?? [],
    // A gesture previews several placements against a single committed layout.
    previewOf: shown !== saved.objects ? saved : undefined,
    stamp: inHand, shown, at, setAt, look, selected, count, hidden, choose, take, insert, paint, group, library, openLibrary: setLibrary, closeLibrary: () => setLibrary(null), place, pickCopy, remove, values, set, wheel,
    brush, setBrush, wipe, radius, setRadius, share, setShare, doomed, setDoomed, placed};
}
