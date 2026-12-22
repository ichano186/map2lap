import {useEffect, useEffectEvent, useRef, type RefObject} from "react";
import {editorInputBlocked, ShiftAlone} from "../editor/tools/held";
import type {WheelKeys} from "../editor/types";

/** Text fields and dialogs keep their keys. A Studio slider only keeps the arrow keys, since it stays focused after a drag. */
export function studioInputBlocked(target: EventTarget | null) {
  const slider = target instanceof HTMLInputElement && target.type === "range" && target.closest("[data-studio-controls]");
  return editorInputBlocked(slider ? null : target);
}

type Shortcuts = Record<string, (() => void) | false | undefined>;

/** Single keys of the controls on show, by their lower-case name. "shift" is Shift pressed and let go by itself. */
export function useShortcuts(active: boolean, keys: Shortcuts) {
  const alone = useRef(new ShiftAlone());
  const down = useEffectEvent((e: KeyboardEvent) => {
    const blocked = e.defaultPrevented || studioInputBlocked(e.target);
    alone.current.down({key:e.key,ctrlKey:e.ctrlKey,shiftKey:e.shiftKey,metaKey:e.metaKey,repeat:e.repeat,inField:blocked});
    if (blocked || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    // Enter presses a focused button.
    if (e.key === "Enter" && (e.target as HTMLElement).closest("button,a")) return;
    const run = keys[e.key.toLowerCase()];
    if (!run) return;
    e.preventDefault();
    run();
  });
  const up = useEffectEvent((e: KeyboardEvent) => { if (alone.current.up(e) && keys.shift) keys.shift(); });
  useEffect(() => {
    if (!active) return;
    const onDown = (e: KeyboardEvent) => down(e), onUp = (e: KeyboardEvent) => up(e), other = () => alone.current.other();
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    for (const type of ["pointerdown", "wheel", "blur"]) window.addEventListener(type, other, true);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      for (const type of ["pointerdown", "wheel", "blur"]) window.removeEventListener(type, other, true);
    };
  }, [active]);
}

/** Give the wheel with Shift, Ctrl or Alt over the view around `inside` to the bar. Whatever `turn` refuses, and the plain wheel,
 * stay with the camera. `settle` runs once the key is let go, the wheel rests or anything else is done, so one turn
 * becomes one undo step. */
export function useBarWheel(inside: RefObject<HTMLElement | null>, turn: (keys: WheelKeys, by: number) => boolean, settle: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const finish = useEffectEvent(() => {
    if (timer.current === undefined) return;
    clearTimeout(timer.current);
    timer.current = undefined;
    settle();
  });
  const wheel = useEffectEvent((e: WheelEvent) => {
    const keys: WheelKeys | null = e.ctrlKey && e.altKey ? "ctrlAlt" : e.altKey ? "alt" : e.ctrlKey ? "ctrl" : e.shiftKey ? "shift" : null;
    // Some browsers turn the wheel sideways while Shift is held.
    const notch = e.deltaY || e.deltaX;
    if (!keys || !notch || e.buttons || !turn(keys, -Math.sign(notch))) return;
    e.preventDefault();
    e.stopPropagation();
    clearTimeout(timer.current);
    timer.current = setTimeout(() => finish(), 400);
  });
  useEffect(() => {
    const view = inside.current!.parentElement!;
    const onWheel = (e: WheelEvent) => wheel(e), done = () => finish();
    view.addEventListener("wheel", onWheel, {capture:true, passive:false});
    window.addEventListener("pointerdown", done, true);
    window.addEventListener("keydown", done, true);
    window.addEventListener("keyup", done, true);
    return () => {
      done();
      view.removeEventListener("wheel", onWheel, true);
      window.removeEventListener("pointerdown", done, true);
      window.removeEventListener("keydown", done, true);
      window.removeEventListener("keyup", done, true);
    };
  }, [inside]);
}
