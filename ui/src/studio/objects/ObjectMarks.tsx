import {useRef, type ReactNode} from "react";
import type {Layout} from "../layout";
import {useBarWheel} from "../useShortcuts";
import type {Studio} from "../useStudio";
import styles from "./Objects.module.css";
import type {ObjectMarks as Marks} from "./useObjectGesture";

/** The ring of the brush that deletes or plants, on the ground. trail: its points as an SVG list. */
export const ObjectRing = ({marks: {ring, plants}, trail}: {marks: Marks; trail: (points: NonNullable<Marks["ring"]>) => string}): ReactNode =>
  ring && <polygon data-testid={plants ? "studio-group-ring" : "studio-delete-ring"} points={trail(ring)} className={plants ? styles.planting : styles.ring} vectorEffect="non-scaling-stroke"/>;

/** The rectangle that a drag of Select draws over the view. */
export function SelectFrame({frame}: {frame: Marks["frame"]}) {
  const host = useRef<HTMLDivElement>(null);
  return <div ref={host} className={styles.frames}>
    {frame && <i data-testid="studio-select-frame" className={styles.frame} style={{left: Math.min(frame.a.clientX, frame.b.clientX), top: Math.min(frame.a.clientY, frame.b.clientY),
      width: Math.abs(frame.a.clientX-frame.b.clientX), height: Math.abs(frame.a.clientY-frame.b.clientY)}}/>}
  </div>;
}

/** Shift, Ctrl and Alt with the wheel over the view turn, raise and size objects, and Ctrl with Alt tilts them. One turn of the wheel is one undo step. */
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
