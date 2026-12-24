import {useMemo, useRef, useState} from "react";
import type {studioPreview} from "../../editor/scene/studioPreview";
import type {WheelKeys} from "../../editor/types";
import type {Vec} from "../curves";
import type {Layout} from "../layout";
import type {Selection, Tool} from "../useStudio";
import {forgetGuest} from "./modelStore";
import {changeObjects, MAX_OBJECTS, poseOf, removeObjects, type ModelRef, type Pose} from "./objects";
import {held, pickUp, put, turnedBy, UNCHANGED, type Look, type Stamp} from "./stamp";

/** Radius of the delete brush in metres. */
export const WIPE = [.5, 100] as const;
const NONE: ReadonlySet<number> = new Set();

export type ObjectView = Pick<ReturnType<typeof studioPreview>, "objectAt" | "objectsIn" | "outline">;
interface Session {
  plan: Layout; tool: Tool; selection: Selection; select: (s: Selection) => void; setTool: (t: Tool) => void;
  change: (draft: Layout, preview?: boolean) => boolean; notice: (title: string, message: string) => void;
}

/** The objects that the author places by hand: what is chosen, what is in the hand, and every change to them. */
export function useObjects({plan, tool, selection, select, setTool, change, notice}: Session) {
  const [stamp, setStamp] = useState<Stamp | null>(null), [look, setLook] = useState<Look>(UNCHANGED), [at, setAt] = useState<Vec | null>(null);
  const [library, setLibrary] = useState(false), [brush, setBrush] = useState(false), [radius, setRadius] = useState(5), [doomed, setDoomed] = useState<readonly number[]>([]);
  const [status, setStatus] = useState<{hidden: ReadonlySet<number>; missing: string[]}>({hidden: NONE, missing: []});
  const view = useRef<ObjectView | null>(null), named = useRef("");
  const chosen = selection && "objects" in selection ? selection.objects : null;
  // Undo, redo and the brush may take away what was chosen.
  const selected = useMemo(() => { const there = new Set(plan.objects?.rows.map(r => r[0])); return chosen?.filter(id => there.has(id)) ?? []; }, [plan.objects, chosen]);
  const inHand = tool === "insert" || tool === "copy" ? stamp : null;
  const shown = useMemo(() => held(plan, inHand, at, look), [plan, inHand, at, look]);

  const choose = (ids: readonly number[]) => select(ids.length ? {objects: [...new Set(ids)]} : null);
  const pickCopy = (ids: readonly number[]) => { setStamp(pickUp(plan, ids)); setLook(UNCHANGED); setAt(null); select(null); };
  /** Take up a tool. The same button puts it down again. */
  const take = (next: Tool) => {
    setAt(null);
    setDoomed([]);
    if (next === "insert") return setLibrary(true);
    if (next === tool) return setTool("select");
    if (next === "copy") { if (selected.length) pickCopy(selected); else setStamp(null); }
    if (next === "remove") select(null);
    setTool(next);
  };
  const insert = (ref: ModelRef) => {
    forgetGuest(ref.id);
    setLibrary(false);
    setStamp([{ref, pose: {x: 0, y: 0, turn: 0, raise: 0, scale: 1}}]);
    setLook(UNCHANGED);
    setAt(null);
    select(null);
    setTool("insert");
  };
  const place = (where: Vec) => {
    if (!inHand) return;
    const next = put(plan, inHand, where, look);
    if (!next) return notice("Object limit reached", "A layout holds "+MAX_OBJECTS.toLocaleString("en")+" objects of your own.");
    change(next);
  };
  const remove = (ids: readonly number[]) => { setDoomed([]); if (ids.length) change(removeObjects(plan, new Set(ids))); };
  const alter = (to: (p: Pose) => Pose) => change(changeObjects(plan, new Set(selected), to));
  const first = plan.objects?.rows.find(r => r[0] === selected[0]), values: Look | null = inHand ? look : first ? poseOf(first) : null;
  /** Set one value. A group changes by as much as its first object, so its parts keep their differences. */
  const set = (key: keyof Look, value: number) => {
    if (inHand) return setLook({...look, [key]: value});
    if (!values) return;
    const was = values[key];
    alter(p => ({...p, [key]: key === "scale" ? p.scale*value/was : p[key]+value-was}));
  };
  /** One notch of the wheel with a key held. from: the layout after the last notch. Returns the next one, true where nothing has to be kept, and null for the camera. */
  const wheel = (keys: WheelKeys, by: number, from: Layout): Layout | true | null => {
    if (tool === "remove" && brush && keys === "ctrl") { setRadius(r => Math.min(WIPE[1], Math.max(WIPE[0], r+by*(r+by < 5 ? .5 : 1)))); return true; }
    const to = turnedBy(keys, by);
    if (!to) return null;
    if (inHand) { setLook(to); return true; }
    if (tool !== "transform" || !selected.length) return null;
    const next = changeObjects(from, new Set(selected), to);
    return change(next, true) ? next : null;
  };
  /** The view tells what it could not show. Models that are gone are named once. */
  const placed = (hidden: ReadonlySet<number>, missing: string[]) => {
    setStatus({hidden, missing});
    const names = missing.join(", ");
    if (names && names !== named.current) notice("Missing from your object library", names+". A box marks each place until you import the model again.");
    named.current = names;
  };
  const count = plan.objects?.rows.length ?? 0, hidden = plan.objects?.rows.filter(r => status.hidden.has(r[0])).length ?? 0;
  type Point = {clientX: number; clientY: number};
  return {attach: (next: ObjectView | null) => { view.current = next; }, objectAt: (e: Point) => view.current?.objectAt(e) ?? null, objectsIn: (a: Point, b: Point) => view.current?.objectsIn(a, b) ?? [],
    stamp: inHand, shown, at, setAt, look, selected, count, hidden, isHidden: (id: number) => status.hidden.has(id), choose, take, insert, library, closeLibrary: () => setLibrary(false), place, pickCopy, remove, values, set, wheel,
    brush, setBrush, radius, setRadius, doomed, setDoomed, placed};
}
