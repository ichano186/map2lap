import {useEffect, useMemo, useState, useRef, type ReactNode} from "react";
import type {Vec} from "../curves";
import type {Layout} from "../layout";
import {useBarWheel} from "../useShortcuts";
import type {Studio} from "../useStudio";
import {fetchGuests} from "./modelStore";
import {footprints} from "./stamp";
import styles from "./Objects.module.css";
import type {ObjectMarks as Marks} from "./useObjectGesture";

/** The ring of the brush that deletes or plants, on the ground. trail: its points as an SVG list. */
export const ObjectRing = ({marks: {ring, plants}, trail}: {marks: Marks; trail: (points: NonNullable<Marks["ring"]>) => string}): ReactNode =>
  ring && <polygon data-testid={plants ? "studio-group-ring" : "studio-delete-ring"} points={trail(ring)} className={plants ? styles.planting : styles.ring} vectorEffect="non-scaling-stroke"/>;

/** Outlines of the author's objects while the terrain is off. trail: the points of one as an SVG list. */
export function Footprints({model, trail}: {model: Studio; trail: (points: Vec[]) => string}) {
  const objects = model.showTerrain ? undefined : model.plan.objects, models = objects?.models;
  const [boxes, setBoxes] = useState<ReadonlyMap<string, readonly number[]>>(new Map());
  useEffect(() => {
    if (!models) return;
    let left = false;
    fetchGuests({models, rows: []}).then(guests => { if (!left) setBoxes(new Map(guests.map(g => [g.id, g.box ?? [-1, -1, 1, 1]]))); }).catch(() => {});
    return () => { left = true; };
  }, [models]);
  const shapes = useMemo(() => objects ? footprints(objects, boxes) : [], [objects, boxes]);
  return shapes.length > 0 && <path data-testid="studio-footprints" className={styles.footprint} vectorEffect="non-scaling-stroke"
    d={shapes.map(points => trail(points)).filter(Boolean).map(list => "M"+list+"Z").join("")}/>;
}

/** The rectangle that a drag of Select draws over the view. */
export function SelectFrame({frame}: {frame: Marks["frame"]}) {
  const host = useRef<HTMLDivElement>(null);
  return <div ref={host} className={styles.frames}>
    {frame && <i data-testid="studio-select-frame" className={styles.frame} style={{left: Math.min(frame.a.clientX, frame.b.clientX), top: Math.min(frame.a.clientY, frame.b.clientY),
      width: Math.abs(frame.a.clientX-frame.b.clientX), height: Math.abs(frame.a.clientY-frame.b.clientY)}}/>}
  </div>;
}

/** Shift, Ctrl and Alt with the wheel over the view turn, raise and size objects. One turn of the wheel is one undo step. */
export function ObjectWheel({model}: {model: Studio}) {
  const host = useRef<HTMLElement>(null), draft = useRef<Layout | null>(null);
  useBarWheel(host, (keys, by) => {
    // Notches can arrive faster than React draws. Continue from the last one.
    const next = model.objects.wheel(keys, by, draft.current ?? model.plan);
    if (next && next !== true) draft.current = next;
    return !!next;
  }, () => {
    if (draft.current) model.change(draft.current);
    draft.current = null;
  });
  return <i ref={host} hidden/>;
}
