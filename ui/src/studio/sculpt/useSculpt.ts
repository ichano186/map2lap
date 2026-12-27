import {useEffect, useRef, useState} from "react";
import type {Vec} from "../curves";
import {useRing} from "../ground/useGround";
import type {Layout} from "../layout";
import type {Space} from "../usePlanGesture";
import {MAX_TILES, type Relief} from "./relief";
import {bySpeed, goOn, type Sculpt, type SculptStroke} from "./sculpt";

type Place = {clientX: number; clientY: number};
/** One press of the mouse on the land. stroke: its path grows while the mouse is held. at: where the mouse is. h: the height of the land where it
 * began. time: up to when the path goes, in milliseconds. */
export interface SculptPress {stroke: SculptStroke; at: Vec; h: number; time: number}
export interface SculptLook {kind: Sculpt; size: number; speed: number; strength: number; soft: number}
/** The land in sight. show: lay the growing stroke, or drop what is not in the layout. shaped: the map with it, null without any land. */
export interface ShapedView {show: (stroke: SculptStroke | null) => void; shaped: () => Relief | null}

/** The brush that shapes the land. The preview watches the stroke under the mouse without the page drawing itself again, and release puts it into the
 * layout as one undo step. possible: whether this land can be shaped. */
export function useSculpt({plan, change, possible, full}: {plan: Layout; change: (draft: Layout) => boolean; possible: boolean; full: () => void}) {
  const [settings, set] = useState<Omit<SculptLook, "size">>({kind: "raise", speed: 8, strength: .5, soft: 1}), view = useRef<ShapedView | null>(null);
  const [size, setSize] = useState(40), [smoothSize, setSmoothSize] = useState(5);
  const smooth = settings.kind === "smooth", look = {...settings, size: smooth ? smoothSize : size};
  const show: ShapedView["show"] = stroke => view.current?.show(stroke);
  return {look, possible, shaped: !!plan.sculpt, show,
    /** The view that the brush works on. */
    watch: (to: ShapedView | null) => { view.current = to; },
    setSize: smooth ? setSmoothSize : setSize,
    setLook: (patch: Partial<typeof settings>) => set(now => ({...now, ...patch})),
    clear: () => change({...plan, sculpt: undefined}),
    begin: (at: Vec, h: number): SculptPress => {
      const {kind, size, speed, strength, soft} = look;
      return {at, h, time: performance.now(), stroke: {kind, size, soft, amount: bySpeed(kind) ? speed : strength, ...kind === "flatten" && {level: h}, path: [[at.x, at.y, 0]]}};
    },
    finish: ({stroke}: SculptPress) => {
      show(stroke);
      const map = view.current?.shaped(), many = !!map && Object.keys(map.tiles).length > MAX_TILES;
      if (many) full();
      // The shown land stays until the layout has it.
      if (!map || many || map === plan.sculpt || !change({...plan, sculpt: map})) show(null);
    }};
}

/** Holding the brush on the land in the plan and the 3D view alike. The land goes on changing while the mouse rests. */
export function useSculptGesture(sculpt: ReturnType<typeof useSculpt>, space: Space) {
  const {ring, setRing, spot, hover, hide} = useRing(sculpt.look.size, space), frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const grow = (g: SculptPress, now: number) => {
    // After a pause of the page the land must not jump.
    goOn(g.stroke.path, g.at, Math.max(0, Math.min(100, now-g.time))/1000, Math.max(.2, g.stroke.size/24));
    g.time = Math.max(g.time, now);
  };
  const stop = () => cancelAnimationFrame(frame.current);
  return {ring, hover, hide,
    press: (e: Place) => {
      const at = spot(e), g = at && sculpt.begin(at, at.h);
      if (!g) return null;
      const next = (now: number) => {
        grow(g, now);
        sculpt.show(g.stroke);
        setRing({x: g.at.x, y: g.at.y});
        frame.current = requestAnimationFrame(next);
      };
      stop();
      frame.current = requestAnimationFrame(next);
      return g;
    },
    move: (e: Place, g: SculptPress, finish: boolean) => {
      g.at = spot(e) ?? g.at;
      if (!finish) return;
      stop();
      grow(g, performance.now());
      sculpt.finish(g);
    },
    drop: () => { stop(); sculpt.show(null); }};
}
