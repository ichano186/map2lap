import {useEffect, useEffectEvent} from "react";
import {FLY_KEYS, FLY_MAX_STEP_S, NORMAL_SPEED} from "../editor/scene/controls";
import {editorInputBlocked} from "../editor/tools/held";

/** Studio sliders keep their arrow keys, but leave WASD available after adjusting the terrain. */
function blocked(target:EventTarget|null) {
  const slider=target instanceof HTMLInputElement && target.type==="range" && target.closest("[data-studio-controls]");
  return editorInputBlocked(slider ? null : target);
}

/** Only the visible camera listens. Travel one viewport height per second at the default speed. */
export function useCameraKeys(active:boolean, speed:number, move:(right:number,back:number)=>void) {
  const advance=useEffectEvent((held:Set<string>,seconds:number)=>{
    const x=Number(held.has("KeyD"))-Number(held.has("KeyA"));
    const y=Number(held.has("KeyS"))-Number(held.has("KeyW"));
    if (!x && !y) return;
    const step=seconds*speed/NORMAL_SPEED/Math.hypot(x,y);
    move(step*x,step*y);
  });
  useEffect(()=>{
    if (!active) return;
    const held=new Set<string>();
    let frame:number, last:number|undefined;
    const stop=()=>{
      held.clear();
      cancelAnimationFrame(frame);
      last=undefined;
    };
    const tick=(now:number)=>{
      // Even a tap shorter than a frame moves the view by one small step.
      advance(held,last===undefined ? 1/60 : Math.min(FLY_MAX_STEP_S,(now-last)/1000));
      last=now;
      frame=requestAnimationFrame(tick);
    };
    const down=(e:KeyboardEvent)=>{
      if (e.ctrlKey || e.metaKey || e.altKey || e.key==="Escape") { stop(); return; }
      if (!FLY_KEYS.has(e.code) || e.repeat || e.isComposing || e.defaultPrevented || blocked(e.target)) return;
      e.preventDefault();
      if (!held.size) frame=requestAnimationFrame(tick);
      held.add(e.code);
    };
    const up=(e:KeyboardEvent)=>{
      if (!held.has(e.code)) return;
      if (last===undefined) advance(held,1/60);
      held.delete(e.code);
      if (!held.size) stop();
    };
    const focus=(e:FocusEvent)=>{ if (held.size && blocked(e.target)) stop(); };
    window.addEventListener("keydown",down);
    window.addEventListener("keyup",up);
    window.addEventListener("blur",stop);
    document.addEventListener("focusin",focus);
    document.addEventListener("visibilitychange",stop);
    return ()=>{
      stop();
      window.removeEventListener("keydown",down);
      window.removeEventListener("keyup",up);
      window.removeEventListener("blur",stop);
      document.removeEventListener("focusin",focus);
      document.removeEventListener("visibilitychange",stop);
    };
  },[active]);
}
