import {useRef} from "react";
import {clamp} from "./curves";
import styles from "./StudioFields.module.css";

/** Keep partially typed numbers local until Enter or blur so minus signs and decimals can be typed. */
export function NumberBox({label, value, min, max, step = .1, suffix, set}: {
  label:string; value:number; min:number; max:number; step?:number; suffix:string; set:(v:number)=>void;
}) {
  const text = String(Number(value.toFixed(suffix === "×" ? 3 : 2)));
  return <span className={styles.number}>
    <input key={text} type="number" step={step} min={min} max={max} aria-label={label} defaultValue={text}
      onKeyDown={e => {
        if (e.key === "Escape") { e.currentTarget.value=text; e.currentTarget.blur(); }
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      onBlur={e => {
        const input = e.currentTarget;
        if (!Number.isFinite(input.valueAsNumber)) { input.value=text; return; }
        const v = clamp(input.valueAsNumber,min,max);
        // A setter may hold the value back. The field then keeps showing what is true.
        input.value = text;
        if (v !== Number(text)) set(v);
      }} />
    <span>{suffix}</span>
  </span>;
}

/** One range gesture, including its live preview, is one undo step. */
export function Slider({label, value, valueText, min, max, step = 1, set}: {
  label:string; value:number; valueText?:string; min:number; max:number; step?:number; set:(v:number, preview:boolean)=>void;
}) {
  // A press on the thumb alone must not turn an inherited value into an override.
  const drag = useRef<"idle" | "pressed" | "changed">("idle");
  return <input type="range" min={min} max={max} step={step} aria-label={label} aria-valuetext={valueText} value={value}
    onPointerDown={e => { drag.current = "pressed"; e.currentTarget.setPointerCapture(e.pointerId); }}
    onChange={e => {
      const live = drag.current !== "idle";
      if (live) drag.current = "changed";
      set(e.currentTarget.valueAsNumber,live);
    }}
    onLostPointerCapture={e => {
      if (drag.current === "changed") set(e.currentTarget.valueAsNumber,false);
      drag.current = "idle";
    }} />;
}
